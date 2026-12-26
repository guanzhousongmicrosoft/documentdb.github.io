"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import DisclosureNav from "./docs/DisclosureNav";
import { listEdge, row, rowState } from "./docs/rows";
import Icon from "./Icon";

/** Names only, to keep the list small: a page's address is its category's plus the file name */
export type IndexType = {
  title: string;
  href: string;
  categories: { title: string; href: string; items: [name: string, file: string][] }[];
};

const samePath = (path: string) => decodeURIComponent(path).replace(/\/+$/, "");

/** The list beside the reference. Only the names in open categories are in the page. */
export default function Index({ types }: { types: IndexType[] }) {
  // The browser reports "/x/$avg/" and the static render "/x/%24avg/"; the links have neither slash nor escape
  const path = samePath(usePathname());
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const link = (title: string, href: string, className = "") => (
    <Link href={href} prefetch={false} aria-current={path === href ? "page" : undefined} className={`${row} ${rowState(path === href)} ${className}`}>{title}</Link>
  );

  return (
    <DisclosureNav label="In this section" layout="section" current={path}>
      <div className={`${listEdge} lg:-mt-0.5`}>
        {link("Query language", "/docs/reference", "font-semibold")}
        {types.map((type) => (
          <div key={type.href} className="mt-5">
            {link(type.title, type.href, "font-semibold")}
            <ul>
              {type.categories.map(({ title, href, items }) => {
                const open = toggled[href] ?? (path === href || path.startsWith(`${href}/`));
                return (
                  <li key={href}>
                    <div className="flex items-stretch">
                      {link(title, href, "min-w-0 flex-1")}
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-label={`${title}, ${items.length} ${items.length === 1 ? "page" : "pages"}`}
                        onClick={() => setToggled({ ...toggled, [href]: !open })}
                        className="flex min-w-14 shrink-0 items-center justify-end gap-0.5 rounded-lg pr-1.5 text-sm tabular-nums text-ink-3 hover:bg-sunken hover:text-ink noscript:hidden pointer-coarse:min-h-11"
                      >
                        {items.length}
                        <Icon name="chevron" className={`h-4 w-4 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
                      </button>
                    </div>
                    {open ? (
                      <ul className="mb-3 pl-3">
                        {items.map(([name, file]) => (
                          <li key={file}>{link(name, `${href}/${file}`, `[overflow-wrap:anywhere] ${/\s/.test(name) ? "" : "font-mono"}`)}</li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </DisclosureNav>
  );
}
