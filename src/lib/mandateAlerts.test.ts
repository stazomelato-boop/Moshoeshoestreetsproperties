import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedStore } from '../../server/seed.ts';
import {
  addMonthsIsoDate,
  buildRenewedMandateDetails,
  getMandateExpiryInfo,
  isMandateNotificationForAgent,
  syncMandateExpiryNotifications,
  validateMandateRenewalDates,
} from './mandateAlerts.ts';

test('addMonthsIsoDate adds months accurately including end-of-month clamping', () => {
  assert.equal(addMonthsIsoDate('2026-11-24', 6), '2027-05-24');
  assert.equal(addMonthsIsoDate('2026-11-24', 3), '2027-02-24');
  assert.equal(addMonthsIsoDate('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonthsIsoDate('2028-01-31', 1), '2028-02-29'); // leap year
});

test('getMandateExpiryInfo detects expired, expiring soon, active, and inactive listings', () => {
  const today = '2026-11-24';

  const expired = getMandateExpiryInfo(
    { status: 'Available', mandateDetails: { mandateExpiryDate: '2026-11-20' } },
    today,
  );
  assert.equal(expired.state, 'expired');
  assert.equal(expired.daysRemaining, -4);

  const expiresToday = getMandateExpiryInfo(
    { status: 'Under Offer', mandateDetails: { mandateExpiryDate: '2026-11-24' } },
    today,
  );
  assert.equal(expiresToday.state, 'expired');
  assert.equal(expiresToday.daysRemaining, 0);

  const soon = getMandateExpiryInfo(
    { status: 'Available', mandateDetails: { mandateExpiryDate: '2026-12-04' } },
    today,
  );
  assert.equal(soon.state, 'expiring_soon');
  assert.equal(soon.daysRemaining, 10);

  const healthy = getMandateExpiryInfo(
    { status: 'Available', mandateDetails: { mandateExpiryDate: '2027-05-24' } },
    today,
  );
  assert.equal(healthy.state, 'active');

  // Sold / Withdrawn / Mandate Cancelled listings must not raise expiry alerts
  for (const status of ['Sold', 'Sold (Pending)', 'Withdrawn', 'Off-Market', 'Mandate Cancelled', 'Mandate Withdrawn'] as const) {
    const ignored = getMandateExpiryInfo(
      { status, mandateDetails: { mandateExpiryDate: '2026-10-01' } },
      today,
    );
    assert.equal(ignored.state, 'none', `Expected ${status} to not trigger expiry alert`);
  }
});

test('syncMandateExpiryNotifications notifies the listing agent on expiry and clears automatically on renewal', () => {
  const store = createSeedStore();
  const today = '2026-11-24';

  // Expire Sipho Rapopo's listing (list-120 -> agent-13) and set another expiring soon
  const target = store.listings.find((l) => l.id === 'list-120')!;
  target.mandateDetails = {
    mandateSignedDate: '2026-05-20',
    mandateExpiryDate: '2026-11-20',
    mandateAgreement: 'Sole',
    coListingAgentIds: ['agent-05'],
  };

  const soonListing = store.listings.find((l) => l.id === 'list-112')!;
  soonListing.mandateDetails = {
    mandateSignedDate: '2026-06-01',
    mandateExpiryDate: '2026-12-01',
    mandateAgreement: 'Open',
  };

  const firstRun = syncMandateExpiryNotifications(store, today);
  assert.equal(firstRun.changed, true);
  assert.equal(firstRun.added.length, 2);

  const expiredAlert = firstRun.notifications.find(
    (n) => n.triggerType === 'MANDATE_EXPIRY' && n.listingId === 'list-120',
  )!;
  assert.ok(expiredAlert);
  assert.equal(expiredAlert.agentId, 'agent-13');
  assert.equal(expiredAlert.agentName, 'Sipho Rapopo');
  assert.match(expiredAlert.ruleTitle, /Expired/i);
  assert.match(expiredAlert.message, /MSP-420/);
  assert.equal(expiredAlert.read, false);

  // Visible to primary agent and co-listing agent, NOT unrelated agents
  assert.equal(isMandateNotificationForAgent(expiredAlert, 'agent-13', store.listings), true);
  assert.equal(isMandateNotificationForAgent(expiredAlert, 'agent-05', store.listings), true);
  assert.equal(isMandateNotificationForAgent(expiredAlert, 'agent-07', store.listings), false);

  // Re-running with same state is idempotent and preserves read status
  store.notifications = firstRun.notifications.map((n) =>
    n.id === expiredAlert.id ? { ...n, read: true } : n,
  );
  const secondRun = syncMandateExpiryNotifications(store, today);
  assert.equal(secondRun.changed, false);
  assert.equal(
    secondRun.notifications.find((n) => n.id === expiredAlert.id)?.read,
    true,
  );

  // Renew list-120 for 6 months -> expired notification is automatically removed!
  target.mandateDetails = buildRenewedMandateDetails(target.mandateDetails, {
    mandateSignedDate: today,
    mandateExpiryDate: addMonthsIsoDate(today, 6),
    mandateAgreement: 'Sole',
    syncSoleDates: true,
  });
  assert.equal(target.mandateDetails.mandateExpiryDate, '2027-05-24');
  assert.equal(target.mandateDetails.soleMandateEndDate, '2027-05-24');
  assert.deepEqual(target.mandateDetails.coListingAgentIds, ['agent-05']);

  const afterRenewal = syncMandateExpiryNotifications(store, today);
  assert.equal(afterRenewal.changed, true);
  assert.equal(afterRenewal.removedIds.includes(expiredAlert.id), true);
  assert.equal(
    afterRenewal.notifications.some(
      (n) => n.triggerType === 'MANDATE_EXPIRY' && n.listingId === 'list-120',
    ),
    false,
  );
});

test('validateMandateRenewalDates rejects past or invalid dates and accepts valid future renewal dates', () => {
  assert.equal(validateMandateRenewalDates('2026-11-24', '2026-11-24', '2026-11-24').ok, false);
  assert.equal(validateMandateRenewalDates('2026-11-20', '2026-11-22', '2026-11-24').ok, false);
  const ok = validateMandateRenewalDates('2026-11-24', '2027-05-24', '2026-11-24');
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.durationDays, 181);
  }
});
