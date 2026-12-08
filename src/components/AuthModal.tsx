import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  ExternalLink,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { AuthProvider, Settings as IdentitySettings, User } from '@netlify/identity';
import type { CloudSyncStatus } from '../hooks/useCloudSync';

interface AuthModalProps {
  user: User | null;
  identitySettings: IdentitySettings | null;
  identityConfigured: boolean;
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  pendingInviteToken: string | null;
  needsRecoveryReset: boolean;
  onSignIn: (email: string, password: string) => Promise<User>;
  onSignUp: (email: string, password: string, fullName?: string) => Promise<User>;
  onSignInWithOAuth: (provider: AuthProvider) => void;
  onSendPasswordReset: (email: string) => Promise<void>;
  onCompleteInvite: (password: string) => Promise<User>;
  onCompletePasswordRecovery: (newPassword: string) => Promise<User>;
  onSignOut: (clearLocalData: boolean) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onClose: () => void;
}

type AuthTab = 'login' | 'signup' | 'forgot';

const OAUTH_LABELS: Partial<Record<AuthProvider, string>> = {
  google: '使用 Google 帳號登入',
  github: '使用 GitHub 帳號登入',
  gitlab: '使用 GitLab 帳號登入',
  bitbucket: '使用 Bitbucket 帳號登入',
};

const IDENTITY_DASHBOARD_URL =
  'https://app.netlify.com/projects/inquisitive-biscotti-ecfdac/identity';

function getPasswordStrengthLabel(pw: string): { label: string; colorCls: string } {
  if (pw.length === 0) return { label: '', colorCls: '' };
  let score = 0;
  if (pw.length >= 10) score += 1;
  if (pw.length >= 14) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { label: '強度：偏弱（建議至少 10 碼含英數）', colorCls: 'text-[#FF3B30]' };
  if (score === 2) return { label: '強度：中等', colorCls: 'text-[#FF9500]' };
  return { label: '強度：安全良好 ✓', colorCls: 'text-[#34C759]' };
}

