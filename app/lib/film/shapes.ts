/**
 * What the documents of the film can build. A shape is a list of sheets: where each one stands, how it is turned, how
 * large and which color it is. The engine moves every sheet from its place in one shape to its place in the next.
 */
import { LAND, LAND_POINTS } from "./land";

export type Vec3 = [number, number, number];
type Quat = [number, number, number, number];

export type Sheet = {
  at: Vec3;
  turn: Quat;
  size: Vec3;
  color: Vec3;
  /** Light of its own, 0 to 1 */
  glow: number;
  /** Shows lines of text */
  print: number;
  /** When the travelling light passes, 0 to 1. Below 0 it never does. */
  beat: number;
  /** Turns around a vertical axis through this point, in radians a second. Above 1 it sways instead, for flat shapes. */
  axis: Vec3;
  spin: number;
};

export type Shape = {
  sheets: Sheet[];
  /** Angle around, angle above, distance */
  camera: Vec3;
  look: Vec3;
  /** Width and height that must stay in view */
  frame: [number, number];
  /** How fast the light travels, in rounds a second */
  pace: number;
};

export const SHEETS = 2400;

const TAU = Math.PI * 2;
const metal: Vec3 = [0.72, 0.75, 0.8];
const blue: Vec3 = [0.05, 0.34, 1];
const sky: Vec3 = [0.3, 0.68, 1];
const white: Vec3 = [1, 1, 1];

/** The same numbers on every visit, so that a shape always looks the same */
function numbers(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const length = (a: Vec3) => Math.hypot(...a);
const unit = (a: Vec3): Vec3 => times(a, 1 / (length(a) || 1));
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => add(times(a, 1 - t), times(b, t));

const about = (axis: Vec3, angle: number): Quat => [...times(unit(axis), Math.sin(angle / 2)), Math.cos(angle / 2)] as Quat;
const upright = (angle: number) => about([0, 1, 0], angle);

/** One turn after another */
const join = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + b[3] * a[0] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] + b[3] * a[1] + a[2] * b[0] - a[0] * b[2],
  a[3] * b[2] + b[3] * a[2] + a[0] * b[1] - a[1] * b[0],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

/** The turn that lays a sheet's width along x and its height along y */
function along(x: Vec3, y: Vec3): Quat {
  const a = unit(x);
  const c = unit(cross(a, y));
  const b = cross(c, a);
  const [m00, m10, m20, m01, m11, m21, m02, m12, m22] = [...a, ...b, ...c];
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s];
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}

function sheet(at: Vec3, size: Vec3, more: Partial<Sheet> = {}): Sheet {
  return { at, size, turn: [0, 0, 0, 1], color: metal, glow: 0, print: 0, beat: -1, axis: [0, 0, 0], spin: 0, ...more };
}

