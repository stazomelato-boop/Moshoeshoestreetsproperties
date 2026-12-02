import {
  Activity,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Inbox,
  LogIn,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ACTIVITY_ACTION_LABELS,
  filterActivityLogs,
  formatActivityTimestampSast,
  summarizeAgentActivity,
  type ActivityFilterCategory,
} from '../lib/activity';
import { formatCurrency } from '../lib/metrics';
import { getListingPhotos } from '../lib/photos';
import type {
  ActivityActionType,
  AgencyStore,
  Agent,
  ClientInquiryStatus,
  Listing,
} from '../lib/types';
import { InquiriesView } from './InquiriesView';
import { PropertyImage } from './PropertyImage';

interface AdvisorActivityViewProps {
  store: AgencyStore;
  selectedAgentId: string;
  onSelectAgentId: (agentId: string) => void;
  onRefresh: () => Promise<void>;
  onEditAgent: (agent: Agent) => void;
  onEditListing: (listing: Listing) => void;
  onManagePhotos: (listing: Listing) => void;
  onRecordSaleForListing: (listing: Listing) => void;
  onDeleteListing?: (listingId: string) => Promise<void>;
  onUpdateInquiryStatus: (id: string, status: ClientInquiryStatus) => Promise<void>;
  onDeleteInquiry: (id: string) => Promise<void>;
}

type IndividualTab = 'activity' | 'listings' | 'inquiries' | 'sales';

const ACTION_COLOR_MAP: Record<ActivityActionType, string> = {
  login: 'text-slate-700 bg-slate-100',
  listing_created: 'text-teal-800 bg-teal-50',
  listing_updated: 'text-sky-800 bg-sky-50',
  listing_deleted: 'text-red-700 bg-red-50',
  photos_uploaded: 'text-teal-800 bg-teal-50',
  attachments_uploaded: 'text-teal-800 bg-teal-50',
  inquiry_logged: 'text-amber-800 bg-amber-50',
  inquiry_updated: 'text-amber-800 bg-amber-50',
  inquiry_deleted: 'text-red-700 bg-red-50',
  sale_recorded: 'text-teal-900 bg-teal-100',
  payout_updated: 'text-teal-900 bg-teal-100',
  agent_updated: 'text-slate-700 bg-slate-100',
  weekly_summary: 'text-slate-700 bg-slate-100',
  calendar_event: 'text-slate-700 bg-slate-100',
};

