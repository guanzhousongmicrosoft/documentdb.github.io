"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { takeHeld } from "../../lib/ai/hold";
import { loadMeaning, loadStores } from "../../lib/ai/load";
import { askedWords, countByWord, embed, nearest, subjectWords, type Answer, type StoreText } from "../../lib/ai/meaning";
import { unpackPlaces } from "../../lib/ai/places";
import { highlightPython, searchStage } from "../../lib/ai/python";
import { toLines } from "../../lib/quickStart";
import StoreMap, { type Area } from "./StoreMap";

export type OfferedQuestion = { text: string; answers: Answer[] };

type Props = {
  places: string;
  areas: Area[];
  questions: OfferedQuestion[];
  /** The stores that answer the offered questions, by position */
  stores: Record<string, StoreText>;
  children?: ReactNode;
};

type Shown = {
  /** The question, or the name of the store the search started from */
  label: string;
  origin: number | null;
  answers: Answer[];
  /** Words of the question that have no vector */
  unknown: string[];
};

const LIMIT = 8;
const NO_STORE: StoreText = ["A store", "", []];
/** As many show on a phone, where the map comes below the list */
const FIRST = 3;
const columns = "grid gap-x-12 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,21.5rem)_minmax(0,1fr)] xl:gap-x-16";
const quoted = (words: string[]) =>
  new Intl.ListFormat("en", { type: "disjunction" }).format(words.map((word) => `“${word}”`));