/** A sheet stretched to a rod between two points */
function rod(from: Vec3, to: Vec3, width: number, more: Partial<Sheet> = {}): Sheet {
  const way = minus(to, from);
  const side: Vec3 = Math.abs(unit(way)[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  return sheet(mix(from, to, 0.5), [length(way), width, width], { turn: along(way, side), ...more });
}

function curve(points: Vec3[], pieces: number, width: number, more: (t: number) => Partial<Sheet>): Sheet[] {
  const at = (t: number): Vec3 => {
    const [a, b, c] = points;
    return add(add(times(a, (1 - t) ** 2), times(b, 2 * t * (1 - t))), times(c, t * t));
  };
  return Array.from({ length: pieces }, (_, i) => rod(at((i + 0.12) / pieces), at((i + 0.88) / pieces), width, more((i + 0.5) / pieces)));
}

type Drums = { radius?: number; density?: number; gap?: number; lit?: number; color?: Vec3; spin?: number; drums?: number };

/** The database: drums of upright documents, like the logo. */
function database(center: Vec3, { radius = 2, density = 1, gap = 0.34, lit = 0.9, color = metal, spin = 0.12, drums = 3 }: Drums = {}): Sheet[] {
  const height = radius * 0.4;
  const sheets: Sheet[] = [];
  for (let drum = 0; drum < drums; drum++) {
    const y = ((drums - 1) / 2 - drum) * (height + gap * radius);
    const turn = spin * (drum % 2 ? -1 : 1);
    const axis = center;
    const rings = [[0.985, 0.2, 230], [0.745, 0.25, 170], [0.475, 0.25, 110], [0.2, 0.25, 50]];
    rings.forEach(([to, deep, count], ring) => {
      const n = Math.round(count * density);
      for (let i = 0; i < n; i++) {
        const angle = (i / n) * TAU;
        const r = (to - deep / 2) * radius;
        // Each ring stands a little lower than the one around it
        const h = height * (1 - ring * 0.085);
        sheets.push(sheet(
          add(center, [Math.cos(angle) * r, y - (height - h) / 2, Math.sin(angle) * r]),
          [deep * radius, h, 0.011 * radius],
          { turn: upright(-angle), color: times(color, 1 - ring * 0.12), axis, spin: turn, beat: i / n },
        ));
      }
    });
    // A band of light below each drum
    const band = Math.round(48 * density);
    for (let i = 0; i < band; i++) {
      const angle = (i / band) * TAU;
      const r = radius * 0.9;
      sheets.push(sheet(
        add(center, [Math.cos(angle) * r, y - height / 2 - 0.045 * radius, Math.sin(angle) * r]),
        [(TAU * r) / band, 0.02 * radius, 0.02 * radius],
        { turn: upright(-angle - Math.PI / 2), color: blue, glow: lit, axis, spin: turn },
      ));
    }
  }
  return sheets;
}

function swarm(): Sheet[] {
  const next = numbers(3);
  return Array.from({ length: SHEETS }, () => {
    const angle = next() * TAU;
    const r = 3 + next() ** 0.6 * 15;
    return sheet([Math.cos(angle) * r, (next() - 0.5) * 9, Math.sin(angle) * r], times([0.42, 0.56, 0.02], 0.5 + next() * 0.7), {
      turn: about([next() - 0.5, next() - 0.5, next() - 0.5], next() * TAU), spin: 0.1 + 0.1 * next(), print: 1,
    });
  });
}

/** A wall of cells, with documents in front of it */
function table(): Sheet[] {
  const sheets: Sheet[] = [];
  const [columns, rows, radius] = [46, 44, 11];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const angle = ((column + 0.5) / columns - 0.5) * 2.1;
      const picked = column % 9 === 4;
      sheets.push(sheet(
        [Math.sin(angle) * radius, (rows / 2 - row) * 0.235, radius - Math.cos(angle) * radius - 1.5],
        [0.45, 0.185, 0.03],
        { turn: upright(-angle), color: picked ? [0.12, 0.42, 1] : [0.42, 0.45, 0.52], glow: picked ? 0.14 : 0, beat: row / rows },
      ));
    }
  }
  const next = numbers(11);
  const page = (at: Vec3, angle: number, k: number) => {
    const turn = upright(angle);
    const place = (x: number, y: number, z: number): Vec3 =>
      add(at, [(x * Math.cos(angle) + z * Math.sin(angle)) * k, y * k, (-x * Math.sin(angle) + z * Math.cos(angle)) * k]);
    sheets.push(sheet(place(0, 0, 0), [2.6 * k, 3.4 * k, 0.05 * k], { turn, color: [0.1, 0.11, 0.14] }));
    [0, 1, 1, 1, 2, 2, 1, 1, 2, 2, 2, 1, 1, 0].forEach((indent, line) => {
      const y = 1.36 - line * 0.21;
      const start = -1.08 + indent * 0.2;
      const key = indent ? 0.3 + next() * 0.3 : 0.1;
      const bar = (from: number, size: number, color: Vec3, glow: number) =>
        sheets.push(sheet(place(from + size / 2, y, 0.05), [size * k, 0.085 * k, 0.03 * k], { turn, color, glow }));
      bar(start, key, white, 0.75);
      if (indent) bar(start + key + 0.12, 0.35 + next() * 0.75, line % 3 ? sky : [0.35, 0.95, 0.6], 0.8);
    });
  };
  page([-0.2, 0.15, 3.1], 0.16, 1);
  page([2.75, -0.55, 1.8], -0.12, 0.8);
  page([-3.1, 0.7, 1.4], 0.34, 0.8);
  return sheets;
}

