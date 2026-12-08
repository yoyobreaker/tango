import { useCallback, useEffect, useRef, useState } from 'react';
import {
  acceptInvite,
  getSettings,
  getUser,
  handleAuthCallback,
  login,
  logout,
  MissingIdentityError,
  oauthLogin,
  onAuthChange,
  requestPasswordRecovery,
  signup,
  updateUser,
  type AuthProvider,
  type Settings as IdentitySettings,
  type User,
} from '@netlify/identity';
import type { PersistedState } from '../types/vocab';
import {
  fetchCloudState,
  mergePersistedStates,
  pushCloudState,
} from '../utils/cloudSync';

export type CloudSyncStatus =
  | 'signed-out'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'unconfigured'
  | 'error';

interface UseCloudSyncOptions {
  state: PersistedState;
  onApplyMergedState: (merged: PersistedState) => void;
  onClearLocalData: () => void;
  onNotify?: (msg: string) => void;
}

export function useCloudSync({
  state,
  onApplyMergedState,
  onClearLocalData,
  onNotify,
}: UseCloudSyncOptions) {
  const [user, setUser] = useState<User | null>(null);
  const [identitySettings, setIdentitySettings] = useState<IdentitySettings | null>(null);
  const [identityConfigured, setIdentityConfigured] = useState(true);
  const [authReady, setAuthReady] = useState(false);

  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(null);
  const [needsRecoveryReset, setNeedsRecoveryReset] = useState(false);
  const [shouldOpenAuthModal, setShouldOpenAuthModal] = useState(false);

  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('signed-out');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const revisionRef = useRef<number | null>(null);
  const stateRef = useRef<PersistedState>(state);
  const userRef = useRef<User | null>(user);
  const skipNextAutoPushRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);

  stateRef.current = state;
  userRef.current = user;

  const pullAndMerge = useCallback(
    async (notifySuccess = false) => {
      if (!userRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline');
        return;
      }

      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const fetched = await fetchCloudState();
        let merged = stateRef.current;

        if (fetched.exists && fetched.state) {
          merged = mergePersistedStates(stateRef.current, fetched.state);
          skipNextAutoPushRef.current = true;
          onApplyMergedState(merged);
        }

        const pushRes = await pushCloudState(
          merged,
          fetched.exists ? fetched.revision : null,
          false
        );

        if (pushRes.conflict && pushRes.state) {
          const reconciled = mergePersistedStates(merged, pushRes.state);
          skipNextAutoPushRef.current = true;
          onApplyMergedState(reconciled);
          const retryRes = await pushCloudState(reconciled, pushRes.revision, true);
          revisionRef.current = retryRes.revision;
          setLastSyncedAt(retryRes.updatedAt);
        } else {
          revisionRef.current = pushRes.revision;
          setLastSyncedAt(pushRes.updatedAt);
        }

        setSyncStatus('synced');
        if (notifySuccess) {
          onNotify?.('雲端學習紀錄已完成雙向同步！');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '雲端同步失敗';
        setSyncError(msg);
        setSyncStatus('error');
      }
    },
    [onApplyMergedState, onNotify]
  );

  // Initialize Identity, handle OAuth/invite/recovery URL hash callbacks, subscribe to auth changes
  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const settings = await getSettings();
        if (!mounted) return;
        setIdentitySettings(settings);
        setIdentityConfigured(true);
      } catch (err) {
        if (!mounted) return;
        if (err instanceof MissingIdentityError) {
          setIdentityConfigured(false);
          setSyncStatus('unconfigured');
          setAuthReady(true);
          return;
        }
        // Identity endpoint unreachable (offline or not enabled)
        setIdentityConfigured(false);
        setSyncStatus('unconfigured');
      }

      try {
        const cb = await handleAuthCallback();
        if (!mounted) return;
        if (cb?.type === 'invite' && cb.token) {
          setPendingInviteToken(cb.token);
          setShouldOpenAuthModal(true);
        } else if (cb?.type === 'recovery') {
          setNeedsRecoveryReset(true);
          setShouldOpenAuthModal(true);
          if (cb.user) {
            setUser(cb.user);
            userRef.current = cb.user;
          }
        } else if (cb?.user) {
          setUser(cb.user);
          userRef.current = cb.user;
          onNotify?.(`已登入：${cb.user.email ?? '會員帳號'}`);
        }
      } catch (err) {
        if (mounted) {
          const msg = err instanceof Error ? err.message : '驗證連結處理失敗';
          setSyncError(msg);
        }
      }

      try {
        const existing = await getUser();
        if (!mounted) return;
        setUser(existing);
        userRef.current = existing;
        if (existing) {
          void pullAndMerge(false);
        } else {
          setSyncStatus('signed-out');
        }
      } catch {
        if (mounted) {
          setUser(null);
          userRef.current = null;
        }
      } finally {
        if (mounted) setAuthReady(true);
      }
    }

    void init();

    const unsub = onAuthChange((event, nextUser) => {
      if (!mounted) return;
      setUser(nextUser);
      userRef.current = nextUser;

      if (event === 'recovery') {
        setNeedsRecoveryReset(true);
        setShouldOpenAuthModal(true);
      } else if (event === 'logout' || !nextUser) {
        revisionRef.current = null;
        setLastSyncedAt(null);
        setSyncStatus('signed-out');
        setSyncError(null);
      } else if (event === 'login') {
        void pullAndMerge(true);
      }
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, [onNotify, pullAndMerge]);

  // Debounced automatic push whenever local learning state updates while signed in
  useEffect(() => {
    if (!user) return;
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      if (!userRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline');
        return;
      }

      setSyncStatus('syncing');
      void pushCloudState(stateRef.current, revisionRef.current, false)
        .then(async (res) => {
          if (res.conflict && res.state) {
            const merged = mergePersistedStates(stateRef.current, res.state);
            skipNextAutoPushRef.current = true;
            onApplyMergedState(merged);
            const retry = await pushCloudState(merged, res.revision, true);
            revisionRef.current = retry.revision;
            setLastSyncedAt(retry.updatedAt);
          } else {
            revisionRef.current = res.revision;
            setLastSyncedAt(res.updatedAt);
          }
          setSyncError(null);
          setSyncStatus('synced');
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : '背景同步失敗';
          setSyncError(msg);
          setSyncStatus('error');
        });
    }, 2400);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [state, user, onApplyMergedState]);

  const signIn = useCallback(async (email: string, password: string) => {
    setSyncError(null);
    const loggedIn = await login(email.trim(), password);
    setUser(loggedIn);
    userRef.current = loggedIn;
    return loggedIn;
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, fullName?: string) => {
      setSyncError(null);
      const created = await signup(
        email.trim(),
        password,
        fullName?.trim() ? { full_name: fullName.trim() } : undefined
      );
      if (created.confirmedAt || identitySettings?.autoconfirm) {
        setUser(created);
        userRef.current = created;
      }
      return created;
    },
    [identitySettings?.autoconfirm]
  );

  const signInWithOAuth = useCallback((provider: AuthProvider) => {
    oauthLogin(provider);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    await requestPasswordRecovery(email.trim());
  }, []);

  const completeInvite = useCallback(
    async (password: string) => {
      if (!pendingInviteToken) {
        throw new Error('缺少邀請驗證代碼');
      }
      const joined = await acceptInvite(pendingInviteToken, password);
      setPendingInviteToken(null);
      setUser(joined);
      userRef.current = joined;
      onNotify?.(`帳號建立完成：${joined.email ?? ''}`);
      return joined;
    },
    [pendingInviteToken, onNotify]
  );

  const completePasswordRecovery = useCallback(
    async (newPassword: string) => {
      const updated = await updateUser({ password: newPassword });
      setNeedsRecoveryReset(false);
      setUser(updated);
      userRef.current = updated;
      onNotify?.('新密碼已設定完成並自動登入！');
      return updated;
    },
    [onNotify]
  );

  const signOut = useCallback(
    async (clearLocalData = false) => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      try {
        await logout();
      } catch {
        // Logout clears local cookies even if network call fails
      }
      setUser(null);
      userRef.current = null;
      revisionRef.current = null;
      setLastSyncedAt(null);
      setSyncError(null);
      setSyncStatus('signed-out');
      if (clearLocalData) {
        onClearLocalData();
        onNotify?.('已安全登出並清除此裝置的本機單字紀錄');
      } else {
        onNotify?.('已登出帳號（此裝置保留離線紀錄）');
      }
    },
    [onClearLocalData, onNotify]
  );

  return {
    user,
    identitySettings,
    identityConfigured,
    authReady,
    syncStatus,
    syncError,
    lastSyncedAt,
    pendingInviteToken,
    needsRecoveryReset,
    shouldOpenAuthModal,
    clearShouldOpenAuthModal: () => setShouldOpenAuthModal(false),
    signIn,
    signUp,
    signInWithOAuth,
    sendPasswordReset,
    completeInvite,
    completePasswordRecovery,
    signOut,
    syncNow: () => pullAndMerge(true),
  };
}
