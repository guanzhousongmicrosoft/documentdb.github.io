// Starts the entrance from a script in the HTML itself, so the drum is on
// screen before the JavaScript bundles arrive. Field.tsx takes over from it.
import { columnsFor, LARGEST, SIZE_DIGITS } from "./field";
import { drawRolled, FIELD_MARGIN, INTRO_HOLD, INTRO_MS, INTRO_SCALE, INTRO_SPIN } from "./renderer";
import { rollPoint } from "./roll";

export const FIELD_CANVAS_ID = "field-of-documents";

declare global {
  interface Window {
    /** When the entrance started, in performance.now() time */
    fieldIntroStart?: number;
  }
}

function start(
  id: string, packed: string, digits: string, largest: number, margin: number, length: number,
  hold: number, spin: number, scale: number,
  columnsFor: (width: number) => number, roll: unknown, draw: (...values: unknown[]) => void,
) {
  const canvas = document.getElementById(id) as HTMLCanvasElement | null;
  const g = canvas?.getContext("2d");
  if (!canvas || !g || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const width = canvas.clientWidth;
  const columns = columnsFor(width);
  const sizes = Array.from(packed, (digit) => (digits.indexOf(digit) / 61) * largest);
  const height = Math.ceil(sizes.length / columns) * (width / columns);
  const ratio = Math.min(devicePixelRatio || 1, 2.5);
  const colour = getComputedStyle(canvas).getPropertyValue("--dot").trim();
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round((height + margin * 2) * ratio);
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  const begin = performance.now();
  window.fieldIntroStart = begin;
  const frame = (now: number) => {
    // React sets this attribute when the live field takes over
    if (canvas.dataset.live) return;
    const progress = Math.min(1, Math.max(0, (now - begin) / length));
    g.clearRect(0, 0, width, height + margin * 2);
    draw(g, sizes, columns, width, height, margin, progress, colour, roll, hold, spin, scale);
    if (progress < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** `sizes` is the packed string of packSizes, one character per document */
export function bootScript(sizes: string) {
  const values = [
    FIELD_CANVAS_ID, sizes, SIZE_DIGITS, LARGEST, FIELD_MARGIN, INTRO_MS, INTRO_HOLD, INTRO_SPIN, INTRO_SCALE,
  ].map((value) => JSON.stringify(value));
  return `(${start})(${[...values, columnsFor, rollPoint, drawRolled].join(",")})`;
}
