export type PropertyStatus =
  | 'Available'
  | 'Under Offer'
  | 'Sold (Pending)'
  | 'Sold'
  | 'Withdrawn'
  | 'Mandate Cancelled'
  | 'Mandate Withdrawn'
  | 'Off-Market';

export const NON_PUBLIC_PROPERTY_STATUSES: ReadonlySet<PropertyStatus> = new Set([
  'Sold',
  'Withdrawn',
  'Off-Market',
  'Mandate Cancelled',
  'Mandate Withdrawn',
]);

export type PublicPropertyStatus = Exclude<
  PropertyStatus,
  'Sold' | 'Withdrawn' | 'Off-Market' | 'Mandate Cancelled' | 'Mandate Withdrawn'
>;

export interface ListingStatusDates {
  soldDate?: string;
  soldPendingDate?: string;
  withdrawnDate?: string;
  offMarketDate?: string;
  mandateWithdrawnDate?: string;
  mandateCancelledDate?: string;
}

export type PropertyType = 'Residential' | 'Townhouse' | 'Commercial' | 'Estate' | 'Vacant Land';

export type SouthAfricanProvince =
  | 'Free State'
  | 'Gauteng'
  | 'Western Cape'
  | 'KwaZulu-Natal'
  | 'Eastern Cape'
  | 'Limpopo'
  | 'Mpumalanga'
  | 'North West'
  | 'Northern Cape';

export const SA_PROVINCES: SouthAfricanProvince[] = [
  'Free State',
  'Gauteng',
  'Western Cape',
  'KwaZulu-Natal',
  'Eastern Cape',
  'Limpopo',
  'Mpumalanga',
  'North West',
  'Northern Cape',
];

export type PayoutStatus = 'Pending' | 'Approved' | 'Paid';

export type MilestoneTriggerType =
  | 'AGENT_VOLUME_TARGET'
  | 'AGENT_SALES_COUNT'
  | 'FAST_CLOSE'
  | 'TEAM_PERIOD_TARGET'
  | 'SINGLE_DEAL_THRESHOLD';

export type NotificationTriggerType = MilestoneTriggerType | 'MANDATE_EXPIRY';

export interface ReportingPeriod {
  id: string;
  label: string;
  rangeLabel: string;
  teamTargetVolume: number;
  isCurrent?: boolean;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  ffcNumber?: string;
  commissionRatePct: number;
  agencySplitPct: number;
  periodTargetVolume: number;
  active: boolean;
  joinedAt: string;
  accessPassword?: string;
  portalRole?: 'admin' | 'agent';
}

export interface PublicAgentContact {
  id: string;
  name: string;
  role: string;
  phone: string;
  email: string;
  active: boolean;
}

export interface ListingRoomItem {
  id: string;
  roomType: string;
  count: number;
  options: string[];
  description?: string;
}

export interface ListingFeatureItem {
  id: string;
  featureType: string;
  options: string[];
  description?: string;
}

export interface ListingFeatureImpressions {
  kitchens?: number;
  bathrooms?: number;
  gardens?: number;
  improvement?: number;
}

export interface ListingSyndication {
  portals: string[];
  property24Ref?: string;
  privatePropertyRef?: string;
}

export interface ListingPropertyProfile {
  mandateType?: 'Sale' | 'Rental' | 'Commercial Sale' | 'Commercial Rental' | 'Development';
  branch?: string;
  propertySubType?: string;
  ownershipType?: 'Full & Free Title' | 'Sectional Title' | 'Share Block' | 'Life Rights' | 'Leasehold';
  erfSize?: number;
  erfSizeUnit?: 'm²' | 'ha';
  floorSize?: number;
  floorSizeUnit?: 'm²';
  portion?: string;
  zoning?: string;
  development?: string;
  city?: string;
  country?: string;
  postalCode?: string;
  occupationDate?: string;

