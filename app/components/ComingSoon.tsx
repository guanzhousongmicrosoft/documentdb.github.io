import type { ReactNode } from "react";
import Drum, { LID } from "./figures/Drum";
import NavAnchor from "./NavAnchor";

const width = 184;
const lid = width * LID;
const columns = 21;

/** Whatever uses the database is a plain box, and its own layers are drums */
type Layer = { name: string; text: string; wall?: number; dots?: boolean };

// The same words as the story on the home page, from the app down to the disk
const layers: Layer[] = [
  { name: "Your app", text: "It keeps the MongoDB driver it already uses and points it at the gateway." },
  { name: "Gateway", text: "It listens for MongoDB drivers on port 10260 and turns every request into a call to the extension.", wall: 34 },
  {
    name: "DocumentDB extension",
    text: "It adds the document type to PostgreSQL, along with query operators and indexes for single fields, lists, text, places and vectors.",
    wall: 34,
  },
  { name: "PostgreSQL", text: "It stores each document as BSON in a table. Transactions, backups and monitoring work the way they do for any other table.", wall: 92, dots: true },
];

/** Documents on the wall of a drum: evenly spaced around it, so they crowd together toward its edges */
function WallDots({ wall }: { wall: number }) {
  const radius = width / 2 - 1;
  const rows = Math.floor((wall - 8) / 11);
  return (
    <g className="fill-(--dot)">
      {Array.from({ length: rows * columns }, (_, index) => {
        const angle = ((index % columns) + 0.5) / columns * Math.PI - Math.PI / 2;
        const y = lid / 2 + 12 + Math.floor(index / columns) * 11 + Math.cos(angle) * (lid / 2);
        return <ellipse key={index} cx={(width / 2 + Math.sin(angle) * radius).toFixed(1)} cy={y.toFixed(1)} rx={(2.4 * Math.cos(angle)).toFixed(2)} ry="2.4" />;
      })}
    </g>
  );
}

function Shape({ wall, dots }: Pick<Layer, "wall" | "dots">) {
  if (!wall) {
    return (
      <svg viewBox={`-1 -1 ${width + 2} 78`} className="relative w-full" aria-hidden="true">
        <rect x={1} y={1} width={width - 2} height={74} rx={12} strokeWidth={2} className="fill-paper stroke-ink" />
      </svg>
    );
  }
  return (
    <svg viewBox={`-1 -1 ${width + 2} ${wall + lid + 2}`} className="relative w-full" aria-hidden="true">
      <Drum x={width / 2} y={0} width={width} wall={wall} />
      {dots ? <WallDots wall={wall} /> : null}
    </svg>
  );
}

function Layers() {
  return (
    <ol className="mt-10">
      {layers.map(({ name, text, wall, dots }) => (
        <li key={name} className="group relative grid grid-cols-[min(6.5rem,28vw)_minmax(0,1fr)] items-center gap-x-[min(1.25rem,5vw)] sm:min-h-[7.25rem] sm:grid-cols-[min(11.5rem,28vw)_minmax(0,1fr)] sm:gap-x-10">
          {/* The line runs behind the shapes, from the middle of the first to the middle of the last */}
          <span aria-hidden="true" className="absolute inset-y-0 left-[min(3.25rem,14vw)] w-[1.75px] -translate-x-1/2 bg-ink group-first:top-1/2 group-last:bottom-1/2 sm:left-[min(5.75rem,14vw)] forced-colors:bg-[CanvasText]" />
          <Shape wall={wall} dots={dots} />
          <div className="py-3">
            <h2 className="t-subheading">{name}</h2>
            <p className="mt-1 text-pretty text-[0.9375rem] leading-normal text-ink-2 sm:text-[1.0625rem]">{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

const linkTo = (label: string, href: string) => <NavAnchor link={{ label, href }} className="link" />;

/** A page that has an address but no text yet: says so, shows what is known, and leads to pages that exist */
export default function ComingSoon({ title, section }: { title: string; section: string }) {
  let body: ReactNode = <p className="t-lead max-w-[36rem]">This page is not written yet. Until it is, {linkTo("the documentation", "/docs")} lists every page that exists.</p>;
  if (section === "architecture") {
    body = (
      <>
        <p className="t-lead max-w-[36rem]">This page is not written yet. In short, a request from your app passes through these layers:</p>
        <Layers />
        <p className="mt-12 max-w-[40rem] text-pretty text-ink-2">
          What exists today: {linkTo("the components", "/docs/postgres-api")} and what each one does, {linkTo("the SQL functions", "/docs/postgres-api/functions")},{" "}
          {linkTo("DocumentDB Local", "/docs/documentdb-local")}, which runs all of this in one container, and {linkTo("the source code", "https://github.com/documentdb/documentdb")}.
        </p>
      </>
    );
  }
  return (
    <>
      <div className="prose"><h1>{title}</h1></div>
      {body}
    </>
  );
}
