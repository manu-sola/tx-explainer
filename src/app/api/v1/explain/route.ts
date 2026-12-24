import { NextResponse } from "next/server";
import { ExplainError, explainTx } from "@/lib/service";
import { CORS, admit, err } from "@/lib/api";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: { ...CORS, "access-control-allow-methods": "GET, OPTIONS" } });
}

/**
 * GET /api/v1/explain?hash=0x…&network=base&perspective=0x…
 *   network      optional (ethereum|base|arbitrum|optimism|polygon); omit to auto-detect
 *   perspective  optional address to explain the transaction for; defaults to the sender
 * Auth: if API_KEYS is set (comma-separated), send `Authorization: Bearer <key>` or `x-api-key`.
 */
export async function GET(req: Request) {
  const gate = admit(req);
  if (gate.error) return gate.error;
  const rlHeaders = gate.headers;

  const q = new URL(req.url).searchParams;
  const hash = q.get("hash");
  if (!hash) return err("missing_hash", "Query parameter `hash` is required.", 400, rlHeaders);
  try {
    const result = await explainTx({ hash, network: q.get("network") ?? undefined, perspective: q.get("perspective") ?? undefined });
    return NextResponse.json(result, { headers: { ...CORS, ...rlHeaders, "cache-control": "public, max-age=3600" } });
  } catch (e) {
    if (e instanceof ExplainError) return err(e.code, e.message, e.status, rlHeaders);
    console.error(e);
    return err("internal", "Unexpected error.", 500, rlHeaders);
  }
}
