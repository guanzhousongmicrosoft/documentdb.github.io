// Where things go on the map. Positions run from 0 to MAP.width and MAP.height,
// and the drawing stretches to the space it gets.
import type { Answer } from "./meaning";

export type Point = { x: number; y: number };
export const MAP = { width: 880, height: 560 };

const DIGITS = 2;

/** Two base-36 digits for each coordinate keep a thousand positions small */
export const packPlaces = (places: Point[]) =>
  places.map(({ x, y }) => [x, y].map((value) => Math.round(value).toString(36).padStart(DIGITS, "0")).join("")).join("");

export const unpackPlaces = (packed: string): Point[] =>
  Array.from({ length: packed.length / (2 * DIGITS) }, (_, index) => {
    const read = (at: number) => parseInt(packed.slice(at, at + DIGITS), 36);
    return { x: read(index * 2 * DIGITS), y: read(index * 2 * DIGITS + DIGITS) };
  });

/** Each dot is a line without length: its round ends stay round however the map is stretched */
export const dotsPath = (points: Point[]) => points.map(({ x, y }) => `M${x} ${y}h0`).join("");

export type Asked = Point & { side: "left" | "right" };

// A label of this many units per letter, starting beside its mark
const LETTER = 8.8;
const LABEL_START = 12;
// The style sheet cuts longer ones
const LONGEST = 34;

function coveredBy(label: string, mark: Point, side: Asked["side"], places: Point[]) {
  const reach = LABEL_START + Math.min(label.length, LONGEST) * LETTER + 12;
  const [from, to] = side === "left" ? [mark.x - reach, mark.x - LABEL_START] : [mark.x + LABEL_START, mark.x + reach];
  if (from < 0 || to > MAP.width) return Infinity;
  return places.filter(({ x, y }) => x > from - 5 && x < to + 5 && Math.abs(y - mark.y) < 20).length;
}

/** The side of a mark on which its label hides the fewest dots */
export function labelled(label: string, mark: Point, places: Point[]): Asked {
  const [left, right] = (["left", "right"] as const).map((side) => coveredBy(label, mark, side, places));
  return { ...mark, side: left === right ? (mark.x > MAP.width / 2 ? "left" : "right") : left < right ? "left" : "right" };
}

/**
 * A question has no document, so it has no dot. It goes where its answers are,
 * the nearest ones pulling hardest, and then to the closest gap that also has
 * room for its words.
 */
export function placeQuestion(label: string, answers: Answer[], places: Point[]): Asked {
  const best = answers[0]?.score ?? 0;
  const pulls = answers.map(({ store, score }) => ({ at: places[store], pull: Math.exp((score - best) * 12) }));
  const total = pulls.reduce((sum, { pull }) => sum + pull, 0) || 1;
  const middle = {
    x: pulls.reduce((sum, { at, pull }) => sum + at.x * pull, 0) / total,
    y: pulls.reduce((sum, { at, pull }) => sum + at.y * pull, 0) / total,
  };
  const margin = 20;
  let chosen = middle;
  let least = Infinity;
  for (let ring = 0; ring <= 150; ring += 6) {
    for (let turn = 0; turn < 24; turn += 1) {
      const angle = (turn / 24) * 2 * Math.PI;
      const mark = { x: Math.round(middle.x + ring * Math.cos(angle)), y: Math.round(middle.y + ring * Math.sin(angle)) };
      if (mark.x < margin || mark.y < margin || mark.x > MAP.width - margin || mark.y > MAP.height - margin) continue;
      const room = Math.min(...places.map((place) => Math.hypot(place.x - mark.x, place.y - mark.y)));
      const hidden = Math.min(coveredBy(label, mark, "left", places), coveredBy(label, mark, "right", places), 40);
      const cost = ring + Math.max(0, 24 - room) * 9 + hidden * 10;
      if (cost < least) {
        least = cost;
        chosen = mark;
      }
    }
  }
  return labelled(label, chosen, places);
}
