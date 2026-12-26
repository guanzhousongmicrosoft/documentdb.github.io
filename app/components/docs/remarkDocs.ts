import type { Blockquote, Nodes, Root, Table } from "mdast";
import { partsOf } from "./Breakable";
import { nameHeadings, textOf } from "./headings";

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

const manyColumns = 5;
/** Characters that fit side by side on a phone, over all columns */
const phoneWidth = 60;
/** The same for the parts that cannot be broken, which take more room in code */
const phoneParts = 34;
const gap = 3.5;
const longestWholeCode = 24;

/** Characters of the longest part of a cell that stays on one line */
function longestPart(cell: Nodes): number {
  if (cell.type === "inlineCode") {
    return cell.value.length <= longestWholeCode ? cell.value.length : Math.max(...cell.value.split(/\s/).flatMap(partsOf).map(({ length }) => length));
  }
  if ("value" in cell) return Math.max(...cell.value.split(/[\s-]/).map(({ length }) => length * 0.8));
  return "children" in cell ? Math.max(0, ...cell.children.map(longestPart)) : 0;
}

/**
 * Decides how a table is drawn where it does not fit. Its cells carry the name of
 * their column for that, and the roles that they lose when they are no table cells.
 */
function readTable(table: Table) {
  const [head, ...rows] = table.children;
  const labels = head.children.map((cell) => textOf(cell).trim());
  // A description explains itself, and so does the second cell of a pair
  const shown = labels.map((label) => (labels.length === 2 || label === "Description" ? "" : label));
  const longest = (read: (cell: Nodes) => number) =>
    labels.map((_, column) => Math.max(0, ...rows.map((row) => (row.children[column] ? read(row.children[column]) : 0))));
  const sum = (lengths: number[]) => lengths.reduce((total, length) => total + length, 0);

  let form = "";
  if (labels.length >= manyColumns) form = "list";
  else if (sum(longest(longestPart)) + gap * (labels.length - 1) > phoneParts || (labels.length > 2 && sum(longest((cell) => textOf(cell).length)) > phoneWidth)) form = "stack";
  if (!form) return;
  table.data = { ...table.data, hProperties: { dataForm: form, role: "table" } };
  table.children.forEach((row, index) => {
    row.data = { ...row.data, hProperties: { role: "row" } };
    row.children.forEach((cell, column) => {
      cell.data = { ...cell.data, hProperties: index ? { role: "cell", ...(shown[column] ? { dataLabel: shown[column] } : {}) } : { role: "columnheader" } };
    });
  });
}

function visit(node: Nodes) {
  if (node.type === "blockquote") readKind(node);
  if (node.type === "table") readTable(node);
  if (!("children" in node)) return;
  node.children.forEach((child, index) => {
    // GFM table cells can't hold newlines, so docs break lines with <br>. That one tag is honoured, not raw HTML.
    if (child.type === "html" && /^<br\s*\/?>$/i.test(child.value)) node.children[index] = { type: "break" };
    else visit(child);
  });
}

/** What the documentation's Markdown needs beyond GitHub's: heading ids, notes, and tables that fit a phone */
export default function remarkDocs() {
  return (tree: Root) => {
    nameHeadings(tree);
    visit(tree);
  };
}
