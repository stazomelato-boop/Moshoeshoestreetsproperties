import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
  type FirestoreSettings,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);

function createFirestoreClient(): Firestore {
  try {
    const settings = {
      experimentalForceLongPolling: true,
      experimentalLongPollingOptions: {
        timeoutSeconds: 15,
      },
      // Disable Fetch readable streams so proxies, antivirus scanners, and mobile
      // networks never buffer Firestore WebChannel responses until the 10s timeout.
      useFetchStreams: false,
    } as FirestoreSettings;

    return initializeFirestore(
      app,
      settings,
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreClient();
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

let cachedReachable: boolean | null = null;

/**
 * Fast, non-blocking REST probe against the configured Firestore database.
 * Confirms the database exists and is reachable over standard HTTPS GET without
 * triggering a 10-second WebChannel timeout on restrictive networks or firewalls.
 */
export async function isFirestoreReachable(forceRefresh = false): Promise<boolean> {
  if (!forceRefresh && cachedReachable !== null) {
    return cachedReachable;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    cachedReachable = false;
    return false;
  }
  if (
    !firebaseConfig.projectId ||
    !firebaseConfig.firestoreDatabaseId ||
    !firebaseConfig.apiKey
  ) {
    cachedReachable = false;
    return false;
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4500);

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId,
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId,
    )}/documents/settings/workspace?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    // HTTP 200 (workspace initialized) or 404 NOT_FOUND for settings/workspace
    // both prove that the configured Firestore database is live and reachable.
    if (res.ok) {
      cachedReachable = true;
      return true;
    }

    const bodyText = await res.text().catch(() => '');
    if (res.status === 404 && bodyText.includes('settings/workspace')) {
      cachedReachable = true;
      return true;
    }

    if (res.status === 400 || bodyText.toLowerCase().includes('does not exist')) {
      console.error('Please check your Firebase configuration.');
    }
    cachedReachable = false;
    return false;
  } catch {
    // Network timeout or firewall blocking googleapis.com — operate seamlessly via server API.
    cachedReachable = false;
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Verifies the Firestore SDK connection when an admin explicitly connects Cloud Sync.
 */
export async function verifyFirestoreSdkConnection(): Promise<boolean> {
  const restOk = await isFirestoreReachable(true);
  if (!restOk) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      return false;
    }
    // Any non-offline server response (such as document not found) confirms reachability.
    return true;
  }
}

void isFirestoreReachable();
