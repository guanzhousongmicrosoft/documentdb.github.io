import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { ObjectId, parseStatement, QueryError, Timestamp, type Doc } from '../app/lib/playground/parse';
import { alikeIn, linesOf, pathsIn, preview, print, textOf, highlightQuery, highlightSql } from '../app/lib/playground/print';
import { questions } from '../app/lib/playground/questions';
import { revive } from '../app/lib/playground/revive';
import { Database } from '../app/lib/playground/run';
import { writeSql } from '../app/lib/playground/sql';

function argument(text: string) {
  const statement = parseStatement(text);
  if (statement.kind !== 'collection') throw new Error('Expected a collection call');
  return statement.calls[0].args[0] as Doc;
}

function problem(action: () => unknown) {
  try {
    action();
  } catch (error) {
    if (error instanceof QueryError) return error;
    throw error;
  }
  throw new Error('Expected a QueryError');
}

describe('query parser', () => {
  it('reads relaxed documents the way the shell does', () => {
    expect(argument(`db.stores.find({ name: 'Ann\\'s', "a.b": -1.5, list: [1, true, null,], /* note */ $or: [] })`))
      .toEqual({ name: "Ann's", 'a.b': -1.5, list: [1, true, null], $or: [] });
  });

  it('accepts the curly quotes that chat apps insert', () => {
    expect(argument('db.stores.find({ name: “Ann” })')).toEqual({ name: 'Ann' });
  });

  it('reads patterns, dates and ids as values', () => {
    const filter = argument(
      'db.stores.find({ a: /^Sm[/]art/i, b: ISODate("2026-01-31"), c: new Date(0), d: ObjectId("abc"), e: Timestamp(5, 1) })',
    );
    expect(filter.a).toEqual(/^Sm[/]art/i);
    expect(filter.b).toEqual(new Date('2026-01-31T00:00:00.000Z'));
    expect(filter.c).toEqual(new Date(0));
    expect((filter.d as ObjectId).hex).toBe('abc');
    expect(filter.e).toEqual(new Timestamp(5, 1));
  });

  it('keeps chained calls in order', () => {
    expect(parseStatement('db.getCollection("stores").find({}).sort({ a: 1 }).limit(5);')).toEqual({
      kind: 'collection',
      collection: 'stores',
      calls: [
        { name: 'find', args: [{}] },
        { name: 'sort', args: [{ a: 1 }] },
        { name: 'limit', args: [5] },
      ],
    });
  });

  it.each([
    ['db.stores.find({ name: Ann })', 23, /quotes around text values/],
    ['db.stores.find({ sales.revenue: 1 })', 17, /"sales\.revenue"/],
    ['db.stores.find({ a: 1 b: 2 })', 22, /comma or a closing }/],
    ['db.stores.find({ a: "x })', 20, /no closing "/],
    ['db.stores.find({ a: 1', 21, /comma or a closing }/],
    ['stores.find()', 0, /Start the query with db/],
    ['db.stores.find() db.stores.find()', 17, /one query at a time/],
  ])('points at the mistake in %s', (text, index, message) => {
    const error = problem(() => parseStatement(text));
    expect(error.index).toBe(index);
    expect(error.message).toMatch(message);
  });

  it('never runs what is typed', () => {
    const globals = globalThis as { ran?: boolean };
    for (const code of ['(() => { globalThis.ran = true })()', 'eval("globalThis.ran = true")', 'globalThis.ran = true']) {
      expect(() => parseStatement(`db.stores.find({ a: ${code} })`)).toThrow(QueryError);
      expect(() => parseStatement(code)).toThrow(QueryError);
    }
    expect(globals.ran).toBeUndefined();
  });

  it('treats __proto__ as an ordinary field name', () => {
    const document = argument('db.stores.insertOne({ __proto__: { admin: true } })');
    expect(Object.keys(document)).toEqual(['__proto__']);
    expect(document.admin).toBeUndefined();
    expect(({} as Doc).admin).toBeUndefined();
  });
});

