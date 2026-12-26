import NavAnchor from "../components/NavAnchor";
import { getMetadata } from "../services/metadataService";
import CompatibilityDashboard from "./CompatibilityDashboard";
import { methodology, reportSource } from "./report";

export const metadata = getMetadata({
  title: "Integration Compatibility | DocumentDB",
  description: "See which drivers and frameworks have been tested against DocumentDB releases, with scenario coverage and links to the latest test runs.",
  path: "/compatibility/",
});

export default function CompatibilityPage() {
  return (
    <main className="wrap pb-24 pt-10 sm:pt-14">
      <h1 className="t-title">Tested drivers and frameworks</h1>
      <p className="t-lead mt-4">
        Each one is tested against DocumentDB releases. A result holds only for the versions, runtime and tests shown.
      </p>
      <div className="mt-7 lg:mt-8">
        <CompatibilityDashboard />
        <noscript>
          <p className="text-ink-2">
            The newest results load with JavaScript. Without it, you can{" "}
            <a href={reportSource} className="link">view the report on GitHub</a>.
          </p>
        </noscript>
      </div>
      <p className="mt-4 flex flex-wrap gap-x-6 text-[0.9375rem]">
        <NavAnchor link={{ label: "Test methodology", href: methodology }} className="link inline-flex min-h-11 items-center" />
        <NavAnchor link={{ label: "Source report (JSON)", href: reportSource }} className="link inline-flex min-h-11 items-center" />
      </p>
    </main>
  );
}
