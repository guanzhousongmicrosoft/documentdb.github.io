// Parses the small part of the shell language that the playground accepts:
// `db.<collection>.<method>(<arguments>)` with chained methods. It reads the
// text and never evaluates it, so nothing a visitor types runs as code.

export class ObjectId {
  constructor(readonly hex: string) {}
  toString() {
    return this.hex;
  }
}

export class Timestamp {
  constructor(readonly t: number, readonly i: number) {}
  toString() {
    return `${this.t}:${this.i}`;
  }
}

/** The one database of the preview, which is also the name of the sample data in the container */
export const DATABASE_NAME = "StoreData";

export type Doc = { [key: string]: unknown };
export type Call = { name: string; args: unknown[] };
export type CollectionStatement = { kind: "collection"; collection: string; calls: Call[] };
export type Statement =
  | CollectionStatement
  | { kind: "show"; what: "collections" | "dbs" }
  | { kind: "use"; database: string };

export class QueryError extends Error {
  constructor(message: string, readonly index?: number) {
    super(message);
    this.name = "QueryError";
  }
}

const OPEN_QUOTES: Record<string, string> = {
  '"': '"',
  "'": "'",
  // Word processors and chat apps turn straight quotes into these
  "\u201c": "\u201d",
  "\u2018": "\u2019",
};
const IDENTIFIER_START = /[A-Za-z_$]/;
const IDENTIFIER_PART = /[A-Za-z0-9_$]/;
const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", 0: "\0" };

class Reader {
  position = 0;
  constructor(readonly text: string) {}

  skipSpace() {
    for (;;) {
      while (/\s/.test(this.text[this.position] ?? "")) this.position += 1;
      if (this.text.startsWith("//", this.position)) {
        const end = this.text.indexOf("\n", this.position);
        this.position = end === -1 ? this.text.length : end + 1;
      } else if (this.text.startsWith("/*", this.position)) {
        const end = this.text.indexOf("*/", this.position + 2);
        if (end === -1) throw new QueryError("Close this comment with */.", this.position);
        this.position = end + 2;
      } else {
        return;
      }
    }
  }

  peek() {
    this.skipSpace();
    return this.text[this.position];
  }

  take(character: string) {
    if (this.peek() !== character) return false;
    this.position += 1;
    return true;
  }

  expect(character: string, message: string) {
    if (!this.take(character)) throw new QueryError(message, this.position);
  }

  identifier() {
    this.skipSpace();
    const start = this.position;
    if (!IDENTIFIER_START.test(this.text[start] ?? "")) return null;
    this.position += 1;
    while (IDENTIFIER_PART.test(this.text[this.position] ?? "")) this.position += 1;
    return this.text.slice(start, this.position);
  }

  string() {
    const start = this.position;
    const close = OPEN_QUOTES[this.text[start]];
    this.position += 1;
    let value = "";
    for (;;) {
      const character = this.text[this.position];
      if (character === undefined || character === "\n") {
        throw new QueryError(`This text has no closing ${close}.`, start);
      }
      this.position += 1;
      if (character === close || (close !== character && character === '"' && close === "\u201d")) return value;
      if (character !== "\\") {
        value += character;
        continue;
      }
      const escaped = this.text[this.position];
      this.position += 1;
      if (escaped === "u" || escaped === "x") {
        const length = escaped === "u" ? 4 : 2;
        const code = this.text.slice(this.position, this.position + length);
        if (!new RegExp(`^[0-9a-fA-F]{${length}}$`).test(code)) {
          throw new QueryError("This escape needs hexadecimal digits.", this.position);
        }
        this.position += length;
        value += String.fromCharCode(parseInt(code, 16));
      } else {
        value += ESCAPES[escaped] ?? escaped ?? "";
      }
    }
  }

