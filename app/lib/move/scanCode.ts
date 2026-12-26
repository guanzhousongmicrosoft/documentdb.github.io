import { eachName, lookUp, stateOrder, worst, type Frame, type Named } from "../support/find";
import type { SupportEntry } from "../support/types";
import type { CodeReport, Use } from "./types";

export type SourceFile = {
  /** Relative to the folder that was dropped: src/orders.ts */
  path: string;
  size: number;
  text(): Promise<string>;
  /** The name of that folder */
  folder?: string;
};

export type ScanOptions = {
  signal?: AbortSignal;
  /** Called now and then: how many files were read, and in how many of them MongoDB is */
  onProgress?: (progress: { files: number; matching: number }) => void;
};

// ---------------------------------------------------------------------------
// Which files to read

const largest = 1_000_000;
const sources = /\.(?:[cm]?[jt]sx?|py|java|kts?|scala|groovy|go|cs|fs|vb|rb|rake|php|p[lm]|rs|swift|exs?|c|cc|cpp|cxx|h|hh|hpp|dart|vue|svelte|astro|r|jl|mongodb|prisma)$/i;
const generated = /\.d\.[cm]?ts$|[.-](?:min|bundle|chunk)\.[cm]?js$|\.(?:g|freezed|designer|generated)\.\w+$|_pb2?\.\w+$|\.pb\.go$/i;
const data = /\.(?:json|ya?ml)$/i;
/** Settings of tools, lists of versions and descriptions of an API. None of them holds a query. */
const settings = /^(?:(?:package|npm-shrinkwrap|composer|bower|[jt]sconfig|angular|nx|lerna|turbo|vercel|firebase|manifest|renovate|project\.assets|swagger|openapi|pubspec|mkdocs)\b.*|.*[.-](?:lock|schema|deps|runtimeconfig)|appveyor)\.(?:json|ya?ml)$/i;
const translations = /(?:^|\/)(?:locales?|i18n|l10n|lang|langs|languages?|translations?)\//i;

/** Not the app's own code: dependencies, and the files of tools such as .git and .next */
const foreign = /^(?:\..+|node_modules|bower_components|jspm_packages|web_modules|vendor|venv|virtualenv|site-packages|__pycache__|__snapshots__|pods|carthage|deriveddata)$/i;
const built = /^(?:dist|build|target|out|obj|coverage|htmlcov|_build|storybook-static)$/i;

/** Whether the scan goes into a folder. `path` ends with its name. */
export function wantsFolder(path: string): boolean {
  const [name, parent] = path.split("/").reverse();
  // Node keeps scripts in bin, .NET what it builds
  return !foreign.test(name) && !built.test(name) && !(/^bin$/i.test(parent ?? "") && /^(?:debug|release|x64|x86|any cpu)$/i.test(name));
}

/** Whether a file can hold MongoDB code. `path` is relative to the folder that was dropped. */
export function wantsFile(path: string, size: number): boolean {
  const parts = path.split("/");
  const name = parts.pop()!;
  if (size === 0 || size > largest) return false;
  if (sources.test(name) ? generated.test(name) : !data.test(name) || settings.test(name) || name.startsWith(".") || translations.test(path)) return false;
  return parts.every((_, i) => wantsFolder(parts.slice(0, i + 1).join("/")));
}

// ---------------------------------------------------------------------------
// Whether a file has to do with MongoDB

