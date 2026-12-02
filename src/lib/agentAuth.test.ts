import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedStore } from '../../server/seed.ts';
import {
  buildPublicCatalog,
  buildWhatsAppInquiryUrl,
  formatSaPhoneForTel,
  formatSaPhoneForWhatsApp,
  generateDefaultAgentPassword,
  isBrokerAdminAgent,
  scopeStoreForAgent,
  verifyAgentPassword,
} from './agentAuth.ts';

test('generateDefaultAgentPassword creates clean deterministic passwords for seeded agents', () => {
  assert.equal(generateDefaultAgentPassword('agent-01', 'Tom Melato'), 'MSP-TM01');
  assert.equal(generateDefaultAgentPassword('agent-03', 'Samuel Mohlala'), 'MSP-SM03');
  assert.equal(generateDefaultAgentPassword('agent-04', 'Thandeka Mkhwanazi'), 'MSP-TM04');
  assert.equal(generateDefaultAgentPassword('agent-27', 'Nomfundo Dlamini'), 'MSP-ND27');
  assert.equal(generateDefaultAgentPassword('agent-28', 'Thando Melato'), 'MSP-TM28');
  assert.equal(generateDefaultAgentPassword('agent-29', 'Vangile Twala'), 'MSP-VT29');
});

test('verifyAgentPassword accepts assigned default or custom password and rejects wrong passwords', () => {
  const samuel = { id: 'agent-03', name: 'Samuel Mohlala' };
  assert.equal(verifyAgentPassword(samuel, 'MSP-SM03'), true);
  assert.equal(verifyAgentPassword(samuel, 'msp-sm03'), true);
  assert.equal(verifyAgentPassword(samuel, 'WRONG-PASS'), false);
  assert.equal(verifyAgentPassword(samuel, ''), false);

  const customAgent = { id: 'agent-03', name: 'Samuel Mohlala', accessPassword: 'Custom#2026' };
  assert.equal(verifyAgentPassword(customAgent, 'Custom#2026'), true);
  assert.equal(verifyAgentPassword(customAgent, 'MSP-SM03'), false);
});

test('isBrokerAdminAgent grants full access to Principal, Admin, Grace Melato, and Samuel Mohlala only', () => {
  const seed = createSeedStore();
  const tom = seed.agents.find((a) => a.id === 'agent-01')!;
  const grace = seed.agents.find((a) => a.id === 'agent-02')!;
  const samuel = seed.agents.find((a) => a.id === 'agent-03')!;
  const thandeka = seed.agents.find((a) => a.id === 'agent-04')!;
  const mpho = seed.agents.find((a) => a.id === 'agent-05')!;
  const sipho = seed.agents.find((a) => a.id === 'agent-13')!;
  const nomfundo = seed.agents.find((a) => a.id === 'agent-27')!;
  const vangile = seed.agents.find((a) => a.id === 'agent-29')!;

  assert.equal(isBrokerAdminAgent(tom), true);
  assert.equal(isBrokerAdminAgent(grace), true);
  assert.equal(isBrokerAdminAgent(samuel), true);
  assert.equal(isBrokerAdminAgent(thandeka), true);

  assert.equal(isBrokerAdminAgent(mpho), false);
  assert.equal(isBrokerAdminAgent(sipho), false);
  assert.equal(isBrokerAdminAgent(nomfundo), false);
  assert.equal(vangile.name, 'Vangile Twala');
  assert.equal(vangile.role, 'Property Advisor');
  assert.equal(isBrokerAdminAgent(vangile), false);
});

test('SA phone formatting builds valid E.164 tel and WhatsApp inquiry links', () => {
  assert.equal(formatSaPhoneForTel('081 559 6580'), '+27815596580');
  assert.equal(formatSaPhoneForTel('+27 82 555 1234'), '+27825551234');
  assert.equal(formatSaPhoneForWhatsApp('081 559 6580'), '27815596580');

  const url = buildWhatsAppInquiryUrl('081 559 6580', 'Tom Melato', {
    referenceCode: 'MSP-412',
    title: '6-Room Investment House in Evaton West Ext 2',
    suburb: 'Evaton West Ext 2',
    askingPrice: 550000,
  });
  assert.ok(url.startsWith('https://wa.me/27815596580?text='));
  assert.ok(decodeURIComponent(url).includes('MSP-412'));
  assert.ok(decodeURIComponent(url).includes('Tom Melato'));
});