export default function MeaningSearch({ places: packed, areas, questions, stores: offered, children }: Props) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const [shown, setShown] = useState<Shown>({ label: questions[0].text, origin: null, answers: questions[0].answers, unknown: [] });
  const [every, setEvery] = useState<StoreText[] | null>(null);
  const [pointed, setPointed] = useState<number | null>(null);
  /** Why the last question has no answer. The answer to an earlier one stays, but is marked as such. */
  const [problem, setProblem] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [whole, setWhole] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Counts the answers after the first, which was there from the start and needs no message */
  const [asks, setAsks] = useState(0);
  const latest = useRef(0);
  const field = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLDivElement>(null);
  const places = useMemo(() => unpackPlaces(packed), [packed]);

  const storeAt = (index: number) => every?.[index] ?? offered[index];
  const fetchNames = () => {
    // Pointing at a dot works without the names too, so a failure here can wait
    if (!every) loadStores().then(setEvery, () => undefined);
  };

  function show(next: Shown) {
    latest.current += 1;
    setBusy(false);
    setProblem(null);
    setStale(false);
    setPointed(null);
    setShown(next);
    setAsks((count) => count + 1);
  }

  function offer(question: OfferedQuestion) {
    setDraft("");
    show({ label: question.text, origin: null, answers: question.answers, unknown: [] });
  }

  function fail(message: string) {
    setProblem(message);
    setStale(true);
  }

  /** Loads the vectors and hands them on, unless the visitor has asked for something else since */
  async function withMeaning(use: (meaning: Awaited<ReturnType<typeof loadMeaning>>) => void) {
    const request = ++latest.current;
    setProblem(null);
    setStale(false);
    setBusy(true);
    try {
      const meaning = await loadMeaning();
      if (request !== latest.current) return;
      setEvery(meaning.stores);
      use(meaning);
    } catch {
      if (request === latest.current) fail("The word vectors did not load. Check your connection and ask again.");
    } finally {
      if (request === latest.current) setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    ask(draft.trim());
  }

  function ask(question: string) {
    if (!question) {
      setProblem("Type a few words first, for example “warm socks”.");
      field.current?.focus();
      return;
    }
    void withMeaning(({ words, vectors }) => {
      const vector = embed(question, words);
      const unknown = [...new Set(subjectWords(question, words.index).filter(({ known }) => known === null).map(({ word }) => word))];
      if (!vector) {
        fail(unknown.length
          ? `This page does not know ${quoted(unknown)}. Try another word.`
          : "Name the thing you are after, for example “warm socks”.");
        return;
      }
      show({ label: question, origin: null, answers: nearest(vector, vectors, LIMIT), unknown });
    });
  }

  function findSimilar(store: number) {
    void withMeaning(({ stores, vectors }) => {
      setDraft("");
      show({ label: stores[store][0], origin: store, answers: nearest(vectors[store], vectors, LIMIT), unknown: [] });
    });
  }

  // What was asked before this component started, held by the script in the page
  useEffect(() => {
    const waiting = takeHeld(search.current);
    if (waiting === undefined) {
      // Typed, but not asked yet
      setDraft(field.current?.value ?? "");
      return;
    }
    const question = questions.find(({ text }) => text === waiting);
    if (question) offer(question);
    else {
      setDraft(waiting);
      ask(waiting.trim());
    }
    // Once, at the start, so the functions of the first render will do
  }, []);

  const found = shown.answers.map(({ store }) => storeAt(store) ?? NO_STORE);
  const asked = askedWords(shown.label);
  const byWord = countByWord(shown.label, found);
  const others = found.filter((_, index) => shown.answers[index].store !== shown.origin);
  const stage = searchStage(shown.origin === null ? `embed(${JSON.stringify(shown.label)})` : 'store["embedding"]', LIMIT);

  return (
    <>
      {/* The message has a row of its own beside the map, so that it moves the list and nothing else */}
      <div ref={search} data-map="" suppressHydrationWarning className={`${columns} mt-9 lg:mt-11 lg:grid-rows-[auto_auto_1fr]`}>
        <form onSubmit={submit} className="contents noscript:invisible" noValidate>
          <div className="flex min-w-0 gap-2 self-start">
            <label htmlFor={`${id}-field`} className="sr-only">What are you looking for?</label>
            <input
              ref={field}
              id={`${id}-field`}
              className="input min-h-12 min-w-0 flex-1"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="What are you looking for?"
              maxLength={120}
              autoComplete="off"
              enterKeyHint="search"
              aria-invalid={problem !== null}
              aria-describedby={problem ? `${id}-problem` : undefined}
            />
            <button type="submit" className="btn min-h-12" aria-busy={busy}>Ask</button>
          </div>
          <p id={`${id}-problem`} role="alert" className={problem ? "mt-2.5 text-[0.9375rem] leading-snug text-pretty text-danger lg:col-start-1 lg:row-start-2" : "sr-only"}>{problem}</p>
        </form>

        {/* One row on a phone, cut off at the edge of the screen to show that it scrolls */}
        <div
          role="group"
          aria-label="Questions to try"
          className="-mx-3 mt-3 flex min-w-0 items-center gap-x-1 gap-y-0.5 noscript:invisible max-sm:-mx-[clamp(1rem,4vw,2.5rem)] max-sm:overflow-x-auto max-sm:px-1 max-sm:py-1 max-sm:[scrollbar-width:none] sm:flex-wrap lg:col-start-2 lg:row-start-1 lg:mt-0.5 lg:self-start"
        >
          {questions.map((question) => {
            const selected = shown.origin === null && shown.label === question.text;
            return (
              <button
                key={question.text}
                type="button"
                data-question={question.text}
                aria-pressed={selected}
                onClick={() => offer(question)}
                className={`min-h-11 shrink-0 rounded-lg px-3 text-left leading-snug ${selected ? "bg-soft font-semibold text-ink forced-colors:outline" : "text-accent hover:bg-sunken forced-colors:underline"}`}
              >
                {question.text}
              </button>
            );
          })}
        </div>

        <div className="mt-5 min-w-0 lg:col-start-1 lg:row-start-3 lg:mt-7">
          <p role="status" className="sr-only">
            {/* A new key each time, so that the same words twice are announced twice */}
            {asks > 0 && (
              <span key={asks}>
                {others.length} stores {shown.origin === null ? `near “${shown.label}”` : `like ${shown.label}`}. The nearest is {others[0][0]}.
                {shown.unknown.length > 0 && ` This page does not know ${quoted(shown.unknown)}.`}
              </span>
            )}
          </p>
          {/* With very large text everything shows in full, on as many lines as it takes */}
          <div className="flex flex-wrap items-end justify-between gap-x-4">
            <h2 className="t-subheading min-w-0 grow basis-[11rem] [overflow-wrap:anywhere] min-[18rem]:line-clamp-2">
              {shown.origin === null ? <>Nearest to “{shown.label}”</> : <>Stores like {shown.label}</>}
            </h2>
            <span aria-hidden="true" className="ml-auto text-[0.875rem] text-ink-2">Similarity</span>
          </div>
          <p className="mt-1 text-[0.9375rem] leading-snug text-pretty text-ink-2">
            {shown.origin !== null
              ? "Nearest to its own embedding, so it comes first."
              : <>A search for {asked.length > 3 ? "these words" : quoted(asked)} would find {byWord === 0 ? "none" : byWord === found.length ? "all" : byWord} of them.</>}
            {shown.unknown.length > 0 && <> This page does not know {quoted(shown.unknown)}, so the answer is without {shown.unknown.length > 1 ? "them" : "it"}.</>}
          </p>
          <ol className="mt-3 border-t border-rule" onPointerLeave={() => setPointed(null)}>
            {shown.answers.map(({ store, score }, index) => {
              const [name, place, sells] = storeAt(store) ?? NO_STORE;
              return (
                <li key={store} className={`border-b border-rule ${index >= FIRST && !whole ? "max-lg:not-noscript:hidden" : ""}`}>
                  <button
                    type="button"
                    onClick={() => findSimilar(store)}
                    onPointerEnter={() => setPointed(store)}
                    onFocus={() => setPointed(store)}
                    onBlur={() => setPointed(null)}
                    className="group grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2 text-left leading-snug hover:bg-sunken"
                  >
                    <span className="min-w-0">
                      <span className="block text-pretty [overflow-wrap:anywhere]">
                        <span className="font-semibold text-accent group-hover:underline group-hover:underline-offset-2">{name}</span>
                        {place && <span className="text-[0.9375rem] text-ink-2">, {place}</span>}
                      </span>
                      <span className="block text-[0.875rem] text-ink-2 min-[18rem]:truncate">{sells.slice(0, 4).join(", ")}</span>
                      <span className="sr-only">. Find stores like it. Similarity </span>
                    </span>
                    <span className="font-semibold tabular-nums">{score.toFixed(2)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-[0.9375rem] leading-snug text-ink-2 noscript:hidden">Choose a store to find others like it.</p>
          {!whole && (
            <button type="button" className="link min-h-11 font-semibold lg:hidden noscript:hidden" onClick={() => setWhole(true)}>
              Show all {shown.answers.length}
            </button>
          )}
        </div>

        <figure className="@container mt-6 min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:mt-7" onPointerEnter={fetchNames}>
          <StoreMap
            places={places}
            areas={areas}
            answers={shown.answers}
            label={shown.label}
            origin={shown.origin}
            pointed={pointed}
            stale={stale}
            storeAt={storeAt}
            onPoint={fetchNames}
            onChoose={findSimilar}
          />
          <figcaption className="mt-4 text-[0.9375rem] text-pretty text-ink-2">
            Each dot is one of 1,000 sample stores, placed near others that sell similar things.{" "}
            <strong className="font-semibold text-accent">Blue</strong> is in the answer. Choose a dot to find stores like it.
          </figcaption>
        </figure>
        {children}
      </div>

      <div className={`${columns} mt-14 gap-y-6 lg:mt-20`}>
        <div className="min-w-0">
          <h2 className="t-heading">In DocumentDB, this is one stage</h2>
          <p className="mt-2 text-pretty text-ink-2">
            <code className="font-mono text-[0.92em] text-ink">$vectorSearch</code> takes the embedding of the question and
            returns the documents whose embeddings are nearest.
          </p>
        </div>
        <div className="min-w-0">
          <pre className="code rounded-xl bg-sunken px-4 py-5 sm:px-7 sm:py-6">
            <code>
              {toLines(highlightPython(stage)).map((line, index) => (
                <span
                  key={index}
                  className="block whitespace-pre-wrap [overflow-wrap:anywhere]"
                  // A wrapped line continues two characters in, so it does not read as a new one
                  style={{ paddingLeft: `${line.indent + 2}ch`, textIndent: `-${line.indent + 2}ch` }}
                >
                  {line.parts.map((part, position) => <span key={position} className={`tok-${part.kind}`}>{part.text}</span>)}
                  {"\n"}
                </span>
              ))}
            </code>
          </pre>
          <p className="mt-4 max-w-[44rem] text-[0.9375rem] leading-normal text-pretty text-ink-2">
            The search above ran in your browser, with small word vectors: a question is the average of its words, so a few
            words work better than a long sentence. An embedding model reads whole sentences.
          </p>
        </div>
      </div>
    </>
  );
}
