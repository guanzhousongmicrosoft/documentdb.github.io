// The commands that copy a database, from the visitor's choices
import { address, compose, type Choices, type Command, type Piece } from "../quickStart";

/** `host` and `short` are for the drawing, which has little room. The second half of `short` is what gives the place away. */
export const places = [
  { id: "local", label: "This computer", host: "localhost:27017", short: ["mongodb://…@localhost", ":27017"], address: "mongodb://localhost:27017" },
  // With --db, the tools would look for the user in that database
  { id: "server", label: "A server", host: "your server", short: ["mongodb://…@…", ":27017"], address: "mongodb://<USER>@<HOST>:27017/?authSource=admin" },
  { id: "atlas", label: "Atlas", host: "Atlas", short: ["mongodb+srv://…", ".mongodb.net"], address: "mongodb+srv://<USER>@<CLUSTER>.mongodb.net" },
] as const;
export type PlaceId = (typeof places)[number]["id"];

export const DATABASE = "mydb";

/** Letters that no database name may have, and those that a shell or an address would read as its own */
export const databaseName = (typed: string) => typed.replace(/[^\p{L}\p{N}_-]/gu, "") || DATABASE;

/** Without a password in it, the tools ask for one */
const from = (place: PlaceId, signsIn: boolean) => (place === "local" && signsIn
  ? "mongodb://<USER>@localhost:27017/?authSource=admin" : places.find(({ id }) => id === place)!.address);
/** Whether somebody has to put their user name into the command */
export const needsUser = (place: PlaceId, signsIn = false) => from(place, signsIn).includes("<USER>");

const target = (choices: Choices): Piece[] => ["'", ...address(choices), "'"];

/** Both addresses with their quotes, for commands that copy one collection */
export const copyAddresses = (choices: Choices, place: PlaceId, signsIn = false) =>
  ({ from: `'${from(place, signsIn)}'`, to: compose(target(choices)).text, terminal: choices.terminal });

export function copyCommand(choices: Choices, place: PlaceId, database: string, leaveOut: string[] = [], signsIn = false): Command {
  const name: Piece = { choice: "database", text: databaseName(database) };
  const without = leaveOut.map((collection) => ` --excludeCollection '${collection}'`).join("");
  // Before version 7.4, PowerShell reads what one program sends to the next as text, which breaks the archive
  if (choices.terminal === "powershell") {
    return compose([
      `mongodump --uri '${from(place, signsIn)}' --db `, name, without, " --archive=copy.archive\n",
      "mongorestore --uri ", ...target(choices), " --archive=copy.archive",
    ]);
  }
  return compose([
    `mongodump --uri '${from(place, signsIn)}' --db `, name, without, " --archive \\\n  | mongorestore --uri ", ...target(choices), " --archive",
  ]);
}

/** The address in the app's settings, before and after. An app has no one to ask for the password. */
export function oldAddress(database: string, place: PlaceId = "local", signsIn = false): Command {
  const [start, end] = from(place, signsIn).replace("<USER>@", "<USER>:<PASSWORD>@").split("/?");
  return compose([`${start}/`, { choice: "database", text: databaseName(database) }, end ? `?${end}` : ""]);
}
/** Drivers send a write again when the connection breaks. MongoDB notices that, DocumentDB 1.3.0 applies it twice. */
export const newAddress = (choices: Choices, database: string): Command =>
  compose([...address(choices), "/", { choice: "database", text: databaseName(database) }, "?retryWrites=false"]);
