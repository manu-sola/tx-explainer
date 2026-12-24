// Tiny in-memory fixed-window limiter. Fine for one instance; swap for Redis/Upstash when you scale out.
const hits = new Map<string, { n: number; reset: number }>();

export function limit(key: string, max: number, windowMs = 60_000): { ok: boolean; remaining: number; reset: number } {
  const now = Date.now();
  let h = hits.get(key);
  if (!h || h.reset <= now) { h = { n: 0, reset: now + windowMs }; hits.set(key, h); }
  h.n++;
  if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  return { ok: h.n <= max, remaining: Math.max(0, max - h.n), reset: h.reset };
}
