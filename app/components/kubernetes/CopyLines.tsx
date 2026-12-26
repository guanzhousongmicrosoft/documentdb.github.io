import { columnAt, copyLine } from "../../lib/kubernetes/lines";
import styles from "./cluster.module.css";

export const COPY_HEIGHT = 48;
const START = 5;

/** Leaves room at the end for the arrowhead */
export function copyPath(from: number, to: number, width: number, top = 0) {
  const depth = Math.abs(from - to) > 1 ? 50 : 30;
  return copyLine({ x: columnAt(from, width), y: top + START }, { x: columnAt(to, width), y: top + START }, depth);
}

/** Dotted lines from the primary's storage to the copies, one per place that has one */
export default function CopyLines({ primary, copies, width }: { primary: number; copies: number[]; width: number }) {
  return (
    <svg
      viewBox={`0 0 ${width} ${COPY_HEIGHT}`}
      preserveAspectRatio="none"
      width="100%"
      height={COPY_HEIGHT}
      fill="none"
      aria-hidden="true"
      className="block"
    >
      {[1, 2, 3].flatMap((from) => [1, 2, 3].filter((to) => to !== from).map((to) => (
        <g key={`${from}-${to}`} className={styles.fade} data-shown={from === primary && copies.includes(to)}>
          <path d={copyPath(from, to, width)} strokeWidth="3" strokeLinecap="round" strokeDasharray="0.1 7" className="stroke-(--dot)" />
          <path d={`M${columnAt(to, width) - 5} ${START + 5}l5 -6l5 6`} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="stroke-ink-3" />
        </g>
      )))}
    </svg>
  );
}
