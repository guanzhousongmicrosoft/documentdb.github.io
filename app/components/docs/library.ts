import { sentenceCase } from "change-case";
import { cache } from "react";
import config from "../../../content.config.json";
import { plainText } from "../../lib/search/buildIndex";
import { getAllSections, getArticleNavigation, moveGuidePath } from "../../services/articleService";
import { getReferencesGroupedByTypeAndCategory, type ReferencePage } from "../../services/referenceService";

export type DocsPageLink = { title: string; href: string };
export type GuideGroup = { title: string; pages: DocsPageLink[] };
export type ReferenceItem = DocsPageLink & {
  description: string;
  /** Its page exists to say that DocumentDB does not have it */
  unsupported?: boolean;
};
export type ReferenceCategory = { slug: string; title: string; href: string; items: ReferenceItem[] };
export type ReferenceType = { slug: string; title: string; href: string; count: number; categories: ReferenceCategory[] };

const sectionNames: Record<string, string> = {
  "getting-started": "Get started",
  "documentdb-local": "DocumentDB Local",
  "linux-packages": "Linux packages",
  "kubernetes-operator": "Kubernetes",
  "postgres-api": "PostgreSQL API",
  architecture: "Architecture",
};
const sectionName = (section: string) => sectionNames[section] ?? sentenceCase(section);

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

export const groupId = (title: string) => title.toLowerCase().replace(/\s+/g, "-");

/** The way to a guide: the documentation, then the group that lists it, also in the sidebar */
export function guideCrumbs(href: string): { label: string; href: string }[] {
  const group = guideGroups().find(({ pages }) => pages.some((page) => page.href === href));
  const overview = group?.pages.find((page) => ["/docs/getting-started", "/docs/postgres-api"].includes(page.href))?.href;
  return [
    { label: "Documentation", href: "/docs" },
    ...(group && overview !== href ? [{ label: group.title, href: overview ?? `/docs#${groupId(group.title)}` }] : []),
  ];
}

/** The way to a page of the reference. Each part is left out by the page it names. */
export const referenceCrumbs = (...inner: { label: string; href: string }[]) =>
  [{ label: "Documentation", href: "/docs" }, { label: "Query language", href: "/docs/reference" }, ...inner];

export const categoryTitle = (category: string) => sentenceCase(category).replace(/^Documentdb/, "DocumentDB");

/** "Aggregation operators", but not "Window operators operators" */
export function categoryHeading(category: string, type: string) {
  const title = categoryTitle(category);
  return /operators$|accumulators$/i.test(title) ? title : `${title} ${type}`;
}

// A bare first word is a name only when the sentence calls it one: "Move an unsharded collection" starts with its verb
const opening = /^(?:The (?=`?[$\w[\]]+`? )|(?=`?\$)|(?=\w+ (?:operators?|stage|commands?) ))`?[$\w[\]]+`?(?: (?:query|accumulator|window|positional|all positional))*(?: operators?| opertor| stage| commands?| command)?(?: in (?:the|an) aggregation (?:pipeline|framework)| in DocumentDB)? /i;

/** A list of names needs no "The $match stage in the aggregation pipeline is used to" before every entry */
export function shortDescription(description: string): string {
  const rest = description.replace(opening, "").replace(/^is used to |^is (?=used )/, "");
  return rest[0].toUpperCase() + rest.slice(1).replace(/(?<![.!?])$/, ".");
}

const unsupported = / DocumentDB does not support it\.?$/i;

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
          // The list says so in front of the description
          description: shortDescription(plainText(description).replace(unsupported, "")),
          ...(unsupported.test(description) ? { unsupported: true } : {}),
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
  if (file === "articles/getting-started/move-from-mongodb") {
    return `https://github.com/documentdb/documentdb.github.io/edit/main/${moveGuidePath}`;
  }
  if (writtenHere.has(file.replace(/^articles\//, ""))) {
    return "https://github.com/documentdb/documentdb.github.io/edit/main/app/services/articleService.ts";
  }
  for (const { repository, branch, mappings } of config.sources) {
    const mapping = mappings.find(({ target }) => file.startsWith(`${target}/`));
    if (mapping) return encodeURI(`${repository}/edit/${branch}/${mapping.source}${file.slice(mapping.target.length)}.md`);
  }
  return "https://github.com/documentdb/docs";
}
