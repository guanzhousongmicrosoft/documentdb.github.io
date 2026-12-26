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

export type Side = "left" | "right" | "above" | "below";
/** `gap` is how much further than usual the label stands from its mark */
export type Asked = Point & { side: Side; gap: number };

// A label of this many units per letter, starting beside its mark
const LETTER = 8.8;
const LABEL_START = 12;
const LABEL_HEIGHT = 24;
// The style sheet cuts longer ones
const LONGEST = 34;
// The same letter on a phone, where the map is as wide in units but not in pixels
const PHONE_LETTER = 17;
// Hiding a dot of the answer is worse than hiding a grey one
const ANSWER = 6;
const GAPS = [0, 16, 32];

function coveredBy(label: string, mark: Point, { side, gap }: Omit<Asked, "x" | "y">, places: Point[], answers: Set<Point>) {
  const letters = Math.min(label.length, LONGEST);
  const reach = LABEL_START + letters * LETTER + 12;
  const upright = side === "above" || side === "below";
  const half = (letters * LETTER) / 2 + 6;
  const [from, to] = upright ? [mark.x - half, mark.x + half]
    : side === "left" ? [mark.x - reach, mark.x - LABEL_START] : [mark.x + LABEL_START, mark.x + reach];
  const middle = mark.y + (side === "above" ? -1 : side === "below" ? 1 : 0) * (LABEL_START + gap + LABEL_HEIGHT / 2);
  // Centred on its mark, a label needs room on both sides, also on a phone
  const room = upright ? (letters * PHONE_LETTER) / 2 : 0;
  if (Math.min(from, mark.x - room) < 0 || Math.max(to, mark.x + room) > MAP.width) return Infinity;
  if (upright && (middle < LABEL_HEIGHT || middle > MAP.height - LABEL_HEIGHT)) return Infinity;
  return places.reduce((sum, place) => (
    place.x > from - 5 && place.x < to + 5 && Math.abs(place.y - middle) < 20 ? sum + (answers.has(place) ? ANSWER : 1) : sum
  ), 0);
}

/** The side of a mark on which its label hides the fewest dots, and above all the fewest answers */
export function labelled(label: string, mark: Point, places: Point[], answers: Answer[] = []): Asked {
  const lit = new Set(answers.map(({ store }) => places[store]));
  const beside: Side[] = mark.x > MAP.width / 2 ? ["left", "right"] : ["right", "left"];
  const [{ side, gap }] = [
    ...beside.map((option, order) => ({ side: option, gap: 0, cost: order * 0.5 })),
    // Beside its mark a label is easier to read, so above and below have to be better
    ...GAPS.flatMap((far, order) => (["above", "below"] as const).map((option) => ({ side: option, gap: far, cost: 1 + order }))),
  ]
    .map((place) => ({ ...place, cost: place.cost + coveredBy(label, mark, place, places, lit) }))
    .sort((a, b) => a.cost - b.cost);
  return { ...mark, side, gap };
}

type Size = { width: number; height: number };
// In pixels: a label may end this far outside the map, which is less than the margin of the page
const SPARE = 12;
// A dot is seen this far around its place
const DOT = 4;

/**
 * The same label at its real size, all in pixels. On a small map it can be too long for
 * the side it was given. It then takes the side that hides least, and one above or below
 * its mark moves along by `shift` to stay inside. `start` is where a label begins beside its mark.
 */
export function fitted(asked: Asked, label: Size, map: Size, start: number, places: Point[], answers: Set<Point>) {
  const at = ({ x, y }: Point) => ({ x: (x / MAP.width) * map.width, y: (y / MAP.height) * map.height });
  const mark = at(asked);
  const place = (side: Side, gap: number) => {
    const upright = side === "above" || side === "below";
    const middle = mark.x - label.width / 2;
    const left = side === "left" ? mark.x - start - label.width
      : side === "right" ? mark.x + start
      : Math.max(0, Math.min(middle, map.width - label.width));
    const far = start + (gap / MAP.height) * map.height;
    const top = side === "above" ? mark.y - far - label.height : side === "below" ? mark.y + far : mark.y - label.height / 2;
    const [right, bottom] = [left + label.width, top + label.height];
    return {
      side, gap, shift: upright ? left - middle : 0, box: { left, right, top, bottom },
      inside: left >= -SPARE && right <= map.width + SPARE && top >= 0 && bottom <= map.height,
    };
  };
  const given = place(asked.side, asked.gap);
  if (given.inside) return given;
  const under = ({ x, y }: Point, { box }: typeof given) =>
    x > box.left - DOT && x < box.right + DOT && y > box.top - DOT && y < box.bottom + DOT;
  // A line that is cut counts like the answer it leads to
  const hides = (option: typeof given) => places.reduce((sum, point) => {
    const end = at(point);
    if (!answers.has(point)) return sum + (under(end, option) ? 1 : 0);
    const line = [0.25, 0.5, 0.75, 1].map((share) => ({ x: mark.x + (end.x - mark.x) * share, y: mark.y + (end.y - mark.y) * share }));
    return sum + (line.some((spot) => under(spot, option)) ? ANSWER : 0);
  }, 0);
  const [best] = [place("left", 0), place("right", 0), ...GAPS.flatMap((gap) => [place("above", gap), place("below", gap)])]
    .filter(({ inside }) => inside)
    .map((option) => ({ option, cost: hides(option) + GAPS.indexOf(option.gap) * 3 }))
    .sort((a, b) => a.cost - b.cost);
  return best?.option ?? given;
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
  const lit = new Set(pulls.map(({ at }) => at));
  let chosen: Asked = { ...middle, side: "right", gap: 0 };
  let least = Infinity;
  for (let ring = 0; ring <= 150; ring += 6) {
    for (let turn = 0; turn < 24; turn += 1) {
      const angle = (turn / 24) * 2 * Math.PI;
      const mark = { x: Math.round(middle.x + ring * Math.cos(angle)), y: Math.round(middle.y + ring * Math.sin(angle)) };
      if (mark.x < margin || mark.y < margin || mark.x > MAP.width - margin || mark.y > MAP.height - margin) continue;
      const room = Math.min(...places.map((place) => Math.hypot(place.x - mark.x, place.y - mark.y)));
      const left = coveredBy(label, mark, { side: "left", gap: 0 }, places, lit);
      const right = coveredBy(label, mark, { side: "right", gap: 0 }, places, lit);
      const cost = ring + Math.max(0, 24 - room) * 9 + Math.min(left, right, 40) * 10;
      if (cost < least) {
        least = cost;
        const outward = mark.x > MAP.width / 2 ? "left" : "right";
        chosen = { ...mark, side: left === right ? outward : left < right ? "left" : "right", gap: 0 };
      }
    }
  }
  return chosen;
}
