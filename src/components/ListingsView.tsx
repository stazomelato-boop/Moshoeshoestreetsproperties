import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { downloadListingAttachment } from '../lib/attachmentDownload';
import { formatAttachmentSize, getAttachmentTypeBadge } from '../lib/attachments';
import { getMandateExpiryInfo } from '../lib/mandateAlerts';
import { formatCurrency } from '../lib/metrics';
import { getListingPhotos } from '../lib/photos';
import {
  formatPropertySize,
  formatShortSaDate,
  summarizePropertyRooms,
} from '../lib/propertyFeatures';
import {
  getActiveStatusDate,
  getRecordedStatusDateEntries,
} from '../lib/statusDates';
import type {
  Agent,
  ClientInquiry,
  ClientInquiryStatus,
  Listing,
  ListingAttachment,
  PropertyStatus,
} from '../lib/types';
import { ChangeStatusModal, getStatusBadgeClasses } from './ChangeStatusModal';
import { InquiriesView } from './InquiriesView';
import { ListingGalleryModal } from './ListingGalleryModal';
import { PropertyImage } from './PropertyImage';

interface ListingsViewProps {
  listings: Listing[];
  agents: Agent[];
  selectedPeriodId: string;
  isAdmin?: boolean;
  clientInquiries?: ClientInquiry[];
  onUpdateInquiryStatus?: (id: string, status: ClientInquiryStatus) => Promise<void>;
  onDeleteInquiry?: (id: string) => Promise<void>;
  onNewListing: () => void;
  onEditListing: (listing: Listing) => void;
  onManagePhotos: (listing: Listing) => void;
  onManageAttachments?: (listing: Listing) => void;
  onChangeListingStatus?: (
    listing: Listing,
    newStatus: PropertyStatus,
    statusDate?: string,
  ) => Promise<void>;
  onRenewMandate?: (listing: Listing) => void;
  onRecordSaleForListing: (listing: Listing) => void;
  onQuickIncrementInquiry: (listing: Listing) => void;
  onDeleteListing?: (listingId: string) => Promise<void>;
}

const STATUS_FILTERS: Array<'All' | PropertyStatus> = [
  'All',
  'Available',
  'Under Offer',
  'Sold (Pending)',
  'Sold',
  'Withdrawn',
  'Mandate Cancelled',
  'Mandate Withdrawn',
  'Off-Market',
];

