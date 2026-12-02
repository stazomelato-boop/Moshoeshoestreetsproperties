import { AlertCircle, Loader2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { generateListingCopy } from '../lib/api';
import type {
  ListingAttachment,
  ListingPropertyProfile,
  PropertyType,
  SouthAfricanProvince,
} from '../lib/types';
import { ListingAttachmentManager } from './ListingAttachmentManager';
import { FieldLabel, SectionHeading } from './ListingFormHelpers';
import { ListingPhotoManager } from './ListingPhotoManager';

interface ListingMarketingTabProps {
  title: string;
  onTitleChange: (v: string) => void;
  description: string;
  onDescriptionChange: (v: string) => void;
  askingPrice: string;
  onAskingPriceChange: (v: string) => void;
  suburb: string;
  province: SouthAfricanProvince;
  propertyType: PropertyType;
  profile: ListingPropertyProfile;
  onProfileChange: (patch: Partial<ListingPropertyProfile>) => void;
  photos: string[];
  onPhotosChange: (v: string[]) => void;
  attachments: ListingAttachment[];
  onAttachmentsChange: (v: ListingAttachment[]) => void;
  legacyAttachmentUrl?: string;
  onClearLegacyAttachmentUrl: () => void;
  listingId?: string;
  agentId: string;
  inquiries: string;
  onInquiriesChange: (v: string) => void;
  viewings: string;
  onViewingsChange: (v: string) => void;
  daysOnMarket: string;
  onDaysOnMarketChange: (v: string) => void;
  cloudUploadUid?: string;
  initialFocusSection?: 'details' | 'photos' | 'attachments';
  disabled?: boolean;
}

export function ListingMarketingTab({
  title,
  onTitleChange,
  description,
  onDescriptionChange,
  askingPrice,
  onAskingPriceChange,
  suburb,
  province,
  propertyType,
  profile,
  onProfileChange,
  photos,
  onPhotosChange,
  attachments,
  onAttachmentsChange,
  legacyAttachmentUrl,
  onClearLegacyAttachmentUrl,
  listingId,
  agentId,
  inquiries,
  onInquiriesChange,
  viewings,
  onViewingsChange,
  daysOnMarket,
  onDaysOnMarketChange,
  cloudUploadUid,
  initialFocusSection,
  disabled = false,
}: ListingMarketingTabProps) {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const handleGenerateAiCopy = async () => {
    setAiError('');
    setAiLoading(true);
    try {
      const numericPrice = Number(askingPrice);
      const res = await generateListingCopy({
        title: title.trim() || undefined,
        suburb: suburb.trim() || undefined,
        province,
        propertyType,
        askingPrice: Number.isFinite(numericPrice) && numericPrice > 0 ? numericPrice : undefined,
        propertyProfile: profile,
      });
      if (res.heading) onTitleChange(res.heading);
      if (res.description) onDescriptionChange(res.description);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Unable to generate listing copy right now. Please try again.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Section 1: Pricing & Market Launch */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-4 shadow-2xs">
        <SectionHeading
          title="Pricing & Market Date"
          subtitle="Set the asking price and market launch date for this listing."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3.5">
          <div>
            <FieldLabel htmlFor="listing-price" required ai>
              List Price
            </FieldLabel>
            <div className="flex">
              <span className="h-9 px-3 text-xs font-semibold border border-r-0 border-slate-200 rounded-l-lg bg-slate-50 text-slate-600 inline-flex items-center">
                R
              </span>
              <input
                id="listing-price"
                type="number"
                min={1000}
                step={1000}
                required
                disabled={disabled}
                value={askingPrice}
                onChange={(e) => onAskingPriceChange(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-r-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="mkt-on-market-since">On Market Since</FieldLabel>
            <input
              id="mkt-on-market-since"
              type="date"
              disabled={disabled}
              value={profile.onMarketSince ?? ''}
              onChange={(e) =>
                onProfileChange({ onMarketSince: e.target.value || undefined })
              }
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Moshoeshoe Street Properties AI Copy Assistant */}
      <section className="rounded-xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/30 p-4 sm:p-5 space-y-3.5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-100">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4 fill-emerald-500/20 text-emerald-700" />
            </div>
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Listing Heading &amp; Description
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                Fill in fields marked with the{' '}
                <span className="font-semibold text-emerald-700">green AI star</span> across Property &amp; Features for richer, more tailored copy.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={disabled || aiLoading}
            onClick={handleGenerateAiCopy}
            className="inline-flex items-center justify-center gap-2 h-9 px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs disabled:opacity-60 whitespace-nowrap shrink-0 transition-colors"
          >
            {aiLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-emerald-200" />
                Generate with AI
              </>
            )}
          </button>
        </div>

        {aiError && (
          <div className="flex items-start gap-2 p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
        )}

        <div>
          <FieldLabel htmlFor="listing-title" required>
            Listing Heading
          </FieldLabel>
          <input
            id="listing-title"
            type="text"
            required
            disabled={disabled}
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="e.g. Charming 3 Bed Family Home in Evaton West"
            className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <div>
          <FieldLabel htmlFor="listing-description">Listing Description</FieldLabel>
          <textarea
            id="listing-description"
            rows={4}
            disabled={disabled}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="Key property features, location amenities, and buyer highlights..."
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>
      </section>

      {/* Section 3: Photos & Mandate Attachments */}
      <div className="grid grid-cols-1 gap-4">
        <ListingPhotoManager
          photos={photos}
          onChange={onPhotosChange}
          disabled={disabled}
          highlightOnMount={initialFocusSection === 'photos'}
          cloudUploadUid={cloudUploadUid}
        />

        <ListingAttachmentManager
          attachments={attachments}
          onChange={onAttachmentsChange}
          legacyAttachmentUrl={legacyAttachmentUrl}
          onClearLegacyAttachmentUrl={onClearLegacyAttachmentUrl}
          listingId={listingId}
          agentId={agentId}
          disabled={disabled}
          highlightOnMount={initialFocusSection === 'attachments'}
          cloudUploadUid={cloudUploadUid}
        />
      </div>

      {/* Section 4: Portal Activity Counters */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
        <SectionHeading title="Portal Activity" />
        <div className="grid grid-cols-3 gap-3">
          <div>
            <FieldLabel htmlFor="listing-inquiries">Inquiries</FieldLabel>
            <input
              id="listing-inquiries"
              type="number"
              min={0}
              disabled={disabled}
              value={inquiries}
              onChange={(e) => onInquiriesChange(e.target.value)}
              className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
            />
          </div>
          <div>
            <FieldLabel htmlFor="listing-viewings">Viewings</FieldLabel>
            <input
              id="listing-viewings"
              type="number"
              min={0}
              disabled={disabled}
              value={viewings}
              onChange={(e) => onViewingsChange(e.target.value)}
              className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
            />
          </div>
          <div>
            <FieldLabel htmlFor="listing-dom">Days on Market</FieldLabel>
            <input
              id="listing-dom"
              type="number"
              min={0}
              disabled={disabled}
              value={daysOnMarket}
              onChange={(e) => onDaysOnMarketChange(e.target.value)}
              className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
