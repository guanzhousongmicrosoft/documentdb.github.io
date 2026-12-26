import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import matter from 'gray-matter';
import { load as loadYaml } from 'js-yaml';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Navbar from '../app/components/Navbar';
import SiteFooter from '../app/components/SiteFooter';
import { documentdbDiscordUrl } from '../app/services/externalLinks';
import footer from '../blogs/_data/footer.json';
import nav from '../blogs/_data/nav.json';

type Section = 'announcements' | 'blogs';
type Post = { href: string; section: Section; day?: string };

const source = path.join(process.cwd(), 'blogs');

function getSection(value: unknown): Section {
  if (value !== 'announcements' && value !== 'blogs') {
    throw new Error(`Invalid post section: ${String(value)}`);
  }
  return value;
}

function getPosts(baseurl: string): Post[] {
  const localPosts = fs.readdirSync(path.join(source, '_posts')).map((file): Post => {
    const { data } = matter(fs.readFileSync(path.join(source, '_posts', file), 'utf8'));
    const slug = file.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '');
    return {
      href: `${baseurl}/blogs/posts/${slug}/`,
      section: getSection(data.section ?? 'blogs'),
      day: file.slice(0, 10),
    };
  });
  const externalPosts: unknown = loadYaml(
    fs.readFileSync(path.join(source, '_data/posts.yml'), 'utf8'),
  );
  if (!Array.isArray(externalPosts)) {
    throw new Error('External posts must be a YAML array');
  }
  const entries: unknown[] = externalPosts;
  return localPosts.concat(entries.map((post) => {
    if (!post || typeof post !== 'object' || !('uri' in post)
      || typeof post.uri !== 'string' || !('section' in post)) {
      throw new Error('External posts must have a URI and section');
    }
    return {
      href: post.uri,
      section: getSection(post.section),
    };
  }));
}

// [href, label] for every nav.json link in order, dropdown items included
function expectedNav(baseurl = '', nextRoutes = false): string[][] {
  const links = nav.links.flatMap((item) => item.items ?? [item]);
  return [...links, ...nav.icons].map((link) => {
    const { href, label } = link;
    const external = /^https?:\/\//.test(href);
    // A standalone Next Link render uses the default trailingSlash: false.
    const path = nextRoutes && !external && !('section' in link) && href !== '/'
      ? href.replace(/\/$/, '')
      : href;
    return [external ? path : `${baseurl}${path}`, label.replace(/&/g, '&amp;')];
  });
}

