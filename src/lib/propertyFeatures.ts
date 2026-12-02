import type {
  Listing,
  ListingContactPerson,
  ListingFeatureImpressions,
  ListingFeatureItem,
  ListingMandateDetails,
  ListingPropertyProfile,
  ListingRoomItem,
  ListingSyndication,
  PublicListing,
} from './types.ts';

// ── Static Option Catalogs (South African Real Estate Standard) ──────────────

export const MANDATE_TYPES = [
  'Sale',
  'Rental',
  'Commercial Sale',
  'Commercial Rental',
  'Development',
] as const;

export const BRANCH_OPTIONS = [
  'Sebokeng',
  'Evaton',
  'Vereeniging',
  'Vanderbijlpark',
  'Meyerton',
  'Sasolburg',
  'Head Office',
] as const;

export const PROPERTY_SUBTYPES = [
  'House',
  'Townhouse',
  'Apartment / Flat',
  'Cluster',
  'Duet',
  'Estate Home',
  'Vacant Land / Stand',
  'Farm / Smallholding',
  'Commercial Property',
  'Industrial',
] as const;

export const OWNERSHIP_TYPES = [
  'Full & Free Title',
  'Sectional Title',
  'Share Block',
  'Life Rights',
  'Leasehold',
] as const;

export const ZONING_OPTIONS = [
  'Residential 1',
  'Residential 2',
  'Residential 3',
  'General Residential',
  'Commercial',
  'Industrial',
  'Agricultural',
  'Mixed Use',
  'Special',
] as const;

export const MANDATE_SOURCES = [
  'Referral',
  'Walk-In',
  'Website',
  'Property24',
  'Private Property',
  'Facebook / WhatsApp',
  'Canvassing',
  'Cold Calling',
  'Repeat Client',
  'Signboard',
  'Developer',
  'Newspaper / Print',
  'Other',
] as const;

export const MANDATE_AGREEMENTS = [
  'Sole',
  'Open',
  'Dual',
  'Joint',
  'Exclusive',
] as const;

export const CONTACT_ROLES = [
  'Seller',
  'Co-Owner',
  'Landlord',
  'Attorney / Conveyancer',
  'Tenant',
  'Caretaker',
] as const;

export const FURNISHED_OPTIONS = [
  'Unfurnished',
  'Semi-Furnished',
  'Fully Furnished',
] as const;

export const PETS_OPTIONS = [
  'Yes',
  'No',
  'Negotiable',
  'Cats Only',
  'Dogs Only',
  'With Permission',
] as const;

export const INTERNET_ACCESS_TAGS = [
  'Fibre',
  'LTE / 5G',
  'ADSL',
  'Wi-Fi Included',
  'Satellite',
] as const;

export const GENERATOR_OPTIONS = [
  'None',
  'Built-in Generator',
  'Generator Switchover Ready',
  'Portable Generator Included',
] as const;

export const BACKUP_WATER_OPTIONS = [
  'None',
  'JoJo Tank',
  'JoJo Tank with Pressure Pump',
  'Borehole Connected',
  'Municipal + Backup Tank',
] as const;

export const WHEELCHAIR_OPTIONS = ['Yes', 'No', 'Partial'] as const;

export const NEARBY_PUBLIC_TRANSPORT_TAGS = [
  'Taxi Route',
  'Minibus Rank',
  'Bus Route',
  'Train Station',
  'Main Road / Highway',
] as const;

export const QUICK_ADD_ROOMS = [
  'Bedroom',
  'Bathroom',
  'Office/study',
  'Kitchen',
] as const;

export const MORE_ROOM_TYPES = [
  'Lounge',
  'Dining Room',
  'Family / TV Room',
  'Garage',
  'Carport',
  'Outside Room',
  'Flatlet',
  'Scullery',
  'Laundry',
  'Veranda / Patio',
  'Pantry',
  'Guest Toilet',
  'Walk-in Closet',
] as const;

