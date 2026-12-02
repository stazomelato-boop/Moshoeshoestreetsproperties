import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyStatusDateChange,
  getActiveStatusDate,
  getRecordedStatusDateEntries,
  getStatusDateField,
  getStatusDateLabel,
  isValidIsoDate,
  sanitizeStatusDates,
  statusRequiresDate,
} from './statusDates.ts';

test('statusRequiresDate and field mapping cover Sold, Sold (Pending), Withdrawn, Off-Market, Mandate Withdrawn, and Mandate Cancelled', () => {
  assert.equal(statusRequiresDate('Available'), false);
  assert.equal(statusRequiresDate('Under Offer'), false);

  assert.equal(statusRequiresDate('Sold'), true);
  assert.equal(getStatusDateField('Sold'), 'soldDate');
  assert.equal(getStatusDateLabel('Sold'), 'Date Sold');

  assert.equal(statusRequiresDate('Sold (Pending)'), true);
  assert.equal(getStatusDateField('Sold (Pending)'), 'soldPendingDate');

  assert.equal(statusRequiresDate('Withdrawn'), true);
  assert.equal(getStatusDateField('Withdrawn'), 'withdrawnDate');
  assert.equal(getStatusDateLabel('Withdrawn'), 'Date Withdrawn');

  assert.equal(statusRequiresDate('Off-Market'), true);
  assert.equal(getStatusDateField('Off-Market'), 'offMarketDate');
  assert.equal(getStatusDateLabel('Off-Market'), 'Off-Market Date');

  assert.equal(statusRequiresDate('Mandate Withdrawn'), true);
  assert.equal(getStatusDateField('Mandate Withdrawn'), 'mandateWithdrawnDate');

  assert.equal(statusRequiresDate('Mandate Cancelled'), true);
  assert.equal(getStatusDateField('Mandate Cancelled'), 'mandateCancelledDate');
});

test('sanitizeStatusDates keeps valid calendar ISO dates and drops malformed or unexpected fields', () => {
  assert.equal(isValidIsoDate('2026-11-24'), true);
  assert.equal(isValidIsoDate('2026-02-30'), false);
  assert.equal(isValidIsoDate('24-11-2026'), false);

  const cleaned = sanitizeStatusDates({
    soldDate: '2026-11-24',
    withdrawnDate: '2026-11-10',
    offMarketDate: 'not-a-date',
    mandateWithdrawnDate: '2026-11-12',
    mandateCancelledDate: '2026-02-31',
    unexpectedField: '2026-11-24',
  });

  assert.deepEqual(cleaned, {
    soldDate: '2026-11-24',
    withdrawnDate: '2026-11-10',
    mandateWithdrawnDate: '2026-11-12',
  });

  assert.equal(sanitizeStatusDates({}), undefined);
  assert.equal(sanitizeStatusDates({ soldDate: '' }), undefined);
});

test('applyStatusDateChange records new date while preserving prior lifecycle dates', () => {
  const step1 = applyStatusDateChange(undefined, 'Off-Market', '2026-11-10');
  assert.deepEqual(step1, { offMarketDate: '2026-11-10' });

  const step2 = applyStatusDateChange(step1, 'Mandate Cancelled', '2026-11-18');
  assert.deepEqual(step2, {
    offMarketDate: '2026-11-10',
    mandateCancelledDate: '2026-11-18',
  });

  // Reactivating to Available preserves history dates
  const step3 = applyStatusDateChange(step2, 'Available');
  assert.deepEqual(step3, step2);

  const step4 = applyStatusDateChange(step3, 'Sold', '2026-11-24');
  assert.deepEqual(step4, {
    offMarketDate: '2026-11-10',
    mandateCancelledDate: '2026-11-18',
    soldDate: '2026-11-24',
  });
});

test('getActiveStatusDate and getRecordedStatusDateEntries format dates cleanly in SA style', () => {
  const statusDates = {
    offMarketDate: '2026-11-05',
    mandateWithdrawnDate: '2026-11-19',
  };

  const active = getActiveStatusDate({
    status: 'Mandate Withdrawn',
    statusDates,
  });
  assert.ok(active);
  assert.equal(active.formatted, '19 Nov 2026');
  assert.equal(active.shortLabel, 'Mandate Withdrawn');

  const activeWhenAvailable = getActiveStatusDate({
    status: 'Available',
    statusDates,
  });
  assert.equal(activeWhenAvailable, null);

  const entries = getRecordedStatusDateEntries(statusDates);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].key, 'offMarketDate');
  assert.equal(entries[0].formatted, '5 Nov 2026');
  assert.equal(entries[1].key, 'mandateWithdrawnDate');
  assert.equal(entries[1].formatted, '19 Nov 2026');
});
