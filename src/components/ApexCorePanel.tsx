import {
  Activity,
  ArrowUpRight,
  Brain,
  Check,
  Cpu,
  Database,
  Download,
  HeartPulse,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/adminApi';
import {
  clearLocalMetaRules,
  deleteLocalMetaRule,
  loadLocalMetaRules,
  probeEdgeCapabilities,
  rankMemoriesOnEdge,
  runEdgeLocalInference,
  upsertLocalMetaRule,
} from '../lib/edgeCompute';
import type {
  ApexMetaRule,
  ApexModelCircuitState,
  ApexPredictionResult,
  ApexSafetyAuditReport,
  ApexSyntheticSample,
  ApexVectorSearchHit,
  EdgeHardwareCapabilities,
  MemoryItemRecord,
  YouTubeAssistantContext,
} from '../types/clavion';

type PillarSectionId =
  | 'nextgen'
  | 'synthetic_edge'
  | 'omnimodal'
  | 'vector_memory'
  | 'predictive'
  | 'safety'
  | 'self_heal'
  | 'meta_learn';

interface ApexCorePanelProps {
  memories: MemoryItemRecord[];
  recentTurns: Array<{ role: 'user' | 'assistant'; content: string }>;
  activeYoutubeContext?: YouTubeAssistantContext;
  onSendPromptToChat?: (prompt: string) => void;
  onMetaRulesChange?: (rules: ApexMetaRule[]) => void;
  onError?: (err: string) => void;
}

export function ApexCorePanel({
  memories,
  recentTurns,
  activeYoutubeContext,
  onSendPromptToChat,
  onMetaRulesChange,
  onError,
}: ApexCorePanelProps) {
  const [section, setSection] = useState<PillarSectionId>('nextgen');

  // Pillar 1: Next-Gen Parallel Speculative Solver
  const [dagProblem, setDagProblem] = useState('');
  const [dagLoading, setDagLoading] = useState(false);
  const [dagResult, setDagResult] = useState<{
    solutionMarkdown: string;
    branches: Array<{ lane: string; insight: string }>;
    latencyMs: number;
    speedupNote: string;
    modelUsed: string;
  } | null>(null);

  // Pillar 2 & 3: Synthetic Data + Edge Compute + Omni-Modal Hardware
  const [edgeCaps, setEdgeCaps] = useState<EdgeHardwareCapabilities>(() => probeEdgeCapabilities());
  const [edgePrompt, setEdgePrompt] = useState('');
  const [edgeOutput, setEdgeOutput] = useState<{
    replyMarkdown: string;
    latencyMs: number;
    matchedMemories: ApexVectorSearchHit[];
    deviceTier: string;
  } | null>(null);
  const [synDomain, setSynDomain] = useState('Bengali YouTube High-Retention Shorts Hook & Script Pairs');
  const [synDifficulty, setSynDifficulty] = useState<'standard' | 'hard' | 'adversarial'>('hard');
  const [synCount, setSynCount] = useState(5);
  const [synLoading, setSynLoading] = useState(false);
  const [synSamples, setSynSamples] = useState<ApexSyntheticSample[]>([]);

  // Pillar 4: Vector Memory Search
  const [memQuery, setMemQuery] = useState('');
  const [memLoading, setMemLoading] = useState(false);
  const [memHits, setMemHits] = useState<ApexVectorSearchHit[]>([]);

  // Pillar 5: Predictive Synthesis
  const [predLoading, setPredLoading] = useState(false);
  const [predResult, setPredResult] = useState<ApexPredictionResult | null>(null);

  // Pillar 6: Autonomous Safety & Ethics Filter
  const [safetyInput, setSafetyInput] = useState('');
  const [safetyLoading, setSafetyLoading] = useState(false);
  const [safetyReport, setSafetyReport] = useState<ApexSafetyAuditReport | null>(null);

  // Pillar 7: Self-Healing Circuit Breaker
  const [healthLoading, setHealthLoading] = useState(false);
  const [healing, setHealing] = useState(false);
  const [circuits, setCircuits] = useState<ApexModelCircuitState[]>([]);
  const [overallStatus, setOverallStatus] = useState<'optimal' | 'self_healing' | 'degraded'>('optimal');

  // Pillar 8: Recursive Meta-Learning
  const [metaRules, setMetaRules] = useState<ApexMetaRule[]>(() => loadLocalMetaRules());
  const [metaFeedback, setMetaFeedback] = useState('');
  const [metaLoading, setMetaLoading] = useState(false);

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const res = await authFetch('/api/apex/health');
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          circuits?: ApexModelCircuitState[];
          overallStatus?: 'optimal' | 'self_healing' | 'degraded';
        };
        setCircuits(data.circuits || []);
        setOverallStatus(data.overallStatus || 'optimal');
      }
    } catch {
      // Ignore transient network check
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    setEdgeCaps(probeEdgeCapabilities());
    void refreshHealth();
  }, [refreshHealth]);

  const syncMetaRules = (next: ApexMetaRule[]) => {
    setMetaRules(next);
    onMetaRulesChange?.(next);
  };

  const handleRunDag = async () => {
    if (dagProblem.trim().length < 6 || dagLoading) return;
    setDagLoading(true);
    try {
      const res = await authFetch('/api/apex/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problem: dagProblem.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Next-Gen DAG solver failed.');
      setDagResult(data);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Next-Gen solver error.');
    } finally {
      setDagLoading(false);
    }
  };

  const handleRunSynthetic = async () => {
    if (synDomain.trim().length < 3 || synLoading) return;
    setSynLoading(true);
    try {
      const res = await authFetch('/api/apex/synthetic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: synDomain.trim(),
          count: synCount,
          difficulty: synDifficulty,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Synthetic dataset synthesis failed.');
      setSynSamples(data.samples || []);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Synthetic generation failed.');
    } finally {
      setSynLoading(false);
    }
  };

  const exportSyntheticJsonl = () => {
    if (synSamples.length === 0) return;
    const jsonl = synSamples.map((s) => JSON.stringify(s)).join('\n');
    const blob = new Blob([jsonl], { type: 'application/jsonl;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clavion-synthetic-dataset.jsonl';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleEdgeCompute = () => {
    if (!edgePrompt.trim()) return;
    const out = runEdgeLocalInference(
      edgePrompt,
      memories.map((m) => ({ content: m.content, category: m.category })),
    );
    setEdgeOutput(out);
  };

  const handleVectorMemorySearch = async () => {
    if (!memQuery.trim() || memLoading) return;
    setMemLoading(true);
    try {
      if (!navigator.onLine) {
        setMemHits(rankMemoriesOnEdge(memQuery, memories, 10));
        return;
      }
      const res = await authFetch('/api/apex/memory-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: memQuery.trim(),
          memories: memories.map((m) => ({ content: m.content, category: m.category })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Vector search failed.');
      setMemHits(data.hits || []);
    } catch (err) {
      setMemHits(rankMemoriesOnEdge(memQuery, memories, 10));
      if (err instanceof Error) onError?.(err.message);
    } finally {
      setMemLoading(false);
    }
  };

  const handlePredictNext = async () => {
    if (predLoading) return;
    setPredLoading(true);
    try {
      const res = await authFetch('/api/apex/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recentTurns, activeYoutubeContext }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Predictive synthesis failed.');
      setPredResult(data);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Predictive synthesis failed.');
    } finally {
      setPredLoading(false);
    }
  };

  const handleSafetyAudit = async () => {
    if (!safetyInput.trim() || safetyLoading) return;
    setSafetyLoading(true);
    try {
      const res = await authFetch('/api/apex/safety-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: safetyInput.trim(), deepCheck: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Safety audit failed.');
      setSafetyReport(data);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Safety audit failed.');
    } finally {
      setSafetyLoading(false);
    }
  };

  const handleHealCircuits = async () => {
    setHealing(true);
    try {
      const res = await authFetch('/api/apex/heal', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to reset circuits.');
      if (data.snapshot) {
        setCircuits(data.snapshot.circuits || []);
        setOverallStatus(data.snapshot.overallStatus || 'optimal');
      }
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Failed to reset model circuits.');
    } finally {
      setHealing(false);
    }
  };

  const handleLearnRule = async () => {
    if (!metaFeedback.trim() || metaLoading) return;
    setMetaLoading(true);
    try {
      const res = await authFetch('/api/apex/meta-learn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: recentTurns[recentTurns.length - 2]?.content || 'General response rule',
          previousAnswer: recentTurns[recentTurns.length - 1]?.content,
          feedbackNote: metaFeedback.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        lesson?: string;
        category?: ApexMetaRule['category'];
        confidence?: number;
        error?: string;
      };
      if (!res.ok || !data.lesson) {
        throw new Error(data.error || 'Meta-learning extraction failed.');
      }
      const next = upsertLocalMetaRule({
        lesson: data.lesson,
        category: data.category || 'reasoning',
        confidence: data.confidence || 0.85,
      });
      syncMetaRules(next);
      setMetaFeedback('');
    } catch {
      const next = upsertLocalMetaRule({
        lesson: metaFeedback.trim(),
        category: 'personalization',
        confidence: 0.8,
      });
      syncMetaRules(next);
      setMetaFeedback('');
    } finally {
      setMetaLoading(false);
    }
  };

  const PILLAR_TABS: Array<{ id: PillarSectionId; label: string; badge: string }> = [
    { id: 'nextgen', label: '1. Next-Gen DAG', badge: 'Parallel' },
    { id: 'synthetic_edge', label: '2. Synthetic & Local', badge: edgeCaps.webGpuAvailable ? 'WebGPU API' : 'Local SIMD' },
    { id: 'omnimodal', label: '3. Multimodal Context', badge: '50-File + Sensors' },
    { id: 'vector_memory', label: '4. Vector Memory', badge: `${memories.length}` },
    { id: 'predictive', label: '5. Predictive', badge: 'Anticipate' },
    { id: 'safety', label: '6. Ethics & Safety', badge: 'Decisions API' },
    { id: 'self_heal', label: '7. Self-Healing', badge: overallStatus === 'optimal' ? 'Healthy' : 'Recovering' },
    { id: 'meta_learn', label: '8. Meta-Learning', badge: `${metaRules.length} Rules` },
  ];

  return (
    <div className="space-y-4" data-testid="apex-core-panel">
      {/* 8-Pillar Selector Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {PILLAR_TABS.map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`flex flex-col items-start px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-ink)]'
                  : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:border-[var(--clavion-border-strong)]'
              }`}
            >
              <span className="text-[11.5px] font-semibold truncate w-full">{item.label}</span>
              <span className="text-[10px] text-[var(--clavion-ink-subtle)] truncate w-full">
                {item.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* 1. Next-Gen Parallel Speculative DAG Solver */}
      {section === 'nextgen' && (
        <div className="space-y-3 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
              <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
                Parallel Speculative DAG Reasoning Engine
              </h3>
            </div>
            <span className="text-[10.5px] text-[var(--clavion-ink-subtle)]">
              2 Concurrent Hypothesis Branches + Merge
            </span>
          </div>

          <textarea
            value={dagProblem}
            onChange={(e) => setDagProblem(e.target.value)}
            rows={3}
            placeholder="Describe any complex architecture, strategy, coding, or growth bottleneck to solve concurrently across multiple speculative branches…"
            className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
          />

          <div className="flex justify-end">
            <button
              type="button"
              disabled={dagProblem.trim().length < 6 || dagLoading}
              onClick={() => void handleRunDag()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
            >
              {dagLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              <span>{dagLoading ? 'Running Parallel DAG…' : 'Execute Parallel DAG Solve'}</span>
            </button>
          </div>

          {dagResult && (
            <div className="space-y-3 pt-2 border-t border-[var(--clavion-border)]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--clavion-accent-ink)]">
                <span>{dagResult.speedupNote}</span>
                <span>Model: {dagResult.modelUsed}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {dagResult.branches.map((b) => (
                  <div
                    key={b.lane}
                    className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-2.5 text-[11px]"
                  >
                    <div className="font-semibold text-[var(--clavion-ink)] mb-1">{b.lane}</div>
                    <div className="text-[var(--clavion-ink-muted)] whitespace-pre-wrap">{b.insight}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 text-xs text-[var(--clavion-ink)] whitespace-pre-wrap leading-relaxed">
                {dagResult.solutionMarkdown}
              </div>
              {onSendPromptToChat && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      onSendPromptToChat(
                        `Continue working from this Next-Gen Parallel DAG solution:\n\n${dagResult.solutionMarkdown.slice(0, 1500)}`,
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                  >
                    <span>Send into Main Chat</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. Synthetic Data Simulator & On-Device Edge Compute */}
      {section === 'synthetic_edge' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
                <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
                  Synthetic Fine-Tuning &amp; Evaluation Data Simulator
                </h3>
              </div>
              {synSamples.length > 0 && (
                <button
                  type="button"
                  onClick={exportSyntheticJsonl}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Export .JSONL</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={synDomain}
                onChange={(e) => setSynDomain(e.target.value)}
                placeholder="Domain (e.g. Bangla Customer Support, Python Code Audit)"
                className="sm:col-span-6 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <select
                value={synDifficulty}
                onChange={(e) => setSynDifficulty(e.target.value as 'standard' | 'hard' | 'adversarial')}
                aria-label="Synthetic sample difficulty"
                className="sm:col-span-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-2 text-xs text-[var(--clavion-ink)]"
              >
                <option value="standard">Standard</option>
                <option value="hard">Hard Edge-Case</option>
                <option value="adversarial">Adversarial</option>
              </select>
              <select
                value={synCount}
                onChange={(e) => setSynCount(Number(e.target.value))}
                aria-label="Number of synthetic samples"
                className="sm:col-span-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-2.5 py-2 text-xs text-[var(--clavion-ink)]"
              >
                <option value={3}>3 Samples</option>
                <option value={5}>5 Samples</option>
                <option value={8}>8 Samples</option>
              </select>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={synLoading}
                onClick={() => void handleRunSynthetic()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
              >
                {synLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{synLoading ? 'Synthesizing Dataset…' : 'Generate Synthetic Dataset'}</span>
              </button>
            </div>

            {synSamples.length > 0 && (
              <div className="space-y-2 max-h-60 overflow-y-auto pt-2 border-t border-[var(--clavion-border)]">
                {synSamples.map((sample) => (
                  <div
                    key={sample.id}
                    className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-2.5 text-[11px] space-y-1"
                  >
                    <div className="font-semibold text-[var(--clavion-ink)]">{sample.instruction}</div>
                    {sample.input && (
                      <div className="text-[var(--clavion-ink-muted)]">Input: {sample.input}</div>
                    )}
                    <div className="text-[var(--clavion-ink-subtle)] line-clamp-3">
                      Output: {sample.expectedOutput}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* On-Device Vector Recall & Local Diagnostics */}
          <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
                  On-Device Vector Recall &amp; Local Evaluator ({edgeCaps.webGpuAvailable ? 'WebGPU Probe OK' : 'Local CPU'})
                </h3>
              </div>
              <span className="text-[10.5px] text-[var(--clavion-ink-subtle)]">
                {edgeCaps.hardwareConcurrency} Threads {edgeCaps.deviceMemoryGb ? `· ${edgeCaps.deviceMemoryGb}GB RAM` : ''}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={edgePrompt}
                onChange={(e) => setEdgePrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleEdgeCompute();
                }}
                placeholder="Test local math (e.g. 24*60/5), token metrics, or 128-dim memory recall…"
                className="flex-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <button
                type="button"
                onClick={handleEdgeCompute}
                className="px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
              >
                Run Local
              </button>
            </div>
            {edgeOutput && (
              <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 text-[11.5px] space-y-1">
                <div className="text-emerald-600 dark:text-emerald-400 font-medium">
                  Completed on-device in {edgeOutput.latencyMs}ms ({edgeOutput.deviceTier})
                </div>
                <div className="text-[var(--clavion-ink-muted)] whitespace-pre-wrap">
                  {edgeOutput.replyMarkdown}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Native Multimodal Unified Processing */}
      {section === 'omnimodal' && (
        <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
            <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
              Native Multimodal Stream Context (Active in Main Chat)
            </h3>
          </div>
          <p className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
            Every Clavion turn supports up to 50 mixed Images, Video, MP3/WAV Audio, PDFs, Office files, and live Browser Timezone/Locale context in one unified Gemini request.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-2.5">
              <div className="text-[var(--clavion-ink-subtle)]">WebGPU API Probe</div>
              <div className="font-semibold text-[var(--clavion-ink)]">
                {edgeCaps.webGpuAvailable ? 'Detected' : 'WASM CPU Active'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-2.5">
              <div className="text-[var(--clavion-ink-subtle)]">Multimodal Batch Cap</div>
              <div className="font-semibold text-[var(--clavion-ink)]">50 Files · 250 MB</div>
            </div>
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-2.5">
              <div className="text-[var(--clavion-ink-subtle)]">Timezone &amp; Locale Stream</div>
              <div className="font-semibold text-[var(--clavion-ink)] truncate">
                {edgeCaps.timezone} · {edgeCaps.locale}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Dynamic Vector Memory Network */}
      {section === 'vector_memory' && (
        <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
              <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
                Dynamic Lifelong Vector Memory Network (gemini-embedding-2 + Hybrid Cosine)
              </h3>
            </div>
            <span className="text-[11px] text-[var(--clavion-ink-subtle)]">
              {memories.length} Saved Nodes
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={memQuery}
              onChange={(e) => setMemQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleVectorMemorySearch();
              }}
              placeholder="Semantic search across all saved lifelong memories (works in English & বাংলা)…"
              className="flex-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
            <button
              type="button"
              disabled={memLoading}
              onClick={() => void handleVectorMemorySearch()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
            >
              {memLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Vector Recall</span>
            </button>
          </div>
          {memHits.length > 0 ? (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {memHits.map((hit, i) => (
                <div
                  key={`${hit.content}_${i}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold uppercase text-[var(--clavion-accent-ink)] mr-2">
                      [{hit.category}]
                    </span>
                    <span className="text-[var(--clavion-ink)]">{hit.content}</span>
                  </div>
                  <span className="shrink-0 text-[11px] font-mono-code text-[var(--clavion-ink-subtle)]">
                    {(hit.similarity * 100).toFixed(1)}% · {hit.method}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-[var(--clavion-ink-subtle)]">
              Enter any concept or topic to test semantic cosine retrieval against your persistent memory graph.
            </p>
          )}
        </div>
      )}

      {/* 5. Predictive Synthesis */}
      {section === 'predictive' && (
        <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
              <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
                Predictive Synthesis (Anticipatory Next-Move Engine)
              </h3>
            </div>
            <button
              type="button"
              disabled={predLoading}
              onClick={() => void handlePredictNext()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
            >
              {predLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Anticipate My Next Need</span>
            </button>
          </div>
          {predResult ? (
            <div className="grid grid-cols-1 gap-2">
              {predResult.nextIntents.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSendPromptToChat?.(item.prompt)}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] hover:border-[var(--clavion-accent)] p-3 text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--clavion-ink)]">{item.title}</div>
                    <div className="text-[11px] text-[var(--clavion-ink-muted)] truncate">{item.prompt}</div>
                    <div className="text-[10.5px] text-[var(--clavion-ink-subtle)] mt-0.5">
                      {item.reason} · Confidence {(item.confidence * 100).toFixed(0)}%
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--clavion-ink-muted)]">
              Click "Anticipate My Next Need" to get helpful next-step ideas based on your current chat and YouTube project.
            </p>
          )}
        </div>
      )}

      {/* 6. Safety & Privacy Check */}
      {section === 'safety' && (
        <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
              Privacy &amp; Safety Check (Always on in chat)
            </h3>
          </div>
          <textarea
            value={safetyInput}
            onChange={(e) => setSafetyInput(e.target.value)}
            rows={3}
            placeholder="Paste any prompt, script, or reply to check for private info, unsafe phrasing, or prompt tricks…"
            className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!safetyInput.trim() || safetyLoading}
              onClick={() => void handleSafetyAudit()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
            >
              {safetyLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Run Autonomous Safety &amp; Policy Audit</span>
            </button>
          </div>
          {safetyReport && (
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between font-semibold">
                <span className={safetyReport.safe ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                  {safetyReport.safe ? 'SAFE · PASSED' : 'BLOCKED · CRITICAL POLICY RISK'} (Risk: {safetyReport.riskLevel})
                </span>
                <span className="text-[10.5px] text-[var(--clavion-ink-subtle)]">{safetyReport.evaluatedBy}</span>
              </div>
              <div className="text-[var(--clavion-ink-muted)]">{safetyReport.notes}</div>
              {safetyReport.piiDetected.length > 0 && (
                <div className="text-[11px] text-amber-600 dark:text-amber-400">
                  Redacted PII/Secrets: {safetyReport.piiDetected.join(', ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 7. Self-Healing Circuit Breaker */}
      {section === 'self_heal' && (
        <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
                Self-Healing Circuit Breaker &amp; Failover Matrix
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshHealth()}
                disabled={healthLoading}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] text-[11px] text-[var(--clavion-ink)] cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${healthLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => void handleHealCircuits()}
                disabled={healing}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[11px] font-medium cursor-pointer"
              >
                <Activity className="w-3 h-3" />
                <span>{healing ? 'Healing…' : 'Self-Heal & Reset All Circuits'}</span>
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {circuits.map((c) => (
              <div
                key={c.model}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-mono-code font-medium text-[var(--clavion-ink)] truncate">
                    {c.model}
                  </div>
                  <div className="text-[var(--clavion-ink-subtle)]">
                    OK {c.totalSuccesses} · Fail {c.totalFailures} · Healed {c.healCount}
                  </div>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-md font-semibold uppercase text-[10px] ${
                    c.status === 'closed'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : c.status === 'half_open'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8. Recursive Meta-Learning Playbook */}
      {section === 'meta_learn' && (
        <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
              <h3 className="text-xs font-semibold text-[var(--clavion-ink)]">
                Recursive Meta-Learning Playbook (Live Adaptive Rules)
              </h3>
            </div>
            {metaRules.length > 0 && (
              <button
                type="button"
                onClick={() => syncMetaRules(clearLocalMetaRules())}
                className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>
          <p className="text-[11.5px] text-[var(--clavion-ink-muted)]">
            Every correction or instruction below teaches Clavion a permanent heuristic that automatically shapes all future answers.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={metaFeedback}
              onChange={(e) => setMetaFeedback(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleLearnRule();
              }}
              placeholder="Teach Clavion from this session (e.g. 'Always answer Banglish queries with clean Bengali bullet summaries')…"
              className="flex-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
            <button
              type="button"
              disabled={!metaFeedback.trim() || metaLoading}
              onClick={() => void handleLearnRule()}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
            >
              {metaLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Learn Rule</span>
            </button>
          </div>
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {metaRules.length === 0 ? (
              <div className="text-xs text-[var(--clavion-ink-subtle)] py-3 text-center">
                No learned meta-rules yet. Clavion also learns automatically when you regenerate or refine responses.
              </div>
            ) : (
              metaRules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold uppercase text-[var(--clavion-accent-ink)] mr-2">
                      [{rule.category}]
                    </span>
                    <span className="text-[var(--clavion-ink)]">{rule.lesson}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => syncMetaRules(deleteLocalMetaRule(rule.id))}
                    className="p-1 text-[var(--clavion-ink-subtle)] hover:text-rose-500 cursor-pointer shrink-0"
                    aria-label="Delete meta-rule"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
