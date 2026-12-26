import { getPosts } from "../../lib/posts";
import NavAnchor from "../NavAnchor";

const dayFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

const archives = [
  { label: "All announcements", href: "/announcements/" },
  { label: "All blog posts", href: "/blogs/" },
  { label: "RSS feed", href: "/blogs/feed.xml" },
];

/** The newest posts, read from the post files at build time */
export default function News() {
  return (
    <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] lg:grid-rows-[auto_1fr]">
      <h2 className="t-title">Latest</h2>
      <ul className="border-t border-rule lg:row-span-2">
        {getPosts().slice(0, 5).map((post) => (
          <li key={post.href} className="grid gap-x-8 gap-y-1.5 border-b border-rule py-6 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <p className="flex flex-wrap gap-x-3 text-[0.9375rem] leading-[1.625rem] text-ink-2 sm:block">
              <time dateTime={post.day} className="sm:block">{dayFormat.format(new Date(post.day))}</time>
              {post.isRelease ? <span className="font-semibold text-ink sm:block">Release</span> : null}
            </p>
            <div>
              <h3 className="t-subheading text-pretty">
                <NavAnchor link={{ label: post.title, href: post.href }} className="text-accent hover:underline active:text-accent-press" />
              </h3>
              <p className="mt-1.5 max-w-[42rem] text-pretty text-ink-2">{post.summary}</p>
            </div>
          </li>
        ))}
      </ul>
      <ul className="-my-2 self-start">
        {archives.map((archive) => (
          <li key={archive.href}>
            <NavAnchor link={archive} className="link inline-flex min-h-11 items-center" />
          </li>
        ))}
      </ul>
    </div>
  );
}
