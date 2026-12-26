// Fetches what a visitor's own question needs, once and only then
import { withBasePath } from "../../services/sitePath";
import { embedStore, learnFromStores, readWords, type StoreText, type Words, type WordsFile } from "./meaning";

const once = <T>(load: () => Promise<T>) => {
  let running: Promise<T> | null = null;
  return () => {
    // A failed download may be tried again
    running ??= load().catch((error: unknown) => {
      running = null;
      throw error;
    });
    return running;
  };
};

async function read<T>(path: string): Promise<T> {
  const response = await fetch(withBasePath(path));
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json() as Promise<T>;
}

export const loadStores = once(() => read<StoreText[]>("/data/store-map.json"));

export type Meaning = { words: Words; stores: StoreText[]; vectors: number[][] };

export const loadMeaning = once(async (): Promise<Meaning> => {
  const [file, stores] = await Promise.all([read<WordsFile>("/data/words.json"), loadStores()]);
  const words = readWords(file);
  const vectors = stores.map((store) => embedStore(store, words));
  return { words: learnFromStores(words, stores, vectors), stores, vectors };
});
