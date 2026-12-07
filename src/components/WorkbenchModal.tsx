import {
  Check,
  Copy,
  Download,
  FlaskConical,
  Headphones,
  Loader2,
  Scale,
  Table2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';

type LabTab = 'structured' | 'decision' | 'podcast';
type StructuredPreset = 'action_plan' | 'decision_matrix' | 'data_table' | 'code_audit';
type DecisionQuestionType = 'noul' | 'choice' | 'score';

interface WorkbenchModalProps {
  open: boolean;
  initialTab?: LabTab;
  onClose: () => void;
}

export function WorkbenchModal({
  open,
  initialTab = 'structured',
  onClose,
}: WorkbenchModalProps) {
  const [tab, setTab] = useState<LabTab>(initialTab);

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
      const res = await fetch('/api/structured', {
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

      const res = await fetch('/api/decisions/analyze', {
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
      const res = await fetch('/api/audio/podcast', {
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
        </div>
      </div>
    </div>
  );
}
