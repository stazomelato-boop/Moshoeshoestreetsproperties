import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_LISTING_ATTACHMENTS,
  addListingAttachments,
  buildAttachmentDocRef,
  formatAttachmentSize,
  getAttachmentTypeBadge,
  inferAttachmentMimeType,
  isSafeAttachmentUrl,
  normalizeListingAttachments,
  parseAttachmentDocId,
  removeListingAttachment,
  sanitizeAttachmentFilename,
} from './attachments.ts';
import type { ListingAttachment } from './types.ts';

test('inferAttachmentMimeType accepts allowed office/PDF/image types and rejects dangerous types', () => {
  assert.equal(inferAttachmentMimeType('Signed Mandate.pdf', 'application/pdf'), 'application/pdf');
  assert.equal(inferAttachmentMimeType('Mandate Scan.JPG', 'image/jpg'), 'image/jpeg');
  assert.equal(
    inferAttachmentMimeType('Disclosure.docx', ''),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  );
  assert.equal(
    inferAttachmentMimeType('Valuation.xlsx', 'application/octet-stream'),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  assert.equal(inferAttachmentMimeType('Notes.txt', 'text/plain'), 'text/plain');

  // Security: must reject active web / executable formats
  assert.equal(inferAttachmentMimeType('payload.html', 'text/html'), null);
  assert.equal(inferAttachmentMimeType('xss.svg', 'image/svg+xml'), null);
  assert.equal(inferAttachmentMimeType('script.js', 'application/javascript'), null);
  assert.equal(inferAttachmentMimeType('malware.exe', 'application/octet-stream'), null);
  assert.equal(inferAttachmentMimeType('fake.pdf', 'text/html'), null);
});

test('sanitizeAttachmentFilename strips path traversal and unsafe control characters', () => {
  assert.equal(
    sanitizeAttachmentFilename('../../etc/passwd'),
    'passwd',
  );
  assert.equal(
    sanitizeAttachmentFilename('C:\\Users\\Agent\\Signed Mandate <2026>.pdf'),
    'Signed Mandate 2026.pdf',
  );
  assert.equal(sanitizeAttachmentFilename('   '), 'mandate-document');
});

test('isSafeAttachmentUrl permits only safe attachment-doc, API attachment, asset, or http(s) URLs', () => {
  assert.equal(isSafeAttachmentUrl(buildAttachmentDocRef('att-1763620000-abc123')), true);
  assert.equal(isSafeAttachmentUrl('/api/attachments/doc-1763620000-abc123.pdf'), true);
  assert.equal(isSafeAttachmentUrl('/assets/docs/mandate.pdf'), true);
  assert.equal(isSafeAttachmentUrl('https://example.com/mandate.pdf'), true);

  assert.equal(isSafeAttachmentUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAttachmentUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeAttachmentUrl('/api/attachments/../secret.json'), false);
  assert.equal(isSafeAttachmentUrl('attachment-doc://../evil'), false);
});

test('parseAttachmentDocId extracts valid IDs and rejects traversal or non-doc URLs', () => {
  assert.equal(parseAttachmentDocId('attachment-doc://att-1234-xyz'), 'att-1234-xyz');
  assert.equal(parseAttachmentDocId('attachment-doc://../bad'), null);
  assert.equal(parseAttachmentDocId('/api/attachments/doc-123.pdf'), null);
});

test('normalizeListingAttachments deduplicates, validates, and enforces MAX_LISTING_ATTACHMENTS cap', () => {
  const items: ListingAttachment[] = Array.from({ length: MAX_LISTING_ATTACHMENTS + 3 }, (_, i) => ({
    id: `att-${i + 1}`,
    name: `Mandate-${i + 1}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 12000 + i,
    url: `/api/attachments/doc-1763620000-${i + 1}.pdf`,
    uploadedAt: '2026-11-23T08:00:00.000Z',
  }));

  const normalized = normalizeListingAttachments([
    ...items,
    { ...items[0] }, // duplicate id/url
    {
      id: 'att-evil',
      name: 'evil.html',
      mimeType: 'text/html',
      sizeBytes: 100,
      url: 'javascript:alert(1)',
      uploadedAt: '2026-11-23T08:00:00.000Z',
    },
  ]);

  assert.equal(normalized.length, MAX_LISTING_ATTACHMENTS);
  assert.equal(normalized.some((a) => a.id === 'att-evil'), false);
});

test('addListingAttachments, removeListingAttachment, and formatting helpers work cleanly', () => {
  const a1: ListingAttachment = {
    id: 'att-1',
    name: 'Sole Mandate.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 245_000,
    url: '/api/attachments/doc-1.pdf',
    uploadedAt: '2026-11-23T08:00:00.000Z',
  };
  const a2: ListingAttachment = {
    id: 'att-2',
    name: 'FICA_ID_Copy.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 1_500_000,
    url: 'attachment-doc://att-2-cloud',
    uploadedAt: '2026-11-23T08:01:00.000Z',
  };

  const added = addListingAttachments([a1], [a2]);
  assert.equal(added.length, 2);

  const removed = removeListingAttachment(added, 'att-1');
  assert.equal(removed.length, 1);
  assert.equal(removed[0].id, 'att-2');

  assert.equal(formatAttachmentSize(245_000), '239 KB');
  assert.equal(formatAttachmentSize(1_500_000), '1.4 MB');
  assert.equal(getAttachmentTypeBadge('application/pdf', 'Sole Mandate.pdf'), 'PDF');
  assert.equal(getAttachmentTypeBadge('image/jpeg', 'scan.jpg'), 'IMG');
});