export const ROOM_OPTION_SUGGESTIONS: Record<string, string[]> = {
  Bedroom: [
    'Built-in Cupboards',
    'En-Suite',
    'Tiled Floors',
    'Laminate Floors',
    'Carpets',
    'Walk-in Closet',
    'Air Conditioner',
    'Balcony',
  ],
  Bathroom: [
    'Bath',
    'Shower',
    'Basin',
    'Toilet',
    'En-Suite',
    'Full Bathroom',
    'Tiled Floors',
    'Extractor Fan',
  ],
  Kitchen: [
    'Fitted Kitchen',
    'Built-in Cupboards',
    'Granite Tops',
    'Breakfast Nook',
    'Gas Stove',
    'Electric Stove',
    'Under-Counter Oven',
    'Scullery',
    'Pantry',
    'Open Plan',
  ],
  'Office/study': [
    'Built-in Desk',
    'Built-in Cupboards',
    'Tiled Floors',
    'Fibre Ready',
    'Air Conditioner',
  ],
  Lounge: ['Open Plan', 'Tiled Floors', 'Fireplace', 'Air Conditioner', 'Sliding Door'],
  'Dining Room': ['Open Plan', 'Tiled Floors', 'Spacious'],
  Garage: ['Double Garage', 'Single Garage', 'Automated Door', 'Drive-Through', 'Direct Access'],
  'Outside Room': ['Own Toilet', 'Rental Potential', 'Tiled Floors', 'Prepaid Electricity'],
  Flatlet: ['1 Bedroom', 'Kitchenette', 'Bathroom', 'Separate Entrance', 'Rental Income'],
  default: ['Tiled Floors', 'Spacious', 'Built-in Cupboards', 'Modern Finish', 'Well Lit'],
};

export const EXTERNAL_FEATURE_TYPES = [
  'Security',
  'Garden',
  'Parking / Garage',
  'Boundary / Wall',
  'Swimming Pool',
  'Braai / Entertainment',
  'Outbuilding',
  'Roof',
  'Driveway / Paving',
  'Gate',
] as const;

export const EXTERNAL_FEATURE_OPTIONS: Record<string, string[]> = {
  Security: [
    'Burglar Bars',
    'Security Gates',
    'Electric Fence',
    'Alarm System',
    'CCTV Cameras',
    'Perimeter Wall',
    '24-Hour Access',
    'Intercom',
  ],
  Garden: ['Big Yard', 'Paved Yard', 'Landscaped', 'Private Garden', 'Walled', 'Irrigation'],
  'Parking / Garage': ['Double Garage', 'Single Garage', 'Carport', 'Ample Visitor Parking', 'Paved Driveway'],
  'Boundary / Wall': ['Fully Walled', 'Palisade Fencing', 'Precast Wall', 'Face Brick Wall'],
  'Swimming Pool': ['In-Ground Pool', 'Heated Pool', 'Safety Net', 'Chlorinator'],
  'Braai / Entertainment': ['Built-in Braai', 'Lapa', 'Covered Patio', 'Veranda'],
  Outbuilding: ['Outside Rooms', 'Outside Toilet', 'Storage Shed', 'Flatlet', 'Wendy House'],
  Roof: ['Tiled Roof', 'Chromadek / IBR', 'Slate Roof', 'Harvey Tile'],
  'Driveway / Paving': ['Fully Paved', 'Concrete Slab', 'Brick Paving'],
  Gate: ['Automated Sliding Gate', 'Steel Sliding Gate', 'Pedestrian Gate'],
};

export const GENERAL_FEATURE_TYPES = [
  'Electricity & Metering',
  'Flooring',
  'Windows & Doors',
  'Heating & Cooling',
  'Nearby Amenities',
  'Special Features',
  'Property Style',
] as const;

export const GENERAL_FEATURE_OPTIONS: Record<string, string[]> = {
  'Electricity & Metering': ['Prepaid Electricity', 'Prepaid Water', '3-Phase Power', 'Municipal Account'],
  Flooring: ['Ceramic Tiles', 'Porcelain Tiles', 'Laminate Wood', 'Carpets', 'Paved'],
  'Windows & Doors': ['Aluminium Frames', 'Steel Frames', 'Sliding Doors', 'Trellidor'],
  'Heating & Cooling': ['Air Conditioning', 'Ceiling Fans', 'Fireplace', 'Underfloor Heating'],
  'Nearby Amenities': ['Near Schools', 'Near Shopping Mall', 'Near Clinic / Hospital', 'Near Main Road', 'Near Taxi Rank'],
  'Special Features': ['Wheelchair Friendly', 'Corner Stand', 'Main Road Frontage', 'Income Generating'],
  'Property Style': ['Modern', 'Face Brick', 'Double Storey', 'Low Maintenance', 'RDP Extended'],
};

