import type {
  Listing,
  PropertyStatus,
  PropertyType,
  PublicAgentContact,
  PublicListing,
} from './types.ts';

export type SearchableListing = PublicListing | Listing;

export type PublicSearchCategory = 'buy' | 'rent' | 'developments' | 'agents';
export type PublicStatusFilter =
  | 'ALL'
  | 'Available'
  | 'Under Offer'
  | 'Sold (Pending)';
export type PublicSortMode = 'featured' | 'price_asc' | 'price_desc';

export interface PublicExtraFeatures {
  garage: boolean;
  petFriendly: boolean;
  solar: boolean;
  waterBackup: boolean;
  security: boolean;
}

export interface PublicSearchCriteria {
  category: PublicSearchCategory;
  query: string;
  propertyType: 'ALL' | PropertyType;
  minPrice: string;
  maxPrice: string;
  minBedrooms: string;
  minBathrooms: string;
  status: PublicStatusFilter;
  province: string;
  features: PublicExtraFeatures;
}

export const DEFAULT_EXTRA_FEATURES: PublicExtraFeatures = {
  garage: false,
  petFriendly: false,
  solar: false,
  waterBackup: false,
  security: false,
};

export const DEFAULT_SEARCH_CRITERIA: PublicSearchCriteria = {
  category: 'buy',
  query: '',
  propertyType: 'ALL',
  minPrice: 'ALL',
  maxPrice: 'ALL',
  minBedrooms: 'ALL',
  minBathrooms: 'ALL',
  status: 'ALL',
  province: 'ALL',
  features: { ...DEFAULT_EXTRA_FEATURES },
};

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
};

function parseRoomNumberFromText(text: string, nounPattern: string): number {
  if (!text) return 0;
  const digitRegex = new RegExp(`(\\d+)\\s*[- ]?\\s*(?:${nounPattern})`, 'i');
  const digitMatch = digitRegex.exec(text);
  if (digitMatch) {
    const val = Number(digitMatch[1]);
    if (Number.isFinite(val) && val > 0 && val <= 20) return val;
  }

  const wordRegex = new RegExp(
    `\\b(one|two|three|four|five|six|seven|eight)\\b\\s*[- ]?\\s*(?:${nounPattern})`,
    'i',
  );
  const wordMatch = wordRegex.exec(text);
  if (wordMatch) {
    const mapped = WORD_NUMBERS[wordMatch[1].toLowerCase()];
    if (mapped) return mapped;
  }

  // Fallback for singular mention like "bathroom" or "en-suite" without an explicit digit
  const singleRegex = new RegExp(`\\b(?:${nounPattern})\\b`, 'i');
  if (singleRegex.test(text)) {
    return 1;
  }

  return 0;
}

/**
 * Extracts total bedrooms from structured propertyProfile.rooms first,
 * falling back to natural-language parsing of title and description.
 */
export function extractBedroomCount(listing: SearchableListing): number {
  const rooms = listing.propertyProfile?.rooms;
  if (rooms && rooms.length > 0) {
    let total = 0;
    for (const room of rooms) {
      if (/bed/i.test(room.roomType)) {
        total += Math.max(1, Number(room.count) || 1);
      }
    }
    if (total > 0) return total;
  }

  const combined = `${listing.title} ${listing.description ?? ''}`;
  const fromTitle = parseRoomNumberFromText(listing.title, 'bedrooms?|beds?');
  if (fromTitle > 0) return fromTitle;
  return parseRoomNumberFromText(combined, 'bedrooms?|beds?');
}

/**
 * Extracts total bathrooms from structured propertyProfile.rooms first,
 * falling back to natural-language parsing of title and description.
 */
export function extractBathroomCount(listing: SearchableListing): number {
  const rooms = listing.propertyProfile?.rooms;
  if (rooms && rooms.length > 0) {
    let total = 0;
    for (const room of rooms) {
      if (/bath|en-?suite/i.test(room.roomType)) {
        total += Math.max(1, Number(room.count) || 1);
      }
    }
    if (total > 0) return total;
  }

  const combined = `${listing.title} ${listing.description ?? ''}`;
  const explicitDigit = /(\d+)\s*[- ]?\s*(?:bathrooms?|baths?)/i.exec(combined);
  if (explicitDigit) {
    const val = Number(explicitDigit[1]);
    if (Number.isFinite(val) && val > 0 && val <= 20) return val;
  }
  const hasEnSuiteAndBath =
    /en-?suite/i.test(combined) &&
    /(?:family|guest|separate|second|2nd|\b)\s*bathroom/i.test(combined);
  if (hasEnSuiteAndBath) return 2;

  return parseRoomNumberFromText(combined, 'bathrooms?|baths?');
}

