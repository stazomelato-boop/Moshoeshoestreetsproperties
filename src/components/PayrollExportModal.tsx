import { CheckCircle2, Download, FileSpreadsheet, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  agentMetricsToPayrollCsv,
  buildAgentPayrollData,
  buildPayrollFilename,
  formatCurrency,
  getSastDateString,
  type PayrollPayoutFocus,
} from '../lib/metrics';
import type { AgentPerformanceMetric } from '../lib/types';

interface PayrollExportModalProps {
  open: boolean;
  periodId: string;
  periodLabel: string;
  agentMetrics: AgentPerformanceMetric[];
  onClose: () => void;
}

const PAYOUT_FOCUS_OPTIONS: Array<{
  value: PayrollPayoutFocus;
  label: string;
  hint: string;
}> = [
  {
    value: 'ALL',
    label: 'Full Period Commission',
    hint: 'All agent commission earnings (Pending + Approved + Paid)',
  },
  {
    value: 'UNPAID',
    label: 'Unpaid Balance (Pending + Approved)',
    hint: 'Outstanding commission payable to agents',
  },
  {
    value: 'APPROVED',
    label: 'Approved EFT Batch Only',
    hint: 'Only commissions cleared for immediate payroll disbursement',
  },
  {
    value: 'PAID',
    label: 'Settled / Paid Only',
    hint: 'Completed EFT commission settlements for reconciliation',
  },
];

