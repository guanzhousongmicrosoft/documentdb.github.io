import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { GET } from '../app/search-answers.json/route';
import {
  ask, prepareAnswers, queryFor, shortForm, stateLines, type Answer, type AnswerFile,
} from '../app/lib/search/answers';
import { buildSearchIndex } from '../app/lib/search/buildIndex';
import { buildSearchAnswers } from '../app/lib/search/buildAnswers';
import { prepareIndex } from '../app/lib/search/score';

const pages = buildSearchIndex();
const index = prepareIndex(pages);
const urls = new Set(pages.map((page) => page.url));

const file: AnswerFile = {
  version: '1.3',
  names: [
    { name: '$lookup', kind: 'stage', state: 'works', aliases: ['join'], page: '/docs/reference/operators/aggregation/$lookup/' },
    { name: '$changeStream', kind: 'stage', state: 'no', aliases: ['watch', 'change streams'], message: 'Stage $changeStream is not supported yet in native pipeline', page: '/docs/reference/operators/aggregation/$changestream/' },
    { name: '$set', kind: 'stage', state: 'works', page: '/docs/reference/operators/aggregation/$set/' },
    { name: '$set', kind: 'update', state: 'works', page: '/docs/reference/operators/field-update/$set/' },
    { name: '$sort', kind: 'stage', state: 'works' },
    { name: '$sort', kind: 'update', state: 'works', note: 'Goes inside $push.' },
    { name: '$median', kind: 'expression', state: 'no', note: 'Works in $group.' },
    { name: '$median', kind: 'accumulator', state: 'works' },
    { name: '$$REMOVE', kind: 'expression', state: 'works' },
    { name: '$[]', kind: 'update', state: 'works', aliases: ['all positional'] },
    { name: 'delete', kind: 'command', state: 'works', aliases: ['remove'] },
    { name: 'update', kind: 'command', state: 'works' },
    { name: 'bulkWrite', kind: 'command', state: 'no' },
    { name: 'Bulk writes', kind: 'option', state: 'works', aliases: ['bulkWrite', 'collection.bulkWrite'] },
    { name: 'startSession', kind: 'command', state: 'no' },
    { name: 'buildInfo', kind: 'command', state: 'works', aliases: ['db.version'] },
    { name: '$count', kind: 'stage', state: 'works' },
    { name: 'count', kind: 'command', state: 'works' },
    { name: '$in', kind: 'query', state: 'works' },
    { name: 'find', kind: 'command', state: 'works' },
    { name: 'createIndexes', kind: 'command', state: 'works', aliases: ['createIndex', 'ensureIndex'], page: '/docs/reference/commands/indexing/createindexes/' },
    { name: '$log', kind: 'expression', state: 'works' },
    { name: 'Unique indexes', kind: 'option', state: 'works', aliases: ['unique'] },
    { name: 'listCommands', kind: 'command', state: 'works', aliases: ['help'] },
    { name: 'planCacheClear', kind: 'command', state: 'ignored' },
    { name: 'Collation', kind: 'option', state: 'setting', note: 'Turn on x.' },
    { name: 'Capped collections', kind: 'option', state: 'no', message: 'Capped collections not supported yet', aliases: ['capped', 'capped: true'] },
    { name: 'Transactions', kind: 'option', state: 'works', aliases: ['startTransaction'] },
  ],
  errors: [
    { id: 'duplicate-key', title: 'E11000 duplicate key error', match: ['duplicate key', '\\bE?11000\\b', '^DuplicateKey$'], code: 11000, codeName: 'DuplicateKey', cause: 'c', fix: 'f' },
    { id: 'refused', title: 'connect ECONNREFUSED 127.0.0.1:10260', match: ['ECONNREFUSED', 'connection refused'], cause: 'c', fix: 'f' },
    { id: 'unauthorized', title: 'Command requires authentication', match: ['requires authentication', '^\\W*(?:code\\W*)?13\\W*$', '^Unauthorized$'], code: 13, codeName: 'Unauthorized', cause: 'c', fix: 'f' },
    { id: 'pattern', title: 'Bad pattern', match: ['bad pattern'], code: 2, codeName: 'BadValue', cause: 'c', fix: 'f' },
    { id: 'unknown-name', title: "Command 'mapReduce' not supported", match: ["Command '\\w+' not supported", 'Unrecognized operator specified'], cause: 'c', fix: 'f' },
    { id: 'capped', title: 'Capped collections not supported yet', match: ['Capped collections not supported'], cause: 'c', fix: 'f' },
    { id: 'limit', title: 'Bad limit', match: ['bad limit'], code: 2, codeName: 'BadValue', cause: 'c', fix: 'f' },
  ],
};
const answers = prepareAnswers(file);
const about = (query: string) => {
  const { answer } = ask(index, answers, query);
  return answer && (answer.type === 'name' ? answer.name : answer.error.id);
};

