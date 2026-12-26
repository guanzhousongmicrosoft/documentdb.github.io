import type { Nodes, Root } from "mdast";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import { githubHeadingAnchor, headingAnchor } from "../../lib/docsAnchors";

export type PageHeading = { level: 2 | 3; title: string; id: string };

export const textOf = (node: Nodes): string => {
  if ("value" in node) return node.value;
  return "children" in node ? node.children.map(textOf).join("") : "";
};

/**
 * Gives every H2 and H3 an id and returns them in order. The first heading with a
 * name keeps the plain id, because search and other pages link to it; a repeated
 * name gets a number, so the page's own contents can still tell them apart.
 */
export function nameHeadings(tree: Root): PageHeading[] {
  const used = new Set<string>();
  const take = (id: string) => {
    let free = id;
    for (let copy = 2; used.has(free); copy += 1) free = `${id}-${copy}`;
    used.add(free);
    return free;
  };

  const headings = tree.children.flatMap((node) => {
    if (node.type !== "heading" || node.depth < 2 || node.depth > 3) return [];
    const title = textOf(node).trim();
    return [{ node, heading: { level: node.depth as 2 | 3, title, id: take(headingAnchor(title)) } }];
  });
  // Links inside the docs Markdown are written against GitHub's ids, which differ for names like "sortBy"
  for (const { node, heading } of headings) {
    const github = githubHeadingAnchor(heading.title);
    const alias = used.has(github) ? undefined : take(github);
    node.data = { ...node.data, hProperties: { id: heading.id, ...(alias ? { dataAlias: alias } : {}) } };
  }
  return headings.map(({ heading }) => heading);
}

export function headingsOf(markdown: string): PageHeading[] {
  return nameHeadings(remark().use(remarkGfm).parse(markdown));
}