export function PayrollExportModal({
  open,
  periodId,
  periodLabel,
  agentMetrics,
  onClose,
}: PayrollExportModalProps) {
  const [payoutFocus, setPayoutFocus] = useState<PayrollPayoutFocus>('ALL');
  const [activeOnly, setActiveOnly] = useState(true);
  const [withCommissionOnly, setWithCommissionOnly] = useState(false);
  const [includeTotalsRow, setIncludeTotalsRow] = useState(true);
  const [exportedFile, setExportedFile] = useState('');

  const { rows, totals } = useMemo(
    () =>
      buildAgentPayrollData(agentMetrics, periodLabel, {
        activeOnly,
        withCommissionOnly,
        payoutFocus,
      }),
    [agentMetrics, periodLabel, activeOnly, withCommissionOnly, payoutFocus],
  );

  if (!open) return null;

  const filename = buildPayrollFilename(
    periodId,
    payoutFocus,
    getSastDateString(),
  );

  const handleDownload = () => {
    const csv = agentMetricsToPayrollCsv(agentMetrics, periodLabel, {
      activeOnly,
      withCommissionOnly,
      payoutFocus,
      includeTotalsRow,
    });
    // Prefix UTF-8 BOM so Microsoft Excel & RSA payroll suites open ZAR/UTF-8 headers cleanly
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportedFile(filename);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-label="Export agent payroll and commission CSV"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-slate-700" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900 truncate">
                Export Agent Payroll &amp; Commission CSV
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Reporting period: {periodLabel} · UTF-8 CSV (ZAR) formatted for RSA payroll processing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payroll export modal"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Agents in Export</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {totals.agentCount}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {totals.closedDeals} closed deal{totals.closedDeals === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Closed Sales Volume</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(totals.salesVolume)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {totals.activeListings} active listing{totals.activeListings === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Gross Comm. / Agency Fee</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(totals.grossCommission)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Agency fee {formatCurrency(totals.agencyFee)}
              </p>
            </div>

            <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-3.5">
              <p className="text-[11px] font-medium text-teal-800">Payroll Disbursement Due</p>
              <p className="mt-1 font-mono text-xl font-semibold text-teal-800 tabular-nums">
                {formatCurrency(totals.payrollDisbursementDue)}
              </p>
              <p className="text-[11px] text-teal-700 mt-0.5 tabular-nums">
                Approved {formatCurrency(totals.approvedPayout)} · Pending {formatCurrency(totals.pendingPayout)}
              </p>
            </div>
          </div>

          {/* Export Configuration */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="payroll-disbursement-scope"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Payroll Disbursement Column Scope
                </label>
                <select
                  id="payroll-disbursement-scope"
                  value={payoutFocus}
                  onChange={(e) => {
                    setPayoutFocus(e.target.value as PayrollPayoutFocus);
                    setExportedFile('');
                  }}
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-800"
                >
                  {PAYOUT_FOCUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {PAYOUT_FOCUS_OPTIONS.find((o) => o.value === payoutFocus)?.hint}
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <p className="text-xs font-medium text-slate-700">Roster &amp; Formatting Filters</p>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeOnly}
                    onChange={(e) => {
                      setActiveOnly(e.target.checked);
                      setExportedFile('');
                    }}
                    className="rounded border-slate-300 text-slate-900"
                  />
                  <span>Active advisors only</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={withCommissionOnly}
                    onChange={(e) => {
                      setWithCommissionOnly(e.target.checked);
                      setExportedFile('');
                    }}
                    className="rounded border-slate-300 text-slate-900"
                  />
                  <span>Only include agents with closed deals or commission payouts</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTotalsRow}
                    onChange={(e) => {
                      setIncludeTotalsRow(e.target.checked);
                      setExportedFile('');
                    }}
                    className="rounded border-slate-300 text-slate-900"
                  />
                  <span>Append payroll reconciliation TOTAL row at bottom of CSV</span>
                </label>
              </div>
            </div>
          </div>

          {/* Live Preview Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                CSV Preview ({rows.length} agent row{rows.length === 1 ? '' : 's'})
              </span>
              <span className="font-mono text-[11px] text-slate-500 truncate">
                {filename}
              </span>
            </div>

            {rows.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No agents match the selected payroll filters
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Uncheck &ldquo;Only include agents with closed deals or commission payouts&rdquo; to export the full advisor roster with their metrics and split terms.
                </p>
              </div>
            ) : (
              <div className="max-h-64 overflow-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                    <tr>
                      <th className="py-2 px-3.5 whitespace-nowrap">Agent &amp; FFC</th>
                      <th className="py-2 px-2.5 text-right whitespace-nowrap">Split</th>
                      <th className="py-2 px-2.5 text-right whitespace-nowrap">Deals</th>
                      <th className="py-2 px-2.5 text-right whitespace-nowrap">Sales Vol.</th>
                      <th className="py-2 px-2.5 text-right whitespace-nowrap">Gross Comm.</th>
                      <th className="py-2 px-2.5 text-right whitespace-nowrap">Agency Fee</th>
                      <th className="py-2 px-2.5 text-right whitespace-nowrap">Pending / Appr.</th>
                      <th className="py-2 px-3.5 text-right whitespace-nowrap">Disbursement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {rows.map((row) => (
                      <tr key={row.agentId} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3.5 whitespace-nowrap">
                          <span className="font-medium text-slate-900">{row.agentName}</span>
                          <span className="block text-[11px] text-slate-500">
                            {row.role}
                            {row.ffcNumber ? ` · FFC ${row.ffcNumber}` : ''}
                          </span>
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {row.commissionRatePct > 0
                            ? `${row.commissionRatePct}% (${row.agentSharePct}/${row.agencySplitPct})`
                            : '—'}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-slate-800 tabular-nums">
                          {row.closedDeals}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                          {formatCurrency(row.salesVolume)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                          {formatCurrency(row.grossCommission)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatCurrency(row.agencyFee)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-[11px] text-amber-700 tabular-nums whitespace-nowrap">
                          {formatCurrency(row.pendingPayout + row.approvedPayout)}
                        </td>
                        <td className="py-2 px-3.5 text-right font-mono font-semibold text-teal-800 tabular-nums whitespace-nowrap">
                          {formatCurrency(row.payrollDisbursementDue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {includeTotalsRow && (
                    <tfoot className="sticky bottom-0 bg-slate-50 border-t-2 border-slate-200 text-xs font-semibold text-slate-900">
                      <tr>
                        <td className="py-2 px-3.5 whitespace-nowrap">
                          TOTAL ({totals.agentCount})
                        </td>
                        <td className="py-2 px-2.5" />
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                          {totals.closedDeals}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(totals.salesVolume)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(totals.grossCommission)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(totals.agencyFee)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(totals.pendingPayout + totals.approvedPayout)}
                        </td>
                        <td className="py-2 px-3.5 text-right font-mono text-teal-800 tabular-nums whitespace-nowrap">
                          {formatCurrency(totals.payrollDisbursementDue)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>

          {exportedFile && (
            <div
              role="status"
              className="p-3 rounded-lg bg-teal-50 border border-teal-200 flex items-center gap-2 text-xs text-teal-900"
            >
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
              <span>
                Downloaded <span className="font-mono font-medium">{exportedFile}</span> ({rows.length} agent row{rows.length === 1 ? '' : 's'}).
              </span>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500">
            Includes agent contact, PPRA FFC, commission split, active listings, quota attainment, and ZAR payout columns.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={rows.length === 0}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Payroll CSV</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
