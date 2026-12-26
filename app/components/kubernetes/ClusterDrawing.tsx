"use client";

import { useEffect, useRef } from "react";
import {
  SERVICE_TYPES, STORAGE, isReachable, nameOf, type Cluster, type Instance, type ServiceType,
} from "../../lib/kubernetes/cluster";
import { columnAt, wayDown } from "../../lib/kubernetes/lines";
import styles from "./cluster.module.css";
import CopyLines, { copyPath } from "./CopyLines";
import InstanceDrum from "./InstanceDrum";
import { useWidth } from "./useWidth";

const PLACES = [1, 2, 3];
const WAY_HEIGHT = 60;
// The way ends inside the lid, where the drum covers it
const WAY_END = WAY_HEIGHT + 24;
const GUESS = 712;
const EASE = "cubic-bezier(0.3, 0, 0.3, 1)";

const reach: Record<ServiceType, string> = {
  ClusterIP: "Reachable from inside the cluster only",
  LoadBalancer: "Reachable from outside the cluster",
};

function roleOf(instance: Instance, primary: number) {
  if (instance.state === "stopped") return "Stopped";
  if (instance.state === "starting") return "Starting";
  return instance.id === primary ? "Primary" : "Replica";
}

function Name({ id }: { id: number }) {
  const [first, ...rest] = nameOf(id).split("-");
  return <>{first}-<wbr />{rest.join("-")}</>;
}

