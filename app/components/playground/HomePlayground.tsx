"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { InitialPlayground } from "../../lib/playground/initial";
import { questionOf, questions, type Question } from "../../lib/playground/questions";
import NavAnchor from "../NavAnchor";
import Field from "./Field";
import QueryEditor from "./QueryEditor";
import Results from "./Results";
import { usePlayground, type Playground } from "./usePlayground";

const count = new Intl.NumberFormat("en-US");

/** The result as the end of the sentence that the question starts */
function resultOf({ outcome, total }: Playground) {
  if (outcome.rows) return `${outcome.rows.length} groups, ${count.format(outcome.returned.length)} stores`;
  if (outcome.picked && outcome.collection === "stores") return `${count.format(outcome.returned.length)} of ${count.format(total)} stores`;
  // Two sentences would be too long for this line
  return outcome.summary.split(". ")[0];
}

/** `children` sit right after the field. They draw it before React arrives. */
export default function HomePlayground({ initial, children }: { initial: InitialPlayground; children?: ReactNode }) {
  const playground = usePlayground(initial);
  const { title, runId, run } = playground;
  const section = useRef<HTMLElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const current = questionOf(playground.query);
  const result = resultOf(playground);
  // Nothing to announce until the visitor has asked something
  const [announcing, setAnnouncing] = useState(false);

  useEffect(() => {
    const button = window.earlyPress;
    delete window.earlyPress;
    if (button && section.current!.contains(button)) button.click();
  }, []);

  const ask = ({ query, narrow = query }: Question) => {
    setAnnouncing(true);
    run(matchMedia("(max-width: 39.99rem)").matches ? narrow : query);
    // The answer shows in the dots first, so bring them back if they are mostly out of sight
    const box = field.current!.getBoundingClientRect();
    const seen = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0);
    if (seen < box.height * 0.6) top.current!.scrollIntoView({ block: "start" });
  };

  return (
    <section ref={section} aria-labelledby="question">
      <div ref={top} className="flex scroll-mt-20 flex-wrap items-baseline gap-x-5 gap-y-1">
        <h2 id="question" className="t-heading">{title}</h2>
        <div className="flex flex-[1_1_auto] flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="t-heading flex items-baseline gap-2.5">
            <span aria-hidden="true" className="size-[0.5em] shrink-0 -translate-y-[0.06em] rounded-full bg-accent forced-color-adjust-none" />
            {result}
          </p>
          <button
            type="button"
            onClick={() => ask(questions[(questions.findIndex((question) => question === current) + 1) % questions.length])}
            className="btn-quiet shrink-0 text-[0.9375rem] noscript:hidden"
          >
            <span>Next<span className="max-sm:sr-only"> question</span></span>
          </button>
        </div>
      </div>
      <p role="status" className="sr-only">
        {/* A new key per answer, so that two equal answers in a row are both announced */}
        {announcing && <span key={runId}>{title} {result}</span>}
      </p>

      <div ref={field} className="mt-4 sm:mt-5">
        <Field
          playground={playground}
          onOpen={() => {
            setAnnouncing(true);
            answer.current?.scrollIntoView({ block: "nearest" });
          }}
        />
      </div>
      {children}

      <div className="-mx-(--gutter) mt-6 sm:mx-0">
        <QueryEditor playground={playground} onRun={() => setAnnouncing(true)} />
      </div>

      <div className="mt-10 grid gap-x-16 gap-y-10 lg:mt-14 lg:grid-cols-[min(19rem,34%)_minmax(0,1fr)] noscript:lg:grid-cols-1">
        <div className="lg:sticky lg:top-24 lg:self-start noscript:hidden">
          <h3 className="t-subheading">Ask something else</h3>
          <ul className="-mx-3 mt-2 lg:space-y-0.5">
            {questions.map((question) => (
              <li key={question.id}>
                <button
                  type="button"
                  aria-pressed={question === current}
                  onClick={() => ask(question)}
                  className="min-h-11 w-full rounded-lg px-3 py-2 text-left text-ink hover:bg-sunken active:bg-soft aria-pressed:bg-soft aria-pressed:font-semibold forced-colors:aria-pressed:bg-[Highlight] forced-colors:aria-pressed:text-[HighlightText] forced-colors:aria-pressed:forced-color-adjust-none"
                >
                  {question.label}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-pretty text-[0.9375rem] text-ink-2">
            This runs in your browser, on 1,000 of the 41,505 sample stores.{" "}
            <NavAnchor link={{ label: "Run it on your own database", href: "#run-with-docker" }} className="link" />
          </p>
        </div>

        {/* The height covers the five answers, so the page below stays put */}
        <div className="min-h-[27rem] min-w-0 noscript:min-h-0">
          <div ref={answer} className="scroll-mb-56">
            <Results playground={playground} />
          </div>
        </div>
      </div>
    </section>
  );
}
