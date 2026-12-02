import { onAuthStateChanged, type User } from 'firebase/auth';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { PublicPropertySite } from './components/PublicPropertySite';
import type { NavView } from './components/Sidebar';

// Route-level code splitting: private brokerage portal & modals only download when an agent signs in
const AdvisorActivityView = lazy(() =>
  import('./components/AdvisorActivityView').then((m) => ({ default: m.AdvisorActivityView })),
);
const AgentLoginModal = lazy(() =>
  import('./components/AgentLoginModal').then((m) => ({ default: m.AgentLoginModal })),
);
const AgentsView = lazy(() =>
  import('./components/AgentsView').then((m) => ({ default: m.AgentsView })),
);
const CalendarView = lazy(() =>
  import('./components/CalendarView').then((m) => ({ default: m.CalendarView })),
);
const HistoryView = lazy(() =>
  import('./components/HistoryView').then((m) => ({ default: m.HistoryView })),
);
const InquiriesView = lazy(() =>
  import('./components/InquiriesView').then((m) => ({ default: m.InquiriesView })),
);
const ListingsView = lazy(() =>
  import('./components/ListingsView').then((m) => ({ default: m.ListingsView })),
);
const MilestonesView = lazy(() =>
  import('./components/MilestonesView').then((m) => ({ default: m.MilestonesView })),
);
const AgentModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.AgentModal })),
);
const ListingModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.ListingModal })),
);
const MilestoneRuleModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.MilestoneRuleModal })),
);
const RecordSaleModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.RecordSaleModal })),
);
const WeeklySummaryModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.WeeklySummaryModal })),
);
const NotificationDrawer = lazy(() =>
  import('./components/NotificationDrawer').then((m) => ({ default: m.NotificationDrawer })),
);
const OverviewView = lazy(() =>
  import('./components/OverviewView').then((m) => ({ default: m.OverviewView })),
);
const PayrollExportModal = lazy(() =>
  import('./components/PayrollExportModal').then((m) => ({ default: m.PayrollExportModal })),
);
const RenewMandateModal = lazy(() =>
  import('./components/RenewMandateModal').then((m) => ({ default: m.RenewMandateModal })),
);
const SalesPayoutsView = lazy(() =>
  import('./components/SalesPayoutsView').then((m) => ({ default: m.SalesPayoutsView })),
);
const Sidebar = lazy(() =>
  import('./components/Sidebar').then((m) => ({ default: m.Sidebar })),
);
const TopBar = lazy(() =>
  import('./components/TopBar').then((m) => ({ default: m.TopBar })),
);
import {
  createAgent,
  createCalendarEvent,
  createListing,
  createMilestoneRule,
  deleteCalendarEvent,
  deleteInquiry,
  deleteListing,
  fetchAgentSession,
  fetchPublicCatalog,
  fetchWorkspace,
  getStoredAgentSession,
  hydrateServerFromCloud,
  markAllNotificationsRead,
  markNotificationRead,
  fetchAuthenticatedAttachmentBlob,
  publishWeeklySummary,
  recordSale,
  setStoredAgentSession,
  updateAgent,
  updateCalendarEvent,
  updateInquiryStatus,
  updateListing,
  updateMilestoneRule,
  updateSalePayout,
  updateWeeklySummarySchedule,
} from './lib/api';
import {
  getDeletedListingIds,
  loadPendingManualListings,
  mergePublicCatalogs,
  recordDeletedListingId,
  removePendingManualListing,
  savePendingManualListing,
} from './lib/cloudPersistence';
import {
  readCachedPublicCatalog,
  writeCachedPublicCatalog,
} from './lib/publicCache';
import {
  parseLiveUpdateEvent,
  resolveLiveRefreshPlan,
} from './lib/liveSync';
import {
  auth,
  isFirestoreReachable,
  signInWithGoogle,
  signOutUser,
  verifyFirestoreSdkConnection,
} from './lib/firebase';
import {
  ensureWorkspaceSeededInFirestore,
  fsCreateCalendarEvent,
  fsCreateMilestoneRule,
  fsDeleteCalendarEvent,
  fsDeleteListing,
  fsLinkListingAttachments,
  fsMarkAllNotificationsRead,
  fsMarkNotificationRead,
  fsPublishWeeklySummary,
  fsReconcileWorkspaceWithCloud,
  fsRecordSale,
  fsSyncMandateNotifications,
  fsUpdateCalendarEvent,
  fsUpdateListing,
  fsUpdateMilestoneRule,
  fsUpdateSalePayout,
  fsUpdateWeeklySchedule,
  fsUpsertAgent,
  fsUpsertListing,
  migrateLocalAttachmentsToCloud,
  migrateLocalPhotoUrlsToCloud,
  subscribeToPublicCatalog,
  syncSignedInUserProfile,
} from './lib/firestoreStore';
import {
  getMandateExpiryInfo,
  syncMandateExpiryNotifications,
} from './lib/mandateAlerts';
import {
  computeAgentMetrics,
  computePeriodSummary,
  computePropertyPerformance,
  getQuarterInfoForDate,
  getSastDateParts,
  getSastDateString,
  syncListingsMarketAge,
  syncPeriodsToCalendar,
} from './lib/metrics';
import { formatShortSaDate } from './lib/propertyFeatures';
import { applyStatusDateChange } from './lib/statusDates';
import type {
  AgencyStore,
  Agent,
  AgentSession,
  CalendarEventType,
  ClientInquiryStatus,
  Listing,
  ListingMandateDetails,
  MilestoneNotification,
  MilestoneRule,
  PayoutStatus,
  PropertyStatus,
  PublicCatalog,
} from './lib/types';

function formatUserFriendlyError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      return parsed.error;
    }
  } catch {
    // Plain message
  }
  return raw || fallback;
}

const EMPTY_CATALOG: PublicCatalog = {
  listings: [],
  agents: [],
};

const ADMIN_ONLY_VIEWS: ReadonlySet<NavView> = new Set([
  'activity',
  'inquiries',
  'agents',
  'sales',
  'milestones',
]);

function diffMandateNotifications(
  prevNotifications: MilestoneNotification[],
  nextNotifications: MilestoneNotification[],
): { added: MilestoneNotification[]; removedIds: string[] } {
  const prevMap = new Map(
    prevNotifications
      .filter((n) => n.triggerType === 'MANDATE_EXPIRY')
      .map((n) => [n.id, n]),
  );
  const nextMap = new Map(
    nextNotifications
      .filter((n) => n.triggerType === 'MANDATE_EXPIRY')
      .map((n) => [n.id, n]),
  );

  const added: MilestoneNotification[] = [];
  for (const [id, notif] of nextMap.entries()) {
    const existing = prevMap.get(id);
    if (
      !existing ||
      existing.message !== notif.message ||
      existing.ruleTitle !== notif.ruleTitle
    ) {
      added.push(notif);
    }
  }

  const removedIds: string[] = [];
  for (const id of prevMap.keys()) {
    if (!nextMap.has(id)) {
      removedIds.push(id);
    }
  }

  return { added, removedIds };
}

