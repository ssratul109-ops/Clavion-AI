import {
  Activity,
  ArrowLeft,
  BarChart3,
  Check,
  ChevronDown,
  Coins,
  CreditCard,
  FileText,
  Gauge,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ClavionLogo } from '../components/ClavionLogo';
import { AuthRecoveryBanner } from '../components/AuthRecoveryBanner';
import { fetchAdminSession } from '../lib/adminApi';
import type { ClassifiedAuthIssue } from '../lib/mobileAuth';
import type { AdminSessionStatus } from '../types/admin';
import type { ThemePreference } from '../types/clavion';
import { AiAnalyticsTab, ApiCostsTab, OverviewTab, UsersTab } from './CoreTabs';
import {
  AuditLogsTab,
  QuotasTab,
  RevenueTab,
  SecurityTab,
  SettingsTab,
  SubscriptionsTab,
  SystemHealthTab,
} from './FinanceAndOpsTabs';

export type AdminTabId =
  | 'overview'
  | 'users'
  | 'ai'
  | 'costs'
  | 'finance'
  | 'subscriptions'
  | 'quotas'
  | 'security'
  | 'audit'
  | 'health'
  | 'settings';

const ADMIN_TABS: Array<{
  id: AdminTabId;
  label: string;
  section: 'Platform & Analytics' | 'Finance & Access' | 'Governance & Operations';
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', section: 'Platform & Analytics', icon: LayoutDashboard },
  { id: 'users', label: 'Users', section: 'Platform & Analytics', icon: Users },
  { id: 'ai', label: 'AI Analytics', section: 'Platform & Analytics', icon: BarChart3 },
  { id: 'costs', label: 'API Costs & Billing', section: 'Finance & Access', icon: Coins },
  { id: 'finance', label: 'Revenue & Finance', section: 'Finance & Access', icon: CreditCard },
  { id: 'subscriptions', label: 'Subscriptions & Plans', section: 'Finance & Access', icon: FileText },
  { id: 'quotas', label: 'Usage Limits & Quotas', section: 'Finance & Access', icon: Gauge },
  { id: 'security', label: 'Security & RBAC', section: 'Governance & Operations', icon: Shield },
  { id: 'audit', label: 'Audit Logs', section: 'Governance & Operations', icon: Lock },
  { id: 'health', label: 'System Health', section: 'Governance & Operations', icon: Activity },
  { id: 'settings', label: 'Settings & Privacy', section: 'Governance & Operations', icon: Settings },
];

const ADMIN_SECTIONS = [
  'Platform & Analytics',
  'Finance & Access',
  'Governance & Operations',
] as const;

const TIME_RANGES = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
  { id: '90d', label: '90d' },
  { id: 'all', label: 'All time' },
];

const THEME_MENU_OPTIONS: Array<{
  id: ThemePreference;
  label: string;
  swatch: string;
}> = [
  { id: 'dark', label: 'Studio Dark', swatch: '#1B1C20' },
  { id: 'light', label: 'Studio Light', swatch: '#FFFFFF' },
];

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authIssue?: ClassifiedAuthIssue | null;
  themePref: ThemePreference;
  onSelectTheme: (theme: ThemePreference) => void;
  onSignIn: () => void;
  onTryRedirectSignIn?: () => void;
  onTryPopupSignIn?: () => void;
  onDismissAuthIssue?: () => void;
  onSignOut: () => void;
  onNavigateHome: () => void;
}

