import test from 'node:test';
import assert from 'node:assert/strict';
import {
  agentMetricsToPayrollCsv,
  buildAgentPayrollData,
  buildHistoryReport,
  buildPayrollFilename,
  buildScheduledWeeklySummaries,
  buildYearlyCalendarReport,
  calculateCommissionBreakdown,
  collectCalendarEventsForMonth,
  computeAgentMetrics,
  computePeriodSummary,
  computePropertyPerformance,
  evaluateMilestonesForSale,
  formatCurrency,
  getCalendarDaysBetween,
  getMonthCalendarCells,
  getNextReleaseDateAfter,
  getQuarterInfoForDate,
  getQuarterProgress,
  getSastDateParts,
  getSastDateString,
  isWeeklySummaryDue,
  salesToPayoutCsv,
  subtractSastDate,
  syncListingsMarketAge,
  syncPeriodsToCalendar,
  yearlyReportToCsv,
} from './metrics.ts';
import type { AgencyStore, Sale } from './types.ts';

function createFixtureStore(): AgencyStore {
  return {
    periods: [
      {
        id: '2026-Q4',
        label: 'Q4 2026',
        rangeLabel: 'Oct – Dec 2026',
        teamTargetVolume: 10000000,
        isCurrent: true,
      },
      {
        id: '2026-Q3',
        label: 'Q3 2026',
        rangeLabel: 'Jul – Sep 2026',
        teamTargetVolume: 8000000,
      },
    ],
    agents: [
      {
        id: 'a1',
        name: 'Tom Melato',
        role: 'Principal Broker',
        email: 'tom@mohoeshoestreet.co.za',
        phone: '+27 82 555 0101',
        commissionRatePct: 5,
        agencySplitPct: 30,
        periodTargetVolume: 5000000,
        active: true,
        joinedAt: '2024-01-15',
      },
      {
        id: 'a2',
        name: 'Grace Meato',
        role: 'Senior Advisor',
        email: 'grace@mohoeshoestreet.co.za',
        phone: '+27 82 555 0102',
        commissionRatePct: 5,
        agencySplitPct: 35,
        periodTargetVolume: 4000000,
        active: true,
        joinedAt: '2024-06-01',
      },
    ],
    listings: [
      {
        id: 'l1',
        referenceCode: 'MSP-101',
        title: '14 Mohoeshoe Street',
        address: '14 Mohoeshoe Street',
        suburb: 'Sandstone Precinct',
        propertyType: 'Residential',
        askingPrice: 4000000,
        status: 'Sold',
        agentId: 'a1',
        daysOnMarket: 16,
        inquiries: 25,
        viewings: 10,
        imageUrl: '/src/assets/images/prop_sandstone_villa_1795010217720.jpg',
        createdAt: '2026-10-01',
        periodId: '2026-Q4',
      },
      {
        id: 'l2',
        referenceCode: 'MSP-102',
        title: '42 Mohoeshoe Street',
        address: '42 Mohoeshoe Street',
        suburb: 'Heritage Quarter',
        propertyType: 'Townhouse',
        askingPrice: 3200000,
        status: 'Available',
        agentId: 'a2',
        daysOnMarket: 12,
        inquiries: 20,
        viewings: 8,
        imageUrl: '/src/assets/images/prop_courtyard_townhouse_1795010218431.jpg',
        createdAt: '2026-10-12',
        periodId: '2026-Q4',
      },
    ],
    sales: [
      {
        id: 's1',
        listingId: 'l1',
        listingTitle: '14 Mohoeshoe Street',
        agentId: 'a1',
        agentName: 'Tom Melato',
        salePrice: 3900000,
        commissionRatePct: 5,
        agencySplitPct: 30,
        grossCommission: 195000,
        agencyFee: 58500,
        agentPayout: 136500,
        saleDate: '2026-10-18',
        periodId: '2026-Q4',
        daysToSell: 16,
        payoutStatus: 'Pending',
      },
    ],
    milestoneRules: [
      {
        id: 'r1',
        title: '100% Quota Attainment',
        description: 'Agent reaches 100% of reporting period sales target.',
        triggerType: 'AGENT_VOLUME_TARGET',
        threshold: 100,
        incentiveNote: 'R 15,000 Bonus',
        enabled: true,
      },
      {
        id: 'r2',
        title: 'Fast Close Under 21 Days',
        description: 'Property closes in 21 days or fewer.',
        triggerType: 'FAST_CLOSE',
        threshold: 21,
        incentiveNote: 'R 4,500 Velocity Bonus',
        enabled: true,
      },
      {
        id: 'r3',
        title: 'Premier Deal (R 4.5M+)',
        description: 'Single sale closes at or above R 4,500,000.',
        triggerType: 'SINGLE_DEAL_THRESHOLD',
        threshold: 4500000,
        incentiveNote: 'Premier Bonus',
        enabled: true,
      },
    ],
    notifications: [],
    weeklySummaries: [
      {
        id: 'ws1',
        periodId: '2026-Q4',
        agentId: 'a1',
        agentName: 'Tom Melato',
        weekEnding: '2026-10-16',
        weekLabel: 'Week ending 16 Oct 2026',
        entries: [
          {
            listingId: 'l1',
            inquiries: 25,
            viewings: 10,
            daysOnMarket: 16,
          },
        ],
        publishedAt: '2026-10-16T17:00:00Z',
        source: 'manual',
      },
      {
        id: 'ws2',
        periodId: '2026-Q4',
        agentId: 'a2',
        agentName: 'Grace Meato',
        weekEnding: '2026-10-16',
        weekLabel: 'Week ending 16 Oct 2026',
        entries: [
          {
            listingId: 'l2',
            inquiries: 20,
            viewings: 8,
            daysOnMarket: 12,
          },
        ],
        publishedAt: '2026-10-16T17:00:00Z',
        source: 'manual',
      },
    ],
    weeklySummarySchedule: {
      enabled: true,
      dayOfWeek: 5,
      nextReleaseDate: '2026-11-20',
    },
  };
}

