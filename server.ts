import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { GoogleGenAI, Type } from '@google/genai';
import {
  buildAiCopyPromptInput,
  sanitizeMandateDetails,
  sanitizePropertyProfile,
} from './src/lib/propertyFeatures.ts';
import {
  applyStatusDateChange,
  sanitizeStatusDates,
} from './src/lib/statusDates.ts';
import {
  isMandateNotificationForAgent,
  syncMandateExpiryNotifications,
} from './src/lib/mandateAlerts.ts';
import {
  MAX_ACTIVITY_LOGS,
  createActivityLogEntry,
  describeListingChanges,
} from './src/lib/activity.ts';
import {
  buildPublicCatalog,
  generateDefaultAgentPassword,
  isBrokerAdminAgent,
  scopeStoreForAgent,
  verifyAgentPassword,
} from './src/lib/agentAuth.ts';
import {
  RSA_TIMEZONE,
  buildScheduledWeeklySummaries,
  calculateCommissionBreakdown,
  evaluateMilestonesForSale,
  formatCurrency,
  formatWeekLabel,
  getCalendarDaysBetween,
  getNextReleaseDateAfter,
  getQuarterInfoForDate,
  getSastDateParts,
  getSastDateString,
  isWeeklySummaryDue,
  syncListingsMarketAge,
  syncPeriodsToCalendar,
} from './src/lib/metrics.ts';
import {
  createLiveUpdateEvent,
  formatSseFrame,
  type LiveUpdateKind,
  type LiveUpdateScope,
} from './src/lib/liveSync.ts';
import {
  ATTACHMENT_EXT_TO_MIME,
  ATTACHMENT_MIME_TO_EXT,
  MAX_ATTACHMENT_SERVER_BYTES,
  MAX_LISTING_ATTACHMENTS,
  inferAttachmentMimeType,
  normalizeListingAttachments,
  sanitizeAttachmentFilename,
} from './src/lib/attachments.ts';
import { MAX_LISTING_PHOTOS, normalizeListingPhotos } from './src/lib/photos.ts';
import type {
  ActivityActionType,
  AgencyStore,
  Agent,
  AgentSession,
  AgentWeeklySummary,
  CalendarEvent,
  CalendarEventType,
  ClientInquiry,
  ClientInquiryStatus,
  Listing,
  ListingAttachment,
  MilestoneRule,
  PayoutStatus,
  Sale,
} from './src/lib/types.ts';
import { mergeLiveServerWithCloud } from './src/lib/cloudPersistence.ts';
import { hydrateStoreFromPublicFirestore } from './server/firestoreHydrate.ts';
import {
  getStoreRevision,
  hasPersistedStoreFile,
  loadStore,
  saveStore,
} from './server/store.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_LISTING_IMAGE = '/src/assets/images/prop_sandstone_villa_1795010217720.jpg';
const PRIMARY_UPLOADS_DIR = path.resolve(__dirname, 'data', 'uploads');
const FALLBACK_UPLOADS_DIR = path.join(os.tmpdir(), 'mohoeshoe-uploads');
const PRIMARY_ATTACHMENTS_DIR = path.resolve(__dirname, 'data', 'attachments');
const FALLBACK_ATTACHMENTS_DIR = path.join(os.tmpdir(), 'mohoeshoe-attachments');
const SESSION_SECRET =
  process.env.AGENT_SESSION_SECRET || 'moshoeshoe-street-properties-rsa-session-v1';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function signAgentToken(agentId: string): string {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ agentId, exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function parseAgentToken(token: string | undefined): { agentId: string } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      agentId?: string;
      exp?: number;
    };
    if (!decoded.agentId || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return { agentId: decoded.agentId };
  } catch {
    return null;
  }
}

function resolveSessionFromRequest(req: Request): AgentSession | null {
  const headerToken = req.header('x-agent-token');
  const parsed = parseAgentToken(headerToken);
  if (!parsed) return null;
  const store = loadStore();
  const agent = store.agents.find((a) => a.id === parsed.agentId && a.active);
  if (!agent) return null;
  return {
    token: headerToken!,
    agentId: agent.id,
    agentName: agent.name,
    role: agent.role,
    isAdmin: isBrokerAdminAgent(agent),
  };
}

function requireAgentSession(req: Request, res: Response): AgentSession | null {
  const session = resolveSessionFromRequest(req);
  if (!session) {
    res.status(401).json({
      error: 'Agent login required. Please sign in with your assigned password.',
    });
    return null;
  }
  return session;
}

function recordActivity(
  store: AgencyStore,
  actor: { agentId: string; agentName: string; role: string },
  entry: {
    action: ActivityActionType;
    summary: string;
    details?: string;
    targetListingId?: string;
    targetListingRef?: string;
    targetAgentId?: string;
  },
): void {
  const log = createActivityLogEntry({
    actorAgentId: actor.agentId,
    actorName: actor.agentName,
    actorRole: actor.role,
    ...entry,
  });
  store.activityLogs = [log, ...(store.activityLogs ?? [])].slice(0, MAX_ACTIVITY_LOGS);
}

function resolveUploadsDir(): string {
  for (const dir of [PRIMARY_UPLOADS_DIR, FALLBACK_UPLOADS_DIR]) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      return dir;
    } catch {
      // Try next writable location
    }
  }
  return PRIMARY_UPLOADS_DIR;
}

