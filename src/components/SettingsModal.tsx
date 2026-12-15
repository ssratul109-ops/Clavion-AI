import { Check, Monitor, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { IntelligenceMode, ThemePreference, VoiceCatalogItem } from '../types/clavion';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  theme: ThemePreference;
  defaultMode: IntelligenceMode;
  customInstructions: string;
  memoryEnabled: boolean;
  voiceName: string;
  onSave: (settings: {
    theme: ThemePreference;
    defaultMode: IntelligenceMode;
    customInstructions: string;
    memoryEnabled: boolean;
    voiceName: string;
  }) => Promise<void>;
}

const FALLBACK_VOICES: VoiceCatalogItem[] = [
  { id: 'Kore', display_name: 'Kore' },
  { id: 'Puck', display_name: 'Puck' },
  { id: 'Charon', display_name: 'Charon' },
  { id: 'Fenrir', display_name: 'Fenrir' },
  { id: 'Zephyr', display_name: 'Zephyr' },
];

interface ThemeCardOption {
  id: Exclude<ThemePreference, 'system'>;
  name: string;
  subtitle: string;
  bg: string;
  rail: string;
  surface: string;
  border: string;
  ink: string;
  muted: string;
  accent: string;
}

const THEME_PREVIEWS: ThemeCardOption[] = [
  {
    id: 'dark',
    name: 'The Unknown',
    subtitle: 'Midnight void & crimson',
    bg: '#050507',
    rail: '#0B0A10',
    surface: '#12101C',
    border: '#2B253B',
    ink: '#E4E1E9',
    muted: '#A9A3B8',
    accent: '#7654B8',
  },
  {
    id: 'light',
    name: 'Classic Light',
    subtitle: 'Warm ivory & cobalt',
    bg: '#FAF8F4',
    rail: '#F3F0EA',
    surface: '#FFFFFF',
    border: '#E5E0D6',
    ink: '#191B22',
    muted: '#7B8190',
    accent: '#254EDB',
  },
  {
    id: 'golden',
    name: 'Golden Light',
    subtitle: 'Warm gold & cream',
    bg: '#F4E3B5',
    rail: '#EBD49B',
    surface: '#FFF8E8',
    border: '#DCC58E',
    ink: '#493414',
    muted: '#927C58',
    accent: '#A77B27',
  },
];

