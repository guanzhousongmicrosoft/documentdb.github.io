import { buildSearchAnswers } from "../lib/search/buildAnswers";

// Written once as a static file at build time
export const dynamic = "force-static";

export function GET() {
  return Response.json(buildSearchAnswers());
}
