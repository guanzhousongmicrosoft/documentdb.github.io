"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Doc } from "../../lib/playground/parse";
import { alikeIn, linesOf, pathsIn, preview, print, textOf, type Token } from "../../lib/playground/print";
import { revive } from "../../lib/playground/revive";
import Icon from "../Icon";
import { Tokens } from "./QueryEditor";
import type { Playground } from "./usePlayground";

const FIRST = 6;
const STEP = 20;
/** Results up to this many characters need no disclosure */
const SHORT = 100;
/** Lists up to this many characters print as one value; longer ones get a line per entry */
const SHORT_LIST = 400;

/** Inside a page of text, an answer up to this many lines is shown whole and a longer one closed */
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
function entriesOf({ documents, value }: Playground["outcome"]): unknown[] {
  if (documents) return documents;
  if (value === undefined) return [];
  if (Array.isArray(value) && textOf(print(value, Infinity)).length > SHORT_LIST) return value;
  return [value];
}

/** The strong line above the dots has the count, so this only names what is listed */
function headingOf({ documents, picked }: Playground["outcome"], shown: number, total: number) {
  if (!documents) return "The answer";
  const noun = picked ? "document" : "result";
  if (total <= 1) return total === 1 ? `The ${noun}` : "Nothing found";
  return shown < total ? `First ${shown} of ${number.format(total)} ${noun}s` : `All ${number.format(total)} ${noun}s`;
}

function useIsSlow(busy: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setSlow(true), 300);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [busy]);
  return slow;
}

type Answer = Pick<Playground, "outcome" | "answered" | "runId">
  & Partial<Pick<Playground, "busy" | "changed" | "query" | "total" | "run" | "reset" | "open" | "openRandom">>;

type Props = {
  playground: Answer;
  /** Under an example in the docs: says what the answer is, and opens a short one at once */
  embedded?: boolean;
};

export default function Results({ playground, embedded = false }: Props) {
  const { outcome, answered, runId, busy = false, changed = false, query, open, openRandom } = playground;
  const slow = useIsSlow(busy);
  // Running the same query again keeps the length of the list
  const [more, setMore] = useState({ answered, count: FIRST });
  const count = more.answered === answered ? more.count : FIRST;
  const list = useRef<HTMLUListElement>(null);

  const entries = useMemo(() => entriesOf(outcome), [outcome]);
  // The page arrives with the first few documents only; running the query brings the rest
  const partial = runId === 0 && outcome.documents !== null && entries.length < outcome.returned.length;
  const total = partial ? outcome.returned.length : entries.length;
  const shown = useMemo(() => entries.slice(0, count).map(revive), [entries, count]);
  const paths = useMemo(() => pathsIn(answered), [answered]);
  const alike = useMemo(() => alikeIn(shown), [shown]);
  const left = total - shown.length;
  const empty = outcome.documents?.length === 0 || (Array.isArray(outcome.value) && outcome.value.length === 0);
  const touched = outcome.changed && outcome.collection === "stores" && outcome.returned.length === 1 ? outcome.returned[0] : null;

  // When the last step removes the button, the focus moves to the first new row
  const landing = useRef<number | null>(null);
  useEffect(() => {
    if (landing.current === null || shown.length <= landing.current) return;
    if (left === 0) (list.current?.children[landing.current] as HTMLElement | undefined)?.focus();
    landing.current = null;
  }, [shown, left]);

  const only = useMemo(
    () => embedded
      ? left === 0 && shown.reduce<number>((lines, value) => lines + linesOf(print(value)).length, 0) <= SHORT_ANSWER
      : total === 1,
    [embedded, left, shown, total],
  );

  const showMore = () => {
    landing.current = shown.length;
    setMore({ answered, count: count + STEP });
    if (partial) playground.run?.();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1">
        {embedded
          ? <p className="t-subheading m-0 min-h-11 content-center">{outcome.summary}</p>
          : (
            <h3 className="t-subheading min-h-11 content-center">
              {headingOf(outcome, shown.length, total)}
              {slow && <span className="ml-3 font-sans text-[0.9375rem] font-normal text-ink-2">Fetching the sample…</span>}
            </h3>
          )}
        <div className="flex flex-wrap gap-x-6">
          {changed && (
            <button type="button" onClick={playground.reset} className={QUIET}>
              <Icon name="reset" className="h-4.5 w-4.5" />
              Reset the data
            </button>
          )}
          {openRandom && (
            <button type="button" onClick={openRandom} disabled={playground.total === 0} className={`${QUIET} noscript:hidden`}>
              <Icon name="shuffle" className="h-4.5 w-4.5" />
              Open one at random
            </button>
          )}
        </div>
      </div>

      {shown.length > 0 && !empty && (
        <ul ref={list} className={embedded ? LIST_IN_TEXT : LIST}>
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
            Nothing to show for this query. Change a value in it and run it again{openRandom ? ", or open a store at random to see which fields there are" : ""}.
          </p>
        </div>
      )}

      {touched && open && (
        <button type="button" onClick={() => open(touched)} className={`${QUIET} mt-2`}>
          Open this document
        </button>
      )}

      {left > 0 && (!partial || query === answered) && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 noscript:hidden">
          <button type="button" onClick={showMore} className="btn-quiet">Show {Math.min(STEP, left)} more</button>
          {embedded && <span className="text-[0.9375rem] text-ink-2">{number.format(shown.length)} of {number.format(total)} shown</span>}
        </div>
      )}
    </div>
  );
}

const LIST = "mt-2 divide-y divide-rule border-y border-rule";
/** The same list where the styles for running text apply */
export const LIST_IN_TEXT = "m-0 mt-2 list-none divide-y divide-rule border-y border-rule p-0";

export const QUIET =
  "inline-flex min-h-11 items-center gap-2 rounded-sm text-[0.9375rem] font-semibold text-accent decoration-1 underline-offset-4 hover:underline active:text-accent-press disabled:text-ink-3 disabled:no-underline";
