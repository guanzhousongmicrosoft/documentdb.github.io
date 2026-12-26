// Makes the vectors and the map behind the AI page, from the 1,000 stores of the
// home page (public/data/stores-sample.json) and a file of English word vectors.
//
//   npm pack wink-embeddings-sg-100d@1.1.0 && tar xf wink-embeddings-sg-100d-1.1.0.tgz
//   npx tsx scripts/build-store-map.ts package/wink-embeddings-sg-100d.json
//
// Source: https://github.com/winkjs/wink-embeddings-sg-100d, MIT License,
// Copyright (c) GRAYPE Systems Private Limited. Those vectors derive from GloVe
// (https://nlp.stanford.edu/projects/glove/), under the Public Domain Dedication
// and License 1.0.
//
// It writes
//   app/lib/ai/storeMap.json     positions, area names and the offered questions, for the page
//   public/data/store-map.json   the name and the goods of each store
//   public/data/words.json       the vectors of common words, for questions people type
// The result is the same every time. The last lines of the output say what the
// smaller vectors cost: how many of the nearest stores stay the same.
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { embed, embedStore, kindOf, nearest, readWords, type StoreText, type Words, type WordsFile } from "../app/lib/ai/meaning";
import { MAP, packPlaces, placeQuestion, type Point } from "../app/lib/ai/places";

const DIMS = 32;
const READ = 60000;
const COMMON = 3000;
const VOCABULARY = 6400;
const LIMIT = 8;
// About how many neighbours a store has on the map
const PERPLEXITY = 20;
// Any number gives a map. This one puts the answer to the first question well inside the frame.
const SEED = 78.233;

const QUESTIONS = [
  "something for my dog", "fix a leaking tap", "relieve a headache", "camping in the forest", "a detective novel",
];
// Only measured, never shown
const MEASURED = [
  ...QUESTIONS, "scare away thieves", "bake a cake", "music for a party", "help my baby sleep", "protect my house from burglars", "a bottle of wine",
  "grow tomatoes in the garden", "keep my plants alive", "lose weight", "hiking in the mountains", "draw a portrait",
  "wedding ring", "stories for children", "shoes for running", "dress for the summer", "change the engine oil",
  "smell nice on a date", "virtual reality", "write a letter", "hang a picture", "healthy snacks",
];

// Everyday words that news texts, where the frequencies come from, seldom use
const EVERYDAY = `scare warn warm thirsty sore relieve thief thieves dragon dragons wizard wizards sleepless thirst puppy puppies kitten
kittens hamster rabbit goldfish parrot lullaby umbrella rain rainy muddy squeaky creaky door mosquito headache sunburn knitting
grandmother grandma grandpa mum dad toddler teenager birthday anniversary romantic candlelight smelly dusty dirty noisy quiet cosy
cozy lawn weed weeds roses tomato pancake pancakes breakfast lunch picnic curry pasta soup salad pizza hungry snack jog jogging
marathon swim swimming yoga bruise fever cough flu toothache allergy wrinkles acne haircut lipstick necklace diamond airplane beach
surf surfing ski skiing snow tent campfire telescope stars podcast stream karaoke dance dancing disco vinyl violin piano novel
thriller poetry homework crayons sketch sew sewing quilt flat tire tyre wiper engine garage hammer nail nails screw shelf shelves
messy clutter tidy laundry stain stains iron mop vacuum burglar burglars intruder lock smoke alarm leak leaking leaky tap drip
clogged blocked toilet shower bath towel broken repair fix borrow lonely bored boring fun relax relaxing stressed tired sleepy nap
awake bright dark lamp bulb cable plug socket battery charge charger laptop homework exam wedding bride bouquet costume pirate
princess dinosaur robot spaceship astronaut puzzle detective crime ghost scary funny cook cooking bake baking cake cookies bread
espresso coffee cocktail wine beer whisky juice milk barbecue grill bbq bicycle bike cycling helmet hike hiking climb climbing
fishing boat canoe garden gardening seeds flowers cactus bonsai compost tomatoes fence patio hammock sunshine sunbathing sunglasses
cold freezing winter scarf gloves mittens socks boots slippers sweater coat raincoat jeans suit tie shirt handbag wallet suitcase
backpack travel trip commute photograph photos selfie portrait paint painting draw drawing clay pottery origami scrapbook diary
letter envelope stamp notebook calendar meeting office print scan email spreadsheet game gaming chess poker football basketball
tennis golf boxing gym muscle weight diet protein vitamins pills medicine bandage doctor nurse dentist pregnant newborn stroller
pram diaper nappy crib teddy doll kite balloon balloons confetti fireworks halloween pumpkin christmas easter santa present presents
surprise gift ring earrings bracelet perfume smell makeup shave shaving beard shampoo soap sofa couch mattress pillow blanket
curtain curtains carpet rug tiles wallpaper mirror clock chair table desk bookshelf wardrobe closet attic basement`.split(/\s+/);

