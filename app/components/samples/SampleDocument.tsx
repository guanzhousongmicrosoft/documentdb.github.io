import { print, type Token } from "../../lib/playground/print";
import type { Field, SampleDetails } from "./details";

const LINE = 46;

const valueOf = ({ value, dimensions }: Field): Token[] =>
  dimensions === undefined
    ? print(value, LINE, "  ")
    : [{ kind: "mark", text: "[ " }, { kind: "comment", text: `${dimensions.toLocaleString("en-US")} numbers` }, { kind: "mark", text: " ]" }];

/** One document from the data a sample ships with. The fields behind the chosen filter are marked. */
export default function SampleDocument({ details, shows }: { details: SampleDetails; shows: string }) {
  return (
    <figure className="min-w-0">
      <figcaption className="text-[0.9375rem] text-ink-2">
        One document from <span className="font-mono text-[0.875rem]">{details.collection}</span>
      </figcaption>
      <pre className="code mt-2 whitespace-pre-wrap text-[0.875rem] [overflow-wrap:anywhere]">
        <span className="tok-mark block">{"{"}</span>
        {details.fields.map((field) => {
          const marked = shows !== "" && field.shows?.includes(shows);
          return (
            <span
              key={field.key}
              className={`block rounded-sm pl-[4ch] -indent-[2ch] motion-safe:transition-colors motion-safe:duration-200 ${marked ? "bg-soft" : ""}`}
            >
              {marked ? <mark className="bg-transparent font-semibold text-accent">{field.key}</mark> : <span className="tok-key">{field.key}</span>}
              <span className="tok-mark">: </span>
              {valueOf(field).map(({ kind, text }, index) => <span key={index} className={`tok-${kind}`}>{text}</span>)}
              <span className="tok-mark">,</span>
            </span>
          );
        })}
        <span className="tok-mark block pl-[2ch]">…</span>
        <span className="tok-mark block">{"}"}</span>
      </pre>
    </figure>
  );
}
