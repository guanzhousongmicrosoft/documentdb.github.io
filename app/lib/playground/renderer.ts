// Draws the field of documents on a canvas and moves the dots when an answer
// changes. It knows nothing about React; Field.tsx feeds it.
import { gridFor, gridPlace, rowsFor, type Dot, type RowLayout } from "./field";
import { rollPoint } from "./roll";
import type { GroupRow } from "./run";

export const FIELD_MARGIN = 104;
/** How strong a dot outside the answer is. Its size stays, because the size is data. */
export const QUIET = 0.42;

/** When the opening started and how long it lasts, in milliseconds */
export type Intro = { start: number; length: number };
/** The parts of the opening, as shares of its length */
export const INTRO = {
  length: 1000,
  /** The drum stands still for a moment before it unrolls */
  hold: 0.15,
  /** The first answer starts to light up here, and crosses the field in `sweep` */
  answer: 0.66,
  sweep: 0.18,
  /** How far the drum turns, and its size next to the field */
  spin: 1.25,
  scale: 0.8,
};

type State = { x: number; y: number; r: number; heat: number; fade: number };
type Mark = { id: string; from: State; to: State; start: number; length: number; pop: boolean; gone: boolean };

export type View = {
  dots: Dot[];
  /** Dots in the answer */
  lit: Set<string>;
  /** Dots that did not match, drawn quieter */
  quiet: (id: string) => boolean;
  rows: GroupRow[] | null;
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const overshoot = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const SMALLEST_RADIUS = 0.6;

export class FieldRenderer {
  private context: CanvasRenderingContext2D;
  private marks = new Map<string, Mark>();
  private order: string[] = [];
  private view: View | null = null;
  private width = 0;
  private height = 0;
  private frame = 0;
  private intro: Intro | null = null;
  private pointed: string | null = null;
  private colours = { dot: "", lit: "", ring: "" };
  pitch = 0;
  layout: RowLayout | null = null;
  still = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.context = canvas.getContext("2d")!;
    this.readColours();
  }

  readColours() {
    const style = getComputedStyle(this.canvas);
    const read = (name: string) => style.getPropertyValue(name).trim();
    this.colours = { dot: read("--dot"), lit: read("--accent"), ring: read("--ink") };
  }

  destroy() {
    cancelAnimationFrame(this.frame);
  }

  /** The inline script may have started the opening already. Both read the same clock. */
  playIntro(intro: Intro) {
    this.intro = intro;
    this.schedule();
  }

  resize(width: number, count: number) {
    if (width === this.width && this.pitch) return;
    this.width = width;
    const grid = gridFor(count, width);
    this.height = grid.height;
    const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round((grid.height + FIELD_MARGIN * 2) * ratio);
    this.canvas.style.height = `${grid.height + FIELD_MARGIN * 2}px`;
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (this.view) this.show(this.view, "none");
  }

  show(view: View, motion: "scan" | "none") {
    const now = performance.now();
    const animated = motion === "scan" && !this.still;
    const previous = this.view;
    this.view = view;
    const grid = gridFor(view.dots.length, this.width);
    this.pitch = grid.pitch;
    const sizes = new Map(view.dots.map((dot) => [dot.id, dot.size]));
    const layout = view.rows ? rowsFor(view.rows, sizes, this.width, this.height) : null;
    this.layout = layout;
    this.pointed = null;
    const regroup = Boolean(previous?.rows) !== Boolean(view.rows) || Boolean(view.rows && previous?.rows);

    const next = new Map<string, Mark>();
    view.dots.forEach((dot, index) => {
      const place = layout?.places.get(dot.id) ?? gridPlace(index, grid, dot.size);
      const lit = view.lit.has(dot.id);
      const quiet = !lit && view.quiet(dot.id);
      const hidden = layout !== null && !layout.places.has(dot.id);
      const to: State = {
        x: place.x,
        y: place.y,
        r: hidden ? 0 : Math.max(SMALLEST_RADIUS, place.r),
        heat: lit ? 1 : 0,
        fade: quiet ? 1 : 0,
      };
      // Before the sample arrives the dots have placeholder ids in the same order
      const known = this.marks.get(dot.id) ?? this.marks.get(`#${index}`);
      if (!known || !animated) {
        const arriving = animated && !known;
        next.set(dot.id, {
          id: dot.id, from: arriving ? { ...to, r: 0 } : to, to, start: now, length: arriving ? 520 : 0,
          pop: arriving, gone: false,
        });
        return;
      }
      const from = this.at(known, now);
      const moved = Math.abs(from.x - to.x) + Math.abs(from.y - to.y) > 0.5;
      // A query without an index reads the collection from one end to the other
      const wave = (place.x / this.width) * 420 + ((index * 7919) % 97) * 0.9;
      next.set(dot.id, {
        id: dot.id, from, to,
        start: now + (moved && regroup ? (index % 48) * 5 : wave),
        length: moved ? 720 : 300,
        pop: !moved && to.heat > from.heat,
        gone: false,
      });
    });
    if (animated) {
      for (const [id, mark] of this.marks) {
        if (next.has(id) || id.startsWith("#") || mark.gone) continue;
        const from = this.at(mark, now);
        next.set(id, { id, from, to: { ...from, r: 0 }, start: now, length: 260, pop: false, gone: true });
      }
    }
    this.marks = next;
    this.order = view.dots.map((dot) => dot.id);
    this.schedule();
  }

  private at(mark: Mark, now: number): State {
    const t = mark.length === 0 ? 1 : Math.min(1, Math.max(0, (now - mark.start) / mark.length));
    if (t === 0) return mark.from;
    if (t === 1) return mark.to;
    const eased = ease(t);
    return {
      x: mix(mark.from.x, mark.to.x, eased),
      y: mix(mark.from.y, mark.to.y, eased),
      r: Math.max(0, mix(mark.from.r, mark.to.r, mark.pop ? overshoot(t) : eased)),
      heat: mix(mark.from.heat, mark.to.heat, Math.min(1, t * 1.8)),
      fade: mix(mark.from.fade, mark.to.fade, t),
    };
  }

  /** The dot nearest to a point, in the coordinates of the field */
  nearest(x: number, y: number) {
    const reach = Math.max(this.pitch * 0.95, 12);
    let best: { id: string; x: number; y: number; r: number } | null = null;
    let closest = reach;
    for (const id of this.order) {
      const mark = this.marks.get(id)!;
      if (mark.to.r === 0) continue;
      const distance = Math.hypot(mark.to.x - x, mark.to.y - y) - mark.to.r * 0.5;
      if (distance < closest) {
        closest = distance;
        best = { id, x: mark.to.x, y: mark.to.y, r: mark.to.r };
      }
    }
    return best;
  }

  /** Puts a ring around one dot, like the focus ring of a control */
  point(id: string | null) {
    if (id === this.pointed) return;
    this.pointed = id;
    this.schedule();
  }

  private schedule() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(this.paint);
  }

  private paint = (now: number) => {
    this.frame = 0;
    const { context: g, width, height } = this;
    if (!width) return;
    g.clearRect(0, 0, width, height + FIELD_MARGIN * 2);
    if (this.intro && this.view) {
      const progress = Math.min(1, (now - this.intro.start) / this.intro.length);
      if (progress < 1) {
        const { dots, lit } = this.view;
        drawRolled(g, {
          sizes: dots.map((dot) => dot.size),
          lit: new Set(dots.flatMap((dot, index) => (lit.has(dot.id) ? [index] : []))),
          columns: gridFor(dots.length, width).columns,
          width, height, margin: FIELD_MARGIN, dot: this.colours.dot, accent: this.colours.lit, quiet: QUIET,
        }, progress, rollPoint, INTRO);
        this.schedule();
        return;
      }
      this.intro = null;
    }

    let moving = false;
    const lit: [number, number, number, number][] = [];
    for (const mark of this.marks.values()) {
      const state = this.at(mark, now);
      if (now < mark.start + mark.length) moving = true;
      else if (mark.gone) this.marks.delete(mark.id);
      if (state.r <= 0.05) continue;
      if (state.heat < 1) {
        g.globalAlpha = mix(1, QUIET, state.fade) * (1 - state.heat);
        g.fillStyle = this.colours.dot;
        g.beginPath();
        g.arc(state.x, state.y + FIELD_MARGIN, state.r, 0, Math.PI * 2);
        g.fill();
      }
      if (state.heat > 0) lit.push([state.x, state.y, state.r, state.heat]);
    }
    g.fillStyle = this.colours.lit;
    for (const [x, y, r, heat] of lit) {
      g.globalAlpha = heat;
      g.beginPath();
      g.arc(x, y + FIELD_MARGIN, r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    const pointed = this.pointed === null ? undefined : this.marks.get(this.pointed);
    if (pointed) {
      const { x, y, r } = this.at(pointed, now);
      g.strokeStyle = this.colours.ring;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y + FIELD_MARGIN, Math.max(r, 1.5) + 4, 0, Math.PI * 2);
      g.stroke();
    }
    if (moving) this.schedule();
  };
}