describe('query runner', () => {
  const stores = [
    { _id: 'a', name: 'Alder', company: 'North', sales: { revenue: 300 }, opened: { $date: '2024-01-02T00:00:00Z' } },
    { _id: 'b', name: 'Birch', company: 'South', sales: { revenue: 100 }, tags: ['x', 'y'] },
    { _id: 'c', name: 'Cedar', company: 'North', sales: { revenue: 200 }, tags: ['y'] },
  ];
  let database: Database;
  beforeEach(() => {
    database = new Database({ stores });
  });

  it('filters, sorts, limits and projects', () => {
    const outcome = database.run(
      'db.stores.find({ "sales.revenue": { $gte: 100 } }, { _id: 0, name: 1 }).sort({ "sales.revenue": -1 }).limit(2)',
    );
    expect(outcome.documents).toEqual([{ name: 'Alder' }, { name: 'Cedar' }]);
    expect(outcome.matched).toEqual(['a', 'b', 'c']);
    expect(outcome.returned).toEqual(['a', 'c']);
    expect(outcome.summary).toBe('2 of 3 matching documents returned');
  });

  it('compares dates from the sample file as dates', () => {
    expect(database.run('db.stores.find({ opened: { $lt: ISODate("2025-01-01") } })').returned).toEqual(['a']);
  });

  it('counts and lists distinct values', () => {
    expect(database.run('db.stores.countDocuments({ company: "North" })').value).toBe(2);
    expect(database.run('db.stores.distinct("company")').value).toEqual(['North', 'South']);
  });

  it('keeps the documents behind every group', () => {
    const outcome = database.run(
      'db.stores.aggregate([{ $group: { _id: "$company", revenue: { $sum: "$sales.revenue" } } }, { $sort: { revenue: -1 } }])',
    );
    expect(outcome.documents).toEqual([{ _id: 'North', revenue: 500 }, { _id: 'South', revenue: 100 }]);
    expect(outcome.rows).toEqual([
      { key: '"North"', label: 'North', value: 500, ids: ['a', 'c'] },
      { key: '"South"', label: 'South', value: 100, ids: ['b'] },
    ]);
  });

  it('writes to memory and resets to the sample', () => {
    database.run('db.stores.insertOne({ _id: "d", name: "Dogwood" })');
    expect(database.run('db.stores.find()').returned).toEqual(['a', 'b', 'c', 'd']);
    expect(database.run('db.stores.updateMany({ company: "North" }, { $inc: { "sales.revenue": 1 } })').value)
      .toEqual({ acknowledged: true, matchedCount: 2, modifiedCount: 2 });
    expect(database.run('db.stores.deleteOne({ _id: "b" })').value).toEqual({ acknowledged: true, deletedCount: 1 });
    expect(database.changed).toBe(true);

    database.reset();
    expect(database.changed).toBe(false);
    expect(database.run('db.stores.find()').returned).toEqual(['a', 'b', 'c']);
    expect(database.run('db.stores.findOne({ _id: "a" })').documents?.[0].sales).toEqual({ revenue: 300 });
  });

  it('refuses a second document with the same _id', () => {
    expect(() => database.run('db.stores.insertOne({ _id: "a" })')).toThrow(/already exists/);
    expect(database.documents('stores')).toHaveLength(3);
  });

  it.each([
    ['db.stores.aggregate([{ $search: { cosmosSearch: {} } }])', /cannot run \$search/],
    ['db.stores.find({ name: { $nope: 1 } })', /There is no operator \$nope/],
    ['db.stores.aggregate([{ $mtach: { name: "Alder" } }])', /Did you mean \$match\?/],
    ['db.stores.createIndex({ name: 1 })', /does not run createIndex\(\)/],
    ['db.stores.aggregate([{ $out: "copy" }])', /\$out/],
    ['db.stores.fetch()', /does not know fetch\(\)/],
  ])('explains why it cannot run %s', (text, message) => {
    expect(problem(() => database.run(text)).message).toMatch(message);
  });

  it('points at the mistyped operator', () => {
    const text = 'db.stores.find({\n  "sales.revenue": { $gtt: 100 }\n})';
    expect(problem(() => database.run(text)).index).toBe(text.indexOf('$gtt'));
  });

  it('does not run code hidden in an operator', () => {
    const globals = globalThis as { ran?: boolean };
    expect(() => database.run('db.stores.find({ $where: "globalThis.ran = true" })')).toThrow(QueryError);
    expect(globals.ran).toBeUndefined();
  });
});

