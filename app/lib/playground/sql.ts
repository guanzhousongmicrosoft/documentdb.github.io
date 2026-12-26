// Writes the SQL that asks PostgreSQL the same question, through the functions
// of the DocumentDB extension.
import { DATABASE_NAME, ObjectId, parseStatement, QueryError, Timestamp, type Doc } from "./parse";

export type Range = { start: number; end: number };
export type Sql = {
  text: string;
  /** The parts that came from the visitor's own query */
  yours: Range[];
};

/** Characters per line until the page has measured its column */
export const SQL_WIDTH = 92;

/** A part of the visitor's query inside the statement */
class Yours {
  constructor(readonly value: unknown) {}
}
// Two characters that are never part of a text mark such a part while the lines are being filled
const START = "\ufdd0";
const END = "\ufdd1";
const MARKS = /[\ufdd0\ufdd1]/g;
const lengthOf = (text: string) => text.replace(MARKS, "").length;

function toExtendedJson(value: unknown): unknown {
  if (value instanceof Date) return { $date: value.toISOString() };
  if (value instanceof RegExp) return { $regex: value.source, ...(value.flags && { $options: value.flags }) };
  if (value instanceof ObjectId) return { $oid: value.hex };
  if (value instanceof Timestamp) return { $timestamp: { t: value.t, i: value.i } };
  if (Array.isArray(value)) return value.map(toExtendedJson);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, toExtendedJson(entry)]));
  }
  return value ?? null;
}

const yours = (value: unknown) => new Yours(toExtendedJson(value));

// Inside a single-quoted SQL string, a single quote is written twice
const scalar = (value: unknown) =>
  JSON.stringify(value).replace(/'/g, "''").replace(MARKS, (mark) => `\\u${mark.charCodeAt(0).toString(16)}`);

function flat(value: unknown): string {
  if (value instanceof Yours) return START + flat(value.value) + END;
  if (Array.isArray(value)) return `[${value.map(flat).join(", ")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.entries(value).map(([key, entry]) => `${scalar(key)}: ${flat(entry)}`).join(", ")}}`;
  }
  return scalar(value);
}

const isNested = (value: unknown) => value instanceof Yours || (value !== null && typeof value === "object");

/**
 * JSON that fills a column. Each line takes as many entries as fit, and an entry
 * that is too long for a line of its own is broken up in the same way.
 * `at` is where the value starts in its line, `indent` how far that line is
 * indented, and `after` how much follows the value in its last line.
 */
function fill(value: unknown, width: number, at: number, indent: number, after: number): string {
  const line = flat(value);
  if (at + lengthOf(line) + after <= width) return line;
  if (value instanceof Yours) return START + fill(value.value, width, at, indent, after) + END;
  if (value === null || typeof value !== "object") return line;

  const isList = Array.isArray(value);
  const entries: [string, unknown][] = isList
    ? value.map((entry) => ["", entry])
    : Object.entries(value).map(([key, entry]) => [`${scalar(key)}: `, entry]);
  const inner = indent + 2;
  let result = isList ? "[" : "{";
  let column = at + 1;
  let lineIndent = indent;
  let broken = false;
  entries.forEach(([label, entry], index) => {
    const gap = index === 0 ? 0 : 1;
    const follows = index === entries.length - 1 ? after + 1 : 1;
    const needed = lengthOf(label) + lengthOf(flat(entry)) + follows;
    const nested = isNested(entry);
    // An entry that has to break anyway can start here, right behind its name
    const starts = nested && inner + needed > width && (label !== "" || index === 0)
      && column + gap + lengthOf(label) + 1 <= width;
    // What follows an entry of several lines gets a line of its own
    if (!(broken && nested) && (column + gap + needed <= width || starts)) {
      result += " ".repeat(gap);
      column += gap;
    } else {
      result += `\n${" ".repeat(inner)}`;
      column = inner;
      lineIndent = inner;
    }
    const printed = label + fill(entry, width, column + lengthOf(label), lineIndent, follows);
    broken = printed.includes("\n");
    result += printed;
    column = broken ? lengthOf(printed.slice(printed.lastIndexOf("\n") + 1)) : column + lengthOf(printed);
    if (index < entries.length - 1) {
      result += ",";
      column += 1;
    }
  });
  return result + (isList ? "]" : "}");
}

