import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { GET } from '../app/search-index.json/route';
import { buildSearchIndex, plainText, splitSections } from '../app/lib/search/buildIndex';
import { excerpt, highlight } from '../app/lib/search/highlight';
import { otherNames, sitePages, unlistedRoutes } from '../app/lib/search/pages';
import { prepareIndex, search } from '../app/lib/search/score';
import { startingPoints } from '../app/lib/search/starts';
import { isOneTypoApart, squash } from '../app/lib/search/words';
import { headingAnchor } from '../app/lib/docsAnchors';
import { samples } from '../app/data/samples';
import { getAllArticlePaths, getArticleByPath } from '../app/services/articleService';
import { getReferencesGroupedByTypeAndCategory } from '../app/services/referenceService';

const pages = buildSearchIndex();
const index = prepareIndex(pages);
const urls = new Set(pages.map((page) => page.url));

const find = (query: string) => search(index, query);
const first = (query: string) => find(query).groups[0]?.pages[0]?.page;
const inTop = (query: string, count = 3) => find(query).groups[0].pages.slice(0, count).map((hit) => hit.page.url);

describe('search index', () => {
  it('has one entry for every address', () => {
    expect(urls.size).toBe(pages.length);
    for (const page of pages) {
      expect(page.title).toBeTruthy();
      expect(page.url).toMatch(/^(\/|\/.+\/|https:\/\/.+)$/);
    }
  });

  it('covers every page written in code', () => {
    const routes = (fs.readdirSync('app', { recursive: true }) as string[])
      .map((file) => file.replace(/\\/g, '/'))
      .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.includes('[') && !file.startsWith('scratch-'))
      .map((file) => `/${file.replace(/page\.tsx$/, '')}`);
    expect(routes).toContain('/packages/');
    expect(routes.filter((route) => !urls.has(route) && !unlistedRoutes.includes(route))).toEqual([]);
    const jekyll = ['/blogs/', '/announcements/'];
    expect(sitePages.filter(({ url }) => !routes.includes(url) && !jekyll.includes(url))).toEqual([]);
  });

  it('covers every guide that has content', () => {
    const missing = getAllArticlePaths()
      .filter(({ section, slug }) => getArticleByPath(section, slug)?.frontmatter.layout !== 'coming-soon')
      .map(({ section, slug }) => `/docs/${[section, ...slug].join('/')}/`)
      .filter((url) => !urls.has(url));
    // These two only point at the guide that replaced them
    expect(missing.sort()).toEqual([
      '/docs/getting-started/prebuilt-packages/',
      '/docs/getting-started/vscode-extension-guide/',
    ]);
  });

  it('covers every operator, command, sample and post', () => {
    for (const [type, categories] of Object.entries(getReferencesGroupedByTypeAndCategory())) {
      for (const [category, items] of Object.entries(categories)) {
        expect(urls).toContain(`/docs/reference/${type}/${category}/`);
        for (const item of items) {
          expect(urls).toContain(`/docs/reference/${type}/${category}/${item.reference.split('/').at(-1)}/`);
        }
      }
    }
    for (const sample of samples) expect(urls).toContain(sample.githubUrl);
    for (const file of fs.readdirSync(path.join('blogs', '_posts'))) {
      expect(urls).toContain(`/blogs/posts/${file.slice(11, -3)}/`);
    }
  });

  it('stays small enough to fetch when search opens', async () => {
    const body = await GET().text();
    expect(JSON.parse(body)).toHaveLength(pages.length);
    expect(gzipSync(body).length).toBeLessThan(150_000);
  });

  it('gives other names only to pages that exist', () => {
    const names = new Set([...urls, ...pages.map((page) => page.title)]);
    expect(Object.keys(otherNames).filter((name) => !names.has(name))).toEqual([]);
  });

  it('suggests starting points that exist', () => {
    for (const { url } of startingPoints) {
      const [address, anchor] = url.split('#');
      const page = pages.find((candidate) => candidate.url === address);
      expect(page, url).toBeDefined();
      if (anchor) expect(page?.sections?.map((section) => section.anchor)).toContain(anchor);
    }
  });
});

describe('page sections', () => {
  const markdown = [
    '# Title', 'Intro with `code` and a [link](/docs).', '',
    '## Set up and connect', 'First.', '```bash', '# not a heading', '```',
    '### 1. Key Features', '1. One.', '## Next: `documentdb`', '### 1. Key Features', '| A | B |', '| --- | --- |', '| x | **y** |',
  ].join('\n');

  it('uses the anchors the guides render and leaves code blocks out', () => {
    const { text, sections } = splitSections(markdown, headingAnchor);
    expect(text).toBe('Intro with code and a link.');
    expect(sections.map(({ title, anchor }) => [title, anchor])).toEqual([
      ['Set up and connect', 'set-up-and-connect'],
      ['1. Key Features', '1-key-features'],
      ['Next: documentdb', 'next-documentdb'],
      // The browser would jump to the first "1. Key Features", so this one leads to its chapter
      ['1. Key Features', 'next-documentdb'],
    ]);
    expect(sections[0].text).toBe('First.');
    expect(sections[1].text).toBe('One.');
    expect(sections[3].text).toBe('x y');
  });

  it('shortens function signatures', () => {
    expect(plainText('| `api.insert_one(p_database_name text, p_document bson)` | Inserts one. |')).toBe('api.insert_one() Inserts one.');
  });
});