/** An index: from the root to the entry in three steps */
function tree(): Sheet[] {
  const sheets: Sheet[] = [];
  const levels = [{ nodes: 1, keys: 44, y: 2.5 }, { nodes: 4, keys: 36, y: 0.95 }, { nodes: 16, keys: 24, y: -0.6 }, { nodes: 64, keys: 15, y: -2.2 }];
  const paths = [6, 25, 43, 58];
  const [spread, depth] = [1.9, 7];
  const place = (level: number, node: number, key = 0): Vec3 => {
    const angle = ((node + 0.5 + key) / levels[level].nodes - 0.5) * spread * (level ? 1 : 0.24);
    return [Math.sin(angle) * depth, levels[level].y, Math.cos(angle) * depth - depth];
  };
  levels.forEach(({ nodes, keys }, level) => {
    for (let node = 0; node < nodes; node++) {
      const path = paths.findIndex((leaf) => leaf >> (2 * (3 - level)) === node);
      const middle = level ? ((node + 0.5) / nodes - 0.5) * spread : 0;
      for (let key = 0; key < keys; key++) {
        const at = place(level, node, ((key + 0.5) / keys - 0.5) * (level === 0 ? 0.9 : level === 1 ? 0.42 : 0.74));
        const hit = path >= 0 && (level < 3 || Math.abs(key - 7) < 2);
        sheets.push(sheet(at, [0.34, level === 3 ? 0.62 : 0.46, 0.028], {
          turn: upright(middle + Math.PI / 2), color: hit ? blue : metal, glow: hit ? 0.22 : 0, beat: path < 0 ? -1 : (level * 0.09 + path * 0.25) % 1,
        }));
      }
      if (!level) continue;
      const parent = node >> 2;
      const from = place(level - 1, parent, level === 1 ? (node - 1.5) * 0.2 : ((node % 4) - 1.5) * (level === 2 ? 0.1 : 0.17));
      const to = place(level, node);
      const [a, b] = [add(from, [0, -0.28, 0]), add(to, [0, level === 3 ? 0.38 : 0.3, 0])];
      const knee = mix(a, b, 0.5);
      sheets.push(...curve([a, knee, b], level === 1 ? 10 : level === 2 ? 5 : 3, path >= 0 ? 0.034 : 0.016, (t) => ({
        color: path >= 0 ? blue : metal, glow: path >= 0 ? 0.5 : 0.1, beat: path < 0 ? -1 : ((level - 1 + t) * 0.09 + path * 0.25) % 1,
      })));
    }
  });
  return sheets;
}

/** Embeddings: what means the same lies close together */
function vectors(): Sheet[] {
  const next = numbers(29);
  const normal = () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(TAU * next());
  const groups: { at: Vec3; color: Vec3; wide: number }[] = [
    { at: [0.5, 0.1, 1.5], color: [0.1, 0.42, 1], wide: 0.75 },
    { at: [-2.7, 1.3, -0.4], color: [0.55, 0.32, 1], wide: 0.7 },
    { at: [2.9, 1.5, -0.8], color: [0.05, 0.75, 0.72], wide: 0.72 },
    { at: [-2.3, -1.6, 0.4], color: [1, 0.42, 0.25], wide: 0.66 },
    { at: [2.6, -1.7, 0.2], color: [1, 0.68, 0.16], wide: 0.7 },
    { at: [0.1, 2.3, -1.8], color: [0.95, 0.3, 0.6], wide: 0.62 },
    { at: [0.2, -2.2, -1.9], color: [0.35, 0.8, 0.35], wide: 0.62 },
  ];
  const question: Vec3 = groups[0].at;
  const points = Array.from({ length: SHEETS - 30 }, (_, i) => {
    const group = groups[i % groups.length];
    const loose = next() < 0.16 ? 2.6 : 1;
    const at = add(group.at, times([normal(), normal(), normal()], group.wide * loose));
    return { at, color: group.color, far: length(minus(at, question)) };
  }).sort((a, b) => a.far - b.far);
  // The nearest ones, as far as they do not hide one another
  const near: typeof points = [];
  for (const point of points) {
    if (near.length < 12 && point.far > 0.75 && near.every(({ at }) => Math.hypot(at[0] - point.at[0], at[1] - point.at[1]) > 0.42)) near.push(point);
  }
  const sheets = points.map((point) => {
    const hit = near.includes(point);
    const k = hit ? 0.3 : 0.085 + next() * 0.06;
    return sheet(point.at, [k * 0.78, k, 0.014], {
      turn: hit ? upright(0) : about([next() - 0.5, next() - 0.5, next() - 0.5], next() * TAU),
      color: hit ? white : point.color, glow: hit ? 0.55 : 0.42, print: hit ? 1 : 0, beat: hit ? -1 : Math.min(0.999, point.far / 7), spin: 0.07,
    });
  });
  for (const { at } of near) sheets.push(rod(question, at, 0.014, { color: sky, glow: 1, spin: 0.07 }));
  sheets.push(sheet(question, [0.36, 0.46, 0.03], { color: sky, glow: 1, spin: 0.07 }));
  return sheets;
}

