import NavAnchor from "../NavAnchor";
import { details } from "./details";
import { firstSentence, inSentence, type Entry } from "./gallery";
import SampleDocument from "./SampleDocument";

function Row({ entry: { sample, name, shows, builtWith }, chosen }: { entry: Entry; chosen: string }) {
  const known = details[sample.id];
  const facts = [
    { term: "Shows", value: inSentence(shows.map(({ label }) => label)) },
    { term: "Built with", value: builtWith.join(", ") },
    { term: "Level", value: sample.difficulty },
  ].filter(({ value }) => value);

  return (
    <li className="grid gap-x-12 gap-y-7 border-t border-rule py-9 last:border-b md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:py-11">
      <div className="min-w-0">
        <h2 className="t-heading">{name}</h2>
        <p className="mt-2.5 text-pretty">{known?.summary ?? firstSentence(sample.description)}</p>
        <dl className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1 text-[0.9375rem]">
          {facts.map(({ term, value }) => (
            <div key={term} className="contents">
              <dt className="text-ink-3">{term}</dt>
              <dd className="text-ink-2">{value}</dd>
            </div>
          ))}
        </dl>
        <NavAnchor link={{ label: name, href: sample.githubUrl }} className="link mt-3 inline-flex min-h-11 items-center font-semibold">
          Get the code<span className="sr-only"> for {name}</span>
        </NavAnchor>
      </div>
      {known && <SampleDocument details={known} shows={chosen} />}
    </li>
  );
}

export default function SampleList({ entries, shows = "" }: { entries: Entry[]; shows?: string }) {
  return <ul>{entries.map((entry) => <Row key={entry.sample.id} entry={entry} chosen={shows} />)}</ul>;
}
