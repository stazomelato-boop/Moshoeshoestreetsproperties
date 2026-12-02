import { Building2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { parsePhotoDocId } from '../lib/firestoreRulesHelpers';
import {
  fsResolveListingPhoto,
  getCachedListingPhoto,
} from '../lib/firestoreStore';

export const PROPERTY_IMAGE_PRESETS = [
  {
    label: 'Sandstone Villa',
    url: '/src/assets/images/prop_sandstone_villa_1795010217720.jpg',
  },
  {
    label: 'Courtyard Townhouse',
    url: '/src/assets/images/prop_courtyard_townhouse_1795010218431.jpg',
  },
  {
    label: 'Boutique Commercial',
    url: '/src/assets/images/prop_boutique_commercial_1795010218637.jpg',
  },
  {
    label: 'Limestone Garden Estate',
    url: '/src/assets/images/prop_garden_estate_1795010218515.jpg',
  },
  {
    label: 'Meyerton, Kliprivier Land',
    url: '/assets/listings/meyerton_kliprivier_land.jpg',
  },
  {
    label: 'Evaton West Ext 2 House',
    url: '/assets/listings/evaton_west_ext2_house.jpg',
  },
  {
    label: 'Miami Sands 270 m² Land',
    url: '/assets/listings/miami_sands_270_stand.jpg',
  },
  {
    label: 'Driziek 5 2-Bed House',
    url: '/assets/listings/driziek_5_house.jpg',
  },
];

interface PropertyImageProps {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
}

export function PropertyImage({
  src,
  alt,
  className = '',
  priority = false,
}: PropertyImageProps) {
  const photoDocId = parsePhotoDocId(src);
  const [resolvedSrc, setResolvedSrc] = useState<string>(() => {
    if (!photoDocId) return src;
    return getCachedListingPhoto(photoDocId) ?? '';
  });
  const [loadingCloudPhoto, setLoadingCloudPhoto] = useState<boolean>(
    () => Boolean(photoDocId && !getCachedListingPhoto(photoDocId)),
  );
  const [imgLoaded, setImgLoaded] = useState<boolean>(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    setImgLoaded(false);
    if (!photoDocId) {
      setResolvedSrc(src);
      setLoadingCloudPhoto(false);
      return;
    }

    const cached = getCachedListingPhoto(photoDocId);
    if (cached) {
      setResolvedSrc(cached);
      setLoadingCloudPhoto(false);
      return;
    }

    let cancelled = false;
    setResolvedSrc('');
    setLoadingCloudPhoto(true);
    void fsResolveListingPhoto(photoDocId).then((dataUrl) => {
      if (cancelled) return;
      if (dataUrl) {
        setResolvedSrc(dataUrl);
      } else {
        setFailed(true);
      }
      setLoadingCloudPhoto(false);
    });

    return () => {
      cancelled = true;
    };
  }, [src, photoDocId]);

  if (loadingCloudPhoto) {
    return (
      <div
        className={`bg-slate-100 animate-pulse ${className}`}
        aria-label={`Loading ${alt}`}
      />
    );
  }

  if (failed || !resolvedSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-400 border border-slate-200 ${className}`}
        aria-label={alt}
      >
        <Building2 className="w-6 h-6 mb-1.5 text-slate-400" strokeWidth={1.5} />
        <span className="text-xs text-slate-500 px-3 text-center truncate max-w-full">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onLoad={() => setImgLoaded(true)}
      onError={() => setFailed(true)}
      className={`object-cover bg-slate-100 transition-opacity duration-300 ease-out ${
        imgLoaded ? 'opacity-100' : 'opacity-90'
      } ${className}`}
    />
  );
}