const source = process.argv[2];
if (!source) {
  console.error("Usage: npx tsx scripts/build-store-map.ts <wink-embeddings-sg-100d.json>");
  process.exit(1);
}
const root = new URL("../", import.meta.url);

type Store = {
  name: string;
  sales?: { salesByCategory?: { categoryName?: string }[] };
  promotionEvents?: { discounts?: { categoryName?: string }[] }[];
};
const stores = JSON.parse(readFileSync(new URL("public/data/stores-sample.json", root), "utf8")) as Store[];
const texts: StoreText[] = stores.map((store) => {
  const [, name, place] = /(?:\| |- )(.*) - (.*)$/.exec(store.name) ?? [null, store.name.split(" - ").pop()!, ""];
  const goods = [
    ...(store.sales?.salesByCategory ?? []),
    ...(store.promotionEvents ?? []).flatMap(({ discounts }) => discounts ?? []),
  ].flatMap(({ categoryName }) => categoryName ?? []);
  return [name, place, [...new Set(goods)]];
});

// The word vectors, most common word first
const pack = JSON.parse(readFileSync(source, "utf8")) as { words: string[]; vectors: Record<string, number[]> };
const wordList = pack.words.slice(0, READ);
const unit = (vector: Float64Array) => {
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => value / length);
};
const full = wordList.map((word) => unit(Float64Array.from(pack.vectors[word].slice(0, 100))));

/** The directions in which the vectors spread most: eigenvectors of their products, by Jacobi rotation */
function directions(vectors: ArrayLike<number>[], count: number): number[][] {
  const size = vectors[0].length;
  const matrix = Array.from({ length: size }, () => new Float64Array(size));
  for (const vector of vectors) {
    for (let i = 0; i < size; i += 1) for (let j = 0; j < size; j += 1) matrix[i][j] += vector[i] * vector[j];
  }
  const basis = matrix.map((_, i) => Float64Array.from({ length: size }, (_unused, j) => Number(i === j)));
  for (let sweep = 0; sweep < 14; sweep += 1) {
    for (let p = 0; p < size; p += 1) {
      for (let q = p + 1; q < size; q += 1) {
        if (Math.abs(matrix[p][q]) < 1e-12) continue;
        const theta = (matrix[q][q] - matrix[p][p]) / (2 * matrix[p][q]);
        const tangent = (theta < 0 ? -1 : 1) / (Math.abs(theta) + Math.hypot(theta, 1));
        const cosine = 1 / Math.hypot(tangent, 1);
        const sine = tangent * cosine;
        for (let k = 0; k < size; k += 1) {
          const [a, b] = [matrix[k][p], matrix[k][q]];
          matrix[k][p] = cosine * a - sine * b;
          matrix[k][q] = sine * a + cosine * b;
        }
        for (let k = 0; k < size; k += 1) {
          const [a, b] = [matrix[p][k], matrix[q][k]];
          matrix[p][k] = cosine * a - sine * b;
          matrix[q][k] = sine * a + cosine * b;
          const [c, d] = [basis[p][k], basis[q][k]];
          basis[p][k] = cosine * c - sine * d;
          basis[q][k] = sine * c + cosine * d;
        }
      }
    }
  }
  return basis
    .map((vector, i) => ({ vector, spread: matrix[i][i] }))
    .sort((a, b) => b.spread - a.spread)
    .slice(0, count)
    .map(({ vector }) => {
      // An eigenvector may point either way; settle on one, so that the files never change
      const heavy = vector.reduce((most, value) => (Math.abs(value) > Math.abs(most) ? value : most), 0);
      return Array.from(vector, (value) => value * Math.sign(heavy));
    });
}
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let sum = 0;
  for (let index = 0; index < b.length; index += 1) sum += a[index] * b[index];
  return sum;
};