function lock(open: boolean): Sheet[] {
  const sheets: Sheet[] = [];
  const [wide, high, deep, corner] = [3.3, 2.7, 1.15, 0.5];
  const middle = -0.95;
  // Around the body, upright like the documents in a drum
  const straight = [wide - 2 * corner, deep - 2 * corner];
  const round = (Math.PI / 2) * corner;
  const around = 2 * (straight[0] + straight[1]) + 4 * round;
  const walk = (s: number): { at: [number, number]; out: number } => {
    let left = s;
    for (let side = 0; side < 4; side++) {
      const run = straight[side % 2];
      const out = side * (Math.PI / 2);
      const [ox, oz] = [Math.sin(out), Math.cos(out)];
      const [tx, tz] = [Math.cos(out), -Math.sin(out)];
      const away = (side % 2 ? wide : deep) / 2;
      if (left <= run) return { at: [ox * away + tx * (left - run / 2), oz * away + tz * (left - run / 2)], out };
      left -= run;
      if (left <= round) {
        const angle = out + left / corner;
        const cx = ox * (away - corner) + tx * (run / 2);
        const cz = oz * (away - corner) + tz * (run / 2);
        return { at: [cx + Math.sin(angle) * corner, cz + Math.cos(angle) * corner], out: angle };
      }
      left -= round;
    }
    return { at: [0, 0], out: 0 };
  };
  const [columns, rows] = [216, 6];
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < columns; i++) {
      const { at: [x, z], out } = walk((i / columns) * around);
      const y = middle + high / 2 - ((row + 0.5) / rows) * high;
      sheets.push(sheet([x, y, z], [0.3, (high / rows) * 0.94, 0.02], {
        turn: upright(out - Math.PI / 2), beat: i / columns,
      }));
    }
  }
  for (let i = 0; i < 40; i++) {
    const angle = (i / 40) * TAU;
    const out: Vec3 = [Math.cos(angle), Math.sin(angle), 0];
    sheets.push(sheet(add([0, middle + 0.24, deep / 2 + 0.16], times(out, 0.16)), [0.3, 0.05, 0.03], { turn: along(out, cross([0, 0, 1], out)), color: blue, glow: 1 }));
  }
  sheets.push(sheet([0, middle - 0.24, deep / 2 + 0.16], [0.23, 0.78, 0.03], { color: blue, glow: 1 }));
  // The shackle turns around its right leg
  const [bow, tube, leg] = [1.02, 0.27, 1.6];
  const top = middle + high / 2;
  const angle = open ? 0.62 : 0;
  const lift = open ? 0.6 : 0;
  const total = Math.PI * bow + 2 * leg;
  const steps = 70;
  for (let i = 0; i < steps; i++) {
    const s = ((i + 0.5) / steps) * total;
    let center: Vec3;
    let way: Vec3;
    if (s < leg) [center, way] = [[-bow, s, 0], [0, 1, 0]];
    else if (s > total - leg) [center, way] = [[bow, total - s, 0], [0, -1, 0]];
    else {
      const a = Math.PI - (s - leg) / bow;
      [center, way] = [[Math.cos(a) * bow, leg + Math.sin(a) * bow, 0], [Math.sin(a), -Math.cos(a), 0]];
    }
    const side = cross(way, [0, 0, 1]);
    for (let j = 0; j < 15; j++) {
      const b = (j / 15) * TAU;
      const out = add(times(side, Math.cos(b)), [0, 0, Math.sin(b)]);
      const point = add(center, times(out, tube * 0.72));
      const turned: Vec3 = [(point[0] - bow) * Math.cos(angle) + bow + point[2] * Math.sin(angle), point[1] + top + lift - 0.75, point[2] * Math.cos(angle) - (point[0] - bow) * Math.sin(angle)];
      const rotate = (v: Vec3): Vec3 => [v[0] * Math.cos(angle) + v[2] * Math.sin(angle), v[1], v[2] * Math.cos(angle) - v[0] * Math.sin(angle)];
      sheets.push(sheet(turned, [0.17, 0.05, (total / steps) * 0.55], { turn: along(rotate(out), rotate(cross(way, out))), color: [0.85, 0.87, 0.9] }));
    }
  }
  return sheets;
}

