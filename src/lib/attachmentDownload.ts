import { fetchAuthenticatedAttachmentBlob } from './api';
import {
  isSafeAttachmentUrl,
  parseAttachmentDocId,
  sanitizeAttachmentFilename,
} from './attachments';
import { fsResolveListingAttachment } from './firestoreStore';
import type { ListingAttachment } from './types';

function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Attachment file data could not be decoded.');
  }
  const mime = match[1] || fallbackMime || 'application/octet-stream';
  const binary = window.atob(match[2].replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const safeName = sanitizeAttachmentFilename(filename);
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = safeName;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 5000);
}

/**
 * Safely downloads a listing mandate attachment without using window.open
 * or exposing raw data: URLs in DOM href attributes.
 */
export async function downloadListingAttachment(
  attachment: ListingAttachment,
): Promise<void> {
  if (!isSafeAttachmentUrl(attachment.url)) {
    throw new Error('This attachment link is not valid.');
  }

  const cloudDocId = parseAttachmentDocId(attachment.url);
  if (cloudDocId) {
    const resolved = await fsResolveListingAttachment(cloudDocId);
    if (!resolved) {
      throw new Error(
        'Connect Google Cloud Save to download this cloud-backed mandate attachment.',
      );
    }
    const blob = dataUrlToBlob(resolved.dataUrl, resolved.mimeType || attachment.mimeType);
    triggerBlobDownload(blob, attachment.name || resolved.name);
    return;
  }

  if (attachment.url.startsWith('/api/attachments/')) {
    const blob = await fetchAuthenticatedAttachmentBlob(attachment.url);
    triggerBlobDownload(blob, attachment.name);
    return;
  }

  // Safe relative /assets/ or https:// link
  const link = document.createElement('a');
  link.href = attachment.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
}
