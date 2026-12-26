import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { countByWord, embed, embedStore, kindOf, learnFromStores, nearest, readWords, subjectWords, type StoreText, type WordsFile } from '../app/lib/ai/meaning';
import { fitted, labelled, MAP, packPlaces, placeQuestion, unpackPlaces } from '../app/lib/ai/places';
import storeMap from '../app/lib/ai/storeMap.json';

const read = <T>(name: string) => JSON.parse(readFileSync(join(__dirname, '../public/data', name), 'utf8')) as T;
const fileWords = readWords(read<WordsFile>('words.json'));
const stores = read<StoreText[]>('store-map.json');
const vectors = stores.map((store) => embedStore(store, fileWords));
// As the page does it
const words = learnFromStores(fileWords, stores, vectors);
const places = unpackPlaces(storeMap.places);
const kindsFor = (question: string) => nearest(embed(question, words)!, vectors, 8).map(({ store }) => kindOf(stores[store][0]));

describe('nearest neighbours', () => {
  it('orders by the direction of the vectors, and by position when two are equal', () => {
    expect(nearest([1, 0], [[0, 1], [1, 0], [0.6, 0.8], [1, 0]], 3)).toEqual([
      { store: 1, score: 1 }, { store: 3, score: 1 }, { store: 2, score: 0.6 },
    ]);
  });

  it('finds the store itself first, with a similarity of 1', () => {
    const [first] = nearest(vectors[10], vectors, 1);
    expect(first.score).toBeCloseTo(1, 5);
  });

  it('finds stores by meaning, though none has the word', () => {
    const answers = nearest(embed('something for my dog', words)!, vectors, 8).map(({ store }) => stores[store]);
    expect(new Set(answers.map(([name]) => kindOf(name)))).toEqual(new Set(['Pet Supply']));
    expect(countByWord('something for my dog', answers)).toBe(0);
    expect(new Set(kindsFor('fix a leaking tap'))).toEqual(new Set(['Plumbing Supply']));
    expect(new Set(kindsFor('a bottle of wine'))).toContain('Beverage');
  });
});

describe('questions', () => {
  // A name on the map is the first word that a reader tries
  it.each(storeMap.areas.map(({ name }) => name))('finds the stores of the area "%s" first', (name) => {
    const other: Record<string, string> = { Drinks: 'Beverage', Kitchen: 'Appliance' };
    expect(kindsFor(name)[0].toLowerCase()).toContain((other[name] ?? name).replace(/(ies|es|s)$/, '').toLowerCase());
  });

  it.each([['tv', 'Smart TV'], ['dj', 'DJ'], ['VR headsets', 'VR'], ['pc', 'Computer']])(
    'understands "%s"', (question, kind) => {
      expect(kindsFor(question)[0]).toContain(kind);
    });

  it('takes a short name for the longer one that the vocabulary has', () => {
    expect(subjectWords('ps5', words.index)).toEqual([{ word: 'ps5', known: 'playstation' }]);
    expect(subjectWords('mp3', words.index)).toEqual([{ word: 'mp3', known: 'ipod' }]);
  });

  it('leaves out polite words and numbers, and names an unknown word as it was typed', () => {
    expect(subjectWords('Hello, please show me 2 guitars, thanks', words.index)).toEqual([{ word: 'guitars', known: 'guitar' }]);
    expect(subjectWords('a b52x', words.index)).toEqual([{ word: 'b52x', known: null }]);
  });

  it('keeps the words that carry the subject and says which are unknown', () => {
    expect(subjectWords("Something for my dogs' snoregle?", words.index)).toEqual([
      { word: 'dogs', known: 'dog' }, { word: 'snoregle', known: null },
    ]);
  });

  it('gives no vector when no word is known', () => {
    expect(embed('snoregle', words)).toBeNull();
    expect(embed('something for me', words)).toBeNull();
    expect(embed('', words)).toBeNull();
  });

  it('counts what a search for the same word would find, singular or plural', () => {
    expect(countByWord('a guitar', [['Music Hub', '', ['Guitars']], ['Pet Nook', '', ['Pet Beds']]])).toBe(1);
  });
});

describe('the map', () => {
  it('has a place inside the frame for each store of the home page', () => {
    expect(places).toHaveLength(read<unknown[]>('stores-sample.json').length);
    expect(stores).toHaveLength(places.length);
    for (const { x, y } of places) {
      expect(x >= 0 && x <= MAP.width && y >= 0 && y <= MAP.height).toBe(true);
    }
    expect(packPlaces(places)).toBe(storeMap.places);
  });

  // The page shows these before the vectors are loaded, so both must agree
  it('offers questions with the answers that the browser would find', () => {
    for (const { text, answers } of storeMap.questions) {
      const found = nearest(embed(text, words)!, vectors, answers.length);
      expect(found.map(({ store }) => store)).toEqual(answers.map(({ store }) => store));
      for (const { store } of answers) {
        expect((storeMap.stores as unknown as Record<string, StoreText>)[store]).toEqual(stores[store]);
      }
    }
    expect(storeMap.words).toBe(fileWords.index.size);
  });

  it('puts a question near its answers and its label inside the frame', () => {
    for (const { text, answers } of storeMap.questions) {
      const asked = placeQuestion(text, answers, places);
      const closest = Math.min(...answers.map(({ store }) => Math.hypot(places[store].x - asked.x, places[store].y - asked.y)));
      expect(closest).toBeLessThan(160);
    }
    expect(labelled('a label', { x: 20, y: 100 }, places).side).toBe('right');
    expect(labelled('a label', { x: MAP.width - 20, y: 100 }, places).side).toBe('left');
  });

  it('moves a label that is too long for its side of a phone, and keeps it on the map', () => {
    const map = { width: 358, height: 365 };
    const label = { width: 96, height: 22 };
    const nearEdge = { x: 808, y: 440, side: 'right' as const, gap: 0 };
    const { side, box } = fitted(nearEdge, label, map, 14, places, new Set());
    expect(side).not.toBe('right');
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(map.width);
    // With room it stays where it was put
    expect(fitted({ ...nearEdge, x: 300 }, label, map, 14, places, new Set())).toMatchObject({ side: 'right', shift: 0 });
  });

  it('keeps a label off the answers when another side is free', () => {
    const mark = { x: 400, y: 280 };
    const answer = { x: 440, y: 280 };
    expect(labelled('a label', mark, [mark, answer], [{ store: 1, score: 1 }]).side).not.toBe('right');
  });
});