export default function App() {
  const [now, setNow] = useState<Date>(() => new Date());
  const sastNow = useMemo(() => getSastDateParts(now), [now]);

  // Public client-facing catalog state (hydrated instantly from browser cache if warm)
  const initialCachedCatalog = useMemo(() => readCachedPublicCatalog(), []);
  const [serverPublicCatalog, setServerPublicCatalog] = useState<PublicCatalog>(
    () => initialCachedCatalog ?? EMPTY_CATALOG,
  );
  const [cloudPublicCatalog, setCloudPublicCatalog] = useState<PublicCatalog | null>(null);
  const [publicLoading, setPublicLoading] = useState(
    () => !initialCachedCatalog || initialCachedCatalog.listings.length === 0,
  );
  const [publicError, setPublicError] = useState('');

  // Assigned-password Agent Portal session state
  const [agentSession, setAgentSession] = useState<AgentSession | null>(() =>
    getStoredAgentSession(),
  );
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [viewingPublicSite, setViewingPublicSite] = useState(false);

  // Scoped private brokerage store (loaded ONLY after agent login)
  const [store, setStore] = useState<AgencyStore | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState('');

  // Permanent Firebase Google Cloud Save state (for both Property Advisors & Admins)
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudPromptDismissed, setCloudPromptDismissed] = useState(false);

  const [activeView, setActiveView] = useState<NavView>('listings');
  const [activityAgentId, setActivityAgentId] = useState<string>('ALL');
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(() =>
    getQuarterInfoForDate(getSastDateString()).id,
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [listingModalState, setListingModalState] = useState<{
    open: boolean;
    editing: Listing | null;
    focusSection: 'details' | 'photos' | 'attachments';
  }>({ open: false, editing: null, focusSection: 'details' });

  const [agentModalState, setAgentModalState] = useState<{
    open: boolean;
    editing: Agent | null;
  }>({ open: false, editing: null });

  const [saleModalState, setSaleModalState] = useState<{
    open: boolean;
    initialListing: Listing | null;
  }>({ open: false, initialListing: null });

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [weeklySummaryModalOpen, setWeeklySummaryModalOpen] = useState(false);
  const [payrollModalOpen, setPayrollModalOpen] = useState(false);
  const [renewModalListing, setRenewModalListing] = useState<Listing | null>(null);
  const [mandateBannerDismissed, setMandateBannerDismissed] = useState(false);
  const [milestoneBanner, setMilestoneBanner] = useState<MilestoneNotification[] | null>(
    null,
  );
  const [summaryBanner, setSummaryBanner] = useState('');
  const [actionError, setActionError] = useState('');

  const storeRef = useRef<AgencyStore | null>(null);
  storeRef.current = store;

  const agentSessionRef = useRef<AgentSession | null>(null);
  agentSessionRef.current = agentSession;

  const lastLiveRevisionRef = useRef<number>(0);
  const cloudReconciledKeyRef = useRef<string>('');
  const pendingRestoredRef = useRef<string>('');

  const publicCatalog = useMemo(
    () =>
      mergePublicCatalogs(
        serverPublicCatalog,
        cloudPublicCatalog,
        getDeletedListingIds(),
      ),
    [serverPublicCatalog, cloudPublicCatalog],
  );

  // Persist fresh public catalog snapshot in background for instant repeat visits
  useEffect(() => {
    if (publicCatalog.listings.length > 0) {
      writeCachedPublicCatalog(publicCatalog);
    }
  }, [publicCatalog]);

  // 1. Load public property catalog from server (houses + assigned listing agent contacts only)
  const loadPublicCatalog = useCallback(async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (!silent) {
      setPublicLoading(true);
      setPublicError('');
    }
    try {
      const catalog = await fetchPublicCatalog();
      setServerPublicCatalog(catalog);
      setPublicError('');
    } catch (err) {
      if (!silent) {
        setPublicError(
          formatUserFriendlyError(err, 'Unable to load available properties.'),
        );
      }
    } finally {
      if (!silent) {
        setPublicLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadPublicCatalog({ silent: Boolean(initialCachedCatalog?.listings.length) });
  }, [loadPublicCatalog, initialCachedCatalog]);

  // 1b. Live Cloud Firestore public catalog subscription so permanently saved listings
  //     always appear on the public homepage across restarts and devices
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    void isFirestoreReachable().then((reachable) => {
      if (!active || !reachable) return;
      unsubscribe = subscribeToPublicCatalog({
        onCatalogUpdate: (catalog) => {
          if (!active) return;
          setCloudPublicCatalog(catalog);
          setPublicLoading(false);
          setPublicError('');
        },
        onError: () => {
          // Server public catalog continues seamlessly if Firestore stream is blocked
        },
      });
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  // 2. Load private scoped workspace whenever an agent is authenticated
  const loadPrivateWorkspace = useCallback(async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (!silent) {
      setPortalLoading(true);
      setPortalError('');
    }
    try {
      const data = await fetchWorkspace();
      setStore(data);
      setPortalError('');
      const current = data.periods.find((p) => p.isCurrent) ?? data.periods[0];
      if (current) {
        setSelectedPeriodId((prev) =>
          prev === 'ALL' || data.periods.some((p) => p.id === prev)
            ? prev
            : current.id,
        );
      }
    } catch (err) {
      const message = formatUserFriendlyError(
        err,
        'Unable to load your private agent portal.',
      );
      if (
        message.toLowerCase().includes('sign in') ||
        message.toLowerCase().includes('unauthorized') ||
        message.toLowerCase().includes('401')
      ) {
        setStoredAgentSession(null);
        setAgentSession(null);
        setStore(null);
      } else if (!silent) {
        setPortalError(message);
      }
    } finally {
      if (!silent) {
        setPortalLoading(false);
      }
    }
  }, []);

  const refreshAgentSessionSilently = useCallback(async () => {
    if (!getStoredAgentSession()) return;
    try {
      const { session } = await fetchAgentSession();
      setStoredAgentSession(session);
      setAgentSession(session);
      if (!session.isAdmin) {
        setActiveView((prev) => (ADMIN_ONLY_VIEWS.has(prev) ? 'listings' : prev));
      }
    } catch {
      setStoredAgentSession(null);
      setAgentSession(null);
      setStore(null);
    }
  }, []);

  // Validate any restored agent session on initial mount
  useEffect(() => {
    if (!getStoredAgentSession()) return;
    void refreshAgentSessionSilently();
  }, [refreshAgentSessionSilently]);

  useEffect(() => {
    if (agentSession) {
      void loadPrivateWorkspace();
    } else {
      setStore(null);
    }
  }, [agentSession, loadPrivateWorkspace]);

  // Real-time live event stream (SSE) + tab focus / reconnect synchronization
  useEffect(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return;
    }

    const source = new EventSource('/api/live/events');

    const handleLiveFrame = (rawData: string) => {
      const parsed = parseLiveUpdateEvent(rawData);
      if (!parsed) return;
      const plan = resolveLiveRefreshPlan(
        parsed,
        lastLiveRevisionRef.current,
        Boolean(agentSessionRef.current),
      );
      lastLiveRevisionRef.current = plan.nextRevision;

      if (plan.shouldRefreshCatalog) {
        void loadPublicCatalog({ silent: true });
      }
      if (plan.shouldRefreshSession) {
        void refreshAgentSessionSilently();
      }
      if (plan.shouldRefreshWorkspace) {
        void loadPrivateWorkspace({ silent: true });
      }
    };

    const onUpdateEvent = (evt: MessageEvent) => {
      if (typeof evt.data === 'string') {
        handleLiveFrame(evt.data);
      }
    };

    source.addEventListener('update', onUpdateEvent);

    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === 'hidden') return;
      void loadPublicCatalog({ silent: true });
      if (agentSessionRef.current) {
        void loadPrivateWorkspace({ silent: true });
      }
    };

    window.addEventListener('online', handleVisibilityOrOnline);
    document.addEventListener('visibilitychange', handleVisibilityOrOnline);

    return () => {
      source.removeEventListener('update', onUpdateEvent);
      source.close();
      window.removeEventListener('online', handleVisibilityOrOnline);
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
    };
  }, [loadPublicCatalog, loadPrivateWorkspace, refreshAgentSessionSilently]);

  // 3. Optional Firebase Auth listener (Admin Cloud Sync mirroring)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setCloudUser(firebaseUser);
    });
    return unsubscribe;
  }, []);

  // 4. Live 1-second SAST clock & midnight rollover
  const lastSastDateRef = useRef<string>(sastNow.dateStr);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (lastSastDateRef.current !== sastNow.dateStr) {
      lastSastDateRef.current = sastNow.dateStr;
      setStore((prev) => {
        if (!prev) return prev;
        const nextListings = syncListingsMarketAge(
          prev.listings,
          sastNow.dateStr,
        ).listings;
        const syncedMandates = syncMandateExpiryNotifications(
          { ...prev, listings: nextListings },
          sastNow.dateStr,
        );
        return {
          ...prev,
          periods: syncPeriodsToCalendar(prev.periods, new Date()).periods,
          listings: nextListings,
          notifications: syncedMandates.notifications,
        };
      });
    }
  }, [sastNow.dateStr]);

  // Helper to mirror staff mutations directly to Cloud Firestore for BOTH Property Advisors & Admins
  const mirrorToCloudIfConnected = useCallback(
    async (
      task: (uid: string, currentStore: AgencyStore) => Promise<unknown>,
    ): Promise<{ ok: boolean; skipped?: boolean; error?: string }> => {
      if (!cloudUser?.emailVerified || !agentSession || !storeRef.current) {
        return { ok: false, skipped: true };
      }
      const reachable = await isFirestoreReachable();
      if (!reachable) {
        return {
          ok: false,
          error: 'Could not reach Cloud Firestore from this network.',
        };
      }
      try {
        if (agentSession.isAdmin) {
          await ensureWorkspaceSeededInFirestore(cloudUser.uid, storeRef.current);
        }
        await task(cloudUser.uid, storeRef.current);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: formatUserFriendlyError(
            err,
            'Cloud Database rejected the save.',
          ),
        };
      }
    },
    [cloudUser, agentSession],
  );

  // Automatic bidirectional Cloud Firestore reconciliation whenever Google Cloud Save is active
  const reconcileWithCloudNow = useCallback(
    async (
      user: User,
      session: AgentSession,
      currentStore: AgencyStore,
      options?: { announce?: boolean },
    ) => {
      if (!user.emailVerified) return;
      const reachable = await isFirestoreReachable();
      if (!reachable) return;
      try {
        const reconciled = await fsReconcileWorkspaceWithCloud(
          user.uid,
          currentStore,
          {
            isAdmin: session.isAdmin,
            actorAgentId: session.agentId,
            deletedListingIds: getDeletedListingIds(),
          },
        );
        const hydrated = await hydrateServerFromCloud({
          listings: reconciled.listings,
          agents: reconciled.agents,
          periods: reconciled.periods,
          sales: reconciled.sales,
          milestoneRules: reconciled.milestoneRules,
          notifications: reconciled.notifications,
          weeklySummaries: reconciled.weeklySummaries,
          calendarEvents: reconciled.calendarEvents,
          weeklySummarySchedule: reconciled.weeklySummarySchedule,
          deletedListingIds: getDeletedListingIds(),
        });
        if (hydrated.changed) {
          setStore(hydrated.store);
          void loadPublicCatalog({ silent: true });
        }
        // Any browser-backed manual listings now confirmed in cloud can be cleared from local outbox
        const cloudIds = new Set(reconciled.listings.map((l) => l.id));
        for (const pending of loadPendingManualListings()) {
          if (cloudIds.has(pending.id)) {
            removePendingManualListing(pending.id);
          }
        }
        if (options?.announce) {
          setSummaryBanner(
            reconciled.pushedListings > 0
              ? `Google Cloud Save connected — synced ${reconciled.pushedListings} listing${reconciled.pushedListings === 1 ? '' : 's'} permanently to the Cloud Database.`
              : 'Google Cloud Save connected — all new listings and photos will now save permanently to the Cloud Database.',
          );
        }
      } catch (err) {
        if (options?.announce) {
          setActionError(
            formatUserFriendlyError(
              err,
              'Connected Google account, but syncing existing listings to the Cloud Database failed.',
            ),
          );
        }
      }
    },
    [loadPublicCatalog],
  );

  // Restore any browser-backed manual listings if the server restarted before Google Cloud Save ran
  useEffect(() => {
    if (!agentSession || !store) return;
    const restoreKey = `${agentSession.agentId}:${store.listings.length}`;
    if (pendingRestoredRef.current === restoreKey) return;

    const deletedSet = new Set(getDeletedListingIds());
    const existingIds = new Set(store.listings.map((l) => l.id));
    const pendingToRestore = loadPendingManualListings().filter(
      (item) =>
        !deletedSet.has(item.id) &&
        !existingIds.has(item.id) &&
        (agentSession.isAdmin || item.agentId === agentSession.agentId),
    );
    pendingRestoredRef.current = restoreKey;

    if (pendingToRestore.length === 0) return;

    void (async () => {
      let latestStore: AgencyStore | null = null;
      for (const item of pendingToRestore) {
        try {
          const res = await createListing({
            id: item.id,
            referenceCode: item.referenceCode,
            createdAt: item.createdAt,
            title: item.title,
            address: item.address,
            suburb: item.suburb,
            province: item.province,
            erfNumber: item.erfNumber,
            propertyType: item.propertyType,
            askingPrice: item.askingPrice,
            agentId: item.agentId,
            imageUrl: item.imageUrl,
            photos: item.photos,
            description: item.description,
            attachmentUrl: item.attachmentUrl,
            attachments: item.attachments,
            periodId: item.periodId,
            inquiries: item.inquiries,
            viewings: item.viewings,
            daysOnMarket: item.daysOnMarket,
            status: item.status,
            statusDates: item.statusDates,
          });
          latestStore = res.store;
          if (cloudUser?.emailVerified) {
            const syncRes = await mirrorToCloudIfConnected((uid) =>
              fsUpsertListing(uid, res.listing),
            );
            if (syncRes.ok) removePendingManualListing(res.listing.id);
          }
        } catch {
          // Keep in outbox for next retry
        }
      }
      if (latestStore) {
        setStore(latestStore);
        void loadPublicCatalog({ silent: true });
      }
    })();
  }, [agentSession, store, cloudUser, mirrorToCloudIfConnected, loadPublicCatalog]);

  // Automatically reconcile once whenever a signed-in Google user + agent workspace are both ready
  useEffect(() => {
    if (!cloudUser?.emailVerified || !agentSession || !store) return;
    const key = `${cloudUser.uid}:${agentSession.agentId}`;
    if (cloudReconciledKeyRef.current === key) return;
    cloudReconciledKeyRef.current = key;
    void reconcileWithCloudNow(cloudUser, agentSession, store);
  }, [cloudUser, agentSession, store, reconcileWithCloudNow]);

  const handleConnectCloud = async () => {
    setAuthBusy(true);
    setActionError('');
    try {
      const signedInUser = await signInWithGoogle();
      if (signedInUser.emailVerified) {
        const sdkOk = await verifyFirestoreSdkConnection();
        if (!sdkOk) {
          setActionError(
            'Signed in with Google, but your current network could not reach Cloud Firestore. Your changes are still saved locally.',
          );
          return;
        }
        await syncSignedInUserProfile(signedInUser).catch(() => {
          // Non-blocking profile sync
        });
        if (agentSession && storeRef.current) {
          cloudReconciledKeyRef.current = `${signedInUser.uid}:${agentSession.agentId}`;
          await reconcileWithCloudNow(signedInUser, agentSession, storeRef.current, {
            announce: true,
          });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('auth/unauthorized-domain')) {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : 'this website domain';
        setActionError(
          `Google Cloud Save cannot sign in on "${host}" yet because this domain is not listed under Firebase Console → Authentication → Settings → Authorized domains. Add "${host}" there and try again.`,
        );
      } else if (msg.includes('auth/popup-blocked')) {
        setActionError(
          'Your browser blocked the Google sign-in popup. Please allow popups for this site and click Connect Google Cloud Save again.',
        );
      } else if (!msg.includes('popup-closed-by-user')) {
        setActionError(
          formatUserFriendlyError(err, 'Unable to connect Google Cloud Save.'),
        );
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDisconnectCloud = async () => {
    setAuthBusy(true);
    setActionError('');
    try {
      await signOutUser();
    } catch (err) {
      setActionError(formatUserFriendlyError(err, 'Unable to disconnect Cloud Sync.'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAgentLoginSuccess = (session: AgentSession) => {
    setStoredAgentSession(session);
    setAgentSession(session);
    setLoginModalOpen(false);
    setViewingPublicSite(false);
    setActionError('');
    setMilestoneBanner(null);
    setSummaryBanner('');
    setRenewModalListing(null);
    setMandateBannerDismissed(false);
    setActiveView(session.isAdmin ? 'overview' : 'listings');
  };

  const handleAgentLogout = () => {
    setStoredAgentSession(null);
    setAgentSession(null);
    setStore(null);
    setViewingPublicSite(false);
    setActionError('');
    setMilestoneBanner(null);
    setSummaryBanner('');
    setRenewModalListing(null);
    setMandateBannerDismissed(false);
    setDrawerOpen(false);
    setMobileNavOpen(false);
    void loadPublicCatalog();
  };

  const handleNavigate = (nextView: NavView) => {
    if (!agentSession?.isAdmin && ADMIN_ONLY_VIEWS.has(nextView)) {
      setActiveView('listings');
      return;
    }
    setActiveView(nextView);
  };

  const periodLabel = useMemo(() => {
    if (!store) return selectedPeriodId;
    if (selectedPeriodId === 'ALL') return `All Periods (${sastNow.year} YTD)`;
    return (
      store.periods.find((p) => p.id === selectedPeriodId)?.label ??
      selectedPeriodId
    );
  }, [store, selectedPeriodId, sastNow.year]);

  const summary = useMemo(
    () => (store ? computePeriodSummary(store, selectedPeriodId) : null),
    [store, selectedPeriodId],
  );

  const agentMetrics = useMemo(
    () => (store ? computeAgentMetrics(store, selectedPeriodId) : []),
    [store, selectedPeriodId],
  );

  const propertyPerf = useMemo(
    () => (store ? computePropertyPerformance(store, selectedPeriodId) : []),
    [store, selectedPeriodId],
  );

  const unreadCount = useMemo(
    () => (store ? store.notifications.filter((n) => !n.read).length : 0),
    [store],
  );

  const urgentMandateAlerts = useMemo(
    () =>
      store
        ? store.notifications.filter(
            (n) => n.triggerType === 'MANDATE_EXPIRY' && !n.read,
          )
        : [],
    [store],
  );

  const urgentMandateListings = useMemo(() => {
    if (!store) return [];
    const items = store.listings
      .map((listing) => ({
        listing,
        info: getMandateExpiryInfo(listing, sastNow.dateStr),
      }))
      .filter(
        ({ info }) =>
          info.state === 'expired' || info.state === 'expiring_soon',
      );
    items.sort((a, b) => {
      if (a.info.state !== b.info.state) {
        return a.info.state === 'expired' ? -1 : 1;
      }
      return (a.info.daysRemaining ?? 0) - (b.info.daysRemaining ?? 0);
    });
    return items;
  }, [store, sastNow.dateStr]);

  const newInquiriesCount = useMemo(
    () =>
      store
        ? (store.clientInquiries ?? []).filter((i) => i.status === 'New').length
        : 0,
    [store],
  );

  const handlePrimaryAction = () => {
    if (!agentSession?.isAdmin) {
      setListingModalState({ open: true, editing: null, focusSection: 'details' });
      return;
    }
    if (activeView === 'listings' || activeView === 'inquiries' || activeView === 'activity') {
      setListingModalState({ open: true, editing: null, focusSection: 'details' });
    } else if (activeView === 'agents') {
      setAgentModalState({ open: true, editing: null });
    } else if (activeView === 'milestones') {
      setRuleModalOpen(true);
    } else {
      setSaleModalState({ open: true, initialListing: null });
    }
  };

  const handleSaveListing = async (payload: {
    id?: string;
    title: string;
    address: string;
    suburb: string;
    province: Listing['province'];
    erfNumber?: string;
    propertyType: Listing['propertyType'];
    askingPrice: number;
    agentId: string;
    imageUrl: string;
    photos: string[];
    description?: string;
    attachmentUrl?: string;
    attachments: NonNullable<Listing['attachments']>;
    propertyProfile?: Listing['propertyProfile'];
    mandateDetails?: Listing['mandateDetails'];
    periodId: string;
    inquiries: number;
    viewings: number;
    daysOnMarket: number;
    status: Listing['status'];
    statusDates?: Listing['statusDates'];
  }) => {
    setActionError('');
    setSummaryBanner('');
    const prevNotifications = storeRef.current?.notifications ?? [];
    const effectiveAgentId =
      agentSession && !agentSession.isAdmin ? agentSession.agentId : payload.agentId;

    let savedListing: Listing;
    let nextNotifications: MilestoneNotification[];
    if (payload.id) {
      const res = await updateListing(payload.id, {
        ...payload,
        statusDates: payload.statusDates ?? {},
        agentId: effectiveAgentId,
      });
      setStore(res.store);
      savedListing = res.listing;
      nextNotifications = res.store.notifications;
    } else {
      const res = await createListing({
        ...payload,
        agentId: effectiveAgentId,
      });
      setStore(res.store);
      savedListing = res.listing;
      nextNotifications = res.store.notifications;
    }

    const mandateDiff = diffMandateNotifications(
      prevNotifications,
      nextNotifications,
    );
    if (mandateDiff.added.length > 0) {
      setMandateBannerDismissed(false);
    }

    savePendingManualListing(savedListing);

    const cloudRes = await mirrorToCloudIfConnected(async (uid) => {
      let listingToSave = savedListing;
      const listingPhotos = savedListing.photos ?? [savedListing.imageUrl];
      let needsServerPatch = false;

      if (listingPhotos.some((u) => u.startsWith('/uploads/'))) {
        const migrated = await migrateLocalPhotoUrlsToCloud(uid, listingPhotos);
        if (migrated.changed) {
          listingToSave = {
            ...listingToSave,
            imageUrl: migrated.photos[0] ?? listingToSave.imageUrl,
            photos: migrated.photos,
          };
          needsServerPatch = true;
        }
      }

      const listingAttachments = listingToSave.attachments ?? [];
      if (listingAttachments.some((a) => a.url.startsWith('/api/attachments/'))) {
        const migratedAtts = await migrateLocalAttachmentsToCloud(
          uid,
          listingToSave.id,
          listingToSave.agentId,
          listingAttachments,
          fetchAuthenticatedAttachmentBlob,
        );
        if (migratedAtts.changed) {
          listingToSave = {
            ...listingToSave,
            attachments: migratedAtts.attachments,
          };
          needsServerPatch = true;
        }
      }

      if (needsServerPatch) {
        const updatedRes = await updateListing(savedListing.id, {
          imageUrl: listingToSave.imageUrl,
          photos: listingToSave.photos,
          attachments: listingToSave.attachments,
        });
        setStore(updatedRes.store);
        savedListing = updatedRes.listing;
      }

      if (listingToSave.attachments && listingToSave.attachments.length > 0) {
        await fsLinkListingAttachments(
          listingToSave.id,
          listingToSave.agentId,
          listingToSave.attachments,
        );
      }

      await fsUpsertListing(uid, listingToSave);
      await fsSyncMandateNotifications(
        uid,
        mandateDiff.added,
        mandateDiff.removedIds,
      );
    });

    if (cloudRes.ok) {
      removePendingManualListing(savedListing.id);
      setSummaryBanner(
        `${savedListing.referenceCode} saved permanently to the Cloud Database and published live.`,
      );
    } else if (cloudRes.skipped) {
      setCloudPromptDismissed(false);
      setActionError(
        `${savedListing.referenceCode} was saved temporarily on this server only and will disappear if the server restarts. Click "Connect Google Cloud Save" above to save it permanently to the Cloud Database.`,
      );
    } else {
      setActionError(
        `${savedListing.referenceCode} saved locally, but permanent Cloud Save failed: ${cloudRes.error ?? 'Unknown error'}. Click "Cloud Save" to retry.`,
      );
    }

    void loadPublicCatalog({ silent: true });
  };

  const handleDeleteListing = async (listingId: string) => {
    try {
      setActionError('');
      const prevNotifications = storeRef.current?.notifications ?? [];
      recordDeletedListingId(listingId);
      const res = await deleteListing(listingId);
      setStore(res.store);
      const mandateDiff = diffMandateNotifications(
        prevNotifications,
        res.store.notifications,
      );
      const cloudRes = await mirrorToCloudIfConnected(async (uid) => {
        await fsDeleteListing(listingId);
        await fsSyncMandateNotifications(
          uid,
          mandateDiff.added,
          mandateDiff.removedIds,
        );
      });
      if (!cloudRes.ok && !cloudRes.skipped && cloudRes.error) {
        setActionError(
          `Removed locally, but Cloud Database delete failed: ${cloudRes.error}`,
        );
      }
      void loadPublicCatalog({ silent: true });
    } catch (err) {
      setActionError(
        formatUserFriendlyError(err, 'Unable to remove property listing.'),
      );
    }
  };

  const handleQuickIncrementInquiry = async (listing: Listing) => {
    try {
      setActionError('');
      const res = await updateListing(listing.id, {
        inquiries: listing.inquiries + 1,
      });
      setStore(res.store);
      void mirrorToCloudIfConnected((uid) =>
        fsUpdateListing(uid, listing.id, listing, {
          inquiries: listing.inquiries + 1,
        }),
      );
    } catch (err) {
      setActionError(
        formatUserFriendlyError(err, 'Unable to update inquiry count.'),
      );
    }
  };

  const handleChangeListingStatus = async (
    listing: Listing,
    newStatus: PropertyStatus,
    statusDate?: string,
  ) => {
    setActionError('');
    const prevNotifications = storeRef.current?.notifications ?? [];
    const nextStatusDates = applyStatusDateChange(
      listing.statusDates,
      newStatus,
      statusDate,
    );
    const res = await updateListing(listing.id, {
      status: newStatus,
      statusDates: nextStatusDates ?? {},
    });
    setStore(res.store);
    const mandateDiff = diffMandateNotifications(
      prevNotifications,
      res.store.notifications,
    );
    void mirrorToCloudIfConnected(async (uid) => {
      await fsUpdateListing(uid, listing.id, listing, {
        status: newStatus,
        statusDates: nextStatusDates,
      });
      await fsSyncMandateNotifications(
        uid,
        mandateDiff.added,
        mandateDiff.removedIds,
      );
    });
    void loadPublicCatalog({ silent: true });
  };

  const handleRenewMandate = async (
    listing: Listing,
    renewedMandateDetails: ListingMandateDetails,
  ) => {
    setActionError('');
    const prevNotifications = storeRef.current?.notifications ?? [];
    const res = await updateListing(listing.id, {
      mandateDetails: renewedMandateDetails,
    });
    setStore(res.store);
    setMandateBannerDismissed(false);
    const expiryLabel =
      formatShortSaDate(renewedMandateDetails.mandateExpiryDate) ??
      renewedMandateDetails.mandateExpiryDate ??
      'the new expiry date';
    setSummaryBanner(
      `Renewed mandate for ${listing.referenceCode} — valid until ${expiryLabel}.`,
    );
    const mandateDiff = diffMandateNotifications(
      prevNotifications,
      res.store.notifications,
    );
    void mirrorToCloudIfConnected(async (uid) => {
      await fsUpsertListing(uid, res.listing);
      await fsSyncMandateNotifications(
        uid,
        mandateDiff.added,
        mandateDiff.removedIds,
      );
    });
    void loadPublicCatalog({ silent: true });
  };

  const handleSaveAgent = async (payload: {
    id?: string;
    name: string;
    role: string;
    email: string;
    phone: string;
    ffcNumber?: string;
    commissionRatePct: number;
    agencySplitPct: number;
    periodTargetVolume: number;
    active: boolean;
    accessPassword?: string;
    portalRole?: 'admin' | 'agent';
  }) => {
    setActionError('');

    if (payload.id) {
      const res = await updateAgent(payload.id, payload);
      setStore(res.store);
      void mirrorToCloudIfConnected((uid) => fsUpsertAgent(uid, res.agent));
    } else {
      const res = await createAgent(payload);
      setStore(res.store);
      void mirrorToCloudIfConnected((uid) => fsUpsertAgent(uid, res.agent));
    }
    void loadPublicCatalog({ silent: true });
  };

  const handleUpdateInquiryStatus = async (
    id: string,
    status: ClientInquiryStatus,
  ) => {
    try {
      setActionError('');
      const res = await updateInquiryStatus(id, status);
      setStore(res.store);
    } catch (err) {
      setActionError(
        formatUserFriendlyError(err, 'Unable to update client inquiry status.'),
      );
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    try {
      setActionError('');
      const res = await deleteInquiry(id);
      setStore(res.store);
    } catch (err) {
      setActionError(
        formatUserFriendlyError(err, 'Unable to delete client inquiry.'),
      );
    }
  };

  const handleRecordSale = async (payload: {
    listingId: string;
    agentId: string;
    salePrice: number;
    commissionRatePct: number;
    agencySplitPct: number;
    saleDate: string;
    periodId: string;
    daysToSell: number;
    notes?: string;
  }) => {
    setActionError('');
    const prevNotifications = storeRef.current?.notifications ?? [];
    const effectiveAgentId =
      agentSession && !agentSession.isAdmin ? agentSession.agentId : payload.agentId;
    const res = await recordSale({ ...payload, agentId: effectiveAgentId });
    setStore(res.store);
    if (res.notificationsTriggered.length > 0) {
      setMilestoneBanner(res.notificationsTriggered);
    }
    const mandateDiff = diffMandateNotifications(
      prevNotifications,
      res.store.notifications,
    );
    void mirrorToCloudIfConnected(async (uid, cur) => {
      await fsRecordSale(uid, cur, { ...payload, agentId: effectiveAgentId });
      await fsSyncMandateNotifications(
        uid,
        mandateDiff.added,
        mandateDiff.removedIds,
      );
    });
    void loadPublicCatalog({ silent: true });
  };

  const handleUpdatePayout = async (saleId: string, nextStatus: PayoutStatus) => {
    if (!agentSession?.isAdmin) return;
    try {
      setActionError('');
      const res = await updateSalePayout(saleId, nextStatus);
      setStore(res.store);
      void mirrorToCloudIfConnected((uid) =>
        fsUpdateSalePayout(uid, saleId, nextStatus),
      );
    } catch (err) {
      setActionError(
        formatUserFriendlyError(err, 'Unable to update payout status.'),
      );
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      setActionError('');
      const res = await markNotificationRead(id);
      setStore(res.store);
      void mirrorToCloudIfConnected((uid) => fsMarkNotificationRead(uid, id));
    } catch (err) {
      setActionError(
        formatUserFriendlyError(err, 'Unable to acknowledge alert.'),
      );
    }
  };

  const handleMarkAllRead = async () => {
    if (!store) return;
    try {
      setActionError('');
      const res = await markAllNotificationsRead();
      setStore(res.store);
      void mirrorToCloudIfConnected((uid) =>
        fsMarkAllNotificationsRead(uid, store.notifications),
      );
    } catch (err) {
      setActionError(
        formatUserFriendlyError(err, 'Unable to acknowledge alerts.'),
      );
    }
  };

  const handleToggleRule = async (rule: MilestoneRule) => {
    if (!agentSession?.isAdmin) return;
    try {
      setActionError('');
      const res = await updateMilestoneRule(rule.id, { enabled: !rule.enabled });
      setStore(res.store);
      void mirrorToCloudIfConnected((uid) =>
        fsUpdateMilestoneRule(uid, rule.id, { enabled: !rule.enabled }),
      );
    } catch (err) {
      setActionError(
        formatUserFriendlyError(err, 'Unable to update milestone rule.'),
      );
    }
  };

  const handleCreateRule = async (payload: {
    title: string;
    description: string;
    triggerType: MilestoneRule['triggerType'];
    threshold: number;
    incentiveNote: string;
  }) => {
    if (!agentSession?.isAdmin) {
      throw new Error('Only Principal Brokers / Admins can create milestone rules.');
    }
    setActionError('');
    const res = await createMilestoneRule(payload);
    setStore(res.store);
    void mirrorToCloudIfConnected((uid) => fsCreateMilestoneRule(uid, payload));
  };

  const handlePublishWeeklySummary = async (payload: {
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
  }) => {
    setActionError('');
    const effectiveAgentId =
      agentSession && !agentSession.isAdmin ? agentSession.agentId : payload.agentId;
    const res = await publishWeeklySummary({
      ...payload,
      agentId: effectiveAgentId,
    });
    setStore(res.store);
    setSummaryBanner(
      `Published ${res.count} agent weekly summar${res.count === 1 ? 'y' : 'ies'}. Property Performance Breakdown updated.`,
    );
    void mirrorToCloudIfConnected((uid, cur) =>
      fsPublishWeeklySummary(uid, cur, { ...payload, agentId: effectiveAgentId }),
    );
  };

  const handleUpdateWeeklySchedule = async (payload: {
    enabled?: boolean;
    dayOfWeek?: number;
  }) => {
    if (!agentSession?.isAdmin) {
      throw new Error('Only Principal Brokers / Admins can change the auto-release schedule.');
    }
    setActionError('');
    const res = await updateWeeklySummarySchedule(payload);
    setStore(res.store);
    void mirrorToCloudIfConnected((uid) => fsUpdateWeeklySchedule(uid, payload));
  };

  const handleCreateCalendarEvent = async (payload: {
    title: string;
    date: string;
    time: string;
    type: CalendarEventType;
    listingId?: string;
    agentId?: string;
    notes?: string;
  }) => {
    setActionError('');
    const effectiveAgentId =
      agentSession && !agentSession.isAdmin ? agentSession.agentId : payload.agentId;
    const res = await createCalendarEvent({
      ...payload,
      agentId: effectiveAgentId,
    });
    setStore(res.store);
    const cloudRes = await mirrorToCloudIfConnected((uid) =>
      fsCreateCalendarEvent(uid, {
        ...payload,
        id: res.event.id,
        agentId: effectiveAgentId,
      }),
    );
    if (!cloudRes.ok && !cloudRes.skipped && cloudRes.error) {
      setActionError(
        `Event saved locally, but Cloud Database sync failed: ${cloudRes.error}`,
      );
    }
  };

  const handleToggleCalendarEvent = async (id: string, completed: boolean) => {
    try {
      setActionError('');
      const res = await updateCalendarEvent(id, { completed });
      setStore(res.store);
      void mirrorToCloudIfConnected((uid) =>
        fsUpdateCalendarEvent(uid, id, { completed }),
      );
    } catch (err) {
      setActionError(
        formatUserFriendlyError(err, 'Unable to update calendar event.'),
      );
    }
  };

  const handleDeleteCalendarEvent = async (id: string) => {
    try {
      setActionError('');
      const res = await deleteCalendarEvent(id);
      setStore(res.store);
      void mirrorToCloudIfConnected(() => fsDeleteCalendarEvent(id));
    } catch (err) {
      setActionError(
        formatUserFriendlyError(err, 'Unable to delete calendar event.'),
      );
    }
  };

  // ── PUBLIC CLIENT-FACING WEBSITE (DEFAULT FOR ALL VISITORS) ────────────────
  if (!agentSession || viewingPublicSite) {
    return (
      <>
        <PublicPropertySite
          catalog={publicCatalog}
          loading={publicLoading}
          error={publicError}
          onRetry={() => void loadPublicCatalog()}
          agentSession={agentSession}
          onOpenAgentLogin={() => setLoginModalOpen(true)}
          onReturnToPortal={() => {
            setViewingPublicSite(false);
            void loadPrivateWorkspace();
          }}
        />
        {loginModalOpen && (
          <Suspense fallback={null}>
            <AgentLoginModal
              open={loginModalOpen}
              agents={publicCatalog.agents}
              onClose={() => setLoginModalOpen(false)}
              onSuccess={handleAgentLoginSuccess}
            />
          </Suspense>
        )}
      </>
    );
  }

  // ── PRIVATE AGENT PORTAL LOADING / ERROR STATES ────────────────────────────
  if (portalLoading && !store) {
    return (
      <div className="min-h-screen bg-slate-50 flex">
        <div className="hidden lg:block w-64 bg-white border-r border-slate-200 p-5 space-y-4">
          <div className="h-6 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="space-y-2 pt-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-9 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        </div>
        <div className="flex-1 p-8 space-y-6">
          <div className="h-10 w-64 bg-slate-200 rounded animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (portalError || !store || !summary) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md w-full text-center space-y-4">
          <h1 className="font-display text-lg font-semibold text-slate-900">
            Unable to Load Agent Portal
          </h1>
          <p className="text-sm text-slate-600">
            {portalError || 'Your agent workspace could not be initialized.'}
          </p>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadPrivateWorkspace()}
              className="h-9 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={handleAgentLogout}
              className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Back to Public Site
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentPeriod = store.periods.find((p) => p.id === selectedPeriodId);
  const safeActiveView: NavView =
    !agentSession.isAdmin && ADMIN_ONLY_VIEWS.has(activeView)
      ? 'listings'
      : activeView;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="text-sm font-medium text-slate-600 animate-pulse">
            Loading agent workspace…
          </div>
        </div>
      }
    >
      <div className="min-h-screen bg-slate-50 flex text-slate-900">
        <Sidebar
        activeView={safeActiveView}
        onSelectView={handleNavigate}
        unreadCount={unreadCount}
        newInquiriesCount={newInquiriesCount}
        currentPeriod={currentPeriod}
        agentSession={agentSession}
        onViewPublicSite={() => {
          void loadPublicCatalog();
          setViewingPublicSite(true);
        }}
        now={now}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeView={safeActiveView}
          periods={store.periods}
          selectedPeriodId={selectedPeriodId}
          onChangePeriod={setSelectedPeriodId}
          unreadNotifications={unreadCount}
          urgentMandateCount={urgentMandateAlerts.length}
          onOpenNotifications={() => setDrawerOpen(true)}
          onOpenCalendar={() => handleNavigate('calendar')}
          onPrimaryAction={handlePrimaryAction}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          now={now}
          agentSession={agentSession}
          onViewPublicSite={() => {
            void loadPublicCatalog();
            setViewingPublicSite(true);
          }}
          onAgentLogout={handleAgentLogout}
          cloudUser={
            cloudUser
              ? { displayName: cloudUser.displayName, email: cloudUser.email }
              : null
          }
          authBusy={authBusy}
          onConnectCloud={() => void handleConnectCloud()}
          onDisconnectCloud={() => void handleDisconnectCloud()}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto space-y-5">
          {!cloudUser && !cloudPromptDismissed && (
            <div
              role="region"
              aria-label="Permanent Cloud Save setup"
              className="p-3.5 bg-slate-900 text-white rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-teal-300">
                  Keep Every Manual Listing &amp; Photo Permanently Saved
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">
                  Connect Google Cloud Save once in this browser so every house and photo you add stays saved permanently across website updates and restarts.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleConnectCloud()}
                  className="h-8 px-3.5 text-xs font-semibold text-slate-900 bg-white rounded-lg hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap"
                >
                  {authBusy ? 'Connecting...' : 'Connect Google Cloud Save'}
                </button>
                <button
                  type="button"
                  onClick={() => setCloudPromptDismissed(true)}
                  className="h-8 px-2.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap"
                >
                  Later
                </button>
              </div>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-4 text-sm text-red-800"
            >
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError('')}
                className="text-xs font-medium underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {!mandateBannerDismissed && urgentMandateListings.length > 0 && (() => {
            const expiredItems = urgentMandateListings.filter(
              (item) => item.info.state === 'expired',
            );
            const hasExpired = expiredItems.length > 0;
            const firstItem = urgentMandateListings[0];
            const single = urgentMandateListings.length === 1;

            return (
              <div
                role="alert"
                aria-label="Mandate renewal notice"
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  hasExpired
                    ? 'bg-rose-50 border-rose-200 text-rose-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      hasExpired
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-semibold uppercase tracking-wide ${
                        hasExpired ? 'text-rose-800' : 'text-amber-800'
                      }`}
                    >
                      {single
                        ? hasExpired
                          ? 'Mandate Expired — Renewal Required'
                          : 'Mandate Expiring Soon — Renewal Recommended'
                        : hasExpired
                          ? `${expiredItems.length} Listing Mandate${expiredItems.length === 1 ? '' : 's'} Expired`
                          : `${urgentMandateListings.length} Listing Mandates Expiring Soon`}
                    </p>
                    <p
                      className={`text-sm mt-0.5 leading-snug ${
                        hasExpired ? 'text-rose-900' : 'text-amber-900'
                      }`}
                    >
                      {single ? (
                        <>
                          <span className="font-semibold">
                            {firstItem.listing.referenceCode}
                          </span>{' '}
                          ({firstItem.listing.title}) — {firstItem.info.statusLabel}. Contact the seller to sign a renewed mandate.
                        </>
                      ) : (
                        <>
                          Renewal action needed for{' '}
                          <span className="font-semibold">
                            {urgentMandateListings
                              .slice(0, 2)
                              .map((u) => u.listing.referenceCode)
                              .join(', ')}
                          </span>
                          {urgentMandateListings.length > 2
                            ? ` and ${urgentMandateListings.length - 2} more listing${urgentMandateListings.length - 2 === 1 ? '' : 's'}`
                            : ''}
                          . Review alerts and renew each mandate with the seller.
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 sm:pl-2">
                  {single ? (
                    <button
                      type="button"
                      onClick={() => setRenewModalListing(firstItem.listing)}
                      className={`h-8 px-3 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                        hasExpired
                          ? 'bg-rose-600 hover:bg-rose-700'
                          : 'bg-amber-600 hover:bg-amber-700'
                      }`}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Renew Mandate
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setDrawerOpen(true)}
                        className={`h-8 px-3 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                          hasExpired
                            ? 'bg-rose-600 hover:bg-rose-700'
                            : 'bg-amber-600 hover:bg-amber-700'
                        }`}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        View Renewal Alerts
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenewModalListing(firstItem.listing)}
                        className={`h-8 px-2.5 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
                          hasExpired
                            ? 'bg-white text-rose-700 border-rose-200 hover:bg-rose-100/60'
                            : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-100/60'
                        }`}
                      >
                        Renew {firstItem.listing.referenceCode}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setMandateBannerDismissed(true)}
                    className={`text-xs font-medium px-2 py-1 hover:underline ${
                      hasExpired ? 'text-rose-700' : 'text-amber-800'
                    }`}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            );
          })()}

          {milestoneBanner && milestoneBanner.length > 0 && (
            <div
              role="status"
              className="p-4 bg-teal-50 border border-teal-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-semibold text-teal-900">
                  Automated Milestone Achieved ({milestoneBanner.length})
                </p>
                <p className="text-sm text-teal-900 mt-0.5">
                  {milestoneBanner.map((m) => m.message).join(' ')}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {agentSession.isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMilestoneBanner(null);
                      handleNavigate('milestones');
                    }}
                    className="h-8 px-3 text-xs font-medium text-white bg-teal-800 rounded-md hover:bg-teal-900"
                  >
                    View Milestones
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMilestoneBanner(null)}
                  className="text-xs font-medium text-teal-800 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {summaryBanner && (
            <div
              role="status"
              className="p-3.5 bg-teal-50 border border-teal-200 rounded-xl flex items-center justify-between gap-4 text-sm text-teal-900"
            >
              <span>{summaryBanner}</span>
              <button
                type="button"
                onClick={() => setSummaryBanner('')}
                className="text-xs font-medium underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {safeActiveView === 'overview' && (
            <OverviewView
              periodLabel={periodLabel}
              summary={summary}
              agentMetrics={agentMetrics}
              propertyPerf={propertyPerf}
              notifications={store.notifications}
              weeklySummarySchedule={store.weeklySummarySchedule}
              isAdmin={agentSession.isAdmin}
              onNavigate={handleNavigate}
              onMarkRead={handleMarkRead}
              onOpenWeeklySummary={() => setWeeklySummaryModalOpen(true)}
            />
          )}

          {safeActiveView === 'listings' && (
            <ListingsView
              listings={store.listings}
              agents={store.agents}
              selectedPeriodId={selectedPeriodId}
              isAdmin={agentSession.isAdmin}
              clientInquiries={agentSession.isAdmin ? undefined : store.clientInquiries}
              onUpdateInquiryStatus={handleUpdateInquiryStatus}
              onDeleteInquiry={handleDeleteInquiry}
              onNewListing={() =>
                setListingModalState({
                  open: true,
                  editing: null,
                  focusSection: 'details',
                })
              }
              onEditListing={(listing) =>
                setListingModalState({
                  open: true,
                  editing: listing,
                  focusSection: 'details',
                })
              }
              onManagePhotos={(listing) =>
                setListingModalState({
                  open: true,
                  editing: listing,
                  focusSection: 'photos',
                })
              }
              onManageAttachments={(listing) =>
                setListingModalState({
                  open: true,
                  editing: listing,
                  focusSection: 'attachments',
                })
              }
              onChangeListingStatus={handleChangeListingStatus}
              onRenewMandate={(listing) => setRenewModalListing(listing)}
              onRecordSaleForListing={(listing) => {
                if (!agentSession.isAdmin) return;
                setSaleModalState({ open: true, initialListing: listing });
              }}
              onQuickIncrementInquiry={handleQuickIncrementInquiry}
              onDeleteListing={handleDeleteListing}
            />
          )}

          {safeActiveView === 'activity' && agentSession.isAdmin && (
            <AdvisorActivityView
              store={store}
              selectedAgentId={activityAgentId}
              onSelectAgentId={setActivityAgentId}
              onRefresh={loadPrivateWorkspace}
              onEditAgent={(agent) =>
                setAgentModalState({ open: true, editing: agent })
              }
              onEditListing={(listing) =>
                setListingModalState({
                  open: true,
                  editing: listing,
                  focusSection: 'details',
                })
              }
              onManagePhotos={(listing) =>
                setListingModalState({
                  open: true,
                  editing: listing,
                  focusSection: 'photos',
                })
              }
              onRecordSaleForListing={(listing) =>
                setSaleModalState({ open: true, initialListing: listing })
              }
              onDeleteListing={handleDeleteListing}
              onUpdateInquiryStatus={handleUpdateInquiryStatus}
              onDeleteInquiry={handleDeleteInquiry}
            />
          )}

          {safeActiveView === 'inquiries' && agentSession.isAdmin && (
            <InquiriesView
              inquiries={store.clientInquiries ?? []}
              isAdmin={agentSession.isAdmin}
              onUpdateStatus={handleUpdateInquiryStatus}
              onDeleteInquiry={handleDeleteInquiry}
            />
          )}

          {safeActiveView === 'agents' && agentSession.isAdmin && (
            <AgentsView
              periodLabel={periodLabel}
              agentMetrics={agentMetrics}
              onEditAgent={(agent) =>
                setAgentModalState({ open: true, editing: agent })
              }
              onViewActivity={(agent) => {
                setActivityAgentId(agent.id);
                handleNavigate('activity');
              }}
              onOpenWeeklySummary={() => setWeeklySummaryModalOpen(true)}
              onOpenPayrollExport={() => setPayrollModalOpen(true)}
            />
          )}

          {safeActiveView === 'sales' && agentSession.isAdmin && (
            <SalesPayoutsView
              sales={store.sales}
              periodLabel={periodLabel}
              selectedPeriodId={selectedPeriodId}
              isAdmin={agentSession.isAdmin}
              onUpdatePayoutStatus={handleUpdatePayout}
              onOpenPayrollExport={() => setPayrollModalOpen(true)}
            />
          )}

          {safeActiveView === 'milestones' && agentSession.isAdmin && (
            <MilestonesView
              notifications={store.notifications}
              rules={store.milestoneRules}
              onMarkRead={handleMarkRead}
              onMarkAllRead={handleMarkAllRead}
              onToggleRule={handleToggleRule}
            />
          )}

          {safeActiveView === 'calendar' && (
            <CalendarView
              store={store}
              now={now}
              isAdmin={agentSession.isAdmin}
              currentAgentId={agentSession.agentId}
              onCreateEvent={handleCreateCalendarEvent}
              onToggleEventCompleted={handleToggleCalendarEvent}
              onDeleteEvent={handleDeleteCalendarEvent}
              onOpenWeeklySummary={() => setWeeklySummaryModalOpen(true)}
            />
          )}

          {safeActiveView === 'history' && (
            <HistoryView
              store={store}
              now={now}
              onOpenWeeklySummary={() => setWeeklySummaryModalOpen(true)}
            />
          )}
        </main>
      </div>

      <NotificationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        notifications={store.notifications}
        isAdmin={agentSession.isAdmin}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
        onOpenMilestonesPage={() => handleNavigate('milestones')}
        onRenewMandateForListingId={(listingId) => {
          const target = store.listings.find((l) => l.id === listingId);
          if (target) {
            setRenewModalListing(target);
          }
        }}
      />

      <RenewMandateModal
        key={renewModalListing?.id ?? 'closed'}
        open={Boolean(renewModalListing)}
        listing={renewModalListing}
        agentName={
          renewModalListing
            ? store.agents.find((a) => a.id === renewModalListing.agentId)?.name
            : undefined
        }
        onClose={() => setRenewModalListing(null)}
        onSubmit={handleRenewMandate}
      />

      {listingModalState.open && (
        <ListingModal
          open={listingModalState.open}
          editingListing={listingModalState.editing}
          initialFocusSection={listingModalState.focusSection}
          lockedAgentId={agentSession.isAdmin ? undefined : agentSession.agentId}
          cloudUploadUid={cloudUser?.emailVerified ? cloudUser.uid : undefined}
          cloudConnectBusy={authBusy}
          onConnectCloud={() => void handleConnectCloud()}
          agents={store.agents}
          periods={store.periods}
          defaultPeriodId={selectedPeriodId}
          onClose={() =>
            setListingModalState({
              open: false,
              editing: null,
              focusSection: 'details',
            })
          }
          onSubmit={handleSaveListing}
        />
      )}

      {agentModalState.open && agentSession.isAdmin && (
        <AgentModal
          open={agentModalState.open}
          editingAgent={agentModalState.editing}
          onClose={() => setAgentModalState({ open: false, editing: null })}
          onSubmit={handleSaveAgent}
        />
      )}

      {saleModalState.open && agentSession.isAdmin && (
        <RecordSaleModal
          open={saleModalState.open}
          listings={store.listings}
          agents={store.agents}
          periods={store.periods}
          defaultPeriodId={selectedPeriodId}
          initialListing={saleModalState.initialListing}
          onClose={() =>
            setSaleModalState({ open: false, initialListing: null })
          }
          onSubmit={handleRecordSale}
        />
      )}

      {ruleModalOpen && agentSession.isAdmin && (
        <MilestoneRuleModal
          open={ruleModalOpen}
          onClose={() => setRuleModalOpen(false)}
          onSubmit={handleCreateRule}
        />
      )}

      {weeklySummaryModalOpen && agentSession.isAdmin && (
        <WeeklySummaryModal
          open={weeklySummaryModalOpen}
          agents={store.agents}
          listings={store.listings}
          periods={store.periods}
          defaultPeriodId={selectedPeriodId}
          schedule={store.weeklySummarySchedule}
          onClose={() => setWeeklySummaryModalOpen(false)}
          onSubmit={handlePublishWeeklySummary}
          onUpdateSchedule={handleUpdateWeeklySchedule}
        />
      )}

      {payrollModalOpen && agentSession.isAdmin && (
        <PayrollExportModal
          open={payrollModalOpen}
          periodId={selectedPeriodId}
          periodLabel={periodLabel}
          agentMetrics={agentMetrics}
          onClose={() => setPayrollModalOpen(false)}
        />
      )}
      </div>
    </Suspense>
  );
}
