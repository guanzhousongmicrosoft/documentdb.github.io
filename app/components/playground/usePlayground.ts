"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { radiusOf, unpackSizes, type Dot } from "../../lib/playground/field";
import type { InitialPlayground } from "../../lib/playground/initial";
import { setLastQuery } from "../../lib/playground/lastQuery";
import { QueryError, type Doc } from "../../lib/playground/parse";
import { print, textOf } from "../../lib/playground/print";
import { firstQuestion, questionOf } from "../../lib/playground/questions";
import type { Database, Outcome } from "../../lib/playground/run";
import { withBasePath } from "../../services/sitePath";

export type QueryProblem = { message: string; index?: number };
export type StoreSummary = { name: string; revenue: number | null };

export type Playground = {
  /** The text in the editor */
  query: string;
  setQuery: (text: string) => void;
  /** Runs the given text, or the text in the editor */
  run: (text?: string) => void;
  /** True while the sample or the engine is still on its way */
  busy: boolean;
  problem: QueryProblem | null;
  outcome: Outcome;
  /** The query that produced `outcome` */
  answered: string;
  /** The question behind `outcome`, in a few words */
  title: string;
  /** Goes up with every answer, so the field knows when to animate */
  runId: number;
  dots: Dot[];
  total: number;
  /** The highest revenue, which has the biggest dot */
  largest: number;
  /** Null until the sample has loaded */
  describe: (id: string) => StoreSummary | null;
  /** Opens one document by writing the query that finds it */
  open: (id: string) => void;
  openRandom: () => void;
  /** True once a write has changed the sample */
  changed: boolean;
  reset: () => void;
};

const titleOf = (query: string) => questionOf(query)?.label ?? "Your query";

const queryFor = (id: unknown) => `db.stores.findOne({ _id: ${textOf(print(id))} })`;

const revenueOf = (document: Doc) => {
  const revenue = (document.sales as { revenue?: unknown } | undefined)?.revenue;
  return typeof revenue === "number" ? revenue : null;
};

function placeholderDots(initial: InitialPlayground): Dot[] {
  return unpackSizes(initial.sizes).map((size, index) => ({ id: `#${index}`, size }));
}

export function usePlayground(initial: InitialPlayground): Playground {
  const [query, setQuery] = useState(firstQuestion.query);
  const [answered, setAnswered] = useState(firstQuestion.query);
  const [title, setTitle] = useState(firstQuestion.label);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<QueryProblem | null>(null);
  const [runId, setRunId] = useState(0);
  const [changed, setChanged] = useState(false);
  const [stores, setStores] = useState<Doc[] | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(() => {
    const ids = initial.matched.map((index) => `#${index}`);
    return {
      documents: initial.documents, summary: initial.summary, collection: "stores",
      matched: ids, returned: ids, rows: null, picked: true, changed: false,
    };
  });
  const loading = useRef<Promise<Database> | null>(null);
  const latest = useRef(0);

  const load = useCallback(() => {
    loading.current ??= Promise.all([
      import("../../lib/playground/run"),
      fetch(withBasePath("/data/stores-sample.json")).then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<unknown[]>;
      }),
    ])
      .then(([engine, sample]) => new engine.Database({ stores: sample }))
      .catch((error) => {
        // Let the next run try again
        loading.current = null;
        throw error;
      });
    return loading.current;
  }, []);

  const show = useCallback((database: Database, result: Outcome, text: string, name: string) => {
    setStores([...database.documents("stores")]);
    setOutcome(result);
    setAnswered(text);
    setTitle(name);
    setChanged(database.changed);
    setProblem(null);
    setRunId((value) => value + 1);
  }, []);

  /** Loads the sample, then runs the query that `choose` returns, unless a later request overtook this one */
  const answer = useCallback(async (choose: (database: Database) => string, name?: string) => {
    const ticket = (latest.current += 1);
    setBusy(true);
    const database = await load().catch(() => null);
    if (ticket !== latest.current) return;
    setBusy(false);
    if (!database) {
      setProblem({ message: "The sample data did not load. Check your connection, then run the query again." });
      return;
    }
    const statement = choose(database);
    try {
      show(database, database.run(statement), statement, name ?? titleOf(statement));
      setLastQuery(statement);
    } catch (error) {
      setProblem(
        error instanceof QueryError
          ? { message: error.message, index: error.index }
          : { message: "This preview cannot run that query. A database on your machine can." },
      );
    }
  }, [load, show]);

  const run = useCallback((text?: string) => {
    if (text !== undefined) setQuery(text);
    return answer(() => text ?? query);
  }, [answer, query]);

  // Fetch the sample once the page is quiet, so the first click answers at once.
  // Visitors who save data get it when they first run something.
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    let cancelled = false;
    const start = () => {
      load().then((database) => {
        if (cancelled || latest.current > 0) return;
        setStores([...database.documents("stores")]);
        setOutcome(database.run(firstQuestion.query));
      }).catch(() => {});
    };
    if ("requestIdleCallback" in window) {
      const handle = window.requestIdleCallback(start, { timeout: 4000 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(handle);
      };
    }
    const handle = setTimeout(start, 1500);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [load]);

  const dots = useMemo(
    () => stores?.map((store) => ({
      id: String(store._id),
      size: radiusOf(revenueOf(store) ?? undefined, initial.largest),
    })) ?? placeholderDots(initial),
    [initial, stores],
  );

  const byId = useMemo(() => new Map(stores?.map((store) => [String(store._id), store])), [stores]);
  const describe = useCallback((id: string) => {
    const store = byId.get(id);
    if (!store) return null;
    return { name: typeof store.name === "string" ? store.name : "A store without a name", revenue: revenueOf(store) };
  }, [byId]);

  const open = useCallback((id: string) => {
    const store = byId.get(id);
    if (!store) return;
    const text = queryFor(store._id);
    setQuery(text);
    answer(() => text, "The store you picked");
  }, [byId, answer]);

  const openRandom = useCallback(() => answer((database) => {
    const documents = database.documents("stores");
    const text = queryFor(documents[Math.floor(Math.random() * documents.length)]._id);
    setQuery(text);
    return text;
  }, "A store at random"), [answer]);

  const reset = useCallback(() => answer((database) => {
    database.reset();
    setQuery(firstQuestion.query);
    return firstQuestion.query;
  }), [answer]);

  return {
    query, setQuery, run, busy, problem, outcome, answered, title, runId, dots,
    total: dots.length, largest: initial.largest, describe, open, openRandom, changed, reset,
  };
}
