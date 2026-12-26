import type { ReactNode } from "react";
import { documentdbDiscordUrl } from "../../services/externalLinks";
import NavAnchor from "../NavAnchor";

/** The link a whole row leads to: it covers the row, and other links sit above it */
function RowLink({ href, children }: { href: string; children: string }) {
  return <NavAnchor link={{ label: children, href }} className="link after:absolute after:inset-0" />;
}

// Read down the columns: first what people bring, then what they want to know
const directions: { situation: string; answer: ReactNode }[] = [
  {
    situation: "I have a MongoDB app to move",
    answer: <>The <RowLink href="/compatibility/">compatibility report</RowLink> lists the drivers and frameworks tested against each release.</>,
  },
  {
    situation: "I already run PostgreSQL",
    answer: <><RowLink href="/packages?method=postgresql">Install the extension</RowLink> on its own and use documents through SQL, without the gateway.</>,
  },
  {
    situation: "I run everything on Kubernetes",
    answer: <>The <RowLink href="/kubernetes-operator">Kubernetes operator</RowLink> creates clusters and looks after failover, backups and TLS.</>,
  },
  {
    situation: "I’m building search or an agent",
    answer: <>Store embeddings beside the documents they describe and <RowLink href="/ai">search them by similarity</RowLink>.</>,
  },
  {
    situation: "I work in VS Code",
    answer: <><RowLink href="/docs/getting-started/vscode-quickstart">Start a local database from the editor</RowLink>, then browse and query it there.</>,
  },
  {
    situation: "I can’t use Docker",
    answer: <>Install DocumentDB with apt or dnf from the <RowLink href="/docs/getting-started/packages">Linux packages</RowLink>.</>,
  },
  {
    situation: "I want to see a finished app",
    answer: <>Clone one of the <RowLink href="/samples">sample apps</RowLink>, from a product catalog to fraud detection.</>,
  },
  {
    situation: "I’m used to tables",
    answer: <><RowLink href="/why-document-databases">Why document databases</RowLink> compares the two models, trade-offs included.</>,
  },
  {
    situation: "Is this Amazon DocumentDB?",
    answer: <>No, this is a separate open source project. Read <RowLink href="/blogs/posts/documentdb-name-disambiguation/">how the names differ</RowLink>.</>,
  },
  {
    situation: "I have to pick a version",
    answer: <>Compare the <RowLink href="/blogs/posts/versioning/">long-term support and development tracks</RowLink> and how each one upgrades.</>,
  },
  {
    situation: "Something is broken",
    answer: (
      <>
        Search the <RowLink href="https://github.com/documentdb/documentdb/issues">GitHub issues</RowLink> or open one. For a quick question,{" "}
        <NavAnchor link={{ label: "ask on Discord", href: documentdbDiscordUrl }} className="link relative z-10" />.
      </>
    ),
  },
  {
    situation: "I want to contribute",
    answer: <>Read the code, pick up an issue or send a change <RowLink href="https://github.com/documentdb/documentdb">on GitHub</RowLink>.</>,
  },
];

export default function Directions() {
  return (
    <>
      <h2 className="t-title">Start from where you are</h2>
      <dl className="mt-10 grid grid-cols-1 gap-x-16 lg:mt-14 lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-6 xl:gap-x-24">
        {directions.map(({ situation, answer }) => (
          <div key={situation} className="group relative border-t border-rule py-5 last:border-b lg:py-6 lg:nth-6:border-b">
            <dt className="t-heading group-hover:text-accent">{situation}</dt>
            <dd className="mt-1.5 text-pretty text-ink-2">{answer}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