  regularExpression() {
    const start = this.position;
    this.position += 1;
    let pattern = "";
    let inClass = false;
    for (;;) {
      const character = this.text[this.position];
      if (character === undefined || character === "\n") {
        throw new QueryError("This pattern has no closing /.", start);
      }
      this.position += 1;
      if (character === "\\") {
        pattern += character + (this.text[this.position] ?? "");
        this.position += 1;
        continue;
      }
      if (character === "[") inClass = true;
      if (character === "]") inClass = false;
      if (character === "/" && !inClass) break;
      pattern += character;
    }
    const flags = /^[a-z]*/.exec(this.text.slice(this.position))![0];
    this.position += flags.length;
    try {
      return new RegExp(pattern, flags.replace(/[xg]/g, ""));
    } catch {
      throw new QueryError("This pattern is not a valid regular expression.", start);
    }
  }

  number() {
    const match = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(this.text.slice(this.position));
    if (!match) return null;
    this.position += match[0].length;
    return Number(match[0]);
  }

  arguments() {
    this.expect("(", "Add parentheses after the method name.");
    const values: unknown[] = [];
    while (this.peek() !== ")") {
      if (this.peek() === undefined) throw new QueryError("Close this with ).", this.position);
      values.push(this.value());
      if (!this.take(",") && this.peek() !== ")") {
        throw new QueryError("Expected a comma or a closing ) here.", this.position);
      }
    }
    this.position += 1;
    return values;
  }

  value(): unknown {
    const character = this.peek();
    const start = this.position;
    if (character === undefined) throw new QueryError("The query stops before it is finished.", start);
    if (character === "{") return this.object();
    if (character === "[") return this.array();
    if (character in OPEN_QUOTES) return this.string();
    if (character === "/") return this.regularExpression();
    if (/[-+.\d]/.test(character)) {
      const number = this.number();
      if (number !== null) return number;
    }
    const word = this.identifier();
    if (word === null) throw new QueryError(`“${character}” is not expected here.`, start);
    if (word === "true") return true;
    if (word === "false") return false;
    if (word === "null" || word === "undefined") return null;
    if (word === "new") return this.value();
    if (this.peek() === "(") return this.construct(word, start);
    throw new QueryError(`Put quotes around text values: "${word}".`, start);
  }

  construct(name: string, start: number) {
    const [first, second] = this.arguments();
    switch (name) {
      case "ISODate":
      case "Date": {
        const date = first === undefined ? new Date() : new Date(first as string | number);
        if (Number.isNaN(date.getTime())) {
          throw new QueryError('Write dates like ISODate("2026-01-31").', start);
        }
        return date;
      }
      case "ObjectId":
        return new ObjectId(typeof first === "string" ? first : newObjectId().hex);
      case "Timestamp":
        return typeof first === "object" && first !== null
          ? new Timestamp(Number((first as Doc).t), Number((first as Doc).i))
          : new Timestamp(Number(first), Number(second ?? 0));
      case "UUID":
        return String(first);
      case "NumberInt":
      case "Int32":
      case "NumberLong":
      case "Long":
      case "NumberDecimal":
      case "Decimal128":
      case "Double":
        return Number(first);
      case "RegExp":
        try {
          return new RegExp(String(first), typeof second === "string" ? second : "");
        } catch {
          throw new QueryError("This pattern is not a valid regular expression.", start);
        }
      default:
        throw new QueryError(`This preview does not know ${name}().`, start);
    }
  }

  array() {
    this.position += 1;
    const values: unknown[] = [];
    while (this.peek() !== "]") {
      if (this.peek() === undefined) throw new QueryError("Close this list with ].", this.position);
      values.push(this.value());
      if (!this.take(",") && this.peek() !== "]") {
        throw new QueryError("Expected a comma or a closing ] here.", this.position);
      }
    }
    this.position += 1;
    return values;
  }

