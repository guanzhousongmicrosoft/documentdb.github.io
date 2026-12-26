import type { ReactNode } from "react";
import Organizations from "./components/home/Organizations";
import RunLocally from "./components/home/RunLocally";
import NavAnchor, { type SiteLink } from "./components/NavAnchor";
import TelemetryNote from "./components/TelemetryNote";
import {
  documentdbKubernetesOperatorQuickStartUrl,
  documentdbReleasePageUrl,
  documentdbVsCodeLocalQuickStartDeepLink,
} from "./services/externalLinks";
import { getMetadata } from "./services/metadataService";
import { documentdbGitHubForks, documentdbGitHubStars, documentdbTscMembers } from "./services/projectStats";

export const metadata = getMetadata({
  title: "DocumentDB - Open Source Document Database",
  description: "DocumentDB is an MIT-licensed, open-source, Mongo API compatible document database built on PostgreSQL and governed by the Linux Foundation.",
  path: "/",
});

type Fact = { title: string; text: string; link?: SiteLink };

const news: Fact[] = [
  {
    title: "Long-term support or development?",
    text: "How the proposed 1.0 LTS track and the development track differ, and which one fits your team.",
    link: { label: "Long-term support or development?", href: "/blogs/posts/versioning/" },
  },
  {
    title: "DocumentDB extension for Visual Studio Code 1.0",
    text: "Start DocumentDB Local in a few clicks, bring your data, and understand it with Query Insights.",
    link: { label: "DocumentDB extension for Visual Studio Code 1.0", href: "/blogs/posts/documentdb-for-vs-code-1-0/" },
  },
  {
    title: "DocumentDB 1.0 on Kubernetes",
    text: "Operator 1.0.0 is generally available. Deploy and manage DocumentDB clusters declaratively.",
    link: { label: "DocumentDB 1.0 on Kubernetes", href: "/blogs/posts/kubernetes-operator-versioning/" },
  },
];

const features: Fact[] = [
  { title: "Document + SQL.", text: "Native BSON support with full PostgreSQL compatibility when you need advanced SQL." },
  { title: "Rich indexing.", text: "Single-field, multi-key, compound, text, and geospatial indexes, including nested fields." },
  { title: "Vector search.", text: "Embeddings and similarity search powered by pgvector.", link: { label: "Explore AI", href: "/ai" } },
  { title: "Open and secure.", text: "MIT licensed with SCRAM authentication and a lightweight local runtime for development and testing." },
  { title: "PostgreSQL foundation.", text: "Proven operations when you need them, with the tools you already trust." },
  { title: "Open and portable.", text: "Runs locally with Docker, and fits your own infrastructure or cloud." },
];

const operator: Fact[] = [
  { title: "Local clusters", text: "Start on kind or minikube for local Kubernetes development." },
  { title: "Hybrid and multi-cloud", text: "Use documented AKS, EKS, GKE, and on-prem deployment guides." },
  { title: "Replication and resilience", text: "Extend to cross-cluster replication, HA, backups, and TLS." },
  { title: "Day-2 operations", text: "Use the kubectl plugin for status, events, and promotion." },
];

const press = [
  { source: "The Register", label: "Microsoft builds open source document database", href: "https://www.theregister.com/2025/01/27/microsoft_builds_open_source_document/" },
  { source: "Hacker News", label: "DocumentDB Open-Source Discussion", href: "https://news.ycombinator.com/item?id=42807210" },
  { source: "Phoronix", label: "Microsoft Announces Open-Source DocumentDB", href: "https://www.phoronix.com/news/Microsoft-OpenSource-DocumentDB" },
  { source: "Business Wire", label: "YugabyteDB Extends Support for DocumentDB", href: "https://www.businesswire.com/news/home/20250520124276/en/YugabyteDB-Extends-Support-for-Document-Databases-With-Postgres-Extension-DocumentDB" },
];

const link = (label: string, href: string) => <NavAnchor link={{ label, href }} className="link" />;

/** A headline that goes on as a sentence. The change of color stands for the change of size. */
function Headline({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div className="max-w-[26em] text-[clamp(1.625rem,1.25rem+1.5vw,2.5rem)] leading-[1.16] font-[550] tracking-[-0.026em] text-pretty text-ink-3">
      <h2 id={id} className="inline font-[650] text-ink">{title}</h2>{" "}
      <p className="inline">{children}</p>
    </div>
  );
}

const part = "pt-28 lg:pt-44";
const list = "mt-8 border-b border-rule lg:mt-12";
const row = "grid gap-x-12 gap-y-1 border-t border-rule py-5 lg:grid-cols-2 lg:py-6";
const rowTitle = "text-[1.1875rem] font-[650] text-pretty";
const after = "link inline-flex min-h-11 items-center";

