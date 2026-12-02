import { MAX_LISTING_PHOTOS, normalizeListingPhotos } from './photos.ts';
import { addListingAttachments, normalizeListingAttachments } from './attachments.ts';
import { sanitizeMandateDetails, sanitizePropertyProfile } from './propertyFeatures.ts';
import { sanitizeStatusDates } from './statusDates.ts';
import type {
  AgencyStore,
  Agent,
  AgentWeeklySummary,
  CalendarEvent,
  Listing,
  MilestoneNotification,
  MilestoneRule,
  PropertyStatus,
  PropertyType,
  PublicAgentContact,
  PublicCatalog,
  PublicListing,
  ReportingPeriod,
  Sale,
  SouthAfricanProvince,
  WeeklySummarySchedule,
} from './types.ts';
import { toPublicListings } from './agentAuth.ts';

const DEFAULT_LISTING_IMAGE =
  '/src/assets/images/prop_sandstone_villa_1795010217720.jpg';

const VALID_PROPERTY_TYPES: ReadonlySet<string> = new Set([
  'Residential',
  'Townhouse',
  'Commercial',
  'Estate',
  'Vacant Land',
]);

const VALID_PROPERTY_STATUSES: ReadonlySet<string> = new Set([
  'Available',
  'Under Offer',
  'Sold (Pending)',
  'Sold',
  'Withdrawn',
  'Mandate Cancelled',
  'Mandate Withdrawn',
  'Off-Market',
]);

const VALID_PROVINCES: ReadonlySet<string> = new Set([
  'Free State',
  'Gauteng',
  'Western Cape',
  'KwaZulu-Natal',
  'Eastern Cape',
  'Limpopo',
  'Mpumalanga',
  'North West',
  'Northern Cape',
]);

export function isSafeImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 500) return false;
  return (
    trimmed.startsWith('photo-doc://') ||
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

// ── Firestore REST API Value Parsers ─────────────────────────────────────────

export interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string | number;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

export interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}

export function parseFirestoreRestValue(val?: FirestoreRestValue): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val && typeof val.stringValue === 'string') return val.stringValue;
  if ('integerValue' in val && val.integerValue !== undefined) return Number(val.integerValue);
  if ('doubleValue' in val && val.doubleValue !== undefined) return Number(val.doubleValue);
  if ('booleanValue' in val && typeof val.booleanValue === 'boolean') return val.booleanValue;
  if ('timestampValue' in val && typeof val.timestampValue === 'string') return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const items = val.arrayValue?.values ?? [];
    return items.map((item) => parseFirestoreRestValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields ?? {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = parseFirestoreRestValue(v);
    }
    return out;
  }
  return undefined;
}

export function parseFirestoreRestFields(
  doc?: FirestoreRestDocument,
): Record<string, unknown> | null {
  if (!doc?.fields || typeof doc.fields !== 'object') return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    out[k] = parseFirestoreRestValue(v);
  }
  return out;
}

