import { useId, type ReactNode } from "react";
import type { AptPgVersion } from "../../lib/packageInstall";
import Drum, { LID } from "../figures/Drum";
import type { Place } from "./places";

/** Where one part stands, and how large. A part without a spot is not in the picture. */
type Spot = { x: number; y: number; scale?: number };
type Part = "local" | "server" | "app" | "container" | "database" | "gateway" | "copyA" | "copyB" | "data";
/** From the app to the port, from the port to the drum, and from the drum to its data */
type Wire = { x: number; y: number; length: number; down?: boolean };
type Scene = Partial<Record<Part, Spot>> & { reach: Wire; port: Spot; enter: Wire; store?: Wire };

type Layout = {
  width: number;
  height: number;
  local: Box;
  server: Box;
  container: Box;
  data: { width: number; wall: number };
  scenes: Record<Place, Scene>;
};
type Box = { width: number; height: number };

const DRUM = 176;
const LAYER = 38;
const POSTGRES = 86;
const LID_HEIGHT = DRUM * LID;

const wideLocal: Scene = {
  local: { x: 1, y: 1 },
  app: { x: 104, y: 138 },
  reach: { x: 142, y: 138, length: 141 },
  port: { x: 290, y: 138 },
  enter: { x: 297, y: 138, length: 53 },
  container: { x: 290, y: 44 },
  database: { x: 438, y: 88 },
  gateway: { x: 438, y: 88 },
  store: { x: 526, y: 238, length: 100 },
  data: { x: 694, y: 185 },
};
const wideServer: Scene = {
  ...wideLocal,
  local: undefined,
  container: undefined,
  server: { x: 226, y: 1 },
  app: { x: 72, y: 138 },
  reach: { x: 110, y: 138, length: 109 },
  port: { x: 226, y: 138 },
  enter: { x: 233, y: 138, length: 117 },
};

const tallLocal: Scene = {
  local: { x: 1, y: 1 },
  app: { x: 116, y: 72, scale: 0.8 },
  reach: { x: 116, y: 103, length: 43, down: true },
  port: { x: 116, y: 146 },
  enter: { x: 116, y: 153, length: 22, down: true },
  container: { x: 14, y: 146 },
  database: { x: 116, y: 174 },
  gateway: { x: 116, y: 174 },
  store: { x: 204, y: 342, length: 22 },
  data: { x: 281, y: 306 },
};
const tallServer: Scene = {
  ...tallLocal,
  local: undefined,
  container: undefined,
  server: { x: 1, y: 128 },
  app: { x: 116, y: 42, scale: 0.8 },
  reach: { x: 116, y: 73, length: 55, down: true },
  port: { x: 116, y: 128 },
  enter: { x: 116, y: 135, length: 40, down: true },
};

const layouts: Record<"wide" | "tall", Layout> = {
  wide: {
    width: 800,
    height: 352,
    local: { width: 798, height: 350 },
    server: { width: 573, height: 350 },
    container: { width: 270, height: 290 },
    data: { width: 136, wall: 58 },
    scenes: {
      docker: wideLocal,
      vscode: wideLocal,
      packages: wideServer,
      postgresql: {
        ...wideServer,
        gateway: undefined,
        app: { x: 72, y: 176 },
        reach: { x: 110, y: 176, length: 109 },
        port: { x: 226, y: 176 },
        enter: { x: 233, y: 176, length: 117 },
      },
      kubernetes: {
        ...wideServer,
        store: undefined,
        data: undefined,
        database: { x: 366, y: 91, scale: 0.94 },
        gateway: { x: 366, y: 91, scale: 0.94 },
        enter: { x: 233, y: 138, length: 50 },
        copyA: { x: 550, y: 136, scale: 0.72 },
        copyB: { x: 710, y: 136, scale: 0.72 },
      },
    },
  },
  tall: {
    width: 358,
    height: 424,
    local: { width: 356, height: 422 },
    server: { width: 356, height: 295 },
    container: { width: 204, height: 264 },
    data: { width: 110, wall: 48 },
    scenes: {
      docker: tallLocal,
      vscode: tallLocal,
      packages: tallServer,
      postgresql: { ...tallServer, gateway: undefined, enter: { x: 116, y: 135, length: 78, down: true } },
      kubernetes: {
        ...tallServer,
        store: undefined,
        data: undefined,
        copyA: { x: 246, y: 262, scale: 0.34 },
        copyB: { x: 315, y: 262, scale: 0.34 },
      },
    },
  },
};

const move = "transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none";
const label = "fill-ink font-sans text-[15px] font-semibold stroke-none";
const small = "fill-ink-2 font-sans text-[14px] stroke-none";
const code = "fill-ink font-mono text-[14px] stroke-none";