export default function Home() {
  return (
    <main className="wrap pb-28 lg:pb-40">
      <section className="pt-16 sm:pt-20 lg:pt-28">
        <h1 className="max-w-[17em] text-[clamp(2.375rem,1.35rem+4vw,4.75rem)] leading-[1.05] font-[650] tracking-[-0.04em] [word-spacing:-0.05em] text-balance text-ink-3">
          <span className="text-ink">DocumentDB.</span> A powerful, scalable, Mongo&nbsp;API compatible open-source database
          built for modern applications.
        </h1>
        <div className="mt-10 flex flex-wrap items-center gap-3 lg:mt-12">
          <NavAnchor link={{ label: "Get started", href: "/docs/getting-started" }} className="btn px-6 text-[1.125rem]" />
          <NavAnchor link={{ label: "Install & download", href: "/packages" }} className="btn-quiet border-transparent bg-sunken px-6 text-[1.125rem]" />
        </div>
        <p className="mt-10 max-w-[44rem] text-pretty text-ink-2 lg:mt-14">
          MIT licensed, built on PostgreSQL, and governed by the Linux Foundation. Not Amazon DocumentDB or an Azure
          service. {link("Understand the names", "/blogs/posts/documentdb-name-disambiguation/")}
        </p>
      </section>

      <section id="run-with-docker" aria-labelledby="run" className={`scroll-mt-20 ${part}`}>
        <Headline id="run" title="Run DocumentDB locally.">One command, with Docker.</Headline>
        <div className="mt-8 lg:mt-12">
          <RunLocally />
          <TelemetryNote metrics={false} />
        </div>
        <ul className={list}>
          <li className={row}>
            <h3 className={rowTitle}>With VS Code</h3>
            <p className="text-pretty text-ink-2">
              The extension creates your local database, generates credentials, and saves a connection. It also needs
              Docker. <a href={documentdbVsCodeLocalQuickStartDeepLink} className="link">Set up in VS Code</a>
            </p>
          </li>
          <li className={row}>
            <h3 className={rowTitle}>With Linux packages</h3>
            <p className="text-pretty text-ink-2">
              Install directly on Linux, without Docker. {link("Linux packages guide", "/docs/getting-started/packages")}
            </p>
          </li>
        </ul>
      </section>

      <section aria-labelledby="new" className={part}>
        <Headline id="new" title="What&apos;s new in 1.0.">Long-term support, VS Code, and Kubernetes.</Headline>
        <ul className={list}>
          {news.map((item) => (
            <li key={item.title} className={row}>
              <h3 className={rowTitle}><NavAnchor link={item.link!} className="hover:underline hover:underline-offset-4" /></h3>
              <p className="text-pretty text-ink-2">{item.text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6"><NavAnchor link={{ label: "Explore DocumentDB 1.0", href: documentdbReleasePageUrl }} className={after} /></p>
      </section>

      <section aria-labelledby="features" className={part}>
        <Headline id="features" title="Document flexibility meets PostgreSQL confidence.">From CRUD to vector search, all on PostgreSQL.</Headline>
        <div className="mt-12 grid gap-x-16 gap-y-10 md:grid-cols-2 lg:mt-20 lg:gap-x-24 lg:gap-y-16">
          {features.map((feature) => (
            <div key={feature.title} className="max-w-[27em] text-[clamp(1.25rem,1.15rem+0.45vw,1.5rem)] leading-[1.32] font-[500] tracking-[-0.014em] text-pretty text-ink-3">
              <h3 className="inline font-[650] text-ink">{feature.title}</h3>{" "}
              <p className="inline">{feature.text}{feature.link && <> <NavAnchor link={feature.link} className="link" /></>}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="kubernetes" className={part}>
        <Headline id="kubernetes" title="Run DocumentDB on Kubernetes.">From kind and minikube to hybrid and multi-cloud deployments.</Headline>
        <dl className={list}>
          {operator.map((item) => (
            <div key={item.title} className={row}>
              <dt className={rowTitle}>{item.title}</dt>
              <dd className="text-pretty text-ink-2">{item.text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 flex flex-wrap gap-x-8">
          <NavAnchor link={{ label: "Read operator overview", href: "/kubernetes-operator" }} className={after} />
          <NavAnchor link={{ label: "Open quick start", href: documentdbKubernetesOperatorQuickStartUrl }} className={after} />
        </p>
      </section>

      <section aria-labelledby="open" className={part}>
        <Headline id="open" title="Built in the open.">
          MIT licensed, active on GitHub with {documentdbGitHubStars} stars and {documentdbGitHubForks} forks, and guided by
          a technical steering committee of {documentdbTscMembers} members from five organizations.
        </Headline>
        <div className="mt-12 lg:mt-20"><Organizations /></div>
        <p className="mt-10"><NavAnchor link={{ label: "See the project on GitHub", href: "https://github.com/documentdb/documentdb" }} className={after} /></p>
      </section>

      <section aria-labelledby="press" className={part}>
        <h2 id="press" className="text-[clamp(1.625rem,1.25rem+1.5vw,2.5rem)] leading-[1.16] font-[650] tracking-[-0.026em]">In the press</h2>
        <ul className={list}>
          {press.map(({ source, ...item }) => (
            <li key={source} className={row}>
              <span className="text-ink-2">{source}</span>
              <span className="text-pretty"><NavAnchor link={item} className="link" /></span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
