// The Jekyll layout renders the same file
import footer from "../../blogs/_data/footer.json";
import NavAnchor from "./NavAnchor";

const { links, copyright, policies } = footer;

export default function SiteFooter() {
  return (
    <footer className="no-print border-t border-rule bg-sunken text-[0.9375rem]">
      <div className="wrap py-8 lg:py-10">
        <nav id="site-map" aria-label="Site map">
          <ul className="flex flex-wrap gap-x-6">
            {links.map((link) => (
              <li key={link.href}>
                <NavAnchor link={link} className="flex min-h-11 items-center text-ink-2 hover:text-ink hover:underline hover:underline-offset-4 lg:min-h-9" />
              </li>
            ))}
          </ul>
        </nav>
        <p className="mt-5 max-w-[60rem] text-pretty text-[0.875rem] text-ink-3 [overflow-wrap:anywhere]">
          {copyright} {policies}{" "}
          <a href="https://lfprojects.org" className="link">https://lfprojects.org</a>.
        </p>
      </div>
    </footer>
  );
}
