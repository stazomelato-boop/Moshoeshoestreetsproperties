import { CalendarClock, History as HistoryIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  buildHistoryReport,
  formatCurrency,
  formatSastDateLabel,
  getSastDateString,
  type HistoryCategory,
  type HistoryRangeKey,
} from '../lib/metrics';
import type { AgencyStore } from '../lib/types';

interface HistoryViewProps {
  store: AgencyStore;
  now: Date;
  onOpenWeeklySummary: () => void;
}

const RANGE_OPTIONS: Array<{ key: HistoryRangeKey; label: string; short: string }> = [
  { key: '1W', label: '1 Week', short: 'Last 7 days' },
  { key: '1M', label: '1 Month', short: 'Last 1 month' },
  { key: '3M', label: '3 Months', short: 'Last 3 months' },
];

type CategoryFilter = 'all' | HistoryCategory;

function categoryLabel(cat: HistoryCategory): string {
  switch (cat) {
    case 'weekly-summary':
      return 'Weekly Summary';
    case 'listing':
      return 'Listing';
    case 'sale':
      return 'Closed Sale';
    case 'payout':
      return 'Payout Settled';
    case 'milestone':
      return 'Milestone';
    case 'calendar-event':
      return 'Calendar Event';
  }
}

function categoryStyle(cat: HistoryCategory): string {
  switch (cat) {
    case 'weekly-summary':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    case 'listing':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'sale':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'payout':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'milestone':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'calendar-event':
      return 'bg-slate-100 text-slate-800 border-slate-200';
  }
}

export function HistoryView({
  store,
  now,
  onOpenWeeklySummary,
}: HistoryViewProps) {
  const [range, setRange] = useState<HistoryRangeKey>('1W');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  const todayStr = getSastDateString(now);

  const report = useMemo(
    () => buildHistoryReport(store, range, todayStr),
    [store, range, todayStr],
  );

  const filteredEntries = useMemo(
    () =>
      categoryFilter === 'all'
        ? report.entries
        : report.entries.filter((e) => e.category === categoryFilter),
    [report.entries, categoryFilter],
  );

  const listingMap = useMemo(
    () => new Map(store.listings.map((l) => [l.id, l])),
    [store.listings],
  );

  return (
    <div className="space-y-6">
      {/* Period Selector & Range Summary Banner */}
      <section
        aria-label="History timeframe selector"
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <HistoryIcon className="w-4 h-4 text-teal-700" strokeWidth={1.75} />
            <h2 className="font-display text-base font-semibold text-slate-900">
              {report.label}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            SAST Window: {formatSastDateLabel(report.startDate, false)} –{' '}
            {formatSastDateLabel(report.endDate, false)} · {report.counts.total} recorded item
            {report.counts.total === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Select history duration"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setRange(opt.key)}
                aria-pressed={range === opt.key}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  range === opt.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenWeeklySummary}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Publish Weekly Summary</span>
          </button>
        </div>
      </section>

      {/* 4-column period totals */}
      <section
        aria-label="Period history summary totals"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Weekly Summaries</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {report.counts.weeklySummaries}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {report.totals.weeklyInquiries} inquiries · {report.totals.weeklyViewings} viewings
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Properties Listed</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {report.counts.listings}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Asking portfolio {formatCurrency(report.totals.listedVolume)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Closed Sales & Payouts</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(report.totals.salesVolume)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {report.counts.sales} closed deal{report.counts.sales === 1 ? '' : 's'} ·{' '}
            {report.counts.payouts} settled payout{report.counts.payouts === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Milestones & Schedule</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {report.counts.milestones + report.counts.calendarEvents}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {report.counts.milestones} milestone{report.counts.milestones === 1 ? '' : 's'} ·{' '}
            {report.counts.calendarEvents} calendar event{report.counts.calendarEvents === 1 ? '' : 's'}
          </p>
        </div>
      </section>

      {/* Weekly Summaries Published in Window */}
      <section
        aria-label="Published weekly summaries in period"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Weekly Summaries in Period ({report.weeklySummaries.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Every agent weekly summary released between {formatSastDateLabel(report.startDate, false)} and{' '}
              {formatSastDateLabel(report.endDate, false)}
            </p>
          </div>
        </div>

        {report.weeklySummaries.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            No weekly summaries were released during this {RANGE_OPTIONS.find((r) => r.key === range)?.label.toLowerCase()} window yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {report.weeklySummaries.map((ws) => {
              const totalInq = ws.entries.reduce((acc, e) => acc + e.inquiries, 0);
              const totalView = ws.entries.reduce((acc, e) => acc + e.viewings, 0);
              return (
                <div key={ws.id} className="p-4 sm:px-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900">
                        {ws.agentName}
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        · {ws.weekLabel}
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded border bg-teal-50 text-teal-800 border-teal-200">
                        {ws.source === 'scheduled' ? 'Auto-released' : 'Manual release'}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-slate-600 tabular-nums">
                      {ws.entries.length} properties · {totalInq} inquiries · {totalView} viewings
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                    {ws.entries.map((entry) => {
                      const listing = listingMap.get(entry.listingId);
                      return (
                        <span
                          key={entry.listingId}
                          className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-md font-mono text-[11px]"
                        >
                          {listing ? `${listing.referenceCode} ${listing.title}` : entry.listingId}:{' '}
                          {entry.inquiries} inq / {entry.viewings} view / {entry.daysOnMarket}d DOM
                        </span>
                      );
                    })}
                  </div>
                  {ws.notes && (
                    <p className="text-xs text-slate-500">Note: {ws.notes}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Complete Chronological Activity Feed */}
      <section
        aria-label="Complete period activity summary feed"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 space-y-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Complete Activity Summary ({filteredEntries.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Chronological log of every listing, weekly summary, sale, payout, milestone, and calendar event
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter history entries by category"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {(
              [
                ['all', `All (${report.counts.total})`],
                ['weekly-summary', `Summaries (${report.counts.weeklySummaries})`],
                ['listing', `Listings (${report.counts.listings})`],
                ['sale', `Sales (${report.counts.sales})`],
                ['payout', `Payouts (${report.counts.payouts})`],
                ['milestone', `Milestones (${report.counts.milestones})`],
                ['calendar-event', `Events (${report.counts.calendarEvents})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategoryFilter(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  categoryFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No matching history items in this {RANGE_OPTIONS.find((r) => r.key === range)?.label.toLowerCase()} window.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredEntries.map((entry) => (
              <div
                key={entry.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
                      {formatSastDateLabel(entry.date, true)}
                    </span>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded border ${categoryStyle(entry.category)}`}
                    >
                      {categoryLabel(entry.category)}
                    </span>
                    {entry.actor && (
                      <span className="text-xs text-slate-600">· {entry.actor}</span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-900 mt-1.5">
                    {entry.title}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {entry.summary}
                  </p>
                </div>

                {entry.amountZar !== undefined && (
                  <div className="shrink-0 sm:text-right">
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(entry.amountZar)}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