test('calculateCommissionBreakdown splits gross commission accurately', () => {
  const result = calculateCommissionBreakdown(4000000, 5, 30);
  assert.equal(result.grossCommission, 200000);
  assert.equal(result.agencyFee, 60000);
  assert.equal(result.agentPayout, 140000);
});

test('computePeriodSummary aggregates sales, payouts, and conversion correctly', () => {
  const store = createFixtureStore();
  const q4 = computePeriodSummary(store, '2026-Q4');
  assert.equal(q4.totalSalesVolume, 3900000);
  assert.equal(q4.closedDealsCount, 1);
  assert.equal(q4.pendingPayoutAmount, 136500);
  assert.equal(q4.paidPayoutAmount, 0);
  assert.equal(q4.activeListingsCount, 1);
  assert.equal(q4.avgConversionRatePct, 40);
  assert.equal(q4.targetAttainmentPct, 39);

  const q3 = computePeriodSummary(store, '2026-Q3');
  assert.equal(q3.totalSalesVolume, 0);
  assert.equal(q3.closedDealsCount, 0);
});

test('computeAgentMetrics ranks agents by sales volume and computes attainment', () => {
  const store = createFixtureStore();
  const metrics = computeAgentMetrics(store, '2026-Q4');
  assert.equal(metrics.length, 2);
  assert.equal(metrics[0].agent.id, 'a1');
  assert.equal(metrics[0].targetAttainmentPct, 78);
  assert.equal(metrics[1].salesVolume, 0);
});

test('computePropertyPerformance calculates viewing conversion and price variance', () => {
  const store = createFixtureStore();
  const perf = computePropertyPerformance(store, '2026-Q4');
  assert.equal(perf[0].listing.id, 'l1');
  assert.equal(perf[0].viewingConversionPct, 40);
  assert.equal(perf[0].priceVariancePct, -2.5);
});