/** The database on wide, calm ground */
function foundation(): Sheet[] {
  const sheets = database([0, 0.55, 0], { radius: 1.45, density: 0.72, gap: 0.3 });
  for (let ring = 0; ring < 9; ring++) {
    const r = 1.95 + ring * 0.62;
    const count = Math.min(Math.round((TAU * r) / 0.34), 112);
    for (let i = 0; i < count && sheets.length < SHEETS; i++) {
      const angle = (i / count) * TAU;
      sheets.push(sheet([Math.cos(angle) * r, -1.42 - ring * 0.085, Math.sin(angle) * r], [0.5, (TAU * r) / count * 0.9, 0.11], {
        turn: along([Math.cos(angle), 0, Math.sin(angle)], [-Math.sin(angle), 0, Math.cos(angle)]),
        color: mix([0.4, 0.42, 0.46], [0.1, 0.11, 0.14], ring / 9), beat: ring / 9, spin: 0.03 * (ring % 2 ? -1 : 1),
      }));
    }
  }
  return sheets;
}

/** The corrugated walls of a container are made of upright documents too */
function container(center: Vec3, color: Vec3, glow = 0): Sheet[] {
  const sheets: Sheet[] = [];
  const [l, h, d] = [4.6, 1.72, 1.8];
  const wall = (count: number, run: number, place: (s: number, out: number) => Vec3, angle: number) => {
    for (let i = 0; i < count; i++) {
      const out = Math.floor(i / 2) % 2 ? 0 : 0.05;
      const beat = i / count;
      sheets.push(sheet(add(center, place(((i + 0.5) / count - 0.5) * run, out)), [(run / count) * 0.96, h * 0.93, 0.035], { turn: upright(angle), color, glow, beat }));
    }
  };
  wall(64, l * 0.965, (s, out) => [s, 0, d / 2 - out], 0);
  wall(64, l * 0.965, (s, out) => [s, 0, -d / 2 + out], 0);
  wall(24, d * 0.93, (s, out) => [l / 2 - out, 0, s], Math.PI / 2);
  wall(24, d * 0.93, (s, out) => [-l / 2 + out, 0, s], Math.PI / 2);
  for (let i = 0; i < 64; i++) {
    sheets.push(sheet(add(center, [((i + 0.5) / 64 - 0.5) * l * 0.965, h / 2 - (Math.floor(i / 2) % 2 ? 0 : 0.04), 0]), [(l / 64) * 0.94, d * 0.95, 0.03], { turn: about([1, 0, 0], Math.PI / 2), color }));
  }
  const frame = { color: mix(color, white, 0.12), glow };
  for (const y of [-1, 1]) {
    for (const z of [-1, 1]) sheets.push(rod(add(center, [-l / 2, (y * h) / 2, (z * d) / 2]), add(center, [l / 2, (y * h) / 2, (z * d) / 2]), 0.1, frame));
    for (const x of [-1, 1]) sheets.push(rod(add(center, [(x * l) / 2, (y * h) / 2, -d / 2]), add(center, [(x * l) / 2, (y * h) / 2, d / 2]), 0.1, frame));
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) sheets.push(rod(add(center, [(x * l) / 2, -h / 2, (z * d) / 2]), add(center, [(x * l) / 2, h / 2, (z * d) / 2]), 0.1, frame));
  }
  return sheets;
}

function containers(): Sheet[] {
  const [y, z] = [1.8, 1.95];
  const plain: Vec3 = [0.5, 0.53, 0.59];
  return [
    ...container([0.35, y / 2 + 0.85, 0.35], [0.04, 0.3, 0.95], 0.05),
    ...container([0, -y / 2, z / 2], plain),
    ...container([-0.2, -y / 2, -z / 2], [0.36, 0.39, 0.45]),
    ...container([-0.3, y / 2, -z / 2], [0.62, 0.65, 0.7]),
    ...container([5.1, -y / 2, z / 2 - 0.4], [0.3, 0.33, 0.39]),
    ...container([-5.2, -y / 2, z / 2 - 0.9], [0.3, 0.33, 0.39]),
  ];
}

