import { documentdbDiscordUrl } from "../../services/externalLinks";
import NavAnchor from "../NavAnchor";

const help = [
  { label: "Browse all documentation", href: "/docs" },
  { label: "Ask on Discord", href: documentdbDiscordUrl },
  { label: "Look through GitHub issues", href: "https://github.com/documentdb/documentdb/issues" },
];

export default function NoResults({ query, onFollow }: { query: string; onFollow?: () => void }) {
  return (
    <div>
      <p className="font-semibold text-ink [overflow-wrap:anywhere]">Nothing found for “{query}”</p>
      <p className="mt-1 text-[0.9375rem] text-ink-2">Check the spelling, or try one word such as an operator or command name.</p>
      <ul className="mt-3 flex flex-wrap gap-x-6">
        {help.map((link) => (
          <li key={link.href}>
            <NavAnchor link={link} onClick={onFollow} className="link inline-flex min-h-11 items-center" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert">
      <p className="font-semibold text-ink">Search could not load</p>
      <p className="mt-1 text-[0.9375rem] text-ink-2">Check your connection, then try again. What you typed is kept.</p>
      <button type="button" onClick={onRetry} className="btn-quiet mt-3">Try again</button>
    </div>
  );
}
