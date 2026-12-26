import Link from "next/link";
import { documentdbDiscordUrl } from "../../services/externalLinks";
import NavAnchor from "../NavAnchor";
import Breakable from "./Breakable";
import { groupId, type DocsPageLink, type GuideGroup, type ReferenceCategory, type ReferenceType } from "./library";
import { nameFont } from "./rows";

const namesShown = 8;

/** What most people look for in the groups that are too long to show. Other groups start with their first names. */
const lookedUp: Record<string, string[]> = {
  "/docs/reference/operators/accumulators": ["$sum", "$avg", "$min", "$max", "$first", "$last", "$count", "$topN"],
  "/docs/reference/operators/aggregation": ["$match", "$group", "$project", "$sort", "$lookup", "$unwind", "$limit", "$vectorSearch"],
  "/docs/reference/operators/arithmetic-expression": ["$add", "$subtract", "$multiply", "$divide", "$round", "$floor", "$ceil", "$abs"],
  "/docs/reference/operators/array-expression": ["$filter", "$map", "$reduce", "$slice", "$arrayElemAt", "$concatArrays", "$isArray", "$sortArray"],
  "/docs/reference/operators/array-update": ["$push", "$pull", "$addToSet", "$pop", "$each", "$[]", "$[identifier]", "$"],
  "/docs/reference/operators/date-expression": ["$dateToString", "$dateFromString", "$dateAdd", "$dateDiff", "$dateTrunc", "$year", "$month", "$dayOfWeek"],
  "/docs/reference/operators/geospatial": ["$near", "$nearSphere", "$geoWithin", "$geoIntersects", "$geometry", "$maxDistance", "$minDistance", "$box"],
};

function firstNames({ href, items }: ReferenceCategory) {
  const wanted = (lookedUp[href] ?? []).flatMap((name) => items.find(({ title }) => title === name) ?? []);
  return [...new Set([...wanted, ...items])].slice(0, namesShown);
}

/** One line for each guide, shorter than the summaries that search engines get */
const guideLines: Record<string, string> = {
  "/docs/getting-started/move-from-mongodb": "Check, copy, switch, and go back if you have to",
  "/docs/getting-started": "Run it on your computer",
  "/docs/getting-started/docker": "On Linux, macOS or Windows",
  "/docs/getting-started/packages": "With apt or dnf, on Ubuntu or EL9",
  "/docs/getting-started/vscode-quickstart": "Browse and query in the editor",
  "/docs/getting-started/nodejs-setup": "The MongoDB driver and Mongoose",
  "/docs/getting-started/python-setup": "PyMongo and Beanie",
  "/docs/getting-started/mongo-shell-quickstart": "Connect with mongosh",
};

const troubles: DocsPageLink[] = [
  { title: "mongorestore stops or warns", href: "/docs/getting-started/move-from-mongodb#messages-you-may-see" },
  { title: "The container does not start or connect", href: "/docs/getting-started/docker#troubleshooting-and-debugging" },
  { title: "A Linux package install fails", href: "/docs/getting-started/packages#troubleshooting" },
  { title: "Known package-install issues", href: "/docs/linux-packages#known-package-install-issues" },
  { title: "Setup in VS Code does not work", href: "/docs/getting-started/vscode-quickstart#troubleshooting-and-debugging" },
  { title: "Search the GitHub issues, or open one", href: "https://github.com/documentdb/documentdb/issues" },
  { title: "Ask on Discord", href: documentdbDiscordUrl },
];

function Guides({ title, pages, className = "" }: GuideGroup & { className?: string }) {
  return (
    <section id={groupId(title)} className={className}>
      <h2 className="t-subheading">{title}</h2>
      <ul className="mt-2">
        {pages.map(({ title: label, href }) => (
          <li key={href} className={guideLines[href] ? "mt-2 first:mt-0" : ""}>
            <NavAnchor link={{ label, href }} className="link inline-block py-1 leading-snug pointer-coarse:py-2.5" />
            {guideLines[href] ? <span className="block text-[0.9375rem] leading-snug text-ink-2 pointer-coarse:-mt-1.5">{guideLines[href]}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What most visits are for: the first steps, and help when one of them fails */
export function FirstGuides({ start }: { start: GuideGroup }) {
  return (
    <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
      <Guides {...start} />
      <Guides title="When something is wrong" pages={troubles} />
    </div>
  );
}

/** Every other page as an ordinary link, set like the index of a book */
export default function DocsIndex({ guides, types }: { guides: GuideGroup[]; types: ReferenceType[] }) {
  return (
    <>
      <div className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
        {guides.map((group) => <Guides key={group.title} {...group} />)}
      </div>

      {types.map(({ title, href, count, categories }) => (
        <section key={href} className="mt-10 border-t border-rule pt-10">
          <h2 className="t-heading">
            <Link href={href} className="hover:text-accent">{title}</Link>{" "}
            <span className="font-sans text-[1.0625rem] font-normal tracking-normal text-ink-3">{count}</span>
          </h2>
          <div className="mt-6 gap-x-10 sm:columns-2 lg:columns-3 xl:columns-4">
            {categories.map((category) => (
              <section key={category.href} className="mb-7 break-inside-avoid">
                <h3 className="text-[1.0625rem] font-semibold"><Link href={category.href} prefetch={false} className="underline-offset-4 hover:text-accent hover:underline">{category.title}</Link></h3>
                <p className="mt-0.5 text-[0.9375rem] leading-7 text-ink-3">
                  {firstNames(category).map((item, index) => (
                    <span key={item.href}>
                      {index ? ", " : ""}
                      <Link href={item.href} prefetch={false} className={`text-accent underline-offset-4 [overflow-wrap:anywhere] hover:underline ${nameFont(item.title)}`}><Breakable>{item.title}</Breakable></Link>
                    </span>
                  ))}
                  {category.items.length > namesShown ? (
                    <>
                      {", "}
                      <Link href={category.href} prefetch={false} className="whitespace-nowrap font-semibold text-accent underline-offset-4 hover:underline">
                        all {category.items.length}<span className="sr-only"> in {category.title}</span>
                      </Link>
                    </>
                  ) : null}
                </p>
              </section>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
