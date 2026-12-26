// Runs the first question at build time, so the page arrives with an answer in it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { packSizes, radiusOf } from "./field";
import type { Doc } from "./parse";
import { firstQuestion } from "./questions";
import { Database, idOf } from "./run";

export type InitialPlayground = {
  total: number;
  largest: number;
  /** Dot sizes, one character each. See packSizes. */
  sizes: string;
  /** Positions of the matching documents */
  matched: number[];
  summary: string;
  /** The first few results, in the extended JSON of the sample file */
  documents: Doc[];
};

const SHOWN = 6;

export function getInitialPlayground(): InitialPlayground {
  const stores = JSON.parse(
    readFileSync(join(process.cwd(), "public/data/stores-sample.json"), "utf8"),
  ) as Doc[];
  const outcome = new Database({ stores }).run(firstQuestion.query);
  const matched = new Set(outcome.matched);
  const revenue = (store: Doc) => (store.sales as { revenue?: number } | undefined)?.revenue;
  const largest = Math.max(...stores.map((store) => revenue(store) ?? 0));
  return {
    total: stores.length,
    largest,
    sizes: packSizes(stores.map((store) => radiusOf(revenue(store), largest))),
    matched: stores.flatMap((store, index) => (matched.has(idOf(store)) ? [index] : [])),
    summary: outcome.summary,
    documents: stores.filter((store) => matched.has(idOf(store))).slice(0, SHOWN),
  };
}
