/**
 * Safar AI Backend — Bounded LRU+TTL Cache & Stampede Coalescing
 */

export class BoundedTTLCache {
  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
    this.store = new Map();
    this.inflight = new Map();
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key, value, ttlMs) {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async getOrLoad(key, ttlMs, loader) {
    const hit = this.get(key);
    if (hit !== undefined) return { data: hit, cacheHit: true };

    const active = this.inflight.get(key);
    if (active) return { data: await active, cacheHit: true };

    const promise = loader()
      .then((val) => {
        this.set(key, val, ttlMs);
        return val;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    const data = await promise;
    return { data, cacheHit: false };
  }

  stats() {
    return { entries: this.store.size, maxEntries: this.maxEntries, inflight: this.inflight.size };
  }
}

export const backendCache = new BoundedTTLCache(1500);
