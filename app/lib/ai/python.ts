import type { Token, TokenKind } from "../playground/print";

const PARTS =
  /(#[^\n]*)|(f?"(?:\\.|[^"\\\n])*")|\b(import|from|def|return|for|in|print)\b|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)(?=\()/g;
const KINDS: TokenKind[] = ["comment", "string", "operator", "number", "name"];

/** Enough structure to scan a short Python script */
export function highlightPython(text: string): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  for (const match of text.matchAll(PARTS)) {
    if (match.index > position) tokens.push({ kind: "key", text: text.slice(position, match.index) });
    tokens.push({ kind: KINDS[match.slice(1).findIndex((part) => part !== undefined)], text: match[0] });
    position = match.index + match[0].length;
  }
  if (position < text.length) tokens.push({ kind: "key", text: text.slice(position) });
  return tokens;
}

/** The search behind the map, as a driver would send it */
export const searchStage = (vector: string, limit: number) => `db.stores.aggregate([
  {"$vectorSearch": {
    "queryVector": ${vector},
    "path": "embedding",
    "limit": ${limit},
  }},
  {"$project": {"name": 1, "score": {"$meta": "searchScore"}}},
])`;
