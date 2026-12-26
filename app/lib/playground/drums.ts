// Draws the scroll story on the home page. The field of documents rolls up into
// a drum, the other layers land on it, and the stack closes into the logo.
//
// `step` runs from 0 to 5: 0 is the flat field, 1 to 4 add PostgreSQL, the
// extension, the gateway and the app, and 5 is the closed stack.
import type { Token, TokenKind } from "./print";

export type Layer = {
  id: string;
  /** What is written around the wall, line by line. The bottom drum carries the documents instead. */
  wall: Token[][];
};

export type Scene = {
  width: number;
  height: number;
  /** Diameter of the drums */
  size: number;
  /** Middle of the stack while it stands beside its labels */
  x: number;
  /** Middle of the closed stack, which has no labels */
  closedX: number;
  showText: boolean;
};

export type Palette = Record<"paper" | "band" | "ink" | "dot" | "accent" | TokenKind, string>;

const COLUMNS = 72;
const TILT = 0.36;
const LEAN = Math.sin(TILT);
const UPRIGHT = Math.cos(TILT);
const WALL = 0.2;
const GAP = 0.13;
const LOGO_WALL = 0.222;
const LOGO_BAND = 0.108;
const LOGO_SCALE = 0.64;

// Half of the logo's top left brace, in drum diameters from the middle:
// its end, the round bend, and the notch. The other half mirrors it diagonally.
const BRACE = { end: [-0.165, -0.89], bend: [-0.28, -1.005], notch: [-0.57, -0.715], corner: [-0.713, -0.713] };

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
const land = (t: number) => 1 - (1 - clamp(t)) ** 3;

/** The scene that fits a canvas, leaving room for the labels beside the stack */
export function sceneFor(width: number, height: number, free: { left: number; right: number }, labels: number): Scene {
  const room = free.right - free.left;
  const size = Math.min(400, (height - 72) / 1.93, room - labels);
  return {
    width, height, size,
    x: free.left + Math.max(0, room - size - labels) / 2 + size / 2,
    closedX: (free.left + free.right) / 2,
    showText: size >= 260,
  };
}

export type Placement = { y: number; opacity: number };

/**
 * Draws one frame and returns where the label of each layer belongs.
 * `query` runs from 0 to 1 while a question travels down the stack.
 */
