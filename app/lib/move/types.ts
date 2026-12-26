import type { SupportEntry } from "../support/types";

/** One operator, stage, command or option that an app uses */
export type Use<E extends SupportEntry = SupportEntry> = {
  /** As it stands in the code or in the counters of the server: $lookup, createIndex */
  name: string;
  /** What the list says about it. Empty when nobody has checked the name. */
  entries: E[];
  /** Where it stands in the code, the first places only. Pasted text has no file, and a server has no places. */
  places: { file: string; line: number }[];
  /** How many places there are in the code, or how often the server has run it */
  total: number;
};

/** A collection or an index that the copy cannot take over as it is */
export type Obstacle = {
  kind: "collection" | "index";
  database: string;
  collection: string;
  /** The name of the index */
  index?: string;
  /** The name in the list that says what is refused, such as Capped collections */
  entry: string;
};

/** What the files of a project use */
export type CodeReport<E extends SupportEntry = SupportEntry> = {
  from: "code";
  /** The folder that was dropped */
  folder?: string;
  /** Files that were read, and files with MongoDB in them */
  files: number;
  matching: number;
  uses: Use<E>[];
};

/** What a MongoDB server says that its apps use, and what it holds */
export type ServerReport<E extends SupportEntry = SupportEntry> = {
  from: "server";
  version: string;
  /** For how long the server has counted, in seconds */
  seconds?: number;
  databases: { name: string; collections: number; documents: number; bytes: number }[];
  uses: Use<E>[];
  obstacles: Obstacle[];
  /** What the account was not allowed to read, in plain words */
  unread: string[];
};
