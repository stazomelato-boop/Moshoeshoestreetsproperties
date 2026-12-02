import type {
  AgencyStore,
  AgentPerformanceMetric,
  AgentWeeklySummary,
  CalendarEvent,
  CommissionBreakdown,
  Listing,
  MilestoneNotification,
  PeriodSummary,
  PropertyPerformanceMetric,
  ReportingPeriod,
  Sale,
  WeeklySummarySchedule,
} from './types.ts';

export const RSA_TIMEZONE = 'Africa/Johannesburg';

export interface SastDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  weekday: number; // 0 (Sun) - 6 (Sat)
  hour: string;
  minute: string;
  second: string;
  dateStr: string; // YYYY-MM-DD
  timeStr: string; // HH:mm:ss
  shortTimeStr: string; // HH:mm
  quarter: 1 | 2 | 3 | 4;
  periodId: string;
}

export function getSastDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: RSA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function getSastDateParts(date: Date = new Date()): SastDateParts {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: RSA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';

  const year = Number(getPart('year'));
  const month = Number(getPart('month'));
  const day = Number(getPart('day'));
  const rawHour = getPart('hour');
  const hour = rawHour === '24' ? '00' : rawHour;
  const minute = getPart('minute');
  const second = getPart('second');
  const dateStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const weekday = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  const quarter = (Math.floor((month - 1) / 3) + 1) as 1 | 2 | 3 | 4;
  const periodId = `${year}-Q${quarter}`;

  return {
    year,
    month,
    day,
    weekday,
    hour,
    minute,
    second,
    dateStr,
    timeStr: `${hour}:${minute}:${second}`,
    shortTimeStr: `${hour}:${minute}`,
    quarter,
    periodId,
  };
}

export function formatSastDateLabel(
  dateStr: string,
  includeWeekday = true,
): string {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-ZA', {
    ...(includeWeekday ? { weekday: 'short' } : {}),
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

const QUARTER_RANGES: Record<1 | 2 | 3 | 4, string> = {
  1: 'Jan – Mar',
  2: 'Apr – Jun',
  3: 'Jul – Sep',
  4: 'Oct – Dec',
};

export function getQuarterInfoForDate(dateStr: string): {
  id: string;
  label: string;
  rangeLabel: string;
  year: number;
  quarter: 1 | 2 | 3 | 4;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const year = match ? Number(match[1]) : getSastDateParts().year;
  const month = match ? Number(match[2]) : getSastDateParts().month;
  const quarter = (Math.floor((Math.max(1, Math.min(12, month)) - 1) / 3) + 1) as
    | 1
    | 2
    | 3
    | 4;
  return {
    id: `${year}-Q${quarter}`,
    label: `Q${quarter} ${year}`,
    rangeLabel: `${QUARTER_RANGES[quarter]} ${year}`,
    year,
    quarter,
  };
}

export function getQuarterDateRange(periodId: string): {
  startDate: string;
  endDate: string;
} | null {
  const match = /^(\d{4})-Q([1-4])$/.exec(periodId);
  if (!match) return null;
  const year = Number(match[1]);
  const quarter = Number(match[2]);
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = quarter * 3;
  const endDay = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
  return {
    startDate: `${year}-${String(startMonth).padStart(2, '0')}-01`,
    endDate: `${year}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
  };
}

export function getCalendarDaysBetween(
  startDateStr: string,
  endDateStr: string,
): number {
  const start = new Date(`${startDateStr}T00:00:00Z`).getTime();
  const end = new Date(`${endDateStr}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return 0;
  }
  return Math.floor((end - start) / 86_400_000);
}

export function getQuarterProgress(
  periodId: string,
  todayStr: string,
): {
  startDate: string;
  endDate: string;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  progressPct: number;
} | null {
  const range = getQuarterDateRange(periodId);
  if (!range) return null;
  const totalDays = getCalendarDaysBetween(range.startDate, range.endDate) + 1;
  let elapsedDays = 0;
  if (todayStr >= range.startDate && todayStr <= range.endDate) {
    elapsedDays = getCalendarDaysBetween(range.startDate, todayStr) + 1;
  } else if (todayStr > range.endDate) {
    elapsedDays = totalDays;
  }
  const remainingDays = Math.max(0, totalDays - elapsedDays);
  const progressPct =
    totalDays > 0 ? Math.round((elapsedDays / totalDays) * 1000) / 10 : 0;
  return {
    startDate: range.startDate,
    endDate: range.endDate,
    totalDays,
    elapsedDays,
    remainingDays,
    progressPct,
  };
}

export function syncPeriodsToCalendar(
  periods: ReportingPeriod[],
  date: Date = new Date(),
): { periods: ReportingPeriod[]; changed: boolean; currentPeriodId: string } {
  const todayStr = getSastDateString(date);
  const currentInfo = getQuarterInfoForDate(todayStr);
  let changed = false;
  const hasCurrent = periods.some((p) => p.id === currentInfo.id);

  let next = periods.map((p) => {
    const shouldBeCurrent = p.id === currentInfo.id;
    if (Boolean(p.isCurrent) !== shouldBeCurrent) {
      changed = true;
      return { ...p, isCurrent: shouldBeCurrent };
    }
    return p;
  });

  if (!hasCurrent) {
    const fallbackTarget = periods[0]?.teamTargetVolume ?? 18500000;
    next = [
      {
        id: currentInfo.id,
        label: currentInfo.label,
        rangeLabel: currentInfo.rangeLabel,
        teamTargetVolume: fallbackTarget,
        isCurrent: true,
      },
      ...next,
    ];
    changed = true;
  }

  return { periods: next, changed, currentPeriodId: currentInfo.id };
}

export function syncListingsMarketAge(
  listings: Listing[],
  todayStr: string,
): { listings: Listing[]; changed: boolean } {
  let changed = false;
  const next = listings.map((listing) => {
    if (
      listing.status === 'Sold' ||
      listing.status === 'Sold (Pending)' ||
      listing.status === 'Withdrawn' ||
      listing.status === 'Off-Market' ||
      listing.status === 'Mandate Cancelled' ||
      listing.status === 'Mandate Withdrawn'
    ) {
      return listing;
    }
    const elapsed = getCalendarDaysBetween(listing.createdAt, todayStr);
    const updatedDom = Math.max(listing.daysOnMarket, elapsed);
    if (updatedDom !== listing.daysOnMarket) {
      changed = true;
      return { ...listing, daysOnMarket: updatedDom };
    }
    return listing;
  });
  return { listings: next, changed };
}

export type AgencyCalendarEntryKind =
  | 'scheduled-event'
  | 'weekly-summary-scheduled'
  | 'weekly-summary-published'
  | 'listing-created'
  | 'sale-closed'
  | 'payout-settled'
  | 'milestone-achieved'
  | 'period-boundary';

export interface AgencyCalendarEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string;
  title: string;
  subtitle: string;
  kind: AgencyCalendarEntryKind;
  completed?: boolean;
  sourceEvent?: CalendarEvent;
}

export interface MonthCalendarCell {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  weekday: number;
}

export function getMonthCalendarCells(
  year: number,
  month: number, // 1-12
  todayStr: string,
): MonthCalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // Monday-first grid (0 = Mon ... 6 = Sun)
  const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const totalSlots = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells: MonthCalendarCell[] = [];
  for (let i = 0; i < totalSlots; i += 1) {
    const dayDate = new Date(Date.UTC(year, month - 1, 1 - startOffset + i));
    const dateStr = dayDate.toISOString().slice(0, 10);
    cells.push({
      dateStr,
      dayNumber: dayDate.getUTCDate(),
      inCurrentMonth: dayDate.getUTCMonth() === month - 1,
      isToday: dateStr === todayStr,
      weekday: dayDate.getUTCDay(),
    });
  }
  return cells;
}

