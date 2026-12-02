import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedStore } from '../../server/seed.ts';
import { buildPublicCatalog } from './agentAuth.ts';
import {
  PUBLIC_CATALOG_CACHE_KEY,
  PUBLIC_CATALOG_CACHE_TTL_MS,
  readCachedPublicCatalog,
  writeCachedPublicCatalog,
} from './publicCache.ts';

function createMemoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    removeItem(key: string) {
      data.delete(key);
    },
  };
}

test('writeCachedPublicCatalog and readCachedPublicCatalog round-trip cleanly and strip Sold or hidden items', () => {
  const storage = createMemoryStorage();
  const seed = createSeedStore();
  const catalog = buildPublicCatalog(seed);
  const now = 1_700_000_000_000;

  writeCachedPublicCatalog(catalog, { storage, now });
  const restored = readCachedPublicCatalog({ storage, now: now + 5_000 });

  assert.ok(restored);
  assert.equal(restored.listings.length, catalog.listings.length);
  assert.equal(restored.agents.length, catalog.agents.length);

  // Inject a tampered Sold listing directly into cache and ensure readCachedPublicCatalog strips it
  const tampered = JSON.parse(storage.getItem(PUBLIC_CATALOG_CACHE_KEY)!);
  tampered.listings.push({
    ...catalog.listings[0],
    id: 'list-sold-tampered',
    status: 'Sold',
  });
  storage.setItem(PUBLIC_CATALOG_CACHE_KEY, JSON.stringify(tampered));

  const cleaned = readCachedPublicCatalog({ storage, now: now + 10_000 });
  assert.ok(cleaned);
  assert.equal(cleaned.listings.some((l) => l.id === 'list-sold-tampered'), false);
});

test('readCachedPublicCatalog expires stale snapshots beyond TTL', () => {
  const storage = createMemoryStorage();
  const seed = createSeedStore();
  const catalog = buildPublicCatalog(seed);
  const now = 1_700_000_000_000;

  writeCachedPublicCatalog(catalog, { storage, now });
  const expired = readCachedPublicCatalog({
    storage,
    now: now + PUBLIC_CATALOG_CACHE_TTL_MS + 1_000,
  });

  assert.equal(expired, null);
  assert.equal(storage.getItem(PUBLIC_CATALOG_CACHE_KEY), null);
});
