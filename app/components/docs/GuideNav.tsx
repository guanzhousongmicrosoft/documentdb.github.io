import Link from "next/link";
import DisclosureNav from "./DisclosureNav";
import { guideGroups, referenceTypes } from "./library";
import { listEdge, row, rowState } from "./rows";

// Under "Get started" the words the pages share only hide the part that differs
const shortTitle = (title: string) => (title === "Getting Started" ? "Overview" : title.replace(/ Quick Start$/, ""));

/** The list beside an article: every guide, so the neighbouring sections are one step away */
export default function GuideNav({ current }: { current: string }) {
  const groups = [
    ...guideGroups(),
    { title: "Query language", pages: referenceTypes().map(({ title, href }) => ({ title, href })) },
  ];
  return (
    <DisclosureNav label="In this section" layout="section" current={current}>
      {groups.map((group, index) => (
        <div key={group.title} className={index ? "mt-5" : ""}>
          <p className="flex min-h-8 items-center text-[0.9375rem] font-semibold">{group.title}</p>
          <ul className={listEdge}>
            {group.pages.map(({ title, href }) => (
              <li key={href}>
                <Link href={href} prefetch={false} aria-current={href === current ? "page" : undefined} className={`${row} ${rowState(href === current)}`}>
                  {shortTitle(title)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </DisclosureNav>
  );
}
