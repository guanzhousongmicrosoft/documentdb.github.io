import { link, note } from "./dockerSetup";

/** Guides that connect, insert a document, and read it back */
export default function FirstClients() {
  return (
    <p className={`mt-4 max-w-[42rem] ${note}`}>
      Guides that connect, insert a document, and read it back:{" "}
      {link("Python", "/docs/getting-started/python-setup")}, {link("Node.js", "/docs/getting-started/nodejs-setup")},{" "}
      {link("VS Code", "/docs/getting-started/vscode-quickstart")}.
    </p>
  );
}
