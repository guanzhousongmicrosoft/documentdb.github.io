// Runs parsed queries against documents held in memory. mingo (MIT) supplies the
// query semantics; this file adds what the dot field needs: which documents
// matched, which were returned, and how a $group stage split them.
import { aggregate, Query, updateMany, updateOne } from "mingo";
import {
  DATABASE_NAME,
  newObjectId,
  parseStatement,
  QueryError,
  type Call,
  type Doc,
} from "./parse";
import { revive } from "./revive";

export { revive };

export type GroupRow = { key: string; label: string; value: number | null; ids: string[] };

export type Outcome = {
  /** What the results area shows */
  documents: Doc[] | null;
  value?: unknown;
  /** One plain sentence for the summary line and screen readers */
  summary: string;
  collection: string | null;
  matched: string[];
  returned: string[];
  rows: GroupRow[] | null;
  changed: boolean;
};

const MAX_ROWS = 24;
const WRITES = new Set(["insertOne", "insertMany", "updateOne", "updateMany", "deleteOne", "deleteMany"]);
const NEEDS_SERVER = new Set([
  "createIndex", "createIndexes", "getIndexes", "dropIndex", "explain", "drop", "watch",
  "mapReduce", "bulkWrite", "replaceOne", "findOneAndUpdate", "findOneAndReplace", "findOneAndDelete", "stats",
]);

const number = new Intl.NumberFormat("en-US");
const count = (value: number, noun: string) => `${number.format(value)} ${noun}${value === 1 ? "" : "s"}`;
export const idOf = (document: Doc) => String(document._id);

function requireObject(value: unknown, where: string): Doc {
  if (value === undefined) return {};
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new QueryError(`${where} takes a document in { }.`);
  }
  return value as Doc;
}

function groupKey(value: unknown) {
  return value === undefined || value === null ? "null" : JSON.stringify(value);
}

function groupLabel(value: unknown) {
  if (value === undefined || value === null) return "null";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") return Object.values(value).map(String).join(", ");
  return String(value);
}

/** Every value a path reaches. Like the server, it goes through the lists on the way. */
function valuesAt(value: unknown, path: string[]): unknown[] {
  if (path.length === 0) return value === undefined ? [] : Array.isArray(value) ? value : [value];
  if (value === null || typeof value !== "object") return [];
  const [name, ...rest] = path;
  if (Array.isArray(value) && !/^\d+$/.test(name)) return value.flatMap((entry) => valuesAt(entry, path));
  return valuesAt((value as Doc)[name], rest);
}

export class Database {
  private collections = new Map<string, Doc[]>();
  changed = false;

  constructor(private readonly source: Record<string, unknown[]>) {
    this.reset();
  }

  reset() {
    this.collections = new Map(
      Object.entries(this.source).map(([name, documents]) => [name, documents.map((entry) => revive(entry) as Doc)]),
    );
    this.changed = false;
  }

  documents(collection: string): Doc[] {
    return this.collections.get(collection) ?? [];
  }

  run(text: string): Outcome {
    const statement = parseStatement(text);
    if (statement.kind === "use") {
      return this.notice(
        statement.database === DATABASE_NAME
          ? `Already using ${DATABASE_NAME}.`
          : `This preview has one database, ${DATABASE_NAME}.`,
      );
    }
    if (statement.kind === "show") {
      const names = statement.what === "dbs" ? [DATABASE_NAME] : [...this.collections.keys()];
      return { ...this.notice(statement.what === "dbs" ? "1 database" : count(names.length, "collection")), value: names };
    }
    try {
      return this.collectionCall(statement.collection, statement.calls);
    } catch (error) {
      if (error instanceof QueryError) throw error;
      const operator = /\$[A-Za-z]+/.exec(error instanceof Error ? error.message : "")?.[0];
      throw new QueryError(
        operator
          ? `This preview cannot run ${operator}. A local database can: start one below and ask there.`
          : "This preview cannot run that query. Check the operators, or try it on a local database.",
      );
    }
  }

  private notice(summary: string): Outcome {
    return { documents: null, summary, collection: null, matched: [], returned: [], rows: null, changed: false };
  }

  private options() {
    return { collectionResolver: (name: string) => this.documents(name) };
  }