// All words lean the same way for reasons that have nothing to do with their
// meaning. Without the average and the five strongest directions they differ more.
const sample = full.slice(0, 20000);
const mean = Float64Array.from({ length: 100 }, (_, at) => sample.reduce((sum, vector) => sum + vector[at], 0) / sample.length);
const centred = full.map((vector) => vector.map((value, at) => value - mean[at]));
const shared = directions(centred.slice(0, 20000), 5);
const clean = centred.map((vector) => {
  const rest = Float64Array.from(vector);
  for (const direction of shared) {
    const along = dot(vector, direction);
    for (let at = 0; at < 100; at += 1) rest[at] -= along * direction[at];
  }
  return unit(rest);
});

// A word at position n is used about 1/(12n) of the time
const weights = wordList.map((_, position) => 0.001 / (0.001 + 1 / (12 * (position + 1))));
const allWords: Words = { index: new Map(wordList.map((word, at) => [word, at])), dims: 100, vectors: clean.flatMap((vector) => [...vector]), weights };
const fullStores = texts.map((text) => embedStore(text, allWords));

// Fewer numbers: keep the directions in which the stores differ, because the
// rest of a question's vector cannot change the order of the stores.
const kept = directions(fullStores, DIMS);
const small = clean.map((vector) => kept.map((direction) => dot(vector, direction)));
const largest = small.reduce((most, vector) => Math.max(most, ...vector.map(Math.abs)), 0);

// The vocabulary: every word of the stores, the most common words, and then the
// words that come closest to something a store sells
const needed = new Set(texts.flatMap(([name, , sells]) => [kindOf(name), ...sells].join(" ").toLowerCase().match(/[a-z]+/g) ?? []));
const plain = wordList.map((word, at) => ({ word, at })).filter(({ word }) => /^[a-z]{3,}$/.test(word));
const everyday = new Set(EVERYDAY);
const chosen = new Set([...plain.slice(0, COMMON).map(({ at }) => at), ...plain.filter(({ word }) => needed.has(word) || everyday.has(word)).map(({ at }) => at)]);
const distinct = [...new Map(texts.map((text, at) => [kindOf(text[0]), at])).values()].map((at) => fullStores[at]);
const close = plain
  .filter(({ at }) => !chosen.has(at))
  .map(({ at }) => ({ at, score: Math.max(...distinct.map((store) => dot(clean[at], store))) - Math.log10(at) * 0.1 }))
  .sort((a, b) => b.score - a.score);
for (const { at } of close.slice(0, VOCABULARY - chosen.size)) chosen.add(at);
const vocabulary = [...chosen].sort((a, b) => a - b);

const base64 = (values: number[]) => Buffer.from(Int8Array.from(values).buffer).toString("base64");
const file: WordsFile = {
  dims: DIMS,
  words: vocabulary.map((at) => wordList[at]).join(" "),
  vectors: base64(vocabulary.flatMap((at) => small[at].map((value) => Math.round((value / largest) * 127)))),
  weights: Buffer.from(vocabulary.map((at) => Math.max(1, Math.round(weights[at] * 255)))).toString("base64"),
};
const words = readWords(file);
const vectors = texts.map((text) => embedStore(text, words));

