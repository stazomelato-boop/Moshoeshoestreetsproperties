import { AlertTriangle, Calendar, RefreshCw, User, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  addMonthsIsoDate,
  buildRenewedMandateDetails,
  getMandateExpiryInfo,
  validateMandateRenewalDates,
} from '../lib/mandateAlerts';
import { getSastDateString } from '../lib/metrics';
import { MANDATE_AGREEMENTS } from '../lib/propertyFeatures';
import type { Listing, ListingMandateDetails } from '../lib/types';

interface RenewMandateModalProps {
  open: boolean;
  listing: Listing | null;
  agentName?: string;
  onClose: () => void;
  onSubmit: (
    listing: Listing,
    renewedMandateDetails: ListingMandateDetails,
  ) => Promise<void>;
}

const DURATION_PRESETS = [
  { label: '+3 Months', months: 3 },
  { label: '+6 Months', months: 6 },
  { label: '+12 Months', months: 12 },
] as const;

export function RenewMandateModal({
  open,
  listing,
  agentName,
  onClose,
  onSubmit,
}: RenewMandateModalProps) {
  const todaySast = getSastDateString();
  const [signedDate, setSignedDate] = useState<string>(todaySast);
  const [expiryDate, setExpiryDate] = useState<string>(() =>
    addMonthsIsoDate(todaySast, 6),
  );
  const [mandateAgreement, setMandateAgreement] = useState<
    NonNullable<ListingMandateDetails['mandateAgreement']>
  >(listing?.mandateDetails?.mandateAgreement ?? 'Sole');
  const [syncSoleDates, setSyncSoleDates] = useState<boolean>(
    (listing?.mandateDetails?.mandateAgreement ?? 'Sole') === 'Sole',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open || !listing) return null;

  const expiryInfo = getMandateExpiryInfo(listing, todaySast);
  const primarySeller = listing.mandateDetails?.contacts?.[0];
  const validation = validateMandateRenewalDates(signedDate, expiryDate, todaySast);

  const handleApplyPreset = (months: number) => {
    const base = signedDate || todaySast;
    setExpiryDate(addMonthsIsoDate(base, months));
    setError('');
  };

  const handleSignedDateChange = (nextSigned: string) => {
    setSignedDate(nextSigned);
    setError('');
    if (nextSigned && expiryDate && expiryDate <= nextSigned) {
      setExpiryDate(addMonthsIsoDate(nextSigned, 6));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateMandateRenewalDates(signedDate, expiryDate, todaySast);
    if (!check.ok) {
      setError(check.error);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const updatedMandate = buildRenewedMandateDetails(listing.mandateDetails, {
        mandateSignedDate: signedDate,
        mandateExpiryDate: expiryDate,
        mandateAgreement,
        syncSoleDates: mandateAgreement === 'Sole' && syncSoleDates,
      });
      await onSubmit(listing, updatedMandate);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to renew property mandate.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="renew-mandate-heading"
    >
      <div className="bg-white border border-slate-200 border-t-4 border-t-emerald-600 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0 mt-0.5">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                {listing.referenceCode} · Mandate Renewal
              </p>
              <h2
                id="renew-mandate-heading"
                className="font-display text-lg font-semibold text-slate-900 leading-tight mt-0.5"
              >
                Renew Property Mandate
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {listing.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close renew mandate modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
            >
              {error}
            </div>
          )}

          {/* Current Mandate Status Banner */}
          <div
            className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
              expiryInfo.state === 'expired'
                ? 'bg-rose-50/90 border-rose-200 text-rose-900'
                : expiryInfo.state === 'expiring_soon'
                  ? 'bg-amber-50/90 border-amber-200 text-amber-950'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {expiryInfo.statusLabel ?? 'No previous mandate expiry date recorded'}
              </span>
              {agentName && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium opacity-80 shrink-0">
                  <User className="w-3 h-3" />
                  {agentName}
                </span>
              )}
            </div>
            {primarySeller && primarySeller.fullName && (
              <p className="text-[11px] opacity-85">
                Seller on file: <strong className="font-semibold">{primarySeller.fullName}</strong>
                {primarySeller.mobile ? ` · ${primarySeller.mobile}` : ''}
                {primarySeller.email ? ` · ${primarySeller.email}` : ''}
              </p>
            )}
          </div>

          {/* Renewal Form Card */}
          <div className="p-4 rounded-xl border border-slate-200/90 bg-white space-y-4">
            {/* Quick Renewal Term Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <span className="text-xs font-medium text-slate-600">
                Quick Renewal Term
              </span>
              <div className="flex items-center gap-1.5">
                {DURATION_PRESETS.map((preset) => {
                  const targetDate = addMonthsIsoDate(signedDate || todaySast, preset.months);
                  const isSelected = expiryDate === targetDate;
                  return (
                    <button
                      key={preset.months}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleApplyPreset(preset.months)}
                      className={`h-7 px-2.5 text-xs font-semibold rounded-md border transition-colors ${
                        isSelected
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="renew-mandate-signed"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Renewal Signed Date</span>
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  id="renew-mandate-signed"
                  type="date"
                  required
                  disabled={submitting}
                  value={signedDate}
                  onChange={(e) => handleSignedDateChange(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label
                  htmlFor="renew-mandate-expiry"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                  <span>New Expiry Date</span>
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  id="renew-mandate-expiry"
                  type="date"
                  required
                  disabled={submitting}
                  value={expiryDate}
                  onChange={(e) => {
                    setExpiryDate(e.target.value);
                    setError('');
                  }}
                  className="w-full h-10 px-3 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="renew-mandate-agreement"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Mandate Agreement
              </label>
              <select
                id="renew-mandate-agreement"
                disabled={submitting}
                value={mandateAgreement}
                onChange={(e) => {
                  const val = e.target.value as NonNullable<
                    ListingMandateDetails['mandateAgreement']
                  >;
                  setMandateAgreement(val);
                  if (val === 'Sole') setSyncSoleDates(true);
                }}
                className="w-full h-10 px-3 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                {MANDATE_AGREEMENTS.map((ag) => (
                  <option key={ag} value={ag}>
                    {ag}
                  </option>
                ))}
              </select>
            </div>

            {mandateAgreement === 'Sole' && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={syncSoleDates}
                  disabled={submitting}
                  onChange={(e) => setSyncSoleDates(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>Also update Sole Mandate Start &amp; End dates to match renewal</span>
              </label>
            )}

            {validation.ok && (
              <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200/80 rounded-lg px-3 py-2">
                Mandate will be active for <strong>{validation.durationDays} days</strong> and the expiry alert will clear immediately upon saving.
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !validation.ok}
              className="h-9 px-5 inline-flex items-center gap-1.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors disabled:opacity-45 disabled:cursor-not-allowed shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${submitting ? 'animate-spin' : ''}`} />
              <span>{submitting ? 'Renewing...' : 'Save Mandate Renewal'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
