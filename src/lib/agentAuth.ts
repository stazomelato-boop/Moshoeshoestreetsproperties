import { isMandateNotificationForAgent } from './mandateAlerts.ts';
import type {
  AgencyStore,
  Agent,
  Listing,
  PublicAgentContact,
  PublicCatalog,
  PublicListing,
} from './types.ts';

/**
 * Generates a deterministic, human-readable assigned password for an agent
 * when no custom password has been set yet (e.g. Tom Melato agent-01 -> MSP-TM01).
 */
export function generateDefaultAgentPassword(agentId: string, agentName: string): string {
  const words = agentName
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z]/g, ''))
    .filter(Boolean);

  let initials = 'AG';
  if (words.length >= 2) {
    initials = `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  } else if (words.length === 1) {
    initials = words[0].slice(0, 2).toUpperCase().padEnd(2, 'X');
  }

  const numMatch = /(\d+)/.exec(agentId);
  const suffix = numMatch
    ? numMatch[1].slice(-2).padStart(2, '0')
    : String(
        Math.abs(
          Array.from(agentId).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 99, 7),
        ),
      ).padStart(2, '0');

  return `MSP-${initials}${suffix}`;
}

export function resolveAgentPassword(agent: Pick<Agent, 'id' | 'name' | 'accessPassword'>): string {
  const custom = agent.accessPassword?.trim();
  if (custom && custom.length >= 4) {
    return custom;
  }
  return generateDefaultAgentPassword(agent.id, agent.name);
}

export function verifyAgentPassword(
  agent: Pick<Agent, 'id' | 'name' | 'accessPassword'>,
  candidatePassword: string,
): boolean {
  const expected = resolveAgentPassword(agent);
  const supplied = candidatePassword.trim();
  if (!supplied) return false;
  return supplied === expected || supplied.toUpperCase() === expected.toUpperCase();
}

const FULL_ACCESS_LEADER_NAMES = new Set([
  'tom melato',
  'grace melato',
  'samuel mohlala',
  'thandeka mkhwanazi',
]);

export function isBrokerAdminAgent(
  agent: Pick<Agent, 'role' | 'portalRole'> & { name?: string },
): boolean {
  if (agent.portalRole === 'admin') return true;
  if (agent.portalRole === 'agent') return false;
  const normalizedName = (agent.name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (FULL_ACCESS_LEADER_NAMES.has(normalizedName)) return true;
  const roleLower = agent.role.toLowerCase();
  return (
    roleLower.includes('principal') ||
    roleLower.includes('broker') ||
    roleLower.includes('admin') ||
    roleLower.includes('director')
  );
}

/**
 * Formats South African local or international phone numbers to E.164 (+27...) for tel: links.
 */
export function formatSaPhoneForTel(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+27')) return digits;
  if (digits.startsWith('27') && digits.length >= 11) return `+${digits}`;
  if (digits.startsWith('0') && digits.length >= 9) return `+27${digits.slice(1)}`;
  return digits.startsWith('+') ? digits : `+27${digits}`;
}

/**
 * Formats a South African phone number to digits-only for wa.me links (27...).
 */
export function formatSaPhoneForWhatsApp(phone: string): string {
  const tel = formatSaPhoneForTel(phone);
  return tel.replace(/[^\d]/g, '');
}

export function buildWhatsAppInquiryUrl(
  agentPhone: string,
  agentName: string,
  listing: Pick<PublicListing, 'referenceCode' | 'title' | 'suburb' | 'askingPrice'>,
): string {
  const waPhone = formatSaPhoneForWhatsApp(agentPhone);
  if (!waPhone) return '';
  const formattedPrice = `R ${Math.round(listing.askingPrice).toLocaleString('en-ZA')}`;
  const text = `Hello ${agentName}, I saw property ${listing.referenceCode} (${listing.title} in ${listing.suburb}, listed at ${formattedPrice}) on the Moshoeshoe Street Properties website. Could I please get more information or arrange a viewing?`;
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

const PUBLIC_STATUS_ORDER: Record<PublicListing['status'], number> = {
  Available: 0,
  'Under Offer': 1,
  'Sold (Pending)': 2,
};

const HIDDEN_PUBLIC_STATUSES: ReadonlySet<string> = new Set([
  'Sold',
  'Withdrawn',
  'Off-Market',
  'Mandate Cancelled',
  'Mandate Withdrawn',
]);

/**
 * Strips internal brokerage telemetry from listings and excludes Sold,
 * Withdrawn, Off-Market, Mandate Cancelled, and Mandate Withdrawn properties
 * so public visitors only see currently available or pending homes.
 */
export function toPublicListings(listings: Array<Listing | PublicListing>): PublicListing[] {
  return listings
    .filter(
      (l): l is (Listing | PublicListing) & { status: PublicListing['status'] } =>
        !HIDDEN_PUBLIC_STATUSES.has(l.status),
    )
    .map((l) => ({
      id: l.id,
      referenceCode: l.referenceCode,
      title: l.title,
      address: l.address,
      suburb: l.suburb,
      province: l.province,
      erfNumber: l.erfNumber,
      propertyType: l.propertyType,
      askingPrice: l.askingPrice,
      status: l.status,
      agentId: l.agentId,
      imageUrl: l.imageUrl,
      photos: l.photos,
      description: l.description,
      attachmentUrl: l.attachmentUrl,
      ...('propertyProfile' in l && l.propertyProfile ? { propertyProfile: l.propertyProfile } : {}),
      createdAt: l.createdAt,
    }))
    .sort((a, b) => {
      const statusDiff = PUBLIC_STATUS_ORDER[a.status] - PUBLIC_STATUS_ORDER[b.status];
      if (statusDiff !== 0) return statusDiff;
      const dateCmp = b.createdAt.localeCompare(a.createdAt);
      if (dateCmp !== 0) return dateCmp;
      const numA = Number(/^MSP-(\d+)$/i.exec(a.referenceCode.trim())?.[1] ?? 0);
      const numB = Number(/^MSP-(\d+)$/i.exec(b.referenceCode.trim())?.[1] ?? 0);
      if (numA !== numB) return numB - numA;
      const refCmp = b.referenceCode.localeCompare(a.referenceCode);
      if (refCmp !== 0) return refCmp;
      return b.id.localeCompare(a.id);
    });
}

/**
 * Strips commission rates, agency splits, revenue targets, and passwords from agents
 * so public clients only receive contact info needed to reach the listing agent.
 */
export function toPublicAgentContacts(agents: Agent[]): PublicAgentContact[] {
  return agents.map((a) => ({
    id: a.id,
    name: a.name,
    role: a.role,
    phone: a.phone,
    email: a.email,
    active: a.active,
  }));
}

export function buildPublicCatalog(store: Pick<AgencyStore, 'listings' | 'agents'>): PublicCatalog {
  return {
    listings: toPublicListings(store.listings),
    agents: toPublicAgentContacts(store.agents),
    hiddenListingIds: store.listings
      .filter((l) => HIDDEN_PUBLIC_STATUSES.has(l.status))
      .map((l) => l.id),
  };
}

/**
 * Scopes the full brokerage store to a specific logged-in agent.
 * - Admins / Principal Brokers see the complete brokerage store (including assigned passwords).
 * - Standard agents see ONLY their own profile, their own listings, their own client inquiries,
 *   their own sales, their own weekly summaries, their own calendar events, and their own alerts.
 */
export function scopeStoreForAgent(
  store: AgencyStore,
  agentId: string,
  isAdmin: boolean,
): AgencyStore {
  if (isAdmin) {
    return {
      ...store,
      agents: store.agents.map((a) => ({
        ...a,
        accessPassword: resolveAgentPassword(a),
        portalRole: isBrokerAdminAgent(a) ? 'admin' : 'agent',
      })),
      clientInquiries: store.clientInquiries ?? [],
      activityLogs: store.activityLogs ?? [],
    };
  }

  const ownAgent = store.agents.find((a) => a.id === agentId);
  const ownListings = store.listings.filter(
    (l) =>
      l.agentId === agentId ||
      Boolean(l.mandateDetails?.coListingAgentIds?.includes(agentId)),
  );
  const ownListingIds = new Set(ownListings.map((l) => l.id));
  const ownMandateNotifications = (store.notifications ?? []).filter((n) =>
    isMandateNotificationForAgent(n, agentId, store.listings),
  );

  return {
    periods: store.periods,
    agents: ownAgent
      ? [
          {
            ...ownAgent,
            accessPassword: undefined,
            portalRole: 'agent',
          },
        ]
      : [],
    listings: ownListings,
    sales: store.sales.filter((s) => s.agentId === agentId),
    milestoneRules: [],
    notifications: ownMandateNotifications,
    weeklySummaries: store.weeklySummaries.filter((ws) => ws.agentId === agentId),
    weeklySummarySchedule: store.weeklySummarySchedule,
    calendarEvents: (store.calendarEvents ?? []).filter(
      (ev) =>
        ev.agentId === agentId ||
        (ev.listingId ? ownListingIds.has(ev.listingId) : false),
    ),
    clientInquiries: (store.clientInquiries ?? []).filter(
      (inq) => inq.agentId === agentId || ownListingIds.has(inq.listingId),
    ),
    activityLogs: [],
  };
}
