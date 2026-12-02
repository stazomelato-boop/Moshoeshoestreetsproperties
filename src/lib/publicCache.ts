import { toPublicListings } from './agentAuth.ts';
import type { PublicAgentContact, PublicCatalog, PublicListing } from './types.ts';

export const PUBLIC_CATALOG_CACHE_KEY = 'msp_public_catalog_cache_v2';
export const PUBLIC_CATALOG_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

interface CachedCatalogEnvelope {
  savedAt: number;
  listings: PublicListing[];
  agents: PublicAgentContact[];
  hiddenListingIds?: string[];
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isValidPublicListing(item: unknown): item is PublicListing {
  if (!item || typeof item !== 'object') return false;
  const rec = item as Record<string, unknown>;
  return (
    typeof rec.id === 'string' &&
    rec.id.length > 0 &&
    typeof rec.referenceCode === 'string' &&
    typeof rec.title === 'string' &&
    typeof rec.suburb === 'string' &&
    typeof rec.askingPrice === 'number' &&
    Number.isFinite(rec.askingPrice) &&
    typeof rec.status === 'string' &&
    typeof rec.agentId === 'string' &&
    typeof rec.imageUrl === 'string'
  );
}

function isValidPublicAgent(item: unknown): item is PublicAgentContact {
  if (!item || typeof item !== 'object') return false;
  const rec = item as Record<string, unknown>;
  return (
    typeof rec.id === 'string' &&
    rec.id.length > 0 &&
    typeof rec.name === 'string' &&
    typeof rec.role === 'string' &&
    typeof rec.phone === 'string' &&
    typeof rec.email === 'string' &&
    typeof rec.active === 'boolean'
  );
}

/**
 * Reads a validated, non-expired public catalog snapshot from browser storage
 * for instant first paint (stale-while-revalidate). Always strips any non-public
 * statuses (including Sold, Withdrawn, Off-Market, Mandate Cancelled/Withdrawn).
 */
export function readCachedPublicCatalog(
  options?: { storage?: StorageLike | null; now?: number },
): PublicCatalog | null {
  const store = resolveStorage(options?.storage);
  if (!store) return null;

  try {
    const raw = store.getItem(PUBLIC_CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedCatalogEnvelope>;
    const now = options?.now ?? Date.now();
    if (
      typeof parsed.savedAt !== 'number' ||
      !Number.isFinite(parsed.savedAt) ||
      now - parsed.savedAt > PUBLIC_CATALOG_CACHE_TTL_MS ||
      now - parsed.savedAt < -60_000
    ) {
      store.removeItem(PUBLIC_CATALOG_CACHE_KEY);
      return null;
    }

    const rawListings = Array.isArray(parsed.listings)
      ? parsed.listings.filter(isValidPublicListing)
      : [];
    const agents = Array.isArray(parsed.agents)
      ? parsed.agents.filter(isValidPublicAgent)
      : [];

    if (rawListings.length === 0 && agents.length === 0) {
      return null;
    }

    const hiddenListingIds = Array.isArray(parsed.hiddenListingIds)
      ? parsed.hiddenListingIds.filter((id): id is string => typeof id === 'string')
      : [];
    const hiddenSet = new Set(hiddenListingIds);

    return {
      listings: toPublicListings(rawListings.filter((l) => !hiddenSet.has(l.id))),
      agents,
      hiddenListingIds,
    };
  } catch {
    return null;
  }
}

/**
 * Saves a compact public catalog snapshot to browser storage for near-instant repeat loads.
 * Strips large inline data: URLs to avoid blowing past localStorage quotas.
 */
export function writeCachedPublicCatalog(
  catalog: PublicCatalog,
  options?: { storage?: StorageLike | null; now?: number },
): void {
  const store = resolveStorage(options?.storage);
  if (!store) return;

  try {
    const cleanListings = toPublicListings(catalog.listings).map((listing) => ({
      ...listing,
      imageUrl: listing.imageUrl.startsWith('data:') ? '' : listing.imageUrl,
      photos: listing.photos?.filter((u) => !u.startsWith('data:')).slice(0, 6),
    }));

    const payload: CachedCatalogEnvelope = {
      savedAt: options?.now ?? Date.now(),
      listings: cleanListings,
      agents: catalog.agents,
      hiddenListingIds: catalog.hiddenListingIds ?? [],
    };
    store.setItem(PUBLIC_CATALOG_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}
