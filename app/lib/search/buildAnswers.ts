import { getKnownErrors, getSupport } from "../support/support";
import type { AnswerFile } from "./answers";

/** Some answers repeat the whole index definition before they say what is wrong with it */
const pointOf = (message?: string) => message?.replace(/^Error in specification \{.*\}:/, "");

/** What search needs to answer a name or an error, without the texts that the index already has */
export function buildSearchAnswers(): AnswerFile {
  const { version, entries } = getSupport();
  return {
    version: version.split(".").slice(0, 2).join("."),
    names: entries.map(({ name, kind, state, note, differs, message, aliases, example, page }) =>
      ({ name, kind, state, note, differs, message: pointOf(message), aliases, example, page })),
    errors: getKnownErrors().map(({ id, title, match, code, codeName, cause, fix, command, page }) =>
      ({ id, title, match, code, codeName, cause, fix, command, page })),
  };
}
