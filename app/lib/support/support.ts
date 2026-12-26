import { getReferenceByPath, getReferencesGroupedByTypeAndCategory } from "../../services/referenceService";
import { headingAnchor } from "../docsAnchors";
import knownErrors from "./errors.json";
import report from "./support.json";
import type { KnownError, SupportAnswer, SupportKind, SupportReport } from "./types";

// Where the reference keeps the pages of each kind, for names that have more than one page
const shelves: Record<SupportKind, RegExp> = {
  command: /^commands /,
  stage: / aggregation$/,
  query: /query$| (geospatial|projection|miscellaneous)$/,
  expression: /expression$| (bitwise|data-size|miscellaneous|miscellaneous-query|aggregation|accumulators|projection)$/,
  accumulator: / (accumulators|window-operators|(array|set|object)-expression)$/,
  update: /-update$/,
  option: /^$/,
};

// These names cannot be the name of a file
const files: Record<string, string> = {
  "$[]": "$positional-all",
  "$[<identifier>]": "$positional-filtered",
};

// Options have no page in the reference. The guide says what to do about these when a database moves.
const sections: Record<string, string> = {
  "Capped collections": "make-a-collection-first",
  "Clustered collections": "make-a-collection-first",
  "Schema validation": "make-a-collection-first",
  "additionalProperties in a schema": "make-a-collection-first",
  "Time series collections": "copy-a-time-series",
  "Collation": "turn-on-collations",
  "Collections with a collation": "turn-on-collations",
  "Indexes with a collation": "turn-on-collations",
  "Text indexes": "make-the-indexes",
  "Hidden indexes": "make-the-indexes",
  "Encrypted fields": "before-you-start",
  "Stored functions": "before-you-start",
};

type Page = { shelf: string; url: string; description?: string };
let pages: Map<string, Page[]> | undefined;
let shared: Map<string, Page> | undefined;

function referencePages() {
  if (pages) return pages;
  pages = new Map();
  for (const [type, categories] of Object.entries(getReferencesGroupedByTypeAndCategory())) {
    for (const [category, items] of Object.entries(categories)) {
      for (const { name, description, reference } of items) {
        // Titles vary, such as "$shift usage on DocumentDB". The file is named after the operator.
        const file = reference.split("/").at(-1)!;
        const key = file.toLowerCase();
        const page = { shelf: `${type} ${category}`, url: `/docs/reference/${type}/${category}/${file}/`, description: description ?? name };
        pages.set(key, [...(pages.get(key) ?? []), page]);
      }
    }
  }
  return pages;
}

/** Commands that share a page with others, such as createUser on "User management commands" */
function sharedPages() {
  if (shared) return shared;
  shared = new Map();
  for (const [category, items] of Object.entries(getReferencesGroupedByTypeAndCategory().commands ?? {})) {
    for (const { name: title, reference } of items) {
      if (!title.endsWith(" commands")) continue;
      const file = reference.split("/").at(-1)!;
      const url = `/docs/reference/commands/${category}/${file}/`;
      const content = getReferenceByPath("commands", category, file)?.content ?? "";
      const add = (name: string, target: string) => {
        if (!shared!.has(name.toLowerCase())) shared!.set(name.toLowerCase(), { shelf: `commands ${category}`, url: target });
      };
      // "## createUser", "## endSessions and killSessions"
      for (const [, heading] of content.matchAll(/^## (\w+(?: and \w+)?)$/gm)) {
        for (const name of heading.split(" and ")) add(name, `${url}#${headingAnchor(heading)}`);
      }
      // "| `hostInfo` | ..." in a table of commands
      for (const [, table] of content.matchAll(/^\| Command \|.*\n\|[ |-]+\n((?:\|.*\n?)+)/gm)) {
        for (const [, name] of table.matchAll(/^\| `(\w+)`/gm)) add(name, url);
      }
    }
  }
  return shared;
}

function pageFor(name: string, kind: SupportKind): Page | undefined {
  if (kind === "option") {
    return sections[name] ? { shelf: "guides", url: `/docs/getting-started/move-from-mongodb/#${sections[name]}` } : undefined;
  }
  const found = referencePages().get((files[name] ?? name).toLowerCase()) ?? [];
  // A command and an operator never share a page
  const same = found.filter(({ shelf }) => shelf.startsWith("commands") === (kind === "command"));
  const own = same.find(({ shelf }) => shelves[kind].test(shelf));
  if (own) return own;
  // The page of the same name explains another use, so its description would mislead
  if (same[0]) return { ...same[0], description: undefined };
  return kind === "command" ? sharedPages().get(name.toLowerCase()) : undefined;
}

/** What was tried on a real DocumentDB, with a link to the page about each name that has one */
export function getSupport(): Omit<SupportReport, "entries"> & { entries: SupportAnswer[] } {
  const { version, checked, entries } = report as SupportReport;
  return {
    version,
    checked,
    entries: entries.map((entry) => {
      const page = pageFor(entry.name, entry.kind);
      return page ? { ...entry, page: page.url, description: page.description } : entry;
    }),
  };
}

export const getKnownErrors = () => knownErrors as KnownError[];
