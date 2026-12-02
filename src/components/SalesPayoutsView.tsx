import { Check, Download, FileSpreadsheet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatCurrency, salesToPayoutCsv } from '../lib/metrics';
import type { PayoutStatus, Sale } from '../lib/types';

interface SalesPayoutsViewProps {
  sales: Sale[];
  periodLabel: string;
  selectedPeriodId: string;
  isAdmin?: boolean;
  onUpdatePayoutStatus: (saleId: string, nextStatus: PayoutStatus) => void;
  onOpenPayrollExport: () => void;
}

const PAYOUT_FILTERS: Array<'All' | PayoutStatus> = [
  'All',
  'Pending',
  'Approved',
  'Paid',
];

export function SalesPayoutsView({
  sales,
  periodLabel,
  selectedPeriodId,
  isAdmin = true,
  onUpdatePayoutStatus,
  onOpenPayrollExport,
}: SalesPayoutsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | PayoutStatus>('All');

  const periodSales = useMemo(
    () =>
      selectedPeriodId === 'ALL'
        ? sales
        : sales.filter((s) => s.periodId === selectedPeriodId),
    [sales, selectedPeriodId],
  );

  const filteredSales = useMemo(
    () =>
      statusFilter === 'All'
        ? periodSales
        : periodSales.filter((s) => s.payoutStatus === statusFilter),
    [periodSales, statusFilter],
  );

  const totals = useMemo(() => {
    const pending = periodSales
      .filter((s) => s.payoutStatus === 'Pending')
      .reduce((acc, s) => acc + s.agentPayout, 0);
    const approved = periodSales
      .filter((s) => s.payoutStatus === 'Approved')
      .reduce((acc, s) => acc + s.agentPayout, 0);
    const paid = periodSales
      .filter((s) => s.payoutStatus === 'Paid')
      .reduce((acc, s) => acc + s.agentPayout, 0);
    return { pending, approved, paid };
  }, [periodSales]);

  const handleExportCsv = () => {
    const csv = salesToPayoutCsv(filteredSales, periodLabel);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mohoeshoe-payouts-${selectedPeriodId.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <section
        aria-label="Commission payout queue totals"
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Pending Conveyancer Review</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {formatCurrency(totals.pending)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Awaiting manager payout approval · {periodLabel}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Approved for Disbursement</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totals.approved)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Cleared for EFT settlement batch
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Paid Out to Agents</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(totals.paid)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Completed commission settlements · {periodLabel}
          </p>
        </div>
      </section>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div
            role="group"
            aria-label="Filter sales by payout status"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start"
          >
            {PAYOUT_FILTERS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenPayrollExport}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Export Agent Payroll CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredSales.length === 0}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Sale Payouts CSV</span>
            </button>
          </div>
        </div>

        {filteredSales.length === 0 ? (
          <div className="p-12 text-center">
            <h2 className="font-display text-base font-semibold text-slate-900">
              No sales in this view
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Record a closed property transaction to automatically compute commission splits and queue payouts.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5 whitespace-nowrap">Property & Date</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Agent</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Sale Price</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Gross Comm.</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Agency Fee</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Agent Payout</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-5 text-right whitespace-nowrap">Payout Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-slate-900">{sale.listingTitle}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                        {sale.saleDate} · {sale.daysToSell}d to close
                        {sale.payoutRef ? ` · Ref ${sale.payoutRef}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap">{sale.agentName}</td>
                    <td className="py-3.5 px-3 text-right font-mono text-slate-900 tabular-nums whitespace-nowrap">
                      {formatCurrency(sale.salePrice)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {formatCurrency(sale.grossCommission)}
                      <span className="block text-[11px] text-slate-400">
                        {sale.commissionRatePct}%
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {formatCurrency(sale.agencyFee)}
                      <span className="block text-[11px] text-slate-400">
                        {sale.agencySplitPct}% split
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatCurrency(sale.agentPayout)}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          sale.payoutStatus === 'Paid'
                            ? 'text-teal-700'
                            : sale.payoutStatus === 'Approved'
                              ? 'text-slate-900'
                              : 'text-amber-700'
                        }`}
                      >
                        {sale.payoutStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {isAdmin ? (
                        <>
                          {sale.payoutStatus === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => onUpdatePayoutStatus(sale.id, 'Approved')}
                              aria-label={`Approve payout for ${sale.listingTitle}`}
                              className="h-8 px-3 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                            >
                              Approve
                            </button>
                          )}
                          {sale.payoutStatus === 'Approved' && (
                            <button
                              type="button"
                              onClick={() => onUpdatePayoutStatus(sale.id, 'Paid')}
                              aria-label={`Mark paid for ${sale.listingTitle}`}
                              className="h-8 px-3 inline-flex items-center gap-1 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Mark Paid</span>
                            </button>
                          )}
                          {sale.payoutStatus === 'Paid' && (
                            <span className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
                              Settled {sale.paidAt ?? ''}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-slate-500 whitespace-nowrap">
                          {sale.payoutStatus === 'Paid'
                            ? `Settled ${sale.paidAt ?? ''}`
                            : sale.payoutStatus === 'Approved'
                              ? 'Approved for EFT'
                              : 'Pending office review'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
