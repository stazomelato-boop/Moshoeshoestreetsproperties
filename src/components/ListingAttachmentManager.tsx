import {
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { uploadListingAttachments } from '../lib/api';
import { downloadListingAttachment } from '../lib/attachmentDownload';
import {
  ATTACHMENT_FILE_INPUT_ACCEPT,
  MAX_ATTACHMENT_CLOUD_DATA_URL_LENGTH,
  MAX_ATTACHMENT_SERVER_BYTES,
  MAX_LISTING_ATTACHMENTS,
  addListingAttachments,
  formatAttachmentSize,
  getAttachmentTypeBadge,
  inferAttachmentMimeType,
  removeListingAttachment,
  sanitizeAttachmentFilename,
} from '../lib/attachments';
import { fsDeleteListingAttachment, fsUploadListingAttachment } from '../lib/firestoreStore';
import { preparePhotoDataUrl } from '../lib/imageUpload';
import type { ListingAttachment } from '../lib/types';

interface ListingAttachmentManagerProps {
  attachments: ListingAttachment[];
  onChange: (nextAttachments: ListingAttachment[]) => void;
  legacyAttachmentUrl?: string;
  onClearLegacyAttachmentUrl?: () => void;
  listingId?: string;
  agentId: string;
  disabled?: boolean;
  highlightOnMount?: boolean;
  cloudUploadUid?: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error(`Could not read "${file.name}".`));
      }
    };
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

function AttachmentIcon({ mimeType }: { mimeType: string }) {
  const clean = mimeType.toLowerCase();
  if (clean.startsWith('image/')) {
    return <ImageIcon className="w-4 h-4 text-teal-700 shrink-0" />;
  }
  if (clean.includes('spreadsheet') || clean.includes('excel')) {
    return <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />;
  }
  return <FileText className="w-4 h-4 text-slate-700 shrink-0" />;
}

