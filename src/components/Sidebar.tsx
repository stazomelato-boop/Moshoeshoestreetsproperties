import {
  Activity,
  Award,
  Building2,
  CalendarDays,
  CreditCard,
  Globe,
  History,
  Inbox,
  LayoutDashboard,
  Users,
  X,
} from 'lucide-react';
import { formatSastDateLabel, getSastDateParts } from '../lib/metrics';
import type { AgentSession, ReportingPeriod } from '../lib/types';
import { CompanyLogo } from './CompanyLogo';

export type NavView =
  | 'overview'
  | 'listings'
  | 'activity'
  | 'inquiries'
  | 'agents'
  | 'sales'
  | 'milestones'
  | 'calendar'
  | 'history';

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  unreadCount: number;
  newInquiriesCount: number;
  currentPeriod: ReportingPeriod | undefined;
  agentSession: AgentSession;
  onViewPublicSite: () => void;
  now: Date;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const ALL_NAV_ITEMS: Array<{
  id: NavView;
  label: string;
  agentLabel?: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}> = [
  { id: 'overview', label: 'Overview', agentLabel: 'My Performance', icon: LayoutDashboard },
  { id: 'listings', label: 'Listings', agentLabel: 'My Listings', icon: Building2 },
  { id: 'activity', label: 'Advisor Activity', icon: Activity, adminOnly: true },
  { id: 'inquiries', label: 'Client Inquiries', icon: Inbox, adminOnly: true },
  { id: 'agents', label: 'Agents & Passwords', icon: Users, adminOnly: true },
  { id: 'sales', label: 'Sales & Payouts', icon: CreditCard, adminOnly: true },
  { id: 'calendar', label: 'Calendar', agentLabel: 'My Calendar', icon: CalendarDays },
  { id: 'history', label: 'History', agentLabel: 'My History', icon: History },
  { id: 'milestones', label: 'Milestones & Alerts', icon: Award, adminOnly: true },
];

export function Sidebar({
  activeView,
  onSelectView,
  unreadCount,
  newInquiriesCount,
  currentPeriod,
  agentSession,
  onViewPublicSite,
  now,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const sastNow = getSastDateParts(now);
  const visibleItems = ALL_NAV_ITEMS.filter((item) => !item.adminOnly || agentSession.isAdmin);

  const navContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64 select-none">
      <div className="h-16 px-4 flex items-center justify-between gap-2 border-b border-slate-200 bg-white">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            onSelectView('overview');
            onCloseMobile();
          }}
          aria-label="Moshoeshoe Street Properties — Agent Portal"
          className="flex items-center min-w-0 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20"
        >
          <CompanyLogo className="w-[176px] lg:w-[196px]" />
        </a>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3 py-5 flex-1 overflow-y-auto space-y-5">
        <div>
          <p className="px-3 mb-2 text-xs font-medium text-slate-400">
            {agentSession.isAdmin ? 'Full Access Portal' : 'Property Advisor Portal'}
          </p>
          <nav aria-label="Main navigation" className="space-y-1">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              const label =
                !agentSession.isAdmin && item.agentLabel ? item.agentLabel : item.label;
              const badgeCount =
                item.id === 'milestones'
                  ? unreadCount
                  : item.id === 'inquiries'
                    ? newInquiriesCount
                    : 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectView(item.id);
                    onCloseMobile();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-teal-300' : 'text-slate-400'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  {badgeCount > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isActive ? 'text-teal-300' : 'text-teal-700 font-semibold'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onViewPublicSite();
            }}
            className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-teal-800 hover:text-teal-950 hover:bg-teal-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Globe className="w-4 h-4 shrink-0" />
            <span>View Public Website</span>
          </button>
        </div>
      </div>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70">
        <p className="text-xs font-medium text-slate-500">
          {agentSession.isAdmin ? 'Full Access Session' : 'Property Advisor'}
        </p>
        <p className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
          {agentSession.agentName}
        </p>
        <p className="text-xs font-mono text-teal-800 mt-1 tabular-nums">
          {formatSastDateLabel(sastNow.dateStr, true)} · {sastNow.timeStr}
        </p>
        {currentPeriod && (
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Cycle · {currentPeriod.label}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
