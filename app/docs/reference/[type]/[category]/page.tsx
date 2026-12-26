import { capitalCase } from "change-case";
import { notFound } from "next/navigation";
import pluralize from "pluralize";
import DocsPage from "../../../../components/docs/DocsPage";
import { categoryHeading, referenceTypes } from "../../../../components/docs/library";
import ReferenceList from "../../../../components/docs/ReferenceList";
import { getMetadata, sanitizeMarkdown } from "../../../../services/metadataService";
import { getAllTypeCategoryCombinations, getCategoryDescription } from "../../../../services/referenceService";

type PageProps = { params: Promise<{ type: string; category: string }> };

export const generateStaticParams = async (): Promise<{ type: string; category: string }[]> => {
  return getAllTypeCategoryCombinations();
};

export async function generateMetadata({ params }: PageProps) {
  const { type, category } = await params;
  return getMetadata({
    title: `${capitalCase(category)} ${capitalCase(pluralize(type))} - DocumentDB MQL Reference`,
    description: await sanitizeMarkdown(getCategoryDescription(type, category)),
    path: `/docs/reference/${type}/${category}/`,
    extraKeywords: ["reference", type, category],
  });
}

export default async function ReferenceCategoryPage({ params }: PageProps) {
  const { type, category } = await params;
  const section = referenceTypes().find(({ slug }) => slug === type);
  const shown = section?.categories.filter(({ slug }) => slug === category);
  if (!section || !shown?.length) notFound();
  const description = await sanitizeMarkdown(getCategoryDescription(type, category));
  return (
    <DocsPage
      crumbs={[
        { label: "Documentation", href: "/docs" },
        { label: "Query language", href: "/docs/reference" },
        { label: section.title, href: section.href },
      ]}
    >
      <div className="prose">
        <h1>{categoryHeading(category, type)}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      <ReferenceList sections={[{ title: section.title, href: section.href, categories: shown }]} />
    </DocsPage>
  );
}
