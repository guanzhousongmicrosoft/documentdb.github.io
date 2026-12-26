import { useState } from "react";
import type { Evidence, Result } from "../../compatibility/report";
import { testLabel } from "../../compatibility/tests";
import Icon from "../Icon";
import TestDots from "./TestDots";

const shortDate = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" });

const NONE: Set<string> = new Set();

const verdict = (state: Evidence, { passed, expected }: Result) =>
  state === "Not tested" ? "Not tested yet" : `${passed} of ${expected} ${passed === 1 ? "passes" : "pass"}`;

function note(state: Evidence, result: Result) {
  if (!result.conclusive_at) return result.last_attempt ? "No run has finished" : "No run so far";
  const date = shortDate.format(new Date(result.conclusive_at));
  if (state === "Stale") return `Out of date, from ${date}`;
  return result.latest_attempt_state === "Not tested" ? `${date}, newest run did not finish` : `Tested ${date}`;
}

/** One driver on one release: its tests as dots, and the count in words. Opens the list of tests. */
export default function ResultCell({ result, state, name, order, lit, open, panelId, onToggle }: {
  result: Result;
  state: Evidence;
  /** The driver, for people who cannot see the row and column */
  name: string;
  order: string[];
  lit: Set<string>;
  open: boolean;
  panelId: string;
  onToggle: (button: HTMLElement) => void;
}) {
  const [pointed, setPointed] = useState<string | null>(null);
  // With a failure the report gives the count but not the name, so no dot stands for a certain test
  const tests = state !== "Not tested" && result.passed < result.expected ? [] : order;
  const words = verdict(state, result);
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={(event) => onToggle(event.currentTarget)}
      className={`-mx-3 block w-[calc(100%+1.5rem)] rounded-lg px-3 py-3 text-left ${open ? "bg-soft" : "hover:bg-sunken active:bg-sunken"}`}
    >
      <span className="sr-only">{name} on DocumentDB {result.documentdb_release_tag}: </span>
      <span className="mb-2 block text-[0.9375rem] text-ink-2 lg:hidden" aria-hidden="true">DocumentDB {result.documentdb_release_tag}</span>
      <TestDots state={state} passed={result.passed} expected={result.expected} tests={tests} lit={tests.length > 0 ? lit : NONE} onPoint={setPointed} />
      <span className="mt-1.5 flex items-start justify-between gap-3">
      <span className="flex flex-wrap items-baseline gap-x-3 text-[0.9375rem]">
        {pointed ? <span className="font-semibold" aria-hidden="true">{testLabel(pointed)}</span> : null}
        <span className={pointed ? "sr-only" : `font-semibold ${state === "Failing" ? "text-danger" : ""}`}>{words}<span className="sr-only">. </span></span>
        <span className={pointed ? "sr-only" : "text-ink-2"}>{note(state, result)}</span>
      </span>
        <Icon name="chevron" className={`mt-0.5 h-5 w-5 text-accent motion-safe:transition-transform motion-safe:duration-150 ${open ? "rotate-180" : ""}`} />
      </span>
    </button>
  );
}
