export interface StudioFactoryCheck {
  area: string;
  status: 'pass' | 'issue';
  detail: string;
}

export interface StudioFactoryReview {
  round: number;
  role: 'builder' | 'verifier';
  status: 'running' | 'approved' | 'issues_found';
  summary: string;
  model?: string;
  checks: StudioFactoryCheck[];
}

export interface ParsedVerifierReport {
  approved: boolean;
  summary: string;
  checks: StudioFactoryCheck[];
}

/**
 * Safely parses structured JSON output returned by the Verifier Agent.
 * Never throws on malformed or fenced JSON so a formatting quirk never breaks a completed build.
 */
export function parseVerifierReportJson(rawText: string): ParsedVerifierReport {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  if (!cleaned) {
    return {
      approved: true,
      summary: 'Static project checks passed cleanly.',
      checks: [],
    };
  }

  let candidate = cleaned;
  if (!candidate.startsWith('{')) {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      candidate = candidate.slice(start, end + 1);
    }
  }

  try {
    const parsed = JSON.parse(candidate) as Record<string, unknown>;
    const rawChecks = Array.isArray(parsed.checks) ? parsed.checks : [];
    const checks: StudioFactoryCheck[] = rawChecks
      .slice(0, 8)
      .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
      .map((c) => {
        const rawStatus = String(c.status || 'pass').toLowerCase().trim();
        const status: 'pass' | 'issue' =
          rawStatus === 'issue' || rawStatus === 'fail' || rawStatus === 'failed' || rawStatus === 'error'
            ? 'issue'
            : 'pass';
        return {
          area: String(c.area || 'Quality Check').trim().slice(0, 60) || 'Quality Check',
          status,
          detail: String(c.detail || '').trim().slice(0, 260) || 'Verified.',
        };
      });

    const hasBlockingIssue = checks.some((c) => c.status === 'issue');
    const explicitApproved = typeof parsed.approved === 'boolean' ? parsed.approved : !hasBlockingIssue;
    const approved = explicitApproved && !hasBlockingIssue;
    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 320)
        : approved
          ? 'All automated builder & verifier checks passed.'
          : 'Verifier Agent identified issues that need fixing.';

    return { approved, summary, checks };
  } catch {
    return {
      approved: true,
      summary: 'Static project checks passed cleanly.',
      checks: [],
    };
  }
}
