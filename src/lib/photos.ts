import type { Listing } from './types.ts';

export const MAX_LISTING_PHOTOS = 20;

export function getListingPhotos(listing: Pick<Listing, 'imageUrl' | 'photos'>): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (raw?: string) => {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    result.push(trimmed);
  };

  if (Array.isArray(listing.photos) && listing.photos.length > 0) {
    // If imageUrl is explicitly set and present in photos, lead with it
    if (listing.imageUrl && listing.photos.includes(listing.imageUrl)) {
      pushUnique(listing.imageUrl);
    }
    for (const url of listing.photos) {
      pushUnique(url);
    }
    pushUnique(listing.imageUrl);
  } else {
    pushUnique(listing.imageUrl);
  }

  return result.slice(0, MAX_LISTING_PHOTOS);
}

export function normalizeListingPhotos(
  imageUrl: string | undefined,
  photos: string[] | undefined,
  fallbackUrl: string,
): { imageUrl: string; photos: string[] } {
  const combined = getListingPhotos({
    imageUrl: imageUrl ?? '',
    photos,
  });

  if (combined.length === 0) {
    return {
      imageUrl: fallbackUrl,
      photos: [fallbackUrl],
    };
  }

  return {
    imageUrl: combined[0],
    photos: combined,
  };
}

export function addListingPhotos(existing: string[], incoming: string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const url of [...existing, ...incoming]) {
    const trimmed = url.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_LISTING_PHOTOS) break;
  }

  return result;
}

export function setCoverListingPhoto(photos: string[], targetUrl: string): string[] {
  const normalized = photos.filter((u) => u.trim().length > 0);
  if (!normalized.includes(targetUrl)) return normalized;
  return [targetUrl, ...normalized.filter((u) => u !== targetUrl)];
}

export function removeListingPhoto(photos: string[], targetUrl: string): string[] {
  return photos.filter((u) => u !== targetUrl);
}
