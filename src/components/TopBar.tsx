import { Bell, CalendarDays, Cloud, Globe, LogOut, Menu, Plus } from 'lucide-react';
import { formatSastDateLabel, getSastDateParts } from '../lib/metrics';
import type { AgentSession, ReportingPeriod } from '../lib/types';
import { CompanyLogo } from './CompanyLogo';
import type { NavView } from './Sidebar';

interface TopBarUser {
  displayName: string | null;
  email: string | null;
}

interface TopBarProps {
  activeView: NavView;
  periods: ReportingPeriod[];
  selectedPeriodId: string;
  onChangePeriod: (periodId: string) => void;
  unreadNotifications: number;
  urgentMandateCount?: number;
  onOpenNotifications: () => void;
  onOpenCalendar: () => void;
  onPrimaryAction: () => void;
  onOpenMobileNav: () => void;
  now: Date;
  agentSession: AgentSession;
  onViewPublicSite: () => void;
  onAgentLogout: () => void;
  cloudUser: TopBarUser | null;
  authBusy: boolean;
  onConnectCloud: () => void;
  onDisconnectCloud: () => void;
}

const VIEW_LABELS: Record<NavView, string> = {
  overview: 'Overview & Performance',
  listings: 'Property Listings',
  activity: 'Advisor Activity & Oversight',
  inquiries: 'Client Inquiries',
  agents: 'Agent Roster & Passwords',
  sales: 'Sales & Commission Payouts',
  milestones: 'Milestones & Automated Alerts',
  calendar: 'Agency Calendar',
  history: 'Period History',
};

export function TopBar({
  activeView,
  periods,
  selectedPeriodId,
  onChangePeriod,
  unreadNotifications,
  urgentMandateCount = 0,
  onOpenNotifications,
  onOpenCalendar,
  onPrimaryAction,
  onOpenMobileNav,
  now,
  agentSession,
  onViewPublicSite,
  onAgentLogout,
  cloudUser,
  authBusy,
  onConnectCloud,
  onDisconnectCloud,
}: TopBarProps) {
  const sast = getSastDateParts(now);
  const viewTitle =
    !agentSession.isAdmin && activeView === 'overview'
      ? 'My Performance'
      : !agentSession.isAdmin && activeView === 'listings'
        ? 'My Listings'
        : !agentSession.isAdmin && activeView === 'calendar'
          ? 'My Calendar'
          : !agentSession.isAdmin && activeView === 'history'
            ? 'My History'
            : VIEW_LABELS[activeView];

  const primaryLabel = !agentSession.isAdmin
    ? 'New Listing'
    : activeView === 'listings' || activeView === 'inquiries' || activeView === 'activity'
      ? 'New Listing'
      : activeView === 'agents'
        ? 'Add Agent'
        : activeView === 'milestones'
          ? 'New Rule'
          : 'Record Sale';

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <CompanyLogo className="hidden md:block lg:hidden w-[132px]" />
          <span className="hidden xl:inline text-slate-500 whitespace-nowrap">
            {agentSession.agentName}
          </span>
          <span className="hidden xl:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <h1 className="font-display text-sm sm:text-base font-semibold text-slate-900 truncate">
            {viewTitle}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenCalendar}
          aria-label="Open real-time SAST calendar"
          className="hidden 2xl:inline-flex items-center gap-1.5 h-9 px-3 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors tabular-nums whitespace-nowrap shrink-0"
        >
          <CalendarDays className="w-3.5 h-3.5 text-teal-700" strokeWidth={1.75} />
          <span>{formatSastDateLabel(sast.dateStr, false)}</span>
          <span className="text-slate-400">·</span>
          <span>{sast.shortTimeStr} SAST</span>
        </button>

        <label htmlFor="reporting-period-select" className="sr-only">
          Reporting period
        </label>
        <select
          id="reporting-period-select"
          value={selectedPeriodId}
          onChange={(e) => onChangePeriod(e.target.value)}
          className="h-9 max-w-[88px] sm:max-w-none px-1.5 sm:px-3 text-xs sm:text-sm font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
        >
          {periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} ({p.rangeLabel})
            </option>
          ))}
          <option value="ALL">All Periods ({sast.year} YTD)</option>
        </select>

        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label={
            agentSession.isAdmin
              ? `Open alerts and notifications (${unreadNotifications} unread)`
              : `Open mandate renewal alerts (${unreadNotifications} unread)`
          }
          className={`relative h-9 px-2 sm:px-2.5 inline-flex items-center gap-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            urgentMandateCount > 0
              ? 'text-rose-800 bg-rose-50 border-rose-200 hover:bg-rose-100'
              : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Bell
            className={`w-4 h-4 ${
              urgentMandateCount > 0 ? 'text-rose-600' : 'text-slate-600'
            }`}
            strokeWidth={1.75}
          />
          {unreadNotifications > 0 && (
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                urgentMandateCount > 0 ? 'text-rose-700' : 'text-teal-700'
              }`}
            >
              ({unreadNotifications})
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onViewPublicSite}
          aria-label="View public client website"
          className="hidden sm:inline-flex h-9 px-2.5 items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Globe className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          <span>Public Site</span>
        </button>

        <button
          type="button"
          disabled={authBusy}
          onClick={cloudUser ? onDisconnectCloud : onConnectCloud}
          aria-label={cloudUser ? 'Cloud Save connected' : 'Enable permanent Cloud Save with Google'}
          title={
            cloudUser
              ? `Permanent Cloud Save active (${cloudUser.email ?? 'Google'}) — click to disconnect`
              : 'Sign in with Google once to save listings and photos permanently to the cloud'
          }
          className={`hidden md:inline-flex h-9 px-2.5 items-center gap-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
            cloudUser
              ? 'text-teal-900 bg-teal-50 border-teal-200 hover:bg-teal-100'
              : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Cloud className="w-3.5 h-3.5 shrink-0" />
          <span>{cloudUser ? 'Cloud Save On' : 'Cloud Save'}</span>
        </button>

        <button
          type="button"
          onClick={onAgentLogout}
          aria-label={`Log out ${agentSession.agentName}`}
          className="h-9 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5 text-slate-500 shrink-0" strokeWidth={1.75} />
          <span className="hidden sm:inline">Log Out</span>
        </button>

        <button
          type="button"
          onClick={onPrimaryAction}
          className="h-9 px-2.5 sm:px-3.5 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" strokeWidth={2} />
          <span>{primaryLabel}</span>
        </button>
      </div>
    </header>
  );
}