const pasted = {
  duplicate: 'MongoServerError: E11000 duplicate key error collection: test.stores index: _id_ dup key: { _id: 1 }',
  refused: `MongoServerSelectionError: connect ECONNREFUSED 127.0.0.1:10260
    at Topology.selectServer (/app/node_modules/mongodb/lib/sdam/topology.js:326:38)
    at async Topology._connect (/app/node_modules/mongodb/lib/sdam/topology.js:200:28)
    at async startSession (/app/index.js:12:3) {`,
  stage: 'pymongo.errors.OperationFailure: Stage $changeStream is not supported yet in native pipeline, full error: {"ok": 0.0, "code": 115}',
  unknown: 'MongoServerError: Something about a store went wrong in a way that no page explains (code 99999)',
};

describe('a name gets its answer', () => {
  it.each([
    ['$lookup', '$lookup'], ['lookup', '$lookup'], ['LOOKUP', '$lookup'], [' $Lookup ', '$lookup'], ['join', '$lookup'],
    ['does $lookup work', '$lookup'], ['Does $lookup work?', '$lookup'], ['how to use $lookup in DocumentDB', '$lookup'], ['$lookup stage', '$lookup'],
    ['$changeStream', '$changeStream'], ['is $changeStream supported', '$changeStream'], ['change stream', '$changeStream'], ['db.stores.watch()', '$changeStream'],
    ['createIndex', 'createIndexes'], ['create index', 'createIndexes'], ['createIndex()', 'createIndexes'], ['db.stores.createIndex()', 'createIndexes'],
    ['capped', 'Capped collections'], ['capped collections', 'Capped collections'], ['capped collection support', 'Capped collections'], ['capped: true', 'Capped collections'],
    ['transactions', 'Transactions'], ['are transactions supported', 'Transactions'], ['collation', 'Collation'], ['plan_cache_clear', 'planCacheClear'],
    ['$in', '$in'], ['count', 'count'], ['$count', '$count'], ['count stage', '$count'],
    ['remove', 'delete'], ['$$REMOVE', '$$REMOVE'], ['$[]', '$[]'], ['bulkWrite', 'bulkWrite'], ['db.stores.bulkWrite()', 'Bulk writes'], ['db.version()', 'buildInfo'],
    ['update', 'update'], ['update in DocumentDB', 'update'], ['MongoDB transactions', 'Transactions'], ['unique index', 'Unique indexes'],
    ['update command', 'update'], ['db.stores.createIndex({', 'createIndexes'],
  ])('"%s" is about %s', (query, name) => {
    expect(about(query)).toBe(name);
  });

  it('says both kinds of a name in one answer, and the one that was asked for first', () => {
    const kinds = (query: string) => {
      const { answer } = ask(index, answers, query);
      return answer?.type === 'name' ? answer.facts.map(({ kind }) => kind) : [];
    };
    expect(kinds('$set')).toEqual(['stage', 'update']);
    expect(kinds('$set update operator')).toEqual(['update', 'stage']);
  });

  it('has one line for each state, and says which limit belongs to which kind', () => {
    const lines = (query: string) => {
      const { answer } = ask(index, answers, query);
      return answer?.type === 'name' ? stateLines(answer).map(({ text, notes }) => [text, ...notes]) : [];
    };
    expect(lines('$lookup')).toEqual([['Works in DocumentDB 1.3']]);
    expect(lines('$sort')).toEqual([['Works in DocumentDB 1.3', 'Update operator: Goes inside $push.']]);
    expect(lines('$median')).toEqual([
      ['Works in DocumentDB 1.3 as an accumulator'], ['Not supported in DocumentDB 1.3 as an expression operator', 'Works in $group.'],
    ]);
    expect(lines('$median expression')[0][0]).toBe('Not supported in DocumentDB 1.3 as an expression operator');
    expect(lines('planCacheClear')).toEqual([['Accepted, but does nothing']]);
    expect(lines('collation')).toEqual([['Needs setup', 'Turn on x.']]);
  });

  it('leads to the reference, or to the list of what works', () => {
    const url = (query: string) => {
      const { answer } = ask(index, answers, query);
      return answer?.type === 'name' ? answer.facts[0].url : undefined;
    };
    expect(url('$lookup')).toBe('/docs/reference/operators/aggregation/$lookup/');
    expect(url('capped')).toBe('/compatibility/?q=Capped%20collections');
  });
});

