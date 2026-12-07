import {
  ArrowUp,
  FileText,
  FlaskConical,
  Globe,
  MapPin,
  Mic,
  Paperclip,
  Radio,
  Square,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import type { AttachmentPayload, IntelligenceMode, ToolPreset } from '../types/clavion';

interface ModeOption {
  id: IntelligenceMode;
  label: string;
  hint: string;
}

const MODE_OPTIONS: ModeOption[] = [
  { id: 'auto', label: 'Auto', hint: 'Adaptive intent routing & depth' },
  { id: 'deep_think', label: 'Deep Think', hint: 'Multi-step reasoning & assumptions' },
  { id: 'research', label: 'Research', hint: 'Live web search & verified sources' },
  { id: 'expert', label: 'Expert', hint: 'Senior technical & systems rigor' },
  { id: 'creative', label: 'Creative', hint: 'Editorial craft & ideation' },
];

const TOOL_TOGGLES: Array<{
  id: Exclude<ToolPreset, 'auto'>;
  label: string;
  hint: string;
  icon: typeof Globe;
}> = [
  { id: 'search', label: 'Web', hint: 'Force Google Search & URL grounding', icon: Globe },
  { id: 'python', label: 'Python', hint: 'Run live Python sandbox execution', icon: Terminal },
  { id: 'maps', label: 'Maps', hint: 'Google Maps places & reviews grounding', icon: MapPin },
];

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'json',
  'ts',
  'tsx',
  'js',
  'jsx',
  'py',
  'go',
  'rs',
  'java',
  'c',
  'cpp',
  'h',
  'css',
  'html',
  'xml',
  'yaml',
  'yml',
  'sql',
  'sh',
  'log',
]);

const MAX_FILE_BYTES = 12 * 1024 * 1024;
const MAX_TOTAL_BINARY_BYTES = 16 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface ComposerProps {
  mode: IntelligenceMode;
  onModeChange: (mode: IntelligenceMode) => void;
  toolPreset: ToolPreset;
  onToolPresetChange: (preset: ToolPreset) => void;
  onLocationResolved?: (loc: { latitude: number; longitude: number } | undefined) => void;
  onOpenLiveStudio: () => void;
  onOpenWorkbench: () => void;
  externalAppendText?: { id: number; text: string } | null;
  isStreaming: boolean;
  onStopStreaming: () => void;
  onSend: (prompt: string, attachments: AttachmentPayload[]) => void;
}

async function readFileAsAttachment(file: File): Promise<AttachmentPayload> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const isImage = file.type.startsWith('image/') && file.type !== 'image/svg+xml';
  const isPdf = file.type === 'application/pdf' || ext === 'pdf';
  const isText =
    file.type.startsWith('text/') ||
    file.type === 'application/json' ||
    file.type === 'image/svg+xml' ||
    TEXT_EXTENSIONS.has(ext);

  if (isText && !isPdf) {
    const textContent = await file.text();
    return {
      name: file.name,
      mimeType: file.type || 'text/plain',
      size: file.size,
      textContent: textContent.slice(0, 50000),
    };
  }

  if (isImage || isPdf) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
    const base64 = dataUrl.split(',')[1] || '';
    return {
      name: file.name,
      mimeType: isPdf ? 'application/pdf' : file.type,
      size: file.size,
      dataBase64: base64,
      previewUrl: isImage ? dataUrl : undefined,
    };
  }

  throw new Error(`Unsupported file type: ${file.name}. Attach images, PDFs, or text/code files.`);
}