/** Three instances: one takes the writes, two hold copies */
function cluster(primary: 0 | 1, down = false): Sheet[] {
  const places: Vec3[] = [[0, 0.5, 1.5], [-3.1, 0, -1.2], [3.1, 0, -1.2]];
  const sheets: Sheet[] = [];
  places.forEach((place, i) => {
    const lost = down && i === 0;
    const at = lost ? add(place, [0, -0.85, 0]) : i === primary && down ? add(place, [0, 0.45, 0]) : place;
    sheets.push(...database(at, {
      radius: 1.22, density: 0.36, gap: lost ? 0.03 : 0.28, lit: lost ? 0 : i === primary ? 1 : 0.4,
      color: lost ? [0.13, 0.13, 0.15] : i === primary ? [0.2, 0.46, 1] : metal, spin: lost ? 0 : 0.2,
    }));
  });
  const ways = down ? [[1, 2]] : [[0, 1], [0, 2]];
  for (const [from, to] of ways) {
    const [a, b] = [add(places[from], [0, 1.5, 0]), add(places[to], [0, 1.5, 0])];
    for (const lane of [0, 1, 2]) {
      const knee = add(mix(a, b, 0.5), [0, 2 + lane * 0.42, down ? -1 : 0]);
      sheets.push(...curve([a, knee, b], 36, 0.035, (t) => ({ color: sky, glow: 0.28, beat: (t + lane * 0.33) % 1 })));
    }
  }
  return sheets;
}

const onGlobe = (longitude: number, latitude: number, r: number): Vec3 => {
  const [a, b] = [(longitude * Math.PI) / 180, (latitude * Math.PI) / 180];
  return [Math.cos(b) * Math.sin(a) * r, Math.sin(b) * r, Math.cos(b) * Math.cos(a) * r];
};

/** The world, with a cluster in three clouds and one on the premises */
function globe(): Sheet[] {
  const sheets: Sheet[] = [];
  const radius = 2.7;
  const spin = 0.09;
  const land = atob(LAND);
  const golden = Math.PI * (3 - Math.sqrt(5));
  let sea = 0;
  for (let i = 0; i < LAND_POINTS; i++) {
    const isLand = (land.charCodeAt(i >> 3) >> (i & 7)) & 1;
    if (!isLand && (i % 7 || sea++ > 460)) continue;
    const y = 1 - (2 * (i + 0.5)) / LAND_POINTS;
    const r = Math.sqrt(1 - y * y);
    const out: Vec3 = [Math.sin(i * golden) * r, y, Math.cos(i * golden) * r];
    const east = unit(cross([0, 1, 0], out));
    sheets.push(sheet(times(out, radius), isLand ? [0.085, 0.085, 0.05] : [0.03, 0.03, 0.01], {
      turn: along(east, cross(out, east)), color: isLand ? [0.62, 0.7, 0.85] : [0.25, 0.3, 0.4], glow: isLand ? 0.12 : 0.05, spin,
    }));
  }
  const places = [onGlobe(-98, 40, 1), onGlobe(8, 49, 1), onGlobe(103, 14, 1), onGlobe(-47, -18, 1)];
  for (const out of places) {
    const east = unit(cross([0, 1, 0], out));
    const north = cross(out, east);
    for (let level = 0; level < 3; level++) {
      for (let i = 0; i < 22; i++) {
        const angle = (i / 22) * TAU;
        const way = add(times(east, Math.cos(angle)), times(north, Math.sin(angle)));
        sheets.push(sheet(add(times(out, radius + 0.1 + level * 0.13), times(way, 0.12)), [0.13, 0.1, 0.012], { turn: along(way, out), color: blue, glow: 0.85, spin }));
      }
    }
  }
  [[0, 1], [1, 2], [0, 3], [1, 3]].forEach(([from, to], n) => {
    const [a, b] = [times(places[from], radius + 0.2), times(places[to], radius + 0.2)];
    const knee = times(unit(mix(a, b, 0.5)), radius * (1.25 + 0.38 * length(minus(places[from], places[to]))));
    sheets.push(...curve([a, knee, b], 64, 0.026, (t) => ({ color: sky, glow: 0.4, beat: (t + n * 0.25) % 1, spin })));
  });
  return sheets;
}

/** Load over time: a field of bars, with the light of a wave going through it */
function field(): Sheet[] {
  const sheets: Sheet[] = [];
  const [columns, rows] = [64, 37];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = (column / (columns - 1) - 0.5) * 2;
      const z = (row / (rows - 1) - 0.5) * 2;
      const wave = 0.5 + 0.5 * Math.sin(x * 5.2 + z * 1.7) * Math.cos(z * 3.4 - x * 1.3);
      const peak = Math.exp(-(((x - 0.28) ** 2) * 9 + ((z - 0.1) ** 2) * 7));
      const high = 0.12 + wave * 0.75 + peak * 2.4;
      sheets.push(sheet([x * 6.4, high / 2 - 1.5, z * 3.9], [0.15, high, 0.09], {
        color: mix([0.4, 0.45, 0.55], [0.08, 0.4, 1], Math.min(1, high / 2.1)), glow: Math.max(0, high - 0.9) * 0.28, beat: (x + 1) / 2.02,
      }));
    }
  }
  return sheets;
}

