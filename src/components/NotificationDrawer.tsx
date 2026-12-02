import { AlertTriangle, CheckCheck, RefreshCw, X } from 'lucide-react';
import type { MilestoneNotification } from '../lib/types';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: MilestoneNotification[];
  isAdmin?: boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenMilestonesPage: () => void;
  onRenewMandateForListingId?: (listingId: string) => void;
}

export function NotificationDrawer({
  open,
  onClose,
  notifications,
  isAdmin = true,
  onMarkRead,
  onMarkAllRead,
  onOpenMilestonesPage,
  onRenewMandateForListingId,
}: NotificationDrawerProps) {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={isAdmin ? 'Agency alerts and notifications' : 'Mandate renewal alerts'}
    >
      <div
        className="fixed inset-0 bg-slate-900/35"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {isAdmin ? 'Alerts & Notifications' : 'Mandate Renewal Alerts'}
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications panel"
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {isAdmin
                ? 'No mandate or milestone alerts right now.'
                : 'All your active property mandates are up to date.'}
            </div>
          ) : (
            notifications.map((n) => {
              const isMandateAlert = n.triggerType === 'MANDATE_EXPIRY';
              const isExpiredAlert =
                isMandateAlert && n.id.startsWith('notif-mandate-exp-');

              return (
                <div
                  key={n.id}
                  className={`p-4 ${
                    isMandateAlert
                      ? isExpiredAlert
                        ? 'bg-rose-50/55 border-l-4 border-l-rose-500'
                        : 'bg-amber-50/55 border-l-4 border-l-amber-500'
                      : n.read
                        ? 'bg-white'
                        : 'bg-teal-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        isMandateAlert
                          ? isExpiredAlert
                            ? 'text-rose-800'
                            : 'text-amber-900'
                          : 'text-teal-800'
                      }`}
                    >
                      {isMandateAlert && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                      <span>{n.ruleTitle}</span>
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums shrink-0">
                      {n.periodId}
                    </span>
                  </div>
                  <p className="text-sm text-slate-900 mt-1.5 leading-snug">
                    {n.message}
                  </p>
                  <p className="text-xs text-slate-600 mt-1.5">
                    {isMandateAlert ? n.incentiveNote : `Incentive: ${n.incentiveNote}`}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-400 tabular-nums">
                      {n.achievedAt.slice(0, 10)}
                    </span>
                    <div className="flex items-center gap-2.5">
                      {isMandateAlert && n.listingId && onRenewMandateForListingId && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onRenewMandateForListingId(n.listingId!);
                          }}
                          className="h-7 px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Renew Mandate</span>
                        </button>
                      )}
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(n.id)}
                          className="font-medium text-slate-700 hover:text-slate-900 underline"
                        >
                          Acknowledge
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {isAdmin && (
          <div className="p-4 border-t border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMilestonesPage();
              }}
              className="w-full h-9 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
            >
              Configure Automated Milestone Rules
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
