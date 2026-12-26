"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { steps } from "../../lib/closest";
import { loadSearch } from "../../lib/search/client";
import { withBasePath } from "../../services/sitePath";
import NavAnchor, { type SiteLink } from "../NavAnchor";
import SearchField from "../search/SearchField";

const links: SiteLink[] = [
  { label: "Home", href: "/" },
  { label: "Documentation", href: "/docs" },
  { label: "Install DocumentDB", href: "/packages" },
  { label: "Report a broken link", href: "https://github.com/documentdb/documentdb.github.io/issues" },
];

const noChanges = () => () => {};

function decoded(path: string) {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

const partsOf = (path: string) => decoded(path).toLowerCase().split("/").filter(Boolean);

/** The page whose address ends almost like this one. Of several, the one whose folders fit best. */
function meantPage(path: string, pages: { title: string; url: string }[]): SiteLink | null {
  const wanted = partsOf(path);
  const name = wanted.at(-1);
  if (!name) return null;
  let best: { page: { title: string; url: string }; away: number } | null = null;
  for (const page of pages) {
    const parts = page.url.startsWith("/") ? partsOf(page.url) : [];
    const last = parts.at(-1);
    if (!last) continue;
    const letters = steps(name, last);
    if (letters > Math.max(1, Math.floor(last.length / 4))) continue;
    const strange = wanted.slice(0, -1).filter((part) => !parts.includes(part)).length;
    const away = letters + strange / 10;
    if (!best || away < best.away) best = { page, away };
  }
  return best && { label: best.page.title, href: best.page.url };
}

/** The body of the 404 page: the address as a query that finds nothing, and ways to find something */
export default function PageNotFound() {
  // The same file answers every missing address, so the path is known only in the browser
  const path = useSyncExternalStore(noChanges, () => decoded(window.location.pathname), () => "…");
  const [meant, setMeant] = useState<SiteLink | null>(null);

  useEffect(() => {
    let gone = false;
    const base = withBasePath("/").replace(/\/$/, "");
    const address = window.location.pathname;
    loadSearch().then(({ index }) => {
      if (!gone) setMeant(meantPage(address.startsWith(`${base}/`) ? address.slice(base.length) : address, index.pages.map(({ page }) => page)));
    }, () => {});
    return () => {
      gone = true;
    };
  }, []);

  return (
    <>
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
      <p className="t-lead mt-6 max-w-[40rem]" role="status">
        {meant ? <>Did you mean <NavAnchor link={meant} className="link font-semibold" />?</> : "The page may have moved, or the address may have a typo."}
      </p>
      <div className="mt-6 max-w-[40rem]">
        <SearchField />
      </div>
      <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-1">
        {links.map((link) => (
          <li key={link.href}><NavAnchor link={link} className="link inline-flex min-h-11 items-center" /></li>
        ))}
      </ul>
    </>
  );
}
