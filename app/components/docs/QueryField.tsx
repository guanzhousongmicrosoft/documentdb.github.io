"use client";

import { useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { highlightQuery, type Token } from "../../lib/playground/print";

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
