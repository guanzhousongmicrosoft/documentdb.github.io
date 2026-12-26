import AgentPrompts from "../../components/campaign/AgentPrompts";
import { agentKitUrl } from "../../components/campaign/promptContent";
import NavAnchor from "../../components/NavAnchor";
import Stack from "../../components/stack/Stack";
import { getInitialPlayground } from "../../lib/playground/initial";
import { getMetadata } from "../../services/metadataService";
import { withBasePath } from "../../services/sitePath";

const title = "DocumentDB - The Open-Source Document Database built on PostgreSQL";
const description = "Try Agent-Kit with a prompt. Build a working app on DocumentDB, the MIT-licensed document database built on PostgreSQL.";

export const metadata = {
  ...getMetadata({ title, description, path: "/campaigns/landing/" }),
  robots: { index: false, follow: false },
};

export default function LandingPage() {
  const { sizes, matched } = getInitialPlayground();
  return (
    <main>
      <section aria-labelledby="hero-heading" className="wrap pb-20 pt-10 sm:pt-14 lg:pb-28">
        <h1 id="hero-heading" className="t-display max-w-[11em]">The open-source document database built on PostgreSQL</h1>
        <p className="t-lead mt-6 max-w-[42rem]">
          Give your coding agent one of these prompts. With the skills
          of <NavAnchor link={{ label: "Agent-Kit", href: agentKitUrl }} className="link" />, a public preview, it starts DocumentDB
          on your computer, builds the app on it, and tests that it works.
        </p>
        <h2 className="sr-only">Prompts</h2>
        <div className="mt-10 lg:mt-14">
          <AgentPrompts />
        </div>
      </section>

      <section aria-labelledby="inside" className="chapter bg-sunken">
        <div className="wrap">
          <Stack sizes={sizes} matched={matched}>
            <h2 id="inside" className="t-title xl:text-[2.75rem]">Documents on&nbsp;top, PostgreSQL underneath</h2>
            <div className="mt-5 max-w-[36rem] space-y-4 text-pretty text-ink-2">
              <p>
                Document databases keep profiles, product catalogs and AI records close to the application&apos;s data model.
                Nested fields and changing attributes do not need a table for every shape.
              </p>
              <p>
                DocumentDB combines BSON documents and selected compatible driver operations with PostgreSQL&apos;s mature
                database foundation and an MIT license. Start locally, test real queries and compatibility, then choose
                self-hosting or managed operations.
              </p>
              <p>
                <a href={withBasePath("/why-document-databases/")} className="link">Why are there so many document databases?</a>
              </p>
            </div>
          </Stack>
        </div>
      </section>

      <section aria-labelledby="yourself" className="wrap py-16 lg:py-24">
        <h2 id="yourself" className="t-heading">Set it up yourself</h2>
        <p className="mt-2 max-w-[36rem] text-pretty text-ink-2">No agent needed. Run one command with Docker, or install the Linux packages.</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <a href={withBasePath("/docs/getting-started/")} data-campaign-link="primary" className="btn-quiet">Get it running</a>
          <a href={withBasePath("/packages/")} data-campaign-link="secondary" className="link inline-flex min-h-11 items-center">Choose your deployment</a>
        </div>
      </section>
    </main>
  );
}
