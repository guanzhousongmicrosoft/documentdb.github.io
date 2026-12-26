"use client";

import { useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import type { SearchResults } from "../../lib/search/score";
import { withBasePath } from "../../services/sitePath";
import NavAnchor from "../NavAnchor";
import SearchField from "../search/SearchField";
import { nameFont } from "./rows";

/** `pages` are names and addresses in reading order */
export type MapGroup = { title: string; pages: [title: string, href: string][] };
export type MapArea = { title: string; groups: MapGroup[] };

type Start = { title: string; href: string };
type Pointed = { href: string; title: string; x: number; y: number };

const useBrowserLayoutEffect = typeof window === "undefined" ? () => {} : useLayoutEffect;

const pathOf = (url: string) => url.split("#")[0].replace(/\/$/, "");

function Dot({ href, lit, pointed }: { href: string; lit: boolean; pointed: boolean }) {
  return (
    <a href={withBasePath(href)} data-page={href} tabIndex={-1} className="flex h-4 w-4 items-center justify-center">
      <span
        className={`rounded-full transition-[width,height,background-color] duration-200 ${lit || pointed ? "bg-accent" : "bg-(--dot)"} ${
          pointed ? "h-4 w-4" : lit ? "h-[0.6875rem] w-[0.6875rem]" : "h-[0.4375rem] w-[0.4375rem]"}`}
      />
    </a>
  );
}

/** Names the dot being pointed at, above it and inside the map */
function Label({ pointed, width }: { pointed: Pointed; width: number }) {
  const label = useRef<HTMLDivElement>(null);
  useBrowserLayoutEffect(() => {
    const element = label.current;
    if (!element) return;
    const half = element.offsetWidth / 2;
    const left = Math.max(0, Math.min(pointed.x - half, width - half * 2));
    element.style.transform = `translate(${left}px, ${pointed.y - element.offsetHeight - 6}px)`;
  });
  return (
    <div ref={label} className={`pointer-events-none absolute left-0 top-0 z-10 whitespace-nowrap rounded-lg border border-rule bg-raised px-2.5 py-1 font-medium shadow-menu ${nameFont(pointed.title)}`}>
      {pointed.title}
    </div>
  );
}

/** Search beside a map of the documentation. Every page is a dot, and the ones that answer the search turn blue. */
export default function DocsFinder({ areas, starts, children, note }: { areas: MapArea[]; starts: Start[]; children: ReactNode; note: ReactNode }) {
  const router = useRouter();
  const map = useRef<HTMLDivElement>(null);
  const touched = useRef<string | null>(null);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [pointed, setPointed] = useState<Pointed | null>(null);
  const [width, setWidth] = useState(0);

  const names = useMemo(() => new Map(areas.flatMap((area) =>
    area.groups.flatMap((group) => group.pages.map(([title, href]) => [href, title] as const)))), [areas]);
  const lit = useMemo(() => {
    if (!results) {
      const first = starts.map(({ href }) => pathOf(href));
      // A category stands for all of its pages
      return new Set([...names.keys()].filter((href) => first.some((start) => href === start || (start.startsWith("/docs/reference/") && href.startsWith(`${start}/`)))));
    }
    const found = results.groups.flatMap(({ pages }) => pages.map(({ page }) => pathOf(page.url)));
    return new Set(found.filter((href) => names.has(href)));
  }, [results, starts, names]);

  const point = useCallback((href: string | null) => {
    const dot = href ? map.current?.querySelector<HTMLElement>(`[data-page="${CSS.escape(href)}"]`) : null;
    const title = href ? names.get(href) : undefined;
    if (!href || !dot || !title || !map.current) {
      setPointed(null);
      return;
    }
    const frame = map.current.getBoundingClientRect();
    const box = dot.getBoundingClientRect();
    setWidth(frame.width);
    setPointed({ href, title, x: box.left - frame.left + box.width / 2, y: box.top - frame.top });
  }, [names]);

  const showResults = useCallback((found: SearchResults | null) => {
    setResults(found);
    setPointed(null);
  }, []);

  const pageAt = (event: { target: EventTarget }) =>
    (event.target instanceof Element ? event.target.closest<HTMLElement>("[data-page]")?.dataset.page : undefined) ?? null;

  const onPointerOver = (event: PointerEvent) => {
    if (event.pointerType !== "touch") point(pageAt(event));
  };
  const onPointerDown = (event: PointerEvent) => {
    touched.current = event.pointerType === "touch" ? pointed?.href ?? "" : null;
  };
  const onClick = (event: MouseEvent) => {
    const href = pageAt(event);
    if (!href || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    // A finger covers several dots, so the first tap says which one it hit
    if (touched.current !== null && touched.current !== href) point(href);
    else router.push(href);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-y-12 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-x-12 xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] xl:gap-x-16">
      <div>
        {children}
        <SearchField placeholder="Search guides, operators, errors" onResults={showResults} />
        <h2 className="mt-9 font-semibold">Start here</h2>
        <ul className="mt-1.5" onPointerLeave={() => point(null)}>
          {starts.map(({ title, href }) => (
            <li key={href} onPointerEnter={(event) => event.pointerType === "mouse" && point(pathOf(href))}>
              <NavAnchor link={{ label: title, href }} className="link inline-flex min-h-9 items-center pointer-coarse:min-h-11" />
            </li>
          ))}
        </ul>
        <p className="mt-8 max-w-[30rem] text-[0.9375rem] leading-normal text-ink-2">{note}</p>
      </div>

      <figure className="min-w-0">
        <figcaption className="mb-5 text-[0.9375rem] text-ink-2 lg:pt-1.5">
          <p role="status">
            {results
              ? `${lit.size} of ${names.size} pages match.`
              : <>Each dot is one of {names.size} pages. The <strong className="font-semibold text-accent">blue</strong> ones are under “Start here”.<span className="pointer-fine:hidden"> Tap a dot for its name, and again to open the page.</span></>}
          </p>
        </figcaption>
        <div
          ref={map}
          aria-hidden="true"
          className="relative"
          onPointerOver={onPointerOver}
          onPointerLeave={(event) => event.pointerType !== "touch" && point(null)}
          onPointerDown={onPointerDown}
          onClick={onClick}
        >
          {areas.map((area, index) => (
            <div key={area.title} className={index ? "mt-5" : ""}>
              <p className="mb-1 font-semibold">{area.title}</p>
              <div className="flex flex-wrap sm:block sm:columns-2 sm:gap-x-8 lg:columns-1 xl:columns-2">
                {area.groups.map((group) => (
                  <div key={group.title} className="contents break-inside-avoid sm:grid sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-x-2 sm:py-[0.1875rem]">
                    <span className="hidden text-sm leading-tight text-ink-2 sm:block">{group.title}</span>
                    <span className="contents sm:flex sm:flex-wrap sm:content-start sm:pt-px">
                      {group.pages.map(([, href]) => (
                        <Dot key={href} href={href} lit={lit.has(href)} pointed={pointed?.href === href} />
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {pointed ? <Label pointed={pointed} width={width} /> : null}
        </div>
      </figure>
    </div>
  );
}
