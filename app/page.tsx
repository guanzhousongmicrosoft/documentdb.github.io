import OneDocument from "./components/figures/OneDocument";
import Directions from "./components/home/Directions";
import News from "./components/home/News";
import People from "./components/home/People";
import NavAnchor from "./components/NavAnchor";
import HomePlayground from "./components/playground/HomePlayground";
import QuickStartTabs from "./components/QuickStartTabs";
import StackStory from "./components/stack/StackStory";
import { bootScript } from "./lib/playground/boot";
import { getInitialPlayground } from "./lib/playground/initial";
import { getMetadata } from "./services/metadataService";

export const metadata = getMetadata({
  title: 'DocumentDB - Open Source Document Database',
  description: 'DocumentDB is an MIT-licensed, open-source, MongoDB-compatible document database built on PostgreSQL and governed by the Linux Foundation.',
  path: '/',
});

export default function Home() {
  const initial = getInitialPlayground();
  return (
    <main>
      <div className="wrap pb-16 pt-12 sm:pt-16 lg:pt-20">
        <div className="grid grid-cols-1 items-end gap-x-14 gap-y-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <h1 className="t-display">
            An open-source <span className="block">document database,</span> built on PostgreSQL
          </h1>
          <div className="xl:pb-1.5">
            <p className="t-lead max-w-[34rem]">
              Works with MongoDB drivers and tools. MIT licensed and governed by the Linux Foundation.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <a href="#run-with-docker" className="btn">Run it on your machine</a>
              <NavAnchor link={{ label: "Read the docs", href: "/docs" }} className="link inline-flex min-h-11 items-center font-semibold" />
            </div>
          </div>
        </div>
        <div className="mt-14 lg:mt-[4.5rem]">
          <HomePlayground initial={initial}>
            {/* Draws the opening before the bundles arrive */}
            <script dangerouslySetInnerHTML={{ __html: bootScript(initial.sizes) }} />
          </HomePlayground>
        </div>
      </div>

      <section id="run-with-docker" aria-labelledby="run" className="chapter scroll-mt-[-2.5rem] bg-sunken lg:scroll-mt-[-5rem]">
        <div className="wrap">
          <h2 id="run" className="t-title">Run it on your machine</h2>
          <QuickStartTabs />
        </div>
      </section>

      <section aria-label="One store is one document" className="chapter">
        <div className="wrap"><OneDocument /></div>
      </section>

      <StackStory sizes={initial.sizes} matched={initial.matched} />

      <section className="chapter"><div className="wrap"><Directions /></div></section>
      <section className="chapter bg-sunken"><div className="wrap"><News /></div></section>
      <section className="chapter"><div className="wrap"><People /></div></section>
    </main>
  );
}