test('evaluateMilestonesForSale triggers eligible rules once without duplicates', () => {
  const store = createFixtureStore();
  const newSale: Sale = {
    id: 's2',
    listingId: 'l2',
    listingTitle: '42 Mohoeshoe Street',
    agentId: 'a1',
    agentName: 'Tom Melato',
    salePrice: 4600000,
    commissionRatePct: 5,
    agencySplitPct: 30,
    grossCommission: 230000,
    agencyFee: 69000,
    agentPayout: 161000,
    saleDate: '2026-11-10',
    periodId: '2026-Q4',
    daysToSell: 12,
    payoutStatus: 'Pending',
  };
  store.sales.push(newSale);

  const triggered = evaluateMilestonesForSale(store, newSale);
  const ruleIds = triggered.map((t) => t.ruleId).sort();
  assert.deepEqual(ruleIds, ['r1', 'r2', 'r3']);

  store.notifications.push(...triggered);
  const secondRun = evaluateMilestonesForSale(store, newSale);
  assert.equal(secondRun.length, 0);
});

test('salesToPayoutCsv produces valid CSV headers and rows', () => {
  const store = createFixtureStore();
  const csv = salesToPayoutCsv(store.sales, 'Q4 2026');
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0], /Agent Payout \(ZAR\)/);
  assert.match(lines[1], /14 Mohoeshoe Street/);
  assert.match(lines[1], /136500\.00/);
});

test('computePropertyPerformance is empty until agent weekly summaries exist and aggregates across weeks', () => {
  const store = createFixtureStore();
  store.weeklySummaries = [];
  assert.deepEqual(computePropertyPerformance(store, '2026-Q4'), []);
  const emptySummary = computePeriodSummary(store, '2026-Q4');
  assert.equal(emptySummary.avgDaysOnMarket, 0);
  assert.equal(emptySummary.avgConversionRatePct, 0);

  store.weeklySummaries.push(
    {
      id: 'ws-w1',
      periodId: '2026-Q4',
      agentId: 'a1',
      agentName: 'Tom Melato',
      weekEnding: '2026-11-06',
      weekLabel: 'Week ending 6 Nov 2026',
      entries: [{ listingId: 'l1', inquiries: 10, viewings: 4, daysOnMarket: 7 }],
      publishedAt: '2026-11-06T17:00:00Z',
      source: 'manual',
    },
    {
      id: 'ws-w2',
      periodId: '2026-Q4',
      agentId: 'a1',
      agentName: 'Tom Melato',
      weekEnding: '2026-11-13',
      weekLabel: 'Week ending 13 Nov 2026',
      entries: [{ listingId: 'l1', inquiries: 15, viewings: 6, daysOnMarket: 14 }],
      publishedAt: '2026-11-13T17:00:00Z',
      source: 'scheduled',
    },
  );

  const perf = computePropertyPerformance(store, '2026-Q4');
  assert.equal(perf.length, 1);
  assert.equal(perf[0].inquiries, 25);
  assert.equal(perf[0].viewings, 10);
  assert.equal(perf[0].daysOnMarket, 14);
  assert.equal(perf[0].viewingConversionPct, 40);
  assert.equal(perf[0].summaryCount, 2);
});

test('scheduled weekly summary helpers detect due dates and generate unsummarized deltas', () => {
  const store = createFixtureStore();
  assert.equal(isWeeklySummaryDue(store.weeklySummarySchedule, '2026-11-18'), false);
  assert.equal(isWeeklySummaryDue(store.weeklySummarySchedule, '2026-11-20'), true);
  assert.equal(getNextReleaseDateAfter(5, '2026-11-20', true), '2026-11-27');

  store.listings[0].inquiries = 32;
  store.listings[0].viewings = 13;
  store.listings[0].daysOnMarket = 21;

  const generated = buildScheduledWeeklySummaries(store, '2026-11-20');
  assert.equal(generated.length, 2);
  const a1Summary = generated.find((s) => s.agentId === 'a1');
  assert.ok(a1Summary);
  assert.equal(a1Summary.entries[0].inquiries, 7);
  assert.equal(a1Summary.entries[0].viewings, 3);
  assert.equal(a1Summary.entries[0].daysOnMarket, 21);
});

test('RSA locale formatting and SAST date conversion produce expected ZAR and YYYY-MM-DD outputs', () => {
  const formatted = formatCurrency(4950000).replace(/\u00a0/g, ' ');
  assert.equal(formatted, 'R 4 950 000');

  // 2026-11-18T22:30:00Z is already 2026-11-19 00:30 in Africa/Johannesburg (SAST UTC+2)
  const lateUtcDate = new Date('2026-11-18T22:30:00Z');
  assert.equal(getSastDateString(lateUtcDate), '2026-11-19');

  const parts = getSastDateParts(lateUtcDate);
  assert.equal(parts.dateStr, '2026-11-19');
  assert.equal(parts.timeStr, '00:30:00');
  assert.equal(parts.periodId, '2026-Q4');
});