  onMarketSince?: string;
  monthlyRatesAndTaxes?: number;
  monthlyLevies?: number;
  specialLevies?: number;
  showReducedBanner?: boolean;
  priceOnApplication?: boolean;
  onAuction?: boolean;
  noTransferDuty?: boolean;

  furnished?: 'Unfurnished' | 'Semi-Furnished' | 'Fully Furnished';
  petsAllowed?: 'Yes' | 'No' | 'Negotiable' | 'Cats Only' | 'Dogs Only' | 'With Permission';
  internetAccess?: string[];
  borehole?: boolean;
  backupBatteryInverter?: boolean;
  gasGeyser?: boolean;
  solarGeyser?: boolean;
  solarPanels?: boolean;
  waterTanks?: boolean;

  generator?: string;
  pricePerParkingBay?: number;
  backupWaterSupply?: string;
  nearbyPublicTransport?: string[];
  wheelchairAccessible?: 'Yes' | 'No' | 'Partial';

  rooms?: ListingRoomItem[];
  externalFeatures?: ListingFeatureItem[];
  generalFeatures?: ListingFeatureItem[];
  impressions?: ListingFeatureImpressions;
  syndication?: ListingSyndication;
}

export interface ListingContactPerson {
  id: string;
  fullName: string;
  role: string;
  email?: string;
  mobile?: string;
}

export interface ListingMandateDetails {
  mandateSignedDate?: string;
  mandateExpiryDate?: string;
  source?: string;
  mandateAgreement?: 'Sole' | 'Open' | 'Dual' | 'Joint' | 'Exclusive';
  soleMandateStartDate?: string;
  soleMandateEndDate?: string;
  contacts?: ListingContactPerson[];
  coListingAgentIds?: string[];
}

export interface PublicListing {
  id: string;
  referenceCode: string;
  title: string;
  address: string;
  suburb: string;
  province?: SouthAfricanProvince;
  erfNumber?: string;
  propertyType: PropertyType;
  askingPrice: number;
  status: PublicPropertyStatus;
  agentId: string;
  imageUrl: string;
  photos?: string[];
  description?: string;
  attachmentUrl?: string;
  propertyProfile?: ListingPropertyProfile;
  createdAt: string;
}

export interface PublicCatalog {
  listings: PublicListing[];
  agents: PublicAgentContact[];
  hiddenListingIds?: string[];
}

export type ClientInquiryStatus = 'New' | 'Contacted' | 'Closed';

export interface ClientInquiry {
  id: string;
  listingId: string;
  listingRef: string;
  listingTitle: string;
  agentId: string;
  agentName: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  message: string;
  status: ClientInquiryStatus;
  createdAt: string;
}

export type ActivityActionType =
  | 'login'
  | 'listing_created'
  | 'listing_updated'
  | 'listing_deleted'
  | 'photos_uploaded'
  | 'attachments_uploaded'
  | 'inquiry_logged'
  | 'inquiry_updated'
  | 'inquiry_deleted'
  | 'sale_recorded'
  | 'payout_updated'
  | 'agent_updated'
  | 'weekly_summary'
  | 'calendar_event';

export interface AgentActivityLog {
  id: string;
  actorAgentId: string;
  actorName: string;
  actorRole: string;
  action: ActivityActionType;
  summary: string;
  details?: string;
  targetListingId?: string;
  targetListingRef?: string;
  targetAgentId?: string;
  createdAt: string;
}

export interface AgentSession {
  token: string;
  agentId: string;
  agentName: string;
  role: string;
  isAdmin: boolean;
}

export interface ListingAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedAt: string;
}

export interface Listing {
  id: string;
  referenceCode: string;
  title: string;
  address: string;
  suburb: string;
  province?: SouthAfricanProvince;
  erfNumber?: string;
  propertyType: PropertyType;
  askingPrice: number;
  status: PropertyStatus;
  statusDates?: ListingStatusDates;
  agentId: string;
  daysOnMarket: number;
  inquiries: number;
  viewings: number;
  imageUrl: string;
  photos?: string[];
  description?: string;
  attachmentUrl?: string;
  attachments?: ListingAttachment[];
  propertyProfile?: ListingPropertyProfile;
  mandateDetails?: ListingMandateDetails;
  createdAt: string;
  periodId: string;
}

