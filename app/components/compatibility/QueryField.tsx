"use client";

import type { Ref } from "react";
import type { SupportState } from "../../lib/support/types";
import Icon from "../Icon";
import { Mark } from "./StateMark";

const text = "col-start-1 row-start-1 min-w-0 px-4 py-3.5 font-mono text-[1rem] leading-7 lg:text-[0.9375rem] placeholder:font-sans";

/**
 * One line for a name, and as many as a pasted query has. The lines are numbered
 * once there are several, and those with something to look at have a mark.
 */
export default function QueryField({ value, onChange, onClear, placeholder, marked, inputRef }: {
  value: string;
  onChange: (text: string) => void;
  onClear: () => void;
  placeholder: string;
  marked: Map<number, SupportState | undefined>;
  inputRef: Ref<HTMLTextAreaElement>;
}) {
  const lines = value.split("\n");
  const isCode = lines.length > 1;
  // Lines of code scroll sideways, so that their numbers stay beside them. One long line wraps.
  const wrapping = isCode ? "whitespace-pre" : "whitespace-pre-wrap [overflow-wrap:anywhere]";
  // The button that clears the field stands beside the code, or above it on a phone, so that no line runs under it
  const padding = isCode ? "" : "pr-14";
  return (
    <div className="relative overflow-hidden rounded-lg border border-control bg-paper focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
      <div className={`grid max-h-[26rem] grid-cols-[auto_minmax(0,1fr)] overflow-y-auto ${isCode ? "max-sm:pt-8 sm:pr-14" : ""}`}>
        {isCode && (
          <ol aria-hidden="true" className="select-none py-3.5 pl-3 text-right font-mono text-[0.875rem] leading-7 text-ink-3">
            {lines.map((_, i) => (
              <li key={i} className="flex h-7 items-center justify-end gap-1.5">
                {marked.has(i + 1) && <Mark state={marked.get(i + 1)} className="h-3 w-3" />}
                <span className={marked.has(i + 1) ? "font-semibold text-ink" : ""}>{i + 1}</span>
              </li>
            ))}
          </ol>
        )}
        <div className="col-start-2 grid min-w-0">
          {/* The same text behind the field gives it its height */}
          <div aria-hidden="true" className={`${text} ${wrapping} invisible overflow-hidden ${value ? padding : "font-sans"}`}>{value || placeholder}{"\u200b"}</div>
          <textarea
            ref={inputRef}
            id="names"
            value={value}
            rows={1}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || !value) return;
              event.preventDefault();
              onClear();
            }}
            placeholder={placeholder}
            aria-describedby="names-hint"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={`${text} ${wrapping} resize-none overflow-x-auto overflow-y-hidden bg-transparent outline-none [scrollbar-width:thin] placeholder:text-ink-3 placeholder:opacity-100 ${value ? padding : ""}`}
          />
        </div>
      </div>
      {value && (
        <button type="button" onClick={onClear} className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-md bg-paper text-ink-2 hover:text-ink">
          <Icon name="close" className="h-4 w-4" />
          <span className="sr-only">Clear the field</span>
        </button>
      )}
    </div>
  );
}
