"use client";

import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { parseStatement, QueryError } from "../../lib/playground/parse";
import { highlightQuery, highlightSql, type Token } from "../../lib/playground/print";
import { questionOf } from "../../lib/playground/questions";
import { SQL_WIDTH, writeSql } from "../../lib/playground/sql";
import { toLines } from "../../lib/quickStart";
import Icon from "../Icon";
import { flyWords, wordsIn } from "./flyWords";
import type { Playground } from "./usePlayground";

type View = "mongodb" | "sql";

const views: { id: View; label: string; note: string }[] = [
  { id: "mongodb", label: "MongoDB", note: "From your app" },
  { id: "sql", label: "SQL", note: "In PostgreSQL" },
];

const count = new Intl.NumberFormat("en-US");
const PROBLEM_ID = "query-problem";
/** Longer lines are hard to follow, and leave no room for the notes beside them */
const WIDEST = 94;
/** Holds four lines, the most that any of the questions needs, so that the page below stays put */
const ROOM = "min-h-[6.5rem] sm:min-h-[7.25rem] noscript:sm:min-h-0";

// The textarea and the text behind it must break lines at the same places. iOS
// zooms into fields below 16px, so touch devices get the larger size, set tighter.
const TYPE = "code m-0 text-base tracking-[-0.03em] pointer-fine:text-[0.9375rem] pointer-fine:tracking-normal whitespace-pre-wrap [overflow-wrap:anywhere]";

export function Tokens({ tokens }: { tokens: Token[] }) {
  return tokens.map(({ kind, text }, index) => <span key={index} className={`tok-${kind}`}>{text}</span>);
}

const unsubscribe = () => {};
export const useIsApple = () => useSyncExternalStore(
  () => unsubscribe,
  () => /Mac|iPhone|iPad/.test(navigator.platform),
  () => false,
);

/** The tokens with one word or sign marked. Past the end, a space stands in for it. */
function Marked({ tokens, at }: { tokens: Token[]; at: number }) {
  const parts: ReactNode[] = [];
  let start = 0;
  let found = false;
  tokens.forEach((token, index) => {
    const offset = at - start;
    const inside = offset >= 0 && offset < token.text.length;
    // A line break cannot carry an underline
    if (inside && token.text[offset] !== "\n") {
      found = true;
      const end = offset + (/^\w+/.exec(token.text.slice(offset))?.[0].length ?? 1);
      parts.push(
        <span key={index} className={`tok-${token.kind}`}>
          {token.text.slice(0, offset)}
          <Mark>{token.text.slice(offset, end)}</Mark>
          {token.text.slice(end)}
        </span>,
      );
    } else if (inside) {
      found = true;
      parts.push(
        <span key={index} className={`tok-${token.kind}`}>
          {token.text.slice(0, offset)}<Mark>{" "}</Mark>{token.text.slice(offset)}
        </span>,
      );
    } else {
      parts.push(<span key={index} className={`tok-${token.kind}`}>{token.text}</span>);
    }
    start += token.text.length;
  });
  if (!found) parts.push(<Mark key="end">{" "}</Mark>);
  return parts;
}

function Mark({ children }: { children: string }) {
  return (
    <span
      data-problem=""
      className="rounded-xs bg-danger/15 underline decoration-danger decoration-wavy underline-offset-3 outline-1 outline-danger/60"
    >
      {children}
    </span>
  );
}

function whyNoSql(text: string) {
  try {
    const statement = parseStatement(text);
    if (statement.kind !== "collection") {
      return `“${text.trim()}” is a command for the shell, not a question for the data, so there is no SQL statement for it.`;
    }
    return `There is no single SQL statement for ${statement.calls[0].name}(). Try find(), aggregate(), countDocuments(), distinct() or a write.`;
  } catch (error) {
    const reason = error instanceof QueryError ? error.message : "";
    return `The query has to be complete before it can be written as SQL. ${reason}`;
  }
}

function CopyButton({ text, wide = false }: { text: string; wide?: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const copy = async () => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    timer.current = setTimeout(() => setState("idle"), 2500);
  };
  return (
    <>
      <button type="button" onClick={copy} disabled={!text} className={`btn-quiet bg-raised ${wide ? "w-full" : "min-w-28"}`}>
        <Icon name={state === "copied" ? "check" : "copy"} />
        {state === "copied" ? "Copied" : "Copy"}
      </button>
      <span role="status" className="sr-only">
        {state === "copied" && "SQL copied"}
        {state === "failed" && "Copying is blocked here. Select the text instead."}
      </span>
    </>
  );
}