function call(name: string, spec: Doc, width: number, returns: "document" | "result" = "document"): Sql {
  const [schema, method] = name.split(".");
  const argument = `('${DATABASE_NAME}',`;
  const [select, from] = returns === "document" ? ["SELECT document", "FROM "] : ["", "SELECT "];
  // The name goes on as few lines as the column allows. SQL lets a line end after the dot.
  const opening = [
    `${select}${select && " "}${from}${name}${argument}`,
    `${select}${select && "\n"}${from}${name}${argument}`,
    `${select}${select && "\n"}${from}${schema}.\n  ${method}${argument}`,
    `${select}${select && "\n"}${from}${schema}.\n  ${method}(\n  '${DATABASE_NAME}',`,
  ];
  const head = opening.find((text) => text.split("\n").every((line) => line.length <= width)) ?? opening[3];
  const marked = `${head}\n  '${fill(spec, width, 3, 2, 3)}');`;

  let text = "";
  const parts: Range[] = [];
  for (const character of marked) {
    if (character === START) parts.push({ start: text.length, end: text.length });
    else if (character === END) parts[parts.length - 1].end = text.length;
    else text += character;
  }
  return { text, yours: parts };
}

/** Null for statements that have no single SQL counterpart. `width` is the room for a line, in characters. */
export function writeSql(query: string, width = SQL_WIDTH): Sql | null {
  let statement;
  try {
    statement = parseStatement(query);
  } catch (error) {
    if (error instanceof QueryError) return null;
    throw error;
  }
  if (statement.kind !== "collection") return null;
  const { collection, calls: [first, ...rest] } = statement;
  const given = (value: unknown) => (value === undefined ? {} : yours(value));
  const filter = given(first.args[0]);
  const countSql = () => call("documentdb_api_catalog.bson_aggregation_count", { count: collection, query: filter }, width);
  switch (first.name) {
    case "find":
    case "findOne": {
      if (rest.some(({ name }) => name === "count" || name === "size")) return countSql();
      const spec: Doc = { find: collection, filter };
      if (first.args[1]) spec.projection = yours(first.args[1]);
      for (const { name, args } of rest) {
        if (name === "sort" || name === "limit" || name === "skip") spec[name] = yours(args[0]);
      }
      if (first.name === "findOne") spec.limit = 1;
      return call("documentdb_api_catalog.bson_aggregation_find", spec, width);
    }
    case "aggregate":
      return call("documentdb_api_catalog.bson_aggregation_pipeline", {
        aggregate: collection, cursor: {}, pipeline: yours(first.args[0] ?? []),
      }, width);
    case "countDocuments":
    case "count":
      return countSql();
    case "distinct":
      return call("documentdb_api_catalog.bson_aggregation_distinct", {
        distinct: collection, key: yours(first.args[0]), query: given(first.args[1]),
      }, width);
    case "insertOne":
    case "insertMany": {
      const documents = first.name === "insertOne" ? [yours(first.args[0])] : yours(first.args[0]);
      return call("documentdb_api.insert", { insert: collection, documents }, width, "result");
    }
    case "updateOne":
    case "updateMany":
      return call("documentdb_api.update", {
        update: collection,
        updates: [{ q: filter, u: given(first.args[1]), multi: first.name === "updateMany" }],
      }, width, "result");
    case "deleteOne":
    case "deleteMany":
      return call("documentdb_api.delete", {
        delete: collection, deletes: [{ q: filter, limit: first.name === "deleteOne" ? 1 : 0 }],
      }, width, "result");
    default:
      return null;
  }
}
