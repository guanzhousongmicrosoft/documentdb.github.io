import Drum, { LID } from "../components/figures/Drum";

// What travels between two layers, as opposed to a layer itself
const passing = new Set(["MongoDB wire protocol", "PostgreSQL queries and DocumentDB functions"]);
// The parts that make up the database are drums, by the number of bands. Whatever uses it is a plain box.
const drums: Record<string, number> = {
  "DocumentDB Rust gateway": 0,
  "BSON types, document operations, and indexes": 0,
  "PostgreSQL": 3,
};

const width = 104;
const lid = width * LID;

function Shape({ bands }: { bands?: number }) {
  if (bands === undefined) {
    return (
      <svg viewBox={`0 0 ${width + 4} 48`} className="relative block w-full" aria-hidden="true">
        <rect x={2} y={2} width={width} height={44} rx={8} strokeWidth={1.75} className="fill-paper stroke-ink" />
      </svg>
    );
  }
  const wall = bands ? 62 : 16;
  return (
    <svg viewBox={`0 0 ${width + 4} ${wall + lid + 4}`} className="relative block w-full" aria-hidden="true">
      <Drum x={width / 2 + 2} y={2} width={width} wall={wall} bands={bands} />
    </svg>
  );
}

/**
 * The article's text diagrams: one step per line, with "|" lines between the
 * steps. A diagram of the database is drawn, any other becomes a list, because
 * a picture of it would only repeat its words.
 */
export default function Layers({ diagram }: { diagram: string }) {
  const steps = diagram.split(/^\s*\|\s*$/m).map((step) => step.trim().replace(/\s+/g, " "));
  if (!steps.some((step) => step in drums)) {
    return (
      <div className="prose mb-12">
        <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
      </div>
    );
  }
  return (
    <ol className="mb-12 mt-10 max-w-[44rem]">
      {steps.map((step) => {
        const isPassing = passing.has(step);
        return (
          <li key={step} className="group relative grid grid-cols-[min(6.75rem,28vw)_minmax(0,1fr)] items-center gap-x-[min(1.25rem,5vw)] pb-6 [overflow-wrap:anywhere] last:pb-0 sm:gap-x-8">
            {/* The line runs behind the shapes, from the middle of the first to the middle of the last */}
            <span aria-hidden="true" className="absolute inset-y-0 left-[min(3.375rem,14vw)] w-[1.75px] -translate-x-1/2 bg-ink group-first:top-1/2 group-last:bottom-1/2 forced-colors:bg-[CanvasText]" />
            {isPassing ? <span /> : <Shape bands={drums[step]} />}
            <span className={isPassing ? "text-ink-2" : "font-display text-[1.125rem] font-semibold leading-snug"}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}
