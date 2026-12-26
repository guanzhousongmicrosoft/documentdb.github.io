// Starts the opening from a script in the HTML itself, so the drum is on screen
// before the JavaScript bundles arrive. Field.tsx takes over from it.
import { columnsFor, LARGEST, SIZE_DIGITS } from "./field";
import { drawRolled, FIELD_MARGIN, INTRO, QUIET, type Intro } from "./renderer";
import { rollPoint } from "./roll";

export const FIELD_CANVAS_ID = "field-of-documents";

declare global {
  interface Window {
    fieldIntro?: Intro;
    /** The last button pressed before React arrived. HomePlayground presses it again. */
    earlyPress?: HTMLButtonElement;
  }
}

/**
 * Starts the clock of the opening, once per visit. People who have seen it, or
 * who ask for less motion, get the finished answer at once, and a click, a key
 * or a scroll ends it early. The inline script runs this too, so it must not
 * refer to anything outside itself.
 */
export function openField(length: number): Intro {
  if (window.fieldIntro) return window.fieldIntro;
  const intro = { start: performance.now(), length };
  let isDone = matchMedia("(prefers-reduced-motion: reduce)").matches;
  try {
    isDone = isDone || sessionStorage.getItem("field-opened") !== null;
    sessionStorage.setItem("field-opened", "yes");
  } catch {
    // Storage is blocked, so every visit counts as the first
  }
  if (isDone) intro.start = -Infinity;
  const hurry = () => {
    const now = performance.now();
    const progress = (now - intro.start) / intro.length;
    if (progress >= 1) return;
    intro.length = 160 / (1 - progress);
    intro.start = now - progress * intro.length;
  };
  for (const type of ["pointerdown", "keydown", "wheel", "touchstart"]) {
    addEventListener(type, hurry, { once: true, passive: true });
  }
  window.fieldIntro = intro;
  return intro;
}

function start(
  id: string, packed: string, matched: number[], digits: string, largest: number, margin: number, quiet: number,
  timing: typeof INTRO, open: typeof openField, columnsFor: (width: number) => number,
  roll: typeof rollPoint, draw: typeof drawRolled,
) {
  const canvas = document.getElementById(id) as HTMLCanvasElement | null;
  const g = canvas?.getContext("2d");
  if (!canvas || !g) return;
  document.addEventListener("click", (event) => {
    const button = (event.target as Element).closest("button");
    if (button && !canvas.dataset.live) window.earlyPress = button;
  });
  const width = canvas.clientWidth;
  const columns = columnsFor(width);
  const height = Math.ceil(packed.length / columns) * (width / columns);
  const ratio = Math.min(devicePixelRatio || 1, 2.5);
  const style = getComputedStyle(canvas);
  const field = {
    sizes: Array.from(packed, (digit) => (digits.indexOf(digit) / 61) * largest),
    lit: new Set(matched),
    columns, width, height, margin, quiet,
    dot: style.getPropertyValue("--dot").trim(),
    accent: style.getPropertyValue("--accent").trim(),
  };
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round((height + margin * 2) * ratio);
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  const intro = open(timing.length);
  const frame = (now: number) => {
    // React sets this attribute when the live field takes over
    if (canvas.dataset.live) return;
    const progress = Math.min(1, Math.max(0, (now - intro.start) / intro.length));
    g.clearRect(0, 0, width, height + margin * 2);
    draw(g, field, progress, roll, timing);
    if (progress < 1) requestAnimationFrame(frame);
  };
  frame(performance.now());
}

/** `sizes` is the packed string of packSizes, `matched` the positions of the documents in the first answer */
export function bootScript(sizes: string, matched: number[]) {
  const values = [FIELD_CANVAS_ID, sizes, matched, SIZE_DIGITS, LARGEST, FIELD_MARGIN, QUIET, INTRO]
    .map((value) => JSON.stringify(value));
  return `(${start})(${[...values, openField, columnsFor, rollPoint, drawRolled].join(",")})`;
}