export function ListingAttachmentManager({
  attachments,
  onChange,
  legacyAttachmentUrl,
  onClearLegacyAttachmentUrl,
  listingId,
  agentId,
  disabled = false,
  highlightOnMount = false,
  cloudUploadUid,
}: ListingAttachmentManagerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState('');
  const [infoNote, setInfoNote] = useState('');

  useEffect(() => {
    if (!highlightOnMount) return;
    const rafId = window.requestAnimationFrame(() => {
      sectionRef.current?.scrollIntoView({ behavior: 'auto', block: 'center' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [highlightOnMount]);

  const remainingSlots = Math.max(0, MAX_LISTING_ATTACHMENTS - attachments.length);

  const handleFiles = async (fileList: FileList | File[]) => {
    const selected = Array.from(fileList);
    if (selected.length === 0) return;

    if (remainingSlots <= 0) {
      setError(`Maximum of ${MAX_LISTING_ATTACHMENTS} attachments per listing reached.`);
      return;
    }

    const toProcess = selected.slice(0, remainingSlots);
    setError('');
    setInfoNote('');
    setUploading(true);

    try {
      const uploadedItems: ListingAttachment[] = [];
      let largeServerOnlyCount = 0;

      for (const file of toProcess) {
        const cleanName = sanitizeAttachmentFilename(file.name);
        const mimeType = inferAttachmentMimeType(cleanName, file.type);
        if (!mimeType) {
          throw new Error(
            `"${cleanName}" is not a supported attachment format. Allowed: PDF, Word, Excel, TXT, JPG, PNG, or WebP.`,
          );
        }
        if (file.size <= 0) {
          throw new Error(`"${cleanName}" is empty and cannot be attached.`);
        }
        if (file.size > MAX_ATTACHMENT_SERVER_BYTES) {
          throw new Error(`"${cleanName}" is larger than the 8 MB limit per attachment.`);
        }

        const dataUrl = mimeType.startsWith('image/')
          ? await preparePhotoDataUrl(file)
          : await readFileAsDataUrl(file);

        // Prefer permanent Cloud Firestore storage when connected and within Firestore doc cap
        if (cloudUploadUid && dataUrl.length <= MAX_ATTACHMENT_CLOUD_DATA_URL_LENGTH) {
          try {
            const cloudAtt = await fsUploadListingAttachment(cloudUploadUid, {
              listingId: listingId || 'pending',
              agentId: agentId || 'agent-01',
              filename: cleanName,
              mimeType,
              sizeBytes: file.size,
              dataUrl,
            });
            uploadedItems.push(cloudAtt);
            continue;
          } catch {
            // Fall through to authenticated server storage
          }
        } else if (cloudUploadUid && dataUrl.length > MAX_ATTACHMENT_CLOUD_DATA_URL_LENGTH) {
          largeServerOnlyCount += 1;
        }

        const serverRes = await uploadListingAttachments([
          { filename: cleanName, dataUrl },
        ]);
        if (serverRes.attachments[0]) {
          uploadedItems.push(serverRes.attachments[0]);
        }
      }

      if (uploadedItems.length > 0) {
        onChange(addListingAttachments(attachments, uploadedItems));
      }

      if (selected.length > remainingSlots) {
        setError(
          `Attached ${uploadedItems.length} file${uploadedItems.length === 1 ? '' : 's'}. Maximum is ${MAX_LISTING_ATTACHMENTS} attachments per listing.`,
        );
      } else if (largeServerOnlyCount > 0) {
        setInfoNote(
          `${largeServerOnlyCount} large file${largeServerOnlyCount === 1 ? ' was' : 's were'} saved on the active server (files under 480 KB also sync to the Cloud Database).`,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to upload mandate attachments. Please try again.',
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

  const handleDownload = async (attachment: ListingAttachment) => {
    setError('');
    setDownloadingId(attachment.id);
    try {
      await downloadListingAttachment(attachment);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download attachment.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleRemove = (attachment: ListingAttachment) => {
    onChange(removeListingAttachment(attachments, attachment.id));
    if (cloudUploadUid && attachment.url.startsWith('attachment-doc://')) {
      void fsDeleteListingAttachment(attachment.url);
    }
  };

  return (
    <div
      ref={sectionRef}
      className={`sm:col-span-2 rounded-xl border p-4 space-y-3 transition-colors ${
        highlightOnMount
          ? 'border-teal-300 bg-teal-50/30 ring-2 ring-teal-500/20'
          : 'border-slate-200 bg-slate-50/70'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Paperclip className="w-3.5 h-3.5 text-teal-700" />
            <span>Mandate &amp; Property Attachments</span>
          </span>
          <p className="text-xs text-slate-500 mt-0.5">
            Attach signed listing mandates, FICA/ID documents, title deeds, floor plans, or disclosure forms ({attachments.length}/{MAX_LISTING_ATTACHMENTS}). Staff-only — not shown to public buyers.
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
            <Paperclip className="w-3.5 h-3.5" />
          )}
          <span>{uploading ? 'Attaching...' : 'Add Attachments'}</span>
        </button>
      </div>

      <input
        ref={fileInputRef}
        id="listing-attachment-upload"
        type="file"
        accept={ATTACHMENT_FILE_INPUT_ACCEPT}
        multiple
        disabled={disabled || uploading || remainingSlots === 0}
        onChange={handleInputChange}
        aria-label="Upload listing mandate attachments"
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
        className={`rounded-lg border border-dashed px-4 py-3.5 text-center transition-colors ${
          dragActive
            ? 'border-teal-600 bg-teal-50/60'
            : 'border-slate-300 bg-white'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-xs text-slate-600">
          <Upload className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            Drag &amp; drop mandate files here, or{' '}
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
          PDF, Word (.doc/.docx), Excel (.xls/.xlsx), TXT, JPG, PNG, or WebP · Up to 8 MB per file
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
        >
          {error}
        </div>
      )}

      {infoNote && (
        <div
          role="status"
          className="p-2.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg"
        >
          {infoNote}
        </div>
      )}

      {(attachments.length > 0 || legacyAttachmentUrl) && (
        <ul
          data-testid="listing-attachments-list"
          className="space-y-2"
        >
          {attachments.map((att) => {
            const badge = getAttachmentTypeBadge(att.mimeType, att.name);
            const isDownloading = downloadingId === att.id;
            return (
              <li
                key={att.id}
                className="flex items-center justify-between gap-2.5 px-3 py-2 bg-white border border-slate-200 rounded-lg"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AttachmentIcon mimeType={att.mimeType} />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 truncate">
                      {att.name}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {badge} · {formatAttachmentSize(att.sizeBytes)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={disabled || isDownloading}
                    onClick={() => void handleDownload(att)}
                    aria-label={`Download attachment ${att.name}`}
                    className="h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded hover:bg-teal-100 disabled:opacity-50"
                  >
                    {isDownloading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Download className="w-3 h-3" />
                    )}
                    <span>Download</span>
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleRemove(att)}
                    aria-label={`Remove attachment ${att.name}`}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            );
          })}

          {legacyAttachmentUrl && (
            <li className="flex items-center justify-between gap-2.5 px-3 py-2 bg-white border border-slate-200 rounded-lg">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-teal-700 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 truncate">
                    Official Property Sheet (PDF)
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {legacyAttachmentUrl}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <a
                  href={legacyAttachmentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded hover:bg-teal-100"
                >
                  Open
                </a>
                {onClearLegacyAttachmentUrl && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={onClearLegacyAttachmentUrl}
                    aria-label="Remove linked property sheet PDF"
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