test('real-time calendar period sync rolls quarters dynamically and preserves targets', () => {
  const store = createFixtureStore();
  // Advance clock into Q1 2027 in SAST
  const q1Date = new Date('2027-01-05T10:00:00Z');
  const qInfo = getQuarterInfoForDate('2027-01-05');
  assert.equal(qInfo.id, '2027-Q1');
  assert.equal(qInfo.rangeLabel, 'Jan – Mar 2027');

  const synced = syncPeriodsToCalendar(store.periods, q1Date);
  assert.equal(synced.changed, true);
  assert.equal(synced.currentPeriodId, '2027-Q1');
  assert.equal(synced.periods[0].id, '2027-Q1');
  assert.equal(synced.periods[0].isCurrent, true);
  assert.equal(synced.periods.find((p) => p.id === '2026-Q4')?.isCurrent, false);

  const progress = getQuarterProgress('2026-Q4', '2026-11-19');
  assert.ok(progress);
  assert.equal(progress.totalDays, 92);
  assert.equal(progress.elapsedDays, 50);
  assert.equal(progress.remainingDays, 42);
});

test('real-time calendar market age sync updates active listings and keeps sold listings fixed', () => {
  const store = createFixtureStore();
  assert.equal(getCalendarDaysBetween('2026-10-12', '2026-11-19'), 38);

  const synced = syncListingsMarketAge(store.listings, '2026-11-19');
  assert.equal(synced.changed, true);
  // l1 is Sold so remains 16
  assert.equal(synced.listings[0].daysOnMarket, 16);
  // l2 is Available created 2026-10-12 -> 38 days
  assert.equal(synced.listings[1].daysOnMarket, 38);
});

test('month calendar grid and event collector plot listings, summaries, sales, and scheduled events', () => {
  const store = createFixtureStore();
  store.calendarEvents = [
    {
      id: 'cal-1',
      title: 'Buyer Viewing',
      date: '2026-11-19',
      time: '14:30',
      type: 'Viewing',
      listingId: 'l2',
      agentId: 'a2',
      createdAt: '2026-11-19T06:00:00Z',
    },
  ];
  const cells = getMonthCalendarCells(2026, 11, '2026-11-19');
  assert.equal(cells.length % 7, 0);
  assert.equal(cells.filter((c) => c.isToday).length, 1);

  const events = collectCalendarEventsForMonth(store, 2026, 11, '2026-11-19');
  assert.ok(events.get('2026-11-19')?.some((e) => e.kind === 'scheduled-event'));
  assert.ok(events.get('2026-11-20')?.some((e) => e.kind === 'weekly-summary-scheduled'));
});

