"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Icon from "../Icon";

const layouts = {
  // Beside the text from 1024px
  section: {
    button: "lg:hidden",
    panel: "lg:block lg:-ml-3 lg:pl-3 lg:sticky lg:top-[3.875rem] lg:max-h-[calc(100dvh-3.875rem)] lg:overflow-y-auto lg:overscroll-contain lg:py-10",
    closed: "max-lg:hidden",
  },
  // Beside the text from 1280px
  page: {
    button: "xl:hidden",
    panel: "xl:block xl:-ml-3 xl:pl-3 xl:sticky xl:top-[3.875rem] xl:max-h-[calc(100dvh-3.875rem)] xl:overflow-y-auto xl:overscroll-contain xl:py-10",
    closed: "max-xl:hidden",
  },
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
export default function DisclosureNav({ label, layout, current, className = "", children }: {
  label: string;
  layout: keyof typeof layouts;
  /** Changes when another entry becomes the current one */
  current: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const { button, panel: panelClass, closed } = layouts[layout];

  useEffect(() => {
    const list = panel.current;
    if (list && getComputedStyle(list).position === "sticky") revealIn(list, list.querySelector("[aria-current]"));
  }, [current]);

  return (
    <nav aria-label={label} className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={`flex min-h-12 w-full items-center justify-between border-b border-rule text-left font-medium noscript:hidden ${button}`}
      >
        {label}
        <Icon name="chevron" className={`h-5 w-5 text-ink-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      <div
        ref={panel}
        id={id}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
        }}
        className={`${panelClass} ${open ? "max-lg:border-b max-lg:border-rule max-lg:py-3" : `${closed} noscript:block`}`}
      >
        {children}
      </div>
    </nav>
  );
}
