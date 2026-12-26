// Asks a DocumentDB server what it does with each name on the page "What works
// here", and compares the answers with app/lib/support/support.json.
//
//   node scripts/check-support.mjs --docker <container>
//   node scripts/check-support.mjs "<connection string>"
//
// --docker runs mongosh inside the container and signs in with the USERNAME
// and PASSWORD it was started with. A connection string needs mongosh on the
// PATH. Only --docker can change server settings, so without it the names that
// need one are only asked whether they are still refused.
//
//   --write        rewrite support.json with the answers
//   --only <text>  ask only the names that contain this text. Writes nothing.
//
// Use a server that you can throw away, with the sample stores: the examples
// add and change data, settings and rights of the user "admin", and put them back.
//   docker run -d --name support -e USERNAME=admin -e PASSWORD=<password> \
//     ghcr.io/documentdb/documentdb/documentdb-local:latest --init-data true
//
// The examples and the results they should give are in support-examples.mjs.
// When a new release refuses something it did before, or accepts something new,
// the script says so and keeps the old entry. Correct the example, then --write.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { checks } from './support-examples.mjs';

const REPORT = new URL('../app/lib/support/support.json', import.meta.url);
const MARK = '@answer@';

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { docker: { type: 'string' }, write: { type: 'boolean' }, only: { type: 'string' } },
});
const container = options.docker;
if (!container && !positionals[0]) {
  console.error('Usage: node scripts/check-support.mjs --docker <container> | "<connection string>" [--write] [--only <text>]');
  process.exit(2);
}

