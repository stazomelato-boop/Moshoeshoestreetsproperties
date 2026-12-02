import { MAX_LISTING_PHOTOS, normalizeListingPhotos } from './photos.ts';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_CLOUD_DATA_URL_LENGTH,
  MAX_ATTACHMENT_SERVER_BYTES,
  sanitizeAttachmentFilename,
} from './attachments.ts';
import {
  sanitizeMandateDetails,
  sanitizePropertyProfile,
} from './propertyFeatures.ts';
import { STATUS_DATE_FIELDS, sanitizeStatusDates } from './statusDates.ts';
import type {
  Agent,
  AgentWeeklySummary,
  CalendarEvent,
  CalendarEventType,
  Listing,
  ListingMandateDetails,
  MilestoneNotification,
  MilestoneRule,
  MilestoneTriggerType,
  NotificationTriggerType,
  PayoutStatus,
  PropertyStatus,
  PropertyType,
  ReportingPeriod,
  Sale,
  WeeklySummarySchedule,
} from './types.ts';

export const AGENCY_ID = 'moshoeshoe-street';
export const PUBLIC_VISIBILITY = 'public' as const;
export const ADMIN_EMAIL = 'stazomelato@gmail.com';
export const PHOTO_DOC_PREFIX = 'photo-doc://';
export const MAX_PHOTO_DATA_URL_LENGTH = 650_000;
export const DEFAULT_LISTING_IMAGE =
  '/src/assets/images/prop_sandstone_villa_1795010217720.jpg';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const DATE_STR_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_STR_REGEX = /^\d{2}:\d{2}$/;

const VALID_PROPERTY_TYPES: PropertyType[] = [
  'Residential',
  'Townhouse',
  'Commercial',
  'Estate',
  'Vacant Land',
];

const VALID_PROPERTY_STATUSES: PropertyStatus[] = [
  'Available',
  'Under Offer',
  'Sold (Pending)',
  'Sold',
  'Withdrawn',
  'Mandate Cancelled',
  'Mandate Withdrawn',
  'Off-Market',
];

const VALID_PAYOUT_STATUSES: PayoutStatus[] = ['Pending', 'Approved', 'Paid'];

const VALID_TRIGGER_TYPES: MilestoneTriggerType[] = [
  'AGENT_VOLUME_TARGET',
  'AGENT_SALES_COUNT',
  'FAST_CLOSE',
  'TEAM_PERIOD_TARGET',
  'SINGLE_DEAL_THRESHOLD',
];

const VALID_NOTIFICATION_TRIGGER_TYPES: NotificationTriggerType[] = [
  ...VALID_TRIGGER_TYPES,
  'MANDATE_EXPIRY',
];

const VALID_CALENDAR_TYPES: CalendarEventType[] = [
  'Viewing',
  'Valuation',
  'Handover',
  'Reminder',
];

export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && VALID_ID_REGEX.test(value);
}

export function isDateStr(value: unknown): value is string {
  return typeof value === 'string' && DATE_STR_REGEX.test(value);
}

export function isTimeStr(value: unknown): value is string {
  return typeof value === 'string' && TIME_STR_REGEX.test(value);
}

export function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 120);
  if (cleaned.length > 0 && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function clampText(raw: unknown, maxLen: number, fallback = ''): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  const resolved = str.length > 0 ? str : fallback;
  return resolved.slice(0, maxLen);
}

