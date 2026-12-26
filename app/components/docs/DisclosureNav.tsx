"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Icon from "../Icon";

// Folded away, both lists share one row: the section on the left and the page on
// the right. Each opens over the text below that row. Where the text is so large
// that half a row cannot hold a label, each has a row of its own.
const layouts = {
  // Beside the text from 1024px
  section: {
    nav: "max-lg:relative max-lg:z-20",
    button: "w-full min-[21rem]:w-[calc(50%-0.5rem)] lg:hidden",
    panel: "lg:block lg:-ml-3 lg:pl-3 lg:sticky lg:top-[3.875rem] lg:max-h-[calc(100dvh-3.875rem)] lg:overflow-y-auto lg:overscroll-contain lg:py-10",
    open: "max-lg:absolute max-lg:inset-x-0 max-lg:top-full max-lg:max-h-[min(32rem,70dvh)] max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:rounded-b-xl max-lg:border max-lg:border-t-0 max-lg:border-rule max-lg:bg-raised max-lg:px-4 max-lg:py-3 max-lg:shadow-menu",
    closed: "max-lg:hidden",
    more: "hidden lg:block",
  },
  // Beside the text from 1280px
  page: {
    nav: "max-xl:relative max-xl:z-20",
    button: "w-full xl:hidden",
    panel: "xl:block xl:-ml-3 xl:pl-3 xl:sticky xl:top-[3.875rem] xl:max-h-[calc(100dvh-3.875rem)] xl:overflow-y-auto xl:overscroll-contain xl:py-10",
    open: "max-xl:absolute max-xl:inset-x-0 max-xl:top-full max-xl:max-h-[min(32rem,70dvh)] max-xl:overflow-y-auto max-xl:overscroll-contain max-xl:rounded-b-xl max-xl:border max-xl:border-t-0 max-xl:border-rule max-xl:bg-raised max-xl:px-4 max-xl:py-3 max-xl:shadow-menu",
    closed: "max-xl:hidden",
    more: "hidden xl:block",
  },
};

// The page's list, in the row that the section's list has begun
const besideSection = {
  nav: "max-lg:min-[21rem]:-mt-12 max-lg:min-[21rem]:pointer-events-none max-lg:*:pointer-events-auto noscript:mt-0!",
  button: "max-lg:min-[21rem]:ml-auto max-lg:min-[21rem]:w-[calc(50%-0.5rem)]",
};

/** Moves only the list, never the page, and only when the marked item is out of sight */
export function revealIn(list: HTMLElement, item: Element | null) {
  if (!item) return;
  const frame = list.getBoundingClientRect();
  const box = item.getBoundingClientRect();
  if (box.top >= frame.top + 24 && box.bottom <= frame.bottom - 24) return;
  list.scrollTop += box.top - frame.top - (frame.height - box.height) / 2;
}

/**
 * A list of links that stays beside the text on a wide screen and folds away above
 * it on a narrow one. There is one copy of the list in the page either way.
 */
export default function DisclosureNav({ label, layout, afterSection = false, current, className = "", children }: {
  label: string;
  layout: keyof typeof layouts;
  /** Follows the list of the section, and shares its row on a small screen */
  afterSection?: boolean;
  /** Changes when another entry becomes the current one */
  current: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const classes = layouts[layout];

  useEffect(() => {
    const list = panel.current;
    if (list && getComputedStyle(list).position === "sticky") revealIn(list, list.querySelector("[aria-current]"));
  }, [current]);

  useEffect(() => {
    if (!open) return;
    const list = panel.current;
    if (list) revealIn(list, list.querySelector("[aria-current]"));
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        if (list?.contains(document.activeElement)) nav.current?.querySelector("button")?.focus();
      } else if (event.target instanceof Node && nav.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <nav
      ref={nav}
      aria-label={label}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      className={`print:hidden ${classes.nav} ${afterSection ? besideSection.nav : ""} ${open ? "max-xl:z-30!" : ""} ${className}`}
    >
      {/* This list can be longer than a hundred links, and the link at the top of the page stops before it */}
      {layout === "section" && <a href="#page-text" className="skip-link">Skip to the text</a>}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={`flex min-h-12 items-center justify-between gap-2 border-b border-rule text-left font-medium noscript:hidden ${classes.button} ${afterSection ? besideSection.button : ""}`}
      >
        <span className="leading-tight min-[21rem]:truncate">{label}</span>
        <Icon name="chevron" className={`h-5 w-5 shrink-0 text-ink-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      <div
        ref={panel}
        id={id}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
        }}
        className={`${classes.panel} ${open ? classes.open : `${classes.closed} noscript:block`}`}
      >
        {children}
        {/* Sits in the space below a short list, and over the end of the window while there is more */}
        <div aria-hidden="true" className={`pointer-events-none sticky -bottom-10 -mb-10 h-10 bg-paper mask-t-from-20% ${classes.more}`} />
      </div>
    </nav>
  );
}
