// Prints values the way the shell does: unquoted keys, short values on one line.
import { ObjectId, Timestamp, type Doc } from "./parse";

export type TokenKind = "key" | "string" | "number" | "constant" | "date" | "mark" | "space" | "name" | "operator" | "comment";
export type Token = { kind: TokenKind; text: string };

const PLAIN_KEY = /^[A-Za-z_$][\w$]*$/;
const token = (kind: TokenKind, text: string): Token => ({ kind, text });
const isObject = (value: unknown): value is Doc =>
  value !== null && typeof value === "object" && !Array.isArray(value)
  && !(value instanceof Date) && !(value instanceof RegExp)
  && !(value instanceof ObjectId) && !(value instanceof Timestamp);

function scalar(value: unknown): Token[] {
  if (value === null || value === undefined) return [token("constant", "null")];
  if (typeof value === "string") return [token("string", JSON.stringify(value))];
  if (typeof value === "number") return [token("number", String(value))];
  if (typeof value === "boolean") return [token("constant", String(value))];
  if (value instanceof Date) return [token("date", `ISODate("${value.toISOString()}")`)];
  if (value instanceof ObjectId) return [token("date", `ObjectId("${value.hex}")`)];
  if (value instanceof Timestamp) return [token("date", `Timestamp(${value.t}, ${value.i})`)];
  return [token("string", String(value))];
}

const keyOf = (key: string) => token("key", PLAIN_KEY.test(key) ? key : JSON.stringify(key));
const lengthOf = (tokens: Token[]) => tokens.reduce((sum, { text }) => sum + text.length, 0);

function flat(value: unknown): Token[] {
  if (Array.isArray(value)) {
    if (value.length === 0) return [token("mark", "[]")];
    return [
      token("mark", "[ "),
      ...value.flatMap((entry, index) => [...(index ? [token("mark", ", ")] : []), ...flat(entry)]),
      token("mark", " ]"),
    ];
  }
  if (isObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return [token("mark", "{}")];
    return [
      token("mark", "{ "),
      ...entries.flatMap(([key, entry], index) => [
        ...(index ? [token("mark", ", ")] : []), keyOf(key), token("mark", ": "), ...flat(entry),
      ]),
      token("mark", " }"),
    ];
  }
  return scalar(value);
}

export function print(value: unknown, width = 76, indent = ""): Token[] {
  const oneLine = flat(value);
  const nested = Array.isArray(value) || isObject(value);
  if (!nested || lengthOf(oneLine) + indent.length <= width) return oneLine;
  const inner = `${indent}  `;
  const entries: [Token[], unknown][] = Array.isArray(value)
    ? value.map((entry) => [[], entry])
    : Object.entries(value as Doc).map(([key, entry]) => [[keyOf(key), token("mark", ": ")], entry]);
  const [open, close] = Array.isArray(value) ? "[]" : "{}";
  return [
    token("mark", open),
    ...entries.flatMap(([label, entry], index) => [
      token("space", `\n${inner}`),
      ...label,
      ...print(entry, width, inner),
      ...(index < entries.length - 1 ? [token("mark", ",")] : []),
    ]),
    token("space", `\n${indent}`),
    token("mark", close),
  ];
}

/** Field paths named in a query, such as sales.revenue */
export const pathsIn = (query: string) => [...new Set(query.match(/[A-Za-z_][\w]*(?:\.[\w]+)*/g) ?? [])];

function brief(value: unknown): Token[] {
  if (Array.isArray(value)) return [token("mark", `[${value.length}]`)];
  if (value instanceof Date) return [token("date", value.toISOString().slice(0, 16).replace("T00:00", "").replace("T", " "))];
  return isObject(value) && lengthOf(flat(value)) > 40 ? [token("mark", "{…}")] : flat(value);
}

/** An object cut down to the fields that were asked for */
function part(value: Doc, fields: string[]): Token[] {
  const rest = Object.keys(value).length > fields.length;
  return [
    token("mark", "{ "),
    ...fields.flatMap((field, index) => [
      ...(index ? [token("mark", ", ")] : []), keyOf(field), token("mark", ": "), ...brief(value[field]),
    ]),
    token("mark", rest ? ", … }" : " }"),
  ];
}

/** The fields that have the same value in all of several documents, and so do not tell them apart */
export function alikeIn(documents: unknown[]): Set<string> {
  const [first, ...rest] = documents.filter(isObject);
  if (!first || rest.length === 0) return new Set();
  const written = (value: unknown) => textOf(flat(value));
  return new Set(Object.keys(first).filter((key) => rest.every((other) => written(other[key]) === written(first[key]))));
}