export function listingHasPublicFeature(
  listing: SearchableListing,
  feature: keyof PublicExtraFeatures,
): boolean {
  const profile = listing.propertyProfile;
  const text = `${listing.title} ${listing.description ?? ''}`.toLowerCase();

  switch (feature) {
    case 'garage': {
      const hasExternalGarage = (profile?.externalFeatures ?? []).some((f) =>
        /garage|carport|parking/i.test(`${f.featureType} ${f.options.join(' ')}`),
      );
      return hasExternalGarage || /\b(garage|garages|carport|parking)\b/i.test(text);
    }
    case 'petFriendly': {
      return profile?.petsAllowed === 'Yes' || /\bpet[- ]?friendly\b/i.test(text);
    }
    case 'solar': {
      return Boolean(
        profile?.solarPanels ||
          profile?.solarGeyser ||
          profile?.backupBatteryInverter ||
          profile?.generator === 'Yes' ||
          /\b(solar|inverter|generator)\b/i.test(text),
      );
    }
    case 'waterBackup': {
      return Boolean(
        profile?.borehole ||
          profile?.waterTanks ||
          (profile?.backupWaterSupply && profile.backupWaterSupply !== 'None') ||
          /\b(borehole|water tank|jojo)\b/i.test(text),
      );
    }
    case 'security': {
      const hasSecurityFeature = (profile?.generalFeatures ?? []).some((f) =>
        /security|alarm|cctv|electric fence|walled|gate/i.test(
          `${f.featureType} ${f.options.join(' ')}`,
        ),
      );
      return (
        hasSecurityFeature ||
        /\b(surveillance|cameras?|walled|gated|burglar|security|alarm)\b/i.test(text)
      );
    }
  }
}

export function extractSuburbCounts(
  listings: SearchableListing[],
): Array<{ suburb: string; province: string; count: number }> {
  const map = new Map<string, { suburb: string; province: string; count: number }>();
  for (const listing of listings) {
    const cleanSuburb = listing.suburb.trim();
    if (!cleanSuburb) continue;
    const key = cleanSuburb.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, {
        suburb: cleanSuburb,
        province: listing.province || 'Gauteng',
        count: 1,
      });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.count - a.count || a.suburb.localeCompare(b.suburb),
  );
}

