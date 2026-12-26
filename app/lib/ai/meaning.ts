// Search by meaning, small enough for the browser. Every known word has a fixed
// vector, a text is the weighted average of its words, and the nearest stores
// are the ones whose vectors point the same way (cosine similarity).
//
// scripts/build-store-map.ts makes the vectors, and uses these same functions.

export type Words = {
  /** The most common word first */
  index: Map<string, number>;
  dims: number;
  /** `dims` numbers for each word */
  vectors: ArrayLike<number>;
  /** How much each word counts. Common words say little about the subject. */
  weights: ArrayLike<number>;
};

/** What a store-map.json file holds for one store: its kind, its place, and what it sells */
export type StoreText = [name: string, place: string, sells: string[]];
export type Answer = { store: number; score: number };

/** The file as it travels: the numbers are bytes in base64 */
export type WordsFile = { dims: number; words: string; vectors: string; weights: string };

// Words of a question that name no subject, and words that any store could have in its name
const IGNORED = new Set((
  "a an the of for to in on and or with my your his her their our me i you we it is are am be that this some any "
  + "something anything someone who which what where when how do does did can could will would should not no "
  + "store stores shop shops place find want wants need needs looking look things thing sells sell buy has have "
  + "from at by as new good best get make keep help up out under over into so if s t go going give use im "
  + "supply supplies product products equipment accessory accessories goods device devices part parts item items gear "
  + "please thanks thank hello hi hey there show tell really very just also maybe cheap nice next last"
).split(" "));

// Short names that people type for something the vocabulary knows under a longer one
const ALIASES: Record<string, string> = {
  pc: "computer", pcs: "computers", ps4: "playstation", ps5: "playstation", mp3: "ipod", telly: "television", hifi: "stereo", earphones: "headphones",
};

/** Letters and digits stay together, as in "3d" and "ps5". A number or a letter alone names nothing. */
export const splitWords = (text: string) =>
  text.toLowerCase().replace(/['\u2019]s?\b/g, "").match(/[a-z0-9]+/g)?.filter((word) => /[a-z]/.test(word) && word.length > 1) ?? [];

/** A word and its simple singular forms */
const spellingsOf = (word: string) => [word, word.replace(/s$/, ""), word.replace(/ies$/, "y"), word.replace(/es$/, "")];

/** The words that carry the subject, each as the vocabulary spells it, or null when it is unknown */
export function subjectWords(text: string, index: Map<string, number>) {
  return splitWords(text)
    .filter((word) => !IGNORED.has(word))
    .map((word) => {
      const spellings = [ALIASES[word] ?? [], ...spellingsOf(word)].flat();
      // The more common spelling was seen more often, so its vector is the better one
      const [known = null] = spellings.filter((spelling) => index.has(spelling)).sort((a, b) => index.get(a)! - index.get(b)!);
      return { word, known };
    });
}

export function toUnit(vector: number[]) {
  const length = Math.hypot(...vector);
  return length ? vector.map((value) => value / length) : vector;
}

const add = (sum: number[], vector: ArrayLike<number>, times = 1, from = 0) => {
  for (let index = 0; index < sum.length; index += 1) sum[index] += vector[from + index] * times;
};

/** The embedding of a text, or null when it has no known word */
export function embed(text: string, words: Words): number[] | null {
  const sum = new Array<number>(words.dims).fill(0);
  let found = false;
  for (const { known } of subjectWords(text, words.index)) {
    if (known === null) continue;
    const at = words.index.get(known)!;
    add(sum, words.vectors, words.weights[at], at * words.dims);
    found = true;
  }
  return found ? toUnit(sum) : null;
}

// What a store sells says more than what it is called
const NAME_SHARE = 0.3;
// The last word of a name is how the store calls itself: Hub, Mart, Corner
export const kindOf = (name: string) => name.replace(/ \S+$/, "");

export function embedStore([name, , sells]: StoreText, words: Words): number[] {
  const goods = new Array<number>(words.dims).fill(0);
  for (const item of sells) {
    const vector = embed(item, words);
    if (vector) add(goods, vector);
  }
  const sum = toUnit(goods);
  const kind = embed(kindOf(name), words);
  if (kind) add(sum, kind, NAME_SHARE);
  return toUnit(sum);
}

// How far the word for a kind of store moves toward the stores of that kind
const KIND_SHARE = 0.5;
// About the length and the weight of a vocabulary vector that names a thing
const LEARNED = { length: 150, weight: 250 };

/**
 * The vocabulary comes from news texts, which seldom say "TV" or "handbag". So
 * a word that it lacks gets the middle of the stores that use it, and the word
 * for a kind of store moves some way toward those stores.
 */
export function learnFromStores(words: Words, stores: StoreText[], vectors: number[][]): Words {
  const usedBy = (textOf: (store: StoreText) => string) => {
    const uses = new Map<string, Set<number>>();
    stores.forEach((store, at) => {
      for (const word of splitWords(textOf(store))) {
        if (!IGNORED.has(word)) uses.set(word, (uses.get(word) ?? new Set()).add(at));
      }
    });
    return uses;
  };
  const middleOf = (members: Set<number>) => {
    const sum = new Array<number>(words.dims).fill(0);
    for (const at of members) add(sum, vectors[at]);
    return toUnit(sum);
  };
  const kinds = usedBy(([name]) => kindOf(name));
  const goods = usedBy(([, , sells]) => sells.join(" "));
  const index = new Map(words.index);
  const numbers = Array.from(words.vectors);
  const weights = Array.from(words.weights);

  for (const [word, members] of new Map([...goods, ...kinds])) {
    const middle = middleOf(members);
    if (!spellingsOf(word).some((spelling) => words.index.has(spelling))) {
      index.set(word, index.size);
      numbers.push(...middle.map((value) => value * LEARNED.length));
      weights.push(LEARNED.weight);
    }
    if (kinds.has(word)) {
      for (const spelling of new Set([...spellingsOf(word), `${word}s`])) {
        if (!words.index.has(spelling)) continue;
        const from = index.get(spelling)! * words.dims;
        const length = Math.hypot(...numbers.slice(from, from + words.dims));
        middle.forEach((value, at) => {
          numbers[from + at] = numbers[from + at] * (1 - KIND_SHARE) + value * length * KIND_SHARE;
        });
      }
    }
  }
  return { ...words, index, vectors: numbers, weights };
}

/** Exact search: compares the vector with every store, which takes no time for a thousand */
export function nearest(vector: number[], stores: number[][], limit: number): Answer[] {
  return stores
    .map((store, index) => ({
      store: index,
      score: store.reduce((sum, value, at) => sum + value * vector[at], 0),
    }))
    .sort((a, b) => b.score - a.score || a.store - b.store)
    .slice(0, limit);
}

/** The number of stores a search for the words themselves would find */
export function countByWord(question: string, stores: StoreText[]) {
  const singular = (word: string) => word.replace(/s$/, "");
  const asked = new Set(splitWords(question).filter((word) => !IGNORED.has(word)).map(singular));
  return stores.filter(([name, , sells]) =>
    splitWords([name, ...sells].join(" ")).some((word) => asked.has(singular(word)))).length;
}

/** The words of a question that a text search would look for */
export const askedWords = (question: string) =>
  [...new Set(splitWords(question).filter((word) => !IGNORED.has(word)))];

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));

export function readWords(file: WordsFile): Words {
  return {
    index: new Map(file.words.split(" ").map((word, position) => [word, position])),
    dims: file.dims,
    vectors: new Int8Array(bytesOf(file.vectors).buffer),
    weights: bytesOf(file.weights),
  };
}