/**
 * One line per document: scalars in full, nested values as {…} and [3]. The
 * fields a query asks about follow the name, so the line shows why it is there.
 */
export function preview(document: Doc, paths: string[] = [], alike: Set<string> = new Set()): Token[] {
  const asked = new Set(paths.map((path) => path.split(".")[0]));
  // The id and what every row has in common say little at a glance, so they go last
  const rank = (key: string) => (key === "name" ? 0 : key === "_id" ? 3 : alike.has(key) ? 4 : asked.has(key) ? 1 : 2);
  const ordered = Object.entries(document).sort(([a], [b]) => rank(a) - rank(b));
  if (ordered.length === 0) return [token("mark", "{}")];
  return [
    token("mark", "{ "),
    ...ordered.flatMap(([key, value], index) => {
      const fields = isObject(value)
        ? [...new Set(paths.filter((path) => path.startsWith(`${key}.`)).map((path) => path.split(".")[1]))]
          .filter((field) => Object.hasOwn(value, field))
        : [];
      return [
        ...(index ? [token("mark", ", ")] : []), keyOf(key), token("mark", ": "),
        ...(fields.length ? part(value as Doc, fields) : brief(value)),
      ];
    }),
    token("mark", " }"),
  ];
}

/** Splits printed tokens at the line breaks, so that each line can wrap on its own */
export function linesOf(tokens: Token[]): Token[][] {
  const lines: Token[][] = [[]];
  for (const entry of tokens) {
    entry.text.split("\n").forEach((text, index) => {
      if (index) lines.push([]);
      if (text) lines[lines.length - 1].push({ ...entry, text });
    });
  }
  return lines;
}

export const textOf = (tokens: Token[]) => tokens.map(({ text }) => text).join("");

const SHELL = /(\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"(?=\s*:)|'(?:\\.|[^'\\\n])*'(?=\s*:))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(\/(?![/*\s])(?:\\.|\[[^\]\n]*\]|[^/\\\n])+\/[a-z]*)|(\$[A-Za-z]+)|(-?\b\d+(?:\.\d+)?\b)|\b(true|false|null)\b|([A-Za-z_][\w$]*)(?=\s*\()|([A-Za-z_][\w$]*)(?=\s*:)|([A-Za-z_][\w$]*)(?=\.)/g;
const SQL = /(--[^\n]*)|('(?:''|[^'])*'?)|\b(SELECT|FROM|JOIN|ON|WHERE|LIMIT|ORDER BY|GROUP BY|AS|AND|OR)\b|(-?\b\d+(?:\.\d+)?\b)|([a-z_][\w.]*)(?=\s*\()/g;
const JSON_IN_SQL = /("\$[A-Za-z]+"(?=\s*:))|("(?:\\.|[^"\\])*"(?=\s*:))|("(?:\\.|[^"\\])*"?)|(-?\b\d+(?:\.\d+)?\b)|\b(true|false|null)\b/g;

/** Cuts a text into tokens: `kinds` names the groups of `pattern` in their order */
export function split(text: string, pattern: RegExp, kinds: TokenKind[]): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > position) tokens.push(token("mark", text.slice(position, match.index)));
    tokens.push(token(kinds[match.slice(1).findIndex((group) => group !== undefined)], match[0]));
    position = match.index + match[0].length;
  }
  if (position < text.length) tokens.push(token("mark", text.slice(position)));
  return tokens;
}

export const highlightQuery = (text: string) =>
  split(text, SHELL, ["comment", "key", "string", "string", "operator", "number", "constant", "name", "key", "mark"]);

/** The extension takes its arguments as JSON in a string, which reads better in the colors of a document */
function jsonInSql(text: string): Token[] {
  const end = text.length > 1 && text.endsWith("'") ? text.length - 1 : text.length;
  return [
    token("mark", "'"),
    ...split(text.slice(1, end), JSON_IN_SQL, ["operator", "key", "string", "number", "constant"]),
    ...(end < text.length ? [token("mark", "'")] : []),
  ];
}

export const highlightSql = (text: string) =>
  split(text, SQL, ["comment", "string", "operator", "number", "name"])
    .flatMap((part) => (part.kind === "string" && /^'\s*[{[]/.test(part.text) ? jsonInSql(part.text) : part));