describe('an error gets its answer', () => {
  it.each([
    [pasted.duplicate, 'duplicate-key'], ['duplicate key', 'duplicate-key'], ['E11000', 'duplicate-key'], ['11000', 'duplicate-key'], ['DuplicateKey', 'duplicate-key'],
    ['how do I fix a duplicate key error in Python', 'duplicate-key'],
    [pasted.refused, 'refused'], ['econnrefused', 'refused'],
    ['Capped collections not supported yet', 'capped'], ['MongoServerError[BadValue]: Unrecognized operator specified: $foo', 'unknown-name'],
    ['unauthorized', 'unauthorized'], ['pymongo.errors.OperationFailure: no, full error: {\'code\': 13}', 'unauthorized'], ['error code 13', 'unauthorized'], ['{ ok: 0, code: 13, codeName: "Unauthorized" }', 'unauthorized'],
  ])('"%s" is %s', (query, id) => {
    expect(about(query)).toBe(id);
  });

  it.each([
    [pasted.stage, '$changeStream'],
    ["MongoServerError: Command 'planCacheClear' not supported.", 'planCacheClear'],
    ['MongoServerError[BadValue]: Unrecognized operator specified: $changeStream', '$changeStream'],
    ["no such command: 'planCacheClear'", 'planCacheClear'],
    ['Error: invalid use of $lookup before $changeStream', '$changeStream'],
  ])('uses the name in an error that is not known: "%s"', (query, name) => {
    expect(about(query)).toBe(name);
  });

  it('does not answer an error with a name that works, and leads to the page of that name', () => {
    const found = ask(index, answers, 'MongoServerError: Unrecognized expression in $lookup');
    expect(found.answer).toBeNull();
    expect(found.unknownError).toBe(true);
    expect(found.results.groups[0].pages[0].page.title).toBe('$lookup');
  });

  it('says first what does not work', () => {
    const { answer } = ask(index, answers, 'MongoServerError: Unrecognized operator specified: $median');
    expect(answer?.type === 'name' && stateLines(answer).map(({ state }) => state)).toEqual(['no', 'works']);
  });

  it('does not blame the functions in a stack trace', () => {
    expect(about('Error: it went wrong\n    at MongoClient.startSession (/app/node_modules/mongodb/lib/mongo_client.js:300:12)\n    at file:///app/startSession.mjs:2:1')).toBeNull();
  });

  it('does not guess when a code stands for many problems', () => {
    expect(about('BadValue')).toBeNull();
    expect(about('code 2')).toBeNull();
  });
});

describe('other searches', () => {
  it.each([
    'index', 'docker', 'install', 'python', 'stage', 'operator', 'error', 'how to connect from Python', 'PostgreSQL 16', 'vector search',
    'find error', 'lokup', '$', '$look', '', 'what is DocumentDB', 'MongoDB', 'does it work', 'group by month with $lookup and $count', 'skip limit', '$sort and $limit', 'update DocumentDB', 'update operators', 'logs', 'help',
    'db.stores.aggregate([{ $lookup: {} }])',
  ])('"%s" has no answer, only pages', (query) => {
    const found = ask(index, answers, query);
    expect(found.answer).toBeNull();
    expect(found.unknownError).toBe(false);
  });

  it('finds a page for an ordinary word as before', () => {
    expect(ask(index, answers, 'docker').results.groups[0].pages[0].page.title).toBe('Docker Quick Start');
  });
});

