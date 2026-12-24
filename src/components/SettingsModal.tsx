import { Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { IntelligenceMode, ThemePreference, VoiceCatalogItem } from '../types/clavion';
import { fetchVoiceCatalogCached } from '../lib/voiceCatalog';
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
  id: ThemePreference;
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
    name: 'Studio Dark',
    subtitle: 'Velvet charcoal matte slate',
    bg: '#1B1C20',
    rail: '#141518',
    surface: '#24252A',
    border: '#34353C',
    ink: '#ECECEC',
    muted: '#B4B4BC',
    accent: '#3B82F6',
  },
  {
    id: 'light',
    name: 'Studio Light',
    subtitle: 'Crisp white & soft stone rail',
    bg: '#FFFFFF',
    rail: '#F7F7F8',
    surface: '#FFFFFF',
    border: '#E5E7EB',
    ink: '#0D0D0D',
    muted: '#52525B',
    accent: '#2563EB',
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
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraftTheme(theme);
      setDraftMode(defaultMode);
      setDraftInstructions(customInstructions);
      setDraftMemoryEnabled(memoryEnabled);
      setDraftVoice(voiceName);
      setSaveError(null);

      let active = true;
      void fetchVoiceCatalogCached().then((catalog) => {
        if (!active || !catalog) return;
        setVoices(catalog.voices);
        setDraftVoice((current) => {
          const matched = catalog.voices.find(
            (v) => v.id.toLowerCase() === current.toLowerCase(),
          );
          return matched ? matched.id : current;
        });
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
    setSaveError(null);
    try {
      await onSave({
        theme: draftTheme,
        defaultMode: draftMode,
        customInstructions: draftInstructions.slice(0, 2000),
        memoryEnabled: draftMemoryEnabled,
        voiceName: draftVoice,
      });
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save preferences right now.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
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
            <label className="block text-xs font-medium text-[var(--clavion-ink-muted)]">
              Appearance Theme
            </label>

            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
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

          {saveError && (
            <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] px-3.5 py-2.5 text-xs text-[var(--clavion-error-ink)]">
              {saveError}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--clavion-border)] bg-[var(--clavion-rail)]/60 flex items-center justify-end gap-2">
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