/** The cluster that the resource describes: the way in, the service, the instances and their storage */
export default function ClusterDrawing({ cluster, service }: { cluster: Cluster; service: ServiceType }) {
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const app = useRef<HTMLDivElement>(null);
  const ways = useRef<HTMLDivElement>(null);
  const copies = useRef<HTMLDivElement>(null);
  const travellers = useRef<(HTMLSpanElement | null)[]>([]);
  const width = useWidth(frame, GUESS);
  const { phase, primary, instances } = cluster;
  const reachable = isReachable(cluster);
  const outside = service === "LoadBalancer";
  const running = instances.filter(({ id, state }) => id !== primary && state !== "stopped").map(({ id }) => id);
  // While the primary is down there is nothing to copy from
  const receiving = reachable ? running.join() : "";

  // Documents travel along the lines when the visitor adds one, and when a replica needs its copy
  useEffect(() => {
    if (!["writing", "copying", "creating", "rejoining"].includes(phase)) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const origin = frame.current!.getBoundingClientRect();
    const topOf = (element: HTMLElement) => element.getBoundingClientRect().top - origin.top;
    const flights: { path: string; delay: number; duration: number; own: boolean }[] = [];
    if (phase === "writing") {
      const start = app.current!.getBoundingClientRect();
      const x = start.left + start.width / 2 - origin.left;
      const y = start.top + start.height / 2 - origin.top;
      const top = topOf(ways.current!);
      const down = wayDown({ x: width / 2, y: top }, { x: columnAt(primary, width), y: top + WAY_END }).slice(1);
      const turn = Math.abs(x - width / 2) < 2 ? "" : `L${width / 2} ${y}`;
      flights.push({ path: `M${x} ${y}${turn}L${down}`, delay: 0, duration: 1000, own: true });
    } else {
      const top = topOf(copies.current!);
      const targets = phase === "copying"
        ? instances.filter(({ id }) => id !== primary)
        : instances.filter(({ state }) => state === "starting");
      const many = phase === "creating" ? 4 : 1;
      for (const { id } of targets) {
        for (let index = 0; index < many; index += 1) {
          flights.push({ path: copyPath(primary, id, width, top), delay: index * 260 + (many > 1 ? 250 : 0), duration: 850, own: phase === "copying" });
        }
      }
    }
    const animations = flights.map(({ path, delay, duration, own }, index) => {
      const dot = travellers.current[index]!;
      dot.style.offsetPath = `path("${path}")`;
      dot.style.background = own ? "var(--accent)" : "var(--dot)";
      return dot.animate([
        { offsetDistance: "0%", opacity: 1 },
        { offsetDistance: "100%", opacity: 1 },
      ], { delay, duration, easing: EASE });
    });
    return () => animations.forEach((animation) => animation.cancel());
    // A new width alone sends nothing
  }, [phase, cluster.documents]);

  return (
    <div ref={stage} className={`${styles.stage} relative`}>
      <p className={`absolute left-0 top-0 flex h-11 items-center text-[0.9375rem] leading-tight text-ink-2 ${outside ? "max-sm:invisible" : ""}`}>
        {reach[service]}
      </p>
      <div
        ref={app}
        data-outside={outside}
        className={`${styles.app} absolute left-0 top-0 z-10 flex h-11 items-center rounded-lg border-[1.75px] border-ink bg-paper px-2 font-display text-[0.9375rem] font-bold sm:px-4 sm:text-[1.0625rem]`}
      >
        Your app
      </div>

      <div className="h-[3.875rem]" />
      <div ref={frame} className="relative rounded-[14px] outline-[1.5px] outline-(--control)">
        <p className="absolute -top-3 left-3 z-10 bg-paper px-2 text-[0.9375rem] leading-6 text-ink-2 sm:left-5">Kubernetes cluster</p>

        <div className="relative pt-[1.375rem]">
          {/* Two ways to the service, and the service type opens one of them */}
          <span
            aria-hidden="true"
            data-shown={outside}
            className={`${styles.fade} absolute -top-10 left-1/2 h-20 w-[1.75px] -translate-x-1/2 bg-ink forced-color-adjust-none forced-colors:bg-[CanvasText]`}
          />
          <span
            aria-hidden="true"
            data-shown={!outside}
            className={`${styles.fade} ${styles.inside} absolute right-1/2 top-12 h-[1.75px] -translate-y-1/2 bg-ink forced-color-adjust-none forced-colors:bg-[CanvasText]`}
          />
          <div className="relative z-10 mx-auto flex h-13 w-fit flex-col justify-center rounded-lg border-[1.75px] border-ink bg-paper px-1.5 text-center sm:px-6">
            <p className="font-display text-[0.9375rem] font-bold leading-tight sm:text-[1.0625rem]">Service</p>
            <p className="grid font-mono text-[0.8125rem] leading-tight text-ink-2">
              {SERVICE_TYPES.map((type) => (
                <span key={type} aria-hidden={type !== service} className={`${styles.fade} [grid-area:1/1]`} data-shown={type === service}>{type}</span>
              ))}
            </p>
          </div>
        </div>

        <div ref={ways} style={{ height: WAY_HEIGHT }}>
          <svg
            viewBox={`0 0 ${width} ${WAY_HEIGHT}`}
            preserveAspectRatio="none"
            width="100%"
            height={WAY_HEIGHT}
            fill="none"
            aria-hidden="true"
            className="block overflow-visible"
          >
            {PLACES.map((id) => (
              <path
                key={id}
                d={wayDown({ x: width / 2, y: 0 }, { x: columnAt(id, width), y: WAY_END })}
                pathLength={1}
                strokeWidth="1.75"
                className={`${styles.way} stroke-ink`}
                data-shown={reachable && id === primary}
              />
            ))}
          </svg>
        </div>

        <div className="relative grid grid-cols-3">
          {PLACES.map((id) => {
            const instance = instances.find((entry) => entry.id === id);
            return (
              <div key={id} className="grid justify-items-center">
                {instance ? (
                  <div className={`flex w-full justify-center ${phase === "creating" && instance.state === "starting" ? styles.entering : ""}`}>
                    <InstanceDrum
                      primary={id === primary}
                      state={instance.state}
                      documents={instance.documents}
                      filling={phase === "creating" && instance.state === "starting"}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div ref={copies}>
          <CopyLines primary={primary} copies={receiving ? receiving.split(",").map(Number) : []} width={width} />
        </div>

        <ul className="grid grid-cols-3 pb-5 pt-1 text-center">
          {PLACES.map((id) => {
            const instance = instances.find((entry) => entry.id === id);
            if (!instance) return <li key={id} aria-hidden="true" />;
            return (
              <li key={id} className="px-1">
                <p className={`font-display text-[1.0625rem] font-bold leading-tight ${instance.state === "ready" ? "text-ink" : "text-ink-2"}`}>{roleOf(instance, primary)}</p>
                <p className="mt-1 font-mono text-[0.8125rem] leading-[1.35] text-ink"><Name id={id} /></p>
                <p className="mt-0.5 text-[0.875rem] leading-snug text-ink-2">{STORAGE} of storage</p>
              </li>
            );
          })}
        </ul>

        {Array.from({ length: 8 }, (_, index) => (
          <span
            key={index}
            ref={(element) => {
              travellers.current[index] = element;
            }}
            aria-hidden="true"
            className={styles.traveller}
          />
        ))}
      </div>
    </div>
  );
}
