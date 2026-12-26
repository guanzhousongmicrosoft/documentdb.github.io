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
export type RowLayout = { places: Map<string, Place>; bands: RowBand[]; labelWidth: number; valueWidth: number };

export function rowsFor(rows: GroupRow[], sizes: Map<string, number>, width: number, height: number): RowLayout {
  const labelWidth = width >= 760 ? 190 : Math.min(140, width * 0.36);
  const valueWidth = width >= 760 ? 110 : 76;
  const room = width - labelWidth - valueWidth;
  const band = height / rows.length;
  const longest = Math.max(...rows.map((row) => row.ids.length));
  // Wrap each group onto as many lines as gives the largest dots
  let lines = 1;
  let pitch = 0;
  for (let candidate = 1; candidate <= 6; candidate += 1) {
    const fit = Math.min(room / Math.ceil(longest / candidate), (band * 0.86) / candidate);
    if (fit > pitch) {
      pitch = fit;
      lines = candidate;
    }
  }
  const perLine = Math.ceil(longest / lines);
  const places = new Map<string, Place>();
  rows.forEach((row, rowIndex) => {
    const used = Math.ceil(row.ids.length / perLine);
    const top = band * rowIndex + (band - used * pitch) / 2;
    const largestFirst = [...row.ids].sort((a, b) => (sizes.get(b) ?? 0) - (sizes.get(a) ?? 0));
    largestFirst.forEach((id, index) => {
      places.set(id, {
        x: labelWidth + ((index % perLine) + 0.5) * pitch,
        y: top + (Math.floor(index / perLine) + 0.5) * pitch,
        r: (sizes.get(id) ?? SMALLEST) * pitch * 0.86,
      });
    });
  });
  return {
    places,
    bands: rows.map((_, index) => ({ top: band * index, height: band })),
    labelWidth,
    valueWidth,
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
