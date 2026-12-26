// Writes the SQL that asks PostgreSQL the same question, through the functions
// of the DocumentDB extension.
import { DATABASE_NAME, ObjectId, parseStatement, QueryError, Timestamp, type Doc } from "./parse";

export function toExtendedJson(value: unknown): unknown {
  if (value instanceof Date) return { $date: value.toISOString() };
  if (value instanceof RegExp) return { $regex: value.source, $options: value.flags };
  if (value instanceof ObjectId) return { $oid: value.hex };
  if (value instanceof Timestamp) return { $timestamp: { t: value.t, i: value.i } };
  if (Array.isArray(value)) return value.map(toExtendedJson);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, toExtendedJson(entry)]));
  }
  return value ?? null;
}

const WIDTH = 68;

/** JSON with short values kept on one line, so the statement stays readable */
export function compactJson(value: unknown, indent = "", width = WIDTH): string {
  const flat = Array.isArray(value) || (value !== null && typeof value === "object")
    ? JSON.stringify(value, null, 1).replace(/\n\s*/g, " ")
    : JSON.stringify(value);
  if (flat.length + indent.length <= width || value === null || typeof value !== "object") return flat;
  const inner = `${indent}  `;
  const lines = Array.isArray(value)
    ? value.map((entry) => inner + compactJson(entry, inner, width))
    : Object.entries(value).map(([key, entry]) => `${inner}${JSON.stringify(key)}: ${compactJson(entry, inner, width)}`);
  const [open, close] = Array.isArray(value) ? "[]" : "{}";
  return `${open}\n${lines.join(",\n")}\n${indent}${close}`;
}

function call(name: string, spec: Doc, select = "document") {
  const json = compactJson(toExtendedJson(spec), "    ").replace(/'/g, "''");
  return select === "document"
    ? `SELECT document\nFROM ${name}(\n    '${DATABASE_NAME}',\n    '${json}'\n);`
    : `SELECT ${name}(\n    '${DATABASE_NAME}',\n    '${json}'\n);`;
}

/** Returns null for statements that have no single SQL counterpart */
export function toSql(text: string): string | null {
  let statement;
  try {
    statement = parseStatement(text);
  } catch (error) {
    if (error instanceof QueryError) return null;
    throw error;
  }
  if (statement.kind !== "collection") return null;
  const { collection, calls: [first, ...rest] } = statement;
  const filter = (first.args[0] ?? {}) as Doc;
  const countSql = () => call("documentdb_api_catalog.bson_aggregation_count", { count: collection, query: filter });
  switch (first.name) {
    case "find":
    case "findOne": {
      if (rest.some(({ name }) => name === "count" || name === "size")) return countSql();
      const spec: Doc = { find: collection, filter };
      if (first.args[1]) spec.projection = first.args[1];
      for (const { name, args } of rest) {
        if (name === "sort" || name === "limit" || name === "skip") spec[name] = args[0];
      }
      if (first.name === "findOne") spec.limit = 1;
      return call("documentdb_api_catalog.bson_aggregation_find", spec);
    }
    case "aggregate":
      return call("documentdb_api_catalog.bson_aggregation_pipeline", {
        aggregate: collection, pipeline: first.args[0] ?? [], cursor: {},
      });
    case "countDocuments":
    case "count":
      return countSql();
    case "distinct":
      return call("documentdb_api_catalog.bson_aggregation_distinct", {
        distinct: collection, key: first.args[0], query: first.args[1] ?? {},
      });
    case "insertOne":
    case "insertMany": {
      const documents = first.name === "insertOne" ? [first.args[0]] : (first.args[0] as unknown[]);
      return call("documentdb_api.insert", { insert: collection, documents }, "result");
    }
    case "updateOne":
    case "updateMany":
      return call("documentdb_api.update", {
        update: collection,
        updates: [{ q: filter, u: first.args[1] ?? {}, multi: first.name === "updateMany" }],
      }, "result");
    case "deleteOne":
    case "deleteMany":
      return call("documentdb_api.delete", {
        delete: collection, deletes: [{ q: filter, limit: first.name === "deleteOne" ? 1 : 0 }],
      }, "result");
    default:
      return null;
  }
}