export function clampOptionalText(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

export function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function parsePhotoDocId(url: string | undefined): string | null {
  if (!url || !url.startsWith(PHOTO_DOC_PREFIX)) return null;
  const id = url.slice(PHOTO_DOC_PREFIX.length).trim();
  return isValidId(id) ? id : null;
}

export function buildPhotoDocRef(photoId: string): string {
  return `${PHOTO_DOC_PREFIX}${photoId}`;
}

export function computeNextListingReferenceCode(listings: Pick<Listing, 'referenceCode'>[]): string {
  let maxNum = 400;
  for (const listing of listings) {
    const match = /^MSP-(\d+)$/i.exec(listing.referenceCode.trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `MSP-${Math.max(maxNum + 1, 400 + listings.length + 1)}`;
}

export function buildWorkspaceSettingDoc(
  schedule: WeeklySummarySchedule,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  return stripUndefined({
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    initialized: true,
    scheduleEnabled: Boolean(schedule.enabled),
    scheduleDayOfWeek: Math.min(6, Math.max(0, Math.round(Number(schedule.dayOfWeek) || 0))),
    scheduleNextReleaseDate: isDateStr(schedule.nextReleaseDate)
      ? schedule.nextReleaseDate
      : '2026-11-27',
    scheduleLastReleasedAt: clampOptionalText(schedule.lastReleasedAt, 40),
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  });
}

export function buildPeriodDoc(
  period: ReportingPeriod,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  return stripUndefined({
    id: sanitizeId(period.id, 'period'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    label: clampText(period.label, 60, period.id),
    rangeLabel: clampText(period.rangeLabel, 80, period.label),
    teamTargetVolume: Math.max(1, Number(period.teamTargetVolume) || 1),
    isCurrent: period.isCurrent !== undefined ? Boolean(period.isCurrent) : undefined,
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  });
}

export function buildAgentDoc(
  agent: Agent,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  return stripUndefined({
    id: sanitizeId(agent.id, 'agent'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    name: clampText(agent.name, 120, 'Property Practitioner'),
    role: clampText(agent.role, 100, 'Property Practitioner'),
    email: clampText(agent.email, 180, ''),
    phone: clampText(agent.phone, 40, ''),
    ffcNumber: clampOptionalText(agent.ffcNumber, 64),
    commissionRatePct: Math.min(20, Math.max(0, Number(agent.commissionRatePct) || 0)),
    agencySplitPct: Math.min(100, Math.max(0, Number(agent.agencySplitPct) || 0)),
    periodTargetVolume: Math.max(0, Number(agent.periodTargetVolume) || 0),
    active: Boolean(agent.active),
    joinedAt: isDateStr(agent.joinedAt) ? agent.joinedAt : '2026-01-01',
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  });
}

export function buildAgentContactDoc(
  agent: Pick<Agent, 'id' | 'name' | 'role' | 'phone' | 'email' | 'active'>,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  return {
    id: sanitizeId(agent.id, 'agent'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    name: clampText(agent.name, 120, 'Property Practitioner'),
    role: clampText(agent.role, 100, 'Property Practitioner'),
    phone: clampText(agent.phone, 40, ''),
    email: clampText(agent.email, 180, ''),
    active: Boolean(agent.active),
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  };
}

export function buildListingDoc(
  listing: Listing,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  const media = normalizeListingPhotos(
    listing.imageUrl,
    listing.photos,
    DEFAULT_LISTING_IMAGE,
  );
  const safePhotos = media.photos
    .map((u) => u.trim().slice(0, 500))
    .filter((u) => u.length > 0)
    .slice(0, MAX_LISTING_PHOTOS);
  const finalPhotos = safePhotos.length > 0 ? safePhotos : [DEFAULT_LISTING_IMAGE];
  const propertyType: PropertyType = VALID_PROPERTY_TYPES.includes(listing.propertyType)
    ? listing.propertyType
    : 'Residential';
  const status: PropertyStatus = VALID_PROPERTY_STATUSES.includes(listing.status)
    ? listing.status
    : 'Available';

  const cleanProfile = sanitizePropertyProfile(listing.propertyProfile);
  const cleanStatusDates = sanitizeStatusDates(listing.statusDates);

  return stripUndefined({
    id: sanitizeId(listing.id, 'list'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    referenceCode: clampText(listing.referenceCode, 32, 'MSP-401'),
    title: clampText(listing.title, 200, 'Property Listing'),
    address: clampText(listing.address, 200, 'Address TBC'),
    suburb: clampText(listing.suburb, 120, 'Suburb TBC'),
    province: clampOptionalText(listing.province, 60),
    erfNumber: clampOptionalText(listing.erfNumber, 80),
    propertyType,
    askingPrice: Math.max(1, Number(listing.askingPrice) || 1),
    status,
    ...(cleanStatusDates ? { statusDates: cleanStatusDates } : {}),
    agentId: sanitizeId(listing.agentId, 'agent'),
    daysOnMarket: Math.max(0, Number(listing.daysOnMarket) || 0),
    inquiries: Math.max(0, Number(listing.inquiries) || 0),
    viewings: Math.max(0, Number(listing.viewings) || 0),
    imageUrl: finalPhotos[0],
    photos: finalPhotos,
    description: clampOptionalText(listing.description, 2500),
    attachmentUrl: clampOptionalText(listing.attachmentUrl, 500),
    ...(cleanProfile ? { propertyProfile: cleanProfile } : {}),
    listedDate: isDateStr(listing.createdAt) ? listing.createdAt : '2026-11-20',
    periodId: sanitizeId(listing.periodId, '2026-Q4'),
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  });
}

export function buildListingMandateDoc(
  listingId: string,
  agentId: string,
  mandateDetails: ListingMandateDetails,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  const clean = sanitizeMandateDetails(mandateDetails) ?? {};
  return stripUndefined({
    id: sanitizeId(listingId, 'list'),
    listingId: sanitizeId(listingId, 'list'),
    agentId: sanitizeId(agentId, 'agent'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    mandateSignedDate: clean.mandateSignedDate,
    mandateExpiryDate: clean.mandateExpiryDate,
    source: clean.source,
    mandateAgreement: clean.mandateAgreement,
    soleMandateStartDate: clean.soleMandateStartDate,
    soleMandateEndDate: clean.soleMandateEndDate,
    contacts: clean.contacts,
    coListingAgentIds: clean.coListingAgentIds,
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  });
}

export function buildListingPhotoDoc(
  photoId: string,
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp',
  dataUrl: string,
  uid: string,
  createdAt: unknown,
): Record<string, unknown> {
  return {
    id: sanitizeId(photoId, 'photo'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    mimeType,
    dataUrl,
    uploadedByUid: uid,
    createdAt,
  };
}

export function buildListingAttachmentDoc(
  params: {
    id: string;
    listingId: string;
    agentId: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
    uploadedAt: string;
  },
  uid: string,
  createdAt: unknown,
): Record<string, unknown> {
  return {
    id: sanitizeId(params.id, 'att'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    listingId: sanitizeId(params.listingId, 'pending'),
    agentId: sanitizeId(params.agentId, 'agent'),
    name: sanitizeAttachmentFilename(params.name).slice(0, 160),
    mimeType: params.mimeType,
    sizeBytes: Math.min(MAX_ATTACHMENT_SERVER_BYTES, Math.max(0, Math.round(Number(params.sizeBytes) || 0))),
    dataUrl: params.dataUrl,
    uploadedAt: clampText(params.uploadedAt, 40, new Date().toISOString()),
    uploadedByUid: uid,
    createdAt,
  };
}

export function buildSaleDoc(
  sale: Sale,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  const payoutStatus: PayoutStatus = VALID_PAYOUT_STATUSES.includes(sale.payoutStatus)
    ? sale.payoutStatus
    : 'Pending';

  return stripUndefined({
    id: sanitizeId(sale.id, 'sale'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    listingId: sanitizeId(sale.listingId, 'list'),
    listingTitle: clampText(sale.listingTitle, 200, 'Closed Property'),
    agentId: sanitizeId(sale.agentId, 'agent'),
    agentName: clampText(sale.agentName, 120, 'Property Practitioner'),
    salePrice: Math.max(1, Number(sale.salePrice) || 1),
    commissionRatePct: Math.min(25, Math.max(0.01, Number(sale.commissionRatePct) || 5)),
    agencySplitPct: Math.min(100, Math.max(0, Number(sale.agencySplitPct) || 0)),
    grossCommission: Math.max(0, Number(sale.grossCommission) || 0),
    agencyFee: Math.max(0, Number(sale.agencyFee) || 0),
    agentPayout: Math.max(0, Number(sale.agentPayout) || 0),
    saleDate: isDateStr(sale.saleDate) ? sale.saleDate : '2026-11-20',
    periodId: sanitizeId(sale.periodId, '2026-Q4'),
    daysToSell: Math.max(1, Number(sale.daysToSell) || 1),
    payoutStatus,
    payoutRef: clampOptionalText(sale.payoutRef, 80),
    paidAt: clampOptionalText(sale.paidAt, 20),
    notes: clampOptionalText(sale.notes, 1000),
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  });
}

export function buildMilestoneRuleDoc(
  rule: MilestoneRule,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  const triggerType: MilestoneTriggerType = VALID_TRIGGER_TYPES.includes(rule.triggerType)
    ? rule.triggerType
    : 'AGENT_VOLUME_TARGET';

  return {
    id: sanitizeId(rule.id, 'rule'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    title: clampText(rule.title, 150, 'Milestone Rule'),
    description: clampText(rule.description, 500, rule.title || 'Milestone rule'),
    triggerType,
    threshold: Math.max(1, Number(rule.threshold) || 1),
    incentiveNote: clampText(rule.incentiveNote, 200, ''),
    enabled: Boolean(rule.enabled),
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  };
}

export function buildNotificationDoc(
  notif: MilestoneNotification,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  const triggerType: NotificationTriggerType = VALID_NOTIFICATION_TRIGGER_TYPES.includes(
    notif.triggerType,
  )
    ? notif.triggerType
    : 'AGENT_VOLUME_TARGET';

  return stripUndefined({
    id: sanitizeId(notif.id, 'notif'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    ruleId: sanitizeId(notif.ruleId, 'rule'),
    ruleTitle: clampText(notif.ruleTitle, 150, 'Milestone Achieved'),
    triggerType,
    periodId: sanitizeId(notif.periodId, '2026-Q4'),
    agentId: clampOptionalText(notif.agentId, 128),
    agentName: clampOptionalText(notif.agentName, 120),
    listingId: clampOptionalText(notif.listingId, 128),
    saleId: clampOptionalText(notif.saleId, 128),
    message: clampText(notif.message, 500, 'Milestone achieved.'),
    incentiveNote: clampText(notif.incentiveNote, 200, ''),
    achievedAt: clampText(notif.achievedAt, 40, new Date().toISOString()),
    read: Boolean(notif.read),
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  });
}

export function buildWeeklySummaryDoc(
  summary: AgentWeeklySummary,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  const safeEntries = summary.entries.slice(0, 50).map((e) => ({
    listingId: sanitizeId(e.listingId, 'list'),
    inquiries: Math.max(0, Number(e.inquiries) || 0),
    viewings: Math.max(0, Number(e.viewings) || 0),
    daysOnMarket: Math.max(0, Number(e.daysOnMarket) || 0),
  }));

  return stripUndefined({
    id: sanitizeId(summary.id, 'ws'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    periodId: sanitizeId(summary.periodId, '2026-Q4'),
    agentId: sanitizeId(summary.agentId, 'agent'),
    agentName: clampText(summary.agentName, 120, 'Property Practitioner'),
    weekEnding: isDateStr(summary.weekEnding) ? summary.weekEnding : '2026-11-20',
    weekLabel: clampText(summary.weekLabel, 80, `Week ending ${summary.weekEnding}`),
    entries: safeEntries,
    notes: clampOptionalText(summary.notes, 1000),
    publishedAt: clampText(summary.publishedAt, 40, new Date().toISOString()),
    source: summary.source === 'scheduled' ? 'scheduled' : 'manual',
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  });
}

export function buildCalendarEventDoc(
  event: CalendarEvent,
  uid: string,
  timestamps: { createdAt: unknown; updatedAt: unknown },
): Record<string, unknown> {
  const eventType: CalendarEventType = VALID_CALENDAR_TYPES.includes(event.type)
    ? event.type
    : 'Viewing';

  return stripUndefined({
    id: sanitizeId(event.id, 'cal'),
    agencyId: AGENCY_ID,
    visibility: PUBLIC_VISIBILITY,
    title: clampText(event.title, 160, 'Agency Appointment'),
    date: isDateStr(event.date) ? event.date : '2026-11-20',
    time: isTimeStr(event.time) ? event.time : '09:00',
    type: eventType,
    listingId: clampOptionalText(event.listingId, 128),
    agentId: clampOptionalText(event.agentId, 128),
    notes: clampOptionalText(event.notes, 1000),
    completed: Boolean(event.completed),
    eventCreatedAt: clampText(event.createdAt, 40, new Date().toISOString()),
    updatedByUid: uid,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  });
}

// ── Security Rule Mirror Validator (used by unit tests & pre-flight checks) ──
export function validateListingDocShape(
  data: Record<string, unknown>,
  authUid: string,
): { ok: boolean; reason?: string } {
  const required = [
    'id', 'agencyId', 'visibility', 'referenceCode', 'title', 'address',
    'suburb', 'propertyType', 'askingPrice', 'status', 'agentId',
    'daysOnMarket', 'inquiries', 'viewings', 'imageUrl', 'listedDate',
    'periodId', 'updatedByUid', 'createdAt', 'updatedAt',
  ];
  const allowed = new Set([
    ...required,
    'province', 'erfNumber', 'statusDates', 'photos', 'description', 'attachmentUrl', 'propertyProfile',
  ]);
  for (const key of required) {
    if (!(key in data)) return { ok: false, reason: `Missing required field: ${key}` };
  }
  for (const key of Object.keys(data)) {
    if (!allowed.has(key)) return { ok: false, reason: `Unexpected field: ${key}` };
  }
  if (!isValidId(data.id)) return { ok: false, reason: 'Invalid id' };
  if (data.agencyId !== AGENCY_ID || data.visibility !== PUBLIC_VISIBILITY) {
    return { ok: false, reason: 'Invalid agencyId or visibility' };
  }
  if (typeof data.askingPrice !== 'number' || data.askingPrice <= 0) {
    return { ok: false, reason: 'askingPrice must be > 0' };
  }
  if (!VALID_PROPERTY_TYPES.includes(data.propertyType as PropertyType)) {
    return { ok: false, reason: 'Invalid propertyType' };
  }
  if (!VALID_PROPERTY_STATUSES.includes(data.status as PropertyStatus)) {
    return { ok: false, reason: 'Invalid status' };
  }
  if ('statusDates' in data) {
    if (!data.statusDates || typeof data.statusDates !== 'object' || Array.isArray(data.statusDates)) {
      return { ok: false, reason: 'Invalid statusDates object' };
    }
    const allowedDateKeys = new Set<string>(STATUS_DATE_FIELDS.map((f) => f.key));
    for (const [k, v] of Object.entries(data.statusDates as Record<string, unknown>)) {
      if (!allowedDateKeys.has(k)) {
        return { ok: false, reason: `Unexpected statusDates key: ${k}` };
      }
      if (!isDateStr(v)) {
        return { ok: false, reason: `Invalid statusDates value for ${k}` };
      }
    }
  }
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 200) {
    return { ok: false, reason: 'Invalid title length' };
  }
  if (typeof data.imageUrl !== 'string' || data.imageUrl.length < 1 || data.imageUrl.length > 500) {
    return { ok: false, reason: 'Invalid imageUrl length' };
  }
  if ('photos' in data) {
    if (
      !Array.isArray(data.photos) ||
      data.photos.length < 1 ||
      data.photos.length > MAX_LISTING_PHOTOS ||
      typeof data.photos[0] !== 'string' ||
      data.photos[0].length < 1 ||
      data.photos[0].length > 500
    ) {
      return { ok: false, reason: 'Invalid photos list' };
    }
  }
  if (!isDateStr(data.listedDate)) return { ok: false, reason: 'Invalid listedDate' };
  if (data.updatedByUid !== authUid) return { ok: false, reason: 'updatedByUid mismatch' };
  return { ok: true };
}

export function validateAgentDocShape(
  data: Record<string, unknown>,
  authUid: string,
): { ok: boolean; reason?: string } {
  const required = [
    'id', 'agencyId', 'visibility', 'name', 'role', 'email', 'phone',
    'commissionRatePct', 'agencySplitPct', 'periodTargetVolume',
    'active', 'joinedAt', 'updatedByUid', 'createdAt', 'updatedAt',
  ];
  const allowed = new Set([...required, 'ffcNumber']);
  for (const key of required) {
    if (!(key in data)) return { ok: false, reason: `Missing required field: ${key}` };
  }
  for (const key of Object.keys(data)) {
    if (!allowed.has(key)) return { ok: false, reason: `Unexpected field: ${key}` };
  }
  if (!isValidId(data.id)) return { ok: false, reason: 'Invalid id' };
  if (data.agencyId !== AGENCY_ID || data.visibility !== PUBLIC_VISIBILITY) {
    return { ok: false, reason: 'Invalid agencyId or visibility' };
  }
  if (typeof data.name !== 'string' || data.name.length < 1 || data.name.length > 120) {
    return { ok: false, reason: 'Invalid name' };
  }
  if (typeof data.commissionRatePct !== 'number' || data.commissionRatePct < 0 || data.commissionRatePct > 20) {
    return { ok: false, reason: 'Invalid commissionRatePct' };
  }
  if (typeof data.agencySplitPct !== 'number' || data.agencySplitPct < 0 || data.agencySplitPct > 100) {
    return { ok: false, reason: 'Invalid agencySplitPct' };
  }
  if (typeof data.periodTargetVolume !== 'number' || data.periodTargetVolume < 0) {
    return { ok: false, reason: 'Invalid periodTargetVolume' };
  }
  if (!isDateStr(data.joinedAt)) return { ok: false, reason: 'Invalid joinedAt' };
  if (data.updatedByUid !== authUid) return { ok: false, reason: 'updatedByUid mismatch' };
  return { ok: true };
}

export function validateListingPhotoDocShape(
  data: Record<string, unknown>,
  authUid: string,
): { ok: boolean; reason?: string } {
  const required = [
    'id', 'agencyId', 'visibility', 'mimeType', 'dataUrl', 'uploadedByUid', 'createdAt',
  ];
  const allowed = new Set(required);
  for (const key of required) {
    if (!(key in data)) return { ok: false, reason: `Missing required field: ${key}` };
  }
  for (const key of Object.keys(data)) {
    if (!allowed.has(key)) return { ok: false, reason: `Unexpected field: ${key}` };
  }
  if (!isValidId(data.id)) return { ok: false, reason: 'Invalid id' };
  if (data.agencyId !== AGENCY_ID || data.visibility !== PUBLIC_VISIBILITY) {
    return { ok: false, reason: 'Invalid agencyId or visibility' };
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(String(data.mimeType))) {
    return { ok: false, reason: 'Invalid mimeType' };
  }
  if (
    typeof data.dataUrl !== 'string' ||
    data.dataUrl.length < 20 ||
    data.dataUrl.length > MAX_PHOTO_DATA_URL_LENGTH
  ) {
    return { ok: false, reason: 'Invalid dataUrl size' };
  }
  if (data.uploadedByUid !== authUid) return { ok: false, reason: 'uploadedByUid mismatch' };
  return { ok: true };
}

export function validateListingAttachmentDocShape(
  data: Record<string, unknown>,
  authUid: string,
): { ok: boolean; reason?: string } {
  const required = [
    'id', 'agencyId', 'visibility', 'listingId', 'agentId', 'name',
    'mimeType', 'sizeBytes', 'dataUrl', 'uploadedAt', 'uploadedByUid', 'createdAt',
  ];
  const allowed = new Set(required);
  for (const key of required) {
    if (!(key in data)) return { ok: false, reason: `Missing required field: ${key}` };
  }
  for (const key of Object.keys(data)) {
    if (!allowed.has(key)) return { ok: false, reason: `Unexpected field: ${key}` };
  }
  if (!isValidId(data.id)) return { ok: false, reason: 'Invalid id' };
  if (data.agencyId !== AGENCY_ID || data.visibility !== PUBLIC_VISIBILITY) {
    return { ok: false, reason: 'Invalid agencyId or visibility' };
  }
  if (!isValidId(data.listingId) || !isValidId(data.agentId)) {
    return { ok: false, reason: 'Invalid listingId or agentId' };
  }
  if (typeof data.name !== 'string' || data.name.length < 1 || data.name.length > 160) {
    return { ok: false, reason: 'Invalid attachment name' };
  }
  if (!(ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(String(data.mimeType))) {
    return { ok: false, reason: 'Disallowed attachment mimeType' };
  }
  if (typeof data.sizeBytes !== 'number' || data.sizeBytes < 0 || data.sizeBytes > MAX_ATTACHMENT_SERVER_BYTES) {
    return { ok: false, reason: 'Invalid sizeBytes' };
  }
  if (
    typeof data.dataUrl !== 'string' ||
    data.dataUrl.length < 10 ||
    data.dataUrl.length > MAX_ATTACHMENT_CLOUD_DATA_URL_LENGTH
  ) {
    return { ok: false, reason: 'Invalid attachment dataUrl size' };
  }
  if (data.uploadedByUid !== authUid) return { ok: false, reason: 'uploadedByUid mismatch' };
  return { ok: true };
}

export function validateListingMandateDocShape(
  data: Record<string, unknown>,
  authUid: string,
): { ok: boolean; reason?: string } {
  const required = [
    'id', 'listingId', 'agentId', 'agencyId', 'visibility',
    'updatedByUid', 'createdAt', 'updatedAt',
  ];
  const allowed = new Set([
    ...required,
    'mandateSignedDate', 'mandateExpiryDate', 'source', 'mandateAgreement',
    'soleMandateStartDate', 'soleMandateEndDate', 'contacts', 'coListingAgentIds',
  ]);
  for (const key of required) {
    if (!(key in data)) return { ok: false, reason: `Missing required field: ${key}` };
  }
  for (const key of Object.keys(data)) {
    if (!allowed.has(key)) return { ok: false, reason: `Unexpected field: ${key}` };
  }
  if (!isValidId(data.id) || !isValidId(data.listingId) || !isValidId(data.agentId)) {
    return { ok: false, reason: 'Invalid id/listingId/agentId' };
  }
  if (data.id !== data.listingId) {
    return { ok: false, reason: 'id must match listingId' };
  }
  if (data.agencyId !== AGENCY_ID || data.visibility !== PUBLIC_VISIBILITY) {
    return { ok: false, reason: 'Invalid agencyId or visibility' };
  }
  if ('contacts' in data && (!Array.isArray(data.contacts) || data.contacts.length > 10)) {
    return { ok: false, reason: 'Invalid contacts array' };
  }
  if (
    'coListingAgentIds' in data &&
    (!Array.isArray(data.coListingAgentIds) || data.coListingAgentIds.length > 5)
  ) {
    return { ok: false, reason: 'Invalid coListingAgentIds array' };
  }
  if (data.updatedByUid !== authUid) return { ok: false, reason: 'updatedByUid mismatch' };
  return { ok: true };
}

