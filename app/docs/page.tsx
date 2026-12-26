import DocsFinder, { type MapArea } from "../components/docs/DocsFinder";
import DocsIndex from "../components/docs/DocsIndex";
import { guideGroups, referenceTypes } from "../components/docs/library";
import NavAnchor from "../components/NavAnchor";
import { startingPoints } from "../lib/search/starts";
import { getArticleContent } from "../services/articleService";
import { getMetadata } from "../services/metadataService";

export function generateMetadata() {
  const { landing } = getArticleContent();
  return getMetadata({
    title: `${landing.title} - DocumentDB`,
    description: landing.description,
    path: "/docs/",
  });
}

export default function Docs() {
  const guides = guideGroups();
  const types = referenceTypes();
  const areas: MapArea[] = [
    { title: "Guides", groups: guides.map(({ title, pages }) => ({ title, pages: pages.map((page) => [page.title, page.href]) })) },
    ...types.map(({ title, categories }): MapArea => ({
      title,
      groups: categories.map((category) => ({ title: category.title, pages: category.items.map((item) => [item.title, item.href]) })),
    })),
  ];
  const everything = guides.map((group) => (group.title !== "Background" ? group : {
    ...group,
    pages: [
      { title: "Why document databases?", href: "/why-document-databases" },
      ...group.pages.map((page) => (page.href === "/docs/architecture" ? { ...page, title: `${page.title} (not written yet)` } : page)),
      { title: "Sample apps", href: "/samples" },
    ],
  }));

  return (
    <main className="wrap pb-24 pt-10 sm:pt-14">
      <DocsFinder
        areas={areas}
        starts={startingPoints.map(({ title, url }) => ({ title, href: url }))}
        note={(
          <>
            This documents the open source project, not the managed services with similar names. Read{" "}
            <NavAnchor link={{ label: "how the names differ", href: "/blogs/posts/documentdb-name-disambiguation/" }} className="link" />.
          </>
        )}
      >
        <h1 className="t-title mb-7">Documentation</h1>
      </DocsFinder>
      <div className="mt-20 border-t border-rule pt-10 lg:mt-24">
        <DocsIndex guides={everything} types={types} />
      </div>
    </main>
  );
}
