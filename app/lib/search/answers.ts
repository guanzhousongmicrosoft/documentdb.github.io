import type { KnownError, SupportEntry, SupportKind, SupportState } from "../support/types";
import { search, type PageHit, type PreparedIndex, type SearchResults } from "./score";
import { squash, words } from "./words";

type NameRecord = Pick<SupportEntry, "name" | "kind" | "state" | "note" | "differs" | "message" | "aliases" | "example"> & { page?: string };

/** The file that search loads next to its index */
export type AnswerFile = { version: string; names: NameRecord[]; errors: KnownError[] };

/** What the server does with one kind of a name. $set is a stage and an update operator. */
export type NameFact = Omit<NameRecord, "name" | "aliases" | "page"> & { url: string };
export type NameAnswer = {
  type: "name";
  name: string;
  version: string;
  facts: NameFact[];
  /** The kind that the question was about. It comes first. */
  asked?: SupportKind;
};
export type ErrorAnswer = {
  type: "error";
  error: KnownError;
  /** A search that leads back to this answer */
  query: string;
};
export type Answer = NameAnswer | ErrorAnswer;

type KnownName = {
  name: string;
  answer: NameAnswer;
  /** As typed and in lower case, then without spaces and punctuation */
  aliases: { typed: string; plain: string }[];
};
type PreparedError = { error: KnownError; patterns: RegExp[] };
export type PreparedAnswers = {
  names: KnownName[];
  errors: PreparedError[];
  /** What the server says about one name and no other, longest first */
  messages: { plain: string; answer: NameAnswer }[];
};

export type Found = {
  answer: Answer | null;
  results: SearchResults;
  /** The text is the output of a program that has no answer here. Some pages may still have its words. */
  unknownError: boolean;
};

// A stack trace says what went wrong in its first lines
const longestText = 3000;
const longestTyped = 80;

const concern: SupportState[] = ["no", "setting", "ignored", "works"];

const kindNames: Record<SupportKind, string> = {
  command: "Command",
  stage: "Aggregation stage",
  query: "Query operator",
  expression: "Expression operator",
  accumulator: "Accumulator",
  update: "Update operator",
  option: "Feature",
};

const listed = (items: string[]) => items.join(", ").replace(/, ([^,]*)$/, " and $1");

/** "Aggregation stage and update operator" */
export function kindsOf(facts: NameFact[]): string {
  const [first, ...others] = [...new Set(facts.map(({ kind }) => kindNames[kind]))];
  return listed([first, ...others.map((name) => name.toLowerCase())]);
}

/** " as an accumulator and update operator", for a name that does not get the same answer everywhere */
function placeOf(facts: NameFact[]): string {
  const kinds = kindsOf(facts).toLowerCase();
  return ` as ${/^[aeiou]/.test(kinds) ? "an" : "a"} ${kinds}`;
}

/** One answer of the server, for every kind that got it */
export type StateLine = {
  state: SupportState;
  text: string;
  facts: NameFact[];
  notes: string[];
  messages: string[];
};

/** Usually one line. $median works as an accumulator but not as an expression, so it has two. */
export function stateLines({ facts, version, asked }: NameAnswer): StateLine[] {
  const states = [...new Set(facts.map(({ state }) => state))];
  // What works comes first, unless the question was about one kind
  if (!asked) states.sort((a, b) => concern.indexOf(b) - concern.indexOf(a));
  return states.map((state) => {
    const same = facts.filter((fact) => fact.state === state);
    const place = states.length > 1 ? placeOf(same) : "";
    const distinct = [...new Set(same.map(({ note }) => note))];
    const notes = distinct.filter((note) => note !== undefined);
    return {
      state,
      text: {
        works: `Works in DocumentDB ${version}${place}`,
        no: `Not supported in DocumentDB ${version}${place}`,
        setting: `Needs setup${place}`,
        ignored: `Accepted${place}, but does nothing`,
      }[state],
      facts: same,
      // A limit of one kind is no limit of the others
      notes: distinct.length === 1 ? notes : notes.map((note) => `${kindsOf(same.filter((fact) => fact.note === note))}: ${note}`),
      messages: [...new Set(same.flatMap(({ message }) => message ?? []))],
    };
  });
}

