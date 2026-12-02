import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedStore } from '../../server/seed.ts';
import { toPublicListings } from './agentAuth.ts';
import {
  isSafeImageUrl,
  mergeColdStartStoreWithFirestore,
  mergeLiveServerWithCloud,
  mergePublicCatalogs,
  parseFirestoreRestAgentContact,
  parseFirestoreRestListing,
} from './cloudPersistence.ts';
import type { Listing } from './types.ts';

function makeManualListing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: 'list-manual-999',
    referenceCode: 'MSP-450',
    title: '3-Bedroom Manual Agent Listing – Vanderbijlpark',
    address: '42 Rossini Boulevard',
    suburb: 'Vanderbijlpark',
    province: 'Gauteng',
    propertyType: 'Residential',
    askingPrice: 1250000,
    status: 'Available',
    agentId: 'agent-08',
    daysOnMarket: 1,
    inquiries: 0,
    viewings: 0,
    imageUrl: 'photo-doc://photo-manual-1',
    photos: ['photo-doc://photo-manual-1', 'photo-doc://photo-manual-2'],
    description: 'Manually added by property advisor.',
    createdAt: '2026-11-22',
    periodId: '2026-Q4',
    ...overrides,
  };
}

test('isSafeImageUrl permits photo-doc, uploads, assets, and https URLs and blocks javascript/data schemes', () => {
  assert.equal(isSafeImageUrl('photo-doc://photo-123-abc'), true);
  assert.equal(isSafeImageUrl('/uploads/house-1.jpg'), true);
  assert.equal(isSafeImageUrl('/assets/listings/house.jpg'), true);
  assert.equal(isSafeImageUrl('https://example.com/photo.jpg'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:text/html,<script>alert(1)</script>'), false);
});

test('parseFirestoreRestListing and parseFirestoreRestAgentContact parse REST documents accurately', () => {
  const listing = parseFirestoreRestListing({
    fields: {
      id: { stringValue: 'list-cloud-1' },
      referenceCode: { stringValue: 'MSP-460' },
      title: { stringValue: '4-Bed Family Home – Vereeniging' },
      address: { stringValue: '19 Palm Ave' },
      suburb: { stringValue: 'Three Rivers' },
      province: { stringValue: 'Gauteng' },
      propertyType: { stringValue: 'Residential' },
      askingPrice: { integerValue: '1490000' },
      status: { stringValue: 'Available' },
      agentId: { stringValue: 'agent-02' },
      daysOnMarket: { integerValue: '3' },
      inquiries: { integerValue: '4' },
      viewings: { integerValue: '2' },
      imageUrl: { stringValue: 'photo-doc://photo-abc' },
      photos: {
        arrayValue: {
          values: [
            { stringValue: 'photo-doc://photo-abc' },
            { stringValue: 'photo-doc://photo-def' },
          ],
        },
      },
      listedDate: { stringValue: '2026-11-22' },
      periodId: { stringValue: '2026-Q4' },
    },
  });

  assert.ok(listing);
  assert.equal(listing.id, 'list-cloud-1');
  assert.equal(listing.referenceCode, 'MSP-460');
  assert.equal(listing.askingPrice, 1490000);
  assert.deepEqual(listing.photos, ['photo-doc://photo-abc', 'photo-doc://photo-def']);

  const agent = parseFirestoreRestAgentContact({
    fields: {
      id: { stringValue: 'agent-99' },
      name: { stringValue: 'Thabo Mokoena' },
      role: { stringValue: 'Property Advisor' },
      phone: { stringValue: '082 555 1234' },
      email: { stringValue: 'thabo@moshoeshoe.co.za' },
      active: { booleanValue: true },
    },
  });
  assert.ok(agent);
  assert.equal(agent.id, 'agent-99');
  assert.equal(agent.name, 'Thabo Mokoena');
});

test('mergeColdStartStoreWithFirestore preserves manually added cloud listings and does not revert to seed data', () => {
  const seed = createSeedStore();
  const manual = makeManualListing();
  const cloudListings = [manual, ...seed.listings.slice(0, 17)];

  const { store, changed } = mergeColdStartStoreWithFirestore(
    seed,
    {
      initialized: true,
      listings: cloudListings,
      agentContacts: [],
    },
    { isFreshSeed: true },
  );

  assert.equal(changed, true);
  assert.equal(store.listings.length, 18);
  assert.equal(store.listings[0].id, manual.id);
  // Seed item #18 that was deleted in cloud stays deleted instead of being resurrected
  assert.equal(
    store.listings.some((l) => l.id === seed.listings[17].id),
    false,
  );
  // Existing server agent passwords & roles are never stripped
  assert.equal(store.agents.length, seed.agents.length);
  assert.equal(store.agents[0].portalRole, 'admin');
});

test('mergeLiveServerWithCloud keeps both local manual listings and cloud listings and upgrades ephemeral photos', () => {
  const seed = createSeedStore();
  const localManual = makeManualListing({
    id: 'list-local-only',
    referenceCode: 'MSP-451',
    imageUrl: '/uploads/house-temp.jpg',
    photos: ['/uploads/house-temp.jpg'],
  });
  const sharedListingLocal = makeManualListing({
    id: 'list-shared-1',
    referenceCode: 'MSP-452',
    imageUrl: '/uploads/house-old.jpg',
    photos: ['/uploads/house-old.jpg'],
  });
  const sharedListingCloud = makeManualListing({
    id: 'list-shared-1',
    referenceCode: 'MSP-452',
    imageUrl: 'photo-doc://photo-permanent-1',
    photos: ['photo-doc://photo-permanent-1'],
  });
  const cloudOnlyListing = makeManualListing({
    id: 'list-cloud-only',
    referenceCode: 'MSP-453',
  });

  const serverStore = {
    ...seed,
    listings: [localManual, sharedListingLocal, ...seed.listings],
  };

  const { store, changed } = mergeLiveServerWithCloud(
    serverStore,
    {
      listings: [sharedListingCloud, cloudOnlyListing],
    },
    { isAdmin: false, actorAgentId: 'agent-08' },
  );

  assert.equal(changed, true);
  assert.ok(store.listings.some((l) => l.id === 'list-local-only'));
  assert.ok(store.listings.some((l) => l.id === 'list-cloud-only'));
  const upgraded = store.listings.find((l) => l.id === 'list-shared-1');
  assert.equal(upgraded?.imageUrl, 'photo-doc://photo-permanent-1');
});

test('mergePublicCatalogs shows manual listings from both server and Firestore without losing either', () => {
  const seed = createSeedStore();
  const cloudManual = makeManualListing({
    id: 'list-cloud-77',
    referenceCode: 'MSP-477',
  });
  const serverManual = makeManualListing({
    id: 'list-server-78',
    referenceCode: 'MSP-478',
  });

  const merged = mergePublicCatalogs(
    {
      listings: toPublicListings([serverManual, seed.listings[0]]),
      agents: [],
    },
    {
      listings: toPublicListings([cloudManual, seed.listings[0]]),
      agents: [],
    },
  );

  assert.equal(merged.listings.length, 3);
  assert.equal(merged.listings[0].referenceCode, 'MSP-478');
  assert.equal(merged.listings[1].referenceCode, 'MSP-477');
});

test('mergeLiveServerWithCloud enforces ownership on deletedListingIds for Property Advisors', () => {
  const seed = createSeedStore();
  const otherAgentListing = seed.listings.find((l) => l.agentId !== 'agent-08')!;
  const ownListing = makeManualListing({ id: 'list-own-8', agentId: 'agent-08' });
  const serverStore = {
    ...seed,
    listings: [ownListing, ...seed.listings],
  };

  const { store } = mergeLiveServerWithCloud(
    serverStore,
    {
      deletedListingIds: [otherAgentListing.id, ownListing.id],
    },
    { isAdmin: false, actorAgentId: 'agent-08' },
  );

  // Advisor's own listing can be removed, but another agent's listing is protected
  assert.equal(store.listings.some((l) => l.id === ownListing.id), false);
  assert.equal(store.listings.some((l) => l.id === otherAgentListing.id), true);
});

test('mergePublicCatalogs hides listings marked Sold in either cloud or server catalog', () => {
  const seed = createSeedStore();
  const soldId = seed.listings[0].id;
  const activeListing = seed.listings[1];

  const merged = mergePublicCatalogs(
    {
      listings: toPublicListings([seed.listings[0], activeListing]),
      agents: [],
      hiddenListingIds: [],
    },
    {
      listings: toPublicListings([activeListing]),
      agents: [],
      hiddenListingIds: [soldId],
    },
  );

  assert.equal(merged.listings.some((l) => l.id === soldId), false);
  assert.equal(merged.listings.some((l) => l.id === activeListing.id), true);
});
