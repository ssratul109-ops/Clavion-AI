import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import type { UserProfileRecord } from '../types/clavion';
import { fetchAdminSession, syncUserSession } from '../lib/adminApi';
import { ensureUserProfile, updateUserProfile } from '../lib/clavionStore';
import { auth, googleAuthProvider } from '../lib/firebase';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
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
        setProfile(null);
        setIsSuperAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    setIsSuperAdmin(false);
    await signOut(auth);
  }, []);

  const saveProfile = useCallback(
    async (updates: Partial<Omit<UserProfileRecord, 'uid'>>) => {
      if (!user) return;
      setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
      try {
        await updateUserProfile(user.uid, updates);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to save workspace preferences.');
      }
    },
    [user],
  );

  return {
    user,
    authReady,
    profile,
    signingIn,
    authError,
    isSuperAdmin,
    signInWithGoogle,
    signOutUser,
    saveProfile,
  };
}
