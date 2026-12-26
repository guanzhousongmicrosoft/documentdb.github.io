"use client";

import { useState, useSyncExternalStore } from "react";
import type { SearchResults } from "../../lib/search/score";
import NavAnchor from "../NavAnchor";
import PageDots, { matchedPages } from "./PageDots";
import SearchField from "./SearchField";

const links = [
  { label: "Home", href: "/" },
  { label: "Documentation", href: "/docs" },
  { label: "Install DocumentDB", href: "/packages" },
  { label: "Report a broken link", href: "https://github.com/documentdb/documentdb.github.io/issues" },
];

const noChanges = () => () => {};

function readPath() {
  try {
    return decodeURI(window.location.pathname);
  } catch {
    return window.location.pathname;
  }
}

/** The body of the 404 page: the address as a query that finds nothing, and ways to find something */
export default function MissingPage({ count }: { count: number }) {
  // The same file answers every missing address, so the path is known only in the browser
  const path = useSyncExternalStore(noChanges, readPath, () => "…");
  const [results, setResults] = useState<SearchResults | null>(null);

  let caption = `${count} pages on this site. None of them is at this address.`;
  if (results) caption = `${results.total} of ${count} pages match your search.`;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_24rem] xl:gap-x-28">
      <div>
        <h1 className="t-title">Page not found</h1>
        <pre className="mt-8 whitespace-pre-wrap font-mono text-[clamp(1rem,0.8rem+0.9vw,1.5rem)] leading-relaxed [overflow-wrap:anywhere]">
          <code>
            <span className="tok-name">db.pages.</span>
            <span className="tok-operator">findOne</span>
            <span className="tok-mark">{"({\n"}</span>
            {"  "}
            <span className="tok-key">path</span>
            <span className="tok-mark">: </span>
            <span className="tok-string">{JSON.stringify(path)}</span>
            <span className="tok-mark">{"\n})"}</span>
            {"\n"}
            <span className="tok-constant">null</span>
          </code>
        </pre>
        <p className="t-lead mt-6 max-w-[34rem]">The page may have moved, or the address may have a typo.</p>
        <div className="mt-6 max-w-[40rem]">
          <SearchField onResults={setResults} />
        </div>
        <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-1">
          {links.map((link) => (
            <li key={link.href}><NavAnchor link={link} className="link inline-flex min-h-11 items-center" /></li>
          ))}
        </ul>
      </div>
      <figure className="max-w-[24rem]">
        <PageDots count={count} matches={matchedPages(results)} columns={20} className="w-full" />
        <figcaption className="mt-4 text-[0.9375rem] text-ink-2">{caption}</figcaption>
      </figure>
    </div>
  );
}