export function AdminDashboard({
  user,
  authReady,
  signingIn,
  authIssue = null,
  themePref,
  onSelectTheme,
  onSignIn,
  onTryRedirectSignIn,
  onTryPopupSignIn,
  onDismissAuthIssue,
  onSignOut,
  onNavigateHome,
}: AdminDashboardProps) {
  const [session, setSession] = useState<AdminSessionStatus | null>(null);
  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [range, setRange] = useState('30d');
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

  const verifyAdminSession = useCallback(async () => {
    setChecking(true);
    setCheckError(null);
    try {
      const status = await fetchAdminSession();
      setSession(status);
    } catch (err) {
      setSession({
        authenticated: Boolean(user),
        authorized: false,
        reason: err instanceof Error ? err.message : 'Unable to verify administrator session.',
      });
      setCheckError(err instanceof Error ? err.message : 'Verification request failed.');
    } finally {
      setChecking(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authReady) return;
    void verifyAdminSession();
  }, [authReady, user?.uid, verifyAdminSession]);

  useEffect(() => {
    if (!themeMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThemeMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [themeMenuOpen]);

  if (!authReady || checking) {
    return (
      <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-[var(--clavion-bg)] text-[var(--clavion-ink)] p-6">
        <div className="w-full max-w-md rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-6 space-y-4 text-center">
          <div className="mx-auto w-10 h-10 rounded-xl bg-[var(--clavion-surface-subtle)] border border-[var(--clavion-border)] flex items-center justify-center">
            <ClavionLogo size={24} active />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-base font-semibold">Clavion Super Admin</h1>
            <p className="text-xs text-[var(--clavion-ink-muted)]">
              Verifying Firebase cryptographic token and super administrator privileges…
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!session?.authenticated || !user) {
    return (
      <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-[var(--clavion-bg)] text-[var(--clavion-ink)] p-6">
        <div className="w-full max-w-md rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-6 space-y-5">
          <div className="flex items-center gap-3">
            <ClavionLogo size={28} />
            <div>
              <h1 className="font-display text-base font-semibold">Clavion Super Admin</h1>
              <p className="text-xs text-[var(--clavion-ink-muted)]">
                Authentication required to verify administrative access
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3.5 text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
            Access to `/admin` is strictly denied by default and requires a verified Firebase Google
            account authorized as <span className="font-mono-code text-[var(--clavion-ink)]">super_admin</span>.
          </div>

          <AuthRecoveryBanner
            inline
            issue={authIssue}
            signingIn={signingIn}
            onTryRedirect={onTryRedirectSignIn}
            onTryPopup={onTryPopupSignIn}
            onDismiss={onDismissAuthIssue}
          />

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[var(--clavion-ink)] text-[var(--clavion-bg)] text-xs font-medium hover:opacity-90 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Clavion</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!session.authorized) {
    return (
      <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-[var(--clavion-bg)] text-[var(--clavion-ink)] p-6">
        <div className="w-full max-w-lg rounded-2xl border border-[var(--clavion-error-border)] bg-[var(--clavion-surface)] p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[var(--clavion-error-bg)] text-[var(--clavion-error-ink)] shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-base font-semibold text-[var(--clavion-ink)]">
                403 Access Denied
              </h1>
              <p className="text-xs text-[var(--clavion-ink-muted)] mt-1">
                {session.reason || checkError || 'Your account does not hold verified super_admin permissions.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between gap-4">
              <span className="text-[var(--clavion-ink-subtle)]">Signed-in Email</span>
              <span className="font-mono-code text-[var(--clavion-ink)] truncate">{user.email || 'Unknown'}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[var(--clavion-ink-subtle)]">Email Verified</span>
              <span className="font-mono-code text-[var(--clavion-ink)]">
                {user.emailVerified ? 'Verified' : 'Unverified'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[var(--clavion-ink)] text-[var(--clavion-bg)] text-xs font-medium hover:opacity-90 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Clavion Chat</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeTabMeta = ADMIN_TABS.find((t) => t.id === activeTab) || ADMIN_TABS[0];
  const showTimeRange =
    activeTab === 'overview' ||
    activeTab === 'ai' ||
    activeTab === 'costs' ||
    activeTab === 'finance';

  return (
    <div className="h-dvh w-full flex overflow-hidden bg-[var(--clavion-bg)] text-[var(--clavion-ink)]">
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 lg:hidden"
          style={{ backgroundColor: 'var(--clavion-overlay)' }}
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[272px] shrink-0 flex flex-col border-r border-[var(--clavion-border)] bg-[var(--clavion-rail)] transition-transform duration-200 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
        aria-label="Super Admin Navigation"
      >
        <div className="h-[56px] px-4 flex items-center justify-between border-b border-[var(--clavion-border)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClavionLogo size={24} />
            <span className="font-display text-sm font-semibold tracking-tight truncate">
              Clavion Admin
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {ADMIN_SECTIONS.map((section) => (
            <div key={section} className="space-y-1.5">
              <div className="px-3 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--clavion-ink-subtle)]">
                {section}
              </div>
              <div className="space-y-1">
                {ADMIN_TABS.filter((item) => item.section === section).map((item) => {
                  const Icon = item.icon;
                  const selected = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        selected
                          ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)] shadow-xs'
                          : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] border border-transparent'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          selected ? 'text-[var(--clavion-accent-ink)]' : 'text-[var(--clavion-ink-subtle)]'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3.5 border-t border-[var(--clavion-border)] space-y-2.5 shrink-0">
          <button
            type="button"
            onClick={onNavigateHome}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 min-h-[40px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Clavion Chat</span>
          </button>

          <div className="flex items-center justify-between gap-2 px-2 py-1">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--clavion-ink)] truncate">
                {session.email || user.email}
              </div>
              <div className="text-[11px] font-mono-code text-[var(--clavion-ink-subtle)] truncate">
                super_admin
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="p-2 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <header className="h-[56px] shrink-0 flex items-center justify-between gap-4 px-5 sm:px-8 border-b border-[var(--clavion-border)] bg-[var(--clavion-bg)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-xl text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]"
              aria-label="Open admin navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--clavion-ink-subtle)] hidden sm:block leading-none mb-0.5">
                {activeTabMeta.section}
              </div>
              <h1 className="font-display text-sm sm:text-base font-semibold tracking-tight truncate">
                {activeTabMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {showTimeRange && (
              <div className="hidden sm:flex items-center p-0.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]">
                {TIME_RANGES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRange(item.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      range === item.id
                        ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                        : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] text-xs font-medium whitespace-nowrap cursor-pointer"
              title="Refresh live data"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <div className="relative" ref={themeMenuRef}>
              <button
                type="button"
                onClick={() => setThemeMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] text-xs font-medium whitespace-nowrap cursor-pointer"
                aria-label="Select color theme"
              >
                <span
                  className="w-3 h-3 rounded-sm border border-[var(--clavion-border-strong)]"
                  style={{
                    backgroundColor:
                      THEME_MENU_OPTIONS.find((o) => o.id === themePref)?.swatch || '#FAF9F6',
                  }}
                />
                <ChevronDown className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)]" />
              </button>

              {themeMenuOpen && (
                <div
                  role="menu"
                  style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                  className="absolute right-0 mt-1.5 w-44 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-1.5 z-50 space-y-0.5"
                >
                  {THEME_MENU_OPTIONS.map((option) => {
                    const selected = themePref === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          onSelectTheme(option.id);
                          setThemeMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                          selected
                            ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                            : 'text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
                        }`}
                      >
                        <span>{option.label}</span>
                        {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-8">
          <div key={`${activeTab}_${refreshNonce}`} className="max-w-[1400px] mx-auto space-y-7">
            {activeTab === 'overview' && <OverviewTab range={range} />}
            {activeTab === 'users' && <UsersTab />}
            {activeTab === 'ai' && <AiAnalyticsTab range={range} />}
            {activeTab === 'costs' && <ApiCostsTab range={range} />}
            {activeTab === 'finance' && <RevenueTab range={range} />}
            {activeTab === 'subscriptions' && <SubscriptionsTab />}
            {activeTab === 'quotas' && <QuotasTab />}
            {activeTab === 'security' && <SecurityTab />}
            {activeTab === 'audit' && <AuditLogsTab />}
            {activeTab === 'health' && <SystemHealthTab />}
            {activeTab === 'settings' && <SettingsTab />}
          </div>
        </main>
      </div>
    </div>
  );
}
