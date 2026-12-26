import Link from "next/link";
import { documentdbDiscordUrl } from "../../services/externalLinks";
import NavAnchor from "../NavAnchor";
import type { DocsPageLink, GuideGroup, ReferenceType } from "./library";
import { nameFont } from "./rows";

const namesShown = 8;

const troubles: DocsPageLink[] = [
  { title: "The container does not start or connect", href: "/docs/getting-started/docker#troubleshooting-and-debugging" },
  { title: "A Linux package install fails", href: "/docs/getting-started/packages#troubleshooting" },
  { title: "Known package-install issues", href: "/docs/linux-packages#known-package-install-issues" },
  { title: "Setup in VS Code does not work", href: "/docs/getting-started/vscode-quickstart#troubleshooting-and-debugging" },
  { title: "Search the GitHub issues, or open one", href: "https://github.com/documentdb/documentdb/issues" },
  { title: "Ask on Discord", href: documentdbDiscordUrl },
];

function Guides({ title, pages }: GuideGroup) {
  return (
    <section className="mb-9 break-inside-avoid">
      <h3 className="t-subheading">{title}</h3>
      <ul className="mt-2">
        {pages.map(({ title: label, href }) => (
          <li key={href}><NavAnchor link={{ label, href }} className="link inline-block py-1 leading-snug pointer-coarse:py-2.5" /></li>
        ))}
      </ul>
    </section>
  );
}

/** Every page as an ordinary link, set like the index of a book */
export default function DocsIndex({ guides, types }: { guides: GuideGroup[]; types: ReferenceType[] }) {
  return (
    <>
      <h2 className="t-heading">Guides</h2>
      <div className="mt-6 gap-x-10 sm:columns-2 lg:columns-4">
        {guides.map((group) => <Guides key={group.title} {...group} />)}
        <Guides title="When something is wrong" pages={troubles} />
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
                  {category.items.slice(0, namesShown).map((item, index) => (
                    <span key={item.href}>
                      {index ? ", " : ""}
                      <Link href={item.href} prefetch={false} className={`text-accent underline-offset-4 [overflow-wrap:anywhere] hover:underline ${nameFont(item.title)}`}>{item.title}</Link>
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
