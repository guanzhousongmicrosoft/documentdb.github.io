import { documentdbLocalPrivacyUrl, documentdbLocalV1PrivacyUrl } from "../services/externalLinks";
import NavAnchor from "./NavAnchor";

// The documentdb-local image reports usage by default from 1.0, so every Docker start command shows the opt-out.
export default function TelemetryNote({ image = "latest", metrics = true }: {
  image?: "latest" | "1.0";
  /** Also explains the gateway metrics, which stay off unless somebody asks for them */
  metrics?: boolean;
}) {
  return (
    <p className="mt-3 text-[0.9375rem] leading-normal text-ink-2 text-pretty">
      The image sends usage telemetry by default. Add{" "}
      <code className="font-mono text-[0.92em] text-ink [overflow-wrap:anywhere]">-e DOCUMENTDB_USAGE_TELEMETRY=false</code> before the image name to
      turn it off.{" "}
      {image === "latest" && metrics && (
        <>Gateway metrics are separate. Pass <code className="font-mono text-[0.92em] text-ink">--enable-telemetry true</code> after the image name to export them over OTLP.{" "}</>
      )}
      See <NavAnchor className="link" link={{ label: "what is sent", href: "/docs/documentdb-local#usage-telemetry" }} /> and
      the <NavAnchor className="link" link={{ label: "privacy statement", href: image === "latest" ? documentdbLocalPrivacyUrl : documentdbLocalV1PrivacyUrl }} />.
    </p>
  );
}
