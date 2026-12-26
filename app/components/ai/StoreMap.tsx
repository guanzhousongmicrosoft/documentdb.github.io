"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Answer, StoreText } from "../../lib/ai/meaning";
import { MAP, dotsPath, fitted, labelled, placeQuestion, type Point } from "../../lib/ai/places";
import styles from "./meaning.module.css";

export type Area = { name: string; x: number; y: number; wide: boolean };

type Props = {
  places: Point[];
  areas: Area[];
  answers: Answer[];
  /** The question as asked, or the store whose neighbours are shown */
  label: string;
  /** The store the search started from, if it was one */
  origin: number | null;
  /** The store pointed at in the list */
  pointed: number | null;
  /** The answer belongs to an earlier question than the last one asked */
  stale: boolean;
  storeAt: (index: number) => StoreText | undefined;
  onPoint: (store: number | null) => void;
  onChoose: (store: number) => void;
};

const percent = ({ x, y }: Point) => ({ left: `${(x / MAP.width) * 100}%`, top: `${(y / MAP.height) * 100}%` });
const REACH = 22;
/** From the middle of the question's mark to its words, as in the style sheet */
const MARK = 14;
const PHONE = 600;
/** As many dots may lie under the name of an area on a phone */
const FEW = 3;
const LINE_POINTS = Array.from({ length: 16 }, (_, index) => (index + 1) / 16);

// useLayoutEffect warns during the static render, where it has nothing to do
const useMeasured = typeof window === "undefined" ? useEffect : useLayoutEffect;

export default function StoreMap({ places, areas, answers, label, origin, pointed, stale, storeAt, onPoint, onChoose }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<number | null>(null);
  const everyDot = useMemo(() => dotsPath(places), [places]);
  const start = useMemo(
    () => (origin === null ? placeQuestion(label, answers, places) : labelled(label, places[origin], places, answers.filter(({ store }) => store !== origin))),
    [answers, places, origin, label],
  );
  const lit = answers.filter(({ store }) => store !== origin);

  // The names of areas make way for the question and its answers
  useMeasured(() => {
    const element = frame.current;
    if (!element) return;
    const clear = () => {
      const box = element.getBoundingClientRect();
      // Where the question is going to be: it may still be on its way there
      const words = element.querySelector<HTMLElement>("[data-asked]")!;
      const size = { width: words.offsetWidth, height: words.offsetHeight };
      const label = fitted(start, size, box, MARK, places, new Set(lit.map(({ store }) => places[store])));
      words.dataset.side = label.side;
      words.style.setProperty("--gap", `${label.gap}`);
      words.style.setProperty("--shift", `${label.shift}px`);
      const mark = { x: box.left + (start.x / MAP.width) * box.width, y: box.top + (start.y / MAP.height) * box.height };
      const asked = {
        left: Math.min(box.left + label.box.left, mark.x - MARK),
        right: Math.max(box.left + label.box.right, mark.x + MARK),
        top: Math.min(box.top + label.box.top, mark.y - MARK),
        bottom: Math.max(box.top + label.box.bottom, mark.y + MARK),
      };
      // The answers, and points along the lines to them
      const busy = lit.flatMap(({ store }) => LINE_POINTS.map((share) => ({
        x: box.left + ((start.x + (places[store].x - start.x) * share) / MAP.width) * box.width,
        y: box.top + ((start.y + (places[store].y - start.y) * share) / MAP.height) * box.height,
      })));
      for (const name of element.querySelectorAll<HTMLElement>("[data-area]")) {
        const own = name.getBoundingClientRect();
        const underLabel = own.left < asked.right + 4 && own.right > asked.left - 4 && own.top < asked.bottom && own.bottom > asked.top;
        const crossed = busy.some(({ x, y }) => x > own.left - 4 && x < own.right + 4 && y > own.top - 1 && y < own.bottom + 1);
        // A phone has less room between the groups, so there a name may lie on top of one
        const covers = box.width < PHONE && places.filter(({ x, y }) => {
          const [left, top] = [box.left + (x / MAP.width) * box.width, box.top + (y / MAP.height) * box.height];
          return left > own.left && left < own.right && top > own.top && top < own.bottom;
        }).length > FEW;
        name.toggleAttribute("data-hidden", underLabel || crossed || covers);
      }
    };
    clear();
    const observer = new ResizeObserver(clear);
    observer.observe(element);
    return () => observer.disconnect();
  });

  const nearestDot = (event: React.PointerEvent | React.MouseEvent) => {
    const box = frame.current!.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    let best = -1;
    let least = REACH;
    places.forEach((place, index) => {
      const distance = Math.hypot((place.x / MAP.width) * box.width - x, (place.y / MAP.height) * box.height - y);
      if (distance < least) [best, least] = [index, distance];
    });
    return best < 0 ? null : best;
  };
  const point = (store: number | null) => {
    if (store === tip) return;
    setTip(store);
    onPoint(store);
  };

  const shown = tip ?? pointed;
  // The list already says what a store sells, so only the map needs a tip
  const store = tip === null ? undefined : storeAt(tip);

  return (
    <div
      ref={frame}
      data-stale={stale || undefined}
      className={`${styles.map} ${tip === null ? "" : "cursor-pointer"}`}
      onPointerMove={(event) => event.pointerType !== "touch" && point(nearestDot(event))}
      onPointerLeave={() => point(null)}
      onClick={(event) => {
        const chosen = nearestDot(event);
        if (chosen === null) return;
        point(null);
        onChoose(chosen);
      }}
    >
      <svg
        viewBox={`0 0 ${MAP.width} ${MAP.height}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible"
        role="img"
        aria-label={`A map of ${places.length.toLocaleString("en-US")} dots, one for each sample store. Stores that sell similar things are close together. The ${lit.length} nearest are in the list.`}
      >
        <path id="store-dots" d={everyDot} className={styles.dots} suppressHydrationWarning />
        <g key={`${label}-${origin}`} className={styles.answer}>
          <path d={lit.map(({ store: index }) => `M${start.x} ${start.y}L${places[index].x} ${places[index].y}`).join("")} className={styles.lines} />
          <path d={dotsPath(lit.map(({ store: index }) => places[index]))} className={styles.lit} />
        </g>
        {shown !== null && <path d={dotsPath([places[shown]])} className={styles.pointed} />}
      </svg>
      <div aria-hidden="true" className={styles.names}>
        {areas.map((area) => (
          <span key={area.name} data-area="" className={`${styles.area} ${area.wide ? styles.wide : ""}`} style={percent(area)}>
            {area.name}
          </span>
        ))}
      </div>
      <div aria-hidden="true" className={styles.asked} style={{ ...percent(start), "--gap": start.gap } as CSSProperties}>
        <span className={styles.mark} />
        <span data-asked="" data-side={start.side} className={styles.words}>{label}</span>
      </div>
      {store && tip !== null ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-10 w-max max-w-[17rem] -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-[0.875rem] leading-snug text-paper shadow-menu"
          style={{
            left: `clamp(8.5rem, ${percent(places[tip]).left}, calc(100% - 8.5rem))`,
            ...(places[tip].y > MAP.height * 0.3
              ? { bottom: `calc(${100 - (places[tip].y / MAP.height) * 100}% + 14px)` }
              : { top: `calc(${percent(places[tip]).top} + 14px)` }),
          }}
        >
          <span className="block font-semibold">{store[0]}</span>
          <span className="block opacity-80">{store[2].slice(0, 4).join(", ")}</span>
        </div>
      ) : null}
    </div>
  );
}
