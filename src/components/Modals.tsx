import { Sparkles, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  calculateCommissionBreakdown,
  formatCurrency,
  getCalendarDaysBetween,
  getQuarterInfoForDate,
  getSastDateString,
} from '../lib/metrics';
import {
  getDefaultMandateDetails,
  sanitizeMandateDetails,
  sanitizePropertyProfile,
} from '../lib/propertyFeatures';
import {
  applyStatusDateChange,
  getStatusDateField,
  sanitizeStatusDates,
} from '../lib/statusDates';
import {
  SA_PROVINCES,
  type Agent,
  type Listing,
  type ListingAttachment,
  type ListingMandateDetails,
  type ListingPropertyProfile,
  type ListingStatusDates,
  type MilestoneTriggerType,
  type PropertyStatus,
  type PropertyType,
  type ReportingPeriod,
  type SouthAfricanProvince,
  type WeeklySummarySchedule,
} from '../lib/types';
import { getListingPhotos } from '../lib/photos';
import { ListingFeaturesTab } from './ListingFeaturesTab';
import { ListingMarketingTab } from './ListingMarketingTab';
import { ListingPropertyTab } from './ListingPropertyTab';
import {
  ListingSharingTab,
  ListingSyndicationTab,
} from './ListingSyndicationSharingTabs';
import { PROPERTY_IMAGE_PRESETS } from './PropertyImage';

type ListingModalTab = 'property' | 'marketing' | 'features' | 'syndication' | 'sharing';

interface ListingModalProps {
  open: boolean;
  editingListing: Listing | null;
  initialFocusSection?: 'details' | 'photos' | 'attachments';
  lockedAgentId?: string;
  cloudUploadUid?: string;
  cloudConnectBusy?: boolean;
  onConnectCloud?: () => void;
  agents: Agent[];
  periods: ReportingPeriod[];
  defaultPeriodId: string;
  onClose: () => void;
  onSubmit: (payload: {
    id?: string;
    title: string;
    address: string;
    suburb: string;
    province: SouthAfricanProvince;
    erfNumber?: string;
    propertyType: PropertyType;
    askingPrice: number;
    agentId: string;
    imageUrl: string;
    photos: string[];
    description?: string;
    attachmentUrl?: string;
    attachments: ListingAttachment[];
    propertyProfile?: ListingPropertyProfile;
    mandateDetails?: ListingMandateDetails;
    periodId: string;
    inquiries: number;
    viewings: number;
    daysOnMarket: number;
    status: PropertyStatus;
    statusDates?: ListingStatusDates;
  }) => Promise<void>;
}