function renderedLinks(html: string): string[][] {
  return [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .map(([, href, inner]) => [href, inner.replace(/<[^>]+>/g, '').trim()]);
}

// Addresses of the posts on a list page, from top to bottom
function listedPosts(html: string): string[] {
  return [...html.matchAll(/<a class="post-link" href="([^"]+)"/g)].map((match) => match[1]);
}

describe('main site navigation', () => {
  it('renders every nav.json link as a crawlable link, even inside closed dropdowns', () => {
    const html = renderToStaticMarkup(createElement(Navbar));
    // Besides them there is the logo, and the link that leads to the footer where menus cannot open
    expect(renderedLinks(html).filter(([href]) => !['/', '#site-map'].includes(href))).toEqual(expectedNav('', true));
  });

  it('leads to the links of the footer when scripts are off', () => {
    expect(renderToStaticMarkup(createElement(Navbar))).toContain('href="#site-map"');
    expect(renderToStaticMarkup(createElement(SiteFooter))).toContain('<nav id="site-map"');
  });

  it('has the links of documentdb.io, in the same order', () => {
    expect(nav.links.map(({ label }) => label)).toEqual(['Why documents?', 'Docs', 'Install & Download', 'AI', 'Kubernetes', 'Build', 'News']);
    expect(footer.links[0]).toEqual({ label: 'Why documents?', href: '/why-document-databases' });
  });

  it('normalizes the configured trailing slash on the Compatibility link', () => {
    expect(nav.links.flatMap((item) => item.items ?? [])).toContainEqual({ label: 'Compatibility', href: '/compatibility/' });

    const html = renderToStaticMarkup(createElement(Navbar));
    expect(renderedLinks(html)).toContainEqual(['/compatibility', 'Compatibility']);
  });

  it('keeps the Discord invite in step with the other places that link it', () => {
    const config = loadYaml(fs.readFileSync(path.join(source, '_config.yml'), 'utf8')) as { discord_url?: string };
    expect(nav.icons.find((link) => link.icon === 'discord')?.href).toBe(documentdbDiscordUrl);
    expect(config.discord_url).toBe(documentdbDiscordUrl);
    expect(footer.links.find((link) => link.label === 'Discord')?.href).toBe(documentdbDiscordUrl);
  });
});

describe.each([
  { baseurl: '', legacy: false },
  { baseurl: '/preview', legacy: false },
  { baseurl: '/preview', legacy: true },
])('Jekyll content sections at "$baseurl" (legacy config: $legacy)', ({ baseurl, legacy }) => {
  let workspace: string;
  let destination: string;
  let posts: Post[];
  const environment = {
    ...process.env,
    NEXT_BASE_PATH: legacy ? undefined : baseurl,
    JEKYLL_BASE_PATH: legacy ? `${baseurl}/blogs/` : undefined,
  };
  const sectionPaths = {
    announcements: '/announcements/',
    blogs: '/blogs/',
  };

  beforeAll(() => {
    workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'documentdb-blog-sections-'));
    destination = path.join(workspace, 'out');
    fs.mkdirSync(path.join(destination, 'docs'), { recursive: true });
    fs.mkdirSync(path.join(destination, 'blogs', 'announcements'), { recursive: true });
    fs.writeFileSync(path.join(destination, 'index.html'), '<h1>Next.js home</h1>');
    fs.writeFileSync(path.join(destination, 'docs', 'index.html'), '<h1>Next.js docs</h1>');
    fs.writeFileSync(path.join(destination, 'blogs', 'announcements', 'index.html'), 'stale nested route');
    execFileSync(process.execPath, [
      path.join(process.cwd(), 'scripts/build-jekyll.mjs'),
    ], {
      cwd: workspace,
      env: environment,
      stdio: 'pipe',
    });
    posts = getPosts(baseurl);
  }, 60_000);

  afterAll(() => {
    if (workspace) fs.rmSync(workspace, { recursive: true, force: true });
  });

  it.each<Section>(['announcements', 'blogs'])('lists only %s, including external posts', (section) => {
    const html = fs.readFileSync(path.join(destination, sectionPaths[section], 'index.html'), 'utf8');
    const listed = listedPosts(html);
    const expected = posts.filter((post) => post.section === section);

    expect(expected.length).toBeGreaterThan(0);
    expect([...listed].sort()).toEqual(expected.map((post) => post.href).sort());
    expect(html).toContain(`<h1 class="t-title">${section === 'blogs' ? 'Blogs' : 'Announcements'}</h1>`);
    expect(html).toContain(`<link rel="canonical" href="https://documentdb.io${baseurl}${sectionPaths[section]}">`);
    expect(html).toContain(`<a href="${baseurl}/announcements/"${section === 'announcements' ? ' aria-current="page"' : ''}>Announcements</a>`);
    expect(html).toContain(`<a href="${baseurl}/blogs/"${section === 'blogs' ? ' aria-current="page"' : ''}>Blogs</a>`);
    expect(html).toContain(`<link rel="stylesheet" href="${baseurl}/blogs/assets/blog.css">`);
    expect(html).toContain(`<a class="release-bar" href="${baseurl}/v1/">`);
  });

  it('renders the shared nav in the desktop bar and the mobile menu', () => {
    for (const page of ['announcements', 'blogs', 'blogs/posts/documentdb-1-0']) {
      const html = fs.readFileSync(path.join(destination, page, 'index.html'), 'utf8');
      const desktop = html.match(/<div class="site-nav">([\s\S]*?)<details class="site-menu">/)?.[1] ?? '';
      const mobile = html.match(/<div class="site-menu__links">([\s\S]*?)<\/details>/)?.[1] ?? '';
      expect(renderedLinks(desktop), page).toEqual(expectedNav(baseurl));
      expect(renderedLinks(mobile), page).toEqual(expectedNav(baseurl));
    }
  });

  it('renders the shared footer and a search form that works without JavaScript', () => {
    const expected = footer.links.map(({ href, label }) => (
      [/^https?:/.test(href) ? href : `${baseurl}${href}`, label.replace(/&/g, '&amp;')]
    ));
    for (const page of ['announcements', 'blogs', 'blogs/posts/documentdb-1-0']) {
      const html = fs.readFileSync(path.join(destination, page, 'index.html'), 'utf8');
      const siteMap = html.match(/<nav class="site-map"[\s\S]*?<\/nav>/)?.[0] ?? '';
      expect(renderedLinks(siteMap), page).toEqual(expected);
      const search = html.match(/<form class="site-search"[\s\S]*?<\/form>/)?.[0] ?? '';
      expect(search, page).toContain(`action="${baseurl}/search/"`);
      expect(search, page).toContain('name="q"');
      expect(search, page).toContain('type="submit"');
    }
  });

  it('offers each topic that finds several posts, and links tags on a post only to those', () => {
    const topicsOf: Record<string, string[]> = {};
    for (const section of ['announcements', 'blogs'] as const) {
      const html = fs.readFileSync(path.join(destination, section, 'index.html'), 'utf8');
      const tagLists = [...html.matchAll(/data-tags="([^"]*)"/g)].map((match) => match[1].split('|'));
      const topics = [...html.matchAll(/<option value="([^"]+)"/g)].map((match) => match[1]);
      expect(tagLists).toHaveLength(posts.filter((post) => post.section === section).length);
      expect(topics.length).toBeGreaterThan(0);
      expect(new Set(topics).size).toBe(topics.length);
      for (const topic of topics) {
        expect(tagLists.filter((tags) => tags.includes(topic)).length, topic).toBeGreaterThan(1);
      }
      topicsOf[section] = topics;
    }
    for (const post of posts.filter((post) => post.day)) {
      const page = fs.readFileSync(path.join(destination, post.href.slice(baseurl.length), 'index.html'), 'utf8');
      const links = [...page.matchAll(new RegExp(`href="${baseurl}/(announcements|blogs)/\\?topic=([^"]+)"`, 'g'))];
      expect(links.length, post.href).toBeGreaterThan(0);
      for (const [, section, topic] of links) {
        expect(topicsOf[section]).toContain(new URLSearchParams(`topic=${topic}`).get('topic'));
      }
    }
  });

  it('keeps the 1.0 release announcements in Announcements, with the release itself first', () => {
    const announcements = fs.readFileSync(path.join(destination, 'announcements', 'index.html'), 'utf8');
    const blogs = fs.readFileSync(path.join(destination, 'blogs', 'index.html'), 'utf8');
    const entries = announcements.match(/<li class="post-entry[\s\S]*?<\/li>/g) ?? [];
    expect(listedPosts(announcements)[0]).toBe(`${baseurl}/blogs/posts/documentdb-1-0/`);
    expect(entries[0]).toContain('post-entry--lead');
    for (const slug of ['documentdb-1-0', 'documentdb-for-vs-code-1-0', 'kubernetes-operator-versioning']) {
      const href = `href="${baseurl}/blogs/posts/${slug}/"`;
      expect(entries.find((entry) => entry.includes(href))).toContain('<strong>Release</strong>');
      expect(listedPosts(blogs)).not.toContain(`${baseurl}/blogs/posts/${slug}/`);
    }
  });

  it('lists the other local posts from the newest to the oldest', () => {
    for (const section of ['announcements', 'blogs'] as const) {
      const html = fs.readFileSync(path.join(destination, section, 'index.html'), 'utf8');
      const days = listedPosts(html)
        .slice(section === 'announcements' ? 1 : 0)
        .flatMap((href) => posts.find((post) => post.href === href)?.day ?? []);
      expect(days.length).toBeGreaterThan(1);
      expect(days).toEqual([...days].sort().reverse());
    }
  });

  it('leads from each post to its neighbours in the same section', () => {
    for (const section of ['announcements', 'blogs'] as const) {
      const local = posts.filter((post) => post.section === section && post.day);
      const neighbours = local.map((post) => {
        const html = fs.readFileSync(path.join(destination, post.href.slice(baseurl.length), 'index.html'), 'utf8');
        const links = renderedLinks(html.match(/<nav class="post-neighbours"[\s\S]*?<\/nav>/)?.[0] ?? '');
        expect(links.every(([href]) => href !== post.href && local.some((other) => other.href === href))).toBe(true);
        return links.length;
      });
      // The first and the last have one, the rest have two
      expect(neighbours.reduce((sum, count) => sum + count, 0)).toBe(2 * (local.length - 1));
    }
  });

  it('preserves the release article cross-links and VS Code images', () => {
    const release = fs.readFileSync(path.join(destination, 'blogs', 'posts', 'documentdb-1-0', 'index.html'), 'utf8');
    for (const slug of ['documentdb-for-vs-code-1-0', 'kubernetes-operator-versioning', 'versioning']) {
      expect(release).toContain(`href="${baseurl}/blogs/posts/${slug}/"`);
    }
    const vscode = fs.readFileSync(path.join(destination, 'blogs', 'posts', 'documentdb-for-vs-code-1-0', 'index.html'), 'utf8');
    const imageSources = [...vscode.matchAll(/\bsrc="([^"]+)"/g)]
      .map((match) => match[1])
      .filter((src) => src.includes('/blogs/assets/'));
    expect(imageSources).toHaveLength(6);
    for (const src of imageSources) {
      expect(src).toMatch(new RegExp(`^${baseurl}/blogs/assets/`));
      expect(fs.existsSync(path.join(destination, src.slice(baseurl.length)))).toBe(true);
    }
    expect(vscode).toContain(`<meta property="og:image" content="https://documentdb.io${baseurl}/blogs/assets/images/posts/documentdb-for-vs-code-1-0/hero.png">`);
  });

  it('publishes sibling directories without overwriting Next.js pages or retaining the old nested route', () => {
    expect(fs.readFileSync(path.join(destination, 'index.html'), 'utf8')).toBe('<h1>Next.js home</h1>');
    expect(fs.readFileSync(path.join(destination, 'docs', 'index.html'), 'utf8')).toBe('<h1>Next.js docs</h1>');
    expect(fs.existsSync(path.join(destination, 'blogs', 'assets', 'blog.css'))).toBe(true);
    expect(fs.existsSync(path.join(destination, 'blogs', 'announcements'))).toBe(false);
  });

  it('leaves published pages untouched if Jekyll fails', () => {
    const announcementPath = path.join(destination, 'announcements', 'index.html');
    const announcement = fs.readFileSync(announcementPath, 'utf8');
    expect(() => execFileSync(process.execPath, [
      path.join(process.cwd(), 'scripts/build-jekyll.mjs'),
    ], {
      cwd: workspace,
      env: { ...environment, BUNDLE_GEMFILE: path.join(workspace, 'missing-Gemfile') },
      stdio: 'pipe',
    })).toThrow();
    expect(fs.readFileSync(announcementPath, 'utf8')).toBe(announcement);
    expect(fs.readFileSync(path.join(destination, 'index.html'), 'utf8')).toBe('<h1>Next.js home</h1>');
  });

  it('preserves local article URLs and links back to the correct section', () => {
    const localPosts = posts.filter((post) => post.href.startsWith(`${baseurl}/blogs/posts/`));
    for (const post of localPosts) {
      const relativePath = post.href.slice(baseurl.length);
      const html = fs.readFileSync(path.join(destination, relativePath, 'index.html'), 'utf8');
      const backLabel = post.section === 'announcements' ? 'All announcements' : 'All blog posts';
      const back = html.match(/<p class="post-back">[\s\S]*?<\/p>/)?.[0] ?? '';
      expect(renderedLinks(back)).toEqual([[`${baseurl}${sectionPaths[post.section]}`, backLabel]]);
      expect(html).toContain(`<link rel="canonical" href="https://documentdb.io${post.href}">`);
      expect(html).toContain(`<a href="${baseurl}${sectionPaths[post.section]}" aria-current="page">`);
      const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
      expect(json).toBeDefined();
      const graph = JSON.parse(json!)['@graph'];
      expect(graph[0]).toMatchObject({
        '@type': 'BlogPosting',
        url: `https://documentdb.io${post.href}`,
        about: { '@id': 'https://documentdb.io/#software' },
      });
      expect(graph[1].itemListElement.at(-1).item).toBe(`https://documentdb.io${post.href}`);
    }
  });

  it('publishes explicit update dates and the Amazon naming distinction', () => {
    const html = fs.readFileSync(path.join(destination, 'blogs/posts/documentdb-name-disambiguation/index.html'), 'utf8');
    expect(html).toContain('Amazon DocumentDB');
    expect(html).not.toContain('/docs/compatibility/');
    expect(html).toContain('<meta property="article:modified_time" content="2026-11-18T00:00:00+00:00">');
    const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    expect(JSON.parse(json!)['@graph'][0].dateModified).toBe('2026-11-18T00:00:00+00:00');
  });

  it('preserves the combined feed for existing subscribers', () => {
    const feed = fs.readFileSync(path.join(destination, 'blogs', 'feed.xml'), 'utf8');
    expect(feed).toContain(`<id>https://documentdb.io${baseurl}/blogs/</id>`);
    expect(feed).toContain(`<link href="https://documentdb.io${baseurl}/blogs/feed.xml" rel="self"/>`);
    for (const post of posts.filter((post) => post.href.startsWith(`${baseurl}/blogs/posts/`))) {
      expect(feed).toContain(`<id>https://documentdb.io${post.href}</id>`);
    }
    expect(feed).not.toContain('<!doctype html>');
  });
});
