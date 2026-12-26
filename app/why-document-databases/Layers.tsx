import Drum, { LID } from "../components/figures/Drum";

// What travels between two layers, as opposed to a layer itself
const passing = new Set(["MongoDB wire protocol", "PostgreSQL queries and DocumentDB functions"]);
const databases = new Set(["PostgreSQL", "Document database"]);

const width = 104;
const lid = width * LID;

function Layer({ isDatabase }: { isDatabase: boolean }) {
  const wall = isDatabase ? 62 : 16;
  const height = wall + lid + 4;
  return (
    <svg viewBox={`0 0 ${width + 4} ${height}`} className="relative block w-full" aria-hidden="true">
      <Drum x={width / 2 + 2} y={2} width={width} wall={wall} bands={isDatabase ? 3 : 0} />
    </svg>
  );
}

/** Draws the article's text diagrams: one step per line, with "|" lines between the steps */
export default function Layers({ diagram }: { diagram: string }) {
  const steps = diagram.split(/^\s*\|\s*$/m).map((step) => step.trim().replace(/\s+/g, " "));
  return (
    <ol className="mb-12 mt-10 max-w-[44rem]">
      {steps.map((step) => {
        const isPassing = passing.has(step);
        return (
          <li key={step} className="group relative grid grid-cols-[min(6.75rem,28vw)_minmax(0,1fr)] items-center gap-x-[min(1.25rem,5vw)] pb-6 [overflow-wrap:anywhere] last:pb-0 sm:gap-x-8">
            {/* The line runs behind the drums, from the middle of the first to the middle of the last */}
            <span aria-hidden="true" className="absolute inset-y-0 left-[min(3.375rem,14vw)] w-[1.75px] -translate-x-1/2 bg-ink group-first:top-1/2 group-last:bottom-1/2 forced-colors:bg-[CanvasText]" />
            {isPassing ? <span /> : <Layer isDatabase={databases.has(step)} />}
            <span className={isPassing ? "text-ink-2" : "font-display text-[1.125rem] font-semibold leading-snug"}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}