export function sanitizeListingRecord(raw: Record<string, unknown>): Listing | null {
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const address = typeof raw.address === 'string' ? raw.address.trim() : '';
  const suburb = typeof raw.suburb === 'string' ? raw.suburb.trim() : '';
  const agentId = typeof raw.agentId === 'string' ? raw.agentId.trim() : '';
  const askingPrice = Number(raw.askingPrice);

  if (
    !id ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(id) ||
    !title ||
    !address ||
    !suburb ||
    !agentId ||
    !Number.isFinite(askingPrice) ||
    askingPrice <= 0
  ) {
    return null;
  }

  const rawPhotos = Array.isArray(raw.photos)
    ? raw.photos.filter(isSafeImageUrl).slice(0, MAX_LISTING_PHOTOS)
    : [];
  const rawImage = isSafeImageUrl(raw.imageUrl) ? raw.imageUrl : undefined;
  const media = normalizeListingPhotos(rawImage, rawPhotos, DEFAULT_LISTING_IMAGE);

  const propertyType: PropertyType = VALID_PROPERTY_TYPES.has(String(raw.propertyType))
    ? (String(raw.propertyType) as PropertyType)
    : 'Residential';
  const status: PropertyStatus = VALID_PROPERTY_STATUSES.has(String(raw.status))
    ? (String(raw.status) as PropertyStatus)
    : 'Available';
  const province: SouthAfricanProvince | undefined =
    typeof raw.province === 'string' && VALID_PROVINCES.has(raw.province)
      ? (raw.province as SouthAfricanProvince)
      : undefined;

  const createdRaw =
    typeof raw.listedDate === 'string'
      ? raw.listedDate
      : typeof raw.createdAt === 'string'
        ? raw.createdAt
        : '2026-11-20';
  const createdAt = /^\d{4}-\d{2}-\d{2}$/.test(createdRaw.trim())
    ? createdRaw.trim()
    : '2026-11-20';

  const referenceCode =
    typeof raw.referenceCode === 'string' && raw.referenceCode.trim().length >= 2
      ? raw.referenceCode.trim().slice(0, 32)
      : 'MSP-401';
  const periodId =
    typeof raw.periodId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(raw.periodId.trim())
      ? raw.periodId.trim()
      : '2026-Q4';

  return {
    id,
    referenceCode,
    title: title.slice(0, 200),
    address: address.slice(0, 200),
    suburb: suburb.slice(0, 120),
    ...(province ? { province } : {}),
    ...(typeof raw.erfNumber === 'string' && raw.erfNumber.trim()
      ? { erfNumber: raw.erfNumber.trim().slice(0, 80) }
      : {}),
    propertyType,
    askingPrice,
    status,
    ...(sanitizeStatusDates(raw.statusDates)
      ? { statusDates: sanitizeStatusDates(raw.statusDates) }
      : {}),
    agentId: agentId.slice(0, 128),
    daysOnMarket: Math.max(0, Number(raw.daysOnMarket) || 0),
    inquiries: Math.max(0, Number(raw.inquiries) || 0),
    viewings: Math.max(0, Number(raw.viewings) || 0),
    imageUrl: media.imageUrl,
    photos: media.photos,
    ...(typeof raw.description === 'string' && raw.description.trim()
      ? { description: raw.description.trim().slice(0, 2500) }
      : {}),
    ...(typeof raw.attachmentUrl === 'string' && raw.attachmentUrl.trim()
      ? { attachmentUrl: raw.attachmentUrl.trim().slice(0, 500) }
      : {}),
    ...(normalizeListingAttachments(raw.attachments).length > 0
      ? { attachments: normalizeListingAttachments(raw.attachments) }
      : {}),
    ...(sanitizePropertyProfile(raw.propertyProfile)
      ? { propertyProfile: sanitizePropertyProfile(raw.propertyProfile) }
      : {}),
    ...(sanitizeMandateDetails(raw.mandateDetails)
      ? { mandateDetails: sanitizeMandateDetails(raw.mandateDetails) }
      : {}),
    createdAt,
    periodId,
  };
}

export function parseFirestoreRestListing(doc?: FirestoreRestDocument): Listing | null {
  const fields = parseFirestoreRestFields(doc);
  if (!fields) return null;
  return sanitizeListingRecord(fields);
}

export function parseFirestoreRestAgentContact(
  doc?: FirestoreRestDocument,
): PublicAgentContact | null {
  const fields = parseFirestoreRestFields(doc);
  if (!fields) return null;
  const id = typeof fields.id === 'string' ? fields.id.trim() : '';
  const name = typeof fields.name === 'string' ? fields.name.trim() : '';
  if (!id || !/^[a-zA-Z0-9_-]{1,128}$/.test(id) || !name) return null;
  return {
    id,
    name: name.slice(0, 120),
    role:
      typeof fields.role === 'string' && fields.role.trim()
        ? fields.role.trim().slice(0, 100)
        : 'Property Advisor',
    phone: typeof fields.phone === 'string' ? fields.phone.trim().slice(0, 40) : '',
    email: typeof fields.email === 'string' ? fields.email.trim().slice(0, 180) : '',
    active: fields.active !== undefined ? Boolean(fields.active) : true,
  };
}

