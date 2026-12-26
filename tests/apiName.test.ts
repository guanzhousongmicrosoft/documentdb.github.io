import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Home from '../app/page';
import { withApiName } from '../app/services/apiName';
import { getAllArticlePaths, getArticleByPath } from '../app/services/articleService';
import { getAllReferenceParams, getReferenceByPath } from '../app/services/referenceService';

const withoutCode = (markdown: string) => markdown
  .replace(/^(```|~~~)[\s\S]*?^\1[^\S\n]*$/gm, '')
  .replace(/``[^\n]*?``|`[^`\n]*`|https?:\/\/[^\s)]+/g, '');

const filesIn = (folder: string): string[] => fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
  const file = path.join(folder, entry.name);
  return entry.isDirectory() ? filesIn(file) : [file];
});

describe('the name of the API', () => {
  it('rewords prose, and leaves code, output and addresses alone', () => {
    expect(withApiName('A MongoDB-compatible database for MongoDB drivers.')).toBe('A Mongo API compatible database for Mongo API drivers.');
    expect(withApiName('Use the official MongoDB Node.js driver, or the [MongoDB Shell](https://a.b/MongoDB).'))
      .toBe('Use the official Node.js driver, or the [Mongo Shell](https://a.b/MongoDB).');
    expect(withApiName('MongoDB\n```text\nUsing MongoDB: 7.0.0\n```\n`MongoDB` and MongoDB')).toBe('Mongo API\n```text\nUsing MongoDB: 7.0.0\n```\n`MongoDB` and Mongo API');
  });

  it('is used in every guide and reference page', () => {
    for (const { section, slug } of getAllArticlePaths()) {
      const page = getArticleByPath(section, slug)!;
      expect(withoutCode(`${page.frontmatter.title} ${page.frontmatter.description} ${page.content}`), `${section}/${slug}`).not.toContain('MongoDB');
    }
    for (const { type, category, name } of getAllReferenceParams().filter(({ name: file }) => /meta|match|inverse/i.test(file))) {
      expect(withoutCode(getReferenceByPath(type, category, name)!.content), name).not.toContain('MongoDB');
    }
  });

  it('is used in what this site writes itself', () => {
    // Where the text comes from elsewhere and is reworded, or names parts of a published article
    const others = ['app/services/apiName.ts', 'app/services/articleService.ts', 'app/data/samples.ts', 'app/why-document-databases/Layers.tsx'];
    const files = [...filesIn('app'), 'public/llms.txt', 'blogs/_data/nav.json', 'blogs/_data/footer.json', 'blogs/_layouts/default.html', 'blogs/_includes/post-listing.html']
      .filter((file) => /\.(tsx?|json|txt|html)$/.test(file) && !others.includes(file));
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((file) => fs.readFileSync(file, 'utf8').includes('MongoDB'))).toEqual([]);
  });
});

describe('home page', () => {
  const html = renderToStaticMarkup(createElement(Home));

  it('has the parts of documentdb.io', () => {
    const headings = Array.from(html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g), ([, text]) => text.replace('&#x27;', "'"));
    expect(headings).toEqual([
      'Document flexibility meets PostgreSQL confidence.', 'Run DocumentDB locally.', "What's new in 1.0.",
      'Run DocumentDB on Kubernetes.', 'Built in the open.', 'In the press',
    ]);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('Mongo\u00a0API compatible');
  });

  it('ships placeholders, and the way to turn telemetry off', () => {
    expect(html.replace(/<[^>]+>/g, '')).toContain('PASSWORD=&#x27;&lt;YOUR_PASSWORD&gt;&#x27;');
    expect(html).toContain('DOCUMENTDB_USAGE_TELEMETRY=false');
  });
});
