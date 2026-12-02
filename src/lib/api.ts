import type {
  AgencyStore,
  Agent,
  AgentSession,
  CalendarEvent,
  CalendarEventType,
  ClientInquiry,
  ClientInquiryStatus,
  Listing,
  ListingAttachment,
  ListingMandateDetails,
  ListingPropertyProfile,
  MilestoneNotification,
  MilestoneRule,
  PayoutStatus,
  PropertyStatus,
  PropertyType,
  PublicCatalog,
  Sale,
} from './types';

const SESSION_STORAGE_KEY = 'msp_agent_session_v1';

let activeAgentToken: string | null = null;

export function getStoredAgentSession(): AgentSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AgentSession;
    if (parsed?.token && parsed?.agentId) {
      activeAgentToken = parsed.token;
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredAgentSession(session: AgentSession | null): void {
  activeAgentToken = session?.token ?? null;
  try {
    if (session) {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options?.headers as Record<string, string> | undefined),
  };
  if (activeAgentToken) {
    headers['x-agent-token'] = activeAgentToken;
  }

  const res = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) message = payload.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

// ── Public Client Endpoints ──────────────────────────────────────────────────

export function fetchPublicCatalog(): Promise<PublicCatalog> {
  return requestJson<PublicCatalog>('/api/public/catalog');
}

export function submitClientInquiry(payload: {
  listingId: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  message: string;
}): Promise<{
  inquiry: {
    id: string;
    listingRef: string;
    agentName: string;
    createdAt: string;
  };
}> {
  return requestJson('/api/public/inquiries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ── Agent Assigned-Password Authentication ───────────────────────────────────

export function agentLogin(payload: {
  agentId: string;
  password: string;
}): Promise<{ session: AgentSession }> {
  return requestJson('/api/auth/agent-login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchAgentSession(): Promise<{ session: AgentSession }> {
  return requestJson('/api/auth/session');
}

// ── Authenticated Agent Portal Endpoints ─────────────────────────────────────

export function fetchWorkspace(): Promise<AgencyStore> {
  return requestJson<AgencyStore>('/api/workspace');
}

export function createPeriod(payload: {
  id: string;
  label: string;
  rangeLabel: string;
  teamTargetVolume: number;
}): Promise<AgencyStore> {
  return requestJson<AgencyStore>('/api/periods', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createListing(payload: {
  id?: string;
  referenceCode?: string;
  createdAt?: string;
  title: string;
  address: string;
  suburb: string;
  province?: string;
  erfNumber?: string;
  propertyType: PropertyType;
  askingPrice: number;
  agentId: string;
  imageUrl: string;
  photos?: string[];
  description?: string;
  attachmentUrl?: string;
  attachments?: ListingAttachment[];
  periodId: string;
  inquiries: number;
  viewings: number;
  daysOnMarket: number;
  status: PropertyStatus;
  statusDates?: Listing['statusDates'];
  propertyProfile?: ListingPropertyProfile;
  mandateDetails?: ListingMandateDetails;
}): Promise<{ listing: Listing; store: AgencyStore }> {
  return requestJson('/api/listings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function generateListingCopy(payload: {
  title?: string;
  suburb?: string;
  province?: string;
  propertyType?: string;
  askingPrice?: number;
  propertyProfile?: ListingPropertyProfile;
}): Promise<{ heading: string; description: string }> {
  return requestJson('/api/ai/generate-listing-copy', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function uploadListingPhotos(
  files: Array<{ filename: string; dataUrl: string }>,
): Promise<{ urls: string[] }> {
  return requestJson('/api/uploads/listing-photos', {
    method: 'POST',
    body: JSON.stringify({ files }),
  });
}

export function uploadListingAttachments(
  files: Array<{ filename: string; dataUrl: string }>,
): Promise<{ attachments: ListingAttachment[] }> {
  return requestJson('/api/uploads/listing-attachments', {
    method: 'POST',
    body: JSON.stringify({ files }),
  });
}

export async function fetchAuthenticatedAttachmentBlob(url: string): Promise<Blob> {
  const headers: Record<string, string> = {};
  if (activeAgentToken) {
    headers['x-agent-token'] = activeAgentToken;
  }
  const res = await fetch(url, {
    cache: 'no-store',
    headers,
  });
  if (!res.ok) {
    let message = `Unable to download attachment (${res.status})`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) message = payload.error;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(message);
  }
  return res.blob();
}

export function updateListing(
  id: string,
  payload: Partial<Listing>,
): Promise<{ listing: Listing; store: AgencyStore }> {
  return requestJson(`/api/listings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteListing(id: string): Promise<{ store: AgencyStore }> {
  return requestJson(`/api/listings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function createAgent(payload: {
  name: string;
  role: string;
  email: string;
  phone: string;
  ffcNumber?: string;
  commissionRatePct: number;
  agencySplitPct: number;
  periodTargetVolume: number;
  accessPassword?: string;
  portalRole?: 'admin' | 'agent';
}): Promise<{ agent: Agent; store: AgencyStore }> {
  return requestJson('/api/agents', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAgent(
  id: string,
  payload: Partial<Agent>,
): Promise<{ agent: Agent; store: AgencyStore }> {
  return requestJson(`/api/agents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function updateInquiryStatus(
  id: string,
  status: ClientInquiryStatus,
): Promise<{ inquiry: ClientInquiry; store: AgencyStore }> {
  return requestJson(`/api/inquiries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function deleteInquiry(id: string): Promise<{ store: AgencyStore }> {
  return requestJson(`/api/inquiries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function recordSale(payload: {
  listingId: string;
  agentId: string;
  salePrice: number;
  commissionRatePct: number;
  agencySplitPct: number;
  saleDate: string;
  periodId: string;
  daysToSell: number;
  notes?: string;
}): Promise<{
  sale: Sale;
  notificationsTriggered: MilestoneNotification[];
  store: AgencyStore;
}> {
  return requestJson('/api/sales', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateSalePayout(
  id: string,
  payoutStatus: PayoutStatus,
  payoutRef?: string,
): Promise<{ sale: Sale; store: AgencyStore }> {
  return requestJson(`/api/sales/${encodeURIComponent(id)}/payout`, {
    method: 'PATCH',
    body: JSON.stringify({ payoutStatus, payoutRef }),
  });
}

export function createMilestoneRule(payload: {
  title: string;
  description: string;
  triggerType: MilestoneRule['triggerType'];
  threshold: number;
  incentiveNote: string;
}): Promise<{ rule: MilestoneRule; store: AgencyStore }> {
  return requestJson('/api/milestones', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateMilestoneRule(
  id: string,
  payload: Partial<MilestoneRule>,
): Promise<{ rule: MilestoneRule; store: AgencyStore }> {
  return requestJson(`/api/milestones/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function markNotificationRead(
  id: string,
): Promise<{ notification: MilestoneNotification; store: AgencyStore }> {
  return requestJson(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
  });
}

export function markAllNotificationsRead(): Promise<{ store: AgencyStore }> {
  return requestJson('/api/notifications/mark-all-read', {
    method: 'POST',
  });
}

export function publishWeeklySummary(payload: {
  periodId: string;
  agentId: string;
  weekEnding: string;
  entries: Array<{
    listingId: string;
    inquiries: number;
    viewings: number;
    daysOnMarket: number;
  }>;
  notes?: string;
}): Promise<{ count: number; store: AgencyStore }> {
  return requestJson('/api/weekly-summaries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateWeeklySummarySchedule(payload: {
  enabled?: boolean;
  dayOfWeek?: number;
}): Promise<{ store: AgencyStore }> {
  return requestJson('/api/weekly-summary-schedule', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function createCalendarEvent(payload: {
  title: string;
  date: string;
  time: string;
  type: CalendarEventType;
  listingId?: string;
  agentId?: string;
  notes?: string;
}): Promise<{ event: CalendarEvent; store: AgencyStore }> {
  return requestJson('/api/calendar-events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCalendarEvent(
  id: string,
  payload: Partial<CalendarEvent>,
): Promise<{ event: CalendarEvent; store: AgencyStore }> {
  return requestJson(`/api/calendar-events/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteCalendarEvent(id: string): Promise<{ store: AgencyStore }> {
  return requestJson(`/api/calendar-events/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function hydrateServerFromCloud(payload: {
  listings?: Listing[];
  agents?: Agent[];
  periods?: AgencyStore['periods'];
  sales?: Sale[];
  milestoneRules?: MilestoneRule[];
  notifications?: MilestoneNotification[];
  weeklySummaries?: AgencyStore['weeklySummaries'];
  calendarEvents?: CalendarEvent[];
  weeklySummarySchedule?: AgencyStore['weeklySummarySchedule'];
  deletedListingIds?: string[];
}): Promise<{ changed: boolean; store: AgencyStore }> {
  return requestJson('/api/sync/hydrate-cloud', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
