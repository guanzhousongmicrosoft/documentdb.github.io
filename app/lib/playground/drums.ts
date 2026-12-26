// Draws the stack on the home page: the app, the gateway, the extension and
// PostgreSQL as drums above each other. Each wall carries the same question in
// the words of its layer, and the bottom one carries the documents.
import type { Token, TokenKind } from "./print";

export type Palette = Record<"paper" | "ink" | "dot" | "accent" | TokenKind, string>;

export type Stack = {
  /** What is written on the walls, from the top layer down. The last layer has the documents instead. */
  walls: Token[][][];
  /** Dot sizes in units of the pitch */
  sizes: number[];
  /** Positions of the documents in the answer */
  matched: Set<number>;
};

/** The layer that has the question, from 0 for the app, and for how many milliseconds. Null at rest. */
export type Stop = { layer: number; time: number } | null;

const COLUMNS = 72;
const TILT = 0.36;
const LEAN = Math.sin(TILT);
const UPRIGHT = Math.cos(TILT);
// Everything below is in units of the drum's diameter
const CAP = LEAN / 2;
const WALL = 0.2 * UPRIGHT;
const GAP = 0.13 * UPRIGHT;

/** From one layer to the next */
export const PITCH = WALL + GAP;
/** From the top of the drawing to the middle of the first wall */
export const FIRST = CAP + WALL / 2;
/** The whole drawing, for the thousand documents of the sample */
export const HEIGHT = 2 * CAP + 3 * PITCH + (Math.ceil(1000 / COLUMNS) * Math.PI * UPRIGHT) / COLUMNS;

/** The question leaves a layer, crosses the gap, and is written on the next wall or finds its documents */
const TRAVEL_MS = 380;
const WRITE_MS = 520;
const FIND_MS = 700;
export const STEP_MS = TRAVEL_MS + FIND_MS;

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

