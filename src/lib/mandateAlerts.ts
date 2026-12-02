import {
  getCalendarDaysBetween,
  getQuarterInfoForDate,
  getSastDateString,
} from './metrics.ts';
import {
  formatShortSaDate,
  sanitizeMandateDetails,
} from './propertyFeatures.ts';
import { isValidIsoDate } from './statusDates.ts';
import type {
  AgencyStore,
  Listing,
  ListingMandateDetails,
  MilestoneNotification,
  PropertyStatus,
} from './types.ts';

export const MANDATE_EXPIRY_RULE_ID = 'system-mandate-expiry';
export const MANDATE_EXPIRY_WARNING_DAYS = 14;

const ACTIVE_MANDATE_STATUSES: ReadonlySet<PropertyStatus> = new Set([
  'Available',
  'Under Offer',
]);

export type MandateExpiryState = 'expired' | 'expiring_soon' | 'active' | 'none';

export interface MandateExpiryInfo {
  state: MandateExpiryState;
  expiryDate?: string;
  formattedDate?: string;
  daysRemaining?: number;
  statusLabel?: string;
}

/**
 * Adds a whole number of calendar months to an ISO YYYY-MM-DD date in UTC,
 * clamping end-of-month overflow cleanly (e.g. Jan 31 + 1 month -> Feb 28/29).
 */