// ── Non-Destructive Cold-Start & Live Merge Helpers ──────────────────────────

function isEphemeralUploadPhoto(url: string): boolean {
  return url.startsWith('/uploads/');
}

function choosePreferredMedia(local: Listing, cloud: Listing): {
  imageUrl: string;
  photos: string[];
} {
  const localPhotos = local.photos ?? [local.imageUrl];
  const cloudPhotos = cloud.photos ?? [cloud.imageUrl];
  const cloudHasPermanent = cloudPhotos.some((u) => u.startsWith('photo-doc://'));
  const localHasOnlyEphemeral = localPhotos.every(isEphemeralUploadPhoto);

  if (cloudHasPermanent && localHasOnlyEphemeral) {
    return { imageUrl: cloud.imageUrl, photos: cloudPhotos };
  }
  return {
    imageUrl: cloud.imageUrl || local.imageUrl,
    photos: cloudPhotos.length > 0 ? cloudPhotos : localPhotos,
  };
}

export interface ColdStartCloudData {
  initialized: boolean;
  listings: Listing[];
  agentContacts: PublicAgentContact[];
}

/**
 * Hydrates a fresh cold-started server store from Cloud Firestore's public collections.
 * When `isFreshSeed === true` and Cloud Firestore is initialized with listings, Cloud Firestore
 * is authoritative (preserving every manually added listing and respecting deletions).
 * When `isFreshSeed === false` (an existing local file already has runtime edits), merges
 * non-destructively so neither local manual additions nor cloud listings are ever lost.
 */
export function mergeColdStartStoreWithFirestore(
  baseStore: AgencyStore,
  cloud: ColdStartCloudData,
  options: { isFreshSeed: boolean },
): { store: AgencyStore; changed: boolean } {
  if (!cloud.initialized) {
    return { store: baseStore, changed: false };
  }

  let changed = false;

  // 1. Merge Agent Contacts (never strips server passwords, splits, or portalRole)
  const mergedAgents: Agent[] = baseStore.agents.map((existing) => {
    const cloudContact = cloud.agentContacts.find((c) => c.id === existing.id);
    if (!cloudContact) return existing;
    const next: Agent = {
      ...existing,
      name: cloudContact.name || existing.name,
      role: cloudContact.role || existing.role,
      phone: cloudContact.phone || existing.phone,
      email: cloudContact.email || existing.email,
      active: cloudContact.active,
    };
    if (
      next.name !== existing.name ||
      next.role !== existing.role ||
      next.phone !== existing.phone ||
      next.email !== existing.email ||
      next.active !== existing.active
    ) {
      changed = true;
    }
    return next;
  });

  const existingAgentIds = new Set(mergedAgents.map((a) => a.id));
  for (const contact of cloud.agentContacts) {
    if (!existingAgentIds.has(contact.id)) {
      mergedAgents.push({
        id: contact.id,
        name: contact.name,
        role: contact.role,
        email: contact.email,
        phone: contact.phone,
        commissionRatePct: 5,
        agencySplitPct: 50,
        periodTargetVolume: 1_500_000,
        active: contact.active,
        joinedAt: '2026-11-20',
      });
      existingAgentIds.add(contact.id);
      changed = true;
    }
  }

  // 2. Merge Listings
  let mergedListings: Listing[];
  if (options.isFreshSeed && cloud.listings.length > 0) {
    // Cloud Firestore is authoritative on a clean cold start
    mergedListings = [...cloud.listings];
    changed = true;
  } else {
    const byId = new Map<string, Listing>();
    for (const l of baseStore.listings) {
      byId.set(l.id, l);
    }
    for (const cloudListing of cloud.listings) {
      const existing = byId.get(cloudListing.id);
      if (!existing) {
        byId.set(cloudListing.id, cloudListing);
        changed = true;
      } else {
        const media = choosePreferredMedia(existing, cloudListing);
        const nextProfile = existing.propertyProfile ?? cloudListing.propertyProfile;
        const nextMandate = existing.mandateDetails ?? cloudListing.mandateDetails;
        const nextStatusDates = existing.statusDates ?? cloudListing.statusDates;
        if (
          media.imageUrl !== existing.imageUrl ||
          JSON.stringify(media.photos) !== JSON.stringify(existing.photos ?? []) ||
          nextProfile !== existing.propertyProfile ||
          nextMandate !== existing.mandateDetails ||
          nextStatusDates !== existing.statusDates
        ) {
          byId.set(cloudListing.id, {
            ...existing,
            imageUrl: media.imageUrl,
            photos: media.photos,
            ...(nextProfile ? { propertyProfile: nextProfile } : {}),
            ...(nextMandate ? { mandateDetails: nextMandate } : {}),
            ...(nextStatusDates ? { statusDates: nextStatusDates } : {}),
          });
          changed = true;
        }
      }
    }
    mergedListings = Array.from(byId.values());
  }

  // Sort newest first by createdAt then numeric referenceCode
  mergedListings.sort((a, b) => {
    const dateCmp = b.createdAt.localeCompare(a.createdAt);
    if (dateCmp !== 0) return dateCmp;
    const aRef = /^MSP-(\d+)$/i.exec(a.referenceCode.trim());
    const bRef = /^MSP-(\d+)$/i.exec(b.referenceCode.trim());
    if (aRef && bRef) return Number(bRef[1]) - Number(aRef[1]);
    return b.referenceCode.localeCompare(a.referenceCode);
  });

  return {
    store: {
      ...baseStore,
      agents: mergedAgents,
      listings: mergedListings,
    },
    changed,
  };
}

