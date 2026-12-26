import { withBasePath } from "../../services/sitePath";
import { parseStatements, type Doc } from "../playground/parse";
import { Database, type Outcome } from "../playground/run";
import { changesBetween, type Change } from "./examplesChanges";
import { inServerOrder } from "./keyOrder";

// Runs the examples of a documentation page in the browser. Loaded with the
// first Run on a page, never before.

export type Answer = {
  outcome: Outcome;
  /** What the statements before the last one answered */
  before: string[];
  /** The documents that a write left behind */
  after: Doc[];
  /** What the write changed, when it changed a single document */
  changes: Change[];
  /** All documents of the collection, in their order. True for those the answer comes from. */
  field: boolean[];
  /** True for the first answer from the sample stores on this page */
  first: boolean;
  /** True when a write came before this answer or with it, so that a reset makes it untrue */
  written: boolean;
  /** How often the data had been set back by then */
  resets: number;
};

const FILES = ["/data/stores-sample.json", "/data/stores-docs.json"];
/** How many changed documents are worth showing */
const AFTER = 5;

let stores: Promise<Database> | null = null;

async function read(path: string): Promise<unknown[]> {
  const response = await fetch(withBasePath(path));
  if (!response.ok) throw new Error(String(response.status));
  return response.json() as Promise<unknown[]>;
}

/** The sample stores, fetched once per visit. A failed attempt does not stand in the way of the next. */
export function load(): Promise<Database> {
  stores ??= Promise.all(FILES.map(read))
    .then((parts) => new Database({ stores: parts.flat() }))
    .catch((error: unknown) => {
      stores = null;
      throw error;
    });
  return stores;
}

/** One copy of the data for all examples of a page. Each block shows its answer from it. */
class PageData {
  changed = false;
  resets = 0;
  /** Collections that were filled without being asked for */
  private silent = new Set<string>();
  private introduced: string | null = null;
  private listeners = new Set<() => void>();

  constructor(readonly path: string, private database: Database) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private setChanged(changed: boolean) {
    this.changed = changed;
    this.listeners.forEach((listener) => listener());
  }

  reset() {
    this.database.reset();
    this.silent.clear();
    this.resets += 1;
    this.setChanged(false);
  }

  /** Adds the collections the example needs, unless the reader's own statements already made them */
  private prepare(code: string, setup: string) {
    for (const { collection, calls } of parseStatements(code)) {
      // The example that adds the documents itself starts from an empty collection
      if (calls[0].name.startsWith("insert") && this.silent.delete(collection)) this.database.drop(collection);
    }
    if (!setup) return;
    const missing = new Set(parseStatements(setup).map(({ collection }) => collection).filter((name) => !this.database.has(name)));
    if (missing.size === 0) return;
    const prepared = new Database({});
    prepared.runAll(setup);
    for (const name of missing) {
      this.database.add(name, prepared.documents(name));
      this.silent.add(name);
    }
  }

  answer(block: string, code: string, setup: string): Answer {
    this.prepare(code, setup);
    // Stored documents are replaced, not changed, so the old versions stay readable
    const statements = parseStatements(code);
    const old = new Map(statements.map(({ collection }) => [collection, this.database.documents(collection)]));
    let outcomes: Outcome[] = [];
    try {
      outcomes = this.database.runAll(code);
    } finally {
      if (this.database.changed && !this.changed) this.setChanged(true);
    }
    const answer = outcomes[outcomes.length - 1];
    const { calls, collection } = statements[statements.length - 1];
    const outcome = answer.documents
      ? { ...answer, documents: inServerOrder(answer.documents, calls, old.get(collection) ?? []) }
      : answer;
    const documents = outcome.collection ? this.database.documents(outcome.collection) : [];
    const touched = new Set(outcome.matched);
    const answered = documents.map(({ _id }) => touched.has(String(_id)));
    if (outcome.collection === "stores") this.introduced ??= block;
    const after = outcome.changed ? documents.filter((_, index) => answered[index]) : [];
    const last = after.length === 1 ? old.get(outcome.collection!)?.find(({ _id }) => String(_id) === String(after[0]._id)) : undefined;
    return {
      outcome,
      before: outcomes.slice(0, -1).map(({ summary }) => summary),
      after: after.slice(0, AFTER),
      changes: last ? changesBetween(last, after[0]) : [],
      field: answered,
      first: this.introduced === block,
      written: this.changed,
      resets: this.resets,
    };
  }
}

let current: PageData | null = null;

export async function pageData(): Promise<PageData> {
  const database = await load();
  const path = window.location.pathname;
  if (current?.path !== path) current = new PageData(path, database.fork());
  return current;
}

/** The data of this page, once an example has run */
export function currentPage(): PageData {
  if (!current) throw new Error("No example has run on this page yet");
  return current;
}

export type { PageData };
