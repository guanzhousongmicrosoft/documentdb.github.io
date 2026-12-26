import { Fragment, type ReactNode } from "react";
import NavAnchor from "../NavAnchor";
import { details } from "./details";
import { firstSentence, inline, type Entry } from "./gallery";
import { withApiName } from "../../services/apiName";
import SampleDocument from "./SampleDocument";

function Row({ entry: { sample, name, shows, builtWith }, chosen }: { entry: Entry; chosen: string }) {
  const known = details[sample.id];
  const facts: { term: string; value: ReactNode }[] = [
    {
      term: "Shows",
      value: shows.length > 0 && shows.map(({ id, label }, index) => (
        <Fragment key={id}>
          {index > 0 && ", "}
          {id === chosen
            ? <mark className="rounded-sm bg-soft px-1 font-semibold text-accent">{index > 0 ? inline(label) : label}</mark>
            : index > 0 ? inline(label) : label}
        </Fragment>
      )),
    },
    { term: "Built with", value: builtWith.join(", ") },
    { term: "Level", value: sample.difficulty },
  ].filter(({ value }) => value);

  return (
    <li className="grid gap-x-12 gap-y-7 border-t border-rule py-9 last:border-b md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:py-11">
      <div className="min-w-0">
        <h2 className="t-heading">{name}</h2>
        <p className="mt-2.5 text-pretty">{known?.summary ?? withApiName(firstSentence(sample.description))}</p>
        <dl className="mt-5 grid gap-x-5 gap-y-1 text-[0.9375rem] min-[12rem]:grid-cols-[auto_minmax(0,1fr)]">
          {facts.map(({ term, value }) => (
            <div key={term} className="contents">
              <dt className="text-ink-3 max-[12rem]:not-first:mt-2">{term}</dt>
              <dd className="text-ink-2">{value}</dd>
            </div>
          ))}
        </dl>
        <NavAnchor link={{ label: name, href: sample.githubUrl }} className="link mt-3 inline-flex min-h-11 items-center font-semibold">
          Get the code<span className="sr-only"> for {name}</span>
        </NavAnchor>
      </div>
      {known && <SampleDocument details={known} chosen={shows.find(({ id }) => id === chosen)} />}
    </li>
  );
}

export default function SampleList({ entries, shows = "" }: { entries: Entry[]; shows?: string }) {
  return <ul>{entries.map((entry) => <Row key={entry.sample.id} entry={entry} chosen={shows} />)}</ul>;
}
