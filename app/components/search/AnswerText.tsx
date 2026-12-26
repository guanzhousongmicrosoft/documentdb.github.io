import type { ReactNode } from "react";
import { kindsOf, stateLines, type Answer, type NameAnswer, type NameFact } from "../../lib/search/answers";
import { excerpt } from "../../lib/search/highlight";
import type { PreparedIndex } from "../../lib/search/score";
import AnswerMark from "./AnswerMark";

const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** Names are typed as they are, so they look like code. "Capped collections" and "Transactions" are words. */
const typeface = ({ name, facts }: NameAnswer) =>
  facts[0].kind === "option" && /\s|^[A-Z][a-z]+$/.test(name) ? "" : "font-mono text-[0.95em]";

/** What a screen reader says for the whole answer */
export function answerSummary(answer: Answer): string {
  if (answer.type === "error") {
    const { title, cause, fix } = answer.error;
    return `${sentence(title)} Likely cause: ${cause} Do this first: ${fix}`;
  }
  const lines = stateLines(answer).map(({ text, notes }) => [sentence(text), ...notes].join(" "));
  const { facts } = answer;
  return `${answer.name}. ${facts[0].kind === "option" ? "" : `${kindsOf(facts)}. `}${lines.join(" ")}`;
}

/** The mark in a column of its own, so every line of the answer starts at the same edge */
export function Beside({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="flex h-7 shrink-0 items-center">{mark}</div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * Each state with what limits it and what the name is for. `renderExample` stands
 * under the state that it is an example of. Pages and lists show examples differently.
 */
export function NameLines({ answer, heading: Heading, pages, renderExample }: {
  answer: NameAnswer;
  heading: "h2" | "span";
  pages: PreparedIndex["pages"];
  renderExample: (example: string) => ReactNode;
}) {
  const lines = stateLines(answer);
  // One example is enough: the first
  const example = answer.facts.find((fact) => fact.example)?.example;
  return lines.map(({ state, text, facts, notes, messages }, i) => {
    const about = i === 0 ? descriptionOf(facts, pages) : undefined;
    return (
      <Beside key={state} mark={<AnswerMark of={state} />}>
        <div className="flex flex-wrap items-baseline gap-x-3 leading-7">
          {i === 0 ? <Heading className={`font-semibold text-ink ${typeface(answer)}`}>{answer.name}</Heading> : null}
          <p className="font-semibold text-ink">{text}</p>
          {/* With more than one line, each says its kind itself */}
          {lines.length === 1 && facts[0].kind !== "option" ? <p className="text-sm text-ink-2">{kindsOf(facts)}</p> : null}
        </div>
        {notes.map((note) => <p key={note} className="text-ink [overflow-wrap:anywhere]">{note}</p>)}
        {messages.map((message) => (
          <p key={message} className="text-[0.9375rem] text-ink-2">
            The server answers: <span className="font-mono text-[0.92em] [overflow-wrap:anywhere]">{message}</span>
          </p>
        ))}
        {about ? <p className="text-[0.9375rem] text-ink-2">{about}</p> : null}
        {example && facts.some((fact) => fact.example === example) ? renderExample(example) : null}
      </Beside>
    );
  });
}

const Lines = ({ children }: { children: string }) => (
  <pre className="mt-2 whitespace-pre-wrap font-mono text-sm leading-relaxed text-ink">
    {children.split("\n").map((line, i) => {
      const indent = line.search(/\S|$/);
      return (
        // A wrapped line continues further in, so it does not read as a new one
        <span key={i} className="block [overflow-wrap:anywhere]" style={{ paddingLeft: `${indent + 2}ch`, textIndent: "-2ch" }}>
          {line.trimStart()}
        </span>
      );
    })}
  </pre>
);

/** The short form of an answer, as one option of the results list */
export function AnswerText({ answer, pages }: { answer: Answer; pages: PreparedIndex["pages"] }) {
  if (answer.type === "error") {
    const { title, cause, fix, command } = answer.error;
    return (
      <div className="min-w-0 flex-1">
        <Beside mark={<AnswerMark of="error" />}>
          <p className="font-mono font-semibold leading-7 text-ink [overflow-wrap:anywhere]">{title}</p>
          <p className="text-[0.9375rem] text-ink-2"><strong className="font-semibold text-ink">Likely cause</strong> {cause}</p>
          <p className="mt-1.5 text-[0.9375rem] text-ink-2"><strong className="font-semibold text-ink">Do this first</strong> {fix}</p>
          {command ? <Lines>{command}</Lines> : null}
          {command ? <p className="mt-1 text-sm font-medium text-accent">Open to copy this</p> : null}
        </Beside>
      </div>
    );
  }
  return (
    <div className="min-w-0 flex-1 space-y-2">
      <NameLines answer={answer} heading="span" pages={pages} renderExample={(example) => <Lines>{example}</Lines>} />
    </div>
  );
}

/** What the name does, from its reference page */
function descriptionOf(facts: NameFact[], pages: PreparedIndex["pages"]) {
  const page = pages.find(({ page: { url } }) => url === facts[0].url)?.page;
  return page?.url.startsWith("/docs/") ? sentence(excerpt(page.description, [])) : undefined;
}
