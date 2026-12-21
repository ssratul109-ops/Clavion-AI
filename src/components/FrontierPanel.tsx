import {
  ArrowUpRight,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Globe,
  MapPin,
  PanelRightOpen,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Terminal,
  Wrench,
} from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import { authFetch } from '../lib/adminApi';
import type {
  ArtifactItem,
  CitationItem,
  ClavionEngineId,
  DecisionAuditResult,
  FrontierStreamEvent,
  FrontierThinkingDepth,
  FrontierToolProfile,
  MemoryItemRecord,
} from '../types/clavion';
import { MarkdownRenderer } from './MarkdownRenderer';

const LazyMarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((mod) => ({ default: mod.MarkdownRenderer })),
);

interface FrontierToolLog {
  name: string;
  summary: string;
}

interface FrontierCodeExec {
  language: string;
  code: string;
  outcome?: string;
  output?: string;
}

interface FrontierTurn {
  id: string;
  prompt: string;
  interactionId?: string;
  modelUsed?: string;
  thoughtSummary: string;
  answer: string;
  toolLogs: FrontierToolLog[];
  codeExecs: FrontierCodeExec[];
  citations: CitationItem[];
  usage?: {
    inputTokens: number;
    outputTokens: number;
    thoughtTokens: number;
    cachedTokens: number;
    totalTokens: number;
  };
  audit?: DecisionAuditResult;
  error?: string;
}

interface FrontierPanelProps {
  memories?: MemoryItemRecord[];
  onOpenArtifact?: (artifact: ArtifactItem) => void;
  onSendPromptToChat?: (prompt: string) => void;
}

const TOOL_PROFILES: Array<{
  id: FrontierToolProfile;
  label: string;
  shortDesc: string;
}> = [
  { id: 'fusion', label: 'Search + URL + Dev Tools', shortDesc: 'Google Search, URL Reader, GitHub, npm/PyPI & Security' },
  { id: 'python', label: 'Python Code Sandbox', shortDesc: 'Server-side Python execution + Clavion deterministic tools' },
  { id: 'maps', label: 'Maps & Places', shortDesc: 'Google Maps grounding & spatial routing' },
  { id: 'none', label: 'Pure Reasoning', shortDesc: 'Zero external tools — direct thinking chain' },
];

const THINKING_DEPTHS: Array<{ id: FrontierThinkingDepth; label: string }> = [
  { id: 'xhigh', label: 'XHIGH' },
  { id: 'high', label: 'HIGH' },
  { id: 'medium', label: 'MEDIUM' },
  { id: 'low', label: 'LOW' },
];