export const SYNDICATION_PORTALS = [
  { id: 'website', label: 'Moshoeshoe Street Website', note: 'Published live automatically when status is not Off-Market' },
  { id: 'property24', label: 'Property24', note: 'Track Property24 syndication status & reference' },
  { id: 'private_property', label: 'Private Property', note: 'Track Private Property syndication status & reference' },
  { id: 'facebook', label: 'Facebook Marketplace', note: 'Social media marketing feed' },
  { id: 'whatsapp', label: 'WhatsApp Catalogue', note: 'Direct client broadcast & WhatsApp business share' },
] as const;

// ── Bounds & Sanitizers ──────────────────────────────────────────────────────

export const MAX_LISTING_ROOMS = 25;
export const MAX_LISTING_FEATURES = 20;
export const MAX_TAGS_PER_ITEM = 12;
export const MAX_LISTING_CONTACTS = 10;
export const MAX_CO_LISTING_AGENTS = 5;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanStr(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function cleanDate(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return DATE_RE.test(trimmed) ? trimmed : undefined;
}

function cleanPositiveNumber(val: unknown, max = 1_000_000_000): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.min(max, Math.round(n * 100) / 100);
}

function cleanStringTags(val: unknown, maxItems = MAX_TAGS_PER_ITEM, maxLen = 60): string[] | undefined {
  if (!Array.isArray(val)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().slice(0, maxLen);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out.length > 0 ? out : undefined;
}

function cleanRating(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.min(5, Math.max(1, n));
}

function cleanItemId(val: unknown, prefix: string, index: number): string {
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(/[^a-zA-Z0-9_-]+/g, '').slice(0, 64);
    if (cleaned.length > 0) return cleaned;
  }
  return `${prefix}-${index + 1}`;
}

