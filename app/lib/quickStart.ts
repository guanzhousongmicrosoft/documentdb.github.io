// Builds the commands of the quick start from the visitor's choices. Pure
// functions, so the server can render the same commands with placeholders.
import type { Token, TokenKind } from "./playground/print";

export type Terminal = "sh" | "powershell";
export type Choice = "user" | "password" | "samples" | "telemetry";

export type Choices = {
  user: string;
  password: string;
  samples: boolean;
  telemetry: boolean;
  terminal: Terminal;
};

/** `places` says which part of the text came from which choice */
export type Place = { choice: Choice; start: number; end: number };
export type Command = { text: string; places: Place[] };
type Piece = string | { choice: Choice; text: string };

export const IMAGE = "ghcr.io/documentdb/documentdb/documentdb-local:latest";
export const PORT = 10260;
export const CONTAINER = "documentdb";
export const SAMPLE_STORES = 41505;
export const USER_PLACEHOLDER = "<YOUR_USERNAME>";
export const PASSWORD_PLACEHOLDER = "<YOUR_PASSWORD>";

export const defaultChoices: Choices = {
  user: "admin",
  password: "",
  samples: true,
  telemetry: true,
  terminal: "sh",
};

/** What the page shows before, or without, JavaScript */
export const staticChoices: Choices = {
  ...defaultChoices,
  user: USER_PLACEHOLDER,
  password: PASSWORD_PLACEHOLDER,
};

function compose(pieces: Piece[]): Command {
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
    next, "-e USERNAME=", user,
    next, "-e PASSWORD=", password,
    ...(choices.telemetry ? [] : [next, { choice: "telemetry" as const, text: "-e DOCUMENTDB_USAGE_TELEMETRY=false" }]),
    next, IMAGE,
    ...(choices.samples ? [next, { choice: "samples" as const, text: "--init-data true" }] : []),
  ]);
}

export function shellCommand(choices: Choices): Command {
  const { user, password } = credentials(choices);
  const next = newLine(choices.terminal);
  return compose([
    `docker exec -it ${CONTAINER} mongosh localhost:${PORT}`,
    next, "-u ", user, " -p ", password,
    next, "--authenticationMechanism SCRAM-SHA-256",
    next, "--tls --tlsAllowInvalidCertificates",
  ]);
}

// encodeURIComponent throws on half an emoji, and leaves quotes that would end the string in code
const encode = (value: string) =>
  encodeURIComponent(value.replace(/\p{Surrogate}/gu, "\ufffd"))
    .replace(/[!'()*]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`);

export function connectionString({ user, password }: Choices): Command {
  // The placeholders stay readable; their brackets are not part of a real name
  const part = (value: string, placeholder: string) =>
    !value || value === placeholder ? placeholder : encode(value);
  return compose([
    "mongodb://",
    { choice: "user", text: part(user, USER_PLACEHOLDER) },
    ":",
    { choice: "password", text: part(password, PASSWORD_PLACEHOLDER) },
    `@localhost:${PORT}/?authSource=admin&tls=true&tlsAllowInvalidCertificates=true&directConnection=true`,
  ]);
}

// Without -v the container's anonymous data volume would stay behind on the disk
export const removeCommand = `docker rm -fv ${CONTAINER}`;

// Pasted into mongosh, a line that starts with a dot is read as a shell command
// (".find" fails with "Invalid REPL keyword"), so the dot moves to the line before.
const LEADING_DOT = /([ \t]+\/\/[^\n]*)?\s*\n(\s*)\.(?=[A-Za-z_$])/g;

export function questionCommand(query: string) {
  const pasteable = query.trim().replace(LEADING_DOT, (_match, comment = "", indent) => `.${comment}\n${indent}`);
  return `use StoreData\n${pasteable}`;
}

export const firstDocumentCommand = `use quickstart
db.orders.insertOne({ item: "widget", qty: 5 })
db.orders.find({ item: "widget" })`;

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

/** Enough structure to scan a command: what it runs, its flags, and the values in quotes */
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
