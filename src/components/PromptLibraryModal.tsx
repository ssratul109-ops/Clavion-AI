import {
  ArrowLeft,
  Bookmark,
  Check,
  CopyPlus,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  deletePromptTemplateCloud,
  fetchPromptTemplates,
  generateRecordId,
  replacePromptTemplatesCloud,
  savePromptTemplateCloud,
} from '../lib/clavionStore';

export interface PromptTemplate {
  id: string;
  title: string;
  category: string;
  prompt: string;
}

const STORAGE_KEY = 'clavion_prompt_templates_v1';

const DEFAULT_TEMPLATES: PromptTemplate[] = [
  {
    id: 'tpl_yt_script',
    title: 'YouTube Viral Script',
    category: 'Content',
    prompt:
      'Write a high-retention YouTube script about [TOPIC]. Start with a bold 15-second hook, break it into fast-paced sections with visual cue suggestions, and end with a natural call to action.',
  },
  {
    id: 'tpl_bangla_blog',
    title: 'বাংলা আর্টিকেল',
    category: 'Writing',
    prompt:
      '[বিষয়] নিয়ে সহজ, স্বাভাবিক ও আকর্ষণীয় বাংলায় একটি পরিষ্কার আর্টিকেল লিখে দাও—শুরুতে ভালো হুক, ছোট প্যারাগ্রাফ, বুলেট পয়েন্ট আর শেষে সংক্ষিপ্ত উপসংহার দাও।',
  },
  {
    id: 'tpl_code_review',
    title: 'Code & Bug Review',
    category: 'Coding',
    prompt:
      'Review the code below for bugs, edge cases, performance bottlenecks, and security issues. Explain each finding simply and give me a cleaner fixed version:\n\n[PASTE CODE]',
  },
  {
    id: 'tpl_exec_summary',
    title: 'Quick Executive Summary',
    category: 'Work',
    prompt:
      'Summarize the text below into: (1) a 2-line TL;DR, (2) 5 key takeaways, and (3) concrete next steps:\n\n[PASTE TEXT]',
  },
  {
    id: 'tpl_client_email',
    title: 'Sharp Client Email',
    category: 'Work',
    prompt:
      'Write a warm, concise, and professional email to [RECIPIENT] about [GOAL]. Keep it clear, human, and free of corporate clichés.',
  },
  {
    id: 'tpl_flashcards',
    title: 'Study Flashcards',
    category: 'Learning',
    prompt:
      'Turn [TOPIC / NOTES] into 10 crisp Q&A study flashcards, from foundational to tricky exam questions, with a tiny memory tip under each answer.',
  },
];

function extractPlaceholders(prompt: string): string[] {
  const seen = new Set<string>();
  const matches = prompt.matchAll(/\[([^\]\n]{1,36})\]/g);
  for (const m of matches) {
    const token = m[1].trim();
    if (token && !seen.has(token)) {
      seen.add(token);
    }
  }
  return Array.from(seen);
}

function applyPlaceholderValues(prompt: string, values: Record<string, string>): string {
  return prompt.replace(/\[([^\]\n]{1,36})\]/g, (full, rawToken: string) => {
    const key = rawToken.trim();
    const replacement = values[key]?.trim();
    return replacement ? replacement : full;
  });
}

function loadTemplates(): PromptTemplate[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_TEMPLATES;
    const parsed = JSON.parse(raw) as PromptTemplate[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_TEMPLATES;
    return parsed;
  } catch {
    return DEFAULT_TEMPLATES;
  }
}

