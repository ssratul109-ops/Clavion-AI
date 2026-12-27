import { useCallback, useEffect, useState } from 'react';
import {
  browserLocalPersistence,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import type { UserProfileRecord } from '../types/clavion';
import { fetchAdminSession, syncUserSession } from '../lib/adminApi';
import { ensureUserProfile, updateUserProfile } from '../lib/clavionStore';
import {
  auth,
  basicGoogleAuthProvider,
  clearWorkspaceAccessToken,
  googleWorkspaceProvider,
  setWorkspaceAccessToken,
  subscribeWorkspaceAccessToken,
} from '../lib/firebase';
import {
  classifyFirebaseAuthError,
  detectMobileAuthEnvironment,
  type ClassifiedAuthIssue,
} from '../lib/mobileAuth';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authIssue, setAuthIssue] = useState<ClassifiedAuthIssue | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);

  useEffect(() => {
    return subscribeWorkspaceAccessToken(setWorkspaceToken);
  }, []);

  // Ensure local persistence survives mobile PWA relaunches and complete any pending OAuth redirect login.
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch {
        // Fallback to Firebase default persistence in restricted storage environments
      }
      try {
        const redirectResult = await getRedirectResult(auth);
        if (active && redirectResult) {
          const credential = GoogleAuthProvider.credentialFromResult(redirectResult);
          if (credential?.accessToken) {
            setWorkspaceAccessToken(credential.accessToken);
          }
          setAuthIssue(null);
        }
      } catch (err) {
        if (!active) return;
        const classified = classifyFirebaseAuthError(err);
        if (!classified.ignore) {
          setAuthIssue(classified);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setAuthIssue(null);
        try {
          const loaded = await ensureUserProfile(
            nextUser.uid,
            nextUser.displayName || nextUser.email?.split('@')[0] || 'User',
          );
          setProfile(loaded);
        } catch (err) {
          console.error('Failed to load user profile:', err);
        }

        try {
          const [, adminRes] = await Promise.allSettled([
            syncUserSession(),
            fetchAdminSession(),
          ]);
          if (adminRes.status === 'fulfilled') {
            setIsSuperAdmin(Boolean(adminRes.value.authorized));
          } else {
            setIsSuperAdmin(false);
          }
        } catch {
          setIsSuperAdmin(false);
        }
      } else {
        clearWorkspaceAccessToken();
        setProfile(null);
        setIsSuperAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogleRedirect = useCallback(async () => {
    setSigningIn(true);
    setAuthIssue(null);
    const env = detectMobileAuthEnvironment();
    try {
      await setPersistence(auth, browserLocalPersistence).catch(() => undefined);
      await signInWithRedirect(auth, basicGoogleAuthProvider);
    } catch (err) {
      const classified = classifyFirebaseAuthError(err, env);
      if (!classified.ignore) {
        setAuthIssue(classified);
      }
      setSigningIn(false);
    }
  }, []);

  const signInWithGoogle = useCallback(
    async (options?: { forcePopup?: boolean; allowWebViewAttempt?: boolean }) => {
      setSigningIn(true);
      setAuthIssue(null);
      const env = detectMobileAuthEnvironment();

      // Google blocks OAuth 403 disallowed_useragent inside Android/iOS embedded WebViews & in-app browsers.
      if (env.isEmbeddedWebView && !options?.allowWebViewAttempt) {
        setAuthIssue({
          code: 'auth/disallowed-useragent',
          message: env.isAndroid
            ? 'Mobile in-app browsers & WebViews block Google Sign-In. Tap "Open in Chrome" to sign in securely.'
            : 'In-app browsers block Google Sign-In. Open this app in Safari or Chrome to sign in.',
          actionHint: 'open_external_browser',
          shouldFallbackToRedirect: false,
        });
        setSigningIn(false);
        return;
      }

      // On installed iOS Home Screen PWAs, popups open Safari cleanly via full-page redirect fallback.
      if (env.isIOS && env.isStandalone && !options?.forcePopup) {
        try {
          await setPersistence(auth, browserLocalPersistence).catch(() => undefined);
          await signInWithRedirect(auth, basicGoogleAuthProvider);
          return;
        } catch (err) {
          const classified = classifyFirebaseAuthError(err, env);
          if (!classified.ignore) {
            setAuthIssue(classified);
          }
          setSigningIn(false);
          return;
        }
      }

      try {
        await setPersistence(auth, browserLocalPersistence).catch(() => undefined);
        const result = await signInWithPopup(auth, basicGoogleAuthProvider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          setWorkspaceAccessToken(credential.accessToken);
        }
      } catch (err) {
        const classified = classifyFirebaseAuthError(err, env);
        if (classified.ignore) {
          setSigningIn(false);
          return;
        }
        if (classified.shouldFallbackToRedirect) {
          try {
            await signInWithRedirect(auth, basicGoogleAuthProvider);
            return;
          } catch (redirectErr) {
            const redirectIssue = classifyFirebaseAuthError(redirectErr, env);
            if (!redirectIssue.ignore) {
              setAuthIssue(redirectIssue);
            }
          }
        } else {
          setAuthIssue(classified);
        }
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const reconnectWorkspace = useCallback(async (): Promise<string | null> => {
    setSigningIn(true);
    setAuthIssue(null);
    const env = detectMobileAuthEnvironment();
    try {
      const result = await signInWithPopup(auth, googleWorkspaceProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || null;
      setWorkspaceAccessToken(token);
      return token;
    } catch (err) {
      const classified = classifyFirebaseAuthError(err, env);
      if (classified.shouldFallbackToRedirect) {
        try {
          await signInWithRedirect(auth, googleWorkspaceProvider);
          return null;
        } catch (redirectErr) {
          const redirectIssue = classifyFirebaseAuthError(redirectErr, env);
          if (!redirectIssue.ignore) setAuthIssue(redirectIssue);
          return null;
        }
      }
      if (!classified.ignore) {
        setAuthIssue(classified);
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthIssue(null);
    setIsSuperAdmin(false);
    clearWorkspaceAccessToken();
    await signOut(auth);
  }, []);

  const dismissAuthError = useCallback(() => {
    setAuthIssue(null);
  }, []);

  const saveProfile = useCallback(
    async (updates: Partial<Omit<UserProfileRecord, 'uid'>>) => {
      if (!user) return;
      setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
      try {
        await updateUserProfile(user.uid, updates);
      } catch (err) {
        setAuthIssue({
          code: 'firestore/profile-save-error',
          message: err instanceof Error ? err.message : 'Unable to save workspace preferences.',
          actionHint: 'none',
          shouldFallbackToRedirect: false,
        });
      }
    },
    [user],
  );

  return {
    user,
    authReady,
    profile,
    signingIn,
    authError: authIssue?.message ?? null,
    authIssue,
    dismissAuthError,
    isSuperAdmin,
    workspaceToken,
    signInWithGoogle,
    signInWithGoogleRedirect,
    reconnectWorkspace,
    signOutUser,
    saveProfile,
  };
}
