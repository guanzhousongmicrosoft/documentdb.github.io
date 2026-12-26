import { highlight } from "../../lib/search/highlight";
import type { Term } from "../../lib/search/score";

/** Text with the matched letters in bold. `inherit` keeps the colour of a link around it. */
export default function Marked({ text, terms, inherit }: { text: string; terms: Term[]; inherit?: boolean }) {
  return highlight(text, terms).map((piece, i) =>
    piece.match
      ? <mark key={i} className={`bg-transparent font-bold ${inherit ? "text-inherit" : "text-ink"}`}>{piece.text}</mark>
      : piece.text,
  );
}
