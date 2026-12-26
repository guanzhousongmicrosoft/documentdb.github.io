import { execFileSync } from 'node:child_process';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Home from '../app/page';
import { size } from '../app/lib/move/sizes';
import { claims } from '../app/components/move/Dependencies';
import LeftOut from '../app/components/move/LeftOut';
import { copyPlan, type AskedReport } from '../app/lib/move/askServer';
import { copyAddresses, copyCommand, databaseName, needsUser, newAddress, oldAddress, places } from '../app/lib/move/commands';
import { asMarkdown, oneEach, sortUses, stopsCopy, verdict } from '../app/lib/move/summary';
import type { CodeReport, Use } from '../app/lib/move/types';
import { getSupport } from '../app/lib/support/support';
import { defaultChoices, type Choices } from '../app/lib/quickStart';

const { entries } = getSupport();
const choices: Choices = { ...defaultChoices, password: 'k7mpx2qa9rtw4hzd' };
const home = renderToStaticMarkup(createElement(Home));
const textOf = (html: string) => html.replace(/<[^>]+>/g, '').replaceAll('&#x27;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&');

// Runs a command line in a real shell in which the tools only print their arguments
function argumentsOf(command: string) {
  const script = `show() { printf '%s\\0' "$@" >&2; }\nmongodump() { show mongodump "$@"; }\nmongorestore() { show mongorestore "$@"; }\n{ ${command}; } 2>&1`;
  const words = execFileSync('sh', ['-c', script], { encoding: 'utf8' }).split('\0').slice(0, -1);
  const second = words.indexOf('mongorestore');
  // The two run side by side, so either can print first
  return second > 0 ? [words.slice(1, second), words.slice(second + 1)] : [words.slice(words.indexOf('mongodump') + 1), words.slice(1, words.indexOf('mongodump'))];
}

describe('copy command', () => {
  it('reads one database and writes it to the container', () => {
    const [dump, restore] = argumentsOf(copyCommand(choices, 'local', 'shop').text);
    expect(dump).toEqual(['--uri', 'mongodb://localhost:27017', '--db', 'shop', '--archive']);
    expect(restore).toEqual(['--uri', 'mongodb://admin:k7mpx2qa9rtw4hzd@localhost:10260', '--archive']);
  });

  it('looks for the user of a server in admin, not in the database that it copies', () => {
    const [dump] = argumentsOf(copyCommand(choices, 'server', 'shop').text);
    expect(new URL(dump[1].replace('<USER>', 'user').replace('<HOST>', 'host')).searchParams.get('authSource')).toBe('admin');
    // The DNS record of an Atlas cluster says the same
    expect(places.find(({ id }) => id === 'atlas')!.address).toMatch(/^mongodb\+srv:/);
  });

  it('names a user when the old server asks for one', () => {
    const [dump] = argumentsOf(copyCommand(choices, 'local', 'shop', [], true).text);
    expect(dump[1]).toBe('mongodb://<USER>@localhost:27017/?authSource=admin');
    expect(needsUser('local')).toBe(false);
    expect(needsUser('local', true)).toBe(true);
    expect(needsUser('server')).toBe(true);
    // The other places have a user already
    expect(copyCommand(choices, 'server', 'shop', [], true)).toEqual(copyCommand(choices, 'server', 'shop'));
  });

  it('leaves out what the tools cannot restore', () => {
    const [dump] = argumentsOf(copyCommand(choices, 'local', 'shop', ['log', 'my weather']).text);
    expect(dump.slice(4)).toEqual(['--excludeCollection', 'log', '--excludeCollection', 'my weather', '--archive']);
  });

  it('goes through a file in PowerShell, whose pipes change binary data', () => {
    const { text } = copyCommand({ ...choices, terminal: 'powershell' }, 'local', 'shop');
    expect(text).not.toContain('|');
    expect(text).not.toContain('\\');
    expect(text.match(/--archive=copy\.archive/g)).toHaveLength(2);
  });

  it('never lets a typed name out of its argument', () => {
    expect(databaseName('shop; rm -rf ~')).toBe('shoprm-rf');
    expect(databaseName(`a'b"c$d/e`)).toBe('abcde');
    expect(databaseName('  ')).toBe('mydb');
    expect(databaseName('größe_2')).toBe('größe_2');
  });

  it('changes nothing but the address in the settings of the app', () => {
    expect(oldAddress('shop').text).toBe('mongodb://localhost:27017/shop');
    expect(oldAddress('shop', 'local', true).text).toBe('mongodb://<USER>:<PASSWORD>@localhost:27017/shop?authSource=admin');
    expect(oldAddress('shop', 'server').text).toBe('mongodb://<USER>:<PASSWORD>@<HOST>:27017/shop?authSource=admin');
    expect(oldAddress('shop', 'atlas').text).toBe('mongodb+srv://<USER>:<PASSWORD>@<CLUSTER>.mongodb.net/shop');
    const url = new URL(newAddress(choices, 'shop').text);
    expect(url.pathname).toBe('/shop');
    // DocumentDB applies a write twice when the driver sends it again
    expect(url.search).toBe('?retryWrites=false');
  });
});

