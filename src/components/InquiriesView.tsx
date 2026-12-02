import { CheckCircle2, Mail, MessageCircle, Phone, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  formatSaPhoneForTel,
  formatSaPhoneForWhatsApp,
} from '../lib/agentAuth';
import type { ClientInquiry, ClientInquiryStatus } from '../lib/types';

interface InquiriesViewProps {
  inquiries: ClientInquiry[];
  isAdmin: boolean;
  onUpdateStatus: (id: string, status: ClientInquiryStatus) => Promise<void>;
  onDeleteInquiry: (id: string) => Promise<void>;
}

export function InquiriesView({
  inquiries,
  isAdmin,
  onUpdateStatus,
  onDeleteInquiry,
}: InquiriesViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ClientInquiryStatus>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return inquiries;
    return inquiries.filter((i) => i.status === statusFilter);
  }, [inquiries, statusFilter]);

  const newCount = inquiries.filter((i) => i.status === 'New').length;

  const handleStatus = async (id: string, status: ClientInquiryStatus) => {
    setBusyId(id);
    try {
      await onUpdateStatus(id, status);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await onDeleteInquiry(id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            {isAdmin ? 'All Client Property Inquiries' : 'My Client Inquiries'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Direct messages and viewing requests submitted by buyers on the public website
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs text-slate-600 tabular-nums">
            {newCount} new · {inquiries.length} total
          </span>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'New', 'Contacted', 'Closed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'ALL' ? 'All' : status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800">
            No client inquiries {statusFilter !== 'ALL' ? `with status "${statusFilter}"` : 'yet'}.
          </p>
          <p className="text-xs text-slate-500">
            When a client submits a viewing request on one of your houses on the public website,
            it will appear here immediately.
          </p>
        </div>
      ) : (
        <div className="space-y-3" data-testid="client-inquiries-list">
          {filtered.map((inquiry) => {
            const telHref = `tel:${formatSaPhoneForTel(inquiry.clientPhone)}`;
            const waNum = formatSaPhoneForWhatsApp(inquiry.clientPhone);
            const waHref = waNum
              ? `https://wa.me/${waNum}?text=${encodeURIComponent(
                  `Hello ${inquiry.clientName}, thank you for your inquiry on ${inquiry.listingRef} (${inquiry.listingTitle}) via Moshoeshoe Street Properties.`,
                )}`
              : '';
            const createdLabel = new Date(inquiry.createdAt).toLocaleString('en-ZA', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <article
                key={inquiry.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-semibold text-slate-800">
                        {inquiry.listingRef}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 truncate">
                        {inquiry.listingTitle}
                      </span>
                      {isAdmin && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Agent: {inquiry.agentName}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{createdLabel}</span>
                    </p>

                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {inquiry.clientName}
                      <span className="ml-2 font-mono text-xs font-medium text-slate-600 tabular-nums">
                        {inquiry.clientPhone}
                      </span>
                    </h3>
                  </div>

                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      inquiry.status === 'New'
                        ? 'text-teal-800'
                        : inquiry.status === 'Contacted'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                    }`}
                  >
                    Status: {inquiry.status}
                  </span>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-100 rounded-lg p-3">
                  {inquiry.message}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={telHref}
                      className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call Client</span>
                    </a>
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-teal-900 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    {inquiry.clientEmail && (
                      <a
                        href={`mailto:${inquiry.clientEmail}?subject=${encodeURIComponent(
                          `Re: ${inquiry.listingRef} - ${inquiry.listingTitle}`,
                        )}`}
                        className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email</span>
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {inquiry.status !== 'Contacted' && (
                      <button
                        type="button"
                        disabled={busyId === inquiry.id}
                        onClick={() => void handleStatus(inquiry.id, 'Contacted')}
                        className="h-8 px-3 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                      >
                        Mark Contacted
                      </button>
                    )}
                    {inquiry.status !== 'Closed' && (
                      <button
                        type="button"
                        disabled={busyId === inquiry.id}
                        onClick={() => void handleStatus(inquiry.id, 'Closed')}
                        className="h-8 px-3 inline-flex items-center gap-1 text-xs font-medium text-teal-800 bg-white border border-teal-200 rounded-md hover:bg-teal-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Close</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === inquiry.id}
                      onClick={() => void handleDelete(inquiry.id)}
                      aria-label={`Delete inquiry from ${inquiry.clientName}`}
                      className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
