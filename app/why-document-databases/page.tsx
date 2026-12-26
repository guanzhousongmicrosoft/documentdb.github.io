import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import Markdown from "../components/Markdown";
import StructuredData, { articleStructuredData } from "../components/StructuredData";
import { headingsOf } from "../components/docs/headings";
import OnThisPage from "../components/docs/OnThisPage";
import OneDocument from "../components/figures/OneDocument";
import { getMetadata } from "../services/metadataService";
import { withBasePath } from "../services/sitePath";
import Comparison from "./Comparison";
import Layers from "./Layers";

const pagePath = "/why-document-databases/";
const sourcePath = "content/why-document-databases.md";
const description =
  "Understand when document databases fit, how open-source DocumentDB builds on PostgreSQL, and how APIs, licensing, and hosting shape your choices.";

export const metadata = getMetadata({
  title: "Why Document Databases? History, Benefits, and Trade-offs",
  description,
  path: pagePath,
  type: "article",
});

// The figure belongs to the section on documents. Whoever comes from MongoDB can pass both.
const figureSection = /^(?=## One data model)/m;
const figure = { level: 2 as const, title: "One store is one document", id: "one-store-is-one-document" };

const article = { id: "document-databases" };
const changes = [
  {
    title: "The license",
    text: "MIT. You may run DocumentDB in production, change it, put it into a product that you sell, or offer it as a service.",
    link: { label: "How it differs from the SSPL", href: "#mit-licensing-and-where-sspl-changes-the-calculation" },
  },
  {
    title: "The cost",
    text: "The software is free. You pay for the machines and for the time to look after them.",
    link: { label: "When a hosted database is worth it", href: "#when-managed-hosting-is-the-better-choice" },
  },
  {
    title: "Who runs it",
    text: "You do, on your own servers or in Kubernetes. If you would rather have it run for you, Azure DocumentDB is built on the same open-source core.",
    link: { label: "Compare hosted services", href: "#cloud-providers-and-specialist-database-vendors" },
  },
  {
    title: "The storage",
    text: "Your documents are kept by PostgreSQL, next to any other table, and SQL can read them.",
    link: { label: "What that gives you", href: "#why-postgre-sql-underneath-matters" },
  },
];

// A text diagram, or a table with a row for each thing it compares
const drawnParts = /^(```text\n[\s\S]*?^```$|\|.*\|$(?:\n\|.*\|$)+)/m;

/** Markdown, with its text diagrams drawn and its tables made to fit a phone. The odd parts are what the pattern captured. */
function ArticleText({ content }: { content: string }) {
  return content.split(drawnParts).map((part, index) => {
    if (index % 2 === 0) return part.trim() && <Markdown key={index} content={part} sourcePath={sourcePath} nested />;
    return part.startsWith("|")
      ? <Comparison key={index} source={part} />
      : <Layers key={index} diagram={part.replace(/^```.*$/gm, "")} />;
  });
}

/** First the short answer for people who run MongoDB, then the long article that it draws on */
export default function WhyDocumentDatabasesPage() {
  const content = fs.readFileSync(path.join(process.cwd(), sourcePath), "utf8").replaceAll("\r\n", "\n");
  const title = content.match(/^# (.+)$/m)![1];
  // After the title comes a paragraph that says what a document database is
  const [heading, opening] = content.match(/^# .+\n+(.+\n)/)!;
  const [aboutDocuments, rest] = content.slice(heading.length).split(figureSection);

  return (
    <main className="wrap pb-24 pt-10 sm:pt-14">
      <StructuredData data={articleStructuredData({
        title,
        description,
        path: pagePath,
        breadcrumbs: [
          { name: "Home", path: "/" },
          { name: "Why DocumentDB?", path: pagePath },
        ],
      })} />
      <h1 className="t-title">Why move to DocumentDB?</h1>
      <p className="t-lead mt-5 max-w-[40rem]">You keep your drivers, your queries and your tools. These four things change.</p>
      <dl className="mt-10 max-w-[56rem] border-b border-rule sm:mt-12">
        {changes.map(({ title: change, text, link }) => (
          <div key={change} className="grid gap-x-8 gap-y-1 border-t border-rule py-5 sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="t-subheading">{change}</dt>
            <dd className="text-pretty">
              {text} <a href={link.href} className="link">{link.label}</a>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-6 max-w-[56rem] text-ink-2">
        This is the open-source project. Amazon DocumentDB is a separate product with a similar name.{" "}
        <a href={withBasePath("/blogs/posts/documentdb-name-disambiguation/")} className="link">How the names differ</a>
      </p>
      <p className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href="/#check" className="btn">Check your app</Link>
        <Link href="/docs/getting-started/move-from-mongodb" className="link inline-flex min-h-11 items-center font-semibold">See how to move</Link>
      </p>
      <article aria-labelledby={article.id} className="mt-20 border-t border-rule pt-14 lg:mt-24 lg:pt-20 xl:grid xl:grid-cols-[minmax(0,1fr)_15rem] xl:gap-x-20">
        <div className="min-w-0">
          <h2 className="t-title mb-6 max-w-[15em]" id={article.id}>{title}</h2>
          <Markdown content={opening} sourcePath={sourcePath} nested />
        </div>
        <OnThisPage
          headings={headingsOf(content).filter(({ level }) => level === 2)}
          className="mt-8 xl:col-start-2 xl:row-span-2 xl:row-start-1"
        />
        <div className="mt-10 min-w-0 sm:mt-12">
          <ArticleText content={aboutDocuments} />
          <div id={figure.id} className="my-14 border-y border-rule py-12">
            <OneDocument />
          </div>
          <ArticleText content={rest} />
        </div>
      </article>
      <aside aria-labelledby="try-documentdb" className="mt-20 max-w-[44rem] border-t border-rule pt-8">
        <h2 id="try-documentdb" className="t-subheading">Try it with your own data</h2>
        <p className="mt-2 text-ink-2">Start DocumentDB next to your MongoDB and copy a database into it. Nothing changes on the old side.</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/docs/getting-started/move-from-mongodb" className="btn-quiet">Move from MongoDB</Link>
          <Link href="/packages" className="link inline-flex min-h-11 items-center">Install DocumentDB</Link>
        </div>
      </aside>
    </main>
  );
}
