import { capitalCase } from "change-case";
import { notFound } from "next/navigation";
import pluralize from "pluralize";
import DocsPage from "../../../components/docs/DocsPage";
import { referenceCrumbs, referenceTypes } from "../../../components/docs/library";
import ReferenceList from "../../../components/docs/ReferenceList";
import { getMetadata, sanitizeMarkdown } from "../../../services/metadataService";
import { getTypeDescription } from "../../../services/referenceService";

type PageProps = { params: Promise<{ type: string }> };

export const generateStaticParams = async (): Promise<{ type: string }[]> => [
  { type: "operators" },
  { type: "commands" },
];

export async function generateMetadata({ params }: PageProps) {
  const { type } = await params;
  return getMetadata({
    title: `${capitalCase(pluralize(type))} - DocumentDB MQL Reference`,
    description: await sanitizeMarkdown(getTypeDescription(type)),
    path: `/docs/reference/${type}/`,
    extraKeywords: ["reference", type],
  });
}

export default async function ReferenceTypePage({ params }: PageProps) {
  const { type } = await params;
  const section = referenceTypes().find(({ slug }) => slug === type);
  if (!section) notFound();
  return (
    <DocsPage crumbs={referenceCrumbs()}>
      <div className="prose mb-8">
        <h1>{section.title}</h1>
        <p>{section.title} by category, with their syntax, parameters and examples.</p>
      </div>
      <ReferenceList sections={[section]} filter />
    </DocsPage>
  );
}
