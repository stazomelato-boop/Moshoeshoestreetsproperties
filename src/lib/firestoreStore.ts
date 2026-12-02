import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  ADMIN_EMAIL,
  AGENCY_ID,
  DEFAULT_LISTING_IMAGE,
  MAX_PHOTO_DATA_URL_LENGTH,
  PUBLIC_VISIBILITY,
  buildAgentContactDoc,
  buildAgentDoc,
  buildCalendarEventDoc,
  buildListingAttachmentDoc,
  buildListingDoc,
  buildListingMandateDoc,
  buildListingPhotoDoc,
  buildMilestoneRuleDoc,
  buildNotificationDoc,
  buildPeriodDoc,
  buildPhotoDocRef,
  buildSaleDoc,
  buildWeeklySummaryDoc,
  buildWorkspaceSettingDoc,
  clampOptionalText,
  clampText,
  computeNextListingReferenceCode,
  sanitizeId,
  stripUndefined,
} from './firestoreRulesHelpers';
import {
  sanitizeMandateDetails,
  sanitizePropertyProfile,
} from './propertyFeatures';
import { applyStatusDateChange, sanitizeStatusDates } from './statusDates';
import {
  MAX_ATTACHMENT_CLOUD_DATA_URL_LENGTH,
  MAX_LISTING_ATTACHMENTS,
  addListingAttachments,
  buildAttachmentDocRef,
  inferAttachmentMimeType,
  parseAttachmentDocId,
  sanitizeAttachmentFilename,
} from './attachments';
import { toPublicListings } from './agentAuth';
import {
  calculateCommissionBreakdown,
  evaluateMilestonesForSale,
  formatWeekLabel,
  getCalendarDaysBetween,
  getNextReleaseDateAfter,
  getQuarterInfoForDate,
  getSastDateString,
  syncListingsMarketAge,
  syncPeriodsToCalendar,
} from './metrics';
import { preparePhotoDataUrl } from './imageUpload';
import { MAX_LISTING_PHOTOS, normalizeListingPhotos } from './photos';
import {
  NON_PUBLIC_PROPERTY_STATUSES,
  type AgencyStore,
  type Agent,
  type AgentWeeklySummary,
  type CalendarEvent,
  type CalendarEventType,
  type Listing,
  type ListingAttachment,
  type MilestoneNotification,
  type MilestoneRule,
  type PayoutStatus,
  type PublicAgentContact,
  type PublicCatalog,
  type ReportingPeriod,
  type Sale,
  type WeeklySummarySchedule,
} from './types';

function agencyQuery(colName: string) {
  return query(
    collection(db, colName),
    where('agencyId', '==', AGENCY_ID),
    where('visibility', '==', PUBLIC_VISIBILITY),
  );
}

// ── Document Mappers (Firestore -> App Types) ────────────────────────────────
function mapPeriodDoc(data: DocumentData): ReportingPeriod {
  return {
    id: String(data.id),
    label: String(data.label),
    rangeLabel: String(data.rangeLabel),
    teamTargetVolume: Number(data.teamTargetVolume) || 0,
    isCurrent: Boolean(data.isCurrent),
  };
}

function mapAgentDoc(data: DocumentData): Agent {
  return {
    id: String(data.id),
    name: String(data.name),
    role: String(data.role),
    email: String(data.email ?? ''),
    phone: String(data.phone ?? ''),
    ...(data.ffcNumber ? { ffcNumber: String(data.ffcNumber) } : {}),
    commissionRatePct: Number(data.commissionRatePct) || 0,
    agencySplitPct: Number(data.agencySplitPct) || 0,
    periodTargetVolume: Number(data.periodTargetVolume) || 0,
    active: Boolean(data.active),
    joinedAt: String(data.joinedAt ?? '2026-01-01'),
  };
}

function mapListingDoc(data: DocumentData): Listing {
  const photos = Array.isArray(data.photos)
    ? data.photos.filter((p): p is string => typeof p === 'string' && p.length > 0)
    : undefined;
  return {
    id: String(data.id),
    referenceCode: String(data.referenceCode),
    title: String(data.title),
    address: String(data.address),
    suburb: String(data.suburb),
    ...(data.province ? { province: data.province as Listing['province'] } : {}),
    ...(data.erfNumber ? { erfNumber: String(data.erfNumber) } : {}),
    propertyType: data.propertyType as Listing['propertyType'],
    askingPrice: Number(data.askingPrice) || 0,
    status: data.status as Listing['status'],
    ...(sanitizeStatusDates(data.statusDates)
      ? { statusDates: sanitizeStatusDates(data.statusDates) }
      : {}),
    agentId: String(data.agentId),
    daysOnMarket: Number(data.daysOnMarket) || 0,
    inquiries: Number(data.inquiries) || 0,
    viewings: Number(data.viewings) || 0,
    imageUrl: String(data.imageUrl || DEFAULT_LISTING_IMAGE),
    ...(photos && photos.length > 0 ? { photos } : {}),
    ...(data.description ? { description: String(data.description) } : {}),
    ...(data.attachmentUrl ? { attachmentUrl: String(data.attachmentUrl) } : {}),
    ...(sanitizePropertyProfile(data.propertyProfile)
      ? { propertyProfile: sanitizePropertyProfile(data.propertyProfile) }
      : {}),
    createdAt: String(data.listedDate ?? '2026-11-20'),
    periodId: String(data.periodId),
  };
}

function mapSaleDoc(data: DocumentData): Sale {
  return {
    id: String(data.id),
    listingId: String(data.listingId),
    listingTitle: String(data.listingTitle),
    agentId: String(data.agentId),
    agentName: String(data.agentName),
    salePrice: Number(data.salePrice) || 0,
    commissionRatePct: Number(data.commissionRatePct) || 0,
    agencySplitPct: Number(data.agencySplitPct) || 0,
    grossCommission: Number(data.grossCommission) || 0,
    agencyFee: Number(data.agencyFee) || 0,
    agentPayout: Number(data.agentPayout) || 0,
    saleDate: String(data.saleDate),
    periodId: String(data.periodId),
    daysToSell: Number(data.daysToSell) || 1,
    payoutStatus: data.payoutStatus as PayoutStatus,
    ...(data.payoutRef ? { payoutRef: String(data.payoutRef) } : {}),
    ...(data.paidAt ? { paidAt: String(data.paidAt) } : {}),
    ...(data.notes ? { notes: String(data.notes) } : {}),
  };
}

function mapMilestoneRuleDoc(data: DocumentData): MilestoneRule {
  return {
    id: String(data.id),
    title: String(data.title),
    description: String(data.description),
    triggerType: data.triggerType as MilestoneRule['triggerType'],
    threshold: Number(data.threshold) || 0,
    incentiveNote: String(data.incentiveNote ?? ''),
    enabled: Boolean(data.enabled),
  };
}

function mapNotificationDoc(data: DocumentData): MilestoneNotification {
  return {
    id: String(data.id),
    ruleId: String(data.ruleId),
    ruleTitle: String(data.ruleTitle),
    triggerType: data.triggerType as MilestoneNotification['triggerType'],
    periodId: String(data.periodId),
    ...(data.agentId ? { agentId: String(data.agentId) } : {}),
    ...(data.agentName ? { agentName: String(data.agentName) } : {}),
    ...(data.listingId ? { listingId: String(data.listingId) } : {}),
    ...(data.saleId ? { saleId: String(data.saleId) } : {}),
    message: String(data.message),
    incentiveNote: String(data.incentiveNote ?? ''),
    achievedAt: String(data.achievedAt),
    read: Boolean(data.read),
  };
}

function mapWeeklySummaryDoc(data: DocumentData): AgentWeeklySummary {
  const entries = Array.isArray(data.entries)
    ? data.entries.map((e: DocumentData) => ({
        listingId: String(e.listingId ?? ''),
        inquiries: Number(e.inquiries) || 0,
        viewings: Number(e.viewings) || 0,
        daysOnMarket: Number(e.daysOnMarket) || 0,
      }))
    : [];
  return {
    id: String(data.id),
    periodId: String(data.periodId),
    agentId: String(data.agentId),
    agentName: String(data.agentName),
    weekEnding: String(data.weekEnding),
    weekLabel: String(data.weekLabel),
    entries,
    ...(data.notes ? { notes: String(data.notes) } : {}),
    publishedAt: String(data.publishedAt),
    source: data.source === 'scheduled' ? 'scheduled' : 'manual',
  };
}

