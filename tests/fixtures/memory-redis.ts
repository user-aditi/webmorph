// A tiny in-memory stand-in for the Redis commands the morph server code uses, so tests exercise the real
// paths (rate limits, caches, breaker) instead of the "Redis unreachable" fallback.
const store = new Map<string, string>();
const client = {
  incr: async (key: string) => { const n = Number(store.get(key) ?? 0) + 1; store.set(key, String(n)); return n; },
  incrBy: async (key: string, by: number) => { const n = Number(store.get(key) ?? 0) + by; store.set(key, String(n)); return n; },
  mGet: async (keys: string[]) => keys.map((k) => store.get(k) ?? null),
  expire: async () => 1,
  get: async (key: string) => store.get(key) ?? null,
  set: async (key: string, value: string) => { store.set(key, value); return "OK"; },
  exists: async (key: string) => (store.has(key) ? 1 : 0),
  del: async (key: string) => (store.delete(key) ? 1 : 0),
};
export const memoryRedis = {
  store,
  /** Set true to act as if Redis cannot be reached: every call returns its fallback, as the real wrapper does. */
  down: false,
  withRedis: async <T>(work: (c: typeof client) => Promise<T>, fallback: T): Promise<T> => {
    if (memoryRedis.down) return fallback;
    try { return await work(client); } catch { return fallback; }
  },
};
