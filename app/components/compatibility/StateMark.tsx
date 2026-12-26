import { stateWords } from "../../compatibility/answers";
import type { SupportState } from "../../lib/support/types";

// Lines, not discs: a dot is a document on this site
const marks: Record<SupportState | "unknown", { path: string; colour: string }> = {
  works: { path: "m2 7.500 3 3 7-7.500", colour: "stroke-ok" },
  setting: { path: "M7 1.750v6M7 12h.01", colour: "stroke-warn" },
  ignored: { path: "M2 7h10", colour: "stroke-ink-2" },
  no: { path: "m2.500 2.500 9 9m0-9-9 9", colour: "stroke-danger" },
  unknown: { path: "M4.250 4.500a2.750 2.750 0 1 1 3.900 2.500C7.350 7.400 7 7.900 7 8.500M7 12.250h.01", colour: "stroke-ink-2" },
};

export function Mark({ state, className = "h-3.5 w-3.5" }: { state: SupportState | undefined; className?: string }) {
  const { path, colour } = marks[state ?? "unknown"];
  return (
    <svg viewBox="0 0 14 14" fill="none" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className} ${colour}`} aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

/** The answer as a mark and words */
export default function StateMark({ state }: { state: SupportState | undefined }) {
  return (
    <span className="inline-flex items-baseline gap-2">
      <Mark state={state} className="h-3.5 w-3.5 translate-y-[0.0625rem]" />
      <span>{state ? stateWords[state] : "Not checked"}</span>
    </span>
  );
}