/** t-SNE: neighbours in many dimensions become neighbours in two */
function layout(points: number[][]): Point[] {
  const count = points.length;
  const joint = new Float64Array(count * count);
  for (let i = 0; i < count; i += 1) {
    const distance = points.map((point) => 2 - 2 * dot(point, points[i]));
    let [low, high, beta] = [0, Infinity, 1];
    let row = new Float64Array(count);
    for (let step = 0; step < 40; step += 1) {
      row = Float64Array.from(distance, (value, j) => (j === i ? 0 : Math.exp(-value * beta)));
      const sum = row.reduce((a, b) => a + b, 0) || 1e-12;
      let entropy = 0;
      row.forEach((value, j) => {
        row[j] = value / sum;
        if (row[j] > 1e-12) entropy -= row[j] * Math.log(row[j]);
      });
      if (Math.abs(entropy - Math.log(PERPLEXITY)) < 1e-4) break;
      if (entropy > Math.log(PERPLEXITY)) low = beta;
      else high = beta;
      beta = high === Infinity ? beta * 2 : (low + high) / 2;
    }
    row.forEach((value, j) => {
      joint[i * count + j] += value / (2 * count);
      joint[j * count + i] += value / (2 * count);
    });
  }
  const start = directions(points, 3);
  const at = Float64Array.from({ length: count * 2 }, (_, n) =>
    // A start without order, the same every time
    dot(points[n >> 1], start[1 + (n & 1)]) * 1e-4 + Math.sin((n + 1) ** 2 * SEED) * 1e-2);
  const speed = new Float64Array(count * 2);
  const affinity = new Float64Array(count * count);
  for (let step = 0; step < 900; step += 1) {
    let total = 0;
    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const value = 1 / (1 + (at[i * 2] - at[j * 2]) ** 2 + (at[i * 2 + 1] - at[j * 2 + 1]) ** 2);
        affinity[i * count + j] = value;
        total += 2 * value;
      }
    }
    const early = step < 200 ? 12 : 1;
    const slope = new Float64Array(count * 2);
    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const value = affinity[i * count + j];
        const pull = 4 * (early * joint[i * count + j] - value / total) * value;
        for (const axis of [0, 1]) {
          const force = pull * (at[i * 2 + axis] - at[j * 2 + axis]);
          slope[i * 2 + axis] += force;
          slope[j * 2 + axis] -= force;
        }
      }
    }
    for (let n = 0; n < at.length; n += 1) {
      speed[n] = (step < 200 ? 0.5 : 0.8) * speed[n] - 90 * slope[n];
      at[n] += speed[n];
    }
  }
  return Array.from({ length: count }, (_, i) => ({ x: at[i * 2], y: at[i * 2 + 1] }));
}

/** Fills the frame, then pushes dots apart until none covers another */
function settle(points: Point[]): Point[] {
  const edge = 10;
  const inset = 34;
  const spread = (values: number[], room: number) => {
    const sorted = [...values].sort((a, b) => a - b);
    const [low, high] = [sorted[0], sorted[sorted.length - 1]];
    return values.map((value) => {
      const straight = (value - low) / (high - low);
      // Partly by rank, so that the corners of the frame are used too
      const ranked = sorted.indexOf(value) / (sorted.length - 1);
      return inset + (0.6 * straight + 0.4 * ranked) * (room - 2 * inset);
    });
  };
  const x = spread(points.map((point) => point.x), MAP.width);
  const y = spread(points.map((point) => point.y), MAP.height);
  const gap = 12.5;
  for (let step = 0; step < 400; step += 1) {
    for (let i = 0; i < x.length; i += 1) {
      for (let j = i + 1; j < x.length; j += 1) {
        const [dx, dy] = [x[j] - x[i], y[j] - y[i]];
        const distance = Math.hypot(dx, dy) || 0.01;
        if (distance >= gap) continue;
        const push = ((gap - distance) / distance) * 0.25;
        x[i] -= dx * push;
        y[i] -= dy * push;
        x[j] += dx * push;
        y[j] += dy * push;
      }
      x[i] = Math.min(MAP.width - edge, Math.max(edge, x[i]));
      y[i] = Math.min(MAP.height - edge, Math.max(edge, y[i]));
    }
  }
  return x.map((value, i) => ({ x: Math.round(value), y: Math.round(y[i]) }));
}
const settled = settle(layout(vectors));
// Up and down mean nothing on this map, so the first answer goes in the upper half,
// where it shows without scrolling
const firstStore = nearest(embed(QUESTIONS[0], words)!, vectors, 1)[0].store;
const places = settled[firstStore].y > MAP.height / 2 ? settled.map(({ x, y }) => ({ x, y: MAP.height - y })) : settled;

