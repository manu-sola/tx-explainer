import { NextResponse } from "next/server";
import { limit } from "@/lib/ratelimit";

export const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, x-api-key, content-type", "access-control-expose-headers": "x-ratelimit-remaining" };
export const err = (code: string, message: string, status: number, headers: Record<string, string> = {}) =>
  NextResponse.json({ error: { code, message } }, { status, headers: { ...CORS, ...headers } });

/** API key check (only when API_KEYS is set) and rate limit, shared by every route. */
export function admit(req: Request): { error: NextResponse | null; headers: Record<string, string> } {
  const keys = (process.env.API_KEYS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const presented = req.headers.get("x-api-key") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (keys.length && (!presented || !keys.includes(presented))) return { error: err("unauthorized", "Missing or invalid API key.", 401), headers: {} };

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const max = Number(process.env.RATE_LIMIT_PER_MIN ?? 30);
  const rl = limit(presented ?? ip, max);
  const headers = { "x-ratelimit-remaining": String(rl.remaining), "retry-after": String(Math.ceil((rl.reset - Date.now()) / 1000)) };
  return { error: rl.ok ? null : err("rate_limited", `Rate limit of ${max}/minute exceeded.`, 429, headers), headers };
}
