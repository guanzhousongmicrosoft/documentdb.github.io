import type { SupportEntry, SupportKind, SupportState } from "./types";

/** What stops a query comes first */
export const stateOrder: SupportState[] = ["no", "setting", "ignored", "works"];

/** One name at one place, with what stands around it */
export type Named<E extends SupportEntry> = {
  name: string;
  /** Empty when the name has not been checked */
  entries: E[];
  /** Where it begins in the text */
  at: number;
  /** $set: 1, find(), { find: "a" }, { capped: true }, { at: "2dsphere" }, or a word between others */
  as: "key" | "call" | "command" | "option" | "value" | "word";
  /** The mark or the word in front of it */
  before: string;
  /** The open brackets around it, outermost first */
  frames: readonly Frame[];
  /** A method that looks like one of something else: fs.watch(path) */
  unsure?: boolean;
};

export type Finding<E extends SupportEntry> = {
  /** As it stands in the text: insertMany, $lookup */
  name: string;
  /** Counted from 1, without repeats */
  lines: number[];
  /** Empty when the name has not been checked */
  entries: E[];
};

// ---------------------------------------------------------------------------
// Reading code. The text can be shell, Python, Java, JSON or a line of a log,
// so this knows strings, comments and brackets, and nothing of any grammar.

type Token = { type: "word" | "string" | "mark"; text: string; at: number };