function mapCalendarEventDoc(data: DocumentData): CalendarEvent {
  return {
    id: String(data.id),
    title: String(data.title),
    date: String(data.date),
    time: String(data.time),
    type: data.type as CalendarEventType,
    ...(data.listingId ? { listingId: String(data.listingId) } : {}),
    ...(data.agentId ? { agentId: String(data.agentId) } : {}),
    ...(data.notes ? { notes: String(data.notes) } : {}),
    completed: Boolean(data.completed),
    createdAt: String(data.eventCreatedAt ?? new Date().toISOString()),
  };
}

function mapScheduleFromSetting(data: DocumentData | null): WeeklySummarySchedule {
  const todayStr = getSastDateString();
  if (!data) {
    return {
      enabled: true,
      dayOfWeek: 5,
      nextReleaseDate: getNextReleaseDateAfter(5, todayStr, true),
    };
  }
  return {
    enabled: Boolean(data.scheduleEnabled),
    dayOfWeek: Number(data.scheduleDayOfWeek ?? 5),
    nextReleaseDate: String(
      data.scheduleNextReleaseDate ?? getNextReleaseDateAfter(5, todayStr, true),
    ),
    ...(data.scheduleLastReleasedAt
      ? { lastReleasedAt: String(data.scheduleLastReleasedAt) }
      : {}),
  };
}

function mapAgentContactDoc(data: DocumentData): PublicAgentContact {
  return {
    id: String(data.id),
    name: String(data.name),
    role: String(data.role),
    phone: String(data.phone ?? ''),
    email: String(data.email ?? ''),
    active: Boolean(data.active),
  };
}

// ── Real-Time Public Client Catalog Subscription (Houses & Listing Agents Only) ──
export interface PublicCatalogSubscriptionCallbacks {
  onCatalogUpdate: (catalog: PublicCatalog) => void;
  onError?: (err: Error) => void;
}

export function subscribeToPublicCatalog(
  callbacks: PublicCatalogSubscriptionCallbacks,
): () => void {
  const state = {
    initialized: false,
    listings: [] as Listing[],
    agents: [] as PublicAgentContact[],
    loaded: {
      settings: false,
      listings: false,
      agentContacts: false,
    },
  };

  const emitIfReady = () => {
    if (!state.loaded.settings || !state.loaded.listings || !state.loaded.agentContacts) {
      return;
    }
    if (!state.initialized || state.listings.length === 0) {
      return;
    }
    callbacks.onCatalogUpdate({
      listings: toPublicListings(state.listings),
      agents: state.agents,
      hiddenListingIds: state.listings
        .filter((l) => NON_PUBLIC_PROPERTY_STATUSES.has(l.status))
        .map((l) => l.id),
    });
  };

  const unsubscribers = [
    onSnapshot(
      doc(db, 'settings', 'workspace'),
      (snap) => {
        state.loaded.settings = true;
        state.initialized = snap.exists() && Boolean(snap.data()?.initialized);
        emitIfReady();
      },
      (err) => {
        callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
      },
    ),
    onSnapshot(
      agencyQuery('listings'),
      (snap) => {
        state.loaded.listings = true;
        state.listings = snap.docs.map((d) => mapListingDoc(d.data()));
        emitIfReady();
      },
      (err) => {
        callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
      },
    ),
    onSnapshot(
      agencyQuery('agent_contacts'),
      (snap) => {
        state.loaded.agentContacts = true;
        state.agents = snap.docs.map((d) => mapAgentContactDoc(d.data()));
        emitIfReady();
      },
      (err) => {
        callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
      },
    ),
  ];

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}

// ── Real-Time Private Agency Workspace Subscription (Verified Staff Only) ────
export interface WorkspaceSubscriptionCallbacks {
  onStoreUpdate: (store: AgencyStore) => void;
  onCloudStateChange: (state: {
    connected: boolean;
    initialized: boolean;
  }) => void;
  onError: (err: Error) => void;
}

export function subscribeToAgencyWorkspace(
  callbacks: WorkspaceSubscriptionCallbacks,
): () => void {
  const state = {
    settingsLoaded: false,
    initialized: false,
    schedule: mapScheduleFromSetting(null),
    periods: [] as ReportingPeriod[],
    agents: [] as Agent[],
    listings: [] as Listing[],
    sales: [] as Sale[],
    milestoneRules: [] as MilestoneRule[],
    notifications: [] as MilestoneNotification[],
    weeklySummaries: [] as AgentWeeklySummary[],
    calendarEvents: [] as CalendarEvent[],
    loadedFlags: {
      settings: false,
      periods: false,
      agents: false,
      listings: false,
      sales: false,
      milestoneRules: false,
      notifications: false,
      weeklySummaries: false,
      calendarEvents: false,
    },
  };

  const emitIfReady = () => {
    const allLoaded = Object.values(state.loadedFlags).every(Boolean);
    if (!allLoaded) return;

    callbacks.onCloudStateChange({
      connected: true,
      initialized: state.initialized,
    });

    if (!state.initialized) return;

    const now = new Date();
    const todayStr = getSastDateString(now);
    const syncedPeriods = syncPeriodsToCalendar(state.periods, now).periods;
    const syncedListings = syncListingsMarketAge(state.listings, todayStr).listings;

    const sortedPeriods = [...syncedPeriods].sort((a, b) => b.id.localeCompare(a.id));
    const sortedAgents = [...state.agents].sort((a, b) => {
      const aNum = /^agent-(\d+)$/.exec(a.id);
      const bNum = /^agent-(\d+)$/.exec(b.id);
      if (aNum && bNum) return Number(aNum[1]) - Number(bNum[1]);
      if (aNum) return -1;
      if (bNum) return 1;
      return a.joinedAt.localeCompare(b.joinedAt) || a.name.localeCompare(b.name);
    });
    const sortedListings = [...syncedListings].sort((a, b) => {
      const dateCmp = b.createdAt.localeCompare(a.createdAt);
      if (dateCmp !== 0) return dateCmp;
      return b.referenceCode.localeCompare(a.referenceCode);
    });
    const sortedSales = [...state.sales].sort((a, b) =>
      b.saleDate.localeCompare(a.saleDate) || b.id.localeCompare(a.id),
    );
    const sortedNotifications = [...state.notifications].sort((a, b) =>
      b.achievedAt.localeCompare(a.achievedAt),
    );
    const sortedSummaries = [...state.weeklySummaries].sort(
      (a, b) =>
        b.weekEnding.localeCompare(a.weekEnding) ||
        b.publishedAt.localeCompare(a.publishedAt),
    );
    const sortedEvents = [...state.calendarEvents].sort(
      (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time),
    );

    callbacks.onStoreUpdate({
      periods: sortedPeriods,
      agents: sortedAgents,
      listings: sortedListings,
      sales: sortedSales,
      milestoneRules: state.milestoneRules,
      notifications: sortedNotifications,
      weeklySummaries: sortedSummaries,
      weeklySummarySchedule: state.schedule,
      calendarEvents: sortedEvents,
    });
  };

  const reportListenerError = (
    err: unknown,
    op: OperationType,
    path: string,
  ) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      callbacks.onError(
        wrapped instanceof Error ? wrapped : new Error(String(wrapped)),
      );
    }
  };

  const unsubscribers = [
    onSnapshot(
      doc(db, 'settings', 'workspace'),
      (snap) => {
        state.loadedFlags.settings = true;
        state.settingsLoaded = true;
        if (snap.exists()) {
          const data = snap.data();
          state.initialized = Boolean(data.initialized);
          state.schedule = mapScheduleFromSetting(data);
        } else {
          state.initialized = false;
        }
        emitIfReady();
      },
      (err) => reportListenerError(err, OperationType.GET, 'settings/workspace'),
    ),

    onSnapshot(
      agencyQuery('periods'),
      (snap) => {
        state.loadedFlags.periods = true;
        state.periods = snap.docs.map((d) => mapPeriodDoc(d.data()));
        emitIfReady();
      },
      (err) => reportListenerError(err, OperationType.LIST, 'periods'),
    ),

    onSnapshot(
      agencyQuery('agents'),
      (snap) => {
        state.loadedFlags.agents = true;
        state.agents = snap.docs.map((d) => mapAgentDoc(d.data()));
        emitIfReady();
      },
      (err) => reportListenerError(err, OperationType.LIST, 'agents'),
    ),

    onSnapshot(
      agencyQuery('listings'),
      (snap) => {
        state.loadedFlags.listings = true;
        state.listings = snap.docs.map((d) => mapListingDoc(d.data()));
        emitIfReady();
      },
      (err) => reportListenerError(err, OperationType.LIST, 'listings'),
    ),

    onSnapshot(
      agencyQuery('sales'),
      (snap) => {
        state.loadedFlags.sales = true;
        state.sales = snap.docs.map((d) => mapSaleDoc(d.data()));
        emitIfReady();
      },
      (err) => reportListenerError(err, OperationType.LIST, 'sales'),
    ),

    onSnapshot(
      agencyQuery('milestone_rules'),
      (snap) => {
        state.loadedFlags.milestoneRules = true;
        state.milestoneRules = snap.docs.map((d) => mapMilestoneRuleDoc(d.data()));
        emitIfReady();
      },
      (err) => reportListenerError(err, OperationType.LIST, 'milestone_rules'),
    ),

    onSnapshot(
      agencyQuery('notifications'),
      (snap) => {
        state.loadedFlags.notifications = true;
        state.notifications = snap.docs.map((d) => mapNotificationDoc(d.data()));
        emitIfReady();
      },
      (err) => reportListenerError(err, OperationType.LIST, 'notifications'),
    ),

    onSnapshot(
      agencyQuery('weekly_summaries'),
      (snap) => {
        state.loadedFlags.weeklySummaries = true;
        state.weeklySummaries = snap.docs.map((d) => mapWeeklySummaryDoc(d.data()));
        emitIfReady();
      },
      (err) => reportListenerError(err, OperationType.LIST, 'weekly_summaries'),
    ),

    onSnapshot(
      agencyQuery('calendar_events'),
      (snap) => {
        state.loadedFlags.calendarEvents = true;
        state.calendarEvents = snap.docs.map((d) => mapCalendarEventDoc(d.data()));
        emitIfReady();
      },
      (err) => reportListenerError(err, OperationType.LIST, 'calendar_events'),
    ),
  ];

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}