function resolveAttachmentsDir(): string {
  for (const dir of [PRIMARY_ATTACHMENTS_DIR, FALLBACK_ATTACHMENTS_DIR]) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      return dir;
    } catch {
      // Try next writable location
    }
  }
  return PRIMARY_ATTACHMENTS_DIR;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '50mb' }));

  app.get('/uploads/:filename', (req, res) => {
    const filename = path.basename(String(req.params.filename ?? ''));
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Invalid file name.' });
      return;
    }
    const uploadsDir = resolveUploadsDir();
    const filePath = path.join(uploadsDir, filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Photo not found.' });
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    res.setHeader('Content-Type', EXT_TO_MIME[ext] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  const liveClients = new Set<Response>();

  const broadcastLiveUpdate = (
    scope: LiveUpdateScope,
    kind: LiveUpdateKind,
    revision: number = getStoreRevision(),
  ) => {
    if (liveClients.size === 0) return;
    const frame = formatSseFrame(createLiveUpdateEvent(revision, scope, kind));
    for (const clientRes of Array.from(liveClients)) {
      try {
        clientRes.write(frame);
      } catch {
        liveClients.delete(clientRes);
      }
    }
  };

  app.use('/api', (req, res, next) => {
    if (req.path !== '/live/events') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  // ── REAL-TIME LIVE UPDATE STREAM (SSE) ─────────────────────────────────────
  app.get('/api/live/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    liveClients.add(res);
    const connectedFrame = formatSseFrame(
      createLiveUpdateEvent(getStoreRevision(), 'all', 'connected'),
    );
    res.write(connectedFrame);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        liveClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      liveClients.delete(res);
    });
  });

  // ── PUBLIC CLIENT-FACING ENDPOINTS (No Private Brokerage Data Exposed) ─────

  app.get('/api/health', (_req, res) => {
    const sastNow = getSastDateParts();
    res.json({
      status: 'ok',
      service: 'Mohoeshoe Street Properties',
      region: 'RSA',
      locale: 'en-ZA',
      timezone: RSA_TIMEZONE,
      currency: 'ZAR',
      sastDate: sastNow.dateStr,
      sastTime: sastNow.timeStr,
      currentPeriodId: sastNow.periodId,
      revision: getStoreRevision(),
    });
  });

  app.get('/api/public/catalog', (req, res) => {
    const store = loadStore();
    const payload = JSON.stringify(buildPublicCatalog(store));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.setHeader('Vary', 'Accept-Encoding');
    const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
    if (acceptEncoding.includes('gzip') && payload.length > 1024) {
      res.setHeader('Content-Encoding', 'gzip');
      res.send(zlib.gzipSync(payload));
      return;
    }
    res.send(payload);
  });

  app.post('/api/public/inquiries', (req, res) => {
    const { listingId, clientName, clientPhone, clientEmail, message } = req.body ?? {};
    const nameStr = typeof clientName === 'string' ? clientName.trim() : '';
    const phoneStr = typeof clientPhone === 'string' ? clientPhone.trim() : '';
    const emailStr = typeof clientEmail === 'string' ? clientEmail.trim() : '';
    const msgStr = typeof message === 'string' ? message.trim() : '';

    if (!listingId || nameStr.length < 2 || phoneStr.length < 7 || msgStr.length < 4) {
      res.status(400).json({
        error: 'Please enter your name, phone number, and a short message for the agent.',
      });
      return;
    }
    if (emailStr && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr)) {
      res.status(400).json({ error: 'Please enter a valid email address or leave it blank.' });
      return;
    }

    const store = loadStore();
    const listing = store.listings.find(
      (l) =>
        l.id === String(listingId) &&
        l.status !== 'Sold' &&
        l.status !== 'Withdrawn' &&
        l.status !== 'Off-Market' &&
        l.status !== 'Mandate Cancelled' &&
        l.status !== 'Mandate Withdrawn',
    );
    if (!listing) {
      res.status(404).json({ error: 'Property listing could not be found.' });
      return;
    }

    const agent = store.agents.find((a) => a.id === listing.agentId);
    const inquiry: ClientInquiry = {
      id: `inq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      listingId: listing.id,
      listingRef: listing.referenceCode,
      listingTitle: listing.title,
      agentId: listing.agentId,
      agentName: agent?.name ?? 'Assigned Agent',
      clientName: nameStr.slice(0, 120),
      clientPhone: phoneStr.slice(0, 40),
      ...(emailStr ? { clientEmail: emailStr.slice(0, 180) } : {}),
      message: msgStr.slice(0, 1500),
      status: 'New',
      createdAt: new Date().toISOString(),
    };

    store.clientInquiries = [inquiry, ...(store.clientInquiries ?? [])];
    listing.inquiries = (listing.inquiries ?? 0) + 1;
    recordActivity(
      store,
      {
        agentId: 'public-client',
        agentName: inquiry.clientName,
        role: 'Website Client',
      },
      {
        action: 'inquiry_logged',
        summary: `New website inquiry from ${inquiry.clientName} for ${listing.referenceCode}`,
        details: `${listing.title} · Phone: ${inquiry.clientPhone}`,
        targetListingId: listing.id,
        targetListingRef: listing.referenceCode,
        targetAgentId: listing.agentId,
      },
    );
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'inquiry_created', rev);

    res.status(201).json({
      inquiry: {
        id: inquiry.id,
        listingRef: inquiry.listingRef,
        agentName: inquiry.agentName,
        createdAt: inquiry.createdAt,
      },
    });
  });

  // ── ASSIGNED-PASSWORD AGENT AUTHENTICATION ─────────────────────────────────

  app.post('/api/auth/agent-login', (req, res) => {
    const { agentId, password } = req.body ?? {};
    const idStr = typeof agentId === 'string' ? agentId.trim() : '';
    const passStr = typeof password === 'string' ? password.trim() : '';

    if (!idStr || !passStr) {
      res.status(400).json({ error: 'Select your agent name and enter your assigned password.' });
      return;
    }

    const store = loadStore();
    const agent = store.agents.find(
      (a) =>
        a.id === idStr ||
        a.name.toLowerCase() === idStr.toLowerCase(),
    );

    if (!agent || !agent.active) {
      res.status(401).json({ error: 'Agent account not found or inactive.' });
      return;
    }

    if (!verifyAgentPassword(agent, passStr)) {
      res.status(401).json({
        error: 'Incorrect password. Please check the password assigned to you by the office.',
      });
      return;
    }

    const token = signAgentToken(agent.id);
    const session: AgentSession = {
      token,
      agentId: agent.id,
      agentName: agent.name,
      role: agent.role,
      isAdmin: isBrokerAdminAgent(agent),
    };

    recordActivity(store, session, {
      action: 'login',
      summary: `Signed in to the ${session.isAdmin ? 'Full Access' : 'Property Advisor'} portal`,
      targetAgentId: agent.id,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'agent_login', rev);

    res.json({ session });
  });

  app.get('/api/auth/session', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    res.json({ session });
  });

  // ── AUTHENTICATED AGENT PORTAL ENDPOINTS (Scoped Strictly by Role) ─────────

  app.post('/api/uploads/listing-photos', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const rawFiles = Array.isArray(req.body?.files)
      ? req.body.files
      : req.body?.dataUrl
        ? [{ filename: req.body.filename, dataUrl: req.body.dataUrl }]
        : [];

    if (rawFiles.length === 0) {
      res.status(400).json({ error: 'Please select at least one image file to upload.' });
      return;
    }
    if (rawFiles.length > MAX_LISTING_PHOTOS) {
      res.status(400).json({
        error: `You can upload up to ${MAX_LISTING_PHOTOS} photos at a time.`,
      });
      return;
    }

    const uploadsDir = resolveUploadsDir();
    const urls: string[] = [];

    for (const item of rawFiles) {
      const dataUrl = typeof item?.dataUrl === 'string' ? item.dataUrl : '';
      const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
        dataUrl.trim(),
      );
      if (!match) {
        res.status(400).json({
          error: 'Only JPG, PNG, and WebP house photos are supported.',
        });
        return;
      }

      const mime = match[1].toLowerCase();
      const ext = MIME_TO_EXT[mime] ?? 'jpg';
      const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');

      if (buffer.length === 0 || buffer.length > 6 * 1024 * 1024) {
        res.status(400).json({
          error: 'Each photo must be a valid image under 6 MB.',
        });
        return;
      }

      const token = crypto.randomBytes(6).toString('hex');
      const storedName = `house-${Date.now()}-${token}.${ext}`;
      fs.writeFileSync(path.join(uploadsDir, storedName), buffer);
      urls.push(`/uploads/${storedName}`);
    }

    const store = loadStore();
    recordActivity(store, session, {
      action: 'photos_uploaded',
      summary: `Uploaded ${urls.length} house photo${urls.length === 1 ? '' : 's'}`,
      targetAgentId: session.agentId,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'photos_uploaded', rev);

    res.status(201).json({ urls });
  });

  app.post('/api/uploads/listing-attachments', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const rawFiles = Array.isArray(req.body?.files)
      ? req.body.files
      : req.body?.dataUrl
        ? [{ filename: req.body.filename, dataUrl: req.body.dataUrl }]
        : [];

    if (rawFiles.length === 0) {
      res.status(400).json({ error: 'Please select at least one attachment file to upload.' });
      return;
    }
    if (rawFiles.length > MAX_LISTING_ATTACHMENTS) {
      res.status(400).json({
        error: `You can upload up to ${MAX_LISTING_ATTACHMENTS} attachments at a time.`,
      });
      return;
    }

    const attachmentsDir = resolveAttachmentsDir();
    const attachments: ListingAttachment[] = [];

    for (const item of rawFiles) {
      const cleanName = sanitizeAttachmentFilename(
        typeof item?.filename === 'string' ? item.filename : 'mandate-document.pdf',
      );
      const dataUrl = typeof item?.dataUrl === 'string' ? item.dataUrl.trim() : '';
      const match = /^data:([a-zA-Z0-9.+/-]*);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({
          error: `Attachment "${cleanName}" is not a valid encoded file.`,
        });
        return;
      }

      const rawMime = match[1];
      const mimeType = inferAttachmentMimeType(cleanName, rawMime);
      if (!mimeType) {
        res.status(400).json({
          error: `Unsupported file type for "${cleanName}". Allowed: PDF, Word, Excel, TXT, JPG, PNG, or WebP.`,
        });
        return;
      }

      const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      if (buffer.length === 0 || buffer.length > MAX_ATTACHMENT_SERVER_BYTES) {
        res.status(400).json({
          error: `"${cleanName}" must be a non-empty file under 8 MB.`,
        });
        return;
      }

      const ext = ATTACHMENT_MIME_TO_EXT[mimeType] ?? 'pdf';
      const token = crypto.randomBytes(6).toString('hex');
      const nowMs = Date.now();
      const storedName = `doc-${nowMs}-${token}.${ext}`;
      const targetPath = path.resolve(attachmentsDir, storedName);
      if (!targetPath.startsWith(path.resolve(attachmentsDir) + path.sep)) {
        res.status(400).json({ error: 'Invalid attachment file path.' });
        return;
      }

      fs.writeFileSync(targetPath, buffer);
      attachments.push({
        id: `att-${nowMs}-${token}`,
        name: cleanName,
        mimeType,
        sizeBytes: buffer.length,
        url: `/api/attachments/${storedName}`,
        uploadedAt: new Date(nowMs).toISOString(),
      });
    }

    const store = loadStore();
    recordActivity(store, session, {
      action: 'attachments_uploaded',
      summary: `Uploaded ${attachments.length} mandate attachment${attachments.length === 1 ? '' : 's'}`,
      details: attachments.map((a) => a.name).join(', '),
      targetAgentId: session.agentId,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'attachments_uploaded', rev);

    res.status(201).json({ attachments });
  });

  app.get('/api/attachments/:filename', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const filename = path.basename(String(req.params.filename ?? ''));
    if (!/^doc-[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Invalid attachment filename.' });
      return;
    }

    const attachmentsDir = path.resolve(resolveAttachmentsDir());
    const filePath = path.resolve(attachmentsDir, filename);
    if (!filePath.startsWith(attachmentsDir + path.sep)) {
      res.status(400).json({ error: 'Invalid attachment path.' });
      return;
    }

    // Enforce ownership for non-admin advisors when file is linked to a listing
    if (!session.isAdmin) {
      const store = loadStore();
      const expectedUrl = `/api/attachments/${filename}`;
      const ownerListing = store.listings.find((l) =>
        (l.attachments ?? []).some((att) => att.url === expectedUrl),
      );
      if (ownerListing && ownerListing.agentId !== session.agentId) {
        res.status(403).json({ error: 'You can only access attachments on your own listings.' });
        return;
      }
    }

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Attachment file not found.' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType = ATTACHMENT_EXT_TO_MIME[ext] ?? 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.sendFile(filePath);
  });

  app.get('/api/workspace', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const store = loadStore();
    const now = new Date();
    const todayStr = getSastDateString(now);
    let dirty = false;

    const syncedPeriods = syncPeriodsToCalendar(store.periods, now);
    if (syncedPeriods.changed) {
      store.periods = syncedPeriods.periods;
      dirty = true;
    }

    const syncedListings = syncListingsMarketAge(store.listings, todayStr);
    if (syncedListings.changed) {
      store.listings = syncedListings.listings;
      dirty = true;
    }

    const syncedMandateAlerts = syncMandateExpiryNotifications(store, todayStr);
    if (syncedMandateAlerts.changed) {
      store.notifications = syncedMandateAlerts.notifications;
      dirty = true;
    }

    if (isWeeklySummaryDue(store.weeklySummarySchedule, todayStr)) {
      const scheduled = buildScheduledWeeklySummaries(
        store,
        store.weeklySummarySchedule.nextReleaseDate,
      );
      if (scheduled.length > 0) {
        store.weeklySummaries.unshift(...scheduled);
      }
      store.weeklySummarySchedule.lastReleasedAt = now.toISOString();
      store.weeklySummarySchedule.nextReleaseDate = getNextReleaseDateAfter(
        store.weeklySummarySchedule.dayOfWeek,
        todayStr,
        true,
      );
      dirty = true;
    }

    if (dirty) {
      saveStore(store);
    }

    res.json(scopeStoreForAgent(store, session.agentId, session.isAdmin));
  });

  app.post('/api/periods', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    if (!session.isAdmin) {
      res.status(403).json({ error: 'Only Principal Brokers / Admins can create reporting periods.' });
      return;
    }
    const { id, label, rangeLabel, teamTargetVolume } = req.body ?? {};
    if (!id || !label || !rangeLabel || typeof teamTargetVolume !== 'number' || teamTargetVolume <= 0) {
      res.status(400).json({ error: 'Invalid reporting period fields.' });
      return;
    }
    const store = loadStore();
    if (store.periods.some((p) => p.id === id)) {
      res.status(409).json({ error: 'Reporting period already exists.' });
      return;
    }
    store.periods.unshift({
      id: String(id).trim(),
      label: String(label).trim(),
      rangeLabel: String(rangeLabel).trim(),
      teamTargetVolume: Number(teamTargetVolume),
      isCurrent: false,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'period_created', rev);
    res.status(201).json(scopeStoreForAgent(store, session.agentId, session.isAdmin));
  });

  app.post('/api/listings', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const {
      title,
      address,
      suburb,
      province,
      erfNumber,
      propertyType,
      askingPrice,
      agentId,
      imageUrl,
      photos,
      description,
      attachmentUrl,
      attachments,
      periodId,
      inquiries,
      viewings,
      daysOnMarket,
      status,
      statusDates,
      propertyProfile,
      mandateDetails,
    } = req.body ?? {};

    const resolvedAgentId = session.isAdmin ? String(agentId || session.agentId) : session.agentId;

    if (!title || !address || !suburb || !resolvedAgentId || typeof askingPrice !== 'number' || askingPrice <= 0) {
      res.status(400).json({ error: 'Title, address, suburb, agent, and positive asking price are required.' });
      return;
    }

    const store = loadStore();
    if (!store.agents.some((a) => a.id === resolvedAgentId)) {
      res.status(400).json({ error: 'Selected agent does not exist.' });
      return;
    }

    const normalizedMedia = normalizeListingPhotos(
      typeof imageUrl === 'string' ? imageUrl : undefined,
      Array.isArray(photos) ? photos : undefined,
      DEFAULT_LISTING_IMAGE,
    );

    const requestedId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{4,128}$/.test(req.body.id.trim())
        ? req.body.id.trim()
        : undefined;
    if (requestedId) {
      const existingListing = store.listings.find((l) => l.id === requestedId);
      if (existingListing) {
        res.status(200).json({
          listing: existingListing,
          store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
        });
        return;
      }
    }

    const maxRef = store.listings.reduce((max, l) => {
      const m = /^MSP-(\d+)$/i.exec(l.referenceCode.trim());
      return m ? Math.max(max, Number(m[1])) : max;
    }, 400);
    const nextNum = Math.max(maxRef + 1, 400 + store.listings.length + 1);
    const requestedRef =
      typeof req.body?.referenceCode === 'string' &&
      /^MSP-\d{1,8}$/i.test(req.body.referenceCode.trim()) &&
      !store.listings.some(
        (l) => l.referenceCode.toUpperCase() === req.body.referenceCode.trim().toUpperCase(),
      )
        ? req.body.referenceCode.trim().toUpperCase()
        : `MSP-${nextNum}`;
    const requestedCreatedAt =
      typeof req.body?.createdAt === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(req.body.createdAt.trim())
        ? req.body.createdAt.trim()
        : getSastDateString();

    const normalizedAttachments = normalizeListingAttachments(attachments);
    const cleanProfile = sanitizePropertyProfile(propertyProfile);
    const cleanMandate = sanitizeMandateDetails(mandateDetails);
    const cleanStatusDates = sanitizeStatusDates(statusDates);

    const newListing: Listing = {
      id: requestedId ?? `list-${Date.now()}`,
      referenceCode: requestedRef,
      title: String(title).trim(),
      address: String(address).trim(),
      suburb: String(suburb).trim(),
      province: province || 'Free State',
      erfNumber: erfNumber ? String(erfNumber).trim() : undefined,
      propertyType: propertyType || 'Residential',
      askingPrice: Number(askingPrice),
      status: status || 'Available',
      ...(cleanStatusDates ? { statusDates: cleanStatusDates } : {}),
      agentId: resolvedAgentId,
      daysOnMarket: Math.max(0, Number(daysOnMarket ?? 0)),
      inquiries: Math.max(0, Number(inquiries ?? 0)),
      viewings: Math.max(0, Number(viewings ?? 0)),
      imageUrl: normalizedMedia.imageUrl,
      photos: normalizedMedia.photos,
      description: description ? String(description).trim() : undefined,
      attachmentUrl: attachmentUrl ? String(attachmentUrl).trim() : undefined,
      ...(normalizedAttachments.length > 0 ? { attachments: normalizedAttachments } : {}),
      ...(cleanProfile ? { propertyProfile: cleanProfile } : {}),
      ...(cleanMandate ? { mandateDetails: cleanMandate } : {}),
      createdAt: requestedCreatedAt,
      periodId: periodId || getQuarterInfoForDate(requestedCreatedAt).id,
    };

    store.listings.unshift(newListing);
    const mandateAlertSync = syncMandateExpiryNotifications(store, getSastDateString());
    if (mandateAlertSync.changed) {
      store.notifications = mandateAlertSync.notifications;
    }
    recordActivity(store, session, {
      action: 'listing_created',
      summary: `Added new listing ${newListing.referenceCode} — ${newListing.title}`,
      details: `${newListing.suburb} · ${newListing.propertyType} · ${formatCurrency(newListing.askingPrice)} · ${newListing.status}`,
      targetListingId: newListing.id,
      targetListingRef: newListing.referenceCode,
      targetAgentId: newListing.agentId,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('all', 'listing_created', rev);
    res.status(201).json({
      listing: newListing,
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.patch('/api/listings/:id', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const store = loadStore();
    const idx = store.listings.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    const existing = store.listings[idx];
    const isAssignedCoAgent = Boolean(
      existing.mandateDetails?.coListingAgentIds?.includes(session.agentId),
    );
    if (!session.isAdmin && existing.agentId !== session.agentId && !isAssignedCoAgent) {
      res.status(403).json({ error: 'You can only edit your own property listings.' });
      return;
    }

    const patch = req.body ?? {};
    const mediaProvided = patch.photos !== undefined || patch.imageUrl !== undefined;
    const normalizedMedia = mediaProvided
      ? normalizeListingPhotos(
          typeof patch.imageUrl === 'string' ? patch.imageUrl : undefined,
          Array.isArray(patch.photos) ? patch.photos : existing.photos,
          DEFAULT_LISTING_IMAGE,
        )
      : null;

    store.listings[idx] = {
      ...existing,
      title: patch.title !== undefined ? String(patch.title).trim() : existing.title,
      address: patch.address !== undefined ? String(patch.address).trim() : existing.address,
      suburb: patch.suburb !== undefined ? String(patch.suburb).trim() : existing.suburb,
      province: patch.province !== undefined ? patch.province : existing.province,
      erfNumber:
        patch.erfNumber !== undefined
          ? String(patch.erfNumber).trim() || undefined
          : existing.erfNumber,
      propertyType: patch.propertyType ?? existing.propertyType,
      askingPrice:
        patch.askingPrice !== undefined && Number(patch.askingPrice) > 0
          ? Number(patch.askingPrice)
          : existing.askingPrice,
      status:
        typeof patch.status === 'string' &&
        [
          'Available',
          'Under Offer',
          'Sold (Pending)',
          'Sold',
          'Withdrawn',
          'Mandate Cancelled',
          'Mandate Withdrawn',
          'Off-Market',
        ].includes(patch.status)
          ? (patch.status as Listing['status'])
          : existing.status,
      statusDates:
        'statusDates' in patch
          ? sanitizeStatusDates(patch.statusDates)
          : existing.statusDates,
      agentId: session.isAdmin ? (patch.agentId ?? existing.agentId) : existing.agentId,
      daysOnMarket:
        patch.daysOnMarket !== undefined
          ? Math.max(0, Number(patch.daysOnMarket))
          : existing.daysOnMarket,
      inquiries:
        patch.inquiries !== undefined
          ? Math.max(0, Number(patch.inquiries))
          : existing.inquiries,
      viewings:
        patch.viewings !== undefined
          ? Math.max(0, Number(patch.viewings))
          : existing.viewings,
      imageUrl: normalizedMedia ? normalizedMedia.imageUrl : existing.imageUrl,
      photos: normalizedMedia ? normalizedMedia.photos : existing.photos,
      description:
        patch.description !== undefined
          ? String(patch.description).trim() || undefined
          : existing.description,
      attachmentUrl:
        patch.attachmentUrl !== undefined
          ? String(patch.attachmentUrl).trim() || undefined
          : existing.attachmentUrl,
      attachments:
        patch.attachments !== undefined
          ? (() => {
              const next = normalizeListingAttachments(patch.attachments);
              return next.length > 0 ? next : undefined;
            })()
          : existing.attachments,
      propertyProfile:
        patch.propertyProfile !== undefined
          ? sanitizePropertyProfile(patch.propertyProfile)
          : existing.propertyProfile,
      mandateDetails:
        patch.mandateDetails !== undefined
          ? sanitizeMandateDetails(patch.mandateDetails)
          : existing.mandateDetails,
      periodId: patch.periodId ?? existing.periodId,
    };

    const mandateAlertSync = syncMandateExpiryNotifications(store, getSastDateString());
    if (mandateAlertSync.changed) {
      store.notifications = mandateAlertSync.notifications;
    }

    const change = describeListingChanges(existing, store.listings[idx]);
    recordActivity(store, session, {
      action: change.action,
      summary: change.summary,
      details: change.details,
      targetListingId: store.listings[idx].id,
      targetListingRef: store.listings[idx].referenceCode,
      targetAgentId: store.listings[idx].agentId,
    });

    const rev = saveStore(store);
    broadcastLiveUpdate('all', 'listing_updated', rev);
    res.json({
      listing: store.listings[idx],
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.delete('/api/listings/:id', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const store = loadStore();
    const target = store.listings.find((l) => l.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    if (!session.isAdmin && target.agentId !== session.agentId) {
      res.status(403).json({ error: 'You can only delete your own property listings.' });
      return;
    }
    const hasSale = store.sales.some((s) => s.listingId === req.params.id);
    if (hasSale) {
      res.status(400).json({ error: 'Cannot delete a listing with a recorded sale.' });
      return;
    }
    store.listings = store.listings.filter((l) => l.id !== req.params.id);
    const mandateAlertSync = syncMandateExpiryNotifications(store, getSastDateString());
    if (mandateAlertSync.changed) {
      store.notifications = mandateAlertSync.notifications;
    }
    recordActivity(store, session, {
      action: 'listing_deleted',
      summary: `Removed listing ${target.referenceCode} — ${target.title}`,
      details: `${target.suburb} · ${formatCurrency(target.askingPrice)}`,
      targetListingId: target.id,
      targetListingRef: target.referenceCode,
      targetAgentId: target.agentId,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('all', 'listing_deleted', rev);
    res.json({ store: scopeStoreForAgent(store, session.agentId, session.isAdmin) });
  });

  app.post('/api/ai/generate-listing-copy', async (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'AI listing copy generation is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const suburb = typeof body.suburb === 'string' ? body.suburb.trim().slice(0, 120) : '';
    const province = typeof body.province === 'string' ? body.province.trim().slice(0, 60) : '';
    const propertyType =
      typeof body.propertyType === 'string' ? body.propertyType.trim().slice(0, 60) : '';
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
    const askingPrice = Number(body.askingPrice);
    const propertyProfile = sanitizePropertyProfile(body.propertyProfile);

    if (!suburb && !propertyType && !propertyProfile) {
      res.status(400).json({
        error: 'Please fill in at least the suburb, property type, or features before generating copy.',
      });
      return;
    }

    const structuredFacts = buildAiCopyPromptInput({
      title,
      suburb,
      province,
      propertyType,
      askingPrice: Number.isFinite(askingPrice) && askingPrice > 0 ? askingPrice : undefined,
      propertyProfile,
    });

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Write a compelling South African property listing heading and marketing description for Moshoeshoe Street Properties using ONLY the verified property facts below.

Guidelines:
- Heading: 45 to 95 characters, crisp, appealing, and specific to the suburb and standout features (e.g. "Charming 3 Bed Family Home with Solar & Fibre in Evaton West"). Do not use ALL CAPS or excessive punctuation.
- Description: 1 to 2 polished, natural paragraphs (90 to 210 words) in warm, professional South African real estate English (use South African terms like erf, built-in cupboards, rates & taxes, levies, solar/inverter backup where applicable).
- Only mention facts provided below — never invent room counts, pool, security features, or prices that were not given.
- Never include private seller names, phone numbers, or mandate expiry dates.

Verified Property Facts:
${structuredFacts}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              heading: {
                type: Type.STRING,
                description: 'Concise, attractive property listing heading (max 120 chars).',
              },
              description: {
                type: Type.STRING,
                description: 'Polished, accurate South African real estate marketing description.',
              },
            },
            required: ['heading', 'description'],
          },
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'The AI service returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText) as { heading?: unknown; description?: unknown };
      const heading = typeof parsed.heading === 'string' ? parsed.heading.trim().slice(0, 160) : '';
      const description =
        typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 2400) : '';

      if (!heading || !description) {
        res.status(502).json({
          error: 'The AI service returned incomplete listing copy. Please try again.',
        });
        return;
      }

      res.json({ heading, description });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to generate listing copy right now.';
      console.error('AI listing copy generation error:', err);
      res.status(502).json({
        error: `AI copy generation failed: ${message}`,
      });
    }
  });

  app.post('/api/agents', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    if (!session.isAdmin) {
      res.status(403).json({ error: 'Only Principal Brokers / Admins can add agents.' });
      return;
    }

    const {
      name,
      role,
      email,
      phone,
      ffcNumber,
      commissionRatePct,
      agencySplitPct,
      periodTargetVolume,
      accessPassword,
      portalRole,
    } = req.body ?? {};
    const parsedTarget = Number(periodTargetVolume ?? 0);
    if (!name || !role || !Number.isFinite(parsedTarget) || parsedTarget < 0) {
      res.status(400).json({ error: 'Name, role, and a non-negative period target are required.' });
      return;
    }
    const store = loadStore();
    const parsedRate = Number(commissionRatePct ?? 0);
    const parsedSplit = Number(agencySplitPct ?? 0);
    const newId = `agent-${Date.now()}`;
    const trimmedName = String(name).trim();
    const customPass = typeof accessPassword === 'string' ? accessPassword.trim() : '';
    const newAgent: Agent = {
      id: newId,
      name: trimmedName,
      role: String(role).trim(),
      email: email ? String(email).trim() : '',
      phone: phone ? String(phone).trim() : '',
      ffcNumber: ffcNumber ? String(ffcNumber).trim() : undefined,
      commissionRatePct: Number.isFinite(parsedRate) ? Math.min(20, Math.max(0, parsedRate)) : 0,
      agencySplitPct: Number.isFinite(parsedSplit) ? Math.min(100, Math.max(0, parsedSplit)) : 0,
      periodTargetVolume: parsedTarget,
      active: true,
      joinedAt: getSastDateString(),
      accessPassword:
        customPass.length >= 4
          ? customPass
          : generateDefaultAgentPassword(newId, trimmedName),
      portalRole:
        portalRole === 'admin'
          ? 'admin'
          : portalRole === 'agent'
            ? 'agent'
            : undefined,
    };
    store.agents.push(newAgent);
    recordActivity(store, session, {
      action: 'agent_updated',
      summary: `Added ${newAgent.name} (${newAgent.role}) to the agency`,
      details: `Access: ${isBrokerAdminAgent(newAgent) ? 'Full Access' : 'Property Advisor (Listings & Performance)'}`,
      targetAgentId: newAgent.id,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('all', 'agent_created', rev);
    res.status(201).json({
      agent: newAgent,
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.patch('/api/agents/:id', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    if (!session.isAdmin && req.params.id !== session.agentId) {
      res.status(403).json({ error: 'You can only update your own profile.' });
      return;
    }

    const store = loadStore();
    const idx = store.agents.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }
    const existing = store.agents[idx];
    const patch = req.body ?? {};
    const nextPassword =
      typeof patch.accessPassword === 'string' && patch.accessPassword.trim().length >= 4
        ? patch.accessPassword.trim()
        : existing.accessPassword;

    if (session.isAdmin) {
      store.agents[idx] = {
        ...existing,
        name: patch.name !== undefined ? String(patch.name).trim() : existing.name,
        role: patch.role !== undefined ? String(patch.role).trim() : existing.role,
        email: patch.email !== undefined ? String(patch.email).trim() : existing.email,
        phone: patch.phone !== undefined ? String(patch.phone).trim() : existing.phone,
        ffcNumber:
          patch.ffcNumber !== undefined
            ? String(patch.ffcNumber).trim() || undefined
            : existing.ffcNumber,
        commissionRatePct:
          patch.commissionRatePct !== undefined
            ? Math.min(20, Math.max(0, Number(patch.commissionRatePct)))
            : existing.commissionRatePct,
        agencySplitPct:
          patch.agencySplitPct !== undefined
            ? Math.min(100, Math.max(0, Number(patch.agencySplitPct)))
            : existing.agencySplitPct,
        periodTargetVolume:
          patch.periodTargetVolume !== undefined && Number(patch.periodTargetVolume) >= 0
            ? Number(patch.periodTargetVolume)
            : existing.periodTargetVolume,
        active: patch.active !== undefined ? Boolean(patch.active) : existing.active,
        accessPassword: nextPassword,
        portalRole:
          patch.portalRole === 'admin' || patch.portalRole === 'agent'
            ? patch.portalRole
            : existing.portalRole,
      };
    } else {
      store.agents[idx] = {
        ...existing,
        email: patch.email !== undefined ? String(patch.email).trim() : existing.email,
        phone: patch.phone !== undefined ? String(patch.phone).trim() : existing.phone,
        accessPassword: nextPassword,
      };
    }

    recordActivity(store, session, {
      action: 'agent_updated',
      summary: `Updated profile settings for ${store.agents[idx].name}`,
      details: `${store.agents[idx].role} · ${isBrokerAdminAgent(store.agents[idx]) ? 'Full Access' : 'Property Advisor'}`,
      targetAgentId: store.agents[idx].id,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('all', 'agent_updated', rev);
    res.json({
      agent: store.agents[idx],
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.patch('/api/inquiries/:id', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const validStatuses: ClientInquiryStatus[] = ['New', 'Contacted', 'Closed'];
    const nextStatus = req.body?.status as ClientInquiryStatus;
    if (!validStatuses.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid inquiry status.' });
      return;
    }

    const store = loadStore();
    const inquiries = store.clientInquiries ?? [];
    const target = inquiries.find((i) => i.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Client inquiry not found.' });
      return;
    }
    if (!session.isAdmin && target.agentId !== session.agentId) {
      res.status(403).json({ error: 'You can only update inquiries assigned to you.' });
      return;
    }

    target.status = nextStatus;
    store.clientInquiries = inquiries;
    recordActivity(store, session, {
      action: 'inquiry_updated',
      summary: `Marked client inquiry from ${target.clientName} as ${nextStatus}`,
      details: `${target.listingRef} · ${target.listingTitle}`,
      targetListingId: target.listingId,
      targetListingRef: target.listingRef,
      targetAgentId: target.agentId,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'inquiry_updated', rev);
    res.json({
      inquiry: target,
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.delete('/api/inquiries/:id', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const store = loadStore();
    const inquiries = store.clientInquiries ?? [];
    const target = inquiries.find((i) => i.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Client inquiry not found.' });
      return;
    }
    if (!session.isAdmin && target.agentId !== session.agentId) {
      res.status(403).json({ error: 'You can only remove inquiries assigned to you.' });
      return;
    }

    store.clientInquiries = inquiries.filter((i) => i.id !== req.params.id);
    recordActivity(store, session, {
      action: 'inquiry_deleted',
      summary: `Removed client inquiry from ${target.clientName}`,
      details: `${target.listingRef} · ${target.listingTitle}`,
      targetListingId: target.listingId,
      targetListingRef: target.listingRef,
      targetAgentId: target.agentId,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'inquiry_deleted', rev);
    res.json({ store: scopeStoreForAgent(store, session.agentId, session.isAdmin) });
  });

  app.post('/api/sales', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    if (!session.isAdmin) {
      res.status(403).json({
        error: 'Only Principal, Admin, Grace Melato, or Samuel Mohlala can record sales.',
      });
      return;
    }

    const {
      listingId,
      agentId,
      salePrice,
      commissionRatePct,
      agencySplitPct,
      saleDate,
      periodId,
      daysToSell,
      notes,
    } = req.body ?? {};

    const resolvedAgentId = session.isAdmin ? String(agentId || session.agentId) : session.agentId;

    if (!listingId || !resolvedAgentId || typeof salePrice !== 'number' || salePrice <= 0) {
      res.status(400).json({ error: 'Listing, agent, and positive sale price are required.' });
      return;
    }

    const store = loadStore();
    const listing = store.listings.find((l) => l.id === listingId);
    const agent = store.agents.find((a) => a.id === resolvedAgentId);

    if (!listing || !agent) {
      res.status(404).json({ error: 'Listing or agent not found.' });
      return;
    }
    if (!session.isAdmin && listing.agentId !== session.agentId) {
      res.status(403).json({ error: 'You can only record sales for your own listings.' });
      return;
    }

    const ratePct = Number(commissionRatePct ?? agent.commissionRatePct);
    const splitPct = Number(agencySplitPct ?? agent.agencySplitPct);
    if (!Number.isFinite(ratePct) || ratePct <= 0 || !Number.isFinite(splitPct) || splitPct < 0 || splitPct > 100) {
      res.status(400).json({ error: 'Enter a valid commission rate (> 0%) and agency split (0–100%).' });
      return;
    }
    const breakdown = calculateCommissionBreakdown(salePrice, ratePct, splitPct);

    const resolvedSaleDate = saleDate || getSastDateString();
    const calendarDays = getCalendarDaysBetween(listing.createdAt, resolvedSaleDate);
    const newSale: Sale = {
      id: `sale-${Date.now()}`,
      listingId: listing.id,
      listingTitle: listing.title,
      agentId: agent.id,
      agentName: agent.name,
      salePrice: Number(salePrice),
      commissionRatePct: ratePct,
      agencySplitPct: splitPct,
      grossCommission: breakdown.grossCommission,
      agencyFee: breakdown.agencyFee,
      agentPayout: breakdown.agentPayout,
      saleDate: resolvedSaleDate,
      periodId: periodId || listing.periodId || getQuarterInfoForDate(resolvedSaleDate).id,
      daysToSell: Math.max(1, Number(daysToSell ?? (calendarDays || listing.daysOnMarket || 1))),
      payoutStatus: 'Pending',
      notes: notes ? String(notes).trim() : undefined,
    };

    listing.status = 'Sold';
    listing.statusDates = applyStatusDateChange(listing.statusDates, 'Sold', resolvedSaleDate);
    if (daysToSell !== undefined) {
      listing.daysOnMarket = Math.max(1, Number(daysToSell));
    }

    store.sales.unshift(newSale);
    const mandateAlertSync = syncMandateExpiryNotifications(store, getSastDateString());
    if (mandateAlertSync.changed) {
      store.notifications = mandateAlertSync.notifications;
    }
    const triggered = evaluateMilestonesForSale(store, newSale);
    if (triggered.length > 0) {
      store.notifications.unshift(...triggered);
    }

    recordActivity(store, session, {
      action: 'sale_recorded',
      summary: `Recorded closed sale for ${listing.referenceCode} (${listing.title})`,
      details: `Sold for ${formatCurrency(newSale.salePrice)} · Agent: ${agent.name} · Net Payout: ${formatCurrency(newSale.agentPayout)}`,
      targetListingId: listing.id,
      targetListingRef: listing.referenceCode,
      targetAgentId: agent.id,
    });

    const rev = saveStore(store);
    broadcastLiveUpdate('all', 'sale_recorded', rev);
    res.status(201).json({
      sale: newSale,
      notificationsTriggered: triggered,
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.patch('/api/sales/:id/payout', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    if (!session.isAdmin) {
      res.status(403).json({ error: 'Only Principal Brokers / Admins can update payout status.' });
      return;
    }

    const { payoutStatus, payoutRef } = req.body ?? {};
    const validStatuses: PayoutStatus[] = ['Pending', 'Approved', 'Paid'];
    if (!validStatuses.includes(payoutStatus)) {
      res.status(400).json({ error: 'Invalid payout status.' });
      return;
    }
    const store = loadStore();
    const sale = store.sales.find((s) => s.id === req.params.id);
    if (!sale) {
      res.status(404).json({ error: 'Sale not found.' });
      return;
    }

    sale.payoutStatus = payoutStatus;
    if (payoutStatus === 'Paid') {
      sale.paidAt = getSastDateString();
      sale.payoutRef =
        payoutRef || `EFT-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    } else if (payoutRef) {
      sale.payoutRef = String(payoutRef).trim();
    }

    recordActivity(store, session, {
      action: 'payout_updated',
      summary: `Marked payout as ${payoutStatus} for ${sale.listingTitle}`,
      details: `Agent: ${sale.agentName} · Payout: ${formatCurrency(sale.agentPayout)}`,
      targetListingId: sale.listingId,
      targetAgentId: sale.agentId,
    });

    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'payout_updated', rev);
    res.json({
      sale,
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.post('/api/milestones', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    if (!session.isAdmin) {
      res.status(403).json({ error: 'Only Principal Brokers / Admins can create milestone rules.' });
      return;
    }
    const { title, description, triggerType, threshold, incentiveNote } = req.body ?? {};
    if (!title || !triggerType || typeof threshold !== 'number' || threshold <= 0) {
      res.status(400).json({ error: 'Title, trigger type, and positive threshold are required.' });
      return;
    }
    const store = loadStore();
    const newRule: MilestoneRule = {
      id: `rule-${Date.now()}`,
      title: String(title).trim(),
      description: String(description || title).trim(),
      triggerType,
      threshold: Number(threshold),
      incentiveNote: String(incentiveNote || 'Team Recognition').trim(),
      enabled: true,
    };
    store.milestoneRules.push(newRule);
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'milestones_updated', rev);
    res.status(201).json({
      rule: newRule,
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.patch('/api/milestones/:id', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    if (!session.isAdmin) {
      res.status(403).json({ error: 'Only Principal Brokers / Admins can modify milestone rules.' });
      return;
    }
    const store = loadStore();
    const rule = store.milestoneRules.find((r) => r.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Milestone rule not found.' });
      return;
    }
    const patch = req.body ?? {};
    if (patch.enabled !== undefined) rule.enabled = Boolean(patch.enabled);
    if (patch.threshold !== undefined && Number(patch.threshold) > 0) {
      rule.threshold = Number(patch.threshold);
    }
    if (patch.incentiveNote !== undefined) {
      rule.incentiveNote = String(patch.incentiveNote).trim();
    }
    if (patch.title !== undefined) {
      rule.title = String(patch.title).trim();
    }
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'milestones_updated', rev);
    res.json({
      rule,
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.patch('/api/notifications/:id/read', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    const store = loadStore();
    const notification = store.notifications.find((n) => n.id === req.params.id);
    if (!notification) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    if (
      !session.isAdmin &&
      !isMandateNotificationForAgent(notification, session.agentId, store.listings)
    ) {
      res.status(403).json({ error: 'You can only acknowledge your own mandate renewal alerts.' });
      return;
    }
    notification.read = true;
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'notifications_updated', rev);
    res.json({
      notification,
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.post('/api/notifications/mark-all-read', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    const store = loadStore();
    for (const n of store.notifications) {
      if (
        session.isAdmin ||
        isMandateNotificationForAgent(n, session.agentId, store.listings)
      ) {
        n.read = true;
      }
    }
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'notifications_updated', rev);
    res.json({ store: scopeStoreForAgent(store, session.agentId, session.isAdmin) });
  });

  app.post('/api/weekly-summaries', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    if (!session.isAdmin) {
      res.status(403).json({ error: 'Full access required to publish weekly summaries.' });
      return;
    }

    const { periodId, agentId, weekEnding, entries, notes } = req.body ?? {};
    const resolvedAgentId = session.isAdmin ? String(agentId || session.agentId) : session.agentId;

    if (!periodId || !resolvedAgentId || !weekEnding || !Array.isArray(entries) || entries.length === 0) {
      res.status(400).json({ error: 'Period, agent, week ending date, and at least one property entry are required.' });
      return;
    }

    const store = loadStore();
    const listingMap = new Map(store.listings.map((l) => [l.id, l]));
    const agentMap = new Map(store.agents.map((a) => [a.id, a]));

    const validEntries = entries
      .map((e: { listingId?: string; inquiries?: number; viewings?: number; daysOnMarket?: number }) => ({
        listingId: String(e.listingId ?? ''),
        inquiries: Math.max(0, Number(e.inquiries ?? 0)),
        viewings: Math.max(0, Number(e.viewings ?? 0)),
        daysOnMarket: Math.max(0, Number(e.daysOnMarket ?? 0)),
      }))
      .filter((e) => {
        const listing = listingMap.get(e.listingId);
        if (!listing) return false;
        return session.isAdmin || listing.agentId === session.agentId;
      });

    if (validEntries.length === 0) {
      res.status(400).json({ error: 'Select at least one valid property listing for the weekly summary.' });
      return;
    }

    const weekLabel = formatWeekLabel(String(weekEnding));
    const nowIso = new Date().toISOString();
    const created: AgentWeeklySummary[] = [];

    if (session.isAdmin && resolvedAgentId === 'ALL') {
      const grouped = new Map<string, typeof validEntries>();
      for (const entry of validEntries) {
        const listing = listingMap.get(entry.listingId)!;
        const list = grouped.get(listing.agentId) ?? [];
        list.push(entry);
        grouped.set(listing.agentId, list);
      }
      for (const [aId, agentEntries] of grouped.entries()) {
        const agent = agentMap.get(aId);
        if (!agent) continue;
        created.push({
          id: `ws-${Date.now()}-${aId}-${Math.random().toString(36).slice(2, 6)}`,
          periodId: String(periodId),
          agentId: agent.id,
          agentName: agent.name,
          weekEnding: String(weekEnding),
          weekLabel,
          entries: agentEntries,
          notes: notes ? String(notes).trim() : undefined,
          publishedAt: nowIso,
          source: 'manual',
        });
      }
    } else {
      const agent = agentMap.get(resolvedAgentId);
      if (!agent) {
        res.status(404).json({ error: 'Selected agent not found.' });
        return;
      }
      created.push({
        id: `ws-${Date.now()}-${agent.id}`,
        periodId: String(periodId),
        agentId: agent.id,
        agentName: agent.name,
        weekEnding: String(weekEnding),
        weekLabel,
        entries: validEntries,
        notes: notes ? String(notes).trim() : undefined,
        publishedAt: nowIso,
        source: 'manual',
      });
    }

    for (const entry of validEntries) {
      const listing = listingMap.get(entry.listingId);
      if (listing) {
        listing.inquiries += entry.inquiries;
        listing.viewings += entry.viewings;
        listing.daysOnMarket = Math.max(listing.daysOnMarket, entry.daysOnMarket);
      }
    }

    store.weeklySummaries.unshift(...created);
    store.weeklySummarySchedule.lastReleasedAt = nowIso;
    recordActivity(store, session, {
      action: 'weekly_summary',
      summary: `Published ${created.length} weekly performance summar${created.length === 1 ? 'y' : 'ies'}`,
      details: `${weekLabel} · ${validEntries.length} property update${validEntries.length === 1 ? '' : 's'}`,
      targetAgentId: resolvedAgentId === 'ALL' ? undefined : resolvedAgentId,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'weekly_summary_updated', rev);
    res.status(201).json({
      count: created.length,
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.patch('/api/weekly-summary-schedule', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;
    if (!session.isAdmin) {
      res.status(403).json({ error: 'Only Principal Brokers / Admins can update the weekly schedule.' });
      return;
    }

    const { enabled, dayOfWeek } = req.body ?? {};
    const store = loadStore();
    const todayStr = getSastDateString();

    if (enabled !== undefined) {
      store.weeklySummarySchedule.enabled = Boolean(enabled);
    }
    if (dayOfWeek !== undefined) {
      const parsedDay = Number(dayOfWeek);
      if (!Number.isInteger(parsedDay) || parsedDay < 0 || parsedDay > 6) {
        res.status(400).json({ error: 'Day of week must be between 0 (Sunday) and 6 (Saturday).' });
        return;
      }
      store.weeklySummarySchedule.dayOfWeek = parsedDay;
      store.weeklySummarySchedule.nextReleaseDate = getNextReleaseDateAfter(
        parsedDay,
        todayStr,
        true,
      );
    }

    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'weekly_summary_updated', rev);
    res.json({ store: scopeStoreForAgent(store, session.agentId, session.isAdmin) });
  });

  app.post('/api/calendar-events', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const { title, date, time, type, listingId, agentId, notes } = req.body ?? {};
    if (!title || !date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      res.status(400).json({ error: 'Event title and valid date (YYYY-MM-DD) are required.' });
      return;
    }
    const validTypes: CalendarEventType[] = ['Viewing', 'Valuation', 'Handover', 'Reminder'];
    const resolvedType: CalendarEventType = validTypes.includes(type) ? type : 'Viewing';
    const store = loadStore();

    const resolvedListingId = listingId ? String(listingId) : undefined;
    if (!session.isAdmin && resolvedListingId) {
      const targetListing = store.listings.find((l) => l.id === resolvedListingId);
      if (!targetListing || targetListing.agentId !== session.agentId) {
        res.status(403).json({
          error: 'You can only attach calendar events to your own property listings.',
        });
        return;
      }
    }

    const resolvedAgentId = session.isAdmin
      ? agentId
        ? String(agentId)
        : undefined
      : session.agentId;

    const list = store.calendarEvents ?? [];
    const newEvent: CalendarEvent = {
      id: `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: String(title).trim(),
      date: String(date),
      time: time && /^\d{2}:\d{2}$/.test(String(time)) ? String(time) : '09:00',
      type: resolvedType,
      listingId: resolvedListingId,
      agentId: resolvedAgentId,
      notes: notes ? String(notes).trim() : undefined,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    store.calendarEvents = [newEvent, ...list];
    recordActivity(store, session, {
      action: 'calendar_event',
      summary: `Scheduled ${newEvent.type.toLowerCase()}: ${newEvent.title}`,
      details: `${newEvent.date} at ${newEvent.time}`,
      targetListingId: newEvent.listingId,
      targetAgentId: newEvent.agentId,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'calendar_updated', rev);
    res.status(201).json({
      event: newEvent,
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.patch('/api/calendar-events/:id', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const store = loadStore();
    const list = store.calendarEvents ?? [];
    const idx = list.findIndex((ev) => ev.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Calendar event not found.' });
      return;
    }
    const existing = list[idx];
    if (!session.isAdmin && existing.agentId !== session.agentId) {
      res.status(403).json({ error: 'You can only update your own calendar events.' });
      return;
    }
    const patch = req.body ?? {};
    list[idx] = {
      ...existing,
      title: patch.title !== undefined ? String(patch.title).trim() : existing.title,
      date:
        patch.date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(patch.date))
          ? String(patch.date)
          : existing.date,
      time:
        patch.time !== undefined && /^\d{2}:\d{2}$/.test(String(patch.time))
          ? String(patch.time)
          : existing.time,
      type: patch.type ?? existing.type,
      notes: patch.notes !== undefined ? String(patch.notes).trim() || undefined : existing.notes,
      completed: patch.completed !== undefined ? Boolean(patch.completed) : existing.completed,
    };
    store.calendarEvents = list;
    recordActivity(store, session, {
      action: 'calendar_event',
      summary:
        patch.completed !== undefined
          ? `${list[idx].completed ? 'Completed' : 'Reopened'} calendar event: ${list[idx].title}`
          : `Updated calendar event: ${list[idx].title}`,
      details: `${list[idx].date} at ${list[idx].time}`,
      targetListingId: list[idx].listingId,
      targetAgentId: list[idx].agentId,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'calendar_updated', rev);
    res.json({
      event: list[idx],
      store: scopeStoreForAgent(store, session.agentId, session.isAdmin),
    });
  });

  app.delete('/api/calendar-events/:id', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const store = loadStore();
    const list = store.calendarEvents ?? [];
    const existing = list.find((ev) => ev.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Calendar event not found.' });
      return;
    }
    if (!session.isAdmin && existing.agentId !== session.agentId) {
      res.status(403).json({ error: 'You can only delete your own calendar events.' });
      return;
    }
    store.calendarEvents = list.filter((ev) => ev.id !== req.params.id);
    recordActivity(store, session, {
      action: 'calendar_event',
      summary: `Removed calendar event: ${existing.title}`,
      details: `${existing.date} at ${existing.time}`,
      targetListingId: existing.listingId,
      targetAgentId: existing.agentId,
    });
    const rev = saveStore(store);
    broadcastLiveUpdate('workspace', 'calendar_updated', rev);
    res.json({ store: scopeStoreForAgent(store, session.agentId, session.isAdmin) });
  });

  app.post('/api/sync/hydrate-cloud', (req, res) => {
    const session = requireAgentSession(req, res);
    if (!session) return;

    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Invalid cloud hydration payload.' });
      return;
    }

    const boundedArray = <T,>(val: unknown, max: number): T[] | undefined => {
      if (!Array.isArray(val)) return undefined;
      return val.slice(0, max) as T[];
    };

    const store = loadStore();
    const { store: merged, changed } = mergeLiveServerWithCloud(
      store,
      {
        listings: boundedArray<Listing>(body.listings, 500),
        agents: session.isAdmin ? boundedArray<Agent>(body.agents, 200) : undefined,
        periods: session.isAdmin ? boundedArray(body.periods, 50) : undefined,
        sales: session.isAdmin ? boundedArray<Sale>(body.sales, 1000) : undefined,
        milestoneRules: session.isAdmin ? boundedArray<MilestoneRule>(body.milestoneRules, 100) : undefined,
        notifications: session.isAdmin ? boundedArray(body.notifications, 300) : undefined,
        weeklySummaries: session.isAdmin
          ? boundedArray<AgentWeeklySummary>(body.weeklySummaries, 500)
          : undefined,
        calendarEvents: session.isAdmin
          ? boundedArray<CalendarEvent>(body.calendarEvents, 500)
          : boundedArray<CalendarEvent>(body.calendarEvents, 200)?.filter(
              (ev) => ev && ev.agentId === session.agentId,
            ),
        weeklySummarySchedule:
          session.isAdmin && body.weeklySummarySchedule && typeof body.weeklySummarySchedule === 'object'
            ? body.weeklySummarySchedule
            : undefined,
        deletedListingIds: boundedArray<string>(body.deletedListingIds, 100),
      },
      { isAdmin: session.isAdmin, actorAgentId: session.agentId },
    );

    if (changed) {
      const rev = saveStore(merged);
      broadcastLiveUpdate('all', 'listing_updated', rev);
    }

    res.json({
      changed,
      store: scopeStoreForAgent(merged, session.agentId, session.isAdmin),
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const distDir = path.resolve(__dirname, 'dist');
  const hasDistBuild = fs.existsSync(path.join(distDir, 'index.html'));
  const useViteDev =
    process.env.NODE_ENV === 'development' ||
    (process.env.NODE_ENV !== 'production' && !hasDistBuild);

  if (useViteDev) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: hmrDisabled ? false : true,
        watch: hmrDisabled ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );
    app.use(
      express.static(distDir, {
        maxAge: '1d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const isFreshSeed = !hasPersistedStoreFile();

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mohoeshoe Street Properties portal running on http://localhost:${PORT}`);
    // Hydrate from Cloud Firestore asynchronously after binding the port so
    // external network latency never delays or blocks server startup.
    void hydrateStoreFromPublicFirestore({ isFreshSeed })
      .then((result) => {
        if (result.hydrated) {
          broadcastLiveUpdate('all', 'listing_updated', getStoreRevision());
        }
      })
      .catch(() => {
        // Non-blocking fallback to local store if offline
      });
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mohoeshoe Street Properties server:', err);
  process.exit(1);
});
