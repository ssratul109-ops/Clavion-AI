import { AlertTriangle, Check, Info, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { MetricProvenance, ProvenanceStatus } from '../types/admin';

const STATUS_DISPLAY: Record<
  ProvenanceStatus,
  { label: string; toneClass: string }
> = {
  LIVE: {
    label: 'LIVE',
    toneClass: 'text-[var(--clavion-success)]',
  },
  NO_DATA_YET: {
    label: 'NO DATA YET',
    toneClass: 'text-[var(--clavion-ink-subtle)]',
  },
  NOT_CONNECTED: {
    label: 'NOT CONNECTED',
    toneClass: 'text-[var(--clavion-warning-ink)]',
  },
  NOT_AVAILABLE: {
    label: 'NOT AVAILABLE',
    toneClass: 'text-[var(--clavion-ink-subtle)]',
  },
  SYNC_REQUIRED: {
    label: 'SYNC REQUIRED',
    toneClass: 'text-[var(--clavion-warning-ink)]',
  },
  PROVIDER_VERIFICATION_REQUIRED: {
    label: 'PROVIDER VERIFICATION REQUIRED',
    toneClass: 'text-[var(--clavion-warning-ink)]',
  },
  PARTIAL: {
    label: 'PARTIAL',
    toneClass: 'text-[var(--clavion-warning-ink)]',
  },
};

export function ProvenanceLabel({ status }: { status: ProvenanceStatus }) {
  const cfg = STATUS_DISPLAY[status] || STATUS_DISPLAY.NOT_AVAILABLE;
  return (
    <span className={`text-[10px] font-mono-code font-semibold tracking-wider uppercase ${cfg.toneClass}`}>
      {cfg.label}
    </span>
  );
}

export function MetricCard<T>({
  label,
  metric,
  formatValue,
  sublabel,
}: {
  label: string;
  metric: MetricProvenance<T>;
  formatValue?: (val: T) => string;
  sublabel?: string;
}) {
  const hasValue = metric.value !== null && metric.value !== undefined;
  const formatted = hasValue
    ? formatValue
      ? formatValue(metric.value as T)
      : String(metric.value)
    : STATUS_DISPLAY[metric.status]?.label || 'NO DATA YET';

  return (
    <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-5 flex flex-col justify-between gap-3.5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-[var(--clavion-ink-muted)]">{label}</span>
        <ProvenanceLabel status={metric.status} />
      </div>

      <div
        className={`font-display text-2xl font-semibold tracking-tight tabular-nums ${
          hasValue ? 'text-[var(--clavion-ink)]' : 'text-[var(--clavion-ink-subtle)] text-base font-mono-code'
        }`}
      >
        {formatted}
      </div>

      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--clavion-border)] text-[11px] text-[var(--clavion-ink-subtle)]">
        <span className="truncate" title={metric.note || metric.source}>
          {sublabel || metric.source}
        </span>
        <span className="shrink-0 tabular-nums" title={`Updated ${metric.lastUpdatedAt}`}>
          {metric.timeRange.label}
        </span>
      </div>
    </div>
  );
}

export function EmptyNotice({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-subtle)] p-6 text-center space-y-2">
      <div className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[var(--clavion-ink-muted)]">
        <Info className="w-4 h-4" />
      </div>
      <div className="text-sm font-medium text-[var(--clavion-ink)]">{title}</div>
      <p className="text-xs text-[var(--clavion-ink-muted)] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  defaultReason = '',
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  defaultReason?: string;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}) {
  const [reason, setReason] = useState(defaultReason);
  const [acknowledged, setAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const canSubmit = reason.trim().length >= 4 && acknowledged && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action could not be completed.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-5 space-y-4"
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                danger
                  ? 'bg-[var(--clavion-error-bg)] text-[var(--clavion-error-accent)]'
                  : 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h3 className="font-display text-base font-semibold text-[var(--clavion-ink)]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">{description}</p>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--clavion-ink)]">
            Audit reason (required, min 4 chars)
          </label>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Document why this administrative change is being executed..."
            className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
          />
        </div>

        <label className="flex items-start gap-2.5 text-xs text-[var(--clavion-ink-muted)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            className="mt-0.5 rounded border-[var(--clavion-border-strong)]"
          />
          <span>I confirm this sensitive administrative operation and understand it is recorded in immutable audit logs.</span>
        </label>

        {error && (
          <div className="rounded-lg border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] px-3 py-2 text-xs text-[var(--clavion-error-ink)]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--clavion-border)]">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-[var(--clavion-accent-contrast)] disabled:opacity-50 cursor-pointer ${
              danger
                ? 'bg-[var(--clavion-error)] hover:opacity-90'
                : 'bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)]'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>{submitting ? 'Executing…' : confirmLabel}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

export function SimpleDailyChart({
  series,
}: {
  series: Array<{
    dateUtc: string;
    requests: number;
    successCount: number;
    failedCount: number;
    inputTokens: number;
    outputTokens: number;
  }>;
}) {
  if (!series || series.length === 0) {
    return (
      <EmptyNotice
        title="NO DATA YET"
        description="No AI requests have been recorded in the selected time range. Real usage charts populate automatically once requests run."
      />
    );
  }

  const maxReq = Math.max(1, ...series.map((d) => d.requests));
  const chartHeight = 140;
  const barWidth = Math.max(14, Math.min(36, Math.floor(560 / series.length) - 6));
  const svgWidth = Math.max(320, series.length * (barWidth + 8) + 24);

  return (
    <div className="overflow-x-auto">
      <svg
        width={svgWidth}
        height={chartHeight + 36}
        viewBox={`0 0 ${svgWidth} ${chartHeight + 36}`}
        className="w-full min-w-[320px] max-h-[190px]"
        role="img"
        aria-label="Daily AI request volume chart"
      >
        {series.map((day, idx) => {
          const x = 12 + idx * (barWidth + 8);
          const totalH = Math.round((day.requests / maxReq) * (chartHeight - 16));
          const failH = day.requests > 0 ? Math.round((day.failedCount / day.requests) * totalH) : 0;
          const okH = Math.max(0, totalH - failH);
          const yOk = chartHeight - okH - failH;
          const yFail = chartHeight - failH;
          return (
            <g key={day.dateUtc}>
              <title>
                {`${day.dateUtc}: ${day.requests} requests (${day.successCount} ok, ${day.failedCount} failed, ${(day.inputTokens + day.outputTokens).toLocaleString()} tokens)`}
              </title>
              {okH > 0 && (
                <rect
                  x={x}
                  y={yOk}
                  width={barWidth}
                  height={okH}
                  rx={3}
                  fill="var(--clavion-accent)"
                />
              )}
              {failH > 0 && (
                <rect
                  x={x}
                  y={yFail}
                  width={barWidth}
                  height={failH}
                  rx={2}
                  fill="var(--clavion-error)"
                />
              )}
              <text
                x={x + barWidth / 2}
                y={chartHeight + 16}
                textAnchor="middle"
                fontSize="10"
                fill="var(--clavion-ink-subtle)"
              >
                {day.dateUtc.slice(5)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
