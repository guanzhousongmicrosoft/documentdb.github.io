"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { Token } from "../lib/playground/print";
import { highlightCommand, toLines } from "../lib/quickStart";
import Icon from "./Icon";

type CommandSnippetProps = {
  command: string;
  /** Says what the copy button copies, for people who cannot see the command */
  label?: string;
  /** For the one command on a page that matters most */
  prominent?: boolean;
  /** Highlighting for text that is not a shell command */
  tokens?: Token[];
  /** Ranges of the command to point out */
  marks?: { start: number; end: number }[];
};

const LONGEST_WHOLE_WORD = 32;

/**
 * Browsers break a line after any hyphen, which splits "--name" on a phone. Words
 * with a hyphen stay whole, and long addresses break where their parts meet.
 */
function breakable(text: string) {
  const isWhole = (part: string) => part.includes("-") && part.length <= LONGEST_WHOLE_WORD;
  return text.split(/(\s+)/).map((word, index) => {
    const pieces = isWhole(word) ? [word] : word.split(/(?<=[^/]\/|[?@:]|[^&]&)(?![/&])/);
    return pieces.map((piece, position) => (
      <Fragment key={`${index}-${position}`}>
        {position > 0 && <wbr />}
        {isWhole(piece) ? <span className="inline-block max-w-full indent-0">{piece}</span> : piece}
      </Fragment>
    ));
  });
}

export default function CommandSnippet({
  command, label = "Command", prominent = false, tokens, marks,
}: CommandSnippetProps) {
  const [feedback, setFeedback] = useState<{ command: string; error: boolean } | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const code = useRef<HTMLElement>(null);
  const lines = useMemo(() => toLines(tokens ?? highlightCommand(command), marks), [command, tokens, marks]);

  useEffect(() => () => {
    if (timeout.current !== null) clearTimeout(timeout.current);
  }, []);

  const copyCommand = async () => {
    if (timeout.current !== null) clearTimeout(timeout.current);
    try {
      await navigator.clipboard.writeText(command);
      setFeedback({ command, error: false });
      timeout.current = setTimeout(() => setFeedback(null), 2000);
    } catch {
      if (code.current) window.getSelection()?.selectAllChildren(code.current);
      setFeedback({ command, error: true });
    }
  };
  // Each line is a block that also ends in a line break, and browsers may count
  // both. An extra empty line would cut a command in two, so take the text itself.
  const copySelection = (event: React.ClipboardEvent<HTMLPreElement>) => {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (!range || range.collapsed || !event.currentTarget.contains(range.commonAncestorContainer)) return;
    event.clipboardData.setData("text/plain", range.cloneContents().textContent ?? "");
    event.preventDefault();
  };

  // Feedback about an earlier version of the command no longer applies
  const current = feedback?.command === command ? feedback : null;
  const copied = current !== null && !current.error;

  return (
    <div className="@container w-full max-w-full rounded-xl border border-rule bg-raised text-ink">
      <div className={prominent ? "flex flex-col" : "flex flex-col @xl:flex-row @xl:items-start"}>
        <pre onCopy={copySelection} className={`code m-0 min-w-0 flex-1 text-[0.875rem] ${prominent ? "px-4 pt-5 pb-4 @xl:px-7 @xl:pt-7 @xl:pb-5 @xl:text-[1.0625rem]" : "px-4 py-3.5 @xl:text-[0.9375rem]"}`}>
          <code ref={code}>
            {lines.map((line, index) => (
              <span
                key={index}
                className="block whitespace-pre-wrap [overflow-wrap:anywhere]"
                // A wrapped line continues two characters in, so it does not read as a new one.
                // Very large text on a phone keeps some of the width for the words.
                style={{ paddingLeft: `min(${line.indent + 2}ch, 50%)`, textIndent: `max(-${line.indent + 2}ch, -50%)` }}
              >
                {line.parts.map((part, position) => (
                  <span
                    key={position}
                    className={`tok-${part.kind} ${part.marked ? "bg-soft py-[0.2em]" : ""}`}
                  >
                    {breakable(part.text)}
                  </span>
                ))}
                {index < lines.length - 1 && "\n"}
              </span>
            ))}
          </code>
        </pre>
        <div className={`no-print noscript:hidden ${prominent ? "px-4 pb-4 @xl:px-7 @xl:pb-7" : "border-t border-rule @xl:border-t-0 @xl:p-1"}`}>
          <button
            type="button"
            onClick={copyCommand}
            aria-label={`${copied ? "Copied" : "Copy"}: ${label}`}
            className={prominent
              ? "btn w-full @xl:w-auto @xl:min-w-36"
              : "flex min-h-11 w-full items-center justify-center gap-2 rounded-b-xl px-4 text-[0.9375rem] font-semibold text-accent hover:bg-sunken active:bg-sunken @xl:min-w-28 @xl:rounded-lg"}
          >
            <Icon name={copied ? "check" : "copy"} />
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
      <p role="status" className={current?.error ? "border-t border-rule px-4 py-3 text-[0.9375rem] text-warn" : "sr-only"}>
        {current?.error
          ? "Your browser did not allow copying. The text is selected, so you can copy it with the keyboard or the menu."
          : copied ? `${label} copied` : ""}
      </p>
    </div>
  );
}
