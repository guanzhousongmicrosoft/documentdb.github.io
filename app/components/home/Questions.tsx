import type { ReactNode } from "react";
import { documentdbDiscordUrl } from "../../services/externalLinks";
import NavAnchor from "../NavAnchor";

const link = (label: string, href: string) => <NavAnchor link={{ label, href }} className="link" />;

/** What people who run MongoDB ask before they move: the first half about the move, the second about life after it */
const questions: { question: string; answer: ReactNode }[] = [
  {
    question: "Is this Amazon DocumentDB?",
    answer: <>No. Amazon DocumentDB is a managed service of AWS and a separate product. This is an open-source project of the Linux Foundation that you run yourself. Read {link("how the names differ", "/blogs/posts/documentdb-name-disambiguation/")}.</>,
  },
  {
    question: "How long will my app be down?",
    answer: <>As long as the last copy takes, because nothing keeps the two databases in step. That is about two hours for 100 GB. You can {link("copy old documents in advance", "/docs/getting-started/move-from-mongodb#copy-old-documents-in-advance")}, and {link("the guide", "/docs/getting-started/move-from-mongodb#go-live")} goes through the day itself.</>,
  },
  {
    question: "Which drivers work?",
    answer: <>One program gave the same results on MongoDB and on DocumentDB in Node.js, Python, Java, Go, C#, Ruby and PHP. See the {link("tested drivers and their versions", "/compatibility/#drivers")}.</>,
  },
  {
    question: "Do users and passwords come along?",
    answer: <>No. You {link("create them again", "/docs/getting-started/move-from-mongodb#users")}, with the roles DocumentDB has: read everything, or read and write everything. There are no rights for a single database.</>,
  },
  {
    question: "We use Atlas Vector Search. What now?",
    answer: <>The query stays, the index changes. See {link("both side by side", "/ai")}.</>,
  },
  {
    question: "Which version should I run?",
    answer: <>For the trial, the newest release, 1.3: the command in step 2 starts it. For production there is also 1.0, which gets fixes and no new features. 1.0 does not run correctly on data that 1.3 has updated. See {link("how the versions differ", "/v1/")}.</>,
  },
  {
    question: "What does it cost?",
    answer: <>The software is free. You pay for the machines and for the time to look after them.</>,
  },
  {
    question: "What does the license allow?",
    answer: <>It is the MIT license. You may run DocumentDB in production, change it, sell a product with it, or offer it as a service. Read {link("how this differs from the SSPL", "/blogs/posts/documentdb-mit-license/")} of MongoDB.</>,
  },
  {
    question: "We are on Atlas. What becomes our job?",
    answer: <>Backups, monitoring, upgrades and failover. On Kubernetes, the {link("operator", "/kubernetes-operator")} takes the backups and fails over. On your own servers, somebody has to set these up, first of all {link("the backups", "/docs/getting-started/move-from-mongodb#backups")}.</>,
  },
  {
    question: "What replaces my replica set?",
    answer: <>PostgreSQL replicates instead. The {link("operator", "/kubernetes-operator")} for Kubernetes keeps the standbys. DocumentDB in Docker is one server without a second one.</>,
  },
  {
    question: "Do I have to learn PostgreSQL?",
    answer: <>Not for your app. Whoever runs the database will want the basics: {link("packages, settings and upgrades", "/docs/linux-packages")}.</>,
  },
  {
    question: "Does it run without Docker?",
    answer: <>Yes. Install it with apt or dnf from the {link("Linux packages", "/docs/getting-started/packages")}, or add the {link("extension", "/packages?method=postgresql")} to a PostgreSQL you already run.</>,
  },
  {
    question: "Is there a hosted version?",
    answer: <>Yes. Azure DocumentDB is a managed service built on this project.</>,
  },
  {
    question: "Who can I ask?",
    answer: <>{link("The people on Discord", documentdbDiscordUrl)}, or open {link("an issue on GitHub", "https://github.com/documentdb/documentdb/issues")}.</>,
  },
];

export default function Questions() {
  return (
    <>
      <h2 id="questions" className="t-title">Before you move</h2>
      <dl className="mt-8 grid grid-cols-1 gap-x-16 lg:mt-12 lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-7 xl:gap-x-24">
        {questions.map(({ question, answer }) => (
          <div key={question} className="border-t border-rule py-5 last:border-b lg:nth-7:border-b">
            <dt className="t-subheading">{question}</dt>
            <dd className="mt-1.5 text-pretty text-ink-2">{answer}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