export function SettingsModal({
  open,
  onClose,
  theme,
  defaultMode,
  customInstructions,
  memoryEnabled,
  voiceName,
  onSave,
}: SettingsModalProps) {
  const [draftTheme, setDraftTheme] = useState<ThemePreference>(theme);
  const [draftMode, setDraftMode] = useState<IntelligenceMode>(defaultMode);
  const [draftInstructions, setDraftInstructions] = useState(customInstructions);
  const [draftMemoryEnabled, setDraftMemoryEnabled] = useState(memoryEnabled);
  const [draftVoice, setDraftVoice] = useState(voiceName);
  const [voices, setVoices] = useState<VoiceCatalogItem[]>(FALLBACK_VOICES);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftTheme(theme);
      setDraftMode(defaultMode);
      setDraftInstructions(customInstructions);
      setDraftMemoryEnabled(memoryEnabled);
      setDraftVoice(voiceName);

      let active = true;
      fetch('/api/audio/voices')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { voices?: VoiceCatalogItem[] } | null) => {
          if (active && data?.voices && data.voices.length > 0) {
            setVoices(data.voices);
            const matched = data.voices.find(
              (v) => v.id.toLowerCase() === voiceName.toLowerCase(),
            );
            if (matched) setDraftVoice(matched.id);
          }
        })
        .catch(() => {
          // Keep core preset voices
        });
      return () => {
        active = false;
      };
    }
  }, [open, theme, defaultMode, customInstructions, memoryEnabled, voiceName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await onSave({
        theme: draftTheme,
        defaultMode: draftMode,
        customInstructions: draftInstructions.slice(0, 2000),
        memoryEnabled: draftMemoryEnabled,
        voiceName: draftVoice,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full max-w-lg rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--clavion-border)]">
          <h2
            id="settings-modal-title"
            className="font-display text-lg font-semibold text-[var(--clavion-ink)]"
          >
            Workspace Preferences
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
            aria-label="Close preferences"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-[var(--clavion-ink-muted)]">
                Appearance Theme
              </label>
              <button
                type="button"
                onClick={() => setDraftTheme('system')}
                aria-pressed={draftTheme === 'system'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium border transition-colors cursor-pointer ${
                  draftTheme === 'system'
                    ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                    : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <Monitor className="w-3 h-3" />
                <span>Match system</span>
              </button>
            </div>

            <div
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
              role="radiogroup"
              aria-label="Color theme options"
            >
              {THEME_PREVIEWS.map((opt) => {
                const selected = draftTheme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    data-theme-option={opt.id}
                    onClick={() => setDraftTheme(opt.id)}
                    className={`group text-left rounded-xl p-2.5 border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] ${
                      selected
                        ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
                        : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)]'
                    }`}
                  >
                    <div
                      className="h-14 w-full rounded-lg border overflow-hidden flex mb-2.5"
                      style={{ backgroundColor: opt.bg, borderColor: opt.border }}
                      aria-hidden="true"
                    >
                      <div
                        className="w-5 h-full border-r flex flex-col gap-1 p-1"
                        style={{ backgroundColor: opt.rail, borderColor: opt.border }}
                      >
                        <div className="h-1 w-full rounded-xs" style={{ backgroundColor: opt.ink, opacity: 0.65 }} />
                        <div className="h-1 w-2.5 rounded-xs" style={{ backgroundColor: opt.muted, opacity: 0.55 }} />
                      </div>
                      <div className="flex-1 p-1.5 flex flex-col justify-between">
                        <div className="space-y-1">
                          <div className="h-1.5 w-10 rounded-xs" style={{ backgroundColor: opt.ink }} />
                          <div className="h-1 w-14 rounded-xs" style={{ backgroundColor: opt.muted, opacity: 0.7 }} />
                        </div>
                        <div
                          className="h-4 w-full rounded border flex items-center justify-between px-1.5"
                          style={{ backgroundColor: opt.surface, borderColor: opt.border }}
                        >
                          <div className="h-1 w-7 rounded-xs" style={{ backgroundColor: opt.muted, opacity: 0.65 }} />
                          <div className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: opt.accent }} />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-[var(--clavion-ink)] truncate">
                        {opt.name}
                      </span>
                      {selected && (
                        <Check className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)] shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--clavion-ink-muted)] truncate mt-0.5">
                      {opt.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="default-mode-select"
                className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
              >
                Default Intelligence Mode
              </label>
              <select
                id="default-mode-select"
                value={draftMode}
                onChange={(e) => setDraftMode(e.target.value as IntelligenceMode)}
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              >
                <option value="auto">Auto</option>
                <option value="deep_think">Deep Think</option>
                <option value="research">Research</option>
                <option value="expert">Expert</option>
                <option value="creative">Creative</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="voice-select"
                className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
              >
                Read-Aloud &amp; Live Voice ({voices.length})
              </label>
              <select
                id="voice-select"
                value={draftVoice}
                onChange={(e) => setDraftVoice(e.target.value)}
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.display_name}
                    {v.gender ? ` · ${v.gender}` : ''}
                    {v.accent ? ` (${v.accent})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 py-3 border-y border-[var(--clavion-border)]">
            <div>
              <div className="text-sm font-medium text-[var(--clavion-ink)]">
                Long-Term Memory
              </div>
              <div className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
                Include approved memories and suggest new ones during chat.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draftMemoryEnabled}
              onClick={() => setDraftMemoryEnabled((prev) => !prev)}
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                draftMemoryEnabled ? 'bg-[var(--clavion-accent)]' : 'bg-[var(--clavion-border-strong)]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-[var(--clavion-accent-contrast)] transition-transform ${
                  draftMemoryEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="custom-instructions"
              className="block text-xs font-medium text-[var(--clavion-ink-muted)]"
            >
              Custom Instructions
            </label>
            <textarea
              id="custom-instructions"
              value={draftInstructions}
              onChange={(e) => setDraftInstructions(e.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="Describe your preferred tone, domain expertise, formatting rules, or constraints..."
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-sm text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
            <div className="text-right text-[11px] text-[var(--clavion-ink-subtle)] tabular-nums">
              {draftInstructions.length} / 2000
            </div>
          </div>

          <PWAInstallButton variant="settings" />
        </div>

        <div className="px-6 py-4 border-t border-[var(--clavion-border)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] whitespace-nowrap transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={saving}
            className="px-4 py-2 rounded-xl text-sm font-medium bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] disabled:opacity-60 whitespace-nowrap transition-colors cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save preferences'}
          </button>
        </div>
      </div>
    </div>
  );
}