function saveTemplates(list: PromptTemplate[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

interface PromptLibraryModalProps {
  open: boolean;
  userId?: string | null;
  onClose: () => void;
  onInsert: (prompt: string) => void;
  onRunNow: (prompt: string) => void;
}

export function PromptLibraryModal({
  open,
  userId,
  onClose,
  onInsert,
  onRunNow,
}: PromptLibraryModalProps) {
  const [templates, setTemplates] = useState<PromptTemplate[]>(() =>
    typeof window !== 'undefined' ? loadTemplates() : DEFAULT_TEMPLATES,
  );
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [fillingTpl, setFillingTpl] = useState<PromptTemplate | null>(null);
  const [fillValues, setFillValues] = useState<Record<string, string>>({});
  const [fillIntent, setFillIntent] = useState<'run' | 'insert'>('run');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState('Writing');
  const [draftPrompt, setDraftPrompt] = useState('');
  const [cloudSynced, setCloudSynced] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const firstFillInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const flashNote = (msg: string) => {
    setStatusNote(msg);
    window.setTimeout(() => {
      setStatusNote((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  useEffect(() => {
    saveTemplates(templates);
  }, [templates]);

  useEffect(() => {
    if (!open || !userId) {
      setCloudSynced(false);
      return;
    }
    let active = true;
    fetchPromptTemplates(userId)
      .then((cloudList) => {
        if (!active) return;
        if (cloudList.length > 0) {
          setTemplates(cloudList);
        }
        setCloudSynced(true);
      })
      .catch(() => {
        if (active) setCloudSynced(false);
      });
    return () => {
      active = false;
    };
  }, [open, userId]);

  useEffect(() => {
    if (fillingTpl) {
      window.setTimeout(() => firstFillInputRef.current?.focus(), 20);
    }
  }, [fillingTpl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fillingTpl) {
          setFillingTpl(null);
        } else if (creating || editingId) {
          setCreating(false);
          setEditingId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, fillingTpl, creating, editingId, onClose]);

  const categories = useMemo(() => {
    const unique = new Set<string>(templates.map((t) => t.category.trim()).filter(Boolean));
    return ['All', ...Array.from(unique)];
  }, [templates]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (selectedCategory !== 'All' && t.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.prompt.toLowerCase().includes(q)
      );
    });
  }, [templates, query, selectedCategory]);

  if (!open) return null;

  const startCreate = () => {
    setFillingTpl(null);
    setEditingId(null);
    setDraftTitle('');
    setDraftCategory('Writing');
    setDraftPrompt('');
    setCreating(true);
  };

  const startEdit = (tpl: PromptTemplate) => {
    setFillingTpl(null);
    setCreating(false);
    setEditingId(tpl.id);
    setDraftTitle(tpl.title);
    setDraftCategory(tpl.category);
    setDraftPrompt(tpl.prompt);
  };

  const handleDuplicate = (tpl: PromptTemplate) => {
    const copy: PromptTemplate = {
      id: generateRecordId('tpl'),
      title: `${tpl.title} (Copy)`,
      category: tpl.category,
      prompt: tpl.prompt,
    };
    setTemplates((prev) => [copy, ...prev]);
    if (userId) {
      void savePromptTemplateCloud(userId, copy, true).catch(() => {});
    }
    flashNote('Duplicated prompt');
  };

  const handleUseTemplate = (tpl: PromptTemplate, intent: 'run' | 'insert') => {
    const placeholders = extractPlaceholders(tpl.prompt);
    if (placeholders.length === 0) {
      if (intent === 'run') onRunNow(tpl.prompt);
      else onInsert(tpl.prompt);
      onClose();
      return;
    }
    const initial: Record<string, string> = {};
    for (const p of placeholders) initial[p] = '';
    setFillValues(initial);
    setFillIntent(intent);
    setFillingTpl(tpl);
  };

  const handleSave = () => {
    const title = draftTitle.trim();
    const prompt = draftPrompt.trim();
    const category = draftCategory.trim() || 'General';
    if (!title || !prompt) return;

    if (editingId) {
      const updatedTpl: PromptTemplate = { id: editingId, title, category, prompt };
      setTemplates((prev) => prev.map((t) => (t.id === editingId ? updatedTpl : t)));
      setEditingId(null);
      if (userId) {
        void savePromptTemplateCloud(userId, updatedTpl, false).catch(() => {});
      }
      flashNote('Saved changes');
    } else {
      const next: PromptTemplate = {
        id: generateRecordId('tpl'),
        title,
        category,
        prompt,
      };
      setTemplates((prev) => [next, ...prev]);
      setCreating(false);
      if (userId) {
        void savePromptTemplateCloud(userId, next, true).catch(() => {});
      }
      flashNote('Prompt added');
    }
  };

  const handleDelete = (id: string) => {
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    if (editingId === id) setEditingId(null);
    if (userId) {
      void deletePromptTemplateCloud(id).catch(() => {});
    }
    flashNote('Deleted prompt');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(templates, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clavion-saved-prompts.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    flashNote('Exported JSON backup');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!Array.isArray(parsed)) {
        flashNote('Invalid JSON file');
        return;
      }
      const valid: PromptTemplate[] = parsed
        .filter(
          (item): item is { title: string; category?: string; prompt: string } =>
            Boolean(item && typeof item === 'object' && typeof (item as PromptTemplate).title === 'string' && typeof (item as PromptTemplate).prompt === 'string'),
        )
        .slice(0, 80)
        .map((item) => ({
          id: generateRecordId('tpl'),
          title: item.title.trim().slice(0, 80),
          category: (typeof item.category === 'string' && item.category.trim() ? item.category.trim() : 'General').slice(0, 32),
          prompt: item.prompt.trim().slice(0, 4000),
        }))
        .filter((item) => item.title && item.prompt);

      if (valid.length === 0) {
        flashNote('No valid prompts found');
        return;
      }
      const existingTitles = new Set(templates.map((t) => `${t.title.toLowerCase()}::${t.prompt.slice(0, 40)}`));
      const deduped = valid.filter((v) => !existingTitles.has(`${v.title.toLowerCase()}::${v.prompt.slice(0, 40)}`));
      if (deduped.length === 0) {
        flashNote('All prompts already exist');
        return;
      }
      setTemplates((prev) => [...deduped, ...prev]);
      if (userId) {
        for (const tpl of deduped) {
          void savePromptTemplateCloud(userId, tpl, true).catch(() => {});
        }
      }
      flashNote(`Imported ${deduped.length} ${deduped.length === 1 ? 'prompt' : 'prompts'}`);
    } catch {
      flashNote('Could not read JSON file');
    }
  };

  const handleResetDefaults = async () => {
    const oldIds = templates.map((t) => t.id);
    setTemplates(DEFAULT_TEMPLATES);
    setSelectedCategory('All');
    setQuery('');
    if (userId) {
      try {
        const replaced = await replacePromptTemplatesCloud(userId, oldIds, DEFAULT_TEMPLATES);
        setTemplates(replaced);
        setCloudSynced(true);
        flashNote('Restored & synced to cloud');
      } catch {
        flashNote('Restored locally');
      }
    } else {
      flashNote('Starter prompts restored');
    }
  };

  const activePlaceholders = fillingTpl ? extractPlaceholders(fillingTpl.prompt) : [];
  const resolvedFillPrompt = fillingTpl ? applyPlaceholderValues(fillingTpl.prompt, fillValues) : '';
  const allFilled = activePlaceholders.every((p) => Boolean(fillValues[p]?.trim()));

  return (
    <section
      className="flex-1 min-h-0 min-w-0 w-full flex flex-col bg-[var(--clavion-bg)] overflow-hidden"
      aria-label="Prompt workflows library"
    >
      <div className="flex-1 min-h-0 w-full flex flex-col overflow-hidden">
        <div className="px-4 sm:px-6 h-[52px] border-b border-[var(--clavion-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bookmark className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
            <div className="flex items-baseline gap-2 min-w-0">
              <h2 className="text-[15px] font-semibold text-[var(--clavion-ink)] truncate">
                Saved Prompts
              </h2>
              <p className="hidden sm:block text-xs text-[var(--clavion-ink-muted)] truncate">
                {userId && cloudSynced
                  ? 'Synced across your signed-in devices'
                  : 'One-click reusable workflows saved on this device'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!fillingTpl && !creating && !editingId && (
              <button
                type="button"
                onClick={startCreate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New prompt</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close saved prompts"
              className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg text-[13px] font-medium text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </div>

        {fillingTpl ? (
          <div className="overflow-y-auto flex-1">
            <div className="max-w-3xl mx-auto px-6 sm:px-10 py-8 space-y-6">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setFillingTpl(null)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to library</span>
              </button>
              <span className="text-[11px] text-[var(--clavion-ink-subtle)]">{fillingTpl.category}</span>
            </div>

            <div className="space-y-0.5">
              <h3 className="text-base font-semibold text-[var(--clavion-ink)]">{fillingTpl.title}</h3>
              <p className="text-xs text-[var(--clavion-ink-muted)]">
                Fill in the quick fields below — leave any blank to edit in chat.
              </p>
            </div>

            <div className="space-y-3">
              {activePlaceholders.map((token, idx) => {
                const isLarge = /code|text|notes|paste|script/i.test(token);
                return (
                  <div key={token} className="space-y-1">
                    <label className="text-xs font-medium text-[var(--clavion-ink)]">{token}</label>
                    {isLarge ? (
                      <textarea
                        ref={idx === 0 ? (el) => { firstFillInputRef.current = el; } : undefined}
                        rows={4}
                        value={fillValues[token] || ''}
                        onChange={(e) => setFillValues((prev) => ({ ...prev, [token]: e.target.value }))}
                        placeholder={`Enter ${token.toLowerCase()}…`}
                        className="w-full p-3 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                      />
                    ) : (
                      <input
                        ref={idx === 0 ? (el) => { firstFillInputRef.current = el; } : undefined}
                        type="text"
                        value={fillValues[token] || ''}
                        onChange={(e) => setFillValues((prev) => ({ ...prev, [token]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || activePlaceholders.length === 1)) {
                            e.preventDefault();
                            if (fillIntent === 'run') onRunNow(resolvedFillPrompt);
                            else onInsert(resolvedFillPrompt);
                            onClose();
                          }
                        }}
                        placeholder={`Enter ${token.toLowerCase()}…`}
                        className="w-full h-10 px-3 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-1">
              <div className="text-[11px] font-medium text-[var(--clavion-ink-subtle)]">Live preview</div>
              <p className="text-xs leading-relaxed text-[var(--clavion-ink-muted)] whitespace-pre-wrap">
                {resolvedFillPrompt}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onInsert(resolvedFillPrompt);
                  onClose();
                }}
                className="px-3.5 py-2 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
              >
                Insert in chat
              </button>
              <button
                type="button"
                onClick={() => {
                  onRunNow(resolvedFillPrompt);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{allFilled ? 'Run now' : 'Run as-is'}</span>
              </button>
            </div>
            </div>
          </div>
        ) : creating || editingId ? (
          <div className="overflow-y-auto flex-1">
            <div className="max-w-3xl mx-auto px-6 sm:px-10 py-8 space-y-6">
            <div className="text-sm font-semibold text-[var(--clavion-ink)]">
              {editingId ? 'Edit saved prompt' : 'Create a reusable prompt'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-medium text-[var(--clavion-ink-muted)]">Title</label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="e.g. Weekly Client Update"
                  className="w-full h-9 px-3 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--clavion-ink-muted)]">Folder</label>
                <input
                  type="text"
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value)}
                  placeholder="Writing"
                  className="w-full h-9 px-3 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--clavion-ink-muted)]">
                Prompt text (use [PLACEHOLDERS] for smart fill-in fields)
              </label>
              <textarea
                value={draftPrompt}
                onChange={(e) => setDraftPrompt(e.target.value)}
                rows={7}
                placeholder="Write a clear summary of [TOPIC]..."
                className="w-full p-3.5 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] text-sm leading-relaxed text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              {extractPlaceholders(draftPrompt).length > 0 && (
                <p className="text-[11px] text-[var(--clavion-ink-subtle)] pt-0.5">
                  Detected fields: {extractPlaceholders(draftPrompt).join(' · ')}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setEditingId(null);
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!draftTitle.trim() || !draftPrompt.trim()}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-45 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save prompt</span>
              </button>
            </div>
            </div>
          </div>
        ) : (
          <>
            <div className="border-b border-[var(--clavion-border)] shrink-0">
              <div className="max-w-4xl mx-auto px-6 sm:px-10 py-5 space-y-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search saved prompts…"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                        : 'text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] hover:text-[var(--clavion-ink)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              <div className="max-w-4xl mx-auto px-6 sm:px-10 py-8 space-y-4">
              {filtered.length === 0 ? (
                <div className="py-20 text-center space-y-2.5">
                  <p className="text-xs text-[var(--clavion-ink-muted)]">No matching saved prompts.</p>
                  <button
                    type="button"
                    onClick={startCreate}
                    className="text-xs font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                  >
                    Create one now
                  </button>
                </div>
              ) : (
                filtered.map((tpl) => {
                  const fields = extractPlaceholders(tpl.prompt);
                  return (
                    <div
                      key={tpl.id}
                      className="group rounded-2xl border border-[var(--clavion-border)] hover:border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] p-5 space-y-3 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)] truncate">
                            {tpl.title}
                          </div>
                          <div className="text-[11px] text-[var(--clavion-ink-subtle)] mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span>{tpl.category}</span>
                            {fields.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {fields.length} {fields.length === 1 ? 'field' : 'fields'}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDuplicate(tpl)}
                            aria-label={`Duplicate ${tpl.title}`}
                            title="Duplicate"
                            className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(tpl)}
                            aria-label={`Edit ${tpl.title}`}
                            title="Edit"
                            className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(tpl.id)}
                            aria-label={`Delete ${tpl.title}`}
                            title="Delete"
                            className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-error-accent)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-2 whitespace-pre-wrap">
                        {tpl.prompt}
                      </p>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleUseTemplate(tpl, 'insert')}
                          className="px-3 py-1.5 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] hover:border-[var(--clavion-accent)] text-[11.5px] font-medium text-[var(--clavion-ink)] cursor-pointer whitespace-nowrap"
                        >
                          {fields.length > 0 ? 'Fill & insert' : 'Insert in chat'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUseTemplate(tpl, 'run')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent-soft)] hover:bg-[var(--clavion-accent)] text-[var(--clavion-accent-ink)] hover:text-[var(--clavion-accent-contrast)] text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Send className="w-3 h-3" />
                          <span>{fields.length > 0 ? 'Fill & run' : 'Run now'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
              </div>
            </div>

            <div className="border-t border-[var(--clavion-border)] bg-[var(--clavion-rail)] shrink-0">
              <div className="max-w-4xl mx-auto px-6 sm:px-10 py-3.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--clavion-ink-subtle)]">
              <span className="tabular-nums">
                {statusNote || `${templates.length} saved workflows`}
              </span>
              <div className="flex items-center gap-3">
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleImportJson(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center gap-1 hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>Import</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1 hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Export</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleResetDefaults()}
                  className="inline-flex items-center gap-1 hover:text-[var(--clavion-ink)] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restore starters</span>
                </button>
              </div>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
