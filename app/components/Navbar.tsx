"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
// The Jekyll layout renders the same file, so the blog and announcement pages show this nav too
import nav from "../../blogs/_data/nav.json";
import { withBasePath } from "../services/sitePath";
import Icon from "./Icon";
import NavAnchor, { isExternal, type SiteLink } from "./NavAnchor";
import SearchButton from "./search/SearchButton";

type NavGroup = { label: string; items: SiteLink[] };
type NavIconLink = SiteLink & { icon: string };

const links: (SiteLink | NavGroup)[] = nav.links;
const iconLinks: NavIconLink[] = nav.icons;

const barLink =
  "relative flex min-h-11 items-center gap-1 rounded-md px-2 text-[1rem] font-medium whitespace-nowrap text-ink-2 hover:text-ink "
  + "aria-[current=page]:text-ink aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-2 "
  + "aria-[current=page]:after:-bottom-[0.5625rem] aria-[current=page]:after:h-0.5 aria-[current=page]:after:bg-accent "
  // A menu holds the current page, but is not a page itself
  + "data-current:text-ink data-current:after:absolute data-current:after:inset-x-2 "
  + "data-current:after:-bottom-[0.5625rem] data-current:after:h-0.5 data-current:after:bg-accent";
const menuRow =
  "flex min-h-11 items-center justify-between gap-3 rounded-md px-3 text-[1rem] text-ink hover:bg-sunken aria-[current=page]:font-semibold";

const groupId = (label: string) => `nav-${label.toLowerCase()}`;
const trim = (path: string) => path.replace(/\/+$/, "") || "/";

const addresses = links.flatMap((item) => ("items" in item ? item.items : [item]))
  .flatMap(({ href }) => (isExternal(href) ? [] : [trim(href)]));

/** The link that leads closest to a page */
function currentLink(pathname: string | null) {
  const here = trim(pathname ?? "");
  return addresses
    .filter((address) => here === address || here.startsWith(`${address}/`))
    .reduce((longest, address) => (address.length > longest.length ? address : longest), "");
}

// The banner above the sticky bar varies in height, so fit the open menu to the screen space actually left
function fitToViewport(menu: HTMLDivElement | null) {
  if (!menu) return;
  const fit = () => {
    menu.style.maxHeight = `${window.innerHeight - menu.getBoundingClientRect().top}px`;
  };
  fit();
  window.addEventListener("resize", fit);
  return () => window.removeEventListener("resize", fit);
}