type QueryFieldProps = {
  value: string;
  onChange: (text: string) => void;
  onRun: () => void;
  label: string;
  /** The message about the text */
  problemId: string;
  /** Where to mark the text, or null */
  problemAt: number | null;
  invalid: boolean;
  /** The space around the text */
  padding: string;
  autoFocus?: boolean;
};

/** A plain text field over the same text in color. Ctrl or Command with Enter runs it. */
export function QueryField({ value, onChange, onRun, label, problemId, problemAt, invalid, padding, autoFocus }: QueryFieldProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onRun();
    }
  };
  const tokens = highlightQuery(value);
  return (
    <div className="grid">
      <pre aria-hidden="true" className={`${TYPE} ${padding} [grid-area:1/1] forced-colors:invisible`}>
        {problemAt === null ? <Tokens tokens={tokens} /> : <Marked tokens={tokens} at={problemAt} />}
        {/* Keeps room for the caret on a last, empty line */}
        {"\n"}
      </pre>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        rows={1}
        aria-label={label}
        aria-describedby={problemId}
        aria-invalid={invalid}
        autoFocus={autoFocus}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        className={`${TYPE} ${padding} [grid-area:1/1] block h-full w-full resize-none overflow-hidden bg-transparent text-transparent caret-ink outline-none selection:bg-accent/25 selection:text-transparent forced-colors:text-[CanvasText]`}
      />
    </div>
  );
}

function positionOf(text: string, index: number) {
  const before = text.slice(0, index).split("\n");
  return `Line ${before.length}, character ${before[before.length - 1].length + 1}: `;
}