export function ListingsView({
  listings,
  agents,
  selectedPeriodId,
  isAdmin = true,
  clientInquiries,
  onUpdateInquiryStatus,
  onDeleteInquiry,
  onNewListing,
  onEditListing,
  onManagePhotos,
  onManageAttachments,
  onChangeListingStatus,
  onRenewMandate,
  onRecordSaleForListing,
  onQuickIncrementInquiry,
  onDeleteListing,
}: ListingsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | PropertyStatus>('All');
  const [agentFilter, setAgentFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [scopeToPeriod, setScopeToPeriod] = useState(false);
  const [cardPhotoIndex, setCardPhotoIndex] = useState<Record<string, number>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [statusModalListing, setStatusModalListing] = useState<Listing | null>(null);
  const [downloadingAttId, setDownloadingAttId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState('');
  const [galleryState, setGalleryState] = useState<{
    listingId: string;
    index: number;
  } | null>(null);

  const handleDownloadAttachment = async (att: ListingAttachment) => {
    setDownloadError('');
    setDownloadingAttId(att.id);
    try {
      await downloadListingAttachment(att);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Unable to download attachment.');
    } finally {
      setDownloadingAttId(null);
    }
  };

  const agentMap = useMemo(
    () => new Map(agents.map((a) => [a.id, a.name])),
    [agents],
  );

  const activeGalleryListing = useMemo(
    () =>
      galleryState
        ? listings.find((l) => l.id === galleryState.listingId) ?? null
        : null,
    [galleryState, listings],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listings.filter((l) => {
      if (scopeToPeriod && selectedPeriodId !== 'ALL' && l.periodId !== selectedPeriodId) {
        return false;
      }
      if (statusFilter !== 'All' && l.status !== statusFilter) return false;
      if (agentFilter !== 'ALL' && l.agentId !== agentFilter) return false;
      if (
        q &&
        !l.title.toLowerCase().includes(q) &&
        !l.address.toLowerCase().includes(q) &&
        !l.suburb.toLowerCase().includes(q) &&
        !l.referenceCode.toLowerCase().includes(q) &&
        !(l.description ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [listings, statusFilter, agentFilter, query, scopeToPeriod, selectedPeriodId]);

  const stepCardPhoto = (listingId: string, total: number, delta: number) => {
    setCardPhotoIndex((prev) => {
      const current = prev[listingId] ?? 0;
      const next = (current + delta + total) % total;
      return { ...prev, [listingId]: next };
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Filter listings by status"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search address, suburb, ref..."
              aria-label="Search property listings"
              className="w-full h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          {isAdmin && (
            <>
              <label htmlFor="listings-agent-filter" className="sr-only">
                Filter by agent
              </label>
              <select
                id="listings-agent-filter"
                value={agentFilter}
                onChange={(e) => setAgentFilter(e.target.value)}
                className="h-9 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="ALL">All Agents</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </>
          )}

          {selectedPeriodId !== 'ALL' && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={scopeToPeriod}
                onChange={(e) => setScopeToPeriod(e.target.checked)}
                className="rounded border-slate-300 text-slate-900"
              />
              <span>Period listings only</span>
            </label>
          )}
        </div>
      </div>

      {downloadError && (
        <div
          role="alert"
          className="px-4 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
        >
          {downloadError}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {listings.length === 0 ? 'No active listings yet' : 'No matching listings found'}
          </h2>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            {listings.length === 0
              ? 'Add a new property listing to start tracking inquiries, viewings, and days on market.'
              : 'Adjust your status or search filters, or create a new property listing to start tracking inquiries and viewings.'}
          </p>
          <button
            type="button"
            onClick={onNewListing}
            className="mt-5 h-9 px-4 inline-flex items-center gap-1.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
            <span>New Listing</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((listing) => {
            const conversion =
              listing.inquiries > 0
                ? Math.round((listing.viewings / listing.inquiries) * 1000) / 10
                : 0;
            const agentName = agentMap.get(listing.agentId) ?? 'Unassigned';
            const listingPhotos = getListingPhotos(listing);
            const rawIdx = cardPhotoIndex[listing.id] ?? 0;
            const currentIdx =
              listingPhotos.length > 0 ? rawIdx % listingPhotos.length : 0;
            const currentSrc = listingPhotos[currentIdx] ?? listing.imageUrl;

            return (
              <article
                key={listing.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 border-b border-slate-200 group">
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryState({ listingId: listing.id, index: currentIdx })
                    }
                    aria-label={`Open photo gallery for ${listing.title}`}
                    className="block w-full h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900"
                  >
                    <PropertyImage
                      src={currentSrc}
                      alt={listing.title}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </button>

                  {listingPhotos.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          stepCardPhoto(listing.id, listingPhotos.length, -1)
                        }
                        aria-label={`Previous photo for ${listing.title}`}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-white/90 text-slate-900 shadow-sm hover:bg-white transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          stepCardPhoto(listing.id, listingPhotos.length, 1)
                        }
                        aria-label={`Next photo for ${listing.title}`}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-white/90 text-slate-900 shadow-sm hover:bg-white transition-colors"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/80 text-white font-mono text-[11px] tabular-nums pointer-events-none">
                        {currentIdx + 1} / {listingPhotos.length}
                      </span>
                    </>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-slate-500">
                        {listing.referenceCode} · {listing.propertyType}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border ${getStatusBadgeClasses(listing.status)}`}
                      >
                        {listing.status}
                      </span>
                    </div>

                    <h2 className="font-display text-base font-semibold text-slate-900 mt-1.5 leading-snug">
                      {listing.title}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {listing.address} · {listing.suburb}
                      {listing.province ? ` · ${listing.province}` : ''}
                      {listing.erfNumber ? ` · ${listing.erfNumber}` : ''}
                    </p>

                    {(() => {
                      const p = listing.propertyProfile;
                      const m = listing.mandateDetails;
                      const rc = summarizePropertyRooms(p);
                      const erfStr = formatPropertySize(p?.erfSize, p?.erfSizeUnit);
                      const specs = [
                        rc.bedrooms > 0 ? `${rc.bedrooms} Bed` : null,
                        rc.bathrooms > 0 ? `${rc.bathrooms} Bath` : null,
                        erfStr ? `Erf ${erfStr}` : null,
                      ].filter((x): x is string => Boolean(x));
                      const hasBadges =
                        Boolean(m?.mandateAgreement) ||
                        Boolean(m?.source);
                      const signedFmt = formatShortSaDate(m?.mandateSignedDate);
                      const expiryFmt = formatShortSaDate(m?.mandateExpiryDate);
                      const mandateExpiry = getMandateExpiryInfo(listing);
                      const activeDate = getActiveStatusDate(listing);
                      const allStatusDates = getRecordedStatusDateEntries(listing.statusDates);
                      const otherStatusDates = activeDate
                        ? allStatusDates.filter((entry) => entry.key !== activeDate.key)
                        : allStatusDates;
                      if (
                        !hasBadges &&
                        specs.length === 0 &&
                        !signedFmt &&
                        !expiryFmt &&
                        !activeDate &&
                        otherStatusDates.length === 0 &&
                        mandateExpiry.state === 'none'
                      ) {
                        return null;
                      }
                      return (
                        <div className="mt-2 space-y-1.5">
                          {(mandateExpiry.state === 'expired' ||
                            mandateExpiry.state === 'expiring_soon') && (
                            <div
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium ${
                                mandateExpiry.state === 'expired'
                                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                                  : 'bg-amber-50 border-amber-200 text-amber-900'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{mandateExpiry.statusLabel}</span>
                              </span>
                              {onRenewMandate && (
                                <button
                                  type="button"
                                  onClick={() => onRenewMandate(listing)}
                                  className={`shrink-0 font-semibold underline hover:no-underline ${
                                    mandateExpiry.state === 'expired'
                                      ? 'text-rose-900'
                                      : 'text-amber-950'
                                  }`}
                                >
                                  Renew
                                </button>
                              )}
                            </div>
                          )}
                          {(hasBadges || specs.length > 0) && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              {m?.mandateAgreement && (
                                <span className="px-1.5 py-0.5 font-medium bg-slate-100 text-slate-700 border border-slate-200 rounded">
                                  {m.mandateAgreement} Mandate
                                </span>
                              )}
                              {m?.source && (
                                <span className="px-1.5 py-0.5 font-medium bg-sky-50 text-sky-800 border border-sky-200 rounded">
                                  Source: {m.source}
                                </span>
                              )}
                              {specs.length > 0 && (
                                <span className="text-slate-600 font-medium">
                                  {specs.join(' · ')}
                                </span>
                              )}
                            </div>
                          )}
                          {(activeDate || otherStatusDates.length > 0) && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              {activeDate && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 font-medium rounded border ${getStatusBadgeClasses(listing.status)}`}
                                >
                                  <Calendar className="w-3 h-3 shrink-0" />
                                  <span>
                                    {activeDate.shortLabel}: {activeDate.formatted}
                                  </span>
                                </span>
                              )}
                              {otherStatusDates.map((entry) => (
                                <span
                                  key={entry.key}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 font-medium bg-slate-50 text-slate-600 border border-slate-200 rounded"
                                >
                                  <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>
                                    {entry.shortLabel}: {entry.formatted}
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                          {(signedFmt || expiryFmt) && (
                            <p className="text-[11px] text-slate-500">
                              {[
                                signedFmt ? `Signed ${signedFmt}` : null,
                                expiryFmt ? `Expires ${expiryFmt}` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      );
                    })()}

                    {listing.description && (
                      <p className="text-xs text-slate-600 mt-2.5 leading-relaxed line-clamp-3">
                        {listing.description}
                      </p>
                    )}

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-baseline justify-between gap-2">
                      <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(listing.askingPrice)}
                      </span>
                      <span className="text-xs text-slate-500 truncate">
                        {agentName}
                      </span>
                    </div>

                    <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      <div className="py-1.5 border-t border-slate-100">
                        <dt className="text-slate-500">Inquiries</dt>
                        <dd className="font-mono font-medium text-slate-900 tabular-nums mt-0.5">
                          {listing.inquiries}
                        </dd>
                      </div>
                      <div className="py-1.5 border-t border-slate-100">
                        <dt className="text-slate-500">Viewings</dt>
                        <dd className="font-mono font-medium text-slate-900 tabular-nums mt-0.5">
                          {listing.viewings} ({conversion}%)
                        </dd>
                      </div>
                      <div className="py-1.5 border-t border-slate-100">
                        <dt className="text-slate-500">Market Age</dt>
                        <dd className="font-mono font-medium text-slate-900 tabular-nums mt-0.5">
                          {listing.daysOnMarket} days
                        </dd>
                      </div>
                    </dl>

                    {listing.attachments && listing.attachments.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5">
                        <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                          <Paperclip className="w-3 h-3 text-teal-700" />
                          <span>
                            Mandate Attachments ({listing.attachments.length})
                          </span>
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {listing.attachments.map((att) => (
                            <button
                              key={att.id}
                              type="button"
                              disabled={downloadingAttId === att.id}
                              onClick={() => void handleDownloadAttachment(att)}
                              aria-label={`Download ${att.name} for ${listing.title}`}
                              title={`${att.name} (${formatAttachmentSize(att.sizeBytes)})`}
                              className="max-w-full inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-teal-900 bg-teal-50 border border-teal-200 rounded hover:bg-teal-100 disabled:opacity-50"
                            >
                              <span className="font-mono text-[10px] uppercase text-teal-700 shrink-0">
                                {getAttachmentTypeBadge(att.mimeType, att.name)}
                              </span>
                              <span className="truncate max-w-[140px]">{att.name}</span>
                              <Download className="w-3 h-3 shrink-0 text-teal-700" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditListing(listing)}
                        aria-label={`Edit ${listing.title}`}
                        className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onManagePhotos(listing)}
                        aria-label={`Add or manage photos for ${listing.title}`}
                        className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Camera className="w-3.5 h-3.5 text-teal-700" />
                        <span>
                          {listingPhotos.length > 1
                            ? `Photos (${listingPhotos.length})`
                            : 'Photos'}
                        </span>
                      </button>
                      {onManageAttachments && (
                        <button
                          type="button"
                          onClick={() => onManageAttachments(listing)}
                          aria-label={`Add or manage attachments for ${listing.title}`}
                          className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-teal-700" />
                          <span>
                            {listing.attachments && listing.attachments.length > 0
                              ? `Docs (${listing.attachments.length})`
                              : 'Attach'}
                          </span>
                        </button>
                      )}
                      {onChangeListingStatus && (
                        <button
                          type="button"
                          onClick={() => setStatusModalListing(listing)}
                          aria-label={`Change status for ${listing.title}`}
                          className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap transition-colors"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Change Status</span>
                        </button>
                      )}
                      {onRenewMandate &&
                        (getMandateExpiryInfo(listing).state === 'expired' ||
                          getMandateExpiryInfo(listing).state === 'expiring_soon') && (
                          <button
                            type="button"
                            onClick={() => onRenewMandate(listing)}
                            aria-label={`Renew mandate for ${listing.title}`}
                            className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-rose-600 rounded-md hover:bg-rose-700 whitespace-nowrap transition-colors"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Renew Mandate</span>
                          </button>
                        )}
                      {listing.status !== 'Sold' && (
                        <button
                          type="button"
                          onClick={() => onQuickIncrementInquiry(listing)}
                          aria-label={`Log inquiry for ${listing.title}`}
                          className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                        >
                          +1 Inquiry
                        </button>
                      )}
                      {listing.status !== 'Sold' && onDeleteListing && (
                        confirmDeleteId === listing.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingId === listing.id}
                              onClick={async () => {
                                setDeletingId(listing.id);
                                try {
                                  await onDeleteListing(listing.id);
                                } finally {
                                  setDeletingId(null);
                                  setConfirmDeleteId(null);
                                }
                              }}
                              aria-label={`Confirm remove ${listing.title}`}
                              className="h-8 px-2.5 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50 whitespace-nowrap"
                            >
                              {deletingId === listing.id ? 'Removing...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-8 px-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(listing.id)}
                            aria-label={`Remove ${listing.title}`}
                            className="h-8 px-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 bg-white border border-slate-200 rounded-md hover:text-red-700 hover:border-red-200 hover:bg-red-50 whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        )
                      )}
                      {listing.attachmentUrl && (
                        <a
                          href={listing.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`View property PDF for ${listing.title}`}
                          className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </a>
                      )}
                    </div>

                    {listing.status !== 'Sold' ? (
                      isAdmin ? (
                        <button
                          type="button"
                          onClick={() => onRecordSaleForListing(listing)}
                          aria-label={`Record sale for ${listing.title}`}
                          className="h-8 px-3 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                        >
                          Close Sale
                        </button>
                      ) : null
                    ) : (
                      <span className="text-xs font-medium text-teal-700">
                        Transaction Closed
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!isAdmin &&
        clientInquiries &&
        clientInquiries.length > 0 &&
        onUpdateInquiryStatus &&
        onDeleteInquiry && (
          <div className="pt-2">
            <InquiriesView
              inquiries={clientInquiries}
              isAdmin={false}
              onUpdateStatus={onUpdateInquiryStatus}
              onDeleteInquiry={onDeleteInquiry}
            />
          </div>
        )}

      <ListingGalleryModal
        listing={activeGalleryListing}
        initialIndex={galleryState?.index ?? 0}
        onClose={() => setGalleryState(null)}
        onManagePhotos={onManagePhotos}
      />

      {onChangeListingStatus && (
        <ChangeStatusModal
          key={statusModalListing?.id ?? 'closed'}
          listing={statusModalListing}
          onClose={() => setStatusModalListing(null)}
          onSubmit={onChangeListingStatus}
        />
      )}
    </div>
  );
}