describe('search', () => {
  it.each([
    ['$group', '$group'], ['group', '$group'], ['GROUP', '$group'], ['groupby', '$group'], ['group by', '$group'],
    ['lookup', '$lookup'], ['$lookup', '$lookup'], ['createIndex', 'createIndexes'], ['create index', 'createIndexes'],
    ['connect python', 'Python Quick Start'], ['how do I connect from Python?', 'Python Quick Start'],
    ['find_and_modify', 'findAndModify'], ['vector', '$vectorSearch'], ['docker', 'Docker Quick Start'],
    ['aggregation', 'Aggregation operators'],
  ])('puts the right page first for "%s"', (query, title) => {
    expect(first(query)?.title).toBe(title);
  });

  it('finds pages by what they contain', () => {
    expect(inTop('helm', 2)).toContain('/kubernetes-operator/');
    const password = find('password');
    expect(password.groups[0].group).toBe('Guides');
    expect(password.groups[0].pages[0].sections.length).toBeGreaterThan(0);
    expect(find('vector').groups.map(({ group }) => group)).toEqual(expect.arrayContaining(['Reference', 'Guides', 'Samples']));
  });

  it.each([
    ['lokup', '$lookup'], ['agregate', 'Aggregate'], ['aggergate', 'Aggregate'], ['dockre', 'Docker Quick Start'],
    ['kuberntes', 'Kubernetes Operator'],
  ])('forgives one typo: "%s"', (query, title) => {
    const { groups, terms } = find(query);
    expect(groups[0].pages.slice(0, 3).map((hit) => hit.page.title)).toContain(title);
    expect(terms[0].typo).toBe(true);
  });

  it('takes a longer word for a form of a shorter one only when it is', () => {
    // It once answered with "Go back"
    const titles = find('backup').groups.flatMap(({ pages }) => pages).flatMap(({ sections }) => sections.map(({ title }) => title));
    expect(titles).toContain('Backups');
    expect(titles).not.toContain('Go back');
    expect(highlight('Go back to a backup', [{ text: 'backup', typo: false }]).filter(({ match }) => match).map(({ text }) => text)).toEqual(['backup']);
  });

  it('does not guess at short words', () => {
    expect(find('zgt').total).toBe(0);
  });

  it('ranks exact names, then prefixes, then words in titles, headings and text', () => {
    const page = (title: string, more = {}) => ({ title, url: `/${squash(title)}/`, group: 'Guides' as const, path: '', description: '', ...more });
    const small = prepareIndex([
      page('In text', { text: 'A note on match.' }),
      page('In heading', { sections: [{ title: 'How to match', anchor: 'how-to-match', text: '' }] }),
      page('Pattern match'),
      page('matchAll'),
      page('$match'),
    ]);
    expect(search(small, 'match').groups[0].pages.map((hit) => hit.page.title))
      .toEqual(['$match', 'matchAll', 'Pattern match', 'In heading', 'In text']);
  });

  it('lists each matching heading under its page, with its address', () => {
    const hit = find('troubleshooting').groups[0].pages.find(({ page }) => page.url === '/docs/getting-started/docker/');
    expect(hit?.sections).toEqual([expect.objectContaining({
      title: 'Troubleshooting and debugging',
      url: '/docs/getting-started/docker/#troubleshooting-and-debugging',
    })]);
  });

  it('puts the group with the best page first', () => {
    for (const query of ['$group', 'docker', 'license', 'vector']) {
      const best = find(query).groups.map(({ pages: hits }) => hits[0].score);
      expect(best).toEqual([...best].sort((a, b) => b - a));
    }
  });

  it('has nothing to say about punctuation or nonsense', () => {
    for (const query of ['', '  ', '$', '{ }']) expect(find(query)).toEqual({ groups: [], terms: [], total: 0 });
    expect(find('xyzzyq').total).toBe(0);
  });
});

describe('words and highlights', () => {
  it('compares names without case, "$" or punctuation', () => {
    expect(squash('$dateAdd')).toBe('dateadd');
    expect(squash('insert_one()')).toBe('insertone');
  });

  it.each([['lookup', 'lokup', true], ['lookup', 'loookup', true], ['lookup', 'lookpu', true], ['lookup', 'lookap', true], ['lookup', 'lkup', false], ['lookup', 'lookup', false]])(
    'measures %s against %s',
    (a, b, expected) => expect(isOneTypoApart(a, b)).toBe(expected),
  );

  it('marks the matched letters and keeps the text whole', () => {
    const pieces = highlight('createIndexes builds an index', [{ text: 'create', typo: false }, { text: 'index', typo: false }]);
    expect(pieces.map((piece) => piece.text).join('')).toBe('createIndexes builds an index');
    expect(pieces.filter((piece) => piece.match).map((piece) => piece.text)).toEqual(['create', 'Index', 'index']);
  });

  it('cuts long text around the first match', () => {
    const text = `${'before '.repeat(40)}password ${'after '.repeat(40)}`.trim();
    const cut = excerpt(text, [{ text: 'password', typo: false }]);
    expect(cut.length).toBeLessThan(150);
    expect(cut).toMatch(/^… before .*password.* after …$/);
  });
});
