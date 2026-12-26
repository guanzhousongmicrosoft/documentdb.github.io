import {
  defaultInstallSelection, parseInstallSelection, type InstallMethod, type SelectionResult,
} from "../../lib/installSelection";
import type { ReleaseChannel } from "../../lib/releaseInfo";

/** Where the visitor wants DocumentDB to run. The value is the `method` in the address. */
export type Place = InstallMethod | "vscode" | "postgresql" | "kubernetes";

export const places: { id: Place; name: string; when: string }[] = [
  { id: "docker", name: "On this computer, with Docker", when: "Recommended for trying your app with it." },
  { id: "vscode", name: "On this computer, from VS Code", when: "An extension sets it up. Needs Docker." },
  { id: "packages", name: "On a Linux server", when: "One server, from apt or dnf, run as services." },
  { id: "kubernetes", name: "In Kubernetes", when: "With standbys and failover, like a replica set." },
  { id: "postgresql", name: "In a PostgreSQL you already run", when: "The extension alone, for SQL. Mongo API drivers need the gateway too." },
];

export type Address = { place: Place; channel: ReleaseChannel; result: SelectionResult };

/**
 * Reads the address of the page. The two original methods and the package choices
 * keep their own parser; the places that need no choices are only named here.
 */
export function readAddress(search: string): Address {
  const params = new URLSearchParams(search);
  const channel = params.get("channel") === "stable" ? "stable" : "latest";
  const methods = params.getAll("method");
  const named = places.find(({ id }) => id === methods[0]);
  if (methods.length === 1 && named && named.id !== "docker" && named.id !== "packages") {
    // Package choices in the address stay, so that going back to the server restores them
    params.set("method", "docker");
    return { place: named.id, channel, result: parseInstallSelection(params.toString()) };
  }
  if (methods.length === 1 && !named) {
    const error = "This link names a place that is not in the list. Choose one above.";
    return { place: "docker", channel, result: { selection: null, error, recovery: defaultInstallSelection } };
  }
  const result = parseInstallSelection(search);
  return { place: (result.error === null ? result.selection : result.recovery).method, channel, result };
}
