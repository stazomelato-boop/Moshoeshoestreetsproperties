import { ArrowLeftRight, Calendar, CheckCircle2, EyeOff, Info, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { getSastDateString } from '../lib/metrics';
import {
  getActiveStatusDate,
  getRecordedStatusDateEntries,
  getStatusDateField,
  getStatusDateLabel,
  isValidIsoDate,
  statusRequiresDate,
} from '../lib/statusDates';
import type { Listing, PropertyStatus } from '../lib/types';

interface ChangeStatusModalProps {
  listing: Listing | null;
  onClose: () => void;
  onSubmit: (
    listing: Listing,
    newStatus: PropertyStatus,
    statusDate?: string,
  ) => Promise<void>;
}

const STATUS_TRANSITION_OPTIONS: PropertyStatus[] = [
  'Mandate Cancelled',
  'Mandate Withdrawn',
  'Withdrawn',
  'Sold',
  'Sold (Pending)',
];

const ACTIVE_MARKET_OPTIONS: PropertyStatus[] = [
  'Available',
  'Under Offer',
  'Off-Market',
];

function getStatusImpactNote(status: PropertyStatus | ''): {
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
  text: string;
} | null {
  switch (status) {
    case 'Mandate Cancelled':
      return {
        tone: 'rose',
        text: 'Marks the mandate as cancelled and automatically hides this property from the public website while preserving agency records.',
      };
    case 'Mandate Withdrawn':
      return {
        tone: 'rose',
        text: 'Marks the mandate as withdrawn and removes this property from the public website until reactivated.',
      };
    case 'Withdrawn':
      return {
        tone: 'rose',
        text: 'Marks the property as withdrawn from the market and hides it from the public website while preserving agency records.',
      };
    case 'Sold (Pending)':
      return {
        tone: 'amber',
        text: 'Displays the property as Sold (Pending) while transfer, bond approval, or final conditions are completed.',
      };
    case 'Sold':
      return {
        tone: 'emerald',
        text: 'Marks the property as Sold and automatically removes it from the public website while preserving agency records. Principal brokers can also log final commission and payout details using Close Sale.',
      };
    case 'Available':
      return {
        tone: 'emerald',
        text: 'Publishes this property as Available on the Moshoeshoe Street Properties website.',
      };
    case 'Under Offer':
      return {
        tone: 'amber',
        text: 'Shows the property as Under Offer on the website while negotiations or conditions are underway.',
      };
    case 'Off-Market':
      return {
        tone: 'slate',
        text: 'Temporarily hides this property from the public website without cancelling the mandate.',
      };
    default:
      return null;
  }
}

export function getStatusBadgeClasses(status: PropertyStatus): string {
  switch (status) {
    case 'Sold':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Sold (Pending)':
    case 'Under Offer':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Withdrawn':
    case 'Mandate Cancelled':
    case 'Mandate Withdrawn':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Available':
      return 'bg-teal-50 text-teal-900 border-teal-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export function ChangeStatusModal({
  listing,
  onClose,
  onSubmit,
}: ChangeStatusModalProps) {
  const [newStatus, setNewStatus] = useState<PropertyStatus | ''>('');
  const [statusDate, setStatusDate] = useState<string>(() => getSastDateString());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!listing) return null;

  const impact = getStatusImpactNote(newStatus);
  const requiresDate = statusRequiresDate(newStatus);
  const dateLabel = getStatusDateLabel(newStatus);
  const dateFieldKey = getStatusDateField(newStatus);
  const existingDateForNewStatus = dateFieldKey
    ? listing.statusDates?.[dateFieldKey]
    : undefined;
  const activeStatusDate = getActiveStatusDate(listing);
  const recordedDates = getRecordedStatusDateEntries(listing.statusDates);

  const isUnchangedStatus = newStatus === listing.status;
  const isDateEditedForSameStatus =
    isUnchangedStatus &&
    requiresDate &&
    isValidIsoDate(statusDate) &&
    statusDate !== existingDateForNewStatus;

  const handleStatusSelect = (nextStatus: PropertyStatus | '') => {
    setNewStatus(nextStatus);
    setError('');
    const field = getStatusDateField(nextStatus);
    if (field) {
      const saved = listing.statusDates?.[field];
      setStatusDate(saved && isValidIsoDate(saved) ? saved : getSastDateString());
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newStatus) {
      setError('Please select a new status to continue.');
      return;
    }
    if (requiresDate && !isValidIsoDate(statusDate)) {
      setError(`Please select a valid ${dateLabel ?? 'status date'} to continue.`);
      return;
    }
    if (isUnchangedStatus && !isDateEditedForSameStatus) {
      onClose();
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await onSubmit(
        listing,
        newStatus,
        requiresDate ? statusDate.trim() : undefined,
      );
      setNewStatus('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update property status.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-label={`Change status for ${listing.title}`}
    >
      <div className="bg-white border border-slate-200 border-t-4 border-t-emerald-600 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
                {listing.referenceCode} · Property Mandate Status
              </p>
              <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 mt-0.5">
                Change Status
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {listing.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close change status modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 bg-slate-50/60">
          {error && (
            <div
              role="alert"
              className="p-3 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg"
            >
              {error}
            </div>
          )}

          <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <span className="text-xs font-medium text-slate-500">Current Status</span>
              <div className="flex items-center gap-2 flex-wrap justify-end">
                {activeStatusDate && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    {activeStatusDate.formatted}
                  </span>
                )}
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-md border ${getStatusBadgeClasses(listing.status)}`}
                >
                  {listing.status}
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="change-status-select"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                New Status
              </label>
              <select
                id="change-status-select"
                disabled={submitting}
                value={newStatus}
                onChange={(e) =>
                  handleStatusSelect(e.target.value as PropertyStatus | '')
                }
                className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="">Please select</option>
                <optgroup label="Mandate & Sale Outcomes">
                  {STATUS_TRANSITION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Market & Active Statuses">
                  {ACTIVE_MARKET_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {requiresDate && dateLabel && (
              <div className="pt-1">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="change-status-date"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{dateLabel}</span>
                    <span className="text-rose-600" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setStatusDate(getSastDateString());
                      setError('');
                    }}
                    className="text-[11px] font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
                  >
                    Set to Today
                  </button>
                </div>
                <input
                  id="change-status-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={statusDate}
                  onChange={(e) => {
                    setStatusDate(e.target.value);
                    setError('');
                  }}
                  className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Specify the exact date this property was marked as{' '}
                  <span className="font-medium text-slate-700">{newStatus}</span>.
                </p>
              </div>
            )}

            {impact && (
              <div
                className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs leading-relaxed ${
                  impact.tone === 'rose'
                    ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                    : impact.tone === 'amber'
                      ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                      : impact.tone === 'emerald'
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                        : 'bg-slate-100/80 border-slate-200 text-slate-700'
                }`}
              >
                {impact.tone === 'rose' || impact.tone === 'slate' ? (
                  <EyeOff className="w-4 h-4 shrink-0 mt-0.5" />
                ) : impact.tone === 'emerald' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                ) : (
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                )}
                <span>{impact.text}</span>
              </div>
            )}

            {recordedDates.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Recorded Status Dates
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {recordedDates.map((entry) => (
                    <span
                      key={entry.key}
                      className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium bg-slate-50 text-slate-700 border border-slate-200 rounded-md"
                    >
                      <Calendar className="w-3 h-3 text-emerald-700 shrink-0" />
                      <span>{entry.shortLabel}:</span>
                      <span className="font-mono text-slate-900">{entry.formatted}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !newStatus || (requiresDate && !statusDate)}
              className="h-9 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs disabled:opacity-50 transition-colors"
            >
              {submitting
                ? 'Updating...'
                : isDateEditedForSameStatus
                  ? 'Save Status Date'
                  : isUnchangedStatus
                    ? 'Keep Current Status'
                    : 'Update Status'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
