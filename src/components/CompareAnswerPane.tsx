import {
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { authFetch } from '../lib/adminApi';
import type { ClavionEngineId, IntelligenceMode, StreamEvent } from '../types/clavion';

const LazyMarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((mod) => ({ default: mod.MarkdownRenderer })),
);

const COMPARE_MODELS: Array<{ id: ClavionEngineId; label: string; note: string }> = [
  { id: 'gemini-helium', label: 'Gemini Helium', note: 'Gemini 4 Flash' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', note: 'Fast & sharp' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', note: 'Deep logic' },
  { id: 'gemma-4-31b-it', label: 'Gemma 4 31B', note: 'Open model' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', note: 'Balanced' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', note: 'Ultra fast' },
  { id: 'gemma-4-26b-a4b-it', label: 'Gemma 4 26B', note: 'Open & light' },
];

function pickAlternateModel(currentModel?: string): ClavionEngineId {
  const norm = (currentModel || '').toLowerCase();
  if (norm.includes('helium')) return 'gemini-4-hydrogen';
  if (norm.includes('3.5-flash-lite')) return 'gemini-helium';
  if (norm.includes('gemma-4-31b')) return 'gemini-helium';
  if (norm.includes('hydrogen')) return 'gemini-helium';
  return 'gemini-helium';
}

interface CompareAnswerPaneProps {
  prompt: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  mode: IntelligenceMode;
  currentModel?: string;
  customInstructions?: string;
  onUseAnswer: (content: string, modelUsed: string) => void;
  onClose: () => void;
}

export function CompareAnswerPane({
  prompt,
  history,
  mode,
  currentModel,
  customInstructions,
  onUseAnswer,
  onClose,
}: CompareAnswerPaneProps) {
  const [selectedModel, setSelectedModel] = useState<ClavionEngineId>(() =>
    pickAlternateModel(currentModel),
  );
  const [content, setContent] = useState('');
  const [resolvedModel, setResolvedModel] = useState<string>('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const startedRef = useRef<number>(0);

  const runComparison = useCallback(
    async (modelToUse: ClavionEngineId) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setContent('');
      setError(null);
      setResolvedModel('');
      setStreaming(true);
      startedRef.current = Date.now();
      setElapsedMs(0);

      let accumulated = '';
      let finalModel = modelToUse as string;

      try {
        const res = await authFetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prompt,
            mode,
            preferredModel: modelToUse,
            history,
            customInstructions,
            memoryEnabled: false,
            toolPreset: 'auto',
          }),
        });

        if (!res.ok || !res.body) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Compare request failed (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const parseBlock = (block: string) => {
          const line = block
            .split(/\r?\n/)
            .find((l) => l.startsWith('data:'));
          if (!line) return;
          const raw = line.slice(5).trim();
          if (!raw) return;
          try {
            const event = JSON.parse(raw) as StreamEvent;
            if (event.type === 'token' && event.text) {
              accumulated += event.text;
              setContent(accumulated);
            } else if (event.type === 'done' && event.modelUsed) {
              finalModel = event.modelUsed;
              setResolvedModel(event.modelUsed);
            } else if (event.type === 'error') {
              throw new Error(event.error || 'Unable to generate second opinion.');
            }
          } catch (innerErr) {
            if (innerErr instanceof Error && innerErr.message && !innerErr.message.includes('JSON')) {
              throw innerErr;
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || '';
          for (const b of blocks) parseBlock(b);
        }
        const trailing = decoder.decode();
        if (trailing) buffer += trailing;
        if (buffer.trim()) {
          for (const b of buffer.split(/\r?\n\r?\n/)) {
            if (b.trim()) parseBlock(b);
          }
        }
        setResolvedModel(finalModel);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Second opinion failed.');
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setStreaming(false);
        setElapsedMs(Date.now() - startedRef.current);
      }
    },
    [prompt, mode, history, customInstructions],
  );

  useEffect(() => {
    void runComparison(selectedModel);
    return () => {
      abortRef.current?.abort();
    };
    // Run once on mount for the initial alternate model
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!streaming) return;
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startedRef.current);
    }, 100);
    return () => window.clearInterval(id);
  }, [streaming]);

  const handleCopy = async () => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      data-testid="compare-answer-pane"
      className="mt-3 rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] overflow-hidden shadow-[inset_0_1px_0_0_var(--clavion-specular),var(--clavion-shadow)]"
    >
      <div className="px-3.5 py-2.5 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[12px] font-semibold text-[var(--clavion-ink)] whitespace-nowrap">
            Second opinion
          </span>
          <select
            value={selectedModel}
            onChange={(e) => {
              const next = e.target.value as ClavionEngineId;
              setSelectedModel(next);
              void runComparison(next);
            }}
            aria-label="Choose model for second opinion"
            className="h-7 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] px-2 text-[11.5px] font-medium text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] cursor-pointer"
          >
            {COMPARE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} · {m.note}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums whitespace-nowrap">
            {(elapsedMs / 1000).toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {streaming ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
            >
              <Square className="w-3 h-3" />
              <span>Stop</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void runComparison(selectedModel)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                title="Run again"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">Retry</span>
              </button>
              {content && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3 text-[var(--clavion-success)]" /> : <Copy className="w-3 h-3" />}
                    <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseAnswer(content, resolvedModel || selectedModel)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    <span>Use this answer</span>
                  </button>
                </>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            aria-label="Close comparison"
            className="p-1 rounded-md text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="px-4 py-3.5 max-h-[420px] overflow-y-auto text-[14.5px] leading-relaxed">
        {error ? (
          <div className="text-xs text-[var(--clavion-error-accent)]">{error}</div>
        ) : !content && streaming ? (
          <div className="inline-flex items-center gap-2 text-xs text-[var(--clavion-ink-muted)]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--clavion-accent-ink)]" />
            <span>Asking {COMPARE_MODELS.find((m) => m.id === selectedModel)?.label || selectedModel}…</span>
          </div>
        ) : (
          <div className="space-y-1">
            <Suspense fallback={<div className="whitespace-pre-wrap">{content}</div>}>
              <LazyMarkdownRenderer content={content} />
            </Suspense>
            {streaming && (
              <span
                className="inline-block w-2 h-3.5 align-middle rounded-[2px] bg-[var(--clavion-accent)] animate-clavion-caret"
                aria-label="Streaming comparison"
              />
            )}
          </div>
        )}
      </div>

      {!streaming && content && resolvedModel && (
        <div className="px-4 py-2 border-t border-[var(--clavion-border)] bg-[var(--clavion-rail)]/55 flex items-center justify-between text-[11px] text-[var(--clavion-ink-subtle)]">
          <span>Answered by {resolvedModel}</span>
          <span>Previous answer stays saved in version history</span>
        </div>
      )}
    </div>
  );
}
