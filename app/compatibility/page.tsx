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
  title: "What works with DocumentDB | Mongo API compatibility",
  description: `Look up a command, stage, operator or option, or paste a query, and see whether it runs on DocumentDB ${version}: ${share("query")} query operators and ${share("stage")} aggregation stages do. Also: tested drivers and frameworks.`,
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
        Look up a command, stage, operator or option, or paste a query. Every name in the list was run on
        DocumentDB {version}. Below it are the <a href="#drivers" className="link">tested drivers and frameworks</a>.
      </p>
      <div className="mt-8">
        <SupportFinder entries={answers} version={version} examples={examples} />
      </div>

      <section aria-labelledby="drivers" className="mt-28 border-t border-control pt-10">
        <h2 id="drivers" className="t-heading">Tested drivers and frameworks</h2>
        <p className="mt-2 max-w-[62ch] text-ink-2">
          Each one is tested against DocumentDB releases. A result holds only for the versions, runtime and tests shown.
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