/** Without one of these there is nothing to find. Most files stop here, so this has to be fast. */
const anySign = /mongo|\$[a-z]\w+["'`]?\s*(?::|=>|,)|(?:\.|->)(?:find|insert|update|delete|replace|count|aggregate|collation|watch|distinct)|ollection\(|\bcapped:/i;
/** An error handler often has nothing of MongoDB but the code of a duplicate key, next to what the error says about it */
const isDuplicateKey = (text: string) => /\bE11000\b/.test(text) || (/\bkey(?:Value|Pattern)\b/.test(text) && /\b11000\b|DuplicateKey/.test(text));
/** mongoose.c and mongoose.h are a web server */
const modules = String.raw`(?:mongo(?!ose\w*\.[ch]\b)|\bbson\b|morphia|jongo|\bmotor\b|beanie|odmantic|\bming\b|\bmgo\b)`;
/** import … from "mongodb", require("mongoose"), from pymongo import, using MongoDB.Driver, use MongoDB\Client, #include <mongocxx/…> */
const imports = new RegExp([
  // mongo-knex and mongo-utils bring the query language to SQL
  String.raw`(?:\bfrom|\brequire|\bimport)\s*\(?\s*["'\`](?:[^"'\`\n]*(?:mongo(?!-(?:knex|utils))|typegoose)[^"'\`\n]*|monk|papr|bson)["'\`]`,
  String.raw`^[ \t]*(?:import|from|using|global using|open|alias|include|extern crate|#[ \t]*include|require|library)\b[^\n]*${modules}`,
  String.raw`^[ \t]*(?:pub )?use [^\n]*${modules}[^\n]*[;\\:]`,
  // Go lists its imports one on a line
  String.raw`^[ \t]*(?:[\w.]+[ \t]+)?"[\w.]+\.\w+/[^"\n]*(?:mongo|/mgo\b)[^"\n]*"[ \t]*$`,
  // Bundler, Elixir and Composer load the driver without an import, and Django, Prisma and TypeORM by its name in the settings
  String.raw`\bMongo::Client\b|\{:mongodb\w*,|\bMongoDB\\(?:Client|Driver)\b|\bdefineMongooseModel\(`,
  String.raw`["'](?:django_mongodb_backend|djongo|nuxt-mongoose)["']|\bprovider\s*=\s*"mongodb"|\btype:\s*["']mongodb["']\s*,`,
].join("|"), "im");
/** Without quotes only as { $match: … }, because PHP has variables with these names */
const stages = /\$(match|lookup|unwind|facet|addFields|graphLookup|replaceRoot|sortByCount|unionWith|changeStream|bucketAuto|group|project)(?:["'`]\s*(?::|=>|,)|:(?!:))/g;
/** The shell, which needs no import */
const shell = /\bdb\.(?:getCollection\([^)\n]*\)|[a-z]\w*)\.(?:find|aggregate|insert(?:One|Many)|(?:update|replace|delete)One|createIndex)\(\s*[[{)]|\bdb\.(?:getSiblingDB|createCollection)\(\s*["'`]/;
/** Elixir: Mongo.find(:mongo, "orders", %{}). Meteor: new Mongo.Collection("orders"). */
const modulesOf = /\bMongo\.(?:(?:Ecto|Repo|Collection)\b|start_link\(|[a-z]\w*!?\([:@\w.()]+,\s*["@])/;
const driverCalls = /\b(?:insert_?(?:one|many)|(?:update|delete|replace)_?one|find_?one_?and_?(?:update|replace|delete|remove)|find_?by_?id_?and_?(?:update|delete|remove)|count_?documents|estimated_?document_?count)(?:async)?\s*(?:<[^()\n]*>)?\(/i;

/** 2: this file proves that the project uses MongoDB. 1: it is about MongoDB when the project is. */
function proof(text: string, kind: Kind): 0 | 1 | 2 {
  const some = new Set(Array.from(text.matchAll(stages), ([, stage]) => stage));
  if (some.size > 1 || (some.size > 0 && /\baggregate(?:Async)?\b/i.test(text))) return 2;
  const named = /mongo/i.test(text);
  const hasAddress = named && /mongodb(?:\+srv)?:\/\//i.test(text);
  if (kind === "data") return hasAddress ? 1 : 0;
  if (imports.test(text) || shell.test(text) || modulesOf.test(text) || (named && driverCalls.test(text))) return 2;
  // Ruby: Order.collection.watch, $mongo[:orders].watch
  const isRuby = kind === "ruby" && /\bcollection\.[a-z]|mongo\w*\[:/i.test(text);
  return some.size > 0 || hasAddress || isRuby || (named && /\bfind_?one\(/i.test(text)) || isDuplicateKey(text) ? 1 : 0;
}

type Kind = "script" | "python" | "ruby" | "markup" | "data" | "other";
const kindOf = (path: string): Kind =>
  /\.(?:[cm]?[jt]sx?|mongodb)$/i.test(path) ? "script" : /\.py$/i.test(path) ? "python" : /\.(?:rb|rake)$/i.test(path) ? "ruby"
    : /\.(?:vue|svelte)$/i.test(path) ? "markup" : data.test(path) ? "data" : "other";

/** Changes what the reader of names would take for something else. Every character keeps its place. */
function prepare(text: string, kind: Kind): string {
  // Only a file with MongoDB in it comes here, so the common case is a script
  if (kind === "script") return text.replace(/(^|[\s.(])#(?=[A-Za-z_$])/g, "$1 ");
  const blank = (part: string) => part.replace(/[^\n]/g, " ");
  // Docstrings have examples in them. And here // divides.
  if (kind === "python") {
    return text.replace(/"""[^]*?"""|'''[^]*?'''|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|#.*/g, (part, at: number) => {
      const isDocstring = /^(?:"""|''')/.test(part) && /(?:^|[^=([{,+%\s])\s*\n[ \t]*[rRuUbB]{0,2}$|^\s*$/.test(text.slice(Math.max(0, at - 80), at));
      return isDocstring ? blank(part) : part;
    }).replace(/([\w)\]] ?)\/\/(?=[ \w(])/g, "$1/ ");
  }
  // The same in Elixir and Ruby
  if (kind !== "markup") return text.replace(/^[ \t]*@(?:module|type)?doc[ \t]+(?:~[sS])?"""[^]*?"""|^=begin\b[^]*?^=end\b/gm, blank);
  let end = 0;
  let code = "";
  for (const { 1: tag, 2: script, index } of text.matchAll(/(<script\b[^>]*>)([^]*?)<\/script>/gi)) {
    code += blank(text.slice(end, index + tag.length)) + script;
    end = index + tag.length + script.length;
  }
  return code + blank(text.slice(end));
}

/** Bundles have lines without end */
function isPacked(text: string): boolean {
  const longest = 5_000;
  for (let from = 0; from < text.length;) {
    const end = text.indexOf("\n", from);
    const length = (end < 0 ? text.length : end) - from;
    if (length > longest && !text.startsWith("//# source", from)) return true;
    from += length + 1;
  }
  return false;
}

// ---------------------------------------------------------------------------
// What a call is made on

/** "this.db.collection()" for this.db.collection("a").watch, and "" for a call on nothing. `at` is where the name of the call begins. */
function receiver(text: string, at: number): string {
  const parts: string[] = [];
  let i = at;
  const skipSpace = () => {
    while (i > 0 && /\s/.test(text[i - 1])) i -= 1;
  };
  const skipBracket = (open: string, close: string) => {
    let depth = 0;
    const limit = Math.max(0, i - 4_000);
    while (i > limit) {
      i -= 1;
      if (text[i] === close) depth += 1;
      else if (text[i] === open) depth -= 1;
      if (depth === 0) return;
    }
  };
  while (parts.length < 12) {
    skipSpace();
    if (/->|::|\?\.|!\.|&\./.test(text.slice(i - 2, i))) i -= 2;
    else if (text[i - 1] === ".") i -= 1;
    else break;
    skipSpace();
    let suffix = "";
    for (;;) {
      if (text[i - 1] === ")") {
        skipBracket("(", ")");
        suffix = `()${suffix}`;
      } else if (text[i - 1] === "]") {
        skipBracket("[", "]");
        suffix = `[]${suffix}`;
      } else if (text[i - 1] === ">" && suffix.startsWith("()")) skipBracket("<", ">");
      else if (/[!?]/.test(text[i - 1] ?? "")) i -= 1;
      else break;
    }
    if (text.slice(i - 2, i) === "::" && suffix) i -= 2;
    let start = i;
    while (start > 0 && /[\w$@#]/.test(text[start - 1])) start -= 1;
    parts.unshift(text.slice(start, i).replace(/^[$@#]+/, "") + suffix);
    if (start === i) break;
    i = start;
  }
  return parts.join(".");
}

const isDatabase = (on: string) => /(?:^|\.|_)(?:\w*(?:db|DB|Db|[dD]atabase|[aA]dmin|[mM]ongo(?:db|DB|ose|[cC]lient)?)|conn(?:ection)?|client)(?:\(\)|\[\])*$/.test(on);
/** Knex, SQLAlchemy, Prisma and others have a db as well */
const strangers = /\b(?:knex|prisma|sequelize|supabase|firestore|drizzle|redis|session|func|engine|metadata|schema|query)\b/i;
const isCollection = (on: string, names: { has(name: string): boolean }) => !strangers.test(on) && (
  /(?:^|[._])(?:\w*(?:[cC]ollections?|Coll|_coll|Col|_col|Model|_model)|coll?|model)\d?(?:\(\)|\[\])*$/.test(on)
  || /(?:^|\.|_)\w*(?:db|DB|Db|[dD]atabase|[mM]ongo)(?:\(\)|\[\])*(?:\.\w+|\[\]|\.\w+\(\))$/.test(on)
  || /(?:client|Client|mongo)\[\](?:\[\])?$/.test(on)
  || names.has(/(\w+)(?:\(\))?$/.exec(on)?.[1] ?? ""));
/** find() and aggregate() give something that has methods of its own */
const isQuery = (on: string) => /\b(?:find\w*|aggregate|count\w*|distinct|updateOne|updateMany|deleteOne|deleteMany|replaceOne|sort|limit|skip|objects)\(\)|(?:query|cursor|aggregate|aggregation|find|queryset|\bqs?)(?:\(\))?$/i.test(on);

/** The names under which a file keeps collections and models: const orders = db.collection("orders") */
const declarations = [
  /(\w+)\s*(?::[^=\n]{1,80})?(?::=|=)\s*(?:await\s+)?[^=\n;]{0,120}?(?:\.|->)(?:[cC]ollection|[gs]et_?[cC]ollection|GetCollection|selectCollection)\s*(?:::)?(?:<[^()\n]*>)?\(/g,
  /(\w+)\s*(?::[^=\n]{1,120})?=\s*(?:[\w.]+\s*\|\|\s*)?(?:\w+\.)*(?:model|getModelForClass|discriminator|defineMongooseModel|getMongoRepository)\s*(?:<[^()]{0,200}>)?\(/g,
  /\bmodel\s*(?:<[^()]{0,200}>)?\(\s*["'`](\w+)["'`]/g,
  /(\w+)[?!]?\s*:\s*(?:mongoose\.|mongodb\.|mongodb::|&)*(?:\w*Model|ReturnModelType|Collection|Coroutine(?:Collection|Database)|Mongo(?:Collection|Database|Repository))\s*</g,
  /(\w+)\s*=\s*new\s+(?:Mongo|Meteor)\.Collection\b/g,
  // PHP: $orders = (new MongoDB\Client)->shop->orders
  /\$(\w+)\s*=\s*(?:\(new\s+\\?(?:MongoDB\\)?Client\b.*\)|\$(?:this->)?\w*(?:db|database|client|mongo)\w*)(?:->\w+)+\s*;/gi,
  /\bI?Mongo(?:Collection|Database|Client|Template|Operations)\s*(?:<[^;(){}=]*>)?\s+(\w+)/g,
  /(\w+)\s+\*mongo\.(?:Collection|Database|Client)\b/g,
  /^\s*(?:self\.)?(\w+)\s*(?::[^=\n]+)?=\s*(?:self\.)?(?:\w+\.)*\w*(?:db|database|client|mongo)\w*(?:\.\w+|\[[^\]\n]+\])+\s*$/gi,
  /^\s*class\s+(\w+)\s*\([^)\n]*\b(?:Dynamic)?Document\b/g,
];
/** const Order = require("../models/order"), import { Order } from "./order.model" */
const importedModels = /(?:const|let|var|import)\s+(?:\{([^}]{1,400})\}|(\w+))\s*(?:=\s*require\(|from)\s*["'`][^"'`\n]*(?:model|schema)[^"'`\n]*["'`]/gi;

function namesIn(text: string): Set<string> {
  const names = new Set<string>();
  for (const line of text.split("\n")) {
    if (line.length > 400 || !/ollection|odel|ongo|\bdb\b|atabase|client|Document/.test(line)) continue;
    for (const pattern of declarations) for (const [, name] of line.matchAll(pattern)) names.add(name);
  }
  for (const [, several, one] of text.matchAll(importedModels)) {
    for (const name of several?.split(",") ?? [one]) names.add(/(\w+)\s*$/.exec(name)?.[1] ?? "");
  }
  if (/include\s+Mongoid::Document|Mongo(?:DB|db)\\Laravel\\Eloquent\\Model/.test(text)) {
    for (const [, name] of text.matchAll(/^\s*class\s+(\w+)/gm)) names.add(name);
  }
  for (const word of ["", "this", "self", "const", "let", "var", "return", "exports", "default"]) names.delete(word);
  return names;
}

// ---------------------------------------------------------------------------
// Which of the names that were found are MongoDB

/** Methods that only MongoDB has, whatever they are called on */
const own = /^(?:insert(?:One|Many)|(?:update|delete|replace)One|findOneAnd\w+|countDocuments|estimatedDocumentCount|ensureIndex|convertToCapped|(?:create|update|drop|list|get)SearchIndex(?:es)?|(?:un)?hideIndex|bulkWrite)$/;
/** Methods of a database, which take a user or a role */
const accounts = /^(?:create|update|drop|grant|revoke)\w*(?:User|Role)s?\w*$/;
/** Calls that take the options of MongoDB */
const optionCalls = /^(?:create(?:Collection|Index|Indexes|View|Connection)|ensureIndex|index|IndexModel|indexModel|schema|\w*[sS]chema|model|find\w*|count\w*|aggregate|distinct|(?:update|delete|insert|replace)\w*|bulkWrite|watch|mapReduce|withOptions|start(?:Session|Transaction)|withTransaction|collection|getCollection|db|get(?:Database|Db)|connect|\w*[mM]ongo\w*|\w*[cC]lient|runCommand|adminCommand|command|createCollectionOptions|collectionOptions|set|setOptions)$/;
/** Operators that are no words of anything else */
const ownOperators = /^\$(?:where|function|accumulator|changeStream\w*|searchMeta|rankFusion|scoreFusion|listSearchIndexes|stdDev(?:Pop|Samp)|setWindowFields|lookup|unwind|addFields|elemMatch|graphLookup)$/;
const collectionCalls = /^(?:find\w*|(?:update|delete)(?:One|Many)|aggregate|countDocuments|count|distinct|exists|match|where)$/;
const camel = (name: string) => name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()).replace(/^[A-Z]/, (letter) => letter.toLowerCase()).replace(/Async$/, "");

/** `sure`: the file itself shows that it is about MongoDB. The others count because their project uses it, so they have to be plainer. */
type File = { path: string; text: string; kind: Kind; sure: boolean; proves: boolean; compiled: boolean };
type Reading = File & {
  /** Collections and models of this file, and the models of the others */
  names: { has(name: string): boolean };
  /** It speaks of a change stream or of what one gives: fullDocument, operationType */
  streams: boolean;
};

/** What stands between the brackets of a call, not more than a few lines */
const argumentsAt = (text: string, at: number) => /\(([^]{0,400})/.exec(text.slice(at, at + 480))?.[1] ?? "";
const databaseMethods = /^(?:create(?:Collection|View|Index(?:es)?)|dropDatabase|list\w+|get(?:Collection|Database)\w*|aggregate|stats|renameCollection|set(?:Profiling|Log)Level|fsync\w*|serverStatus|hostInfo|currentOp|killOp|getLastError\w*|getProfilingStatus|getLogComponents)$/;

function isMongoCall({ name, at, before }: Named<SupportEntry>, { text, kind, sure, names, streams }: Reading): boolean {
  // rs and sh are the helpers of the shell, unless the file has something else under that name
  const helper = /^(rs|sh)\./.exec(name)?.[1];
  if (helper) return kind === "script" && !new RegExp(String.raw`\b${helper}\s*(?:[=:,]|\bof\b|\bin\b)|[(,{]\s*${helper}\s*[),}]`).test(text);
  if (!before) return false;
  const on = receiver(text, at);
  const method = camel(name.replace(/^db\./, ""));
  const inside = argumentsAt(text, at);
  const known = isCollection(on, names);
  if (method === "watch") {
    if (/^\s*(?:["'`]|\(|\w+\s*=>|function|async\b|(?:key|path|file|dir)\w*\s*[,)])/i.test(inside)) return false;
    if (/(?:^|\.)(?:fs|gulp|chokidar|compiler|watcher|webpack|rollup|vite|sass|redis\w*|etcd\w*|k8s\w*|this|self)(?:\(\))?$/i.test(on)) return false;
    return known || (sure && on !== "" && (isDatabase(on) || streams));
  }
  if (accounts.test(method)) return isDatabase(on) && /\b(?:roles|privileges|pwd)\b/.test(inside);
  if (method === "collation") return !/^\s*["'`]/.test(inside) && (sure || isQuery(on) || /locale/.test(inside));
  if (/^(?:hint|explain|allowDiskUse|maxTimeMS|read|readPref|setReadPref)$/.test(method)) return known || isQuery(on);
  if (/^(?:start(?:Session|Transaction)|withTransaction)$/.test(method)) return sure && on !== "";
  if (own.test(method)) return sure || known;
  return known || (databaseMethods.test(method) && isDatabase(on));
}

const commandCalls = /^(?:\$?runCommandRaw|runCommand|adminCommand|command|executeCommand|executeDbAdminCommand)$/;
/** db.command("ping") and db.runCommand({ ping: 1 }), but not program.command("build") */
function isMongoCommand({ entries, frames }: Named<SupportEntry>, { text, sure, names }: Reading): boolean {
  const call = frames.findLast((frame) => frame.call && commandCalls.test(frame.call));
  if (!call) return false;
  const name = /([\w$]+)\s*(?:<[^()]*>)?\s*$/.exec(text.slice(Math.max(0, call.at - 80), call.at));
  if (!name) return false;
  const at = call.at - name[0].length;
  const on = receiver(text, at);
  if (isDatabase(on) || names.has(on)) return true;
  // PHP: new MongoDB\Driver\Command(['ping' => 1])
  const isKnown = on !== "" ? /^\$?(?:run|admin|executeDb)/.test(call.call!) : sure && /\bnew\s+[\\\w]*$/.test(text.slice(Math.max(0, at - 60), at));
  return isKnown && entries.length > 0;
}

function isMongoOperator({ name, entries, before, frames, at }: Named<SupportEntry>, { kind, sure, text }: Reading): boolean {
  if (entries.length === 0 || (kind !== "data" && !/^(?:[{,[(:.]|r|R)$/.test(before))) return false;
  // A server counts its stages as { "$changeStream": 0 }
  if (kind === "data" && entries.every((entry) => entry.kind === "stage")) return frames.at(-2)?.open === "[" || !frames.length;
  if (sure || ownOperators.test(name) || frames.some(({ call }) => call && collectionCalls.test(call))) return true;
  // Pages have names with a dollar sign too: { $score: $("#score") }
  return kind !== "script" && kind !== "markup" ? true : worst(entries) !== "works" && /^\W*\w+["'`]?\s*:\s*(?:[{[]|["'`]\$)/.test(text.slice(at, at + 60));
}

function isMongoOption({ name, at, frames, entries }: Named<SupportEntry>, { text, sure, kind }: Reading): boolean {
  const after = text.slice(at, at + 80);
  // The answers of a server have the same names. And { collMod, index: { keyPattern } } has nothing to do with errors.
  if (kind === "data" || [duplicateKey, refusedSchema].includes(entries[0].name)) return false;
  // SQL has collations too, and they are strings
  if (/^\W*collation["'`]?\s*(?::|=>|=)\s*(?:["'`]|None|null|undefined)/i.test(after)) return false;
  // A declaration: { capped?: boolean; timeseries: Optional[TimeSeriesConfig] = None }
  if (/^\w+\??\s*:\s*(?:boolean|bool|string|str|number|int|any|unknown|object|(?:\w+\.)*[A-Z]\w*[a-z]\w*(?:[<[][^\n;]*?[>\]])?)\s*(?:[;,)|=\n]|$)/.test(after)) return false;
  const call = frames.findLast((frame) => frame.open === "(")?.call;
  const isPlain = /^(?:(?:Capped|Time series|Clustered) collections|Encrypted fields|Change stream pre-images|Tailable cursors)$/.test(entries[0].name) || /^\W*collation\W+\{/.test(after);
  if (!isPlain && (!call || !optionCalls.test(call))) return false;
  if (sure || /locale/.test(after)) return true;
  // The companions of these options
  return isPlain && /\b(?:size|max|timeField|key|fields|awaitData)\b/.test(text.slice(Math.max(0, at - 80), at + 160));
}

function isMongo(named: Named<SupportEntry>, file: Reading): boolean {
  switch (named.as) {
    case "word": return false;
    case "key": return isMongoOperator(named, file);
    case "call": return isMongoCall(named, file);
    case "command": return isMongoCommand(named, file);
    case "option": return isMongoOption(named, file);
    case "value": return file.sure || /^(?:2dsphere|\$\$\w+|vector-\w+)$/.test(named.name);
  }
}

// ---------------------------------------------------------------------------
// One file

type Hit<E extends SupportEntry> = { name: string; entries: E[]; line: number };

/** When the place does not tell: $setUnion works as an expression, and as an accumulator it is new and rare */
function likely<E extends SupportEntry>(matches: E[]): E[] {
  if (matches.length < 2) return matches;
  const working = matches.filter(({ state }) => state === "works");
  return working.length > 0 && working.length < matches.length ? working : matches;
}

const duplicateKey = "keyValue of a duplicate key";
const refusedSchema = "additionalProperties in a schema";
/** Uses that no call and no key shows. `near` is something else that the file has to have. */
const patterns: { only?: RegExp; near?: RegExp; pattern: RegExp; entry: string }[] = [
  // err.keyValue, const { keyValue } = err, e.details["keyValue"], /E11000/.test(err.message)
  { pattern: /\b(?:e|err|error|ex|exc|exception|cause|reason)[?!]?\.(keyValue|keyPattern)\b/gi, entry: duplicateKey },
  { near: /\b11000\b|DuplicateKey/, pattern: /(?:\.|\[["'`]|\bget\(["'`]|[{,]\s*(?=\w+\s*[},]))(keyValue|keyPattern)\b/g, entry: duplicateKey },
  { pattern: /\b(E11000)\b/g, entry: duplicateKey },
  // Checks of requests have the same words, so $jsonSchema has to be there
  { near: /\$jsonSchema\b/, pattern: /\b(additionalProperties|patternProperties|minProperties|maxProperties)(?=["'`]?\s*(?::|=>))/g, entry: refusedSchema },
  // Spring and Elixir, and Ruby, which calls without brackets
  { only: /\.(?:java|kt|groovy|scala)$/, pattern: /\b(ChangeStreamRequest|ChangeStreamOptions|changeStream)(?=\s*[.(<])/g, entry: "$changeStream" },
  { pattern: /\b(Mongo\.watch\w*)(?=\s*\()/g, entry: "$changeStream" },
  { only: /\.(?:rb|rake)$/, pattern: /(?:collection|client|database|db|\])\.(watch)\b(?!\s*[(=])/g, entry: "$changeStream" },
  { pattern: /["'`.](oplog\.(?:rs|\$main))\b(?!\.stats)/g, entry: "$changeStream" },
  { only: /\.(?:java|kt|groovy|scala)$/, pattern: /(@TimeSeries|CollectionOptions\.timeSeries)\b(?=\()/g, entry: "Time series collections" },
  { only: /\.(?:rb|rake)$/, pattern: /\b(time_series)(?=:\s*\{)/g, entry: "Time series collections" },
  // MongoEngine makes a capped collection of these
  { only: /\.py$/, pattern: /["'](max_documents|max_size)["']\s*:(?!\s*None)/g, entry: "Capped collections" },
];
/** An option of the client that is not in the list by itself */
const replicaSet = /\b(?:replicaSet|setReplicaSet|SetReplicaSet|requiredReplicaSetName|ReplicaSetName|repl_set_name)["'`]?\s*(?::|=>|=|\()\s*(?:["'`][\w$]|process\.env|os\.(?:environ|getenv)|ENV\b|config\.)/g;
const inC = /\bmongoc_(?:collection|database|client)_(\w+?)(?=(?:_with_\w+)?\s*\()/g;
const address = /mongodb(?:\+srv)?:\/\/[^\s"'`<>]*\?([^\s"'`<>]+)/g;
const addressOptions: [RegExp, string][] = [
  [/^replicaSet=./i, "replSetGetStatus"],
  [/^readPreference=secondary$/i, "Read from secondaries"],
  [/^authMechanism=(MONGODB-\w+|GSSAPI|PLAIN|SCRAM-SHA-1)$/i, ""],
  [/^compressors=./i, "Network compression"],
];

/** A file that can have MongoDB in it */
function open(path: string, raw: string): File | undefined {
  if ((!anySign.test(raw) && !isDuplicateKey(raw)) || isPacked(raw)) return undefined;
  const kind = kindOf(path);
  const text = prepare(raw, kind);
  const level = proof(text, kind);
  // Nobody writes so much in one file without naming MongoDB, so it is a library
  if (!level && (kind === "data" || raw.length > 300_000)) return undefined;
  return { path, text, kind, sure: level > 0, proves: level > 1, compiled: /\n\/\/# sourceMappingURL=\S+\s*$/.test(raw.slice(-200)) || raw.includes("\n//# sourceMappingURL=data:") };
}

function namesOf<E extends SupportEntry>(file: File, models: Set<string>, entries: E[]): Hit<E>[] {
  const { path, text, kind, sure } = file;
  let own: Set<string> | undefined;
  const reading: Reading = {
    ...file,
    names: { has: (name) => models.has(name) || (own ??= namesIn(text)).has(name) },
    streams: /change_?stream|full_?document|operation_?type|resume_?(?:after|token)/i.test(text),
  };

  const hits: Hit<E>[] = [];
  let line = 1;
  let read = 0;
  const lineAt = (at: number) => {
    if (at < read) [line, read] = [1, 0];
    for (; read < at; read += 1) if (text.charCodeAt(read) === 10) line += 1;
    return line;
  };
  const hasVectors = /cosmosSearch|knnBeta/.test(text);
  /** Stages that nobody has checked, with the list they stand in */
  const unknown: { list: Frame; hit: Hit<E> }[] = [];
  const pipelines = new Set<Frame>();

  eachName(text, entries, (named) => {
    const list = named.as === "key" && named.frames.at(-1)?.open === "{" ? named.frames.at(-2) : undefined;
    if (list?.open === "[") {
      if (named.entries.some((entry) => entry.kind === "stage")) pipelines.add(list);
      else if (named.entries.length === 0) unknown.push({ list, hit: { name: named.name, entries: [], line: lineAt(named.at) } });
    }
    // self._aggregate() is a method of the app, and the call in it counts
    if (named.name.startsWith("_") || !isMongo(named, reading)) return;
    let matches = likely(named.entries);
    if (named.name === "$search" && matches[0]?.kind === "stage" && !hasVectors) {
      // As a stage it is the search of Atlas. Elsewhere it is a part of $text.
      if (list?.open !== "[" && !named.frames.some(({ call }) => /^(?:push|unshift|append|insert|concat|aggregate)$/.test(call ?? ""))) return;
      matches = entries.filter(({ name }) => name === "Text search with $search");
    }
    // The bulkWrite of a client says for each write where it goes. Without that, it is a collection that is called client.
    if (matches[0]?.name === "bulkWrite" && !/namespace/i.test(text)) matches = entries.filter(({ name }) => name === "Bulk writes");
    hits.push({ name: named.name, entries: matches, line: lineAt(named.at) });
  });
  for (const { list, hit } of unknown) if (sure && (pipelines.has(list) || list.call === "aggregate")) hits.push(hit);
  if (!sure) return hits;

  const isComment = (at: number) => /^\s*(?:\/\/|\/?\*|#)/.test(text.slice(text.lastIndexOf("\n", at) + 1, at + 2));
  const found = (name: string, wanted: string, at: number) => {
    const entry = entries.find((one) => one.name === wanted);
    if (entry && !isComment(at)) hits.push({ name, entries: [entry], line: lineAt(at) });
  };
  for (const { only, near, pattern, entry } of patterns) {
    if (kind === "data" || (only && !only.test(path)) || (near && !near.test(text))) continue;
    for (const match of text.matchAll(pattern)) found(match[1], entry, match.index);
  }
  for (const { index } of text.matchAll(replicaSet)) found("replicaSet", "replSetGetStatus", index);
  for (const { 0: name, 1: method, index } of text.matchAll(inC)) {
    const { exact } = lookUp(method, entries);
    const entry = exact.find(({ kind }) => kind === "command") ?? exact[0];
    if (entry) found(name, entry.name, index);
  }
  for (const { 1: query, index } of text.matchAll(address)) {
    for (const pair of query.split(/&(?:amp;)?/)) {
      const [pattern, entry] = addressOptions.find(([one]) => one.test(pair)) ?? [];
      if (pattern) found(pair.split("=")[0], entry || pattern.exec(pair)![1].toUpperCase(), index);
    }
  }
  return hits.sort((a, b) => a.line - b.line);
}

// ---------------------------------------------------------------------------
// All files

/** How many places a use keeps */
const placesKept = 20;
const isTest = (path: string) => /(?:^|\/)(?:tests?|specs?|__tests__|e2e|examples?|fixtures?|benchmarks?)\/|[._-](?:test|spec)s?\.\w+$|(?:^|\/)(?:test_|conftest)[^/]*\.py$|_test\.\w+$|Tests?\.(?:java|kt|cs|php)$/i.test(path);

/** Reads the files of a project and says which names of MongoDB they use. Rejects when `signal` is aborted. */
export async function scanFiles<E extends SupportEntry>(
  files: Iterable<SourceFile> | AsyncIterable<SourceFile>, entries: E[], { signal, onProgress }: ScanOptions = {},
): Promise<CodeReport<E>> {
  signal?.throwIfAborted();
  const progress = { files: 0, matching: 0 };
  let drawn = performance.now();
  /** Lets the page draw */
  const pause = async () => {
    if (performance.now() - drawn < 12) return;
    onProgress?.({ ...progress });
    await new Promise((resolve) => setTimeout(resolve));
    signal?.throwIfAborted();
    drawn = performance.now();
  };

  /** Known to be about MongoDB before its names are read. A compiled file waits until its source has not turned up. */
  const counts = ({ proves, compiled }: File) => proves && !compiled;

  const folders = new Set<string | undefined>();
  const opened: File[] = [];
  // Each file is a trip to the disk, so some are on their way while one is read
  const ahead: { path: string; text: Promise<string | undefined> }[] = [];
  const openNext = async () => {
    const { path, text } = ahead.shift()!;
    const content = await text;
    signal?.throwIfAborted();
    // Gone, or closed to the browser
    if (content === undefined) return;
    progress.files += 1;
    const file = open(path, content);
    if (file) opened.push(file);
    if (file && counts(file)) progress.matching += 1;
    await pause();
  };
  for await (const file of files) {
    if (!wantsFile(file.path, file.size)) continue;
    folders.add(file.folder);
    ahead.push({ path: file.path, text: file.text().catch(() => undefined) });
    if (ahead.length >= 16) await openNext();
  }
  while (ahead.length > 0) await openNext();

  // Without a file that proves it, the project only has methods with the same names.
  // What a compiler wrote counts when its source is not there.
  const stem = (path: string) => /([^/]+)\.\w+$/.exec(path)?.[1] ?? path;
  const written = new Set(opened.flatMap(({ path, compiled }) => (compiled ? [] : [stem(path)])));
  const read = opened.some(({ proves }) => proves) ? opened.filter(({ path, compiled }) => !compiled || !written.has(stem(path))) : [];
  const models = new Set(read.flatMap(({ sure, text }) => (sure ? [...namesIn(text)].filter((name) => /^[A-Z]/.test(name)) : [])));
  // The code of the app comes before its tests
  read.sort((a, b) => Number(isTest(a.path)) - Number(isTest(b.path)));

  const uses = new Map<string, Use<E>>();
  for (const file of read) {
    const seen = new Set<string>();
    for (const { name, entries: matches, line } of namesOf(file, models, entries)) {
      // insert_many and InsertManyAsync are one name in two languages, and validator and validationLevel are one option
      const id = matches[0]?.kind === "option" ? matches[0].name : [camel(name), ...matches.map((entry) => `${entry.kind} ${entry.name}`)].join(" ");
      if (seen.has(`${id} ${line}`)) continue;
      seen.add(`${id} ${line}`);
      const use = uses.get(id) ?? { name, entries: matches, places: [], total: 0 };
      use.total += 1;
      if (use.places.length < placesKept) use.places.push({ file: file.path, line });
      uses.set(id, use);
    }
    if (!counts(file) && (file.proves || seen.size > 0)) progress.matching += 1;
    await pause();
  }
  onProgress?.({ ...progress });

  const rank = ({ entries: matches }: Use<E>) => {
    const state = worst(matches);
    // Right after what is refused comes what nobody has checked
    return state === "no" ? 0 : state ? stateOrder.indexOf(state) + 1 : 1;
  };
  const [folder] = folders.size === 1 ? folders : [];
  return {
    from: "code", ...(folder ? { folder } : {}), ...progress,
    uses: [...uses.values()].sort((a, b) => rank(a) - rank(b) || b.total - a.total || a.name.localeCompare(b.name)),
  };
}

// ---------------------------------------------------------------------------
// Files of the browser

/** The files of <input type="file" webkitdirectory> */
export function* filesFromInput(list: Iterable<File_>): Generator<SourceFile> {
  for (const file of list) {
    const [folder, ...rest] = (file.webkitRelativePath || file.name).split("/");
    yield { path: rest.length > 0 ? rest.join("/") : folder, size: file.size, text: () => file.text(), ...(rest.length > 0 ? { folder } : {}) };
  }
}
type File_ = Pick<globalThis.File, "name" | "size" | "text" | "webkitRelativePath">;

/** The files of the folders that were dropped. Call it in the drop event: the browser empties `transfer` after that. */
export function filesFromDrop(transfer: DataTransfer): AsyncIterable<SourceFile> {
  const dropped = [...transfer.items].flatMap((item) => (item.kind === "file" && item.webkitGetAsEntry()) || []);
  const [only] = dropped;
  if (dropped.length === 1 && only.isDirectory) return walk(only as FileSystemDirectoryEntry, "", only.name);
  return (async function* several() {
    for (const entry of dropped) {
      if (entry.isDirectory ? wantsFolder(entry.name) : true) yield* walk(entry, entry.name);
    }
  })();
}

async function* walk(entry: FileSystemEntry, path: string, folder?: string): AsyncGenerator<SourceFile> {
  if (entry.isFile) {
    // Asking for the size opens the file, so the name is asked first
    if (!wantsFile(path, 1)) return;
    const file = await new Promise<globalThis.File | undefined>((resolve) => (entry as FileSystemFileEntry).file(resolve, () => resolve(undefined)));
    if (file) yield { path, size: file.size, text: () => file.text(), ...(folder ? { folder } : {}) };
    return;
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  for (;;) {
    // Not more than 100 at a time, and an empty list at the end
    const some = await new Promise<FileSystemEntry[]>((resolve) => reader.readEntries(resolve, () => resolve([])));
    if (some.length === 0) return;
    for (const child of some) {
      const at = path ? `${path}/${child.name}` : child.name;
      if (child.isFile || wantsFolder(at)) yield* walk(child, at, folder);
    }
  }
}