export function AdvisorActivityView({
  store,
  selectedAgentId,
  onSelectAgentId,
  onRefresh,
  onEditAgent,
  onEditListing,
  onManagePhotos,
  onRecordSaleForListing,
  onDeleteListing,
  onUpdateInquiryStatus,
  onDeleteInquiry,
}: AdvisorActivityViewProps) {
  const [advisorSearch, setAdvisorSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [category, setCategory] = useState<ActivityFilterCategory>('ALL');
  const [individualTab, setIndividualTab] = useState<IndividualTab>('activity');
  const [refreshing, setRefreshing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const allLogs = store.activityLogs ?? [];

  const advisorSummaries = useMemo(() => {
    const map = new Map<string, ReturnType<typeof summarizeAgentActivity>>();
    for (const agent of store.agents) {
      map.set(agent.id, summarizeAgentActivity(agent.id, store));
    }
    return map;
  }, [store]);

  const filteredAdvisors = useMemo(() => {
    const q = advisorSearch.trim().toLowerCase();
    return store.agents.filter((a) => {
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q)
      );
    });
  }, [store.agents, advisorSearch]);

  const selectedAgent = useMemo(
    () =>
      selectedAgentId === 'ALL'
        ? null
        : store.agents.find((a) => a.id === selectedAgentId) ?? null,
    [store.agents, selectedAgentId],
  );

  const selectedOverview = useMemo(
    () =>
      selectedAgent ? advisorSummaries.get(selectedAgent.id) ?? null : null,
    [selectedAgent, advisorSummaries],
  );

  const filteredLogs = useMemo(
    () =>
      filterActivityLogs(
        selectedOverview ? selectedOverview.logs : allLogs,
        {
          agentId: selectedAgent ? selectedAgent.id : 'ALL',
          category,
          query: logSearch,
        },
      ),
    [selectedOverview, allLogs, selectedAgent, category, logSearch],
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Individual Advisor Activity &amp; Full Oversight
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitor every login, listing addition, edit, house photo upload, client inquiry, and
            sale across every individual on the team in real time.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {allLogs.length} logged event{allLogs.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh Activity'}</span>
          </button>
        </div>
      </div>

      {/* Main 2-column oversight workspace: Individual Picker (left) + Selected Dossier / Team Feed (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Every Individual Advisor */}
        <aside
          aria-label="Select individual advisor"
          className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="p-3.5 border-b border-slate-200 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={advisorSearch}
                onChange={(e) => setAdvisorSearch(e.target.value)}
                placeholder="Find individual advisor..."
                aria-label="Search individual advisor"
                className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectAgentId('ALL');
                setCategory('ALL');
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                selectedAgentId === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span>All Advisors (Live Feed)</span>
              </span>
              <span className="font-mono tabular-nums opacity-80">{allLogs.length}</span>
            </button>
          </div>

          <div className="max-h-[640px] overflow-y-auto divide-y divide-slate-100">
            {filteredAdvisors.map((agent) => {
              const info = advisorSummaries.get(agent.id);
              const isSelected = selectedAgentId === agent.id;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => {
                    onSelectAgentId(agent.id);
                    setIndividualTab('activity');
                    setCategory('ALL');
                  }}
                  className={`w-full text-left px-3.5 py-3 transition-colors ${
                    isSelected
                      ? 'bg-teal-50/80 border-l-2 border-teal-700'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-sm font-medium truncate ${
                        isSelected ? 'text-teal-950' : 'text-slate-900'
                      }`}
                    >
                      {agent.name}
                    </p>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      {info?.listings.length ?? 0}L · {info?.totalActions ?? 0}A
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {agent.role}
                    {agent.portalRole === 'admin' ? ' · Full Access' : ''}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 truncate">
                    {info?.lastActivityAt
                      ? `Last active: ${formatActivityTimestampSast(info.lastActivityAt)}`
                      : 'No logged actions yet'}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right column: Individual Dossier OR All-Advisors Live Feed */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-5 min-w-0">
          {selectedAgent && selectedOverview ? (
            <>
              {/* Individual Summary Banner */}
              <section
                aria-label={`Activity dossier for ${selectedAgent.name}`}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg font-semibold text-slate-900">
                        {selectedAgent.name}
                      </h3>
                      <span
                        className={`text-xs font-medium ${
                          selectedAgent.portalRole === 'admin'
                            ? 'text-teal-800'
                            : 'text-slate-500'
                        }`}
                      >
                        ·{' '}
                        {selectedAgent.portalRole === 'admin'
                          ? 'Full Access'
                          : 'Property Advisor (Listings & Performance)'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {selectedAgent.role}
                      {selectedAgent.phone ? ` · ${selectedAgent.phone}` : ''}
                      {selectedAgent.email ? ` · ${selectedAgent.email}` : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onEditAgent(selectedAgent)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap self-start"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Profile &amp; Password</span>
                  </button>
                </div>

                {/* Individual KPI Strip */}
                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                  <div className="bg-slate-50/80 rounded-lg p-3">
                    <dt className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                      <LogIn className="w-3 h-3 text-teal-700" />
                      <span>Last Login</span>
                    </dt>
                    <dd className="text-xs font-mono font-medium text-slate-900 mt-1">
                      {selectedOverview.lastLoginAt
                        ? formatActivityTimestampSast(selectedOverview.lastLoginAt)
                        : 'Not yet signed in'}
                    </dd>
                  </div>

                  <div className="bg-slate-50/80 rounded-lg p-3">
                    <dt className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                      <Building2 className="w-3 h-3 text-teal-700" />
                      <span>Listings &amp; Photos</span>
                    </dt>
                    <dd className="text-xs font-mono font-semibold text-slate-900 mt-1 tabular-nums">
                      {selectedOverview.listings.length} listing
                      {selectedOverview.listings.length === 1 ? '' : 's'} ·{' '}
                      {selectedOverview.totalPhotos} photo
                      {selectedOverview.totalPhotos === 1 ? '' : 's'}
                    </dd>
                  </div>

                  <div className="bg-slate-50/80 rounded-lg p-3">
                    <dt className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                      <Inbox className="w-3 h-3 text-teal-700" />
                      <span>Client Inquiries</span>
                    </dt>
                    <dd className="text-xs font-mono font-semibold text-slate-900 mt-1 tabular-nums">
                      {selectedOverview.inquiries.length} total (
                      {selectedOverview.inquiries.filter((i) => i.status === 'New').length} new)
                    </dd>
                  </div>

                  <div className="bg-slate-50/80 rounded-lg p-3">
                    <dt className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                      <Activity className="w-3 h-3 text-teal-700" />
                      <span>Logged Actions</span>
                    </dt>
                    <dd className="text-xs font-mono font-semibold text-slate-900 mt-1 tabular-nums">
                      {selectedOverview.totalActions} recorded
                    </dd>
                  </div>
                </dl>

                {/* Individual Sub-Tabs */}
                <div
                  role="tablist"
                  aria-label={`${selectedAgent.name} records`}
                  className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
                >
                  {(
                    [
                      {
                        id: 'activity',
                        label: `Website Activity (${selectedOverview.logs.length})`,
                      },
                      {
                        id: 'listings',
                        label: `Listings (${selectedOverview.listings.length})`,
                      },
                      {
                        id: 'inquiries',
                        label: `Client Inquiries (${selectedOverview.inquiries.length})`,
                      },
                      {
                        id: 'sales',
                        label: `Sales (${selectedOverview.sales.length})`,
                      },
                    ] as Array<{ id: IndividualTab; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={individualTab === tab.id}
                      onClick={() => setIndividualTab(tab.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        individualTab === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* Individual Tab 1: Website Activity */}
              {individualTab === 'activity' && (
                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder={`Search ${selectedAgent.name}'s actions...`}
                        className="w-full h-8 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                    </div>
                    <select
                      aria-label="Filter activity type"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as ActivityFilterCategory)}
                      className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                    >
                      <option value="ALL">All Actions</option>
                      <option value="login">Logins</option>
                      <option value="listings">Listings Added / Edited</option>
                      <option value="photos">House Photos Uploaded</option>
                      <option value="inquiries">Client Inquiries</option>
                      <option value="sales">Sales &amp; Payouts</option>
                    </select>
                  </div>

                  {filteredLogs.length === 0 ? (
                    <div className="p-10 text-center space-y-1">
                      <p className="text-sm font-medium text-slate-800">
                        No logged website actions yet for {selectedAgent.name}
                      </p>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        As soon as {selectedAgent.name} signs in, adds or edits a listing, uploads
                        house photos, or updates an inquiry, every action appears here with exact
                        timestamps and change details.
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {filteredLogs.map((log) => (
                        <li
                          key={log.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2 hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 text-[11px] font-medium rounded ${ACTION_COLOR_MAP[log.action]}`}
                              >
                                {ACTIVITY_ACTION_LABELS[log.action]}
                              </span>
                              {log.targetListingRef && (
                                <span className="font-mono text-xs font-semibold text-slate-700">
                                  {log.targetListingRef}
                                </span>
                              )}
                              {log.actorAgentId !== selectedAgent.id && (
                                <span className="text-[11px] text-slate-500">
                                  by {log.actorName}
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-medium text-slate-900">{log.summary}</p>
                            {log.details && (
                              <p className="text-xs text-slate-600">{log.details}</p>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums whitespace-nowrap shrink-0 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span>{formatActivityTimestampSast(log.createdAt)}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {/* Individual Tab 2: Their Listings */}
              {individualTab === 'listings' && (
                <section className="space-y-4">
                  {selectedOverview.listings.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                      <p className="text-sm font-medium text-slate-800">
                        {selectedAgent.name} has no property listings yet
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Any house added by {selectedAgent.name} will appear here immediately.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {selectedOverview.listings.map((listing) => {
                        const photoCount = getListingPhotos(listing).length;
                        return (
                          <article
                            key={listing.id}
                            className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                          >
                            <div className="aspect-[16/10] w-full bg-slate-100 border-b border-slate-200 overflow-hidden">
                              <PropertyImage
                                src={listing.imageUrl}
                                alt={listing.title}
                                className="w-full h-full"
                              />
                            </div>
                            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                              <div>
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-mono text-slate-500">
                                    {listing.referenceCode} · {listing.propertyType}
                                  </span>
                                  <span className="font-medium text-teal-800">
                                    {listing.status}
                                  </span>
                                </div>
                                <h4 className="font-display text-sm font-semibold text-slate-900 mt-1">
                                  {listing.title}
                                </h4>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {listing.suburb}
                                  {listing.province ? ` · ${listing.province}` : ''}
                                </p>
                                <p className="font-mono text-base font-semibold text-slate-900 mt-2 tabular-nums">
                                  {formatCurrency(listing.askingPrice)}
                                </p>
                                <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                                  {listing.inquiries} inquiries · {listing.viewings} viewings ·{' '}
                                  {listing.daysOnMarket}d on market · {photoCount} photo
                                  {photoCount === 1 ? '' : 's'}
                                </p>
                              </div>

                              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onEditListing(listing)}
                                    className="h-7 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onManagePhotos(listing)}
                                    className="h-7 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                                  >
                                    <Camera className="w-3 h-3 text-teal-700" />
                                    <span>Photos ({photoCount})</span>
                                  </button>
                                  {listing.status !== 'Sold' && onDeleteListing && (
                                    confirmDeleteId === listing.id ? (
                                      <>
                                        <button
                                          type="button"
                                          disabled={deletingId === listing.id}
                                          onClick={async () => {
                                            setDeletingId(listing.id);
                                            try {
                                              await onDeleteListing(listing.id);
                                            } finally {
                                              setDeletingId(null);
                                              setConfirmDeleteId(null);
                                            }
                                          }}
                                          aria-label={`Confirm remove ${listing.title}`}
                                          className="h-7 px-2 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50"
                                        >
                                          {deletingId === listing.id ? 'Removing...' : 'Confirm'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteId(null)}
                                          className="h-7 px-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                                        >
                                          Cancel
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(listing.id)}
                                        aria-label={`Remove ${listing.title}`}
                                        className="h-7 px-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 bg-white border border-slate-200 rounded-md hover:text-red-700 hover:border-red-200 hover:bg-red-50"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                        <span>Remove</span>
                                      </button>
                                    )
                                  )}
                                </div>
                                {listing.status !== 'Sold' && (
                                  <button
                                    type="button"
                                    onClick={() => onRecordSaleForListing(listing)}
                                    className="h-7 px-2.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
                                  >
                                    Close Sale
                                  </button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Individual Tab 3: Their Client Inquiries */}
              {individualTab === 'inquiries' && (
                <InquiriesView
                  inquiries={selectedOverview.inquiries}
                  isAdmin={true}
                  onUpdateStatus={onUpdateInquiryStatus}
                  onDeleteInquiry={onDeleteInquiry}
                />
              )}

              {/* Individual Tab 4: Their Sales & Payouts */}
              {individualTab === 'sales' && (
                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {selectedOverview.sales.length === 0 ? (
                    <div className="p-10 text-center">
                      <CreditCard className="w-5 h-5 text-slate-400 mx-auto mb-2" />
                      <p className="text-sm font-medium text-slate-800">
                        No closed sales recorded yet for {selectedAgent.name}
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                            <th className="py-2.5 px-4">Property &amp; Date</th>
                            <th className="py-2.5 px-3 text-right">Sale Price</th>
                            <th className="py-2.5 px-3 text-right">Agent Payout</th>
                            <th className="py-2.5 px-4 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedOverview.sales.map((sale) => (
                            <tr key={sale.id}>
                              <td className="py-3 px-4">
                                <p className="font-medium text-slate-900">{sale.listingTitle}</p>
                                <p className="text-xs text-slate-500 font-mono">
                                  {sale.saleDate} · {sale.daysToSell}d to close
                                </p>
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums">
                                {formatCurrency(sale.salePrice)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-medium tabular-nums">
                                {formatCurrency(sale.agentPayout)}
                              </td>
                              <td className="py-3 px-4 text-right text-xs font-semibold text-teal-800">
                                {sale.payoutStatus}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </>
          ) : (
            /* All Advisors Live Activity Feed */
            <section
              aria-label="Live activity feed across all advisors"
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-teal-700" />
                    <span>All Advisors — Live Activity Trail</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Click any advisor on the left to inspect all of their individual listings,
                    inquiries, sales, and actions.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Search activity..."
                      className="h-8 pl-8 pr-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 w-44"
                    />
                  </div>
                  <select
                    aria-label="Filter team activity type"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ActivityFilterCategory)}
                    className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                  >
                    <option value="ALL">All Actions</option>
                    <option value="login">Logins</option>
                    <option value="listings">Listings Added / Edited</option>
                    <option value="photos">House Photos Uploaded</option>
                    <option value="inquiries">Client Inquiries</option>
                    <option value="sales">Sales &amp; Payouts</option>
                  </select>
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="p-12 text-center space-y-1.5">
                  <CheckCircle2 className="w-5 h-5 text-teal-700 mx-auto" />
                  <p className="text-sm font-medium text-slate-800">
                    Activity tracking is live
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Every sign-in, listing created or updated, house photo uploaded, inquiry
                    action, and sale across all 26 advisors is automatically recorded here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {filteredLogs.map((log) => (
                    <li
                      key={log.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectAgentId(log.actorAgentId);
                              setIndividualTab('activity');
                            }}
                            className="text-xs font-semibold text-slate-900 hover:text-teal-800 hover:underline"
                          >
                            {log.actorName}
                          </button>
                          <span className="text-[11px] text-slate-400">· {log.actorRole}</span>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded ${ACTION_COLOR_MAP[log.action]}`}
                          >
                            {ACTIVITY_ACTION_LABELS[log.action]}
                          </span>
                          {log.targetListingRef && (
                            <span className="font-mono text-xs font-semibold text-slate-700">
                              {log.targetListingRef}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-900">{log.summary}</p>
                        {log.details && (
                          <p className="text-xs text-slate-600">{log.details}</p>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums whitespace-nowrap shrink-0 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{formatActivityTimestampSast(log.createdAt)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
