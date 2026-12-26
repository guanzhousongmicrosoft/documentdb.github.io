// Runs parsed queries against documents held in memory. mingo (MIT) supplies the
// query semantics; this file adds what the dot field needs: which documents
// matched, which were returned, and how a $group stage split them.
import { Aggregator } from "mingo/aggregator";
import { Context, evalExpr } from "mingo/core";
import * as accumulators from "mingo/operators/accumulator";
import * as expressions from "mingo/operators/expression";
import * as dateOperators from "mingo/operators/expression/date";
import * as stages from "mingo/operators/pipeline";
import * as projections from "mingo/operators/projection";
import * as conditions from "mingo/operators/query";
import * as windows from "mingo/operators/window";
import { Query } from "mingo/query";
import type { Options } from "mingo/types";
import { updateOne } from "mingo/updater";
import { mistyped } from "./operatorNames";
import {
  DATABASE_NAME,
  newObjectId,
  parseStatement,
  parseStatements,
  QueryError,
  Timestamp,
  type Call,
  type CollectionStatement,
  type Doc,
} from "./parse";
import { revive } from "./revive";

export { revive };

const duplicate = (document: Doc) =>
  new QueryError(`A document with _id "${idOf(document)}" already exists. Choose another _id.`);

export type GroupRow = { key: string; label: string; value: number | null; ids: string[] };
/** The names of the columns, taken from the query. `value` is null when the groups are only counted. */
export type GroupHeadings = { group: string; count: string; value: string | null };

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
  headings?: GroupHeadings;
  /** True when each result is a document of the collection, and not something computed from several */
  picked?: boolean;
  changed: boolean;
};

const MAX_ROWS = 24;
const WRITES = new Set([
  "insertOne", "insertMany", "updateOne", "updateMany", "update", "replaceOne", "deleteOne", "deleteMany",
]);
const FIND_AND_WRITE = new Set(["findOneAndUpdate", "findOneAndReplace", "findOneAndDelete", "findAndModify"]);
/** Cursor settings that change how an answer travels, not what it is */
const NO_EFFECT = new Set(["pretty", "toArray", "batchSize", "maxTimeMS", "comment", "allowDiskUse"]);
const NEEDS_SERVER = new Set([
  "createIndex", "createIndexes", "getIndexes", "dropIndex", "explain", "drop", "watch",
  "mapReduce", "bulkWrite", "stats", "validate", "hideIndex", "unhideIndex", "renameCollection",
]);

const valueAt = (document: Doc, path: string) =>
  path.split(".").reduce<unknown>((value, name) => (value as Doc | undefined)?.[name], document);

/** A point stored as [x, y] or as a document. Like the server, it reads the first two numbers in order. */
function pointOf(value: unknown): [number, number] | null {
  const [x, y] = value !== null && typeof value === "object" ? Object.values(value) : [];
  return typeof x === "number" && typeof y === "number" ? [x, y] : null;
}

/** The angle between two places on a sphere, in radians */
function angle([lonA, latA]: [number, number], [lonB, latB]: [number, number]) {
  const radians = Math.PI / 180;
  const across = Math.sin(((lonB - lonA) * radians) / 2) ** 2;
  const along = Math.sin(((latB - latA) * radians) / 2) ** 2;
  return 2 * Math.asin(Math.sqrt(along + Math.cos(latA * radians) * Math.cos(latB * radians) * across));
}

type Corners = [[number, number], [number, number]];
type Circle = [[number, number], number];

type EvalOptions = Parameters<typeof evalExpr>[2];

const sameValue = (a: unknown, b: unknown) => typeof a === typeof b && JSON.stringify(a) === JSON.stringify(b);

/** Whether a path reaches one of the listed values, through any number of nested lists */
function reaches(document: Doc, path: string, listed: unknown[]) {
  const found = endsOf(document, path.split(".")).flatMap((end) => (Array.isArray(end) ? [...end, end] : [end]));
  if (found.length === 0) found.push(null);
  return found.some((value) => listed.some((entry) =>
    entry instanceof RegExp ? typeof value === "string" && entry.test(value) : sameValue(value, entry)));
}