describe('pages next to an answer', () => {
  const found = (query: string) => ask(index, answers, query).results.groups.flatMap((group) => group.pages.map((hit) => hit.page));

  it('are only those that say the same words', () => {
    const list = found(pasted.refused);
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThan(10);
    for (const page of list) expect(JSON.stringify(page).toLowerCase()).toContain('econnrefused');
    for (const page of found('capped collections')) expect(JSON.stringify(page).toLowerCase()).toContain('capped collection');
  });

  it('are missing for an error that nobody has explained', () => {
    const { answer, results, unknownError } = ask(index, answers, pasted.unknown);
    expect(answer).toBeNull();
    expect(results.total).toBe(0);
    expect(unknownError).toBe(true);
  });

  it('come fast for a long paste', () => {
    const long = `${'word another $thing at Object.run (/srv/app/index.js:10:5) '.repeat(3000)}`;
    const start = performance.now();
    ask(index, answers, long);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('the short form of a query', () => {
  const answerTo = (query: string): Answer | null => ask(index, answers, query).answer;

  it('is the query itself when it is short', () => {
    expect(shortForm(' $lookup ', answerTo('$lookup'))).toBe('$lookup');
  });

  it('never holds pasted text', () => {
    expect(shortForm(pasted.refused, answerTo(pasted.refused))).toBe('connect ECONNREFUSED 127.0.0.1:10260');
    expect(shortForm(pasted.stage, answerTo(pasted.stage))).toBe('$changeStream');
    expect(shortForm(pasted.unknown, null)).toBeNull();
    expect(shortForm('Error: login of bob failed', null)).toBeNull();
  });

  it('never holds a password', () => {
    const refused = 'connect ECONNREFUSED 127.0.0.1:10260 mongodb://bob:secret@localhost';
    expect(refused.length).toBeLessThan(80);
    expect(shortForm(refused, answerTo(refused))).toBe('connect ECONNREFUSED 127.0.0.1:10260');
    expect(shortForm('mongodb+srv://bob:se/cret@example.com', null)).toBeNull();
    expect(shortForm('mongosh --username bob --password secret', null)).toBeNull();
    expect(shortForm('docker run -e PASSWORD=secret', null)).toBeNull();
    expect(shortForm('change a password', null)).toBe('change a password');
  });
});

describe('the answers file', () => {
  const real = buildSearchAnswers();
  const realAnswers = prepareAnswers(real);

  it('stays small', async () => {
    const body = await GET().text();
    expect(JSON.parse(body)).toEqual(JSON.parse(JSON.stringify(real)));
    expect(gzipSync(body).length).toBeLessThan(30_000);
  });

  it('answers each of its names and aliases', () => {
    // No pages are needed to see whether there is an answer. A lone "$" is only the start of a name.
    const noPages = prepareIndex([]);
    const silent = real.names.flatMap(({ name, aliases = [] }) => [name, ...aliases])
      .filter((name) => name !== '$' && !ask(noPages, realAnswers, name).answer);
    expect(silent).toEqual([]);
  });

  it('links to each error with a search that finds it', () => {
    const idOf = (answer: Answer | null) => (answer?.type === 'error' ? answer.error.id : null);
    const wrong = realAnswers.errors.map(({ error }) => error).filter((error) => idOf(ask(index, realAnswers, queryFor(realAnswers, error)).answer) !== error.id);
    expect(wrong.map(({ title }) => title)).toEqual([]);
  });

  it('leads to pages that exist', () => {
    const targets = [...real.names.map(({ page }) => page), ...real.errors.map(({ page }) => page?.url)]
      .filter((url) => url !== undefined && url.startsWith('/')).map((url) => url!.split(/[?#]/)[0]);
    expect(targets.filter((url) => !urls.has(url))).toEqual([]);
  });

  it('has nothing to say about plain words', () => {
    for (const query of ['index', 'docker', 'install', 'python', 'kubernetes', 'connect', 'timeout', 'javascript', 'help', 'password']) {
      expect(ask(index, realAnswers, query).answer, query).toBeNull();
    }
  });
});
