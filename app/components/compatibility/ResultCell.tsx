import type { Evidence, Result } from "../../compatibility/report";
import Icon from "../Icon";
import { Mark } from "./StateMark";

const shortDate = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" });

const verdict = (state: Evidence, { passed, expected }: Result) =>
  state === "Not tested" ? "Not tested yet" : `${passed} of ${expected} passed`;

function note(state: Evidence, result: Result) {
  if (!result.conclusive_at) return result.last_attempt ? "No run has finished" : "No run so far";
  const date = shortDate.format(new Date(result.conclusive_at));
  if (state === "Stale") return `Out of date, from ${date}`;
  return result.latest_attempt_state === "Not tested" ? `${date}, newest run did not finish` : `Tested ${date}`;
}

const marks = { Working: "works", Failing: "no", Stale: "ignored", "Not tested": undefined } as const;

/** One driver on one release: how many of its tests passed. Opens the list of tests. */
export default function ResultCell({ result, state, name, matches, open, panelId, onToggle }: {
  result: Result;
  state: Evidence;
  /** The driver, for people who cannot see the row and column */
  name: string;
  /** How many of its tests the search asks for */
  matches: number;
  open: boolean;
  panelId: string;
  onToggle: (button: HTMLElement) => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={(event) => onToggle(event.currentTarget)}
      className={`-mx-3 flex w-[calc(100%+1.5rem)] items-start justify-between gap-3 rounded-lg px-3 py-3 text-left ${open ? "bg-soft" : "hover:bg-sunken active:bg-sunken"}`}
    >
      <span className="min-w-0">
        <span className="sr-only">{name} on DocumentDB {result.documentdb_release_tag}: </span>
        <span className="block text-[0.9375rem] text-ink-2 lg:hidden" aria-hidden="true">DocumentDB {result.documentdb_release_tag}</span>
        <span className="flex items-baseline gap-2 font-semibold">
          <Mark state={marks[state]} />
          <span>{verdict(state, result)}<span className="sr-only">. </span></span>
        </span>
        <span className="block text-[0.9375rem] text-ink-2">
          {note(state, result)}{matches > 0 && `. ${matches} ${matches === 1 ? "test matches" : "tests match"}`}
        </span>
      </span>
      <Icon name="chevron" className={`mt-0.5 h-5 w-5 text-accent motion-safe:transition-transform motion-safe:duration-150 ${open ? "rotate-180" : ""}`} />
    </button>
  );
}
