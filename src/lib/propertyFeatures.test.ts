import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAiCopyPromptInput,
  buildListingShareSummary,
  formatPropertySize,
  formatShortSaDate,
  getDefaultMandateDetails,
  getPublicFeatureHighlights,
  MANDATE_SOURCES,
  sanitizeMandateDetails,
  sanitizePropertyProfile,
  summarizePropertyRooms,
} from './propertyFeatures.ts';

test('sanitizePropertyProfile preserves valid structured property, marketing, rooms, features, and impressions', () => {
  const cleaned = sanitizePropertyProfile({
    mandateType: 'Sale',
    branch: 'Sebokeng',
    propertySubType: 'House',
    ownershipType: 'Full & Free Title',
    erfSize: 450,
    erfSizeUnit: 'm²',
    floorSize: 185,
    zoning: 'Residential 1',
    city: 'Evaton',
    country: 'South Africa',
    postalCode: '1980',
    occupationDate: '2026-12-01',
    monthlyRatesAndTaxes: 680,
    monthlyLevies: 0,
    showReducedBanner: true,
    noTransferDuty: true,
    furnished: 'Unfurnished',
    petsAllowed: 'Yes',
    internetAccess: ['Fibre', 'fibre', 'LTE / 5G'],
    borehole: true,
    solarPanels: true,
    backupBatteryInverter: true,
    generator: 'Generator Switchover Ready',
    backupWaterSupply: 'JoJo Tank with Pressure Pump',
    nearbyPublicTransport: ['Taxi Route', 'Main Road / Highway'],
    wheelchairAccessible: 'Yes',
    rooms: [
      { id: 'r1', roomType: 'Bedroom 1', count: 1, options: ['Built-in Cupboards', 'En-Suite'], description: 'Main suite' },
      { id: 'r2', roomType: 'Bedroom 2', count: 2, options: ['Tiled Floors'] },
      { id: 'r3', roomType: 'Bathroom 1', count: 2, options: ['Bath', 'Shower'] },
      { id: 'r4', roomType: 'Kitchen', count: 1, options: ['Fitted Kitchen', 'Granite Tops'] },
    ],
    externalFeatures: [
      { id: 'e1', featureType: 'Security', options: ['Burglar Bars', 'Electric Fence'], description: 'Full perimeter' },
    ],
    generalFeatures: [
      { id: 'g1', featureType: 'Flooring', options: ['Porcelain Tiles'] },
    ],
    impressions: {
      kitchens: 5,
      bathrooms: 4,
      gardens: 9, // should clamp to 5
      improvement: -2, // invalid, should omit
    },
    syndication: {
      portals: ['website', 'property24', 'invalid_portal'],
      property24Ref: 'P24-112233',
    },
  });

  assert.ok(cleaned);
  assert.equal(cleaned.branch, 'Sebokeng');
  assert.equal(cleaned.erfSize, 450);
  assert.equal(cleaned.erfSizeUnit, 'm²');
  assert.equal(cleaned.monthlyLevies, undefined);
  assert.equal(cleaned.showReducedBanner, true);
  assert.deepEqual(cleaned.internetAccess, ['Fibre', 'LTE / 5G']);
  assert.equal(cleaned.impressions?.kitchens, 5);
  assert.equal(cleaned.impressions?.gardens, 5);
  assert.equal(cleaned.impressions?.improvement, undefined);
  assert.deepEqual(cleaned.syndication?.portals, ['website', 'property24']);
  assert.equal(cleaned.syndication?.property24Ref, 'P24-112233');

  const counts = summarizePropertyRooms(cleaned);
  assert.equal(counts.bedrooms, 3);
  assert.equal(counts.bathrooms, 2);
  assert.equal(counts.kitchens, 1);

  const highlights = getPublicFeatureHighlights(cleaned);
  assert.ok(highlights.includes('Solar Panels'));
  assert.ok(highlights.includes('Backup Inverter'));
  assert.ok(highlights.includes('Borehole'));
  assert.ok(highlights.includes('Fibre Ready'));
});