describe('SQL view', () => {
  // As a phone, a tablet and a wide screen show it
  const widths = [38, 60, 94];

  it('doubles single quotes, so a value cannot end the SQL text', () => {
    for (const width of widths) {
      const { text } = writeSql(`db.stores.find({ name: "Ann's'); DROP TABLE x; --" })`, width)!;
      expect(text).toContain(`Ann''s''); DROP TABLE x; --`);
      expect(text.replace(/''/g, '').match(/'/g)).toHaveLength(4);
    }
  });

  it('passes the filter, sort and limit on', () => {
    const { text } = writeSql('db.stores.find({ a: ISODate("2026-01-31") }).sort({ a: -1 }).limit(5)')!;
    expect(text).toContain('documentdb_api_catalog.bson_aggregation_find');
    expect(text).toContain('"$date": "2026-01-31T00:00:00.000Z"');
    expect(text).toContain('"sort": {"a": -1}');
    expect(text).toContain('"limit": 5');
  });

  it('marks the parts that the visitor wrote', () => {
    const { text, yours } = writeSql('db.stores.find({ a: 1 }).sort({ b: -1 }).limit(5)')!;
    expect(yours.map(({ start, end }) => text.slice(start, end))).toEqual(['{"a": 1}', '{"b": -1}', '5']);
  });

  it('asks the same at every width, in lines that fit', () => {
    const flat = (text: string) => text.replace(/\s+/g, '');
    for (const { query } of questions) {
      const wide = writeSql(query)!.text;
      expect(wide).toMatch(/^SELECT /);
      for (const width of widths) {
        const { text } = writeSql(query, width)!;
        expect(flat(text)).toBe(flat(wide));
        expect(Math.max(...text.split('\n').map((line) => line.length))).toBeLessThanOrEqual(width);
      }
    }
  });

  it('returns null when there is no single statement', () => {
    for (const text of ['show collections', 'db.stores.explain()', 'db.stores.find({']) expect(writeSql(text)).toBeNull();
  });
});

describe('printing', () => {
  const document = {
    _id: new ObjectId('65f0'),
    name: 'Alder "A"',
    sales: { revenue: 300, salesByCategory: [{ categoryName: 'Lamps', totalSales: 300 }] },
    opened: new Date('2024-01-02T00:00:00Z'),
    'odd key': null,
  };

  it('keeps short values on one line', () => {
    expect(textOf(print({ name: 'Alder', sales: { revenue: 300 }, list: [], none: {} })))
      .toBe('{ name: "Alder", sales: { revenue: 300 }, list: [], none: {} }');
    expect(textOf(print(42))).toBe('42');
  });

  it('breaks long documents over indented lines', () => {
    const lines = linesOf(print(document)).map(textOf);
    expect(lines).toEqual([
      '{',
      '  _id: ObjectId("65f0"),',
      '  name: "Alder \\"A\\"",',
      '  sales: {',
      '    revenue: 300,',
      '    salesByCategory: [ { categoryName: "Lamps", totalSales: 300 } ]',
      '  },',
      '  opened: ISODate("2024-01-02T00:00:00.000Z"),',
      '  "odd key": null',
      '}',
    ]);
  });

  it('prints text that the parser reads back', () => {
    expect(argument(`db.stores.insertOne(${textOf(print(document))})`)).toEqual(document);
  });

  it('previews a document on one line, with the id last', () => {
    expect(textOf(preview(document)))
      .toBe('{ name: "Alder \\"A\\"", sales: {…}, opened: 2024-01-02, "odd key": null, _id: ObjectId("65f0") }');
  });

  it('brings the fields a query asks about to the front of the preview', () => {
    const paths = pathsIn('db.stores.find({ "sales.revenue": { $gt: 1 } })');
    expect(textOf(preview({ name: 'Alder', city: 'Ash', sales: document.sales }, paths)))
      .toBe('{ name: "Alder", sales: { revenue: 300, … }, city: "Ash" }');
  });

  it('puts what every row has in common last, because it does not tell them apart', () => {
    const rows = [{ _id: 1, country: 'US', city: 'Ash' }, { _id: 2, country: 'US', city: 'Elm' }];
    expect(alikeIn(rows)).toEqual(new Set(['country']));
    expect(textOf(preview(rows[0], [], alikeIn(rows)))).toBe('{ city: "Ash", _id: 1, country: "US" }');
    expect(alikeIn([rows[0]])).toEqual(new Set());
  });

  it('highlights without changing the text', () => {
    for (const { query } of questions) {
      expect(textOf(highlightQuery(query))).toBe(query);
      const { text } = writeSql(query)!;
      expect(textOf(highlightSql(text))).toBe(text);
    }
  });
});

describe('sample data', () => {
  const sample = JSON.parse(readFileSync(join(process.cwd(), 'public/data/stores-sample.json'), 'utf8')) as Doc[];

  it('has 1,000 stores, and every question finds some', () => {
    expect(sample).toHaveLength(1000);
    const database = new Database({ stores: sample });
    for (const { query } of questions) expect(database.run(query).returned.length).toBeGreaterThan(0);
  });

  it('answers the short lines for phones like the long ones', () => {
    for (const { query, narrow } of questions) {
      if (!narrow || query.includes('insertOne')) continue;
      const answer = (text: string) => new Database({ stores: sample }).run(text).documents;
      expect(answer(narrow)).toEqual(answer(query));
    }
  });

  // [question, what the hint says to change, what to put there]
  it.each([
    ['over-100k', '100000', '200000'],
    ['top-five', 'limit(5)', 'limit(50)'],
    ['flash-sale', '/^Flash/', '/^Crazy/'],
    ['flash-sale', '/^Flash/', '/Carnival/'],
    ['companies', '$sum', '$avg'],
  ])('finds something else after the change that the hint for %s suggests', (id, before, after) => {
    const { query, hint } = questions.find((question) => question.id === id)!;
    expect(hint).toContain(before);
    const run = (text: string) => new Database({ stores: sample }).run(text).documents;
    const changed = run(query.replace(before, after));
    expect(changed!.length).toBeGreaterThan(0);
    expect(changed).not.toEqual(run(query));
  });

  it('revives values once and leaves revived ones alone', () => {
    const once = revive({ at: { $date: '2024-01-02T00:00:00Z' }, ts: { $timestamp: { t: 5, i: 1 } }, n: { $numberLong: '7' } });
    expect(once).toEqual({ at: new Date('2024-01-02T00:00:00Z'), ts: new Timestamp(5, 1), n: 7 });
    expect(revive(once)).toEqual(once);
  });
});
