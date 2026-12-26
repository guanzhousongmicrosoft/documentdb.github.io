import MeaningSearch, { type OfferedQuestion } from "../components/ai/MeaningSearch";
import RunIt from "../components/ai/RunIt";
import type { Area } from "../components/ai/StoreMap";
import NavAnchor from "../components/NavAnchor";
import { samples } from "../data/samples";
import { driftScript } from "../lib/ai/drift";
import { holdScript } from "../lib/ai/hold";
import type { StoreText } from "../lib/ai/meaning";
import { MAP } from "../lib/ai/places";
import storeMap from "../lib/ai/storeMap.json";
import { getMetadata } from "../services/metadataService";

export const metadata = getMetadata({
  title: "DocumentDB for AI - Vector Search, RAG, and Embeddings",
  description:
    "Build AI applications with DocumentDB: a Mongo API-compatible document model, native vector search, PostgreSQL reliability, and self-hosted deployment.",
  path: "/ai/",
  extraKeywords: [
    "AI database",
    "vector search",
    "RAG",
    "embeddings",
    "open source vector database",
    "Mongo API compatible",
    "pgvector",
  ],
});

const agentKitUrl = "https://github.com/Azure/documentdb-agent-kit";
const vectorSearchReference = "/docs/reference/operators/aggregation/$vectorsearch/";

const facts = [
  { term: "Index", detail: "HNSW or IVFFlat, to trade recall against size and cost" },
  { term: "Distance", detail: "Cosine, L2 or inner product" },
  { term: "Drivers", detail: "The MongoDB drivers and tools you already use" },
];

const uses = [
  {
    title: "Answers from your own documents",
    text: "Retrieval for chat (RAG): find the passages closest to a question and hand them to the model. The source text and its metadata come back with the score.",
    sampleId: "hotel-agent-ts",
  },
  {
    title: "Product, content and support search",
    text: "Look through products, a knowledge base or past cases without matching the exact words, and narrow the results by metadata in the same query.",
    sampleId: "content-semantic-search-py",
  },
  {
    title: "Memory for an agent",
    text: "Keep dialogue, plans and tool output as documents. The agent recalls what is relevant without reading whole threads again.",
    sampleId: "personal-memory-mcp-ts",
  },
  {
    title: "Following relationships",
    text: "Find the best vector matches, then walk to related documents with $graphLookup in the same pipeline, as deep as you allow.",
    reference: { label: "$graphLookup reference", href: "/docs/reference/operators/aggregation/$graphlookup/" },
  },
];

// The gallery is compiled from its registry at build time, so new vector search samples show up here on their own
const vectorSamples = samples.filter((sample) => sample.tags.includes("Vector Search"));

function useLink(use: (typeof uses)[number]) {
  if (use.reference) return use.reference;
  const sample = samples.find((candidate) => candidate.id === use.sampleId);
  return sample ? { label: `Sample: ${sample.title.split(":")[0]}`, href: sample.githubUrl } : null;
}

const firstSentence = (text: string) => /^.*?[.!?](?=\s+[A-Z]|$)/.exec(text)?.[0] ?? text;

