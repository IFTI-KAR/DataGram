import NodeCache from 'node-cache';

const defaultTtl = Math.max(60, Number(process.env.CACHE_TTL_SECONDS) || 300);

const cache = new NodeCache({
  stdTTL: defaultTtl,
  checkperiod: 60,
  useClones: false,
  maxKeys: 2000,
});

const inflight = new Map<string, Promise<unknown>>();

export async function cachedFetch<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>
): Promise<T> {
  const hit = cache.get<T>(key);
  if (hit !== undefined) {
    return hit;
  }

  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) {
    return pending;
  }

  const promise = loader()
    .then((value) => {
      cache.set(key, value, ttlSeconds);
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}

export function getCached<T>(key: string): T | undefined {
  return cache.get<T>(key);
}

export function setCached<T>(key: string, value: T, ttlSeconds = 300): void {
  cache.set(key, value, ttlSeconds);
}

export function clearCache(): void {
  cache.flushAll();
  inflight.clear();
}