export interface CloudHydrationPayload {
  listings?: Listing[];
  agents?: Agent[];
  periods?: ReportingPeriod[];
  sales?: Sale[];
  milestoneRules?: MilestoneRule[];
  notifications?: MilestoneNotification[];
  weeklySummaries?: AgentWeeklySummary[];
  weeklySummarySchedule?: WeeklySummarySchedule;
  calendarEvents?: CalendarEvent[];
  deletedListingIds?: string[];
}

/**
 * Merges cloud records into the live running server store without EVER removing
 * locally added manual listings, agent passwords, activity logs, or client inquiries.
 */
export function mergeLiveServerWithCloud(
  serverStore: AgencyStore,
  cloud: CloudHydrationPayload,
  options: { isAdmin: boolean; actorAgentId: string },
): { store: AgencyStore; changed: boolean } {
  let changed = false;
  const deletedSet = new Set(cloud.deletedListingIds ?? []);

  // 1. Listings merge: keep all existing server listings (except explicitly deleted),
  //    add any cloud listings missing from server, and upgrade local ephemeral /uploads/
  //    photos to permanent photo-doc:// references when cloud has them.
  const listingMap = new Map<string, Listing>();
  for (const l of serverStore.listings) {
    const canDelete = options.isAdmin || l.agentId === options.actorAgentId;
    if (deletedSet.has(l.id) && canDelete) {
      changed = true;
    } else {
      listingMap.set(l.id, l);
    }
  }

  for (const rawCloudListing of cloud.listings ?? []) {
    const cloudListing = sanitizeListingRecord(
      rawCloudListing as unknown as Record<string, unknown>,
    );
    if (!cloudListing || deletedSet.has(cloudListing.id)) continue;

    const existing = listingMap.get(cloudListing.id);
    if (!existing) {
      listingMap.set(cloudListing.id, cloudListing);
      changed = true;
    } else {
      const canUpgrade =
        options.isAdmin || existing.agentId === options.actorAgentId;
      if (canUpgrade) {
        const localPhotos = existing.photos ?? [existing.imageUrl];
        const cloudPhotos = cloudListing.photos ?? [cloudListing.imageUrl];
        const hasCloudDocUpgrade =
          cloudPhotos.some((u) => u.startsWith('photo-doc://')) &&
          localPhotos.some((u) => u.startsWith('/uploads/'));
        const existingAtts = existing.attachments ?? [];
        const cloudAtts = cloudListing.attachments ?? [];
        const mergedAtts =
          cloudAtts.length > 0
            ? addListingAttachments(cloudAtts, existingAtts)
            : existingAtts;
        const attachmentsChanged =
          JSON.stringify(mergedAtts) !== JSON.stringify(existingAtts);
        const hydrateProfile = !existing.propertyProfile && Boolean(cloudListing.propertyProfile);
        const hydrateMandate = !existing.mandateDetails && Boolean(cloudListing.mandateDetails);
        const hydrateStatusDates = !existing.statusDates && Boolean(cloudListing.statusDates);
        if (hasCloudDocUpgrade || attachmentsChanged || hydrateProfile || hydrateMandate || hydrateStatusDates) {
          listingMap.set(cloudListing.id, {
            ...existing,
            ...(hasCloudDocUpgrade
              ? { imageUrl: cloudListing.imageUrl, photos: cloudPhotos }
              : {}),
            ...(mergedAtts.length > 0 ? { attachments: mergedAtts } : {}),
            ...(hydrateProfile ? { propertyProfile: cloudListing.propertyProfile } : {}),
            ...(hydrateMandate ? { mandateDetails: cloudListing.mandateDetails } : {}),
            ...(hydrateStatusDates ? { statusDates: cloudListing.statusDates } : {}),
          });
          changed = true;
        }
      }
    }
  }

  const nextListings = Array.from(listingMap.values()).sort((a, b) => {
    const dateCmp = b.createdAt.localeCompare(a.createdAt);
    if (dateCmp !== 0) return dateCmp;
    const aRef = /^MSP-(\d+)$/i.exec(a.referenceCode.trim());
    const bRef = /^MSP-(\d+)$/i.exec(b.referenceCode.trim());
    if (aRef && bRef) return Number(bRef[1]) - Number(aRef[1]);
    return b.referenceCode.localeCompare(a.referenceCode);
  });

  if (!options.isAdmin) {
    return {
      store: {
        ...serverStore,
        listings: nextListings,
      },
      changed,
    };
  }

  // 2. Admin-only full workspace hydration (never overwrites server passwords/roles/inquiries/activityLogs)
  const agentMap = new Map<string, Agent>(serverStore.agents.map((a) => [a.id, a]));
  for (const ca of cloud.agents ?? []) {
    if (!ca?.id || !ca?.name) continue;
    const existing = agentMap.get(ca.id);
    if (!existing) {
      agentMap.set(ca.id, ca);
      changed = true;
    } else {
      // Keep server-side assigned password & portalRole intact
      agentMap.set(ca.id, {
        ...existing,
        name: ca.name || existing.name,
        role: ca.role || existing.role,
        email: ca.email ?? existing.email,
        phone: ca.phone ?? existing.phone,
        ffcNumber: ca.ffcNumber ?? existing.ffcNumber,
        commissionRatePct: ca.commissionRatePct ?? existing.commissionRatePct,
        agencySplitPct: ca.agencySplitPct ?? existing.agencySplitPct,
        periodTargetVolume: ca.periodTargetVolume ?? existing.periodTargetVolume,
        active: ca.active !== undefined ? ca.active : existing.active,
        accessPassword: existing.accessPassword,
        portalRole: existing.portalRole,
      });
    }
  }

  const mergeById = <T extends { id: string }>(local: T[], incoming?: T[]): T[] => {
    if (!Array.isArray(incoming) || incoming.length === 0) return local;
    const map = new Map<string, T>(local.map((item) => [item.id, item]));
    for (const item of incoming) {
      if (item?.id && !map.has(item.id)) {
        map.set(item.id, item);
        changed = true;
      }
    }
    return Array.from(map.values());
  };

  return {
    store: {
      ...serverStore,
      listings: nextListings,
      agents: Array.from(agentMap.values()),
      periods: mergeById(serverStore.periods, cloud.periods),
      sales: mergeById(serverStore.sales, cloud.sales),
      milestoneRules: mergeById(serverStore.milestoneRules, cloud.milestoneRules),
      notifications: mergeById(serverStore.notifications, cloud.notifications),
      weeklySummaries: mergeById(serverStore.weeklySummaries, cloud.weeklySummaries),
      calendarEvents: mergeById(serverStore.calendarEvents ?? [], cloud.calendarEvents),
      weeklySummarySchedule:
        cloud.weeklySummarySchedule ?? serverStore.weeklySummarySchedule,
    },
    changed,
  };
}

