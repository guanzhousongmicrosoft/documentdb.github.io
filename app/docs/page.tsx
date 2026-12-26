import DocsIndex, { FirstGuides } from "../components/docs/DocsIndex";
import { guideGroups, referenceTypes } from "../components/docs/library";
import NavAnchor from "../components/NavAnchor";
import SearchField from "../components/search/SearchField";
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
  const [start, ...guides] = guideGroups();
  const others = guides.map((group) => (group.title !== "Background" ? group : {
    ...group,
    pages: [
      { title: "Why document databases?", href: "/why-document-databases" },
      ...group.pages.map((page) => (page.href === "/docs/architecture" ? { ...page, title: `${page.title} (not written yet)` } : page)),
      { title: "Sample apps", href: "/samples" },
    ],
  }));

  return (
    <main className="wrap pb-24 pt-10 sm:pt-14">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-y-12 lg:grid-cols-[minmax(24rem,1fr)_minmax(0,1.5fr)] lg:gap-x-12 xl:gap-x-24">
        <div>
          <h1 className="t-title mb-7 max-[13rem]:text-[11vw]">Documentation</h1>
          <SearchField />
          <p className="mt-6 max-w-[30rem] text-[0.9375rem] leading-normal text-ink-2">
            This documents the open source project, not the managed services with similar names. Read{" "}
            <NavAnchor link={{ label: "how the names differ", href: "/blogs/posts/documentdb-name-disambiguation/" }} className="link" />.
          </p>
        </div>
        <div className="lg:pt-3">
          <FirstGuides start={start} />
        </div>
      </div>
      <div className="mt-12 border-t border-rule pt-10 lg:mt-16">
        <DocsIndex guides={others} types={referenceTypes()} />
      </div>
    </main>
  );
}
