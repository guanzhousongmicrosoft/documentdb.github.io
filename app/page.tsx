import News from "./components/home/News";
import People from "./components/home/People";
import Questions from "./components/home/Questions";
import CheckStep from "./components/move/CheckStep";
import Apps from "./components/move/Apps";
import ConnectStep, { ConnectText } from "./components/move/ConnectStep";
import CopyStep from "./components/move/CopyStep";
import Dependencies from "./components/move/Dependencies";
import NavAnchor from "./components/NavAnchor";
import Stage from "./components/move/Stage";
import Underneath from "./components/move/Underneath";
import type { ReactNode } from "react";
import { getMetadata } from "./services/metadataService";

export const metadata = getMetadata({
  title: "DocumentDB - Move from MongoDB without rewriting your app",
  description: "DocumentDB is an open-source document database built on PostgreSQL. It speaks the MongoDB wire protocol, so your drivers, queries and tools stay. Check your app, copy your data, and change the connection string.",
  path: "/",
});

function Step({ id, title, text, children }: { id: string; title: string; text: ReactNode; children?: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="border-t border-rule pb-20 pt-10 last:pb-0 lg:pb-32 lg:pt-14 lg:last:min-h-[40rem]">
      <h2 id={`${id}-title`} className="t-title">{title}</h2>
      <p className="t-lead mt-4 max-w-[36rem]">{text}</p>
      {children}
    </section>
  );
}

export default function Home() {
  return (
    <main>
      <Stage
        intro={
          <>
            <h1 className="t-display">Move from MongoDB without rewriting your app</h1>
            <p className="t-lead mt-6 max-w-[36rem]">
              DocumentDB is a document database with an MIT license, built on PostgreSQL. It speaks the MongoDB wire
              protocol, so your drivers, queries and tools stay.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-3">
              <a href="#check" className="btn">Check your app</a>
              <a href="#copy" className="link inline-flex min-h-11 items-center font-semibold">Start with a copy of your data</a>
            </div>
          </>
        }
      >
        <Step id="check" title="1. Check your app" text="Most of what MongoDB apps use works in DocumentDB. Find out about yours before you move anything.">
          <CheckStep><Dependencies /></CheckStep>
        </Step>
        <Step id="copy" title="2. Copy your data" text="Both databases run side by side. Your app keeps using the old one until you say otherwise.">
          <CopyStep />
        </Step>
        <Step id="connect" title="3. Change the connection string" text={<ConnectText />}>
          <ConnectStep />
          <Apps />
        </Step>
        <Step id="back" title="4. Change back if you have to" text="Your MongoDB was only read, so nothing in it has changed. Put the old line back, and the app is where it was.">
          <p className="mt-6 max-w-[62ch]">
            What your app has written to DocumentDB in the meantime comes back with the same two tools, pointed the other
            way. The guide has <NavAnchor link={{ label: "the commands for the way back", href: "/docs/getting-started/move-from-mongodb#go-back" }} className="link" />.
          </p>
        </Step>
      </Stage>
      <section aria-labelledby="questions" className="chapter border-t border-rule"><div className="wrap"><Questions /></div></section>
      <section aria-labelledby="underneath" className="chapter bg-sunken"><div className="wrap"><Underneath /></div></section>
      <section className="chapter"><div className="wrap"><People /></div></section>
      <section className="chapter bg-sunken"><div className="wrap"><News /></div></section>
    </main>
  );
}
