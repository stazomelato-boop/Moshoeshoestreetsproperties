export type LiveUpdateScope = 'all' | 'catalog' | 'workspace';

export type LiveUpdateKind =
  | 'connected'
  | 'listing_created'
  | 'listing_updated'
  | 'listing_deleted'
  | 'photos_uploaded'
  | 'attachments_uploaded'
  | 'agent_created'
  | 'agent_updated'
  | 'agent_login'
  | 'inquiry_created'
  | 'inquiry_updated'
  | 'inquiry_deleted'
  | 'sale_recorded'
  | 'payout_updated'
  | 'milestones_updated'
  | 'notifications_updated'
  | 'weekly_summary_updated'
  | 'calendar_updated'
  | 'period_created';

export interface LiveUpdateEvent {
  revision: number;
  scope: LiveUpdateScope;
  kind: LiveUpdateKind;
  timestamp: string;
}

const VALID_SCOPES: ReadonlySet<string> = new Set(['all', 'catalog', 'workspace']);

const VALID_KINDS: ReadonlySet<string> = new Set([
  'connected',
  'listing_created',
  'listing_updated',
  'listing_deleted',
  'photos_uploaded',
  'attachments_uploaded',
  'agent_created',
  'agent_updated',
  'agent_login',
  'inquiry_created',
  'inquiry_updated',
  'inquiry_deleted',
  'sale_recorded',
  'payout_updated',
  'milestones_updated',
  'notifications_updated',
  'weekly_summary_updated',
  'calendar_updated',
  'period_created',
]);

export function createLiveUpdateEvent(
  revision: number,
  scope: LiveUpdateScope,
  kind: LiveUpdateKind,
  timestamp: string = new Date().toISOString(),
): LiveUpdateEvent {
  return {
    revision: Math.max(0, Math.floor(revision)),
    scope,
    kind,
    timestamp,
  };
}

export function formatSseFrame(event: LiveUpdateEvent): string {
  return `id: ${event.revision}\nevent: update\ndata: ${JSON.stringify(event)}\n\n`;
}

export function parseLiveUpdateEvent(raw: string): LiveUpdateEvent | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LiveUpdateEvent>;
    if (
      typeof parsed.revision !== 'number' ||
      !Number.isFinite(parsed.revision) ||
      typeof parsed.scope !== 'string' ||
      !VALID_SCOPES.has(parsed.scope) ||
      typeof parsed.kind !== 'string' ||
      !VALID_KINDS.has(parsed.kind) ||
      typeof parsed.timestamp !== 'string'
    ) {
      return null;
    }
    return {
      revision: parsed.revision,
      scope: parsed.scope as LiveUpdateScope,
      kind: parsed.kind as LiveUpdateKind,
      timestamp: parsed.timestamp,
    };
  } catch {
    return null;
  }
}

export interface LiveRefreshPlan {
  shouldRefreshCatalog: boolean;
  shouldRefreshWorkspace: boolean;
  shouldRefreshSession: boolean;
  nextRevision: number;
}

/**
 * Pure decision function determining which client data slices to silently re-sync
 * when a live server event arrives, with monotonic revision deduplication.
 */
export function resolveLiveRefreshPlan(
  event: LiveUpdateEvent,
  lastSeenRevision: number,
  hasAgentSession: boolean,
): LiveRefreshPlan {
  if (event.kind === 'connected') {
    const needsCatchUp = lastSeenRevision > 0 && event.revision > lastSeenRevision;
    return {
      shouldRefreshCatalog: needsCatchUp,
      shouldRefreshWorkspace: needsCatchUp && hasAgentSession,
      shouldRefreshSession: needsCatchUp && hasAgentSession,
      nextRevision: Math.max(lastSeenRevision, event.revision),
    };
  }

  if (event.revision <= lastSeenRevision) {
    return {
      shouldRefreshCatalog: false,
      shouldRefreshWorkspace: false,
      shouldRefreshSession: false,
      nextRevision: lastSeenRevision,
    };
  }

  const shouldRefreshCatalog = event.scope === 'all' || event.scope === 'catalog';
  const shouldRefreshWorkspace =
    hasAgentSession && (event.scope === 'all' || event.scope === 'workspace');
  const shouldRefreshSession =
    hasAgentSession && (event.kind === 'agent_updated' || event.kind === 'agent_created');

  return {
    shouldRefreshCatalog,
    shouldRefreshWorkspace,
    shouldRefreshSession,
    nextRevision: event.revision,
  };
}
