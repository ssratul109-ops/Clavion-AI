import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

const FIRESTORE_DATABASE_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-0f45ea02-e176-44d7-a743-aa09f415e505';

function createFirestoreClient(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: {
          timeoutSeconds: 20,
        },
      },
      FIRESTORE_DATABASE_ID,
    );
  } catch {
    return getFirestore(app, FIRESTORE_DATABASE_ID);
  }
}

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/calendar.events',
] as const;

export const db = createFirestoreClient();
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  googleAuthProvider.addScope(scope);
}
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage).
let cachedWorkspaceAccessToken: string | null = null;
const workspaceTokenListeners = new Set<(token: string | null) => void>();

export function setWorkspaceAccessToken(token: string | null): void {
  cachedWorkspaceAccessToken = token && token.trim() ? token.trim() : null;
  workspaceTokenListeners.forEach((fn) => fn(cachedWorkspaceAccessToken));
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function clearWorkspaceAccessToken(): void {
  setWorkspaceAccessToken(null);
}

export function subscribeWorkspaceAccessToken(
  listener: (token: string | null) => void,
): () => void {
  workspaceTokenListeners.add(listener);
  listener(cachedWorkspaceAccessToken);
  return () => {
    workspaceTokenListeners.delete(listener);
  };
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    clearWorkspaceAccessToken();
  }
});

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  const ref = doc(db, 'test', 'connection');
  try {
    await getDocFromServer(ref);
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      try {
        await getDocFromServer(ref);
      } catch (retryError) {
        if (
          retryError instanceof Error &&
          retryError.message.includes('the client is offline')
        ) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
  }
}

void testConnection();
