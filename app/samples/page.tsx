import { Suspense } from "react";
import CommandSnippet from "../components/CommandSnippet";
import NavAnchor from "../components/NavAnchor";
import { describe } from "../components/samples/gallery";
import SampleGallery from "../components/samples/SampleGallery";
import SampleList from "../components/samples/SampleList";
import { samples } from "../data/samples";
import { getMetadata } from "../services/metadataService";

const repository = "https://github.com/documentdb/documentdb-samples-gallery";

export const metadata = getMetadata({
  title: "Samples Gallery | DocumentDB",
  description: "Finished apps built with DocumentDB that you can clone and run, in Python, Node.js, and TypeScript.",
  path: "/samples/",
});

export default function SamplesPage() {
  const entries = samples.map(describe);
  return (
    <main className="wrap pb-24 pt-10 sm:pt-14">
      <div className="grid gap-x-16 gap-y-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <h1 className="t-title">Finished apps to clone</h1>
          <p className="t-lead mt-4">
            Each one is ready to run, and shown with a document it stores.
          </p>
        </div>
        <div>
          <p className="mb-2.5 text-[0.9375rem] text-ink-2">They all live in one repository.</p>
          <CommandSnippet command={`git clone ${repository}`} label="the command that clones the samples" />
        </div>
      </div>

      <div className="mt-12 lg:mt-16">
        <Suspense
          fallback={
            // The whole list, for the exported page and for visitors without JavaScript
            <div className="grid gap-x-16 gap-y-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
              <noscript><p className="text-[0.9375rem] text-ink-2">Filters need JavaScript. This is the full list.</p></noscript>
              <div className="min-w-0 lg:col-start-2">
                <p className="flex min-h-11 items-center">All {entries.length} samples</p>
                <SampleList entries={entries} />
              </div>
            </div>
          }
        >
          <SampleGallery entries={entries} />
        </Suspense>
      </div>

      <section id="contribute" className="mt-20 grid gap-x-16 gap-y-6 lg:mt-28 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <h2 className="t-heading">Add yours</h2>
        <div className="max-w-[40rem]">
          <ol className="list-decimal space-y-2 pl-5 marker:text-ink-3">
            <li>Put the app in its own folder, with a README that says how to run it.</li>
            <li>Describe it in <code className="font-mono text-[0.9375em]">registry.yml</code>. This page is made from that file.</li>
            <li>Open a pull request. The sample appears here once it is merged.</li>
          </ol>
          <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
            <NavAnchor link={{ label: "Read the contribution guide", href: `${repository}/blob/main/CONTRIBUTING.md` }} className="btn-quiet" />
            <NavAnchor link={{ label: "Open the repository", href: repository }} className="link inline-flex min-h-11 items-center font-semibold" />
          </p>
        </div>
      </section>
    </main>
  );
}
