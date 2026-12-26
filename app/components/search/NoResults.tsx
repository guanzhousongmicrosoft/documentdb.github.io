import { documentdbDiscordUrl } from "../../services/externalLinks";
import NavAnchor from "../NavAnchor";

const discord = { label: "Ask on Discord", href: documentdbDiscordUrl };
const issues = { label: "Look through GitHub issues", href: "https://github.com/documentdb/documentdb/issues" };
const docs = { label: "Browse all documentation", href: "/docs" };

const longestQuote = 80;

type Props = {
  query: string;
  /** The query is an error message rather than a few words */
  isError?: boolean;
  onFollow?: () => void;
};

export default function NoResults({ query, isError, onFollow }: Props) {
  const quote = query.length > longestQuote ? `${query.slice(0, longestQuote).trimEnd()}…` : query;
  return (
    <div>
      <p className="font-semibold text-ink [overflow-wrap:anywhere]">
        {isError ? "No answer for this error yet" : <>Nothing found for “{quote}”</>}
      </p>
      <p className="mt-1 text-[0.9375rem] text-ink-2">
        {isError
          ? "Someone may have met it before. Search the issues for a part of the message, or post the whole message on Discord with the command that caused it."
          : "Check the spelling, or try one word such as an operator or command name."}
      </p>
      <ul className="mt-3 flex flex-wrap gap-x-6">
        {(isError ? [issues, discord, docs] : [docs, discord, issues]).map((link) => (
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
