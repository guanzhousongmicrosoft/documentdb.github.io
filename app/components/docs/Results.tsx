"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Doc } from "../../lib/playground/parse";
import type { Outcome } from "../../lib/playground/run";
import { alikeIn, linesOf, pathsIn, preview, print, textOf, type Token } from "../../lib/playground/print";
import { revive } from "../../lib/playground/revive";
import Icon from "../Icon";
import { Tokens } from "./QueryField";

const FIRST = 6;
const STEP = 20;
/** Results up to this many characters need no disclosure */
const SHORT = 100;
/** Lists up to this many characters print as one value; longer ones get a line per entry */
const SHORT_LIST = 400;

/** An answer up to this many lines is shown whole, and a longer one closed */
const SHORT_ANSWER = 32;

const number = new Intl.NumberFormat("en-US");

/** Printed text whose lines wrap to a little more than their own indent */
function Printed({ tokens }: { tokens: Token[] }) {
  return (
    <pre className="code m-0 overflow-visible rounded-none bg-transparent p-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
      {linesOf(tokens).map((line, index) => {
        const indent = (/^ */.exec(textOf(line))?.[0].length ?? 0) + 2;
        return (
          <span key={index} className="block" style={{ paddingLeft: `${indent}ch`, textIndent: `-${indent}ch` }}>
            <Tokens tokens={line} />
          </span>
        );
      })}
    </pre>
  );
}

export function Row({ value, position, only, paths, alike }: {
  value: unknown; position: number; only: boolean; paths: string[]; alike?: Set<string>;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const short = print(value, SHORT);
  if (only || short.every(({ text }) => !text.includes("\n"))) {
    return <div className="py-3"><Printed tokens={only ? print(value) : short} /></div>;
  }
  // An entry of a list can be a list itself
  const document = Array.isArray(value) ? null : (value as Doc);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={document && typeof document.name === "string" ? document.name : `Result ${position}`}
        onClick={() => setOpen(!open)}
        className="flex min-h-12 w-full items-center gap-2 rounded-sm text-left"
      >
        <Icon
          name="chevron"
          className={`-ml-0.5 h-5 w-5 text-accent motion-safe:transition-transform motion-safe:duration-150 ${open ? "" : "-rotate-90"}`}
        />
        {/* Long lines fade out, because an ellipsis would sit next to the ones in the text */}
        <span className="code min-w-0 overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,black_calc(100%-3rem),transparent)]"><Tokens tokens={document ? preview(document, paths, alike) : print(value, Infinity)} /></span>
      </button>
      <div id={id} hidden={!open} className="pb-5 pl-6.5">
        {open && <Printed tokens={print(value)} />}
      </div>
    </>
  );
}

/** What there is to list: documents, the entries of a long list, or one printed value */
function entriesOf({ documents, value }: Outcome): unknown[] {
  if (documents) return documents;
  if (value === undefined) return [];
  if (Array.isArray(value) && textOf(print(value, Infinity)).length > SHORT_LIST) return value;
  return [value];
}

/** The answer of an example, below its code. The styles for running text apply around it. */
export default function Results({ outcome, answered }: { outcome: Outcome; /** The code that gave it */ answered: string }) {
  // Running the same query again keeps the length of the list
  const [more, setMore] = useState({ answered, count: FIRST });
  const count = more.answered === answered ? more.count : FIRST;
  const list = useRef<HTMLUListElement>(null);

  const entries = useMemo(() => entriesOf(outcome), [outcome]);
  const total = entries.length;
  const shown = useMemo(() => entries.slice(0, count).map(revive), [entries, count]);
  const paths = useMemo(() => pathsIn(answered), [answered]);
  const alike = useMemo(() => alikeIn(shown), [shown]);
  const left = total - shown.length;
  const empty = outcome.documents?.length === 0 || (Array.isArray(outcome.value) && outcome.value.length === 0);

  // When the last step removes the button, the focus moves to the first new row
  const landing = useRef<number | null>(null);
  useEffect(() => {
    if (landing.current === null || shown.length <= landing.current) return;
    if (left === 0) (list.current?.children[landing.current] as HTMLElement | undefined)?.focus();
    landing.current = null;
  }, [shown, left]);

  const only = useMemo(
    () => left === 0 && shown.reduce<number>((lines, value) => lines + linesOf(print(value)).length, 0) <= SHORT_ANSWER,
    [left, shown],
  );

  const showMore = () => {
    landing.current = shown.length;
    setMore({ answered, count: count + STEP });
  };

  return (
    <div>
      <p className="t-subheading m-0 min-h-11 content-center">{outcome.summary}</p>
      {shown.length > 0 && !empty && (
        <ul ref={list} className={LIST}>
          {shown.map((value, index) => (
            <li key={`${answered}:${index}`} tabIndex={-1} className="m-0 p-0">
              <Row value={value} position={index + 1} only={only} paths={paths} alike={alike} />
            </li>
          ))}
        </ul>
      )}

      {empty && (
        <div className="mt-2 border-t border-rule pt-4">
          <p className="m-0 max-w-[56ch] text-ink-2">
            Nothing to show for this query. Change a value in it and run it again.
          </p>
        </div>
      )}

      {left > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 noscript:hidden">
          <button type="button" onClick={showMore} className="btn-quiet">Show {Math.min(STEP, left)} more</button>
          <span className="text-[0.9375rem] text-ink-2">{number.format(shown.length)} of {number.format(total)} shown</span>
        </div>
      )}
    </div>
  );
}

export const LIST = "m-0 mt-2 list-none divide-y divide-rule border-y border-rule p-0";

export const QUIET =
  "inline-flex min-h-11 items-center gap-2 rounded-sm text-[0.9375rem] font-semibold text-accent decoration-1 underline-offset-4 hover:underline active:text-accent-press disabled:text-ink-3 disabled:no-underline";
