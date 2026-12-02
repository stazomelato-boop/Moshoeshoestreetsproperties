import {
  Activity,
  CalendarClock,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Pencil,
} from 'lucide-react';
import { useState } from 'react';
import { resolveAgentPassword } from '../lib/agentAuth';
import { formatCurrency, type computeAgentMetrics } from '../lib/metrics';
import type { Agent } from '../lib/types';

interface AgentsViewProps {
  periodLabel: string;
  agentMetrics: ReturnType<typeof computeAgentMetrics>;
  onEditAgent: (agent: Agent) => void;
  onViewActivity: (agent: Agent) => void;
  onOpenWeeklySummary: () => void;
  onOpenPayrollExport: () => void;
}

export function AgentsView({
  periodLabel,
  agentMetrics,
  onEditAgent,
  onViewActivity,
  onOpenWeeklySummary,
  onOpenPayrollExport,
}: AgentsViewProps) {
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const activeCount = agentMetrics.filter((m) => m.agent.active).length;

  const toggleReveal = (agentId: string) => {
    setRevealedIds((prev) => ({ ...prev, [agentId]: !prev[agentId] }));
  };

  const handleCopyPassword = async (agent: Agent) => {
    const pass = resolveAgentPassword(agent);
    try {
      await navigator.clipboard.writeText(pass);
      setCopiedId(agent.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === agent.id ? null : current));
      }, 1800);
    } catch {
      setRevealedIds((prev) => ({ ...prev, [agent.id]: true }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Team Commission Structures, Quotas &amp; Assigned Passwords
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage agent login passwords, split terms, and performance for {periodLabel}. Click
            Edit on any agent to reassign their portal password.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <p className="font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
            {activeCount} active advisor{activeCount === 1 ? '' : 's'}
          </p>
          <button
            type="button"
            onClick={onOpenWeeklySummary}
            className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Weekly Summary</span>
          </button>
          <button
            type="button"
            onClick={onOpenPayrollExport}
            disabled={agentMetrics.length === 0}
            className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Payroll CSV</span>
          </button>
        </div>
      </div>

      {agentMetrics.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-sm text-slate-500">No agents registered yet.</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 whitespace-nowrap">Agent &amp; Contact</th>
                  <th className="py-3 px-3 whitespace-nowrap">Assigned Password</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Comm. / Split</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Active Listings</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Closed Deals</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Period Volume</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Agent Payout</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {agentMetrics.map((m) => {
                  const agentSharePct = 100 - m.agent.agencySplitPct;
                  const assignedPassword = resolveAgentPassword(m.agent);
                  const isRevealed = Boolean(revealedIds[m.agent.id]);
                  const isCopied = copiedId === m.agent.id;

                  return (
                    <tr key={m.agent.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-slate-900">
                            {m.agent.name}
                            {!m.agent.active && ' · Inactive'}
                          </p>
                          {m.agent.portalRole === 'admin' ? (
                            <span className="text-[11px] font-medium text-teal-800">
                              · Full Access
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-400">
                              · Listings &amp; Performance
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {m.agent.role}
                          {m.agent.phone ? ` · ${m.agent.phone}` : ''}
                          {m.agent.email ? ` · ${m.agent.email}` : ''}
                          {m.agent.ffcNumber ? ` · FFC ${m.agent.ffcNumber}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono text-xs text-slate-800 bg-slate-100 px-2 py-1 rounded">
                            {isRevealed ? assignedPassword : '••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleReveal(m.agent.id)}
                            aria-label={`${isRevealed ? 'Hide' : 'Show'} password for ${m.agent.name}`}
                            className="p-1 text-slate-400 hover:text-slate-700 rounded"
                          >
                            {isRevealed ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyPassword(m.agent)}
                            aria-label={`Copy password for ${m.agent.name}`}
                            className="p-1 text-slate-400 hover:text-teal-700 rounded"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-teal-700" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {m.agent.commissionRatePct > 0 ? (
                          `${m.agent.commissionRatePct}% · ${agentSharePct}/${m.agent.agencySplitPct}`
                        ) : (
                          <span className="font-sans text-slate-400">Not set</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        {m.activeListings}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        {m.closedDeals}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(m.salesVolume)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(m.agentPayout)}
                        {m.pendingPayout + m.approvedPayout > 0 && (
                          <span className="block text-[11px] font-normal text-amber-700">
                            {formatCurrency(m.pendingPayout + m.approvedPayout)} unpaid
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewActivity(m.agent)}
                            aria-label={`View activity for ${m.agent.name}`}
                            className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 bg-teal-50/70 border border-teal-200 rounded-md hover:bg-teal-100/70 whitespace-nowrap"
                          >
                            <Activity className="w-3.5 h-3.5" />
                            <span>View Activity</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditAgent(m.agent)}
                            aria-label={`Edit agent ${m.agent.name}`}
                            className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
