"use server";
import { headers } from "next/headers";
import { limit } from "@/lib/ratelimit";
import { ExplainError, previewRequest } from "@/lib/service";
import type { Preview } from "@/lib/preview";

export interface PreviewState { result: Preview | null; error: string | null }

export async function previewAction(_: PreviewState, f: FormData): Promise<PreviewState> {
  const field = (k: string) => String(f.get(k) ?? "").trim();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!limit(`ui:${ip}`, Number(process.env.RATE_LIMIT_PER_MIN ?? 30)).ok) return { result: null, error: "Too many checks in a minute. Wait a moment and try again." };
  const request = field("request");
  if (!request || request.length > 200_000) return { result: null, error: request ? "That request is too large." : "Paste a request first." };
  try {
    return { result: await previewRequest({ request, from: field("from") || undefined, network: field("network") }), error: null };
  } catch (e) {
    if (e instanceof ExplainError) return { result: null, error: e.message };
    console.error(e);
    return { result: null, error: "Something went wrong, so this hasn't been checked. Try again in a moment." };
  }
}