export function sanitizeRooms(raw: unknown): ListingRoomItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ListingRoomItem[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_LISTING_ROOMS; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const roomType = cleanStr(rec.roomType, 60);
    if (!roomType) continue;
    const rawCount = Math.round(Number(rec.count ?? 1));
    const count = Number.isFinite(rawCount) ? Math.min(20, Math.max(1, rawCount)) : 1;
    const options = cleanStringTags(rec.options, MAX_TAGS_PER_ITEM, 50) ?? [];
    const description = cleanStr(rec.description, 240);
    out.push({
      id: cleanItemId(rec.id, 'room', i),
      roomType,
      count,
      options,
      ...(description ? { description } : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

export function sanitizeFeatureItems(raw: unknown, prefix: string): ListingFeatureItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ListingFeatureItem[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_LISTING_FEATURES; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const featureType = cleanStr(rec.featureType, 60);
    if (!featureType) continue;
    const options = cleanStringTags(rec.options, MAX_TAGS_PER_ITEM, 50) ?? [];
    const description = cleanStr(rec.description, 240);
    out.push({
      id: cleanItemId(rec.id, prefix, i),
      featureType,
      options,
      ...(description ? { description } : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

export function sanitizeImpressions(raw: unknown): ListingFeatureImpressions | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const kitchens = cleanRating(rec.kitchens);
  const bathrooms = cleanRating(rec.bathrooms);
  const gardens = cleanRating(rec.gardens);
  const improvement = cleanRating(rec.improvement);
  if (!kitchens && !bathrooms && !gardens && !improvement) return undefined;
  return {
    ...(kitchens ? { kitchens } : {}),
    ...(bathrooms ? { bathrooms } : {}),
    ...(gardens ? { gardens } : {}),
    ...(improvement ? { improvement } : {}),
  };
}

export function sanitizeSyndication(raw: unknown): ListingSyndication | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const allowedPortalIds = new Set<string>(SYNDICATION_PORTALS.map((p) => p.id));
  const portals = Array.isArray(rec.portals)
    ? Array.from(
        new Set(
          rec.portals
            .filter((p): p is string => typeof p === 'string' && allowedPortalIds.has(p))
            .slice(0, 10),
        ),
      )
    : [];
  const property24Ref = cleanStr(rec.property24Ref, 64);
  const privatePropertyRef = cleanStr(rec.privatePropertyRef, 64);
  if (portals.length === 0 && !property24Ref && !privatePropertyRef) return undefined;
  return {
    portals,
    ...(property24Ref ? { property24Ref } : {}),
    ...(privatePropertyRef ? { privatePropertyRef } : {}),
  };
}

export function sanitizePropertyProfile(raw: unknown): ListingPropertyProfile | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;

  const mandateTypeRaw = cleanStr(rec.mandateType, 40);
  const mandateType =
    mandateTypeRaw && (MANDATE_TYPES as readonly string[]).includes(mandateTypeRaw)
      ? (mandateTypeRaw as ListingPropertyProfile['mandateType'])
      : undefined;

  const ownershipRaw = cleanStr(rec.ownershipType, 40);
  const ownershipType =
    ownershipRaw && (OWNERSHIP_TYPES as readonly string[]).includes(ownershipRaw)
      ? (ownershipRaw as ListingPropertyProfile['ownershipType'])
      : undefined;

  const furnishedRaw = cleanStr(rec.furnished, 30);
  const furnished =
    furnishedRaw && (FURNISHED_OPTIONS as readonly string[]).includes(furnishedRaw)
      ? (furnishedRaw as ListingPropertyProfile['furnished'])
      : undefined;

  const petsRaw = cleanStr(rec.petsAllowed, 30);
  const petsAllowed =
    petsRaw && (PETS_OPTIONS as readonly string[]).includes(petsRaw)
      ? (petsRaw as ListingPropertyProfile['petsAllowed'])
      : undefined;

  const wheelchairRaw = cleanStr(rec.wheelchairAccessible, 20);
  const wheelchairAccessible =
    wheelchairRaw && (WHEELCHAIR_OPTIONS as readonly string[]).includes(wheelchairRaw)
      ? (wheelchairRaw as ListingPropertyProfile['wheelchairAccessible'])
      : undefined;

  const erfSize = cleanPositiveNumber(rec.erfSize, 10_000_000);
  const erfSizeUnit = rec.erfSizeUnit === 'ha' ? 'ha' : erfSize !== undefined ? 'm²' : undefined;
  const floorSize = cleanPositiveNumber(rec.floorSize, 1_000_000);
  const floorSizeUnit = floorSize !== undefined ? 'm²' : undefined;

  const profile: ListingPropertyProfile = {
    ...(mandateType ? { mandateType } : {}),
    ...(cleanStr(rec.branch, 60) ? { branch: cleanStr(rec.branch, 60) } : {}),
    ...(cleanStr(rec.propertySubType, 60) ? { propertySubType: cleanStr(rec.propertySubType, 60) } : {}),
    ...(ownershipType ? { ownershipType } : {}),
    ...(erfSize !== undefined && erfSize > 0 ? { erfSize, erfSizeUnit } : {}),
    ...(floorSize !== undefined && floorSize > 0 ? { floorSize, floorSizeUnit } : {}),
    ...(cleanStr(rec.portion, 60) ? { portion: cleanStr(rec.portion, 60) } : {}),
    ...(cleanStr(rec.zoning, 60) ? { zoning: cleanStr(rec.zoning, 60) } : {}),
    ...(cleanStr(rec.development, 100) ? { development: cleanStr(rec.development, 100) } : {}),
    ...(cleanStr(rec.city, 80) ? { city: cleanStr(rec.city, 80) } : {}),
    ...(cleanStr(rec.country, 60) ? { country: cleanStr(rec.country, 60) } : {}),
    ...(cleanStr(rec.postalCode, 16) ? { postalCode: cleanStr(rec.postalCode, 16) } : {}),
    ...(cleanDate(rec.occupationDate) ? { occupationDate: cleanDate(rec.occupationDate) } : {}),

    ...(cleanDate(rec.onMarketSince) ? { onMarketSince: cleanDate(rec.onMarketSince) } : {}),
    ...(cleanPositiveNumber(rec.monthlyRatesAndTaxes, 10_000_000) !== undefined &&
    Number(rec.monthlyRatesAndTaxes) > 0
      ? { monthlyRatesAndTaxes: cleanPositiveNumber(rec.monthlyRatesAndTaxes, 10_000_000) }
      : {}),
    ...(cleanPositiveNumber(rec.monthlyLevies, 10_000_000) !== undefined &&
    Number(rec.monthlyLevies) > 0
      ? { monthlyLevies: cleanPositiveNumber(rec.monthlyLevies, 10_000_000) }
      : {}),
    ...(cleanPositiveNumber(rec.specialLevies, 10_000_000) !== undefined &&
    Number(rec.specialLevies) > 0
      ? { specialLevies: cleanPositiveNumber(rec.specialLevies, 10_000_000) }
      : {}),
    ...(rec.showReducedBanner === true ? { showReducedBanner: true } : {}),
    ...(rec.priceOnApplication === true ? { priceOnApplication: true } : {}),
    ...(rec.onAuction === true ? { onAuction: true } : {}),
    ...(rec.noTransferDuty === true ? { noTransferDuty: true } : {}),

    ...(furnished ? { furnished } : {}),
    ...(petsAllowed ? { petsAllowed } : {}),
    ...(cleanStringTags(rec.internetAccess, 10, 40)
      ? { internetAccess: cleanStringTags(rec.internetAccess, 10, 40) }
      : {}),
    ...(rec.borehole === true ? { borehole: true } : {}),
    ...(rec.backupBatteryInverter === true ? { backupBatteryInverter: true } : {}),
    ...(rec.gasGeyser === true ? { gasGeyser: true } : {}),
    ...(rec.solarGeyser === true ? { solarGeyser: true } : {}),
    ...(rec.solarPanels === true ? { solarPanels: true } : {}),
    ...(rec.waterTanks === true ? { waterTanks: true } : {}),

    ...(cleanStr(rec.generator, 60) && cleanStr(rec.generator, 60) !== 'None'
      ? { generator: cleanStr(rec.generator, 60) }
      : {}),
    ...(cleanPositiveNumber(rec.pricePerParkingBay, 1_000_000) !== undefined &&
    Number(rec.pricePerParkingBay) > 0
      ? { pricePerParkingBay: cleanPositiveNumber(rec.pricePerParkingBay, 1_000_000) }
      : {}),
    ...(cleanStr(rec.backupWaterSupply, 60) && cleanStr(rec.backupWaterSupply, 60) !== 'None'
      ? { backupWaterSupply: cleanStr(rec.backupWaterSupply, 60) }
      : {}),
    ...(cleanStringTags(rec.nearbyPublicTransport, 10, 50)
      ? { nearbyPublicTransport: cleanStringTags(rec.nearbyPublicTransport, 10, 50) }
      : {}),
    ...(wheelchairAccessible ? { wheelchairAccessible } : {}),

    ...(sanitizeRooms(rec.rooms) ? { rooms: sanitizeRooms(rec.rooms) } : {}),
    ...(sanitizeFeatureItems(rec.externalFeatures, 'ext')
      ? { externalFeatures: sanitizeFeatureItems(rec.externalFeatures, 'ext') }
      : {}),
    ...(sanitizeFeatureItems(rec.generalFeatures, 'gen')
      ? { generalFeatures: sanitizeFeatureItems(rec.generalFeatures, 'gen') }
      : {}),
    ...(sanitizeImpressions(rec.impressions)
      ? { impressions: sanitizeImpressions(rec.impressions) }
      : {}),
    ...(sanitizeSyndication(rec.syndication)
      ? { syndication: sanitizeSyndication(rec.syndication) }
      : {}),
  };

  return Object.keys(profile).length > 0 ? profile : undefined;
}

export function sanitizeMandateDetails(raw: unknown): ListingMandateDetails | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;

  const agreementRaw = cleanStr(rec.mandateAgreement, 30);
  const mandateAgreement =
    agreementRaw && (MANDATE_AGREEMENTS as readonly string[]).includes(agreementRaw)
      ? (agreementRaw as ListingMandateDetails['mandateAgreement'])
      : undefined;

  const contacts: ListingContactPerson[] = [];
  if (Array.isArray(rec.contacts)) {
    for (let i = 0; i < rec.contacts.length && contacts.length < MAX_LISTING_CONTACTS; i++) {
      const c = rec.contacts[i];
      if (!c || typeof c !== 'object') continue;
      const crec = c as Record<string, unknown>;
      const fullName = cleanStr(crec.fullName, 120);
      if (!fullName) continue;
      const role = cleanStr(crec.role, 50) ?? 'Seller';
      const email = cleanStr(crec.email, 180);
      const mobile = cleanStr(crec.mobile, 40);
      contacts.push({
        id: cleanItemId(crec.id, 'contact', i),
        fullName,
        role,
        ...(email ? { email } : {}),
        ...(mobile ? { mobile } : {}),
      });
    }
  }

  const coListingAgentIds = Array.isArray(rec.coListingAgentIds)
    ? Array.from(
        new Set(
          rec.coListingAgentIds
            .filter(
              (id): id is string =>
                typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id.trim()),
            )
            .map((id) => id.trim())
            .slice(0, MAX_CO_LISTING_AGENTS),
        ),
      )
    : [];

  const details: ListingMandateDetails = {
    ...(cleanDate(rec.mandateSignedDate)
      ? { mandateSignedDate: cleanDate(rec.mandateSignedDate) }
      : {}),
    ...(cleanDate(rec.mandateExpiryDate)
      ? { mandateExpiryDate: cleanDate(rec.mandateExpiryDate) }
      : {}),
    ...(cleanStr(rec.source, 60) ? { source: cleanStr(rec.source, 60) } : {}),
    ...(mandateAgreement ? { mandateAgreement } : {}),
    ...(cleanDate(rec.soleMandateStartDate)
      ? { soleMandateStartDate: cleanDate(rec.soleMandateStartDate) }
      : {}),
    ...(cleanDate(rec.soleMandateEndDate)
      ? { soleMandateEndDate: cleanDate(rec.soleMandateEndDate) }
      : {}),
    ...(contacts.length > 0 ? { contacts } : {}),
    ...(coListingAgentIds.length > 0 ? { coListingAgentIds } : {}),
  };

  return Object.keys(details).length > 0 ? details : undefined;
}

// ── Summaries & Display Helpers ──────────────────────────────────────────────

export interface RoomSummaryCounts {
  bedrooms: number;
  bathrooms: number;
  garages: number;
  kitchens: number;
  studies: number;
}

export function summarizePropertyRooms(
  profile?: ListingPropertyProfile,
): RoomSummaryCounts {
  const counts: RoomSummaryCounts = {
    bedrooms: 0,
    bathrooms: 0,
    garages: 0,
    kitchens: 0,
    studies: 0,
  };
  if (!profile?.rooms) return counts;

  for (const room of profile.rooms) {
    const typeLower = room.roomType.toLowerCase();
    const qty = Math.max(1, Math.round(room.count || 1));
    if (typeLower.includes('bedroom')) counts.bedrooms += qty;
    else if (typeLower.includes('bathroom')) counts.bathrooms += qty;
    else if (typeLower.includes('garage')) counts.garages += qty;
    else if (typeLower.includes('kitchen')) counts.kitchens += qty;
    else if (typeLower.includes('office') || typeLower.includes('study')) counts.studies += qty;
  }
  return counts;
}

export function getPublicFeatureHighlights(profile?: ListingPropertyProfile): string[] {
  if (!profile) return [];
  const highlights: string[] = [];
  if (profile.solarPanels) highlights.push('Solar Panels');
  if (profile.backupBatteryInverter) highlights.push('Backup Inverter');
  if (profile.solarGeyser) highlights.push('Solar Geyser');
  if (profile.gasGeyser) highlights.push('Gas Geyser');
  if (profile.borehole) highlights.push('Borehole');
  if (profile.waterTanks) highlights.push('Water Tanks');
  if (profile.generator && profile.generator !== 'None') highlights.push(profile.generator);
  if (profile.backupWaterSupply && profile.backupWaterSupply !== 'None') {
    highlights.push(profile.backupWaterSupply);
  }
  if (profile.wheelchairAccessible === 'Yes') highlights.push('Wheelchair Accessible');
  if (profile.internetAccess?.includes('Fibre')) highlights.push('Fibre Ready');
  return highlights;
}

export function formatPropertySize(size?: number, unit?: 'm²' | 'ha'): string | null {
  if (!size || size <= 0) return null;
  const formatted = Number.isInteger(size)
    ? size.toLocaleString('en-ZA')
    : size.toLocaleString('en-ZA', { maximumFractionDigits: 2 });
  return `${formatted} ${unit ?? 'm²'}`;
}

/**
 * Formats a clean, ready-to-share property summary for WhatsApp, Facebook, or Portal syndication.
 * Strictly uses public property details — never includes private seller contacts or mandate dates.
 */
export function buildListingShareSummary(
  listing: Pick<
    Listing | PublicListing,
    'referenceCode' | 'title' | 'suburb' | 'province' | 'propertyType' | 'askingPrice' | 'description' | 'propertyProfile'
  >,
  agent?: { name: string; phone?: string },
): string {
  const profile = listing.propertyProfile;
  const roomCounts = summarizePropertyRooms(profile);
  const priceLine = profile?.priceOnApplication
    ? 'Price on Application (POA)'
    : `R ${Math.round(listing.askingPrice).toLocaleString('en-ZA')}`;

  const badges: string[] = [];
  if (profile?.showReducedBanner) badges.push('PRICE REDUCED');
  if (profile?.onAuction) badges.push('ON AUCTION');
  if (profile?.noTransferDuty) badges.push('NO TRANSFER DUTY');

  const specs: string[] = [];
  if (roomCounts.bedrooms > 0) specs.push(`${roomCounts.bedrooms} Bed`);
  if (roomCounts.bathrooms > 0) specs.push(`${roomCounts.bathrooms} Bath`);
  if (roomCounts.garages > 0) specs.push(`${roomCounts.garages} Garage`);
  const erfStr = formatPropertySize(profile?.erfSize, profile?.erfSizeUnit);
  const floorStr = formatPropertySize(profile?.floorSize, profile?.floorSizeUnit);
  if (erfStr) specs.push(`Erf ${erfStr}`);
  if (floorStr) specs.push(`Floor ${floorStr}`);

  const eco = getPublicFeatureHighlights(profile).slice(0, 6);

  const lines: string[] = [
    `${listing.title}${badges.length > 0 ? ` [${badges.join(' · ')}]` : ''}`,
    `Ref: ${listing.referenceCode} · ${profile?.mandateType ?? 'Sale'} · ${profile?.propertySubType ?? listing.propertyType}`,
    `Location: ${listing.suburb}${profile?.city ? `, ${profile.city}` : ''}${listing.province ? `, ${listing.province}` : ''}`,
    `Price: ${priceLine}`,
  ];

  if (specs.length > 0) lines.push(`Specs: ${specs.join(' · ')}`);
  if (eco.length > 0) lines.push(`Features: ${eco.join(', ')}`);
  if (listing.description?.trim()) lines.push('', listing.description.trim());
  if (agent?.name) {
    lines.push(
      '',
      `Contact ${agent.name}${agent.phone ? ` on ${agent.phone}` : ''} — Moshoeshoe Street Properties`,
    );
  }

  return lines.join('\n');
}

/**
 * Builds a clean, PII-free structured prompt payload for AI Listing Heading & Description generation.
 * Never includes private seller contact details or internal mandate records.
 */
export function buildAiCopyPromptInput(input: {
  title?: string;
  suburb?: string;
  province?: string;
  propertyType?: string;
  askingPrice?: number;
  propertyProfile?: ListingPropertyProfile;
}): string {
  const p = sanitizePropertyProfile(input.propertyProfile);
  const rooms = summarizePropertyRooms(p);
  const lines: string[] = [];

  lines.push(`Mandate Type: ${p?.mandateType ?? 'Sale'}`);
  lines.push(`Property Type: ${p?.propertySubType ?? input.propertyType ?? 'Residential'}`);
  if (p?.ownershipType) lines.push(`Ownership Type: ${p.ownershipType}`);
  if (input.suburb) lines.push(`Suburb: ${input.suburb}`);
  if (p?.city) lines.push(`City: ${p.city}`);
  if (input.province) lines.push(`Province: ${input.province}`);
  if (p?.branch) lines.push(`Branch: ${p.branch}`);
  if (p?.zoning) lines.push(`Zoning: ${p.zoning}`);
  if (p?.development) lines.push(`Development / Estate: ${p.development}`);

  const erfStr = formatPropertySize(p?.erfSize, p?.erfSizeUnit);
  const floorStr = formatPropertySize(p?.floorSize, p?.floorSizeUnit);
  if (erfStr) lines.push(`Erf Size: ${erfStr}`);
  if (floorStr) lines.push(`Floor Size: ${floorStr}`);

  if (p?.priceOnApplication) {
    lines.push('Asking Price: Price on Application');
  } else if (input.askingPrice && input.askingPrice > 0) {
    lines.push(`Asking Price: R ${Math.round(input.askingPrice).toLocaleString('en-ZA')}`);
  }

  const marketingFlags: string[] = [];
  if (p?.showReducedBanner) marketingFlags.push('Price Reduced');
  if (p?.onAuction) marketingFlags.push('On Auction');
  if (p?.noTransferDuty) marketingFlags.push('No Transfer Duty');
  if (marketingFlags.length > 0) lines.push(`Marketing Highlights: ${marketingFlags.join(', ')}`);

  if (p?.monthlyRatesAndTaxes) lines.push(`Monthly Rates & Taxes: R ${p.monthlyRatesAndTaxes}`);
  if (p?.monthlyLevies) lines.push(`Monthly Levies: R ${p.monthlyLevies}`);
  if (p?.furnished) lines.push(`Furnished: ${p.furnished}`);
  if (p?.petsAllowed) lines.push(`Pets Allowed: ${p.petsAllowed}`);
  if (p?.internetAccess?.length) lines.push(`Internet Access: ${p.internetAccess.join(', ')}`);
  if (p?.nearbyPublicTransport?.length) {
    lines.push(`Nearby Public Transport: ${p.nearbyPublicTransport.join(', ')}`);
  }
  if (p?.wheelchairAccessible) lines.push(`Wheelchair Accessible: ${p.wheelchairAccessible}`);

  const eco = getPublicFeatureHighlights(p);
  if (eco.length > 0) lines.push(`Utilities & Sustainability: ${eco.join(', ')}`);

  if (rooms.bedrooms || rooms.bathrooms || rooms.garages || rooms.kitchens || rooms.studies) {
    lines.push(
      `Room Totals: ${[
        rooms.bedrooms ? `${rooms.bedrooms} bedroom(s)` : '',
        rooms.bathrooms ? `${rooms.bathrooms} bathroom(s)` : '',
        rooms.kitchens ? `${rooms.kitchens} kitchen(s)` : '',
        rooms.studies ? `${rooms.studies} office/study` : '',
        rooms.garages ? `${rooms.garages} garage(s)` : '',
      ]
        .filter(Boolean)
        .join(', ')}`,
    );
  }

  if (p?.rooms?.length) {
    lines.push(
      'Room Breakdown:',
      ...p.rooms.map(
        (r) =>
          `- ${r.roomType}${r.count > 1 ? ` (x${r.count})` : ''}${
            r.options.length ? `: ${r.options.join(', ')}` : ''
          }${r.description ? ` — ${r.description}` : ''}`,
      ),
    );
  }

  if (p?.externalFeatures?.length) {
    lines.push(
      'External Features:',
      ...p.externalFeatures.map(
        (f) =>
          `- ${f.featureType}${f.options.length ? `: ${f.options.join(', ')}` : ''}${
            f.description ? ` — ${f.description}` : ''
          }`,
      ),
    );
  }

  if (p?.generalFeatures?.length) {
    lines.push(
      'General Features:',
      ...p.generalFeatures.map(
        (f) =>
          `- ${f.featureType}${f.options.length ? `: ${f.options.join(', ')}` : ''}${
            f.description ? ` — ${f.description}` : ''
          }`,
      ),
    );
  }

  if (input.title?.trim()) {
    lines.push(`Current Draft Heading: ${input.title.trim()}`);
  }

  return lines.join('\n');
}

function formatUtcIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const targetMonthTotal = monthIdx + months;
  const targetYear = year + Math.floor(targetMonthTotal / 12);
  const targetMonth = ((targetMonthTotal % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  return formatUtcIsoDate(new Date(Date.UTC(targetYear, targetMonth, clampedDay)));
}

export function getDefaultMandateDetails(todayIso?: string): ListingMandateDetails {
  const signedDate =
    todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
      ? todayIso
      : new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Africa/Johannesburg',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date());

  return {
    mandateSignedDate: signedDate,
    mandateExpiryDate: addMonthsToIsoDate(signedDate, 6),
    mandateAgreement: 'Sole',
  };
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatShortSaDate(isoDate?: string): string | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const day = Number(match[3]);
  const monthIdx = Number(match[2]) - 1;
  const month = SHORT_MONTHS[monthIdx];
  if (!month) return null;
  return `${day} ${month} ${match[1]}`;
}

