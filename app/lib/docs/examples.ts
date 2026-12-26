import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { parseStatements, type CollectionStatement, type Doc } from "../playground/parse";
import { Database, type Outcome } from "../playground/run";
import { withoutRun } from "./examplesWithoutRun";

// Decides, while the site is built, which examples of the documentation get a
// Run button: those that run on the sample data and find something in it.

export type Example = {
  /** Statements that fill the collections of the example, which the same page or one it links to shows */
  setup: string;
};

/** The files behind the examples, in the order their documents are stored. The browser loads the same ones. */
export const DATA_FILES = ["/data/stores-sample.json", "/data/stores-docs.json"];

const LANGUAGES = new Set(["javascript", "js", "mongosh", "mongodb"]);
const FENCE = /^([ \t]*)(`{3,}|~{3,})([^\n`]*)\n([\s\S]*?)^[ \t]*\2[ \t]*$/gm;

const readJson = (path: string) => JSON.parse(readFileSync(join(process.cwd(), "public", path), "utf8")) as unknown[];
let base: Database | null = null;
/** A fresh copy of the data for every example, so that a write cannot reach the next one */
export function sampleDatabase() {
  base ??= new Database({ stores: DATA_FILES.flatMap(readJson) });
  return base.fork();
}

const squeeze = (code: string) => code.replace(/\s+/g, " ").trim();

function parsed(code: string): CollectionStatement[] | null {
  try {
    return parseStatements(code);
  } catch {
    return null;
  }
}

const inserts = ({ calls }: CollectionStatement) => calls[0].name.startsWith("insert");

type Setup = { collections: Set<string>; code: string };

/** Documents that a page prints as JSON, right after a sentence that names their collection */
function printedIn(markdown: string, match: RegExpExecArray): Setup[] {
  const sentence = markdown.slice(0, match.index).trimEnd().split(/\n\s*\n/).pop() ?? "";
  const name = /`?(\w+)`? collection\b/.exec(sentence)?.[1];
  if (!name) return [];
  const text = match[4].trim();
  // Some pages print one document after the other, without a list around them
  const list = text.startsWith("[") ? text : `[${text.replace(/\}\s*\{/g, "}, {")}]`;
  try {
    const documents: unknown = JSON.parse(list);
    if (!Array.isArray(documents) || !documents.every((document) => typeof document === "object" && document !== null && "_id" in document)) return [];
    return [{ collections: new Set([name]), code: `db.${name}.insertMany(${list})` }];
  } catch {
    return [];
  }
}

/** The blocks of a Markdown text that provide documents and do nothing else */
function setupsIn(markdown: string): Setup[] {
  return [...markdown.matchAll(FENCE)].flatMap((match) => {
    if (match[3].trim() === "json") return printedIn(markdown, match);
    if (!match[4].includes(".insert")) return [];
    const statements = parsed(match[4]);
    if (!statements?.every(inserts)) return [];
    return [{ collections: new Set(statements.map(({ collection }) => collection)), code: match[4].trim() }];
  });
}

const setups = new Map<string, Setup[]>();
function setupsFor(page: string): Setup[] {
  const known = setups.get(page);
  if (known) return known;
  const path = join(process.cwd(), page);
  const found: Setup[] = [];
  if (page && existsSync(path)) {
    const markdown = readFileSync(path, "utf8");
    found.push(...setupsIn(markdown));
    // Pages that share a data set link to the one that inserts it
    for (const [, target] of markdown.matchAll(/\]\(([^)#\s]+\.md)#[\w-]*dataset\)/g)) {
      const linked = join(process.cwd(), posix.join(posix.dirname(page), target));
      if (existsSync(linked)) found.push(...setupsIn(readFileSync(linked, "utf8")));
    }
  }
  setups.set(page, found);
  return found;
}

/** Other collections that stages such as $lookup read */
function readsFrom(value: unknown): string[] {
  if (value === null || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap(readsFrom);
  return Object.entries(value as Doc).flatMap(([key, entry]) =>
    key === "from" && typeof entry === "string" ? [entry] : readsFrom(entry));
}

function setupOf(code: string, statements: CollectionStatement[], page: string): string {
  const made = new Set(statements.filter(inserts).map(({ collection }) => collection));
  const needed = new Set(statements.flatMap(({ collection, calls }) => [collection, ...calls.flatMap(({ args }) => readsFrom(args))]));
  const own = squeeze(code);
  const chosen = setupsFor(page).filter((setup) =>
    squeeze(setup.code) !== own
    && [...setup.collections].every((name) => name !== "stores" && needed.has(name) && !made.has(name)));
  return [...new Set(chosen.map((setup) => setup.code))].join("\n");
}

const isBlank = (value: unknown): boolean =>
  value === null || value === undefined || (Array.isArray(value) && value.every(isBlank))
  || (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype && Object.values(value).every(isBlank));

/** Fields that all came out empty mean that the example asks for something the stores do not have */
function isEmpty(document: Doc) {
  const { _id, ...fields } = document;
  return Object.keys(fields).length ? isBlank(fields) : isBlank(_id);
}

export function findsSomething({ documents, value, changed }: Outcome): boolean {
  if (documents) return documents.some((document) => !isEmpty(document));
  if (changed) {
    const { matchedCount, upsertedCount, deletedCount } = (value ?? {}) as Record<string, unknown>;
    return value !== null && ![matchedCount, deletedCount].includes(0) || upsertedCount === 1;
  }
  return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== 0;
}

const decided = new Map<string, Example | null>();

/** The file of a page. Markdown gives the address of the page, as in /docs/reference/…/find.md */
function fileOf(page: string) {
  const path = page.replace(/^\//, "").replace(/^docs\/(?!reference\/)/, "articles/").replace(/^docs\//, "");
  return path.endsWith(".md") ? path : "";
}

export function exampleOf(code: string, language: string, address = ""): Example | null {
  if (!LANGUAGES.has(language) || !/\bdb\s*[.[]/.test(code)) return null;
  const page = fileOf(address);
  const key = `${page}\n${code}`;
  const known = decided.get(key);
  if (known !== undefined) return known;
  const example = decide(code, page);
  decided.set(key, example);
  return example;
}

function decide(code: string, page: string): Example | null {
  const statements = parsed(code);
  if (!statements) return null;
  if (withoutRun.some((entry) => entry.page === page && squeeze(code).includes(entry.code))) return null;
  const setup = setupOf(code, statements, page);
  try {
    const database = sampleDatabase();
    if (setup) database.runAll(setup);
    const outcomes = database.runAll(code);
    return findsSomething(outcomes[outcomes.length - 1]) ? { setup } : null;
  } catch {
    return null;
  }
}