type RolledField = {
  sizes: number[];
  /** Positions of the documents in the first answer */
  lit: Set<number>;
  columns: number;
  width: number;
  height: number;
  margin: number;
  dot: string;
  accent: string;
  quiet: number;
};

/**
 * One frame of the opening: the drum unrolls into the field, and the first
 * answer lights up from left to right while the field settles. The inline script
 * on the home page runs this very function, so it must not refer to anything
 * outside itself.
 */
export function drawRolled(
  g: CanvasRenderingContext2D, field: RolledField, progress: number, roll: typeof rollPoint, timing: typeof INTRO,
) {
  const { sizes, lit, columns, width, height, margin } = field;
  const pitch = width / columns;
  const t = Math.max(0, (progress - timing.hold) / (1 - timing.hold));
  const flat = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const dots = sizes.map((size, index) => {
    const column = (index % columns) + 0.5;
    const row = Math.floor(index / columns) + 0.5;
    const point = roll(column * pitch - width / 2, row * pitch - height / 2, width, flat, timing.spin, timing.scale);
    const facing = point[3];
    const answered = (progress - timing.answer - (column / columns) * timing.sweep) / (1 - timing.answer - timing.sweep);
    return {
      x: width / 2 + point[0],
      y: margin + height / 2 + point[1],
      r: Math.max(0.6, size * pitch * point[2]),
      squeeze: flat + (1 - flat) * Math.max(0.25, Math.abs(facing)),
      depth: point[4],
      // The far side of the drum shows through the gaps
      strength: facing >= 0 ? 1 : 0.2 + 0.8 * Math.max(0, 1 + facing * 1.6),
      isLit: lit.has(index),
      heat: Math.max(0, Math.min(1, answered)),
    };
  }).sort((a, b) => a.depth - b.depth);
  const paint = (dot: (typeof dots)[number], alpha: number) => {
    g.globalAlpha = dot.strength * alpha;
    g.beginPath();
    g.ellipse(dot.x, dot.y, dot.r * dot.squeeze, dot.r, 0, 0, Math.PI * 2);
    g.fill();
  };
  g.fillStyle = field.dot;
  for (const dot of dots) paint(dot, dot.isLit ? 1 - dot.heat : 1 - dot.heat * (1 - field.quiet));
  g.fillStyle = field.accent;
  for (const dot of dots) if (dot.isLit && dot.heat > 0) paint(dot, dot.heat);
  g.globalAlpha = 1;
}
