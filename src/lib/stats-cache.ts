/**
 * Tiny in-process TTL cache for read-mostly dashboard aggregates.
 *
 * Runs entirely inside the Node process (PM2 runs a single instance), so it
 * costs a few KB of RAM instead of the ~100MB that Redis would on a 1GB VM.
 * Live data (in-flight call status, wallet balance changes) is never long
 * cached — keep TTLs at 10–30s so staleness stays imperceptible.
 */
interface Entry {
  value: unknown;
  expiresAt: number;
}

const store = new Map<string, Entry>();
const MAX_ENTRIES = 500;

export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.value as T;
  }

  const value = await fn();

  if (store.size >= MAX_ENTRIES) {
    // Drop the expired entries first, then plainly clear if still full
    for (const [k, v] of store) {
      if (v.expiresAt <= now) store.delete(k);
    }
    if (store.size >= MAX_ENTRIES) store.clear();
  }

  store.set(key, { value, expiresAt: now + ttlMs });
  return value;
}

/** Invalidate a single cache key (e.g. after a mutation). */
export function invalidateCache(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}
