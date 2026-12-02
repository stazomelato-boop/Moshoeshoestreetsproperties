import {
  BarChart3,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  buildYearlyCalendarReport,
  collectCalendarEventsForMonth,
  formatCurrency,
  formatSastDateLabel,
  getMonthCalendarCells,
  getQuarterProgress,
  getSastDateParts,
  yearlyReportToCsv,
  type AgencyCalendarEntry,
  type AgencyCalendarEntryKind,
} from '../lib/metrics';
import type {
  AgencyStore,
  CalendarEventType,
} from '../lib/types';

interface CalendarViewProps {
  store: AgencyStore;
  now: Date;
  isAdmin?: boolean;
  currentAgentId?: string;
  onCreateEvent: (payload: {
    title: string;
    date: string;
    time: string;
    type: CalendarEventType;
    listingId?: string;
    agentId?: string;
    notes?: string;
  }) => Promise<void>;
  onToggleEventCompleted: (id: string, completed: boolean) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onOpenWeeklySummary: () => void;
}

type CalendarFilter = 'all' | 'appointments' | 'summaries' | 'transactions' | 'milestones';
type CalendarMode = 'month' | 'year';

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const MONTH_NAMES = [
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

function matchesFilter(kind: AgencyCalendarEntryKind, filter: CalendarFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'appointments') return kind === 'scheduled-event';
  if (filter === 'summaries') {
    return kind === 'weekly-summary-scheduled' || kind === 'weekly-summary-published';
  }
  if (filter === 'transactions') {
    return kind === 'listing-created' || kind === 'sale-closed' || kind === 'payout-settled';
  }
  if (filter === 'milestones') {
    return kind === 'milestone-achieved' || kind === 'period-boundary';
  }
  return true;
}

function entryDotColor(kind: AgencyCalendarEntryKind): string {
  switch (kind) {
    case 'scheduled-event':
      return 'bg-slate-900';
    case 'weekly-summary-scheduled':
    case 'weekly-summary-published':
      return 'bg-teal-600';
    case 'sale-closed':
    case 'payout-settled':
      return 'bg-emerald-600';
    case 'listing-created':
      return 'bg-sky-600';
    case 'milestone-achieved':
      return 'bg-amber-500';
    case 'period-boundary':
      return 'bg-slate-400';
  }
}

function entryTagStyle(kind: AgencyCalendarEntryKind): string {
  switch (kind) {
    case 'scheduled-event':
      return 'bg-slate-100 text-slate-800 border-slate-200';
    case 'weekly-summary-scheduled':
    case 'weekly-summary-published':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    case 'sale-closed':
    case 'payout-settled':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'listing-created':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'milestone-achieved':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'period-boundary':
      return 'bg-slate-50 text-slate-600 border-slate-200';
  }
}