// ── User Profile Sync & Automatic One-Time Cloud Seeding ─────────────────────
export async function syncSignedInUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.emailVerified) return;

  const publicRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'profile');
  const displayName = clampText(
    user.displayName || user.email?.split('@')[0] || 'Agency Member',
    120,
    'Agency Member',
  );
  const email = clampText(user.email || '', 200, '');
  const role = user.email === ADMIN_EMAIL ? 'admin' : 'member';

  try {
    const publicSnap = await getDoc(publicRef);
    if (!publicSnap.exists()) {
      await setDoc(publicRef, {
        uid: user.uid,
        displayName,
        role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (publicSnap.data()?.displayName !== displayName) {
      await updateDoc(publicRef, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  if (email.length >= 3) {
    try {
      const privateSnap = await getDoc(privateRef);
      if (!privateSnap.exists()) {
        await setDoc(privateRef, {
          uid: user.uid,
          email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (privateSnap.data()?.email !== email) {
        await updateDoc(privateRef, {
          email,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${user.uid}/private/profile`,
      );
    }
  }
}

let seedingPromise: Promise<boolean> | null = null;

export async function ensureWorkspaceSeededInFirestore(
  uid: string,
  initialStore: AgencyStore,
): Promise<boolean> {
  if (seedingPromise) return seedingPromise;

  seedingPromise = (async () => {
    const settingRef = doc(db, 'settings', 'workspace');
    try {
      const existing = await getDoc(settingRef);
      if (existing.exists() && existing.data()?.initialized) {
        return false;
      }

      const ts = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };

      // Batch 1: Core roster, periods, listings, rules, weekly summaries, calendar events
      const batch1 = writeBatch(db);

      for (const period of initialStore.periods) {
        const payload = buildPeriodDoc(period, uid, ts);
        batch1.set(doc(db, 'periods', String(payload.id)), payload);
      }

      for (const agent of initialStore.agents) {
        const payload = buildAgentDoc(agent, uid, ts);
        batch1.set(doc(db, 'agents', String(payload.id)), payload);
        const contactPayload = buildAgentContactDoc(agent, uid, ts);
        batch1.set(doc(db, 'agent_contacts', String(contactPayload.id)), contactPayload);
      }

      for (const listing of initialStore.listings) {
        const payload = buildListingDoc(listing, uid, ts);
        batch1.set(doc(db, 'listings', String(payload.id)), payload);
      }

      for (const rule of initialStore.milestoneRules) {
        const payload = buildMilestoneRuleDoc(rule, uid, ts);
        batch1.set(doc(db, 'milestone_rules', String(payload.id)), payload);
      }

      for (const summary of initialStore.weeklySummaries ?? []) {
        if (summary.entries.length === 0) continue;
        const payload = buildWeeklySummaryDoc(summary, uid, ts);
        batch1.set(doc(db, 'weekly_summaries', String(payload.id)), payload);
      }

      for (const ev of initialStore.calendarEvents ?? []) {
        const payload = buildCalendarEventDoc(ev, uid, ts);
        batch1.set(doc(db, 'calendar_events', String(payload.id)), payload);
      }

      await batch1.commit();

      // Batch 2: Sales (references existing listings & agents), notifications, and workspace initialized flag
      const batch2 = writeBatch(db);

      for (const sale of initialStore.sales ?? []) {
        const payload = buildSaleDoc(sale, uid, ts);
        batch2.set(doc(db, 'sales', String(payload.id)), payload);
      }

      for (const notif of initialStore.notifications ?? []) {
        const payload = buildNotificationDoc(notif, uid, ts);
        batch2.set(doc(db, 'notifications', String(payload.id)), payload);
      }

      batch2.set(
        settingRef,
        buildWorkspaceSettingDoc(initialStore.weeklySummarySchedule, uid, ts),
      );

      await batch2.commit();
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/workspace');
    } finally {
      seedingPromise = null;
    }
  })();

  return seedingPromise;
}

// ── Cross-Device Permanent House Photo Storage ───────────────────────────────
const photoDataCache = new Map<string, string>();
const photoPendingReads = new Map<string, Promise<string | null>>();

export async function fsUploadListingPhotos(
  uid: string,
  files: Array<{ filename?: string; dataUrl: string }>,
): Promise<{ urls: string[] }> {
  if (!files.length) {
    throw new Error('Please select at least one house photo to upload.');
  }
  const urls: string[] = [];

  for (const item of files.slice(0, MAX_LISTING_PHOTOS)) {
    const trimmed = item.dataUrl.trim();
    const match = /^data:(image\/(?:jpeg|png|webp));base64,/.exec(trimmed);
    if (!match) {
      throw new Error('Only JPG, PNG, and WebP house photos are supported.');
    }
    if (trimmed.length > MAX_PHOTO_DATA_URL_LENGTH) {
      throw new Error(
        `Photo "${item.filename || 'image'}" is still too large after compression. Please try a smaller picture.`,
      );
    }

    const mimeType = match[1] as 'image/jpeg' | 'image/png' | 'image/webp';
    const photoId = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = buildListingPhotoDoc(
      photoId,
      mimeType,
      trimmed,
      uid,
      serverTimestamp(),
    );

    try {
      await setDoc(doc(db, 'listing_photos', photoId), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `listing_photos/${photoId}`);
    }

    photoDataCache.set(photoId, trimmed);
    urls.push(buildPhotoDocRef(photoId));
  }

  return { urls };
}

export function getCachedListingPhoto(photoId: string): string | undefined {
  return photoDataCache.get(photoId);
}

export async function fsResolveListingPhoto(
  photoId: string,
): Promise<string | null> {
  const cached = photoDataCache.get(photoId);
  if (cached) return cached;

  const inflight = photoPendingReads.get(photoId);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'listing_photos', photoId));
      if (!snap.exists()) return null;
      const dataUrl = snap.data()?.dataUrl;
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        photoDataCache.set(photoId, dataUrl);
        return dataUrl;
      }
      return null;
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.GET, `listing_photos/${photoId}`);
      } catch {
        return null;
      }
    } finally {
      photoPendingReads.delete(photoId);
    }
  })();

  photoPendingReads.set(photoId, promise);
  return promise;
}

// ── Private Staff-Only Mandate Attachment Cloud Storage ──────────────────────
const attachmentDataCache = new Map<string, { dataUrl: string; name: string; mimeType: string }>();

export async function fsUploadListingAttachment(
  uid: string,
  params: {
    listingId: string;
    agentId: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
  },
): Promise<ListingAttachment> {
  const cleanName = sanitizeAttachmentFilename(params.filename);
  const resolvedMime = inferAttachmentMimeType(cleanName, params.mimeType);
  if (!resolvedMime) {
    throw new Error(`Unsupported attachment format for "${cleanName}".`);
  }
  const trimmed = params.dataUrl.trim();
  if (trimmed.length < 10 || trimmed.length > MAX_ATTACHMENT_CLOUD_DATA_URL_LENGTH) {
    throw new Error(
      `"${cleanName}" exceeds the Cloud Database document limit (~480 KB).`,
    );
  }

  const nowIso = new Date().toISOString();
  const attachmentId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const payload = buildListingAttachmentDoc(
    {
      id: attachmentId,
      listingId: params.listingId || 'pending',
      agentId: params.agentId || 'agent-01',
      name: cleanName,
      mimeType: resolvedMime,
      sizeBytes: params.sizeBytes,
      dataUrl: trimmed,
      uploadedAt: nowIso,
    },
    uid,
    serverTimestamp(),
  );

  try {
    await setDoc(doc(db, 'listing_attachments', attachmentId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `listing_attachments/${attachmentId}`);
  }

  attachmentDataCache.set(attachmentId, {
    dataUrl: trimmed,
    name: cleanName,
    mimeType: resolvedMime,
  });

  return {
    id: attachmentId,
    name: cleanName,
    mimeType: resolvedMime,
    sizeBytes: params.sizeBytes,
    url: buildAttachmentDocRef(attachmentId),
    uploadedAt: nowIso,
  };
}

export async function fsLinkListingAttachments(
  listingId: string,
  agentId: string,
  attachments: ListingAttachment[],
): Promise<void> {
  const safeListingId = sanitizeId(listingId, 'list');
  const safeAgentId = sanitizeId(agentId, 'agent');
  for (const att of attachments.slice(0, MAX_LISTING_ATTACHMENTS)) {
    const docId = parseAttachmentDocId(att.url);
    if (!docId) continue;
    try {
      await updateDoc(doc(db, 'listing_attachments', docId), {
        listingId: safeListingId,
        agentId: safeAgentId,
      });
    } catch {
      // Best-effort link
    }
  }
}

export async function fsResolveListingAttachment(
  attachmentId: string,
): Promise<{ dataUrl: string; name: string; mimeType: string } | null> {
  const cached = attachmentDataCache.get(attachmentId);
  if (cached) return cached;

  try {
    const snap = await getDoc(doc(db, 'listing_attachments', attachmentId));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (typeof data?.dataUrl === 'string' && data.dataUrl.startsWith('data:')) {
      const resolved = {
        dataUrl: data.dataUrl,
        name: sanitizeAttachmentFilename(String(data.name ?? 'mandate-document')),
        mimeType: String(data.mimeType ?? 'application/pdf'),
      };
      attachmentDataCache.set(attachmentId, resolved);
      return resolved;
    }
    return null;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.GET, `listing_attachments/${attachmentId}`);
    } catch {
      return null;
    }
  }
}

export async function fsDeleteListingAttachment(attachmentUrl: string): Promise<void> {
  const docId = parseAttachmentDocId(attachmentUrl);
  if (!docId) return;
  try {
    await deleteDoc(doc(db, 'listing_attachments', docId));
    attachmentDataCache.delete(docId);
  } catch {
    // Non-blocking cleanup
  }
}

// ── Live Shared CRUD Mutations ───────────────────────────────────────────────

export async function fsCreateListing(
  uid: string,
  currentStore: AgencyStore,
  input: {
    title: string;
    address: string;
    suburb: string;
    province?: Listing['province'];
    erfNumber?: string;
    propertyType: Listing['propertyType'];
    askingPrice: number;
    agentId: string;
    imageUrl?: string;
    photos?: string[];
    description?: string;
    attachmentUrl?: string;
    propertyProfile?: Listing['propertyProfile'];
    mandateDetails?: Listing['mandateDetails'];
    periodId?: string;
    inquiries?: number;
    viewings?: number;
    daysOnMarket?: number;
    status?: Listing['status'];
    statusDates?: Listing['statusDates'];
  },
): Promise<Listing> {
  const id = `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const todayStr = getSastDateString();
  const normalizedMedia = normalizeListingPhotos(
    input.imageUrl,
    input.photos,
    DEFAULT_LISTING_IMAGE,
  );
  const cleanProfile = sanitizePropertyProfile(input.propertyProfile);
  const cleanMandate = sanitizeMandateDetails(input.mandateDetails);
  const cleanStatusDates = sanitizeStatusDates(input.statusDates);
  const newListing: Listing = {
    id,
    referenceCode: computeNextListingReferenceCode(currentStore.listings),
    title: input.title.trim(),
    address: input.address.trim(),
    suburb: input.suburb.trim(),
    province: input.province || 'Free State',
    erfNumber: input.erfNumber?.trim() || undefined,
    propertyType: input.propertyType || 'Residential',
    askingPrice: Number(input.askingPrice),
    status: input.status || 'Available',
    ...(cleanStatusDates ? { statusDates: cleanStatusDates } : {}),
    agentId: input.agentId,
    daysOnMarket: Math.max(0, Number(input.daysOnMarket ?? 0)),
    inquiries: Math.max(0, Number(input.inquiries ?? 0)),
    viewings: Math.max(0, Number(input.viewings ?? 0)),
    imageUrl: normalizedMedia.imageUrl,
    photos: normalizedMedia.photos,
    description: input.description?.trim() || undefined,
    attachmentUrl: input.attachmentUrl?.trim() || undefined,
    ...(cleanProfile ? { propertyProfile: cleanProfile } : {}),
    ...(cleanMandate ? { mandateDetails: cleanMandate } : {}),
    createdAt: todayStr,
    periodId: input.periodId || getQuarterInfoForDate(todayStr).id,
  };

  const docPayload = buildListingDoc(newListing, uid, {
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'listings', id), docPayload);
    if (cleanMandate) {
      await fsUpsertListingMandate(uid, id, newListing.agentId, cleanMandate);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `listings/${id}`);
  }

  return newListing;
}

export async function fsUpdateListing(
  uid: string,
  listingId: string,
  existing: Listing,
  patch: Partial<Listing>,
): Promise<void> {
  const updatePayload: Record<string, unknown> = {
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) updatePayload.title = clampText(patch.title, 200, existing.title);
  if (patch.address !== undefined) updatePayload.address = clampText(patch.address, 200, existing.address);
  if (patch.suburb !== undefined) updatePayload.suburb = clampText(patch.suburb, 120, existing.suburb);
  if (patch.province !== undefined) {
    updatePayload.province = patch.province ? clampText(patch.province, 60) : deleteField();
  }
  if (patch.erfNumber !== undefined) {
    const val = clampOptionalText(patch.erfNumber, 80);
    updatePayload.erfNumber = val ?? deleteField();
  }
  if (patch.propertyType !== undefined) updatePayload.propertyType = patch.propertyType;
  if (patch.askingPrice !== undefined && Number(patch.askingPrice) > 0) {
    updatePayload.askingPrice = Number(patch.askingPrice);
  }
  if (patch.status !== undefined) updatePayload.status = patch.status;
  if ('statusDates' in patch) {
    const cleanDates = sanitizeStatusDates(patch.statusDates);
    updatePayload.statusDates = cleanDates ?? deleteField();
  }
  if (patch.agentId !== undefined) updatePayload.agentId = sanitizeId(patch.agentId, 'agent');
  if (patch.daysOnMarket !== undefined) updatePayload.daysOnMarket = Math.max(0, Number(patch.daysOnMarket));
  if (patch.inquiries !== undefined) updatePayload.inquiries = Math.max(0, Number(patch.inquiries));
  if (patch.viewings !== undefined) updatePayload.viewings = Math.max(0, Number(patch.viewings));
  if (patch.periodId !== undefined) updatePayload.periodId = sanitizeId(patch.periodId, '2026-Q4');
  if (patch.description !== undefined) {
    const val = clampOptionalText(patch.description, 2500);
    updatePayload.description = val ?? deleteField();
  }
  if (patch.attachmentUrl !== undefined) {
    const val = clampOptionalText(patch.attachmentUrl, 500);
    updatePayload.attachmentUrl = val ?? deleteField();
  }
  if (patch.propertyProfile !== undefined) {
    const cleanProfile = sanitizePropertyProfile(patch.propertyProfile);
    updatePayload.propertyProfile = cleanProfile ?? deleteField();
  }
  if (patch.photos !== undefined || patch.imageUrl !== undefined) {
    const media = normalizeListingPhotos(
      patch.imageUrl,
      patch.photos ?? existing.photos,
      DEFAULT_LISTING_IMAGE,
    );
    const safePhotos = media.photos.map((u) => u.slice(0, 500)).slice(0, MAX_LISTING_PHOTOS);
    updatePayload.imageUrl = safePhotos[0] ?? DEFAULT_LISTING_IMAGE;
    updatePayload.photos = safePhotos.length > 0 ? safePhotos : [DEFAULT_LISTING_IMAGE];
  }

  try {
    await updateDoc(doc(db, 'listings', listingId), updatePayload);
    if (patch.mandateDetails !== undefined) {
      const cleanMandate = sanitizeMandateDetails(patch.mandateDetails);
      if (cleanMandate) {
        await fsUpsertListingMandate(
          uid,
          listingId,
          patch.agentId ?? existing.agentId,
          cleanMandate,
        );
      } else {
        await fsDeleteListingMandate(listingId);
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `listings/${listingId}`);
  }
}

export async function fsCreateAgent(
  uid: string,
  input: {
    name: string;
    role: string;
    email: string;
    phone: string;
    ffcNumber?: string;
    commissionRatePct: number;
    agencySplitPct: number;
    periodTargetVolume: number;
    active?: boolean;
  },
): Promise<Agent> {
  const id = `agent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const newAgent: Agent = {
    id,
    name: input.name.trim(),
    role: input.role.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    ffcNumber: input.ffcNumber?.trim() || undefined,
    commissionRatePct: Math.min(20, Math.max(0, Number(input.commissionRatePct) || 0)),
    agencySplitPct: Math.min(100, Math.max(0, Number(input.agencySplitPct) || 0)),
    periodTargetVolume: Math.max(0, Number(input.periodTargetVolume) || 0),
    active: input.active !== undefined ? Boolean(input.active) : true,
    joinedAt: getSastDateString(),
  };

  const ts = {
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const payload = buildAgentDoc(newAgent, uid, ts);
  const contactPayload = buildAgentContactDoc(newAgent, uid, ts);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'agents', id), payload);
    batch.set(doc(db, 'agent_contacts', id), contactPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `agents/${id}`);
  }

  return newAgent;
}

export async function fsUpdateAgent(
  uid: string,
  agentId: string,
  existing: Agent,
  patch: Partial<Agent>,
): Promise<void> {
  const updatePayload: Record<string, unknown> = {
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };
  const contactPayload: Record<string, unknown> = {
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  if (patch.name !== undefined) {
    const v = clampText(patch.name, 120, existing.name);
    updatePayload.name = v;
    contactPayload.name = v;
  }
  if (patch.role !== undefined) {
    const v = clampText(patch.role, 100, existing.role);
    updatePayload.role = v;
    contactPayload.role = v;
  }
  if (patch.email !== undefined) {
    const v = clampText(patch.email, 180, '');
    updatePayload.email = v;
    contactPayload.email = v;
  }
  if (patch.phone !== undefined) {
    const v = clampText(patch.phone, 40, '');
    updatePayload.phone = v;
    contactPayload.phone = v;
  }
  if (patch.ffcNumber !== undefined) {
    const val = clampOptionalText(patch.ffcNumber, 64);
    updatePayload.ffcNumber = val ?? deleteField();
  }
  if (patch.commissionRatePct !== undefined) {
    updatePayload.commissionRatePct = Math.min(20, Math.max(0, Number(patch.commissionRatePct) || 0));
  }
  if (patch.agencySplitPct !== undefined) {
    updatePayload.agencySplitPct = Math.min(100, Math.max(0, Number(patch.agencySplitPct) || 0));
  }
  if (patch.periodTargetVolume !== undefined && Number(patch.periodTargetVolume) >= 0) {
    updatePayload.periodTargetVolume = Number(patch.periodTargetVolume);
  }
  if (patch.active !== undefined) {
    updatePayload.active = Boolean(patch.active);
    contactPayload.active = Boolean(patch.active);
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'agents', agentId), updatePayload);
    batch.set(
      doc(db, 'agent_contacts', agentId),
      buildAgentContactDoc(
        {
          id: agentId,
          name: (contactPayload.name as string) ?? existing.name,
          role: (contactPayload.role as string) ?? existing.role,
          phone: (contactPayload.phone as string) ?? existing.phone,
          email: (contactPayload.email as string) ?? existing.email,
          active:
            contactPayload.active !== undefined
              ? Boolean(contactPayload.active)
              : existing.active,
        },
        uid,
        { createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      ),
      { merge: true },
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `agents/${agentId}`);
  }
}

export async function fsRecordSale(
  uid: string,
  currentStore: AgencyStore,
  input: {
    listingId: string;
    agentId: string;
    salePrice: number;
    commissionRatePct: number;
    agencySplitPct: number;
    saleDate: string;
    periodId: string;
    daysToSell: number;
    notes?: string;
  },
): Promise<{ sale: Sale; notificationsTriggered: MilestoneNotification[] }> {
  const listing = currentStore.listings.find((l) => l.id === input.listingId);
  const agent = currentStore.agents.find((a) => a.id === input.agentId);
  if (!listing || !agent) {
    throw new Error('Selected listing or agent could not be found.');
  }

  const ratePct = Number(input.commissionRatePct ?? agent.commissionRatePct);
  const splitPct = Number(input.agencySplitPct ?? agent.agencySplitPct);
  if (!Number.isFinite(ratePct) || ratePct <= 0 || ratePct > 25) {
    throw new Error('Enter a valid commission rate (> 0% and ≤ 25%).');
  }
  if (!Number.isFinite(splitPct) || splitPct < 0 || splitPct > 100) {
    throw new Error('Agency split must be between 0% and 100%.');
  }

  const breakdown = calculateCommissionBreakdown(input.salePrice, ratePct, splitPct);
  const resolvedSaleDate = input.saleDate || getSastDateString();
  const calendarDays = getCalendarDaysBetween(listing.createdAt, resolvedSaleDate);
  const resolvedDays = Math.max(
    1,
    Number(input.daysToSell ?? (calendarDays || listing.daysOnMarket || 1)),
  );
  const saleId = `sale-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const newSale: Sale = {
    id: saleId,
    listingId: listing.id,
    listingTitle: listing.title,
    agentId: agent.id,
    agentName: agent.name,
    salePrice: Number(input.salePrice),
    commissionRatePct: ratePct,
    agencySplitPct: splitPct,
    grossCommission: breakdown.grossCommission,
    agencyFee: breakdown.agencyFee,
    agentPayout: breakdown.agentPayout,
    saleDate: resolvedSaleDate,
    periodId: input.periodId || listing.periodId || getQuarterInfoForDate(resolvedSaleDate).id,
    daysToSell: resolvedDays,
    payoutStatus: 'Pending',
    notes: input.notes?.trim() || undefined,
  };

  const projectedStore: AgencyStore = {
    ...currentStore,
    sales: [newSale, ...currentStore.sales],
  };
  const triggered = evaluateMilestonesForSale(projectedStore, newSale);

  const ts = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
  const batch = writeBatch(db);

  const soldStatusDates = applyStatusDateChange(listing.statusDates, 'Sold', resolvedSaleDate);
  batch.set(doc(db, 'sales', saleId), buildSaleDoc(newSale, uid, ts));
  batch.update(doc(db, 'listings', listing.id), {
    status: 'Sold',
    ...(soldStatusDates ? { statusDates: soldStatusDates } : {}),
    daysOnMarket: resolvedDays,
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  });

  for (const notif of triggered) {
    const notifPayload = buildNotificationDoc(notif, uid, ts);
    batch.set(doc(db, 'notifications', String(notifPayload.id)), notifPayload);
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sales/${saleId}`);
  }

  return { sale: newSale, notificationsTriggered: triggered };
}

export async function fsUpdateSalePayout(
  uid: string,
  saleId: string,
  payoutStatus: PayoutStatus,
  payoutRef?: string,
): Promise<void> {
  const patch: Record<string, unknown> = {
    payoutStatus,
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  if (payoutStatus === 'Paid') {
    patch.paidAt = getSastDateString();
    patch.payoutRef = clampText(
      payoutRef || `EFT-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
      80,
    );
  } else if (payoutRef) {
    patch.payoutRef = clampText(payoutRef, 80);
  }

  try {
    await updateDoc(doc(db, 'sales', saleId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sales/${saleId}`);
  }
}

export async function fsCreateMilestoneRule(
  uid: string,
  input: {
    title: string;
    description: string;
    triggerType: MilestoneRule['triggerType'];
    threshold: number;
    incentiveNote: string;
  },
): Promise<void> {
  const id = `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const payload = buildMilestoneRuleDoc(
    {
      id,
      title: input.title.trim(),
      description: (input.description || input.title).trim(),
      triggerType: input.triggerType,
      threshold: Number(input.threshold),
      incentiveNote: (input.incentiveNote || 'Team Recognition').trim(),
      enabled: true,
    },
    uid,
    { createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
  );

  try {
    await setDoc(doc(db, 'milestone_rules', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `milestone_rules/${id}`);
  }
}

export async function fsUpdateMilestoneRule(
  uid: string,
  ruleId: string,
  patch: Partial<MilestoneRule>,
): Promise<void> {
  const updatePayload = stripUndefined({
    title: patch.title !== undefined ? clampText(patch.title, 150) : undefined,
    description: patch.description !== undefined ? clampText(patch.description, 500) : undefined,
    threshold: patch.threshold !== undefined && Number(patch.threshold) > 0 ? Number(patch.threshold) : undefined,
    incentiveNote: patch.incentiveNote !== undefined ? clampText(patch.incentiveNote, 200) : undefined,
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : undefined,
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await updateDoc(doc(db, 'milestone_rules', ruleId), updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `milestone_rules/${ruleId}`);
  }
}

export async function fsMarkNotificationRead(
  uid: string,
  notificationId: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `notifications/${notificationId}`,
    );
  }
}

export async function fsMarkAllNotificationsRead(
  uid: string,
  notifications: MilestoneNotification[],
): Promise<void> {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;

  const batch = writeBatch(db);
  for (const notif of unread) {
    batch.update(doc(db, 'notifications', notif.id), {
      read: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function fsPublishWeeklySummary(
  uid: string,
  currentStore: AgencyStore,
  input: {
    periodId: string;
    agentId: string;
    weekEnding: string;
    entries: Array<{
      listingId: string;
      inquiries: number;
      viewings: number;
      daysOnMarket: number;
    }>;
    notes?: string;
  },
): Promise<{ count: number }> {
  const listingMap = new Map(currentStore.listings.map((l) => [l.id, l]));
  const agentMap = new Map(currentStore.agents.map((a) => [a.id, a]));

  const validEntries = input.entries
    .map((e) => ({
      listingId: String(e.listingId),
      inquiries: Math.max(0, Number(e.inquiries ?? 0)),
      viewings: Math.max(0, Number(e.viewings ?? 0)),
      daysOnMarket: Math.max(0, Number(e.daysOnMarket ?? 0)),
    }))
    .filter((e) => listingMap.has(e.listingId));

  if (validEntries.length === 0) {
    throw new Error('Select at least one valid property listing for the weekly summary.');
  }

  const weekLabel = formatWeekLabel(input.weekEnding);
  const nowIso = new Date().toISOString();
  const created: AgentWeeklySummary[] = [];

  if (input.agentId === 'ALL') {
    const grouped = new Map<string, typeof validEntries>();
    for (const entry of validEntries) {
      const listing = listingMap.get(entry.listingId)!;
      const list = grouped.get(listing.agentId) ?? [];
      list.push(entry);
      grouped.set(listing.agentId, list);
    }
    for (const [aId, agentEntries] of grouped.entries()) {
      const agent = agentMap.get(aId);
      if (!agent) continue;
      created.push({
        id: `ws-${Date.now()}-${aId}-${Math.random().toString(36).slice(2, 6)}`,
        periodId: input.periodId,
        agentId: agent.id,
        agentName: agent.name,
        weekEnding: input.weekEnding,
        weekLabel,
        entries: agentEntries,
        notes: input.notes?.trim() || undefined,
        publishedAt: nowIso,
        source: 'manual',
      });
    }
  } else {
    const agent = agentMap.get(input.agentId);
    if (!agent) {
      throw new Error('Selected agent not found.');
    }
    created.push({
      id: `ws-${Date.now()}-${agent.id}-${Math.random().toString(36).slice(2, 5)}`,
      periodId: input.periodId,
      agentId: agent.id,
      agentName: agent.name,
      weekEnding: input.weekEnding,
      weekLabel,
      entries: validEntries,
      notes: input.notes?.trim() || undefined,
      publishedAt: nowIso,
      source: 'manual',
    });
  }

  const ts = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
  const batch = writeBatch(db);

  for (const summary of created) {
    const docPayload = buildWeeklySummaryDoc(summary, uid, ts);
    batch.set(doc(db, 'weekly_summaries', String(docPayload.id)), docPayload);
  }

  for (const entry of validEntries) {
    const listing = listingMap.get(entry.listingId);
    if (!listing) continue;
    batch.update(doc(db, 'listings', listing.id), {
      inquiries: listing.inquiries + entry.inquiries,
      viewings: listing.viewings + entry.viewings,
      daysOnMarket: Math.max(listing.daysOnMarket, entry.daysOnMarket),
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'settings', 'workspace'), {
    scheduleLastReleasedAt: nowIso,
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'weekly_summaries');
  }

  return { count: created.length };
}

export async function fsUpdateWeeklySchedule(
  uid: string,
  payload: { enabled?: boolean; dayOfWeek?: number },
): Promise<void> {
  const todayStr = getSastDateString();
  const patch: Record<string, unknown> = {
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  if (payload.enabled !== undefined) {
    patch.scheduleEnabled = Boolean(payload.enabled);
  }
  if (payload.dayOfWeek !== undefined) {
    const parsedDay = Number(payload.dayOfWeek);
    if (!Number.isInteger(parsedDay) || parsedDay < 0 || parsedDay > 6) {
      throw new Error('Day of week must be between 0 (Sunday) and 6 (Saturday).');
    }
    patch.scheduleDayOfWeek = parsedDay;
    patch.scheduleNextReleaseDate = getNextReleaseDateAfter(parsedDay, todayStr, true);
  }

  try {
    await updateDoc(doc(db, 'settings', 'workspace'), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'settings/workspace');
  }
}

export async function fsCreateCalendarEvent(
  uid: string,
  input: {
    id?: string;
    title: string;
    date: string;
    time: string;
    type: CalendarEventType;
    listingId?: string;
    agentId?: string;
    notes?: string;
  },
): Promise<void> {
  const id = input.id
    ? sanitizeId(input.id, 'cal')
    : `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const payload = buildCalendarEventDoc(
    {
      id,
      title: input.title.trim(),
      date: input.date,
      time: input.time,
      type: input.type,
      listingId: input.listingId || undefined,
      agentId: input.agentId || undefined,
      notes: input.notes?.trim() || undefined,
      completed: false,
      createdAt: new Date().toISOString(),
    },
    uid,
    { createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
  );

  try {
    await setDoc(doc(db, 'calendar_events', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `calendar_events/${id}`);
  }
}

export async function fsUpdateCalendarEvent(
  uid: string,
  eventId: string,
  patch: Partial<CalendarEvent>,
): Promise<void> {
  const updatePayload: Record<string, unknown> = {
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined) updatePayload.title = clampText(patch.title, 160);
  if (patch.date !== undefined) updatePayload.date = patch.date;
  if (patch.time !== undefined) updatePayload.time = patch.time;
  if (patch.type !== undefined) updatePayload.type = patch.type;
  if (patch.notes !== undefined) {
    const val = clampOptionalText(patch.notes, 1000);
    updatePayload.notes = val ?? deleteField();
  }
  if (patch.completed !== undefined) updatePayload.completed = Boolean(patch.completed);

  try {
    await updateDoc(doc(db, 'calendar_events', eventId), updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `calendar_events/${eventId}`);
  }
}

export async function fsDeleteCalendarEvent(eventId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'calendar_events', eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `calendar_events/${eventId}`);
  }
}

// ── Exact-ID Permanent Upsert / Delete / Cloud Reconciliation ────────────────

export async function fsUpsertListingMandate(
  uid: string,
  listingId: string,
  agentId: string,
  mandateDetails: NonNullable<Listing['mandateDetails']>,
): Promise<void> {
  const safeId = sanitizeId(listingId, 'list');
  const ref = doc(db, 'listing_mandates', safeId);
  const clean = sanitizeMandateDetails(mandateDetails);
  if (!clean) return;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const patch: Record<string, unknown> = {
        agentId: sanitizeId(agentId, 'agent'),
        mandateSignedDate: clean.mandateSignedDate ?? deleteField(),
        mandateExpiryDate: clean.mandateExpiryDate ?? deleteField(),
        source: clean.source ?? deleteField(),
        mandateAgreement: clean.mandateAgreement ?? deleteField(),
        soleMandateStartDate: clean.soleMandateStartDate ?? deleteField(),
        soleMandateEndDate: clean.soleMandateEndDate ?? deleteField(),
        contacts: clean.contacts ?? deleteField(),
        coListingAgentIds: clean.coListingAgentIds ?? deleteField(),
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(ref, patch);
      return;
    }
    const payload = buildListingMandateDoc(safeId, agentId, clean, uid, {
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(ref, payload);
  } catch {
    // Best-effort staff-only mandate sync
  }
}

export async function fsDeleteListingMandate(listingId: string): Promise<void> {
  const safeId = sanitizeId(listingId, 'list');
  try {
    await deleteDoc(doc(db, 'listing_mandates', safeId));
  } catch {
    // Non-blocking cleanup
  }
}

export async function fsUpsertListing(uid: string, listing: Listing): Promise<void> {
  const listingId = sanitizeId(listing.id, 'list');
  const ref = doc(db, 'listings', listingId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await fsUpdateListing(uid, listingId, listing, {
        title: listing.title,
        address: listing.address,
        suburb: listing.suburb,
        province: listing.province,
        erfNumber: listing.erfNumber,
        propertyType: listing.propertyType,
        askingPrice: listing.askingPrice,
        status: listing.status,
        statusDates: listing.statusDates,
        agentId: listing.agentId,
        daysOnMarket: listing.daysOnMarket,
        inquiries: listing.inquiries,
        viewings: listing.viewings,
        imageUrl: listing.imageUrl,
        photos: listing.photos,
        description: listing.description,
        attachmentUrl: listing.attachmentUrl,
        propertyProfile: listing.propertyProfile,
        mandateDetails: listing.mandateDetails,
        periodId: listing.periodId,
      });
      return;
    }

    const docPayload = buildListingDoc(
      { ...listing, id: listingId },
      uid,
      {
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    );
    await setDoc(ref, docPayload);
    if (listing.mandateDetails) {
      await fsUpsertListingMandate(uid, listingId, listing.agentId, listing.mandateDetails);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `listings/${listingId}`);
  }
}

export async function fsDeleteListing(listingId: string): Promise<void> {
  const safeId = sanitizeId(listingId, 'list');
  try {
    await deleteDoc(doc(db, 'listings', safeId));
    await fsDeleteListingMandate(safeId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `listings/${safeId}`);
  }
}

export async function fsSyncMandateNotifications(
  uid: string,
  added: MilestoneNotification[],
  removedIds: string[],
): Promise<void> {
  if (added.length === 0 && removedIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    const ts = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    for (const notif of added) {
      const safeId = sanitizeId(notif.id, 'notif');
      batch.set(
        doc(db, 'notifications', safeId),
        buildNotificationDoc({ ...notif, id: safeId }, uid, ts),
      );
    }
    for (const oldId of removedIds) {
      const safeId = sanitizeId(oldId, 'notif');
      batch.delete(doc(db, 'notifications', safeId));
    }
    await batch.commit();
  } catch {
    // Best-effort mandate alert sync to Firestore
  }
}

export async function fsUpsertAgent(uid: string, agent: Agent): Promise<void> {
  const agentId = sanitizeId(agent.id, 'agent');
  const agentRef = doc(db, 'agents', agentId);

  try {
    const snap = await getDoc(agentRef);
    if (snap.exists()) {
      await fsUpdateAgent(uid, agentId, agent, agent);
      return;
    }
    const ts = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    const batch = writeBatch(db);
    batch.set(agentRef, buildAgentDoc({ ...agent, id: agentId }, uid, ts));
    batch.set(
      doc(db, 'agent_contacts', agentId),
      buildAgentContactDoc({ ...agent, id: agentId }, uid, ts),
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `agents/${agentId}`);
  }
}

/**
 * Converts any ephemeral `/uploads/...` photos on a listing into permanent
 * Firestore `photo-doc://...` documents so images never disappear after server restarts.
 */
export async function migrateLocalPhotoUrlsToCloud(
  uid: string,
  photos: string[],
): Promise<{ photos: string[]; changed: boolean }> {
  const nextPhotos: string[] = [];
  let changed = false;

  for (const url of photos.slice(0, MAX_LISTING_PHOTOS)) {
    if (!url.startsWith('/uploads/')) {
      nextPhotos.push(url);
      continue;
    }
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) {
        nextPhotos.push(url);
        continue;
      }
      const blob = await res.blob();
      const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
      const file = new File([blob], url.split('/').pop() || 'house-photo.jpg', {
        type: mime,
      });
      const dataUrl = await preparePhotoDataUrl(file);
      const uploaded = await fsUploadListingPhotos(uid, [
        { filename: file.name, dataUrl },
      ]);
      if (uploaded.urls[0]) {
        nextPhotos.push(uploaded.urls[0]);
        changed = true;
      } else {
        nextPhotos.push(url);
      }
    } catch {
      nextPhotos.push(url);
    }
  }

  return { photos: nextPhotos, changed };
}

/**
 * Migrates compact `/api/attachments/...` files (under the Firestore doc size cap)
 * to permanent staff-only Firestore `attachment-doc://` records when Cloud Save runs.
 */
export async function migrateLocalAttachmentsToCloud(
  uid: string,
  listingId: string,
  agentId: string,
  attachments: ListingAttachment[],
  fetchBlob: (url: string) => Promise<Blob>,
): Promise<{ attachments: ListingAttachment[]; changed: boolean }> {
  const next: ListingAttachment[] = [];
  let changed = false;

  for (const att of attachments.slice(0, MAX_LISTING_ATTACHMENTS)) {
    if (!att.url.startsWith('/api/attachments/')) {
      next.push(att);
      continue;
    }
    try {
      const blob = await fetchBlob(att.url);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error('read failed'));
        reader.onerror = () => reject(new Error('read failed'));
        reader.readAsDataURL(blob);
      });
      if (dataUrl.length > MAX_ATTACHMENT_CLOUD_DATA_URL_LENGTH) {
        next.push(att);
        continue;
      }
      const uploaded = await fsUploadListingAttachment(uid, {
        listingId,
        agentId,
        filename: att.name,
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes || blob.size,
        dataUrl,
      });
      next.push(uploaded);
      changed = true;
    } catch {
      next.push(att);
    }
  }

  return { attachments: next, changed };
}

export interface CloudReconcileResult {
  listings: Listing[];
  agents?: Agent[];
  periods?: ReportingPeriod[];
  sales?: Sale[];
  milestoneRules?: MilestoneRule[];
  notifications?: MilestoneNotification[];
  weeklySummaries?: AgentWeeklySummary[];
  calendarEvents?: CalendarEvent[];
  weeklySummarySchedule?: WeeklySummarySchedule;
  pushedListings: number;
  migratedPhotoListings: number;
}

/**
 * Reconciles the running server workspace with Cloud Firestore:
 * 1. Ensures Firestore is seeded if uninitialized (admin).
 * 2. Migrates any local `/uploads/...` photos into permanent Firestore `photo-doc://` docs.
 * 3. Pushes any manually added/unsynced listings (and admin records) up to Firestore.
 * 4. Returns the authoritative Firestore collections so the running server can hydrate immediately.
 */
export async function fsReconcileWorkspaceWithCloud(
  uid: string,
  serverStore: AgencyStore,
  options: {
    isAdmin: boolean;
    actorAgentId: string;
    deletedListingIds?: string[];
  },
): Promise<CloudReconcileResult> {
  if (options.isAdmin) {
    await ensureWorkspaceSeededInFirestore(uid, serverStore);
  }

  const deletedSet = new Set(options.deletedListingIds ?? []);

  // Push any server-only agents first (admin) so listing `existsAfter(agents/agentId)` passes
  let cloudAgents: Agent[] | undefined;
  let cloudPeriods: ReportingPeriod[] | undefined;
  let cloudSales: Sale[] | undefined;
  let cloudRules: MilestoneRule[] | undefined;
  let cloudNotifications: MilestoneNotification[] | undefined;
  let cloudSummaries: AgentWeeklySummary[] | undefined;
  let cloudEvents: CalendarEvent[] | undefined;
  let cloudSchedule: WeeklySummarySchedule | undefined;

  if (options.isAdmin) {
    const [
      agentsSnap,
      periodsSnap,
      salesSnap,
      rulesSnap,
      notifsSnap,
      summariesSnap,
      eventsSnap,
      settingSnap,
    ] = await Promise.all([
      getDocs(agencyQuery('agents')),
      getDocs(agencyQuery('periods')),
      getDocs(agencyQuery('sales')),
      getDocs(agencyQuery('milestone_rules')),
      getDocs(agencyQuery('notifications')),
      getDocs(agencyQuery('weekly_summaries')),
      getDocs(agencyQuery('calendar_events')),
      getDoc(doc(db, 'settings', 'workspace')),
    ]);

    cloudAgents = agentsSnap.docs.map((d) => mapAgentDoc(d.data()));
    cloudPeriods = periodsSnap.docs.map((d) => mapPeriodDoc(d.data()));
    cloudSales = salesSnap.docs.map((d) => mapSaleDoc(d.data()));
    cloudRules = rulesSnap.docs.map((d) => mapMilestoneRuleDoc(d.data()));
    cloudNotifications = notifsSnap.docs.map((d) => mapNotificationDoc(d.data()));
    cloudSummaries = summariesSnap.docs.map((d) => mapWeeklySummaryDoc(d.data()));
    cloudEvents = eventsSnap.docs.map((d) => mapCalendarEventDoc(d.data()));
    if (settingSnap.exists()) {
      cloudSchedule = mapScheduleFromSetting(settingSnap.data());
    }

    const cloudAgentIds = new Set(cloudAgents.map((a) => a.id));
    for (const agent of serverStore.agents) {
      if (!cloudAgentIds.has(agent.id)) {
        try {
          await fsUpsertAgent(uid, agent);
          cloudAgents.push(agent);
          cloudAgentIds.add(agent.id);
        } catch {
          // Best-effort per record
        }
      }
    }
  }

  // Reconcile Listings (works for BOTH Admins AND Property Advisors)
  const [listingsSnap, cloudAttachmentsByListing, cloudMandatesByListing] = await Promise.all([
    getDocs(agencyQuery('listings')),
    (async () => {
      const byListing = new Map<string, ListingAttachment[]>();
      try {
        const attSnap = await getDocs(agencyQuery('listing_attachments'));
        for (const d of attSnap.docs) {
          const data = d.data();
          const listingId = String(data.listingId ?? '');
          const id = String(data.id ?? d.id);
          if (!listingId || listingId === 'pending') continue;
          const item: ListingAttachment = {
            id,
            name: sanitizeAttachmentFilename(String(data.name ?? 'mandate-document')),
            mimeType: String(data.mimeType ?? 'application/pdf'),
            sizeBytes: Math.max(0, Number(data.sizeBytes) || 0),
            url: buildAttachmentDocRef(id),
            uploadedAt: String(data.uploadedAt ?? new Date().toISOString()),
          };
          const list = byListing.get(listingId) ?? [];
          list.push(item);
          byListing.set(listingId, list);
        }
      } catch {
        // Non-blocking if staff attachment query fails
      }
      return byListing;
    })(),
    (async () => {
      const byListing = new Map<string, NonNullable<Listing['mandateDetails']>>();
      try {
        const mandateSnap = await getDocs(agencyQuery('listing_mandates'));
        for (const d of mandateSnap.docs) {
          const data = d.data();
          const listingId = String(data.listingId ?? d.id);
          const clean = sanitizeMandateDetails(data);
          if (listingId && clean) {
            byListing.set(listingId, clean);
          }
        }
      } catch {
        // Non-blocking if staff mandate query fails
      }
      return byListing;
    })(),
  ]);
  const cloudListingsMap = new Map<string, Listing>();
  for (const d of listingsSnap.docs) {
    const mapped = mapListingDoc(d.data());
    const attachedDocs = cloudAttachmentsByListing.get(mapped.id);
    if (attachedDocs && attachedDocs.length > 0) {
      mapped.attachments = addListingAttachments([], attachedDocs);
    }
    const mandateDoc = cloudMandatesByListing.get(mapped.id);
    if (mandateDoc) {
      mapped.mandateDetails = mandateDoc;
    }
    cloudListingsMap.set(mapped.id, mapped);
  }

  let pushedListings = 0;
  let migratedPhotoListings = 0;

  const eligibleServerListings = options.isAdmin
    ? serverStore.listings
    : serverStore.listings.filter((l) => l.agentId === options.actorAgentId);

  for (const localListing of eligibleServerListings) {
    if (deletedSet.has(localListing.id)) continue;

    const existingCloud = cloudListingsMap.get(localListing.id);
    const localPhotos = localListing.photos ?? [localListing.imageUrl];
    const hasEphemeralUploads = localPhotos.some((u) => u.startsWith('/uploads/'));

    let preparedListing = localListing;
    let photoMigrated = false;

    if (hasEphemeralUploads) {
      const migrated = await migrateLocalPhotoUrlsToCloud(uid, localPhotos);
      if (migrated.changed) {
        preparedListing = {
          ...localListing,
          imageUrl: migrated.photos[0] ?? localListing.imageUrl,
          photos: migrated.photos,
        };
        photoMigrated = true;
        migratedPhotoListings += 1;
      }
    }

    if (!existingCloud || photoMigrated) {
      try {
        await fsUpsertListing(uid, preparedListing);
        cloudListingsMap.set(preparedListing.id, preparedListing);
        pushedListings += 1;
      } catch {
        // Best-effort per listing so one failure never blocks other listings
      }
    }
  }

  // Push any server-only calendar events for BOTH Admins (all events) and Property Advisors (own events)
  if (!cloudEvents) {
    try {
      const eventsSnap = await getDocs(agencyQuery('calendar_events'));
      cloudEvents = eventsSnap.docs.map((d) => mapCalendarEventDoc(d.data()));
    } catch {
      cloudEvents = [];
    }
  }
  const cloudEventIds = new Set(cloudEvents.map((e) => e.id));
  const eligibleServerEvents = options.isAdmin
    ? serverStore.calendarEvents ?? []
    : (serverStore.calendarEvents ?? []).filter(
        (ev) => ev.agentId === options.actorAgentId,
      );
  for (const ev of eligibleServerEvents) {
    if (!cloudEventIds.has(ev.id)) {
      try {
        const payload = buildCalendarEventDoc(ev, uid, {
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'calendar_events', String(payload.id)), payload);
        cloudEvents.push(ev);
        cloudEventIds.add(ev.id);
      } catch {
        // Best-effort
      }
    }
  }

  return {
    listings: Array.from(cloudListingsMap.values()),
    agents: cloudAgents,
    periods: cloudPeriods,
    sales: cloudSales,
    milestoneRules: cloudRules,
    notifications: cloudNotifications,
    weeklySummaries: cloudSummaries,
    calendarEvents: cloudEvents,
    weeklySummarySchedule: cloudSchedule,
    pushedListings,
    migratedPhotoListings,
  };
}