/**
 * Combines the Express server public catalog and the real-time Cloud Firestore public catalog
 * so visitors always see every manually added listing from either source immediately.
 */
export function mergePublicCatalogs(
  serverCatalog: PublicCatalog,
  cloudCatalog: PublicCatalog | null,
  deletedListingIds: Iterable<string> = [],
): PublicCatalog {
  const excluded = new Set<string>(deletedListingIds);
  for (const id of serverCatalog.hiddenListingIds ?? []) {
    excluded.add(id);
  }
  for (const id of cloudCatalog?.hiddenListingIds ?? []) {
    excluded.add(id);
  }

  if (!cloudCatalog || cloudCatalog.listings.length === 0) {
    return {
      listings: toPublicListings(
        serverCatalog.listings.filter((l) => !excluded.has(l.id)),
      ),
      agents: serverCatalog.agents,
      hiddenListingIds: Array.from(excluded),
    };
  }

  const listingMap = new Map<string, PublicListing>();
  for (const l of cloudCatalog.listings) {
    if (!excluded.has(l.id)) {
      listingMap.set(l.id, l);
    }
  }
  for (const l of serverCatalog.listings) {
    if (excluded.has(l.id)) continue;
    const existing = listingMap.get(l.id);
    if (!existing) {
      listingMap.set(l.id, l);
    } else {
      // Keep the record with permanent photo-doc:// URLs if present
      const existingPhotos = existing.photos ?? [existing.imageUrl];
      const serverPhotos = l.photos ?? [l.imageUrl];
      const preferServer =
        serverPhotos.some((u) => u.startsWith('photo-doc://')) &&
        !existingPhotos.some((u) => u.startsWith('photo-doc://'));
      if (preferServer) {
        listingMap.set(l.id, l);
      }
    }
  }

  const agentMap = new Map<string, PublicAgentContact>();
  for (const a of serverCatalog.agents) {
    agentMap.set(a.id, a);
  }
  for (const a of cloudCatalog.agents) {
    agentMap.set(a.id, a);
  }

  return {
    listings: toPublicListings(Array.from(listingMap.values())),
    agents: Array.from(agentMap.values()),
    hiddenListingIds: Array.from(excluded),
  };
}