/** How many characters of code fit into a line of the element, or null until it can be measured */
function useColumns() {
  const element = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState<number | null>(null);
  useLayoutEffect(() => {
    const box = element.current!;
    const measure = () => {
      const probe = document.createElement("span");
      probe.className = `${TYPE} invisible absolute`;
      probe.textContent = "0".repeat(20);
      box.append(probe);
      const advance = probe.getBoundingClientRect().width / 20;
      probe.remove();
      if (box.clientWidth) setColumns(Math.min(WIDEST, Math.floor(box.clientWidth / advance)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    document.fonts.ready.then(measure);
    return () => observer.disconnect();
  }, []);
  return { element, columns };
}

type Props = {
  playground: Playground;
  onRun: () => void;
};

/** The query, as an app sends it and as PostgreSQL gets it. Changing the view leaves the answer alone. */
export default function QueryEditor({ playground, onRun }: Props) {
  const { query, setQuery, answered, problem, outcome, run } = playground;
  const [view, setView] = useState<View>("mongodb");
  const { element: ruler, columns } = useColumns();
  const code = useRef<HTMLDivElement>(null);
  const isApple = useIsApple();

  // A position only fits the text it was found in, so remember that text
  const [failed, setFailed] = useState({ problem, text: query });
  if (failed.problem !== problem) setFailed({ problem, text: query });
  const invalid = problem !== null && failed.text === query;
  const at = invalid && problem.index !== undefined ? Math.min(problem.index, query.length) : null;

  const sql = useMemo(() => writeSql(query, columns ?? SQL_WIDTH), [query, columns]);
  const lines = useMemo(
    () => sql && toLines(highlightSql(sql.text), sql.yours),
    [sql],
  );
  const question = questionOf(query);
  const edited = query !== answered;

  const start = () => {
    onRun();
    run();
  };

  const change = (next: View) => {
    if (next === view) return;
    const visible = () => code.current!.querySelector<HTMLElement>("[role=tabpanel]:not(.hidden) pre");
    const before = visible();
    const words = before ? wordsIn(before) : [];
    flushSync(() => setView(next));
    const after = visible();
    if (after && words.length) flyWords(words, after);
  };

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = {
      Home: "mongodb", End: "sql", ArrowLeft: view === "sql" ? "mongodb" : "sql", ArrowRight: view === "sql" ? "mongodb" : "sql",
    }[event.key] as View | undefined;
    if (!next) return;
    event.preventDefault();
    change(next);
    event.currentTarget.querySelector<HTMLElement>(`#query-tab-${next}`)?.focus();
  };

  return (
    <div className="bg-sunken forced-colors:border sm:rounded-[14px] has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-accent">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-(--gutter) pt-4 sm:px-5 noscript:hidden">
        <div role="tablist" aria-label="Query language" onKeyDown={onTabKey} className="segments grid w-full grid-cols-2 bg-rule/80 sm:w-auto dark:bg-paper">
          {views.map(({ id, label, note }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`query-tab-${id}`}
              aria-selected={view === id}
              aria-controls={`query-panel-${id}`}
              tabIndex={view === id ? 0 : -1}
              onClick={() => change(id)}
              className="segment group py-1.5 text-left leading-tight sm:min-w-40 sm:px-4"
            >
              <span className="block text-[1.0625rem]">{label}</span>
              <span className="block text-[0.875rem] font-normal text-ink-2 group-aria-selected:forced-colors:text-[HighlightText]">{note}</span>
            </button>
          ))}
        </div>
        {view === "mongodb" ? (
          <div className="ml-auto hidden items-center gap-4 sm:flex">
            <kbd className="hidden font-sans text-[0.9375rem] text-ink-2 pointer-fine:inline">
              {isApple ? "Command+Return" : "Ctrl+Enter"}
            </kbd>
            <RunButton edited={edited} onRun={start} />
          </div>
        ) : (
          <div className="ml-auto hidden sm:block"><CopyButton text={sql?.text ?? ""} /></div>
        )}
      </div>

      <div className="grid gap-x-10 px-(--gutter) pt-4 pb-4 sm:px-6 sm:pt-5 sm:pb-6 xl:min-h-[10.5rem] noscript:xl:min-h-0 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div ref={code} className="min-w-0">
          <div ref={ruler} className="relative h-0" aria-hidden="true" />
          <div role="tabpanel" id="query-panel-mongodb" aria-labelledby="query-tab-mongodb" className={`relative ${view === "mongodb" ? "" : "hidden"}`}>
            <QueryField
              value={query}
              onChange={setQuery}
              onRun={start}
              label="MongoDB query"
              problemId={PROBLEM_ID}
              problemAt={at}
              invalid={invalid}
              padding={ROOM}
            />
          </div>
          <div
            role="tabpanel"
            id="query-panel-sql"
            aria-labelledby="query-tab-sql"
            tabIndex={0}
            className={`relative rounded-md noscript:mt-6 noscript:block ${view === "sql" ? "" : "hidden"}`}
          >
            <p className="hidden pb-2 text-ink-2 noscript:block">The same question in SQL, as PostgreSQL gets it:</p>
            {lines ? (
              <pre className={`${TYPE} ${ROOM}`}>
                {lines.map((line, index) => (
                  <span key={index} className="block" style={{ paddingLeft: `${line.indent + 2}ch`, textIndent: `-${line.indent + 2}ch` }}>
                    {line.parts.map((part, position) => (
                      <span key={position} className={`tok-${part.kind} ${part.marked ? "bg-soft box-decoration-clone py-[0.19em]" : ""}`}>{part.text}</span>
                    ))}
                    {index < lines.length - 1 && "\n"}
                  </span>
                ))}
              </pre>
            ) : (
              <p className={`max-w-[62ch] text-ink-2 ${ROOM}`}>{whyNoSql(query)}</p>
            )}
          </div>
        </div>

        <div className="mt-2 max-w-[68ch] text-pretty text-[0.9375rem] text-ink-2 sm:mt-3 xl:mt-0.5">
          <p id={PROBLEM_ID} role="status" className="text-danger empty:hidden">
            {problem && view === "mongodb" && `${at === null ? "" : positionOf(query, at)}${problem.message}`}
          </p>
          {view === "sql"
            ? lines && (
              <p>
                {edited || !outcome.picked
                  ? "The same request, as PostgreSQL gets it. The shaded part is your query."
                  : `PostgreSQL finds the same ${outcome.returned.length === 1 ? "store" : `${count.format(outcome.returned.length)} stores`}. The shaded part is your query.`}
              </p>
            )
            : !problem && (edited
              ? <p>You changed the query. Run it to update the answer.</p>
              : question && (
                <>
                  <p>{question.note}</p>
                  <p className="mt-2 noscript:hidden">{question.hint}</p>
                </>
              ))}
        </div>

        <div className="mt-4 sm:hidden noscript:hidden">
          {view === "mongodb"
            ? <RunButton edited={edited} onRun={start} wide />
            : <CopyButton text={sql?.text ?? ""} wide />}
        </div>
      </div>
    </div>
  );
}

/** Filled once there is something new to run */
function RunButton({ edited, onRun, wide = false }: { edited: boolean; onRun: () => void; wide?: boolean }) {
  return (
    <button
      type="button"
      onClick={onRun}
      aria-keyshortcuts="Control+Enter Meta+Enter"
      className={`${edited ? "btn" : "btn-quiet bg-raised"} ${wide ? "w-full" : "min-w-28"}`}
    >
      Run
    </button>
  );
}
