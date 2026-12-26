import type { ReactNode } from "react";
import RunIt from "../components/ai/RunIt";
import CommandSnippet from "../components/CommandSnippet";
import CodeChange from "../components/move/CodeChange";
import NavAnchor from "../components/NavAnchor";
import { samples } from "../data/samples";
import { highlightQuery } from "../lib/playground/print";
import { getMetadata } from "../services/metadataService";

export const metadata = getMetadata({
  title: "Vector search with DocumentDB, also for Atlas Vector Search users",
  description:
    "Your $vectorSearch queries and the embeddings in your documents stay as they are. See how the index is made in DocumentDB, and run a vector search on your own machine.",
  path: "/ai/",
  extraKeywords: [
    "AI database",
    "vector search",
    "Atlas Vector Search alternative",
    "RAG",
    "embeddings",
    "open source vector database",
    "pgvector",
  ],
});

const agentKitUrl = "https://github.com/Azure/documentdb-agent-kit";
const vectorSearchReference = "/docs/reference/operators/aggregation/$vectorsearch/";

const query = `db.docs.aggregate([
  { $vectorSearch: {
      index: "vector_index",
      path: "embedding",
      queryVector: [0.0213, -0.0871 /* ... */],
      numCandidates: 100,
      limit: 5
  } },
  { $project: {
      text: 1,
      score: { $meta: "vectorSearchScore" }
  } }
])`;

// Lines short enough for a phone
const atlasIndex = `db.docs.createSearchIndex(
  "vector_index",
  "vectorSearch",
  { fields: [{
    type: "vector",
    path: "embedding",
    numDimensions: 768,
    similarity: "cosine"
  }] }
)`;

const index = `db.runCommand({
  createIndexes: "docs",
  indexes: [{
    name: "vector_index",
    key: {
      embedding: "cosmosSearch"
    },
    cosmosSearchOptions: {
      kind: "vector-hnsw",
      dimensions: 768,
      similarity: "COS"
    }
  }]
})`;

const link = (label: string, href: string) => <NavAnchor link={{ label, href }} className="link" />;
const code = (text: string) => <code className="font-mono text-[0.94em] text-ink [overflow-wrap:anywhere]">{text}</code>;

const differences: { title: string; text: ReactNode }[] = [
  {
    title: "Filters",
    text: <>A field in {code("filter")} needs an ordinary index: {code("db.docs.createIndex({ lang: 1 })")}. Filtered search does not work on sharded collections.</>,
  },
  {
    title: "Exact search",
    text: <>{code("exact: true")} is refused. Leave it out and raise {code("numCandidates")} instead.</>,
  },
  {
    title: "Kinds of index",
    text: <>HNSW, as above, or IVFFlat, to trade recall against size and cost. Both compare by cosine, L2 or inner product.</>,
  },
  {
    title: "Text search",
    text: <>Operators of Atlas Search, such as {code("text")} and {code("autocomplete")}, are refused in {code("$search")}. For words, there are {link("text indexes and $text", "/docs/reference/operators/evaluation-query/$text/")}.</>,
  },
];

// The gallery is compiled from its registry at build time, so new vector search samples show up here on their own
const vectorSamples = samples.filter((sample) => sample.tags.includes("Vector Search"));
const firstSentence = (text: string) => /^.*?[.!?](?=\s+[A-Z]|$)/.exec(text)?.[0] ?? text;

export default function AIPage() {
  return (
    <main>
      <div className="wrap pb-20 pt-10 sm:pt-14 lg:pb-28">
        <h1 className="t-title">Vector search</h1>
        <p className="t-lead mt-5 max-w-[42rem]">
          Coming from Atlas Vector Search? Your queries stay as they are, and so do the embeddings in your documents. Only
          the index is made another way.
        </p>
        <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-14 lg:mt-16 lg:grid-cols-2 xl:gap-x-16">
          <section aria-labelledby="query" className="min-w-0">
            <h2 id="query" className="t-heading">The query stays</h2>
            <p className="mt-1.5 mb-5 max-w-[34rem] text-pretty text-ink-2">
              The stage, its fields and the score have the same names. {link("Look up every field", vectorSearchReference)}.
            </p>
            <CommandSnippet command={query} tokens={highlightQuery(query)} label="the vector search query" />
          </section>
          <section aria-labelledby="index" className="min-w-0">
            <h2 id="index" className="t-heading">The index changes</h2>
            <p className="mt-1.5 mb-5 max-w-[34rem] text-pretty text-ink-2">
              DocumentDB has no {code("createSearchIndex")}. An ordinary index of the type {code("cosmosSearch")} takes its place.
            </p>
            <CodeChange title="mongosh" before={atlasIndex} after={index} text={index} button="Copy the new index" />
          </section>
        </div>
        <section aria-labelledby="also" className="mt-20 lg:mt-24">
          <h2 id="also" className="t-heading">Also different</h2>
          <dl className="mt-5 grid gap-x-16 lg:grid-cols-2">
            {differences.map(({ title, text }) => (
              <div key={title} className="border-t border-rule py-5">
                <dt className="t-subheading">{title}</dt>
                <dd className="mt-1 max-w-[36rem] text-pretty text-ink-2">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section id="quick-start" aria-labelledby="run" className="chapter bg-sunken">
        <div className="wrap">
          <h2 id="run" className="t-title">Run it on your machine</h2>
          <p className="t-lead mt-5 max-w-[42rem]">
            DocumentDB in Docker, an open embedding model in Ollama, and a short Python script. Four steps take you from
            nothing to a vector search.
          </p>
          <RunIt />
        </div>
      </section>

      <section id="samples" aria-labelledby="samples-title" className="chapter">
        <div className="wrap">
          <h2 id="samples-title" className="t-title">Apps you can clone and run</h2>
          <p className="t-lead mt-5 max-w-[42rem]">
            Each one stores its embeddings in DocumentDB and queries them with a standard MongoDB driver.
          </p>
          <ul className="mt-10 border-b border-rule lg:mt-14">
            {vectorSamples.map((sample) => {
              const [name, about] = sample.title.split(/: (.*)/);
              return (
                <li key={sample.id} className="group relative grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-1 border-t border-rule py-5 lg:grid-cols-[minmax(0,21.5rem)_minmax(0,1fr)_6.5rem] lg:py-6">
                  <h3 className="t-subheading">
                    <NavAnchor link={{ label: name, href: sample.githubUrl }} className="link after:absolute after:inset-0" />
                  </h3>
                  <div className="min-w-0">
                    {about && <p className="font-semibold text-pretty">{about}</p>}
                    <p className="mt-0.5 text-[0.9375rem] leading-normal text-pretty text-ink-2">{firstSentence(sample.description)}</p>
                  </div>
                  <p className="text-[0.9375rem] text-ink-2 lg:text-right">{sample.language}</p>
                </li>
              );
            })}
          </ul>
          <NavAnchor link={{ label: "Browse all samples", href: "/samples" }} className="link mt-6 inline-flex min-h-11 items-center font-semibold" />

          <div className="mt-20 max-w-[46rem] lg:mt-28">
            <h2 className="t-heading">Teach your coding agent DocumentDB</h2>
            <p className="mt-2 text-pretty text-ink-2">
              Agent-Kit gives Claude Code, Cursor, Codex, Gemini CLI and GitHub Copilot skills for data modeling, indexing and
              vector search, an MCP server, and read-only diagnostics for a local DocumentDB container. It is a public
              preview. {link("Get Agent-Kit on GitHub", agentKitUrl)}.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
