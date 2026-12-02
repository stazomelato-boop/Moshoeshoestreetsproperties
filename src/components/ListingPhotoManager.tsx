import { Camera, ImagePlus, Loader2, Star, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { uploadListingPhotos } from '../lib/api';
import { fsUploadListingPhotos } from '../lib/firestoreStore';
import { preparePhotoDataUrl } from '../lib/imageUpload';
import {
  MAX_LISTING_PHOTOS,
  addListingPhotos,
  removeListingPhoto,
  setCoverListingPhoto,
} from '../lib/photos';
import { PROPERTY_IMAGE_PRESETS, PropertyImage } from './PropertyImage';

interface ListingPhotoManagerProps {
  photos: string[];
  onChange: (nextPhotos: string[]) => void;
  disabled?: boolean;
  highlightOnMount?: boolean;
  cloudUploadUid?: string;
}

export function ListingPhotoManager({
  photos,
  onChange,
  disabled = false,
  highlightOnMount = false,
  cloudUploadUid,
}: ListingPhotoManagerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    if (highlightOnMount && sectionRef.current) {
      sectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightOnMount]);

  const remainingSlots = Math.max(0, MAX_LISTING_PHOTOS - photos.length);

  const handleFiles = async (fileList: FileList | File[]) => {
    const selected = Array.from(fileList);
    if (selected.length === 0) return;

    if (remainingSlots <= 0) {
      setUploadError(`Maximum of ${MAX_LISTING_PHOTOS} pictures per listing reached.`);
      return;
    }

    const toProcess = selected.slice(0, remainingSlots);
    setUploadError('');
    setUploading(true);

    try {
      const prepared = await Promise.all(
        toProcess.map(async (file) => ({
          filename: file.name,
          dataUrl: await preparePhotoDataUrl(file),
        })),
      );
      let urls: string[];
      if (cloudUploadUid) {
        try {
          const cloudRes = await fsUploadListingPhotos(cloudUploadUid, prepared);
          urls = cloudRes.urls;
        } catch {
          const serverRes = await uploadListingPhotos(prepared);
          urls = serverRes.urls;
        }
      } else {
        const serverRes = await uploadListingPhotos(prepared);
        urls = serverRes.urls;
      }
      onChange(addListingPhotos(photos, urls));
      if (selected.length > remainingSlots) {
        setUploadError(
          `Uploaded ${urls.length} photo${urls.length === 1 ? '' : 's'}. Maximum is ${MAX_LISTING_PHOTOS} per listing.`,
        );
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to upload house pictures. Please try again.',
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void handleFiles(e.target.files);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (disabled || uploading) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      ref={sectionRef}
      className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Camera className="w-3.5 h-3.5 text-teal-700" />
            <span>House &amp; Property Pictures</span>
          </span>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload one or more photos of the property ({photos.length}/{MAX_LISTING_PHOTOS}). The first photo is used as the listing cover.
          </p>
        </div>

        <button
          type="button"
          disabled={disabled || uploading || remainingSlots === 0}
          onClick={() => fileInputRef.current?.click()}
          className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
        >
          {uploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ImagePlus className="w-3.5 h-3.5" />
          )}
          <span>{uploading ? 'Uploading...' : 'Add Pictures'}</span>
        </button>
      </div>

      <input
        ref={fileInputRef}
        id="listing-photo-upload"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        multiple
        disabled={disabled || uploading || remainingSlots === 0}
        onChange={handleInputChange}
        aria-label="Upload property pictures"
        className="sr-only"
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !uploading && remainingSlots > 0) {
            setDragActive(true);
          }
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`rounded-lg border border-dashed px-4 py-4 text-center transition-colors ${
          dragActive
            ? 'border-teal-600 bg-teal-50/60'
            : 'border-slate-300 bg-white'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-xs text-slate-600">
          <Upload className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            Drag &amp; drop house photos here, or{' '}
            <button
              type="button"
              disabled={disabled || uploading || remainingSlots === 0}
              onClick={() => fileInputRef.current?.click()}
              className="font-semibold text-teal-800 hover:underline disabled:opacity-50"
            >
              browse from your device
            </button>
          </span>
        </div>
        <p className="text-[11px] text-slate-400 mt-1">
          JPG, PNG, or WebP · Select multiple angles (exterior, lounge, kitchen, bedrooms, yard)
        </p>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="p-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
        >
          {uploadError}
        </div>
      )}

      {photos.length > 0 && (
        <div
          data-testid="listing-photo-thumbnails"
          className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
        >
          {photos.map((url, idx) => {
            const isCover = idx === 0;
            return (
              <div
                key={url}
                className="group bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                  <PropertyImage
                    src={url}
                    alt={`Property photo ${idx + 1}`}
                    className="w-full h-full"
                  />
                  {isCover && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase bg-slate-900/85 text-white rounded">
                      Cover
                    </span>
                  )}
                </div>

                <div className="px-2 py-1.5 border-t border-slate-100 flex items-center justify-between gap-1 bg-white">
                  {isCover ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800">
                      <Star className="w-3 h-3 fill-teal-700 text-teal-700" />
                      <span>Main Photo</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onChange(setCoverListingPhoto(photos, url))}
                      aria-label={`Set photo ${idx + 1} as cover`}
                      className="text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
                    >
                      Set as Cover
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(removeListingPhoto(photos, url))}
                    aria-label={`Remove photo ${idx + 1}`}
                    className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {remainingSlots > 0 && (
        <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-slate-200/80">
          <label
            htmlFor="listing-sample-photo"
            className="text-[11px] font-medium text-slate-500 whitespace-nowrap"
          >
            Or add a placeholder sample photo:
          </label>
          <select
            id="listing-sample-photo"
            value=""
            disabled={disabled || uploading}
            onChange={(e) => {
              const selectedUrl = e.target.value;
              if (selectedUrl) {
                onChange(addListingPhotos(photos, [selectedUrl]));
              }
            }}
            className="h-8 px-2.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
          >
            <option value="">Choose sample photo...</option>
            {PROPERTY_IMAGE_PRESETS.map((preset) => (
              <option key={preset.url} value={preset.url}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