/** One document for each star would take a few more */
function star(): Sheet[] {
  const corners = Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 1.28 : 2.95;
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  });
  const sheets: Sheet[] = [];
  const steps = 12;
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % 10];
    for (let ring = 0; ring < 10; ring++) {
      const k = 1 - ring * 0.1;
      const count = Math.max(2, Math.round(steps * k));
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count;
        const [x, y] = [(ax + (bx - ax) * t) * k, (ay + (by - ay) * t) * k];
        const edge: Vec3 = unit([bx - ax, by - ay, 0]);
        for (const side of [-1, 1]) {
          const puff = 0.12 + 0.62 * (1 - k ** 1.6);
          sheets.push(sheet([x, y, side * puff], [(2.0 * k) / count * 0.9, 0.24, 0.05], {
            turn: along(edge, unit(add(cross([0, 0, 1], edge), [0, 0, side * 0.5]))), color: mix([1, 0.62, 0.1], [1, 0.8, 0.36], ring / 10), glow: 0.1, beat: ring / 10, spin: 1.5,
          }));
        }
      }
    }
  });
  const next = numbers(8);
  while (sheets.length < SHEETS) {
    const angle = next() * TAU;
    const r = 4 + next() * 7;
    const k = 0.03 + next() * 0.07;
    sheets.push(sheet([Math.cos(angle) * r, (next() - 0.5) * 9, Math.sin(angle) * r - 2], [k, k, 0.01], { turn: about([next(), next(), next()], next() * TAU), color: white, glow: 0.5, beat: next(), spin: 0.03 }));
  }
  return sheets;
}

/** Documents on their way around a sentence */
function orbit(): Sheet[] {
  const next = numbers(17);
  return Array.from({ length: SHEETS }, () => {
    const angle = next() * TAU;
    const lane = Math.floor(next() * 5);
    const r = 6 + lane * 0.62 + (next() - 0.5) * 0.34;
    const k = 0.16 + next() * 0.16;
    return sheet([Math.cos(angle) * r, (next() - 0.5) * 0.35 * (1 + lane * 0.4), Math.sin(angle) * r], [k * 0.78, k, 0.012], {
      turn: join(upright(-angle + (next() - 0.5) * 0.7), about([1, 0, 0], (next() - 0.5) * 1.4)), color: next() < 0.14 ? blue : metal, glow: next() < 0.1 ? 0.5 : 0.04, print: 1,
      spin: 0.2 - lane * 0.026, beat: (angle / TAU + lane * 0.2) % 1,
    });
  });
}

/** A whole cluster in a box on your desk */
function local(): Sheet[] {
  const sheets = [[-1.25, -0.42, 0.7], [1.25, -0.42, 0.7], [0, -0.42, -1.15]].flatMap((at, i) =>
    database(at as Vec3, { radius: 0.92, density: 0.34, gap: 0.28, lit: i ? 0.4 : 1, color: i ? metal : [0.2, 0.46, 1], spin: 0.25 }));
  const cube = (half: Vec3, width: number, more: Partial<Sheet>) => {
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        const [x, y, z] = half;
        const edges: [Vec3, Vec3][] = [[[-x, a * y, b * z], [x, a * y, b * z]], [[a * x, -y, b * z], [a * x, y, b * z]], [[a * x, b * y, -z], [a * x, b * y, z]]];
        edges.forEach(([from, to], n) => {
          for (let i = 0; i < 14; i++) sheets.push(rod(mix(from, to, (i + 0.08) / 14), mix(from, to, (i + 0.92) / 14), width, { ...more, beat: (i / 14 + n / 3) % 1 }));
        });
      }
    }
  };
  cube([2.7, 1.85, 2.5], 0.05, { color: sky, glow: 0.35 });
  cube([2.95, 2.1, 2.75], 0.02, { color: metal, glow: 0.05 });
  return sheets;
}

