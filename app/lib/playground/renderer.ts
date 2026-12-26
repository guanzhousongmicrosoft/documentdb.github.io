// Draws the field of documents on a canvas and moves the dots when an answer
// changes. It knows nothing about React; Field.tsx feeds it.
import { gridFor, gridPlace, rowsFor, type Dot, type RowBand } from "./field";
import { rollPoint } from "./roll";
import type { GroupRow } from "./run";

export const FIELD_MARGIN = 104;
export const INTRO_MS = 1700;
/** The drum holds still for a moment before it unrolls */
export const INTRO_HOLD = 0.2;
export const INTRO_SPIN = 1.25;
export const INTRO_SCALE = 0.8;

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
  private intro: number | null = null;
  private lens = { x: 0, y: 0, power: 0, target: 0 };
  private colours = { dot: "", lit: "", ring: "" };
  private last = 0;
  pitch = 0;
  bands: RowBand[] = [];
  labelWidth = 0;
  valueWidth = 0;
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

  /** `since` is when the inline script started the entrance, so the two join up */
  playIntro(since: number) {
    this.intro = since;
    this.schedule();
  }

  get introRunning() {
    return this.intro !== null;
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
    this.bands = layout?.bands ?? [];
    this.labelWidth = layout?.labelWidth ?? 0;
    this.valueWidth = layout?.valueWidth ?? 0;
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
        r: hidden ? 0 : Math.max(SMALLEST_RADIUS, place.r * (quiet ? 0.72 : 1)),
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

  point(position: { x: number; y: number } | null) {
    if (position) {
      if (this.lens.power < 0.02) Object.assign(this.lens, position);
      else {
        this.lens.x = position.x;
        this.lens.y = position.y;
      }
    }
    this.lens.target = position ? 1 : 0;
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
    const elapsed = Math.min(64, now - (this.last || now));
    this.last = now;
    g.clearRect(0, 0, width, height + FIELD_MARGIN * 2);
    if (this.intro !== null) {
      this.paintIntro(now);
      return;
    }

    this.lens.power += (this.lens.target - this.lens.power) * (this.still ? 1 : 1 - Math.exp(-elapsed / 60));
    if (Math.abs(this.lens.target - this.lens.power) < 0.01) this.lens.power = this.lens.target;
    const reach = Math.max(this.pitch * 3.4, 44);
    const power = this.still || this.view?.rows ? 0 : this.lens.power;
    let moving = this.lens.power !== this.lens.target;
    const lit: [number, number, number, number][] = [];

    for (const mark of this.marks.values()) {
      const state = this.at(mark, now);
      if (now < mark.start + mark.length) moving = true;
      else if (mark.gone) this.marks.delete(mark.id);
      if (state.r <= 0.05) continue;
      let { x, y, r } = state;
      if (power > 0) {
        // Like the Dock: the dots under the pointer grow and make room
        const dx = x - this.lens.x;
        const dy = y - this.lens.y;
        const distance = Math.hypot(dx, dy);
        if (distance < reach) {
          const near = (1 - distance / reach) ** 2 * power;
          r += near * Math.min(this.pitch * 0.42, r * 1.1 + 1.5);
          const push = near * (distance / reach) * this.pitch * 1.5;
          x += (dx / (distance || 1)) * push;
          y += (dy / (distance || 1)) * push;
        }
      }
      if (state.heat < 1) {
        g.globalAlpha = mix(1, 0.42, state.fade) * (1 - state.heat);
        g.fillStyle = this.colours.dot;
        g.beginPath();
        g.arc(x, y + FIELD_MARGIN, r, 0, Math.PI * 2);
        g.fill();
      }
      if (state.heat > 0) lit.push([x, y, r, state.heat]);
    }
    g.fillStyle = this.colours.lit;
    for (const [x, y, r, heat] of lit) {
      g.globalAlpha = heat;
      g.beginPath();
      g.arc(x, y + FIELD_MARGIN, r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    if (moving) this.schedule();
    else this.last = 0;
  };

  private paintIntro(now: number) {
    const progress = Math.min(1, (now - this.intro!) / INTRO_MS);
    if (progress >= 1 || !this.view) {
      this.intro = null;
      // The first answer lights up as soon as the field lies flat
      const view = this.view;
      if (view) {
        this.show({ ...view, lit: new Set(), quiet: () => false }, "none");
        this.show(view, "scan");
      }
      return;
    }
    const grid = gridFor(this.view.dots.length, this.width);
    drawRolled(
      this.context, this.view.dots.map((dot) => dot.size), grid.columns, this.width, this.height,
      FIELD_MARGIN, progress, this.colours.dot, rollPoint, INTRO_HOLD, INTRO_SPIN, INTRO_SCALE,
    );
    this.schedule();
  }
}

/**
 * One frame of the entrance. The inline script on the home page runs this very
 * function, so it must not refer to anything outside itself.
 */
export function drawRolled(
  g: CanvasRenderingContext2D, sizes: number[], columns: number, width: number, height: number,
  margin: number, progress: number, colour: string, roll: typeof rollPoint,
  hold: number, spin: number, scale: number,
) {
  const pitch = width / columns;
  const t = Math.max(0, (progress - hold) / (1 - hold));
  const flat = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const grow = Math.min(1, progress / (hold * 1.1));
  const turn = spin + (1 - Math.min(1, progress / hold)) * 0.5;
  const placed = sizes.map((size, index) => {
    const row = Math.floor(index / columns);
    const point = roll(((index % columns) + 0.5) * pitch - width / 2, (row + 0.5) * pitch - height / 2, width, flat, turn, scale);
    // The drum fills from the bottom up
    const filled = Math.max(0, Math.min(1, grow * 2.2 - (1 - row / (height / pitch)) * 1.2));
    return { x: point[0], y: point[1], r: Math.max(0.6, size * pitch * point[2]) * filled, facing: point[3], depth: point[4] };
  }).sort((a, b) => a.depth - b.depth);
  g.fillStyle = colour;
  for (const dot of placed) {
    if (dot.r < 0.05) continue;
    g.globalAlpha = dot.facing >= 0 ? 1 : 0.2 + 0.8 * Math.max(0, 1 + dot.facing * 1.6);
    const squeeze = flat + (1 - flat) * Math.max(0.25, Math.abs(dot.facing));
    g.beginPath();
    g.ellipse(width / 2 + dot.x, margin + height / 2 + dot.y, dot.r * squeeze, dot.r, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}