test('1W, 1M, and 3M history reports aggregate every summary and activity in each window', () => {
  const store = createFixtureStore();
  // Add an older listing beyond 1 month so 1M vs 3M differentiation is verified
  store.listings.push({
    id: 'l-old',
    referenceCode: 'MSP-099',
    title: 'Older September Mandate',
    address: '9 Heritage Road',
    suburb: 'Heritage Row',
    propertyType: 'Residential',
    askingPrice: 2100000,
    status: 'Available',
    agentId: 'a1',
    daysOnMarket: 55,
    inquiries: 5,
    viewings: 2,
    imageUrl: '/src/assets/images/prop_sandstone_villa_1795010217720.jpg',
    createdAt: '2026-09-20',
    periodId: '2026-Q3',
  });
  store.calendarEvents = [
    {
      id: 'cal-recent',
      title: 'Valuation Visit',
      date: '2026-11-18',
      time: '11:00',
      type: 'Valuation',
      agentId: 'a1',
      createdAt: '2026-11-18T08:00:00Z',
    },
  ];

  assert.equal(subtractSastDate('2026-11-19', { days: 7 }), '2026-11-12');
  assert.equal(subtractSastDate('2026-11-19', { months: 1 }), '2026-10-19');
  assert.equal(subtractSastDate('2026-11-19', { months: 3 }), '2026-08-19');
  assert.equal(subtractSastDate('2026-03-31', { months: 1 }), '2026-02-28');

  const weekReport = buildHistoryReport(store, '1W', '2026-11-19');
  assert.equal(weekReport.startDate, '2026-11-12');
  assert.equal(weekReport.counts.calendarEvents, 1);
  assert.equal(weekReport.counts.sales, 0);
  assert.equal(weekReport.counts.weeklySummaries, 0);

  const monthReport = buildHistoryReport(store, '1M', '2026-11-19');
  assert.equal(monthReport.startDate, '2026-10-19');
  assert.equal(monthReport.counts.listings, 0); // l1 (Oct 1), l2 (Oct 12), l-old (Sep 20)
  assert.equal(monthReport.counts.calendarEvents, 1);

  const threeMonthReport = buildHistoryReport(store, '3M', '2026-11-19');
  assert.equal(threeMonthReport.startDate, '2026-08-19');
  assert.equal(threeMonthReport.counts.weeklySummaries, 2);
  assert.equal(threeMonthReport.counts.listings, 3);
  assert.equal(threeMonthReport.counts.sales, 1);
  assert.equal(threeMonthReport.totals.salesVolume, 3900000);
  assert.equal(threeMonthReport.totals.weeklyInquiries, 45);
  assert.equal(threeMonthReport.totals.weeklyViewings, 18);
  assert.equal(threeMonthReport.entries[0].date >= threeMonthReport.entries[1].date, true);
});

test('buildYearlyCalendarReport aggregates 12 months, quarterly rollups, year isolation, and CSV output', () => {
  const store = createFixtureStore();
  store.sales[0].paidAt = '2026-11-02';
  store.sales[0].payoutStatus = 'Paid';
  store.calendarEvents = [
    {
      id: 'cal-nov',
      title: 'Annual Review Viewing',
      date: '2026-11-19',
      time: '10:00',
      type: 'Viewing',
      completed: true,
      createdAt: '2026-11-19T06:00:00Z',
    },
  ];
  store.notifications.push({
    id: 'n-oct',
    ruleId: 'r2',
    ruleTitle: 'Fast Close',
    triggerType: 'FAST_CLOSE',
    periodId: '2026-Q4',
    agentId: 'a1',
    agentName: 'Tom Melato',
    message: 'Closed in 16 days',
    incentiveNote: 'Velocity Bonus',
    achievedAt: '2026-10-18T12:00:00Z',
    read: false,
  });

  const report2026 = buildYearlyCalendarReport(store, 2026);
  assert.equal(report2026.year, 2026);
  assert.equal(report2026.months.length, 12);
  assert.equal(report2026.quarters.length, 4);

  const oct = report2026.months[9];
  assert.equal(oct.monthName, 'October');
  assert.equal(oct.listingsCount, 2);
  assert.equal(oct.listedVolume, 7200000);
  assert.equal(oct.salesCount, 1);
  assert.equal(oct.salesVolume, 3900000);
  assert.equal(oct.agentPayouts, 136500);
  assert.equal(oct.weeklySummariesCount, 2);
  assert.equal(oct.weeklyInquiries, 45);
  assert.equal(oct.weeklyViewings, 18);
  assert.equal(oct.milestonesCount, 1);

  const nov = report2026.months[10];
  assert.equal(nov.monthName, 'November');
  assert.equal(nov.payoutsSettledCount, 1);
  assert.equal(nov.payoutsSettledAmount, 136500);
  assert.equal(nov.calendarEventsCount, 1);
  assert.equal(nov.completedEventsCount, 1);

  assert.equal(report2026.totals.listingsCount, 2);
  assert.equal(report2026.totals.salesCount, 1);
  assert.equal(report2026.totals.salesVolume, 3900000);
  assert.equal(report2026.totals.annualTargetVolume, 18000000);
  assert.equal(report2026.totals.activeMonthsCount, 2);
  assert.equal(report2026.busiestMonth?.monthName, 'October');

  const q4 = report2026.quarters[3];
  assert.equal(q4.label, 'Q4 2026');
  assert.equal(q4.targetVolume, 10000000);
  assert.equal(q4.targetAttainmentPct, 39);

  const report2025 = buildYearlyCalendarReport(store, 2025);
  assert.equal(report2025.totals.totalActivityCount, 0);
  assert.equal(report2025.busiestMonth, null);

  const csv = yearlyReportToCsv(report2026);
  const csvLines = csv.split('\n');
  assert.equal(csvLines.length, 14); // header + 12 months + Annual Total
  assert.match(csvLines[0], /Sales Volume \(ZAR\)/);
  assert.match(csvLines[13], /Annual Total/);
  assert.match(csvLines[13], /3900000\.00/);
});