export function CalendarView({
  store,
  now,
  isAdmin = true,
  currentAgentId,
  onCreateEvent,
  onToggleEventCompleted,
  onDeleteEvent,
  onOpenWeeklySummary,
}: CalendarViewProps) {
  const sast = getSastDateParts(now);
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('month');
  const [viewYear, setViewYear] = useState<number>(sast.year);
  const [viewMonth, setViewMonth] = useState<number>(sast.month);
  const [selectedDate, setSelectedDate] = useState<string>(sast.dateStr);
  const [filter, setFilter] = useState<CalendarFilter>('all');

  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<CalendarEventType>('Viewing');
  const [eventTime, setEventTime] = useState('10:00');
  const [listingId, setListingId] = useState('');
  const [agentId, setAgentId] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const cells = useMemo(
    () => getMonthCalendarCells(viewYear, viewMonth, sast.dateStr),
    [viewYear, viewMonth, sast.dateStr],
  );

  const eventsByDate = useMemo(
    () => collectCalendarEventsForMonth(store, viewYear, viewMonth, sast.dateStr),
    [store, viewYear, viewMonth, sast.dateStr],
  );

  const yearlyReport = useMemo(
    () => buildYearlyCalendarReport(store, viewYear),
    [store, viewYear],
  );

  const filteredByDate = useMemo(() => {
    const map = new Map<string, AgencyCalendarEntry[]>();
    for (const [dateStr, entries] of eventsByDate.entries()) {
      const next = entries.filter((e) => matchesFilter(e.kind, filter));
      if (next.length > 0) {
        map.set(dateStr, next);
      }
    }
    return map;
  }, [eventsByDate, filter]);

  const monthEventCount = useMemo(() => {
    let total = 0;
    for (const cell of cells) {
      if (!cell.inCurrentMonth) continue;
      total += filteredByDate.get(cell.dateStr)?.length ?? 0;
    }
    return total;
  }, [cells, filteredByDate]);

  const currentPeriod =
    store.periods.find((p) => p.isCurrent) ??
    store.periods.find((p) => p.id === sast.periodId) ??
    store.periods[0];
  const quarterProgress = currentPeriod
    ? getQuarterProgress(currentPeriod.id, sast.dateStr)
    : null;

  const selectedEntries = filteredByDate.get(selectedDate) ?? [];

  const handleOpenMonthFromYear = (month: number) => {
    setViewMonth(month);
    const targetDate =
      viewYear === sast.year && month === sast.month
        ? sast.dateStr
        : `${viewYear}-${String(month).padStart(2, '0')}-01`;
    setSelectedDate(targetDate);
    setCalendarMode('month');
  };

  const handleExportYearlyCsv = () => {
    const csv = yearlyReportToCsv(yearlyReport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mohoeshoe-yearly-report-${yearlyReport.year}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(sast.year);
    setViewMonth(sast.month);
    setSelectedDate(sast.dateStr);
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Enter an event title.');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      await onCreateEvent({
        title: title.trim(),
        date: selectedDate,
        time: eventTime || '09:00',
        type: eventType,
        listingId: listingId || undefined,
        agentId: isAdmin ? agentId || undefined : currentAgentId || store.agents[0]?.id,
        notes: notes.trim() || undefined,
      });
      setTitle('');
      setNotes('');
      setShowAddForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to schedule calendar event.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Real-time SAST clock & quarter calendar summary strip */}
      <section
        aria-label="Real-time SAST calendar status"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Live RSA Time (SAST)</p>
            <Clock className="w-4 h-4 text-teal-700" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {sast.timeStr}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {formatSastDateLabel(sast.dateStr, true)} · Africa/Johannesburg
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active Reporting Quarter</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {currentPeriod?.label ?? sast.periodId}
          </p>
          {quarterProgress && (
            <>
              <div className="mt-2 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-600 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, quarterProgress.progressPct)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                Day {quarterProgress.elapsedDays} of {quarterProgress.totalDays} ·{' '}
                {quarterProgress.remainingDays} days left
              </p>
            </>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Weekly Summary Auto-Release</p>
            <CalendarClock className="w-4 h-4 text-slate-500" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-teal-700 tabular-nums">
            {store.weeklySummarySchedule.enabled
              ? formatSastDateLabel(store.weeklySummarySchedule.nextReleaseDate, true)
              : 'Paused'}
          </p>
          <button
            type="button"
            onClick={onOpenWeeklySummary}
            className="mt-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 underline"
          >
            Configure release schedule
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {calendarMode === 'year'
              ? `${viewYear} Annual Activity`
              : `${MONTH_NAMES[viewMonth - 1]} ${viewYear} Activity`}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {calendarMode === 'year'
              ? yearlyReport.totals.totalActivityCount
              : monthEventCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {calendarMode === 'year'
              ? `${yearlyReport.totals.activeMonthsCount} of 12 months with recorded activity`
              : 'Calendar entries matching current filter'}
          </p>
        </div>
      </section>

      {/* Calendar View Mode Switcher: Month Calendar vs Yearly Report */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Calendar view mode"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={calendarMode === 'month'}
            onClick={() => setCalendarMode('month')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              calendarMode === 'month'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Month Calendar</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={calendarMode === 'year'}
            onClick={() => setCalendarMode('year')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              calendarMode === 'year'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Yearly Report</span>
          </button>
        </div>

        {calendarMode === 'year' ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                aria-label="Previous year"
                className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono text-sm font-semibold text-slate-900 px-2.5 tabular-nums whitespace-nowrap">
                {viewYear}
              </span>
              <button
                type="button"
                onClick={() => setViewYear((y) => y + 1)}
                aria-label="Next year"
                className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {viewYear !== sast.year && (
                <button
                  type="button"
                  onClick={() => setViewYear(sast.year)}
                  className="ml-1 h-8 px-2.5 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  This Year ({sast.year})
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleExportYearlyCsv}
              className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export {viewYear} CSV</span>
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Switch to <span className="font-medium text-slate-700">Yearly Report</span> for the full {viewYear} 12-month &amp; quarterly agency rollup.
          </p>
        )}
      </div>

      {calendarMode === 'year' ? (
        <div className="space-y-6">
          {/* Annual Totals Strip */}
          <section
            aria-label={`${viewYear} annual performance summary`}
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">
                {viewYear} Closed Sales Volume
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(yearlyReport.totals.salesVolume)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {yearlyReport.totals.salesCount} closed deal
                {yearlyReport.totals.salesCount === 1 ? '' : 's'}
                {yearlyReport.totals.annualTargetVolume > 0
                  ? ` · ${yearlyReport.totals.annualTargetAttainmentPct}% of ${formatCurrency(yearlyReport.totals.annualTargetVolume)}`
                  : ''}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">
                {viewYear} Properties Listed
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {yearlyReport.totals.listingsCount}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                Listed portfolio {formatCurrency(yearlyReport.totals.listedVolume)}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">
                {viewYear} Agent Payouts
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
                {formatCurrency(yearlyReport.totals.agentPayouts)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                Gross comm. {formatCurrency(yearlyReport.totals.grossCommission)} ·{' '}
                {yearlyReport.totals.payoutsSettledCount} settled
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">
                {viewYear} Summaries &amp; Schedule
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {yearlyReport.totals.weeklySummariesCount}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {yearlyReport.totals.weeklyInquiries} inquiries ·{' '}
                {yearlyReport.totals.weeklyViewings} viewings ·{' '}
                {yearlyReport.totals.calendarEventsCount} events
              </p>
            </div>
          </section>

          {/* Quarterly Rollup (Q1 - Q4) */}
          <section
            aria-label={`${viewYear} quarterly summary`}
            className="bg-white border border-slate-200 rounded-xl p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {viewYear} Quarterly Performance Rollup
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Quarter-by-quarter listings, sales volume, payouts, and weekly reports across {viewYear}
                </p>
              </div>
              {yearlyReport.busiestMonth && (
                <p className="text-xs font-mono text-slate-600 tabular-nums">
                  Most active month:{' '}
                  <span className="font-semibold text-slate-900">
                    {yearlyReport.busiestMonth.monthName}
                  </span>{' '}
                  ({yearlyReport.busiestMonth.totalActivityCount} items)
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {yearlyReport.quarters.map((q) => {
                const isCurrentQuarter =
                  viewYear === sast.year && q.quarter === sast.quarter;
                return (
                  <div
                    key={q.periodId}
                    className={`rounded-lg border p-4 ${
                      isCurrentQuarter
                        ? 'border-teal-300 bg-teal-50/30'
                        : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-slate-900">
                        {q.label}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {q.rangeLabel}
                      </span>
                    </div>

                    <p className="mt-2 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(q.salesVolume)}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {q.salesCount} sale{q.salesCount === 1 ? '' : 's'} ·{' '}
                      {q.listingsCount} listing{q.listingsCount === 1 ? '' : 's'} ·{' '}
                      {q.weeklySummariesCount} summar{q.weeklySummariesCount === 1 ? 'y' : 'ies'}
                    </p>

                    {q.targetVolume > 0 && (
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums mb-1">
                          <span>Target {formatCurrency(q.targetVolume)}</span>
                          <span className="font-mono font-semibold text-slate-700">
                            {q.targetAttainmentPct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-600 rounded-full"
                            style={{ width: `${Math.min(100, q.targetAttainmentPct)}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 12-Month Calendar Grid Overview */}
          <section
            aria-label={`${viewYear} 12-month overview`}
            className="bg-white border border-slate-200 rounded-xl p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {viewYear} 12-Month Calendar Overview
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select any month card to open its daily calendar schedule
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                Jan – Dec {viewYear}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {yearlyReport.months.map((m) => {
                const isCurrentMonth =
                  viewYear === sast.year && m.month === sast.month;
                const hasActivity = m.totalActivityCount > 0;
                return (
                  <button
                    key={m.monthKey}
                    type="button"
                    onClick={() => handleOpenMonthFromYear(m.month)}
                    aria-label={`Open ${m.monthName} ${viewYear} in month calendar`}
                    className={`text-left rounded-lg border p-4 transition-colors ${
                      isCurrentMonth
                        ? 'border-teal-500 bg-teal-50/40 hover:bg-teal-50/70'
                        : hasActivity
                          ? 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                          : 'border-slate-200/80 bg-slate-50/30 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-slate-900">
                        {m.monthName}
                      </span>
                      <span
                        className={`font-mono text-[11px] px-1.5 py-0.5 rounded tabular-nums ${
                          isCurrentMonth
                            ? 'bg-slate-900 text-white'
                            : hasActivity
                              ? 'bg-teal-50 text-teal-800 border border-teal-200'
                              : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {isCurrentMonth
                          ? 'Current'
                          : `${m.totalActivityCount} item${m.totalActivityCount === 1 ? '' : 's'}`}
                      </span>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                      <div>
                        <dt className="text-slate-500">Listings</dt>
                        <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                          {m.listingsCount}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Closed Sales</dt>
                        <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                          {m.salesCount}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Summaries</dt>
                        <dd className="font-mono text-slate-700 tabular-nums">
                          {m.weeklySummariesCount}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Events</dt>
                        <dd className="font-mono text-slate-700 tabular-nums">
                          {m.calendarEventsCount}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-500">
                        {m.salesVolume > 0 ? 'Sales' : 'Listed'}
                      </span>
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatCurrency(m.salesVolume > 0 ? m.salesVolume : m.listedVolume)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Full 12-Month Breakdown Table */}
          <section
            aria-label={`${viewYear} monthly breakdown table`}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {viewYear} Monthly Operations &amp; Revenue Breakdown
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Complete annual ledger of listings, closed sales, payouts, weekly summaries, inquiries, viewings, and scheduled events
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                All amounts in ZAR · SAST
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4 whitespace-nowrap">Month</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Listings</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Listed Value</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Sales</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Sales Volume</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Agent Payouts</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Summaries</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Inq. / View.</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Events</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Milestones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {yearlyReport.months.map((m) => {
                    const isCurrentMonth =
                      viewYear === sast.year && m.month === sast.month;
                    return (
                      <tr
                        key={m.monthKey}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isCurrentMonth ? 'bg-teal-50/30' : ''
                        }`}
                      >
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenMonthFromYear(m.month)}
                            className="font-medium text-slate-900 hover:text-teal-700 hover:underline inline-flex items-center gap-2"
                          >
                            <span>{m.monthName}</span>
                            <span className="font-mono text-[10px] text-slate-400">
                              Q{m.quarter}
                            </span>
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                          {m.listingsCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatCurrency(m.listedVolume)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                          {m.salesCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                          {formatCurrency(m.salesVolume)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-700 whitespace-nowrap">
                          {formatCurrency(m.agentPayouts)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                          {m.weeklySummariesCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {m.weeklyInquiries} / {m.weeklyViewings}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                          {m.calendarEventsCount}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {m.milestonesCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-xs text-slate-900">
                    <td className="py-3 px-4 whitespace-nowrap">
                      {viewYear} Annual Total
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {yearlyReport.totals.listingsCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatCurrency(yearlyReport.totals.listedVolume)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {yearlyReport.totals.salesCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatCurrency(yearlyReport.totals.salesVolume)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-teal-800 whitespace-nowrap">
                      {formatCurrency(yearlyReport.totals.agentPayouts)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {yearlyReport.totals.weeklySummariesCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {yearlyReport.totals.weeklyInquiries} /{' '}
                      {yearlyReport.totals.weeklyViewings}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {yearlyReport.totals.calendarEventsCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {yearlyReport.totals.milestonesCount}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </div>
      ) : (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Interactive Monthly Grid */}
        <section
          aria-label="Monthly real-time agency calendar"
          className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900 whitespace-nowrap">
                {MONTH_NAMES[viewMonth - 1]} {viewYear}
              </h2>
              <div className="inline-flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Previous month"
                  className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="h-8 px-2.5 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Next month"
                  className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              role="group"
              aria-label="Filter calendar events"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {(
                [
                  ['all', 'All'],
                  ['appointments', 'Appointments'],
                  ['summaries', 'Summaries'],
                  ['transactions', 'Listings & Sales'],
                  ['milestones', 'Milestones'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filter === key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70">
            {WEEKDAY_HEADERS.map((day) => (
              <div
                key={day}
                className="py-2 px-2 text-center text-xs font-medium text-slate-500"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {cells.map((cell) => {
              const entries = filteredByDate.get(cell.dateStr) ?? [];
              const isSelected = cell.dateStr === selectedDate;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  aria-label={`${formatSastDateLabel(cell.dateStr, true)}, ${entries.length} event${entries.length === 1 ? '' : 's'}`}
                  aria-pressed={isSelected}
                  className={`min-h-[86px] sm:min-h-[96px] p-1.5 sm:p-2 text-left align-top flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'bg-teal-50/60 ring-1 ring-inset ring-teal-600'
                      : cell.inCurrentMonth
                        ? 'bg-white hover:bg-slate-50/80'
                        : 'bg-slate-50/40 text-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`font-mono text-xs tabular-nums inline-flex items-center justify-center w-6 h-6 rounded-md ${
                        cell.isToday
                          ? 'bg-slate-900 text-white font-semibold'
                          : cell.inCurrentMonth
                            ? 'text-slate-800 font-medium'
                            : 'text-slate-400'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    {cell.isToday && (
                      <span className="hidden sm:inline text-[10px] font-semibold text-teal-700">
                        Today
                      </span>
                    )}
                  </div>

                  <div className="mt-1 space-y-1 w-full overflow-hidden">
                    {entries.slice(0, 2).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center gap-1 text-[11px] leading-tight text-slate-700 truncate"
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${entryDotColor(entry.kind)}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{entry.title}</span>
                      </div>
                    ))}
                    {entries.length > 2 && (
                      <p className="text-[10px] font-mono text-slate-500">
                        +{entries.length - 2} more
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Day Agenda & Event Scheduler */}
        <section
          aria-label="Selected day agenda"
          className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900 truncate">
                {formatSastDateLabel(selectedDate, true)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedDate === sast.dateStr
                  ? 'Today (SAST) · Real-time schedule'
                  : `${selectedEntries.length} scheduled item${selectedEntries.length === 1 ? '' : 's'}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="h-8 px-3 inline-flex items-center gap-1 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddForm ? 'Close' : 'Schedule Event'}</span>
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleCreateSubmit}
              className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3"
            >
              {formError && (
                <div className="p-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md">
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="cal-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Event Title
                </label>
                <input
                  id="cal-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Client Viewing – MSP-401 Evaton West Ext 2"
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cal-type" className="block text-xs font-medium text-slate-700 mb-1">
                    Type
                  </label>
                  <select
                    id="cal-type"
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as CalendarEventType)}
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="Viewing">Viewing</option>
                    <option value="Valuation">Valuation</option>
                    <option value="Handover">Handover</option>
                    <option value="Reminder">Reminder</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cal-time" className="block text-xs font-medium text-slate-700 mb-1">
                    Time (SAST)
                  </label>
                  <input
                    id="cal-time"
                    type="time"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cal-listing" className="block text-xs font-medium text-slate-700 mb-1">
                    Property (Optional)
                  </label>
                  <select
                    id="cal-listing"
                    value={listingId}
                    onChange={(e) => setListingId(e.target.value)}
                    className="w-full h-9 px-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="">None</option>
                    {store.listings.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.referenceCode} · {l.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cal-agent" className="block text-xs font-medium text-slate-700 mb-1">
                    {isAdmin ? 'Agent (Optional)' : 'Assigned Agent'}
                  </label>
                  {isAdmin ? (
                    <select
                      id="cal-agent"
                      value={agentId}
                      onChange={(e) => setAgentId(e.target.value)}
                      className="w-full h-9 px-2 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="">Unassigned</option>
                      {store.agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="cal-agent"
                      type="text"
                      readOnly
                      value={
                        store.agents.find((a) => a.id === currentAgentId)?.name ??
                        store.agents[0]?.name ??
                        'Assigned to Me'
                      }
                      className="w-full h-9 px-2.5 text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-lg"
                    />
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="cal-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Notes (Optional)
                </label>
                <input
                  id="cal-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Buyer contact or viewing instructions"
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-8 px-3 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save to Calendar'}
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100">
            {selectedEntries.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No events on {formatSastDateLabel(selectedDate, false)}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Click &ldquo;Schedule Event&rdquo; to book a viewing, valuation, handover, or reminder.
                </p>
              </div>
            ) : (
              selectedEntries.map((entry) => (
                <div key={entry.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {entry.time && (
                        <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
                          {entry.time} SAST
                        </span>
                      )}
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded border ${entryTagStyle(entry.kind)}`}
                      >
                        {entry.sourceEvent?.type ??
                          (entry.kind === 'weekly-summary-scheduled'
                            ? 'Auto Summary'
                            : entry.kind === 'weekly-summary-published'
                              ? 'Published Report'
                              : entry.kind === 'listing-created'
                                ? 'Listing'
                                : entry.kind === 'sale-closed'
                                  ? 'Sale Closed'
                                  : entry.kind === 'payout-settled'
                                    ? 'Payout'
                                    : entry.kind === 'milestone-achieved'
                                      ? 'Milestone'
                                      : 'Period')}
                      </span>
                    </div>
                    <p
                      className={`text-sm font-medium mt-1.5 ${
                        entry.completed ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {entry.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {entry.subtitle}
                    </p>
                  </div>

                  {entry.sourceEvent && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleEventCompleted(
                            entry.sourceEvent!.id,
                            !entry.sourceEvent!.completed,
                          )
                        }
                        aria-label={
                          entry.completed
                            ? `Mark ${entry.title} incomplete`
                            : `Mark ${entry.title} completed`
                        }
                        className={`p-1.5 rounded-md border text-xs ${
                          entry.completed
                            ? 'bg-teal-50 border-teal-200 text-teal-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(entry.sourceEvent!.id)}
                        aria-label={`Delete ${entry.title}`}
                        className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
      )}
    </div>
  );
}