// Words around a name that ask about it rather than name something else
const askingWords = new Set((
  "a an any and are be can do does doing for has have how i in is it my of on or the this to with what which "
  + "available documentdb example examples help limit limitation limitations limits mongodb not ok operator option "
  + "pipeline possible reference support supported supports syntax there unsupported usage use used using work working works yet"
).split(" "));

const askedKinds: Record<string, SupportKind> = {
  command: "command", stage: "stage", accumulator: "accumulator", expression: "expression", query: "query", update: "update",
};

const singular = (name: string) => name.replace(/(x)es$|s$/, "$1");

function nameCalled(names: KnownName[], text: string, asked?: SupportKind): NameAnswer | null {
  const typed = text.toLowerCase();
  const plain = squash(text);
  // A lone "$" is someone on the way to an operator
  if (!typed || typed === "$") return null;
  const pool = names.filter(({ answer }) => !asked || answer.facts.some(({ kind }) => kind === asked));
  // With "$" only an operator can be meant. Without it, "remove" is not about the variable $$REMOVE.
  const loose = !plain ? [] : pool.filter(({ name }) => (typed.includes("$") ? name.startsWith("$") : !name.startsWith("$$")));
  const byAlias = (names: KnownName[], same: (alias: { typed: string; plain: string }) => boolean) =>
    // "Help" is a question and not the shell command that lists all commands
    askingWords.has(typed) ? undefined : names.find(({ aliases }) => aliases.some(same));
  const found = pool.find(({ name }) => name.toLowerCase() === typed)
    ?? loose.find(({ name }) => squash(name) === plain)
    ?? byAlias(pool, (alias) => alias.typed === typed)
    ?? byAlias(loose, (alias) => alias.plain === plain)
    // "Logs" is not about $log, but "unique index" is about unique indexes
    ?? loose.find(({ name }) => !name.startsWith("$") && singular(squash(name)) === singular(plain))
    ?? byAlias(loose, (alias) => alias.plain !== "" && singular(alias.plain) === singular(plain));
  if (!found) return null;
  if (!asked) return found.answer;
  return { ...found.answer, asked, facts: [...found.answer.facts].sort((a, b) => Number(b.kind === asked) - Number(a.kind === asked)) };
}

/** db.stores.watch() is a method of the shell and the drivers. Some have the name of a command that does something else. */
function methodCalled(names: KnownName[], call: string, method: string): NameAnswer | null {
  const called = (alias: string) => names.find(({ aliases }) => aliases.some(({ typed }) => typed === alias.toLowerCase()))?.answer;
  return called(call) ?? called(`collection.${method}`) ?? nameCalled(names, method);
}

type Typed = { answer: NameAnswer; subject: string };

/** The query is a name, a call, or a short question about a name */
function typedName(names: KnownName[], text: string): Typed | null {
  if (text.length > longestTyped) return null;
  // "Skip limit" is about two stages, while "$lookup limit" asks for the limits of one
  if (/^\$?(?:skip|sort|match)\W+(?:and\W+)?\$?limit$/i.test(text)) return null;
  const call = /^((?:[\w-]+\.)*(\w+))\([\s\[\]{}]*\)?;?$/.exec(text);
  const whole = call ? methodCalled(names, call[1], call[2]) : nameCalled(names, text);
  if (whole) return { answer: whole, subject: call?.[2] ?? text };

  const tokens = text
    .replace(/\b(?:in|on|with) (?:documentdb|mongodb)\b/i, "")
    .split(/\s+/).map((token) => token.replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}]+$/gu, "")).filter(Boolean);
  const kept = tokens.filter((token) => !askingWords.has(token.toLowerCase()));
  const attempts: [string[], SupportKind?][] = [[kept]];
  // "Count stage" is about $count, and "update command" about update
  const kindAt = kept.map((token) => token.toLowerCase() in askedKinds).lastIndexOf(true);
  if (kindAt >= 0 && kept.length > 1) attempts.unshift([kept.filter((_, i) => i !== kindAt), askedKinds[kept[kindAt].toLowerCase()]]);
  // "Update operators" are a group of names
  else if (kindAt >= 0 && /operator/i.test(text)) return null;
  for (const [rest, asked] of attempts) {
    const subject = rest.join(" ");
    const answer = nameCalled(names, subject, asked);
    if (!answer) continue;
    // "Update DocumentDB" is about a new version, not about the command update
    const aboutProduct = /^[a-z]+$/i.test(subject) && tokens.some((token) => /^(?:documentdb|mongodb)$/i.test(token));
    if (!aboutProduct || answer.facts[0].kind === "option") return { answer, subject };
  }
  return null;
}