export function drawStack(
  g: CanvasRenderingContext2D, scene: Scene, palette: Palette, font: string,
  layers: Layer[], sizes: number[], matched: Set<number>, step: number, query: number,
): Placement[] {
  const { width, height, x: homeX } = scene;
  g.clearRect(0, 0, width, height);
  const closing = smooth(step - 4);
  const size = scene.size * mix(1, LOGO_SCALE, closing);
  const radius = size / 2;
  const cap = radius * LEAN;
  const pitch = (Math.PI * size) / COLUMNS;
  const rows = Math.ceil(sizes.length / COLUMNS);

  // Bottom to top: how present each layer is, and how tall its wall is
  const presence = layers.map((_, index) => (index === 0 ? 1 : land((step - index) / 0.85)));
  const walls = layers.map((_, index) => {
    const open = index === 0 ? rows * pitch : WALL * size;
    const closed = index === layers.length - 1 ? 0 : LOGO_WALL * size;
    return mix(open, closed, closing) * UPRIGHT;
  });
  const gap = mix(GAP, LOGO_BAND, closing) * size * UPRIGHT;
  const total = walls.reduce((sum, wall, index) => sum + (index === 0 ? wall : (wall + gap) * smooth(step - index)), 0);
  const base = height / 2 + total / 2;

  const rolled = smooth(step / 0.92);
  const flat = 1 - rolled;
  const solid = smooth((step - 0.72) / 0.35);
  const cx = mix(mix(width / 2, homeX, smooth((step - 0.3) / 0.6)), scene.closedX, closing);

  const outline = (alpha: number) => {
    g.globalAlpha = alpha;
    g.strokeStyle = palette.ink;
    g.lineWidth = Math.max(1.25, size * 0.0048);
  };
  const wallPath = (top: number, bottom: number) => {
    g.beginPath();
    g.ellipse(cx, bottom, radius, cap, 0, Math.PI, 0, true);
    g.lineTo(cx + radius, top);
    g.ellipse(cx, top, radius, cap, 0, 0, Math.PI);
    g.closePath();
  };
  const shade = g.createLinearGradient(cx - radius, 0, cx + radius, 0);
  shade.addColorStop(0, palette.ink);
  shade.addColorStop(0.32, `${palette.ink}00`);
  shade.addColorStop(0.62, `${palette.ink}00`);
  shade.addColorStop(1, palette.ink);

  // A question stops at each layer in turn, from the app down to the documents
  const lights = layers.map((_, index) => {
    const at = (layers.length - 1 - index) / (layers.length - 0.4);
    return query <= 0 || query >= 1 ? 0 : clamp(1 - Math.abs(query - at - 0.06) / 0.16) * (1 - closing);
  });
  const found = query > 0 ? smooth((query - 0.8) / 0.18) : 0;

  const placements: Placement[] = [];
  let bottom = base;
  layers.forEach((layer, index) => {
    const here = presence[index];
    const drop = (1 - here) * size * 0.5;
    const wall = walls[index];
    const foot = bottom - drop;
    const head = foot - wall;
    const alpha = index === 0 ? solid : smooth((step - index) * 3.2);

    if (alpha > 0) {
      wallPath(head, foot);
      g.globalAlpha = alpha;
      g.fillStyle = palette.paper;
      g.fill();
      g.globalAlpha = alpha * 0.1;
      g.fillStyle = shade;
      g.fill();
    }

    if (index === 0) {
      drawDocuments(g, {
        cx, middle: foot - wall / 2, pitch, rows, radius, sizes, matched, flat, solid,
        spin: (1 - rolled) * 0.9 + 0.3 - step * 0.12, found, fade: 1 - smooth((step - 4) * 2.2), palette, width,
      });
    } else if (scene.showText && alpha > 0) {
      const visible = alpha * (1 - smooth((step - 4) * 2.4));
      if (visible > 0) {
        drawWall(g, layer.wall, {
          cx, head, wall, radius, font, size: size * 0.036, turn: (1 - here) * 1.1 - 0.02, alpha: visible, palette,
        });
      }
    }

    if (alpha > 0) {
      // The lid, with a slightly darker tone than the wall so the edge reads
      g.beginPath();
      g.ellipse(cx, head, radius, cap, 0, 0, Math.PI * 2);
      g.globalAlpha = alpha;
      g.fillStyle = palette.paper;
      g.fill();
      g.globalAlpha = alpha * 0.045;
      g.fillStyle = palette.ink;
      g.fill();
      outline(alpha);
      wallPath(head, foot);
      g.stroke();
      g.beginPath();
      g.ellipse(cx, head, radius, cap, 0, 0, Math.PI * 2);
      g.stroke();
      if (lights[index] > 0) {
        g.globalAlpha = lights[index];
        g.strokeStyle = palette.accent;
        g.lineWidth *= 1.9;
        wallPath(head, foot);
        g.stroke();
        g.beginPath();
        g.ellipse(cx, head, radius, cap, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }

    placements.push({
      y: head + wall / 2 + cap * 0.35,
      opacity: (index === 0 ? solid : smooth((step - index - 0.25) * 2.4)) * (1 - smooth((step - 4) * 3)),
    });

    // The next layer sits above a gap that closes into one of the logo's bands
    bottom = head + drop - gap;
    if (closing > 0 && index < layers.length - 1) {
      g.globalAlpha = closing;
      g.fillStyle = palette.ink;
      wallPath(head - gap, head);
      g.fill();
    }
    if (query > 0 && query < 1 && closing === 0 && index < layers.length - 1) {
      // Between two drums the question itself comes into view
      const leave = (layers.length - 2 - index) / (layers.length - 0.4) + 0.1;
      const t = clamp((query - leave) / 0.2);
      if (t > 0 && t < 1) {
        g.globalAlpha = Math.sin(Math.PI * t);
        g.fillStyle = palette.accent;
        g.beginPath();
        g.arc(cx, mix(head - gap - cap * 0.2, head, t), size * 0.024, 0, Math.PI * 2);
        g.fill();
      }
    }
  });

  if (closing > 0) drawBraces(g, cx, base - total / 2, size, closing, palette.accent);
  g.globalAlpha = 1;
  return placements;
}

function drawDocuments(g: CanvasRenderingContext2D, field: {
  cx: number; middle: number; pitch: number; rows: number; radius: number; sizes: number[]; matched: Set<number>;
  flat: number; solid: number; spin: number; found: number; fade: number; palette: Palette; width: number;
}) {
  const { pitch, rows, radius, flat, solid, spin, palette } = field;
  if (field.fade <= 0) return;
  const circumference = COLUMNS * pitch;
  const curl = (1 - flat) / radius;
  const lean = Math.sin(TILT * (1 - flat));
  const upright = Math.cos(TILT * (1 - flat));
  const turn = spin * (1 - flat);
  field.sizes.forEach((size, index) => {
    const u = ((index % COLUMNS) + 0.5) * pitch - circumference / 2;
    const v = (Math.floor(index / COLUMNS) + 0.5 - rows / 2) * pitch;
    let x = u;
    let z = 0;
    let facing = 1;
    if (curl > 1e-6) {
      const angle = curl * u + turn;
      x = (Math.sin(angle) - Math.sin(turn) * flat) / curl;
      z = (Math.cos(angle) - 1) / curl + radius * (1 - flat);
      facing = Math.cos(angle);
    }
    // Once the wall is solid, the far side is out of sight
    const seen = facing >= 0 ? 1 : (0.2 + 0.8 * Math.max(0, 1 + facing * 1.6)) * (1 - solid);
    if (seen <= 0) return;
    const px = field.cx + x;
    if (px < -20 || px > field.width + 20) return;
    const py = field.middle + v * upright + z * lean;
    const lit = field.matched.has(index) ? field.found : 0;
    const r = Math.max(0.5, size * pitch * (1 + lit * 0.18));
    g.beginPath();
    g.ellipse(px, py, r * Math.max(0.18, Math.abs(facing)), r * mix(1, UPRIGHT, 1 - flat), 0, 0, Math.PI * 2);
    if (lit < 1) {
      g.globalAlpha = seen * field.fade * (1 - lit) * (field.matched.has(index) ? 1 : 1 - field.found * 0.5);
      g.fillStyle = palette.dot;
      g.fill();
    }
    if (lit > 0) {
      g.globalAlpha = seen * field.fade * lit;
      g.fillStyle = palette.accent;
      g.fill();
    }
  });
}

/** Sets lines of code around the front of a drum, letter by letter */
function drawWall(g: CanvasRenderingContext2D, lines: Token[][], label: {
  cx: number; head: number; wall: number; radius: number; font: string; size: number; turn: number; alpha: number; palette: Palette;
}) {
  const { cx, radius, size, palette } = label;
  g.font = `500 ${size}px ${label.font}`;
  g.textBaseline = "middle";
  g.textAlign = "center";
  const advance = g.measureText("0").width;
  const leading = size * 1.55;
  const widest = Math.max(...lines.map((line) => line.reduce((sum, token) => sum + token.text.length, 0)));
  const start = (-widest * advance) / 2 / radius;
  const transform = g.getTransform();
  lines.forEach((line, row) => {
    const y = label.head + label.wall / 2 + (row - (lines.length - 1) / 2) * leading * UPRIGHT;
    let column = 0;
    for (const token of line) {
      g.fillStyle = palette[token.kind];
      for (const letter of token.text) {
        const angle = start + ((column + 0.5) * advance) / radius - label.turn;
        column += 1;
        const facing = Math.cos(angle);
        if (letter === " " || facing < 0.12) continue;
        g.globalAlpha = label.alpha * clamp((facing - 0.12) * 4);
        g.setTransform(transform);
        g.transform(facing, -Math.sin(angle) * LEAN, 0, UPRIGHT, cx + Math.sin(angle) * radius, y + facing * radius * LEAN);
        g.fillText(letter, 0, 0);
      }
    }
  });
  g.setTransform(transform);
}

function drawBraces(g: CanvasRenderingContext2D, cx: number, cy: number, size: number, closing: number, colour: string) {
  const arrive = land((closing - 0.35) / 0.65);
  if (arrive <= 0) return;
  const away = (1 - arrive) * 0.35;
  const { end, bend, notch, corner } = BRACE;
  g.save();
  g.globalAlpha = arrive;
  g.strokeStyle = colour;
  g.lineWidth = 0.1;
  g.lineCap = "round";
  g.translate(cx, cy);
  g.scale(size, size);
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    g.save();
    g.scale(sx, sy);
    g.translate(-away, -away);
    g.beginPath();
    g.moveTo(end[0], end[1]);
    g.arcTo(bend[0], bend[1], notch[0], notch[1], 0.1);
    g.lineTo(notch[0], notch[1]);
    g.lineTo(corner[0], corner[1]);
    g.lineTo(notch[1], notch[0]);
    g.arcTo(bend[1], bend[0], end[1], end[0], 0.1);
    g.lineTo(end[1], end[0]);
    g.stroke();
    g.restore();
  }
  g.restore();
}
