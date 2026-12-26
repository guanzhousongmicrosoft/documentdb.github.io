import { getInitialPlayground } from "../lib/playground/initial";
import { unpackSizes } from "../lib/playground/field";
import { QUIET } from "../lib/playground/renderer";

// The first answer as a picture, for visitors without JavaScript. It holds the
// dots once for each shape of the field, and its own width decides which show.
export const dynamic = "force-static";

/** The columns of each shape, and from which width it is used. The same as in .field-space. */
const SHAPES = [
  { columns: 36, from: 0 },
  { columns: 48, from: 500 },
  { columns: 56, from: 720 },
  { columns: 72, from: 1040 },
];
/** How far Field.tsx lets the picture reach past the field, for the large dots at the edge */
const OUTSIDE = 12;

export function GET() {
  const { sizes, matched, total } = getInitialPlayground();
  const lit = new Set(matched);
  const dots = unpackSizes(sizes);
  const shapes = SHAPES.map(({ columns }) => {
    const circles = dots.map((size, index) => {
      const x = (index % columns) + 0.5;
      const y = Math.floor(index / columns) + 0.5;
      return `<circle cx="${x}" cy="${y}" r="${size.toFixed(2)}"${lit.has(index) ? ' class="a"' : ""}/>`;
    });
    // One column of room on every side
    return `<svg class="c${columns}" preserveAspectRatio="xMinYMid" viewBox="-1 -1 ${columns + 2} ${Math.ceil(total / columns) + 2}">${circles.join("")}</svg>`;
  });
  const choice = SHAPES.map(({ columns, from }, index) => {
    const next = SHAPES[index + 1];
    const until = next ? ` and (max-width:${next.from + 2 * OUTSIDE - 0.02}px)` : "";
    return `@media(min-width:${from ? from + 2 * OUTSIDE : 0}px)${until}{.c${columns}{display:inline}}`;
  });
  const style = `svg svg{display:none}${choice.join("")}circle{fill:#8e95a2;opacity:${QUIET}}.a{fill:#0061cf;opacity:1}@media(prefers-color-scheme:dark){circle{fill:#6a717d}.a{fill:#66acff}}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><style>${style}</style>${shapes.join("")}</svg>`;
  return new Response(svg, { headers: { "content-type": "image/svg+xml" } });
}
