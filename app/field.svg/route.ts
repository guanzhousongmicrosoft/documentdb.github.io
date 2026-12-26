import { getInitialPlayground } from "../lib/playground/initial";
import { unpackSizes } from "../lib/playground/field";

// The first answer as a picture, for visitors without JavaScript
export const dynamic = "force-static";

const COLUMNS = 72;
// Dots outside the answer step back as they do in the live field (app/lib/playground/renderer.ts)
const QUIET_SIZE = 0.72;
const QUIET_OPACITY = 0.42;

export function GET() {
  const { sizes, matched, total } = getInitialPlayground();
  const lit = new Set(matched);
  const circles = unpackSizes(sizes).map((size, index) => {
    const isMatch = lit.has(index);
    const x = (index % COLUMNS) + 0.5;
    const y = Math.floor(index / COLUMNS) + 0.5;
    return `<circle cx="${x}" cy="${y}" r="${(isMatch ? size : size * QUIET_SIZE).toFixed(2)}"${isMatch ? ' class="a"' : ""}/>`;
  });
  const rows = Math.ceil(total / COLUMNS);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${COLUMNS} ${rows}"><style>circle{fill:#8e95a2;opacity:${QUIET_OPACITY}}.a{fill:#0061cf;opacity:1}@media(prefers-color-scheme:dark){circle{fill:#6a717d}.a{fill:#66acff}}</style>${circles.join("")}</svg>`;
  return new Response(svg, { headers: { "content-type": "image/svg+xml" } });
}
