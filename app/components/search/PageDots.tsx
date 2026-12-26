const step = 10;

const dotPath = (dots: number[], columns: number) =>
  dots.map((i) => `M${(i % columns) * step + step / 2} ${Math.floor(i / columns) * step + step / 2}h0`).join("");

/** The number of columns near the wanted one that leaves the last row fullest */
function tidyColumns(count: number, wanted: number) {
  const gap = (columns: number) => (columns - (count % columns)) % columns;
  return [0, 1, -1, 2, -2, 3, -3, 4, -4].map((offset) => wanted + offset).reduce((a, b) => (gap(b) < gap(a) ? b : a));
}

/** Every page of the site as a dot, in the order of the index. Blue dots are in the answer. */
export default function PageDots({ count, matches, columns: wanted, className }: { count: number; matches: number[]; columns: number; className?: string }) {
  const columns = tidyColumns(count, wanted);
  const rows = Math.ceil(count / columns);
  return (
    <svg viewBox={`0 0 ${columns * step} ${rows * step}`} fill="none" strokeLinecap="round" strokeWidth="5.5" className={className} aria-hidden="true">
      <path d={dotPath(Array.from({ length: count }, (_, i) => i), columns)} stroke="var(--dot)" />
      <path d={dotPath(matches, columns)} className="stroke-accent" strokeWidth="7" />
    </svg>
  );
}

export const matchedPages = (results: { groups: { pages: { index: number }[] }[] } | null) =>
  results?.groups.flatMap((group) => group.pages.map((hit) => hit.index)) ?? [];