  object() {
    this.position += 1;
    const result: Doc = {};
    while (this.peek() !== "}") {
      const start = this.position;
      const character = this.peek();
      if (character === undefined) throw new QueryError("Close this with }.", this.position);
      let key: string | null;
      if (character in OPEN_QUOTES) {
        key = this.string();
      } else if (/\d/.test(character)) {
        key = String(this.number());
      } else {
        key = this.identifier();
        if (key !== null && this.text[this.position] === ".") {
          const path = /^[\w$.]+/.exec(this.text.slice(start))![0];
          throw new QueryError(`Put quotes around field names that contain a dot: "${path}".`, start);
        }
      }
      if (key === null) throw new QueryError("Expected a field name here.", start);
      this.expect(":", `Add a colon after “${key}”.`);
      // A plain assignment to __proto__ would change the object instead of adding a field
      Object.defineProperty(result, key, {
        value: this.value(),
        enumerable: true,
        configurable: true,
        writable: true,
      });
      if (!this.take(",") && this.peek() !== "}") {
        throw new QueryError("Expected a comma or a closing } here.", this.position);
      }
    }
    this.position += 1;
    return result;
  }
}

let counter = 0;
export function newObjectId(): ObjectId {
  counter += 1;
  const seconds = Math.floor(Date.now() / 1000).toString(16).padStart(8, "0");
  const random = Math.floor(Math.random() * 0xffffffffff).toString(16).padStart(10, "0");
  return new ObjectId(`${seconds}${random}${counter.toString(16).padStart(6, "0")}`);
}

function readCollectionStatement(reader: Reader): CollectionStatement {
  const start = reader.position;
  if (reader.identifier() !== "db") {
    throw new QueryError("Start the query with db, as in db.stores.find().", start === 0 ? 0 : reader.position);
  }

  let collection: string | null = null;
  if (reader.take("[")) {
    if (!((reader.peek() ?? "") in OPEN_QUOTES)) throw new QueryError("Expected a collection name in quotes.", reader.position);
    collection = reader.string();
    reader.expect("]", "Close this with ].");
  } else {
    reader.expect(".", "Add a collection name after db, as in db.stores.");
    collection = reader.identifier();
    if (collection === "getCollection" && reader.peek() === "(") {
      collection = String(reader.arguments()[0]);
    }
  }
  if (!collection) throw new QueryError("Add a collection name after db, as in db.stores.", reader.position);

  const calls: Call[] = [];
  while (reader.take(".")) {
    const start = reader.position;
    const name = reader.identifier();
    if (!name) throw new QueryError("Add a method here, such as find().", start);
    calls.push({ name, args: reader.arguments() });
  }
  if (calls.length === 0) {
    throw new QueryError(`Add a method, as in db.${collection}.find().`, reader.position);
  }
  reader.take(";");
  return { kind: "collection", collection, calls };
}

export function parseStatement(text: string): Statement {
  const reader = new Reader(text);
  if (reader.peek() === undefined) throw new QueryError("Write a query, or pick a question.");

  const plain = text.trim().replace(/;$/, "").trim();
  const show = /^show\s+(collections|tables|dbs|databases)$/i.exec(plain);
  if (show) return { kind: "show", what: /^(c|t)/i.test(show[1]) ? "collections" : "dbs" };
  const use = /^use\s+([\w-]+)$/i.exec(plain);
  if (use) return { kind: "use", database: use[1] };
  if (/^(select|with|insert|update|delete)\s/i.test(plain)) {
    throw new QueryError("This box takes MongoDB queries. Choose SQL to see the same question as SQL.", 0);
  }

  const statement = readCollectionStatement(reader);
  if (reader.peek() !== undefined) {
    throw new QueryError("Run one query at a time. This text comes after the end of the first.", reader.position);
  }
  return statement;
}

// Lines that only choose a database. There is one here, so they change nothing.
const CHOOSES_DATABASE = /(?:use\s+[\w-]+|db\s*=\s*db\.getSiblingDB\([^)\n]*\));?[^\S\n]*(?:\n|$)/y;

/** Reads a block of queries that follow each other, as the documentation shows them */
export function parseStatements(text: string): CollectionStatement[] {
  const reader = new Reader(text);
  const statements: CollectionStatement[] = [];
  while (reader.peek() !== undefined) {
    CHOOSES_DATABASE.lastIndex = reader.position;
    const choice = CHOOSES_DATABASE.exec(text);
    if (choice) reader.position += choice[0].length;
    else statements.push(readCollectionStatement(reader));
  }
  if (statements.length === 0) throw new QueryError("Write a query, as in db.stores.find().");
  return statements;
}
