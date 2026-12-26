import { sentenceCase } from "change-case";
import { cache } from "react";
import config from "../../../content.config.json";
import { plainText } from "../../lib/search/buildIndex";
import { getAllSections, getArticleNavigation } from "../../services/articleService";
import { getReferencesGroupedByTypeAndCategory, type ReferencePage } from "../../services/referenceService";

export type DocsPageLink = { title: string; href: string };
export type GuideGroup = { title: string; pages: DocsPageLink[] };
export type ReferenceCategory = { slug: string; title: string; href: string; items: (DocsPageLink & { description: string })[] };
export type ReferenceType = { slug: string; title: string; href: string; count: number; categories: ReferenceCategory[] };

const sectionNames: Record<string, string> = {
  "getting-started": "Get started",
  "documentdb-local": "DocumentDB Local",
  "linux-packages": "Linux packages",
  "kubernetes-operator": "Kubernetes",
  "postgres-api": "PostgreSQL API",
  architecture: "Architecture",
};
export const sectionName = (section: string) => sectionNames[section] ?? sentenceCase(section);

/** Every guide in reading order. A section that arrives with the content and has no place yet gets its own group. */
export const guideGroups = cache((): GuideGroup[] => {
  const pages = (section: string) => getArticleNavigation(section).map(({ title, link }) => ({ title, href: link }));
  const isRelease = ({ title }: DocsPageLink) => /release notes/i.test(title);
  const start = pages("getting-started");
  const placed = Object.keys(sectionNames);
  return [
    { title: sectionName("getting-started"), pages: start.filter((page) => !isRelease(page)) },
    { title: "Run and operate", pages: ["documentdb-local", "linux-packages", "kubernetes-operator"].flatMap(pages) },
    { title: sectionName("postgres-api"), pages: pages("postgres-api") },
    ...getAllSections().filter((section) => !placed.includes(section))
      .map((section) => ({ title: sectionName(section), pages: pages(section) })),
    { title: "Background", pages: [...pages("architecture"), ...start.filter(isRelease)] },
  ].filter((group) => group.pages.length > 0);
});

export const categoryTitle = (category: string) => sentenceCase(category).replace(/^Documentdb/, "DocumentDB");

/** "Aggregation operators", but not "Window operators operators" */
export function categoryHeading(category: string, type: string) {
  const title = categoryTitle(category);
  return /operators$|accumulators$/i.test(title) ? title : `${title} ${type}`;
}

const byName = (a: ReferencePage, b: ReferencePage) => a.name.localeCompare(b.name);

export const referenceTypes = cache((): ReferenceType[] =>
  Object.entries(getReferencesGroupedByTypeAndCategory())
    // Operators first: they are what most readers look up
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([type, categories]) => ({
      slug: type,
      title: sentenceCase(type),
      href: `/docs/reference/${type}`,
      count: Object.values(categories).reduce((sum, items) => sum + items.length, 0),
      categories: Object.entries(categories).sort(([a], [b]) => a.localeCompare(b)).map(([category, items]) => ({
        slug: category,
        title: categoryTitle(category),
        href: `/docs/reference/${type}/${category}`,
        items: [...items].sort(byName).map(({ name, description, reference }) => ({
          title: name,
          description: plainText(description),
          href: `/docs/reference/${type}/${category}/${reference.split("/").at(-1)}`,
        })),
      })),
    })));

/** The file behind a reference page. Its folder is not always the category: some commands sit one level deeper. */
export function referenceFile(type: string, category: string, name: string): string {
  const pages = getReferencesGroupedByTypeAndCategory()[type]?.[category] ?? [];
  return `reference/${pages.find(({ reference }) => reference.split("/").at(-1) === name)?.reference}`;
}

export type Neighbours = { previous?: DocsPageLink; next?: DocsPageLink };

export function neighboursOf(href: string, pages: DocsPageLink[]): Neighbours {
  const at = pages.findIndex((page) => page.href === href);
  return at < 0 ? {} : { previous: pages[at - 1], next: pages[at + 1] };
}

// Guides whose text articleService.ts replaces with its own
const writtenHere = new Set([
  "getting-started/docker", "getting-started/packages", "getting-started/nodejs-setup", "getting-started/python-setup",
  "getting-started/vscode-quickstart", "getting-started/mongo-shell-quickstart", "linux-packages/index", "linux-packages/offline",
]);

/** Where the source of a page can be edited, given its path in this checkout, such as "articles/postgres-api/functions" */
export function editUrl(file: string): string {
  if (writtenHere.has(file.replace(/^articles\//, ""))) {
    return "https://github.com/documentdb/documentdb.github.io/edit/main/app/services/articleService.ts";
  }
  for (const { repository, branch, mappings } of config.sources) {
    const mapping = mappings.find(({ target }) => file.startsWith(`${target}/`));
    if (mapping) return encodeURI(`${repository}/edit/${branch}/${mapping.source}${file.slice(mapping.target.length)}.md`);
  }
  return "https://github.com/documentdb/docs";
}