test('buildPublicCatalog excludes Sold, Withdrawn, Off-Market, Mandate Cancelled, and Mandate Withdrawn listings while keeping Sold (Pending)', () => {
  const seed = createSeedStore();
  seed.listings.push(
    {
      ...seed.listings[0],
      id: 'list-sold-test',
      referenceCode: 'MSP-994',
      status: 'Sold',
      statusDates: { soldDate: '2026-11-22' },
    },
    {
      ...seed.listings[0],
      id: 'list-off-market-test',
      referenceCode: 'MSP-999',
      status: 'Off-Market',
      statusDates: { offMarketDate: '2026-11-18' },
    },
    {
      ...seed.listings[0],
      id: 'list-cancelled-test',
      referenceCode: 'MSP-998',
      status: 'Mandate Cancelled',
      statusDates: { mandateCancelledDate: '2026-11-18' },
    },
    {
      ...seed.listings[0],
      id: 'list-withdrawn-test',
      referenceCode: 'MSP-997',
      status: 'Mandate Withdrawn',
      statusDates: { mandateWithdrawnDate: '2026-11-18' },
    },
    {
      ...seed.listings[0],
      id: 'list-prop-withdrawn-test',
      referenceCode: 'MSP-995',
      status: 'Withdrawn',
      statusDates: { withdrawnDate: '2026-11-19' },
    },
    {
      ...seed.listings[0],
      id: 'list-sold-pending-test',
      referenceCode: 'MSP-996',
      status: 'Sold (Pending)',
      statusDates: { soldPendingDate: '2026-11-20' },
    },
  );

  const catalog = buildPublicCatalog(seed);
  assert.equal(catalog.listings.some((l) => l.id === 'list-sold-test'), false);
  assert.equal(catalog.hiddenListingIds?.includes('list-sold-test'), true);
  assert.equal(catalog.listings.some((l) => l.id === 'list-off-market-test'), false);
  assert.equal(catalog.listings.some((l) => l.id === 'list-cancelled-test'), false);
  assert.equal(catalog.listings.some((l) => l.id === 'list-withdrawn-test'), false);
  assert.equal(catalog.listings.some((l) => l.id === 'list-prop-withdrawn-test'), false);
  assert.equal(catalog.listings.some((l) => l.id === 'list-sold-pending-test'), true);
  assert.equal(catalog.listings.length, 19);

  const firstListing = catalog.listings[0] as unknown as Record<string, unknown>;
  assert.equal('inquiries' in firstListing, false);
  assert.equal('viewings' in firstListing, false);
  assert.equal('daysOnMarket' in firstListing, false);
  assert.equal('statusDates' in firstListing, false);

  const soldPendingPublic = catalog.listings.find((l) => l.id === 'list-sold-pending-test') as unknown as Record<string, unknown>;
  assert.equal('statusDates' in soldPendingPublic, false);

  const firstAgent = catalog.agents[0] as unknown as Record<string, unknown>;
  assert.equal('commissionRatePct' in firstAgent, false);
  assert.equal('agencySplitPct' in firstAgent, false);
  assert.equal('periodTargetVolume' in firstAgent, false);
  assert.equal('accessPassword' in firstAgent, false);
});

