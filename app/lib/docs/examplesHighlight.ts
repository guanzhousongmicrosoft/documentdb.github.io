import { highlightQuery, highlightSql, split, type Token, type TokenKind } from "../playground/print";
import { highlightCommand, toLines, wordsOf } from "../quickStart";

// Colors the code blocks of the documentation while the site is built. The
// result is HTML, because a page with many blocks would otherwise send every
// colored word a second time as page data.

const JSON_PARTS = /("(?:\\.|[^"\\\n])*")(?=\s*:)|("(?:\\.|[^"\\\n])*")|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|\b(true|false|null)\b|\b([A-Z][A-Za-z]+)(?=\()|(\/\/[^\n]*)/g;
const JSON_KINDS: TokenKind[] = ["key", "string", "number", "constant", "name", "comment"];

const PYTHON_PARTS =
  /(#[^\n]*)|([rbf]?"""[\s\S]*?"""|[rbf]?"(?:\\.|[^"\\\n])*"|[rbf]?'(?:\\.|[^'\\\n])*')|\b(import|from|as|def|class|return|for|in|if|elif|else|not|and|or|try|except|raise|with|while)\b|\b(True|False|None)\b|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)(?=\()/g;
const PYTHON_KINDS: TokenKind[] = ["comment", "string", "operator", "constant", "number", "name"];

// Programs that use the driver. Queries for the shell have no words of their own to color.
const PROGRAM_PARTS =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(?<![.$\w])(const|let|var|await|async|function|return|new|if|else|for|of|in|while|try|catch|finally|throw|import|export|from|class|typeof)\b(?!\s*:)|\b(true|false|null|undefined)\b|(-?\b\d+(?:\.\d+)?\b)|(\$[A-Za-z]+)|([A-Za-z_]\w*)(?=\s*\()|([A-Za-z_]\w*)(?=\s*:)/g;
const PROGRAM_KINDS: TokenKind[] = ["comment", "string", "operator", "constant", "number", "operator", "name", "key"];
const highlightJavaScript = (text: string) =>
  (/\b(?:const|let|await|import|require)\b/.test(text) ? split(text, PROGRAM_PARTS, PROGRAM_KINDS) : highlightQuery(text));

const plain = (text: string): Token[] => [{ kind: "mark", text }];

const highlighters: Record<string, (text: string) => Token[]> = {
  javascript: highlightJavaScript,
  js: highlightJavaScript,
  json: (text) => split(text, JSON_PARTS, JSON_KINDS),
  bash: highlightCommand,
  sh: highlightCommand,
  shell: highlightCommand,
  powershell: highlightCommand,
  sql: highlightSql,
  python: (text) => split(text, PYTHON_PARTS, PYTHON_KINDS),
};

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const color = (kind: TokenKind, html: string) => (kind === "mark" || kind === "space" ? html : `<span class="tok-${kind}">${html}</span>`);

/** Whether long lines go on in the next one: commands and addresses do. Other code scrolls, because its indentation means something. */
export const wraps = (code: string, language: string) =>
  highlighters[language] === highlightCommand || (language === "text" && !code.includes(" "));

/** Each line is a block of its own. What does not fit goes on two characters in, so that it does not read as a new line. */
const printLines = (tokens: Token[]) => toLines(tokens).map((line, index, lines) => {
  const start = line.indent + 2;
  const words = wordsOf(line).map(({ parts, whole, joint }) => {
    const word = parts.map(({ kind, text }) => color(kind, escape(text))).join("");
    return (joint ? "<wbr>" : "") + (whole ? `<span class="inline-block max-w-full indent-0">${word}</span>` : word);
  });
  return `<span class="block whitespace-pre-wrap [overflow-wrap:anywhere]" style="padding-left:min(${start}ch,50%);text-indent:max(-${start}ch,-50%)">${
    words.join("")}${index < lines.length - 1 ? "\n" : ""}</span>`;
}).join("");

/** The code as HTML with the classes of our own highlighting. Signs and spaces take the color of the block. */
export function highlightBlock(code: string, language: string): string {
  const looksLikeJson = (language === "output" || language === "text") && /^\s*[[{]/.test(code);
  const tokens = (highlighters[looksLikeJson ? "json" : language] ?? plain)(code);
  return wraps(code, language) ? printLines(tokens) : tokens.map(({ kind, text }) => color(kind, escape(text))).join("");
}

const names: Record<string, string> = {
  json: "JSON", bash: "command", sh: "command", shell: "command", powershell: "PowerShell command",
  sql: "SQL", python: "Python code", output: "output", text: "text",
};

/** What the block holds, for the names of its controls */
export function nameOf(code: string, language: string): string {
  const call = /\bdb\.(\w+)\.(\w+)\(/.exec(code);
  if (names[language]) return names[language];
  return call ? `${call[1]}.${call[2]} example` : "example";
}