/** Rounds to a number of decimal places, with halves going to the even neighbour */
function places(document: unknown, value: unknown, options: EvalOptions, round: (scaled: number) => number) {
  const [amount, digits = 0] = [evalExpr(document, value, options)].flat() as number[];
  if (typeof amount !== "number") return null;
  const scale = 10 ** digits;
  return round(amount * scale) / scale;
}

function halfToEven(value: number) {
  const nearest = Math.round(value);
  return Math.abs(value % 1) === 0.5 && nearest % 2 !== 0 ? nearest - 1 : nearest;
}

/** The server reads the time in a timestamp wherever it expects a date */
const datesFromTimestamps = Object.fromEntries(
  Object.entries(dateOperators as Record<string, (document: never, value: never, options: EvalOptions) => unknown>).map(([name, operator]) => [
    name,
    (document: unknown, value: unknown, options: EvalOptions) => {
      const named = value !== null && typeof value === "object" && "date" in value;
      const date = named ? evalExpr(document, value.date, options) : null;
      const plain = named ? null : evalExpr(document, value, options);
      const read = (time: unknown) => (time instanceof Timestamp ? new Date(time.t * 1000) : null);
      const replaced = named ? read(date) && { ...value, date: read(date) } : read(plain);
      return operator(document as never, (replaced ?? value) as never, options);
    },
  ]),
);

const { $bottom, $top } = accumulators;

// mingo's operators, with those it leaves out or answers differently than DocumentDB,
// as far as the documentation's examples use them
const OPERATORS = Context.init({
  pipeline: stages,
  projection: projections,
  window: windows,
  accumulator: {
    ...accumulators,
    // mingo wraps the one result in a list
    $top: (...given: Parameters<typeof $top>) => ($top(...given) as unknown[])[0],
    $bottom: (...given: Parameters<typeof $bottom>) => ($bottom(...given) as unknown[])[0],
  },
  query: {
    ...conditions,
    $in: (path: string, listed: unknown[]) => (document: Doc) => reaches(document, path, listed),
    $nin: (path: string, listed: unknown[]) => (document: Doc) => !reaches(document, path, listed),
    $elemMatch: (path: string, condition: Doc) => {
      const plain = Object.keys(condition).every((key) => key.startsWith("$") && !["$and", "$or", "$nor"].includes(key));
      const query = new Query(plain ? { entry: condition } : condition, { context: OPERATORS });
      return (document: Doc) => endsOf(document, path.split(".")).some((end) =>
        Array.isArray(end) && end.some((entry) => query.test(plain ? { entry } : entry as Doc)));
    },
    $geoWithin: (path: string, shape: unknown) => {
      const { $box, $center, $centerSphere, ...others } = shape as { $box?: Corners; $center?: Circle; $centerSphere?: Circle };
      if (Object.keys(others).length) throw new Error("$geoWithin with a $geometry");
      return (document: Doc) => {
        const point = pointOf(valueAt(document, path));
        if (!point) return false;
        if ($box) return point.every((value, axis) => value >= $box[0][axis] && value <= $box[1][axis]);
        if ($center) return Math.hypot(point[0] - $center[0][0], point[1] - $center[0][1]) <= $center[1];
        return $centerSphere !== undefined && angle(point, $centerSphere[0]) <= $centerSphere[1];
      };
    },
  },
  expression: {
    ...expressions,
    ...datesFromTimestamps,
    $round: (document: unknown, value: unknown, options: EvalOptions) => places(document, value, options, halfToEven),
    $trunc: (document: unknown, value: unknown, options: EvalOptions) => places(document, value, options, Math.trunc),
    $tsSecond: (document: unknown, value: unknown, options: EvalOptions) => {
      const time = evalExpr(document, value, options);
      return time instanceof Timestamp ? time.t : null;
    },
    $tsIncrement: (document: unknown, value: unknown, options: EvalOptions) => {
      const time = evalExpr(document, value, options);
      return time instanceof Timestamp ? time.i : null;
    },
  },
} as unknown as Parameters<typeof Context.init>[0]);

const aggregate = (documents: Doc[], pipeline: Doc[], options: Partial<Options>) =>
  new Aggregator(pipeline as ConstructorParameters<typeof Aggregator>[0], options).run(documents) as Doc[];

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

