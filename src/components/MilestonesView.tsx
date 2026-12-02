import { CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { formatCurrency } from '../lib/metrics';
import type { MilestoneNotification, MilestoneRule } from '../lib/types';

interface MilestonesViewProps {
  notifications: MilestoneNotification[];
  rules: MilestoneRule[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onToggleRule: (rule: MilestoneRule) => void;
}

export function MilestonesView({
  notifications,
  rules,
  onMarkRead,
  onMarkAllRead,
  onToggleRule,
}: MilestonesViewProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const visibleNotifications =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;
  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeRuleCount = rules.filter((r) => r.enabled).length;

  function formatThreshold(rule: MilestoneRule): string {
    if (rule.triggerType === 'SINGLE_DEAL_THRESHOLD') {
      return formatCurrency(rule.threshold);
    }
    if (rule.triggerType === 'FAST_CLOSE') {
      return `<= ${rule.threshold} days`;
    }
    if (rule.triggerType === 'AGENT_SALES_COUNT') {
      return `${rule.threshold} deals`;
    }
    return `${rule.threshold}% quota`;
  }

  return (
    <div className="space-y-6">
      <section
        aria-label="Automated milestone notifications"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="p-4 sm:px-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Milestone Notification Feed
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically dispatched whenever sales close or agents cross reporting period targets
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div
              role="group"
              aria-label="Filter notifications"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  filter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  filter === 'unread'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {visibleNotifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              {filter === 'unread'
                ? 'All milestone notifications have been acknowledged.'
                : 'No milestone achievements triggered yet.'}
            </div>
          ) : (
            visibleNotifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  n.read ? 'bg-white' : 'bg-teal-50/40'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-teal-800">
                      {n.ruleTitle}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {n.periodId} · {n.achievedAt.slice(0, 10)}
                    </span>
                    {!n.read && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-semibold text-slate-900">
                          New Alert
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-sm text-slate-900 mt-1">{n.message}</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Incentive Reward: {n.incentiveNote}
                  </p>
                </div>

                {!n.read ? (
                  <button
                    type="button"
                    onClick={() => onMarkRead(n.id)}
                    className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap self-start sm:self-center shrink-0"
                  >
                    Mark read
                  </button>
                ) : (
                  <span className="text-xs text-slate-400 shrink-0">
                    Acknowledged
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      <section
        aria-label="Automated milestone rules"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="p-4 sm:px-5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Automated Milestone Triggers
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Active rules are evaluated automatically each time a property sale is recorded
            </p>
          </div>
          <p className="font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap shrink-0">
            {activeRuleCount} of {rules.length} active
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">Rule & Description</th>
                <th className="py-2.5 px-3 text-right">Threshold</th>
                <th className="py-2.5 px-3">Incentive Reward</th>
                <th className="py-2.5 px-5 text-right">Automation State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rules.map((rule) => (
                <tr key={rule.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-5">
                    <p className="font-medium text-slate-900">{rule.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{rule.description}</p>
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                    {formatThreshold(rule)}
                  </td>
                  <td className="py-3.5 px-3 text-xs text-slate-700">
                    {rule.incentiveNote}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => onToggleRule(rule)}
                      aria-label={`${rule.enabled ? 'Pause' : 'Enable'} rule ${rule.title}`}
                      className={`h-8 px-3 text-xs font-medium rounded-md border whitespace-nowrap ${
                        rule.enabled
                          ? 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {rule.enabled ? 'Active' : 'Paused'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