const answer = (question: string) => nearest(embed(question, words)!, vectors, LIMIT);

// Names of the areas: the kind of store in each cluster, as a shopper would say it
const PLURAL: Record<string, string> = {
  Pet: "Pets", Handbag: "Handbags", Book: "Books", Toy: "Toys", Camera: "Cameras", Watch: "Watches", Tool: "Tools",
  Candle: "Candles", Drone: "Drones", Beverage: "Drinks", Speaker: "Speakers", Headphone: "Headphones", Craft: "Crafts",
  "Automotive Part": "Car parts", "Car Accessory": "Car accessories", "Smart TV": "TVs", "Picture Frame": "Picture frames",
  "Musical Instrument": "Instruments", Microphone: "Microphones", "VR Headset": "VR headsets", Turntable: "Turntables",
  Appliance: "Appliances", "Kitchen Appliance": "Kitchen", Beauty: "Beauty", "Gourmet Food": "Gourmet food",
  "Storage Solution": "Storage", "Seasonal Decoration": "Decorations", "Wearable Technology": "Wearables",
};
const areaName = (kind: string) => {
  const short = kind.replace(/ (Supply|Products?|Equipment)$/, "");
  const spoken = PLURAL[kind] ?? PLURAL[short] ?? short;
  return spoken === "DJ" || spoken === "VR headsets" || spoken === "TVs" ? spoken : spoken[0] + spoken.slice(1).toLowerCase();
};
const middle = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];
type Box = { left: number; right: number; top: number; bottom: number };
const apart = (a: Box, b: Box) => a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top;

type Area = { name: string; x: number; y: number; wide: boolean };
const kinds = [...new Set(texts.map(([name]) => kindOf(name)))].map((kind) => {
  const members = places.filter((_, at) => kindOf(texts[at][0]) === kind);
  const x = middle(members.map((place) => place.x));
  const y = middle(members.map((place) => place.y));
  const near = members.filter((place) => Math.hypot(place.x - x, place.y - y) < 60);
  return { kind, x, y, near, score: near.length * (near.length / members.length) };
}).filter(({ near }) => near.length > 4).sort((a, b) => b.score - a.score || a.kind.localeCompare(b.kind));

