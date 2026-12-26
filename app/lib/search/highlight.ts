import type { Term } from "./score";
import { isOneTypoApart } from "./words";

export type Piece = { text: string; match: boolean };
type Range = [start: number, end: number];

const wordPattern = /[\p{L}\p{N}]+/gu;

function matchedRanges(text: string, terms: Term[]): Range[] {
  const ranges: Range[] = [];
  for (const found of text.matchAll(wordPattern)) {
    const word = found[0].toLowerCase();
    for (const term of terms) {
      const at = word.indexOf(term.text);
      if (at === 0 || (at > 0 && term.text.length >= 4)) {
        ranges.push([found.index + at, found.index + at + term.text.length]);
      } else if (
        (word.length >= 4 && term.text.startsWith(word) && term.text.length - word.length <= 3)
        || (term.typo && [word.length, term.text.length - 1, term.text.length, term.text.length + 1].some((length) => isOneTypoApart(term.text, word.slice(0, length))))
      ) {
        ranges.push([found.index, found.index + word.length]);
      }
    }
  }
  return ranges.sort((a, b) => a[0] - b[0]);
}

/** Cuts a text into matched and unmatched pieces, in order */
export function highlight(text: string, terms: Term[]): Piece[] {
  const pieces: Piece[] = [];
  let done = 0;
  for (const [start, end] of matchedRanges(text, terms)) {
    if (end <= done) continue;
    const from = Math.max(start, done);
    if (from > done) pieces.push({ text: text.slice(done, from), match: false });
    pieces.push({ text: text.slice(from, end), match: true });
    done = end;
  }
  if (done < text.length) pieces.push({ text: text.slice(done), match: false });
  return pieces;
}

/** A line of text around the first match, cut at word boundaries */
export function excerpt(text: string, terms: Term[], length = 140): string {
  if (text.length <= length) return text;
  const first = matchedRanges(text, terms)[0]?.[0] ?? 0;
  let start = Math.max(0, first - Math.round(length / 4));
  if (start > 0) start = text.indexOf(" ", start) + 1;
  let end = Math.min(text.length, start + length);
  if (end < text.length) end = Math.max(text.lastIndexOf(" ", end), start + 1);
  return `${start > 0 ? "… " : ""}${text.slice(start, end).trim()}${end < text.length ? " …" : ""}`;
}
