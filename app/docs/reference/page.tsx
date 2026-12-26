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
        <p>Operators and commands by name, with their syntax, parameters and examples.</p>
      </div>
      <ReferenceList sections={referenceTypes()} filter />
    </DocsPage>
  );
}
