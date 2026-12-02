import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  mergeColdStartStoreWithFirestore,
  parseFirestoreRestAgentContact,
  parseFirestoreRestFields,
  parseFirestoreRestListing,
  type FirestoreRestDocument,
} from '../src/lib/cloudPersistence.ts';
import type { Listing, PublicAgentContact } from '../src/lib/types.ts';
import { loadStore, saveStore } from './store.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIREBASE_CONFIG_PATH = path.resolve(
  __dirname,
  '..',
  'firebase-applet-config.json',
);

interface FirebaseConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
  apiKey?: string;
}

function readFirebaseConfig(): FirebaseConfigFile | null {
  try {
    if (!fs.existsSync(FIREBASE_CONFIG_PATH)) return null;
    const raw = fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8');
    return JSON.parse(raw) as FirebaseConfigFile;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 4500,
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function runPublicCollectionQuery(
  baseUrl: string,
  apiKey: string,
  collectionId: 'listings' | 'agent_contacts',
): Promise<FirestoreRestDocument[]> {
  const res = await fetchWithTimeout(
    `${baseUrl}:runQuery?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            compositeFilter: {
              op: 'AND',
              filters: [
                {
                  fieldFilter: {
                    field: { fieldPath: 'agencyId' },
                    op: 'EQUAL',
                    value: { stringValue: 'moshoeshoe-street' },
                  },
                },
                {
                  fieldFilter: {
                    field: { fieldPath: 'visibility' },
                    op: 'EQUAL',
                    value: { stringValue: 'public' },
                  },
                },
              ],
            },
          },
        },
      }),
    },
  );
  if (!res.ok) return [];
  const rows = (await res.json()) as Array<{ document?: FirestoreRestDocument }>;
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => r.document)
    .filter((d): d is FirestoreRestDocument => Boolean(d?.fields));
}

/**
 * Hydrates the server's store from Cloud Firestore's public collections on startup
 * so manually added listings and edits survive Cloud Run cold starts and redeploys.
 */
export async function hydrateStoreFromPublicFirestore(options: {
  isFreshSeed: boolean;
}): Promise<{ hydrated: boolean; listingCount: number }> {
  const cfg = readFirebaseConfig();
  if (!cfg?.projectId || !cfg?.firestoreDatabaseId || !cfg?.apiKey) {
    return { hydrated: false, listingCount: 0 };
  }

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId,
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents`;

  try {
    const settingRes = await fetchWithTimeout(
      `${baseUrl}/settings/workspace?key=${encodeURIComponent(cfg.apiKey)}`,
      { method: 'GET' },
    );
    if (!settingRes.ok) {
      return { hydrated: false, listingCount: 0 };
    }
    const settingDoc = (await settingRes.json()) as FirestoreRestDocument;
    const settingFields = parseFirestoreRestFields(settingDoc);
    if (!settingFields?.initialized) {
      return { hydrated: false, listingCount: 0 };
    }

    const [listingDocs, contactDocs] = await Promise.all([
      runPublicCollectionQuery(baseUrl, cfg.apiKey, 'listings'),
      runPublicCollectionQuery(baseUrl, cfg.apiKey, 'agent_contacts'),
    ]);

    const cloudListings: Listing[] = listingDocs
      .map((d) => parseFirestoreRestListing(d))
      .filter((l): l is Listing => l !== null);

    const cloudContacts: PublicAgentContact[] = contactDocs
      .map((d) => parseFirestoreRestAgentContact(d))
      .filter((a): a is PublicAgentContact => a !== null);

    if (cloudListings.length === 0 && cloudContacts.length === 0) {
      return { hydrated: false, listingCount: 0 };
    }

    const currentStore = loadStore();
    const { store: merged, changed } = mergeColdStartStoreWithFirestore(
      currentStore,
      {
        initialized: true,
        listings: cloudListings,
        agentContacts: cloudContacts,
      },
      { isFreshSeed: options.isFreshSeed },
    );

    if (changed) {
      saveStore(merged);
    }

    return { hydrated: true, listingCount: merged.listings.length };
  } catch {
    return { hydrated: false, listingCount: 0 };
  }
}