export default function AIPage() {
  return (
    <main>
      <div className="wrap overflow-x-clip pb-20 pt-10 sm:pt-14 lg:pb-28">
        <div className="grid items-end gap-x-14 gap-y-5 xl:grid-cols-[auto_minmax(0,1fr)]">
          <h1 className="t-display">Search by meaning</h1>
          <p className="t-lead max-w-[35rem] xl:pb-1">
            DocumentDB keeps the embedding of a text in the same document as the text. One query finds what is
            closest to a question, even when no word matches.
          </p>
        </div>
        <MeaningSearch
          places={storeMap.places}
          areas={storeMap.areas as Area[]}
          questions={storeMap.questions as OfferedQuestion[]}
          stores={storeMap.stores as unknown as Record<string, StoreText>}
        >
          {/* Before the bundles arrive, this starts the opening and keeps what a visitor asks */}
          <script dangerouslySetInnerHTML={{ __html: `${driftScript(MAP.width, MAP.height)};${holdScript}` }} />
        </MeaningSearch>
      </div>

      <section aria-labelledby="one-document" className="chapter bg-sunken">
        <div className="wrap grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="min-w-0">
            <h2 id="one-document" className="t-title">The text and its meaning in one document</h2>
            <p className="t-lead mt-5 max-w-[34rem]">
              A search returns the document itself, so there is no second database to keep in step with the first.
            </p>
            <dl className="mt-9 border-t border-rule">
              {facts.map(({ term, detail }) => (
                <div key={term} className="grid gap-x-4 border-b border-rule py-3 min-[15rem]:grid-cols-[6rem_minmax(0,1fr)]">
                  <dt className="font-semibold">{term}</dt>
                  <dd className="text-pretty text-ink-2">{detail}</dd>
                </div>
              ))}
            </dl>
          </div>
          <ExampleDocument />
        </div>
      </section>

      <section id="quick-start" aria-labelledby="run" className="chapter">
        <div className="wrap">
          <h2 id="run" className="t-title">Run it on your machine</h2>
          <p className="t-lead mt-5 max-w-[42rem]">
            DocumentDB in Docker, an open embedding model in Ollama, and a short Python script. Four steps take you from
            nothing to a vector search.
          </p>
          <RunIt />
        </div>
      </section>

      <section aria-labelledby="uses" className="chapter bg-sunken">
        <div className="wrap">
          <h2 id="uses" className="t-title">What people build with it</h2>
          <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-x-16 lg:mt-14 lg:grid-cols-2 xl:gap-x-24">
            {uses.map((use) => {
              const link = useLink(use);
              return (
                <div key={use.title} className="border-t border-rule py-6 lg:py-7">
                  <h3 className="t-heading">{use.title}</h3>
                  <p className="mt-1.5 max-w-[36rem] text-pretty text-ink-2">{use.text}</p>
                  {link && <NavAnchor link={link} className="link mt-2 inline-flex min-h-11 items-center" />}
                </div>
              );
            })}
          </div>
          <p className="mt-6 max-w-[46rem] border-t border-rule pt-6 text-[0.9375rem] leading-normal text-pretty text-ink-2 lg:max-w-none lg:pr-[30%]">
            A metadata filter narrows approximate nearest-neighbor results. The filtered fields need an index, you may get fewer
            results than you asked for, and filtered search does not work on sharded
            collections. Read the <NavAnchor link={{ label: "vector search limitations", href: vectorSearchReference }} className="link" />.
          </p>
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
              preview. <NavAnchor link={{ label: "Get Agent-Kit on GitHub", href: agentKitUrl }} className="link" />.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

function ExampleDocument() {
  const key = (name: string) => <><span className="tok-key">{name}</span><span className="tok-mark">: </span></>;
  const text = (value: string) => <span className="tok-string">&quot;{value}&quot;</span>;
  const line = "block pl-[4ch] -indent-[2ch]";
  return (
    <pre
      className="code min-w-0 rounded-2xl border border-rule bg-raised px-5 py-6 whitespace-pre-wrap [overflow-wrap:anywhere] sm:px-8 sm:py-8 xl:text-[1rem] sm:leading-[1.75]"
      aria-label="A document that holds a text, its source and its embedding"
    >
      <code>
        <span className="tok-mark block">{"{"}</span>
        <span className={line}>{key("_id")}{text("handbook-chunk-42")}<span className="tok-mark">,</span></span>
        <span className={line}>{key("text")}{text("Keep each chunk next to its embedding...")}<span className="tok-mark">,</span></span>
        <span className={line}>{key("source")}{text("handbook.pdf")}<span className="tok-mark">,</span></span>
        <span className={line}>
          <span className="rounded bg-soft [box-decoration-break:clone] py-[0.2em]">
            {key("embedding")}
            <span className="tok-mark">[</span><span className="tok-number">0.0213</span><span className="tok-mark">, </span>
            <span className="tok-number">-0.0871</span><span className="tok-mark">, </span>
            <span className="tok-number">0.0456</span><span className="tok-mark">, </span>
            <span className="tok-comment">{"/* ...768 numbers */"}</span><span className="tok-mark">]</span>
          </span>
        </span>
        <span className="tok-mark block">{"}"}</span>
      </code>
    </pre>
  );
}
