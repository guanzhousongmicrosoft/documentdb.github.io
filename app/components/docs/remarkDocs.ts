import type { Blockquote, Nodes, Root } from "mdast";
import { nameHeadings } from "./headings";

const marker = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/;

/** GitHub's "> [!NOTE]" at the start of a quote says what kind of note it is */
function readKind(quote: Blockquote) {
  const first = quote.children[0];
  if (first?.type !== "paragraph") return;
  const text = first.children[0];
  const kind = text?.type === "text" ? text.value.match(marker)?.[1] : undefined;
  if (!kind || text.type !== "text") return;
  text.value = text.value.replace(marker, "");
  if (!text.value) first.children.shift();
  if (first.children[0]?.type === "break") first.children.shift();
  if (!first.children.length) quote.children.shift();
  quote.data = { ...quote.data, hProperties: { dataKind: kind.toLowerCase() } };
}

function visit(node: Nodes) {
  if (node.type === "blockquote") readKind(node);
  if (!("children" in node)) return;
  node.children.forEach((child, index) => {
    // GFM table cells can't hold newlines, so docs break lines with <br>. That one tag is honoured, not raw HTML.
    if (child.type === "html" && /^<br\s*\/?>$/i.test(child.value)) node.children[index] = { type: "break" };
    else visit(child);
  });
}

/** What the documentation's Markdown needs beyond GitHub's: heading ids, notes and line breaks in tables */
export default function remarkDocs() {
  return (tree: Root) => {
    nameHeadings(tree);
    visit(tree);
  };
}
