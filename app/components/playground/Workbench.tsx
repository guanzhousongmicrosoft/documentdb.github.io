"use client";

import { useState, type Ref } from "react";
import { questions } from "../../lib/playground/questions";
import NavAnchor from "../NavAnchor";
import QueryEditor from "./QueryEditor";
import Results from "./Results";
import type { Playground } from "./usePlayground";

const PROBLEM_ID = "query-problem";

function positionOf(text: string, index: number) {
  const before = text.slice(0, index).split("\n");
  return `Line ${before.length}, character ${before[before.length - 1].length + 1}: `;
}

type Props = {
  playground: Playground;
  /** Receives the part with the query and its answer */
  answer?: Ref<HTMLDivElement>;
};

export default function Workbench({ playground, answer }: Props) {
  const { query, answered, problem, run } = playground;
  const current = questions.find((question) => question.query === query);

  // A position only fits the text it was found in, so remember that text
  const [failed, setFailed] = useState({ problem, text: query });
  if (failed.problem !== problem) setFailed({ problem, text: query });
  const invalid = problem !== null && failed.text === query;
  const at = invalid && problem.index !== undefined ? Math.min(problem.index, query.length) : null;

  return (
    <section aria-labelledby="ask" className="grid gap-x-16 gap-y-6 lg:grid-cols-[min(19rem,34%)_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <h2 id="ask" className="t-heading">Ask it something</h2>
        <p className="mt-2 hidden text-ink-2 noscript:block">This is one query and its answer. Turn JavaScript on to write your own here.</p>
        <ul className="-mx-3 mt-2 lg:mt-5 lg:space-y-1 noscript:hidden">
          {questions.map((question) => (
            <li key={question.id}>
              <button
                type="button"
                aria-pressed={question === current}
                onClick={() => run(question.query)}
                className="min-h-11 w-full rounded-lg px-3 py-2 text-left text-ink hover:bg-sunken active:bg-soft aria-pressed:bg-soft aria-pressed:font-semibold lg:min-h-12 forced-colors:aria-pressed:bg-[Highlight] forced-colors:aria-pressed:text-[HighlightText] forced-colors:aria-pressed:forced-color-adjust-none"
              >
                {question.label}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* The height covers the tallest of the five answers, so the page below stays put */}
      <div ref={answer} className="min-h-[64rem] min-w-0 sm:min-h-[55.5rem] noscript:min-h-0">
        <div className="noscript:[&_:is([role=tablist],kbd,.btn)]:hidden">
          <QueryEditor playground={playground} problemId={PROBLEM_ID} problemAt={at} invalid={invalid} />
        </div>
        <div className="mt-3 min-h-12 max-w-[72ch] text-[0.9375rem]">
          <p id={PROBLEM_ID} role="status" className="text-danger">
            {problem && `${at === null ? "" : positionOf(query, at)}${problem.message}`}
          </p>
          {!problem && (
            <p className="text-ink-2">
              {current ? current.note : query !== answered && "You changed the query. Run it to update the answer."}
            </p>
          )}
        </div>
        <div className="mt-6"><Results playground={playground} /></div>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <p className="text-ink-2">This ran in your browser, on 1,000 of the 41,505 sample stores.</p>
          <NavAnchor link={{ label: "Run it on your own database", href: "#run-with-docker" }} className="btn-quiet" />
        </div>
      </div>
    </section>
  );
}