const soundsLikeError = /error|exception|fail|refus|denied|invalid|unknown|unrecogni|unsupported|not (?:supported|found|implemented|allowed)|no such|can(?:not|'t)/i;
// How drivers and the shell print an error, as opposed to a question that has the word in it
const programOutput = /\b\w+(?:Error|Exception)\b\s*[:(\[]|\berror:|\bcode["']?\s*[:=]\s*\d|\berrmsg\b|\bE\d{4,5}\b|Traceback \(|^\s*at \S+ ?\(/im;

// A connection string with a user, or a password given to a command
const holdsPassword = /:\/\/\S*@|--password\b|\bpassword=/i;

// Functions on the way to an error say nothing about its reason
const stackLines = /\bat (?:async )?[\w.$<>[\] ]*\(?\S+:\d+:\d+\)?|File "[^"]+", line \d+, in \S+/g;

type ErrorMatch = { error: KnownError; phrase: string; name?: NameAnswer };

function matchError(errors: PreparedError[], names: KnownName[], text: string): ErrorMatch | null {
  for (const { error, patterns } of errors) {
    for (const pattern of patterns) {
      const match = pattern.exec(text);
      if (!match) continue;
      // "Unrecognized operator specified: $foo" has the name that matters right behind the known words
      const near = text.slice(match.index, match.index + match[0].length + 40);
      const name = mentionedNames(names, near)
        .find((known) => concernOf(known) < 3 && !pattern.source.toLowerCase().includes(known.name.toLowerCase().replace("$", "")));
      return { error, phrase: match[0], name: name && refusedFirst(name.answer) };
    }
  }
  return null;
}

/** A known message, or else a code. Only the codes that always mean the same have a pattern of their own. */
function knownError(errors: PreparedError[], names: KnownName[], text: string): ErrorMatch | null {
  const direct = matchError(errors, names, text);
  if (direct) return direct;
  const codes = text.matchAll(/\bcode["']?\s*(?:is|[:=])?\s*(\d{1,6})\b|\berror\s*[#:(]?\s*(\d{1,6})\b|\bcodeName["']?\s*[:=]\s*["']?(\w+)|Error\[(\w+)\]/gi);
  for (const code of codes) {
    const found = matchError(errors, names, code.slice(1).find(Boolean) ?? "");
    if (found) return found;
  }
  return null;
}

/** The part of a name that does not work is what an error is about. $median works only as an accumulator. */
function refusedFirst(answer: NameAnswer): NameAnswer {
  const facts = [...answer.facts].sort((a, b) => concern.indexOf(a.state) - concern.indexOf(b.state));
  return { ...answer, facts, asked: facts[0].kind };
}

const concernOf = ({ answer }: KnownName) => Math.min(...answer.facts.map(({ state }) => concern.indexOf(state)));

/** The names in the text of an error. Those that do not work come first, as the likely reason for it. */
function mentionedNames(names: KnownName[], text: string): KnownName[] {
  const words = new Set([
    ...(text.match(/\$[a-z]\w*|\b[a-z]+[A-Z]\w*/g) ?? []),
    // Plain words count only between quotes, as in: no such command: 'compact'
    ...[...text.matchAll(/(['"`])(\w+)\1/g)].map((match) => match[2]),
  ].map((word) => word.toLowerCase()));
  return names.filter(({ name }) => words.has(name.toLowerCase())).sort((a, b) => concernOf(a) - concernOf(b));
}

/** What an error says about a name. "Works" would be no answer to an error, so such a name only leads to its pages. */
function nameInError({ names, messages }: PreparedAnswers, text: string): { answer: NameAnswer; refused: boolean } | null {
  const plain = squash(text);
  const quoted = messages.find((message) => plain.includes(message.plain));
  if (quoted) return { answer: refusedFirst(quoted.answer), refused: true };
  const [known] = soundsLikeError.test(text) ? mentionedNames(names, text) : [];
  return known ? { answer: refusedFirst(known.answer), refused: concernOf(known) < 3 } : null;
}

export function prepareAnswers({ version, names: records, errors: known }: AnswerFile): PreparedAnswers {
  const byName = new Map<string, KnownName>();
  const messages = new Map<string, NameAnswer | null>();
  for (const { name, aliases = [], page, ...fact } of records) {
    const entry = byName.get(name) ?? { name, answer: { type: "name", name, version, facts: [] }, aliases: [] };
    entry.answer.facts.push({ ...fact, url: page ?? `/compatibility/?q=${encodeURIComponent(name)}` });
    entry.aliases.push(...aliases.map((alias) => ({ typed: alias.toLowerCase(), plain: squash(alias) })));
    byName.set(name, entry);
    if (fact.message) {
      const plain = squash(fact.message);
      messages.set(plain, messages.has(plain) && messages.get(plain) !== entry.answer ? null : entry.answer);
    }
  }
  return {
    names: [...byName.values()],
    errors: known.map((error) => ({ error, patterns: error.match.map((pattern) => new RegExp(pattern, "i")) })),
    messages: [...messages].flatMap(([plain, answer]) => (answer ? { plain, answer } : [])).sort((a, b) => b.plain.length - a.plain.length),
  };
}

/** The title, unless it has a name as its example and so asks about that name */
export function queryFor({ names, errors }: PreparedAnswers, error: KnownError): string {
  const own = matchError(errors, names, error.title);
  return own?.error === error && !own.name ? error.title : error.codeName ?? error.title;
}

const withWordsApart = (text: string) => ` ${words(text).join(" ")}`;

/** Only the pages that have these words next to each other. The last one may have an ending, as in "transactions". */
function pagesAbout(index: PreparedIndex, phrase: string): SearchResults {
  const results = search(index, phrase, { everyWord: true });
  // "Where" is a common word and $where is not
  const isOperator = phrase.startsWith("$");
  const wanted = isOperator ? phrase.toLowerCase() : singular(withWordsApart(phrase));
  const says = (...texts: (string | undefined)[]) =>
    texts.some((text) => text && (isOperator ? text.toLowerCase() : withWordsApart(text)).includes(wanted));
  return keepPages(results, ({ page }) =>
    says(page.title, page.description, page.text, ...(page.sections ?? []).flatMap(({ title, text }) => [title, text])));
}

export function keepPages(results: SearchResults, keep: (hit: PageHit) => boolean): SearchResults {
  const groups = results.groups
    .map(({ group, pages }) => ({ group, pages: pages.filter(keep) }))
    .filter(({ pages }) => pages.length);
  return { ...results, groups, total: groups.reduce((sum, { pages }) => sum + pages.length, 0) };
}

/** The answer to a name or an error, and the pages that go with it */
export function ask(index: PreparedIndex, answers: PreparedAnswers, query: string): Found {
  const { names, errors } = answers;
  const text = query.trim().slice(0, longestText).replace(stackLines, " ").trim();
  const error = knownError(errors, names, text);
  if (error && !error.name) {
    // A bare number stands on many pages that have nothing to do with the error
    const phrase = /^\W*(?:code\W*)?\d+\W*$/i.test(error.phrase) ? error.error.title : error.phrase;
    return {
      answer: { type: "error", error: error.error, query: queryFor(answers, error.error) },
      results: pagesAbout(index, phrase),
      unknownError: false,
    };
  }
  const typed = error ? null : typedName(names, text);
  if (typed) {
    // A name without a page of its own matches words that only look like it
    const hasPage = typed.answer.facts.some(({ url }) => url.startsWith("/docs/"));
    const results = hasPage ? search(index, typed.subject, { everyWord: true }) : pagesAbout(index, typed.subject);
    return { answer: typed.answer, results, unknownError: false };
  }
  const name = error?.name ? { answer: error.name, refused: true } : nameInError(answers, text);
  const isOutput = programOutput.test(text);
  if (name?.refused) return { answer: name.answer, results: pagesAbout(index, name.answer.name), unknownError: false };
  if (name && isOutput) return { answer: null, results: pagesAbout(index, name.answer.name), unknownError: true };

  const results = search(index, text, { everyWord: isOutput });
  return { answer: null, results, unknownError: isOutput };
}

/**
 * What stands for a query in an address or a list. Pasted text can be long and can hold a
 * password, so the title of the error or the name takes its place. Null when there is neither.
 */
export function shortForm(query: string, answer: Answer | null): string | null {
  const text = query.trim();
  if (text.length <= longestTyped && !programOutput.test(text) && !holdsPassword.test(text)) return text;
  if (!answer) return null;
  return answer.type === "error" ? answer.query : answer.name;
}
