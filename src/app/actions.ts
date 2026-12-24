"use server";
import { redirect } from "next/navigation";
import { isAddress, isHash } from "@/lib/networks";

export async function explainAction(f: FormData) {
  const raw = String(f.get("q") ?? "").trim();
  const network = String(f.get("network") ?? "auto");
  const perspective = String(f.get("perspective") ?? "").trim();
  // allow pasting an explorer URL: …/tx/0x…
  const hash = raw.match(/0x[0-9a-fA-F]{64}/)?.[0] ?? raw;
  if (!isHash(hash)) redirect(`/?error=${encodeURIComponent("That doesn't look like a transaction hash (0x + 64 hex characters).")}`);
  const qs = perspective && isAddress(perspective) ? `?perspective=${perspective}` : "";
  redirect(`/tx/${network}/${hash.toLowerCase()}${qs}`);
}