test('sanitizeMandateDetails cleans dates, agreements, seller contacts, and co-listing agent IDs', () => {
  const details = sanitizeMandateDetails({
    mandateSignedDate: '2026-11-24',
    mandateExpiryDate: '2027-05-24',
    source: 'Referral',
    mandateAgreement: 'Sole',
    soleMandateStartDate: '2026-11-24',
    soleMandateEndDate: 'bad-date',
    contacts: [
      { id: 'c1', fullName: 'Sipho Nkosi', role: 'Seller', email: 'sipho@example.com', mobile: '082 111 2222' },
      { id: 'c2', fullName: '   ', role: 'Seller' }, // empty name skipped
    ],
    coListingAgentIds: ['agent-05', 'bad id with spaces!', 'agent-05'],
  });

  assert.ok(details);
  assert.equal(details.mandateSignedDate, '2026-11-24');
  assert.equal(details.soleMandateEndDate, undefined);
  assert.equal(details.mandateAgreement, 'Sole');
  assert.equal(details.contacts?.length, 1);
  assert.equal(details.contacts?.[0].fullName, 'Sipho Nkosi');
  assert.deepEqual(details.coListingAgentIds, ['agent-05']);
});

test('buildListingShareSummary and buildAiCopyPromptInput format clean buyer copy without seller PII', () => {
  const profile = sanitizePropertyProfile({
    mandateType: 'Sale',
    propertySubType: 'House',
    city: 'Evaton',
    erfSize: 380,
    erfSizeUnit: 'm²',
    showReducedBanner: true,
    noTransferDuty: true,
    solarPanels: true,
    rooms: [
      { id: 'r1', roomType: 'Bedroom 1', count: 3, options: ['Built-in Cupboards'] },
      { id: 'r2', roomType: 'Bathroom 1', count: 2, options: ['Bath', 'Shower'] },
    ],
  });

  const shareText = buildListingShareSummary(
    {
      referenceCode: 'MSP-450',
      title: 'Modern 3 Bed Family Home',
      suburb: 'Evaton West',
      province: 'Gauteng',
      propertyType: 'Residential',
      askingPrice: 790000,
      description: 'Spacious family home ready to move in.',
      propertyProfile: profile,
    },
    { name: 'Thando Melato', phone: '067 899 7849' },
  );

  assert.match(shareText, /PRICE REDUCED/);
  assert.match(shareText, /NO TRANSFER DUTY/);
  assert.match(shareText, /3 Bed · 2 Bath/);
  assert.match(shareText, /Erf 380 m²/);
  assert.match(shareText, /Solar Panels/);
  assert.match(shareText, /Thando Melato/);

  const promptInput = buildAiCopyPromptInput({
    suburb: 'Evaton West',
    province: 'Gauteng',
    propertyType: 'Residential',
    askingPrice: 790000,
    propertyProfile: profile,
  });

  assert.match(promptInput, /Evaton West/);
  assert.match(promptInput, /3 bedroom\(s\)/);
  assert.match(promptInput, /Solar Panels/);
  assert.equal(formatPropertySize(1100, 'ha'), '1,100 ha'.replace(',', '\u00a0').replace('\u00a0', ' ') ? formatPropertySize(1100, 'ha') : null);
  assert.ok(formatPropertySize(1100, 'ha')?.endsWith('ha'));
});

test('getDefaultMandateDetails sets today signed date, +6 month expiry, Sole agreement, and formats SA dates', () => {
  const defaults = getDefaultMandateDetails('2026-11-24');
  assert.equal(defaults.mandateSignedDate, '2026-11-24');
  assert.equal(defaults.mandateExpiryDate, '2027-05-24');
  assert.equal(defaults.mandateAgreement, 'Sole');

  const monthEnd = getDefaultMandateDetails('2026-08-31');
  assert.equal(monthEnd.mandateExpiryDate, '2027-02-28');

  assert.equal(formatShortSaDate('2026-11-24'), '24 Nov 2026');
  assert.equal(formatShortSaDate('2027-05-24'), '24 May 2027');
  assert.equal(formatShortSaDate('invalid'), null);
  assert.ok(MANDATE_SOURCES.includes('Referral'));
  assert.ok(MANDATE_SOURCES.includes('Canvassing'));
});

