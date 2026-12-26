import Link from "next/link";
import SupportFinder from "../components/compatibility/SupportFinder";
import NavAnchor from "../components/NavAnchor";
import { getSupport } from "../lib/support/support";
import type { SupportKind } from "../lib/support/types";
import { getMetadata } from "../services/metadataService";
import { totals, type Answer } from "./answers";
import CompatibilityDashboard from "./CompatibilityDashboard";
import { examples } from "./examples";
import { methodology, reportSource } from "./report";

const { version, checked, entries } = getSupport();
const share = (kind: SupportKind) => {
  const some = entries.filter((entry) => entry.kind === kind);
  return `${totals(some).works} of ${some.length}`;
};

export const metadata = getMetadata({
  title: "What works with DocumentDB | MongoDB compatibility",
  description: `Look up a MongoDB command, stage, operator or option, or paste a query, and see whether it runs on DocumentDB ${version}: ${share("query")} query operators and ${share("stage")} aggregation stages do. Also: tested drivers and frameworks.`,
  path: "/compatibility/",
});

const day = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });

// Only what the page shows goes to the browser
const answers = entries.map(({ name, kind, state, note, message, aliases, page, description }): Answer =>
  ({ name, kind, state, note, message, aliases, page, description: state === "works" && !note ? description : undefined }));

export default function CompatibilityPage() {
  return (
    <main className="wrap pb-24 pt-10 sm:pt-14">
      <h1 className="t-title">What works with DocumentDB</h1>
      <p className="t-lead mt-4 max-w-[56rem]">
        Look up a MongoDB name or paste a query. Every name in the list was run on DocumentDB {version}. To check a whole
        project at once, <Link href="/#check" className="link">drop its folder on the home page</Link>.
      </p>
      <p className="mt-3 max-w-[62ch] text-ink-2">
        The drivers for Node.js, Python, Java, Go, C#, Ruby and PHP{" "}
        <a href="#drivers" className="link">were tested too</a>.
      </p>
      <div className="mt-8">
        <SupportFinder entries={answers} version={version} examples={examples} />
      </div>
      <p className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3">
        <span className="t-subheading">Nothing in your way?</span>
        <Link href="/docs/getting-started/move-from-mongodb#copy-the-data" className="btn">Copy your data</Link>
      </p>

      <section aria-labelledby="drivers" className="mt-28 border-t border-control pt-10">
        <h2 id="drivers" className="t-heading">Tested drivers and frameworks</h2>
        <p className="mt-2 max-w-[62ch] text-ink-2">
          One program ran on MongoDB 8.0.40 and on DocumentDB 1.3.0, with only the connection string changed. It reads and
          writes, joins, makes indexes, uses a transaction and stores a file in GridFS. The results were the same in all
          seven languages: Node.js (driver 8.0.0), Python (4.20.3), Java (5.1.4), Go (2.11.0), C# (3.14.2), Ruby (2.26.2)
          and PHP (2.6.0).
        </p>
        <p className="mt-4 max-w-[62ch] text-ink-2">
          Those below are tested again with new releases of DocumentDB. A result holds only for the versions, runtime and
          tests shown.
        </p>
        <div className="mt-6">
          <CompatibilityDashboard />
          <noscript>
            <p className="text-ink-2">
              The newest results load with JavaScript. Without it, you can{" "}
              <a href={reportSource} className="link">view the report on GitHub</a>.
            </p>
          </noscript>
        </div>
        <p className="mt-2 flex flex-wrap gap-x-6 text-[0.9375rem]">
          <NavAnchor link={{ label: "Test methodology", href: methodology }} className="link inline-flex min-h-11 items-center" />
          <NavAnchor link={{ label: "Source report (JSON)", href: reportSource }} className="link inline-flex min-h-11 items-center" />
        </p>
      </section>

      <p className="mt-16 max-w-[68ch] border-t border-rule pt-6 text-ink-2">
        “Works” means that the server ran it and gave the expected answer. It does not promise the same behaviour in every
        detail. The names were checked on <time dateTime={checked}>{day.format(new Date(checked))}</time>. If your
        DocumentDB answers differently,{" "}
        <NavAnchor link={{ label: "report the difference on GitHub", href: "https://github.com/documentdb/documentdb/issues" }} className="link" />.
      </p>
    </main>
  );
}
