import { kindsOf, type Answer, type NameAnswer } from "../../lib/search/answers";
import { highlightQuery } from "../../lib/playground/print";
import type { PreparedIndex } from "../../lib/search/score";
import CommandSnippet from "../CommandSnippet";
import NavAnchor from "../NavAnchor";
import AnswerMark from "./AnswerMark";
import { Beside, NameLines } from "./AnswerText";

type Props = { answer: Answer; pages: PreparedIndex["pages"]; onFollow: () => void };

const shell = /^(docker|mongosh|curl|sudo|psql|kubectl|npm|pip|python3?|export|openssl|apt|dnf|systemctl|journalctl)\b/;

/** Where a name leads: its reference pages, or the list of everything that was tried */
function namePages({ name, facts }: NameAnswer) {
  const urls = [...new Set(facts.map(({ url }) => url))];
  return urls.map((href) => {
    if (!href.startsWith("/docs/")) return { href, label: "What works with DocumentDB" };
    // Two kinds of one name can have a page each
    return { href, label: urls.length > 1 ? `${kindsOf(facts.filter(({ url }) => url === href))} reference` : `${name} reference` };
  });
}

/** The full answer on the search page, where a command can be copied */
export default function AnswerBlock({ answer, pages, onFollow }: Props) {
  if (answer.type === "error") {
    const { title, cause, fix, command, page } = answer.error;
    return (
      <section aria-label="Answer" className="mb-12">
        <Beside mark={<AnswerMark of="error" />}>
          <h2 className="font-mono text-[1.125rem] font-semibold leading-7 [overflow-wrap:anywhere]">{title}</h2>
          <h3 className="mt-3 font-semibold">Likely cause</h3>
          <p className="text-ink-2">{cause}</p>
          <h3 className="mt-3 font-semibold">Do this first</h3>
          <p className="text-ink-2">{fix}</p>
          {command ? <div className="mt-3"><CommandSnippet command={command} label="Command" tokens={shell.test(command) ? undefined : highlightQuery(command)} /></div> : null}
          {page ? <NavAnchor link={{ label: page.label, href: page.url }} onClick={onFollow} className="link mt-2 inline-flex min-h-11 items-center" /> : null}
        </Beside>
      </section>
    );
  }
  return (
    <section aria-label="Answer" className="mb-12 space-y-3">
      <NameLines
        answer={answer}
        heading="h2"
        pages={pages}
        renderExample={(example) => (
          <div className="mt-3">
            <CommandSnippet command={example} label={`${answer.name} example`} tokens={highlightQuery(example)} />
          </div>
        )}
      />
      <div className="pl-7">
        <ul className="flex flex-wrap gap-x-6">
          {namePages(answer).map(({ href, label }) => (
            <li key={href}><NavAnchor link={{ href, label }} onClick={onFollow} className="link inline-flex min-h-11 items-center" /></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