export function extractProvinces(listings: SearchableListing[]): string[] {
  const set = new Set<string>();
  for (const listing of listings) {
    if (listing.province) set.add(listing.province);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function countActiveSearchFilters(criteria: PublicSearchCriteria): number {
  let count = 0;
  if (criteria.query.trim()) count += 1;
  if (criteria.propertyType !== 'ALL') count += 1;
  if (criteria.minPrice !== 'ALL') count += 1;
  if (criteria.maxPrice !== 'ALL') count += 1;
  if (criteria.minBedrooms !== 'ALL') count += 1;
  if (criteria.minBathrooms !== 'ALL') count += 1;
  if (criteria.status !== 'ALL') count += 1;
  if (criteria.province !== 'ALL') count += 1;
  for (const enabled of Object.values(criteria.features)) {
    if (enabled) count += 1;
  }
  return count;
}

export function filterPublicListings<T extends SearchableListing>(
  listings: T[],
  agentMap: Map<string, PublicAgentContact>,
  criteria: PublicSearchCriteria,
  sortMode: PublicSortMode,
): T[] {
  const q = criteria.query.trim().toLowerCase();
  const minPrice = criteria.minPrice === 'ALL' ? 0 : Number(criteria.minPrice);
  const maxPrice = criteria.maxPrice === 'ALL' ? Infinity : Number(criteria.maxPrice);
  const minBeds = criteria.minBedrooms === 'ALL' ? 0 : Number(criteria.minBedrooms);
  const minBaths = criteria.minBathrooms === 'ALL' ? 0 : Number(criteria.minBathrooms);

  const filtered = listings.filter((listing) => {
    const mandateType = listing.propertyProfile?.mandateType ?? 'Sale';

    if (criteria.category === 'rent') {
      if (mandateType !== 'Rental') return false;
    } else if (criteria.category === 'buy') {
      if (mandateType === 'Rental') return false;
    } else if (criteria.category === 'developments') {
      const isDev =
        listing.propertyType === 'Vacant Land' ||
        listing.propertyType === 'Estate' ||
        Boolean(listing.propertyProfile?.development) ||
        /\b(development|stand|vacant land|estate|hectare)\b/i.test(
          `${listing.title} ${listing.description ?? ''}`,
        );
      if (!isDev) return false;
    }

    if (
      criteria.status !== 'ALL' &&
      (listing.status as PropertyStatus) !== criteria.status
    ) {
      return false;
    }

    if (
      criteria.propertyType !== 'ALL' &&
      listing.propertyType !== criteria.propertyType
    ) {
      return false;
    }

    if (criteria.province !== 'ALL' && listing.province !== criteria.province) {
      return false;
    }

    if (Number.isFinite(minPrice) && minPrice > 0 && listing.askingPrice < minPrice) {
      return false;
    }
    if (Number.isFinite(maxPrice) && listing.askingPrice > maxPrice) {
      return false;
    }

    if (minBeds > 0 && extractBedroomCount(listing) < minBeds) {
      return false;
    }
    if (minBaths > 0 && extractBathroomCount(listing) < minBaths) {
      return false;
    }

    for (const [featureKey, enabled] of Object.entries(criteria.features) as Array<
      [keyof PublicExtraFeatures, boolean]
    >) {
      if (enabled && !listingHasPublicFeature(listing, featureKey)) {
        return false;
      }
    }

    if (!q) return true;

    const agentName = agentMap.get(listing.agentId)?.name.toLowerCase() ?? '';
    return (
      listing.title.toLowerCase().includes(q) ||
      listing.suburb.toLowerCase().includes(q) ||
      listing.address.toLowerCase().includes(q) ||
      (listing.province ?? '').toLowerCase().includes(q) ||
      listing.referenceCode.toLowerCase().includes(q) ||
      (listing.description ?? '').toLowerCase().includes(q) ||
      agentName.includes(q)
    );
  });

  if (sortMode === 'price_asc') {
    return [...filtered].sort((a, b) => a.askingPrice - b.askingPrice);
  }
  if (sortMode === 'price_desc') {
    return [...filtered].sort((a, b) => b.askingPrice - a.askingPrice);
  }
  return filtered;
}

export interface PublicAgentDirectoryEntry {
  agent: PublicAgentContact;
  listingCount: number;
  suburbs: string[];
}

export function buildPublicAgentDirectory(
  agents: PublicAgentContact[],
  listings: SearchableListing[],
  query: string,
): PublicAgentDirectoryEntry[] {
  const q = query.trim().toLowerCase();
  const listingsByAgent = new Map<string, SearchableListing[]>();
  for (const listing of listings) {
    const arr = listingsByAgent.get(listing.agentId) ?? [];
    arr.push(listing);
    listingsByAgent.set(listing.agentId, arr);
  }

  return agents
    .filter((a) => a.active)
    .map((agent) => {
      const agentListings = listingsByAgent.get(agent.id) ?? [];
      const suburbs = Array.from(
        new Set(agentListings.map((l) => l.suburb.trim()).filter(Boolean)),
      ).slice(0, 3);
      return {
        agent,
        listingCount: agentListings.length,
        suburbs,
      };
    })
    .filter((entry) => {
      if (!q) return true;
      return (
        entry.agent.name.toLowerCase().includes(q) ||
        entry.agent.role.toLowerCase().includes(q) ||
        entry.suburbs.some((s) => s.toLowerCase().includes(q))
      );
    })
    .sort(
      (a, b) =>
        b.listingCount - a.listingCount ||
        a.agent.name.localeCompare(b.agent.name),
    );
}