  private collectionCall(collection: string, calls: Call[]): Outcome {
    const [first, ...rest] = calls;
    if (NEEDS_SERVER.has(first.name)) {
      throw new QueryError(`This preview does not run ${first.name}(). A local database does: start one below and run it there.`);
    }
    if (!this.collections.has(collection) && !first.name.startsWith("insert")) {
      return {
        documents: [],
        summary: `There is no collection named ${collection} yet. This preview starts with stores.`,
        collection, matched: [], returned: [], rows: null, changed: false,
      };
    }
    if (WRITES.has(first.name)) return this.write(collection, first);

    const documents = this.documents(collection);
    const total = documents.length;
    const filterOf = (value: unknown) => requireObject(value, `${first.name}()`);
    const matching = (filter: Doc) => documents.filter((document) => new Query(filter, this.options()).test(document));

    switch (first.name) {
      case "find":
        return this.find(collection, documents, first, rest);
      case "findOne": {
        const filter = filterOf(first.args[0]);
        const found = new Query(filter, this.options())
          .find<Doc>(documents, requireObject(first.args[1], "findOne()")).limit(1).all();
        const id = found.length ? [idOf(documents.find((d) => new Query(filter, this.options()).test(d))!)] : [];
        return {
          documents: found,
          summary: found.length ? "1 document returned" : "No document matches",
          collection, matched: id, returned: id, rows: null, changed: false,
        };
      }
      case "aggregate":
        return this.aggregate(collection, documents, first, rest);
      case "countDocuments":
      case "count":
      case "estimatedDocumentCount": {
        const matched = first.name === "estimatedDocumentCount" ? documents : matching(filterOf(first.args[0]));
        return {
          documents: null, value: matched.length,
          summary: `${number.format(matched.length)} of ${count(total, "document")} match`,
          collection, matched: matched.map(idOf), returned: matched.map(idOf), rows: null, changed: false,
        };
      }
      case "distinct": {
        const [field, filter] = first.args;
        if (typeof field !== "string") throw new QueryError('distinct() takes a field name in quotes, as in distinct("company").');
        const matched = matching(filterOf(filter));
        const found = matched.flatMap((document) => valuesAt(document, field.split(".")).map((entry) => ({ entry })));
        const values = aggregate(found, [{ $group: { _id: "$entry" } }, { $sort: { _id: 1 } }], this.options())
          .map((entry) => entry._id);
        return {
          documents: null, value: values, summary: count(values.length, "distinct value"),
          collection, matched: matched.map(idOf), returned: matched.map(idOf), rows: null, changed: false,
        };
      }
      default:
        throw new QueryError(
          `This preview does not know ${first.name}(). Try find(), aggregate(), countDocuments(), distinct(), insertOne(), updateOne() or deleteOne().`,
        );
    }
  }

  private find(collection: string, documents: Doc[], call: Call, rest: Call[]): Outcome {
    const query = new Query(requireObject(call.args[0], "find()"), this.options());
    const matched = documents.filter((document) => query.test(document));
    let rows = matched;
    let counted = false;
    for (const { name, args } of rest) {
      if (name === "sort") {
        const order = requireObject(args[0], "sort()");
        rows = aggregate(rows, [{ $sort: order }], this.options()) as Doc[];
      } else if (name === "limit" || name === "skip") {
        const amount = args[0];
        if (typeof amount !== "number" || amount < 0) throw new QueryError(`${name}() takes a number, as in ${name}(5).`);
        rows = name === "limit" ? (amount === 0 ? rows : rows.slice(0, amount)) : rows.slice(amount);
      } else if (name === "count" || name === "size") {
        counted = true;
      } else if (name !== "pretty" && name !== "toArray") {
        throw new QueryError(
          NEEDS_SERVER.has(name)
            ? `This preview does not run ${name}(). A local database does: start one below and run it there.`
            : `This preview does not know ${name}() after find(). Try sort(), limit(), skip() or count().`,
        );
      }
    }
    const matchedIds = matched.map(idOf);
    if (counted) {
      return {
        documents: null, value: matched.length, summary: `${count(matched.length, "document")} ${matched.length === 1 ? "matches" : "match"}`,
        collection, matched: matchedIds, returned: matchedIds, rows: null, changed: false,
      };
    }
    const projection = call.args[1] === undefined ? null : requireObject(call.args[1], "The second argument of find()");
    const returned = projection && Object.keys(projection).length
      ? new Query({}, this.options()).find<Doc>(rows, projection).all()
      : rows;
    return {
      documents: returned,
      summary: rows.length < matched.length
        ? `${number.format(rows.length)} of ${count(matched.length, "matching document")} returned`
        : `${number.format(matched.length)} of ${count(documents.length, "document")} match`,
      collection, matched: matchedIds, returned: rows.map(idOf), rows: null, changed: false,
    };
  }

  private aggregate(collection: string, documents: Doc[], call: Call, rest: Call[]): Outcome {
    const pipeline = call.args[0] ?? [];
    if (!Array.isArray(pipeline)) throw new QueryError("aggregate() takes a list of stages in [ ].");
    const stages = pipeline.map((stage) => requireObject(stage, "Each stage"));
    for (const stage of stages) {
      const names = Object.keys(stage);
      if (names.length !== 1 || !names[0].startsWith("$")) {
        throw new QueryError("Each stage needs exactly one operator, as in { $match: { … } }.");
      }
      if (names[0] === "$out" || names[0] === "$merge") {
        throw new QueryError(`This preview does not write results with ${names[0]}. A local database does.`);
      }
    }
    if (rest.some(({ name }) => name !== "toArray" && name !== "pretty")) {
      throw new QueryError(`This preview does not know ${rest[0].name}() after aggregate().`);
    }

    let matched = documents;
    let position = 0;
    while (stages[position]?.$match !== undefined) {
      const query = new Query(requireObject(stages[position].$match, "$match"), this.options());
      matched = matched.filter((document) => query.test(document));
      position += 1;
    }
    const results = aggregate(matched, stages.slice(position), this.options()) as Doc[];
    const matchedIds = matched.map(idOf);
    const known = new Set(matchedIds);
    const kept = results.map((entry) => String(entry?._id)).filter((id) => known.has(id));
    const rows = this.groups(matched, stages, position, results);
    return {
      documents: results,
      summary: `${count(results.length, "result")} from ${count(matched.length, "document")}`,
      collection,
      matched: matchedIds,
      returned: rows ? rows.flatMap((row) => row.ids) : kept.length ? kept : matchedIds,
      rows,
      changed: false,
    };
  }

