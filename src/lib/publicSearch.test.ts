import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedStore } from '../../server/seed.ts';
import { buildPublicCatalog } from './agentAuth.ts';
import {
  buildPublicAgentDirectory,
  countActiveSearchFilters,
  DEFAULT_SEARCH_CRITERIA,
  extractBathroomCount,
  extractBedroomCount,
  extractSuburbCounts,
  filterPublicListings,
  listingHasPublicFeature,
} from './publicSearch.ts';
import type { PublicAgentContact } from './types.ts';

test('extractBedroomCount and extractBathroomCount parse structured rooms and natural text accurately', () => {
  const seed = createSeedStore();
  const catalog = buildPublicCatalog(seed);

  // MSP-419: 4 bedrooms, 2 bathrooms in description
  const msp419 = catalog.listings.find((l) => l.referenceCode === 'MSP-419')!;
  assert.equal(extractBedroomCount(msp419), 4);
  assert.equal(extractBathroomCount(msp419), 2);

  // MSP-412: "One bedroom ... bathroom"
  const msp412 = catalog.listings.find((l) => l.referenceCode === 'MSP-412')!;
  assert.equal(extractBedroomCount(msp412), 1);
  assert.equal(extractBathroomCount(msp412), 1);

  // MSP-420: Vacant stand (0 bedrooms, 0 bathrooms)
  const msp420 = catalog.listings.find((l) => l.referenceCode === 'MSP-420')!;
  assert.equal(extractBedroomCount(msp420), 0);
  assert.equal(extractBathroomCount(msp420), 0);

  // Structured propertyProfile.rooms takes priority
  const structured = {
    ...msp420,
    propertyProfile: {
      rooms: [
        { id: 'r1', roomType: 'Bedroom', count: 3, options: [] },
        { id: 'r2', roomType: 'Bathroom', count: 2, options: [] },
      ],
    },
  };
  assert.equal(extractBedroomCount(structured), 3);
  assert.equal(extractBathroomCount(structured), 2);
});

test('filterPublicListings filters by category, price range, bedrooms, bathrooms, and extra features', () => {
  const seed = createSeedStore();
  const catalog = buildPublicCatalog(seed);
  const agentMap = new Map<string, PublicAgentContact>(
    catalog.agents.map((a) => [a.id, a]),
  );

  // Buy category excludes rental listings
  const rentalListing = {
    ...catalog.listings[0],
    id: 'list-rent-1',
    referenceCode: 'MSP-999',
    propertyProfile: { mandateType: 'Rental' as const },
  };
  const withRental = [rentalListing, ...catalog.listings];

  const buyResults = filterPublicListings(
    withRental,
    agentMap,
    { ...DEFAULT_SEARCH_CRITERIA, category: 'buy' },
    'featured',
  );
  assert.equal(buyResults.some((l) => l.id === 'list-rent-1'), false);

  const rentResults = filterPublicListings(
    withRental,
    agentMap,
    { ...DEFAULT_SEARCH_CRITERIA, category: 'rent' },
    'featured',
  );
  assert.equal(rentResults.length, 1);
  assert.equal(rentResults[0].id, 'list-rent-1');

  // Developments returns vacant stands / estates
  const devResults = filterPublicListings(
    catalog.listings,
    agentMap,
    { ...DEFAULT_SEARCH_CRITERIA, category: 'developments' },
    'featured',
  );
  assert.ok(devResults.length >= 3);
  assert.equal(
    devResults.some((l) => l.referenceCode === 'MSP-420'),
    true,
  );

  // Min + Max price + Bedrooms + Garage
  const narrow = filterPublicListings(
    catalog.listings,
    agentMap,
    {
      ...DEFAULT_SEARCH_CRITERIA,
      minPrice: '450000',
      maxPrice: '900000',
      minBedrooms: '3',
      features: {
        ...DEFAULT_SEARCH_CRITERIA.features,
        garage: true,
      },
    },
    'price_asc',
  );
  assert.ok(narrow.length >= 2);
  for (const item of narrow) {
    assert.ok(item.askingPrice >= 450000 && item.askingPrice <= 900000);
    assert.ok(extractBedroomCount(item) >= 3);
    assert.equal(listingHasPublicFeature(item, 'garage'), true);
  }
  for (let i = 1; i < narrow.length; i += 1) {
    assert.ok(narrow[i].askingPrice >= narrow[i - 1].askingPrice);
  }

  assert.equal(
    countActiveSearchFilters({
      ...DEFAULT_SEARCH_CRITERIA,
      minPrice: '450000',
      minBedrooms: '3',
      features: { ...DEFAULT_SEARCH_CRITERIA.features, garage: true },
    }),
    3,
  );
});

test('extractSuburbCounts and buildPublicAgentDirectory return sorted counts and searchable agents', () => {
  const seed = createSeedStore();
  const catalog = buildPublicCatalog(seed);

  const suburbs = extractSuburbCounts(catalog.listings);
  assert.ok(suburbs.length >= 5);
  assert.ok(suburbs[0].count >= suburbs[1].count);

  const agents = buildPublicAgentDirectory(catalog.agents, catalog.listings, 'vangile');
  assert.equal(agents.length, 1);
  assert.equal(agents[0].agent.name, 'Vangile Twala');
});