export function AuthModal({
  user,
  identitySettings,
  identityConfigured,
  syncStatus,
  syncError,
  lastSyncedAt,
  pendingInviteToken,
  needsRecoveryReset,
  onSignIn,
  onSignUp,
  onSignInWithOAuth,
  onSendPasswordReset,
  onCompleteInvite,
  onCompletePasswordRecovery,
  onSignOut,
  onSyncNow,
  onClose,
}: AuthModalProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmWipeLogout, setConfirmWipeLogout] = useState(false);

  const enabledOAuthProviders = (
    Object.entries(identitySettings?.providers ?? {}) as Array<[AuthProvider, boolean]>
  )
    .filter(([provider, enabled]) => enabled && provider !== 'email' && provider !== 'facebook')
    .map(([provider]) => provider);

  const strength = getPasswordStrengthLabel(password);

  const handleSubmitAuth = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);

    try {
      if (pendingInviteToken) {
        if (password.length < 10) {
          throw new Error('請設定至少 10 碼的安全密碼');
        }
        await onCompleteInvite(password);
        onClose();
        return;
      }

      if (needsRecoveryReset) {
        if (password.length < 10) {
          throw new Error('新密碼至少需要 10 個字元');
        }
        await onCompletePasswordRecovery(password);
        onClose();
        return;
      }

      if (tab === 'forgot') {
        await onSendPasswordReset(email);
        setFeedback('已寄出重設密碼信件，請至信箱點擊連結完成設定。');
        return;
      }

      if (tab === 'signup') {
        if (password.length < 10) {
          throw new Error('為了帳號安全，註冊密碼請設定至少 10 個字元');
        }
        const created = await onSignUp(email, password, fullName);
        if (created.confirmedAt || identitySettings?.autoconfirm) {
          onClose();
        } else {
          setFeedback('註冊成功！請先至電子信箱點擊驗證信中的連結，即可跨裝置登入同步。');
        }
        return;
      }

      await onSignIn(email, password);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '操作失敗，請稍後再試');
    } finally {
      setBusy(false);
    }
  };

  const syncedTimeText = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString('zh-TW', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '尚未同步';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="帳號登入與跨裝置雲端同步"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-[440px] max-h-[90dvh] rounded-t-[26px] sm:rounded-[26px] bg-[#F2F2F7] dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white flex flex-col overflow-hidden shadow-2xl border border-black/10 dark:border-white/15">
        {/* Header */}
        <div className="shrink-0 h-[54px] px-4 flex items-center justify-between border-b border-black/8 dark:border-white/10 bg-white/85 dark:bg-[#1C1C1E]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#007AFF] dark:text-[#64D2FF]" />
            <span className="text-[16px] font-bold">帳號登入與跨裝置同步</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="w-8 h-8 rounded-full bg-black/6 dark:bg-white/10 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
          {/* Special flows: Invite Accept or Password Recovery Reset */}
          {(pendingInviteToken || needsRecoveryReset) && (
            <form
              onSubmit={(e) => void handleSubmitAuth(e)}
              className="rounded-2xl bg-white dark:bg-[#2C2C2E] p-4 border border-black/6 dark:border-white/10 space-y-3"
            >
              <div className="flex items-center gap-2 text-[14.5px] font-bold">
                <KeyRound className="w-4 h-4 text-[#007AFF]" />
                <span>
                  {pendingInviteToken ? '完成受邀帳號密碼設定' : '設定你的新密碼'}
                </span>
              </div>
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="請輸入至少 10 碼新密碼"
                className="w-full h-[44px] px-3 rounded-xl bg-[#F2F2F7] dark:bg-[#1C1C1E] border border-black/8 dark:border-white/12 text-[14px]"
              />
              {strength.label && (
                <p className={`text-[11.5px] font-semibold ${strength.colorCls}`}>
                  {strength.label}
                </p>
              )}
              {errorMsg && (
                <p className="text-[12.5px] font-semibold text-[#FF3B30]">{errorMsg}</p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] rounded-xl bg-[#007AFF] text-white font-bold text-[14.5px] disabled:opacity-50"
              >
                {busy ? '處理中…' : '確認儲存並登入'}
              </button>
            </form>
          )}

          {/* Logged-in Account View */}
          {!pendingInviteToken && !needsRecoveryReset && user && (
            <>
              <div className="rounded-2xl bg-white dark:bg-[#2C2C2E] p-4 border border-black/6 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#34C759]/15 text-[#248A3D] dark:text-[#30D158] flex items-center justify-center shrink-0">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-bold truncate">
                        {user.name || user.email || '已登入會員'}
                      </div>
                      {user.email && (
                        <div className="text-[12px] text-zinc-500 dark:text-zinc-400 truncate">
                          {user.email}
                        </div>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      syncStatus === 'synced'
                        ? 'bg-[#34C759]/15 text-[#248A3D] dark:text-[#30D158]'
                        : syncStatus === 'syncing'
                          ? 'bg-[#007AFF]/15 text-[#007AFF] dark:text-[#64D2FF]'
                          : syncStatus === 'error'
                            ? 'bg-[#FF3B30]/15 text-[#FF3B30]'
                            : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    {syncStatus === 'synced'
                      ? '雲端已同步'
                      : syncStatus === 'syncing'
                        ? '同步中…'
                        : syncStatus === 'offline'
                          ? '離線待同步'
                          : syncStatus === 'error'
                            ? '同步失敗'
                            : '已連線'}
                  </span>
                </div>

                <div className="rounded-xl bg-[#F2F2F7] dark:bg-[#1C1C1E] px-3 py-2 text-[12px] text-zinc-600 dark:text-zinc-300 flex items-center justify-between">
                  <span>最近同步時間</span>
                  <span className="font-mono font-semibold">{syncedTimeText}</span>
                </div>

                {syncError && (
                  <div className="text-[12px] font-semibold text-[#FF3B30] bg-[#FF3B30]/10 rounded-xl px-3 py-2">
                    {syncError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={syncStatus === 'syncing'}
                  onClick={() => void onSyncNow()}
                  className="w-full min-h-[44px] rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-bold text-[14px] flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  <span>立即與雲端雙向合併同步</span>
                </button>
              </div>

              {/* Logout Options */}
              <div className="rounded-2xl bg-white dark:bg-[#2C2C2E] p-3.5 border border-black/6 dark:border-white/10 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    void onSignOut(false).then(onClose);
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-[#F2F2F7] dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white text-[13.5px] font-semibold flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>一般登出（保留本機離線單字紀錄）</span>
                </button>

                {!confirmWipeLogout ? (
                  <button
                    type="button"
                    onClick={() => setConfirmWipeLogout(true)}
                    className="w-full min-h-[40px] rounded-xl bg-[#FF3B30]/10 text-[#D70015] dark:text-[#FF6961] text-[12.5px] font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>公用電腦安全登出（同時清除本機資料）</span>
                  </button>
                ) : (
                  <div className="rounded-xl bg-[#FF3B30]/12 p-2.5 space-y-2">
                    <div className="text-[12px] font-semibold text-[#D70015] dark:text-[#FF6961] text-center">
                      確定清除這台裝置的本機單字快取並登出？（雲端紀錄不會刪除）
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmWipeLogout(false)}
                        className="h-9 rounded-lg bg-white dark:bg-[#1C1C1E] text-[12px] font-semibold"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onSignOut(true).then(onClose);
                        }}
                        className="h-9 rounded-lg bg-[#FF3B30] text-white text-[12px] font-bold"
                      >
                        確認清除並登出
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Signed-out Login / Signup / Forgot Password View */}
          {!pendingInviteToken && !needsRecoveryReset && !user && (
            <>
              {!identityConfigured && (
                <div className="rounded-2xl bg-[#FF9500]/14 border border-[#FF9500]/30 p-3.5 space-y-2 text-[12.5px]">
                  <div className="flex items-center gap-1.5 font-bold text-[#C93400] dark:text-[#FFB340]">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>請先在 Netlify 後台一鍵啟用 Identity 認證服務</span>
                  </div>
                  <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    登入與註冊端點需要專案啟用 Netlify Identity（並建議選擇 Autoconfirm 或開啟 Email 驗證）。
                  </p>
                  <a
                    href={IDENTITY_DASHBOARD_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[#007AFF] dark:text-[#64D2FF]"
                  >
                    <span>前往 Netlify Identity 設定頁</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {/* Tabs */}
              <div className="grid grid-cols-3 p-0.5 rounded-xl bg-black/7 dark:bg-white/10">
                {(
                  [
                    { id: 'login', label: '登入' },
                    { id: 'signup', label: '建立帳號' },
                    { id: 'forgot', label: '忘記密碼' },
                  ] as Array<{ id: AuthTab; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTab(t.id);
                      setErrorMsg(null);
                      setFeedback(null);
                    }}
                    className={`h-[34px] rounded-[10px] text-[12.5px] font-semibold transition-all ${
                      tab === t.id
                        ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => void handleSubmitAuth(e)}
                className="rounded-2xl bg-white dark:bg-[#2C2C2E] p-4 border border-black/6 dark:border-white/10 space-y-3"
              >
                {tab === 'signup' && (
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-zinc-500 dark:text-zinc-400">
                      顯示名稱（選填）
                    </label>
                    <input
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="例如：Yoyo"
                      className="w-full h-[42px] px-3 rounded-xl bg-[#F2F2F7] dark:bg-[#1C1C1E] border border-black/8 dark:border-white/12 text-[14px]"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-zinc-500 dark:text-zinc-400">
                    電子郵件 Email
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-[42px] px-3 rounded-xl bg-[#F2F2F7] dark:bg-[#1C1C1E] border border-black/8 dark:border-white/12 text-[14px]"
                  />
                </div>

                {tab !== 'forgot' && (
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-zinc-500 dark:text-zinc-400">
                      密碼{tab === 'signup' ? '（至少 10 碼）' : ''}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={tab === 'signup' ? 10 : 1}
                      autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tab === 'signup' ? '至少 10 個字元（建議含英文與數字）' : '請輸入密碼'}
                      className="w-full h-[42px] px-3 rounded-xl bg-[#F2F2F7] dark:bg-[#1C1C1E] border border-black/8 dark:border-white/12 text-[14px]"
                    />
                    {tab === 'signup' && strength.label && (
                      <p className={`text-[11.5px] font-semibold pt-0.5 ${strength.colorCls}`}>
                        {strength.label}
                      </p>
                    )}
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-xl bg-[#FF3B30]/12 px-3 py-2 text-[12.5px] font-semibold text-[#D70015] dark:text-[#FF6961]">
                    {errorMsg}
                  </div>
                )}

                {feedback && (
                  <div className="rounded-xl bg-[#34C759]/14 px-3 py-2 text-[12.5px] font-semibold text-[#248A3D] dark:text-[#30D158] flex items-start gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{feedback}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || !identityConfigured}
                  className="w-full min-h-[46px] rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-bold text-[14.5px] disabled:opacity-45"
                >
                  {busy
                    ? '驗證中…'
                    : tab === 'login'
                      ? '登入並同步我的單字紀錄'
                      : tab === 'signup'
                        ? '註冊帳號並啟用雲端同步'
                        : '寄送重設密碼信'}
                </button>
              </form>

              {/* Dynamic OAuth Providers */}
              {enabledOAuthProviders.length > 0 && (
                <div className="space-y-2">
                  {enabledOAuthProviders.map((provider) => (
                    <button
                      key={provider}
                      type="button"
                      onClick={() => onSignInWithOAuth(provider)}
                      className="w-full min-h-[42px] rounded-xl bg-white dark:bg-[#2C2C2E] border border-black/10 dark:border-white/12 text-[13.5px] font-semibold flex items-center justify-center gap-2"
                    >
                      <Cloud className="w-4 h-4 text-[#007AFF]" />
                      <span>{OAUTH_LABELS[provider] ?? `使用 ${provider} 登入`}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Security Info Box */}
          <div className="rounded-2xl bg-black/4 dark:bg-white/6 px-3.5 py-2.5 text-[11.5px] text-zinc-600 dark:text-zinc-300 space-y-1 leading-relaxed">
            <div className="font-bold text-[#1C1C1E] dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34C759]" />
              <span>資安與隱私保護</span>
            </div>
            <p>
              • 全程 HTTPS + HSTS 加密傳輸，密碼由 Netlify Identity 雜湊驗證，前端與資料庫絕不儲存明文密碼。
            </p>
            <p>
              • 雲端讀寫經後端 <code>getUser()</code> JWT、同源 CSRF 驗證與 IP 速率限制（60次/分），每位使用者僅能存取自己的單字紀錄。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
