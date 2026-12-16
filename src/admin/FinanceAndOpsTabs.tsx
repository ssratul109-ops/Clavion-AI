import { Check, Download, RefreshCw, Shield, Smartphone, Trash2, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  assignSubscription,
  deleteAdminUploadedApk,
  downloadAuthorizedFile,
  fetchAdminApkStatus,
  fetchAdminSettings,
  fetchAuditLogs,
  fetchFinanceReport,
  fetchQuotasData,
  fetchSecurityData,
  fetchSubscriptionsData,
  fetchSystemHealth,
  grantAdminRole,
  revokeAdminRole,
  saveSubscriptionPlan,
  setAdminApkDownloadUrl,
  triggerFirestoreSync,
  updateAdminSetting,
  uploadAdminApkFile,
  type AdminApkDistributionStatus,
} from '../lib/adminApi';
import type {
  AdminAuditLogRecord,
  AdminOverviewPayload,
  AdminRoleRecord,
  DirectoryUserRecord,
  OperationalEventRecord,
  PaymentTransactionRecord,
  PlanId,
  SubscriptionPlanRecord,
  SubscriptionStatus,
  SystemConfigEntry,
  SystemHealthReport,
  UserSubscriptionRecord,
} from '../types/admin';
import { ConfirmActionModal, EmptyNotice, MetricCard, ProvenanceLabel } from './components';

const fmtCents = (c: number) => `$${(c / 100).toFixed(2)}`;
const fmtUsd = (n: number) => `$${n.toFixed(4)}`;

