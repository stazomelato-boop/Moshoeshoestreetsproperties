import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { getNextReleaseDateAfter, getSastDateString } from '../src/lib/metrics.ts';
import type { AgencyStore } from '../src/lib/types.ts';
import { createSeedStore } from './seed.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PRIMARY_DATA_DIR = path.resolve(__dirname, '..', 'data');
const FALLBACK_DATA_DIR = path.join(os.tmpdir(), 'mohoeshoe-data');

function resolveStorePath(): string {
  for (const dir of [PRIMARY_DATA_DIR, FALLBACK_DATA_DIR]) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      return path.join(dir, 'mohoeshoe-store.json');
    } catch {
      // Try next writable location
    }
  }
  return path.join(PRIMARY_DATA_DIR, 'mohoeshoe-store.json');
}

let memoryFallbackStore: AgencyStore | null = null;
let storeRevision = 1;

export function hasPersistedStoreFile(): boolean {
  const storePath = resolveStorePath();
  return fs.existsSync(storePath);
}

export function getStoreRevision(): number {
  return storeRevision;
}

function writeStoreAtomically(storePath: string, payload: string): void {
  const tempPath = `${storePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, payload, 'utf-8');
  fs.renameSync(tempPath, storePath);
}

export function loadStore(): AgencyStore {
  const storePath = resolveStorePath();
  if (!fs.existsSync(storePath)) {
    const seeded = memoryFallbackStore ?? createSeedStore();
    try {
      writeStoreAtomically(storePath, JSON.stringify(seeded, null, 2));
    } catch {
      memoryFallbackStore = seeded;
    }
    return seeded;
  }
  try {
    const raw = fs.readFileSync(storePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AgencyStore>;
    const todayStr = getSastDateString();
    const existingAgents = parsed.agents ?? [];
    const existingIds = new Set(existingAgents.map((a) => a.id));
    const existingNames = new Set(
      existingAgents.map((a) => a.name.trim().toLowerCase()),
    );
    const missingSeedAgents = createSeedStore().agents.filter(
      (seedAgent) =>
        !existingIds.has(seedAgent.id) &&
        !existingNames.has(seedAgent.name.trim().toLowerCase()),
    );
    const mergedAgents =
      missingSeedAgents.length > 0
        ? [...existingAgents, ...missingSeedAgents]
        : existingAgents;

    const loaded: AgencyStore = {
      periods: parsed.periods ?? [],
      agents: mergedAgents,
      listings: parsed.listings ?? [],
      sales: parsed.sales ?? [],
      milestoneRules: parsed.milestoneRules ?? [],
      notifications: parsed.notifications ?? [],
      weeklySummaries: parsed.weeklySummaries ?? [],
      weeklySummarySchedule: parsed.weeklySummarySchedule ?? {
        enabled: true,
        dayOfWeek: 5,
        nextReleaseDate: getNextReleaseDateAfter(5, todayStr, true),
      },
      calendarEvents: parsed.calendarEvents ?? [],
      clientInquiries: parsed.clientInquiries ?? [],
      activityLogs: parsed.activityLogs ?? [],
    };

    if (missingSeedAgents.length > 0) {
      try {
        writeStoreAtomically(storePath, JSON.stringify(loaded, null, 2));
      } catch {
        // Non-blocking fallback
      }
    }

    return loaded;
  } catch {
    const seeded = memoryFallbackStore ?? createSeedStore();
    try {
      writeStoreAtomically(storePath, JSON.stringify(seeded, null, 2));
    } catch {
      memoryFallbackStore = seeded;
    }
    return seeded;
  }
}

export function saveStore(store: AgencyStore): number {
  const storePath = resolveStorePath();
  storeRevision += 1;
  const serialized = JSON.stringify(store, null, 2);
  try {
    writeStoreAtomically(storePath, serialized);
  } catch {
    try {
      fs.writeFileSync(storePath, serialized, 'utf-8');
    } catch {
      memoryFallbackStore = store;
    }
  }
  return storeRevision;
}
