import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { getPosts } from '../app/lib/posts';

let directory: string | undefined;

function write(posts: Record<string, string>) {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'documentdb-posts-'));
  for (const [file, frontMatter] of Object.entries(posts)) {
    fs.writeFileSync(path.join(directory, file), `---\n${frontMatter}\n---\n\nBody\n`);
  }
  return directory;
}

afterEach(() => {
  if (directory) fs.rmSync(directory, { recursive: true, force: true });
  directory = undefined;
});

describe('posts for the home page', () => {
  it('reads every post in the repository, newest first', () => {
    const files = fs.readdirSync(path.join(process.cwd(), 'blogs/_posts')).filter((file) => file.endsWith('.md'));
    const posts = getPosts(undefined, new Date('2100-01-01'));
    expect(posts).toHaveLength(files.length);
    expect(posts.map((post) => post.day)).toEqual(posts.map((post) => post.day).sort().reverse());
    for (const post of posts) {
      expect(post.title).not.toBe('');
      expect(post.summary).not.toBe('');
      expect(post.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(posts).toContainEqual(expect.objectContaining({
      href: '/blogs/posts/documentdb-1-0/', day: '2026-10-19', section: 'announcements', isRelease: true,
    }));
  });

  it('orders posts of one day by their time and keeps the day as written', () => {
    const posts = getPosts(write({
      '2026-10-19-early.md': 'title: Early\ndate: 2026-10-19 00:01:00 -0700',
      '2026-10-19-late.md': 'title: Late\ndate: 2026-10-19 23:30:00 -0700',
      '2026-10-20-next.md': 'title: Next\ndate: 2026-10-20 23:59:00 +0000',
    }), new Date('2027-01-01'));
    expect(posts.map((post) => [post.title, post.day])).toEqual([
      ['Next', '2026-10-20'], ['Late', '2026-10-19'], ['Early', '2026-10-19'],
    ]);
  });

  it('leaves out posts that Jekyll does not publish, so no link is dead', () => {
    const posts = getPosts(write({
      '2026-01-01-live.md': 'title: Live\ndate: 2026-01-01',
      '2026-01-02-hidden.md': 'title: Hidden\ndate: 2026-01-02\npublished: false',
      '2026-03-01-future.md': 'title: Future\ndate: 2026-03-01',
      'notes.md': 'title: Not a post',
    }), new Date('2026-02-01'));
    expect(posts.map((post) => post.href)).toEqual(['/blogs/posts/live/']);
  });

  it('shortens the description to one full sentence without splitting version numbers', () => {
    const posts = getPosts(write({
      '2026-01-01-one.md': 'title: One\ndescription: How it works',
      '2026-01-02-two.md': 'title: Two\ndescription: Works with v1.3 and later. Read how.',
    }), new Date('2026-02-01'));
    expect(posts.map((post) => post.summary)).toEqual(['Works with v1.3 and later.', 'How it works.']);
  });
});
