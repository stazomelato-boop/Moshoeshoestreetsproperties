import { formatShortSaDate } from './propertyFeatures.ts';
import type { Listing, ListingStatusDates, PropertyStatus } from './types.ts';

export type StatusDateFieldKey = keyof ListingStatusDates;

export interface StatusDateFieldSpec {
  key: StatusDateFieldKey;
  status: PropertyStatus;
  label: string;
  shortLabel: string;
}

export const STATUS_DATE_FIELDS: readonly StatusDateFieldSpec[] = [
  {
    key: 'soldDate',
    status: 'Sold',
    label: 'Date Sold',
    shortLabel: 'Sold',
  },
  {
    key: 'soldPendingDate',
    status: 'Sold (Pending)',
    label: 'Sold (Pending) Date',
    shortLabel: 'Sold (Pending)',
  },
  {
    key: 'withdrawnDate',
    status: 'Withdrawn',
    label: 'Date Withdrawn',
    shortLabel: 'Withdrawn',
  },
  {
    key: 'offMarketDate',
    status: 'Off-Market',
    label: 'Off-Market Date',
    shortLabel: 'Off-Market',
  },
  {
    key: 'mandateWithdrawnDate',
    status: 'Mandate Withdrawn',
    label: 'Mandate Withdrawn Date',
    shortLabel: 'Mandate Withdrawn',
  },
  {
    key: 'mandateCancelledDate',
    status: 'Mandate Cancelled',
    label: 'Mandate Cancelled Date',
    shortLabel: 'Mandate Cancelled',
  },
] as const;

const STATUS_TO_SPEC = new Map<PropertyStatus, StatusDateFieldSpec>(
  STATUS_DATE_FIELDS.map((spec) => [spec.status, spec]),
);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!ISO_DATE_RE.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

export function getStatusDateSpec(status: PropertyStatus | ''): StatusDateFieldSpec | null {
  if (!status) return null;
  return STATUS_TO_SPEC.get(status) ?? null;
}

export function getStatusDateField(status: PropertyStatus | ''): StatusDateFieldKey | null {
  return getStatusDateSpec(status)?.key ?? null;
}

export function getStatusDateLabel(status: PropertyStatus | ''): string | null {
  return getStatusDateSpec(status)?.label ?? null;
}

export function statusRequiresDate(status: PropertyStatus | ''): boolean {
  return getStatusDateSpec(status) !== null;
}

export function sanitizeStatusDates(raw: unknown): ListingStatusDates | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const cleaned: ListingStatusDates = {};

  for (const spec of STATUS_DATE_FIELDS) {
    const val = rec[spec.key];
    if (isValidIsoDate(val)) {
      cleaned[spec.key] = val.trim();
    }
  }

  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function applyStatusDateChange(
  existing: ListingStatusDates | undefined,
  newStatus: PropertyStatus,
  isoDate?: string,
): ListingStatusDates | undefined {
  const base = sanitizeStatusDates(existing) ?? {};
  const spec = getStatusDateSpec(newStatus);
  if (!spec) {
    return Object.keys(base).length > 0 ? base : undefined;
  }

  const next: ListingStatusDates = { ...base };
  if (isValidIsoDate(isoDate)) {
    next[spec.key] = isoDate.trim();
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

export interface RecordedStatusDateEntry {
  key: StatusDateFieldKey;
  status: PropertyStatus;
  label: string;
  shortLabel: string;
  isoDate: string;
  formatted: string;
}

export function getActiveStatusDate(
  listing: Pick<Listing, 'status' | 'statusDates'>,
): RecordedStatusDateEntry | null {
  const spec = getStatusDateSpec(listing.status);
  if (!spec || !listing.statusDates) return null;
  const isoDate = listing.statusDates[spec.key];
  if (!isValidIsoDate(isoDate)) return null;
  const formatted = formatShortSaDate(isoDate) ?? isoDate;
  return {
    key: spec.key,
    status: spec.status,
    label: spec.label,
    shortLabel: spec.shortLabel,
    isoDate,
    formatted,
  };
}

export function getRecordedStatusDateEntries(
  statusDates?: ListingStatusDates,
): RecordedStatusDateEntry[] {
  if (!statusDates) return [];
  const entries: RecordedStatusDateEntry[] = [];
  for (const spec of STATUS_DATE_FIELDS) {
    const isoDate = statusDates[spec.key];
    if (isValidIsoDate(isoDate)) {
      entries.push({
        key: spec.key,
        status: spec.status,
        label: spec.label,
        shortLabel: spec.shortLabel,
        isoDate,
        formatted: formatShortSaDate(isoDate) ?? isoDate,
      });
    }
  }
  return entries;
}