const areas: Area[] = [];
// The page opens with the answer to the first question, so no name may cover that
const opening = answer(QUESTIONS[0]);
const asked = placeQuestion(QUESTIONS[0], opening, places);
const around = [asked, ...opening.map(({ store }) => places[store])];
const answered: Box = {
  left: Math.min(...around.map(({ x }) => x)) - 6, right: Math.max(...around.map(({ x }) => x)) + 6,
  top: Math.min(...around.map(({ y }) => y)) - 6, bottom: Math.max(...around.map(({ y }) => y)) + 6,
};
const length = QUESTIONS[0].length * 9 + 20;
const phrase: Box = {
  left: asked.side === "left" ? asked.x - length : asked.x, right: asked.side === "left" ? asked.x : asked.x + length,
  top: asked.y - 14, bottom: asked.y + 14,
};
const boxes: Record<"wide" | "narrow", Box[]> = { wide: [answered, phrase], narrow: [answered] };
for (const { kind, x, y, near } of kinds) {
  const name = areaName(kind);
  // Half of the label, in map units, on a wide screen and on a phone
  const half = { wide: { x: name.length * 3.9 + 5, y: 11 }, narrow: { x: name.length * 8.7 + 16, y: 19 } };
  const top = Math.min(...near.map((place) => place.y));
  const bottom = Math.max(...near.map((place) => place.y));
  const left = Math.min(...near.map((place) => place.x)) - half.wide.x - 2;
  const right = Math.max(...near.map((place) => place.x)) + half.wide.x + 2;
  // Above or below the cluster, a little to the side, beside it, or on top of it
  const spots = [
    ...[top - 14, bottom + 14].flatMap((at) => [0, -14, 14, -32, 32].map((shift) => ({ x: x + shift, y: at, cost: Math.abs(shift) / 14 }))),
    ...[left, right].flatMap((at) => [0, -12, 12].map((shift) => ({ x: at, y: y + shift, cost: 1.5 }))),
    { x, y, cost: 3 },
  ];
  const options = spots.map((spot) => {
    const box = (size: Point): Box => ({ left: spot.x - size.x, right: spot.x + size.x, top: spot.y - size.y, bottom: spot.y + size.y });
    const covered = places.filter((place) => !apart(box(half.wide), { left: place.x - 3, right: place.x + 3, top: place.y - 3, bottom: place.y + 3 })).length;
    return { ...spot, wide: box(half.wide), narrow: box(half.narrow), cost: spot.cost + covered };
  }).filter(({ wide }) => wide.left > 0 && wide.right < MAP.width && wide.top > 0 && wide.bottom < MAP.height
    && boxes.wide.every((box) => apart(box, wide))).sort((one, other) => one.cost - other.cost);
  const best = options[0];
  if (!best || best.cost > 5) continue;
  boxes.wide.push(best.wide);
  const fits = best.narrow.left > 0 && best.narrow.right < MAP.width && boxes.narrow.every((box) => apart(box, best.narrow));
  if (fits) boxes.narrow.push(best.narrow);
  areas.push({ name, x: Math.round(best.x), y: Math.round(best.y), wide: !fits });
}

const questions = QUESTIONS.map((text) => ({
  text,
  answers: answer(text).map(({ store, score }) => ({ store, score: Number(score.toFixed(2)) })),
}));
const mentioned = [...new Set(questions.flatMap(({ answers }) => answers.map(({ store }) => store)))];

function write(path: string, content: unknown) {
  const text = JSON.stringify(content);
  writeFileSync(new URL(path, root), `${text}\n`);
  console.log(`${path}: ${Math.round(text.length / 1024)} KB, ${Math.round(gzipSync(text).length / 1024)} KB compressed`);
}
write("app/lib/ai/storeMap.json", {
  places: packPlaces(places), areas, questions, words: vocabulary.length,
  stores: Object.fromEntries(mentioned.map((at) => [at, texts[at]])),
});
write("public/data/store-map.json", texts);
write("public/data/words.json", file);

// The cost: of the eight nearest stores by all 100 numbers of all words, how many
// remain, counting a store as good when its full score is within 0.02 of theirs
let same = 0;
for (const question of MEASURED) {
  const exact = embed(question, allWords)!;
  const scores = fullStores.map((store) => dot(store, exact));
  const last = [...scores].sort((a, b) => b - a)[LIMIT - 1];
  const found = answer(question);
  same += found.filter(({ store }) => scores[store] >= last - 0.02).length / LIMIT;
  console.log(`${question}: ${found.map(({ store, score }) => `${kindOf(texts[store][0])} ${score.toFixed(2)}`).join(", ")}`);
}
console.log(`${vocabulary.length} of ${pack.words.length} words, ${DIMS} of 100 numbers in 8 bits: ${Math.round((same / MEASURED.length) * 100)}% of the nearest stores stay`);
