import Beat from "./components/film/Beat";
import Highlights from "./components/film/Highlights";
import Laptop from "./components/film/Laptop";
import LitText from "./components/film/LitText";
import { EditorPicture, OperatorPicture, TracksPicture } from "./components/film/pictures";
import Opening from "./components/film/Opening";
import Reveal from "./components/film/Reveal";
import Organizations from "./components/home/Organizations";
import RunLocally from "./components/home/RunLocally";
import NavAnchor, { type SiteLink } from "./components/NavAnchor";
import TelemetryNote from "./components/TelemetryNote";
import {
  documentdbKubernetesOperatorQuickStartUrl,
  documentdbReleasePageUrl,
  documentdbVsCodeLocalQuickStartDeepLink,
} from "./services/externalLinks";
import type { ShapeName } from "./lib/film/shapes";
import { getMetadata } from "./services/metadataService";
import { documentdbGitHubForks, documentdbGitHubStars, documentdbTscMembers } from "./services/projectStats";

export const metadata = getMetadata({
  title: "DocumentDB - Open Source Document Database",
  description: "DocumentDB is an MIT-licensed, open-source, Mongo API compatible document database built on PostgreSQL and governed by the Linux Foundation.",
  path: "/",
});

type Fact = { title: string; text: string; link?: SiteLink };
type Scene = Fact & { shapes: ShapeName[] };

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

const features: Scene[] = [
  { shapes: ["table"], title: "Document + SQL.", text: "Native BSON support with full PostgreSQL compatibility when you need advanced SQL." },
  { shapes: ["tree"], title: "Rich indexing.", text: "Single-field, multi-key, compound, text, and geospatial indexes, including nested fields." },
  { shapes: ["vectors"], title: "Vector search.", text: "Embeddings and similarity search powered by pgvector.", link: { label: "Explore AI", href: "/ai" } },
  { shapes: ["unlocked", "lock"], title: "Open and secure.", text: "MIT licensed with SCRAM authentication and a lightweight local runtime for development and testing." },
  { shapes: ["foundation"], title: "PostgreSQL foundation.", text: "Proven operations when you need them, with the tools you already trust." },
  { shapes: ["containers"], title: "Open and portable.", text: "Runs locally with Docker, and fits your own infrastructure or cloud." },
];

const operator: Scene[] = [
  { shapes: ["local"], title: "Local clusters", text: "Start on kind or minikube for local Kubernetes development." },
  { shapes: ["globe"], title: "Hybrid and multi-cloud", text: "Use documented AKS, EKS, GKE, and on-prem deployment guides." },
  { shapes: ["failover"], title: "Replication and resilience", text: "Extend to cross-cluster replication, HA, backups, and TLS." },
  { shapes: ["field"], title: "Day-2 operations", text: "Use the kubectl plugin for status, events, and promotion." },
];

const press = [
  { source: "The Register", label: "Microsoft builds open source document database", href: "https://www.theregister.com/2025/01/27/microsoft_builds_open_source_document/" },
  { source: "Hacker News", label: "DocumentDB Open-Source Discussion", href: "https://news.ycombinator.com/item?id=42807210" },
  { source: "Phoronix", label: "Microsoft Announces Open-Source DocumentDB", href: "https://www.phoronix.com/news/Microsoft-OpenSource-DocumentDB" },
  { source: "Business Wire", label: "YugabyteDB Extends Support for DocumentDB", href: "https://www.businesswire.com/news/home/20250520124276/en/YugabyteDB-Extends-Support-for-Document-Databases-With-Postgres-Extension-DocumentDB" },
];

const pictures = [<TracksPicture key="tracks" />, <EditorPicture key="editor" />, <OperatorPicture key="operator" />];

const link = (label: string, href: string) => <NavAnchor link={{ label, href }} className="link" />;
const sideOf = (index: number) => (index % 2 ? "right" : "left");
const row = "grid gap-x-12 gap-y-1 border-t border-rule py-5 lg:grid-cols-2 lg:py-6";
const after = "link inline-flex min-h-11 items-center";