export function collectCalendarEventsForMonth(
  store: AgencyStore,
  year: number,
  month: number,
  todayStr: string,
): Map<string, AgencyCalendarEntry[]> {
  const cells = getMonthCalendarCells(year, month, todayStr);
  const visibleDateSet = new Set(cells.map((c) => c.dateStr));
  const byDate = new Map<string, AgencyCalendarEntry[]>();
  const agentMap = new Map(store.agents.map((a) => [a.id, a.name]));
  const listingMap = new Map(store.listings.map((l) => [l.id, l]));

  const pushEntry = (entry: AgencyCalendarEntry) => {
    if (!visibleDateSet.has(entry.date)) return;
    const list = byDate.get(entry.date) ?? [];
    list.push(entry);
    byDate.set(entry.date, list);
  };

  for (const ev of store.calendarEvents ?? []) {
    const listingTitle = ev.listingId ? listingMap.get(ev.listingId)?.referenceCode : undefined;
    const agentName = ev.agentId ? agentMap.get(ev.agentId) : undefined;
    const metaParts = [ev.type, listingTitle, agentName].filter(Boolean);
    pushEntry({
      id: ev.id,
      date: ev.date,
      time: ev.time,
      title: ev.title,
      subtitle: ev.notes
        ? `${metaParts.join(' · ')} — ${ev.notes}`
        : metaParts.join(' · '),
      kind: 'scheduled-event',
      completed: Boolean(ev.completed),
      sourceEvent: ev,
    });
  }

  if (store.weeklySummarySchedule?.enabled) {
    const scheduledDay = store.weeklySummarySchedule.dayOfWeek;
    for (const cell of cells) {
      if (cell.weekday === scheduledDay && cell.dateStr >= todayStr) {
        const isNext = cell.dateStr === store.weeklySummarySchedule.nextReleaseDate;
        pushEntry({
          id: `ws-sched-${cell.dateStr}`,
          date: cell.dateStr,
          title: isNext ? 'Next Auto Weekly Summary' : 'Weekly Summary Release',
          subtitle: 'Automated property performance rollup (SAST)',
          kind: 'weekly-summary-scheduled',
        });
      }
    }
  }

  const publishedWeeks = new Map<string, number>();
  for (const ws of store.weeklySummaries ?? []) {
    publishedWeeks.set(ws.weekEnding, (publishedWeeks.get(ws.weekEnding) ?? 0) + 1);
  }
  for (const [weekEnding, count] of publishedWeeks.entries()) {
    pushEntry({
      id: `ws-pub-${weekEnding}`,
      date: weekEnding,
      title: `Weekly Summary Published (${count})`,
      subtitle: `${count} agent report${count === 1 ? '' : 's'} logged`,
      kind: 'weekly-summary-published',
    });
  }

  for (const listing of store.listings) {
    const agentName = agentMap.get(listing.agentId) ?? 'Unassigned';
    pushEntry({
      id: `list-${listing.id}`,
      date: listing.createdAt,
      title: `${listing.referenceCode} Listed`,
      subtitle: `${listing.title} · ${agentName}`,
      kind: 'listing-created',
    });
  }

  for (const sale of store.sales) {
    pushEntry({
      id: `sale-${sale.id}`,
      date: sale.saleDate,
      title: `Sale Closed: ${sale.listingTitle}`,
      subtitle: `${sale.agentName} · ${formatCurrency(sale.salePrice)}`,
      kind: 'sale-closed',
    });
    if (sale.paidAt) {
      pushEntry({
        id: `paid-${sale.id}`,
        date: sale.paidAt,
        title: `Payout Settled: ${sale.agentName}`,
        subtitle: `${formatCurrency(sale.agentPayout)} · ${sale.payoutRef ?? sale.listingTitle}`,
        kind: 'payout-settled',
      });
    }
  }

  for (const notif of store.notifications) {
    const notifDate = getSastDateString(new Date(notif.achievedAt));
    pushEntry({
      id: `notif-${notif.id}`,
      date: notifDate,
      title: `Milestone: ${notif.ruleTitle}`,
      subtitle: notif.message,
      kind: 'milestone-achieved',
    });
  }

  for (const period of store.periods) {
    const range = getQuarterDateRange(period.id);
    if (!range) continue;
    pushEntry({
      id: `period-start-${period.id}`,
      date: range.startDate,
      title: `${period.label} Starts`,
      subtitle: `Target ${formatCurrency(period.teamTargetVolume)}`,
      kind: 'period-boundary',
    });
    pushEntry({
      id: `period-end-${period.id}`,
      date: range.endDate,
      title: `${period.label} Ends`,
      subtitle: 'Quarter reporting close',
      kind: 'period-boundary',
    });
  }

  return byDate;
}

export interface YearlyMonthSummary {
  year: number;
  month: number; // 1-12
  monthKey: string; // YYYY-MM
  monthName: string;
  shortName: string;
  quarter: 1 | 2 | 3 | 4;
  listingsCount: number;
  listedVolume: number;
  salesCount: number;
  salesVolume: number;
  grossCommission: number;
  agencyFees: number;
  agentPayouts: number;
  payoutsSettledCount: number;
  payoutsSettledAmount: number;
  weeklySummariesCount: number;
  weeklyInquiries: number;
  weeklyViewings: number;
  calendarEventsCount: number;
  completedEventsCount: number;
  milestonesCount: number;
  totalActivityCount: number;
}

export interface YearlyQuarterSummary {
  quarter: 1 | 2 | 3 | 4;
  periodId: string;
  label: string;
  rangeLabel: string;
  listingsCount: number;
  listedVolume: number;
  salesCount: number;
  salesVolume: number;
  agentPayouts: number;
  weeklySummariesCount: number;
  calendarEventsCount: number;
  milestonesCount: number;
  targetVolume: number;
  targetAttainmentPct: number;
}

export interface YearlyCalendarReport {
  year: number;
  months: YearlyMonthSummary[];
  quarters: YearlyQuarterSummary[];
  totals: {
    listingsCount: number;
    listedVolume: number;
    salesCount: number;
    salesVolume: number;
    grossCommission: number;
    agencyFees: number;
    agentPayouts: number;
    payoutsSettledCount: number;
    payoutsSettledAmount: number;
    weeklySummariesCount: number;
    weeklyInquiries: number;
    weeklyViewings: number;
    calendarEventsCount: number;
    completedEventsCount: number;
    milestonesCount: number;
    totalActivityCount: number;
    annualTargetVolume: number;
    annualTargetAttainmentPct: number;
    activeMonthsCount: number;
  };
  busiestMonth: {
    month: number;
    monthName: string;
    totalActivityCount: number;
  } | null;
}

const YEARLY_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const YEARLY_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function extractYearMonth(dateStr: string | undefined): { year: number; month: number } | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-\d{2}/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || month < 1 || month > 12) return null;
  return { year, month };
}

