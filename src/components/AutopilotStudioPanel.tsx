import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  PanelRightOpen,
  Square,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { authFetch } from '../lib/adminApi';
import {
  upsertAutopilotSchedule,
  type AutopilotScheduleFrequency,
} from '../lib/autopilotScheduler';
import type {
  ArtifactItem,
  CitationItem,
  CouncilConflictItem,
  CouncilSeatOutput,
  CouncilStreamEvent,
  DecisionAuditResult,
  FactoryBundleResult,
  FactoryStreamEvent,
} from '../types/clavion';
import { MarkdownRenderer } from './MarkdownRenderer';

type AutopilotMode = 'council' | 'factory';

interface AutopilotStudioPanelProps {
  onOpenArtifact?: (artifact: ArtifactItem) => void;
  onSendPromptToChat?: (prompt: string) => void;
  onClose?: () => void;
  onError?: (msg: string | null) => void;
}

const COUNCIL_STARTERS = [
  {
    label: 'Startup & Tech Risk',
    prompt:
      'I want to launch an AI-powered Bangla micro-learning mobile app on a low monthly budget. Find the biggest technical, monetization, and retention failure risks and give a practical launch blueprint.',
  },
  {
    label: 'বাংলায় বিজনেস প্ল্যান',
    prompt:
      '২০২৬ সালে বাংলাদেশে ফ্রিল্যান্সিং বাদ দিয়ে নিজে একটা SaaS বা ডিজিটাল প্রোডাক্ট ব্যবসা শুরু করতে চাইলে কোন নিশ সবচেয়ে লাভজনক ও কম ঝুঁকিপূর্ণ হবে—যুক্তি ও রিস্কসহ বিশ্লেষণ করো।',
  },
  {
    label: 'Database Architecture',
    prompt:
      'Compare SQLite WAL mode on a single VPS vs managed PostgreSQL for a multi-tenant AI SaaS up to 50,000 active users. Expose hidden bottlenecks, backup traps, and cost math.',
  },
];

const FACTORY_STARTERS = [
  {
    label: 'বাংলা শর্টস বান্ডেল',
    language: 'Bengali (বাংলা)',
    aspectRatio: '9:16 (Shorts / Reels)',
    styleVibe: 'Cinematic & High Retention',
    goal: 'একটা মানুষের ব্রেইন কীভাবে প্রতিদিন ৫ মিনিটের ডোপামিন রিসেটে দ্বিগুণ ফোকাস ফিরে পায় — বৈজ্ঞানিক ও বাস্তব উদাহরণসহ দারুণ শর্ট ভিডিও বানিয়ে দাও।',
  },
  {
    label: 'Tech Explainer',
    language: 'English',
    aspectRatio: '16:9 (YouTube)',
    styleVibe: 'Crisp Documentary & Clean Motion',
    goal: 'Explain how modern multi-model AI orchestration catches hallucinations better than a single LLM, with a crisp narrative arc and real-world engineering analogy.',
  },
  {
    label: 'Launch Reel',
    language: 'Banglish',
    aspectRatio: '9:16 (Shorts / Reels)',
    styleVibe: 'Bold Kinetic & Fast Cuts',
    goal: 'Create a 45-second punchy launch reel for a smart study & creator assistant built for students and freelancers.',
  },
];

const VOICE_OPTIONS = [
  { id: 'Kore', label: 'Kore — Studio' },
  { id: 'Charon', label: 'Charon — Deep' },
  { id: 'Puck', label: 'Puck — Upbeat' },
  { id: 'Fenrir', label: 'Fenrir — Storyteller' },
  { id: 'Zephyr', label: 'Zephyr — Warm' },
];

const LANGUAGE_OPTIONS = ['English', 'Bengali (বাংলা)', 'Banglish', 'Hindi (हिन्दी)', 'Arabic'];
const ASPECT_OPTIONS = ['9:16 (Shorts / Reels)', '16:9 (YouTube)', '1:1 (Square Social)'];
const VIBE_OPTIONS = [
  'Cinematic & High Retention',
  'Crisp Documentary & Clean Motion',
  'Bold Kinetic & Fast Cuts',
  'Calm Storytelling',
];

function triggerTextDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createAudioBlobUrlFromBase64(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
}

function slugifyFileName(raw: string, fallback: string): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || fallback;
}

export function AutopilotStudioPanel({
  onOpenArtifact,
  onSendPromptToChat,
  onClose,
  onError,
}: AutopilotStudioPanelProps) {
  const [mode, setMode] = useState<AutopilotMode>('council');

  // --- 3-AI Adversarial Council State ---
  const [councilPrompt, setCouncilPrompt] = useState('');
  const [councilGrounding, setCouncilGrounding] = useState(true);
  const [councilSchedule, setCouncilSchedule] = useState<AutopilotScheduleFrequency>('once');
  const [councilRunning, setCouncilRunning] = useState(false);
  const [councilStage, setCouncilStage] = useState('');
  const [councilCitations, setCouncilCitations] = useState<CitationItem[]>([]);
  const [councilSeats, setCouncilSeats] = useState<CouncilSeatOutput[]>([]);
  const [activeSeatRole, setActiveSeatRole] = useState<'architect' | 'skeptic' | 'lateral'>('architect');
  const [councilVerdict, setCouncilVerdict] = useState('');
  const [councilConflicts, setCouncilConflicts] = useState<CouncilConflictItem[]>([]);
  const [councilAudit, setCouncilAudit] = useState<DecisionAuditResult | null>(null);
  const [councilCanvasHtml, setCouncilCanvasHtml] = useState('');
  const [councilModelUsed, setCouncilModelUsed] = useState('');
  const [councilCopied, setCouncilCopied] = useState(false);
  const councilAbortRef = useRef<AbortController | null>(null);

  // --- 1-Click Creation Factory State ---
  const [factoryGoal, setFactoryGoal] = useState('');
  const [factoryLanguage, setFactoryLanguage] = useState('Bengali (বাংলা)');
  const [factoryAspect, setFactoryAspect] = useState('9:16 (Shorts / Reels)');
  const [factoryVibe, setFactoryVibe] = useState('Cinematic & High Retention');
  const [factoryVoice, setFactoryVoice] = useState('Kore');
  const [factoryWithAudio, setFactoryWithAudio] = useState(true);
  const [factoryRunning, setFactoryRunning] = useState(false);
  const [factoryStage, setFactoryStage] = useState('');
  const [factoryPercent, setFactoryPercent] = useState(0);
  const [factoryCitations, setFactoryCitations] = useState<CitationItem[]>([]);
  const [factoryBundle, setFactoryBundle] = useState<FactoryBundleResult | null>(null);
  const [factoryAudioUrl, setFactoryAudioUrl] = useState<string | null>(null);
  const [factoryCopiedScript, setFactoryCopiedScript] = useState(false);
  const factoryAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      councilAbortRef.current?.abort();
      factoryAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (factoryAudioUrl) URL.revokeObjectURL(factoryAudioUrl);
    };
  }, [factoryAudioUrl]);

  const stopCouncil = () => {
    councilAbortRef.current?.abort();
    councilAbortRef.current = null;
    setCouncilRunning(false);
  };

  const runCouncil = async () => {
    const clean = councilPrompt.trim();
    if (clean.length < 4 || councilRunning) return;

    onError?.(null);
    if (councilSchedule !== 'once') {
      upsertAutopilotSchedule({
        prompt: clean,
        frequency: councilSchedule,
        enableWebGrounding: councilGrounding,
        ranJustNow: true,
      });
    }
    setCouncilRunning(true);
    setCouncilStage('Connecting 3 AI minds…');
    setCouncilCitations([]);
    setCouncilSeats([]);
    setCouncilVerdict('');
    setCouncilConflicts([]);
    setCouncilAudit(null);
    setCouncilCanvasHtml('');
    setCouncilModelUsed('');

    const controller = new AbortController();
    councilAbortRef.current = controller;

    try {
      const res = await authFetch('/api/autopilot/council/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: clean,
          enableWebGrounding: councilGrounding,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Multi-AI Council failed to start.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const handleLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) return;
        const raw = trimmed.slice(5).trim();
        if (!raw) return;
        let evt: CouncilStreamEvent;
        try {
          evt = JSON.parse(raw) as CouncilStreamEvent;
        } catch {
          return;
        }

        if (evt.type === 'stage' && evt.stage) {
          setCouncilStage(evt.stage);
        } else if (evt.type === 'citations' && evt.citations) {
          setCouncilCitations(evt.citations);
        } else if (evt.type === 'seat_ready' && evt.seat) {
          const readySeat = evt.seat;
          setCouncilSeats((prev) => {
            const next = prev.filter((s) => s.role !== readySeat.role);
            next.push(readySeat);
            return next;
          });
        } else if (evt.type === 'conflicts' && evt.conflicts) {
          setCouncilConflicts(evt.conflicts);
        } else if (evt.type === 'synthesis_delta' && evt.text) {
          setCouncilVerdict((prev) => prev + evt.text);
        } else if (evt.type === 'audit' && evt.audit) {
          setCouncilAudit(evt.audit);
        } else if (evt.type === 'done') {
          if (evt.canvasHtml) setCouncilCanvasHtml(evt.canvasHtml);
          if (evt.modelUsed) setCouncilModelUsed(evt.modelUsed);
          setCouncilStage('Consensus complete');
        } else if (evt.type === 'error') {
          throw new Error(evt.error || 'Council stream interrupted.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const l of lines) handleLine(l);
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const l of buffer.split('\n')) handleLine(l);
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        onError?.(err instanceof Error ? err.message : 'Multi-AI Council failed.');
      }
    } finally {
      councilAbortRef.current = null;
      setCouncilRunning(false);
    }
  };

  const stopFactory = () => {
    factoryAbortRef.current?.abort();
    factoryAbortRef.current = null;
    setFactoryRunning(false);
  };

  const runFactory = async () => {
    const clean = factoryGoal.trim();
    if (clean.length < 4 || factoryRunning) return;

    onError?.(null);
    setFactoryRunning(true);
    setFactoryStage('Starting creation pipeline…');
    setFactoryPercent(6);
    setFactoryCitations([]);
    setFactoryBundle(null);
    if (factoryAudioUrl) {
      URL.revokeObjectURL(factoryAudioUrl);
      setFactoryAudioUrl(null);
    }

    const controller = new AbortController();
    factoryAbortRef.current = controller;

    try {
      const res = await authFetch('/api/autopilot/factory/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          goal: clean,
          language: factoryLanguage,
          aspectRatio: factoryAspect,
          styleVibe: factoryVibe,
          voiceName: factoryVoice,
          generateVoiceover: factoryWithAudio,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'One-Click Factory failed to start.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const handleLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) return;
        const raw = trimmed.slice(5).trim();
        if (!raw) return;
        let evt: FactoryStreamEvent;
        try {
          evt = JSON.parse(raw) as FactoryStreamEvent;
        } catch {
          return;
        }

        if (evt.type === 'stage') {
          if (evt.stage) setFactoryStage(evt.stage);
          if (typeof evt.percent === 'number') setFactoryPercent(evt.percent);
        } else if (evt.type === 'citations' && evt.citations) {
          setFactoryCitations(evt.citations);
        } else if (evt.type === 'done' && evt.bundle) {
          setFactoryBundle(evt.bundle);
          setFactoryPercent(100);
          setFactoryStage('Bundle ready');
          if (!controller.signal.aborted && evt.bundle.audioBase64 && evt.bundle.audioMimeType) {
            setFactoryAudioUrl(
              createAudioBlobUrlFromBase64(evt.bundle.audioBase64, evt.bundle.audioMimeType),
            );
          }
        } else if (evt.type === 'error') {
          throw new Error(evt.error || 'Factory pipeline failed.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const l of lines) handleLine(l);
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const l of buffer.split('\n')) handleLine(l);
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        onError?.(err instanceof Error ? err.message : 'One-Click Factory failed.');
      }
    } finally {
      factoryAbortRef.current = null;
      setFactoryRunning(false);
    }
  };

  const downloadCouncilMarkdown = () => {
    const sections: string[] = [
      `# Multi-AI Council Report`,
      `**Prompt:** ${councilPrompt.trim()}`,
      councilModelUsed ? `**Synthesized via:** ${councilModelUsed}` : '',
      `\n## Final Verdict\n\n${councilVerdict}`,
    ];
    if (councilConflicts.length > 0) {
      sections.push(
        `\n## Agreement vs Friction\n\n` +
          councilConflicts
            .map(
              (c) =>
                `- **${c.topic}**\n  - Agreed: ${c.agreements}\n  - Risk / Clash: ${c.tensions}\n  - Resolution: ${c.resolution}`,
            )
            .join('\n'),
      );
    }
    if (councilSeats.length > 0) {
      sections.push(
        `\n## Independent AI Perspectives\n\n` +
          councilSeats.map((s) => `### ${s.title} (${s.modelUsed})\n\n${s.content}`).join('\n\n'),
      );
    }
    triggerTextDownload('clavion-council-report.md', sections.filter(Boolean).join('\n\n'), 'text/markdown;charset=utf-8');
  };

  const selectedSeat =
    councilSeats.find((s) => s.role === activeSeatRole) || councilSeats[0] || null;

  return (
    <div className="space-y-8" data-testid="autopilot-studio-panel">
      {/* Clean Underline Mode Tabs */}
      <div
        className="flex items-center gap-6 border-b border-[var(--clavion-border)]"
        role="tablist"
        aria-label="Choose multi-step workflow"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'council'}
          data-testid="autopilot-tab-council"
          onClick={() => setMode('council')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            mode === 'council'
              ? 'border-[var(--clavion-ink)] text-[var(--clavion-ink)]'
              : 'border-transparent text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)]'
          }`}
        >
          3-AI Council
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'factory'}
          data-testid="autopilot-tab-factory"
          onClick={() => setMode('factory')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            mode === 'factory'
              ? 'border-[var(--clavion-ink)] text-[var(--clavion-ink)]'
              : 'border-transparent text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)]'
          }`}
        >
          1-Click Media Factory
        </button>
      </div>

      {/* MODE 1: 3-AI ADVERSARIAL COUNCIL */}
      {mode === 'council' && (
        <div className="space-y-8">
          <div className="space-y-4">
            <textarea
              value={councilPrompt}
              onChange={(e) => setCouncilPrompt(e.target.value)}
              rows={4}
              data-testid="council-prompt-input"
              placeholder="Ask a tough decision, architecture, coding, or business question…"
              className="w-full rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-5 py-4 text-[14.5px] leading-relaxed text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-border-strong)] resize-y"
            />

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--clavion-ink-subtle)]">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[var(--clavion-ink-muted)]">
                  <input
                    type="checkbox"
                    checked={councilGrounding}
                    onChange={(e) => setCouncilGrounding(e.target.checked)}
                    className="accent-[var(--clavion-accent)] rounded"
                  />
                  <span>Live web search</span>
                </label>
                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>
                <select
                  value={councilSchedule}
                  onChange={(e) => setCouncilSchedule(e.target.value as AutopilotScheduleFrequency)}
                  aria-label="Run schedule"
                  className="bg-transparent text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] focus:outline-none cursor-pointer"
                >
                  <option value="once">Run once</option>
                  <option value="hourly">Hourly</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>
                {COUNCIL_STARTERS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setCouncilPrompt(s.prompt)}
                    className="hover:text-[var(--clavion-ink)] underline-offset-4 hover:underline transition-colors cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {councilRunning ? (
                <button
                  type="button"
                  onClick={stopCouncil}
                  className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl border border-[var(--clavion-border-strong)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="council-run-btn"
                  disabled={councilPrompt.trim().length < 4}
                  onClick={() => void runCouncil()}
                  className="inline-flex items-center gap-2 px-5 min-h-[40px] rounded-xl bg-[var(--clavion-ink)] text-[var(--clavion-bg)] hover:opacity-90 disabled:opacity-35 text-xs font-medium transition-opacity cursor-pointer"
                >
                  <span>Run 3-AI Council</span>
                </button>
              )}
            </div>
          </div>

          {(councilRunning || councilStage) && (
            <div className="flex items-center gap-2.5 text-xs text-[var(--clavion-ink-muted)] py-2 border-b border-[var(--clavion-border)]">
              {councilRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Check className="w-3.5 h-3.5 text-[var(--clavion-success)] shrink-0" />
              )}
              <span>{councilStage}</span>
              {councilModelUsed && (
                <span className="ml-auto text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
                  {councilModelUsed}
                </span>
              )}
            </div>
          )}

          {/* Clean Inline Audit Metrics (only when returned by real Decision API) */}
          {councilAudit && (
            <div className="grid grid-cols-3 gap-6 py-2 border-b border-[var(--clavion-border)] pb-6">
              <div>
                <div className="text-xs text-[var(--clavion-ink-subtle)]">Factuality</div>
                <div className="mt-1 text-2xl font-semibold text-[var(--clavion-ink)] tabular-nums">
                  {Math.round(councilAudit.factuality.normalized * 100)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--clavion-ink-subtle)]">Completeness</div>
                <div className="mt-1 text-2xl font-semibold text-[var(--clavion-ink)] tabular-nums">
                  {Math.round(councilAudit.completeness.normalized * 100)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--clavion-ink-subtle)]">Groundedness</div>
                <div className="mt-1 text-2xl font-semibold text-[var(--clavion-ink)] tabular-nums">
                  {Math.round(councilAudit.groundedness.probability * 100)}%
                </div>
              </div>
            </div>
          )}

          {/* Final Cross-Examined Verdict (Prominent & Airy) */}
          {councilVerdict && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="text-sm font-semibold text-[var(--clavion-ink)]">
                  Final Cross-Examined Verdict
                </h4>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--clavion-ink-muted)]">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(councilVerdict);
                      setCouncilCopied(true);
                      window.setTimeout(() => setCouncilCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--clavion-ink)] cursor-pointer"
                  >
                    {councilCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{councilCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadCouncilMarkdown}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Report (.md)</span>
                  </button>
                  {councilCanvasHtml && onOpenArtifact && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenArtifact({
                          id: `council_${Date.now()}`,
                          title: '3-AI Council Brief',
                          kind: 'html',
                          content: councilCanvasHtml,
                          language: 'html',
                        })
                      }
                      className="inline-flex items-center gap-1.5 hover:text-[var(--clavion-ink)] cursor-pointer"
                    >
                      <PanelRightOpen className="w-3.5 h-3.5" />
                      <span>Open brief</span>
                    </button>
                  )}
                  {onSendPromptToChat && (
                    <button
                      type="button"
                      onClick={() => {
                        onSendPromptToChat(
                          `Based on the 3-AI Council verdict below, let's execute the next step:\n\n${councilVerdict.slice(0, 3000)}`,
                        );
                        onClose?.();
                      }}
                      className="text-[var(--clavion-ink)] font-medium hover:underline underline-offset-4 cursor-pointer"
                    >
                      Continue in chat
                    </button>
                  )}
                </div>
              </div>

              <div className="prose prose-sm max-w-none text-[var(--clavion-ink)] leading-relaxed">
                <MarkdownRenderer content={councilVerdict} />
              </div>
            </section>
          )}

          {/* Where Models Agreed vs Clashed */}
          {councilConflicts.length > 0 && (
            <section className="pt-6 border-t border-[var(--clavion-border)] space-y-4">
              <h4 className="text-sm font-semibold text-[var(--clavion-ink)]">
                Where the 3 models agreed vs clashed
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--clavion-border)] text-xs text-[var(--clavion-ink-subtle)]">
                      <th className="py-2.5 pr-4 font-medium">Topic</th>
                      <th className="py-2.5 px-4 font-medium">Agreed</th>
                      <th className="py-2.5 px-4 font-medium">Friction / Risk</th>
                      <th className="py-2.5 pl-4 font-medium">Resolution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--clavion-border)]">
                    {councilConflicts.map((c, idx) => (
                      <tr key={idx}>
                        <td className="py-3 pr-4 font-medium text-[var(--clavion-ink)] align-top">
                          {c.topic}
                        </td>
                        <td className="py-3 px-4 text-[var(--clavion-ink-muted)] align-top">
                          {c.agreements}
                        </td>
                        <td className="py-3 px-4 text-[var(--clavion-ink-muted)] align-top">
                          {c.tensions}
                        </td>
                        <td className="py-3 pl-4 text-[var(--clavion-ink)] align-top">
                          {c.resolution}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Individual AI Perspectives */}
          {councilSeats.length > 0 && (
            <section className="pt-6 border-t border-[var(--clavion-border)] space-y-4">
              <div className="flex flex-wrap items-center gap-5 border-b border-[var(--clavion-border)]">
                {councilSeats.map((seat) => {
                  const active = (selectedSeat?.role || activeSeatRole) === seat.role;
                  return (
                    <button
                      key={seat.role}
                      type="button"
                      onClick={() => setActiveSeatRole(seat.role)}
                      className={`pb-2.5 text-xs border-b-2 transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--clavion-ink)] text-[var(--clavion-ink)] font-semibold'
                          : 'border-transparent text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)]'
                      }`}
                    >
                      {seat.title}
                      <span className="ml-1.5 opacity-65 tabular-nums">
                        · {seat.modelUsed}
                      </span>
                    </button>
                  );
                })}
              </div>
              {selectedSeat && (
                <div className="space-y-2">
                  <div className="text-[11.5px] text-[var(--clavion-ink-subtle)] tabular-nums">
                    {selectedSeat.modelUsed} · {(selectedSeat.durationMs / 1000).toFixed(1)}s
                  </div>
                  <div className="prose prose-sm max-w-none text-[var(--clavion-ink-muted)] leading-relaxed">
                    <MarkdownRenderer content={selectedSeat.content} />
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Grounded Citations */}
          {councilCitations.length > 0 && (
            <div className="pt-6 border-t border-[var(--clavion-border)] space-y-2">
              <div className="text-xs text-[var(--clavion-ink-subtle)]">
                Sources ({councilCitations.length})
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
                {councilCitations.map((c) => (
                  <a
                    key={c.url}
                    href={c.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:underline underline-offset-4"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate max-w-[240px]">{c.title || c.url}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: 1-CLICK COMPLETE CREATION FACTORY */}
      {mode === 'factory' && (
        <div className="space-y-8">
          <div className="space-y-4">
            <textarea
              value={factoryGoal}
              onChange={(e) => setFactoryGoal(e.target.value)}
              rows={3}
              data-testid="factory-goal-input"
              placeholder="Describe one topic or paste a link — generates research, script, interactive film, .srt subtitles, and MP3 voiceover…"
              className="w-full rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-5 py-4 text-[14.5px] leading-relaxed text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-border-strong)] resize-y"
            />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="block text-[var(--clavion-ink-subtle)]">Language</span>
                <select
                  value={factoryLanguage}
                  onChange={(e) => setFactoryLanguage(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-border-strong)]"
                >
                  {LANGUAGE_OPTIONS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="block text-[var(--clavion-ink-subtle)]">Format</span>
                <select
                  value={factoryAspect}
                  onChange={(e) => setFactoryAspect(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-border-strong)]"
                >
                  {ASPECT_OPTIONS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="block text-[var(--clavion-ink-subtle)]">Style</span>
                <select
                  value={factoryVibe}
                  onChange={(e) => setFactoryVibe(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-border-strong)]"
                >
                  {VIBE_OPTIONS.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="block text-[var(--clavion-ink-subtle)]">Narrator</span>
                <select
                  value={factoryVoice}
                  disabled={!factoryWithAudio}
                  onChange={(e) => setFactoryVoice(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] disabled:opacity-45 focus:outline-none focus:border-[var(--clavion-border-strong)]"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--clavion-ink-subtle)]">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[var(--clavion-ink-muted)]">
                  <input
                    type="checkbox"
                    checked={factoryWithAudio}
                    onChange={(e) => setFactoryWithAudio(e.target.checked)}
                    className="accent-[var(--clavion-accent)] rounded"
                  />
                  <span>Include MP3 voiceover</span>
                </label>
                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>
                {FACTORY_STARTERS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      setFactoryGoal(s.goal);
                      setFactoryLanguage(s.language);
                      setFactoryAspect(s.aspectRatio);
                      setFactoryVibe(s.styleVibe);
                    }}
                    className="hover:text-[var(--clavion-ink)] underline-offset-4 hover:underline transition-colors cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {factoryRunning ? (
                <button
                  type="button"
                  onClick={stopFactory}
                  className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl border border-[var(--clavion-border-strong)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="factory-run-btn"
                  disabled={factoryGoal.trim().length < 4}
                  onClick={() => void runFactory()}
                  className="inline-flex items-center gap-2 px-5 min-h-[40px] rounded-xl bg-[var(--clavion-ink)] text-[var(--clavion-bg)] hover:opacity-90 disabled:opacity-35 text-xs font-medium transition-opacity cursor-pointer"
                >
                  <span>Build bundle</span>
                </button>
              )}
            </div>
          </div>

          {/* Minimal Progress Line */}
          {(factoryRunning || factoryStage) && (
            <div className="space-y-2 py-2">
              <div className="flex items-center justify-between text-xs text-[var(--clavion-ink-muted)]">
                <span className="inline-flex items-center gap-2">
                  {factoryRunning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-[var(--clavion-success)] shrink-0" />
                  )}
                  <span>{factoryStage}</span>
                </span>
                <span className="tabular-nums text-[11px] text-[var(--clavion-ink-subtle)]">
                  {factoryPercent}%
                </span>
              </div>
              <div className="h-1 w-full rounded-full bg-[var(--clavion-surface-subtle)] overflow-hidden">
                <div
                  className="h-full bg-[var(--clavion-ink)] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(4, factoryPercent))}%` }}
                />
              </div>
            </div>
          )}

          {/* Bundle Results */}
          {factoryBundle && (
            <div className="space-y-8 pt-2 border-t border-[var(--clavion-border)]">
              <div className="flex flex-col gap-4">
                <div>
                  <h4 className="text-lg font-semibold text-[var(--clavion-ink)]">
                    {factoryBundle.title}
                  </h4>
                  <p className="text-xs text-[var(--clavion-ink-subtle)] tabular-nums mt-1">
                    {factoryBundle.language} · {factoryBundle.aspectRatio} ·{' '}
                    {factoryBundle.estimatedDuration} · {factoryBundle.videoProject.scenes.length} scenes ·{' '}
                    {factoryBundle.cleanVoiceoverScript.split(/\s+/).filter(Boolean).length} words ·{' '}
                    {factoryBundle.modelUsed}
                  </p>
                </div>

                {/* Clean Text Export Actions */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[var(--clavion-ink-muted)]">
                  {factoryBundle.videoProject.hyperframesHtml && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerTextDownload(
                          `${slugifyFileName(factoryBundle.title, 'clavion-video')}.html`,
                          factoryBundle.videoProject.hyperframesHtml || '',
                          'text/html;charset=utf-8',
                        )
                      }
                      className="inline-flex items-center gap-1.5 hover:text-[var(--clavion-ink)] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Video (.html)</span>
                    </button>
                  )}

                  {factoryBundle.srtSubtitles && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerTextDownload(
                          `${slugifyFileName(factoryBundle.title, 'subtitles')}.srt`,
                          factoryBundle.srtSubtitles,
                          'application/x-subrip;charset=utf-8',
                        )
                      }
                      className="inline-flex items-center gap-1.5 hover:text-[var(--clavion-ink)] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Subtitles (.srt)</span>
                    </button>
                  )}

                  {factoryAudioUrl && (
                    <a
                      href={factoryAudioUrl}
                      download={`${slugifyFileName(factoryBundle.title, 'voiceover')}.mp3`}
                      className="inline-flex items-center gap-1.5 hover:text-[var(--clavion-ink)]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Audio (.mp3)</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      triggerTextDownload(
                        `${slugifyFileName(factoryBundle.title, 'script')}.md`,
                        `# ${factoryBundle.title}\n\n${factoryBundle.fullScriptMarkdown}\n\n## SEO\n\n- **Titles:** ${factoryBundle.seo.titles.join(' | ')}\n- **Description:** ${factoryBundle.seo.description}\n- **Tags:** ${factoryBundle.seo.tags.join(', ')}\n- **Thumbnail:** ${factoryBundle.seo.thumbnailPrompt}`,
                        'text/markdown;charset=utf-8',
                      )
                    }
                    className="inline-flex items-center gap-1.5 hover:text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Script (.md)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      triggerTextDownload(
                        `${slugifyFileName(factoryBundle.title, 'project')}.json`,
                        JSON.stringify(factoryBundle.videoProject, null, 2),
                        'application/json;charset=utf-8',
                      )
                    }
                    className="inline-flex items-center gap-1.5 hover:text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Project (.json)</span>
                  </button>

                  {factoryBundle.videoProject.hyperframesHtml && onOpenArtifact && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenArtifact({
                          id: `factory_film_${Date.now()}`,
                          title: factoryBundle.title,
                          kind: 'html',
                          content: factoryBundle.videoProject.hyperframesHtml || '',
                          language: 'html',
                        })
                      }
                      className="inline-flex items-center gap-1.5 text-[var(--clavion-ink)] hover:underline underline-offset-4 cursor-pointer"
                    >
                      <PanelRightOpen className="w-3.5 h-3.5" />
                      <span>Open in Canvas</span>
                    </button>
                  )}
                </div>

                {factoryAudioUrl && (
                  <audio controls src={factoryAudioUrl} className="w-full h-10 mt-1" />
                )}
              </div>

              {factoryBundle.videoProject.hyperframesHtml && (
                <div className="rounded-2xl overflow-hidden bg-black">
                  <iframe
                    title={factoryBundle.title}
                    srcDoc={factoryBundle.videoProject.hyperframesHtml}
                    sandbox="allow-scripts"
                    className="w-full h-[400px] border-0"
                  />
                </div>
              )}

              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--clavion-border)] pb-2">
                  <span className="text-sm font-semibold text-[var(--clavion-ink)]">
                    Script, hooks &amp; SEO
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(factoryBundle.fullScriptMarkdown);
                      setFactoryCopiedScript(true);
                      window.setTimeout(() => setFactoryCopiedScript(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                  >
                    {factoryCopiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{factoryCopiedScript ? 'Copied' : 'Copy script'}</span>
                  </button>
                </div>

                {factoryBundle.hooks.length > 0 && (
                  <div className="space-y-1.5 text-[13px]">
                    {factoryBundle.hooks.map((h, i) => (
                      <p key={i} className="text-[var(--clavion-ink)]">
                        <span className="font-medium text-[var(--clavion-ink-muted)]">
                          {h.angle}:
                        </span>{' '}
                        {h.line}
                      </p>
                    ))}
                  </div>
                )}

                <div className="prose prose-sm max-w-none text-[var(--clavion-ink)] leading-relaxed">
                  <MarkdownRenderer content={factoryBundle.fullScriptMarkdown} />
                </div>

                <div className="pt-4 border-t border-[var(--clavion-border)] space-y-1.5 text-[13px] text-[var(--clavion-ink-muted)]">
                  <p>
                    <span className="font-medium text-[var(--clavion-ink)]">Titles:</span>{' '}
                    {factoryBundle.seo.titles.join(' · ')}
                  </p>
                  <p>
                    <span className="font-medium text-[var(--clavion-ink)]">Thumbnail prompt:</span>{' '}
                    {factoryBundle.seo.thumbnailPrompt}
                  </p>
                </div>
              </div>

              {factoryCitations.length > 0 && (
                <div className="pt-4 border-t border-[var(--clavion-border)] flex flex-wrap gap-x-5 gap-y-2 text-xs">
                  {factoryCitations.map((c) => (
                    <a
                      key={c.url}
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:underline underline-offset-4"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[240px]">{c.title || c.url}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