export default function Home() {
  return (
    <main className="film-page">
      <Opening shapes={["database"]}>
        <h1 className="film-title">DocumentDB.</h1>
        <p className="film-lead">A powerful, scalable, Mongo&nbsp;API compatible open-source database built for modern applications.</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <NavAnchor link={{ label: "Get started", href: "/docs/getting-started" }} className="btn px-6 text-[1.125rem]" />
          <NavAnchor link={{ label: "Install & download", href: "/packages" }} className="btn-quiet border-transparent bg-raised px-6 text-[1.125rem]" />
        </div>
      </Opening>

      <Beat shapes={["orbit"]} side="around" screens={1.7}>
        <p className="film-statement">
          <LitText>MIT licensed, built on PostgreSQL, and governed by the Linux Foundation. Not Amazon DocumentDB or an Azure service.</LitText>
        </p>
        <p className="mt-8 text-[1.125rem]">{link("Understand the names", "/blogs/posts/documentdb-name-disambiguation/")}</p>
      </Beat>

      <Beat shapes={["opened"]} side="right" labelledBy="features">
        <h2 id="features" className="film-heading">Document flexibility meets PostgreSQL confidence.</h2>
        <p className="film-text">From CRUD to vector search, all on PostgreSQL.</p>
      </Beat>
      {features.map(({ title, text, shapes, link: more }, i) => (
        <Beat key={title} shapes={shapes} side={sideOf(i)} screens={shapes.length > 1 ? 1.6 : undefined}>
          <h3 className="film-heading">{title}</h3>
          <p className="film-text">{text}</p>
          {more && <p className="mt-4 text-[1.125rem]"><NavAnchor link={more} className={after} /></p>}
        </Beat>
      ))}

      <section id="run-with-docker" aria-labelledby="run">
        <Laptop>
          <h2 id="run" className="film-heading">Run DocumentDB locally.</h2>
          <p className="film-text">One command, with Docker.</p>
        </Laptop>
        <div data-cover className="wrap pt-20 pb-28 lg:pb-40">
          <Reveal>
            <RunLocally />
            <TelemetryNote metrics={false} />
          </Reveal>
          <ul className="mt-12 border-b border-rule">
            <li className={row}>
              <h3 className="text-[1.1875rem] font-[650]">With VS Code</h3>
              <p className="text-pretty text-ink-2">
                The extension creates your local database, generates credentials, and saves a connection. It also needs
                Docker. <a href={documentdbVsCodeLocalQuickStartDeepLink} className="link">Set up in VS Code</a>
              </p>
            </li>
            <li className={row}>
              <h3 className="text-[1.1875rem] font-[650]">With Linux packages</h3>
              <p className="text-pretty text-ink-2">
                Install directly on Linux, without Docker. {link("Linux packages guide", "/docs/getting-started/packages")}
              </p>
            </li>
          </ul>
        </div>
      </section>

      <Beat shapes={["version"]} side="below" labelledBy="new">
        <h2 id="new" className="film-heading">What&apos;s new in 1.0.</h2>
        <p className="film-text">Long-term support, VS Code, and Kubernetes.</p>
      </Beat>
      <div className="py-24 lg:py-36">
        <Reveal cover="center">
          <Highlights items={news.map(({ title, text, link: more }, i) => ({
            title: /[.?!]$/.test(title) ? title : `${title}.`, text, picture: pictures[i],
            link: <NavAnchor link={more!} className="link">Read more<span className="sr-only">: {title}</span></NavAnchor>,
          }))} />
        </Reveal>
        <p className="mt-8 text-center"><NavAnchor link={{ label: "Explore DocumentDB 1.0", href: documentdbReleasePageUrl }} className={after} /></p>
      </div>

      <Beat shapes={["cluster"]} side="below" labelledBy="kubernetes">
        <h2 id="kubernetes" className="film-heading">Run DocumentDB on Kubernetes.</h2>
        <p className="film-text">From kind and minikube to hybrid and multi-cloud deployments.</p>
      </Beat>
      {operator.map(({ title, text, shapes }, i) => (
        <Beat key={title} shapes={shapes} side={sideOf(i)}>
          <h3 className="film-heading">{title}.</h3>
          <p className="film-text">{text}</p>
          {i === operator.length - 1 && (
            <p className="mt-4 flex flex-wrap gap-x-8 text-[1.125rem]">
              <NavAnchor link={{ label: "Read operator overview", href: "/kubernetes-operator" }} className={after} />
              <NavAnchor link={{ label: "Open quick start", href: documentdbKubernetesOperatorQuickStartUrl }} className={after} />
            </p>
          )}
        </Beat>
      ))}

      <Beat shapes={["star"]} labelledBy="open">
        <h2 id="open" className="film-heading">Built in the open.</h2>
        <p className="film-text">
          MIT licensed, active on GitHub with {documentdbGitHubStars} stars and {documentdbGitHubForks} forks, and guided by
          a technical steering committee of {documentdbTscMembers} members from five organizations.
        </p>
        <p className="mt-4 text-[1.125rem]"><NavAnchor link={{ label: "See the project on GitHub", href: "https://github.com/documentdb/documentdb" }} className={after} /></p>
      </Beat>

      <div>
        <div className="wrap pt-24 pb-28 lg:pt-36 lg:pb-40">
          <Reveal><Organizations /></Reveal>
          <section aria-labelledby="press" className="pt-28 lg:pt-44">
            <Reveal><h2 id="press" className="film-heading">In the press</h2></Reveal>
            <ul className="mt-8 border-b border-rule lg:mt-12">
              {press.map(({ source, ...item }, i) => (
                <li key={source}>
                  <Reveal delay={i * 90} className={row}>
                    <span className="text-ink-2">{source}</span>
                    <span className="text-pretty"><NavAnchor link={item} className="link" /></span>
                  </Reveal>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
