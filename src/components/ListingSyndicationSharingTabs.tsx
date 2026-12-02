import { Check, Copy, Download, Globe, MessageCircle, Share2 } from 'lucide-react';
import { useState } from 'react';
import {
  SYNDICATION_PORTALS,
  buildListingShareSummary,
} from '../lib/propertyFeatures';
import type {
  Agent,
  ListingPropertyProfile,
  PropertyType,
  SouthAfricanProvince,
} from '../lib/types';
import { FieldLabel, SectionHeading } from './ListingFormHelpers';

interface ListingSyndicationTabProps {
  profile: ListingPropertyProfile;
  onProfileChange: (patch: Partial<ListingPropertyProfile>) => void;
  disabled?: boolean;
}

export function ListingSyndicationTab({
  profile,
  onProfileChange,
  disabled = false,
}: ListingSyndicationTabProps) {
  const syndication = profile.syndication ?? { portals: ['website'] };
  const activePortals = new Set(syndication.portals ?? ['website']);

  const togglePortal = (portalId: string) => {
    const next = new Set(activePortals);
    if (next.has(portalId)) {
      next.delete(portalId);
    } else {
      next.add(portalId);
    }
    onProfileChange({
      syndication: {
        ...syndication,
        portals: Array.from(next),
      },
    });
  };

  return (
    <div className="space-y-4">
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-4 shadow-2xs">
        <SectionHeading
          title="Portal Syndication Channels"
          subtitle="Track where this property is marketed and store portal listing reference numbers."
        />

        <div className="space-y-2">
          {SYNDICATION_PORTALS.map((portal) => {
            const checked = activePortals.has(portal.id);
            return (
              <label
                key={portal.id}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  checked
                    ? 'bg-emerald-50/50 border-emerald-300'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={checked}
                  onChange={() => togglePortal(portal.id)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-700"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Globe
                      className={`w-3.5 h-3.5 ${
                        checked ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    />
                    <span className="text-xs font-semibold text-slate-900">
                      {portal.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{portal.note}</p>
                </div>
              </label>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <FieldLabel htmlFor="syn-p24">Property24 Reference (Optional)</FieldLabel>
            <input
              id="syn-p24"
              type="text"
              disabled={disabled}
              value={syndication.property24Ref ?? ''}
              onChange={(e) =>
                onProfileChange({
                  syndication: {
                    ...syndication,
                    portals: Array.from(activePortals),
                    property24Ref: e.target.value || undefined,
                  },
                })
              }
              placeholder="e.g. P24-114892034"
              className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <FieldLabel htmlFor="syn-pp">Private Property Reference (Optional)</FieldLabel>
            <input
              id="syn-pp"
              type="text"
              disabled={disabled}
              value={syndication.privatePropertyRef ?? ''}
              onChange={(e) =>
                onProfileChange({
                  syndication: {
                    ...syndication,
                    portals: Array.from(activePortals),
                    privatePropertyRef: e.target.value || undefined,
                  },
                })
              }
              placeholder="e.g. T4829104"
              className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
        </div>
      </section>
    </div>
  );
}

interface ListingSharingTabProps {
  referenceCode: string;
  title: string;
  suburb: string;
  province: SouthAfricanProvince;
  propertyType: PropertyType;
  askingPrice: number;
  description?: string;
  profile: ListingPropertyProfile;
  agent?: Pick<Agent, 'name' | 'phone'>;
}

export function ListingSharingTab({
  referenceCode,
  title,
  suburb,
  province,
  propertyType,
  askingPrice,
  description,
  profile,
  agent,
}: ListingSharingTabProps) {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const shareText = buildListingShareSummary(
    {
      referenceCode: referenceCode || 'MSP-NEW',
      title: title.trim() || 'Untitled Property Listing',
      suburb: suburb.trim() || 'Suburb TBC',
      province,
      propertyType,
      askingPrice: Number.isFinite(askingPrice) && askingPrice > 0 ? askingPrice : 0,
      description,
      propertyProfile: profile,
    },
    agent,
  );

  const portalLink =
    typeof window !== 'undefined' ? window.location.origin : '';
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `${shareText}${portalLink ? `\n\nView more properties: ${portalLink}` : ''}`,
  )}`;

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const handleCopyLink = async () => {
    if (!portalLink) return;
    try {
      await navigator.clipboard.writeText(portalLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadSpecSheet = () => {
    const blob = new Blob([shareText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(referenceCode || 'listing').replace(/[^a-zA-Z0-9_-]/g, '')}-spec-sheet.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-5 shadow-2xs">
      <SectionHeading
        title="Client Sharing & Brochure Summary"
        subtitle="Ready-to-send public property summary. Private seller contacts and mandate dates are automatically excluded."
      />

      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
        <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed">
          {shareText}
        </pre>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleCopySummary}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
        >
          {copiedSummary ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              Copied Summary
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              Copy Listing Summary
            </>
          )}
        </button>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          Share via WhatsApp
        </a>

        <button
          type="button"
          onClick={handleCopyLink}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
        >
          {copiedLink ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              Link Copied
            </>
          ) : (
            <>
              <Share2 className="w-3.5 h-3.5" />
              Copy Website Link
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleDownloadSpecSheet}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
        >
          <Download className="w-3.5 h-3.5" />
          Download Spec Sheet
        </button>
      </div>
    </section>
  );
}
