import { formatCurrency } from './metrics.ts';
import { formatShortSaDate } from './propertyFeatures.ts';
import { getActiveStatusDate, STATUS_DATE_FIELDS } from './statusDates.ts';
import type {
  ActivityActionType,
  AgencyStore,
  AgentActivityLog,
  ClientInquiry,
  Listing,
  Sale,
} from './types.ts';

export const MAX_ACTIVITY_LOGS = 1000;

export const ACTIVITY_ACTION_LABELS: Record<ActivityActionType, string> = {
  login: 'Portal Login',
  listing_created: 'Listing Added',
  listing_updated: 'Listing Edited',
  listing_deleted: 'Listing Removed',
  photos_uploaded: 'Photos Uploaded',
  attachments_uploaded: 'Attachments Uploaded',
  inquiry_logged: 'Inquiry Logged',
  inquiry_updated: 'Inquiry Updated',
  inquiry_deleted: 'Inquiry Removed',
  sale_recorded: 'Sale Recorded',
  payout_updated: 'Payout Updated',
  agent_updated: 'Agent Updated',
  weekly_summary: 'Weekly Summary',
  calendar_event: 'Calendar Activity',
};

export function createActivityLogEntry(params: {
  actorAgentId: string;
  actorName: string;
  actorRole: string;
  action: ActivityActionType;
  summary: string;
  details?: string;
  targetListingId?: string;
  targetListingRef?: string;
  targetAgentId?: string;
  createdAt?: string;
}): AgentActivityLog {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    actorAgentId: params.actorAgentId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: params.action,
    summary: params.summary,
    ...(params.details ? { details: params.details } : {}),
    ...(params.targetListingId ? { targetListingId: params.targetListingId } : {}),
    ...(params.targetListingRef ? { targetListingRef: params.targetListingRef } : {}),
    ...(params.targetAgentId ? { targetAgentId: params.targetAgentId } : {}),
    createdAt: params.createdAt ?? new Date().toISOString(),
  };
}

/**
 * Produces a concise, human-readable list of field changes when a listing is edited,
 * plus whether the edit was purely an inquiry counter increment.
 */
export function describeListingChanges(
  before: Listing,
  after: Listing,
): { action: 'inquiry_logged' | 'listing_updated'; summary: string; details: string } {
  const changes: string[] = [];

  if (before.title !== after.title) {
    changes.push(`Title changed to "${after.title}"`);
  }
  if (before.askingPrice !== after.askingPrice) {
    changes.push(
      `Asking price changed from ${formatCurrency(before.askingPrice)} to ${formatCurrency(after.askingPrice)}`,
    );
  }
  if (before.status !== after.status) {
    const activeDate = getActiveStatusDate(after);
    changes.push(
      activeDate
        ? `Status changed from ${before.status} to ${after.status} (${activeDate.label}: ${activeDate.formatted})`
        : `Status changed from ${before.status} to ${after.status}`,
    );
  } else {
    const updatedDateParts: string[] = [];
    for (const spec of STATUS_DATE_FIELDS) {
      const prevVal = before.statusDates?.[spec.key] ?? '';
      const nextVal = after.statusDates?.[spec.key] ?? '';
      if (prevVal !== nextVal) {
        updatedDateParts.push(
          nextVal
            ? `${spec.label} set to ${formatShortSaDate(nextVal) ?? nextVal}`
            : `${spec.label} cleared`,
        );
      }
    }
    if (updatedDateParts.length > 0) {
      changes.push(updatedDateParts.join(', '));
    }
  }
  if (before.address !== after.address || before.suburb !== after.suburb) {
    changes.push(`Location updated to ${after.address}, ${after.suburb}`);
  }
  const prevExpiry = before.mandateDetails?.mandateExpiryDate ?? '';
  const nextExpiry = after.mandateDetails?.mandateExpiryDate ?? '';
  if (prevExpiry !== nextExpiry) {
    const nextFmt = nextExpiry ? (formatShortSaDate(nextExpiry) ?? nextExpiry) : '';
    if (nextExpiry && (!prevExpiry || nextExpiry > prevExpiry)) {
      changes.push(`Mandate renewed (new expiry: ${nextFmt})`);
    } else if (nextExpiry) {
      changes.push(`Mandate expiry updated to ${nextFmt}`);
    } else {
      changes.push('Mandate expiry date cleared');
    }
  }
  if (before.propertyType !== after.propertyType) {
    changes.push(`Property type changed to ${after.propertyType}`);
  }
  if ((before.description ?? '') !== (after.description ?? '')) {
    changes.push('Property description updated');
  }
  const beforePhotos = before.photos?.length ?? (before.imageUrl ? 1 : 0);
  const afterPhotos = after.photos?.length ?? (after.imageUrl ? 1 : 0);
  if (afterPhotos !== beforePhotos) {
    const diff = afterPhotos - beforePhotos;
    changes.push(
      diff > 0
        ? `Added ${diff} house photo${diff === 1 ? '' : 's'} (${afterPhotos} total)`
        : `Removed ${Math.abs(diff)} house photo${Math.abs(diff) === 1 ? '' : 's'} (${afterPhotos} total)`,
    );
  } else if (before.imageUrl !== after.imageUrl) {
    changes.push('Cover photo changed');
  }
  const beforeAttachments = before.attachments?.length ?? 0;
  const afterAttachments = after.attachments?.length ?? 0;
  if (afterAttachments !== beforeAttachments) {
    const diff = afterAttachments - beforeAttachments;
    changes.push(
      diff > 0
        ? `Added ${diff} mandate attachment${diff === 1 ? '' : 's'} (${afterAttachments} total)`
        : `Removed ${Math.abs(diff)} mandate attachment${Math.abs(diff) === 1 ? '' : 's'} (${afterAttachments} total)`,
    );
  }
  if (before.viewings !== after.viewings) {
    changes.push(`Viewings updated from ${before.viewings} to ${after.viewings}`);
  }
  if (before.daysOnMarket !== after.daysOnMarket) {
    changes.push(`Days on market updated to ${after.daysOnMarket}d`);
  }

  const inquiryDelta = after.inquiries - before.inquiries;
  if (inquiryDelta !== 0) {
    changes.push(
      inquiryDelta > 0
        ? `Logged +${inquiryDelta} inquiry (${after.inquiries} total)`
        : `Inquiries updated to ${after.inquiries}`,
    );
  }

  if (changes.length === 1 && inquiryDelta > 0) {
    return {
      action: 'inquiry_logged',
      summary: `Logged +${inquiryDelta} inquiry on ${after.referenceCode} (${after.title})`,
      details: `Total inquiries now ${after.inquiries}`,
    };
  }

  if (changes.length === 0) {
    return {
      action: 'listing_updated',
      summary: `Saved ${after.referenceCode} (${after.title})`,
      details: 'No field values changed',
    };
  }

  return {
    action: 'listing_updated',
    summary: `Updated ${after.referenceCode} (${after.title})`,
    details: changes.join(' · '),
  };
}

