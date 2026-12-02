import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedStore } from '../../server/seed.ts';
import {
  createActivityLogEntry,
  describeListingChanges,
  filterActivityLogs,
  summarizeAgentActivity,
} from './activity.ts';

test('describeListingChanges identifies inquiry increments vs multi-field listing edits', () => {
  const seed = createSeedStore();
  const base = seed.listings[0];

  const inquiryOnly = describeListingChanges(base, {
    ...base,
    inquiries: base.inquiries + 1,
  });
  assert.equal(inquiryOnly.action, 'inquiry_logged');
  assert.ok(inquiryOnly.summary.includes(base.referenceCode));

  const edited = describeListingChanges(base, {
    ...base,
    askingPrice: base.askingPrice + 50000,
    status: 'Under Offer',
    photos: [base.imageUrl, '/uploads/extra-1.jpg', '/uploads/extra-2.jpg'],
  });
  assert.equal(edited.action, 'listing_updated');
  assert.ok(edited.details.includes('Asking price changed'));
  assert.ok(edited.details.includes('Status changed'));
  assert.ok(edited.details.includes('Added 2 house photos'));
});

test('summarizeAgentActivity aggregates listings, inquiries, sales, last login, and actions per individual', () => {
  const seed = createSeedStore();
  seed.activityLogs = [
    createActivityLogEntry({
      actorAgentId: 'agent-13',
      actorName: 'Sipho Rapopo',
      actorRole: 'Property Advisor',
      action: 'login',
      summary: 'Signed in to the agent portal',
      createdAt: '2026-11-20T08:00:00.000Z',
    }),
    createActivityLogEntry({
      actorAgentId: 'agent-13',
      actorName: 'Sipho Rapopo',
      actorRole: 'Property Advisor',
      action: 'listing_updated',
      summary: 'Updated MSP-420',
      targetListingId: 'list-420',
      targetListingRef: 'MSP-420',
      createdAt: '2026-11-20T08:15:00.000Z',
    }),
    createActivityLogEntry({
      actorAgentId: 'agent-05',
      actorName: 'Mpho Mphapang',
      actorRole: 'Property Advisor',
      action: 'login',
      summary: 'Signed in to the agent portal',
      createdAt: '2026-11-20T09:00:00.000Z',
    }),
  ];

  const sipho = summarizeAgentActivity('agent-13', seed);
  assert.equal(sipho.totalActions, 2);
  assert.equal(sipho.lastLoginAt, '2026-11-20T08:00:00.000Z');
  assert.equal(sipho.lastActivityAt, '2026-11-20T08:15:00.000Z');
  assert.equal(sipho.logs.length, 2);
  assert.equal(sipho.logs[0].action, 'listing_updated');
  assert.ok(sipho.listings.length >= 1);
  assert.equal(sipho.listings.every((l) => l.agentId === 'agent-13'), true);
});

test('filterActivityLogs filters accurately by agent, category, and search query', () => {
  const logs = [
    createActivityLogEntry({
      actorAgentId: 'agent-13',
      actorName: 'Sipho Rapopo',
      actorRole: 'Property Advisor',
      action: 'photos_uploaded',
      summary: 'Uploaded 3 house photos',
      createdAt: '2026-11-20T09:10:00.000Z',
    }),
    createActivityLogEntry({
      actorAgentId: 'agent-13',
      actorName: 'Sipho Rapopo',
      actorRole: 'Property Advisor',
      action: 'listing_created',
      summary: 'Added MSP-425 in Sebokeng',
      targetListingRef: 'MSP-425',
      createdAt: '2026-11-20T09:12:00.000Z',
    }),
    createActivityLogEntry({
      actorAgentId: 'agent-15',
      actorName: 'Vanessa Moloi',
      actorRole: 'Property Advisor',
      action: 'login',
      summary: 'Signed in to the agent portal',
      createdAt: '2026-11-20T09:15:00.000Z',
    }),
  ];

  assert.equal(filterActivityLogs(logs, { agentId: 'agent-13' }).length, 2);
  assert.equal(filterActivityLogs(logs, { category: 'photos' }).length, 1);
  assert.equal(filterActivityLogs(logs, { query: 'Sebokeng' }).length, 1);
  assert.equal(filterActivityLogs(logs, { agentId: 'agent-15', category: 'login' }).length, 1);
});
