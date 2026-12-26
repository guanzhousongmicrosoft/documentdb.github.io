// The site speaks of the Mongo API, never of MongoDB. The guides come from another repository, so
// their prose is reworded when it is read. Code, addresses and output stay as they are.

const wordings: [RegExp, string][] = [
  [/\bMongoDB Shell\b/g, "Mongo Shell"],
  [/\bMongoDB shell\b/g, "Mongo shell"],
  [/\bofficial MongoDB (Node\.js |Python )?driver/g, "official $1driver"],
  [/\bMongoDB (Node\.js|Python) driver/g, "$1 driver"],
  [/\bMongoDB wire protocol compatibility\b/g, "Mongo API compatibility"],
  [/\bthe keyword MongoDB Atlas uses\b/g, "the keyword that other servers use"],
  [/\bhas no MongoDB equivalent\b/g, "has no equivalent in the Mongo API"],
  [/\bMongoDB-(compatible|style)\b/g, "Mongo API $1"],
  [/\bMongoDB\b/g, "Mongo API"],
];

const reword = (text: string) => wordings.reduce((result, [pattern, words]) => result.replace(pattern, words), text);

/** Fenced code, inline code, and the address of a link */
const exact = /(^(```|~~~)[\s\S]*?^\2[^\S\n]*$|``[^\n]*?``|`[^`\n]*`|\]\([^)\n]*\)|<https?:[^>\n]*>|https?:\/\/[^\s)]+)/m;

export function withApiName(markdown: string): string {
  if (!markdown.includes("MongoDB")) return markdown;
  let result = "";
  let rest = markdown;
  for (let match = exact.exec(rest); match; match = exact.exec(rest)) {
    result += reword(rest.slice(0, match.index)) + match[0];
    rest = rest.slice(match.index + match[0].length);
  }
  return result + reword(rest);
}

/** The title and the description at the top of a page */
export function frontmatterWithApiName<T extends object>(frontmatter: T): T {
  return Object.fromEntries(Object.entries(frontmatter).map(([key, value]) =>
    [key, typeof value === "string" ? withApiName(value) : value])) as T;
}