test('agentMetricsToPayrollCsv exports agent metrics, commission splits, disbursement scopes, and totals row', () => {
  const store = createFixtureStore();
  // Add an approved sale for a1 and an inactive advisor to test filters
  store.agents[0].ffcNumber = 'FFC-2026-001';
  store.agents.push({
    id: 'a3',
    name: 'Inactive Advisor',
    role: 'Property Advisor',
    email: 'inactive@mohoeshoestreet.co.za',
    phone: '082 000 0000',
    commissionRatePct: 5,
    agencySplitPct: 30,
    periodTargetVolume: 1000000,
    active: false,
    joinedAt: '2024-01-01',
  });
  store.sales.push({
    id: 's-approved',
    listingId: 'l2',
    listingTitle: '42 Mohoeshoe Street',
    agentId: 'a1',
    agentName: 'Tom Melato',
    salePrice: 2000000,
    commissionRatePct: 5,
    agencySplitPct: 30,
    grossCommission: 100000,
    agencyFee: 30000,
    agentPayout: 70000,
    saleDate: '2026-11-12',
    periodId: '2026-Q4',
    daysToSell: 10,
    payoutStatus: 'Approved',
  });

  const metrics = computeAgentMetrics(store, '2026-Q4');

  // Full active roster
  const activePayroll = buildAgentPayrollData(metrics, 'Q4 2026', {
    activeOnly: true,
    payoutFocus: 'APPROVED',
  });
  assert.equal(activePayroll.rows.length, 2);
  assert.equal(activePayroll.rows[0].agentName, 'Tom Melato');
  assert.equal(activePayroll.rows[0].ffcNumber, 'FFC-2026-001');
  assert.equal(activePayroll.rows[0].agentSharePct, 70);
  assert.equal(activePayroll.rows[0].grossCommission, 295000);
  assert.equal(activePayroll.rows[0].agencyFee, 88500);
  assert.equal(activePayroll.rows[0].pendingPayout, 136500);
  assert.equal(activePayroll.rows[0].approvedPayout, 70000);
  assert.equal(activePayroll.rows[0].payrollDisbursementDue, 70000);
  assert.equal(activePayroll.totals.payrollDisbursementDue, 70000);

  // Commission-only filter + unpaid disbursement focus + totals row
  const csv = agentMetricsToPayrollCsv(metrics, 'Q4 2026', {
    activeOnly: true,
    withCommissionOnly: true,
    payoutFocus: 'UNPAID',
    includeTotalsRow: true,
  });
  const lines = csv.split('\n');
  assert.equal(lines.length, 3); // header + Tom Melato + TOTAL
  assert.match(lines[0], /PPRA FFC Number/);
  assert.match(lines[0], /Payroll Disbursement Due - Unpaid \(ZAR\)/);
  assert.match(lines[1], /Tom Melato/);
  assert.match(lines[1], /206500\.00/);
  assert.match(lines[2], /TOTAL/);

  // Without totals row
  const csvNoTotal = agentMetricsToPayrollCsv(metrics, 'Q4 2026', {
    withCommissionOnly: true,
    includeTotalsRow: false,
  });
  assert.equal(csvNoTotal.split('\n').length, 2);

  assert.equal(
    buildPayrollFilename('2026-Q4', 'APPROVED', '2026-11-19'),
    'mohoeshoe-agent-payroll-2026-q4-approved-2026-11-19.csv',
  );
  assert.equal(
    buildPayrollFilename('ALL', 'ALL', '2026-11-19'),
    'mohoeshoe-agent-payroll-all-2026-11-19.csv',
  );
});