export default function Navbar() {
  const pathname = usePathname();
  const current = currentLink(pathname);
  const isCurrent = ({ href }: SiteLink) => trim(href) === current;
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [menuPathname, setMenuPathname] = useState(pathname);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const barLinks = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  const closeMenu = () => setIsMenuOpen(false);
  const closeGroup = () => setOpenGroup(null);

  // Close on any navigation, back/forward included; resetting during render avoids a frame of open menu on the new page
  if (menuPathname !== pathname) {
    setMenuPathname(pathname);
    setIsMenuOpen(false);
  }

  useEffect(() => {
    if (!isMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsMenuOpen(false);
      menuButton.current?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isMenuOpen]);

  useEffect(() => {
    if (!openGroup) return;
    // Safari never focuses a clicked button, so blur alone cannot close the panel
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!barLinks.current?.contains(event.target as Node)) setOpenGroup(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenGroup(null);
      document.getElementById(`${groupId(openGroup)}-button`)?.focus();
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openGroup]);

  return (
    <nav
      aria-label="Primary"
      onBlur={(event) => {
        // Past its last link the focus would go on behind the open menu
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeMenu();
      }}
      className="toolbar no-print sticky top-0 z-50 border-b border-rule [@media(max-height:20rem)]:relative"
    >
      <div className="wrap flex h-[3.875rem] items-center gap-3">
        <Link href="/" onClick={closeMenu} className="mr-2 max-[11rem]:mr-0 flex min-h-11 shrink-0 items-center gap-2 text-[1.3125rem] font-bold tracking-tight text-ink xl:mr-5">
          <Image
            src={withBasePath("/images/documentdb-logo-128.png")}
            alt=""
            width={36}
            height={36}
            unoptimized
            className="h-9 w-9"
          />
          {/* Very large text on a phone leaves room for the logo only, which carries the same name */}
          <span className="max-[19rem]:sr-only">DocumentDB</span>
        </Link>

        <div ref={barLinks} className="hidden items-center lg:flex">
          {links.map((item) => {
            if (!("items" in item)) {
              return <NavAnchor key={item.label} link={item} className={barLink} current={isCurrent(item)} />;
            }
            const id = groupId(item.label);
            const isOpen = openGroup === item.label;
            const holdsCurrent = item.items.some(isCurrent);
            return (
              <div
                key={item.label}
                className="relative noscript:hidden"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setOpenGroup((current) => (current === item.label ? null : current));
                  }
                }}
              >
                <button
                  id={`${id}-button`}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={id}
                  onClick={() => setOpenGroup(isOpen ? null : item.label)}
                  data-current={holdsCurrent || undefined}
                  className={barLink}
                >
                  {item.label}
                  {holdsCurrent && <span className="sr-only">, holds the current page</span>}
                  <Icon name="chevron" className={`h-4 w-4 ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {/* Rendered while closed so crawlers still see the links */}
                <div
                  id={id}
                  hidden={!isOpen}
                  className="absolute left-0 top-full z-50 mt-2 w-60 rounded-xl border border-rule bg-raised p-1.5 shadow-menu"
                >
                  {item.items.map((link) => (
                    <NavAnchor key={link.label} link={link} className={menuRow} onClick={closeGroup} current={isCurrent(link)}>
                      {link.label}
                      {isExternal(link.href) ? <Icon name="external" className="h-4 w-4 text-ink-3" /> : null}
                    </NavAnchor>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="ml-auto flex items-center gap-1">
          <SearchButton />
          {/* Between these widths the links need the room, and the footer has both */}
          <div className="hidden items-center xl:flex">
            {iconLinks.map((link) => (
              <NavAnchor key={link.label} link={link} className="flex h-11 w-11 items-center justify-center rounded-md text-ink-2 hover:text-ink">
                <Icon name={link.icon as "github" | "discord"} />
                <span className="sr-only">{link.label}</span>
              </NavAnchor>
            ))}
          </div>
          {/* Without scripts no menu opens, but the footer has the same links */}
          <a href="#site-map" className="hidden min-h-11 items-center rounded-md px-2 font-medium noscript:max-lg:flex">Pages</a>
          <button
            ref={menuButton}
            type="button"
            className="-mr-2.5 inline-flex h-11 w-11 items-center justify-center rounded-md text-ink lg:hidden noscript:hidden"
            aria-expanded={isMenuOpen}
            aria-controls="mobile-navigation"
            aria-label={isMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setIsMenuOpen((current) => !current)}
          >
            <Icon name={isMenuOpen ? "close" : "menu"} className="h-6 w-6" />
          </button>
        </div>
      </div>

      {isMenuOpen ? (
        <div id="mobile-navigation" ref={fitToViewport} className="absolute inset-x-0 top-full overflow-y-auto overscroll-contain border-b border-rule bg-paper shadow-menu lg:hidden">
          <div className="wrap grid gap-x-6 py-3 sm:grid-cols-2">
            {[{ label: "", items: links.filter((item): item is SiteLink => !("items" in item)) }, ...links.filter((item): item is NavGroup => "items" in item)].map((group) => (
              <div key={group.label || "main"} className="py-1.5">
                {group.label ? <p className="px-3 pb-1 pt-2 text-[1.0625rem] font-bold">{group.label}</p> : null}
                {group.items.map((link) => (
                  <NavAnchor key={link.label} link={link} className={menuRow} onClick={closeMenu} current={isCurrent(link)}>
                    {link.label}
                    {isExternal(link.href) ? <Icon name="external" className="h-4 w-4 text-ink-3" /> : null}
                  </NavAnchor>
                ))}
              </div>
            ))}
            <div className="flex gap-1 border-t border-rule py-2 sm:col-span-2">
              {iconLinks.map((link) => (
                <NavAnchor key={link.label} link={link} className={menuRow} onClick={closeMenu}>
                  <span className="flex items-center gap-2.5"><Icon name={link.icon as "github" | "discord"} />{link.label}</span>
                </NavAnchor>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </nav>
  );
}