  /** Follows a $group (or its shorthand) back to the documents behind each result */
  private groups(matched: Doc[], stages: Doc[], position: number, results: Doc[]): GroupRow[] | null {
    const stage = stages[position];
    const expression = stage?.$group !== undefined ? (stage.$group as Doc)._id : stage?.$sortByCount;
    if (expression === undefined || results.length === 0 || results.length > MAX_ROWS) return null;

    const members = new Map<string, string[]>();
    for (const entry of aggregate(matched, [{ $project: { _id: 1, key: { $ifNull: [expression, null] } } }], this.options())) {
      const key = groupKey((entry as Doc).key);
      members.set(key, [...(members.get(key) ?? []), idOf(entry as Doc)]);
    }
    const sort = stages.slice(position + 1).find((later) => later.$sort)?.$sort as Doc | undefined;
    const measure = [...Object.keys(sort ?? {}), ...Object.keys(results[0]).reverse()]
      .find((name) => name !== "_id" && typeof results[0][name] === "number");
    const rows = results.map((entry) => {
      const key = groupKey(entry._id);
      const value = measure ? entry[measure] : null;
      return {
        key,
        label: groupLabel(entry._id),
        value: typeof value === "number" ? value : null,
        ids: members.get(key) ?? [],
      };
    });
    return rows.every((row) => row.ids.length) ? rows : null;
  }

  private write(collection: string, { name, args }: Call): Outcome {
    const documents = [...this.documents(collection)];
    const finish = (value: Doc, summary: string, touched: string[], next = documents): Outcome => {
      this.collections.set(collection, next);
      this.changed = true;
      return {
        documents: null, value, summary, collection,
        matched: touched, returned: touched, rows: null, changed: true,
      };
    };
    if (name === "insertOne" || name === "insertMany") {
      const list = name === "insertOne" ? [args[0]] : args[0];
      if (!Array.isArray(list) || list.length === 0) throw new QueryError("insertMany() takes a list of documents in [ ].");
      const existing = new Set(documents.map(idOf));
      const added = list.map((entry) => {
        if (entry === undefined) throw new QueryError(`${name}() needs a document to add, as in ${name}({ name: "Corner Shop" }).`);
        const document = { _id: newObjectId(), ...requireObject(entry, `${name}()`) } as Doc;
        if (existing.has(idOf(document))) throw new QueryError(`A document with _id "${idOf(document)}" already exists. Choose another _id.`);
        existing.add(idOf(document));
        return document;
      });
      documents.push(...added);
      const ids = added.map((document) => document._id);
      return finish(
        name === "insertOne" ? { acknowledged: true, insertedId: ids[0] } : { acknowledged: true, insertedIds: ids },
        `${count(added.length, "document")} added. ${collection} now holds ${number.format(documents.length)}.`,
        added.map(idOf),
      );
    }

    const query = new Query(requireObject(args[0], `${name}()`), this.options());
    const many = name.endsWith("Many");
    const hits = documents.filter((document) => query.test(document)).slice(0, many ? undefined : 1);
    const ids = hits.map(idOf);
    if (name.startsWith("delete")) {
      const gone = new Set(ids);
      return finish(
        { acknowledged: true, deletedCount: ids.length },
        `${count(ids.length, "document")} removed. ${collection} now holds ${number.format(documents.length - ids.length)}.`,
        [],
        documents.filter((document) => !gone.has(idOf(document))),
      );
    }

    if (args[1] === undefined) throw new QueryError(`${name}() needs a second document that says what to change, as in { $set: { … } }.`);
    const change = Array.isArray(args[1]) ? args[1] : requireObject(args[1], `The second argument of ${name}()`);
    if (!Array.isArray(change) && Object.keys(change).some((key) => !key.startsWith("$"))) {
      throw new QueryError("Say how to change the document with an operator, as in { $set: { … } }.");
    }
    const apply = many ? updateMany : updateOne;
    const { matchedCount, modifiedCount } = apply(
      documents, args[0] as Doc, change as never, { cloneMode: "deep" }, this.options(),
    );
    return finish(
      { acknowledged: true, matchedCount, modifiedCount },
      `${count(modifiedCount, "document")} changed`,
      ids,
    );
  }
}