// ── Browser-Side Manual Listing Backup Outbox (Safety Net Before Cloud Save) ─

const PENDING_LISTINGS_KEY = 'msp_manual_listings_backup_v1';
const DELETED_LISTINGS_KEY = 'msp_deleted_listing_ids_v1';

export function loadPendingManualListings(): Listing[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PENDING_LISTINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => sanitizeListingRecord(item as Record<string, unknown>))
      .filter((item): item is Listing => item !== null);
  } catch {
    return [];
  }
}

export function savePendingManualListing(listing: Listing): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadPendingManualListings().filter((l) => l.id !== listing.id);
    const next = [listing, ...existing].slice(0, 60);
    window.localStorage.setItem(PENDING_LISTINGS_KEY, JSON.stringify(next));
    // If re-saved, remove from deleted list
    const deleted = getDeletedListingIds().filter((id) => id !== listing.id);
    window.localStorage.setItem(DELETED_LISTINGS_KEY, JSON.stringify(deleted));
  } catch {
    // Ignore storage quota errors
  }
}

export function removePendingManualListing(listingId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const next = loadPendingManualListings().filter((l) => l.id !== listingId);
    window.localStorage.setItem(PENDING_LISTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
}

export function getDeletedListingIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DELETED_LISTINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
  } catch {
    return [];
  }
}

export function recordDeletedListingId(listingId: string): void {
  if (typeof window === 'undefined') return;
  try {
    removePendingManualListing(listingId);
    const existing = getDeletedListingIds().filter((id) => id !== listingId);
    const next = [listingId, ...existing].slice(0, 100);
    window.localStorage.setItem(DELETED_LISTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
}
