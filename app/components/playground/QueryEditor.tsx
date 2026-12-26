"use client";

import { useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { parseStatement, QueryError } from "../../lib/playground/parse";
import { highlightQuery, highlightSql, type Token } from "../../lib/playground/print";
import { toSql } from "../../lib/playground/sql";
import Icon from "../Icon";
import type { Playground } from "./usePlayground";

type View = "mongodb" | "sql";

const views: { id: View; label: string }[] = [
  { id: "mongodb", label: "MongoDB" },
  { id: "sql", label: "SQL" },
];

// The textarea and the text behind it must break lines at the same places. iOS
// zooms into fields below 16px, so touch devices get the larger size.
const TYPE = "code m-0 text-base pointer-fine:text-[0.9375rem] whitespace-pre-wrap [overflow-wrap:anywhere]";
const TEXT = `${TYPE} px-5 pt-2 pb-5 sm:px-6 sm:pb-6`;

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

function CopyButton({ text }: { text: string }) {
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
      <button type="button" onClick={copy} disabled={!text} className="btn-quiet min-w-28 bg-raised">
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

type Props = {
  playground: Playground;
  /** The message about the current text, shown by the parent right under the editor */
  problemId: string;
  /** Where to mark the text. Null when there is no problem, or the text has changed since. */
  problemAt: number | null;
  invalid: boolean;
};

export default function QueryEditor({ playground, problemId, problemAt, invalid }: Props) {
  const { query, setQuery, run } = playground;
  const [view, setView] = useState<View>("mongodb");
  const isApple = useIsApple();

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? "mongodb" : event.key === "End" ? "sql" : view === "sql" ? "mongodb" : "sql";
    setView(next);
    event.currentTarget.querySelector<HTMLElement>(`#query-tab-${next}`)?.focus();
  };

  const sql = view === "sql" ? toSql(query) : null;

  return (
    <div className="rounded-[14px] bg-sunken forced-colors:border has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-accent">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 pt-3 pb-2 sm:px-4 sm:pt-4">
        <div role="tablist" aria-label="Query language" onKeyDown={onTabKey} className="segments bg-rule/70 dark:bg-paper">
          {views.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`query-tab-${id}`}
              aria-selected={view === id}
              aria-controls={`query-panel-${id}`}
              tabIndex={view === id ? 0 : -1}
              onClick={() => setView(id)}
              className="segment"
            >
              {label}
            </button>
          ))}
        </div>
        {view === "mongodb" ? (
          <div className="flex items-center gap-3">
            <kbd className="hidden font-sans text-[0.875rem] text-ink-2 sm:pointer-fine:inline">
              {isApple ? "Command+Return" : "Ctrl+Enter"}
            </kbd>
            <button type="button" onClick={() => run()} aria-keyshortcuts="Control+Enter Meta+Enter" className="btn min-w-20">
              Run
            </button>
          </div>
        ) : (
          <CopyButton text={sql ?? ""} />
        )}
      </div>

      <div
        role="tabpanel"
        id="query-panel-mongodb"
        aria-labelledby="query-tab-mongodb"
        hidden={view !== "mongodb"}
      >
        <QueryField
          value={query}
          onChange={setQuery}
          onRun={() => run()}
          label="MongoDB query"
          problemId={problemId}
          problemAt={problemAt}
          invalid={invalid}
          padding="px-5 pt-2 pb-5 min-h-28 sm:px-6 sm:pb-6"
        />
      </div>

      <div role="tabpanel" id="query-panel-sql" aria-labelledby="query-tab-sql" hidden={view !== "sql"} tabIndex={0} className="rounded-[14px]">
        {view === "sql" && (
          <div className="min-h-28">
            {sql !== null && <pre className={`${TEXT} pb-4`}><Tokens tokens={highlightSql(sql)} /></pre>}
            <p className="max-w-[62ch] px-5 pt-1 pb-5 text-[0.9375rem] text-ink-2 sm:px-6 sm:pb-6">
              {sql === null
                ? whyNoSql(query)
                : sql.startsWith("SELECT document\n")
                  ? "This asks PostgreSQL the same question, through the functions the extension adds."
                  : "This makes the same change in PostgreSQL, through the functions the extension adds."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
