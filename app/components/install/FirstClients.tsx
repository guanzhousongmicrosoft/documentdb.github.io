import { link, note } from "./dockerSetup";

/** Which setting of each driver takes the address */
export default function FirstClients() {
  return (
    <p className={`mt-4 max-w-[42rem] ${note}`}>
      Setup by driver: {link("Node.js", "/docs/getting-started/nodejs-setup")},{" "}
      {link("Python", "/docs/getting-started/python-setup")}, and {link("the others that were tested", "/compatibility/#drivers")}.
      In {link("VS Code", "/docs/getting-started/vscode-quickstart")}, add the same address as a new connection.
    </p>
  );
}