/** 1.0, in documents */
function version(): Sheet[] {
  const sheets: Sheet[] = [];
  const deep = 0.62;
  const layers = 3;
  for (let layer = 0; layer < layers; layer++) {
    const z = ((layer + 0.5) / layers - 0.5) * deep * 1.7;
    const thick = (deep * 1.7) / layers * 0.92;
    const color = mix(metal, [0.2, 0.46, 1], layer === layers - 1 ? 0 : 0.35);
    for (let i = 0; i < 150; i++) {
      const y = ((i + 0.5) / 150 - 0.5) * 4.6;
      sheets.push(sheet([-3.05, y, z], [0.86, thick, 0.022], { turn: about([1, 0, 0], Math.PI / 2), color, beat: i / 150 }));
    }
    // The flag of the 1 comes down from its top
    for (let i = 0; i < 44; i++) {
      const t = i / 44;
      sheets.push(sheet([-3.46 - t * 0.95, 1.92 - t * 0.62, z], [0.76 - t * 0.12, thick, 0.022], { turn: join(about([0, 0, 1], Math.PI / 2 + 0.12), about([1, 0, 0], Math.PI / 2)), color, beat: 0.99 - t * 0.2 }));
    }
    for (let i = 0; i < 40; i++) {
      const angle = (i / 40) * TAU;
      const out: Vec3 = [Math.cos(angle), Math.sin(angle), 0];
      sheets.push(sheet(add([-1.45, -1.83, z], times(out, 0.27)), [0.4, thick, 0.03], { turn: along(out, [0, 0, 1]), color: blue, glow: 0.7 }));
    }
    for (let i = 0; i < 260; i++) {
      const angle = (i / 260) * TAU;
      const at: Vec3 = [Math.cos(angle) * 1.28, Math.sin(angle) * 1.87, 0];
      const out = unit([Math.cos(angle) / 1.28, Math.sin(angle) / 1.87, 0]);
      sheets.push(sheet(add(at, [1.55, 0, z]), [0.86, thick, 0.022], { turn: along(out, [0, 0, 1]), color, beat: i / 260 }));
    }
  }
  return sheets;
}

const shape = (sheets: Sheet[], camera: Vec3, frame: [number, number], look: Vec3 = [0, 0, 0], pace = 0.2): Shape => ({ sheets, camera, look, frame, pace });

export const builders = {
  swarm: () => shape(swarm(), [0.6, 0.5, 17], [9, 9]),
  database: () => shape(database([0, 0, 0]), [0.3, 0.42, 13], [5, 5.6], [0, -0.05, 0], 0.1),
  orbit: () => shape(orbit(), [0.2, 0.46, 20], [14.5, 8.6], [0, 0.1, 0], 0.08),
  opened: () => shape(database([0, 0, 0], { gap: 0.95, spin: 0.3 }), [-0.5, 0.2, 15], [5.2, 8.4], [0, 0, 0], 0.16),
  table: () => shape(table(), [-0.24, 0.05, 12.5], [8.6, 6.4], [0, 0.05, 1], 0.3),
  tree: () => shape(tree(), [0.3, 0.14, 13], [12.4, 6.4], [0, 0, -1.4], 0.22),
  vectors: () => shape(vectors(), [0.2, 0.14, 13], [7.6, 7], [0, 0, 0], 0.28),
  unlocked: () => shape(lock(true), [-0.5, 0.12, 14], [5, 7], [0.2, 0.3, 0], 0.1),
  lock: () => shape(lock(false), [0.32, 0.14, 13], [4.6, 6.4], [0, 0.2, 0], 0.25),
  foundation: () => shape(foundation(), [0.5, 0.34, 15], [9, 6], [0, -0.4, 0], 0.22),
  containers: () => shape(containers(), [-0.62, 0.3, 16], [11.5, 6.6], [0, 0.35, 0], 0.18),
  cluster: () => shape(cluster(0), [0.2, 0.42, 16], [10, 7], [0, 0.55, 0], 0.4),
  local: () => shape(local(), [-0.5, 0.32, 15], [9.4, 7.4], [0, -0.1, 0], 0.3),
  globe: () => shape(globe(), [-0.35, 0.3, 14], [7, 7.2], [0, 0, 0], 0.3),
  failover: () => shape(cluster(1, true), [-0.32, 0.36, 16], [11, 8], [0, 0.8, 0], 0.5),
  field: () => shape(field(), [0.42, 0.38, 14], [10, 6], [0, -0.5, 0], 0.22),
  version: () => shape(version(), [-0.3, 0.1, 14], [10, 6.4], [-0.75, 0, 0], 0.16),
  star: () => shape(star(), [0, 0.06, 13], [6.4, 6.4], [0, 0, 0], 0.35),
} satisfies Record<string, () => Shape>;

export type ShapeName = keyof typeof builders;
export const shapeNames = Object.keys(builders) as ShapeName[];