export function buildYearlyCalendarReport(
  store: AgencyStore,
  year: number,
): YearlyCalendarReport {
  const months: YearlyMonthSummary[] = Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const quarter = (Math.floor(idx / 3) + 1) as 1 | 2 | 3 | 4;
    return {
      year,
      month,
      monthKey: `${year}-${String(month).padStart(2, '0')}`,
      monthName: YEARLY_MONTH_NAMES[idx],
      shortName: YEARLY_MONTH_SHORT[idx],
      quarter,
      listingsCount: 0,
      listedVolume: 0,
      salesCount: 0,
      salesVolume: 0,
      grossCommission: 0,
      agencyFees: 0,
      agentPayouts: 0,
      payoutsSettledCount: 0,
      payoutsSettledAmount: 0,
      weeklySummariesCount: 0,
      weeklyInquiries: 0,
      weeklyViewings: 0,
      calendarEventsCount: 0,
      completedEventsCount: 0,
      milestonesCount: 0,
      totalActivityCount: 0,
    };
  });

  for (const listing of store.listings) {
    const ym = extractYearMonth(listing.createdAt);
    if (!ym || ym.year !== year) continue;
    const bucket = months[ym.month - 1];
    bucket.listingsCount += 1;
    bucket.listedVolume = roundCurrency(bucket.listedVolume + listing.askingPrice);
  }

  for (const sale of store.sales) {
    const saleYm = extractYearMonth(sale.saleDate);
    if (saleYm && saleYm.year === year) {
      const bucket = months[saleYm.month - 1];
      bucket.salesCount += 1;
      bucket.salesVolume = roundCurrency(bucket.salesVolume + sale.salePrice);
      bucket.grossCommission = roundCurrency(bucket.grossCommission + sale.grossCommission);
      bucket.agencyFees = roundCurrency(bucket.agencyFees + sale.agencyFee);
      bucket.agentPayouts = roundCurrency(bucket.agentPayouts + sale.agentPayout);
    }

    const paidYm = extractYearMonth(sale.paidAt);
    if (paidYm && paidYm.year === year) {
      const bucket = months[paidYm.month - 1];
      bucket.payoutsSettledCount += 1;
      bucket.payoutsSettledAmount = roundCurrency(
        bucket.payoutsSettledAmount + sale.agentPayout,
      );
    }
  }

  for (const ws of store.weeklySummaries ?? []) {
    const ym = extractYearMonth(ws.weekEnding);
    if (!ym || ym.year !== year) continue;
    const bucket = months[ym.month - 1];
    bucket.weeklySummariesCount += 1;
    for (const entry of ws.entries) {
      bucket.weeklyInquiries += Math.max(0, entry.inquiries);
      bucket.weeklyViewings += Math.max(0, entry.viewings);
    }
  }

  for (const ev of store.calendarEvents ?? []) {
    const ym = extractYearMonth(ev.date);
    if (!ym || ym.year !== year) continue;
    const bucket = months[ym.month - 1];
    bucket.calendarEventsCount += 1;
    if (ev.completed) {
      bucket.completedEventsCount += 1;
    }
  }

  for (const notif of store.notifications) {
    const sastDate = getSastDateString(new Date(notif.achievedAt));
    const ym = extractYearMonth(sastDate);
    if (!ym || ym.year !== year) continue;
    months[ym.month - 1].milestonesCount += 1;
  }

  let busiestMonth: YearlyCalendarReport['busiestMonth'] = null;
  let activeMonthsCount = 0;

  for (const bucket of months) {
    bucket.totalActivityCount =
      bucket.listingsCount +
      bucket.salesCount +
      bucket.payoutsSettledCount +
      bucket.weeklySummariesCount +
      bucket.calendarEventsCount +
      bucket.milestonesCount;

    if (bucket.totalActivityCount > 0) {
      activeMonthsCount += 1;
      if (!busiestMonth || bucket.totalActivityCount > busiestMonth.totalActivityCount) {
        busiestMonth = {
          month: bucket.month,
          monthName: bucket.monthName,
          totalActivityCount: bucket.totalActivityCount,
        };
      }
    }
  }

  const periodTargetMap = new Map(
    store.periods.map((p) => [p.id, p.teamTargetVolume]),
  );

  const quarters: YearlyQuarterSummary[] = ([1, 2, 3, 4] as const).map((q) => {
    const periodId = `${year}-Q${q}`;
    const qMonths = months.filter((m) => m.quarter === q);
    const listingsCount = qMonths.reduce((acc, m) => acc + m.listingsCount, 0);
    const listedVolume = roundCurrency(
      qMonths.reduce((acc, m) => acc + m.listedVolume, 0),
    );
    const salesCount = qMonths.reduce((acc, m) => acc + m.salesCount, 0);
    const salesVolume = roundCurrency(
      qMonths.reduce((acc, m) => acc + m.salesVolume, 0),
    );
    const agentPayouts = roundCurrency(
      qMonths.reduce((acc, m) => acc + m.agentPayouts, 0),
    );
    const weeklySummariesCount = qMonths.reduce(
      (acc, m) => acc + m.weeklySummariesCount,
      0,
    );
    const calendarEventsCount = qMonths.reduce(
      (acc, m) => acc + m.calendarEventsCount,
      0,
    );
    const milestonesCount = qMonths.reduce((acc, m) => acc + m.milestonesCount, 0);
    const targetVolume = periodTargetMap.get(periodId) ?? 0;
    const targetAttainmentPct =
      targetVolume > 0
        ? Math.round((salesVolume / targetVolume) * 1000) / 10
        : 0;

    return {
      quarter: q,
      periodId,
      label: `Q${q} ${year}`,
      rangeLabel: `${QUARTER_RANGES[q]} ${year}`,
      listingsCount,
      listedVolume,
      salesCount,
      salesVolume,
      agentPayouts,
      weeklySummariesCount,
      calendarEventsCount,
      milestonesCount,
      targetVolume,
      targetAttainmentPct,
    };
  });

  const annualTargetVolume = roundCurrency(
    quarters.reduce((acc, q) => acc + q.targetVolume, 0),
  );
  const totalSalesVolume = roundCurrency(
    months.reduce((acc, m) => acc + m.salesVolume, 0),
  );

  return {
    year,
    months,
    quarters,
    totals: {
      listingsCount: months.reduce((acc, m) => acc + m.listingsCount, 0),
      listedVolume: roundCurrency(
        months.reduce((acc, m) => acc + m.listedVolume, 0),
      ),
      salesCount: months.reduce((acc, m) => acc + m.salesCount, 0),
      salesVolume: totalSalesVolume,
      grossCommission: roundCurrency(
        months.reduce((acc, m) => acc + m.grossCommission, 0),
      ),
      agencyFees: roundCurrency(
        months.reduce((acc, m) => acc + m.agencyFees, 0),
      ),
      agentPayouts: roundCurrency(
        months.reduce((acc, m) => acc + m.agentPayouts, 0),
      ),
      payoutsSettledCount: months.reduce((acc, m) => acc + m.payoutsSettledCount, 0),
      payoutsSettledAmount: roundCurrency(
        months.reduce((acc, m) => acc + m.payoutsSettledAmount, 0),
      ),
      weeklySummariesCount: months.reduce(
        (acc, m) => acc + m.weeklySummariesCount,
        0,
      ),
      weeklyInquiries: months.reduce((acc, m) => acc + m.weeklyInquiries, 0),
      weeklyViewings: months.reduce((acc, m) => acc + m.weeklyViewings, 0),
      calendarEventsCount: months.reduce((acc, m) => acc + m.calendarEventsCount, 0),
      completedEventsCount: months.reduce(
        (acc, m) => acc + m.completedEventsCount,
        0,
      ),
      milestonesCount: months.reduce((acc, m) => acc + m.milestonesCount, 0),
      totalActivityCount: months.reduce((acc, m) => acc + m.totalActivityCount, 0),
      annualTargetVolume,
      annualTargetAttainmentPct:
        annualTargetVolume > 0
          ? Math.round((totalSalesVolume / annualTargetVolume) * 1000) / 10
          : 0,
      activeMonthsCount,
    },
    busiestMonth,
  };
}

