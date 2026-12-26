import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { agentKitRevision, agentKitUrl, galleryRevision, samplePrompts } from '../app/components/campaign/promptContent';

const { pathnameMock } = vi.hoisted(() => ({ pathnameMock: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: pathnameMock }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function render(basePath = '') {
  vi.stubEnv('NEXT_PUBLIC_BASE_PATH', basePath);
  vi.stubEnv('NEXT_BASE_PATH', '');
  const page = await import('../app/campaigns/landing/page');
  return { html: renderToStaticMarkup(createElement(page.default)), metadata: page.metadata };
}

describe('agent landing page', () => {
  it('publishes the standalone landing path without an experiment variant', async () => {
    const { html, metadata } = await render();
    expect(metadata.alternates?.canonical).toBe('/campaigns/landing/');
    expect(metadata.openGraph?.url).toBe('/campaigns/landing/');
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(html).not.toContain('/campaigns/sample/');
    expect(html).not.toContain('data-tracker-config');
    expect(html).not.toContain('data-tracking');
  });

  it('offers each tested prompt with one button that copies it', async () => {
    const { html } = await render();
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/data-agent-prompt="/g)).toHaveLength(1);
    expect(html).toContain('>Copy prompt</button>');
    expect(html).toContain(`href="${agentKitUrl}"`);
    for (const sample of samplePrompts) {
      expect(html).toContain(`>${sample.label}</button>`);
      expect(sample.prompt).toContain(`Clone ${agentKitUrl}`);
      expect(sample.prompt).toContain(agentKitRevision);
      expect(sample.prompt).toContain(galleryRevision);
    }
    // The first prompt can be read without JavaScript
    expect(html).toContain(samplePrompts[0].prompt.split('\n')[0]);
    expect(html).not.toMatch(/coming soon/i);
  });

  it('keeps its links below a static subpath', async () => {
    const { html } = await render('/preview');
    expect(html).toContain('href="/preview/why-document-databases/"');
    expect(html).toMatch(/href="\/preview\/docs\/getting-started\/" data-campaign-link="primary"/);
    expect(html).toMatch(/href="\/preview\/packages\/" data-campaign-link="secondary"/);
  });

  it('has a way on for an app that runs on MongoDB', async () => {
    const { html } = await render('/preview');
    expect(html).toContain('href="/preview/#check"');
    expect(html).toContain('href="/preview/docs/getting-started/move-from-mongodb/"');
  });
});

describe('site navigation', () => {
  it.each(['/', '/why-document-databases/', '/campaigns/landing/'])('has the toolbar on %s', async (pathname) => {
    pathnameMock.mockReturnValue(pathname);
    const { default: Navbar } = await import('../app/components/Navbar');
    const html = renderToStaticMarkup(createElement(Navbar));
    expect(html).toContain('<nav');
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*><img[^>]*alt=""[^>]*\/><span[^>]*>DocumentDB<\/span>/);
    expect(html).toContain('>Install</a>');
  });

  it('marks the menu that holds the current page', async () => {
    pathnameMock.mockReturnValue('/why-document-databases/');
    const { default: Navbar } = await import('../app/components/Navbar');
    const html = renderToStaticMarkup(createElement(Navbar));
    const marked = [...html.matchAll(/<button[^>]*data-current="true"[^>]*>([^<]*)/g)].map(([, label]) => label);
    expect(marked).toEqual(['More']);
  });

  it('marks only the closest link, because the guide on moving lies under the docs', async () => {
    const { default: Navbar } = await import('../app/components/Navbar');
    for (const [pathname, label] of [
      ['/docs/getting-started/move-from-mongodb/', 'Migrate'],
      ['/docs/getting-started/docker/', 'Docs'],
      ['/compatibility/', 'Compatibility'],
    ]) {
      pathnameMock.mockReturnValue(pathname);
      const html = renderToStaticMarkup(createElement(Navbar));
      expect([...html.matchAll(/<a[^>]*aria-current="page"[^>]*>([^<]*)/g)].map(([, text]) => text), pathname).toEqual([label]);
    }
  });
});

describe('local document database article', () => {
  it('ends the article with the conclusion and keeps the DocumentDB CTA separate', async () => {
    const article = await import('../app/why-document-databases/page');
    const html = renderToStaticMarkup(createElement(article.default));
    expect(article.metadata.alternates?.canonical).toBe('/why-document-databases/');
    expect(html).toContain('Why are there so many document databases?');
    // The text's tables; the figure draws some of its own
    expect(html.match(/<table class="table"/g)).toHaveLength(3);
    const body = html.match(/<article\b[^>]*>[\s\S]*?<\/article>/)?.[0];
    expect(body).toContain('Start with the application, keep deployment choices open');
    expect(body).not.toContain('Get started with DocumentDB');
    const cta = html.match(/<\/article>\s*<aside\b[^>]*aria-labelledby="try-documentdb"[\s\S]*?<\/aside>/)?.[0];
    expect(cta).toContain('href="/docs/getting-started/move-from-mongodb"');
    expect(cta).toContain('href="/packages"');
  });

  it('shows the nesting figure and draws the text diagrams, keeping their words', async () => {
    const article = await import('../app/why-document-databases/page');
    const html = renderToStaticMarkup(createElement(article.default));
    expect(html).toContain('One store is one document');
    const lists = html.match(/<ol\b[\s\S]*?<\/ol>/g) ?? [];
    const steps = lists.map((list) => [...list.matchAll(/<li\b[\s\S]*?<\/li>/g)].map(([step]) => step.replace(/<[^>]+>/g, '')));
    expect(steps).toHaveLength(2);
    expect(steps[0]).toEqual([
      'Application using a MongoDB driver',
      'MongoDB wire protocol',
      'DocumentDB Rust gateway',
      'PostgreSQL queries and DocumentDB functions',
      'BSON types, document operations, and indexes',
      'PostgreSQL',
    ]);
    expect(steps[1]).toContain('Document database');
  });

  it('uses the SEO title and puts the definition before the linked section index', async () => {
    const article = await import('../app/why-document-databases/page');
    const html = renderToStaticMarkup(createElement(article.default));
    const body = html.match(/<article\b[^>]*>[\s\S]*?<\/article>/)?.[0] ?? '';
    const toc = body.match(/<nav aria-label="On this page"[\s\S]*?<\/nav>/);
    const definition = body.indexOf('A document database stores and queries records');
    expect(article.metadata.title).toBe('Why Document Databases? History, Benefits, and Trade-offs');
    expect(definition).toBeGreaterThan(body.indexOf('</h1>'));
    expect(toc?.index).toBeGreaterThan(definition);
    const fragments = [...(toc?.[0] ?? '').matchAll(/href="#([^"]+)"/g)].map(([, fragment]) => fragment);
    expect(fragments.length).toBeGreaterThan(0);
    // Before the article, the page answers why somebody who runs MongoDB would move
    expect(html.indexOf('Why move to DocumentDB?')).toBeLessThan(html.indexOf('<article'));
    expect(fragments).toHaveLength([...body.matchAll(/<h2 id=/g)].length);
    for (const fragment of fragments) {
      expect(body).toContain(`id="${fragment}"`);
    }
    for (const href of [
      '/docs/getting-started/#architecture-components',
      '/docs/reference/commands/diagnostic/wire-protocol/',
      '/docs/getting-started/python-setup/',
    ]) {
      expect(body).toContain(`href="${href}"`);
    }
  });
});
