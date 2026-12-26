// Collects the stores that the documentation names, in its examples or in the
// results it prints, and that are not among the 1,000 of the home page.
//
//   node scripts/docs-stores.mjs <stores.ndjson>
//
// The input is the same export that scripts/sample-stores.mjs takes. Run it
// after `npm run compile`, which brings the documentation into the repository.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT = join(ROOT, 'public/data/stores-docs.json');

const input = process.argv[2];
if (!input) {
  console.error('Usage: node scripts/docs-stores.mjs <stores.ndjson>');
  process.exit(1);
}

const documentation = ['reference', 'articles']
  .flatMap((folder) => readdirSync(join(ROOT, folder), { recursive: true }).map((file) => join(ROOT, folder, file)))
  .filter((file) => file.endsWith('.md'))
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');
const quoted = new Set([...documentation.matchAll(/(["'])((?:(?!\1)[^\\\n])*)\1/g)].map((match) => match[2]));

const sampled = new Set(JSON.parse(readFileSync(join(ROOT, 'public/data/stores-sample.json'), 'utf8')).map((store) => store._id));
const stores = readFileSync(input, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
const wanted = stores.filter((store) => !sampled.has(store._id) && (quoted.has(store._id) || quoted.has(store.name)));

writeFileSync(OUTPUT, JSON.stringify(wanted));
console.log(`Wrote ${wanted.length} stores`);
