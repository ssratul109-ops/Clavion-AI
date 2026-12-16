import { Download, Plus, Search, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  createCostRecord,
  downloadAuthorizedFile,
  fetchAdminOverview,
  fetchAdminUserDetail,
  fetchAdminUsers,
  fetchAiAnalytics,
  fetchApiCosts,
  publishPricingVersion,
  updateAdminUserStatus,
} from '../lib/adminApi';
import type {
  AccountStatus,
  AdminOverviewPayload,
  AiUsageEventRecord,
  DirectoryUserRecord,
  OperationalEventRecord,
  PricingVersionRecord,
  ProviderCostRecord,
} from '../types/admin';
import {
  ConfirmActionModal,
  EmptyNotice,
  MetricCard,
  ProvenanceLabel,
  SimpleDailyChart,
} from './components';

const fmtInt = (n: number) => n.toLocaleString();
const fmtUsd = (n: number) => `$${n.toFixed(4)}`;
const fmtCents = (c: number) => `$${(c / 100).toFixed(2)}`;
const fmtPct = (n: number) => `${n.toFixed(2)}%`;
const fmtMs = (n: number) => `${n.toLocaleString()} ms`;

export function OverviewTab({ range }: { range: string }) {
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchAdminOverview({ range })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load overview metrics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  if (loading) {
    return (
      <div className="text-xs text-[var(--clavion-ink-muted)] py-8">
        Loading real-time business intelligence overview…
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] p-4 text-xs text-[var(--clavion-error-ink)]">
        {error || 'Overview payload unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
            A. User Accounts & Activity
          </h2>
          <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
            Last sync: {new Date(data.lastUpdatedAt).toLocaleTimeString()}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard label="Total Registered Accounts" metric={data.users.totalRegistered} formatValue={fmtInt} />
          <MetricCard label="Verified Accounts" metric={data.users.verifiedAccounts} formatValue={fmtInt} />
          <MetricCard label="New Registrations" metric={data.users.newRegistrations} formatValue={fmtInt} />
          <MetricCard label="Active Accounts" metric={data.users.activeUsers} formatValue={fmtInt} />
          <MetricCard label="Daily Active Users (24h)" metric={data.users.dailyActiveUsers} formatValue={fmtInt} />
          <MetricCard label="Monthly Active Users (30d)" metric={data.users.monthlyActiveUsers} formatValue={fmtInt} />
          <MetricCard label="Suspended / Banned" metric={data.users.suspendedAccounts} formatValue={fmtInt} />
          <MetricCard label="Deleted Accounts" metric={data.users.deletedAccounts} formatValue={fmtInt} />
        </div>
      </section>

      <section className="space-y-3.5">
        <h2 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
          B. AI Orchestration &amp; Token Telemetry
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard label="Actual AI Requests" metric={data.ai.totalRequests} formatValue={fmtInt} />
          <MetricCard label="Successful Requests" metric={data.ai.successfulRequests} formatValue={fmtInt} />
          <MetricCard label="Failed / Cancelled" metric={data.ai.failedRequests} formatValue={fmtInt} />
          <MetricCard label="Error Rate" metric={data.ai.errorRatePct} formatValue={fmtPct} />
          <MetricCard label="Input Tokens (Gemini SDK)" metric={data.ai.inputTokens} formatValue={fmtInt} />
          <MetricCard label="Output Tokens (Gemini SDK)" metric={data.ai.outputTokens} formatValue={fmtInt} />
          <MetricCard label="Thinking + Cached Tokens" metric={data.ai.thinkingTokens} formatValue={fmtInt} />
          <MetricCard label="Avg Response Latency" metric={data.ai.avgLatencyMs} formatValue={fmtMs} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
          <div className="lg:col-span-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
                Daily AI Request Volume
              </h3>
              <span className="text-[11px] text-[var(--clavion-ink-subtle)]">
                {data.timeRange.label}
              </span>
            </div>
            <SimpleDailyChart series={data.ai.dailySeries} />
          </div>

          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-5 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
              Requests by Model
            </h3>
            {data.ai.byModel.length === 0 ? (
              <div className="text-xs text-[var(--clavion-ink-subtle)] py-6 text-center">
                NO DATA YET
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.ai.byModel.map((row) => (
                  <div key={row.model} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-code text-[11px] text-[var(--clavion-ink)] truncate">
                        {row.model}
                      </span>
                      <span className="tabular-nums text-[var(--clavion-ink-muted)]">
                        {row.requests} req · {fmtUsd(row.calculatedCostUsd)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
            C. Financial &amp; Operating Result ({data.financial.operatingResultLabel})
          </h2>
          <span className="text-[11px] font-mono-code text-[var(--clavion-ink-subtle)]">
            Payment Gateway: {data.financial.paymentProviderStatus} · Provider Billing:{' '}
            {data.financial.providerBillingStatus}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard label="Verified Gross Revenue" metric={data.financial.grossRevenueCents} formatValue={fmtCents} />
          <MetricCard label="Net Collected Revenue" metric={data.financial.netCollectedRevenueCents} formatValue={fmtCents} />
          <MetricCard label="Calculated AI Cost (Schedule)" metric={data.financial.calculatedAiCostUsd} formatValue={fmtUsd} />
          <MetricCard label={data.financial.operatingResultLabel} metric={data.financial.operatingResultUsd} formatValue={fmtUsd} />
        </div>
      </section>

      <section className="space-y-3.5">
        <h2 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
          D. System Connectivity &amp; Reliability
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard label="Express API Health" metric={data.system.apiHealth} />
          <MetricCard label="Firebase Connectivity" metric={data.system.firebaseConnectivity} />
          <MetricCard label="Gemini Connectivity" metric={data.system.geminiConnectivity} />
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-2 text-xs">
            <div className="font-medium text-[var(--clavion-ink-muted)]">Operational Counters</div>
            <div className="grid grid-cols-2 gap-y-1.5 pt-1 tabular-nums">
              <span className="text-[var(--clavion-ink-subtle)]">Recent errors:</span>
              <span className="text-right font-medium text-[var(--clavion-ink)]">
                {data.system.recentErrorsCount}
              </span>
              <span className="text-[var(--clavion-ink-subtle)]">Rate limits:</span>
              <span className="text-right font-medium text-[var(--clavion-ink)]">
                {data.system.rateLimitEventsCount}
              </span>
              <span className="text-[var(--clavion-ink-subtle)]">SSE disconnects:</span>
              <span className="text-right font-medium text-[var(--clavion-ink)]">
                {data.system.sseDisconnectsCount}
              </span>
              <span className="text-[var(--clavion-ink-subtle)]">DB write failures:</span>
              <span className="text-right font-medium text-[var(--clavion-ink)]">
                {data.system.dbWriteFailuresCount}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function UsersTab() {
  const [users, setUsers] = useState<DirectoryUserRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState('');
  const [sortBy, setSortBy] = useState('lastActivityAt');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    user: DirectoryUserRecord;
    recentUsage: AiUsageEventRecord[];
    securityEvents: OperationalEventRecord[];
  } | null>(null);
  const [pendingStatusAction, setPendingStatusAction] = useState<{
    uid: string;
    email: string;
    nextStatus: AccountStatus;
  } | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUsers({
        search,
        status: statusFilter,
        verified: verifiedFilter,
        sortBy,
        sortDir: 'desc',
        limit: 50,
      });
      setUsers(res.users);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, verifiedFilter, sortBy]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const openDetail = async (uid: string) => {
    setSelectedUid(uid);
    try {
      const d = await fetchAdminUserDetail(uid);
      setDetail(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load user details.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search UID, email, or name…"
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)]"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="banned">Banned</option>
          </select>

          <select
            value={verifiedFilter}
            onChange={(e) => setVerifiedFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)]"
          >
            <option value="">All verification</option>
            <option value="true">Verified</option>
            <option value="false">Unverified</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)]"
          >
            <option value="lastActivityAt">Sort: Last Activity</option>
            <option value="createdAt">Sort: Registered</option>
            <option value="totalRequests">Sort: Requests</option>
            <option value="monthlyTokensUsed">Sort: Monthly Tokens</option>
          </select>
        </div>

        <span className="text-xs text-[var(--clavion-ink-subtle)] tabular-nums">
          {total} registered accounts
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] p-3 text-xs text-[var(--clavion-error-ink)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-xs text-[var(--clavion-ink-muted)] py-8">Loading user directory…</div>
      ) : users.length === 0 ? (
        <EmptyNotice
          title="NO REGISTERED USERS MATCH"
          description="Real user records appear here automatically as verified Firebase users sign in and sync their sessions."
        />
      ) : (
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
                <th className="py-3 px-4 font-medium">Account</th>
                <th className="py-3 px-4 font-medium">Verification</th>
                <th className="py-3 px-4 font-medium">Plan</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Requests (Today / Total)</th>
                <th className="py-3 px-4 font-medium text-right">Monthly Tokens</th>
                <th className="py-3 px-4 font-medium">Last Activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--clavion-border)]">
              {users.map((u) => (
                <tr
                  key={u.uid}
                  onClick={() => void openDetail(u.uid)}
                  className="hover:bg-[var(--clavion-surface-hover)] cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4">
                    <div className="font-medium text-[var(--clavion-ink)]">{u.displayName || 'Unnamed'}</div>
                    <div className="text-[11px] text-[var(--clavion-ink-muted)]">{u.email}</div>
                    <div className="text-[10px] font-mono-code text-[var(--clavion-ink-subtle)]">{u.uid}</div>
                  </td>
                  <td className="py-3 px-4">
                    {u.emailVerified ? (
                      <span className="inline-flex items-center gap-1 text-[var(--clavion-success)] font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" /> Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[var(--clavion-warning-ink)] font-medium">
                        <ShieldAlert className="w-3.5 h-3.5" /> Unverified
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 capitalize text-[var(--clavion-ink)]">{u.planId}</td>
                  <td className="py-3 px-4 capitalize font-medium text-[var(--clavion-ink)]">
                    {u.accountStatus}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-[var(--clavion-ink)]">
                    {u.requestsToday} / {u.totalRequests}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-[var(--clavion-ink)]">
                    {u.monthlyTokensUsed.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 tabular-nums text-[var(--clavion-ink-muted)]">
                    {u.lastActivityAt ? new Date(u.lastActivityAt).toLocaleString() : 'Never'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedUid && detail && (
        <div
          className="fixed inset-0 z-40 flex justify-end"
          style={{ backgroundColor: 'var(--clavion-overlay)' }}
        >
          <div className="w-full max-w-xl h-full bg-[var(--clavion-surface-elevated)] border-l border-[var(--clavion-border)] p-6 overflow-y-auto space-y-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-[var(--clavion-ink)]">
                  {detail.user.displayName || detail.user.email}
                </h3>
                <p className="text-xs text-[var(--clavion-ink-muted)]">{detail.user.email}</p>
                <p className="text-[11px] font-mono-code text-[var(--clavion-ink-subtle)] mt-0.5">
                  UID: {detail.user.uid}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedUid(null);
                  setDetail(null);
                }}
                className="p-2 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-[var(--clavion-border)] p-3">
                <div className="text-[var(--clavion-ink-subtle)]">Registered</div>
                <div className="font-medium text-[var(--clavion-ink)] mt-1">
                  {new Date(detail.user.createdAt).toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--clavion-border)] p-3">
                <div className="text-[var(--clavion-ink-subtle)]">Quota Usage (Today / Month)</div>
                <div className="font-medium text-[var(--clavion-ink)] mt-1 tabular-nums">
                  {detail.user.requestsToday}/{detail.user.dailyRequestLimit} req ·{' '}
                  {detail.user.monthlyTokensUsed.toLocaleString()}/
                  {detail.user.monthlyTokenLimit.toLocaleString()} tok
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--clavion-border)] p-4 space-y-3">
              <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                Account Status Controls (Privacy-Preserving — Private Chats Excluded)
              </div>
              <div className="flex flex-wrap gap-2">
                {detail.user.accountStatus !== 'active' && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingStatusAction({
                        uid: detail.user.uid,
                        email: detail.user.email,
                        nextStatus: 'active',
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                  >
                    Reactivate Account
                  </button>
                )}
                {detail.user.accountStatus === 'active' && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingStatusAction({
                        uid: detail.user.uid,
                        email: detail.user.email,
                        nextStatus: 'suspended',
                      })
                    }
                    className="px-3 py-1.5 rounded-lg border border-[var(--clavion-warning-border)] bg-[var(--clavion-warning-bg)] text-[var(--clavion-warning-ink)] text-xs font-medium cursor-pointer"
                  >
                    Suspend Account
                  </button>
                )}
                {detail.user.accountStatus !== 'banned' && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingStatusAction({
                        uid: detail.user.uid,
                        email: detail.user.email,
                        nextStatus: 'banned',
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-[var(--clavion-error)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                  >
                    Ban Account
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                Recent AI Telemetry ({detail.recentUsage.length})
              </div>
              {detail.recentUsage.length === 0 ? (
                <div className="text-xs text-[var(--clavion-ink-subtle)]">No AI requests logged yet.</div>
              ) : (
                <div className="space-y-1.5">
                  {detail.recentUsage.map((ev) => (
                    <div
                      key={ev.requestId}
                      className="rounded-lg border border-[var(--clavion-border)] p-2.5 text-[11px] flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-mono-code text-[var(--clavion-ink)]">{ev.model}</span> ·{' '}
                        <span>{ev.mode}</span> · <span className="uppercase">{ev.status}</span>
                      </div>
                      <div className="tabular-nums text-[var(--clavion-ink-muted)]">
                        {ev.usageAvailable
                          ? `${(ev.inputTokens ?? 0) + (ev.outputTokens ?? 0)} tok`
                          : 'Tokens unavailable'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                Security & Operational Events ({detail.securityEvents.length})
              </div>
              {detail.securityEvents.length === 0 ? (
                <div className="text-xs text-[var(--clavion-ink-subtle)]">No security events recorded.</div>
              ) : (
                <div className="space-y-1.5">
                  {detail.securityEvents.map((op) => (
                    <div
                      key={op.id}
                      className="rounded-lg border border-[var(--clavion-border)] p-2.5 text-[11px] space-y-0.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-code font-semibold text-[var(--clavion-ink)]">
                          {op.category}
                        </span>
                        <span className="text-[var(--clavion-ink-subtle)]">
                          {new Date(op.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-[var(--clavion-ink-muted)]">{op.message}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(pendingStatusAction)}
        title={`Confirm Account Status: ${pendingStatusAction?.nextStatus.toUpperCase()}`}
        description={`You are changing account status for ${pendingStatusAction?.email} (${pendingStatusAction?.uid}) to "${pendingStatusAction?.nextStatus}". This enforces immediate server-side access controls.`}
        confirmLabel={`Apply ${pendingStatusAction?.nextStatus || ''}`}
        danger={pendingStatusAction?.nextStatus !== 'active'}
        onCancel={() => setPendingStatusAction(null)}
        onConfirm={async (reason) => {
          if (!pendingStatusAction) return;
          const res = await updateAdminUserStatus({
            uid: pendingStatusAction.uid,
            status: pendingStatusAction.nextStatus,
            reason,
            confirm: true,
          });
          setPendingStatusAction(null);
          await loadUsers();
          if (detail && detail.user.uid === res.user.uid) {
            setDetail({ ...detail, user: res.user });
          }
        }}
      />
    </div>
  );
}

export function AiAnalyticsTab({ range }: { range: string }) {
  const [modelFilter, setModelFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [data, setData] = useState<{
    total: number;
    events: AiUsageEventRecord[];
    summary: AdminOverviewPayload['ai'];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAiAnalytics({
      range,
      model: modelFilter || undefined,
      mode: modeFilter || undefined,
      status: statusFilter || undefined,
      limit: 60,
    })
      .then((res) => {
        if (active) setData({ total: res.total, events: res.events, summary: res.summary });
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load AI analytics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, modelFilter, modeFilter, statusFilter]);

  const handleExport = async (format: 'csv' | 'json') => {
    const qs = new URLSearchParams({ range, format });
    if (modelFilter) qs.set('model', modelFilter);
    if (modeFilter) qs.set('mode', modeFilter);
    if (statusFilter) qs.set('status', statusFilter);
    await downloadAuthorizedFile(
      `/api/admin/ai-analytics/export?${qs.toString()}`,
      `clavion-ai-usage-${range}.${format}`,
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            placeholder="Filter model ID…"
            className="px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)]"
          />
          <input
            type="text"
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            placeholder="Filter mode…"
            className="px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)]"
          >
            <option value="">All statuses</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="quota_blocked">Quota Blocked</option>
            <option value="rate_limited">Rate Limited</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => void handleExport('json')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] p-3 text-xs text-[var(--clavion-error-ink)]">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="text-xs text-[var(--clavion-ink-muted)] py-8">Loading AI request telemetry…</div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
              <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
                Model Analytics
              </h3>
              {data.summary.byModel.length === 0 ? (
                <div className="text-xs text-[var(--clavion-ink-subtle)]">NO DATA YET</div>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.summary.byModel.map((m) => (
                    <div key={m.model} className="flex items-center justify-between gap-2 border-b border-[var(--clavion-border)] pb-1.5">
                      <span className="font-mono-code text-[11px]">{m.model}</span>
                      <span className="tabular-nums text-[var(--clavion-ink-muted)]">
                        {m.requests} req · {(m.inputTokens + m.outputTokens).toLocaleString()} tok · {m.avgLatencyMs}ms
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
              <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
                Intelligence Mode Analytics
              </h3>
              {data.summary.byMode.length === 0 ? (
                <div className="text-xs text-[var(--clavion-ink-subtle)]">NO DATA YET</div>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.summary.byMode.map((m) => (
                    <div key={m.mode} className="flex items-center justify-between gap-2 border-b border-[var(--clavion-border)] pb-1.5">
                      <span className="font-medium capitalize">{m.mode.replace('_', ' ')}</span>
                      <span className="tabular-nums text-[var(--clavion-ink-muted)]">
                        {m.requests} req · {(m.inputTokens + m.outputTokens).toLocaleString()} tok · {m.avgLatencyMs}ms
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {data.events.length === 0 ? (
            <EmptyNotice
              title="NO AI REQUESTS LOGGED YET"
              description="Send a message in Clavion Chat or run an Intel Lab tool to observe real Gemini SDK telemetry events here."
            />
          ) : (
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
                    <th className="py-3 px-4 font-medium">Timestamp</th>
                    <th className="py-3 px-4 font-medium">User / Session</th>
                    <th className="py-3 px-4 font-medium">Model / Mode</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">In / Out / Think</th>
                    <th className="py-3 px-4 font-medium text-right">Duration</th>
                    <th className="py-3 px-4 font-medium text-right">Calc. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--clavion-border)]">
                  {data.events.map((ev) => (
                    <tr key={ev.requestId}>
                      <td className="py-2.5 px-4 tabular-nums text-[var(--clavion-ink-muted)]">
                        {new Date(ev.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-mono-code text-[11px] text-[var(--clavion-ink)]">
                        {ev.userId}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono-code text-[11px] text-[var(--clavion-ink)]">{ev.model}</div>
                        <div className="text-[11px] text-[var(--clavion-ink-subtle)]">{ev.mode}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="uppercase font-medium text-[11px]">{ev.status}</span>
                        {ev.errorCategory && (
                          <div className="text-[10px] text-[var(--clavion-error-accent)]">{ev.errorCategory}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-[var(--clavion-ink)]">
                        {ev.usageAvailable
                          ? `${ev.inputTokens ?? 0} / ${ev.outputTokens ?? 0} / ${ev.thinkingTokens ?? 0}`
                          : 'Unavailable'}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-[var(--clavion-ink-muted)]">
                        {ev.durationMs} ms
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-[var(--clavion-ink)]">
                        {ev.usageAvailable ? fmtUsd(ev.calculatedCostUsd) : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function ApiCostsTab({ range }: { range: string }) {
  const [data, setData] = useState<{
    costCalculationMode: string;
    pnl: AdminOverviewPayload['financial'];
    pricingVersions: PricingVersionRecord[];
    providerCosts: ProviderCostRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [costModalOpen, setCostModalOpen] = useState(false);

  const [pvForm, setPvForm] = useState({
    versionTag: 'v2026.12-custom',
    model: 'gemini-4-hydrogen',
    inputPer1MUsd: '0.15',
    outputPer1MUsd: '0.60',
    cachedInputPer1MUsd: '0.0375',
    thinkingPer1MUsd: '0.60',
    sourceNote: 'Updated pricing schedule',
    reason: '',
  });

  const [costForm, setCostForm] = useState({
    provider: 'Google Cloud / Gemini API',
    category: 'api_billing' as ProviderCostRecord['category'],
    periodStart: new Date().toISOString().slice(0, 10),
    periodEnd: new Date().toISOString().slice(0, 10),
    amountUsd: '0.00',
    referenceId: '',
    verificationStatus: 'verified' as 'verified' | 'pending_verification',
    reason: '',
  });

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchApiCosts(range);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load cost ledger.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (loading || !data) {
    return <div className="text-xs text-[var(--clavion-ink-muted)] py-8">Loading cost schedules and billing ledger…</div>;
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] p-3 text-xs text-[var(--clavion-error-ink)]">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-[var(--clavion-warning-border)] bg-[var(--clavion-warning-bg)] px-4 py-3 text-xs text-[var(--clavion-warning-ink)]">
        <strong>Cost Accounting Distinction:</strong> Calculated Token Costs are estimated from recorded Gemini SDK token metadata × versioned pricing schedules. They are strictly separated from Verified Provider Billing Invoices.
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <MetricCard label="Calculated AI Cost (Schedule)" metric={data.pnl.calculatedAiCostUsd} formatValue={fmtUsd} />
        <MetricCard label="Verified Provider Billing" metric={data.pnl.providerReportedBillingUsd} formatValue={fmtUsd} />
        <MetricCard label="Infrastructure Expenses" metric={data.pnl.infrastructureCostUsd} formatValue={fmtUsd} />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
            Versioned Model Pricing Schedules
          </h3>
          <button
            type="button"
            onClick={() => setPricingModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Publish Pricing Version
          </button>
        </div>

        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
                <th className="py-2.5 px-4 font-medium">Model</th>
                <th className="py-2.5 px-4 font-medium">Version</th>
                <th className="py-2.5 px-4 font-medium text-right">Input / 1M</th>
                <th className="py-2.5 px-4 font-medium text-right">Output / 1M</th>
                <th className="py-2.5 px-4 font-medium text-right">Cached / 1M</th>
                <th className="py-2.5 px-4 font-medium text-right">Thinking / 1M</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--clavion-border)]">
              {data.pricingVersions.map((pv) => (
                <tr key={pv.id}>
                  <td className="py-2.5 px-4 font-mono-code text-[11px]">{pv.model}</td>
                  <td className="py-2.5 px-4">{pv.versionTag}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">${pv.inputPer1MUsd.toFixed(4)}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">${pv.outputPer1MUsd.toFixed(4)}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">${pv.cachedInputPer1MUsd.toFixed(4)}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">${pv.thinkingPer1MUsd.toFixed(4)}</td>
                  <td className="py-2.5 px-4">{pv.active ? 'Active' : 'Archived'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
            Verified Provider & Infrastructure Cost Records
          </h3>
          <button
            type="button"
            onClick={() => setCostModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Record Cost Invoice
          </button>
        </div>

        {data.providerCosts.length === 0 ? (
          <EmptyNotice
            title="PROVIDER VERIFICATION REQUIRED"
            description="No verified provider billing or infrastructure invoices have been recorded yet. Connect cloud billing or add a verified invoice record."
          />
        ) : (
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
                  <th className="py-2.5 px-4 font-medium">Provider</th>
                  <th className="py-2.5 px-4 font-medium">Category</th>
                  <th className="py-2.5 px-4 font-medium">Period</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount (USD)</th>
                  <th className="py-2.5 px-4 font-medium">Verification</th>
                  <th className="py-2.5 px-4 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--clavion-border)]">
                {data.providerCosts.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-medium">{c.provider}</td>
                    <td className="py-2.5 px-4 font-mono-code text-[11px]">{c.category}</td>
                    <td className="py-2.5 px-4 tabular-nums">
                      {c.periodStart} → {c.periodEnd}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums">${c.amountUsd.toFixed(2)}</td>
                    <td className="py-2.5 px-4">
                      <ProvenanceLabel
                        status={
                          c.verificationStatus === 'verified'
                            ? 'LIVE'
                            : 'PROVIDER_VERIFICATION_REQUIRED'
                        }
                      />
                    </td>
                    <td className="py-2.5 px-4 text-[var(--clavion-ink-muted)]">{c.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pricingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'var(--clavion-overlay)' }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await publishPricingVersion({
                versionTag: pvForm.versionTag,
                model: pvForm.model,
                inputPer1MUsd: Number(pvForm.inputPer1MUsd),
                outputPer1MUsd: Number(pvForm.outputPer1MUsd),
                cachedInputPer1MUsd: Number(pvForm.cachedInputPer1MUsd),
                thinkingPer1MUsd: Number(pvForm.thinkingPer1MUsd),
                sourceNote: pvForm.sourceNote,
                reason: pvForm.reason,
                confirm: true,
              });
              setPricingModalOpen(false);
              await reload();
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Publish Pricing Schedule</h3>
              <button type="button" onClick={() => setPricingModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span>Model ID</span>
                <input required value={pvForm.model} onChange={(e) => setPvForm({ ...pvForm, model: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span>Version Tag</span>
                <input required value={pvForm.versionTag} onChange={(e) => setPvForm({ ...pvForm, versionTag: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span>Input USD / 1M</span>
                <input required type="number" step="0.0001" min="0" value={pvForm.inputPer1MUsd} onChange={(e) => setPvForm({ ...pvForm, inputPer1MUsd: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span>Output USD / 1M</span>
                <input required type="number" step="0.0001" min="0" value={pvForm.outputPer1MUsd} onChange={(e) => setPvForm({ ...pvForm, outputPer1MUsd: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span>Cached USD / 1M</span>
                <input required type="number" step="0.0001" min="0" value={pvForm.cachedInputPer1MUsd} onChange={(e) => setPvForm({ ...pvForm, cachedInputPer1MUsd: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span>Thinking USD / 1M</span>
                <input required type="number" step="0.0001" min="0" value={pvForm.thinkingPer1MUsd} onChange={(e) => setPvForm({ ...pvForm, thinkingPer1MUsd: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
            </div>
            <label className="block space-y-1">
              <span>Audit Reason (min 4 chars)</span>
              <input required minLength={4} value={pvForm.reason} onChange={(e) => setPvForm({ ...pvForm, reason: e.target.value })} placeholder="Reason for schedule update" className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPricingModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] font-medium cursor-pointer">Publish</button>
            </div>
          </form>
        </div>
      )}

      {costModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'var(--clavion-overlay)' }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await createCostRecord({
                provider: costForm.provider,
                category: costForm.category,
                periodStart: costForm.periodStart,
                periodEnd: costForm.periodEnd,
                amountUsd: Number(costForm.amountUsd),
                referenceId: costForm.referenceId || undefined,
                verificationStatus: costForm.verificationStatus,
                reason: costForm.reason,
                confirm: true,
              });
              setCostModalOpen(false);
              await reload();
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Record Verified Cost Invoice</h3>
              <button type="button" onClick={() => setCostModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <label className="block space-y-1">
              <span>Provider</span>
              <input required value={costForm.provider} onChange={(e) => setCostForm({ ...costForm, provider: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span>Category</span>
                <select value={costForm.category} onChange={(e) => setCostForm({ ...costForm, category: e.target.value as ProviderCostRecord['category'] })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5">
                  <option value="api_billing">API Billing</option>
                  <option value="infrastructure">Infrastructure</option>
                  <option value="processing_fee">Processing Fee</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>Amount (USD)</span>
                <input required type="number" step="0.01" min="0" value={costForm.amountUsd} onChange={(e) => setCostForm({ ...costForm, amountUsd: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span>Period Start</span>
                <input type="date" required value={costForm.periodStart} onChange={(e) => setCostForm({ ...costForm, periodStart: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span>Period End</span>
                <input type="date" required value={costForm.periodEnd} onChange={(e) => setCostForm({ ...costForm, periodEnd: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
            </div>
            <label className="block space-y-1">
              <span>Invoice Reference & Audit Reason (min 4 chars)</span>
              <input required minLength={4} value={costForm.reason} onChange={(e) => setCostForm({ ...costForm, reason: e.target.value })} placeholder="Invoice # and notes" className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCostModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] font-medium cursor-pointer">Save Record</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