export function Composer({
  mode,
  onModeChange,
  toolPreset,
  onToolPresetChange,
  onLocationResolved,
  onOpenLiveStudio,
  onOpenWorkbench,
  externalAppendText,
  isStreaming,
  onStopStreaming,
  onSend,
}: ComposerProps) {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<AttachmentPayload[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastAppendIdRef = useRef<number>(0);

  useEffect(() => {
    if (externalAppendText && externalAppendText.id !== lastAppendIdRef.current) {
      lastAppendIdRef.current = externalAppendText.id;
      setText((prev) =>
        prev ? `${prev.trimEnd()} ${externalAppendText.text}` : externalAppendText.text,
      );
      textareaRef.current?.focus();
    }
  }, [externalAppendText]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleToggleTool = (id: Exclude<ToolPreset, 'auto'>) => {
    const next: ToolPreset = toolPreset === id ? 'auto' : id;
    onToolPresetChange(next);
    if (next === 'maps' && 'geolocation' in navigator && onLocationResolved) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          onLocationResolved({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        },
        () => {
          onLocationResolved(undefined);
        },
        { enableHighAccuracy: false, timeout: 4000, maximumAge: 300_000 },
      );
    }
  };

  const processFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setAttachError(null);
    const remainingSlots = 5 - attachments.length;
    if (remainingSlots <= 0) {
      setAttachError('Maximum 5 attachments per message.');
      return;
    }

    const allIncoming = Array.from(fileList);
    if (allIncoming.length > remainingSlots) {
      setAttachError(`Attached first ${remainingSlots} file(s); maximum 5 per message.`);
    }
    const incomingFiles = allIncoming.slice(0, remainingSlots);

    let runningBinaryBytes = attachments.reduce(
      (sum, att) => sum + (att.dataBase64 ? att.size : 0),
      0,
    );

    const added: AttachmentPayload[] = [];
    for (const file of incomingFiles) {
      if (file.size > MAX_FILE_BYTES) {
        setAttachError(`${file.name} exceeds the 12 MB file limit.`);
        continue;
      }
      try {
        const parsed = await readFileAsAttachment(file);
        if (parsed.dataBase64) {
          if (runningBinaryBytes + parsed.size > MAX_TOTAL_BINARY_BYTES) {
            setAttachError('Total binary attachments exceed 16 MB limit for one message.');
            continue;
          }
          runningBinaryBytes += parsed.size;
        }
        added.push(parsed);
      } catch (err) {
        setAttachError(err instanceof Error ? err.message : 'Unable to attach file.');
      }
    }
    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, 5));
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void processFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void processFiles(e.dataTransfer.files);
  };

  const handleSubmit = () => {
    if (isStreaming || transcribing) return;
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) return;
    const finalPrompt = trimmed || 'Analyze the attached file(s) thoroughly.';
    onSend(finalPrompt, attachments);
    setText('');
    setAttachments([]);
    setAttachError(null);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === 'Escape' && attachError) {
      setAttachError(null);
    }
  };

  const startRecording = async () => {
    setAttachError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setRecording(false);
        setRecordSeconds(0);

        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 200) return;
        setTranscribing(true);
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Failed to encode audio.'));
            reader.readAsDataURL(blob);
          });
          const audioBase64 = dataUrl.split(',')[1] || '';
          const res = await fetch('/api/audio/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType }),
          });
          const payload = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) {
            throw new Error(payload.error || 'Transcription failed.');
          }
          if (payload.text) {
            setText((prev) => (prev ? `${prev.trimEnd()} ${payload.text}` : payload.text || ''));
            textareaRef.current?.focus();
          }
        } catch (err) {
          setAttachError(err instanceof Error ? err.message : 'Voice transcription failed.');
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setAttachError('Microphone access was denied or is unavailable.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const activeHint =
    toolPreset !== 'auto'
      ? TOOL_TOGGLES.find((t) => t.id === toolPreset)?.hint || ''
      : MODE_OPTIONS.find((m) => m.id === mode)?.hint || '';

  return (
    <div className="shrink-0 px-3 sm:px-6 pb-2.5 sm:pb-3.5 pt-1.5 bg-[var(--clavion-bg)]">
      <div className="max-w-[760px] mx-auto space-y-1.5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          style={{ boxShadow: 'var(--clavion-shadow)' }}
          className={`relative rounded-2xl border transition-colors duration-150 bg-[var(--clavion-surface)] ${
            dragging
              ? 'border-[var(--clavion-accent)] bg-[var(--clavion-surface-subtle)]'
              : 'border-[var(--clavion-border)] focus-within:border-[var(--clavion-border-strong)]'
          }`}
        >
          {dragging && (
            <div className="absolute inset-0 z-10 rounded-2xl flex items-center justify-center gap-2 bg-[var(--clavion-surface-elevated)] text-sm font-medium text-[var(--clavion-accent-ink)] pointer-events-none">
              <Upload className="w-4 h-4" />
              <span>Drop images, PDFs, or code files to attach</span>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 px-3.5 pt-3">
              {attachments.map((att, idx) => (
                <div
                  key={`${att.name}_${idx}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] px-2.5 py-1.5 text-xs"
                >
                  {att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-md object-cover"
                    />
                  ) : (
                    <FileText className="w-4 h-4 text-[var(--clavion-ink-muted)] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="max-w-[140px] truncate text-[var(--clavion-ink)] font-medium leading-tight">
                      {att.name}
                    </div>
                    <div className="text-[10.5px] text-[var(--clavion-ink-subtle)] tabular-nums">
                      {formatBytes(att.size)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-1 rounded text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                    aria-label={`Remove ${att.name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="px-3.5 sm:px-4 pt-2.5 sm:pt-3 pb-1">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                transcribing
                  ? 'Transcribing voice input…'
                  : toolPreset === 'python'
                    ? 'Ask Clavion to compute, simulate, or verify with Python…'
                    : toolPreset === 'maps'
                      ? 'Ask about places, restaurants, routes, or local spots…'
                      : 'Ask Clavion anything, or drop files…'
              }
              rows={1}
              disabled={transcribing}
              aria-label="Message input"
              className="w-full resize-none bg-transparent text-[14.5px] sm:text-[15px] leading-relaxed text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none max-h-[200px]"
            />
          </div>

          <div
            data-testid="composer-toolbar"
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-1.5 px-2.5 sm:px-3 pb-2 sm:pb-2.5 pt-0.5"
          >
            <div className="flex items-center justify-between sm:justify-start gap-1 min-w-0">
              <div
                className="flex items-center justify-between sm:justify-start gap-0.5 w-full sm:w-auto shrink-0"
                role="radiogroup"
                aria-label="Intelligence mode"
              >
                {MODE_OPTIONS.map((option) => {
                  const active = mode === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onModeChange(option.id)}
                      title={option.hint}
                      className={`px-2 py-1.5 min-h-[32px] sm:min-h-[34px] rounded-lg text-[11.5px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                        active
                          ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                          : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)]'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <span
                className="hidden sm:inline-block h-4 w-px bg-[var(--clavion-border)] mx-0.5 shrink-0"
                aria-hidden="true"
              />

              <div
                className="hidden sm:flex items-center gap-0.5 shrink-0"
                aria-label="Grounding and compute tools"
              >
                {TOOL_TOGGLES.map((tool) => {
                  const Icon = tool.icon;
                  const active = toolPreset === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleTool(tool.id)}
                      title={tool.hint}
                      aria-label={tool.hint}
                      className={`inline-flex items-center gap-1 px-1.5 py-1.5 min-h-[34px] rounded-lg text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                        active
                          ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] border border-[var(--clavion-accent)]'
                          : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] border border-transparent'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-1 shrink-0">
              <div
                className="flex sm:hidden items-center gap-0.5 shrink-0"
                aria-label="Mobile grounding and compute tools"
              >
                {TOOL_TOGGLES.map((tool) => {
                  const Icon = tool.icon;
                  const active = toolPreset === tool.id;
                  const mobileLabel = tool.id === 'python' ? 'Py' : tool.label;
                  return (
                    <button
                      key={`m_${tool.id}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleTool(tool.id)}
                      title={tool.hint}
                      aria-label={tool.hint}
                      className={`inline-flex items-center gap-1 px-1.5 py-1 min-h-[32px] rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                        active
                          ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] border border-[var(--clavion-accent)]'
                          : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] border border-transparent'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{mobileLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.txt,.md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.go,.rs,.sql,.html,.css,.yaml,.yml"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={onOpenWorkbench}
                  className="p-1.5 min-w-[32px] min-h-[32px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                  aria-label="Open Clavion Intelligence Lab"
                  title="Intelligence Lab (JSON Extractor, Decision Scorer, Audio Overview)"
                >
                  <FlaskConical className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenLiveStudio}
                  className="p-1.5 min-w-[32px] min-h-[32px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-accent-ink)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                  aria-label="Open Clavion Live Studio"
                  title="Live Voice, Camera Vision & Translation"
                >
                  <Radio className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-1.5 min-w-[32px] min-h-[32px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                  aria-label="Attach image, PDF, or document"
                  title="Attach files"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={recording ? stopRecording : startRecording}
                  disabled={transcribing}
                  className={`inline-flex items-center justify-center gap-1.5 px-1.5 min-w-[32px] min-h-[32px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                    recording
                      ? 'bg-[var(--clavion-error-bg)] text-[var(--clavion-error-accent)]'
                      : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] hover:text-[var(--clavion-ink)]'
                  }`}
                  aria-label={recording ? 'Stop voice recording' : 'Start voice input'}
                  title={recording ? 'Stop recording' : 'Voice dictation'}
                >
                  {recording ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span className="tabular-nums">{recordSeconds}s</span>
                    </>
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    className="p-1.5 min-w-[32px] min-h-[32px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl bg-[var(--clavion-ink)] text-[var(--clavion-bg)] hover:opacity-90 transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                    aria-label="Stop generating"
                    title="Stop generating"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={(!text.trim() && attachments.length === 0) || transcribing}
                    className="p-1.5 min-w-[32px] min-h-[32px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:bg-[var(--clavion-surface-subtle)] text-[var(--clavion-accent-contrast)] disabled:text-[var(--clavion-ink-subtle)] transition-colors cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
                    aria-label="Send message"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="hidden sm:flex items-center justify-between gap-3 px-1.5 text-[11px] text-[var(--clavion-ink-subtle)]">
          <span className="truncate">{attachError ? '' : activeHint}</span>
          {attachError ? (
            <span className="text-[var(--clavion-error-accent)] truncate w-full text-right">
              {attachError}
            </span>
          ) : (
            <span className="whitespace-nowrap shrink-0">
              Enter to send · Shift+Enter for new line
            </span>
          )}
        </div>
        {attachError && (
          <div className="sm:hidden px-1.5 text-[11px] text-[var(--clavion-error-accent)] truncate">
            {attachError}
          </div>
        )}
      </div>
    </div>
  );
}