export interface Sale {
  id: string;
  listingId: string;
  listingTitle: string;
  agentId: string;
  agentName: string;
  salePrice: number;
  commissionRatePct: number;
  agencySplitPct: number;
  grossCommission: number;
  agencyFee: number;
  agentPayout: number;
  saleDate: string;
  periodId: string;
  daysToSell: number;
  payoutStatus: PayoutStatus;
  payoutRef?: string;
  paidAt?: string;
  notes?: string;
}

export interface MilestoneRule {
  id: string;
  title: string;
  description: string;
  triggerType: MilestoneTriggerType;
  threshold: number;
  incentiveNote: string;
  enabled: boolean;
}

export interface MilestoneNotification {
  id: string;
  ruleId: string;
  ruleTitle: string;
  triggerType: NotificationTriggerType;
  periodId: string;
  agentId?: string;
  agentName?: string;
  listingId?: string;
  saleId?: string;
  message: string;
  incentiveNote: string;
  achievedAt: string;
  read: boolean;
}

export interface WeeklyPropertySummaryEntry {
  listingId: string;
  inquiries: number;
  viewings: number;
  daysOnMarket: number;
}

export interface AgentWeeklySummary {
  id: string;
  periodId: string;
  agentId: string;
  agentName: string;
  weekEnding: string;
  weekLabel: string;
  entries: WeeklyPropertySummaryEntry[];
  notes?: string;
  publishedAt: string;
  source: 'manual' | 'scheduled';
}

export interface WeeklySummarySchedule {
  enabled: boolean;
  dayOfWeek: number;
  nextReleaseDate: string;
  lastReleasedAt?: string;
}

export type CalendarEventType = 'Viewing' | 'Valuation' | 'Handover' | 'Reminder';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD in SAST
  time: string; // HH:mm in SAST
  type: CalendarEventType;
  listingId?: string;
  agentId?: string;
  notes?: string;
  completed?: boolean;
  createdAt: string;
}

export interface AgencyStore {
  periods: ReportingPeriod[];
  agents: Agent[];
  listings: Listing[];
  sales: Sale[];
  milestoneRules: MilestoneRule[];
  notifications: MilestoneNotification[];
  weeklySummaries: AgentWeeklySummary[];
  weeklySummarySchedule: WeeklySummarySchedule;
  calendarEvents?: CalendarEvent[];
  clientInquiries?: ClientInquiry[];
  activityLogs?: AgentActivityLog[];
}

export interface CommissionBreakdown {
  grossCommission: number;
  agencyFee: number;
  agentPayout: number;
}

export interface PeriodSummary {
  periodId: string;
  totalSalesVolume: number;
  closedDealsCount: number;
  grossCommissions: number;
  totalAgencyFees: number;
  totalAgentPayouts: number;
  pendingPayoutAmount: number;
  approvedPayoutAmount: number;
  paidPayoutAmount: number;
  activeListingsCount: number;
  totalListingsCount: number;
  avgDaysOnMarket: number;
  avgConversionRatePct: number;
  targetVolume: number;
  targetAttainmentPct: number;
}

export interface AgentPerformanceMetric {
  agent: Agent;
  closedDeals: number;
  salesVolume: number;
  grossCommission: number;
  agentPayout: number;
  pendingPayout: number;
  approvedPayout: number;
  paidPayout: number;
  activeListings: number;
  totalInquiries: number;
  totalViewings: number;
  targetVolume: number;
  targetAttainmentPct: number;
  avgDaysToSell: number;
}

export interface PropertyPerformanceMetric {
  listing: Listing;
  agentName: string;
  inquiries: number;
  viewings: number;
  daysOnMarket: number;
  viewingConversionPct: number;
  salePrice: number | null;
  priceVariancePct: number | null;
  lastSummaryWeek: string;
  summaryCount: number;
}
