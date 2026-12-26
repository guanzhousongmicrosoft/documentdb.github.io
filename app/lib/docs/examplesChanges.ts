import type { Doc } from "../playground/parse";
import { print, textOf } from "../playground/print";

/** One place in a document that a write changed. A side is undefined where the field did not exist. */
export type Change = { path: string; before: unknown; after: unknown };

const isPlain = (value: unknown): value is Doc =>
  value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
const written = (value: unknown) => (value === undefined ? "" : textOf(print(value, Infinity)));
const same = (a: unknown, b: unknown) => written(a) === written(b);

/** What differs between two versions of a document, as deep in it as possible */
export function changesBetween(before: unknown, after: unknown, path = ""): Change[] {
  if (same(before, after)) return [];
  const at = (key: string | number) => (path ? `${path}.${key}` : String(key));
  if (isPlain(before) && isPlain(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .flatMap((key) => changesBetween(before[key], after[key], at(key)));
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    if (before.length === after.length) {
      return after.flatMap((entry, index) => changesBetween(before[index], entry, at(index)));
    }
    // Entries came or went, so positions no longer pair up
    const old = new Set(before.map(written));
    const now = new Set(after.map(written));
    const moved = [
      ...before.filter((entry) => !now.has(written(entry))).map((entry) => ({ path, before: entry as unknown, after: undefined })),
      ...after.filter((entry) => !old.has(written(entry))).map((entry) => ({ path, before: undefined, after: entry as unknown })),
    ];
    if (moved.length) return moved;
  }
  return [{ path, before, after }];
}
