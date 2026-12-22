import { integrationStatus } from "@/lib/providers/config";

export const dynamic = "force-dynamic";

/** Which services have a key on the server. Says only yes or no, never a value. */
export function GET() {
  return Response.json({ integrations: integrationStatus() }, { headers: { "Cache-Control": "no-store" } });
}
