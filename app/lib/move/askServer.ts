import { CONTAINER, quote, type Terminal } from "../quickStart";
import { stateOrder, worst } from "../support/find";
import type { SupportEntry, SupportKind } from "../support/types";
import type { Obstacle, ServerReport, Use } from "./types";

/** For mongosh, or the shell of Compass, connected to the old MongoDB. It prints one line for readServerAnswer. */
export const serverQuestion = String.raw`// Reads only counters, sizes, options and indexes. Changes nothing.
{
  const read = (f) => { try { return f() || 0 } catch (e) { return e.codeName || e.message } };
  const s = read(() => db.serverStatus()), m = s.metrics || {};
  const used = EJSON.stringify([s.uptime, m.commands, m.aggStageCounters, m.operatorCounters], (k, v) => (v?.total ?? v) || undefined);
  const odd = (c) => /capped|series|cluster|crypt|collat|hidden|\*\*|text|2d|geo|js/.test(JSON.stringify(c));
  const dbs = db.getMongo().getDBNames().map((n) => {
    const d = db.getSiblingDB(n), s = read(() => d.stats());
    const row = (c) => [c.name, c.options, read(() => d.getCollection(c.name).getIndexes())];
    return [n, s.collections, s.views, s.objects, s.dataSize, read(() => d.getCollectionInfos().map(row).filter(odd))];
  });
  print(EJSON.stringify({ mongodb: db.version(), used: JSON.parse(used), dbs }));
}`;

type Values = Record<string, unknown>;
type Counts = Record<string, number>;

/** A collection with something in its options or indexes that needs a closer look */
export type Unusual = {
  collection: string;
  options: Values;
  /** All its indexes. Missing when the account may not list them. */
  indexes?: Values[];
};

export type ServerAnswer = {
  version: string;
  seconds?: number;
  /** Counters above zero. Missing when they cannot be read. */
  commands?: Counts;
  stages?: Counts;
  /** By group, such as match. A group is missing when this version does not count it. */
  operators?: Record<string, Counts>;
  databases: { name: string; collections?: number; documents?: number; bytes?: number; unusual?: Unusual[] }[];
};

// ---------------------------------------------------------------------------
// Reading what people paste

const isObject = (value: unknown): value is Values => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";

/** Extended JSON writes a number that is too large for JavaScript as an object */
function toNumber(value: unknown): number | undefined {
  const [text] = isObject(value) ? Object.values(value) : [value];
  const number = typeof text === "number" ? text : isText(text) && text.trim() ? Number(text) : NaN;
  return Number.isFinite(number) ? number : undefined;
}

function toCounts(value: unknown): Counts | undefined {
  if (!isObject(value)) return undefined;
  return Object.fromEntries(Object.entries(value).flatMap(([name, count]) => {
    const total = isObject(count) && Object.keys(count).length !== 1 ? undefined : toNumber(count);
    return total && total > 0 ? [[name, total]] : [];
  }));
}

