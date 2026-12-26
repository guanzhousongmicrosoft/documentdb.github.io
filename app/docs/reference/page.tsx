import Link from "next/link";
import DocsPage from "../../components/docs/DocsPage";
import { referenceTypes } from "../../components/docs/library";
import ReferenceList from "../../components/docs/ReferenceList";
import { getMetadata, sanitizeMarkdown } from "../../services/metadataService";
import { getReferenceDescription } from "../../services/referenceService";

export async function generateMetadata() {
  return getMetadata({
    title: "DocumentDB MQL Reference",
    description: await sanitizeMarkdown(getReferenceDescription()),
    path: "/docs/reference/",
    extraKeywords: ["reference"],
  });
}

export default async function ReferenceOverview() {
  return (
    <DocsPage crumbs={[{ label: "Documentation", href: "/docs" }]}>
      <div className="prose mb-8">
        <h1>Query language</h1>
        <p>
          You know these names from MongoDB. Each page says whether DocumentDB has it, and how it is written. To see only what
          differs, look at <Link href="/compatibility/#not-supported">what does not work</Link>.
        </p>
      </div>
      <ReferenceList sections={referenceTypes()} filter />
    </DocsPage>
  );
}