export function yearlyReportToCsv(report: YearlyCalendarReport): string {
  const header = [
    'Year',
    'Month',
    'Quarter',
    'Listings Added',
    'Listed Portfolio (ZAR)',
    'Closed Sales',
    'Sales Volume (ZAR)',
    'Gross Commission (ZAR)',
    'Agency Fees (ZAR)',
    'Agent Payouts (ZAR)',
    'Payouts Settled',
    'Weekly Summaries',
    'Weekly Inquiries',
    'Weekly Viewings',
    'Calendar Events',
    'Milestones',
    'Total Activity',
  ];

  const rows = report.months.map((m) =>
    [
      report.year,
      m.monthName,
      `Q${m.quarter}`,
      m.listingsCount,
      m.listedVolume.toFixed(2),
      m.salesCount,
      m.salesVolume.toFixed(2),
      m.grossCommission.toFixed(2),
      m.agencyFees.toFixed(2),
      m.agentPayouts.toFixed(2),
      m.payoutsSettledCount,
      m.weeklySummariesCount,
      m.weeklyInquiries,
      m.weeklyViewings,
      m.calendarEventsCount,
      m.milestonesCount,
      m.totalActivityCount,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  const totalRow = [
    report.year,
    'Annual Total',
    'FY',
    report.totals.listingsCount,
    report.totals.listedVolume.toFixed(2),
    report.totals.salesCount,
    report.totals.salesVolume.toFixed(2),
    report.totals.grossCommission.toFixed(2),
    report.totals.agencyFees.toFixed(2),
    report.totals.agentPayouts.toFixed(2),
    report.totals.payoutsSettledCount,
    report.totals.weeklySummariesCount,
    report.totals.weeklyInquiries,
    report.totals.weeklyViewings,
    report.totals.calendarEventsCount,
    report.totals.milestonesCount,
    report.totals.totalActivityCount,
  ]
    .map(escapeCsvCell)
    .join(',');

  return [header.map(escapeCsvCell).join(','), ...rows, totalRow].join('\n');
}

export type HistoryRangeKey = '1W' | '1M' | '3M';

export type HistoryCategory =
  | 'weekly-summary'
  | 'listing'
  | 'sale'
  | 'payout'
  | 'milestone'
  | 'calendar-event';

export interface HistoryEntry {
  id: string;
  date: string; // YYYY-MM-DD in SAST
  sortKey: string;
  category: HistoryCategory;
  title: string;
  summary: string;
  actor?: string;
  reference?: string;
  amountZar?: number;
  metrics?: {
    inquiries?: number;
    viewings?: number;
    daysOnMarket?: number;
  };
}

export interface PeriodHistoryReport {
  range: HistoryRangeKey;
  label: string;
  startDate: string;
  endDate: string;
  counts: {
    total: number;
    weeklySummaries: number;
    listings: number;
    sales: number;
    payouts: number;
    milestones: number;
    calendarEvents: number;
  };
  totals: {
    listedVolume: number;
    salesVolume: number;
    agentPayouts: number;
    weeklyInquiries: number;
    weeklyViewings: number;
  };
  weeklySummaries: AgentWeeklySummary[];
  entries: HistoryEntry[];
}

export function subtractSastDate(
  dateStr: string,
  spec: { days?: number; months?: number },
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (spec.months && spec.months > 0) {
    const targetMonthIndex = year * 12 + (month - 1) - spec.months;
    const targetYear = Math.floor(targetMonthIndex / 12);
    const targetMonth = (targetMonthIndex % 12) + 1;
    const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
    const clampedDay = Math.min(day, maxDay);
    return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
  }

  const base = new Date(Date.UTC(year, month - 1, day));
  base.setUTCDate(base.getUTCDate() - (spec.days ?? 0));
  return base.toISOString().slice(0, 10);
}

const HISTORY_RANGE_LABELS: Record<HistoryRangeKey, string> = {
  '1W': '1 Week History (Last 7 Days)',
  '1M': '1 Month History (Last 30 Days)',
  '3M': '3 Month History (Last 90 Days)',
};

export function buildHistoryReport(
  store: AgencyStore,
  range: HistoryRangeKey,
  todayStr: string,
): PeriodHistoryReport {
  const startDate =
    range === '1W'
      ? subtractSastDate(todayStr, { days: 7 })
      : range === '1M'
        ? subtractSastDate(todayStr, { months: 1 })
        : subtractSastDate(todayStr, { months: 3 });

  const inRange = (d: string | undefined): d is string =>
    Boolean(d && d >= startDate && d <= todayStr);

  const agentMap = new Map(store.agents.map((a) => [a.id, a.name]));
  const listingMap = new Map(store.listings.map((l) => [l.id, l]));
  const entries: HistoryEntry[] = [];

  const matchedSummaries: AgentWeeklySummary[] = [];
  let weeklyInquiries = 0;
  let weeklyViewings = 0;

  for (const ws of store.weeklySummaries ?? []) {
    if (!inRange(ws.weekEnding)) continue;
    matchedSummaries.push(ws);
    const inq = ws.entries.reduce((acc, e) => acc + Math.max(0, e.inquiries), 0);
    const view = ws.entries.reduce((acc, e) => acc + Math.max(0, e.viewings), 0);
    weeklyInquiries += inq;
    weeklyViewings += view;

    const propertyRefs = ws.entries
      .map((e) => listingMap.get(e.listingId)?.referenceCode)
      .filter(Boolean)
      .join(', ');

    entries.push({
      id: `hist-ws-${ws.id}`,
      date: ws.weekEnding,
      sortKey: `${ws.weekEnding}T${ws.publishedAt.slice(11, 19) || '17:00:00'}`,
      category: 'weekly-summary',
      title: `Weekly Summary · ${ws.agentName}`,
      summary: `${ws.weekLabel} (${ws.source === 'scheduled' ? 'Auto-released' : 'Published manually'}) · ${ws.entries.length} propert${ws.entries.length === 1 ? 'y' : 'ies'}${propertyRefs ? ` (${propertyRefs})` : ''}${ws.notes ? ` — ${ws.notes}` : ''}`,
      actor: ws.agentName,
      reference: ws.periodId,
      metrics: {
        inquiries: inq,
        viewings: view,
      },
    });
  }

  let listedCount = 0;
  let listedVolume = 0;
  for (const listing of store.listings) {
    if (!inRange(listing.createdAt)) continue;
    listedCount += 1;
    listedVolume = roundCurrency(listedVolume + listing.askingPrice);
    const agentName = agentMap.get(listing.agentId) ?? 'Unassigned';
    entries.push({
      id: `hist-list-${listing.id}`,
      date: listing.createdAt,
      sortKey: `${listing.createdAt}T12:00:00`,
      category: 'listing',
      title: `${listing.referenceCode} Listed · ${listing.title}`,
      summary: `${listing.propertyType} in ${listing.suburb}${listing.province ? `, ${listing.province}` : ''} · Status: ${listing.status}${listing.description ? ` · ${listing.description}` : ''}`,
      actor: agentName,
      reference: listing.referenceCode,
      amountZar: listing.askingPrice,
      metrics: {
        inquiries: listing.inquiries,
        viewings: listing.viewings,
        daysOnMarket: listing.daysOnMarket,
      },
    });
  }

  let salesCount = 0;
  let salesVolume = 0;
  let agentPayouts = 0;
  let payoutsCount = 0;

  for (const sale of store.sales) {
    if (inRange(sale.saleDate)) {
      salesCount += 1;
      salesVolume = roundCurrency(salesVolume + sale.salePrice);
      agentPayouts = roundCurrency(agentPayouts + sale.agentPayout);
      entries.push({
        id: `hist-sale-${sale.id}`,
        date: sale.saleDate,
        sortKey: `${sale.saleDate}T15:00:00`,
        category: 'sale',
        title: `Sale Closed · ${sale.listingTitle}`,
        summary: `Closed in ${sale.daysToSell} days · Gross comm. ${formatCurrency(sale.grossCommission)} (${sale.commissionRatePct}%) · Net agent payout ${formatCurrency(sale.agentPayout)} · Status: ${sale.payoutStatus}${sale.notes ? ` · ${sale.notes}` : ''}`,
        actor: sale.agentName,
        reference: sale.periodId,
        amountZar: sale.salePrice,
      });
    }

    if (inRange(sale.paidAt)) {
      payoutsCount += 1;
      entries.push({
        id: `hist-paid-${sale.id}`,
        date: sale.paidAt,
        sortKey: `${sale.paidAt}T16:00:00`,
        category: 'payout',
        title: `Commission Payout Settled · ${sale.agentName}`,
        summary: `EFT payout for ${sale.listingTitle}${sale.payoutRef ? ` · Ref ${sale.payoutRef}` : ''}`,
        actor: sale.agentName,
        reference: sale.payoutRef,
        amountZar: sale.agentPayout,
      });
    }
  }

  let milestonesCount = 0;
  for (const notif of store.notifications) {
    const notifDate = getSastDateString(new Date(notif.achievedAt));
    if (!inRange(notifDate)) continue;
    milestonesCount += 1;
    entries.push({
      id: `hist-notif-${notif.id}`,
      date: notifDate,
      sortKey: `${notifDate}T${notif.achievedAt.slice(11, 19) || '18:00:00'}`,
      category: 'milestone',
      title: `Milestone Achieved · ${notif.ruleTitle}`,
      summary: `${notif.message} (${notif.incentiveNote})`,
      actor: notif.agentName,
      reference: notif.periodId,
    });
  }

  let calendarEventsCount = 0;
  for (const ev of store.calendarEvents ?? []) {
    if (!inRange(ev.date)) continue;
    calendarEventsCount += 1;
    const listingRef = ev.listingId ? listingMap.get(ev.listingId)?.referenceCode : undefined;
    const agentName = ev.agentId ? agentMap.get(ev.agentId) : undefined;
    entries.push({
      id: `hist-cal-${ev.id}`,
      date: ev.date,
      sortKey: `${ev.date}T${ev.time}:00`,
      category: 'calendar-event',
      title: `${ev.type} · ${ev.title}`,
      summary: `${ev.time} SAST · ${ev.completed ? 'Completed' : 'Scheduled'}${listingRef ? ` · ${listingRef}` : ''}${ev.notes ? ` — ${ev.notes}` : ''}`,
      actor: agentName,
      reference: listingRef,
    });
  }

  entries.sort((a, b) => b.sortKey.localeCompare(a.sortKey));

  return {
    range,
    label: HISTORY_RANGE_LABELS[range],
    startDate,
    endDate: todayStr,
    counts: {
      total: entries.length,
      weeklySummaries: matchedSummaries.length,
      listings: listedCount,
      sales: salesCount,
      payouts: payoutsCount,
      milestones: milestonesCount,
      calendarEvents: calendarEventsCount,
    },
    totals: {
      listedVolume,
      salesVolume,
      agentPayouts,
      weeklyInquiries,
      weeklyViewings,
    },
    weeklySummaries: [...matchedSummaries].sort((a, b) =>
      b.weekEnding.localeCompare(a.weekEnding),
    ),
    entries,
  };
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `R ${Math.round(safe).toLocaleString('en-ZA')}`;
}

export function formatCurrencyExact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `R ${safe.toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateCommissionBreakdown(
  salePrice: number,
  commissionRatePct: number,
  agencySplitPct: number,
): CommissionBreakdown {
  if (salePrice <= 0 || commissionRatePct < 0) {
    return { grossCommission: 0, agencyFee: 0, agentPayout: 0 };
  }
  const clampedSplit = Math.min(100, Math.max(0, agencySplitPct));
  const grossCommission = roundCurrency(salePrice * (commissionRatePct / 100));
  const agencyFee = roundCurrency(grossCommission * (clampedSplit / 100));
  const agentPayout = roundCurrency(grossCommission - agencyFee);
  return {
    grossCommission,
    agencyFee,
    agentPayout,
  };
}

export function computePeriodSummary(store: AgencyStore, periodId: string): PeriodSummary {
  const isAll = periodId === 'ALL';
  const periodSales = isAll
    ? store.sales
    : store.sales.filter((sale) => sale.periodId === periodId);

  const periodListings = isAll
    ? store.listings
    : store.listings.filter((listing) => listing.periodId === periodId);

  const totalSalesVolume = roundCurrency(
    periodSales.reduce((acc, s) => acc + s.salePrice, 0),
  );
  const grossCommissions = roundCurrency(
    periodSales.reduce((acc, s) => acc + s.grossCommission, 0),
  );
  const totalAgencyFees = roundCurrency(
    periodSales.reduce((acc, s) => acc + s.agencyFee, 0),
  );
  const totalAgentPayouts = roundCurrency(
    periodSales.reduce((acc, s) => acc + s.agentPayout, 0),
  );

  const pendingPayoutAmount = roundCurrency(
    periodSales
      .filter((s) => s.payoutStatus === 'Pending')
      .reduce((acc, s) => acc + s.agentPayout, 0),
  );
  const approvedPayoutAmount = roundCurrency(
    periodSales
      .filter((s) => s.payoutStatus === 'Approved')
      .reduce((acc, s) => acc + s.agentPayout, 0),
  );
  const paidPayoutAmount = roundCurrency(
    periodSales
      .filter((s) => s.payoutStatus === 'Paid')
      .reduce((acc, s) => acc + s.agentPayout, 0),
  );

  const activeListings = store.listings.filter(
    (l) => l.status === 'Available' || l.status === 'Under Offer',
  );
  const summarizedPerf = computePropertyPerformance(store, periodId);

  const avgDaysOnMarket =
    summarizedPerf.length > 0
      ? Math.round(
          summarizedPerf.reduce((acc, p) => acc + p.daysOnMarket, 0) /
            summarizedPerf.length,
        )
      : 0;

  const totalInquiries = summarizedPerf.reduce((acc, p) => acc + p.inquiries, 0);
  const totalViewings = summarizedPerf.reduce((acc, p) => acc + p.viewings, 0);
  const avgConversionRatePct =
    totalInquiries > 0
      ? Math.round((totalViewings / totalInquiries) * 1000) / 10
      : 0;

  const targetVolume = isAll
    ? store.periods.reduce((acc, p) => acc + p.teamTargetVolume, 0)
    : store.periods.find((p) => p.id === periodId)?.teamTargetVolume ?? 0;

  const targetAttainmentPct =
    targetVolume > 0
      ? Math.round((totalSalesVolume / targetVolume) * 1000) / 10
      : 0;

  return {
    periodId,
    totalSalesVolume,
    closedDealsCount: periodSales.length,
    grossCommissions,
    totalAgencyFees,
    totalAgentPayouts,
    pendingPayoutAmount,
    approvedPayoutAmount,
    paidPayoutAmount,
    activeListingsCount: activeListings.length,
    totalListingsCount: periodListings.length,
    avgDaysOnMarket,
    avgConversionRatePct,
    targetVolume,
    targetAttainmentPct,
  };
}

export function computeAgentMetrics(
  store: AgencyStore,
  periodId: string,
): AgentPerformanceMetric[] {
  const isAll = periodId === 'ALL';
  const periodCount = Math.max(1, store.periods.length);

  return store.agents
    .map((agent) => {
      const agentSales = store.sales.filter(
        (s) => s.agentId === agent.id && (isAll || s.periodId === periodId),
      );
      const agentListings = store.listings.filter(
        (l) => l.agentId === agent.id && (isAll || l.periodId === periodId),
      );
      const activeListings = store.listings.filter(
        (l) =>
          l.agentId === agent.id &&
          (l.status === 'Available' || l.status === 'Under Offer'),
      ).length;

      const salesVolume = roundCurrency(
        agentSales.reduce((acc, s) => acc + s.salePrice, 0),
      );
      const grossCommission = roundCurrency(
        agentSales.reduce((acc, s) => acc + s.grossCommission, 0),
      );
      const agentPayout = roundCurrency(
        agentSales.reduce((acc, s) => acc + s.agentPayout, 0),
      );
      const pendingPayout = roundCurrency(
        agentSales
          .filter((s) => s.payoutStatus === 'Pending')
          .reduce((acc, s) => acc + s.agentPayout, 0),
      );
      const approvedPayout = roundCurrency(
        agentSales
          .filter((s) => s.payoutStatus === 'Approved')
          .reduce((acc, s) => acc + s.agentPayout, 0),
      );
      const paidPayout = roundCurrency(
        agentSales
          .filter((s) => s.payoutStatus === 'Paid')
          .reduce((acc, s) => acc + s.agentPayout, 0),
      );

      const targetVolume = isAll
        ? agent.periodTargetVolume * periodCount
        : agent.periodTargetVolume;

      const targetAttainmentPct =
        targetVolume > 0
          ? Math.round((salesVolume / targetVolume) * 1000) / 10
          : 0;

      const avgDaysToSell =
        agentSales.length > 0
          ? Math.round(
              agentSales.reduce((acc, s) => acc + s.daysToSell, 0) /
                agentSales.length,
            )
          : 0;

      return {
        agent,
        closedDeals: agentSales.length,
        salesVolume,
        grossCommission,
        agentPayout,
        pendingPayout,
        approvedPayout,
        paidPayout,
        activeListings,
        totalInquiries: agentListings.reduce((acc, l) => acc + l.inquiries, 0),
        totalViewings: agentListings.reduce((acc, l) => acc + l.viewings, 0),
        targetVolume,
        targetAttainmentPct,
        avgDaysToSell,
      };
    })
    .sort((a, b) => b.salesVolume - a.salesVolume);
}

export function formatWeekLabel(weekEnding: string): string {
  const parsed = new Date(`${weekEnding}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return `Week ending ${weekEnding}`;
  }
  const formatted = parsed.toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `Week ending ${formatted}`;
}

