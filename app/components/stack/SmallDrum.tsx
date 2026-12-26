import Drum, { LID } from "../figures/Drum";

const WIDTH = 104;
const lid = WIDTH * LID;

// The app uses the database, so it is a plain box. The other layers are parts of it.
const WALLS = [null, 16, 16, 62];

/** One layer beside its explanation, on phones and wherever scripts are off */
export default function SmallDrum({ layer }: { layer: number }) {
  const wall = WALLS[layer];
  return (
    <svg
      viewBox={`0 0 ${WIDTH + 4} ${wall === null ? 48 : wall + lid + 4}`}
      className="stack-drum"
      aria-hidden="true"
    >
      {wall === null
        ? <rect x={2} y={2} width={WIDTH} height={44} rx={8} strokeWidth={1.75} className="fill-paper stroke-ink" />
        : <Drum x={WIDTH / 2 + 2} y={2} width={WIDTH} wall={wall} />}
      {layer === WALLS.length - 1 && <Documents top={2 + lid / 2} />}
    </svg>
  );
}

const LIT = new Set([4, 13, 20, 29, 36]);

/** Documents on the front of the drum, a few of them in the answer. They crowd towards its edges. */
function Documents({ top }: { top: number }) {
  return Array.from({ length: 44 }, (_, index) => {
    const row = Math.floor(index / 11);
    const angle = ((index % 11) / 10 - 0.5) * 0.86 * Math.PI;
    const facing = Math.cos(angle);
    return (
      <ellipse
        key={index}
        cx={(WIDTH / 2 + 2 + Math.sin(angle) * (WIDTH / 2)).toFixed(1)}
        cy={(top + 11 + row * 13.5 + facing * (lid / 2)).toFixed(1)}
        rx={(3 * Math.max(0.3, facing)).toFixed(1)}
        ry={3}
        className={LIT.has(index) ? "fill-accent" : "fill-[var(--dot)]"}
      />
    );
  });
}
