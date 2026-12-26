import { MAX_DOCUMENTS } from "../../lib/kubernetes/cluster";
import Drum, { LID } from "../figures/Drum";
import styles from "./cluster.module.css";

const WIDTH = 132;
const CENTRE = 70;
const RIM = (WIDTH * LID) / 2;
const WALL = 46;
const STORAGE_TOP = 62;
const STORAGE_WALL = 44;
const DRUM_BOX = { width: CENTRE * 2, height: STORAGE_TOP + RIM * 2 + STORAGE_WALL + 2 };

// Documents sit on the front of the storage drum, in rows that follow its curve
const ROWS = 3;
const COLUMNS = 15;
function placeAt(row: number, column: number) {
  const angle = (column - (COLUMNS - 1) / 2) * (Math.PI / 17);
  return {
    column,
    x: Math.round((CENTRE + Math.sin(angle) * (WIDTH / 2)) * 100) / 100,
    y: Math.round((STORAGE_TOP + RIM + Math.cos(angle) * RIM + (row + 0.5) * (STORAGE_WALL / ROWS)) * 100) / 100,
    narrow: Math.round(Math.cos(angle) * 100) / 100,
  };
}
const stored = Array.from({ length: ROWS * COLUMNS }, (_, index) => placeAt(Math.floor(index / COLUMNS), index % COLUMNS));
// The visitor's documents settle in the gaps between the others, in this order
const added = [
  [0, 7], [1, 4], [1, 9], [0, 4], [0, 10], [1, 6], [0, 2], [1, 11], [1, 2], [0, 12], [0, 5], [1, 8],
].map(([row, column]) => placeAt(row + 0.5, column + 0.5)).slice(0, MAX_DOCUMENTS);

type Props = {
  primary: boolean;
  state: "ready" | "stopped" | "starting";
  /** How many of the visitor's documents it holds, drawn in blue */
  documents?: number;
  /** Fills the storage document by document, for an instance that is being created */
  filling?: boolean;
};

/**
 * One instance: the database server on top, with the logo's bands when it is the
 * primary, and its storage below. Stopping it takes the server away, not the storage.
 */
export default function InstanceDrum({ primary, state, documents = 0, filling = false }: Props) {
  const stopped = state === "stopped";
  const server = { x: CENTRE, y: 1.5, width: WIDTH, wall: WALL };
  return (
    <svg
      viewBox={`0 0 ${DRUM_BOX.width} ${DRUM_BOX.height}`}
      aria-hidden="true"
      className={`${styles.instance} block h-auto w-[min(8.75rem,92%)] overflow-visible`}
    >
      <Drum x={CENTRE} y={STORAGE_TOP} width={WIDTH} wall={STORAGE_WALL} />
      <g data-filling={filling || undefined}>
        {stored.map(({ x, y, narrow, column }, index) => (
          <ellipse key={index} cx={x} cy={y} rx={2.5 * narrow} ry={2.5} className="fill-(--dot)" style={{ "--place": column } as React.CSSProperties} />
        ))}
        {added.slice(0, documents).map(({ x, y, narrow, column }, index) => (
          <ellipse key={index} cx={x} cy={y} rx={4.6 * narrow} ry={4.6} className={`fill-accent ${styles.own}`} style={{ "--place": column } as React.CSSProperties} />
        ))}
      </g>
      {/* Three drawings of the server share its place, and the state decides which one shows */}
      <g className={styles.form} data-shown={!stopped}>
        <Drum {...server} />
      </g>
      <g className={styles.form} data-shown={primary && !stopped}>
        <Drum {...server} bands={3} />
      </g>
      <g className={`${styles.form} ${styles.outline}`} data-shown={stopped}>
        <Drum {...server} className="fill-paper/70 stroke-(--control)" />
      </g>
    </svg>
  );
}