/** The text from the first bracket to the one that closes it */
function firstObject(text: string): string | undefined {
  let depth = 0;
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (char === "\\") i += 1;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{" || char === "[") depth += 1;
    else if (char === "}" || char === "]") {
      depth -= 1;
      if (depth === 0) return text.slice(0, i + 1);
    }
  }
  return undefined;
}

function parse(text: string): unknown {
  const [, slashes, quote] = /^\{\s*(\\*)(.)/.exec(text) ?? [];
  let plain = text.replace(/\u001b\[[\d;]*m/g, "");
  if (quote !== '"') plain = plain.replace(/[“”]/g, '"');
  if (slashes) plain = plain.replace(/\\(.)/g, "$1");
  // A terminal breaks the long line. A mail puts a mark in front of each part.
  for (const lineBreak of [/[\r\n]+/g, /[ \t]*[\r\n]+[\s>|]*/g]) {
    const json = firstObject(plain.replace(lineBreak, ""));
    try {
      if (json) return JSON.parse(json);
    } catch {
      // The next way may read it
    }
  }
  return undefined;
}

function toUnusual(row: unknown): Unusual[] {
  if (!Array.isArray(row)) return [];
  const [collection, options, indexes] = row as unknown[];
  // Behind each time series collection stands a system.buckets
  if (!isText(collection) || (collection.startsWith("system.") && collection !== "system.js")) return [];
  const known = isObject(options) ? options : {};
  if (known.viewOn) return [{ collection, options: known, indexes: [] }];
  return [{ collection, options: known, indexes: Array.isArray(indexes) ? indexes.filter(isObject) : undefined }];
}

function toAnswer(value: unknown): ServerAnswer | null {
  if (!isObject(value)) return null;
  const { mongodb: version, used, dbs } = value;
  if (!isText(version) || !/^\d+\.\d+/.test(version) || !Array.isArray(used) || !Array.isArray(dbs)) return null;
  const [seconds, commands, stages, operators] = used as unknown[];
  return {
    version,
    seconds: toNumber(seconds),
    commands: toCounts(commands),
    stages: toCounts(stages),
    operators: isObject(operators)
      ? Object.fromEntries(Object.entries(operators).flatMap(([group, counts]) => (isObject(counts) ? [[group, toCounts(counts)!]] : [])))
      : undefined,
    databases: dbs.flatMap((row) => {
      if (!Array.isArray(row) || !isText(row[0]) || /^(admin|config|local)$/.test(row[0])) return [];
      const [name, collections, views, documents, bytes, rows] = row as [string, ...unknown[]];
      const counted = toNumber(collections);
      // The server counts its own collections too. One of them, system.views, exists as soon as there is a view.
      const own = (Array.isArray(rows) ? rows : []).filter((one) => Array.isArray(one) && /^system\.(js|profile)$/.test(String(one[0]))).length;
      return [{
        name,
        collections: counted && Math.max(0, counted - own - (toNumber(views) ? 1 : 0)),
        documents: toNumber(documents),
        bytes: toNumber(bytes),
        unusual: Array.isArray(rows) ? rows.flatMap(toUnusual) : undefined,
      }];
    }),
  };
}

/** Finds the line of serverQuestion in a pasted text, also with the prompt, quotes or line breaks around it */
export function readServerAnswer(text: string): ServerAnswer | null {
  for (const { index } of [...text.matchAll(/\{\s*\\*["“”]mongodb\\*["“”]\s*:/g)].reverse()) {
    const answer = toAnswer(parse(text.slice(index)));
    if (answer) return answer;
  }
  return null;
}

// ---------------------------------------------------------------------------
// What the apps use

/**
 * MongoDB counts every command. On a quiet server nearly all of them come from drivers, from tools such as mongosh,
 * mongodump and monitoring, and from the server itself: hello, ping, saslContinue, serverStatus, getParameter.
 * What an app sends is the shorter list.
 */
const appCommands = new Set([
  "aggregate", "count", "distinct", "find", "mapReduce", "group", "geoNear", "geoSearch", "parallelCollectionScan", "filemd5", "eval",
  "insert", "update", "delete", "findAndModify", "bulkWrite", "getLastError", "commitTransaction", "abortTransaction",
  "create", "collMod", "drop", "dropDatabase", "renameCollection", "convertToCapped", "cloneCollectionAsCapped", "validate", "compact",
  "createIndexes", "dropIndexes", "reIndex", "createSearchIndexes", "updateSearchIndex", "dropSearchIndex",
  "createUser", "updateUser", "dropUser", "grantRolesToUser", "revokeRolesFromUser",
  "createRole", "updateRole", "dropRole", "grantRolesToRole", "revokeRolesFromRole", "grantPrivilegesToRole", "revokePrivilegesFromRole",
  "planCacheClear", "planCacheClearFilters", "planCacheSetFilter", "setQuerySettings", "removeQuerySettings",
]);

/** Stages of tools and of the server. MongoDB 8.0 runs $collStats about three times a second by itself. */
const toolStages = new Set([
  "$collStats", "$currentOp", "$indexStats", "$listCatalog", "$listClusterCatalog", "$listCachedAndActiveUsers", "$listLocalSessions",
  "$listSampledQueries", "$listSearchIndexes", "$listSessions", "$mergeCursors", "$operationMetrics", "$planCacheStats", "$querySettings",
  "$queryStats", "$queue", "$setMetadata", "$setVariableFromSubPipeline", "$shardedDataDistribution", "$backupCursor", "$backupCursorExtend",
]);

const operatorKinds: Record<string, SupportKind[]> = {
  expressions: ["expression", "query"],
  match: ["query"],
  groupAccumulators: ["accumulator"],
  windowAccumulators: ["accumulator"],
};

/** Names that mean something else in one place. On a MongoDB server $search is always the search of Atlas. */
const specialNames: Record<string, string> = {
  "stages $search": "Text search with $search",
  "stages $searchBeta": "Text search with $search",
  "windowAccumulators $median": "Medians and percentiles in a window",
  "windowAccumulators $percentile": "Medians and percentiles in a window",
};

function usesOf<E extends SupportEntry>({ commands = {}, stages = {}, operators = {} }: ServerAnswer, entries: E[]): Use<E>[] {
  const found = new Map<string, Use<E>>();
  const add = (group: string, name: string, total: number, kinds?: SupportKind[]) => {
    const special = specialNames[`${group} ${name}`];
    const named = entries.filter((entry) => entry.name === (special ?? name));
    const kind = special ? "option" : kinds?.find((expected) => named.some((entry) => entry.kind === expected));
    // A group that a later version adds can hold any operator
    const matches = named.filter((entry) => (kind || kinds ? entry.kind === kind : entry.kind !== "command" && entry.kind !== "option"));
    // $sum counts as an expression and as an accumulator. One line is enough when both have the same answer.
    const id = `${name} ${worst(matches)}`;
    const use = found.get(id) ?? { name, entries: [], places: [], total: 0 };
    use.entries.push(...matches.filter((entry) => !use.entries.includes(entry)));
    use.total += total;
    found.set(id, use);
  };

  for (const [counted, total] of Object.entries(commands)) {
    // MongoDB 4.4 and older count a second spelling on its own
    const name = counted === "mapreduce" ? "mapReduce" : counted;
    if (appCommands.has(name)) add("commands", name, total, ["command"]);
  }
  for (const [name, total] of Object.entries(stages)) if (!toolStages.has(name) && !name.startsWith("$_")) add("stages", name, total, ["stage"]);
  for (const [group, counts] of Object.entries(operators)) {
    for (const [name, total] of Object.entries(counts)) {
      // The server checks its own collections with $jsonSchema
      if (!name.startsWith("$_") && name !== "$jsonSchema") add(group, name, total, operatorKinds[group]);
    }
  }

  const rank = ({ entries: matches }: Use<E>) => {
    const state = worst(matches);
    return state === "no" ? 0 : state ? 1 + stateOrder.indexOf(state) : 1;
  };
  return [...found.values()].sort((a, b) => rank(a) - rank(b) || b.total - a.total || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// What the copy cannot take over. Each of these was tried with mongodump and mongorestore on DocumentDB 1.3.0.

const isId = ({ key, clustered }: Values) => clustered === true || JSON.stringify(key) === '{"_id":1}';
const isWildcard = (field: string) => field === "$**" || field.endsWith(".$**");

/** Keywords of $jsonSchema that DocumentDB does not know. One of them, and the collection is not created. */
const unknownKeywords = new Set(["additionalProperties", "patternProperties", "dependencies", "minProperties", "maxProperties", "allOf", "anyOf", "not"]);
const numbers = ["int", "long", "double", "decimal"];

type SchemaChange = {
  /** Keywords that had to go */
  gone: Set<string>;
  /** Whether the type "number" was there, which has the four types of number as its stand-in */
  number?: boolean;
  /** Whether a oneOf had to go too */
  oneOf?: boolean;
};

const mapValues = (value: Values, change: (one: unknown, name: string) => unknown): Values =>
  Object.fromEntries(Object.entries(value).map(([name, one]) => [name, change(one, name)]));

/** The same schema with what DocumentDB knows */
function knownSchema(schema: unknown, change: SchemaChange): unknown {
  if (Array.isArray(schema)) return schema.map((one) => knownSchema(one, change));
  if (!isObject(schema)) return schema;
  return Object.fromEntries(Object.entries(schema).flatMap(([word, value]): [string, unknown][] => {
    if (unknownKeywords.has(word)) {
      change.gone.add(word);
      return [];
    }
    if (word === "bsonType" && [value].flat().includes("number")) {
      change.number = true;
      return [[word, [...new Set([value].flat().flatMap((type) => (type === "number" ? numbers : [type])))]]];
    }
    if (word === "properties" && isObject(value)) return [[word, mapValues(value, (one) => knownSchema(one, change))]];
    if (word === "items" || word === "additionalItems") return [[word, knownSchema(value, change)]];
    if (word === "oneOf") {
      const inside: SchemaChange = { gone: new Set() };
      const branches = knownSchema(value, inside);
      change.number ||= inside.number;
      inside.gone.forEach((name) => change.gone.add(name));
      // A document could match two of the looser branches, and would be refused
      if (inside.gone.size > 0) change.oneOf = true;
      return inside.gone.size > 0 ? [] : [[word, branches]];
    }
    return [[word, value]];
  }));
}

/** A validator can hold a schema at any depth, such as inside $and */
function knownValidator(validator: unknown): { validator: unknown; change: SchemaChange } {
  const change: SchemaChange = { gone: new Set() };
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    return isObject(value) ? mapValues(value, (one, name) => (name === "$jsonSchema" ? knownSchema(one, change) : walk(one))) : value;
  };
  return { validator: walk(validator), change };
}

const isEmptySchema = (validator: unknown) => JSON.stringify(validator) === '{"$jsonSchema":{}}';

function isRefused(validator: unknown): boolean {
  const { change } = knownValidator(validator);
  return change.gone.size > 0 || Boolean(change.number);
}

function refusedOptions({ collection, options }: Unusual): string[] {
  // MongoDB keeps these beside each collection with encrypted fields
  if (options.encryptedFields || collection.startsWith("enxcol_.")) return ["Encrypted fields"];
  return [
    ...(collection === "system.js" ? ["$function"] : []),
    ...(options.capped ? ["Capped collections"] : []),
    ...(options.timeseries ? ["Time series collections"] : []),
    ...(options.clusteredIndex ? ["Clustered collections"] : []),
    ...(options.collation ? ["Collections with a collation"] : []),
    ...(isRefused(options.validator) ? ["Schema validation"] : []),
  ];
}

function refusedIndex(index: Values, { options }: Unusual): string | undefined {
  if (isId(index) || !isObject(index.key)) return undefined;
  const fields = Object.entries(index.key);
  const has = (kind: string) => fields.some(([, value]) => value === kind);
  if (has("geoHaystack")) return "geoHaystack indexes";
  // DocumentDB has version 2 of text indexes. MongoDB makes version 3 since 3.2.
  if (has("text") && (index.unique || index.textIndexVersion !== 2)) return "Text indexes";
  if (has("2dsphere") && fields.some(([, value]) => value !== "2dsphere")) return "Compound 2dsphere indexes";
  if (has("2dsphere") && (index.unique || Number(index["2dsphereIndexVersion"] ?? 3) < 3)) return "2dsphere indexes";
  if (has("2d") && (index.unique || fields.length > 1)) return "2d indexes";
  if (fields.length > 1 && fields.some(([field]) => isWildcard(field))) return "Compound wildcard indexes";
  // Every index of a collection with a collation has it too
  if (index.collation && !options.collation) return "Indexes with a collation";
  if (index.hidden) return "Hidden indexes";
  return /"\$geo/.test(JSON.stringify(index.partialFilterExpression ?? {})) ? "Partial indexes" : undefined;
}

function obstaclesOf(database: string, unusual: Unusual): Obstacle[] {
  const { collection, indexes = [] } = unusual;
  return [
    ...refusedOptions(unusual).map((entry): Obstacle => ({ kind: "collection", database, collection, entry })),
    ...indexes.flatMap((index): Obstacle[] => {
      const entry = refusedIndex(index, unusual);
      return entry ? [{ kind: "index", database, collection, index: String(index.name), entry }] : [];
    }),
  ];
}

// ---------------------------------------------------------------------------

export type AskedReport<E extends SupportEntry = SupportEntry> = Omit<ServerReport<E>, "databases"> & {
  databases: (ServerReport["databases"][number] & {
    /** The account may not list its collections, so nothing is known about its copy */
    unlisted?: boolean;
    /** The account may not read its size, so the numbers are 0 */
    unsized?: boolean;
  })[];
  /**
   * What this version does not count, so that it is missing in the uses. MongoDB counts query operators since 4.2,
   * expressions since 4.4 and accumulators since 5.0. No version counts update operators.
   */
  uncounted: string[];
  /** Whether its clients sign in, so that the tools need a user too */
  signsIn: boolean;
  /** The options and indexes of each collection with an obstacle, for copyPlan */
  unusual: (Unusual & { database: string })[];
};

const list = (names: string[]) => (names.length > 4 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`
  : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);

/** What stands after "Your account could not read", with the role that is missing */
function unreadParts({ seconds, commands, databases }: ServerAnswer): string[] {
  const without = (part: "bytes" | "unusual") => databases.filter((database) => database[part] === undefined).map(({ name }) => name);
  const sizes = without("bytes");
  const lists = without("unusual");
  const indexes = databases.flatMap(({ name, unusual = [] }) => unusual.filter((one) => !one.indexes).map(({ collection }) => `${name}.${collection}`));
  return [
    ...(commands || seconds !== undefined ? [] : ["what your apps use (role clusterMonitor)"]),
    ...(sizes.length > 0 ? [`the size of ${list(sizes)} (role clusterMonitor)`] : []),
    ...(lists.length > 0 ? [`the collections of ${list(lists)} (role readAnyDatabase)`] : []),
    ...(indexes.length > 0 ? [`the indexes of ${list(indexes)}`] : []),
  ];
}

function uncountedParts({ seconds, commands, stages, operators }: ServerAnswer): string[] {
  if (seconds === undefined) return [];
  if (!commands || !stages || !operators) return [...(commands ? [] : ["commands"]), ...(stages ? [] : ["stages"]), ...(operators ? [] : ["operators"])];
  return [...(operators.expressions ? [] : ["expressions"]), ...(operators.groupAccumulators ? [] : ["accumulators"])];
}

export function serverReport<E extends SupportEntry>(answer: ServerAnswer, entries: E[]): AskedReport<E> {
  const refused = answer.databases
    .flatMap(({ name, unusual = [] }) => unusual.map((one) => ({ ...one, database: name, obstacles: obstaclesOf(name, one) })))
    .filter(({ obstacles }) => obstacles.length > 0)
    .sort((a, b) => a.database.localeCompare(b.database) || a.collection.localeCompare(b.collection));
  return {
    from: "server",
    version: answer.version,
    seconds: answer.seconds,
    databases: answer.databases
      .map(({ name, collections = 0, documents = 0, bytes, unusual }) => ({
        name, collections, documents, bytes: bytes ?? 0, ...(unusual ? {} : { unlisted: true }), ...(bytes === undefined ? { unsized: true } : {}),
      }))
      .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name)),
    uses: usesOf(answer, entries),
    obstacles: refused.flatMap(({ obstacles }) => obstacles),
    unread: unreadParts(answer),
    uncounted: uncountedParts(answer),
    // Whoever may not read the counters has met the sign-in too
    signsIn: !answer.commands || ["saslStart", "saslContinue", "authenticate"].some((name) => (answer.commands![name] ?? 0) > 0),
    unusual: refused.map(({ database, collection, options, indexes }) => ({ database, collection, options, indexes })),
  };
}

// ---------------------------------------------------------------------------
// The way around each obstacle

export type CopyStep = {
  collection: string;
  /** What is refused, and what arrives instead */
  obstacles: Obstacle[];
  notes: string[];
  /** For the terminal: the documents of this collection */
  copy?: string;
  /** For mongosh connected to DocumentDB, after the copy: its indexes, its validator, or the view itself */
  then?: string;
};

export type CopyPlan = {
  /** Only with the option collations: turns them on in DocumentDB, before the first run. Missing when nothing needs it. */
  before?: string;
  /**
   * Collections to exclude from the first run. mongorestore stops at a collection that DocumentDB refuses. At an index
   * that it refuses, it leaves out the indexes of other collections too.
   */
  leaveOut: string[];
  steps: CopyStep[];
  /**
   * For mongosh connected to DocumentDB, after the copy, when the app makes its indexes itself: deletes the copied ones
   * with a collation. MongoDB wrote out every part of it, and DocumentDB takes the short form of the app for another index.
   */
  forOwnIndexes?: string;
};

/** Extended JSON as people write it in mongosh */
function literal(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(literal).join(", ")}]`;
  if (!isObject(value)) return JSON.stringify(value);
  const pairs = Object.entries(value);
  const [[type, inner] = [""]] = pairs;
  const text = JSON.stringify(isObject(inner) ? Object.values(inner)[0] : inner);
  if (pairs.length === 1) {
    if (type === "$date") return isObject(inner) ? `new Date(${Number(Object.values(inner)[0])})` : `ISODate(${text})`;
    if (type === "$oid") return `ObjectId(${text})`;
    if (type === "$uuid") return `UUID(${text})`;
    if (type === "$numberDecimal") return `Decimal128(${text})`;
    if (type === "$numberLong") return `Long(${text})`;
    if (type === "$numberInt" || type === "$numberDouble") return String(Number(inner));
    if (type === "$binary" && isObject(inner)) return `BinData(${parseInt(String(inner.subType), 16)}, ${JSON.stringify(inner.base64)})`;
    if (type === "$regularExpression" && isObject(inner)) return `BSONRegExp(${JSON.stringify(inner.pattern)}, ${JSON.stringify(inner.options)})`;
    if (type === "$timestamp") return `Timestamp(${literal(inner)})`;
  }
  if (pairs.length === 0) return "{}";
  return `{ ${pairs.map(([name, one]) => `${/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name)}: ${literal(one)}`).join(", ")} }`;
}

type NewIndex = {
  key: Values;
  options: Values;
  hidden?: boolean;
  /** Of two equal indexes, the one with the lower rank stays: 0 as it was, 1 changed, 2 only a part */
  rank: 0 | 1 | 2;
};

const defaultName = (key: Values) => Object.entries(key).map(([field, value]) => `${field}_${value}`).join("_");

/** Without what every collation has unless it says otherwise. The server prints all of it. */
function shortCollation(collation: Values): Values {
  const usual: Values = { caseLevel: false, caseFirst: "off", numericOrdering: false, alternate: "non-ignorable", maxVariable: "punct", normalization: false, backwards: false };
  return Object.fromEntries(Object.entries(collation).filter(([name, value]) => name !== "version" && value !== usual[name]));
}

/** What an index of this collection keeps of its collation. One without any needs to say so where the collection has one. */
type Collations = "none" | "own" | "inherited";

/** The index without what DocumentDB refuses. It becomes two when a special field cannot stand beside ordinary ones. */
function newIndexes(index: Values, collations: Collations): NewIndex[] {
  const pick = (names: string[]) => Object.fromEntries(names.flatMap((name) => (index[name] === undefined || index[name] === false ? [] : [[name, index[name]]])));
  const weights = isObject(index.weights) ? index.weights : {};
  const fields = Object.entries(index.key as Values).flatMap(([field, value]): [string, unknown][] => {
    if (field === "_ftsx") return [];
    if (field === "_fts") return Object.keys(weights).map((one) => [one, "text"]);
    if (value === "geoHaystack") return [[field, "2d"]];
    return [[field, isObject(value) ? toNumber(value) : value]];
  });
  const filter = index.partialFilterExpression;
  const keepsFilter = !/"\$geo/.test(JSON.stringify(filter ?? {}));
  const isText = fields.some(([, value]) => value === "text");
  const isSpecial = ([field, value]: [string, unknown]) => value === "2dsphere" || value === "2d" || isWildcard(field);
  const special = isText ? [] : fields.filter(isSpecial);
  const plain = isText ? fields : fields.filter((one) => !isSpecial(one));
  const isDivided = special.length > 0 && plain.length > 0;
  const make = (some: [string, unknown][], options: Values): NewIndex[] => {
    if (some.length === 0) return [];
    const key = Object.fromEntries(some);
    const name = !isDivided && index.name !== defaultName(key) ? { name: index.name } : {};
    const collation = collations === "none" ? undefined
      : isObject(index.collation) ? shortCollation(index.collation) : collations === "inherited" ? { locale: "simple" } : undefined;
    return [{
      key,
      options: { ...name, ...(filter && keepsFilter ? { partialFilterExpression: filter } : {}), ...options, ...(collation ? { collation } : {}) },
      hidden: Boolean(index.hidden),
      rank: isDivided ? 2 : (index.collation && !collation) || !keepsFilter ? 1 : 0,
    }];
  };
  const textOptions = {
    ...(Object.values(weights).some((weight) => weight !== 1) ? { weights } : {}),
    ...(index.default_language === "english" ? {} : pick(["default_language"])),
    ...(index.language_override === "language" ? {} : pick(["language_override"])),
  };
  // Without its filter, or with fewer fields, such an index would refuse or delete other documents
  const strict = isText || isDivided || !keepsFilter ? [] : ["unique", "expireAfterSeconds"];
  const sparse = isDivided ? [] : ["sparse"];
  return [
    ...make(special, pick([...sparse, "wildcardProjection", "bits", "min", "max"])),
    ...make(plain, { ...(isText ? textOptions : {}), ...pick([...strict, ...sparse]) }),
  ];
}

function indexCommands(indexes: Values[], collations: Collations, more: NewIndex[]): string[] {
  const all = [...indexes.filter((index) => !isId(index) && isObject(index.key)).flatMap((index) => newIndexes(index, collations)), ...more]
    .sort((a, b) => a.rank - b.rank);
  // Both databases take two indexes on the same fields only if one of these differs
  const kind = ({ options: { unique, sparse, partialFilterExpression, collation } }: NewIndex) => JSON.stringify([unique, sparse, partialFilterExpression, collation]);
  const wanted = all.filter((one, position) => !all.slice(0, position).some((other) =>
    JSON.stringify(other.key) === JSON.stringify(one.key) && (one.rank === 2 || kind(other) === kind(one))));
  return wanted.flatMap(({ key, options, hidden }) => [
    `c.createIndex(${literal(key)}${Object.keys(options).length > 0 ? `, ${literal(options)}` : ""})`,
    // DocumentDB hides an index, but does not create a hidden one
    ...(hidden ? [`c.hideIndex(${JSON.stringify(options.name ?? defaultName(key))})`] : []),
  ]);
}

const arrivals: Record<string, string> = {
  "$function": "DocumentDB does not run JavaScript, so stored functions stay behind.",
  "Capped collections": "It becomes an ordinary collection, which has no upper limit. A TTL index can remove old documents.",
  "Time series collections": "It becomes an ordinary collection, with an index on the time.",
  "Clustered collections": "It becomes an ordinary collection.",
  "Collections with a collation": "It arrives without its collation, so upper and lower case differ.",
  "Encrypted fields": "The documents arrive with their values encrypted. DocumentDB cannot search in them.",
  "Text indexes": "MongoDB has a newer version of text indexes than DocumentDB, so the index is created again.",
  "Hidden indexes": "The index is created first and hidden after that.",
  "Indexes with a collation": "The index arrives without its collation, so upper and lower case differ.",
  "Compound 2dsphere indexes": "The index becomes two: one for the place, one for the other fields.",
  "2dsphere indexes": "The index is created again as DocumentDB has it: version 3, and not unique.",
  "2d indexes": "A 2d index can have one field only. The other fields get an index of their own.",
  "geoHaystack indexes": "The index becomes two: a 2d index for the place, and one for the other fields.",
  "Compound wildcard indexes": "The index becomes two: the wildcard, and one for the other fields.",
  "Partial indexes": "The index arrives without its filter, because DocumentDB cannot use a place in it.",
};

function notesOf({ options, indexes = [] }: Unusual, obstacles: Obstacle[]): string[] {
  if (options.viewOn) return ["The view arrives without its collation, so upper and lower case differ."];
  const { validator, change: { gone, number, oneOf } } = knownValidator(options.validator);
  const them = gone.size === 1 ? "it" : "them";
  const loses = (option: string) => indexes.some((index) =>
    index[option] !== undefined && !isId(index) && isObject(index.key) && newIndexes(index, "none").every((one) => one.options[option] === undefined));
  return [...new Set([
    ...obstacles.flatMap(({ entry }) => arrivals[entry] ?? []),
    ...(options.clusteredIndex && options.expireAfterSeconds !== undefined ? ["Its documents no longer expire by themselves."] : []),
    ...(gone.size > 0 ? [`DocumentDB does not know ${list([...gone])} in a schema. ${isEmptySchema(validator) ? "The validator stays behind."
      : `The validator arrives without ${them}${oneOf ? `, and without the oneOf around ${them}` : ""}.`}`] : []),
    ...(number ? [`DocumentDB does not know the type "number" in a schema. The validator names ${numbers.slice(0, 3).join(", ")} and decimal instead.`] : []),
    ...(loses("unique") ? ["The new index is not unique, so nothing stops duplicates."] : []),
    ...(loses("expireAfterSeconds") ? ["The new index does not delete old documents."] : []),
  ])];
}

const collationSettings = [
  "documentdb_core.enableCollation", "documentdb.enable_collation_with_create_collection",
  "documentdb.enableCollationWithNonUniqueOrderedIndexes", "documentdb.enable_collated_unique_indexes",
];

export type CopyChoices = {
  /** The addresses as they stand in the commands, so with their quotes */
  from?: string;
  to?: string;
  terminal?: Terminal;
  /** Whether to turn on the collations of DocumentDB first, so that nothing loses its collation. The page has to show `before`. */
  collations?: boolean;
};

/** What to do about the obstacles of one database. Each command ran against DocumentDB 1.3.0. */
export function copyPlan(report: ServerReport & { unusual?: AskedReport["unusual"] }, database: string, { from = '"$OLD"', to = '"$NEW"', terminal = "sh", collations = false }: CopyChoices = {}): CopyPlan {
  const plain = (name: string) => (/^[\w.-]+$/.test(name) ? name : quote(name, terminal));
  // Before version 7.4, PowerShell reads what one program sends to the next as text, which breaks the archive
  const join = (read: string, write: string, readFile: string, writeFile: string) => (terminal === "powershell"
    ? `${read}${readFile}\n${write}${writeFile}` : `${read} \\\n  | ${write}`);

  const inDatabase = report.obstacles.filter((obstacle) => obstacle.database === database);
  const unusual = (report.unusual ?? []).filter((one) => one.database === database).map((one) => {
    const all = inDatabase.filter(({ collection }) => collection === one.collection);
    // The settings do not reach views, nor a collection that has to come without its options
    const isCollation = ({ entry }: Obstacle) => /with a collation$/.test(entry);
    const loses = all.some((obstacle) => obstacle.kind === "collection" && !isCollation(obstacle));
    const keeps = collations && !one.options.viewOn && !(loses && one.options.collation);
    return { ...one, all, obstacles: keeps ? all.filter((obstacle) => !isCollation(obstacle)) : all, keeps };
  });
  const isKept = unusual.some(({ all, obstacles }) => all.length > obstacles.length);

  const steps = unusual.filter(({ obstacles }) => obstacles.length > 0).map((one): CopyStep => {
    const { collection, options, indexes = [], obstacles, keeps } = one;
    const notes = notesOf(one, obstacles);
    if (collection.startsWith("enxcol_.")) return { collection, obstacles, notes: ["Only MongoDB needs this collection."] };
    if (collection === "system.js") return { collection, obstacles, notes };

    const home = `db.getSiblingDB(${JSON.stringify(database)})`;
    if (options.viewOn) {
      const view = [collection, options.viewOn, options.pipeline ?? []].map(literal).join(", ");
      return { collection, obstacles, notes, then: `${home}.createView(${view})` };
    }

    const place = `--db ${plain(database)} --collection ${plain(collection)}`;
    const { timeField } = isObject(options.timeseries) ? options.timeseries : {};
    const loses = obstacles.some(({ kind }) => kind === "collection");
    const rebuilds = Boolean(timeField) || obstacles.some(({ kind }) => kind === "index") || (Boolean(options.collation) && !keeps && indexes.some((index) => !isId(index)));
    const flags = `${loses ? " --noOptionsRestore" : ""}${rebuilds ? " --noIndexRestore" : ""}`;
    const copy = timeField
      ? join(`mongoexport --uri ${from} ${place} --jsonFormat canonical`, `mongoimport --uri ${to} ${place}`, " --out copy.json", " --file copy.json")
      : join(`mongodump --uri ${from} ${place} --archive`, `mongorestore --uri ${to} --archive`, "=copy.archive", "=copy.archive") + flags;

    const time: NewIndex[] = timeField ? [{
      key: { [String(timeField)]: 1 }, rank: 2,
      options: options.expireAfterSeconds === undefined ? {} : { expireAfterSeconds: options.expireAfterSeconds },
    }] : [];
    const made = rebuilds ? indexCommands(indexes, !keeps ? "none" : options.collation ? "inherited" : "own", time) : [];
    const { validator } = knownValidator(options.validator);
    const { validationLevel, validationAction } = options;
    const then = [
      ...(made.length > 0 ? [`const c = ${home}.getCollection(${JSON.stringify(collection)})`, ...made] : []),
      ...(loses && validator && !isEmptySchema(validator) ? [`${home}.runCommand(${literal({
        collMod: collection, validator, ...(validationLevel ? { validationLevel } : {}), ...(validationAction ? { validationAction } : {}),
      })})`] : []),
    ].join("\n");
    return { collection, obstacles, notes, copy, ...(then ? { then } : {}) };
  });
  const before = [`docker exec ${CONTAINER} psql -p 9712 -U documentdb -d postgres`,
    ...collationSettings.map((name) => `-c "ALTER SYSTEM SET ${name} = on"`), '-c "SELECT pg_reload_conf()"'].join(terminal === "powershell" ? " `\n  " : " \\\n  ");
  const isRebuilt = (collection: string) => steps.some((step) => step.collection === collection && step.copy?.includes("--noIndexRestore"));
  const copied = unusual.filter(({ collection, keeps }) => keeps && !isRebuilt(collection)).flatMap(({ collection, indexes = [] }) => indexes
    .filter((index) => index.collation && !isId(index))
    .map(({ name }) => `db.getSiblingDB(${JSON.stringify(database)}).getCollection(${JSON.stringify(collection)}).dropIndex(${JSON.stringify(name)})`));
  return {
    ...(isKept ? { before } : {}),
    leaveOut: steps.map(({ collection }) => collection),
    steps,
    ...(copied.length > 0 ? { forOwnIndexes: copied.join("\n") } : {}),
  };
}
