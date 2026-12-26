"use client";

import { useEffect, useState } from "react";
import DisclosureNav from "./DisclosureNav";
import type { PageHeading } from "./headings";

/** The page's own contents, with the section being read marked */
export default function OnThisPage({ headings, afterSection, className }: {
  headings: PageHeading[];
  /** On a page that also has the list of its section */
  afterSection?: boolean;
  className?: string;
}) {
  const [current, setCurrent] = useState("");

  useEffect(() => {
    const targets = headings.flatMap(({ id }) => document.getElementById(id) ?? []);
    // The section whose heading was the last to pass a line in the upper part of the window
    const read = () => {
      const line = window.innerHeight * 0.3;
      setCurrent(targets.findLast((target) => target.getBoundingClientRect().top <= line)?.id ?? "");
    };
    const observer = new IntersectionObserver(read, { rootMargin: "-30% 0px -70% 0px" });
    targets.forEach((target) => observer.observe(target));
    // A fast jump can pass a heading without touching the line
    window.addEventListener("scrollend", read);
    return () => {
      observer.disconnect();
      window.removeEventListener("scrollend", read);
    };
  }, [headings]);

  return (
    <DisclosureNav label="On this page" layout="page" afterSection={afterSection} current={current} className={className}>
      <p className="flex min-h-8 items-center text-[0.9375rem] font-semibold max-xl:not-noscript:hidden" aria-hidden="true">On this page</p>
      <ul className="text-[0.9375rem] leading-snug">
        {headings.map(({ id, title, level }) => (
          <li key={id} className={level === 3 ? "pl-4" : ""}>
            <a
              href={`#${id}`}
              aria-current={current === id ? "true" : undefined}
              className={`block py-1.5 [overflow-wrap:anywhere] pointer-coarse:py-2.5 ${current === id ? "text-accent" : "text-ink-2 hover:text-ink"}`}
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
    </DisclosureNav>
  );
}
