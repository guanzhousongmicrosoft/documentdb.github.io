const wordPattern = /[\p{L}\p{N}]+/gu;

/** Lower case with accents, punctuation and "$" removed: "$dateAdd" becomes "dateadd" */
export function squash(text: string): string {
  return (plain(text).match(wordPattern) ?? []).join("").toLowerCase();
}

/** "sortByCount" becomes "sort By Count", so each part can be found on its own */
export function splitCamel(text: string): string {
  return text.replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, "$1 $2");
}

export function words(text: string): string[] {
  return plain(text).toLowerCase().match(wordPattern) ?? [];
}

function plain(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "");
}

/** True when one inserted, missing, wrong or swapped letter separates the two words */
export function isOneTypoApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA -= 1;
    endB -= 1;
  }
  const restA = a.slice(start, endA + 1);
  const restB = b.slice(start, endB + 1);
  if (restA.length <= 1 && restB.length <= 1) return true;
  return restA.length === 2 && restB.length === 2 && restA[0] === restB[1] && restA[1] === restB[0];
}

const ending = /^(?:e?s|e?d|ing|by|ers?|ion)$/;

/** Whether `long` is `word` with an ending: "indexes" for index, "groupby" for group, but not "backup" for back */
export function isFormOf(long: string, word: string): boolean {
  return word.length >= 4 && long.startsWith(word) && ending.test(long.slice(word.length));
}