export function getNextReleaseDateAfter(
  dayOfWeek: number,
  fromDateStr: string,
  strictlyAfter = true,
): string {
  const safeDay = ((Math.round(dayOfWeek) % 7) + 7) % 7;
  const base = new Date(`${fromDateStr}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) {
    return fromDateStr;
  }
  const currentDay = base.getUTCDay();
  let diff = (safeDay - currentDay + 7) % 7;
  if (diff === 0 && strictlyAfter) {
    diff = 7;
  }
  base.setUTCDate(base.getUTCDate() + diff);
  return base.toISOString().slice(0, 10);
}

export function isWeeklySummaryDue(
  schedule: WeeklySummarySchedule | undefined,
  todayStr: string,
): boolean {
  if (!schedule || !schedule.enabled || !schedule.nextReleaseDate) {
    return false;
  }
  return todayStr >= schedule.nextReleaseDate;
}

export function buildScheduledWeeklySummaries(
  store: AgencyStore,
  weekEnding: string,
): AgentWeeklySummary[] {
  const currentPeriodId =
    store.periods.find((p) => p.isCurrent)?.id ?? store.periods[0]?.id ?? '2026-Q4';
  const weekLabel = formatWeekLabel(weekEnding);
  const nowIso = new Date().toISOString();

  const priorTotals = new Map<string, { inquiries: number; viewings: number }>();
  for (const ws of store.weeklySummaries ?? []) {
    if (ws.periodId !== currentPeriodId) continue;
    for (const entry of ws.entries) {
      const prev = priorTotals.get(entry.listingId) ?? { inquiries: 0, viewings: 0 };
      priorTotals.set(entry.listingId, {
        inquiries: prev.inquiries + Math.max(0, entry.inquiries),
        viewings: prev.viewings + Math.max(0, entry.viewings),
      });
    }
  }

  const summaries: AgentWeeklySummary[] = [];

  for (const agent of store.agents) {
    if (!agent.active) continue;
    const agentListings = store.listings.filter(
      (l) =>
        l.agentId === agent.id &&
        (l.periodId === currentPeriodId ||
          (l.status !== 'Withdrawn' &&
            l.status !== 'Off-Market' &&
            l.status !== 'Mandate Cancelled' &&
            l.status !== 'Mandate Withdrawn')),
    );
    if (agentListings.length === 0) continue;

    const alreadyPublished = (store.weeklySummaries ?? []).some(
      (ws) =>
        ws.agentId === agent.id &&
        ws.weekEnding === weekEnding &&
        ws.periodId === currentPeriodId,
    );
    if (alreadyPublished) continue;

    summaries.push({
      id: `ws-${Date.now()}-${agent.id}-${Math.random().toString(36).slice(2, 6)}`,
      periodId: currentPeriodId,
      agentId: agent.id,
      agentName: agent.name,
      weekEnding,
      weekLabel,
      entries: agentListings.map((listing) => {
        const prior = priorTotals.get(listing.id) ?? { inquiries: 0, viewings: 0 };
        return {
          listingId: listing.id,
          inquiries: Math.max(0, listing.inquiries - prior.inquiries),
          viewings: Math.max(0, listing.viewings - prior.viewings),
          daysOnMarket: listing.daysOnMarket,
        };
      }),
      notes: 'Automated weekly agent summary release',
      publishedAt: nowIso,
      source: 'scheduled',
    });
  }

  return summaries;
}

export function computePropertyPerformance(
  store: AgencyStore,
  periodId: string,
): PropertyPerformanceMetric[] {
  const isAll = periodId === 'ALL';
  const weeklySummaries = (store.weeklySummaries ?? []).filter(
    (ws) => isAll || ws.periodId === periodId,
  );

  if (weeklySummaries.length === 0) {
    return [];
  }

  const agentMap = new Map(store.agents.map((a) => [a.id, a.name]));
  const listingMap = new Map(store.listings.map((l) => [l.id, l]));
  const saleByListing = new Map(store.sales.map((s) => [s.listingId, s]));

  const aggregated = new Map<
    string,
    {
      inquiries: number;
      viewings: number;
      daysOnMarket: number;
      lastWeekEnding: string;
      lastWeekLabel: string;
      summaryCount: number;
    }
  >();

  for (const summary of weeklySummaries) {
    for (const entry of summary.entries) {
      if (!listingMap.has(entry.listingId)) continue;
      const existing = aggregated.get(entry.listingId);
      if (!existing) {
        aggregated.set(entry.listingId, {
          inquiries: Math.max(0, entry.inquiries),
          viewings: Math.max(0, entry.viewings),
          daysOnMarket: Math.max(0, entry.daysOnMarket),
          lastWeekEnding: summary.weekEnding,
          lastWeekLabel: summary.weekLabel,
          summaryCount: 1,
        });
      } else {
        existing.inquiries += Math.max(0, entry.inquiries);
        existing.viewings += Math.max(0, entry.viewings);
        existing.summaryCount += 1;
        if (summary.weekEnding >= existing.lastWeekEnding) {
          existing.lastWeekEnding = summary.weekEnding;
          existing.lastWeekLabel = summary.weekLabel;
          existing.daysOnMarket = Math.max(existing.daysOnMarket, entry.daysOnMarket);
        }
      }
    }
  }

  const results: PropertyPerformanceMetric[] = [];

  for (const [listingId, agg] of aggregated.entries()) {
    const listing = listingMap.get(listingId);
    if (!listing) continue;
    const sale = saleByListing.get(listing.id);
    const viewingConversionPct =
      agg.inquiries > 0
        ? Math.round((agg.viewings / agg.inquiries) * 1000) / 10
        : 0;
    const salePrice = sale ? sale.salePrice : null;
    const priceVariancePct =
      sale && listing.askingPrice > 0
        ? Math.round(
            ((sale.salePrice - listing.askingPrice) / listing.askingPrice) *
              1000,
          ) / 10
        : null;

    results.push({
      listing,
      agentName: agentMap.get(listing.agentId) ?? 'Unassigned',
      inquiries: agg.inquiries,
      viewings: agg.viewings,
      daysOnMarket: agg.daysOnMarket,
      viewingConversionPct,
      salePrice,
      priceVariancePct,
      lastSummaryWeek: agg.lastWeekLabel,
      summaryCount: agg.summaryCount,
    });
  }

  return results.sort((a, b) => b.inquiries - a.inquiries);
}

export function evaluateMilestonesForSale(
  store: AgencyStore,
  newSale: Sale,
): MilestoneNotification[] {
  const triggered: MilestoneNotification[] = [];
  const nowIso = new Date().toISOString();
  const periodLabel =
    store.periods.find((p) => p.id === newSale.periodId)?.label ??
    newSale.periodId;

  const agent = store.agents.find((a) => a.id === newSale.agentId);
  const agentPeriodSales = store.sales.filter(
    (s) => s.agentId === newSale.agentId && s.periodId === newSale.periodId,
  );
  const agentPeriodVolume = agentPeriodSales.reduce(
    (acc, s) => acc + s.salePrice,
    0,
  );
  const teamPeriodVolume = store.sales
    .filter((s) => s.periodId === newSale.periodId)
    .reduce((acc, s) => acc + s.salePrice, 0);
  const periodTarget =
    store.periods.find((p) => p.id === newSale.periodId)?.teamTargetVolume ?? 0;

  const hasNotification = (
    ruleId: string,
    scope: { agentId?: string; saleId?: string },
  ): boolean => {
    return store.notifications.some((n) => {
      if (n.ruleId !== ruleId || n.periodId !== newSale.periodId) {
        return false;
      }
      if (scope.saleId) {
        return n.saleId === scope.saleId;
      }
      if (scope.agentId) {
        return n.agentId === scope.agentId;
      }
      return true;
    });
  };

  for (const rule of store.milestoneRules) {
    if (!rule.enabled) continue;

    if (rule.triggerType === 'AGENT_VOLUME_TARGET' && agent) {
      const attainmentPct =
        agent.periodTargetVolume > 0
          ? (agentPeriodVolume / agent.periodTargetVolume) * 100
          : 0;
      if (
        attainmentPct >= rule.threshold &&
        !hasNotification(rule.id, { agentId: agent.id })
      ) {
        triggered.push({
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ruleId: rule.id,
          ruleTitle: rule.title,
          triggerType: rule.triggerType,
          periodId: newSale.periodId,
          agentId: agent.id,
          agentName: agent.name,
          saleId: newSale.id,
          listingId: newSale.listingId,
          message: `${agent.name} reached ${Math.round(attainmentPct)}% of their ${periodLabel} revenue quota (${formatCurrency(agentPeriodVolume)} closed).`,
          incentiveNote: rule.incentiveNote,
          achievedAt: nowIso,
          read: false,
        });
      }
    } else if (rule.triggerType === 'AGENT_SALES_COUNT' && agent) {
      if (
        agentPeriodSales.length >= rule.threshold &&
        !hasNotification(rule.id, { agentId: agent.id })
      ) {
        triggered.push({
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ruleId: rule.id,
          ruleTitle: rule.title,
          triggerType: rule.triggerType,
          periodId: newSale.periodId,
          agentId: agent.id,
          agentName: agent.name,
          saleId: newSale.id,
          listingId: newSale.listingId,
          message: `${agent.name} closed ${agentPeriodSales.length} transactions in ${periodLabel}.`,
          incentiveNote: rule.incentiveNote,
          achievedAt: nowIso,
          read: false,
        });
      }
    } else if (rule.triggerType === 'FAST_CLOSE') {
      if (
        newSale.daysToSell > 0 &&
        newSale.daysToSell <= rule.threshold &&
        !hasNotification(rule.id, { saleId: newSale.id })
      ) {
        triggered.push({
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ruleId: rule.id,
          ruleTitle: rule.title,
          triggerType: rule.triggerType,
          periodId: newSale.periodId,
          agentId: newSale.agentId,
          agentName: newSale.agentName,
          saleId: newSale.id,
          listingId: newSale.listingId,
          message: `${newSale.listingTitle} closed by ${newSale.agentName} in ${newSale.daysToSell} days (under ${rule.threshold}-day benchmark).`,
          incentiveNote: rule.incentiveNote,
          achievedAt: nowIso,
          read: false,
        });
      }
    } else if (rule.triggerType === 'SINGLE_DEAL_THRESHOLD') {
      if (
        newSale.salePrice >= rule.threshold &&
        !hasNotification(rule.id, { saleId: newSale.id })
      ) {
        triggered.push({
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ruleId: rule.id,
          ruleTitle: rule.title,
          triggerType: rule.triggerType,
          periodId: newSale.periodId,
          agentId: newSale.agentId,
          agentName: newSale.agentName,
          saleId: newSale.id,
          listingId: newSale.listingId,
          message: `${newSale.agentName} closed a premier transaction on ${newSale.listingTitle} at ${formatCurrency(newSale.salePrice)}.`,
          incentiveNote: rule.incentiveNote,
          achievedAt: nowIso,
          read: false,
        });
      }
    } else if (rule.triggerType === 'TEAM_PERIOD_TARGET' && periodTarget > 0) {
      const teamAttainment = (teamPeriodVolume / periodTarget) * 100;
      if (
        teamAttainment >= rule.threshold &&
        !hasNotification(rule.id, {})
      ) {
        triggered.push({
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ruleId: rule.id,
          ruleTitle: rule.title,
          triggerType: rule.triggerType,
          periodId: newSale.periodId,
          saleId: newSale.id,
          message: `Mohoeshoe Street Properties reached ${Math.round(teamAttainment)}% of the ${periodLabel} team sales target (${formatCurrency(teamPeriodVolume)}).`,
          incentiveNote: rule.incentiveNote,
          achievedAt: nowIso,
          read: false,
        });
      }
    }
  }

  return triggered;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function salesToPayoutCsv(sales: Sale[], periodLabel: string): string {
  const header = [
    'Period',
    'Sale ID',
    'Sale Date',
    'Property',
    'Agent',
    'Sale Price (ZAR)',
    'Commission Rate (%)',
    'Gross Commission (ZAR)',
    'Agency Split (%)',
    'Agency Fee (ZAR)',
    'Agent Payout (ZAR)',
    'Payout Status',
    'Payout Reference',
  ];

  const rows = sales.map((s) =>
    [
      periodLabel,
      s.id,
      s.saleDate,
      s.listingTitle,
      s.agentName,
      s.salePrice.toFixed(2),
      s.commissionRatePct.toFixed(2),
      s.grossCommission.toFixed(2),
      s.agencySplitPct.toFixed(2),
      s.agencyFee.toFixed(2),
      s.agentPayout.toFixed(2),
      s.payoutStatus,
      s.payoutRef ?? '',
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [header.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export type PayrollPayoutFocus = 'ALL' | 'UNPAID' | 'APPROVED' | 'PAID';

export interface PayrollExportOptions {
  activeOnly?: boolean;
  withCommissionOnly?: boolean;
  payoutFocus?: PayrollPayoutFocus;
  includeTotalsRow?: boolean;
}

export interface AgentPayrollRow {
  periodLabel: string;
  agentId: string;
  agentName: string;
  role: string;
  status: 'Active' | 'Inactive';
  phone: string;
  email: string;
  ffcNumber: string;
  commissionRatePct: number;
  agentSharePct: number;
  agencySplitPct: number;
  activeListings: number;
  closedDeals: number;
  avgDaysToSell: number;
  totalInquiries: number;
  totalViewings: number;
  salesVolume: number;
  periodTargetVolume: number;
  targetAttainmentPct: number;
  grossCommission: number;
  agencyFee: number;
  totalAgentPayout: number;
  pendingPayout: number;
  approvedPayout: number;
  paidPayout: number;
  payrollDisbursementDue: number;
}

export interface AgentPayrollTotals {
  agentCount: number;
  activeListings: number;
  closedDeals: number;
  totalInquiries: number;
  totalViewings: number;
  salesVolume: number;
  periodTargetVolume: number;
  grossCommission: number;
  agencyFee: number;
  totalAgentPayout: number;
  pendingPayout: number;
  approvedPayout: number;
  paidPayout: number;
  payrollDisbursementDue: number;
}

export function buildAgentPayrollData(
  agentMetrics: AgentPerformanceMetric[],
  periodLabel: string,
  options: PayrollExportOptions = {},
): { rows: AgentPayrollRow[]; totals: AgentPayrollTotals } {
  const {
    activeOnly = false,
    withCommissionOnly = false,
    payoutFocus = 'ALL',
  } = options;

  const rows: AgentPayrollRow[] = [];

  for (const metric of agentMetrics) {
    if (activeOnly && !metric.agent.active) continue;

    const agencyFee = roundCurrency(
      Math.max(0, metric.grossCommission - metric.agentPayout),
    );
    const agentSharePct =
      metric.agent.commissionRatePct > 0 || metric.agent.agencySplitPct > 0
        ? Math.max(0, roundCurrency(100 - metric.agent.agencySplitPct))
        : 0;

    const payrollDisbursementDue =
      payoutFocus === 'UNPAID'
        ? roundCurrency(metric.pendingPayout + metric.approvedPayout)
        : payoutFocus === 'APPROVED'
          ? roundCurrency(metric.approvedPayout)
          : payoutFocus === 'PAID'
            ? roundCurrency(metric.paidPayout)
            : roundCurrency(metric.agentPayout);

    if (
      withCommissionOnly &&
      metric.closedDeals === 0 &&
      metric.agentPayout <= 0 &&
      payrollDisbursementDue <= 0
    ) {
      continue;
    }

    rows.push({
      periodLabel,
      agentId: metric.agent.id,
      agentName: metric.agent.name,
      role: metric.agent.role,
      status: metric.agent.active ? 'Active' : 'Inactive',
      phone: metric.agent.phone || '',
      email: metric.agent.email || '',
      ffcNumber: metric.agent.ffcNumber ?? '',
      commissionRatePct: metric.agent.commissionRatePct,
      agentSharePct,
      agencySplitPct: metric.agent.agencySplitPct,
      activeListings: metric.activeListings,
      closedDeals: metric.closedDeals,
      avgDaysToSell: metric.avgDaysToSell,
      totalInquiries: metric.totalInquiries,
      totalViewings: metric.totalViewings,
      salesVolume: roundCurrency(metric.salesVolume),
      periodTargetVolume: roundCurrency(metric.targetVolume),
      targetAttainmentPct: metric.targetAttainmentPct,
      grossCommission: roundCurrency(metric.grossCommission),
      agencyFee,
      totalAgentPayout: roundCurrency(metric.agentPayout),
      pendingPayout: roundCurrency(metric.pendingPayout),
      approvedPayout: roundCurrency(metric.approvedPayout),
      paidPayout: roundCurrency(metric.paidPayout),
      payrollDisbursementDue,
    });
  }

  const totals: AgentPayrollTotals = {
    agentCount: rows.length,
    activeListings: rows.reduce((acc, r) => acc + r.activeListings, 0),
    closedDeals: rows.reduce((acc, r) => acc + r.closedDeals, 0),
    totalInquiries: rows.reduce((acc, r) => acc + r.totalInquiries, 0),
    totalViewings: rows.reduce((acc, r) => acc + r.totalViewings, 0),
    salesVolume: roundCurrency(rows.reduce((acc, r) => acc + r.salesVolume, 0)),
    periodTargetVolume: roundCurrency(
      rows.reduce((acc, r) => acc + r.periodTargetVolume, 0),
    ),
    grossCommission: roundCurrency(
      rows.reduce((acc, r) => acc + r.grossCommission, 0),
    ),
    agencyFee: roundCurrency(rows.reduce((acc, r) => acc + r.agencyFee, 0)),
    totalAgentPayout: roundCurrency(
      rows.reduce((acc, r) => acc + r.totalAgentPayout, 0),
    ),
    pendingPayout: roundCurrency(
      rows.reduce((acc, r) => acc + r.pendingPayout, 0),
    ),
    approvedPayout: roundCurrency(
      rows.reduce((acc, r) => acc + r.approvedPayout, 0),
    ),
    paidPayout: roundCurrency(rows.reduce((acc, r) => acc + r.paidPayout, 0)),
    payrollDisbursementDue: roundCurrency(
      rows.reduce((acc, r) => acc + r.payrollDisbursementDue, 0),
    ),
  };

  return { rows, totals };
}

export function agentMetricsToPayrollCsv(
  agentMetrics: AgentPerformanceMetric[],
  periodLabel: string,
  options: PayrollExportOptions = {},
): string {
  const { includeTotalsRow = true, payoutFocus = 'ALL' } = options;
  const { rows, totals } = buildAgentPayrollData(
    agentMetrics,
    periodLabel,
    options,
  );

  const disbursementLabel =
    payoutFocus === 'UNPAID'
      ? 'Payroll Disbursement Due - Unpaid (ZAR)'
      : payoutFocus === 'APPROVED'
        ? 'Payroll Disbursement Due - Approved EFT (ZAR)'
        : payoutFocus === 'PAID'
          ? 'Payroll Settled Amount (ZAR)'
          : 'Payroll Total Net Payout (ZAR)';

  const header = [
    'Reporting Period',
    'Agent ID',
    'Agent Name',
    'Role',
    'Status',
    'Phone',
    'Email',
    'PPRA FFC Number',
    'Commission Rate (%)',
    'Agent Share (%)',
    'Agency Split (%)',
    'Active Listings',
    'Closed Deals',
    'Avg Days to Sell',
    'Inquiries',
    'Viewings',
    'Closed Sales Volume (ZAR)',
    'Period Target (ZAR)',
    'Quota Attainment (%)',
    'Gross Commission (ZAR)',
    'Agency Fee (ZAR)',
    'Total Agent Commission (ZAR)',
    'Pending Payout (ZAR)',
    'Approved Payout (ZAR)',
    'Paid Payout (ZAR)',
    disbursementLabel,
  ];

  const csvRows = rows.map((r) =>
    [
      r.periodLabel,
      r.agentId,
      r.agentName,
      r.role,
      r.status,
      r.phone,
      r.email,
      r.ffcNumber,
      r.commissionRatePct.toFixed(2),
      r.agentSharePct.toFixed(2),
      r.agencySplitPct.toFixed(2),
      r.activeListings,
      r.closedDeals,
      r.avgDaysToSell,
      r.totalInquiries,
      r.totalViewings,
      r.salesVolume.toFixed(2),
      r.periodTargetVolume.toFixed(2),
      r.targetAttainmentPct.toFixed(1),
      r.grossCommission.toFixed(2),
      r.agencyFee.toFixed(2),
      r.totalAgentPayout.toFixed(2),
      r.pendingPayout.toFixed(2),
      r.approvedPayout.toFixed(2),
      r.paidPayout.toFixed(2),
      r.payrollDisbursementDue.toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  const outputLines = [header.map(escapeCsvCell).join(','), ...csvRows];

  if (includeTotalsRow && rows.length > 0) {
    const overallAttainment =
      totals.periodTargetVolume > 0
        ? Math.round((totals.salesVolume / totals.periodTargetVolume) * 1000) /
          10
        : 0;
    const totalLine = [
      periodLabel,
      'TOTAL',
      `All Included Agents (${totals.agentCount})`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      totals.activeListings,
      totals.closedDeals,
      '',
      totals.totalInquiries,
      totals.totalViewings,
      totals.salesVolume.toFixed(2),
      totals.periodTargetVolume.toFixed(2),
      overallAttainment.toFixed(1),
      totals.grossCommission.toFixed(2),
      totals.agencyFee.toFixed(2),
      totals.totalAgentPayout.toFixed(2),
      totals.pendingPayout.toFixed(2),
      totals.approvedPayout.toFixed(2),
      totals.paidPayout.toFixed(2),
      totals.payrollDisbursementDue.toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(',');
    outputLines.push(totalLine);
  }

  return outputLines.join('\n');
}

export function buildPayrollFilename(
  periodId: string,
  payoutFocus: PayrollPayoutFocus,
  sastDateStr: string,
): string {
  const safePeriod = periodId.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const scopeSuffix = payoutFocus === 'ALL' ? '' : `-${payoutFocus.toLowerCase()}`;
  return `mohoeshoe-agent-payroll-${safePeriod}${scopeSuffix}-${sastDateStr}.csv`;
}


