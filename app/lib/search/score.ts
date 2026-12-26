import { searchGroups, type SearchGroup, type SearchPage, type SearchSection } from "./types";
import { isOneTypoApart, splitCamel, squash, words } from "./words";

/** One word of the query. `typo` is set when no page has the word as typed. */
export type Term = { text: string; typo: boolean };

export type SectionHit = { title: string; url: string; text: string };
export type PageHit = { page: SearchPage; index: number; score: number; sections: SectionHit[] };
export type SearchResults = {
  groups: { group: SearchGroup; pages: PageHit[] }[];
  terms: Term[];
  total: number;
};

type PreparedPage = {
  page: SearchPage;
  name: string;
  aliases: string[];
  title: string[];
  aliasWords: string[];
  path: string[];
  description: string[];
  text: string[];
  sections: { section: SearchSection; name: string; title: string[]; text: string[] }[];
};

export type PreparedIndex = { pages: PreparedPage[]; vocabulary: Set<string> };

const weight = { title: 60, alias: 45, heading: 30, path: 18, description: 16, text: 8 };
const typoMinimum = 5;
const sectionsPerPage = 3;
// Every word is compared with the whole vocabulary, so pasted text must not bring hundreds
const mostWords = 12;

// Words that say how a question is asked rather than what it is about
const fillers = new Set("a an and are as at be by can do does for from how i in into is it my of on or the to what where with".split(" "));

export function prepareIndex(pages: SearchPage[]): PreparedIndex {
  const vocabulary = new Set<string>();
  const keep = (list: string[]) => {
    for (const word of list) vocabulary.add(word);
    return list;
  };
  // Names count both whole and in parts: createIndexes, create, indexes
  const nameWords = (text: string) => keep([...new Set([...words(text), ...words(splitCamel(text))])]);

  return {
    vocabulary,
    pages: pages.map((page) => ({
      page,
      name: squash(page.title),
      aliases: (page.aliases ?? []).map(squash),
      title: nameWords(page.title),
      aliasWords: nameWords((page.aliases ?? []).join(" ")),
      path: keep(words(page.path)),
      description: keep(words(page.description)),
      text: keep(words(page.text ?? "")),
      sections: (page.sections ?? []).map((section) => ({
        section,
        name: squash(section.title),
        title: nameWords(section.title),
        text: keep(words(section.text)),
      })),
    })),
  };
}

type Matcher = Term & { quality: Map<string, number> };

/** Decides once per query word how well every known word answers it */
function matcherFor(text: string, vocabulary: Set<string>): Matcher {
  const quality = new Map<string, number>();
  let found = false;
  for (const word of vocabulary) {
    if (word === text) {
      quality.set(word, 1);
      found = true;
    } else if (word.startsWith(text)) {
      quality.set(word, 0.6 + (0.3 * text.length) / word.length);
      found = true;
    } else if (word.length >= 4 && text.startsWith(word) && text.length - word.length <= 3) {
      // "indexes" for index, "groupby" for group
      quality.set(word, 0.6);
      found = true;
    } else if (text.length >= 4 && word.includes(text)) {
      quality.set(word, 0.3);
      found = true;
    }
  }
  if (found || text.length < typoMinimum) return { text, typo: false, quality };

  for (const word of vocabulary) {
    if (isOneTypoApart(text, word)) quality.set(word, 0.5);
    else if (word.length > text.length && [-1, 0, 1].some((extra) => isOneTypoApart(text, word.slice(0, text.length + extra)))) {
      quality.set(word, 0.4);
    }
  }
  return { text, typo: true, quality };
}

function best(matcher: Matcher, list: string[]): number {
  let top = 0;
  for (const word of list) {
    const quality = matcher.quality.get(word);
    if (quality && quality > top) top = quality;
  }
  return top;
}

/** The best match, and a little more when the text keeps coming back to the word */
function inText(matcher: Matcher, list: string[]): number {
  let top = 0;
  let count = 0;
  for (const word of list) {
    const quality = matcher.quality.get(word);
    // Part of a word is a fair hint in a name, but noise in running text
    if (!quality || quality < 0.4) continue;
    count += 1;
    if (quality > top) top = quality;
  }
  return top * (1 + Math.min(count - 1, 4) * 0.15);
}

function nameBonus(query: string, name: string, exact: number, prefix: number): number {
  if (name === query) return exact;
  return query.length >= 2 && name.startsWith(query) ? prefix + (100 * query.length) / name.length : 0;
}