function run(command, args, input) {
  const { status, stdout, stderr, error } = spawnSync(command, args, { input, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (error) throw error;
  if (status !== 0) throw new Error(`${command} ended with ${status}\n${stderr}${stdout.slice(-2000)}`);
  return stdout;
}

function connectionString() {
  if (positionals[0]) return positionals[0];
  const [user, password] = ['USERNAME', 'PASSWORD'].map((name) =>
    encodeURIComponent(run('docker', ['exec', container, 'printenv', name]).trim()));
  return `mongodb://${user}:${password}@localhost:10260/?authSource=admin&tls=true&tlsAllowInvalidCertificates=true&directConnection=true`;
}
const uri = connectionString();

/** Runs a script in mongosh and returns what it printed with report() */
function shell(script) {
  const folder = mkdtempSync(join(tmpdir(), 'support-'));
  const file = join(folder, 'script.js');
  const source = `const report = (value) => print(${JSON.stringify(MARK)} + EJSON.stringify(value));\n${script}`;
  try {
    writeFileSync(file, source);
    const inside = '/tmp/check-support.js';
    if (container) run('docker', ['exec', '-i', container, 'sh', '-c', `cat > ${inside}`], source);
    const output = container
      ? run('docker', ['exec', container, 'mongosh', uri, '--quiet', '--norc', '--file', inside])
      : run('mongosh', [uri, '--quiet', '--norc', '--file', file]);
    return output.split('\n').filter((line) => line.includes(MARK)).map((line) => JSON.parse(line.slice(line.indexOf(MARK) + MARK.length)));
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** Changes settings and rights of the server */
function change(statements) {
  const psql = [...statements, 'SELECT pg_reload_conf()'].flatMap((statement) => ['-c', statement]);
  run('docker', ['exec', container, 'psql', '-q', '-h', 'localhost', '-p', '9712', '-d', 'postgres', ...psql]);
  // The open connections read the new configuration a moment later
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
}

/** The code of an example, so that its last statement ends up in `answer` */
function keepAnswer(code) {
  const statements = code.split(/\n(?=[a-z])/);
  const last = statements.pop();
  return `${statements.join('\n')}\nanswer = ${last}`;
}

// Written as text, because it runs in the shell
const isWorkedOut = (expect) => typeof expect === 'string' && expect.startsWith('(stores) =>');

const SAVE = 'const saved = db.stores.findOne({ city: "Mertzfort" });';
const RESTORE = 'db.stores.replaceOne({ _id: saved._id }, saved);';

function scriptFor(check, delivered) {
  const { drops = [], before = '', show = 'answer', after = '', expect } = check;
  const drop = drops.map((name) => `db.getCollection(${JSON.stringify(name)}).drop();`).join(' ');
  return `{
  let answer; let step = "before"; const result = { id: ${JSON.stringify(idOf(check))} };
  ${check.restores ? SAVE : ''}
  try {
    ${drop}
    ${delivered && check.server ? `try { ${before} } catch {}` : before}
    step = "example";
    ${keepAnswer(check.example ?? check.test)}
    if (answer && typeof answer.toArray === "function") answer = answer.toArray();
    step = "show";
    result.answer = ${show};
    ${isWorkedOut(expect) ? `result.expected = (${expect})(stores);` : ''}
  } catch (error) {
    const first = error.writeErrors?.[0]?.err ?? error.writeErrors?.[0] ?? error;
    result.error = { step, message: first.errmsg ?? error.message, code: first.code ?? error.code };
  }
  try { ${after} } catch (error) { result.cleanup = error.message; }
  try { ${drop} ${check.restores ? RESTORE : ''} } catch (error) { result.cleanup = error.message; }
  report(result);
}`;
}

const idOf = ({ kind, name }) => `${kind} ${name}`;

/** `delivered`: the server is as it comes, so what `server` allows may still fail */
function ask(list, delivered) {
  if (!list.length) return new Map();
  const needsStores = list.some(({ expect }) => isWorkedOut(expect));
  const answers = shell(`db = db.getSiblingDB("StoreData");
const admin = db.getSiblingDB("admin");
const PASSWORD = ${JSON.stringify(decodeURIComponent(new URL(uri).password))};
${needsStores ? 'const stores = db.stores.find().toArray();' : ''}
${[...list].sort((a, b) => !!a.last - !!b.last).map((check) => scriptFor(check, delivered)).join('\n')}`);
  return new Map(answers.map((answer) => [answer.id, answer]));
}

/** Equal, whatever the order of the fields, and with room for rounding in the last digits */
function same(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b;
  const keys = Object.keys(a);
  return Array.isArray(a) === Array.isArray(b) && keys.length === Object.keys(b).length && keys.every((key) => key in b && same(a[key], b[key]));
}

const short = (value) => {
  const text = JSON.stringify(value) ?? 'nothing';
  return text.length > 300 ? `${text.slice(0, 300)}...` : text;
};

/** What is wrong with the answer of a name that should give one */
function problemWith({ expect }, result) {
  if (!result) return 'The shell gave no answer';
  if (result.error) return `The ${result.error.step} step failed: ${result.error.message} (${result.error.code})`;
  const expected = isWorkedOut(expect) ? result.expected : expect;
  if (result.cleanup) return `It could not clean up: ${result.cleanup}`;
  if (!same(JSON.parse(JSON.stringify(result.answer ?? null)), expected)) return `It gave ${short(result.answer)} and should give ${short(expected)}`;
  return undefined;
}

const stateOf = (check) => (check.server ? 'setting' : check.refused ? 'no' : check.ignored ? 'ignored' : 'works');

// Internal errors start with an id that is new each time
const refusalOf = ({ error }) => ({ message: error.message.replace(/^\[ActivityId=[^\]]*\] /, ''), code: error.code });

const wanted = checks.filter(({ name }) => !options.only || name.toLowerCase().includes(options.only.toLowerCase()));
const [server] = shell('report({ versions: db.hello().internal?.documentdb_versions, stores: db.getSiblingDB("StoreData").stores.countDocuments() })');
if (!server?.stores) {
  console.error('The server has no sample stores. Start the container with --init-data true.');
  process.exit(1);
}
const version = server.versions.at(-1);
console.log(`DocumentDB ${version}, ${wanted.length} names`);

const answers = ask(wanted, true);
const withChanges = new Map();
if (container) {
  const groups = Map.groupBy(wanted.filter(({ server }) => server), ({ server }) => JSON.stringify(server));
  for (const [key, list] of groups) {
    const { on, off } = JSON.parse(key);
    change(on);
    try {
      for (const [id, answer] of ask(list)) withChanges.set(id, answer);
    } finally {
      change(off);
    }
  }
}

const previous = JSON.parse(readFileSync(REPORT, 'utf8'));
const before = new Map(previous.entries.map((entry) => [idOf(entry), entry]));
const entries = [];
const problems = [];

for (const check of wanted) {
  const id = idOf(check);
  const state = stateOf(check);
  const answer = answers.get(id);
  const refused = state === 'no' || state === 'setting';
  let problem;
  if (refused && answer?.error?.step !== 'example') {
    problem = answer && !answer.error ? `It is no longer refused. It gives ${short(answer.answer)}` : problemWith(check, answer);
  } else if (!refused) {
    problem = problemWith(check, answer);
  } else if (state === 'setting' && container) {
    problem = problemWith(check, withChanges.get(id));
  }
  if (problem) {
    problems.push(`${id}: ${problem}`);
    if (before.has(id)) entries.push(before.get(id));
    continue;
  }
  const { name, kind, note, differs, aliases, example } = check;
  entries.push({ name, kind, state, note, differs, ...(refused && !check.quiet ? refusalOf(answer) : {}), aliases, example });
}

const order = ['command', 'stage', 'query', 'expression', 'accumulator', 'update', 'option'];
// "$" sorts before letters in every case, and capitals do not matter
const key = ({ name }) => name.toLowerCase();
entries.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (key(a) < key(b) ? -1 : 1));

const tidy = (entry) => JSON.parse(JSON.stringify(entry));
const now = new Map(entries.map((entry) => [idOf(entry), tidy(entry)]));
const changes = [];
for (const [id, entry] of now) {
  const old = before.get(id);
  if (!old) changes.push(`+ ${id}: ${entry.state}`);
  else for (const field of new Set([...Object.keys(old), ...Object.keys(entry)])) {
    if (!same(old[field], entry[field])) changes.push(`~ ${id}: ${field} was ${short(old[field])}, now ${short(entry[field])}`);
  }
}
if (!options.only) for (const id of before.keys()) if (!now.has(id)) changes.push(`- ${id}`);

const count = (state) => entries.filter((entry) => entry.state === state).length;
console.log(['works', 'setting', 'ignored', 'no'].map((state) => `${state} ${count(state)}`).join(', '));
console.log(changes.length ? `\nChanged since ${previous.version}, ${previous.checked}:\n${changes.join('\n')}` : `Nothing changed since ${previous.version}, ${previous.checked}`);
if (problems.length) console.log(`\nNot as the examples say. Look at each and correct support-examples.mjs:\n${problems.join('\n')}`);

if (options.write && !options.only) {
  // One entry on each line keeps the file small and its changes readable
  const lines = entries.map((entry) => `    ${JSON.stringify(entry)}`).join(',\n');
  writeFileSync(REPORT, `{\n  "version": ${JSON.stringify(version)},\n  "checked": "${new Date().toISOString().slice(0, 10)}",\n  "entries": [\n${lines}\n  ]\n}\n`);
  console.log(`\nWrote ${entries.length} names`);
}
process.exitCode = problems.length ? 1 : 0;