export function RevenueTab({ range }: { range: string }) {
  const [data, setData] = useState<{
    pnl: AdminOverviewPayload['financial'];
    transactions: PaymentTransactionRecord[];
    paymentProvider: { connected: boolean; provider: string | null; webhookConfigured: boolean };
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchFinanceReport(range)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load financial data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  if (loading || !data) {
    return <div className="text-xs text-[var(--clavion-ink-muted)] py-8">Loading verified financial ledger…</div>;
  }
  if (error) {
    return <div className="text-xs text-[var(--clavion-error-ink)]">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[var(--clavion-ink)]">
            Payment Gateway Status: {data.paymentProvider.connected ? 'CONNECTED' : 'NOT CONNECTED'}
          </span>
          <span className="font-mono-code text-[11px] text-[var(--clavion-ink-subtle)]">
            Webhook Secret: {data.paymentProvider.webhookConfigured ? 'Configured' : 'Not Configured'}
          </span>
        </div>
        <p className="text-[var(--clavion-ink-muted)]">
          Verified revenue updates strictly from HMAC-signed payment webhooks (<code>/api/payments/webhook</code>). No simulated transactions are generated.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <MetricCard label="Verified Gross Revenue" metric={data.pnl.grossRevenueCents} formatValue={fmtCents} />
        <MetricCard label="Refunds" metric={data.pnl.refundsCents} formatValue={fmtCents} />
        <MetricCard label="Chargebacks" metric={data.pnl.chargebacksCents} formatValue={fmtCents} />
        <MetricCard label="Net Collected Revenue" metric={data.pnl.netCollectedRevenueCents} formatValue={fmtCents} />
        <MetricCard label="Calculated AI Cost" metric={data.pnl.calculatedAiCostUsd} formatValue={fmtUsd} />
        <MetricCard label="Provider Billing (Verified)" metric={data.pnl.providerReportedBillingUsd} formatValue={fmtUsd} />
        <MetricCard label="Infrastructure + Fees" metric={data.pnl.infrastructureCostUsd} formatValue={fmtUsd} />
        <MetricCard label={data.pnl.operatingResultLabel} metric={data.pnl.operatingResultUsd} formatValue={fmtUsd} />
      </div>

      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 text-xs space-y-2">
        <div className="font-semibold text-[var(--clavion-ink)]">
          Operating Result Provenance: {data.pnl.operatingResultLabel}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div>
            <div className="text-[11px] font-medium text-[var(--clavion-success)] mb-1">Included Verified/Measured Sources</div>
            {data.pnl.includedCostSources.length === 0 ? (
              <div className="text-[var(--clavion-ink-subtle)]">None in selected range</div>
            ) : (
              <ul className="list-disc pl-4 text-[var(--clavion-ink-muted)] space-y-0.5">
                {data.pnl.includedCostSources.map((s) => <li key={s}>{s}</li>)}
              </ul>
            )}
          </div>
          <div>
            <div className="text-[11px] font-medium text-[var(--clavion-warning-ink)] mb-1">Missing / Unconnected Sources</div>
            {data.pnl.missingCostSources.length === 0 ? (
              <div className="text-[var(--clavion-ink-subtle)]">All cost sources accounted for</div>
            ) : (
              <ul className="list-disc pl-4 text-[var(--clavion-ink-muted)] space-y-0.5">
                {data.pnl.missingCostSources.map((s) => <li key={s}>{s}</li>)}
              </ul>
            )}
          </div>
        </div>
      </div>

      {data.transactions.length === 0 ? (
        <EmptyNotice
          title="NOT CONNECTED / NO TRANSACTIONS YET"
          description="Verified payment transactions appear here after receiving signed webhook events from your payment provider."
        />
      ) : (
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
                <th className="py-2.5 px-4 font-medium">Date</th>
                <th className="py-2.5 px-4 font-medium">Invoice / ID</th>
                <th className="py-2.5 px-4 font-medium">User UID</th>
                <th className="py-2.5 px-4 font-medium">Type / Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Gross</th>
                <th className="py-2.5 px-4 font-medium text-right">Fee</th>
                <th className="py-2.5 px-4 font-medium text-right">Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--clavion-border)]">
              {data.transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2.5 px-4 tabular-nums">{new Date(tx.createdAt).toLocaleString()}</td>
                  <td className="py-2.5 px-4 font-mono-code text-[11px]">{tx.invoiceNumber || tx.id}</td>
                  <td className="py-2.5 px-4 font-mono-code text-[11px]">{tx.uid}</td>
                  <td className="py-2.5 px-4 uppercase">{tx.type} · {tx.status}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">{fmtCents(tx.grossAmountCents)}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">{fmtCents(tx.feeAmountCents)}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums font-medium">{fmtCents(tx.netAmountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SubscriptionsTab() {
  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<UserSubscriptionRecord[]>([]);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanRecord | null>(null);
  const [assignModal, setAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({
    uid: '',
    planId: 'pro' as PlanId,
    status: 'active' as SubscriptionStatus,
    billingCycle: 'monthly' as 'monthly' | 'annual' | 'none',
    reason: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSubscriptionsData();
      setPlans(res.plans);
      setSubscriptions(res.subscriptions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load subscriptions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (loading) {
    return <div className="text-xs text-[var(--clavion-ink-muted)] py-8">Loading plans and subscriptions…</div>;
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] p-3 text-xs text-[var(--clavion-error-ink)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((p) => (
          <div key={p.planId} className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[var(--clavion-ink)]">{p.name}</h3>
                <span className="text-[11px] font-mono-code uppercase text-[var(--clavion-ink-subtle)]">
                  {p.active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="text-xs text-[var(--clavion-ink-muted)]">{p.tagline}</p>
              <div className="pt-2 text-xs space-y-1 tabular-nums">
                <div>Monthly: <strong>${p.monthlyPriceUsd.toFixed(2)}</strong> · Annual: <strong>${p.annualPriceUsd.toFixed(2)}</strong></div>
                <div>Daily limit: <strong>{p.dailyRequestLimit} req/day</strong></div>
                <div>Monthly tokens: <strong>{p.monthlyTokenLimit.toLocaleString()}</strong></div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEditingPlan({ ...p })}
              className="w-full py-2 rounded-xl border border-[var(--clavion-border)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
            >
              Configure Plan Limits
            </button>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
            User Subscription Assignments ({subscriptions.length})
          </h3>
          <button
            type="button"
            onClick={() => setAssignModal(true)}
            className="px-3 py-1.5 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
          >
            Assign User Plan
          </button>
        </div>

        {subscriptions.length === 0 ? (
          <EmptyNotice
            title="NO USER SUBSCRIPTIONS YET"
            description="Users appear here as they sign in or receive verified webhook/admin plan assignments."
          />
        ) : (
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
                  <th className="py-2.5 px-4 font-medium">User</th>
                  <th className="py-2.5 px-4 font-medium">Plan</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium">Cycle</th>
                  <th className="py-2.5 px-4 font-medium">Source</th>
                  <th className="py-2.5 px-4 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--clavion-border)]">
                {subscriptions.map((s) => (
                  <tr key={s.uid}>
                    <td className="py-2.5 px-4">
                      <div>{s.email || s.uid}</div>
                      <div className="text-[10px] font-mono-code text-[var(--clavion-ink-subtle)]">{s.uid}</div>
                    </td>
                    <td className="py-2.5 px-4 capitalize font-medium">{s.planId}</td>
                    <td className="py-2.5 px-4 capitalize">{s.status}</td>
                    <td className="py-2.5 px-4 capitalize">{s.billingCycle}</td>
                    <td className="py-2.5 px-4 font-mono-code text-[11px]">{s.provider}</td>
                    <td className="py-2.5 px-4 tabular-nums">{new Date(s.updatedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'var(--clavion-overlay)' }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              await saveSubscriptionPlan(editingPlan.planId, {
                monthlyPriceUsd: Number(formData.get('monthlyPriceUsd')),
                annualPriceUsd: Number(formData.get('annualPriceUsd')),
                dailyRequestLimit: Number(formData.get('dailyRequestLimit')),
                monthlyTokenLimit: Number(formData.get('monthlyTokenLimit')),
                allowedModels: editingPlan.allowedModels,
                active: formData.get('active') === 'on',
                reason: String(formData.get('reason') || ''),
                confirm: true,
              });
              setEditingPlan(null);
              await reload();
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Edit {editingPlan.name} Plan</h3>
              <button type="button" onClick={() => setEditingPlan(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span>Monthly Price ($)</span>
                <input name="monthlyPriceUsd" type="number" step="0.01" min="0" defaultValue={editingPlan.monthlyPriceUsd} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span>Annual Price ($)</span>
                <input name="annualPriceUsd" type="number" step="0.01" min="0" defaultValue={editingPlan.annualPriceUsd} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span>Daily Requests</span>
                <input name="dailyRequestLimit" type="number" min="0" defaultValue={editingPlan.dailyRequestLimit} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
              <label className="space-y-1">
                <span>Monthly Token Limit</span>
                <input name="monthlyTokenLimit" type="number" min="0" defaultValue={editingPlan.monthlyTokenLimit} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
              </label>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="active" defaultChecked={editingPlan.active} />
              <span>Plan active for assignment</span>
            </label>
            <label className="block space-y-1">
              <span>Audit Reason (min 4 chars)</span>
              <input required minLength={4} name="reason" placeholder="Reason for plan modification" className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingPlan(null)} className="px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] font-medium cursor-pointer">Save Plan</button>
            </div>
          </form>
        </div>
      )}

      {assignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'var(--clavion-overlay)' }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await assignSubscription({ ...assignForm, confirm: true });
              setAssignModal(false);
              await reload();
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Assign User Subscription</h3>
              <button type="button" onClick={() => setAssignModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <label className="block space-y-1">
              <span>Target Firebase UID</span>
              <input required value={assignForm.uid} onChange={(e) => setAssignForm({ ...assignForm, uid: e.target.value })} placeholder="Firebase UID from Users directory" className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span>Plan</span>
                <select value={assignForm.planId} onChange={(e) => setAssignForm({ ...assignForm, planId: e.target.value as PlanId })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2 py-1.5">
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                  <option value="premium">Premium</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>Status</span>
                <select value={assignForm.status} onChange={(e) => setAssignForm({ ...assignForm, status: e.target.value as SubscriptionStatus })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2 py-1.5">
                  <option value="active">Active</option>
                  <option value="trialing">Trialing</option>
                  <option value="past_due">Past Due</option>
                  <option value="suspended">Suspended</option>
                  <option value="canceled">Canceled</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>Cycle</span>
                <select value={assignForm.billingCycle} onChange={(e) => setAssignForm({ ...assignForm, billingCycle: e.target.value as 'monthly' | 'annual' | 'none' })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2 py-1.5">
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                  <option value="none">None</option>
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span>Audit Reason (min 4 chars)</span>
              <input required minLength={4} value={assignForm.reason} onChange={(e) => setAssignForm({ ...assignForm, reason: e.target.value })} placeholder="Document plan change reason" className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAssignModal(false)} className="px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] font-medium cursor-pointer">Assign</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function QuotasTab() {
  const [data, setData] = useState<{
    plans: SubscriptionPlanRecord[];
    users: DirectoryUserRecord[];
    guestDailyRequestLimit: number;
    recentThrottleEvents: OperationalEventRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchQuotasData()
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <div className="text-xs text-[var(--clavion-ink-muted)] py-8">Loading server quota enforcement telemetry…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 text-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-[var(--clavion-ink)]">Active Guest Daily Limit</div>
          <div className="text-[var(--clavion-ink-muted)]">Enforced server-side before Gemini execution in <code>/api/chat/stream</code> & tools</div>
        </div>
        <div className="font-display text-lg font-semibold tabular-nums">
          {data.guestDailyRequestLimit} requests / day
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
          Per-User Quota Consumption
        </h3>
        {data.users.length === 0 ? (
          <EmptyNotice title="NO DATA YET" description="Signed-in user quota telemetry populates here once accounts make requests." />
        ) : (
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
                  <th className="py-2.5 px-4 font-medium">User</th>
                  <th className="py-2.5 px-4 font-medium">Plan</th>
                  <th className="py-2.5 px-4 font-medium text-right">Today / Daily Limit</th>
                  <th className="py-2.5 px-4 font-medium text-right">Monthly Tokens / Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--clavion-border)]">
                {data.users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-2.5 px-4">{u.email || u.uid}</td>
                    <td className="py-2.5 px-4 capitalize">{u.planId}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">
                      {u.requestsToday} / {u.dailyRequestLimit}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums">
                      {u.monthlyTokensUsed.toLocaleString()} / {u.monthlyTokenLimit.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
          Recent Rate-Limit & Quota Blocks ({data.recentThrottleEvents.length})
        </h3>
        {data.recentThrottleEvents.length === 0 ? (
          <div className="text-xs text-[var(--clavion-ink-subtle)]">No quota blocks or rate-limit events recorded.</div>
        ) : (
          <div className="space-y-1.5">
            {data.recentThrottleEvents.map((ev) => (
              <div key={ev.id} className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5 text-xs flex justify-between gap-2">
                <span>{ev.message}</span>
                <span className="text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">{new Date(ev.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SecurityTab() {
  const [data, setData] = useState<{
    roles: AdminRoleRecord[];
    securityEvents: OperationalEventRecord[];
    bootstrapSummary: { configuredEmails: string[]; configuredUidCount: number };
  } | null>(null);
  const [grantForm, setGrantForm] = useState({ uid: '', email: '', reason: '' });
  const [grantOpen, setGrantOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AdminRoleRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const res = await fetchSecurityData();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security telemetry.');
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!data) {
    return <div className="text-xs text-[var(--clavion-ink-muted)] py-8">Loading RBAC & security telemetry…</div>;
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] p-3 text-xs text-[var(--clavion-error-ink)]">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 text-xs space-y-1">
        <div className="font-semibold text-[var(--clavion-ink)] flex items-center gap-2">
          <Shield className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
          Owner Bootstrap & Server-Side RBAC Policy
        </div>
        <p className="text-[var(--clavion-ink-muted)]">
          Configured bootstrap emails: <span className="font-mono-code">{data.bootstrapSummary.configuredEmails.join(', ')}</span> (requires verified Firebase ID token with <code>email_verified === true</code>).
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
            Super Administrator Roles ({data.roles.length})
          </h3>
          <button
            type="button"
            onClick={() => setGrantOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
          >
            Grant Super Admin
          </button>
        </div>

        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
                <th className="py-2.5 px-4 font-medium">Email / UID</th>
                <th className="py-2.5 px-4 font-medium">Role</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium">Granted At</th>
                <th className="py-2.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--clavion-border)]">
              {data.roles.map((r) => (
                <tr key={r.uid}>
                  <td className="py-2.5 px-4">
                    <div className="font-medium">{r.email}</div>
                    <div className="text-[10px] font-mono-code text-[var(--clavion-ink-subtle)]">{r.uid}</div>
                  </td>
                  <td className="py-2.5 px-4 font-mono-code">{r.role}</td>
                  <td className="py-2.5 px-4">{r.active ? 'Active' : 'Revoked'}</td>
                  <td className="py-2.5 px-4 tabular-nums">{new Date(r.grantedAt).toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-right">
                    {r.active && (
                      <button
                        type="button"
                        onClick={() => setRevokeTarget(r)}
                        className="px-2.5 py-1 rounded-lg border border-[var(--clavion-error-border)] text-[var(--clavion-error-accent)] hover:bg-[var(--clavion-error-bg)] cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
          Security & Operational Events ({data.securityEvents.length})
        </h3>
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
                <th className="py-2.5 px-4 font-medium">Time</th>
                <th className="py-2.5 px-4 font-medium">Category / Severity</th>
                <th className="py-2.5 px-4 font-medium">Actor / Endpoint</th>
                <th className="py-2.5 px-4 font-medium">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--clavion-border)]">
              {data.securityEvents.map((ev) => (
                <tr key={ev.id}>
                  <td className="py-2.5 px-4 tabular-nums">{new Date(ev.createdAt).toLocaleString()}</td>
                  <td className="py-2.5 px-4 font-mono-code text-[11px]">{ev.category} ({ev.severity})</td>
                  <td className="py-2.5 px-4 font-mono-code text-[11px]">
                    {ev.userId || ev.ipAddress || '—'} · {ev.endpoint || '—'}
                  </td>
                  <td className="py-2.5 px-4 text-[var(--clavion-ink-muted)]">{ev.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {grantOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'var(--clavion-overlay)' }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await grantAdminRole({ ...grantForm, confirm: true });
              setGrantOpen(false);
              setGrantForm({ uid: '', email: '', reason: '' });
              await reload();
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Grant Super Admin Role</h3>
              <button type="button" onClick={() => setGrantOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <label className="block space-y-1">
              <span>Firebase UID</span>
              <input required value={grantForm.uid} onChange={(e) => setGrantForm({ ...grantForm, uid: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
            </label>
            <label className="block space-y-1">
              <span>Verified Google Email</span>
              <input required type="email" value={grantForm.email} onChange={(e) => setGrantForm({ ...grantForm, email: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
            </label>
            <label className="block space-y-1">
              <span>Audit Reason (min 4 chars)</span>
              <input required minLength={4} value={grantForm.reason} onChange={(e) => setGrantForm({ ...grantForm, reason: e.target.value })} className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-1.5" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setGrantOpen(false)} className="px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] font-medium cursor-pointer">Grant Role</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(revokeTarget)}
        title="Revoke Super Admin Role"
        description={`Revoke super_admin privileges from ${revokeTarget?.email} (${revokeTarget?.uid})? The last active administrator cannot be revoked.`}
        confirmLabel="Revoke Access"
        danger
        onCancel={() => setRevokeTarget(null)}
        onConfirm={async (reason) => {
          if (!revokeTarget) return;
          await revokeAdminRole({ uid: revokeTarget.uid, reason, confirm: true });
          setRevokeTarget(null);
          await reload();
        }}
      />
    </div>
  );
}

export function AuditLogsTab() {
  const [logs, setLogs] = useState<AdminAuditLogRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchAuditLogs({ action: actionFilter || undefined, limit: 100 })
      .then((res) => {
        setLogs(res.logs);
        setTotal(res.total);
      })
      .finally(() => setLoading(false));
  }, [actionFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="Filter exact action name…"
            className="px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs"
          />
          <span className="text-xs text-[var(--clavion-ink-subtle)] tabular-nums">{total} audit records</span>
        </div>
        <button
          type="button"
          onClick={() =>
            void downloadAuthorizedFile('/api/admin/audit-logs/export', 'clavion-admin-audit-logs.csv')
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:bg-[var(--clavion-surface-hover)] text-xs font-medium cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export Audit CSV
        </button>
      </div>

      {loading ? (
        <div className="text-xs text-[var(--clavion-ink-muted)] py-8">Loading immutable audit log…</div>
      ) : logs.length === 0 ? (
        <EmptyNotice title="NO AUDIT LOGS YET" description="Administrative mutations and role grants appear here automatically." />
      ) : (
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)]">
                <th className="py-2.5 px-4 font-medium">Timestamp</th>
                <th className="py-2.5 px-4 font-medium">Actor</th>
                <th className="py-2.5 px-4 font-medium">Action</th>
                <th className="py-2.5 px-4 font-medium">Target</th>
                <th className="py-2.5 px-4 font-medium">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--clavion-border)]">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-4 tabular-nums">{new Date(l.createdAt).toLocaleString()}</td>
                  <td className="py-2.5 px-4">{l.actorEmail}</td>
                  <td className="py-2.5 px-4 font-mono-code text-[11px]">{l.action}</td>
                  <td className="py-2.5 px-4 font-mono-code text-[11px]">{l.targetType}:{l.targetId}</td>
                  <td className="py-2.5 px-4 text-[var(--clavion-ink-muted)]">{l.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SystemHealthTab() {
  const [report, setReport] = useState<SystemHealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [probingGemini, setProbingGemini] = useState(false);

  const load = useCallback(async (probeGemini = false) => {
    if (probeGemini) setProbingGemini(true);
    else setLoading(true);
    try {
      const res = await fetchSystemHealth(probeGemini);
      setReport(res);
    } finally {
      setLoading(false);
      setProbingGemini(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  if (loading || !report) {
    return <div className="text-xs text-[var(--clavion-ink-muted)] py-8">Checking backend, SQLite, Firestore, and Gemini connectivity…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[var(--clavion-ink-subtle)] tabular-nums">
          Checked at: {new Date(report.checkedAt).toLocaleString()}
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={probingGemini}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${probingGemini ? 'animate-spin' : ''}`} />
          <span>{probingGemini ? 'Probing Gemini SDK…' : 'Run Live Gemini Probe'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-1.5">
          <div className="flex justify-between"><span>Express Runtime</span><ProvenanceLabel status="LIVE" /></div>
          <div className="font-display text-lg font-semibold tabular-nums">{report.process.uptimeSeconds}s uptime</div>
          <div className="text-[var(--clavion-ink-subtle)]">Node {report.process.nodeVersion} · {report.process.rssMb}MB RSS</div>
        </div>
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-1.5">
          <div className="flex justify-between"><span>SQLite BI Store</span><ProvenanceLabel status={report.sqlite.status === 'HEALTHY' ? 'LIVE' : 'NOT_AVAILABLE'} /></div>
          <div className="font-display text-lg font-semibold tabular-nums">{report.sqlite.latencyMs} ms</div>
          <div className="text-[var(--clavion-ink-subtle)] font-mono-code text-[11px]">{report.sqlite.path}</div>
        </div>
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-1.5">
          <div className="flex justify-between"><span>Firebase Firestore</span><ProvenanceLabel status={report.firebase.status === 'CONNECTED' ? 'LIVE' : 'NOT_CONNECTED'} /></div>
          <div className="font-display text-lg font-semibold tabular-nums">{report.firebase.latencyMs !== null ? `${report.firebase.latencyMs} ms` : report.firebase.status}</div>
          <div className="text-[var(--clavion-ink-subtle)] truncate" title={report.firebase.detail}>{report.firebase.detail}</div>
        </div>
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-1.5">
          <div className="flex justify-between"><span>Gemini SDK</span><ProvenanceLabel status={report.gemini.status === 'HEALTHY' ? 'LIVE' : report.gemini.status === 'NOT_CONFIGURED' ? 'NOT_CONNECTED' : 'PARTIAL'} /></div>
          <div className="font-display text-lg font-semibold tabular-nums">{report.gemini.latencyMs !== null ? `${report.gemini.latencyMs} ms` : report.gemini.status}</div>
          <div className="text-[var(--clavion-ink-subtle)]">{report.gemini.detail}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3">
          <div className="text-[var(--clavion-ink-subtle)]">24h Requests</div>
          <div className="font-semibold text-base tabular-nums mt-1">{report.metrics.totalRequests24h}</div>
        </div>
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3">
          <div className="text-[var(--clavion-ink-subtle)]">24h Failures</div>
          <div className="font-semibold text-base tabular-nums mt-1">{report.metrics.failedRequests24h}</div>
        </div>
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3">
          <div className="text-[var(--clavion-ink-subtle)]">24h Error Rate</div>
          <div className="font-semibold text-base tabular-nums mt-1">{report.metrics.errorRatePct24h !== null ? `${report.metrics.errorRatePct24h}%` : 'NO DATA YET'}</div>
        </div>
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3">
          <div className="text-[var(--clavion-ink-subtle)]">24h Avg Latency</div>
          <div className="font-semibold text-base tabular-nums mt-1">{report.metrics.avgLatencyMs24h !== null ? `${report.metrics.avgLatencyMs24h} ms` : 'NO DATA YET'}</div>
        </div>
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3">
          <div className="text-[var(--clavion-ink-subtle)]">SSE Disconnects</div>
          <div className="font-semibold text-base tabular-nums mt-1">{report.metrics.sseDisconnects24h}</div>
        </div>
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3">
          <div className="text-[var(--clavion-ink-subtle)]">Rate Limits</div>
          <div className="font-semibold text-base tabular-nums mt-1">{report.metrics.rateLimitEvents24h}</div>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-display text-sm font-semibold">Recent Errors & Warnings</h3>
        {report.recentErrors.length === 0 ? (
          <div className="text-xs text-[var(--clavion-ink-subtle)]">No warnings or errors recorded.</div>
        ) : (
          <div className="space-y-1.5">
            {report.recentErrors.map((e) => (
              <div key={e.id} className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5 text-xs flex justify-between gap-3">
                <div>
                  <span className="font-mono-code font-semibold">{e.category}</span>: {e.message}
                </div>
                <span className="text-[var(--clavion-ink-subtle)] tabular-nums shrink-0">{new Date(e.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SettingsTab() {
  const [data, setData] = useState<{
    config: SystemConfigEntry[];
    privacyGuarantees: string[];
  } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [syncConfirm, setSyncConfirm] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);
  const [apkStatus, setApkStatus] = useState<AdminApkDistributionStatus | null>(null);
  const [apkUrlDraft, setApkUrlDraft] = useState('');
  const [apkBusy, setApkBusy] = useState(false);
  const [apkFeedback, setApkFeedback] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [res, apkRes] = await Promise.all([fetchAdminSettings(), fetchAdminApkStatus()]);
    setData(res);
    setApkStatus(apkRes);
    const map: Record<string, string> = {};
    for (const c of res.config) map[c.key] = c.value;
    setDrafts(map);
    setApkUrlDraft(map.android_apk_download_url || apkRes.externalUrl || '');
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleUploadApkFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setApkFeedback('Please choose a valid .apk file downloaded from PWABuilder or Bubblewrap.');
      return;
    }
    setApkBusy(true);
    setApkFeedback(null);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read .apk file'));
        reader.readAsDataURL(file);
      });
      const res = await uploadAdminApkFile(
        file.name,
        base64Data,
        `Published ${file.name} for all Clavion website visitors`,
      );
      setApkStatus(res.status);
      window.dispatchEvent(new Event('clavion:apk-updated'));
      setApkFeedback(
        `Uploaded ${file.name} (${((res.status.fileSizeBytes || 0) / (1024 * 1024)).toFixed(2)} MB). Every website visitor now sees a 1-click Download APK button!`,
      );
    } catch (err) {
      setApkFeedback(err instanceof Error ? err.message : 'APK upload failed.');
    } finally {
      setApkBusy(false);
    }
  };

  const handleSaveApkUrl = async () => {
    setApkBusy(true);
    setApkFeedback(null);
    try {
      const res = await setAdminApkDownloadUrl(
        apkUrlDraft.trim(),
        apkUrlDraft.trim() ? 'Set public Android APK release download URL' : 'Cleared external APK URL',
      );
      setApkStatus(res.status);
      window.dispatchEvent(new Event('clavion:apk-updated'));
      setApkFeedback(
        apkUrlDraft.trim()
          ? 'Saved public APK download link! Every website visitor can now download Clavion-AI.apk directly.'
          : 'Cleared external APK download link.',
      );
      await reload();
    } catch (err) {
      setApkFeedback(err instanceof Error ? err.message : 'Unable to save APK download URL.');
    } finally {
      setApkBusy(false);
    }
  };

  const handleDeleteUploadedApk = async () => {
    setApkBusy(true);
    setApkFeedback(null);
    try {
      const res = await deleteAdminUploadedApk('Removed uploaded Clavion-AI.apk from server disk');
      setApkStatus(res.status);
      window.dispatchEvent(new Event('clavion:apk-updated'));
      setApkFeedback('Removed server-uploaded APK.');
    } catch (err) {
      setApkFeedback(err instanceof Error ? err.message : 'Unable to delete uploaded APK.');
    } finally {
      setApkBusy(false);
    }
  };

  if (!data) {
    return <div className="text-xs text-[var(--clavion-ink-muted)] py-8">Loading system configuration…</div>;
  }

  return (
    <div className="space-y-7">
      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-5 sm:p-6 space-y-4 text-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <Smartphone className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
              <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
                Public Android App (.APK) Distribution for All Visitors
              </h3>
              <span
                className={`text-[10.5px] font-mono-code font-semibold uppercase tracking-wider ${
                  apkStatus?.available
                    ? 'text-[var(--clavion-success)]'
                    : 'text-[var(--clavion-warning-ink)]'
                }`}
              >
                {apkStatus?.available
                  ? `· LIVE (${apkStatus.source === 'external_url' ? 'External Release URL' : apkStatus.source})`
                  : '· NOT PUBLISHED YET'}
              </span>
            </div>
            <p className="text-[var(--clavion-ink-muted)] leading-relaxed">
              Publish your signed <code className="font-mono-code">Clavion-AI.apk</code> once so every visitor on your website gets a 1-click{' '}
              <strong>Download Android App (.APK)</strong> button without needing developer tools.
            </p>
          </div>
          {apkStatus?.available && apkStatus.downloadUrl && (
            <a
              href={apkStatus.downloadUrl}
              download="Clavion-AI.apk"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] shrink-0 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Test Download APK</span>
            </a>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-4 space-y-2.5">
            <div className="font-semibold text-[var(--clavion-ink)]">Option A: Direct Upload .APK File (Instant)</div>
            <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
              Upload the signed <code className="font-mono-code">.apk</code> file you got from PWABuilder. Works immediately for all visitors on this server.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] font-medium cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                <span>{apkBusy ? 'Uploading…' : 'Upload Clavion-AI.apk'}</span>
                <input
                  type="file"
                  accept=".apk,application/vnd.android.package-archive"
                  disabled={apkBusy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handleUploadApkFile(file);
                  }}
                  className="hidden"
                />
              </label>
              {apkStatus?.source === 'uploaded' && (
                <button
                  type="button"
                  disabled={apkBusy}
                  onClick={() => void handleDeleteUploadedApk()}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[38px] rounded-xl border border-[var(--clavion-border)] hover:text-rose-500 text-[var(--clavion-ink-muted)] cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-4 space-y-2.5">
            <div className="font-semibold text-[var(--clavion-ink)]">Option B: Permanent Release URL (Recommended for Render)</div>
            <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
              Host your <code className="font-mono-code">.apk</code> on GitHub Releases (or commit to{' '}
              <code className="font-mono-code">public/downloads/clavion-ai.apk</code>) and paste the direct URL below so it survives every redeploy.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
              <input
                type="url"
                value={apkUrlDraft}
                onChange={(e) => setApkUrlDraft(e.target.value)}
                placeholder="https://github.com/.../releases/download/v1.0/Clavion-AI.apk"
                className="flex-1 min-w-0 px-3 py-2 min-h-[38px] rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] font-mono-code text-xs focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <button
                type="button"
                disabled={apkBusy}
                onClick={() => void handleSaveApkUrl()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] font-medium cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" /> Save URL
              </button>
            </div>
          </div>
        </div>

        {apkFeedback && (
          <div className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] px-3.5 py-2.5 text-[var(--clavion-ink)]">
            {apkFeedback}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-5 sm:p-6 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
              Cloud Firestore BI Snapshot Sync
            </h3>
            <p className="text-[var(--clavion-ink-muted)]">
              Push authoritative SQLite BI records and audit logs to Cloud Firestore via verified Super Admin REST credentials.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSyncConfirm(true)}
            className="px-4 py-2 min-h-[38px] rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] font-medium cursor-pointer whitespace-nowrap"
          >
            Sync to Cloud Firestore
          </button>
        </div>
        {syncResult && (
          <div className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] px-3.5 py-2.5 text-[var(--clavion-ink)]">
            {syncResult}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-5 sm:p-6 space-y-4 text-xs">
        <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
          Runtime Configuration &amp; Data Retention
        </h3>
        <div className="divide-y divide-[var(--clavion-border)]">
          {data.config.map((c) => (
            <div key={c.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <div className="font-mono-code font-medium text-[var(--clavion-ink)]">{c.key}</div>
                <div className="text-[11px] text-[var(--clavion-ink-subtle)] mt-0.5 tabular-nums">
                  Updated {new Date(c.updatedAt).toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <input
                  value={drafts[c.key] ?? c.value}
                  onChange={(e) => setDrafts({ ...drafts, [c.key]: e.target.value })}
                  className="px-3 py-1.5 min-h-[36px] rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] font-mono-code text-xs flex-1 sm:flex-initial sm:w-80 min-w-0 focus:outline-none focus:border-[var(--clavion-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setPendingKey(c.key)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg border border-[var(--clavion-border)] hover:bg-[var(--clavion-surface-hover)] font-medium cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" /> Save
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-5 sm:p-6 space-y-2.5 text-xs">
        <h3 className="font-display text-sm font-semibold text-[var(--clavion-ink)]">
          Privacy &amp; Data Integrity Guarantees
        </h3>
        <ul className="list-disc pl-4 space-y-1.5 text-[var(--clavion-ink-muted)] leading-relaxed">
          {data.privacyGuarantees.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      </div>

      <ConfirmActionModal
        open={Boolean(pendingKey)}
        title={`Confirm Config Change: ${pendingKey}`}
        description={`Update system configuration key "${pendingKey}" to "${pendingKey ? drafts[pendingKey] : ''}".`}
        confirmLabel="Save Configuration"
        onCancel={() => setPendingKey(null)}
        onConfirm={async (reason) => {
          if (!pendingKey) return;
          await updateAdminSetting(pendingKey, drafts[pendingKey] ?? '', reason);
          setPendingKey(null);
          await reload();
        }}
      />

      <ConfirmActionModal
        open={syncConfirm}
        title="Sync BI Snapshot to Cloud Firestore"
        description="Synchronizes roles, audit logs, AI usage aggregates, subscription plans, and cost records to Cloud Firestore under super_admin authorization."
        confirmLabel="Run Sync"
        defaultReason="Manual admin Cloud Firestore BI sync"
        onCancel={() => setSyncConfirm(false)}
        onConfirm={async (reason) => {
          const res = await triggerFirestoreSync(reason);
          setSyncConfirm(false);
          setSyncResult(
            `Synced ${res.syncedCount} records (${res.failedCount} failed) across: ${res.collectionsSynced.join(', ') || 'none'}.`,
          );
        }}
      />
    </div>
  );
}
