import { Suspense } from "react";
import NavAnchor from "../components/NavAnchor";
import SearchResultsPage from "../components/search/SearchResultsPage";
import { searchPageCount } from "../lib/search/buildIndex";
import { startingPoints } from "../lib/search/starts";
import { getMetadata } from "../services/metadataService";

export const metadata = getMetadata({
  title: "Search - DocumentDB",
  description: "Search the DocumentDB guides, operator and command reference, samples, and news.",
  path: "/search/",
  noindex: true,
});

/** In the exported HTML until the query can be read from the address, and all there is without JavaScript */
function BrowseInstead() {
  return (
    <div className="max-w-[44rem]">
      <noscript>
        <p className="t-lead">Search needs JavaScript. You can still browse everything from here.</p>
      </noscript>
      <ul className="mt-4 divide-y divide-rule">
        {[
          { label: "All documentation", href: "/docs" },
          { label: "Operators and commands", href: "/docs/reference" },
          ...startingPoints.map((start) => ({ label: start.title, href: start.url })),
        ].map((link) => (
          <li key={link.href}>
            <NavAnchor link={link} className="link inline-flex min-h-11 items-center" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function SearchPage() {
  return (
    <main className="wrap min-h-[70vh] pb-24 pt-10 sm:pt-14">
      <h1 className="t-title mb-6">Search</h1>
      <Suspense fallback={<BrowseInstead />}>
        <SearchResultsPage count={searchPageCount()} />
      </Suspense>
    </main>
  );
}
