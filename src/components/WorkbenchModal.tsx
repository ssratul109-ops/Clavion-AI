import {
  Bot,
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FlaskConical,
  Headphones,
  Image as ImageIcon,
  Loader2,
  PanelRightOpen,
  Scale,
  Table2,
  X,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent } from 'react';
import { authFetch } from '../lib/adminApi';
import type { ArtifactItem, CitationItem, StreamEvent } from '../types/clavion';
import { CodeSandboxPanel } from './CodeSandbox';

type LabTab = 'deep_research' | 'structured' | 'decision' | 'podcast' | 'agents' | 'vision_ui';
type StructuredPreset = 'action_plan' | 'decision_matrix' | 'data_table' | 'code_audit';
type DecisionQuestionType = 'noul' | 'choice' | 'score';

interface WorkbenchModalProps {
  open: boolean;
  initialTab?: LabTab;
  onClose: () => void;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
}

export function WorkbenchModal({
  open,
  initialTab = 'deep_research',
  onClose,
  onOpenArtifact,
}: WorkbenchModalProps) {
  const [tab, setTab] = useState<LabTab>(initialTab);

  // Deep Research Report Pipeline state
  const [researchTopic, setResearchTopic] = useState('');
  const [researchRunning, setResearchRunning] = useState(false);
  const [researchStage, setResearchStage] = useState('');
  const [researchPlan, setResearchPlan] = useState<Array<{ angle: string; query: string }>>([]);
  const [researchFindings, setResearchFindings] = useState<Array<{ angle: string; summary: string }>>([]);
  const [researchReport, setResearchReport] = useState('');
  const [researchCitations, setResearchCitations] = useState<CitationItem[]>([]);
  const [researchCopied, setResearchCopied] = useState(false);

  // Structured Extractor state
  const [structPreset, setStructPreset] = useState<StructuredPreset>('action_plan');
  const [structInput, setStructInput] = useState('');
  const [structLoading, setStructLoading] = useState(false);
  const [structResult, setStructResult] = useState<Record<string, unknown> | null>(null);
  const [structCopied, setStructCopied] = useState(false);

  // Calibrated Decision state (gemini-decision-1)
  const [decInput, setDecInput] = useState('');
  const [decQuestion, setDecQuestion] = useState('');
  const [decType, setDecType] = useState<DecisionQuestionType>('noul');
  const [decOptionsRaw, setDecOptionsRaw] = useState('Approve, Needs review, Reject');
  const [decRubricRaw, setDecRubricRaw] = useState(
    'Weak evidence, Partial alignment, Strong evidence, Ready to execute',
  );
  const [decLoading, setDecLoading] = useState(false);
  const [decResult, setDecResult] = useState<Record<string, unknown> | null>(null);

  // Podcast Audio Overview state (gemini-3.8-flash-tts)
  const [podSource, setPodSource] = useState('');
  const [podHostVoice, setPodHostVoice] = useState('Puck');
  const [podCoHostVoice, setPodCoHostVoice] = useState('Kore');
  const [podLoading, setPodLoading] = useState(false);
  const [podAudioB64, setPodAudioB64] = useState<string | null>(null);
  const [podScript, setPodScript] = useState<Array<{ speaker: string; line: string }>>([]);

  // Multi-Agent Pipeline state (Pillar 3)
  const [agentGoal, setAgentGoal] = useState('');
  const [agentWebSearch, setAgentWebSearch] = useState(true);
  const [agentRunning, setAgentRunning] = useState(false);
  const [activeAgentStage, setActiveAgentStage] = useState<string>('');
  const [agentSteps, setAgentSteps] = useState<Array<{ agent: string; output: string }>>([]);
  const [agentFinalOutput, setAgentFinalOutput] = useState('');
  const [agentCitations, setAgentCitations] = useState<CitationItem[]>([]);

  // Vision UI-to-Code state (Pillar 4 + Pillar 2 Sandbox)
  const [visionImage, setVisionImage] = useState<{
    name: string;
    mimeType: string;
    size: number;
    base64: string;
    previewUrl: string;
  } | null>(null);
  const [visionPrompt, setVisionPrompt] = useState('');
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionHtml, setVisionHtml] = useState('');

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const runStructuredExtract = async () => {
    if (!structInput.trim()) return;
    setError(null);
    setStructLoading(true);
    try {
      const res = await authFetch('/api/structured', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: structInput, preset: structPreset }),
      });
      const data = (await res.json()) as { data?: Record<string, unknown>; error?: string };
      if (!res.ok || !data.data) {
        throw new Error(data.error || 'Structured extraction failed.');
      }
      setStructResult(data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Structured extraction failed.');
    } finally {
      setStructLoading(false);
    }
  };

  const runDecisionAnalysis = async () => {
    if (!decInput.trim() || !decQuestion.trim()) return;
    setError(null);
    setDecLoading(true);
    try {
      const options = decOptionsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const rubric = decRubricRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await authFetch('/api/decisions/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'custom',
          input: decInput,
          question: decQuestion,
          questionType: decType,
          options,
          rubric,
        }),
      });
      const data = (await res.json()) as { answer?: Record<string, unknown>; error?: string };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || 'Decision evaluation failed.');
      }
      setDecResult(data.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision evaluation failed.');
    } finally {
      setDecLoading(false);
    }
  };

  const runPodcastOverview = async () => {
    if (!podSource.trim()) return;
    setError(null);
    setPodLoading(true);
    try {
      const res = await authFetch('/api/audio/podcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: podSource,
          hostVoice: podHostVoice,
          coHostVoice: podCoHostVoice,
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        script?: Array<{ speaker: string; line: string }>;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Podcast overview generation failed.');
      }
      setPodAudioB64(data.audioBase64);
      setPodScript(data.script ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Podcast generation failed.');
    } finally {
      setPodLoading(false);
    }
  };

  const runDeepResearch = async () => {
    if (!researchTopic.trim() || researchRunning) return;
    setError(null);
    setResearchRunning(true);
    setResearchStage('Planning parallel research waves…');
    setResearchPlan([]);
    setResearchFindings([]);
    setResearchReport('');
    setResearchCitations([]);

    try {
      const res = await authFetch('/api/research/deep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: researchTopic.trim() }),
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Deep research pipeline failed.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      const processBlock = (block: string) => {
        const line = block.split(/\r?\n/).find((l) => l.startsWith('data: '));
        if (!line) return;
        const ev = JSON.parse(line.slice(6)) as {
          type?: string;
          stage?: string;
          queries?: Array<{ angle: string; query: string }>;
          angle?: string;
          summary?: string;
          citations?: CitationItem[];
          reportMarkdown?: string;
          error?: string;
        };
        if (ev.type === 'research_stage' && ev.stage) {
          setResearchStage(ev.stage);
        } else if (ev.type === 'research_plan' && ev.queries) {
          setResearchPlan(ev.queries);
        } else if (ev.type === 'research_finding' && ev.angle && ev.summary) {
          setResearchFindings((prev) => [...prev, { angle: ev.angle!, summary: ev.summary! }]);
          if (ev.citations && ev.citations.length > 0) {
            setResearchCitations((prev) => {
              const seen = new Set(prev.map((c) => c.url));
              const merged = [...prev];
              for (const c of ev.citations!) {
                if (!seen.has(c.url)) {
                  seen.add(c.url);
                  merged.push(c);
                }
              }
              return merged;
            });
          }
        } else if (ev.type === 'research_done') {
          setResearchReport(ev.reportMarkdown || '');
          if (ev.citations && ev.citations.length > 0) setResearchCitations(ev.citations);
          setResearchStage('');
        } else if (ev.type === 'research_error') {
          throw new Error(ev.error || 'Deep research error.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split(/\r?\n\r?\n/);
        buf = parts.pop() || '';
        for (const p of parts) processBlock(p);
      }
      if (buf.trim()) processBlock(buf);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deep research pipeline failed.');
      setResearchStage('');
    } finally {
      setResearchRunning(false);
    }
  };

  const runAgentPipeline = async () => {
    if (!agentGoal.trim() || agentRunning) return;
    setError(null);
    setAgentRunning(true);
    setActiveAgentStage('Initializing agent pipeline');
    setAgentSteps([]);
    setAgentFinalOutput('');
    setAgentCitations([]);
    try {
      const res = await authFetch('/api/agent/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: agentGoal.trim(),
          enableWebResearch: agentWebSearch,
        }),
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Multi-agent pipeline failed.');
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      const handleBlock = (block: string) => {
        const line = block.split(/\r?\n/).find((l) => l.startsWith('data: '));
        if (!line) return;
        const ev = JSON.parse(line.slice(6)) as {
          type?: string;
          agent?: string;
          output?: string;
          finalOutput?: string;
          citations?: CitationItem[];
          error?: string;
        };
        if (ev.type === 'agent_stage' && ev.agent) {
          setActiveAgentStage(`${ev.agent} Agent working…`);
        } else if (ev.type === 'agent_output' && ev.agent && ev.output) {
          setAgentSteps((prev) => [...prev, { agent: ev.agent!, output: ev.output! }]);
          if (ev.citations && ev.citations.length > 0) {
            setAgentCitations(ev.citations);
          }
        } else if (ev.type === 'agent_done') {
          setAgentFinalOutput(ev.finalOutput || '');
          if (ev.citations) setAgentCitations(ev.citations);
          setActiveAgentStage('');
        } else if (ev.type === 'agent_error') {
          throw new Error(ev.error || 'Agent execution failed.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split(/\r?\n\r?\n/);
        buf = parts.pop() || '';
        for (const p of parts) handleBlock(p);
      }
      if (buf.trim()) handleBlock(buf);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Multi-agent pipeline failed.');
      setActiveAgentStage('');
    } finally {
      setAgentRunning(false);
    }
  };

  const handleVisionFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      setError('Upload a PNG, JPG, or WebP UI screenshot or wireframe.');
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image.'));
      reader.readAsDataURL(file);
    });
    setVisionImage({
      name: file.name,
      mimeType: file.type,
      size: file.size,
      base64: dataUrl.split(',')[1] || '',
      previewUrl: dataUrl,
    });
    setError(null);
  };

  const runVisionUiToCode = async () => {
    if (!visionImage || visionLoading) return;
    setError(null);
    setVisionLoading(true);
    setVisionHtml('');
    try {
      const prompt = [
        'Convert the attached UI screenshot/wireframe into a clean, responsive, self-contained HTML5 document using inline modern CSS so it renders accurately inside a browser iframe.',
        'Output ONLY one ```html fenced code block containing the complete HTML document.',
        visionPrompt.trim() ? `Additional refinements: ${visionPrompt.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await authFetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          mode: 'expert',
          attachments: [
            {
              name: visionImage.name,
              mimeType: visionImage.mimeType,
              size: visionImage.size,
              dataBase64: visionImage.base64,
            },
          ],
          history: [],
          memories: [],
          customInstructions: '',
          memoryEnabled: false,
        }),
      });
      if (!res.ok || !res.body) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'UI-to-Code synthesis failed.');
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let rawText = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const blocks = buf.split(/\r?\n\r?\n/);
        buf = blocks.pop() || '';
        for (const block of blocks) {
          const line = block.split(/\r?\n/).find((l) => l.startsWith('data: '));
          if (!line) continue;
          const ev = JSON.parse(line.slice(6)) as StreamEvent;
          if (ev.type === 'token' && ev.text) rawText += ev.text;
          if (ev.type === 'error') throw new Error(ev.error || 'UI generation error.');
        }
      }
      const htmlMatch = /```(?:html|htm)?\s*([\s\S]*?)```/i.exec(rawText);
      setVisionHtml((htmlMatch ? htmlMatch[1] : rawText).trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'UI-to-Code synthesis failed.');
    } finally {
      setVisionLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="workbench-title"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full max-w-2xl rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--clavion-border)]">
          <div className="flex items-center gap-2.5">
            <FlaskConical className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
            <div>
              <h2
                id="workbench-title"
                className="font-display text-lg font-semibold text-[var(--clavion-ink)]"
              >
                Clavion Intelligence Lab
              </h2>
              <p className="text-xs text-[var(--clavion-ink-muted)]">
                Structured schema extraction, calibrated decision scoring, and dual-host audio overviews.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
            aria-label="Close intelligence lab"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)] flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'deep_research', label: 'Deep Research', icon: <Compass className="w-3.5 h-3.5" /> },
              { id: 'agents', label: 'Multi-Agent Team', icon: <Bot className="w-3.5 h-3.5" /> },
              { id: 'vision_ui', label: 'UI-to-Code Vision', icon: <ImageIcon className="w-3.5 h-3.5" /> },
              { id: 'structured', label: 'Structured Extractor', icon: <Table2 className="w-3.5 h-3.5" /> },
              { id: 'decision', label: 'Decision Calibrator', icon: <Scale className="w-3.5 h-3.5" /> },
              { id: 'podcast', label: 'Audio Overview', icon: <Headphones className="w-3.5 h-3.5" /> },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border-[var(--clavion-border)]'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] px-3.5 py-2.5 text-xs text-[var(--clavion-error-ink)]">
              {error}
            </div>
          )}

          {tab === 'deep_research' && (
            <div className="space-y-3">
              <textarea
                value={researchTopic}
                onChange={(e) => setResearchTopic(e.target.value)}
                rows={3}
                placeholder="Enter any deep research topic (e.g. 'Compare PostgreSQL vs Firestore cost & latency at 10M MAU in 2026' or Bengali research questions)..."
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={researchRunning || !researchTopic.trim()}
                  onClick={() => void runDeepResearch()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  {researchRunning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {researchRunning
                      ? researchStage || 'Researching across waves…'
                      : 'Launch 3-Wave Deep Research'}
                  </span>
                </button>
              </div>

              {researchPlan.length > 0 && (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--clavion-ink-subtle)]">
                    Planned Investigation Tracks
                  </div>
                  <div className="space-y-1.5">
                    {researchPlan.map((item, idx) => (
                      <div key={idx} className="text-xs text-[var(--clavion-ink-muted)]">
                        <span className="font-medium text-[var(--clavion-ink)]">{item.angle}:</span>{' '}
                        <span>{item.query}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {researchFindings.length > 0 && (
                <div className="space-y-2">
                  {researchFindings.map((f, i) => (
                    <details
                      key={i}
                      className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]"
                    >
                      <summary className="px-3.5 py-2 text-xs font-medium text-[var(--clavion-ink)] cursor-pointer">
                        Track Complete: {f.angle}
                      </summary>
                      <p className="px-3.5 pb-3 pt-1 border-t border-[var(--clavion-border)] text-xs text-[var(--clavion-ink-muted)] whitespace-pre-wrap">
                        {f.summary}
                      </p>
                    </details>
                  ))}
                </div>
              )}

              {researchReport && (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--clavion-ink)]">
                      Synthesized Research Report
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(researchReport);
                          setResearchCopied(true);
                          setTimeout(() => setResearchCopied(false), 1600);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                      >
                        {researchCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{researchCopied ? 'Copied' : 'Copy'}</span>
                      </button>

                      {onOpenArtifact && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenArtifact({
                              id: `research_${Date.now()}`,
                              title: 'Deep Research Report',
                              kind: 'markdown',
                              content: researchReport,
                              language: 'markdown',
                            });
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                        >
                          <PanelRightOpen className="w-3.5 h-3.5" />
                          <span>Open in Canvas</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-xs whitespace-pre-wrap leading-relaxed text-[var(--clavion-ink-muted)] max-h-64 overflow-y-auto">
                    {researchReport}
                  </div>
                  {researchCitations.length > 0 && (
                    <div className="pt-2 border-t border-[var(--clavion-border)] flex flex-wrap gap-2">
                      {researchCitations.map((c, idx) => (
                        <a
                          key={idx}
                          href={c.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-accent-ink)] hover:underline"
                        >
                          <span>{c.title}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'structured' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-[var(--clavion-ink-muted)]">
                  Extraction Schema
                </label>
                <select
                  value={structPreset}
                  onChange={(e) => setStructPreset(e.target.value as StructuredPreset)}
                  className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                >
                  <option value="action_plan">Action Plan &amp; Risks</option>
                  <option value="decision_matrix">Pros / Cons Decision Matrix</option>
                  <option value="data_table">Structured Data Table</option>
                  <option value="code_audit">Code Security &amp; Quality Audit</option>
                </select>
              </div>

              <textarea
                value={structInput}
                onChange={(e) => setStructInput(e.target.value)}
                rows={4}
                placeholder="Paste raw notes, meeting transcript, code snippet, or include a webpage URL (https://...) to extract structured JSON..."
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={structLoading || !structInput.trim()}
                  onClick={() => void runStructuredExtract()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  {structLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{structLoading ? 'Extracting…' : 'Extract Structured JSON'}</span>
                </button>
              </div>

              {structResult && (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-rail)] overflow-hidden">
                  <div className="flex items-center justify-between px-3.5 py-2 border-b border-[var(--clavion-border)] text-xs">
                    <span className="font-medium text-[var(--clavion-ink)]">
                      Structured Output ({structPreset})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(JSON.stringify(structResult, null, 2));
                        setStructCopied(true);
                        setTimeout(() => setStructCopied(false), 1600);
                      }}
                      className="inline-flex items-center gap-1 text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                    >
                      {structCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{structCopied ? 'Copied JSON' : 'Copy JSON'}</span>
                    </button>
                  </div>
                  <pre className="p-3.5 text-xs font-mono-code text-[var(--clavion-ink)] overflow-x-auto max-h-60">
                    {JSON.stringify(structResult, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}

          {tab === 'decision' && (
            <div className="space-y-3">
              <textarea
                value={decInput}
                onChange={(e) => setDecInput(e.target.value)}
                rows={3}
                placeholder="Paste context, proposal, policy text, or customer scenario to evaluate..."
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={decQuestion}
                  onChange={(e) => setDecQuestion(e.target.value)}
                  placeholder="Evaluation question..."
                  className="sm:col-span-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />
                <select
                  value={decType}
                  onChange={(e) => setDecType(e.target.value as DecisionQuestionType)}
                  className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                >
                  <option value="noul">Yes / No Probability</option>
                  <option value="choice">Pick Best Option</option>
                  <option value="score">Ordered Rubric Score</option>
                </select>
              </div>

              {decType === 'choice' && (
                <input
                  type="text"
                  value={decOptionsRaw}
                  onChange={(e) => setDecOptionsRaw(e.target.value)}
                  placeholder="Comma-separated options (e.g. Approve, Escalate, Reject)"
                  className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />
              )}

              {decType === 'score' && (
                <input
                  type="text"
                  value={decRubricRaw}
                  onChange={(e) => setDecRubricRaw(e.target.value)}
                  placeholder="Comma-separated rubric levels (lowest to highest)"
                  className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={decLoading || !decInput.trim() || !decQuestion.trim()}
                  onClick={() => void runDecisionAnalysis()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  {decLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{decLoading ? 'Calibrating…' : 'Run Calibrated Evaluation'}</span>
                </button>
              </div>

              {decResult && (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-2 text-xs">
                  <div className="font-semibold text-[var(--clavion-ink)]">
                    Calibrated Decision Output (gemini-decision-1)
                  </div>
                  <pre className="font-mono-code text-[var(--clavion-ink-muted)] overflow-x-auto">
                    {JSON.stringify(decResult, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}

          {tab === 'podcast' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11.5px] font-medium text-[var(--clavion-ink-muted)]">
                    Host Alex Voice
                  </label>
                  <select
                    value={podHostVoice}
                    onChange={(e) => setPodHostVoice(e.target.value)}
                    className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)]"
                  >
                    {['Puck', 'Charon', 'Fenrir', 'Zephyr', 'Kore'].map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11.5px] font-medium text-[var(--clavion-ink-muted)]">
                    Co-Host Sam Voice
                  </label>
                  <select
                    value={podCoHostVoice}
                    onChange={(e) => setPodCoHostVoice(e.target.value)}
                    className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)]"
                  >
                    {['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir'].map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <textarea
                value={podSource}
                onChange={(e) => setPodSource(e.target.value)}
                rows={4}
                placeholder="Paste any article, research brief, or study notes to turn into a 2-speaker conversational podcast overview..."
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={podLoading || !podSource.trim()}
                  onClick={() => void runPodcastOverview()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  {podLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{podLoading ? 'Synthesizing Hosts…' : 'Generate 2-Host Audio Overview'}</span>
                </button>
              </div>

              {podAudioB64 && (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--clavion-ink)]">
                      Audio Overview Ready
                    </span>
                    <a
                      href={`data:audio/wav;base64,${podAudioB64}`}
                      download="clavion-audio-overview.wav"
                      className="inline-flex items-center gap-1 text-xs text-[var(--clavion-accent-ink)] hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .wav</span>
                    </a>
                  </div>
                  <audio
                    controls
                    src={`data:audio/wav;base64,${podAudioB64}`}
                    className="w-full h-9"
                  />
                  {podScript.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-[var(--clavion-border)] max-h-40 overflow-y-auto">
                      {podScript.map((turn, idx) => (
                        <div key={idx} className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">
                          <span className="font-semibold text-[var(--clavion-ink)] mr-1.5">
                            {turn.speaker}:
                          </span>
                          <span>{turn.line}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'agents' && (
            <div className="space-y-3">
              <textarea
                value={agentGoal}
                onChange={(e) => setAgentGoal(e.target.value)}
                rows={3}
                placeholder="Describe a complex engineering, research, or product task for the 4-agent pipeline (Researcher -> Architect -> Reviewer -> Synthesizer)..."
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--clavion-ink-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agentWebSearch}
                    onChange={(e) => setAgentWebSearch(e.target.checked)}
                    className="rounded border-[var(--clavion-border)]"
                  />
                  <span>Enable live Google Search for Researcher Agent</span>
                </label>

                <button
                  type="button"
                  disabled={agentRunning || !agentGoal.trim()}
                  onClick={() => void runAgentPipeline()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  {agentRunning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{agentRunning ? activeAgentStage || 'Running Pipeline…' : 'Run 4-Agent Pipeline'}</span>
                </button>
              </div>

              {agentSteps.length > 0 && (
                <div className="space-y-2">
                  {agentSteps.map((step, i) => (
                    <details
                      key={`${step.agent}_${i}`}
                      className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]"
                    >
                      <summary className="px-3.5 py-2.5 text-xs font-semibold text-[var(--clavion-ink)] cursor-pointer">
                        {step.agent} Agent Output
                      </summary>
                      <pre className="px-3.5 pb-3 pt-1 border-t border-[var(--clavion-border)] text-xs whitespace-pre-wrap font-sans text-[var(--clavion-ink-muted)]">
                        {step.output}
                      </pre>
                    </details>
                  ))}
                </div>
              )}

              {agentFinalOutput && (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                      Synthesizer Final Verified Deliverable
                    </div>
                    {onOpenArtifact && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenArtifact({
                            id: `agent_${Date.now()}`,
                            title: 'Multi-Agent Deliverable',
                            kind: 'markdown',
                            content: agentFinalOutput,
                            language: 'markdown',
                          });
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                      >
                        <PanelRightOpen className="w-3.5 h-3.5" />
                        <span>Open in Canvas</span>
                      </button>
                    )}
                  </div>
                  <div className="text-xs whitespace-pre-wrap leading-relaxed text-[var(--clavion-ink-muted)]">
                    {agentFinalOutput}
                  </div>
                  {agentCitations.length > 0 && (
                    <div className="pt-2 border-t border-[var(--clavion-border)] flex flex-wrap gap-2">
                      {agentCitations.map((c, idx) => (
                        <a
                          key={idx}
                          href={c.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-accent-ink)] hover:underline"
                        >
                          <span>{c.title}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'vision_ui' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                  <span>{visionImage ? 'Change Screenshot' : 'Upload Wireframe / Screenshot'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleVisionFileSelect(e)}
                    className="hidden"
                  />
                </label>
                {visionImage && (
                  <span className="text-xs text-[var(--clavion-ink-muted)] truncate max-w-[260px]">
                    {visionImage.name}
                  </span>
                )}
              </div>

              {visionImage && (
                <img
                  src={visionImage.previewUrl}
                  alt="Uploaded wireframe preview"
                  referrerPolicy="no-referrer"
                  className="max-h-40 rounded-xl border border-[var(--clavion-border)] object-contain bg-[var(--clavion-bg)]"
                />
              )}

              <input
                type="text"
                value={visionPrompt}
                onChange={(e) => setVisionPrompt(e.target.value)}
                placeholder="Optional style or interactive instructions (e.g. 'Use dark slate cards and responsive grid')"
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />

              <div className="flex flex-wrap justify-end gap-2">
                {visionHtml && onOpenArtifact && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenArtifact({
                        id: `vision_${Date.now()}`,
                        title: 'UI-to-Code Canvas',
                        kind: 'html',
                        content: visionHtml,
                        language: 'html',
                      });
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
                  >
                    <PanelRightOpen className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                    <span>Open in Canvas</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!visionImage || visionLoading}
                  onClick={() => void runVisionUiToCode()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  {visionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{visionLoading ? 'Synthesizing UI…' : 'Generate & Preview Live UI'}</span>
                </button>
              </div>

              {visionHtml && (
                <div className="rounded-xl border border-[var(--clavion-border)] overflow-hidden">
                  <CodeSandboxPanel
                    kind="html"
                    code={visionHtml}
                    onClose={() => setVisionHtml('')}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