/** One frame. The drawing fills a square's width of `size` and starts at the top left of the canvas. */
export function drawStack(
  g: CanvasRenderingContext2D, stack: Stack, size: number, inset: number, palette: Palette, font: string, stop: Stop,
) {
  const radius = size / 2;
  const cx = inset + radius;
  const cap = CAP * size;
  const last = stack.walls.length;
  const time = stop?.time ?? Infinity;
  const line = Math.max(1.25, size * 0.0048);

  const lid = (y: number) => {
    g.beginPath();
    g.ellipse(cx, y, radius, cap, 0, 0, Math.PI * 2);
  };
  const wallBetween = (head: number, foot: number) => {
    g.beginPath();
    g.ellipse(cx, foot, radius, cap, 0, Math.PI, 0, true);
    g.lineTo(cx + radius, head);
    g.ellipse(cx, head, radius, cap, 0, 0, Math.PI);
    g.closePath();
  };
  const shade = g.createLinearGradient(cx - radius, 0, cx + radius, 0);
  shade.addColorStop(0, palette.ink);
  shade.addColorStop(0.32, `${palette.ink}00`);
  shade.addColorStop(0.62, `${palette.ink}00`);
  shade.addColorStop(1, palette.ink);

  // Bottom to top, so that each drum stands in front of the one below it
  for (let layer = last; layer >= 0; layer -= 1) {
    const head = inset + cap + layer * PITCH * size;
    const foot = layer === last ? inset + (HEIGHT - CAP) * size : head + WALL * size;
    const isHere = stop?.layer === layer;
    const arrived = !stop ? 0 : isHere ? (layer === 0 ? 1 : smooth((time - TRAVEL_MS) / 160)) : 0;

    wallBetween(head, foot);
    g.fillStyle = palette.paper;
    g.fill();
    g.globalAlpha = 0.1;
    g.fillStyle = shade;
    g.fill();
    g.globalAlpha = 1;

    if (layer === last) {
      drawDocuments(g, stack, {
        cx, middle: (head + foot) / 2, radius, palette,
        found: !stop ? 1 : isHere ? clamp((time - TRAVEL_MS) / FIND_MS) : 0,
      });
    } else {
      // A new question clears the walls below the app. Each one is written again when the question gets there.
      const written = !stop || layer < stop.layer ? 1
        : isHere ? (layer === 0 ? 1 : smooth((time - TRAVEL_MS) / WRITE_MS))
        : stop.layer === 0 ? 1 - smooth(time / 220) : 0;
      if (written > 0) {
        drawWall(g, stack.walls[layer], {
          cx, middle: (head + foot) / 2, radius, font, size: size * 0.036, palette, alpha: written,
          turn: isHere ? (1 - written) * 0.9 : 0,
        });
      }
    }

    lid(head);
    g.fillStyle = palette.paper;
    g.fill();
    g.globalAlpha = 0.045;
    g.fillStyle = palette.ink;
    g.fill();
    for (const [colour, width, alpha] of [[palette.ink, line, 1], [palette.accent, line * 2, arrived]] as const) {
      if (alpha <= 0) continue;
      g.globalAlpha = alpha;
      g.strokeStyle = colour;
      g.lineWidth = width;
      wallBetween(head, foot);
      g.stroke();
      lid(head);
      g.stroke();
    }

    g.globalAlpha = 1;
  }

  // On its way, the question passes in front, from the edge of one drum to the edge of the next
  const way = time / TRAVEL_MS;
  if (stop && stop.layer > 0 && way < 1) {
    const edge = inset + 2 * cap + stop.layer * PITCH * size;
    g.fillStyle = palette.accent;
    g.globalAlpha = clamp(Math.min(way, 1 - way) * 8);
    g.beginPath();
    g.arc(cx, mix(edge - GAP * size, edge, smooth(way)), size * 0.028, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  }
}

function drawDocuments(g: CanvasRenderingContext2D, { sizes, matched }: Stack, drum: {
  cx: number; middle: number; radius: number; palette: Palette; found: number;
}) {
  const { cx, radius, palette, found } = drum;
  const pitch = (2 * Math.PI * radius) / COLUMNS;
  const rows = Math.ceil(sizes.length / COLUMNS);
  sizes.forEach((size, index) => {
    const column = (index % COLUMNS) + 0.5;
    // The seam is at the back
    const angle = (column / COLUMNS - 0.5) * 2 * Math.PI;
    const facing = Math.cos(angle);
    if (facing <= 0) return;
    const x = cx + Math.sin(angle) * radius;
    const y = drum.middle + (Math.floor(index / COLUMNS) + 0.5 - rows / 2) * pitch * UPRIGHT + facing * radius * LEAN;
    const isMatch = matched.has(index);
    // The search passes from left to right
    const reached = smooth((found * 1.3 - (Math.sin(angle) + 1) / 2) / 0.3);
    const paint = (colour: string, alpha: number) => {
      if (alpha <= 0) return;
      g.globalAlpha = alpha;
      g.fillStyle = colour;
      g.beginPath();
      g.ellipse(x, y, Math.max(0.5, size * pitch) * Math.max(0.18, facing), Math.max(0.5, size * pitch) * UPRIGHT, 0, 0, Math.PI * 2);
      g.fill();
    };
    paint(palette.dot, isMatch ? 1 - reached : 1 - reached * 0.5);
    if (isMatch) paint(palette.accent, reached);
  });
  g.globalAlpha = 1;
}

/** Sets lines of code around the front of a drum, letter by letter */
function drawWall(g: CanvasRenderingContext2D, lines: Token[][], wall: {
  cx: number; middle: number; radius: number; font: string; size: number; turn: number; alpha: number; palette: Palette;
}) {
  const { cx, radius, size, palette } = wall;
  g.font = `500 ${size}px ${wall.font}`;
  g.textBaseline = "middle";
  g.textAlign = "center";
  const advance = g.measureText("0").width;
  const leading = size * 1.55 * UPRIGHT;
  const widest = Math.max(...lines.map((line) => line.reduce((sum, token) => sum + token.text.length, 0)));
  const start = (-widest * advance) / 2 / radius;
  const transform = g.getTransform();
  lines.forEach((line, row) => {
    const y = wall.middle + (row - (lines.length - 1) / 2) * leading;
    let column = 0;
    for (const token of line) {
      g.fillStyle = palette[token.kind];
      for (const letter of token.text) {
        const angle = start + ((column + 0.5) * advance) / radius + wall.turn;
        column += 1;
        const facing = Math.cos(angle);
        if (letter === " " || facing < 0.12) continue;
        g.globalAlpha = wall.alpha * clamp((facing - 0.12) * 4);
        g.setTransform(transform);
        g.transform(facing, -Math.sin(angle) * LEAN, 0, UPRIGHT, cx + Math.sin(angle) * radius, y + facing * radius * LEAN);
        g.fillText(letter, 0, 0);
      }
    }
  });
  g.setTransform(transform);
  g.globalAlpha = 1;
}
