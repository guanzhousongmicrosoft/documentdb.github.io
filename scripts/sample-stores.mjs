// Draws the 1,000 stores that the home page playground queries in the browser.
//
//   node scripts/sample-stores.mjs <stores.ndjson>
//
// The input is the full sample data of the container (--init-data true), one
// document per line, exported in mongosh with
//   use StoreData
//   db.stores.find().forEach((store) => print(EJSON.stringify(store)))
import { readFileSync, writeFileSync } from 'node:fs';

const COUNT = 1000;
const OUTPUT = new URL('../public/data/stores-sample.json', import.meta.url);

const input = process.argv[2];
if (!input) {
  console.error('Usage: node scripts/sample-stores.mjs <stores.ndjson>');
  process.exit(1);
}
const stores = readFileSync(input, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));

const revenueOf = (store) => (typeof store.sales?.revenue === 'number' ? store.sales.revenue : 0);
const sizeOf = (store) => JSON.stringify(store).length;
// Ordering by a hash of the id mixes the stores, and gives the same sample every time
const hash = (text) => [...String(text)].reduce((sum, letter) => Math.imul(sum ^ letter.charCodeAt(0), 16777619) >>> 0, 2166136261);
const mixed = (list) => [...list].sort((a, b) => hash(a._id) - hash(b._id));

const chosen = new Set();
const choose = (list) => list.forEach((store) => chosen.add(store._id));
const rest = (list) => list.filter((store) => !chosen.has(store._id));

// The five largest, so that "which five earn the most" has the true answer
choose([...stores].sort((a, b) => revenueOf(b) - revenueOf(a)).slice(0, 5));
// The stores that the docs examples look up
choose(stores.filter((store) => store.city === 'Marvinfort'));
// The few with uncommon fields, which show that documents can differ
choose(stores.filter((store) =>
  (store.operatingHours || store.address || store.storeLocation || store.performance || store.reviewDate) && sizeOf(store) < 3000));
// Enough large stores for the first question to light up part of the field
choose(mixed(rest(stores).filter((store) => revenueOf(store) > 100000 && store.company && sizeOf(store) <= 2200)).slice(0, 58));
choose(mixed(rest(stores).filter((store) => revenueOf(store) > 0 && store.company && sizeOf(store) <= 1200)).slice(0, COUNT - chosen.size));

const sample = stores.filter((store) => chosen.has(store._id));
writeFileSync(OUTPUT, JSON.stringify(sample));
console.log(`Wrote ${sample.length} of ${stores.length} stores`);
