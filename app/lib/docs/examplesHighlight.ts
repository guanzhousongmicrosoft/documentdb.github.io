import { highlightQuery, highlightSql, split, type Token, type TokenKind } from "../playground/print";
import { highlightCommand } from "../quickStart";

// Colors the code blocks of the documentation while the site is built. The
// result is HTML, because a page with many blocks would otherwise send every
// colored word a second time as page data.

const JSON_PARTS = /("(?:\\.|[^"\\\n])*")(?=\s*:)|("(?:\\.|[^"\\\n])*")|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|\b(true|false|null)\b|\b([A-Z][A-Za-z]+)(?=\()|(\/\/[^\n]*)/g;
const JSON_KINDS: TokenKind[] = ["key", "string", "number", "constant", "name", "comment"];

const PYTHON_PARTS =
  /(#[^\n]*)|([rbf]?"""[\s\S]*?"""|[rbf]?"(?:\\.|[^"\\\n])*"|[rbf]?'(?:\\.|[^'\\\n])*')|\b(import|from|as|def|class|return|for|in|if|elif|else|not|and|or|try|except|raise|with|while)\b|\b(True|False|None)\b|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)(?=\()/g;
const PYTHON_KINDS: TokenKind[] = ["comment", "string", "operator", "constant", "number", "name"];

const plain = (text: string): Token[] => [{ kind: "mark", text }];

const highlighters: Record<string, (text: string) => Token[]> = {
  javascript: highlightQuery,
  js: highlightQuery,
  json: (text) => split(text, JSON_PARTS, JSON_KINDS),
  bash: highlightCommand,
  sh: highlightCommand,
  shell: highlightCommand,
  powershell: highlightCommand,
  sql: highlightSql,
  python: (text) => split(text, PYTHON_PARTS, PYTHON_KINDS),
};

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The code as HTML with the classes of our own highlighting. Signs and spaces take the color of the block. */
export function highlightBlock(code: string, language: string): string {
  const looksLikeJson = (language === "output" || language === "text") && /^\s*[[{]/.test(code);
  const tokens = (highlighters[looksLikeJson ? "json" : language] ?? plain)(code);
  return tokens
    .map(({ kind, text }) => (kind === "mark" || kind === "space" ? escape(text) : `<span class="tok-${kind}">${escape(text)}</span>`))
    .join("");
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