const FRONTIER_ENGINES: Array<{ id: ClavionEngineId; label: string }> = [
  { id: 'gemini-helium', label: 'Gemini Helium (Flash 4)' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite' },
  { id: 'auto', label: 'Auto (Healthy First)' },
];

const FRONTIER_STARTERS: Array<{
  title: string;
  profile: FrontierToolProfile;
  depth: FrontierThinkingDepth;
  prompt: string;
}> = [
  {
    title: 'Architecture & Security Stress-Test',
    profile: 'fusion',
    depth: 'xhigh',
    prompt:
      'Design a fault-tolerant webhook ingestion pipeline with idempotency keys, exponential backoff, HMAC signature verification, and SSRF protection. Show production TypeScript code and audit failure modes.',
  },
  {
    title: 'Live Package & Repo Verification',
    profile: 'fusion',
    depth: 'high',
    prompt:
      'Check the latest npm versions of @google/genai and react, compare key capabilities, and verify with citations.',
  },
  {
    title: 'Quantitative Python Simulation',
    profile: 'python',
    depth: 'high',
    prompt:
      'Using Python code execution, run a 10,000-trial Monte Carlo SaaS runway simulation ($120k starting cash, $18k initial MRR growing 7% MoM with σ=2.5%, $24k monthly burn) and report P10, P50, P90 ending cash at Month 12.',
  },
];

export function FrontierPanel({
  memories = [],
  onOpenArtifact,
  onSendPromptToChat,
}: FrontierPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [selectedModel, setSelectedModel] = useState<ClavionEngineId>('gemini-helium');
  const [toolProfile, setToolProfile] = useState<FrontierToolProfile>('fusion');
  const [thinkingDepth, setThinkingDepth] = useState<FrontierThinkingDepth>('xhigh');
  const [turns, setTurns] = useState<FrontierTurn[]>([]);
  const [activeInteractionId, setActiveInteractionId] = useState<string | undefined>(undefined);
  const [streaming, setStreaming] = useState(false);
  const [currentRound, setCurrentRound] = useState(1);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [auditingTurnId, setAuditingTurnId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleResetChain = () => {
    if (streaming) handleStop();
    setTurns([]);
    setActiveInteractionId(undefined);
    setPrompt('');
  };

  const handleRun = async (overridePrompt?: string) => {
    const cleanPrompt = (overridePrompt ?? prompt).trim();
    if (!cleanPrompt || streaming) return;

    const turnId = `ft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    if (!overridePrompt) setPrompt('');
    setStreaming(true);
    setCurrentRound(1);
    setExpandedThoughts((prev) => ({ ...prev, [turnId]: true }));

    setTurns((prev) => [
      ...prev,
      {
        id: turnId,
        prompt: cleanPrompt,
        interactionId: activeInteractionId,
        thoughtSummary: '',
        answer: '',
        toolLogs: [],
        codeExecs: [],
        citations: [],
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await authFetch('/api/frontier/interact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: cleanPrompt,
          preferredModel: selectedModel,
          previousInteractionId: activeInteractionId,
          toolProfile,
          thinkingDepth,
          memories: memories
            .filter((m) => m.active)
            .slice(0, 20)
            .map((m) => ({ content: m.content, category: m.category })),
        }),
      });

      if (!response.ok || !response.body) {
        const errPayload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errPayload.error || `Request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) return;

        let evt: FrontierStreamEvent;
        try {
          evt = JSON.parse(jsonStr) as FrontierStreamEvent;
        } catch {
          return;
        }

        if (evt.type === 'round' && evt.round) {
          setCurrentRound(evt.round);
        } else if (evt.type === 'interaction_id' && evt.interactionId) {
          setActiveInteractionId(evt.interactionId);
          setTurns((prev) =>
            prev.map((t) =>
              t.id === turnId
                ? {
                    ...t,
                    interactionId: evt.interactionId,
                    modelUsed: evt.modelUsed || t.modelUsed,
                  }
                : t,
            ),
          );
        } else if (evt.type === 'thought_delta' && evt.text) {
          setTurns((prev) =>
            prev.map((t) =>
              t.id === turnId ? { ...t, thoughtSummary: t.thoughtSummary + evt.text } : t,
            ),
          );
        } else if (evt.type === 'text_delta' && evt.text) {
          setTurns((prev) =>
            prev.map((t) => (t.id === turnId ? { ...t, answer: t.answer + evt.text } : t)),
          );
        } else if (evt.type === 'tool_call' && evt.name) {
          const summary =
            evt.summary ||
            (evt.args ? JSON.stringify(evt.args).slice(0, 120) : 'Executing tool');
          setTurns((prev) =>
            prev.map((t) =>
              t.id === turnId
                ? { ...t, toolLogs: [...t.toolLogs, { name: evt.name!, summary }] }
                : t,
            ),
          );
        } else if (evt.type === 'tool_result' && evt.name) {
          setTurns((prev) =>
            prev.map((t) => {
              if (t.id !== turnId) return t;
              const logs = [...t.toolLogs];
              const idx = logs.findLastIndex((l) => l.name === evt.name);
              if (idx >= 0 && evt.summary) {
                logs[idx] = { ...logs[idx], summary: evt.summary };
              }
              return { ...t, toolLogs: logs };
            }),
          );
        } else if (evt.type === 'code_exec_call' && evt.code) {
          setTurns((prev) =>
            prev.map((t) => {
              if (t.id !== turnId) return t;
              const execs = [...t.codeExecs];
              if (execs.length > 0 && !execs[execs.length - 1].output) {
                execs[execs.length - 1] = {
                  ...execs[execs.length - 1],
                  language: evt.language || 'PYTHON',
                  code: evt.code!,
                };
              } else {
                execs.push({
                  language: evt.language || 'PYTHON',
                  code: evt.code!,
                });
              }
              return { ...t, codeExecs: execs };
            }),
          );
        } else if (evt.type === 'code_exec_result' && evt.text) {
          setTurns((prev) =>
            prev.map((t) => {
              if (t.id !== turnId) return t;
              const execs = [...t.codeExecs];
              if (execs.length > 0) {
                execs[execs.length - 1] = {
                  ...execs[execs.length - 1],
                  outcome: evt.outcome,
                  output: evt.text,
                };
              } else {
                execs.push({
                  language: 'PYTHON',
                  code: '',
                  outcome: evt.outcome,
                  output: evt.text,
                });
              }
              return { ...t, codeExecs: execs };
            }),
          );
        } else if (evt.type === 'citations' && evt.citations) {
          setTurns((prev) =>
            prev.map((t) => (t.id === turnId ? { ...t, citations: evt.citations! } : t)),
          );
        } else if (evt.type === 'usage' && evt.usage) {
          setTurns((prev) =>
            prev.map((t) => (t.id === turnId ? { ...t, usage: evt.usage } : t)),
          );
        } else if (evt.type === 'done') {
          if (evt.interactionId) setActiveInteractionId(evt.interactionId);
          setTurns((prev) =>
            prev.map((t) =>
              t.id === turnId
                ? {
                    ...t,
                    interactionId: evt.interactionId || t.interactionId,
                    modelUsed: evt.modelUsed || t.modelUsed,
                    citations: evt.citations?.length ? evt.citations : t.citations,
                    usage: evt.usage || t.usage,
                  }
                : t,
            ),
          );
        } else if (evt.type === 'error' && evt.error) {
          setTurns((prev) =>
            prev.map((t) => (t.id === turnId ? { ...t, error: evt.error } : t)),
          );
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          processLine(rawLine);
        }
      }
      const trailing = decoder.decode();
      if (trailing) buffer += trailing;
      if (buffer.trim()) {
        for (const rawLine of buffer.split('\n')) {
          processLine(rawLine);
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Frontier Chain request failed.';
        setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, error: msg } : t)));
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleVerifyTurn = async (turn: FrontierTurn) => {
    if (!turn.answer || auditingTurnId) return;
    setAuditingTurnId(turn.id);
    try {
      const res = await authFetch('/api/decisions/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'response_audit', input: turn.answer }),
      });
      const data = (await res.json().catch(() => ({}))) as { audit?: DecisionAuditResult };
      if (res.ok && data.audit) {
        setTurns((prev) =>
          prev.map((t) => (t.id === turn.id ? { ...t, audit: data.audit } : t)),
        );
      }
    } finally {
      setAuditingTurnId(null);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadMarkdown = (turn: FrontierTurn) => {
    const md = [
      `# Clavion Frontier Report`,
      `Model: ${turn.modelUsed || 'gemini-helium'} · Thinking: ${thinkingDepth.toUpperCase()}`,
      '',
      `## Prompt`,
      turn.prompt,
      '',
      turn.thoughtSummary ? `## Thinking Summary\n${turn.thoughtSummary}\n` : '',
      `## Response`,
      turn.answer,
      turn.citations.length > 0
        ? `\n## Citations\n${turn.citations.map((c, i) => `${i + 1}. [${c.title}](${c.url})`).join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clavion-frontier-${turn.id}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      {/* Header & Stateful Chain Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[var(--clavion-border)]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
            <h3 className="text-base font-semibold tracking-tight text-[var(--clavion-ink)]">
              Smart Assistant
            </h3>
          </div>
          <p className="text-xs text-[var(--clavion-ink-muted)] tabular-nums">
            Free to use · Remembers context · Live web search &amp; step-by-step checks
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span className="text-[var(--clavion-ink-muted)]">
            {activeInteractionId
              ? `Active chat · Turn ${turns.length}`
              : 'New conversation'}
          </span>
          {turns.length > 0 && (
            <button
              type="button"
              onClick={handleResetChain}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] hover:bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset chain</span>
            </button>
          )}
        </div>
      </div>

      {/* Controls: Tool Profile + Thinking Depth */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-8 space-y-1.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--clavion-ink-subtle)]">
            Execution Tool Profile
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {TOOL_PROFILES.map((tp) => {
              const active = toolProfile === tp.id;
              return (
                <button
                  key={tp.id}
                  type="button"
                  onClick={() => setToolProfile(tp.id)}
                  title={tp.shortDesc}
                  className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-ink)]'
                      : 'border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[var(--clavion-ink-muted)] hover:border-[var(--clavion-border-strong)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  <div className="text-xs font-medium truncate">{tp.label}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--clavion-ink-subtle)]">
              Thinking Budget
            </span>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value as ClavionEngineId)}
              aria-label="Frontier Model"
              className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] cursor-pointer"
            >
              {FRONTIER_ENGINES.map((eng) => (
                <option key={eng.id} value={eng.id}>
                  {eng.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)]">
            {THINKING_DEPTHS.map((d) => {
              const active = thinkingDepth === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setThinkingDepth(d.id)}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold tracking-wide transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)]'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Starter Launchers (shown before first turn) */}
      {turns.length === 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {FRONTIER_STARTERS.map((starter) => (
            <button
              key={starter.title}
              type="button"
              onClick={() => {
                setToolProfile(starter.profile);
                setThinkingDepth(starter.depth);
                setPrompt(starter.prompt);
              }}
              className="group p-4 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] hover:border-[var(--clavion-accent)] text-left transition-colors cursor-pointer flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--clavion-ink)]">
                  {starter.title}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-accent-ink)] shrink-0" />
              </div>
              <p className="text-[11.5px] leading-relaxed text-[var(--clavion-ink-muted)] line-clamp-3">
                {starter.prompt}
              </p>
            </button>
          ))}
        </div>
      )}

      {/* Stateful Multi-Turn Output History */}
      {turns.length > 0 && (
        <div className="space-y-5">
          {turns.map((turn, idx) => {
            const thoughtOpen = expandedThoughts[turn.id] ?? false;
            return (
              <div
                key={turn.id}
                className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] overflow-hidden"
              >
                {/* Turn Header */}
                <div className="px-4 py-3 border-b border-[var(--clavion-border)] bg-[var(--clavion-surface)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-[var(--clavion-ink)] tabular-nums">
                      Turn {idx + 1}
                    </span>
                    <span aria-hidden="true" className="text-[var(--clavion-ink-subtle)]">
                      ·
                    </span>
                    <span className="truncate font-medium text-[var(--clavion-ink-muted)] max-w-[420px]">
                      {turn.prompt}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums font-mono-code">
                    {turn.modelUsed && <span>{turn.modelUsed}</span>}
                    {turn.usage && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {turn.usage.inputTokens} in · {turn.usage.thoughtTokens} think ·{' '}
                          {turn.usage.outputTokens} out
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="p-4 space-y-4">
                  {/* Live Gemini 4 Thought Summary */}
                  {turn.thoughtSummary && (
                    <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedThoughts((prev) => ({
                            ...prev,
                            [turn.id]: !thoughtOpen,
                          }))
                        }
                        className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Brain className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                          <span>Live Reasoning Trace</span>
                        </span>
                        {thoughtOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {thoughtOpen && (
                        <div className="px-3.5 pb-3 pt-2 border-t border-[var(--clavion-border)] text-xs leading-relaxed text-[var(--clavion-ink-muted)] max-h-60 overflow-y-auto whitespace-pre-wrap">
                          {turn.thoughtSummary}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tool Calls */}
                  {turn.toolLogs.length > 0 && (
                    <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5 space-y-1.5">
                      {turn.toolLogs.map((log, lIdx) => (
                        <div
                          key={`${log.name}_${lIdx}`}
                          className="flex items-center gap-2 text-xs text-[var(--clavion-ink-muted)]"
                        >
                          {log.name === 'google_search' || log.name === 'url_context' ? (
                            <Globe className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                          ) : log.name === 'google_maps' ? (
                            <MapPin className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                          ) : (
                            <Wrench className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                          )}
                          <span className="font-mono-code text-[var(--clavion-ink)] shrink-0">
                            {log.name}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{log.summary}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Code Execution Blocks */}
                  {turn.codeExecs.map((exec, cIdx) => (
                    <div
                      key={cIdx}
                      className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden"
                    >
                      <div className="px-3.5 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)] flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--clavion-ink)]">
                          <Terminal className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                          <span>{exec.language} Sandbox</span>
                        </span>
                        <div className="flex items-center gap-3">
                          {exec.outcome && (
                            <span
                              className={`text-[11px] font-mono-code ${
                                exec.outcome.includes('OK')
                                  ? 'text-[var(--clavion-success)]'
                                  : 'text-[var(--clavion-error-accent)]'
                              }`}
                            >
                              {exec.outcome.replace('OUTCOME_', '')}
                            </span>
                          )}
                          {onOpenArtifact && exec.code && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenArtifact({
                                  id: `frontier_code_${turn.id}_${cIdx}`,
                                  title: `Frontier ${exec.language} Script`,
                                  kind: 'code',
                                  content: exec.code,
                                  language: exec.language.toLowerCase(),
                                })
                              }
                              className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                            >
                              <PanelRightOpen className="w-3 h-3" />
                              <span>Canvas</span>
                            </button>
                          )}
                        </div>
                      </div>
                      {exec.code && (
                        <pre className="p-3.5 text-xs font-mono-code text-[var(--clavion-ink)] overflow-x-auto leading-relaxed">
                          {exec.code}
                        </pre>
                      )}
                      {exec.output && (
                        <div className="px-3.5 py-2.5 border-t border-[var(--clavion-border)] bg-[var(--clavion-bg)]">
                          <div className="text-[10.5px] uppercase tracking-wider text-[var(--clavion-ink-subtle)] mb-1">
                            Stdout / Result
                          </div>
                          <pre className="text-xs font-mono-code text-[var(--clavion-ink-muted)] whitespace-pre-wrap break-words">
                            {exec.output}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Error Banner */}
                  {turn.error && (
                    <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] px-3.5 py-2.5 text-xs text-[var(--clavion-error-ink)]">
                      {turn.error}
                    </div>
                  )}

                  {/* Synthesized Answer */}
                  {turn.answer ? (
                    <div className="text-[15px] leading-relaxed text-[var(--clavion-ink)]">
                      <Suspense
                        fallback={
                          <MarkdownRenderer
                            content={turn.answer}
                            onOpenArtifact={onOpenArtifact}
                          />
                        }
                      >
                        <LazyMarkdownRenderer
                          content={turn.answer}
                          onOpenArtifact={onOpenArtifact}
                        />
                      </Suspense>
                    </div>
                  ) : (
                    !turn.error &&
                    streaming &&
                    idx === turns.length - 1 && (
                      <div className="text-xs text-[var(--clavion-ink-muted)] tabular-nums py-2">
                        Running Gemini Interactions round {currentRound}{turn.modelUsed ? ` (${turn.modelUsed})` : ''}…
                      </div>
                    )
                  )}

                  {/* Verified Citations */}
                  {turn.citations.length > 0 && (
                    <div className="pt-3 border-t border-[var(--clavion-border)] space-y-2">
                      <div className="text-[11px] font-medium text-[var(--clavion-ink-muted)] tabular-nums">
                        Verified Citations ({turn.citations.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {turn.citations.map((cit, cIdx) => (
                          <a
                            key={`${cit.url}_${cIdx}`}
                            href={cit.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs transition-colors"
                          >
                            <span className="truncate font-medium text-[var(--clavion-ink)]">
                              {cIdx + 1}. {cit.title}
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[var(--clavion-ink-subtle)]" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Calibrated Decision Audit */}
                  {turn.audit && (
                    <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs space-y-1.5">
                      <div className="flex items-center justify-between font-medium text-[var(--clavion-ink)]">
                        <span>gemini-decision-2 Verification</span>
                        <span className="tabular-nums text-[var(--clavion-accent-ink)]">
                          Groundedness {(turn.audit.groundedness.probability * 100).toFixed(0)}%
                        </span>
                      </div>
                      <div className="text-[11.5px] text-[var(--clavion-ink-muted)] tabular-nums">
                        Factuality {(turn.audit.factuality.normalized * 100).toFixed(0)}% ({turn.audit.factuality.label}) · Completeness{' '}
                        {(turn.audit.completeness.normalized * 100).toFixed(0)}% ({turn.audit.completeness.label})
                      </div>
                    </div>
                  )}

                  {/* Turn Action Bar */}
                  {turn.answer && (!streaming || idx < turns.length - 1) && (
                    <div className="pt-2.5 border-t border-[var(--clavion-border)]/60 flex flex-wrap items-center gap-1.5 text-xs text-[var(--clavion-ink-subtle)]">
                      <button
                        type="button"
                        onClick={() => void handleCopy(turn.id, turn.answer)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] cursor-pointer transition-colors"
                      >
                        {copiedId === turn.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[var(--clavion-success)]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadMarkdown(turn)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] cursor-pointer transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export .md</span>
                      </button>

                      <button
                        type="button"
                        disabled={auditingTurnId === turn.id}
                        onClick={() => void handleVerifyTurn(turn)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {auditingTurnId === turn.id ? 'Verifying…' : 'Verify (decision-2)'}
                        </span>
                      </button>

                      {onOpenArtifact && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenArtifact({
                              id: `frontier_doc_${turn.id}`,
                              title: `Frontier Turn ${idx + 1}`,
                              kind: 'markdown',
                              content: turn.answer,
                              language: 'markdown',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] cursor-pointer transition-colors"
                        >
                          <PanelRightOpen className="w-3.5 h-3.5" />
                          <span>Canvas</span>
                        </button>
                      )}

                      {onSendPromptToChat && (
                        <button
                          type="button"
                          onClick={() =>
                            onSendPromptToChat(
                              `Continue refining this Frontier analysis:\n\n${turn.answer.slice(0, 4000)}`,
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] cursor-pointer transition-colors"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>Continue in Chat</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Stateful Chain Prompt Input */}
      <div className="rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] p-3 space-y-2.5">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleRun();
            }
          }}
          rows={3}
          placeholder={
            activeInteractionId
              ? 'Ask a follow-up in this stateful chain (server remembers full reasoning & tool state)…'
              : 'Enter a deep engineering, research, math, or strategy challenge for Clavion Frontier…'
          }
          className="w-full resize-none bg-transparent text-sm text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none leading-relaxed"
        />
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--clavion-border)]">
          <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
            {activeInteractionId ? 'Chaining via previous_interaction_id' : 'Ctrl/Cmd + Enter to run'}
          </span>
          {streaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--clavion-error-accent)] text-white text-xs font-semibold cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!prompt.trim()}
              onClick={() => void handleRun()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-45 text-[var(--clavion-accent-contrast)] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{activeInteractionId ? 'Continue Chain' : 'Run Frontier Chain'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
