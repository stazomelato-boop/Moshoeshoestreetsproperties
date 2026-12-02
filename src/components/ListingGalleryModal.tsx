import { Camera, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatCurrency } from '../lib/metrics';
import { getListingPhotos } from '../lib/photos';
import type { Listing } from '../lib/types';
import { PropertyImage } from './PropertyImage';

interface ListingGalleryModalProps {
  listing: Listing | null;
  initialIndex?: number;
  onClose: () => void;
  onManagePhotos: (listing: Listing) => void;
}

export function ListingGalleryModal({
  listing,
  initialIndex = 0,
  onClose,
  onManagePhotos,
}: ListingGalleryModalProps) {
  const photos = listing ? getListingPhotos(listing) : [];
  const [activeIndex, setActiveIndex] = useState(initialIndex);

  useEffect(() => {
    setActiveIndex(
      initialIndex >= 0 && initialIndex < photos.length ? initialIndex : 0,
    );
  }, [listing?.id, initialIndex, photos.length]);

  useEffect(() => {
    if (!listing) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        setActiveIndex((prev) => (prev + 1) % photos.length);
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [listing, photos.length, onClose]);

  if (!listing) return null;

  const currentUrl = photos[activeIndex] ?? listing.imageUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75"
      role="dialog"
      aria-modal="true"
      aria-label={`Photo gallery for ${listing.title}`}
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono">{listing.referenceCode}</span>
              <span>·</span>
              <span className="font-mono font-medium text-slate-800 tabular-nums">
                {formatCurrency(listing.askingPrice)}
              </span>
              <span>·</span>
              <span className="font-mono tabular-nums">
                Photo {activeIndex + 1} of {Math.max(1, photos.length)}
              </span>
            </div>
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 truncate mt-0.5">
              {listing.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onManagePhotos(listing);
              }}
              className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Add / Manage Photos</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close photo gallery"
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative bg-slate-950 flex items-center justify-center min-h-[300px] sm:min-h-[420px] max-h-[64vh] overflow-hidden">
          <PropertyImage
            src={currentUrl}
            alt={`${listing.title} — photo ${activeIndex + 1}`}
            className="max-h-[64vh] w-full h-full object-contain bg-slate-950"
          />

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length)
                }
                aria-label="Previous property photo"
                className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 text-slate-900 shadow hover:bg-white transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % photos.length)}
                aria-label="Next property photo"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 text-slate-900 shadow hover:bg-white transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {photos.length > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center gap-2 overflow-x-auto">
            {photos.map((url, idx) => (
              <button
                key={url}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`View photo ${idx + 1}`}
                aria-current={idx === activeIndex ? 'true' : undefined}
                className={`relative w-20 h-14 rounded-md overflow-hidden shrink-0 border-2 transition-all ${
                  idx === activeIndex
                    ? 'border-slate-900 ring-2 ring-slate-900/20'
                    : 'border-transparent opacity-70 hover:opacity-100'
                }`}
              >
                <PropertyImage
                  src={url}
                  alt={`${listing.title} thumbnail ${idx + 1}`}
                  className="w-full h-full"
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
