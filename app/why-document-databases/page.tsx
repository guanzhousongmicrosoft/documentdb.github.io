import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import Markdown from "../components/Markdown";
import StructuredData, { articleStructuredData } from "../components/StructuredData";
import { headingsOf } from "../components/docs/headings";
import OnThisPage from "../components/docs/OnThisPage";
import OneDocument from "../components/figures/OneDocument";
import { getMetadata } from "../services/metadataService";
import Layers from "./Layers";

const pagePath = "/why-document-databases/";
const sourcePath = "content/why-document-databases.md";
const description =
  "Understand when document databases fit, how open-source DocumentDB builds on PostgreSQL, and how APIs, licensing, and hosting shape your choices.";

// The figure follows the list that introduces nested objects
const afterFigure = "Flexible storage does not mean";

export const metadata = getMetadata({
  title: "Why Document Databases? History, Benefits, and Trade-offs",
  description,
  path: pagePath,
  type: "article",
});

/** Markdown, with its text diagrams drawn. The odd parts are what the pattern captured. */
function ArticleText({ content }: { content: string }) {
  return content.split(/^```text\n([\s\S]*?)^```$/m).map((part, index) => (
    index % 2 === 1
      ? <Layers key={index} diagram={part} />
      : <Markdown key={index} content={part} sourcePath={sourcePath} />
  ));
}

export default function WhyDocumentDatabasesPage() {
  const content = fs.readFileSync(path.join(process.cwd(), sourcePath), "utf8").replaceAll("\r\n", "\n");
  const title = content.match(/^# (.+)$/m)![1];
  const firstSection = content.search(/^## /m);
  const figure = content.indexOf(afterFigure);

  return (
    <main className="wrap pb-24 pt-10 sm:pt-14">
      <StructuredData data={articleStructuredData({
        title,
        description,
        path: pagePath,
        breadcrumbs: [
          { name: "Home", path: "/" },
          { name: "Why document databases?", path: pagePath },
        ],
      })} />
      <article className="xl:grid xl:grid-cols-[minmax(0,1fr)_15rem] xl:gap-x-20">
        <div className="min-w-0 [&_h1]:mb-7 [&_h1]:max-w-[15em] [&_h1]:text-[clamp(min(2.125rem,10.5vw),1.2rem+3.2vw,3.75rem)] [&_h1]:leading-[1.04]">
          <Markdown content={content.slice(0, firstSection)} sourcePath={sourcePath} />
        </div>
        <OnThisPage
          headings={headingsOf(content).filter(({ level }) => level === 2)}
          className="mt-8 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:-mt-10"
        />
        <div className="mt-14 min-w-0 sm:mt-16">
          <ArticleText content={content.slice(firstSection, figure)} />
          <div className="my-14 border-y border-rule py-12">
            <OneDocument inArticle />
          </div>
          <ArticleText content={content.slice(figure)} />
        </div>
      </article>
      <aside aria-labelledby="try-documentdb" className="mt-20 max-w-[44rem] border-t border-rule pt-8">
        <h2 id="try-documentdb" className="t-subheading">Try DocumentDB</h2>
        <p className="mt-2 text-ink-2">Use the quickstart to run DocumentDB locally and try it with your own queries.</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/docs/getting-started" className="btn-quiet">Get started with DocumentDB</Link>
          <Link href="/packages" className="link inline-flex min-h-11 items-center">Install &amp; download</Link>
        </div>
      </aside>
    </main>
  );
}