test('scopeStoreForAgent restricts Property Advisors to their own listings and performance while giving full-access leaders everything', () => {
  const seed = createSeedStore();
  seed.clientInquiries = [
    {
      id: 'inq-1',
      listingId: 'list-420',
      listingRef: 'MSP-420',
      listingTitle: 'Test Sipho Stand',
      agentId: 'agent-13',
      agentName: 'Sipho Rapopo',
      clientName: 'Buyer One',
      clientPhone: '072 111 2222',
      message: 'Interested in viewing',
      status: 'New',
      createdAt: '2026-11-20T12:00:00.000Z',
    },
    {
      id: 'inq-2',
      listingId: 'list-412',
      listingRef: 'MSP-412',
      listingTitle: 'Test Tom Home',
      agentId: 'agent-01',
      agentName: 'Tom Melato',
      clientName: 'Buyer Two',
      clientPhone: '072 333 4444',
      message: 'Call me back',
      status: 'New',
      createdAt: '2026-11-20T12:05:00.000Z',
    },
  ];

  seed.activityLogs = [
    {
      id: 'act-1',
      actorAgentId: 'agent-13',
      actorName: 'Sipho Rapopo',
      actorRole: 'Property Advisor',
      action: 'login',
      summary: 'Signed into the Agent Portal',
      createdAt: '2026-11-20T12:10:00.000Z',
    },
    {
      id: 'act-2',
      actorAgentId: 'agent-13',
      actorName: 'Sipho Rapopo',
      actorRole: 'Property Advisor',
      action: 'listing_updated',
      summary: 'Updated listing MSP-420 — Vacant Stand Miami Sands',
      targetListingId: 'list-420',
      targetListingRef: 'MSP-420',
      createdAt: '2026-11-20T12:12:00.000Z',
    },
  ];

  seed.calendarEvents = [
    {
      id: 'cal-sipho-1',
      title: 'Sipho Viewing – Miami Sands',
      date: '2026-11-24',
      time: '10:00',
      type: 'Viewing',
      agentId: 'agent-13',
      completed: false,
      createdAt: '2026-11-23T08:00:00.000Z',
    },
    {
      id: 'cal-tom-1',
      title: 'Tom Handover – Ironside',
      date: '2026-11-24',
      time: '14:00',
      type: 'Handover',
      agentId: 'agent-01',
      completed: false,
      createdAt: '2026-11-23T08:05:00.000Z',
    },
  ];

  seed.notifications = [
    {
      id: 'notif-admin-milestone-1',
      ruleId: 'rule-1',
      ruleTitle: 'R5M Volume Milestone',
      triggerType: 'AGENT_VOLUME_TARGET',
      periodId: '2026-Q4',
      agentId: 'agent-13',
      agentName: 'Sipho Rapopo',
      message: 'Confidential commission milestone achieved.',
      incentiveNote: 'Bonus',
      achievedAt: '2026-11-23T08:00:00.000Z',
      read: false,
    },
    {
      id: 'notif-mandate-exp-list-420-2026-11-20',
      ruleId: 'system-mandate-expiry',
      ruleTitle: 'Mandate Expired — Renewal Required',
      triggerType: 'MANDATE_EXPIRY',
      periodId: '2026-Q4',
      agentId: 'agent-13',
      agentName: 'Sipho Rapopo',
      listingId: 'list-420',
      message: 'Mandate expired for MSP-420.',
      incentiveNote: 'Action: Renew mandate',
      achievedAt: '2026-11-24T08:00:00+02:00',
      read: false,
    },
    {
      id: 'notif-mandate-exp-list-412-2026-11-20',
      ruleId: 'system-mandate-expiry',
      ruleTitle: 'Mandate Expired — Renewal Required',
      triggerType: 'MANDATE_EXPIRY',
      periodId: '2026-Q4',
      agentId: 'agent-01',
      agentName: 'Tom Melato',
      listingId: 'list-412',
      message: 'Mandate expired for MSP-412.',
      incentiveNote: 'Action: Renew mandate',
      achievedAt: '2026-11-24T08:00:00+02:00',
      read: false,
    },
  ];

  // Property Advisor (Sipho Rapopo): strictly restricted to own listings, calendar events, and own mandate expiry alerts
  const scopedAdvisor = scopeStoreForAgent(seed, 'agent-13', false);
  assert.equal(scopedAdvisor.agents.length, 1);
  assert.equal(scopedAdvisor.agents[0].id, 'agent-13');
  assert.equal(scopedAdvisor.agents[0].accessPassword, undefined);
  assert.ok(scopedAdvisor.listings.length > 0);
  assert.equal(
    scopedAdvisor.listings.every((l) => l.agentId === 'agent-13'),
    true,
  );
  assert.equal(scopedAdvisor.clientInquiries?.length, 1);
  assert.equal(scopedAdvisor.clientInquiries?.[0].id, 'inq-1');
  assert.equal(scopedAdvisor.activityLogs?.length, 0);
  assert.equal(scopedAdvisor.calendarEvents?.length, 1);
  assert.equal(scopedAdvisor.calendarEvents?.[0].id, 'cal-sipho-1');
  assert.equal(scopedAdvisor.milestoneRules.length, 0);
  assert.equal(scopedAdvisor.notifications.length, 1);
  assert.equal(scopedAdvisor.notifications[0].id, 'notif-mandate-exp-list-420-2026-11-20');
  assert.equal(
    scopedAdvisor.sales.every((s) => s.agentId === 'agent-13'),
    true,
  );

  // Full Access Leadership (Grace Melato & Samuel Mohlala & Principal & Admin): sees everything
  const scopedGrace = scopeStoreForAgent(seed, 'agent-02', true);
  assert.equal(scopedGrace.agents.length, seed.agents.length);
  assert.equal(scopedGrace.listings.length, 18);
  assert.equal(scopedGrace.clientInquiries?.length, 2);
  assert.equal(scopedGrace.activityLogs?.length, 2);
  assert.equal(scopedGrace.calendarEvents?.length, 2);
  assert.equal(scopedGrace.notifications.length, 3);
  assert.equal(scopedGrace.agents[1].accessPassword, 'MSP-GM02');
  assert.equal(scopedGrace.agents[1].portalRole, 'admin');
  assert.equal(scopedGrace.agents[2].portalRole, 'admin');
});