/** A part that is always in the document, so it can leave and return */
function At({ spot, rest, children }: { spot?: Spot; rest: Spot; children: ReactNode }) {
  const { x, y, scale = 1 } = spot ?? rest;
  return (
    <g className={move} style={{ transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: spot ? 1 : 0 }}>
      {children}
    </g>
  );
}

function Line({ wire, rest }: { wire?: Wire; rest: Wire }) {
  const { x, y, length, down } = wire ?? rest;
  return (
    <path
      d={down ? "M0 0V1" : "M0 0H1"}
      vectorEffect="non-scaling-stroke"
      className={`stroke-ink ${move}`}
      strokeWidth="1.75"
      style={{
        transform: `translate(${x}px, ${y}px) scale(${down ? 1 : length}, ${down ? length : 1})`,
        opacity: wire ? 1 : 0,
      }}
    />
  );
}

/** Text that follows the front of a drum */
function Wall({ id, top, height, children }: { id: string; top: number; height: number; children: ReactNode }) {
  const y = top + LID_HEIGHT / 2 + height / 2 + 5;
  return (
    <>
      <path id={id} d={`M${-DRUM / 2} ${y}A${DRUM / 2} ${LID_HEIGHT / 2} 0 0 0 ${DRUM / 2} ${y}`} />
      <text className="fill-ink font-sans text-[14.5px] font-semibold stroke-none">
        <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">{children}</textPath>
      </text>
    </>
  );
}

/** Grey dots on the front of the drum that holds the documents */
function Documents({ width, wall, shown }: { width: number; wall: number; shown: boolean }) {
  const rows = Math.floor(wall / 12) - 1;
  const lid = (width * LID) / 2;
  return (
    <g className={`stroke-none transition-opacity duration-300 motion-reduce:transition-none ${shown ? "" : "opacity-0"}`} style={{ fill: "var(--dot)" }}>
      {Array.from({ length: rows * 14 }, (_, index) => {
        const row = Math.floor(index / 14);
        const angle = (((index % 14) + 0.5) / 14 - 0.5) * 0.9 * Math.PI;
        const depth = Math.cos(angle);
        return (
          <circle
            key={index}
            cx={(Math.sin(angle) * (width / 2 - 2)).toFixed(1)}
            cy={(lid + 13 + row * 12 + depth * lid).toFixed(1)}
            r={(1 + depth * (1.1 + ((index * 7) % 5) * 0.28)).toFixed(1)}
          />
        );
      })}
    </g>
  );
}

function Machine({ box, labelAt = 18, children }: { box: Box; labelAt?: number; children: ReactNode }) {
  return (
    <>
      <rect {...box} rx="14" className="fill-none stroke-control" strokeWidth="1.75" />
      <text x={labelAt} y="29" className={label}>{children}</text>
    </>
  );
}

type Props = { place: Place; pg: AptPgVersion; samples: boolean };

const servers: Partial<Record<Place, string>> = {
  packages: "Your Linux server",
  postgresql: "Your PostgreSQL server",
  kubernetes: "Your Kubernetes cluster",
};
const clients: Partial<Record<Place, string>> = { vscode: "VS Code", postgresql: "SQL client" };

