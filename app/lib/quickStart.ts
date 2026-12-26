// Builds the commands of the quick start from the visitor's choices. Pure
// functions, so the server can render the same commands with placeholders.
import type { Token, TokenKind } from "./playground/print";

export type Terminal = "sh" | "powershell";
export type Choice = "user" | "password" | "telemetry" | "database";

export type Choices = {
  user: string;
  password: string;
  telemetry: boolean;
  terminal: Terminal;
};

/** `places` says which part of the text came from which choice */
export type Place = { choice: Choice; start: number; end: number };
export type Command = { text: string; places: Place[] };
export type Piece = string | { choice: Choice; text: string };

export const IMAGE = "ghcr.io/documentdb/documentdb/documentdb-local:latest";
export const PORT = 10260;
export const CONTAINER = "documentdb";
/** Its data outlives the container, so another one can take over with a newer image or other choices */
export const VOLUME = "documentdb-data";
export const USER_PLACEHOLDER = "<YOUR_USERNAME>";
export const PASSWORD_PLACEHOLDER = "<YOUR_PASSWORD>";

export const defaultChoices: Choices = {
  user: "admin",
  password: "",
  telemetry: true,
  terminal: "sh",
};

/** What the page shows before, or without, JavaScript */
export const staticChoices: Choices = {
  ...defaultChoices,
  user: USER_PLACEHOLDER,
  password: PASSWORD_PLACEHOLDER,
};

export function compose(pieces: Piece[]): Command {
  const command: Command = { text: "", places: [] };
  for (const piece of pieces) {
    if (typeof piece === "string") {
      command.text += piece;
      continue;
    }
    const start = command.text.length;
    command.text += piece.text;
    command.places.push({ choice: piece.choice, start, end: command.text.length });
  }
  return command;
}

export function quote(value: string, terminal: Terminal) {
  // PowerShell also ends a string at a curly quote, and doubling escapes each kind
  return terminal === "powershell"
    ? `'${value.replace(/['\u2018-\u201b]/g, "$&$&")}'`
    : `'${value.replaceAll("'", "'\\''")}'`;
}

const newLine = (terminal: Terminal) => (terminal === "powershell" ? " `\n  " : " \\\n  ");

/** An empty field shows its placeholder, so the command never loses an argument */
function credentials({ user, password, terminal }: Choices) {
  return {
    user: { choice: "user" as const, text: quote(user || USER_PLACEHOLDER, terminal) },
    password: { choice: "password" as const, text: quote(password || PASSWORD_PLACEHOLDER, terminal) },
  };
}

export function startCommand(choices: Choices): Command {
  const { user, password } = credentials(choices);
  const next = newLine(choices.terminal);
  return compose([
    `docker run -dt --pull always --name ${CONTAINER}`,
    // Loopback only: a bare port number would publish the database to the network
    next, `-p 127.0.0.1:${PORT}:${PORT}`,
    next, `-v ${VOLUME}:/data`,
    next, "-e USERNAME=", user,
    next, "-e PASSWORD=", password,
    ...(choices.telemetry ? [] : [next, { choice: "telemetry" as const, text: "-e DOCUMENTDB_USAGE_TELEMETRY=false" }]),
    next, IMAGE,
  ]);
}

export function shellCommand(choices: Choices): Command {
  const { user, password } = credentials(choices);
  const next = newLine(choices.terminal);
  return compose([`docker exec -it ${CONTAINER} mongosh localhost:${PORT}`, next, "-u ", user, " -p ", password]);
}

