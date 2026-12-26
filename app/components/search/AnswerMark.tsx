import type { SupportState } from "../../lib/support/types";

// The marks of the page "What works with DocumentDB". Lines, not discs: a dot is a document on this site.
const marks: Record<SupportState | "error", { path: string; color: string }> = {
  works: { path: "m2 7.5 3 3 7-7.5", color: "stroke-ok" },
  setting: { path: "M7 1.75v6M7 12h.01", color: "stroke-warn" },
  ignored: { path: "M2 7h10", color: "stroke-ink-2" },
  no: { path: "m2.5 2.5 9 9m0-9-9 9", color: "stroke-danger" },
  error: { path: "M7 1.75v6M7 12h.01", color: "stroke-danger" },
};

/** The words beside it say the same */
export default function AnswerMark({ of: name }: { of: SupportState | "error" }) {
  const { path, color } = marks[name];
  return (
    <svg viewBox="0 0 14 14" fill="none" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className={`h-4 w-4 shrink-0 ${color}`} aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
