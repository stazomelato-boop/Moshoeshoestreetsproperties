import { ArrowUpRight, CalendarClock } from 'lucide-react';
import {
  formatCurrency,
  type computeAgentMetrics,
  type computePeriodSummary,
  type computePropertyPerformance,
} from '../lib/metrics';
import { getActiveStatusDate } from '../lib/statusDates';
import type { MilestoneNotification, WeeklySummarySchedule } from '../lib/types';
import type { NavView } from './Sidebar';

interface OverviewViewProps {
  periodLabel: string;
  summary: ReturnType<typeof computePeriodSummary>;
  agentMetrics: ReturnType<typeof computeAgentMetrics>;
  propertyPerf: ReturnType<typeof computePropertyPerformance>;
  notifications: MilestoneNotification[];
  weeklySummarySchedule: WeeklySummarySchedule;
  isAdmin?: boolean;
  onNavigate: (view: NavView) => void;
  onMarkRead: (id: string) => void;
  onOpenWeeklySummary: () => void;
}

export function OverviewView({
  periodLabel,
  summary,
  agentMetrics,
  propertyPerf,
  notifications,
  weeklySummarySchedule,
  isAdmin = true,
  onNavigate,
  onMarkRead,
  onOpenWeeklySummary,
}: OverviewViewProps) {
  const recentNotifications = notifications.slice(0, 5);
  const topProperties = propertyPerf.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* 4-column flat KPI strip */}
      <section
        aria-label="Reporting period key performance indicators"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Closed Sales Volume</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(summary.totalSalesVolume)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {summary.closedDealsCount} closed deals · {periodLabel}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {isAdmin ? 'Agent Commission Pool' : 'My Commission Earnings'}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(summary.totalAgentPayouts)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Paid {formatCurrency(summary.paidPayoutAmount)} · Pending{' '}
            {formatCurrency(summary.pendingPayoutAmount + summary.approvedPayoutAmount)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {isAdmin ? 'Team Quota Attainment' : 'My Quota Attainment'}
          </p>
          {(() => {
            const personalMetric = !isAdmin ? agentMetrics[0] : undefined;
            const attainmentPct = personalMetric
              ? personalMetric.targetAttainmentPct
              : summary.targetAttainmentPct;
            const targetAmount = personalMetric
              ? personalMetric.targetVolume
              : summary.targetVolume;
            return (
              <>
                <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
                  {attainmentPct}%
                </p>
                <div className="mt-2 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-600 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, attainmentPct)}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {targetAmount > 0 ? `Target ${formatCurrency(targetAmount)}` : 'Personal target not set'}
                </p>
              </>
            );
          })()}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Property Velocity</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.avgDaysOnMarket} days
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {summary.activeListingsCount} active listings · {summary.avgConversionRatePct}% viewing rate
          </p>
        </div>
      </section>

      {/* Main grid: Agent Revenue Leaderboard + Recent Milestone Notifications (Full Access only) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Individual agent revenue metrics"
          className={`${isAdmin ? 'xl:col-span-8' : 'xl:col-span-12'} bg-white border border-slate-200 rounded-xl overflow-hidden`}
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {isAdmin
                  ? 'Agent Revenue & Quota Leaderboard'
                  : 'My Revenue & Quota Summary'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAdmin
                  ? `Individual revenue performance and commission payouts for ${periodLabel}`
                  : `Your personal sales volume and commission summary for ${periodLabel}`}
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                <span>Manage Agents</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4 whitespace-nowrap">Agent</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Deals</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Closed Volume</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Net Payout</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Quota Attainment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {agentMetrics.map((m, index) => (
                  <tr key={m.agent.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 max-w-[260px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs text-slate-400 w-5 tabular-nums shrink-0">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <p className="font-medium text-slate-900 truncate">{m.agent.name}</p>
                            {m.activeListings > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-teal-600" aria-hidden="true" />
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {m.agent.role}
                            {m.agent.phone ? ` · ${m.agent.phone}` : ''}
                            {` · ${m.activeListings} active`}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {m.closedDeals}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {formatCurrency(m.salesVolume)}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {formatCurrency(m.agentPayout)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 justify-end">
                        <div className="w-12 h-1.5 bg-slate-100 rounded-full overflow-hidden shrink-0">
                          <div
                            className={`h-full rounded-full ${
                              m.targetAttainmentPct >= 100
                                ? 'bg-teal-600'
                                : m.targetAttainmentPct >= 60
                                  ? 'bg-slate-800'
                                  : 'bg-amber-500'
                            }`}
                            style={{ width: `${Math.min(100, m.targetAttainmentPct)}%` }}
                          />
                        </div>
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums w-9 text-right ${
                            m.targetAttainmentPct >= 100
                              ? 'text-teal-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {m.targetAttainmentPct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {isAdmin && (
          <section
            aria-label="Recent automated milestone alerts"
            className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Milestone Alerts
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automated triggers on sales & quotas
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('milestones')}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                <span>All Alerts</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {recentNotifications.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  No milestone alerts recorded yet. Recording a qualifying sale automatically evaluates active rules.
                </div>
              ) : (
                recentNotifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 transition-colors ${
                      n.read ? 'bg-white' : 'bg-teal-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-semibold text-teal-800 truncate">
                        {n.ruleTitle}
                      </p>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(n.id)}
                          className="text-xs font-medium text-slate-700 hover:text-slate-900 underline shrink-0 whitespace-nowrap"
                        >
                          Acknowledge
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-slate-800 mt-1.5 leading-snug">
                      {n.message}
                    </p>
                    <p className="text-xs text-slate-500 mt-1.5">
                      Incentive: {n.incentiveNote}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </div>

      {/* Property Performance Matrix */}
      <section
        aria-label="Property performance tracking"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {isAdmin ? 'Property Performance Breakdown' : 'My Listing Performance Breakdown'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Populated automatically when agent weekly summaries come out ·{' '}
              {weeklySummarySchedule.enabled
                ? `Next auto-summary: ${weeklySummarySchedule.nextReleaseDate} (SAST)`
                : 'Auto-schedule paused'}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                >
                  <span>History</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('calendar')}
                  className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                >
                  <span>Calendar</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenWeeklySummary}
                  className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>Weekly Summary</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onNavigate('listings')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <span>{isAdmin ? 'All Listings' : 'My Listings'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {topProperties.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-800">
              No property performance entries yet
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto">
              Entries are added here automatically when agents&apos; weekly summaries come out for {periodLabel}.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Property</th>
                  <th className="py-2.5 px-3">Assigned Agent</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Inquiries</th>
                  <th className="py-2.5 px-3 text-right">Viewings</th>
                  <th className="py-2.5 px-3 text-right">Conversion</th>
                  <th className="py-2.5 px-3 text-right">DOM</th>
                  <th className="py-2.5 px-5 text-right whitespace-nowrap">Asking / Sold</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {topProperties.map((item) => (
                  <tr key={item.listing.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5">
                      <p className="font-medium text-slate-900">{item.listing.title}</p>
                      <p className="text-xs text-slate-500">
                        {item.listing.referenceCode} · {item.listing.suburb} · {item.lastSummaryWeek}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{item.agentName}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {(() => {
                        const activeDate = getActiveStatusDate(item.listing);
                        return (
                          <div>
                            <span
                              className={`text-xs font-medium ${
                                item.listing.status === 'Sold'
                                  ? 'text-emerald-700'
                                  : item.listing.status === 'Under Offer' ||
                                      item.listing.status === 'Sold (Pending)'
                                    ? 'text-amber-700'
                                    : item.listing.status === 'Withdrawn' ||
                                        item.listing.status === 'Mandate Cancelled' ||
                                        item.listing.status === 'Mandate Withdrawn'
                                      ? 'text-rose-700'
                                      : item.listing.status === 'Available'
                                        ? 'text-slate-900'
                                        : 'text-slate-500'
                              }`}
                            >
                              {item.listing.status}
                            </span>
                            {activeDate && (
                              <p className="text-[11px] text-slate-400 font-mono">
                                {activeDate.formatted}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {item.inquiries}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {item.viewings}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {item.viewingConversionPct}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {item.daysOnMarket}d
                    </td>
                    <td className="py-3 px-5 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {item.salePrice !== null
                        ? formatCurrency(item.salePrice)
                        : formatCurrency(item.listing.askingPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
