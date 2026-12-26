/** What DocumentDB does with a name that a query, a driver or the shell uses */
export type SupportState =
  /** It ran and gave the answer it should */
  | "works"
  /** Refused until a server setting is changed. The note names the setting. */
  | "setting"
  /** Accepted without an error, but without an effect */
  | "ignored"
  /** Refused. `message` is what the server answers. */
  | "no";

export type SupportKind = "command" | "stage" | "query" | "expression" | "accumulator" | "update" | "option";

export type SupportEntry = {
  /** As people type it: $lookup, createIndexes. Options have a plain name, such as Capped collections. */
  name: string;
  /** One name can have two entries of different kinds: $set is a stage and an update operator */
  kind: SupportKind;
  state: SupportState;
  /** One plain sentence: a limit, the setting to change, or what to use instead */
  note?: string;
  /** It works, and the note says where an app can still notice the change of database: another result, or a part that is refused */
  differs?: boolean;
  /** The answer of the server, word for word, and its code */
  message?: string;
  code?: number;
  /** What else people type for it: createIndex, capped: true */
  aliases?: string[];
  /** One line or a few that ran on the server */
  example?: string;
};

export type SupportReport = {
  /** The release that was asked, such as 1.3.0 */
  version: string;
  /** The day it was asked, as 2026-12-26 */
  checked: string;
  entries: SupportEntry[];
};

/** An entry together with its reference page, when there is one */
export type SupportAnswer = SupportEntry & {
  page?: string;
  /** What it does, from the reference */
  description?: string;
};

export type KnownError = {
  id: string;
  /** The message as people see it, shortened to the part that is always the same */
  title: string;
  /** Regular expressions, tried against the pasted text without regard to case. One match is enough. */
  match: string[];
  code?: number;
  /** The name of the code: DuplicateKey */
  codeName?: string;
  /** One or two plain sentences */
  cause: string;
  /** The first thing to do, as an instruction */
  fix: string;
  /** Something to copy for that first step */
  command?: string;
  /** Where to read more. A path on this site without the base path. */
  page?: { label: string; url: string };
};