export function ListingModal({
  open,
  editingListing,
  initialFocusSection = 'details',
  lockedAgentId,
  cloudUploadUid,
  cloudConnectBusy = false,
  onConnectCloud,
  agents,
  periods,
  defaultPeriodId,
  onClose,
  onSubmit,
}: ListingModalProps) {
  const [activeTab, setActiveTab] = useState<ListingModalTab>(() =>
    initialFocusSection === 'photos' || initialFocusSection === 'attachments'
      ? 'marketing'
      : 'property',
  );
  const [title, setTitle] = useState(editingListing?.title ?? '');
  const [address, setAddress] = useState(editingListing?.address ?? '');
  const [suburb, setSuburb] = useState(editingListing?.suburb ?? 'Mohoeshoe Precinct');
  const [province, setProvince] = useState<SouthAfricanProvince>(
    editingListing?.province ?? 'Free State',
  );
  const [erfNumber, setErfNumber] = useState(editingListing?.erfNumber ?? '');
  const [propertyType, setPropertyType] = useState<PropertyType>(
    editingListing?.propertyType ?? 'Residential',
  );
  const [askingPrice, setAskingPrice] = useState(
    editingListing ? String(editingListing.askingPrice) : '4250000',
  );
  const [agentId, setAgentId] = useState(
    lockedAgentId || editingListing?.agentId || agents[0]?.id || '',
  );
  const [periodId, setPeriodId] = useState(
    editingListing?.periodId ??
      (defaultPeriodId === 'ALL'
        ? periods.find((p) => p.isCurrent)?.id ??
          periods[0]?.id ??
          getQuarterInfoForDate(getSastDateString()).id
        : defaultPeriodId),
  );
  const [status, setStatus] = useState<PropertyStatus>(
    editingListing?.status ?? 'Available',
  );
  const [inquiries, setInquiries] = useState(
    editingListing ? String(editingListing.inquiries) : '0',
  );
  const [viewings, setViewings] = useState(
    editingListing ? String(editingListing.viewings) : '0',
  );
  const [daysOnMarket, setDaysOnMarket] = useState(
    editingListing ? String(editingListing.daysOnMarket) : '0',
  );
  const [photos, setPhotos] = useState<string[]>(() =>
    editingListing ? getListingPhotos(editingListing) : [],
  );
  const [attachments, setAttachments] = useState<ListingAttachment[]>(
    () => editingListing?.attachments ?? [],
  );
  const [legacyAttachmentUrl, setLegacyAttachmentUrl] = useState<string | undefined>(
    editingListing?.attachmentUrl,
  );
  const [description, setDescription] = useState(editingListing?.description ?? '');
  const [propertyProfile, setPropertyProfile] = useState<ListingPropertyProfile>(
    () => ({
      mandateType: 'Sale',
      branch: 'Sebokeng',
      propertySubType: 'House',
      ownershipType: 'Full & Free Title',
      country: 'South Africa',
      ...(editingListing?.propertyProfile ?? {}),
    }),
  );
  const [mandateDetails, setMandateDetails] = useState<ListingMandateDetails>(
    () =>
      editingListing
        ? { ...(editingListing.mandateDetails ?? {}) }
        : getDefaultMandateDetails(),
  );
  const [statusDates, setStatusDates] = useState<ListingStatusDates>(
    () => ({ ...(editingListing?.statusDates ?? {}) }),
  );
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const updateProfile = (patch: Partial<ListingPropertyProfile>) => {
    setPropertyProfile((prev) => ({ ...prev, ...patch }));
  };

  const updateMandate = (patch: Partial<ListingMandateDetails>) => {
    setMandateDetails((prev) => ({ ...prev, ...patch }));
  };

  const updateStatusDates = (patch: Partial<ListingStatusDates>) => {
    setStatusDates((prev) => ({ ...prev, ...patch }));
  };

  const handleStatusChange = (nextStatus: PropertyStatus) => {
    setStatus(nextStatus);
    const field = getStatusDateField(nextStatus);
    if (field && !statusDates[field]) {
      const updated = applyStatusDateChange(statusDates, nextStatus, getSastDateString());
      setStatusDates(updated ?? {});
    }
  };

  const effectiveAgentId = lockedAgentId || agentId;
  const activeAgent = agents.find((a) => a.id === effectiveAgentId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(askingPrice);
    if (!address.trim() || !suburb.trim() || !effectiveAgentId) {
      setActiveTab('property');
      setError('Please complete Address Line, Suburb, and Assigned Agent on the Property tab.');
      return;
    }
    if (
      !editingListing &&
      (!mandateDetails.mandateSignedDate ||
        !mandateDetails.mandateExpiryDate ||
        !mandateDetails.mandateAgreement)
    ) {
      setActiveTab('property');
      setError(
        'Please complete Mandate Signed Date, Mandate Expiry Date, and Mandate Agreement under Mandate Details on the Property tab.',
      );
      return;
    }
    if (!title.trim()) {
      setActiveTab('marketing');
      setError('Please enter a Listing Heading (or click Generate with AI) on the Marketing tab.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setActiveTab('marketing');
      setError('List Price must be greater than zero on the Marketing tab.');
      return;
    }
    const resolvedPhotos =
      photos.length > 0 ? photos : [PROPERTY_IMAGE_PRESETS[0].url];
    const cleanProfile = sanitizePropertyProfile(propertyProfile);
    const cleanMandate = sanitizeMandateDetails(mandateDetails);

    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        id: editingListing?.id,
        title: title.trim(),
        address: address.trim(),
        suburb: suburb.trim(),
        province,
        erfNumber: erfNumber.trim() || undefined,
        propertyType,
        askingPrice: numericPrice,
        agentId: effectiveAgentId,
        imageUrl: resolvedPhotos[0],
        photos: resolvedPhotos,
        description: description.trim() || undefined,
        attachmentUrl: legacyAttachmentUrl,
        attachments,
        propertyProfile: cleanProfile,
        mandateDetails: cleanMandate,
        periodId,
        inquiries: Math.max(0, Number(inquiries) || 0),
        viewings: Math.max(0, Number(viewings) || 0),
        daysOnMarket: Math.max(0, Number(daysOnMarket) || 0),
        status,
        statusDates: sanitizeStatusDates(statusDates),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save listing.');
    } finally {
      setSubmitting(false);
    }
  };

  const tabs: Array<{ id: ListingModalTab; label: string; ai?: boolean }> = [
    { id: 'property', label: 'Property', ai: true },
    { id: 'marketing', label: 'Marketing', ai: true },
    { id: 'features', label: 'Features', ai: true },
    { id: 'syndication', label: 'Syndication' },
    { id: 'sharing', label: 'Sharing' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-label={editingListing ? 'Edit property listing' : 'Create property listing'}
    >
      <div className="bg-white border border-slate-200 border-t-4 border-t-emerald-600 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Sticky Header + Moshoeshoe Street Properties Segmented Navigation */}
        <div className="px-5 sm:px-6 pt-4 pb-3.5 border-b border-slate-200 bg-white shrink-0 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
                Moshoeshoe Street Properties · Listing Workspace
              </p>
              <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 mt-0.5">
                {editingListing
                  ? `Edit Property · ${editingListing.referenceCode}`
                  : 'New Property Listing & Mandate'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Capture property specs, private mandate details, rooms, features, and AI-assisted marketing copy.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close listing modal"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Property capture sections"
            className="flex items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl overflow-x-auto"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center justify-center gap-1.5 flex-1 min-w-fit px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.ai && (
                    <Sparkles
                      className={`w-3 h-3 ${
                        isActive ? 'text-emerald-400' : 'text-emerald-600'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex-1 flex flex-col min-h-0"
        >
          <div className="flex-1 overflow-y-auto bg-slate-50/70 p-4 sm:p-6 space-y-4">
            {!cloudUploadUid && onConnectCloud && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs text-amber-950 leading-relaxed">
                  <strong className="font-semibold">Cloud Save is off:</strong> listings added right now only save temporarily until you connect Google Cloud Save.
                </p>
                <button
                  type="button"
                  disabled={cloudConnectBusy}
                  onClick={onConnectCloud}
                  className="h-8 px-3 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {cloudConnectBusy ? 'Connecting...' : 'Connect Cloud Save'}
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
              >
                {error}
              </div>
            )}

            {activeTab === 'property' && (
              <ListingPropertyTab
                address={address}
                onAddressChange={setAddress}
                suburb={suburb}
                onSuburbChange={setSuburb}
                province={province}
                onProvinceChange={setProvince}
                erfNumber={erfNumber}
                onErfNumberChange={setErfNumber}
                propertyType={propertyType}
                onPropertyTypeChange={setPropertyType}
                agentId={agentId}
                onAgentIdChange={setAgentId}
                lockedAgentId={lockedAgentId}
                agents={agents}
                periodId={periodId}
                onPeriodIdChange={setPeriodId}
                periods={periods}
                status={status}
                onStatusChange={handleStatusChange}
                statusDates={statusDates}
                onStatusDatesChange={updateStatusDates}
                profile={propertyProfile}
                onProfileChange={updateProfile}
                mandate={mandateDetails}
                onMandateChange={updateMandate}
                disabled={submitting}
              />
            )}

            {activeTab === 'marketing' && (
              <ListingMarketingTab
                title={title}
                onTitleChange={setTitle}
                description={description}
                onDescriptionChange={setDescription}
                askingPrice={askingPrice}
                onAskingPriceChange={setAskingPrice}
                suburb={suburb}
                province={province}
                propertyType={propertyType}
                profile={propertyProfile}
                onProfileChange={updateProfile}
                photos={photos}
                onPhotosChange={setPhotos}
                attachments={attachments}
                onAttachmentsChange={setAttachments}
                legacyAttachmentUrl={legacyAttachmentUrl}
                onClearLegacyAttachmentUrl={() => setLegacyAttachmentUrl(undefined)}
                listingId={editingListing?.id}
                agentId={effectiveAgentId}
                inquiries={inquiries}
                onInquiriesChange={setInquiries}
                viewings={viewings}
                onViewingsChange={setViewings}
                daysOnMarket={daysOnMarket}
                onDaysOnMarketChange={setDaysOnMarket}
                cloudUploadUid={cloudUploadUid}
                initialFocusSection={initialFocusSection}
                disabled={submitting}
              />
            )}

            {activeTab === 'features' && (
              <ListingFeaturesTab
                profile={propertyProfile}
                onProfileChange={updateProfile}
                disabled={submitting}
              />
            )}

            {activeTab === 'syndication' && (
              <ListingSyndicationTab
                profile={propertyProfile}
                onProfileChange={updateProfile}
                disabled={submitting}
              />
            )}

            {activeTab === 'sharing' && (
              <ListingSharingTab
                referenceCode={editingListing?.referenceCode ?? 'MSP-NEW'}
                title={title}
                suburb={suburb}
                province={province}
                propertyType={propertyType}
                askingPrice={Number(askingPrice)}
                description={description}
                profile={propertyProfile}
                agent={activeAgent}
              />
            )}
          </div>

          {/* Sticky Footer */}
          <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              {activeTab !== 'property' && (
                <button
                  type="button"
                  onClick={() => {
                    const idx = tabs.findIndex((t) => t.id === activeTab);
                    if (idx > 0) setActiveTab(tabs[idx - 1].id);
                  }}
                  className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Back
                </button>
              )}
              {activeTab !== 'sharing' && (
                <button
                  type="button"
                  onClick={() => {
                    const idx = tabs.findIndex((t) => t.id === activeTab);
                    if (idx >= 0 && idx < tabs.length - 1) setActiveTab(tabs[idx + 1].id);
                  }}
                  className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Next Section
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : editingListing ? 'Save Changes' : 'Create Listing'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AgentModalProps {
  open: boolean;
  editingAgent: Agent | null;
  onClose: () => void;
  onSubmit: (payload: {
    id?: string;
    name: string;
    role: string;
    email: string;
    phone: string;
    ffcNumber?: string;
    commissionRatePct: number;
    agencySplitPct: number;
    periodTargetVolume: number;
    active: boolean;
    accessPassword?: string;
    portalRole?: 'admin' | 'agent';
  }) => Promise<void>;
}

export function AgentModal({
  open,
  editingAgent,
  onClose,
  onSubmit,
}: AgentModalProps) {
  const [name, setName] = useState(editingAgent?.name ?? '');
  const [role, setRole] = useState(editingAgent?.role ?? 'Property Advisor');
  const [email, setEmail] = useState(editingAgent?.email ?? '');
  const [phone, setPhone] = useState(editingAgent?.phone ?? '');
  const [ffcNumber, setFfcNumber] = useState(editingAgent?.ffcNumber ?? '');
  const [commissionRatePct, setCommissionRatePct] = useState(
    editingAgent && editingAgent.commissionRatePct > 0
      ? String(editingAgent.commissionRatePct)
      : '',
  );
  const [agencySplitPct, setAgencySplitPct] = useState(
    editingAgent && editingAgent.commissionRatePct > 0
      ? String(editingAgent.agencySplitPct)
      : '',
  );
  const [periodTargetVolume, setPeriodTargetVolume] = useState(
    editingAgent && editingAgent.periodTargetVolume > 0
      ? String(editingAgent.periodTargetVolume)
      : '',
  );
  const [accessPassword, setAccessPassword] = useState(
    editingAgent?.accessPassword ?? '',
  );
  const [portalRole, setPortalRole] = useState<'admin' | 'agent'>(
    editingAgent?.portalRole === 'admin' ? 'admin' : 'agent',
  );
  const [active, setActive] = useState(editingAgent?.active ?? true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const target = periodTargetVolume.trim() === '' ? 0 : Number(periodTargetVolume);
    const parsedRate = commissionRatePct.trim() === '' ? 0 : Number(commissionRatePct);
    const parsedSplit = agencySplitPct.trim() === '' ? 0 : Number(agencySplitPct);
    const trimmedPass = accessPassword.trim();
    if (!name.trim() || !role.trim()) {
      setError('Name and role are required.');
      return;
    }
    if (trimmedPass.length > 0 && trimmedPass.length < 4) {
      setError('Assigned password must be at least 4 characters long.');
      return;
    }
    if (!Number.isFinite(target) || target < 0) {
      setError('Period target volume cannot be negative.');
      return;
    }
    if (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 20) {
      setError('Commission rate must be between 0% and 20%.');
      return;
    }
    if (!Number.isFinite(parsedSplit) || parsedSplit < 0 || parsedSplit > 100) {
      setError('Agency split must be between 0% and 100%.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        id: editingAgent?.id,
        name: name.trim(),
        role: role.trim(),
        email: email.trim(),
        phone: phone.trim(),
        ffcNumber: ffcNumber.trim() || undefined,
        commissionRatePct: parsedRate,
        agencySplitPct: parsedSplit,
        periodTargetVolume: target,
        active,
        accessPassword: trimmedPass || undefined,
        portalRole,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save agent.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-label={editingAgent ? 'Edit agent profile' : 'Add team agent'}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {editingAgent ? `Edit ${editingAgent.name}` : 'Add Team Agent'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close agent modal"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="agent-name" className="block text-xs font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="agent-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="agent-role" className="block text-xs font-medium text-slate-700 mb-1">
                Role
              </label>
              <input
                id="agent-role"
                type="text"
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="agent-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email Address (Optional)
              </label>
              <input
                id="agent-email"
                type="email"
                placeholder="Enter email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="agent-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                id="agent-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="agent-comm-rate" className="block text-xs font-medium text-slate-700 mb-1">
                Commission Rate (%)
              </label>
              <input
                id="agent-comm-rate"
                type="number"
                step="0.25"
                min="0"
                max="20"
                placeholder="Enter rate %"
                value={commissionRatePct}
                onChange={(e) => setCommissionRatePct(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="agent-split" className="block text-xs font-medium text-slate-700 mb-1">
                Agency Split (%)
              </label>
              <input
                id="agent-split"
                type="number"
                step="1"
                min="0"
                max="100"
                placeholder="Enter split %"
                value={agencySplitPct}
                onChange={(e) => setAgencySplitPct(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="agent-ffc" className="block text-xs font-medium text-slate-700 mb-1">
                PPRA FFC Number (Optional)
              </label>
              <input
                id="agent-ffc"
                type="text"
                placeholder="Enter PPRA FFC no."
                value={ffcNumber}
                onChange={(e) => setFfcNumber(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="agent-password" className="block text-xs font-medium text-slate-700 mb-1">
                Assigned Portal Password
              </label>
              <input
                id="agent-password"
                type="text"
                placeholder="Auto-assigned if blank (min 4 chars)"
                value={accessPassword}
                onChange={(e) => setAccessPassword(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="agent-portal-role" className="block text-xs font-medium text-slate-700 mb-1">
                Website Access Level
              </label>
              <select
                id="agent-portal-role"
                value={portalRole}
                onChange={(e) => setPortalRole(e.target.value as 'admin' | 'agent')}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                <option value="agent">Property Advisor (Listings &amp; Performance Only)</option>
                <option value="admin">Full Access (Principal / Admin / Leadership)</option>
              </select>
            </div>

            <div>
              <label htmlFor="agent-quota" className="block text-xs font-medium text-slate-700 mb-1">
                Reporting Period Revenue Target (ZAR)
              </label>
              <input
                id="agent-quota"
                type="number"
                step="100000"
                min="0"
                placeholder="Enter target (ZAR)"
                value={periodTargetVolume}
                onChange={(e) => setPeriodTargetVolume(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            {editingAgent && (
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Agent is active on sales roster</span>
                </label>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingAgent ? 'Save Agent' : 'Add Agent'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface RecordSaleModalProps {
  open: boolean;
  listings: Listing[];
  agents: Agent[];
  periods: ReportingPeriod[];
  defaultPeriodId: string;
  initialListing: Listing | null;
  onClose: () => void;
  onSubmit: (payload: {
    listingId: string;
    agentId: string;
    salePrice: number;
    commissionRatePct: number;
    agencySplitPct: number;
    saleDate: string;
    periodId: string;
    daysToSell: number;
    notes?: string;
  }) => Promise<void>;
}

export function RecordSaleModal({
  open,
  listings,
  agents,
  periods,
  defaultPeriodId,
  initialListing,
  onClose,
  onSubmit,
}: RecordSaleModalProps) {
  const openListings = listings.filter((l) => l.status !== 'Sold');
  const startingListing = initialListing ?? openListings[0] ?? listings[0];
  const startingAgent =
    agents.find((a) => a.id === startingListing?.agentId) ?? agents[0];

  const [listingId, setListingId] = useState(startingListing?.id ?? '');
  const [agentId, setAgentId] = useState(startingAgent?.id ?? '');
  const [salePrice, setSalePrice] = useState(
    startingListing ? String(startingListing.askingPrice) : '4500000',
  );
  const [commissionRatePct, setCommissionRatePct] = useState(
    startingAgent && startingAgent.commissionRatePct > 0
      ? String(startingAgent.commissionRatePct)
      : '',
  );
  const [agencySplitPct, setAgencySplitPct] = useState(
    startingAgent && startingAgent.commissionRatePct > 0
      ? String(startingAgent.agencySplitPct)
      : '',
  );
  const todaySast = getSastDateString();
  const [periodId, setPeriodId] = useState(
    defaultPeriodId === 'ALL'
      ? periods.find((p) => p.isCurrent)?.id ?? periods[0]?.id ?? getQuarterInfoForDate(todaySast).id
      : defaultPeriodId,
  );
  const [saleDate, setSaleDate] = useState(todaySast);
  const [daysToSell, setDaysToSell] = useState(
    startingListing
      ? String(
          Math.max(
            1,
            startingListing.daysOnMarket ||
              getCalendarDaysBetween(startingListing.createdAt, todaySast),
          ),
        )
      : '1',
  );
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleListingChange = (nextListingId: string) => {
    setListingId(nextListingId);
    const chosen = listings.find((l) => l.id === nextListingId);
    if (chosen) {
      setSalePrice(String(chosen.askingPrice));
      setDaysToSell(
        String(
          Math.max(
            1,
            chosen.daysOnMarket || getCalendarDaysBetween(chosen.createdAt, saleDate || todaySast),
          ),
        ),
      );
      setAgentId(chosen.agentId);
      const chosenAgent = agents.find((a) => a.id === chosen.agentId);
      if (chosenAgent && chosenAgent.commissionRatePct > 0) {
        setCommissionRatePct(String(chosenAgent.commissionRatePct));
        setAgencySplitPct(String(chosenAgent.agencySplitPct));
      } else {
        setCommissionRatePct('');
        setAgencySplitPct('');
      }
    }
  };

  const handleAgentChange = (nextAgentId: string) => {
    setAgentId(nextAgentId);
    const chosen = agents.find((a) => a.id === nextAgentId);
    if (chosen && chosen.commissionRatePct > 0) {
      setCommissionRatePct(String(chosen.commissionRatePct));
      setAgencySplitPct(String(chosen.agencySplitPct));
    } else {
      setCommissionRatePct('');
      setAgencySplitPct('');
    }
  };

  const breakdown = calculateCommissionBreakdown(
    Number(salePrice) || 0,
    Number(commissionRatePct) || 0,
    Number(agencySplitPct) || 0,
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(salePrice);
    const numericRate = Number(commissionRatePct);
    const numericSplit = agencySplitPct.trim() === '' ? NaN : Number(agencySplitPct);
    if (!listingId || !agentId) {
      setError('Select a property listing and closing agent.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError('Sale price must be greater than zero.');
      return;
    }
    if (!Number.isFinite(numericRate) || numericRate <= 0 || numericRate > 20) {
      setError('Enter a valid commission rate (> 0% and <= 20%).');
      return;
    }
    if (!Number.isFinite(numericSplit) || numericSplit < 0 || numericSplit > 100) {
      setError('Enter an agency split between 0% and 100%.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        listingId,
        agentId,
        salePrice: numericPrice,
        commissionRatePct: numericRate,
        agencySplitPct: numericSplit,
        saleDate,
        periodId,
        daysToSell: Math.max(1, Number(daysToSell) || 1),
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record sale.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-label="Record property sale"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Record Property Sale & Queue Commission
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Closing a sale updates listing status, computes agent payout, and checks milestone triggers
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close record sale modal"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="sale-listing" className="block text-xs font-medium text-slate-700 mb-1">
                Property Listing
              </label>
              <select
                id="sale-listing"
                value={listingId}
                onChange={(e) => handleListingChange(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.referenceCode} · {l.title} ({l.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sale-agent" className="block text-xs font-medium text-slate-700 mb-1">
                Closing Agent
              </label>
              <select
                id="sale-agent"
                value={agentId}
                onChange={(e) => handleAgentChange(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sale-period" className="block text-xs font-medium text-slate-700 mb-1">
                Reporting Period
              </label>
              <select
                id="sale-period"
                value={periodId}
                onChange={(e) => setPeriodId(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sale-price" className="block text-xs font-medium text-slate-700 mb-1">
                Final Sale Price (ZAR)
              </label>
              <input
                id="sale-price"
                type="number"
                min={1000}
                step={1000}
                required
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="sale-date" className="block text-xs font-medium text-slate-700 mb-1">
                Close Date
              </label>
              <input
                id="sale-date"
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="sale-comm-rate" className="block text-xs font-medium text-slate-700 mb-1">
                Commission Rate (%)
              </label>
              <input
                id="sale-comm-rate"
                type="number"
                step="0.25"
                min="0.1"
                max="20"
                required
                placeholder="Enter rate %"
                value={commissionRatePct}
                onChange={(e) => setCommissionRatePct(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="sale-split" className="block text-xs font-medium text-slate-700 mb-1">
                Agency Split (%)
              </label>
              <input
                id="sale-split"
                type="number"
                step="1"
                min="0"
                max="100"
                required
                placeholder="Enter split %"
                value={agencySplitPct}
                onChange={(e) => setAgencySplitPct(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="sale-days" className="block text-xs font-medium text-slate-700 mb-1">
                Days to Sell
              </label>
              <input
                id="sale-days"
                type="number"
                min={1}
                value={daysToSell}
                onChange={(e) => setDaysToSell(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="sale-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Conveyancer / Settlement Note (Optional)
              </label>
              <input
                id="sale-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Transferring attorney or Deeds Office ref"
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 grid grid-cols-3 gap-3">
            <div>
              <p className="text-xs text-slate-500">Gross Commission</p>
              <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {formatCurrency(breakdown.grossCommission)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Agency Retention</p>
              <p className="font-mono text-sm font-semibold text-slate-700 tabular-nums mt-0.5">
                {formatCurrency(breakdown.agencyFee)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Agent Net Payout</p>
              <p className="font-mono text-sm font-semibold text-teal-700 tabular-nums mt-0.5">
                {formatCurrency(breakdown.agentPayout)}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Recording...' : 'Confirm & Record Sale'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface MilestoneRuleModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    description: string;
    triggerType: MilestoneTriggerType;
    threshold: number;
    incentiveNote: string;
  }) => Promise<void>;
}

export function MilestoneRuleModal({
  open,
  onClose,
  onSubmit,
}: MilestoneRuleModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [triggerType, setTriggerType] = useState<MilestoneTriggerType>('SINGLE_DEAL_THRESHOLD');
  const [threshold, setThreshold] = useState('');
  const [incentiveNote, setIncentiveNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericThreshold = Number(threshold);
    if (!title.trim() || !Number.isFinite(numericThreshold) || numericThreshold <= 0) {
      setError('Rule title and positive threshold are required.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() || title.trim(),
        triggerType,
        threshold: numericThreshold,
        incentiveNote: incentiveNote.trim() || 'Recognition Award',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create rule.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-label="Create automated milestone rule"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900">
            New Milestone Automation Rule
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close milestone rule modal"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="rule-title" className="block text-xs font-medium text-slate-700 mb-1">
              Milestone Title
            </label>
            <input
              id="rule-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Executive Deal (R 6M+)"
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="rule-trigger" className="block text-xs font-medium text-slate-700 mb-1">
              Trigger Condition
            </label>
            <select
              id="rule-trigger"
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value as MilestoneTriggerType)}
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="SINGLE_DEAL_THRESHOLD">Single Sale Value (&gt;= ZAR)</option>
              <option value="AGENT_VOLUME_TARGET">Agent Quota Attainment (&gt;= %)</option>
              <option value="AGENT_SALES_COUNT">Agent Closed Deals (&gt;= Count)</option>
              <option value="FAST_CLOSE">Fast Close (&lt;= Days on Market)</option>
              <option value="TEAM_PERIOD_TARGET">Team Period Target (&gt;= %)</option>
            </select>
          </div>

          <div>
            <label htmlFor="rule-threshold" className="block text-xs font-medium text-slate-700 mb-1">
              Threshold Value
            </label>
            <input
              id="rule-threshold"
              type="number"
              min={1}
              required
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="rule-incentive" className="block text-xs font-medium text-slate-700 mb-1">
              Incentive Reward Note
            </label>
            <input
              id="rule-incentive"
              type="text"
              value={incentiveNote}
              onChange={(e) => setIncentiveNote(e.target.value)}
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="rule-desc" className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <input
              id="rule-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain when this notification dispatches"
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Rule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface WeeklySummaryModalProps {
  open: boolean;
  agents: Agent[];
  listings: Listing[];
  periods: ReportingPeriod[];
  defaultPeriodId: string;
  schedule: WeeklySummarySchedule;
  onClose: () => void;
  onSubmit: (payload: {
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
  }) => Promise<void>;
  onUpdateSchedule: (payload: { enabled?: boolean; dayOfWeek?: number }) => Promise<void>;
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function WeeklySummaryModal({
  open,
  agents,
  listings,
  periods,
  defaultPeriodId,
  schedule,
  onClose,
  onSubmit,
  onUpdateSchedule,
}: WeeklySummaryModalProps) {
  const activeAgents = agents.filter((a) => a.active);
  const initialPeriod =
    defaultPeriodId !== 'ALL'
      ? defaultPeriodId
      : periods.find((p) => p.isCurrent)?.id ??
        periods[0]?.id ??
        getQuarterInfoForDate(getSastDateString()).id;

  const [agentId, setAgentId] = useState<string>(activeAgents[0]?.id ?? 'ALL');
  const [periodId, setPeriodId] = useState<string>(initialPeriod);
  const [weekEnding, setWeekEnding] = useState<string>(getSastDateString());
  const [notes, setNotes] = useState('');
  const [drafts, setDrafts] = useState<
    Record<string, { included: boolean; inquiries: string; viewings: string; daysOnMarket: string }>
  >(() => {
    const initial: Record<
      string,
      { included: boolean; inquiries: string; viewings: string; daysOnMarket: string }
    > = {};
    for (const l of listings) {
      initial[l.id] = {
        included: true,
        inquiries: '0',
        viewings: '0',
        daysOnMarket: String(l.daysOnMarket),
      };
    }
    return initial;
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);

  if (!open) return null;

  const visibleListings = listings.filter((l) => {
    const matchesPeriod = l.periodId === periodId || l.status !== 'Off-Market';
    const matchesAgent = agentId === 'ALL' || l.agentId === agentId;
    return matchesPeriod && matchesAgent;
  });

  const agentNameMap = new Map(agents.map((a) => [a.id, a.name]));

  const updateDraft = (
    listingId: string,
    patch: Partial<{ included: boolean; inquiries: string; viewings: string; daysOnMarket: string }>,
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [listingId]: {
        ...(prev[listingId] ?? {
          included: true,
          inquiries: '0',
          viewings: '0',
          daysOnMarket: '0',
        }),
        ...patch,
      },
    }));
  };

  const handleScheduleChange = async (patch: { enabled?: boolean; dayOfWeek?: number }) => {
    setSavingSchedule(true);
    setError('');
    try {
      await onUpdateSchedule(patch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update schedule.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const selectedEntries = visibleListings
      .filter((l) => drafts[l.id]?.included !== false)
      .map((l) => {
        const d = drafts[l.id] ?? {
          included: true,
          inquiries: '0',
          viewings: '0',
          daysOnMarket: String(l.daysOnMarket),
        };
        return {
          listingId: l.id,
          inquiries: Number(d.inquiries || 0),
          viewings: Number(d.viewings || 0),
          daysOnMarket: Number(d.daysOnMarket || 0),
        };
      });

    if (selectedEntries.length === 0) {
      setError('Include at least one property in the agent weekly summary.');
      return;
    }

    for (const entry of selectedEntries) {
      if (
        !Number.isFinite(entry.inquiries) ||
        entry.inquiries < 0 ||
        !Number.isFinite(entry.viewings) ||
        entry.viewings < 0 ||
        !Number.isFinite(entry.daysOnMarket) ||
        entry.daysOnMarket < 0
      ) {
        setError('Inquiries, viewings, and days on market must be zero or positive numbers.');
        return;
      }
    }

    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        periodId,
        agentId,
        weekEnding,
        entries: selectedEntries,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish weekly summary.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-label="Publish agent weekly summary"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Agent Weekly Summary
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Publishing a weekly summary automatically populates the Property Performance Breakdown.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close weekly summary modal"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          {/* Automated Weekly Schedule Configuration */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={schedule.enabled}
                disabled={savingSchedule}
                onChange={(e) => handleScheduleChange({ enabled: e.target.checked })}
                className="rounded border-slate-300 text-slate-900"
              />
              <span>Auto-release weekly summary schedule</span>
            </label>

            <div className="flex items-center gap-2">
              <label htmlFor="ws-schedule-day" className="text-xs text-slate-500 whitespace-nowrap">
                Every
              </label>
              <select
                id="ws-schedule-day"
                value={schedule.dayOfWeek}
                disabled={savingSchedule || !schedule.enabled}
                onChange={(e) => handleScheduleChange({ dayOfWeek: Number(e.target.value) })}
                className="h-8 px-2 text-xs border border-slate-200 rounded-md bg-white text-slate-800 disabled:opacity-50"
              >
                {WEEKDAY_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
              <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                Next: {schedule.nextReleaseDate}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ws-agent" className="block text-xs font-medium text-slate-700 mb-1">
                Agent Scope
              </label>
              <select
                id="ws-agent"
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">All Active Agents</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ws-period" className="block text-xs font-medium text-slate-700 mb-1">
                Reporting Period
              </label>
              <select
                id="ws-period"
                value={periodId}
                onChange={(e) => setPeriodId(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ws-week-ending" className="block text-xs font-medium text-slate-700 mb-1">
                Week Ending
              </label>
              <input
                id="ws-week-ending"
                type="date"
                required
                value={weekEnding}
                onChange={(e) => setWeekEnding(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Properties in Weekly Summary ({visibleListings.length})
              </span>
              <span className="text-[11px] text-slate-500">
                Weekly inquiries &amp; viewings add to Property Performance Breakdown
              </span>
            </div>

            {visibleListings.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No assigned properties found for this agent in the selected period.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {visibleListings.map((listing) => {
                  const d = drafts[listing.id] ?? {
                    included: true,
                    inquiries: '0',
                    viewings: '0',
                    daysOnMarket: String(listing.daysOnMarket),
                  };
                  return (
                    <div
                      key={listing.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={d.included}
                          onChange={(e) =>
                            updateDraft(listing.id, { included: e.target.checked })
                          }
                          aria-label={`Include ${listing.title} in weekly summary`}
                          className="mt-0.5 rounded border-slate-300 text-slate-900"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {listing.title}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {listing.referenceCode} · {agentNameMap.get(listing.agentId) ?? 'Unassigned'} · {listing.status}
                          </p>
                        </div>
                      </label>

                      <div className="grid grid-cols-3 gap-2 shrink-0">
                        <div>
                          <label
                            htmlFor={`ws-inq-${listing.id}`}
                            className="block text-[11px] text-slate-500 mb-0.5"
                          >
                            Inquiries
                          </label>
                          <input
                            id={`ws-inq-${listing.id}`}
                            type="number"
                            min={0}
                            disabled={!d.included}
                            value={d.inquiries}
                            onChange={(e) =>
                              updateDraft(listing.id, { inquiries: e.target.value })
                            }
                            className="w-20 h-8 px-2 text-xs font-mono border border-slate-200 rounded-md disabled:opacity-50"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ws-view-${listing.id}`}
                            className="block text-[11px] text-slate-500 mb-0.5"
                          >
                            Viewings
                          </label>
                          <input
                            id={`ws-view-${listing.id}`}
                            type="number"
                            min={0}
                            disabled={!d.included}
                            value={d.viewings}
                            onChange={(e) =>
                              updateDraft(listing.id, { viewings: e.target.value })
                            }
                            className="w-20 h-8 px-2 text-xs font-mono border border-slate-200 rounded-md disabled:opacity-50"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ws-dom-${listing.id}`}
                            className="block text-[11px] text-slate-500 mb-0.5"
                          >
                            DOM (days)
                          </label>
                          <input
                            id={`ws-dom-${listing.id}`}
                            type="number"
                            min={0}
                            disabled={!d.included}
                            value={d.daysOnMarket}
                            onChange={(e) =>
                              updateDraft(listing.id, { daysOnMarket: e.target.value })
                            }
                            className="w-20 h-8 px-2 text-xs font-mono border border-slate-200 rounded-md disabled:opacity-50"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="ws-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Weekly Summary Note (Optional)
            </label>
            <input
              id="ws-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Highlights, buyer feedback, or price review notes"
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || visibleListings.length === 0}
              className="h-9 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Weekly Summary'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