/** What a path ends at. Like the server, it goes through the lists on the way, so there can be several ends. */
function endsOf(value: unknown, path: string[]): unknown[] {
  if (path.length === 0) return value === undefined ? [] : [value];
  if (value === null || typeof value !== "object") return [];
  const [name, ...rest] = path;
  if (Array.isArray(value) && !/^\d+$/.test(name)) return value.flatMap((entry) => endsOf(entry, path));
  return endsOf((value as Doc)[name], rest);
}

/** Every value a path reaches, with the entries of a list one by one */
const valuesAt = (value: unknown, path: string[]) => endsOf(value, path).flat();

// Revived values hold no references to the original, so this doubles as a deep copy
const copyOf = (document: Doc) => revive(document) as Doc;

/** $bucket as the $group it stands for. mingo's own version puts a value on a boundary into the lower bucket. */
function bucketsAsGroups(stage: Doc): Doc[] {
  const bucket = stage.$bucket as { groupBy: unknown; boundaries: unknown[]; default?: unknown; output?: Doc } | undefined;
  if (!Array.isArray(bucket?.boundaries) || Object.keys(stage).length !== 1) return [stage];
  const { groupBy, boundaries, output = { count: { $sum: 1 } } } = bucket;
  if (!("default" in bucket)) throw new Error("$bucket without a default");
  const branches = boundaries.slice(1).map((end, index) => ({
    case: { $and: [{ $gte: [groupBy, boundaries[index]] }, { $lt: [groupBy, end] }] },
    then: boundaries[index],
  }));
  return [{ $group: { _id: { $switch: { branches, default: bucket.default } }, ...output } }, { $sort: { _id: 1 } }];
}

/** The options of find() as the calls they stand for. The server sorts and skips before it limits. */
function cursorCalls({ args }: Call): Call[] {
  const options = requireObject(args[2], "The third argument of find()");
  return ["sort", "skip", "limit"].filter((name) => options[name] !== undefined).map((name) => ({ name, args: [options[name]] }));
}

/** The place of the first entry of a list that the filter matches, or -1 */
function firstMatch(document: Doc, filter: Doc, list: string) {
  const entries = valueAt(document, list);
  const conditions = Object.entries(filter)
    .filter(([key]) => key === list || key.startsWith(`${list}.`))
    .map(([key, value]) => ({ [`list${key.slice(list.length)}`]: value }));
  if (!Array.isArray(entries) || conditions.length === 0) return -1;
  return entries.findIndex((entry) => conditions.every((condition) => new Query(condition, { context: OPERATORS }).test({ list: [entry] })));
}

/** A projection such as { "events.$": 1 } keeps the first entry of the list that the filter matched */
function projected(documents: Doc[], projection: Doc, filter: Doc, options: Partial<Options>): Doc[] {
  const lists = Object.keys(projection).filter((path) => path.endsWith(".$")).map((path) => path.slice(0, -2));
  const plain = Object.fromEntries(Object.entries(projection).map(([path, value]) => [path.replace(/\.\$$/, ""), value]));
  const cut = documents.map((document) => {
    if (lists.length === 0) return document;
    const copy = copyOf(document);
    for (const list of lists) {
      const index = firstMatch(copy, filter, list);
      const path = list.split(".");
      const parent = path.length > 1 ? valueAt(copy, path.slice(0, -1).join(".")) : copy;
      if (index !== -1) (parent as Doc)[path[path.length - 1]] = [(valueAt(copy, list) as unknown[])[index]];
    }
    return copy;
  });
  return new Query({}, options).find<Doc>(cut, plain).all();
}

