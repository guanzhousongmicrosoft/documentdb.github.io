import Directions from "./components/home/Directions";
import News from "./components/home/News";
import People from "./components/home/People";
import NavAnchor from "./components/NavAnchor";
import HomePlayground from "./components/playground/HomePlayground";
import QuickStartTabs from "./components/QuickStartTabs";
import Stack from "./components/stack/Stack";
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
      <div className="wrap pb-16 pt-8 sm:pt-10 lg:pb-24 lg:pt-12">
        <h1 className="t-display">
          An open-source <span className="inline-block">document database,</span>{" "}
          <span className="lg:block">built on PostgreSQL</span>
        </h1>
        <div className="mt-5 flex flex-wrap items-center gap-x-10 gap-y-5">
          <p className="t-lead max-w-[34rem]">
            Works with MongoDB drivers and tools. MIT licensed and governed by the Linux Foundation.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <a href="#run-with-docker" className="btn">Run locally with Docker</a>
            <NavAnchor link={{ label: "Read the docs", href: "/docs" }} className="link inline-flex min-h-11 items-center font-semibold" />
          </div>
        </div>
        <div className="mt-9 lg:mt-11">
          <HomePlayground initial={initial}>
            {/* Draws the opening before the bundles arrive */}
            <script dangerouslySetInnerHTML={{ __html: bootScript(initial.sizes, initial.matched) }} />
          </HomePlayground>
        </div>
      </div>

      <section id="run-with-docker" aria-labelledby="run" className="chapter scroll-mt-[-2.5rem] bg-sunken lg:scroll-mt-[-5rem]">
        <div className="wrap">
          <h2 id="run" className="t-title">Run locally with Docker</h2>
          <QuickStartTabs />
        </div>
      </section>

      <section aria-labelledby="underneath" className="chapter">
        <div className="wrap">
          <Stack sizes={initial.sizes} matched={initial.matched}>
            <h2 id="underneath" className="t-title">Underneath, it&nbsp;is&nbsp;PostgreSQL</h2>
            <p className="t-lead mt-5 max-w-[34rem]">
              The stores above sit in an ordinary PostgreSQL table. This is everything between them and your app.
            </p>
          </Stack>
        </div>
      </section>

      <section className="chapter"><div className="wrap"><Directions /></div></section>
      <section className="chapter bg-sunken"><div className="wrap"><News /></div></section>
      <section className="chapter"><div className="wrap"><People /></div></section>
    </main>
  );
}
