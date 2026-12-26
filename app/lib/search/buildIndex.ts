import fs from "node:fs";
import path from "node:path";
import { sentenceCase } from "change-case";
import matter from "gray-matter";
import { load as loadYaml } from "js-yaml";
import { samples } from "../../data/samples";
import { getAllArticlePaths, getArticleByPath } from "../../services/articleService";
import { getCategoryDescription, getReferencesGroupedByTypeAndCategory } from "../../services/referenceService";
import { githubHeadingAnchor, headingAnchor } from "../docsAnchors";
import { otherNames, sitePages } from "./pages";
import type { SearchPage, SearchSection } from "./types";
import { withApiName } from "../../services/apiName";

/** Old addresses that only say where the content went */
const movedGuides = ["/docs/getting-started/prebuilt-packages/", "/docs/getting-started/vscode-extension-guide/"];

const docsSections: Record<string, string> = {
  "getting-started": "Get started",
  "documentdb-local": "DocumentDB Local",
  "linux-packages": "Linux packages",
  "kubernetes-operator": "Kubernetes",
  "postgres-api": "PostgreSQL API",
};

function inlineText(markdown: string): string {
  return markdown
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    // Argument lists are longer than the sentence that explains the function
    .replace(/`((?:CALL )?[\w.]+)\([^`]{12,}\)`/g, "$1()")
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/\\([\\`*_{}[\]()#+.!|<>$-])/g, "$1")
    .replace(/[`|]|\*\*/g, " ")
    .replace(/\s+/g, " ")
    .replace(/ ([.,;:])/g, "$1")
    .trim();
}

export function plainText(markdown: string): string {
  return inlineText(markdown
    // The header row of a table and the line under it
    .replace(/^[ \t]*\|.*\n[ \t]*\|[ \t:|-]+$/gm, " ")
    .replace(/^\s*>\s?(\[![A-Z]+\])?/gm, " ")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, " "));
}

type Heading = { level: number; title: string; body: string[] };

/** Splits a page at its H2 and H3 headings. Text before the first one is the introduction. */
export function splitSections(markdown: string, anchorFor: (title: string) => string): { text: string; sections: SearchSection[] } {
  const introduction: string[] = [];
  const headings: Heading[] = [];
  let fence = "";
  for (const line of markdown.split("\n")) {
    const marker = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker.startsWith(fence)) fence = "";
      continue;
    }
    if (fence) continue;
    const heading = line.match(/^(#{1,3})\s+(.+?)\s*#*$/);
    if (heading && heading[1].length > 1) headings.push({ level: heading[1].length, title: inlineText(heading[2]), body: [] });
    else if (!heading) (headings.at(-1)?.body ?? introduction).push(line);
  }

  const used = new Set<string>();
  let parent = "";
  const sections = headings.map(({ level, title, body }) => {
    let anchor = anchorFor(title);
    // A repeated heading has a repeated id, and the browser goes to the first one. Its chapter is closer.
    if (used.has(anchor)) anchor = level > 2 ? parent : "";
    else used.add(anchor);
    if (level === 2) parent = anchor;
    return { title, anchor, text: plainText(body.join("\n")) };
  });
  return { text: plainText(introduction.join("\n")), sections };
}

function guidePages(): SearchPage[] {
  return getAllArticlePaths().flatMap(({ section, slug }) => {
    const url = `/docs/${[section, ...slug].join("/")}/`;
    const article = getArticleByPath(section, slug);
    if (!article || movedGuides.includes(url) || article.frontmatter.layout === "coming-soon") return [];
    const { frontmatter, content } = article;
    return {
      title: frontmatter.title ?? section,
      url,
      group: section === "postgres-api" ? "Reference" as const : "Guides" as const,
      path: `${section === "postgres-api" ? "Reference" : "Guides"}, ${docsSections[section] ?? sentenceCase(section)}`,
      description: frontmatter.description ?? "",
      aliases: otherNames[url],
      ...splitSections(content, headingAnchor),
    };
  });
}

const categoryTitle = (category: string) => sentenceCase(category).replace(/^Documentdb/, "DocumentDB");

function referencePages(): SearchPage[] {
  const pages: SearchPage[] = [{
    title: "Query language reference",
    url: "/docs/reference/",
    group: "Reference",
    path: "Reference",
    description: "Every operator and command, with its syntax and examples.",
    aliases: ["MQL"],
  }];
  for (const [type, categories] of Object.entries(getReferencesGroupedByTypeAndCategory())) {
    const typeTitle = sentenceCase(type);
    pages.push({
      title: typeTitle,
      url: `/docs/reference/${type}/`,
      group: "Reference",
      path: "Reference",
      description: `All ${type} by category.`,
    });
    for (const [category, items] of Object.entries(categories)) {
      const label = categoryTitle(category);
      const url = `/docs/reference/${type}/${category}/`;
      pages.push({
        title: `${label} ${type}`,
        url,
        group: "Reference",
        path: `Reference, ${typeTitle}`,
        description: plainText(getCategoryDescription(type, category) ?? ""),
        aliases: otherNames[url],
      });
      for (const item of items) {
        const file = item.reference.split("/").at(-1) ?? item.name;
        const aliases = [...(file.toLowerCase() === item.name.toLowerCase() ? [] : [file]), ...(otherNames[item.name] ?? [])];
        pages.push({
          title: item.name,
          url: `${url}${file}/`,
          group: "Reference",
          path: `Reference, ${typeTitle}, ${label}`,
          description: plainText(item.description),
          ...(aliases.length ? { aliases } : {}),
        });
      }
    }
  }
  return pages;
}

function samplePages(): SearchPage[] {
  return samples.map((sample) => ({
    title: sample.title,
    url: sample.githubUrl,
    group: "Samples",
    path: `Samples, ${sample.language}`,
    description: withApiName(sample.description),
    text: sample.tags.join(", "),
  }));
}

type ExternalPost = { title: string; description?: string; section?: string; tags?: string[]; uri: string };

function postPages(): SearchPage[] {
  const blogs = path.join(process.cwd(), "blogs");
  const pathFor = (section: unknown) => `News, ${section === "announcements" ? "Announcements" : "Blogs"}`;

  const posts = fs.readdirSync(path.join(blogs, "_posts"))
    .filter((file) => file.endsWith(".md"))
    .map((file): SearchPage => {
      const { data, content } = matter(fs.readFileSync(path.join(blogs, "_posts", file), "utf8"));
      return {
        title: data.title,
        // Jekyll drops the date from the file name and numbers headings GitHub's way
        url: `/blogs/posts/${file.replace(/^\d{4}-\d{2}-\d{2}-|\.md$/g, "")}/`,
        group: "News",
        path: pathFor(data.section),
        description: data.description ?? "",
        ...splitSections(content, githubHeadingAnchor),
      };
    });

  const external = loadYaml(fs.readFileSync(path.join(blogs, "_data", "posts.yml"), "utf8")) as ExternalPost[];
  return [
    ...posts.reverse(),
    ...external.map((post): SearchPage => ({
      title: post.title.trim(),
      url: post.uri,
      group: "News",
      path: pathFor(post.section),
      description: plainText(post.description ?? ""),
    })),
  ];
}

function whyDocumentDatabases(): Pick<SearchPage, "text" | "sections"> {
  return splitSections(fs.readFileSync(path.join(process.cwd(), "content", "why-document-databases.md"), "utf8"), headingAnchor);
}

/** Every page of the site, read from the same sources that render them */
export function buildSearchIndex(): SearchPage[] {
  const top = sitePages.map((page) => (page.url === "/why-document-databases/" ? { ...page, ...whyDocumentDatabases() } : page));
  return [...top, ...guidePages(), ...referencePages(), ...samplePages(), ...postPages()];
}

let count: number | undefined;

export function searchPageCount(): number {
  count ??= buildSearchIndex().length;
  return count;
}