/** Replaces the positional `$` of an update with the place of the first list entry the filter matches */
function placed(change: Doc, filter: Doc, document: Doc): Doc {
  if (!/\.\$[."]/.test(JSON.stringify(change))) return change;
  const place = (path: string) => {
    const [list, rest] = path.split(/\.\$(?=\.|$)/);
    if (rest === undefined) return path;
    const index = firstMatch(document, filter, list);
    if (index === -1) throw new QueryError(`The filter has to name “${list}”, so that the $ in “${path}” stands for one of its entries.`);
    return `${list}.${index}${rest}`;
  };
  return Object.fromEntries(Object.entries(change).map(([operator, fields]) => [
    operator,
    Object.fromEntries(Object.entries(fields as Doc).map(([path, value]) => [place(path), value])),
  ]));
}

/** Writes out two operators as the server applies them: the current time as a timestamp, and the product with a missing field */
function settled({ $currentDate, $mul, ...change }: Doc, document: Doc): Doc {
  const set: Doc = {};
  const pick = (fields: unknown, take: (path: string, value: unknown) => unknown) =>
    Object.fromEntries(Object.entries((fields ?? {}) as Doc).filter(([path, value]) => {
      const written = take(path, value);
      if (written !== undefined) set[path] = written;
      return written === undefined;
    }));
  const dates = pick($currentDate, (_, value) =>
    (value as Doc)?.$type === "timestamp" ? new Timestamp(Math.floor(Date.now() / 1000), 1) : undefined);
  const products = pick($mul, (path) =>
    !path.includes("$") && valueAt(document, path) === undefined ? 0 : undefined);
  return {
    ...change,
    ...(Object.keys(dates).length ? { $currentDate: dates } : {}),
    ...(Object.keys(products).length ? { $mul: products } : {}),
    ...(Object.keys(set).length ? { $set: { ...(change.$set as Doc), ...set } } : {}),
  };
}

/** The fields that an upsert takes from its filter: plain values and $eq */
function fieldsOf(filter: Doc): Doc {
  const fields: Doc = {};
  for (const [key, value] of Object.entries(filter)) {
    if (key === "$and" && Array.isArray(value)) value.forEach((entry) => Object.assign(fields, fieldsOf(entry as Doc)));
    if (key.startsWith("$")) continue;
    const operators = value !== null && typeof value === "object" && Object.keys(value).some((name) => name.startsWith("$"));
    if (!operators) fields[key] = value;
    else if ("$eq" in (value as Doc)) fields[key] = (value as Doc).$eq;
  }
  return fields;
}

export class Database {
  // Stored documents are never changed in place, so copies of the database can share them
  private collections: Map<string, Doc[]>;
  private pristine: Map<string, Doc[]>;
  changed = false;

  constructor(source: Record<string, unknown[]>) {
    this.pristine = new Map(
      Object.entries(source).map(([name, documents]) => [name, documents.map((entry) => revive(entry) as Doc)]),
    );
    this.collections = new Map(this.pristine);
  }

  /** A second database with the same starting data. Writes to one do not show in the other. */
  fork(): Database {
    const copy = new Database({});
    copy.pristine = this.pristine;
    copy.reset();
    return copy;
  }

  reset() {
    this.collections = new Map(this.pristine);
    this.changed = false;
  }

  has(collection: string) {
    return this.collections.has(collection);
  }

  /** Puts documents in place without counting as a change */
  add(collection: string, documents: Doc[]) {
    this.collections.set(collection, documents);
  }

  drop(collection: string) {
    this.collections.delete(collection);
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
    return this.answer(statement, text);
  }

  /** Runs queries that follow each other, and returns the answer to each */
  runAll(text: string): Outcome[] {
    return parseStatements(text).map((statement, index, all) => {
      // An index on the way to a query changes how fast the answer comes, not what it is
      const indexes = /^createIndex(es)?$/.test(statement.calls[0].name);
      return indexes && index < all.length - 1
        ? this.notice("Skipped the index, which would not change the answer.")
        : this.answer(statement, text);
    });
  }

  private answer({ collection, calls }: CollectionStatement, text: string): Outcome {
    try {
      return this.collectionCall(collection, calls);
    } catch (error) {
      if (error instanceof QueryError) throw error;
      const operator = /\$[A-Za-z]+/.exec(error instanceof Error ? error.message : "")?.[0];
      // Most often that is a slip of the finger, not a gap in the preview
      const mistake = operator && mistyped(operator);
      if (mistake) throw new QueryError(mistake, new RegExp(`\\${operator}\\b`).exec(text)?.index);
      throw new QueryError(
        operator
          ? `This preview cannot run ${operator}. A database on your machine can.`
          : "This preview cannot run that query. Check the operators, or try it on a database on your machine.",
      );
    }
  }

  private notice(summary: string): Outcome {
    return { documents: null, summary, collection: null, matched: [], returned: [], rows: null, changed: false };
  }

  private options() {
    return { context: OPERATORS, collectionResolver: (name: string) => this.documents(name).map(copyOf) };
  }

  private collectionCall(collection: string, calls: Call[]): Outcome {
    const [first, ...rest] = calls;
    if (NEEDS_SERVER.has(first.name)) {
      throw new QueryError(`This preview does not run ${first.name}(). A database on your machine does.`);
    }
    const creates = first.name.startsWith("insert") || (first.args[2] as Doc | undefined)?.upsert === true;
    if (!this.collections.has(collection) && !creates) {
      return {
        documents: [],
        summary: `There is no collection named ${collection} yet. This preview starts with stores.`,
        collection, matched: [], returned: [], rows: null, changed: false,
      };
    }
    if (WRITES.has(first.name)) return this.write(collection, first);
    if (FIND_AND_WRITE.has(first.name)) return this.findAndWrite(collection, first);

    const documents = this.documents(collection);
    const total = documents.length;
    const filterOf = (value: unknown) => requireObject(value, `${first.name}()`);
    const matching = (filter: Doc) => documents.filter((document) => new Query(filter, this.options()).test(document));

    switch (first.name) {
      case "find":
        return this.find(collection, documents, first, [...cursorCalls(first), ...rest]);
      case "findOne": {
        const filter = filterOf(first.args[0]);
        const found = new Query(filter, this.options())
          .find<Doc>(documents, requireObject(first.args[1], "findOne()")).limit(1).all();
        const id = found.length ? [idOf(documents.find((d) => new Query(filter, this.options()).test(d))!)] : [];
        return {
          documents: found,
          summary: found.length ? "1 document returned" : "No document matches",
          collection, matched: id, returned: id, rows: null, picked: true, changed: false,
        };
      }
      case "aggregate":
        return this.aggregate(collection, documents, first, rest);
      case "countDocuments":
      case "count":
      case "estimatedDocumentCount": {
        const { skip = 0, limit } = requireObject(first.args[1], `The second argument of ${first.name}()`) as { skip?: number; limit?: number };
        const found = first.name === "estimatedDocumentCount" ? documents : matching(filterOf(first.args[0]));
        const matched = skip || limit ? found.slice(skip, limit ? skip + limit : undefined) : found;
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
    let projection = call.args[1] === undefined ? null : requireObject(call.args[1], "The second argument of find()");
    for (const { name, args } of rest) {
      if (name === "sort") {
        const order = requireObject(args[0], "sort()");
        rows = "$natural" in order
          ? (order.$natural === -1 ? [...rows].reverse() : rows)
          : aggregate(rows, [{ $sort: order }], this.options()) as Doc[];
      } else if (name === "limit" || name === "skip") {
        const amount = args[0];
        if (typeof amount !== "number" || amount < 0) throw new QueryError(`${name}() takes a number, as in ${name}(5).`);
        rows = name === "limit" ? (amount === 0 ? rows : rows.slice(0, amount)) : rows.slice(amount);
      } else if (name === "count" || name === "size") {
        counted = true;
      } else if (name === "projection") {
        projection = requireObject(args[0], "projection()");
      } else if (!NO_EFFECT.has(name)) {
        throw new QueryError(
          NEEDS_SERVER.has(name)
            ? `This preview does not run ${name}(). A database on your machine does.`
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
    const returned = projection && Object.keys(projection).length
      ? projected(rows, projection, requireObject(call.args[0], "find()"), this.options())
      : rows;
    return {
      documents: returned,
      summary: rows.length < matched.length
        ? `${number.format(rows.length)} of ${count(matched.length, "matching document")} returned`
        : `${number.format(matched.length)} of ${count(documents.length, "document")} match`,
      collection, matched: matchedIds, returned: rows.map(idOf), rows: null, picked: true, changed: false,
    };
  }

  private aggregate(collection: string, documents: Doc[], call: Call, rest: Call[]): Outcome {
    const pipeline = call.args[0] ?? [];
    if (!Array.isArray(pipeline)) throw new QueryError("aggregate() takes a list of stages in [ ].");
    const stages = pipeline.map((stage) => requireObject(stage, "Each stage")).flatMap(bucketsAsGroups);
    for (const stage of stages) {
      const names = Object.keys(stage);
      if (names.length !== 1 || !names[0].startsWith("$")) {
        throw new QueryError("Each stage needs exactly one operator, as in { $match: { … } }.");
      }
      if (names[0] === "$out" || names[0] === "$merge") {
        throw new QueryError(`This preview does not write results with ${names[0]}. A local database does.`);
      }
    }
    if (rest.some(({ name }) => !NO_EFFECT.has(name))) {
      throw new QueryError(`This preview does not know ${rest[0].name}() after aggregate().`);
    }

    let matched = documents;
    let position = 0;
    while (stages[position]?.$match !== undefined) {
      const query = new Query(requireObject(stages[position].$match, "$match"), this.options());
      matched = matched.filter((document) => query.test(document));
      position += 1;
    }
    const results = stages.length > position
      // Stages such as $addFields write into the documents they get
      ? aggregate(matched.map(copyOf), stages.slice(position), this.options()) as Doc[]
      : matched;
    const matchedIds = matched.map(idOf);
    const known = new Set(matchedIds);
    const kept = results.map((entry) => String(entry?._id)).filter((id) => known.has(id));
    const groups = this.groups(collection, matched, stages, position, results);
    const rows = groups?.rows ?? null;
    return {
      documents: results,
      summary: `${count(results.length, "result")} from ${count(matched.length, "document")}`,
      collection,
      matched: matchedIds,
      returned: rows ? rows.flatMap((row) => row.ids) : kept.length ? kept : matchedIds,
      rows,
      headings: groups?.headings,
      picked: kept.length === results.length,
      changed: false,
    };
  }

  /** Follows a $group (or its shorthand) back to the documents behind each result */
  private groups(collection: string, matched: Doc[], stages: Doc[], position: number, results: Doc[]) {
    const stage = stages[position];
    const expression = stage?.$group !== undefined ? (stage.$group as Doc)._id : stage?.$sortByCount;
    if (expression === undefined || results.length === 0 || results.length > MAX_ROWS) return null;

    const members = new Map<string, string[]>();
    for (const entry of aggregate(matched, [{ $project: { _id: 1, key: { $ifNull: [expression, null] } } }], this.options())) {
      const key = groupKey((entry as Doc).key);
      members.set(key, [...(members.get(key) ?? []), idOf(entry as Doc)]);
    }
    const ids = results.map((entry) => members.get(groupKey(entry._id)) ?? []);
    if (ids.some((list) => list.length === 0)) return null;

    const names = Object.keys(results[0]).filter((name) => name !== "_id" && typeof results[0][name] === "number");
    // Every row says how many documents it has, so a field that counts them needs no column of its own
    const counted = names.find((name) => results.every((entry, index) => entry[name] === ids[index].length));
    const sort = stages.slice(position + 1).find((later) => later.$sort)?.$sort as Doc | undefined;
    const measure = [...Object.keys(sort ?? {}), ...names.reverse()].find((name) => name !== counted && names.includes(name));
    const rows = results.map((entry, index): GroupRow => {
      const value = measure === undefined ? null : entry[measure];
      return {
        key: groupKey(entry._id),
        label: groupLabel(entry._id),
        value: typeof value === "number" ? value : null,
        ids: ids[index],
      };
    });
    const path = typeof expression === "string" && expression.startsWith("$") ? expression.slice(1) : "_id";
    return { rows, headings: { group: path, count: counted ?? collection, value: measure ?? null } };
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
        if (existing.has(idOf(document))) throw duplicate(document);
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

    const filter = requireObject(args[0], `${name}()`);
    const options = requireObject(args[2], `The third argument of ${name}()`);
    const many = name.endsWith("Many") || options.multi === true;
    const query = new Query(filter, this.options());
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
    const change = this.changeOf(args[1], name === "replaceOne", name);
    if (hits.length === 0 && options.upsert === true) {
      const added = this.upserted(filter, change, options);
      if (documents.some((document) => idOf(document) === idOf(added))) throw duplicate(added);
      documents.push(added);
      return finish(
        { acknowledged: true, insertedId: added._id, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 },
        `No document matched, so 1 was added. ${collection} now holds ${number.format(documents.length)}.`,
        [idOf(added)],
      );
    }
    let modifiedCount = 0;
    for (const hit of hits) {
      const next = this.changedCopy(hit, filter, change, options);
      if (JSON.stringify(next) === JSON.stringify(hit)) continue;
      modifiedCount += 1;
      documents[documents.indexOf(hit)] = next;
    }
    return finish(
      { acknowledged: true, matchedCount: hits.length, modifiedCount },
      hits.length === 0 ? "No document matches, so nothing changed" : `${count(modifiedCount, "document")} changed`,
      ids,
    );
  }

  /** The changes of an update, checked. A replacement is one without operators. */
  private changeOf(value: unknown, replaces: boolean, name: string): Doc | Doc[] {
    if (Array.isArray(value)) return value as Doc[];
    const change = requireObject(value, `The second argument of ${name}()`);
    if (replaces) return [{ $replaceWith: { $literal: change } }];
    if (Object.keys(change).some((key) => !key.startsWith("$"))) {
      throw new QueryError("Say how to change the document with an operator, as in { $set: { … } }.");
    }
    return change;
  }

  private changedCopy(document: Doc, filter: Doc, change: Doc | Doc[], { arrayFilters }: Doc, inserts = false): Doc {
    const copy = [copyOf(document)];
    let modifier = change;
    if (!Array.isArray(modifier)) {
      // Fields for new documents only matter when there is one
      const { $setOnInsert, ...rest } = modifier;
      modifier = inserts && $setOnInsert ? { ...rest, $set: { ...(rest.$set as Doc), ...($setOnInsert as Doc) } } : rest;
      if (Object.keys(modifier).length === 0) return copy[0];
      modifier = settled(placed(modifier, filter, document), document);
    }
    const config = { cloneMode: "deep", arrayFilters } as Parameters<typeof updateOne>[3];
    updateOne(copy, {}, modifier as never, config, this.options());
    return "_id" in copy[0] ? copy[0] : { _id: document._id, ...copy[0] };
  }

  private upserted(filter: Doc, change: Doc | Doc[], options: Doc): Doc {
    const { _id: named, ...fields } = fieldsOf(filter);
    const first = updateOne as (documents: Doc[], condition: Doc, modifier: never) => unknown;
    const start: Doc[] = [{}];
    if (Object.keys(fields).length) first(start, {}, { $set: fields } as never);
    const { _id: chosen, ...inserts } = Array.isArray(change) ? {} as Doc : (change.$setOnInsert ?? {}) as Doc;
    const rest = chosen === undefined || Array.isArray(change) ? change : { ...change, $setOnInsert: inserts };
    const id = named ?? chosen ?? newObjectId();
    return this.changedCopy({ _id: id, ...start[0] }, filter, rest, options, true);
  }

  /** The calls that change one document and return it */
  private findAndWrite(collection: string, { name, args }: Call): Outcome {
    const spec = name === "findAndModify" ? requireObject(args[0], "findAndModify()") : null;
    const removes = name === "findOneAndDelete" || spec?.remove === true;
    const filter = requireObject(spec ? spec.query : args[0], `${name}()`);
    const options = spec ?? requireObject(args[removes ? 1 : 2], `The options of ${name}()`);
    const after = options.new === true || options.returnNewDocument === true || options.returnDocument === "after";
    const change = removes ? null : spec ? spec.update : args[1];

    const before = this.find(collection, this.documents(collection), { name: "find", args: [filter] }, [
      ...(options.sort ? [{ name: "sort", args: [options.sort] }] : []), { name: "limit", args: [1] },
    ]).documents![0] as Doc | undefined;
    const target = before ? { _id: before._id } : filter;
    const written = this.write(collection, removes
      ? { name: "deleteOne", args: [target] }
      : { name: name === "findOneAndReplace" ? "replaceOne" : "updateOne", args: [{ ...filter, ...target }, change, options] });
    const [id] = written.returned;
    const shown = after ? this.documents(collection).find((document) => idOf(document) === id) : before;
    const projection = requireObject(options.projection ?? options.fields, "projection");
    const documents = shown ? new Query({}, this.options()).find<Doc>([shown], projection).all() : [];
    return {
      ...written,
      documents: null,
      value: documents[0] ?? null,
      summary: !before && !shown
        ? `${written.summary}. The answer is null`
        : removes ? "1 document removed and returned" : `1 document changed, returned as it was ${after ? "after" : "before"} the change`,
    };
  }
}
