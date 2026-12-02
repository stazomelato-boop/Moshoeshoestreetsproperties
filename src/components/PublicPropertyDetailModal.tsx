import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Star,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  buildWhatsAppInquiryUrl,
  formatSaPhoneForTel,
} from '../lib/agentAuth';
import { submitClientInquiry } from '../lib/api';
import { formatCurrency } from '../lib/metrics';
import { getListingPhotos } from '../lib/photos';
import {
  formatPropertySize,
  getPublicFeatureHighlights,
} from '../lib/propertyFeatures';
import type { PublicAgentContact, PublicListing } from '../lib/types';
import { PropertyImage } from './PropertyImage';

interface PublicPropertyDetailModalProps {
  listing: PublicListing;
  agent: PublicAgentContact | undefined;
  onClose: () => void;
}

export function PublicPropertyDetailModal({
  listing,
  agent,
  onClose,
}: PublicPropertyDetailModalProps) {
  const photos = getListingPhotos(listing);
  const [activeIndex, setActiveIndex] = useState(0);

  const agentName = agent?.name ?? 'Assigned Listing Agent';
  const agentRole = agent?.role ?? 'Property Practitioner';
  const agentPhone = agent?.phone?.trim() ?? '';
  const agentEmail = agent?.email?.trim() ?? '';
  const telHref = agentPhone ? `tel:${formatSaPhoneForTel(agentPhone)}` : '';
  const whatsappHref = agentPhone
    ? buildWhatsAppInquiryUrl(agentPhone, agentName, listing)
    : '';

  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [message, setMessage] = useState(
    `Hello ${agentName}, I am interested in ${listing.referenceCode} (${listing.title} in ${listing.suburb}). Please contact me to arrange a viewing.`,
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const safeIndex = photos.length > 0 ? Math.min(activeIndex, photos.length - 1) : 0;
  const currentPhoto = photos[safeIndex] ?? listing.imageUrl;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (clientName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (clientPhone.trim().length < 7) {
      setFormError('Please enter a valid contact phone number.');
      return;
    }
    if (message.trim().length < 4) {
      setFormError('Please include a brief message for the listing agent.');
      return;
    }

    setFormError('');
    setSubmitting(true);
    try {
      const res = await submitClientInquiry({
        listingId: listing.id,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        clientEmail: clientEmail.trim() || undefined,
        message: message.trim(),
      });
      setSubmittedRef(res.inquiry.listingRef);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to send your inquiry right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="animate-msp-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`${listing.title} details and agent contact`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-msp-scale-in bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 z-10 px-5 sm:px-6 py-4 bg-white/95 backdrop-blur-sm border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-mono text-slate-500">
              {listing.referenceCode} · {listing.propertyType} · {listing.status}
            </p>
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate">
              {listing.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close property details"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 active:scale-95 transition-all shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Photos & Property Information */}
          <div className="lg:col-span-7 p-5 sm:p-6 space-y-5 lg:border-r border-slate-200">
            <div className="space-y-3">
              <div className="relative aspect-[16/10] rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                <PropertyImage
                  src={currentPhoto}
                  alt={`${listing.title} — photo ${activeIndex + 1}`}
                  className="w-full h-full"
                />
                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length)
                      }
                      aria-label="Previous house photo"
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-950/75 text-white flex items-center justify-center hover:bg-slate-950 transition-colors"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveIndex((prev) => (prev + 1) % photos.length)}
                      aria-label="Next house photo"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-950/75 text-white flex items-center justify-center hover:bg-slate-950 transition-colors"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <span className="absolute bottom-3 right-3 px-2.5 py-1 text-xs font-mono bg-slate-950/75 text-white rounded">
                      {activeIndex + 1} / {photos.length}
                    </span>
                  </>
                )}
              </div>

              {photos.length > 1 && (
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {photos.map((photoUrl, idx) => (
                    <button
                      key={`${photoUrl}-${idx}`}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`View photo ${idx + 1}`}
                      className={`aspect-[4/3] rounded-md overflow-hidden border transition-all ${
                        idx === activeIndex
                          ? 'border-slate-900 ring-2 ring-slate-900/20'
                          : 'border-slate-200 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <PropertyImage
                        src={photoUrl}
                        alt={`${listing.title} thumbnail ${idx + 1}`}
                        className="w-full h-full"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-1 flex flex-wrap items-baseline justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs text-slate-500 mb-1">
                  {listing.propertyProfile?.mandateType
                    ? `${listing.propertyProfile.mandateType} Price`
                    : 'Asking Price'}
                </p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(listing.askingPrice)}
                </p>
              </div>
              <div className="text-sm text-slate-600 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  {listing.address.trim().toLowerCase() === listing.suburb.trim().toLowerCase()
                    ? listing.suburb
                    : `${listing.address}, ${listing.suburb}`}
                  {listing.propertyProfile?.city ? `, ${listing.propertyProfile.city}` : ''}
                  {listing.province ? `, ${listing.province}` : ''}
                  {listing.propertyProfile?.postalCode ? ` ${listing.propertyProfile.postalCode}` : ''}
                </span>
              </div>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Reference</dt>
                <dd className="font-mono font-medium text-slate-900 mt-0.5">
                  {listing.referenceCode}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Property Type</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {listing.propertyProfile?.propertySubType ?? listing.propertyType}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Availability</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {listing.status}
                </dd>
              </div>
              {listing.propertyProfile?.ownershipType && (
                <div>
                  <dt className="text-xs text-slate-500">Ownership</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {listing.propertyProfile.ownershipType}
                  </dd>
                </div>
              )}
              {formatPropertySize(
                listing.propertyProfile?.erfSize,
                listing.propertyProfile?.erfSizeUnit,
              ) && (
                <div>
                  <dt className="text-xs text-slate-500">Erf Size</dt>
                  <dd className="font-mono text-slate-900 mt-0.5">
                    {formatPropertySize(
                      listing.propertyProfile?.erfSize,
                      listing.propertyProfile?.erfSizeUnit,
                    )}
                  </dd>
                </div>
              )}
              {formatPropertySize(
                listing.propertyProfile?.floorSize,
                listing.propertyProfile?.floorSizeUnit,
              ) && (
                <div>
                  <dt className="text-xs text-slate-500">Floor Size</dt>
                  <dd className="font-mono text-slate-900 mt-0.5">
                    {formatPropertySize(
                      listing.propertyProfile?.floorSize,
                      listing.propertyProfile?.floorSizeUnit,
                    )}
                  </dd>
                </div>
              )}
              {listing.erfNumber && (
                <div>
                  <dt className="text-xs text-slate-500">Erf / Stand</dt>
                  <dd className="font-mono text-slate-900 mt-0.5">
                    {listing.erfNumber}
                    {listing.propertyProfile?.portion
                      ? ` · ${listing.propertyProfile.portion}`
                      : ''}
                  </dd>
                </div>
              )}
              {listing.propertyProfile?.zoning && (
                <div>
                  <dt className="text-xs text-slate-500">Zoning</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {listing.propertyProfile.zoning}
                  </dd>
                </div>
              )}
              {listing.propertyProfile?.development && (
                <div>
                  <dt className="text-xs text-slate-500">Development</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {listing.propertyProfile.development}
                  </dd>
                </div>
              )}
              {listing.propertyProfile?.occupationDate && (
                <div>
                  <dt className="text-xs text-slate-500">Occupation Date</dt>
                  <dd className="font-mono text-slate-900 mt-0.5">
                    {listing.propertyProfile.occupationDate}
                  </dd>
                </div>
              )}
              {listing.propertyProfile?.furnished && (
                <div>
                  <dt className="text-xs text-slate-500">Furnished</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {listing.propertyProfile.furnished}
                  </dd>
                </div>
              )}
              {listing.propertyProfile?.petsAllowed && (
                <div>
                  <dt className="text-xs text-slate-500">Pets Allowed</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {listing.propertyProfile.petsAllowed}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-slate-500">Suburb</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {listing.suburb}
                </dd>
              </div>
              {listing.province && (
                <div>
                  <dt className="text-xs text-slate-500">Province</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {listing.province}
                  </dd>
                </div>
              )}
            </dl>

            {/* Utilities & Sustainability Highlights */}
            {(() => {
              const eco = getPublicFeatureHighlights(listing.propertyProfile);
              const internet = listing.propertyProfile?.internetAccess ?? [];
              const transport = listing.propertyProfile?.nearbyPublicTransport ?? [];
              const allPills = [
                ...eco,
                ...internet.filter((i) => i !== 'Fibre'),
              ];
              if (allPills.length === 0 && transport.length === 0) return null;
              return (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Utilities, Eco Backup &amp; Connectivity
                  </h3>
                  {allPills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {allPills.map((item) => (
                        <span
                          key={item}
                          className="px-2.5 py-1 text-xs font-medium bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-md"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  )}
                  {transport.length > 0 && (
                    <p className="text-xs text-slate-600">
                      <span className="font-medium text-slate-800">Nearby Transport: </span>
                      {transport.join(', ')}
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Rooms Breakdown */}
            {listing.propertyProfile?.rooms && listing.propertyProfile.rooms.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Rooms &amp; Interior Layout
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {listing.propertyProfile.rooms.map((room) => (
                    <div
                      key={room.id}
                      className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {room.roomType}
                        </span>
                        {room.count > 1 && (
                          <span className="font-mono text-[11px] text-slate-500">
                            ×{room.count}
                          </span>
                        )}
                      </div>
                      {room.options.length > 0 && (
                        <p className="text-slate-600 mt-1">{room.options.join(' · ')}</p>
                      )}
                      {room.description && (
                        <p className="text-slate-500 mt-1">{room.description}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* External & General Features */}
            {((listing.propertyProfile?.externalFeatures &&
              listing.propertyProfile.externalFeatures.length > 0) ||
              (listing.propertyProfile?.generalFeatures &&
                listing.propertyProfile.generalFeatures.length > 0)) && (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  External &amp; General Features
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    ...(listing.propertyProfile?.externalFeatures ?? []),
                    ...(listing.propertyProfile?.generalFeatures ?? []),
                  ].map((feat) => (
                    <div
                      key={feat.id}
                      className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg text-xs"
                    >
                      <p className="font-semibold text-slate-900">{feat.featureType}</p>
                      {feat.options.length > 0 && (
                        <p className="text-slate-600 mt-1">{feat.options.join(' · ')}</p>
                      )}
                      {feat.description && (
                        <p className="text-slate-500 mt-1">{feat.description}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Feature Impressions (Star Ratings) */}
            {listing.propertyProfile?.impressions &&
              Object.keys(listing.propertyProfile.impressions).length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Property Condition &amp; Impressions
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {(
                      [
                        { key: 'kitchens', label: 'Quality of Kitchens' },
                        { key: 'gardens', label: 'Quality of Gardens' },
                        { key: 'bathrooms', label: 'Quality of Bathrooms' },
                        { key: 'improvement', label: 'Impression of Improvement' },
                      ] as const
                    ).map(({ key, label }) => {
                      const score = listing.propertyProfile?.impressions?.[key];
                      if (!score) return null;
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-lg"
                        >
                          <span className="font-medium text-slate-700">{label}</span>
                          <span
                            className="inline-flex items-center gap-0.5"
                            aria-label={`${label}: ${score} out of 5`}
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-3.5 h-3.5 ${
                                  n <= score
                                    ? 'fill-emerald-500 text-emerald-600'
                                    : 'fill-slate-200 text-slate-300'
                                }`}
                              />
                            ))}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            {listing.description && (
              <div className="pt-2 border-t border-slate-100">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Property Overview
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mt-2 whitespace-pre-line">
                  {listing.description}
                </p>
              </div>
            )}

            {listing.attachmentUrl && (
              <div className="pt-2">
                <a
                  href={listing.attachmentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-800 hover:text-teal-950 hover:underline"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open Official Property Sheet (PDF)</span>
                </a>
              </div>
            )}
          </div>

          {/* Right: Specific Listing Agent Contact & Viewing Inquiry Form */}
          <div className="lg:col-span-5 p-5 sm:p-6 bg-slate-50/70 space-y-5">
            <div>
              <p className="text-xs font-medium text-teal-800">
                Assigned Listing Agent
              </p>
              <h3 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
                {agentName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {agentRole} · Moshoeshoe Street Properties
              </p>

              <div className="mt-4 space-y-2 text-sm text-slate-700">
                {agentPhone && (
                  <p className="font-mono text-sm text-slate-900 tabular-nums">
                    {agentPhone}
                  </p>
                )}
                {agentEmail && (
                  <p className="text-xs text-slate-600 break-all">{agentEmail}</p>
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {telHref && (
                  <a
                    href={telHref}
                    className="h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4 shrink-0" />
                    <span>Call Agent</span>
                  </a>
                )}
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-medium text-teal-900 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>WhatsApp</span>
                  </a>
                )}
                {agentEmail && (
                  <a
                    href={`mailto:${agentEmail}?subject=${encodeURIComponent(`Property Inquiry: ${listing.referenceCode} - ${listing.title}`)}`}
                    className="sm:col-span-2 h-9 px-4 inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span>Email {agentName}</span>
                  </a>
                )}
              </div>
            </div>

            <div className="pt-5 border-t border-slate-200">
              <h4 className="font-display text-sm font-semibold text-slate-900">
                Send a Message or Request a Viewing
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Your inquiry goes directly to {agentName} for {listing.referenceCode}.
              </p>

              {submittedRef ? (
                <div
                  role="status"
                  className="mt-4 p-4 rounded-lg bg-teal-50 border border-teal-200 space-y-2"
                >
                  <p className="text-sm font-semibold text-teal-950">
                    Inquiry Sent to {agentName}
                  </p>
                  <p className="text-xs text-teal-900 leading-relaxed">
                    Thank you, {clientName}. Your message regarding{' '}
                    <span className="font-mono font-medium">{submittedRef}</span> has been
                    delivered directly to {agentName}. They will contact you on{' '}
                    <span className="font-mono">{clientPhone}</span>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedRef(null);
                      setClientName('');
                      setClientPhone('');
                      setClientEmail('');
                    }}
                    className="text-xs font-medium text-teal-900 underline"
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                  {formError && (
                    <div
                      role="alert"
                      className="p-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
                    >
                      {formError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="inquiry-client-name"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Your Full Name
                    </label>
                    <input
                      id="inquiry-client-name"
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g. Lerato Mokoena"
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inquiry-client-phone"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Phone / WhatsApp Number
                    </label>
                    <input
                      id="inquiry-client-phone"
                      type="tel"
                      required
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="e.g. 072 123 4567"
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inquiry-client-email"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Email Address (Optional)
                    </label>
                    <input
                      id="inquiry-client-email"
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inquiry-client-message"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Message
                    </label>
                    <textarea
                      id="inquiry-client-message"
                      rows={3}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>{submitting ? 'Sending Inquiry...' : `Contact ${agentName}`}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
