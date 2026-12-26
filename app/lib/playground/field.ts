// Where each dot goes. A dot is one document, its area follows the store's
// revenue, and a $group stage moves the dots into one row per group.
import type { GroupRow } from "./run";

export type Dot = { id: string; size: number };
export type Place = { x: number; y: number; r: number };
export type Grid = { columns: number; rows: number; pitch: number; height: number };

/** Dot radii in units of the grid pitch */
export const LARGEST = 0.6;
const SMALLEST = 0.07;

/**
 * The column count for a container width. globals.css reserves the matching
 * height, and the inline script on the home page calls this function too, so it
 * must not refer to anything outside itself.
 */
export function columnsFor(width: number) {
  return width >= 1040 ? 72 : width >= 720 ? 56 : width >= 500 ? 48 : 36;
}

export function gridFor(count: number, width: number): Grid {
  const columns = columnsFor(width);
  const rows = Math.ceil(Math.max(count, 1) / columns);
  const pitch = width / columns;
  return { columns, rows, pitch, height: rows * pitch };
}

/** Radius in units of the grid pitch */
export function radiusOf(revenue: number | undefined, largest: number) {
  if (!revenue || revenue < 0) return SMALLEST;
  return Math.min(LARGEST, Math.max(SMALLEST, 0.77 * Math.sqrt(revenue / largest)));
}

export function gridPlace(index: number, grid: Grid, size: number): Place {
  return {
    x: ((index % grid.columns) + 0.5) * grid.pitch,
    y: (Math.floor(index / grid.columns) + 0.5) * grid.pitch,
    r: size * grid.pitch,
  };
}

export type RowBand = { top: number; height: number };
export type RowLayout = {
  places: Map<string, Place>;
  bands: RowBand[];
  /** Height of the line with the column headings */
  header: number;
  /** Widths of the columns before the dots: the group, how many documents it has, and its value */
  columns: [group: number, count: number, value: number];
};

/** Space between two dots of a row, in units of the grid pitch */
const APART = 0.09;

/**
 * One row of dots per group, the largest first. The dots keep the size they have
 * in the field, packed side by side. If the longest row is too long for that,
 * they wrap or shrink, all by the same amount.
 */
export function rowsFor(rows: GroupRow[], sizes: Map<string, number>, width: number, height: number): RowLayout {
  const columns: RowLayout["columns"] = width >= 760 ? [204, 60, 112] : width >= 500 ? [164, 56, 92] : [126, 42, 78];
  const start = columns.reduce((sum, column) => sum + column);
  const room = width - start;
  const header = 28;
  const band = (height - header) / rows.length;
  const pitch = width / columnsFor(width);
  const radius = (id: string) => (sizes.get(id) ?? SMALLEST) * pitch;
  const apart = APART * pitch;
  const lengthOf = (row: GroupRow) => row.ids.reduce((sum, id) => sum + 2 * radius(id) + apart, 0);
  const longest = Math.max(...rows.map(lengthOf));
  const tallest = 2 * Math.max(...rows.flatMap((row) => row.ids.map(radius)));
  // A wrapped line ends where the next dot no longer fits, which wastes a little of the room
  const scales = [1, 2, 3, 4, 5, 6].map((lines) =>
    Math.min(1, (room * lines * (lines > 1 ? 0.94 : 1)) / longest, (band * 0.92) / lines / tallest));
  // One line per group compares best. Take more lines only for dots that are clearly larger.
  const best = scales.findIndex((scale) => scale >= Math.max(...scales) * 0.8);
  const scale = scales[best];
  const leading = tallest * scale;

  const places = new Map<string, Place>();
  rows.forEach((row, rowIndex) => {
    const largestFirst = [...row.ids].sort((a, b) => (sizes.get(b) ?? 0) - (sizes.get(a) ?? 0));
    const lines: Place[][] = [[]];
    let x = 0;
    for (const id of largestFirst) {
      const r = radius(id) * scale;
      if (x + 2 * r > room && x > 0) {
        lines.push([]);
        x = 0;
      }
      const place = { x: start + x + r, y: 0, r };
      lines[lines.length - 1].push(place);
      places.set(id, place);
      x += 2 * r + apart * scale;
    }
    const middle = header + band * (rowIndex + 0.5);
    lines.forEach((line, index) => line.forEach((place) => {
      place.y = middle + (index - (lines.length - 1) / 2) * leading;
    }));
  });
  return {
    places,
    bands: rows.map((_, index) => ({ top: header + band * index, height: band })),
    header, columns,
  };
}

export const SIZE_DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** One character per dot keeps the first paint small */
export function packSizes(sizes: number[]) {
  return sizes.map((size) => SIZE_DIGITS[Math.round((size / LARGEST) * 61)]).join("");
}

export function unpackSizes(packed: string) {
  return Array.from(packed, (digit) => (SIZE_DIGITS.indexOf(digit) / 61) * LARGEST);
}
