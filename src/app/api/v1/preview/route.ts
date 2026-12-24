import { NextResponse } from "next/server";
import { CORS, admit, err } from "@/lib/api";
import { ExplainError, previewRequest } from "@/lib/service";
import { RequestError, parseJson } from "@/lib/request";

export const dynamic = "force-dynamic";
const MAX_BODY = 200_000;

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: { ...CORS, "access-control-allow-methods": "POST, OPTIONS" } });
}

/** POST /api/v1/preview  { "request": <wallet request, transaction or typed data>, "from"?: "0x…", "network"?: "base" } */
export async function POST(req: Request) {
  const gate = admit(req);
  if (gate.error) return gate.error;
  const text = await req.text();
  if (text.length > MAX_BODY) return err("too_large", "The request is too large.", 413, gate.headers);
  try {
    const body = parseJson(text) as { request?: unknown; from?: unknown; network?: unknown } | null;
    if (body?.request == null) return err("missing_request", "`request` is required.", 400, gate.headers);
    const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
    const result = await previewRequest({ request: body.request, from: str(body.from), network: str(body.network) });
    return NextResponse.json(result, { headers: { ...CORS, ...gate.headers, "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof ExplainError) return err(e.code, e.message, e.status, gate.headers);
    if (e instanceof RequestError) return err("invalid_request", e.message, 400, gate.headers);
    console.error(e);
    return err("internal", "Unexpected error.", 500, gate.headers);
  }
}
