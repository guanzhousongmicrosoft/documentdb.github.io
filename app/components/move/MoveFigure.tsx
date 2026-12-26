import { Fragment, type ReactNode } from "react";
import { stateWords } from "../../compatibility/answers";
import type { SupportState } from "../../lib/support/types";
import { places } from "../../lib/move/commands";
import { Mark } from "../compatibility/StateMark";
import Drum, { LID } from "../figures/Drum";
import styles from "./moveFigure.module.css";

/** What the drawing shows: whether the documents were copied, and which database the app talks to */
export type Scene = { copied: boolean; connected: "old" | "new"; checked: boolean };

/** A line of the app, and what the check found out about it. The line about the others has no state. */
export type AppLine = { text: ReactNode; state?: SupportState | null };

const WIDTH = 480;
const DRUM = 188;
const WALL = 116;
const TOP = 92;
/** The middles of both drums, and so the way that a document flies */
const OLD = 100;
const NEW = WIDTH - OLD;

const COLUMNS = 13;
const ROWS = 6;

/** Documents on the front of a drum, crowded towards its edges as they would be on a round wall */
const documents = Array.from({ length: COLUMNS * ROWS }, (_, index) => {
  const column = index % COLUMNS;
  const row = Math.floor(index / COLUMNS);
  const angle = (column / (COLUMNS - 1) - 0.5) * 0.82 * Math.PI;
  const facing = Math.cos(angle);
  // Looks random and is the same on the server and in the browser
  const chance = Math.abs(Math.sin(index * 12.9898) * 43758.5453) % 1;
  const radius = 3 + chance * 2.1;
  return {
    x: Math.sin(angle) * (DRUM / 2),
    y: TOP + (DRUM * LID) / 2 + 15 + row * 17.4 + (facing * DRUM * LID) / 2,
    rx: radius * Math.max(0.3, facing),
    ry: radius,
    delay: Math.round(row * 34 + chance * 190),
    rise: Math.round(70 + chance * 46 + row * 9),
  };
});

const round = (value: number) => Math.round(value * 100) / 100;
const cable = (x: number) => `M240 0V22C240 74 ${x} 42 ${x} ${TOP + (DRUM * LID) / 2}`;

/** Large text on a small phone breaks a host before its port */
const narrow = (host: string) => host.split(/(?=:)/).map((part, index) => <Fragment key={part}>{index > 0 && <wbr />}{part}</Fragment>);

const sample: AppLine[] = [
  { text: <>orders.<b>find</b>({"{"} state: &quot;new&quot; {"}"})</> },
  { text: <>orders.<b>aggregate</b>([{"{"} $group: … {"}"}])</> },
  { text: <>orders.<b>insertOne</b>(order)</> },
];

/**
 * The app above, the old and the new database below. The documents are copied
 * to the new one, and then the app is connected to it. Everything that moves is
 * CSS, so the opening does not wait for a script.
 */
export default function MoveFigure({ scene, opening = false, seen = false, name = "Your app", lines = sample, note, place = places[0] }: {
  scene: Scene;
  /** Plays the whole move once when the page opens */
  opening?: boolean;
  /** It has played already, so it opens finished */
  seen?: boolean;
  /** The folder that was checked */
  name?: string;
  lines?: AppLine[];
  note?: string;
  /** Where the old database is */
  place?: (typeof places)[number];
}) {
  return (
    <figure
      className={styles.figure}
      data-copied={scene.copied}
      data-connected={scene.connected}
      data-checked={scene.checked}
      data-opening={opening}
      data-seen={seen}
    >
      <figcaption className="sr-only">
        An app talks to MongoDB. Its documents are copied to DocumentDB, which runs next to it, and then the
        connection string of the app is changed. The other lines of the app stay as they are.
      </figcaption>
      <div className={styles.app} aria-hidden="true">
        <p className="flex items-baseline justify-between gap-4 font-display text-[1.0625rem] font-bold">
          <span className="truncate">{name}</span>
          {note && <span className="shrink-0 font-sans text-[0.875rem] font-normal text-ink-2">{note}</span>}
        </p>
        <div className={styles.address}>
          <span className={styles.oldAddress}>{place.short[0]}<b>{place.short[1]}</b></span>
          <span className={styles.newAddress}>mongodb://…@localhost<b>:10260</b></span>
        </div>
        {lines.map(({ text, state = "works" }, index) => (
          <div key={index} className={styles.line} style={{ "--index": index } as React.CSSProperties}>
            <span className="truncate">{text}</span>
            {state && <span className={styles.tick} title={stateWords[state]}><Mark state={state} className="h-3.5 w-3.5" /></span>}
          </div>
        ))}
      </div>

      <svg viewBox={`0 0 ${WIDTH} ${TOP + DRUM * LID + WALL + 4}`} className={styles.drawing} aria-hidden="true">
        {[OLD, NEW].map((x) => (
          <Drum key={x} x={x} y={TOP} width={DRUM} wall={WALL} stroke={2.25} />
        ))}
        {[OLD, NEW].map((x) => (
          <g key={x}>
            <path d={cable(x)} className={styles.trace} />
            <ellipse cx={x} cy={TOP + (DRUM * LID) / 2} rx={11} ry={4} strokeWidth={1.75} className="fill-paper stroke-ink" />
          </g>
        ))}
        <path d={cable(OLD)} pathLength={1} className={`${styles.cable} ${styles.toOld}`} />
        <path d={cable(NEW)} pathLength={1} className={`${styles.cable} ${styles.toNew}`} />
        {documents.map(({ x, y, rx, ry }, index) => (
          <ellipse key={index} cx={round(OLD + x)} cy={round(y)} rx={round(rx)} ry={round(ry)} className="fill-[var(--dot)]" />
        ))}
        <g className={styles.copies} style={{ "--way": `${OLD - NEW}px` } as React.CSSProperties}>
          {documents.map(({ x, y, rx, ry, delay, rise }, index) => (
            <g key={index} className={styles.across} style={{ "--delay": `${delay}ms`, "--rise": `${-rise}px` } as React.CSSProperties}>
              <ellipse cx={round(NEW + x)} cy={round(y)} rx={round(rx)} ry={round(ry)} className={styles.up} />
            </g>
          ))}
        </g>
      </svg>
      <div className={styles.names} aria-hidden="true">
        <p><b>MongoDB</b><span>{narrow(place.host)}</span></p>
        <p><b>DocumentDB</b><span>{narrow("localhost:10260")}</span></p>
      </div>
    </figure>
  );
}