export interface IndividualAdvisorOverview {
  agentId: string;
  listings: Listing[];
  inquiries: ClientInquiry[];
  sales: Sale[];
  logs: AgentActivityLog[];
  lastLoginAt: string | null;
  lastActivityAt: string | null;
  totalActions: number;
  totalPhotos: number;
}

export function summarizeAgentActivity(
  agentId: string,
  store: AgencyStore,
): IndividualAdvisorOverview {
  const listings = store.listings.filter((l) => l.agentId === agentId);
  const listingIds = new Set(listings.map((l) => l.id));
  const inquiries = (store.clientInquiries ?? []).filter(
    (inq) => inq.agentId === agentId || listingIds.has(inq.listingId),
  );
  const sales = store.sales.filter((s) => s.agentId === agentId);
  const logs = (store.activityLogs ?? [])
    .filter((log) => log.actorAgentId === agentId || log.targetAgentId === agentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const actorLogs = logs.filter((log) => log.actorAgentId === agentId);
  const lastLoginAt = actorLogs.find((log) => log.action === 'login')?.createdAt ?? null;
  const lastActivityAt = actorLogs[0]?.createdAt ?? null;
  const totalPhotos = listings.reduce(
    (sum, l) => sum + (l.photos && l.photos.length > 0 ? l.photos.length : l.imageUrl ? 1 : 0),
    0,
  );

  return {
    agentId,
    listings,
    inquiries,
    sales,
    logs,
    lastLoginAt,
    lastActivityAt,
    totalActions: actorLogs.length,
    totalPhotos,
  };
}

export type ActivityFilterCategory =
  | 'ALL'
  | 'login'
  | 'listings'
  | 'photos'
  | 'inquiries'
  | 'sales'
  | 'other';

export function filterActivityLogs(
  logs: AgentActivityLog[],
  filters: {
    agentId?: string;
    category?: ActivityFilterCategory;
    query?: string;
  },
): AgentActivityLog[] {
  const q = (filters.query ?? '').trim().toLowerCase();
  return logs.filter((log) => {
    if (filters.agentId && filters.agentId !== 'ALL') {
      if (log.actorAgentId !== filters.agentId && log.targetAgentId !== filters.agentId) {
        return false;
      }
    }
    if (filters.category && filters.category !== 'ALL') {
      if (filters.category === 'login' && log.action !== 'login') return false;
      if (
        filters.category === 'listings' &&
        !['listing_created', 'listing_updated', 'listing_deleted'].includes(log.action)
      ) {
        return false;
      }
      if (
        filters.category === 'photos' &&
        !['photos_uploaded', 'attachments_uploaded'].includes(log.action)
      ) {
        return false;
      }
      if (
        filters.category === 'inquiries' &&
        !['inquiry_logged', 'inquiry_updated', 'inquiry_deleted'].includes(log.action)
      ) {
        return false;
      }
      if (
        filters.category === 'sales' &&
        !['sale_recorded', 'payout_updated'].includes(log.action)
      ) {
        return false;
      }
      if (
        filters.category === 'other' &&
        !['agent_updated', 'weekly_summary', 'calendar_event'].includes(log.action)
      ) {
        return false;
      }
    }
    if (q) {
      const hay = `${log.actorName} ${log.summary} ${log.details ?? ''} ${log.targetListingRef ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function formatActivityTimestampSast(iso: string | null): string {
  if (!iso) return 'No activity recorded yet';
  try {
    return new Intl.DateTimeFormat('en-ZA', {
      timeZone: 'Africa/Johannesburg',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}