// encodeURIComponent throws on half an emoji, and leaves quotes that would end the string in code
const encode = (value: string) =>
  encodeURIComponent(value.replace(/\p{Surrogate}/gu, "\ufffd"))
    .replace(/[!'()*]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`);

/** Every address of the local database starts with this. A path can follow. */
export function address({ user, password }: Choices): Piece[] {
  // The placeholders stay readable; their brackets are not part of a real name
  const part = (value: string, placeholder: string) =>
    !value || value === placeholder ? placeholder : encode(value);
  return [
    "mongodb://",
    { choice: "user", text: part(user, USER_PLACEHOLDER) },
    ":",
    { choice: "password", text: part(password, PASSWORD_PLACEHOLDER) },
    `@localhost:${PORT}`,
  ];
}

/**
 * Without TLS, as for any database on the same computer. The container takes plain connections, and only this
 * computer reaches its port. Every driver understands this address. For the certificate that the container
 * makes for itself, most drivers need tlsInsecure=true, and Java takes no option at all.
 */
export const connectionString = (choices: Choices): Command => compose(address(choices));

export const replaceCommand = `docker rm -f ${CONTAINER}`;
// Two lines, because older versions of PowerShell do not know &&
export const removeCommand = `${replaceCommand}\ndocker volume rm ${VOLUME}`;

// The image refuses to start with these names (documentdb_validate_username.sh in the image)
const RESERVED_NAMES = new Set([
  "public", "none", "__system", "autoCompact", "backup", "backupAndRestore", "clusterAdmin",
  "clusterManager", "clusterMonitor", "dbAdmin", "dbAdminAnyDatabase", "dbOwner",
  "directShardOperations", "enableSharding", "killOpSession", "manageShardBalancer",
  "MongodbAutomationAgentUserRole", "read", "readAnyDatabase", "readWrite", "readWriteAnyDatabase",
  "restore", "root", "searchCoordinator", "userAdmin", "userAdminAnyDatabase",
]);
const RESERVED_PREFIX = /^(documentdb|citus|pg|internal_role)/i;
const MAX_NAME_BYTES = 63;

/** One sentence on what is wrong and how to fix it, or null */
export function userProblem(user: string): string | null {
  if (!user) return "Enter a user name, for example admin.";
  if (RESERVED_NAMES.has(user)) {
    return `The name ${user} is reserved, and the container would not start. Choose another, for example admin.`;
  }
  const prefix = RESERVED_PREFIX.exec(user)?.[0];
  if (prefix) return `Names that start with ${prefix} are reserved. Choose another, for example admin.`;
  if (new TextEncoder().encode(user).length > MAX_NAME_BYTES) {
    return `This name is too long. Use at most ${MAX_NAME_BYTES} characters.`;
  }
  return null;
}

export function passwordProblem(password: string, terminal: Terminal): string | null {
  if (!password) return "The database does not start without a password. Type one, or make another.";
  if (terminal === "powershell" && password.includes('"')) {
    return "Some PowerShell versions drop the double quote before Docker sees it. Use another character.";
  }
  return null;
}

// 32 characters without the look-alikes l, 1, o and 0, so a random byte maps to one without bias
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

export function makePassword(random = crypto.getRandomValues(new Uint8Array(16))) {
  return Array.from(random, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

const COMMAND_PARTS =
  /((?<=^|\s)#[^\n]*)|('(?:[^']|'')*'|"(?:\\.|[^"\\])*")|((?<=^|\s)--?[A-Za-z][\w-]*)|([\\`](?=\n|$))|((?<=^|\n)[a-z][\w.-]*(?: [a-z]+)?(?= ))/g;
const PART_KINDS: TokenKind[] = ["comment", "string", "operator", "comment", "name"];

const PASSWORD_KEY = "quickstart-password";

// The container keeps the password it was started with, so a reload, or another
// page with these commands, has to show the same one. Only passwords made here
// are kept, never typed ones.
export function keepPassword(password: string) {
  try {
    sessionStorage.setItem(PASSWORD_KEY, password);
  } catch {
    // Storage is blocked: the password lasts until the page closes
  }
  return password;
}

export function firstPassword() {
  try {
    return sessionStorage.getItem(PASSWORD_KEY) || keepPassword(makePassword());
  } catch {
    return makePassword();
  }
}

/** Enough structure to scan a command: what it runs, its flags, and the values in quotes */
export function highlightCommand(text: string): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  for (const match of text.matchAll(COMMAND_PARTS)) {
    if (match.index > position) tokens.push({ kind: "key", text: text.slice(position, match.index) });
    tokens.push({ kind: PART_KINDS[match.slice(1).findIndex((part) => part !== undefined)], text: match[0] });
    position = match.index + match[0].length;
  }
  if (position < text.length) tokens.push({ kind: "key", text: text.slice(position) });
  return tokens;
}

export type CommandLine = { indent: number; parts: (Token & { marked: boolean })[] };

/** Splits highlighted text into lines, and again wherever a marked range starts or ends */
export function toLines(tokens: Token[], marks: { start: number; end: number }[] = []): CommandLine[] {
  const lines: CommandLine[] = [{ indent: 0, parts: [] }];
  const edges = marks.flatMap(({ start, end }) => [start, end]);
  let position = 0;
  for (const { kind, text } of tokens) {
    let from = 0;
    for (let index = 0; index <= text.length; index += 1) {
      const newLine = text[index] === "\n";
      if (index < text.length && !newLine && !edges.includes(position + index)) continue;
      if (index > from) {
        const start = position + from;
        lines[lines.length - 1].parts.push({
          kind, text: text.slice(from, index), marked: marks.some((mark) => start >= mark.start && start < mark.end),
        });
      }
      from = index;
      if (newLine) {
        lines.push({ indent: 0, parts: [] });
        from = index + 1;
      }
    }
    position += text.length;
  }
  for (const line of lines) {
    line.indent = /^ */.exec(line.parts.map(({ text }) => text).join(""))![0].length;
  }
  return lines;
}

export type Word = {
  parts: CommandLine["parts"];
  /** Stays on one line */
  whole: boolean;
  /** The line may break before it, although there is no space */
  joint: boolean;
};

const LONGEST_WHOLE_WORD = 32;
const isWhole = (word: string) => word.includes("-") && word.length <= LONGEST_WHOLE_WORD;

/** Where a long word may break: after --name=, and where the parts of an address meet */
const JOINTS = /(?<=^--[\w-]+=|[^/]\/|[?@:]|[^&]&)(?![/&])/;

/**
 * Where a line of a command may break. Browsers break it after any hyphen, which splits "--name" on a phone.
 * Here, words with a hyphen stay whole, and long addresses break where their parts meet.
 */
export function wordsOf({ parts }: CommandLine): Word[] {
  const text = parts.map((part) => part.text).join("");
  const mark = /(?<=\S) +[\\`]$/.exec(text)?.[0] ?? "";
  let position = 0;
  const cut = (length: number) => {
    const [from, to] = [position, position + length];
    position = to;
    let start = 0;
    return parts.flatMap((part) => {
      const piece = part.text.slice(Math.max(0, from - start), Math.max(0, to - start));
      start += part.text.length;
      return piece ? [{ ...part, text: piece }] : [];
    });
  };
  const pieces = text.slice(0, text.length - mark.length).split(/(\s+)/).filter(Boolean).flatMap((word) =>
    (isWhole(word) ? [word] : word.split(JOINTS)).map((piece, index) => ({ piece, joint: index > 0 })));
  return pieces.map(({ piece, joint }, index) => {
    // The mark at the end of a line that goes on belongs to the word before it, or it could stand on a line of its own
    const isLast = mark !== "" && index === pieces.length - 1;
    return { parts: cut(piece.length + (isLast ? mark.length : 0)), whole: isLast || isWhole(piece), joint };
  });
}
