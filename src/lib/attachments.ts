import type { ListingAttachment } from './types.ts';

export const MAX_LISTING_ATTACHMENTS = 10;
export const MAX_ATTACHMENT_SERVER_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_ATTACHMENT_CLOUD_DATA_URL_LENGTH = 650_000; // ~480 KB raw file fits safely inside Firestore 1 MB doc limit
export const ATTACHMENT_DOC_PREFIX = 'attachment-doc://';

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
] as const;

export type AllowedAttachmentMimeType = (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number];

const ALLOWED_MIME_SET: ReadonlySet<string> = new Set(ALLOWED_ATTACHMENT_MIME_TYPES);

export const ATTACHMENT_MIME_TO_EXT: Record<AllowedAttachmentMimeType, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'text/plain': 'txt',
};

export const ATTACHMENT_EXT_TO_MIME: Record<string, AllowedAttachmentMimeType> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.txt': 'text/plain',
};

export const ATTACHMENT_FILE_INPUT_ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt,application/pdf,image/jpeg,image/png,image/webp,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain';

export function buildAttachmentDocRef(attachmentId: string): string {
  return `${ATTACHMENT_DOC_PREFIX}${attachmentId}`;
}

export function parseAttachmentDocId(url: string | undefined): string | null {
  if (!url || !url.startsWith(ATTACHMENT_DOC_PREFIX)) return null;
  const id = url.slice(ATTACHMENT_DOC_PREFIX.length).trim();
  return /^[a-zA-Z0-9_-]{4,128}$/.test(id) ? id : null;
}

export function isAllowedAttachmentMimeType(
  mimeType: string,
): mimeType is AllowedAttachmentMimeType {
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === 'image/jpg') return false;
  return ALLOWED_MIME_SET.has(normalized);
}

export function inferAttachmentMimeType(
  filename: string,
  rawMimeType?: string,
): AllowedAttachmentMimeType | null {
  const cleanMime = (rawMimeType ?? '').trim().toLowerCase().split(';')[0];
  if (cleanMime === 'image/jpg') {
    return 'image/jpeg';
  }
  if (cleanMime && ALLOWED_MIME_SET.has(cleanMime)) {
    return cleanMime as AllowedAttachmentMimeType;
  }

  // Only fall back to extension when MIME is missing or generic binary
  if (cleanMime && cleanMime !== 'application/octet-stream') {
    return null;
  }

  const lowerName = filename.trim().toLowerCase();
  const dotIdx = lowerName.lastIndexOf('.');
  if (dotIdx === -1) return null;
  const ext = lowerName.slice(dotIdx);
  return ATTACHMENT_EXT_TO_MIME[ext] ?? null;
}

export function sanitizeAttachmentFilename(rawName: string): string {
  const base = rawName
    .replace(/\\/g, '/')
    .split('/')
    .pop() ?? '';
  const cleaned = base
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x1f\x7f<>:"|?*]/g, '')
    .replace(/\.\.+/g, '.')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  return cleaned.length > 0 ? cleaned : 'mandate-document';
}

export function isSafeAttachmentUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.includes('..') || /[\r\n\t\0]/.test(trimmed)) return false;

  if (trimmed.startsWith(ATTACHMENT_DOC_PREFIX)) {
    return parseAttachmentDocId(trimmed) !== null;
  }
  if (trimmed.startsWith('/api/attachments/')) {
    const filePart = trimmed.slice('/api/attachments/'.length);
    return /^doc-[a-zA-Z0-9._-]+$/.test(filePart);
  }
  if (trimmed.startsWith('/assets/')) {
    return /^\/assets\/[a-zA-Z0-9._/-]+$/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeListingAttachments(raw: unknown): ListingAttachment[] {
  if (!Array.isArray(raw)) return [];
  const result: ListingAttachment[] = [];
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<ListingAttachment>;
    const rawId = typeof rec.id === 'string' ? rec.id.trim() : '';
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    if (!rawId || !/^[a-zA-Z0-9_-]{3,128}$/.test(rawId)) continue;
    if (!isSafeAttachmentUrl(url)) continue;
    if (seenIds.has(rawId) || seenUrls.has(url)) continue;

    const name = sanitizeAttachmentFilename(typeof rec.name === 'string' ? rec.name : 'mandate-document');
    const mimeType =
      inferAttachmentMimeType(name, typeof rec.mimeType === 'string' ? rec.mimeType : '') ??
      'application/pdf';
    const sizeBytes =
      typeof rec.sizeBytes === 'number' && Number.isFinite(rec.sizeBytes) && rec.sizeBytes >= 0
        ? Math.round(rec.sizeBytes)
        : 0;
    const uploadedAt =
      typeof rec.uploadedAt === 'string' && rec.uploadedAt.trim().length > 0
        ? rec.uploadedAt.trim().slice(0, 40)
        : new Date().toISOString();

    seenIds.add(rawId);
    seenUrls.add(url);
    result.push({
      id: rawId,
      name,
      mimeType,
      sizeBytes,
      url,
      uploadedAt,
    });

    if (result.length >= MAX_LISTING_ATTACHMENTS) break;
  }

  return result;
}

export function addListingAttachments(
  existing: ListingAttachment[],
  incoming: ListingAttachment[],
): ListingAttachment[] {
  return normalizeListingAttachments([...existing, ...incoming]);
}

export function removeListingAttachment(
  existing: ListingAttachment[],
  targetId: string,
): ListingAttachment[] {
  return existing.filter((att) => att.id !== targetId);
}

export function formatAttachmentSize(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return 'Document';
  if (sizeBytes < 1024) return `${Math.round(sizeBytes)} B`;
  if (sizeBytes < 1024 * 1024) return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getAttachmentTypeBadge(mimeType: string, filename: string): string {
  const cleanMime = mimeType.trim().toLowerCase();
  if (cleanMime === 'application/pdf') return 'PDF';
  if (cleanMime.startsWith('image/')) return 'IMG';
  if (cleanMime === 'application/msword') return 'DOC';
  if (cleanMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return 'DOCX';
  }
  if (cleanMime === 'application/vnd.ms-excel') return 'XLS';
  if (cleanMime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    return 'XLSX';
  }
  if (cleanMime === 'text/plain') return 'TXT';

  const ext = filename.split('.').pop()?.toUpperCase();
  return ext && ext.length <= 5 ? ext : 'FILE';
}