const wordStart = /[A-Za-z_$]/;
const word = /\$\$[\w$]*|[\w$]+/y;
const marks = /=>|->|[=!<>]=+|\.{3}|[^\s]/y;
const regex = /\/(?![/*\s])(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\\\n[])+\/\w*/y;

function stringEnd(text: string, from: number): number {
  const quote = text[from];
  const triple = quote.repeat(3);
  if (quote !== "`" && text.startsWith(triple, from)) {
    const end = text.indexOf(triple, from + 3);
    return end < 0 ? text.length : end + 3;
  }
  for (let i = from + 1; i < text.length; i += 1) {
    if (text[i] === "\\") i += 1;
    else if (text[i] === quote) return i + 1;
    else if (text[i] === "\n" && quote !== "`") return -1;
  }
  return -1;
}

function tokenize(text: string, offset = 0): Token[] {
  const tokens: Token[] = [];
  const read = (pattern: RegExp, at: number) => {
    pattern.lastIndex = at;
    return pattern.exec(text)?.[0];
  };
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    const before = text[i - 1] ?? "\n";
    if (/\s/.test(char)) {
      i += 1;
    } else if (text.startsWith("/*", i)) {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? text.length : end + 2;
    } else if ((text.startsWith("//", i) && before !== ":") || (char === "#" && /\s/.test(before))) {
      const end = text.indexOf("\n", i);
      i = end < 0 ? text.length : end;
    } else if (char === "/" && /[(,:=[{]/.test(tokens.at(-1)?.text ?? "(") && read(regex, i)) {
      i += read(regex, i)!.length;
    } else if (/["'`]/.test(char) && !(char === "'" && /[\w$]/.test(before) && !/\b[rbfu]$/i.test(text.slice(Math.max(0, i - 3), i)))) {
      const end = stringEnd(text, i);
      if (end < 0) {
        // An apostrophe, or a line that was cut off
        i += 1;
        continue;
      }
      const edge = text.startsWith(char.repeat(3), i) && char !== "`" && end - i >= 6 ? 3 : 1;
      const value = text.slice(i + edge, end - edge);
      if (edge === 3 && /(?:^|\n)[ \t]*$/.test(text.slice(Math.max(0, i - 80), i)) && !/^(?:[=([{,+%]|return)$/.test(tokens.at(-1)?.text ?? "")) {
        // A docstring of Python is a comment
      } else if (/\{[^]*\$|\$[^]*\{/.test(value) && /["']?\$?\w+\\?["']?\s*:/.test(value)) {
        // A query inside a string, such as JSON in a request or a log. The length stays, so the lines do too.
        tokens.push(...tokenize(value.replace(/\\"([^"\\]*)\\"/g, ' "$1" '), offset + i + edge));
      } else {
        tokens.push({ type: "string", text: value.replaceAll("\\$", "$"), at: offset + i });
      }
      i = end;
    } else if (wordStart.test(char)) {
      const found = read(word, i)!;
      tokens.push({ type: "word", text: found, at: offset + i });
      i += found.length;
    } else {
      const found = read(/\d/.test(char) ? word : marks, i)!;
      tokens.push({ type: "mark", text: found, at: offset + i });
      i += found.length;
    }
  }
  return tokens;
}

// ---------------------------------------------------------------------------
// What a helper of the shell or a driver sends to the server

const helpers: Record<string, string[]> = {
  insertOne: ["insert"], insertMany: ["insert"], insert: ["insert"],
  updateOne: ["update"], updateMany: ["update"], replaceOne: ["update"], update: ["update"],
  deleteOne: ["delete"], deleteMany: ["delete"], remove: ["delete"],
  bulkWrite: ["Bulk writes"],
  find: ["find"], findOne: ["find"],
  findOneAndUpdate: ["findAndModify"], findOneAndReplace: ["findAndModify"], findOneAndDelete: ["findAndModify"],
  aggregate: ["aggregate"], count: ["count"], distinct: ["distinct"], explain: ["explain"], validate: ["validate"],
  countDocuments: ["count"], estimatedDocumentCount: ["count"],
  createIndex: ["createIndexes"], ensureIndex: ["createIndexes"],
  dropIndex: ["dropIndexes"], getIndexes: ["listIndexes"], listIndexes: ["listIndexes"], indexInformation: ["listIndexes"],
  hideIndex: ["Hidden indexes"], unhideIndex: ["Hidden indexes"],
  createCollection: ["create"], createView: ["Views"], drop: ["drop"], stats: ["collStats"],
  getCollectionNames: ["listCollections"], getCollectionInfos: ["listCollections"], listCollectionNames: ["listCollections"],
  listDatabaseNames: ["listDatabases"],
  watch: ["$changeStream"],
  mapReduce: ["mapReduce"], reIndex: ["reIndex"], convertToCapped: ["convertToCapped"], renameCollection: ["renameCollection"],
  createSearchIndex: ["createSearchIndexes"], createSearchIndexes: ["createSearchIndexes"],
  updateSearchIndex: ["updateSearchIndex"], dropSearchIndex: ["dropSearchIndex"],
  getSearchIndexes: ["$listSearchIndexes"], listSearchIndexes: ["$listSearchIndexes"],
  withTransaction: ["Transactions"], startTransaction: ["Transactions"], startSession: ["Sessions"],
  collation: ["Collation"], hint: ["hint"], maxTimeMS: ["maxTimeMS"], allowDiskUse: ["allowDiskUse"],
};

/** The helpers of the shell on rs, sh and db that have another name than their command */
const shellHelpers: Record<string, string> = {
  "rs.conf": "replSetGetConfig", "rs.config": "replSetGetConfig", "rs.add": "replSetGetConfig", "rs.addArb": "replSetGetConfig",
  "rs.remove": "replSetGetConfig", "rs.reconfig": "replSetGetConfig", "rs.initiate": "replSetInitiate",
  "rs.stepDown": "replSetStepDown", "rs.freeze": "replSetFreeze", "rs.syncFrom": "replSetSyncFrom",
  "sh.enableSharding": "enableSharding", "sh.addShard": "addShard", "sh.moveChunk": "moveChunk", "sh.splitAt": "split", "sh.splitFind": "split",
  "sh.startBalancer": "balancerStart", "sh.stopBalancer": "balancerStop",
  "db.fsyncLock": "fsync", "db.setLogLevel": "setParameter", "db.getLogComponents": "getParameter", "db.getProfilingStatus": "profile",
};

/** Options as they stand in code. The list also has aliases in plain words, which say nothing here. */
const optionKeys = new Set([
  "capped", "timeseries", "clusteredIndex", "encryptedFields", "viewOn", "validator", "validationLevel", "validationAction",
  "expireAfterSeconds", "unique", "partialFilterExpression", "sparse", "wildcardProjection", "hidden", "collation",
  "retryWrites", "hint", "maxTimeMS", "let", "allowDiskUse", "tailable", "awaitData", "upsert", "ordered",
  "causalConsistency", "changeStreamPreAndPostImages", "returnKey", "showRecordId", "serverApi", "storageEngine",
  "compressors", "readConcern", "writeConcern", "readPreference",
]);
/** These names say what they are wherever they stand, except in a document */
const collectionOptions = /^(capped|timeseries|clusteredIndex|encryptedFields|changeStreamPreAndPostImages|collation|tailable)$/;
const isSettingValue = (value = "") => /^(\{|true|True|\d.*)$/.test(value);
const indexKinds = /^(2dsphere|2d|geoHaystack|hashed|text|cosmosSearch)$/;
/** PyMongo has constants for them */
const indexConstants: Record<string, string> = { GEOSPHERE: "2dsphere", GEO2D: "2d", GEOHAYSTACK: "geoHaystack", HASHED: "hashed", TEXT: "text" };
/** Java, Go and C# set some options under another name */
const optionSetters: Record<string, string> = { capped: "capped", timeSeriesOptions: "timeseries", clusteredIndexOptions: "clusteredIndex" };
const optionTypes: Record<string, string> = { TimeSeriesOptions: "timeseries", TimeseriesOptions: "timeseries", TimeSeriesConfig: "timeseries", ClusteredIndexOptions: "clusteredIndex" };
const indexCalls = /^(createIndex(es)?|ensureIndex)$/;
/** Mongoose declares an index with schema.index({ … }). A list also has a method index, which takes no object. */
const inIndexCall = (frames: Frame[]) => frames.some(({ call, key }, i) =>
  indexCalls.test(call ?? "") || key === "indexes" || (call === "index" && frames[i + 1]?.open === "{"));

/** The server takes these too */
const oldSpelling: Record<string, string> = { dbstats: "dbStats", buildinfo: "buildInfo", findandmodify: "findAndModify", ismaster: "isMaster" };
/** What a call has to be named before its result counts as a database */
const databaseCalls = /^(getSiblingDB|admin|use|(get_?)?(db|database))$/i;

/** { split: "x" } is more likely a document than the command split, but { count: "x" } is a command */
const plainCommands = /^(aggregate|count|distinct|find|insert|update|delete|drop|explain|validate|compact)$/;
const isCommandName = (name: string) => /[a-z][A-Z]/.test(name) || plainCommands.test(name);

const commandCalls = /^(\$?runCommandRaw|runCommand|adminCommand|command|executeCommand|executeDbAdminCommand)$/;
const commandKeys = /^(command|cmd|cmdObj|originatingCommand)$/;
/** What the languages without objects put a command in */
const documentCalls = /^(\w*document|\w*dbObject|son|orderedDict|array|parse|of)$/i;
const updateCalls = /^(update(One|Many|ById)?|replaceOne|findOneAnd(Update|Replace)|findByIdAndUpdate)$/;
const filterCalls = /^(find|findOne|findOneAndDelete|count|countDocuments|delete(One|Many)|remove|distinct)$/;
/** The fields of these are the fields of a document */
const takesDocuments = /^(insert(One|Many)?|update(One|Many|ById)?|replaceOne|find\w*|count(Documents)?|delete(One|Many)|remove|distinct|save|create)$/;
/** Options stand in the first argument of these */
const optionCalls = /^(startSession|startTransaction|withOptions)$/;

/** insert_many, InsertMany and InsertManyAsync are all insertMany */
const camel = (name: string) => name
  .replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())
  .replace(/^[A-Z]/, (letter) => letter.toLowerCase())
  .replace(/Async$/, "");

/** The types of extended JSON, and what drivers add to each command. They are not operators. */
const notOperators = new Set([
  "$oid", "$date", "$numberLong", "$numberInt", "$numberDouble", "$numberDecimal", "$binary", "$uuid", "$timestamp",
  "$regularExpression", "$minKey", "$maxKey", "$symbol", "$undefined", "$code", "$scope", "$dbPointer",
  "$ref", "$id", "$db", "$clusterTime", "$readPreference", "$schema",
]);

// ---------------------------------------------------------------------------
// Where a name stands decides what it is: $set can be a stage or an update operator

export type Frame = {
  open: string;
  /** Where the bracket stands in the text */
  at: number;
  /** The key that the bracket belongs to */
  key?: string;
  /** The call that the bracket belongs to, and the number of the argument, from 0 */
  call?: string;
  arg: number;
  lastKey?: string;
  pairKey?: string;
  isCommand?: boolean;
  keys: number;
};

const inPipeline = (frames: Frame[], index: number) =>
  frames[index]?.open === "{" && frames[index - 1]?.open === "[" && !frames[index - 1].key?.startsWith("$")
  && frames[index - 1].key !== "arrayFilters";

function kindsHere(frames: Frame[]): SupportKind[] {
  const last = frames.length - 1;
  if (inPipeline(frames, last)) return ["stage"];
  for (let i = last; i >= 0; i -= 1) {
    const { key, call, open } = frames[i];
    if (open === "(") {
      const { arg } = frames[i];
      if (call && updateCalls.test(call)) return arg === 0 ? ["query"] : ["update"];
      if (call && filterCalls.test(call)) return arg === 0 ? ["query"] : ["expression", "query"];
    }
    if (!key) continue;
    if (key === "$expr") return ["expression"];
    if (/^(\$match|\$pull|\$geoNear|\$elemMatch|filter|q|query|arrayFilters|partialFilterExpression|validator)$/.test(key)) return ["query", "expression"];
    if (key === "update" || key === "u") return ["update"];
    if (!key.startsWith("$")) continue;
    if (!inPipeline(frames, i - 1)) {
      if (/^\$(set|unset|inc|mul|min|max|push|addToSet|setOnInsert|currentDate|rename|bit|pop|pullAll)$/.test(key) && i <= last - 1) return ["update", "expression"];
      continue;
    }
    // A field of $group, or one level deeper in the output of $bucket and $setWindowFields
    const depth = last - i - (frames[i + 1]?.key === "output" ? 1 : 0);
    const collects = /^\$(group|bucket|bucketAuto|setWindowFields)$/.test(key);
    return collects && depth === 1 && frames[last].key !== "_id" ? ["accumulator", "expression"] : ["expression", "accumulator"];
  }
  return [];
}

/** Java and Go nest calls and lists instead of objects, so only the names around a place say what it is */
function kindsBySurroundings(frames: Frame[]): SupportKind[] {
  const keys = frames.flatMap(({ key }) => (key ? [key] : []));
  const nearest = keys.findLast((key) => /^\$[A-Za-z]/.test(key));
  if (!nearest) return [];
  if (/^\$(group|bucket|bucketAuto|setWindowFields)$/.test(nearest)) return keys.at(-1) === "_id" ? ["expression"] : ["accumulator", "expression"];
  return /^\$(match|and|or|nor|not|elemMatch|pull)$/.test(nearest) ? ["query", "expression"] : ["expression", "accumulator"];
}

// ---------------------------------------------------------------------------

const simple = (name: string) => name.toLowerCase().replace(/^\$/, "");
const namesOf = (entry: SupportEntry) => [entry.name, ...(entry.aliases ?? [])];
/** "capped: true" and "capped" are the same thing to look for */
const optionKey = (alias: string) => alias.replace(/\s*:.*$/, "");
const isOption = ({ kind }: SupportEntry) => kind === "option";
const isOff = (value = "") => /^(false|null|None|False)$/.test(value);
const notInWindow = /^\$(median|percentile)$/;

export const worst = (entries: SupportEntry[]): SupportState | undefined =>
  stateOrder.find((state) => entries.some((entry) => entry.state === state));

type Index<E extends SupportEntry> = Map<string, E[]>;
const indexes = new WeakMap<object, Index<SupportEntry>>();

/** The entries by their names. A project has thousands of files, so it is made once for each list. */
function indexOf<E extends SupportEntry>(entries: E[]): Index<E> {
  const made = indexes.get(entries) as Index<E> | undefined;
  if (made) return made;
  const byName: Index<E> = new Map();
  const file = (name: string, entry: E) => byName.set(name, [...(byName.get(name) ?? []), entry]);
  for (const entry of entries) file(entry.name, entry);
  const known = new Set(byName.keys());
  // $options stands in the list as another name of $regex
  for (const entry of entries) for (const alias of entry.aliases ?? []) if (!known.has(alias)) file(alias, entry);
  indexes.set(entries, byName);
  return byName;
}

/** Calls `visit` for each stage, operator, command, helper and option in a piece of code, from the top down */
export function eachName<E extends SupportEntry>(text: string, entries: E[], visit: (named: Named<E>) => void): void {
  const byName = indexOf(entries);
  const operatorsFor = (name: string) => (byName.get(name) ?? []).filter(({ kind }) => kind !== "command" && kind !== "option");
  const commandFor = (name: string) => byName.get(Object.hasOwn(oldSpelling, name) ? oldSpelling[name] : name)?.find(({ kind }) => kind === "command");
  const optionFor = (key: string, value: string | undefined, frames: Frame[]) => {
    if (key === "snapshot" && /^true$/i.test(value ?? "") && frames.some(({ call }) => call === "startSession")) return byName.get(key)?.find(isOption);
    if (!optionKeys.has(key)) return undefined;
    // The other read preferences go to the primary, which always answers
    if (key === "readPreference" && value !== "secondary") return undefined;
    if (key === "collation") {
      const call = frames.findLast((frame) => frame.open === "(")?.call ?? "";
      const place = inIndexCall(frames) || indexCalls.test(call) ? "Indexes with a collation"
        : call === "createCollection" ? "Collections with a collation" : "";
      const special = byName.get(place)?.[0];
      if (special) return special;
    }
    // "ordered: false" is a name of its own. Any other option that is off has no effect.
    return (value && byName.get(`${key}: ${value}`)?.find(isOption))
      || (isOff(value) ? undefined : byName.get(key)?.find(isOption) ?? byName.get(`${key}: true`)?.find(isOption));
  };

  const tokens = tokenize(text);
  const frames: Frame[] = [];
  /** The calls with type arguments, by the place of their bracket: watch<Order>( */
  const typedCalls = new Map<number, string>();
  let pending: string | undefined;

  /** The place of the bracket when a name is called, or -1 */
  const opening = (name: number) => {
    let i = name + 1;
    if (tokens[i]?.text === ":" && tokens[i + 1]?.text === ":" && tokens[i + 2]?.text === "<") i += 2;
    if (tokens[i]?.text === "<") {
      let depth = 0;
      for (const end = i + 60; i < end && i < tokens.length; i += 1) {
        const { type, text: part } = tokens[i];
        if (part === "<") depth += 1;
        else if (part === ">") depth -= 1;
        else if (type === "mark" && !/^[.,|[\]{}:;?]$/.test(part)) return -1;
        if (depth === 0) {
          i += 1;
          break;
        }
      }
    }
    return tokens[i]?.text === "(" ? i : -1;
  };
  /** The name of the call that ends at this bracket: getSiblingDB in db.getSiblingDB("a") */
  const callBefore = (end: number) => {
    let depth = 0;
    for (let i = end; i >= 0 && i > end - 200; i -= 1) {
      const { type, text: part } = tokens[i];
      if (type !== "mark") continue;
      if (part === ")") depth += 1;
      else if (part === "(") depth -= 1;
      if (depth === 0) return tokens[i - 1]?.type === "word" ? tokens[i - 1].text : "";
    }
    return "";
  };
  /** Whether the value at this place has company in its object, or in a list of pairs */
  const isCompound = (value: number) => {
    const last = tokens[value]?.text === "-" ? value + 1 : value;
    const top = frames.at(-1);
    if (top && ((top.open === "(" && !top.call) || top.pairKey)) {
      return (frames.at(-2)?.arg ?? 0) > 0 || (tokens[last + 2]?.text === "," && /^[({]$/.test(tokens[last + 3]?.text ?? ""));
    }
    return (top?.arg ?? 0) > 0 || (tokens[last + 1]?.text === "," && tokens[last + 2]?.text !== "}");
  };
  /** fs.watch(path) and gulp.watch(["*.js"]) look at files */
  const watchesData = (name: number, bracket: number) => {
    const [first, second] = [tokens[bracket + 1], tokens[bracket + 2]];
    if (!first || first.text === ")" || first.text === "{") return true;
    if (first.text === "[") return second?.text === "{" || second?.text === "]";
    if (first.type === "string") return false;
    let owner = name - 2;
    while (tokens[owner - 1]?.text === "." && tokens[owner - 2]?.type === "word") owner -= 2;
    const names = tokens.slice(Math.max(0, owner), name - 1).map(({ text: part }) => part);
    return names.some((part) => /(db|database|client|collection|coll)$/i.test(part)) || /^[A-Z]|^\)$/.test(names.at(-1) ?? "");
  };
  /** Of what $search can do, DocumentDB has only the search for vectors */
  const isTextSearch = (value: number) => {
    if (tokens[value]?.text !== "{") return false;
    let depth = 0;
    const keys: string[] = [];
    for (let i = value; i < tokens.length; i += 1) {
      const { type, text: mark } = tokens[i];
      if (type === "mark" && /^[{[(]$/.test(mark)) depth += 1;
      else if (type === "mark" && /^[}\])]$/.test(mark)) depth -= 1;
      else if (depth === 1 && tokens[i + 1]?.text === ":") keys.push(mark);
      if (depth === 0) break;
    }
    return keys.length > 0 && !keys.some((key) => /^(cosmosSearch|knnBeta)$/.test(key));
  };

  let i = 0;
  const add = (as: Named<E>["as"], name: string, matches: E[], unsure = false) =>
    visit({ name, entries: matches, at: tokens[i].at, as, before: tokens[i - 1]?.text ?? "", frames, unsure });
  const addOperator = (as: Named<E>["as"], name: string) => {
    const all = operatorsFor(name);
    if (all.length === 0 && notOperators.has(name)) return;
    const kind = [...kindsHere(frames), ...kindsBySurroundings(frames)].find((expected) => all.some((entry) => entry.kind === expected));
    add(as, name, kind ? all.filter((entry) => entry.kind === kind) : all);
  };
  const addCommand = (name: string) => {
    const entry = commandFor(name);
    // The log of an update has { q: …, u: … } where other lines have a command, and PHP has the name of a database in executeCommand("admin", …)
    if (!entry && (name.length < 2 || frames.at(-1)?.call === "executeCommand")) return;
    const call = frames.findLast((frame) => commandCalls.test(frame.call ?? ""));
    if (call) call.isCommand = true;
    add("command", name, entry ? [entry] : []);
  };
  /** The first name in runCommand(new Document("ping", 1)), RunCommand(ctx, bson.D{{"ping", 1}}), command(['ping' => 1]) and command(ping: 1) */
  const startsCommand = (name: string) => {
    const from = frames.findLastIndex(({ call }) => commandCalls.test(call ?? ""));
    // Go has the context in front of the command, and JavaScript has options behind it
    if (from < 0 || frames[from].isCommand || frames[from].arg > 1) return false;
    const inside = frames.slice(from + 1);
    return (commandFor(name) !== undefined || (frames[from].arg === 0 && inside.length > 0))
      && inside.every(({ open, call, arg: place, lastKey }) => place === 0 && !lastKey && (open !== "(" || !call || documentCalls.test(call)));
  };

  const step = () => {
    const token = tokens[i];
    const next = tokens[i + 1];
    const previous = tokens[i - 1];
    const top = frames.at(-1);
    const { at } = token;

    if (token.type === "mark") {
      if (/^[{[(]$/.test(token.text)) {
        // The value of a pair is its second part: new Document("$match", new Document(…)), {"$match", bson.D{…}}
        const frame: Frame = { open: token.text, at, key: pending ?? (top?.arg === 1 ? top.pairKey : undefined), arg: 0, keys: 0 };
        if (token.text === "(") frame.call = previous?.type === "word" ? camel(previous.text) : typedCalls.get(i);
        // new Document("$group", new Document("_id", …).append("total", …)): the second call adds to the first
        if (frame.call === "append") frame.key ??= top?.lastKey;
        if (token.text === "{") {
          frame.isCommand = (pending !== undefined && commandKeys.test(pending)) || (top?.open === "(" && top.arg === 0 && commandCalls.test(top.call ?? ""));
        }
        frames.push(frame);
        pending = undefined;
      } else if (/^[}\])]$/.test(token.text)) {
        const open = { "}": "{", "]": "[", ")": "(" }[token.text];
        const from = frames.findLastIndex((frame) => frame.open === open);
        if (from >= 0) frames.length = from;
        pending = undefined;
      } else if (token.text === "," || token.text === ";") {
        if (top) top.arg += 1;
        pending = undefined;
      }
      return;
    }

    const name = token.text;
    const follows = next?.type === "mark" ? next.text : "";
    // Go writes a pair as {"$match", …} or as {Key: "$match", Value: …}
    const inPair = token.type === "string" && previous?.text === ":" && tokens[i - 2]?.text === "Key";
    if (token.type === "word" && follows === ":" && top?.open === "{") {
      if (name === "Key" && tokens[i + 2]?.type === "string") return;
      if (name === "Value" && top.pairKey) {
        pending = top.pairKey;
        return;
      }
    }
    const inTuple = inPair || (token.type === "string" && follows === "," && previous?.type === "mark"
      && (previous.text === "{" || (previous.text === "(" && /(document|dbObject|append|element|kvp)$/i.test(top?.call ?? ""))));
    // Python also ends a line with a colon: if name == "$in":
    const isCompared = previous ? /^(?:[=!]==?|[.=+<>&|]|in|is|not|and|or|if|elif|case|return)$/.test(previous.text) && previous.type !== "string" : false;
    // query["$or"] = […], update.$set = { … }, but not Model.$where = function …
    const isSubscript = token.type === "string" && previous?.text === "[" && follows === "]" && tokens[i + 2]?.text === "=";
    if (/^\$[A-Za-z]/.test(name) && (isSubscript || (previous?.text === "." && follows === "="
      && !/^[A-Z]|^prototype$/.test(tokens[i - 2]?.text ?? "") && (tokens[i + 2]?.type === "string" || /^([{[]|function)$/.test(tokens[i + 2]?.text ?? ""))))) {
      addOperator("key", name);
      return;
    }
    // options["capped"] = True
    if (isSubscript && collectionOptions.test(name) && isSettingValue(tokens[i + 3]?.text)) {
      const option = optionFor(name, tokens[i + 3]?.text, frames);
      if (option) add("option", name, [option]);
      return;
    }
    const isKey = inTuple
      || (follows === ":" && previous?.text !== "?" && !isCompared)
      || (follows === "=>" && token.type === "string");

    // ReadPreference.SECONDARY, readconcern.Snapshot(), ReadConcern("snapshot"), CursorType.TAILABLE_AWAIT
    if (token.type === "word" && /^(read(pref(erence)?(mode)?|concern(level)?)|cursortype)$/i.test(name) && (/^[.(]$/.test(follows) || (follows === ":" && tokens[i + 2]?.text === ":"))) {
      const constant = tokens.slice(i + 2, i + 4).find(({ type }) => type !== "mark")?.text.toLowerCase() ?? "";
      const choice = /concern/i.test(name) ? constant === "snapshot" && constant
        : /cursor/i.test(name) ? constant.startsWith("tailable") && "tailable" : constant === "secondary" && "readPreference";
      const special = choice && byName.get(choice)?.find(isOption);
      if (special) add("value", choice, [special]);
      return;
    }

    if (isKey) {
      const isFirst = !name.startsWith("$") && startsCommand(name);
      pending = name;
      if (top) {
        top.keys += 1;
        top.lastKey = name;
        if (inTuple) top.pairKey = name;
      }
      if (/^\$[A-Za-z]/.test(name)) {
        // The words of $text have the name of a stage
        if (name === "$search" && frames.some(({ key }) => key === "$text")) return;
        // Some names work in one place and are refused in another
        const special = name === "$search" && isTextSearch(i + 2) ? "Text search with $search"
          : notInWindow.test(name) && frames.some(({ key }) => key === "$setWindowFields") ? "Medians and percentiles in a window" : "";
        const refused = byName.get(special);
        if (refused) add("key", name, refused);
        else addOperator("key", name);
        return;
      }
      // "grades.$[].score", "grades.$[found].score" and "grades.$.score"
      const place = /\.(\$(?:\[(\w*)\])?)(?:\.|$)/.exec(name);
      if (place) {
        const written = place[2] ? [...byName.keys()].find((key) => /^\$\[.+\]$/.test(key)) ?? "$[<identifier>]" : place[1];
        add("key", written, operatorsFor(written));
        return;
      }
      if (name.endsWith("$**")) {
        const wildcard = isCompound(i + 2) ? byName.get("Compound wildcard indexes") ?? byName.get("$**") : byName.get("$**");
        if (wildcard) add("value", "$**", [wildcard[0]]);
        return;
      }
      if (isFirst) {
        if (top?.open === "{") top.isCommand = true;
        addCommand(name);
        return;
      }
      if (top?.open === "{" && top.keys === 1 && (top.isCommand || (frames.length === 1 && !top.key && isCommandName(name) && commandFor(name) && tokens[i + 2]?.type === "string"))) {
        top.isCommand = true;
        addCommand(name);
        return;
      }
      const value = tokens[i + 2]?.text;
      const isOwn = collectionOptions.test(name) && isSettingValue(value)
        && !frames.some(({ call, arg }) => call && takesDocuments.test(call) && arg < (updateCalls.test(call) ? 2 : 1));
      const option = (isOwn || takesOptions(frames)) && optionFor(name, value, frames);
      if (option) add("option", name, [option]);
      return;
    }

    const indexKind = token.type === "word" && Object.hasOwn(indexConstants, name) && follows !== "." && follows !== "(" ? indexConstants[name] : name;
    if (token.type === "string" || indexKind !== name) {
      const inText = /^\s*\{\s*["']?(\w+)["']?\s*:/.exec(name)?.[1];
      if (inText && frames.some(({ call }) => commandCalls.test(call ?? ""))) addCommand(inText);
      else if (previous?.text === "(" && (commandCalls.test(top?.call ?? "") || (follows === "," && !top?.call && startsCommand(name)))) addCommand(name);
      // The kind of an index is a value: { location: "2dsphere" }
      else if (indexKinds.test(indexKind) && pending !== "name" && inIndexCall(frames)) {
        const titles = [...(indexKind === "2dsphere" && isCompound(i) ? ["Compound 2dsphere indexes"] : []), indexKind, `${indexKind} indexes`, `${indexKind[0].toUpperCase()}${indexKind.slice(1)} indexes`];
        const index = titles.map((title) => byName.get(title)?.find(isOption)).find(Boolean);
        if (index) add("value", indexKind, [index]);
      } else if ((pending === "kind" && name.startsWith("vector-")) || (pending === "level" && name === "snapshot") || pending === "authMechanism") {
        const choice = byName.get(name)?.find(isOption);
        if (choice) add("value", name, [choice]);
      } else if (/^\$\$[A-Z]/.test(name)) {
        // A variable is worth a line only when it does not work
        const variable = operatorsFor(name.split(".")[0]).filter(({ state }) => state !== "works");
        if (variable.length > 0) add("value", variable[0].name, variable);
      }
      return;
    }

    // Python: f(capped=True). C#: new CreateCollectionOptions { Capped = true }. JavaScript: options.capped = true.
    if (next?.text === "=") {
      const value = tokens[i + 2]?.text;
      const isProperty = top?.open === "{" && /^[A-Z]/.test(name);
      const isSet = previous?.text === "." && ((collectionOptions.test(name) && isSettingValue(value)) || (name === "readPreference" && value === "secondary"));
      const option = previous?.text === "." ? isSet && optionFor(name, value, frames) : (top?.open === "(" || isProperty) && optionFor(camel(name), value, frames);
      if (option) add("option", name, [option]);
      return;
    }

    const bracket = opening(i);
    if (bracket > i + 1) typedCalls.set(bracket, camel(name));
    if (bracket > 0 && Object.hasOwn(optionTypes, name)) {
      const option = byName.get(optionTypes[name])?.find(isOption);
      if (option) add("option", optionTypes[name], [option]);
      return;
    }
    if (bracket > 0 && (previous?.text === "." || previous?.text === "->" || !previous)) {
      const method = camel(name);
      const [first, second, third] = [tokens[bracket + 1], tokens[bracket + 2], tokens[bracket + 4]];
      // stores.find((store) => …) searches an array
      const isCallback = first?.text === "function" || second?.text === "=>" || (first?.text === "(" && third?.text === "=>");
      if (commandCalls.test(method) || (isCallback && method !== "mapReduce")) return;
      const owner = tokens[i - 2]?.text ?? "";
      const sent = method === "bulkWrite" && /client/i.test(owner) ? ["bulkWrite"] : Object.hasOwn(helpers, method) ? helpers[method] : [];
      const dotted = /^(rs|sh|db)$/.test(owner) ? byName.get(`${owner}.${method}`) ?? byName.get(shellHelpers[`${owner}.${method}`]) : undefined;
      // Go: SetCapped(true). Java: capped(true).
      const setter = method.replace(/^set([A-Z])/, (_, letter: string) => letter.toLowerCase());
      const setting = Object.hasOwn(optionSetters, setter) ? optionSetters[setter] : setter === method ? undefined : setter;
      const option = setting && previous && !/^(rs|sh|db)$/.test(owner) ? optionFor(setting, first?.text, frames) : undefined;
      const chosen = option?.state === "works" ? undefined : option;
      if (dotted) add("call", `${owner}.${name}`, dotted);
      else if (sent.length > 0) add("call", name, sent.flatMap((one) => (byName.get(one) ?? []).slice(0, 1)), method === "watch" && !watchesData(i, bracket));
      else if (chosen) add("option", setting!, [chosen]);
      else if (/^(read|readPref|setReadPref)$/.test(method) && first?.type === "string" && first.text === "secondary") {
        const refused = byName.get("readPreference")?.find(isOption);
        if (refused) add("option", name, [refused]);
      } else if (/(db|database|admin)$/i.test(owner) || (owner === ")" && databaseCalls.test(callBefore(i - 2)))) {
        // Any program can have a method createUser, so this has to be called on a database
        const command = isCommandName(method) && commandFor(method);
        if (command) add("call", name, [command]);
      }
      return;
    }

    // "Stage $changeStream is not supported" in a message
    if (/^\$[A-Za-z]/.test(name) && operatorsFor(name).length > 0 && previous?.text !== "?") addOperator("word", name);
  };
  for (; i < tokens.length; i += 1) step();
}

/** Every name in a piece of code, what does not work first */
export function findNames<E extends SupportEntry>(text: string, entries: E[]): Finding<E>[] {
  const found = new Map<string, Finding<E>>();
  let line = 1;
  let read = 0;
  eachName(text, entries, ({ name, entries: matches, at, unsure }) => {
    if (unsure) return;
    for (; read < at; read += 1) if (text[read] === "\n") line += 1;
    // validator and validationLevel are one option
    const id = matches[0]?.kind === "option" ? matches[0].name : [name, ...matches.map(({ kind }) => kind)].join(" ");
    const finding = found.get(id) ?? { name, lines: [], entries: matches };
    if (!finding.lines.includes(line)) finding.lines.push(line);
    found.set(id, finding);
  });

  const place = ({ entries: matches }: Finding<E>) => {
    const state = worst(matches);
    // A name that was not checked matters more than one that works
    return state === "works" ? stateOrder.length : state ? stateOrder.indexOf(state) : stateOrder.length - 1;
  };
  return [...found.values()].sort((a, b) => place(a) - place(b) || a.lines[0] - b.lines[0]);
}

/** Options stand beside the main argument of a call, in a command, or in the description of an index */
function takesOptions(frames: Frame[]): boolean {
  const top = frames.at(-1);
  if (!top) return true;
  if (top.open !== "{") return false;
  const parent = frames.at(-2);
  if (!parent) return true;
  if (top.isCommand) return true;
  if (parent.open === "(") {
    const call = parent.call ?? "";
    return optionCalls.test(call) || parent.arg >= (updateCalls.test(call) ? 2 : 1);
  }
  return parent.open === "[" && parent.key === "indexes";
}

/** The name in what was typed, or null for code. "db.stores.createIndex(" is still a name. */
export function typedName(text: string): string | null {
  const typed = text.trim();
  if (typed.includes("\n")) return null;
  if (/^\$(\[.*)?$/.test(typed)) return typed;
  const call = /^(?:[\w$]+\.)*([\w$]+)\(?\)?$/.exec(typed);
  if (call) return call[1];
  return /[{}[\]()"'`;]/.test(typed) ? null : typed;
}

/** Entries for one name: those it names, then those that contain it */
export function lookUp<E extends SupportEntry>(name: string, entries: E[]): { exact: E[]; similar: E[] } {
  const typed = simple(name.trim());
  if (!typed) return { exact: [], similar: [] };
  const wanted = new Set([typed, simple(camel(name.trim()))]);
  const isNamed = (text: string) => wanted.has(simple(text)) || wanted.has(simple(optionKey(text)));
  const sort = (some: E[], rank: (entry: E) => number) => some
    .sort((a, b) => rank(a) - rank(b) || stateOrder.indexOf(a.state) - stateOrder.indexOf(b.state) || a.name.localeCompare(b.name));

  // Its own name wins: "$count" is not another name of something else
  const exact = entries.filter((entry) => namesOf(entry).some(isNamed));
  const helper = camel(name.trim());
  const sent = exact.length === 0 && Object.hasOwn(helpers, helper) ? helpers[helper] : [];
  exact.push(...entries.filter((entry) => sent.includes(entry.name)));
  sort(exact, (entry) => (entry.name === name.trim() ? 0 : isNamed(entry.name) ? 1 : 2));

  const similar = entries.filter((entry) => !exact.includes(entry) && namesOf(entry).some((other) => simple(other).includes(typed)));
  sort(similar, (entry) => (simple(entry.name).startsWith(typed) ? 0 : 1));
  return { exact, similar };
}

/** How many letters have to change, for "Did you mean" */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const above = row;
    row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row.push(Math.min(above[j] + 1, row[j - 1] + 1, above[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
  }
  return row[b.length];
}

export function closest(name: string, entries: SupportEntry[]): string | undefined {
  const typed = simple(name);
  const limit = Math.min(2, Math.floor(typed.length / 3));
  let best: { name: string; steps: number } | undefined;
  for (const other of new Set(entries.flatMap(namesOf))) {
    const steps = distance(typed, simple(other));
    if (steps <= limit && steps < (best?.steps ?? Infinity)) best = { name: other, steps };
  }
  return best?.name;
}
