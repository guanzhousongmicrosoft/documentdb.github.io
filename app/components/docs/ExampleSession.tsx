"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { currentPage, pageData, type Answer, type PageData } from "../../lib/docs/examplesRuntime";
import { QueryError } from "../../lib/playground/parse";
import type { Change } from "../../lib/docs/examplesChanges";
import { pathsIn, print } from "../../lib/playground/print";
import NavAnchor from "../NavAnchor";
import Icon from "../Icon";
import { QueryField, Tokens, useIsApple } from "../playground/QueryEditor";
import Results, { LIST_IN_TEXT, QUIET, Row } from "../playground/Results";
import type { Problem } from "./Example";

// Everything an example needs once someone runs it: the engine, the editor and
// the answer. The page fetches this file with the first Run.

export { pageData, QUIET };

export function ask(data: PageData, block: string, code: string, setup: string): Answer | { problem: Problem } {
  try {
    return data.answer(block, code, setup);
  } catch (error) {
    return {
      problem: error instanceof QueryError
        ? { message: error.message, index: error.index, text: code }
        : { message: "This page cannot run that query. A database on your machine can." },
    };
  }
}

type EditorProps = {
  value: string;
  onChange: (text: string) => void;
  onRun: () => void;
  label: string;
  problemId: string;
  problem: Problem | null;
  padding: string;
};

export function Editor({ problem, ...field }: EditorProps) {
  const at = problem?.text === field.value ? problem.index ?? null : null;
  // Lines stay whole and scroll sideways, as they do while reading, so the brackets keep their places
  return (
    <div className="overflow-x-auto rounded-[14px] *:w-max *:min-w-full [&_:is(pre,textarea)]:whitespace-pre!">
      <QueryField {...field} problemAt={at} invalid={problem?.text === field.value} autoFocus />
    </div>
  );
}

export function Shortcut() {
  const isApple = useIsApple();
  return (
    <span className="hidden text-[0.875rem] text-ink-2 sm:pointer-fine:inline">
      {isApple ? "Command+Return" : "Ctrl+Enter"} runs it
    </span>
  );
}

export function ResetButton({ onReset }: { onReset: () => void }) {
  const data = currentPage();
  const changed = useSyncExternalStore(data.subscribe, () => data.changed);
  if (!changed) return null;
  return (
    <button type="button" onClick={() => { data.reset(); onReset(); }} className={QUIET}>
      <Icon name="reset" className="h-4.5 w-4.5" />
      Reset the data
    </button>
  );
}

export function Message({ id, problem }: { id: string; problem: Problem }) {
  const lines = problem.index === undefined ? [] : (problem.text ?? "").slice(0, problem.index).split("\n");
  return (
    <div className="border-t border-rule px-4 py-4 sm:px-5">
      <p id={id} className="m-0 max-w-[68ch] text-[0.9375rem] text-danger">
        {lines.length > 0 && `Line ${lines.length}, character ${lines[lines.length - 1].length + 1}: `}
        {problem.message}
      </p>
    </div>
  );
}

const PITCH = 6;
const DOT = 3.5;
/** A few dots among a thousand need more size to be found */
const FEW = 40;
/** Fewer documents than this are easier to read than to look at. A picture with all of them in blue says nothing either. */
const ENOUGH = 60;

/** Every document of the collection as a dot, the ones behind the answer in blue */
function Dots({ field }: { field: boolean[] }) {
  const frame = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(0);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => setColumns(Math.floor(element.clientWidth / PITCH));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const path = (wanted: boolean) => field
    .map((touched, index) => (touched === wanted
      ? `M${(index % columns) * PITCH + PITCH / 2} ${Math.floor(index / columns) * PITCH + PITCH / 2}h0`
      : ""))
    .join("");
  const few = field.filter(Boolean).length <= FEW;
  const height = columns ? Math.ceil(field.length / columns) * PITCH : 0;

  return (
    <div ref={frame} aria-hidden="true" className="mb-2">
      {columns > 0 && (
        <svg width={columns * PITCH} height={height} strokeWidth={DOT} strokeLinecap="round" className="block overflow-visible">
          <path d={path(false)} className="stroke-control opacity-45" />
          <path d={path(true)} strokeWidth={few ? 2 * DOT : DOT} className="stroke-accent transition-opacity duration-200 motion-safe:starting:opacity-0" />
        </svg>
      )}
    </div>
  );
}

const MOST_CHANGES = 8;

/** The fields that a write changed, each with its old and its new value */
function Changes({ changes }: { changes: Change[] }) {
  const value = (side: unknown) => <span className="code [overflow-wrap:anywhere]"><Tokens tokens={print(side, Infinity)} /></span>;
  return (
    <dl className="m-0 mt-4 grid gap-x-6 gap-y-3 text-[0.9375rem] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:gap-y-1.5">
      {changes.slice(0, MOST_CHANGES).map(({ path, before, after }, index) => (
        <div key={index} className="contents">
          <dt className="code text-ink [overflow-wrap:anywhere] max-sm:-mb-2.5">{path}</dt>
          <dd className="m-0 text-ink-2">
            {before === undefined ? <>added {value(after)}</>
              : after === undefined ? <>removed {value(before)}</>
              : <>{value(before)} is now {value(after)}</>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Result({ answer, code, run }: { answer: Answer; code: string; run: number }) {
  const { outcome, before, after, changes, field, first } = answer;
  const data = currentPage();
  const resets = useSyncExternalStore(data.subscribe, () => data.resets);
  // Another example set the data back, so this answer is about documents that are gone
  if (answer.written && answer.resets !== resets) return null;
  return (
    <div className="border-t border-rule px-4 pt-5 pb-5 sm:px-5">
      {field.length >= ENOUGH && field.includes(true) && field.includes(false) && <Dots field={field} />}
      {before.length > 0 && (
        <ol aria-label="The statements before the last one" className="m-0 mb-2 list-none p-0 text-[0.9375rem] text-ink-2">
          {before.map((summary, index) => <li key={index} className="m-0 p-0">{summary}</li>)}
        </ol>
      )}
      <Results playground={{ outcome, answered: code, runId: run }} embedded />
      {changes.length > 0 && <Changes changes={changes} />}
      {after.length > 0 && (
        <>
          <p className="m-0 mt-4 text-[0.9375rem] text-ink-2">
            {outcome.returned.length === 1
              ? "The document after this change"
              : after.length < outcome.returned.length ? `The first ${after.length} of these documents after this change` : "These documents after this change"}
          </p>
          <ul className={LIST_IN_TEXT}>
            {after.map((document, index) => (
              <li key={String(document._id)} className="m-0 p-0">
                <Row value={document} position={index + 1} only={false} paths={pathsIn(code)} />
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="m-0 mt-4 max-w-[68ch] text-[0.9375rem] text-ink-2">
        {first && "This ran in your browser, on 1,117 of the 41,505 sample stores, so numbers can differ from the text. "}
        <NavAnchor link={{ label: "Run it on your own database", href: "/#run-with-docker" }} className="link" />
      </p>
    </div>
  );
}
