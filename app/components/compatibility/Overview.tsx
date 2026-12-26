import { kindOrder, kindWords, says, type Answer } from "../../compatibility/answers";

/** How much of each kind works, the most complete first. Every row leads to the names behind it. */
export default function Overview({ entries }: { entries: Answer[] }) {
  const kinds = kindOrder
    .map((kind) => {
      const all = entries.filter((entry) => entry.kind === kind);
      return { kind, all: all.length, works: all.filter(({ state }) => state === "works").length };
    })
    .filter(({ works }) => works > 0)
    .sort((a, b) => b.works / b.all - a.works / a.all);
  return (
    <ul className="-mx-3 max-w-[57.5rem]">
      {kinds.map(({ kind, all, works }) => (
        <li key={kind}>
          <a
            href={`#works-${kind}`}
            className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1.5 rounded-lg px-3 py-2.5 text-ink hover:bg-sunken active:bg-soft sm:grid-cols-[11rem_minmax(0,1fr)_7rem] sm:py-2"
          >
            <span className="font-semibold decoration-accent/45 underline-offset-4 group-hover:underline">{kindWords[kind].many}</span>
            <span aria-hidden="true" className="h-3 overflow-hidden rounded-[4px] bg-soft max-sm:order-last max-sm:col-span-2 forced-colors:border">
              <span className="block h-full rounded-r-[4px] bg-accent forced-colors:bg-[Highlight]" style={{ width: `${(100 * works) / all}%` }} />
            </span>
            <span className="text-right tabular-nums text-ink-2">{works} of {all}<span className="sr-only"> {says("works", all)}</span></span>
          </a>
        </li>
      ))}
    </ul>
  );
}
