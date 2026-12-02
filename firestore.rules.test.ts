import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createSeedStore } from './server/seed.ts';
import {
  AGENCY_ID,
  MAX_PHOTO_DATA_URL_LENGTH,
  PUBLIC_VISIBILITY,
  buildAgentDoc,
  buildListingAttachmentDoc,
  buildListingDoc,
  buildListingMandateDoc,
  buildListingPhotoDoc,
  computeNextListingReferenceCode,
  parsePhotoDocId,
  validateAgentDocShape,
  validateListingAttachmentDocShape,
  validateListingDocShape,
  validateListingMandateDocShape,
  validateListingPhotoDocShape,
} from './src/lib/firestoreRulesHelpers.ts';

const RULES_TEXT = fs.readFileSync(
  path.resolve(process.cwd(), 'firestore.rules'),
  'utf-8',
);

const MOCK_TS = { _seconds: 1763620000, _nanoseconds: 0 };
const UID = 'user_verified_01';

test('firestore.rules enforces default deny safety net, email_verified, PII isolation, and private brokerage read lock', () => {
  assert.match(RULES_TEXT, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(RULES_TEXT, /request\.auth\.token\.email_verified == true/);
  assert.match(RULES_TEXT, /match \/private\/\{docId\}/);
  assert.match(RULES_TEXT, /incoming\(\)\.createdAt == request\.time/);
  assert.match(RULES_TEXT, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(RULES_TEXT, /existing\(\)\.payoutStatus != 'Paid'/);
  // Private collections must require isVerifiedUser() on list
  assert.match(RULES_TEXT, /match \/agents\/\{agentId\}[\s\S]*?allow list: if isVerifiedUser\(\) && isAgencyDoc\(existing\(\)\);/);
  assert.match(RULES_TEXT, /match \/sales\/\{saleId\}[\s\S]*?allow list: if isVerifiedUser\(\) && isAgencyDoc\(existing\(\)\);/);
  assert.match(RULES_TEXT, /match \/client_inquiries\/\{inquiryId\}[\s\S]*?allow list: if isVerifiedUser\(\) && isAgencyDoc\(existing\(\)\);/);
  // Public agent_contacts collection exists for client-facing house contact cards
  assert.match(RULES_TEXT, /match \/agent_contacts\/\{agentId\}[\s\S]*?allow list: if isAgencyDoc\(existing\(\)\);/);
});

test('all 27 seeded agents and 18 seeded listings conform 100% to Firestore blueprint & security rules', () => {
  const seed = createSeedStore();
  assert.equal(seed.agents.length, 27);
  assert.equal(seed.listings.length, 18);

  for (const agent of seed.agents) {
    const doc = buildAgentDoc(agent, UID, { createdAt: MOCK_TS, updatedAt: MOCK_TS });
    const res = validateAgentDocShape(doc, UID);
    assert.equal(res.ok, true, `Seed agent ${agent.id} failed validation: ${res.reason}`);
  }

  for (const listing of seed.listings) {
    const doc = buildListingDoc(listing, UID, { createdAt: MOCK_TS, updatedAt: MOCK_TS });
    const res = validateListingDocShape(doc, UID);
    assert.equal(res.ok, true, `Seed listing ${listing.id} failed validation: ${res.reason}`);
  }
});

test('Dirty Dozen #1/#2: rejects mass assignment / unexpected fields and forged updatedByUid', () => {
  const seed = createSeedStore();
  const validListing = buildListingDoc(seed.listings[0], UID, {
    createdAt: MOCK_TS,
    updatedAt: MOCK_TS,
  });

  const massAssigned = { ...validListing, role: 'admin' };
  assert.equal(validateListingDocShape(massAssigned, UID).ok, false);

  const forgedUid = { ...validListing, updatedByUid: 'victim_uid' };
  assert.equal(validateListingDocShape(forgedUid, UID).ok, false);
});

test('Dirty Dozen #3/#4: rejects negative asking price, invalid status, and invalid commission ranges', () => {
  const seed = createSeedStore();
  const listingDoc = buildListingDoc(seed.listings[0], UID, {
    createdAt: MOCK_TS,
    updatedAt: MOCK_TS,
  });

  assert.equal(validateListingDocShape({ ...listingDoc, askingPrice: -500000 }, UID).ok, false);
  assert.equal(validateListingDocShape({ ...listingDoc, status: 'Hacked' }, UID).ok, false);
  assert.equal(validateListingDocShape({ ...listingDoc, agencyId: 'other-agency' }, UID).ok, false);
  assert.equal(validateListingDocShape({ ...listingDoc, visibility: 'private' }, UID).ok, false);

  const agentDoc = buildAgentDoc(seed.agents[0], UID, {
    createdAt: MOCK_TS,
    updatedAt: MOCK_TS,
  });
  assert.equal(validateAgentDocShape({ ...agentDoc, commissionRatePct: 85 }, UID).ok, false);
  assert.equal(validateAgentDocShape({ ...agentDoc, agencySplitPct: -10 }, UID).ok, false);
});

test('Dirty Dozen #5: rejects oversized photo payloads and invalid MIME types', () => {
  const validPhoto = buildListingPhotoDoc(
    'photo-1763620000-abc123',
    'image/jpeg',
    'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
    UID,
    MOCK_TS,
  );
  assert.equal(validateListingPhotoDocShape(validPhoto, UID).ok, true);
  assert.equal(validPhoto.agencyId, AGENCY_ID);
  assert.equal(validPhoto.visibility, PUBLIC_VISIBILITY);

  const oversized = {
    ...validPhoto,
    dataUrl: `data:image/jpeg;base64,${'A'.repeat(MAX_PHOTO_DATA_URL_LENGTH + 10)}`,
  };
  assert.equal(validateListingPhotoDocShape(oversized, UID).ok, false);

  const badMime = { ...validPhoto, mimeType: 'image/svg+xml' };
  assert.equal(validateListingPhotoDocShape(badMime, UID).ok, false);
});

test('photo-doc:// parser and next MSP reference code generator handle edge cases cleanly', () => {
  assert.equal(parsePhotoDocId('photo-doc://photo-123-abc'), 'photo-123-abc');
  assert.equal(parsePhotoDocId('photo-doc://../evil'), null);
  assert.equal(parsePhotoDocId('/assets/listings/house.jpg'), null);

  assert.equal(
    computeNextListingReferenceCode([
      { referenceCode: 'MSP-401' },
      { referenceCode: 'MSP-418' },
    ]),
    'MSP-419',
  );
});

test('listing photos limit allows up to 20 photos and rejects 21 in Firestore rules & validator', () => {
  assert.match(RULES_TEXT, /data\.photos\.size\(\) <= 20/);

  const seed = createSeedStore();
  const twentyPhotos = Array.from({ length: 20 }, (_, i) => `/uploads/house-${i + 1}.jpg`);
  const docWith20 = buildListingDoc(
    { ...seed.listings[0], imageUrl: twentyPhotos[0], photos: twentyPhotos },
    UID,
    { createdAt: MOCK_TS, updatedAt: MOCK_TS },
  );
  assert.equal((docWith20.photos as string[]).length, 20);
  assert.equal(validateListingDocShape(docWith20, UID).ok, true);

  const docWith21 = {
    ...docWith20,
    photos: [...twentyPhotos, '/uploads/house-21.jpg'],
  };
  assert.equal(validateListingDocShape(docWith21, UID).ok, false);
});

test('listing_attachments rules require verified staff auth and reject disallowed/oversized files', () => {
  assert.match(
    RULES_TEXT,
    /match \/listing_attachments\/\{attachmentId\}[\s\S]*?allow list: if isVerifiedUser\(\) && isAgencyDoc\(existing\(\)\);/,
  );

  const validPdf = buildListingAttachmentDoc(
    {
      id: 'att-1763620000-pdf1',
      listingId: 'list-401',
      agentId: 'agent-01',
      name: 'Signed Sole Mandate.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 42000,
      dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
      uploadedAt: '2026-11-23T08:00:00.000Z',
    },
    UID,
    MOCK_TS,
  );
  assert.equal(validateListingAttachmentDocShape(validPdf, UID).ok, true);

  assert.equal(
    validateListingAttachmentDocShape({ ...validPdf, mimeType: 'text/html' }, UID).ok,
    false,
  );
  assert.equal(
    validateListingAttachmentDocShape({ ...validPdf, mimeType: 'image/svg+xml' }, UID).ok,
    false,
  );
  assert.equal(
    validateListingAttachmentDocShape({ ...validPdf, uploadedByUid: 'other_uid' }, UID).ok,
    false,
  );
  assert.equal(
    validateListingAttachmentDocShape(
      { ...validPdf, dataUrl: `data:application/pdf;base64,${'A'.repeat(660_000)}` },
      UID,
    ).ok,
    false,
  );
});

test('listings allow bounded public propertyProfile and listing_mandates isolates private seller contacts for verified staff only', () => {
  assert.match(RULES_TEXT, /function isValidPropertyProfile\(data\)/);
  assert.match(
    RULES_TEXT,
    /match \/listing_mandates\/\{listingId\}[\s\S]*?allow list: if isVerifiedUser\(\) && isAgencyDoc\(existing\(\)\);/,
  );

  const seed = createSeedStore();
  const docWithProfile = buildListingDoc(
    {
      ...seed.listings[0],
      propertyProfile: {
        mandateType: 'Sale',
        branch: 'Sebokeng',
        propertySubType: 'House',
        ownershipType: 'Full & Free Title',
        erfSize: 450,
        erfSizeUnit: 'm²',
        solarPanels: true,
        showReducedBanner: true,
        rooms: [{ id: 'room-1', roomType: 'Bedroom 1', count: 1, options: ['Built-in Cupboards'] }],
        impressions: { kitchens: 5, bathrooms: 4 },
      },
      mandateDetails: {
        mandateAgreement: 'Sole',
        contacts: [{ id: 'c1', fullName: 'Private Seller', role: 'Seller', mobile: '0821234567' }],
      },
    },
    UID,
    { createdAt: MOCK_TS, updatedAt: MOCK_TS },
  );

  assert.equal(validateListingDocShape(docWithProfile, UID).ok, true);
  // Public listing doc must NEVER contain private mandateDetails
  assert.equal('mandateDetails' in docWithProfile, false);
  assert.ok(docWithProfile.propertyProfile);

  const mandateDoc = buildListingMandateDoc(
    seed.listings[0].id,
    seed.listings[0].agentId,
    {
      mandateSignedDate: '2026-11-24',
      mandateExpiryDate: '2027-05-24',
      mandateAgreement: 'Sole',
      source: 'Referral',
      contacts: [{ id: 'c1', fullName: 'Private Seller', role: 'Seller', mobile: '0821234567' }],
      coListingAgentIds: ['agent-02'],
    },
    UID,
    { createdAt: MOCK_TS, updatedAt: MOCK_TS },
  );

  assert.equal(validateListingMandateDocShape(mandateDoc, UID).ok, true);
  assert.equal(
    validateListingMandateDocShape({ ...mandateDoc, updatedByUid: 'forged_uid' }, UID).ok,
    false,
  );
  assert.equal(
    validateListingMandateDocShape({ ...mandateDoc, unexpected: true }, UID).ok,
    false,
  );
});

test('listings allow Withdrawn, Mandate Cancelled, Mandate Withdrawn, Sold (Pending), and validated statusDates in Firestore rules & validator', () => {
  assert.match(RULES_TEXT, /'Withdrawn'/);
  assert.match(RULES_TEXT, /'Mandate Cancelled'/);
  assert.match(RULES_TEXT, /'Mandate Withdrawn'/);
  assert.match(RULES_TEXT, /'Sold \(Pending\)'/);
  assert.match(RULES_TEXT, /function isValidStatusDates\(data\)/);

  const seed = createSeedStore();
  for (const status of [
    'Withdrawn',
    'Off-Market',
    'Mandate Cancelled',
    'Mandate Withdrawn',
    'Sold (Pending)',
    'Sold',
  ] as const) {
    const doc = buildListingDoc(
      {
        ...seed.listings[0],
        status,
        statusDates: {
          soldDate: '2026-11-24',
          soldPendingDate: '2026-11-20',
          withdrawnDate: '2026-11-18',
          offMarketDate: '2026-11-15',
          mandateWithdrawnDate: '2026-11-12',
          mandateCancelledDate: '2026-11-10',
        },
      },
      UID,
      { createdAt: MOCK_TS, updatedAt: MOCK_TS },
    );
    assert.equal(validateListingDocShape(doc, UID).ok, true, `Expected ${status} with statusDates to validate`);
  }

  const invalid = buildListingDoc(
    { ...seed.listings[0] },
    UID,
    { createdAt: MOCK_TS, updatedAt: MOCK_TS },
  );
  assert.equal(validateListingDocShape({ ...invalid, status: 'Bogus Status' }, UID).ok, false);
  assert.equal(
    validateListingDocShape({ ...invalid, statusDates: { soldDate: '24-11-2026' } }, UID).ok,
    false,
  );
  assert.equal(
    validateListingDocShape({ ...invalid, statusDates: { injectedKey: '2026-11-24' } }, UID).ok,
    false,
  );
});

test('notifications rules allow MANDATE_EXPIRY alerts and deletion when renewed', () => {
  assert.match(RULES_TEXT, /data\.triggerType == 'MANDATE_EXPIRY'/);
  assert.match(
    RULES_TEXT,
    /match \/notifications\/\{notificationId\}[\s\S]*?allow delete: if isVerifiedUser\(\) &&[\s\S]*?existing\(\)\.triggerType == 'MANDATE_EXPIRY';/,
  );
});




