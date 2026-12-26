import type { Evidence } from "../../compatibility/report";

const PITCH = 20;
const REST = 5.5;
const LIT = 8;
const ease = "motion-safe:transition-[r,fill,stroke] motion-safe:duration-200";

/**
 * One mark per test. Filled: passed. Cross: failed. Ring: passed, but too long
 * ago to count. Small and grey: never finished. Shape carries the meaning, so
 * the marks read without colour; blue is only for the tests that were searched for.
 */
export default function TestDots({ state, passed, expected, tests, lit, onPoint }: {
  state: Evidence;
  passed: number;
  expected: number;
  /** In the order of the dots. Empty when the report does not say which test failed. */
  tests: string[];
  lit: Set<string>;
  onPoint?: (test: string | null) => void;
}) {
  const searching = lit.size > 0;
  // A match stays hollow while there is no result that counts
  const current = state === "Working" || state === "Failing";
  return (
    <svg
      viewBox={`0 0 ${expected * PITCH} ${PITCH}`}
      // Not wider than the marks need, and narrower where a column is
      style={{ maxWidth: `${expected * 1.375}rem` }}
      className="block w-full overflow-visible"
      aria-hidden="true"
      onPointerLeave={() => onPoint?.(null)}
    >
      {Array.from({ length: expected }, (_, index) => {
        const x = index * PITCH + REST;
        const test = tests[index];
        const isLit = test !== undefined && lit.has(test);
        const mark = state !== "Not tested" && index >= passed
          ? <path d={`M${x - 5} 5l10 10m0-10-10 10`} className="stroke-danger" strokeWidth={2.75} strokeLinecap="round" />
          : (
            <circle
              cx={x}
              cy={10}
              r={isLit ? current ? LIT : LIT - 1.25 : searching || state === "Not tested" ? 3 : state === "Stale" ? 4.75 : REST}
              strokeWidth={isLit && !current ? 2.5 : state === "Stale" ? 1.75 : 0}
              className={`${ease} ${isLit
                ? current ? "fill-accent" : "fill-paper stroke-accent"
                : state === "Stale" ? "fill-paper stroke-ink-3"
                  : searching || state === "Not tested" ? "fill-[var(--dot)]" : "fill-ink"}`}
            />
          );
        return (
          <g
            key={index}
            onPointerEnter={(event) => {
              if (event.pointerType !== "touch") onPoint?.(test ?? null);
            }}
          >
            <rect x={x - PITCH / 2} width={PITCH} height={PITCH} fill="transparent" />
            {mark}
          </g>
        );
      })}
    </svg>
  );
}