export function addMonthsIsoDate(baseIso: string, months: number): string {
  const safeBase = isValidIsoDate(baseIso) ? baseIso : getSastDateString();
  const [y, m, d] = safeBase.split('-').map(Number);
  const totalMonths = (m - 1) + months;
  const targetYear = y + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDayInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDayInTargetMonth);
  const yyyy = String(targetYear).padStart(4, '0');
  const mm = String(targetMonth + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getSignedDayDiff(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

/**
 * Resolves the effective mandate expiry date for a listing.
 * Prefers `mandateExpiryDate`; falls back to `soleMandateEndDate` when set.
 */
export function getEffectiveMandateExpiryDate(
  listing: Pick<Listing, 'mandateDetails'>,
): string | undefined {
  const m = listing.mandateDetails;
  if (!m) return undefined;
  if (isValidIsoDate(m.mandateExpiryDate)) return m.mandateExpiryDate;
  if (isValidIsoDate(m.soleMandateEndDate)) return m.soleMandateEndDate;
  return undefined;
}

/**
 * Evaluates whether an active listing's mandate has expired, is expiring within
 * the warning window (14 days), or is comfortably active.
 */
export function getMandateExpiryInfo(
  listing: Pick<Listing, 'status' | 'mandateDetails'>,
  todaySast: string = getSastDateString(),
): MandateExpiryInfo {
  if (!ACTIVE_MANDATE_STATUSES.has(listing.status)) {
    return { state: 'none' };
  }
  const expiryDate = getEffectiveMandateExpiryDate(listing);
  if (!expiryDate || !isValidIsoDate(todaySast)) {
    return { state: 'none' };
  }

  const daysRemaining = getSignedDayDiff(todaySast, expiryDate);
  const formattedDate = formatShortSaDate(expiryDate) ?? expiryDate;

  if (daysRemaining <= 0) {
    const daysOverdue = Math.abs(daysRemaining);
    const statusLabel =
      daysOverdue === 0
        ? `Mandate expires today (${formattedDate})`
        : `Mandate expired ${daysOverdue} day${daysOverdue === 1 ? '' : 's'} ago (${formattedDate})`;
    return {
      state: 'expired',
      expiryDate,
      formattedDate,
      daysRemaining,
      statusLabel,
    };
  }

  if (daysRemaining <= MANDATE_EXPIRY_WARNING_DAYS) {
    return {
      state: 'expiring_soon',
      expiryDate,
      formattedDate,
      daysRemaining,
      statusLabel: `Mandate expires in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} (${formattedDate})`,
    };
  }

  return {
    state: 'active',
    expiryDate,
    formattedDate,
    daysRemaining,
    statusLabel: `Mandate valid until ${formattedDate}`,
  };
}

/**
 * Checks whether a MANDATE_EXPIRY notification belongs to a given listing agent
 * (either as primary listing agent or co-listing agent).
 */
export function isMandateNotificationForAgent(
  notification: MilestoneNotification,
  agentId: string,
  listings: ReadonlyArray<Pick<Listing, 'id' | 'agentId' | 'mandateDetails'>>,
): boolean {
  if (notification.triggerType !== 'MANDATE_EXPIRY') return false;
  if (notification.agentId === agentId) return true;
  if (!notification.listingId) return false;
  const listing = listings.find((l) => l.id === notification.listingId);
  if (!listing) return false;
  if (listing.agentId === agentId) return true;
  return Boolean(listing.mandateDetails?.coListingAgentIds?.includes(agentId));
}

export function buildMandateExpiryNotificationId(
  listingId: string,
  state: 'expired' | 'expiring_soon',
  expiryDate: string,
): string {
  const prefix = state === 'expired' ? 'notif-mandate-exp' : 'notif-mandate-soon';
  const safeListingId = listingId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `${prefix}-${safeListingId}-${expiryDate}`;
}

export interface SyncMandateAlertsResult {
  notifications: MilestoneNotification[];
  changed: boolean;
  added: MilestoneNotification[];
  removedIds: string[];
}

/**
 * Automatically generates mandate expiry notifications for active listings whose
 * mandate has expired or is expiring within 14 days, targeting the listing agent,
 * and cleans up stale alerts once a mandate is renewed or the listing is closed.
 */
export function syncMandateExpiryNotifications(
  store: Pick<AgencyStore, 'listings' | 'agents' | 'notifications'>,
  todaySast: string = getSastDateString(),
): SyncMandateAlertsResult {
  const existing = store.notifications ?? [];
  const existingById = new Map(existing.map((n) => [n.id, n]));
  const agentById = new Map(store.agents.map((a) => [a.id, a]));
  const currentPeriodId = getQuarterInfoForDate(todaySast).id;

  const desiredMandateAlerts = new Map<string, MilestoneNotification>();

  for (const listing of store.listings) {
    const info = getMandateExpiryInfo(listing, todaySast);
    if (info.state !== 'expired' && info.state !== 'expiring_soon') continue;
    if (!info.expiryDate || !info.formattedDate || info.daysRemaining === undefined) continue;

    const notifId = buildMandateExpiryNotificationId(
      listing.id,
      info.state,
      info.expiryDate,
    );
    const prev = existingById.get(notifId);
    const primaryAgent = agentById.get(listing.agentId);
    const agentName = primaryAgent?.name ?? 'Listing Agent';

    const coAgentNames = (listing.mandateDetails?.coListingAgentIds ?? [])
      .map((id) => agentById.get(id)?.name)
      .filter((name): name is string => Boolean(name));
    const coNote =
      coAgentNames.length > 0 ? ` · Co-agent: ${coAgentNames.join(', ')}` : '';

    const agreementLabel = listing.mandateDetails?.mandateAgreement
      ? `${listing.mandateDetails.mandateAgreement} mandate`
      : 'Mandate';

    let ruleTitle: string;
    let message: string;
    if (info.state === 'expired') {
      const daysOverdue = Math.abs(info.daysRemaining);
      const whenText =
        daysOverdue === 0
          ? `expires today (${info.formattedDate})`
          : `expired on ${info.formattedDate} (${daysOverdue} day${daysOverdue === 1 ? '' : 's'} ago)`;
      ruleTitle = 'Mandate Expired — Renewal Required';
      message = `${agreementLabel} for ${listing.referenceCode} (${listing.title} · ${listing.suburb}) ${whenText}. Please contact the seller and renew the mandate.`;
    } else {
      ruleTitle = 'Mandate Expiring Soon';
      message = `${agreementLabel} for ${listing.referenceCode} (${listing.title} · ${listing.suburb}) expires in ${info.daysRemaining} day${info.daysRemaining === 1 ? '' : 's'} (${info.formattedDate}). Arrange renewal with the seller before expiry.`;
    }

    const alert: MilestoneNotification = {
      id: notifId,
      ruleId: MANDATE_EXPIRY_RULE_ID,
      ruleTitle,
      triggerType: 'MANDATE_EXPIRY',
      periodId: listing.periodId || currentPeriodId,
      agentId: listing.agentId,
      agentName,
      listingId: listing.id,
      message,
      incentiveNote: `Action: Renew mandate (${agentName}${coNote})`,
      achievedAt: prev?.achievedAt ?? `${todaySast}T08:00:00+02:00`,
      read: prev ? prev.read : false,
    };

    desiredMandateAlerts.set(notifId, alert);
  }

  let changed = false;
  const added: MilestoneNotification[] = [];
  const removedIds: string[] = [];

  const nonMandateNotifications = existing.filter(
    (n) => n.triggerType !== 'MANDATE_EXPIRY',
  );
  const existingMandateNotifications = existing.filter(
    (n) => n.triggerType === 'MANDATE_EXPIRY',
  );

  for (const old of existingMandateNotifications) {
    if (!desiredMandateAlerts.has(old.id)) {
      removedIds.push(old.id);
      changed = true;
    }
  }

  const nextMandateNotifications: MilestoneNotification[] = [];
  for (const [id, desired] of desiredMandateAlerts.entries()) {
    const prev = existingById.get(id);
    if (!prev) {
      added.push(desired);
      changed = true;
    } else if (
      prev.message !== desired.message ||
      prev.ruleTitle !== desired.ruleTitle ||
      prev.agentId !== desired.agentId ||
      prev.agentName !== desired.agentName ||
      prev.incentiveNote !== desired.incentiveNote
    ) {
      changed = true;
    }
    nextMandateNotifications.push(desired);
  }

  // Sort mandate alerts: expired first, then soonest expiry
  nextMandateNotifications.sort((a, b) => {
    const aExp = a.id.startsWith('notif-mandate-exp-') ? 0 : 1;
    const bExp = b.id.startsWith('notif-mandate-exp-') ? 0 : 1;
    if (aExp !== bExp) return aExp - bExp;
    return a.id.localeCompare(b.id);
  });

  const combined = [...nextMandateNotifications, ...nonMandateNotifications];
  return {
    notifications: combined,
    changed,
    added,
    removedIds,
  };
}

export interface RenewMandateOptions {
  mandateSignedDate: string;
  mandateExpiryDate: string;
  mandateAgreement?: ListingMandateDetails['mandateAgreement'];
  syncSoleDates?: boolean;
}

/**
 * Produces updated, sanitized mandate details when an agent renews an expired
 * or expiring listing mandate, preserving seller contacts, source, and co-agents.
 */
export function buildRenewedMandateDetails(
  existing: ListingMandateDetails | undefined,
  options: RenewMandateOptions,
): ListingMandateDetails {
  const agreement =
    options.mandateAgreement ?? existing?.mandateAgreement ?? 'Sole';
  const shouldSyncSole =
    agreement === 'Sole' &&
    (options.syncSoleDates ?? Boolean(existing?.soleMandateEndDate || existing?.soleMandateStartDate));

  const next: ListingMandateDetails = {
    ...(existing ?? {}),
    mandateSignedDate: options.mandateSignedDate,
    mandateExpiryDate: options.mandateExpiryDate,
    mandateAgreement: agreement,
    ...(shouldSyncSole
      ? {
          soleMandateStartDate: options.mandateSignedDate,
          soleMandateEndDate: options.mandateExpiryDate,
        }
      : {}),
  };

  return sanitizeMandateDetails(next) ?? {
    mandateSignedDate: options.mandateSignedDate,
    mandateExpiryDate: options.mandateExpiryDate,
    mandateAgreement: agreement,
  };
}

/**
 * Validates that renewal dates are valid calendar dates and that the new expiry
 * is strictly after the renewal signed date (and after today).
 */
export function validateMandateRenewalDates(
  signedDate: string,
  expiryDate: string,
  todaySast: string = getSastDateString(),
): { ok: true; durationDays: number } | { ok: false; error: string } {
  if (!isValidIsoDate(signedDate)) {
    return { ok: false, error: 'Please select a valid renewal signed date.' };
  }
  if (!isValidIsoDate(expiryDate)) {
    return { ok: false, error: 'Please select a valid new mandate expiry date.' };
  }
  if (expiryDate <= signedDate) {
    return {
      ok: false,
      error: 'New mandate expiry date must be after the renewal signed date.',
    };
  }
  if (isValidIsoDate(todaySast) && expiryDate <= todaySast) {
    return {
      ok: false,
      error: 'New mandate expiry date must be a future date.',
    };
  }
  return {
    ok: true,
    durationDays: Math.max(1, getCalendarDaysBetween(signedDate, expiryDate)),
  };
}