function scorePage(prepared: PreparedPage, index: number, matchers: Matcher[], query: string, needed: number, dollar: boolean): PageHit | null {
  const inName = matchers.map((matcher) => Math.max(
    best(matcher, prepared.title) * weight.title,
    best(matcher, prepared.aliasWords) * weight.alias,
  ));

  const sections = prepared.sections
    .map((entry) => {
      const headings = matchers.map((matcher) => best(matcher, entry.title) * weight.heading);
      const perWord = matchers.map((matcher, i) => Math.max(headings[i], inText(matcher, entry.text) * weight.text));
      let score = perWord.reduce((sum, value) => sum + value, 0);
      if (headings.every(Boolean)) score += 30;
      if (entry.name.startsWith(query)) score += 30;
      const covered = perWord.filter((value, i) => value || inName[i]).length;
      // Worth its own line when it adds something the page title does not already say
      const adds = headings.some(Boolean) || perWord.some((value, i) => value > 0 && !inName[i]);
      return { entry, perWord, score, inHeading: headings.some(Boolean), listed: covered >= needed && adds };
    });
  const listed = sections.filter((section) => section.listed);
  // A heading about the subject beats a passing mention further down
  const shown = listed.some((section) => section.inHeading) ? listed.filter((section) => section.inHeading) : listed;

  const perWord = matchers.map((matcher, i) => Math.max(
    inName[i],
    best(matcher, prepared.path) * weight.path,
    best(matcher, prepared.description) * weight.description,
    inText(matcher, prepared.text) * weight.text,
    ...sections.map((section) => section.perWord[i]),
  ));
  const bonus = Math.max(
    nameBonus(query, prepared.name, 1000, 300),
    ...prepared.aliases.map((alias) => nameBonus(query, alias, 600, 150)),
  );
  if (!bonus && perWord.filter(Boolean).length < needed) return null;

  let score = perWord.reduce((sum, value) => sum + value, 0) + bonus;
  if (inName.every(Boolean)) score += 40 + (40 * matchers.length) / prepared.title.length;
  score += Math.max(0, ...sections.map((section) => section.score)) * 0.5;
  if (dollar && prepared.page.title.startsWith("$")) score *= 1.5;
  // Posts and release notes mention everything once, so guides and reference go first
  if (prepared.page.group === "News" || /release/i.test(prepared.page.title)) score *= 0.7;

  return {
    page: prepared.page,
    index,
    score,
    sections: shown
      .sort((a, b) => b.score - a.score)
      .slice(0, sectionsPerPage)
      .map(({ entry: { section } }) => ({
        title: section.title,
        url: section.anchor ? `${prepared.page.url}#${section.anchor}` : prepared.page.url,
        text: section.text,
      })),
  };
}

type Options = {
  /** Leave out pages that have only some of the words, even when no page has all of them */
  everyWord?: boolean;
};

function searchWords(index: PreparedIndex, list: string[], query: string, dollar: boolean, everyWord: boolean): { pages: PageHit[]; terms: Term[] } {
  const matchers = list.map((word) => matcherFor(word, index.vocabulary));
  const run = (needed: number) => index.pages.flatMap((page, i) => scorePage(page, i, matchers, query, needed, dollar) ?? []);
  let pages = run(matchers.length);
  // Nothing has every word: settle for pages that have most of them
  if (!pages.length && matchers.length > 1 && !everyWord) pages = run(Math.ceil(matchers.length / 2));
  return { pages, terms: matchers.map(({ text, typo }) => ({ text, typo })) };
}

const meaningful = (list: string[]) => {
  const kept = list.filter((word) => !fillers.has(word));
  return [...new Set(kept.length ? kept : list)].slice(0, mostWords);
};

export function search(index: PreparedIndex, query: string, { everyWord = false }: Options = {}): SearchResults {
  const typed = meaningful(words(query));
  if (!typed.length) return { groups: [], terms: [], total: 0 };

  const dollar = query.trim().startsWith("$");
  const whole = searchWords(index, typed, squash(query), dollar, everyWord);
  let { pages, terms } = whole;

  // "createIndex" should also find a heading that says "Create an index"
  const parts = meaningful(words(splitCamel(query)));
  if (parts.length > typed.length) {
    const split = searchWords(index, parts, squash(query), dollar, everyWord);
    const byPage = new Map(split.pages.map((hit) => [hit.index, hit]));
    for (const hit of whole.pages) {
      const other = byPage.get(hit.index);
      if (!other || hit.score >= other.score) byPage.set(hit.index, hit);
    }
    pages = [...byPage.values()];
    terms = [...terms, ...split.terms];
  }

  pages.sort((a, b) => b.score - a.score || a.page.title.length - b.page.title.length || a.index - b.index);
  const groups = searchGroups
    .map((group) => ({ group, pages: pages.filter((hit) => hit.page.group === group) }))
    .filter(({ pages: hits }) => hits.length)
    .sort((a, b) => b.pages[0].score - a.pages[0].score);
  return { groups, terms, total: pages.length };
}
