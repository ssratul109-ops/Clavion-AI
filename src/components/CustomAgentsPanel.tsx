import {
  Check,
  Copy,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  AGENTS_UPDATED_EVENT,
  loadActiveAgentId,
  loadCustomAgents,
  removeCustomAgent,
  setActiveAgentId,
  STARTER_AGENT_TEMPLATES,
  syncCustomAgentsFromCloud,
  upsertCustomAgent,
  type CustomAgent,
} from '../lib/agentStore';
import { ALL_CLAVION_PLUGINS } from '../data/freePlugins';
import { auth } from '../lib/firebase';
import { pinPluginToComposer } from '../lib/pluginStore';
import type { ClavionEngineId, IntelligenceMode } from '../types/clavion';
import { PluginBrandLogo } from './PluginBrandLogo';

const EMOJI_CHOICES = ['🎨', '💼', '📈', '🛠️', '🎬', '🧠', '📚', '✍️', '🚀', '🔬', '🎯', '💡'];
const MODE_CHOICES: Array<{ id: IntelligenceMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'deep_think', label: 'Deep Think' },
  { id: 'research', label: 'Research' },
  { id: 'expert', label: 'Expert' },
  { id: 'creative', label: 'Creative' },
  { id: 'study', label: 'Study & Learn' },
];
const MODEL_CHOICES: Array<{ id: ClavionEngineId; label: string }> = [
  { id: 'auto', label: 'Clavion (Auto)' },
  { id: 'gemini-helium', label: 'Gemini Helium' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite' },
  { id: 'gemma-4-26b-a4b-it', label: 'Gemma 4 26B' },
];

const QUICK_PLUGINS = ['eco_canva', 'eco_google_drive', 'eco_gmail', 'eco_google_calendar', 'eco_figma', 'eco_github', 'eco_notion'];

interface CustomAgentsPanelProps {
  onActivateAgent?: (agent: CustomAgent, useStarterPrompt?: boolean) => void;
}

export function CustomAgentsPanel({ onActivateAgent }: CustomAgentsPanelProps) {
  const [agents, setAgents] = useState<CustomAgent[]>(() => loadCustomAgents());
  const [activeId, setActiveId] = useState<string | null>(() => loadActiveAgentId());
  const [editing, setEditing] = useState<Partial<CustomAgent> | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const sync = () => {
      setAgents(loadCustomAgents());
      setActiveId(loadActiveAgentId());
    };
    window.addEventListener(AGENTS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    const uid = auth.currentUser?.uid;
    if (uid) {
      void syncCustomAgentsFromCloud(uid).then((list) => setAgents(list));
    }
    return () => {
      window.removeEventListener(AGENTS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const pluginMap = new Map(ALL_CLAVION_PLUGINS.map((p) => [p.id, p]));

  const startNew = () => {
    setEditing({
      name: '',
      role: '',
      emoji: '✨',
      instructions: '',
      defaultMode: 'auto',
      defaultModel: 'auto',
      pinnedPluginIds: [],
      starterPrompt: '',
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name?.trim()) return;
    setSaving(true);
    try {
      await upsertCustomAgent({
        id: editing.id,
        name: editing.name,
        role: editing.role || '',
        emoji: editing.emoji || '✨',
        instructions: editing.instructions || '',
        defaultMode: editing.defaultMode || 'auto',
        defaultModel: editing.defaultModel || 'auto',
        pinnedPluginIds: editing.pinnedPluginIds || [],
        starterPrompt: editing.starterPrompt || '',
      });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const handleActivate = (agent: CustomAgent, useStarter = false) => {
    setActiveAgentId(agent.id);
    for (const pid of agent.pinnedPluginIds) {
      pinPluginToComposer(pid);
    }
    onActivateAgent?.(agent, useStarter);
  };

  const togglePlugin = (pid: string) => {
    if (!editing) return;
    const curr = editing.pinnedPluginIds || [];
    const next = curr.includes(pid) ? curr.filter((x) => x !== pid) : [...curr, pid].slice(0, 6);
    setEditing({ ...editing, pinnedPluginIds: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--clavion-ink)]">Custom AI Agents</h3>
          <p className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
            Save specialist assistants with custom rules, default model, thinking mode, and pinned plugins.
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Agent</span>
        </button>
      </div>

      {editing && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-2xl border border-[var(--clavion-accent)]/45 bg-[var(--clavion-surface)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-[var(--clavion-ink)]">
              {editing.id ? 'Edit Agent' : 'Create Custom Agent'}
            </div>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1 rounded-lg text-[var(--clavion-ink-subtle)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--clavion-ink-muted)]">Agent Name</span>
              <input
                type="text"
                required
                maxLength={60}
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g. Thumbnail Strategist"
                className="w-full h-9 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--clavion-ink-muted)]">Short Role</span>
              <input
                type="text"
                maxLength={140}
                value={editing.role || ''}
                onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                placeholder="e.g. High-CTR titles & Canva layouts"
                className="w-full h-9 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--clavion-ink-muted)]">Icon</span>
            <div className="flex flex-wrap gap-1.5">
              {EMOJI_CHOICES.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEditing({ ...editing, emoji: em })}
                  className={`w-9 h-9 rounded-xl border text-base cursor-pointer transition-colors ${
                    editing.emoji === em
                      ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
                      : 'border-[var(--clavion-border)] bg-[var(--clavion-bg)] hover:bg-[var(--clavion-surface-hover)]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-[var(--clavion-ink-muted)]">Instructions / Behavior</span>
            <textarea
              rows={4}
              maxLength={4000}
              value={editing.instructions || ''}
              onChange={(e) => setEditing({ ...editing, instructions: e.target.value })}
              placeholder="Tell this agent how to think, format answers, tone, rules, and constraints…"
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--clavion-ink-muted)]">Default Thinking Mode</span>
              <select
                value={editing.defaultMode || 'auto'}
                onChange={(e) =>
                  setEditing({ ...editing, defaultMode: e.target.value as IntelligenceMode })
                }
                className="w-full h-9 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
              >
                {MODE_CHOICES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--clavion-ink-muted)]">Default AI Model</span>
              <select
                value={editing.defaultModel || 'auto'}
                onChange={(e) =>
                  setEditing({ ...editing, defaultModel: e.target.value as ClavionEngineId })
                }
                className="w-full h-9 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
              >
                {MODEL_CHOICES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--clavion-ink-muted)]">Auto-pin Plugins</span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PLUGINS.map((pid) => {
                const plugin = pluginMap.get(pid);
                if (!plugin) return null;
                const selected = (editing.pinnedPluginIds || []).includes(pid);
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => togglePlugin(pid)}
                    className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full border text-xs font-medium cursor-pointer transition-colors ${
                      selected
                        ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                        : 'border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                    }`}
                  >
                    <PluginBrandLogo plugin={plugin} size="xs" />
                    <span>{plugin.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-[var(--clavion-ink-muted)]">Starter Prompt (optional)</span>
            <input
              type="text"
              maxLength={500}
              value={editing.starterPrompt || ''}
              onChange={(e) => setEditing({ ...editing, starterPrompt: e.target.value })}
              placeholder="e.g. Design a clean LinkedIn carousel outline for: "
              className="w-full h-9 px-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3.5 h-9 rounded-xl text-xs text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !editing.name?.trim()}
              className="px-4 h-9 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save Agent'}
            </button>
          </div>
        </form>
      )}

      {/* Saved Agents Grid */}
      {agents.length > 0 ? (
        <div className="space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-subtle)]">
            Your Saved Agents ({agents.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {agents.map((agent) => {
              const isActive = activeId === agent.id;
              return (
                <div
                  key={agent.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isActive
                      ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]/35'
                      : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] flex items-center justify-center text-lg shrink-0">
                          {agent.emoji}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--clavion-ink)] truncate">
                            {agent.name}
                          </div>
                          <div className="text-[11.5px] text-[var(--clavion-ink-muted)] truncate">
                            {agent.role || 'Custom specialist'}
                          </div>
                        </div>
                      </div>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-[10px] font-semibold shrink-0">
                          <Check className="w-2.5 h-2.5" />
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[11.5px] text-[var(--clavion-ink-subtle)] line-clamp-2 leading-relaxed">
                      {agent.instructions || 'No custom instructions set yet.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--clavion-border)]/70">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => (isActive ? setActiveAgentId(null) : handleActivate(agent, Boolean(agent.starterPrompt)))}
                        className={`inline-flex items-center gap-1 px-3 h-7 rounded-lg text-[11.5px] font-semibold cursor-pointer ${
                          isActive
                            ? 'border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)]'
                            : 'bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)]'
                        }`}
                      >
                        <Play className="w-3 h-3" />
                        <span>{isActive ? 'Deactivate' : 'Use Agent'}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditing(agent)}
                        className="p-1.5 rounded-lg text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] cursor-pointer"
                        title="Edit agent"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void upsertCustomAgent({
                            name: `${agent.name} Copy`,
                            role: agent.role,
                            emoji: agent.emoji,
                            instructions: agent.instructions,
                            defaultMode: agent.defaultMode,
                            defaultModel: agent.defaultModel,
                            pinnedPluginIds: agent.pinnedPluginIds,
                            starterPrompt: agent.starterPrompt,
                          })
                        }
                        className="p-1.5 rounded-lg text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)] cursor-pointer"
                        title="Duplicate agent"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeCustomAgent(agent.id)}
                        className="p-1.5 rounded-lg text-[var(--clavion-ink-muted)] hover:bg-rose-500/12 hover:text-rose-500 cursor-pointer"
                        title="Delete agent"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Starter Templates */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-subtle)]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Quick-Start Templates</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {STARTER_AGENT_TEMPLATES.map((tpl) => (
            <div
              key={tpl.name}
              className="rounded-2xl border border-dashed border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] p-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] flex items-center justify-center text-lg shrink-0">
                  {tpl.emoji}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--clavion-ink)] truncate">{tpl.name}</div>
                  <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate">{tpl.role}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void upsertCustomAgent(tpl).then((saved) => handleActivate(saved, false))}
                className="px-3 h-7 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-[11.5px] font-medium text-[var(--clavion-ink)] shrink-0 cursor-pointer"
              >
                Add &amp; Use
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
