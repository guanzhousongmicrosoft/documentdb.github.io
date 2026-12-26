"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { kindOrder, kindWords, type Answer } from "../../compatibility/answers";
import type { SupportKind } from "../../lib/support/types";
import { Name } from "./SupportTable";

const narrow = "(max-width: 47.99rem)";
function subscribe(onChange: () => void) {
  const query = window.matchMedia(narrow);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function Kind({ id, kind, entries }: { id: string; kind: SupportKind; entries: Answer[] }) {
  // A phone would show one long ribbon, so there each kind folds. Without JavaScript all of them stay open.
  const isNarrow = useSyncExternalStore(subscribe, () => window.matchMedia(narrow).matches, () => false);
  const anchor = `${id}-${kind}`;
  const isLinked = useSyncExternalStore(subscribeToHash, () => window.location.hash === `#${anchor}`, () => false);
  const [chosen, setChosen] = useState<boolean>();
  const fold = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (isLinked) fold.current?.scrollIntoView();
  }, [isLinked, isNarrow]);
  const title = <>{kindWords[kind].many} <span className="font-sans text-[0.9375rem] font-normal tracking-normal text-ink-2">{entries.length}</span></>;
  const names = (
    <ul id={anchor} className={`scroll-mt-32 columns-[min(9.5rem,100%)] gap-x-6 [overflow-wrap:anywhere] *:break-inside-avoid *:py-1 md:columns-[12rem] pointer-coarse:*:py-2 ${kind === "option" ? "text-[0.9375rem]" : "font-mono text-[0.875rem] leading-6"}`}>
      {entries.map(({ name, page, note }) => (
        <li key={name}>
          <Name name={name} href={page} />
          {note && <span className="font-sans text-ink-2"><span aria-hidden="true">&thinsp;*</span><span className="sr-only"> (has a note)</span></span>}
        </li>
      ))}
    </ul>
  );
  if (isNarrow) {
    return (
      <details ref={fold} open={chosen ?? isLinked} onToggle={(event) => setChosen(event.currentTarget.open)} className="scroll-mt-20 border-t border-rule last:border-b">
        <summary className="py-3"><h3 className="t-subheading ml-1 inline">{title}</h3></summary>
        <div className="pb-6">{names}</div>
      </details>
    );
  }
  return (
    <section className="grid gap-x-8 gap-y-2 border-t border-rule py-6 md:grid-cols-[22%_minmax(0,1fr)]">
      <h3 className="t-subheading">{title}</h3>
      {names}
    </section>
  );
}

/** Many names of one answer, under their kind. A star marks those with a note. The id goes in front of each kind. */
export default function Directory({ id, entries }: { id: string; entries: Answer[] }) {
  return kindOrder.map((kind) => {
    const some = entries.filter((entry) => entry.kind === kind);
    return some.length > 0 && <Kind key={kind} id={id} kind={kind} entries={some} />;
  });
}
