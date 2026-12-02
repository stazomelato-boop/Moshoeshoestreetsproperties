import assert from 'node:assert/strict';
import test from 'node:test';
import { toPublicListings } from './agentAuth.ts';
import {
  createLiveUpdateEvent,
  formatSseFrame,
  parseLiveUpdateEvent,
  resolveLiveRefreshPlan,
} from './liveSync.ts';
import type { Listing } from './types.ts';

test('formatSseFrame and parseLiveUpdateEvent round-trip cleanly', () => {
  const evt = createLiveUpdateEvent(14, 'all', 'listing_created', '2026-11-20T12:00:00.000Z');
  const frame = formatSseFrame(evt);
  assert.ok(frame.startsWith('id: 14\nevent: update\ndata: '));
  assert.ok(frame.endsWith('\n\n'));

  const dataLine = frame
    .split('\n')
    .find((line) => line.startsWith('data: '))
    ?.slice('data: '.length);
  assert.ok(dataLine);

  const parsed = parseLiveUpdateEvent(dataLine);
  assert.deepEqual(parsed, evt);
});

test('parseLiveUpdateEvent rejects invalid payloads safely', () => {
  assert.equal(parseLiveUpdateEvent(''), null);
  assert.equal(parseLiveUpdateEvent('not-json'), null);
  assert.equal(
    parseLiveUpdateEvent(JSON.stringify({ revision: 1, scope: 'invalid', kind: 'listing_created', timestamp: 'x' })),
    null,
  );
  assert.equal(
    parseLiveUpdateEvent(JSON.stringify({ revision: 1, scope: 'all', kind: 'unknown_kind', timestamp: 'x' })),
    null,
  );
});

test('resolveLiveRefreshPlan refreshes public catalog + workspace on listing changes', () => {
  const evt = createLiveUpdateEvent(5, 'all', 'listing_created');

  const publicVisitorPlan = resolveLiveRefreshPlan(evt, 4, false);
  assert.equal(publicVisitorPlan.shouldRefreshCatalog, true);
  assert.equal(publicVisitorPlan.shouldRefreshWorkspace, false);
  assert.equal(publicVisitorPlan.shouldRefreshSession, false);
  assert.equal(publicVisitorPlan.nextRevision, 5);

  const loggedInPlan = resolveLiveRefreshPlan(evt, 4, true);
  assert.equal(loggedInPlan.shouldRefreshCatalog, true);
  assert.equal(loggedInPlan.shouldRefreshWorkspace, true);
  assert.equal(loggedInPlan.shouldRefreshSession, false);
  assert.equal(loggedInPlan.nextRevision, 5);
});

test('resolveLiveRefreshPlan refreshes workspace only on client inquiry and deduplicates old revisions', () => {
  const evt = createLiveUpdateEvent(6, 'workspace', 'inquiry_created');

  const visitorPlan = resolveLiveRefreshPlan(evt, 5, false);
  assert.equal(visitorPlan.shouldRefreshCatalog, false);
  assert.equal(visitorPlan.shouldRefreshWorkspace, false);
  assert.equal(visitorPlan.nextRevision, 6);

  const agentPlan = resolveLiveRefreshPlan(evt, 5, true);
  assert.equal(agentPlan.shouldRefreshCatalog, false);
  assert.equal(agentPlan.shouldRefreshWorkspace, true);
  assert.equal(agentPlan.nextRevision, 6);

  // Duplicate / stale revision is skipped
  const duplicatePlan = resolveLiveRefreshPlan(evt, 6, true);
  assert.equal(duplicatePlan.shouldRefreshCatalog, false);
  assert.equal(duplicatePlan.shouldRefreshWorkspace, false);
});

test('resolveLiveRefreshPlan triggers session recheck on agent_updated and catch-up on reconnect', () => {
  const agentUpdate = createLiveUpdateEvent(8, 'all', 'agent_updated');
  const plan = resolveLiveRefreshPlan(agentUpdate, 7, true);
  assert.equal(plan.shouldRefreshCatalog, true);
  assert.equal(plan.shouldRefreshWorkspace, true);
  assert.equal(plan.shouldRefreshSession, true);

  // Initial connect (lastSeenRevision === 0) does not double-fetch
  const firstConnect = resolveLiveRefreshPlan(
    createLiveUpdateEvent(8, 'all', 'connected'),
    0,
    true,
  );
  assert.equal(firstConnect.shouldRefreshCatalog, false);
  assert.equal(firstConnect.shouldRefreshWorkspace, false);
  assert.equal(firstConnect.nextRevision, 8);

  // Reconnect after missed updates catches up automatically
  const reconnectMissed = resolveLiveRefreshPlan(
    createLiveUpdateEvent(12, 'all', 'connected'),
    8,
    true,
  );
  assert.equal(reconnectMissed.shouldRefreshCatalog, true);
  assert.equal(reconnectMissed.shouldRefreshWorkspace, true);
  assert.equal(reconnectMissed.shouldRefreshSession, true);
  assert.equal(reconnectMissed.nextRevision, 12);
});

test('toPublicListings sorts newly added higher numeric reference codes at the very top of Available homes', () => {
  const base: Omit<Listing, 'id' | 'referenceCode' | 'title' | 'createdAt'> = {
    address: '1 Main St',
    suburb: 'Bloemfontein',
    province: 'Free State',
    propertyType: 'Residential',
    askingPrice: 1200000,
    status: 'Available',
    agentId: 'agent-13',
    daysOnMarket: 0,
    inquiries: 0,
    viewings: 0,
    imageUrl: '/img.jpg',
    periodId: '2026-Q4',
  };

  const listings: Listing[] = [
    { ...base, id: 'list-100', referenceCode: 'MSP-99', title: 'Older Ref', createdAt: '2026-11-20' },
    { ...base, id: 'list-200', referenceCode: 'MSP-1000', title: 'Brand New Home', createdAt: '2026-11-20' },
    { ...base, id: 'list-150', referenceCode: 'MSP-422', title: 'Middle Ref', createdAt: '2026-11-20' },
  ];

  const sorted = toPublicListings(listings);
  assert.deepEqual(
    sorted.map((l) => l.referenceCode),
    ['MSP-1000', 'MSP-422', 'MSP-99'],
  );
});