function Drawing({ layout, place, pg, samples }: Props & { layout: "wide" | "tall" }) {
  const id = useId();
  const { width, height, scenes, ...sizes } = layouts[layout];
  const scene = scenes[place];
  const home = scenes.docker;
  const wide = layout === "wide";
  const hasDocuments = place === "vscode" || (place === "docker" && samples);
  const stands = (part: Part, rest: Spot = home[part] ?? scenes.packages[part] ?? scenes.kubernetes[part]!) => ({ spot: scene[part], rest });
  const main = home.database!;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className={`w-full overflow-visible fill-none ${wide ? "hidden @2xl:block" : "max-w-[25rem] @2xl:hidden"}`}
    >
      <At {...stands("local")}><Machine box={sizes.local}>This computer</Machine></At>
      <At {...stands("server")}><Machine box={sizes.server} labelAt={wide ? 18 : 134}>{servers[place] ?? servers.packages}</Machine></At>
      <At {...stands("container")}>
        <rect {...sizes.container} rx="10" className="fill-sunken stroke-ink" strokeWidth="1.75" />
        <text x={wide ? 16 : 118} y="25" className={label}>Container</text>
      </At>

      <Line wire={scene.reach} rest={home.reach} />
      <Line wire={scene.enter} rest={home.enter} />
      <Line wire={scene.store} rest={home.store!} />

      {(["copyA", "copyB"] as const).map((copy) => (
        <At key={copy} {...stands(copy, { ...main, scale: 0.72 })}>
          <Drum x={0} y={LAYER * 2} width={DRUM} wall={POSTGRES} />
          <Drum x={0} y={LAYER} width={DRUM} wall={LAYER} />
          <Drum x={0} y={0} width={DRUM} wall={LAYER} />
          <text
            y={LAYER * 2 + POSTGRES + LID_HEIGHT + (wide ? 32 : 54)}
            textAnchor="middle"
            className="fill-ink-2 stroke-none font-sans"
            style={{ fontSize: wide ? 20 : 42 }}
          >
            Copy
          </text>
        </At>
      ))}

      <At {...stands("database")}>
        <Drum x={0} y={LAYER * 2} width={DRUM} wall={POSTGRES} />
        <Wall id={`${id}p`} top={LAYER * 2} height={POSTGRES}>PostgreSQL {place === "packages" ? pg : ""}</Wall>
        <Drum x={0} y={LAYER} width={DRUM} wall={LAYER} />
        <Wall id={`${id}e`} top={LAYER} height={LAYER}>DocumentDB extension</Wall>
      </At>
      <At spot={scene.gateway} rest={{ ...scene.database!, y: scene.database!.y - 34 }}>
        <Drum x={0} y={0} width={DRUM} wall={LAYER} />
        <Wall id={`${id}g`} top={0} height={LAYER}>Gateway</Wall>
      </At>

      <At {...stands("data")}>
        <Drum x={0} y={0} width={sizes.data.width} wall={sizes.data.wall} />
        <Documents {...sizes.data} shown={hasDocuments} />
        <text y={sizes.data.wall + sizes.data.width * LID + 22} textAnchor="middle" className={label}>
          {place === "docker" || place === "vscode" ? "Volume" : "Data directory"}
        </text>
      </At>

      <At spot={scene.app} rest={home.app!}>
        <circle r="38" className="fill-paper stroke-ink" strokeWidth="1.75" />
        <path
          d="M-6-14c-6 0-7 2.500-7 7.500 0 4.500-1.500 6-5 6.500 3.500.500 5 2 5 6.500 0 5 1 7.500 7 7.500M6-14c6 0 7 2.500 7 7.500 0 4.500 1.500 6 5 6.500-3.500.500-5 2-5 6.500 0 5-1 7.500-7 7.500"
          className="stroke-accent" strokeWidth="3.5" strokeLinecap="round"
        />
        <text x={wide ? 0 : 56} y={wide ? 62 : 7} textAnchor={wide ? "middle" : "start"} className="fill-ink stroke-none font-sans font-semibold" style={{ fontSize: wide ? 15 : 18 }}>
          {clients[place] ?? "Your app"}
        </text>
      </At>

      <At spot={scene.port} rest={home.port}>
        <circle r="7" className="fill-paper stroke-ink" strokeWidth="1.75" />
        <text x={wide ? -16 : 16} y="-13" textAnchor={wide ? "end" : "start"} className={place === "postgresql" ? small : code}>
          {place === "postgresql" ? "Your port" : ":10260"}
        </text>
      </At>
    </svg>
  );
}

const captions: Record<Place, (props: Props) => ReactNode> = {
  docker: ({ samples }) => (
    <>One container that holds the whole stack. Only this computer can reach its port, 10260. The documents
      are in a Docker volume{samples ? ", which starts with the sample stores" : ", which starts empty"}.</>
  ),
  vscode: () => (
    <>The same container, with a connection already saved in VS Code. It listens on port 10260, or the next
      free one. The documents are in a Docker volume, which starts with the sample stores.</>
  ),
  packages: ({ pg }) => (
    <>System services for the gateway and a PostgreSQL {pg} of its own. Other machines can reach port 10260
      unless your firewall stops them. The documents are
      in <code className="font-mono text-[0.92em] text-ink [overflow-wrap:anywhere]">/var/lib/documentdb-local/{pg}/data</code>.</>
  ),
  postgresql: () => (
    <>Your server gains the extension and nothing else. There is no gateway, so SQL works
      and MongoDB drivers do not. Documents live beside your tables.</>
  ),
  kubernetes: () => (
    <>A database that the operator creates from one resource. Add copies of it, and the operator
      switches to one when the first fails.</>
  ),
};

/** What exists once the steps are done: who connects, through which port, and where the data is */
export default function Blueprint(props: Props) {
  return (
    <figure className="@container min-w-0 noscript:max-w-[52rem] noscript:lg:col-span-2">
      <Drawing layout="wide" {...props} />
      <Drawing layout="tall" {...props} />
      <figcaption className="mt-5 max-w-[46rem] text-[0.9375rem] leading-normal text-pretty text-ink-2">
        {captions[props.place](props)}
      </figcaption>
    </figure>
  );
}
