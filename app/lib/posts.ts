import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

export type Post = {
  href: string;
  title: string;
  /** First sentence of the description, for lists */
  summary: string;
  /** Calendar day as written in the post, YYYY-MM-DD */
  day: string;
  section: "announcements" | "blogs";
  isRelease: boolean;
};

const postsDirectory = path.join(process.cwd(), "blogs", "_posts");
const postFile = /^(\d{4}-\d{2}-\d{2})-(.+)\.(?:md|markdown)$/;

function firstSentence(text: string) {
  const sentence = text.trim().split(/(?<=[.!?])\s+(?=[A-Z])/)[0];
  return !sentence || /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

function readPost(directory: string, file: string) {
  const name = postFile.exec(file);
  if (!name) return null;
  const { data } = matter(fs.readFileSync(path.join(directory, file), "utf8"));
  // YAML turns a bare day into a Date and leaves a day with a time and zone as text
  const written: string = data.date instanceof Date ? data.date.toISOString() : String(data.date ?? name[1]);
  const post: Post = {
    href: `/blogs/posts/${name[2]}/`,
    title: String(data.title ?? name[2]),
    summary: firstSentence(String(data.description ?? "")),
    day: written.slice(0, 10),
    section: data.section === "announcements" ? "announcements" : "blogs",
    isRelease: data.release_post === true,
  };
  return { post, file, time: new Date(written).getTime(), isPublished: data.published !== false };
}

/**
 * Posts written in this repository, newest first. Skips what Jekyll skips
 * (unpublished posts and posts dated in the future), because those have no page.
 * The articles in blogs/_data/posts.yml carry no date, so they are not included.
 */
export function getPosts(directory = postsDirectory, now = new Date()): Post[] {
  return fs.readdirSync(directory)
    .map((file) => readPost(directory, file))
    .filter((entry) => entry !== null)
    .filter((entry) => entry.isPublished && entry.time <= now.getTime())
    .sort((a, b) => b.time - a.time || b.file.localeCompare(a.file))
    .map((entry) => entry.post);
}