describe('summary of a check', () => {
  const use = (name: string, total = 1): Use => ({
    name, total, places: [{ file: 'src/orders.ts', line: 12 }], entries: entries.filter((entry) => entry.name === name),
  });
  const report = (uses: Use[]): CodeReport => ({ from: 'code', folder: 'shop', files: 3, matching: 1, uses });

  it('says how much works', () => {
    expect(verdict(report([]))).toBe('No MongoDB in here');
    expect(verdict({ from: 'server', uses: [] } as unknown as AskedReport)).toBe('The answer has no counters');
    expect(verdict({ ...report([]), files: 0 })).toBe('No MongoDB query in this text');
    expect(verdict(report([use('$match')]))).toBe('The one MongoDB feature it uses works');
    expect(verdict(report([use('$lookup')]))).toBe('The one MongoDB feature it uses works, with a difference');
    expect(verdict(report([use('$group'), use('$match')]))).toBe('All 2 MongoDB features it uses work');
    expect(verdict(report([use('$group'), use('$match'), use('$lookup')]))).toBe('All 3 MongoDB features it uses work, 1 with a difference');
    expect(verdict(report([use('$match'), use('$changeStream')]))).toBe('1 of the 2 MongoDB features it uses needs attention');
    expect(verdict(report([use('$match'), use('$changeStream'), use('$notTried')]))).toBe('2 of the 3 MongoDB features it uses need attention');
  });

  it('puts what does not work first, and names nothing as working that nobody tried', () => {
    const sorted = sortUses([use('$match'), use('$lookup'), use('$changeStream'), use('$notTried')]);
    expect(sorted.trouble.map((item) => item.use.name)).toEqual(['$changeStream']);
    expect(sorted.unknown.map(({ name }) => name)).toEqual(['$notTried']);
    // It works, but can leave a list empty without an error
    expect(sorted.differs.map(({ name }) => name)).toEqual(['$lookup']);
    expect(sorted.works.map(({ name }) => name)).toEqual(['$match']);
  });

  it('starts with what costs the most work', () => {
    const replicaSet = { ...use('replicaSet'), entries: entries.filter(({ name }) => name === 'replSetGetStatus') };
    const sorted = sortUses([replicaSet, use('$where'), use('$changeStream')]);
    expect(sorted.trouble.map((item) => item.use.name)).toEqual(['$changeStream', '$where', 'replicaSet']);
  });

  it('says for everything that differs when it does', () => {
    const differs = entries.filter((entry) => entry.differs);
    expect(differs.length).toBeGreaterThan(20);
    expect(differs.filter(({ state, note }) => state !== 'works' || !note)).toEqual([]);
  });

  it('counts a name once, with the places of all its uses', () => {
    const at = (file: string, line: number) => ({ file, line });
    const stage = { ...use('$set', 3), places: [at('a.ts', 1), at('a.ts', 2), at('b.ts', 9)], entries: entries.filter(({ name, kind }) => name === '$set' && kind === 'stage') };
    const update = { ...use('$set', 2), places: [at('a.ts', 2), at('c.ts', 4)], entries: entries.filter(({ name, kind }) => name === '$set' && kind === 'update') };
    const [both, ...others] = oneEach([stage, use('$match'), update]);
    expect(both).toMatchObject({ name: '$set', total: 4, places: [at('a.ts', 1), at('a.ts', 2), at('b.ts', 9), at('c.ts', 4)] });
    expect(both.entries.map(({ kind }) => kind)).toEqual(['stage', 'update']);
    expect(others.map(({ name }) => name)).toEqual(['$match']);
    // A server gives no places
    expect(oneEach([{ ...use('$set', 30), places: [] }, { ...use('$set', 12), places: [] }])).toMatchObject([{ total: 42 }]);
  });

  it('keeps two uses of a name apart when only one of them works', () => {
    const median = (kind: string) => ({ ...use('$median'), entries: entries.filter((entry) => entry.name === '$median' && entry.kind === kind) });
    expect(oneEach([median('accumulator'), median('expression')])).toHaveLength(2);
  });

  it('knows what a plain copy stops at', () => {
    const option = (name: string, entry: string) => ({ ...use(name), entries: entries.filter((one) => one.name === entry) });
    expect(stopsCopy(report([use('$lookup'), option('capped', 'Capped collections'), option('text', 'Text indexes')]))).toEqual(['capped', 'text']);
    expect(stopsCopy(report([use('$lookup'), option('unique', 'Unique indexes')]))).toEqual([]);
  });

  it('writes a list for a ticket, with the places in the code', () => {
    const text = asMarkdown(report([use('$changeStream', 7), use('$lookup'), use('$match')]), '1.3.0');
    expect(text).toMatch(/^# shop on DocumentDB 1\.3\.0\n/);
    expect(text).toMatch(/- \[ \] `\$changeStream`: not supported\. .+ \(`src\/orders\.ts:12` and 6 more\)/);
    expect(text).toMatch(/## Works, with a difference\n\n- \[ \] `\$lookup`: With a dot in as, .+ \(`src\/orders\.ts:12`\)\n/);
    expect(text).toContain('## Works\n\n`$match`');
  });
});

describe('a server that was asked', () => {
  // One capped collection, and one with an index that MongoDB writes in a newer version
  const asked: AskedReport = {
    from: 'server', version: '8.0.40', seconds: 90_000, uses: [], uncounted: [], signsIn: false, unread: ['the size of logs (role clusterMonitor)'],
    databases: [{ name: 'shop', collections: 3, documents: 1200, bytes: 70_273_902 }, { name: 'logs', collections: 1, documents: 1, bytes: 900 }],
    obstacles: [
      { kind: 'collection', database: 'shop', collection: 'log', entry: 'Capped collections' },
      { kind: 'index', database: 'shop', collection: 'notes', index: 'text_1', entry: 'Text indexes' },
    ],
    unusual: [
      { database: 'shop', collection: 'log', options: { capped: true, size: 4096 }, indexes: [] },
      { database: 'shop', collection: 'notes', options: {}, indexes: [{ v: 2, key: { _fts: 'text', _ftsx: 1 }, name: 'text_1', weights: { text: 1 }, default_language: 'english', language_override: 'language', textIndexVersion: 3 }] },
    ],
  };
  const { leaveOut, steps } = copyPlan(asked, 'shop', copyAddresses(choices, 'local'));

  it('leaves the collections with an obstacle out of the first copy', () => {
    const [dump] = argumentsOf(copyCommand(choices, 'local', 'shop', leaveOut).text);
    expect(dump.slice(4)).toEqual(['--excludeCollection', 'log', '--excludeCollection', 'notes', '--archive']);
    expect(copyPlan(asked, 'logs').leaveOut).toEqual([]);
  });

  it('copies each of them with the same addresses', () => {
    for (const { collection, copy } of steps) {
      const [dump, restore] = argumentsOf(copy!);
      expect(dump.slice(0, 6)).toEqual(['--uri', 'mongodb://localhost:27017', '--db', 'shop', '--collection', collection]);
      expect(restore.slice(0, 2)).toEqual(['--uri', 'mongodb://admin:k7mpx2qa9rtw4hzd@localhost:10260']);
    }
  });

  it('shows what happens to each, and the lines that follow', () => {
    const text = textOf(renderToStaticMarkup(createElement(LeftOut, { steps })));
    expect(text).toContain('2 collections need a command of their own');
    expect(text).toContain('It becomes an ordinary collection');
    expect(text).toContain('c.createIndex({ text: "text" }');
  });

  it('writes them on the checklist, with what the account could not read', () => {
    const text = asMarkdown(asked, '1.3.0');
    expect(text).toMatch(/^# MongoDB 8\.0\.40 on DocumentDB 1\.3\.0\n/);
    expect(text).toMatch(/- \[ \] `shop\.log`: It becomes an ordinary collection/);
    expect(text).toContain('## Your account could not read\n\n- the size of logs (role clusterMonitor)');
  });

  it('gives sizes as people say them', () => {
    expect([0, 900, 2_745, 70_273_902, 145_000_000, 1_270_000_000, 3.2e12].map(size)).toEqual(['0 bytes', '900 bytes', '2.7 KB', '70 MB', '145 MB', '1.3 GB', '3.2 TB']);
  });
});

describe('home page', () => {
  it('leads through the move in four steps', () => {
    const titles = [...home.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((match) => textOf(match[1])).filter((title) => /^\d/.test(title));
    expect(titles).toEqual(['1. Check your app', '2. Copy your data', '3. Change the connection string', '4. Change back if you have to']);
  });

  it.each(claims.flatMap(({ names, state }) => names.map((name) => [name, state] as const)))('says of %s what was found out: %s', (name, state) => {
    const found = entries.filter((entry) => entry.name === name);
    expect(found.length).toBeGreaterThan(0);
    // $set is a stage and an update operator, and the page speaks of all of them
    for (const entry of found) expect(entry.state).toBe(state);
  });

  it('puts no password in the static page', () => {
    const field = home.match(/<label[^>]*for="([^"]+)"[^>]*>Password<\/label>/)?.[1];
    expect(home.match(new RegExp(`<input[^>]*id="${field}"[^>]*>`))?.[0]).toContain('value=""');
    expect(textOf(home)).toContain('mongodb://<YOUR_USERNAME>:<YOUR_PASSWORD>@localhost:10260/'.replaceAll('<', '&lt;').replaceAll('>', '&gt;'));
  });
});
