import {
  AlertTriangle,
  Check,
  Download,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { MemoryCategory, MemoryItemRecord } from '../types/clavion';
import { authFetch } from '../lib/adminApi';
import {
  checkMemoryConflictRemote,
  exportMemoriesBackupJson,
  parseMemoriesBackupJson,
  type MemoryConflictResult,
} from '../lib/memoryConflict';
import { downloadTextFile } from '../lib/projectBackup';

const CATEGORIES: Array<{ id: MemoryCategory; label: string }> = [
  { id: 'preference', label: 'Preference' },
  { id: 'project', label: 'Project' },
  { id: 'style', label: 'Style' },
  { id: 'fact', label: 'Fact' },
];

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

interface MemoryModalProps {
  open: boolean;
  onClose: () => void;
  memories: MemoryItemRecord[];
  memoryEnabled: boolean;
  isSignedIn: boolean;
  onAddMemory: (content: string, category: MemoryCategory) => Promise<void>;
  onUpdateMemory: (
    id: string,
    updates: { content?: string; category?: MemoryCategory; active?: boolean },
  ) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onImportMemories?: (
    items: Array<{ content: string; category: MemoryCategory; active: boolean }>,
  ) => Promise<number>;
}

export function MemoryModal({
  open,
  onClose,
  memories,
  memoryEnabled,
  isSignedIn,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onImportMemories,
}: MemoryModalProps) {
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('preference');
  const [filterCategory, setFilterCategory] = useState<'all' | MemoryCategory>('all');
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [pendingConflict, setPendingConflict] = useState<{
    content: string;
    category: MemoryCategory;
    conflict: MemoryConflictResult;
  } | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [semanticQuery, setSemanticQuery] = useState('');
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [semanticScores, setSemanticScores] = useState<Record<string, number> | null>(null);
  const [semanticError, setSemanticError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const baseMemories =
    filterCategory === 'all'
      ? memories
      : memories.filter((m) => m.category === filterCategory);

  const visibleMemories = semanticScores
    ? [...baseMemories].sort((a, b) => (semanticScores[b.id] ?? 0) - (semanticScores[a.id] ?? 0))
    : baseMemories;

  const handleSemanticSearch = async () => {
    const q = semanticQuery.trim();
    if (!q) {
      setSemanticScores(null);
      return;
    }
    if (memories.length === 0) return;

    setSemanticError(null);
    setSemanticLoading(true);
    try {
      const targetMemories = memories.slice(0, 60);
      const res = await authFetch('/api/embeddings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texts: [q, ...targetMemories.map((m) => m.content)],
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { embeddings?: number[][]; error?: string };
      if (!res.ok || !data.embeddings || data.embeddings.length < 2) {
        throw new Error(data.error || 'Semantic search failed.');
      }
      const queryVec = data.embeddings[0];
      const scores: Record<string, number> = {};
      targetMemories.forEach((m, idx) => {
        const vec = data.embeddings![idx + 1] ?? [];
        scores[m.id] = cosineSimilarity(queryVec, vec);
      });
      setSemanticScores(scores);
    } catch (err) {
      setSemanticError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setSemanticLoading(false);
    }
  };

  const handleAdd = async (forceKeepBoth = false) => {
    const trimmed = newContent.trim();
    if (!trimmed) return;
    setBackupNotice(null);

    setSaving(true);
    try {
      if (!forceKeepBoth && memories.length > 0) {
        const check = await checkMemoryConflictRemote(memories, trimmed, newCategory, authFetch);
        if (check.isDuplicate) {
          setBackupNotice('This memory (or its equivalent in another language) is already saved.');
          return;
        }
        if (check.conflict) {
          setPendingConflict({ content: trimmed, category: newCategory, conflict: check.conflict });
          return;
        }
      }

      await onAddMemory(trimmed, newCategory);
      setNewContent('');
      setPendingConflict(null);
    } finally {
      setSaving(false);
    }
  };

  const handleReplaceConflict = async () => {
    if (!pendingConflict) return;
    setSaving(true);
    try {
      await onUpdateMemory(pendingConflict.conflict.existing.id, {
        content: pendingConflict.content,
        category: pendingConflict.category,
        active: true,
      });
      setNewContent('');
      setPendingConflict(null);
      setBackupNotice('Updated existing memory.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = () => {
    const json = exportMemoriesBackupJson(memories);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(json, `clavion-memories-${stamp}.json`, 'application/json;charset=utf-8');
    setBackupNotice(`Exported ${memories.length} memories to JSON backup.`);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupNotice(null);
    try {
      const raw = await file.text();
      const parsed = parseMemoriesBackupJson(raw, memories);
      if (parsed.error) {
        setBackupNotice(parsed.error);
        return;
      }
      if (parsed.items.length === 0) {
        setBackupNotice(
          parsed.skippedDuplicates > 0
            ? `All ${parsed.skippedDuplicates} memories in that file are already saved.`
            : 'No valid memories found in that file.',
        );
        return;
      }
      if (onImportMemories) {
        const added = await onImportMemories(parsed.items);
        setBackupNotice(
          `Restored ${added} memories${parsed.skippedDuplicates > 0 ? ` (${parsed.skippedDuplicates} duplicates skipped)` : ''}.`,
        );
      } else {
        for (const item of parsed.items) {
          await onAddMemory(item.content, item.category);
        }
        setBackupNotice(`Restored ${parsed.items.length} memories.`);
      }
    } catch {
      setBackupNotice('Unable to read backup file.');
    }
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    await onUpdateMemory(id, { content: trimmed });
    setEditingId(null);
  };

  return (
    <section
      className="flex-1 min-h-0 min-w-0 w-full flex flex-col bg-[var(--clavion-bg)] overflow-hidden"
      aria-labelledby="memory-modal-title"
    >
      <div className="flex-1 min-h-0 w-full flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 h-[52px] border-b border-[var(--clavion-border)] shrink-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <h2
              id="memory-modal-title"
              className="text-[15px] font-semibold text-[var(--clavion-ink)] tracking-tight shrink-0"
            >
              Memory
            </h2>
            <p className="hidden sm:block text-xs text-[var(--clavion-ink-muted)] truncate">
              {memoryEnabled
                ? 'Active memories guide new responses.'
                : 'Memory retrieval is paused in Preferences.'}{' '}
              {!isSignedIn && '· Sign in to persist across devices.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg text-[13px] font-medium text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer shrink-0"
            aria-label="Close memory manager"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>

        <div className="border-b border-[var(--clavion-border)] bg-[var(--clavion-bg)]">
          <div className="max-w-3xl mx-auto px-6 sm:px-10 py-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAdd();
              }}
              maxLength={600}
              placeholder="e.g., Prefer concise TypeScript examples with strict types"
              className="flex-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2.5 text-sm text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
              aria-label="Memory category"
              className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleAdd()}
              disabled={saving || !newContent.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>

          {memories.length > 0 && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={semanticQuery}
                onChange={(e) => {
                  setSemanticQuery(e.target.value);
                  if (!e.target.value.trim()) setSemanticScores(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSemanticSearch();
                }}
                placeholder="Search memories by meaning…"
                className="flex-1 min-w-0 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <button
                type="button"
                disabled={semanticLoading || !semanticQuery.trim()}
                onClick={() => void handleSemanticSearch()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] disabled:opacity-50 text-xs font-medium text-[var(--clavion-ink)] cursor-pointer whitespace-nowrap"
              >
                {semanticLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                )}
                <span>Match</span>
              </button>
            </div>
          )}

          {semanticError && (
            <div className="text-xs text-[var(--clavion-error-accent)]">{semanticError}</div>
          )}

          {pendingConflict && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--clavion-warning-border)] bg-[var(--clavion-warning-bg)] px-3.5 py-3 space-y-2 text-xs text-[var(--clavion-warning-ink)]"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <div className="font-semibold">
                    Possible update detected · {pendingConflict.conflict.reason}
                  </div>
                  <div className="opacity-90 break-words">
                    <span className="font-medium">Existing:</span>{' '}
                    {pendingConflict.conflict.existing.content}
                  </div>
                  <div className="opacity-90 break-words">
                    <span className="font-medium">New:</span> {pendingConflict.content}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingConflict(null)}
                  className="px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleAdd(true)}
                  className="px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium border border-current/25 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  Keep both
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleReplaceConflict()}
                  className="px-3 py-1.5 rounded-lg text-[11.5px] font-medium bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] hover:bg-[var(--clavion-accent-hover)] cursor-pointer"
                >
                  Update old
                </button>
              </div>
            </div>
          )}

          {backupNotice && (
            <div className="text-xs text-[var(--clavion-accent-ink)] px-0.5">{backupNotice}</div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1 max-w-full overflow-x-auto no-scrollbar">
              {([{ id: 'all', label: 'All' }, ...CATEGORIES] as const).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilterCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    filterCategory === cat.id
                      ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)]'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={memories.length === 0}
                onClick={handleExportBackup}
                title="Export all memories as JSON backup"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface)] disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                title="Restore memories from JSON backup"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import</span>
              </button>
            </div>
          </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-6 sm:px-10 py-4 divide-y divide-[var(--clavion-border)]">
          {visibleMemories.length === 0 ? (
            <div className="py-20 text-center text-sm text-[var(--clavion-ink-muted)]">
              {memories.length === 0
                ? 'No saved memories yet. Add a preference or approve a suggestion during chat.'
                : 'No memories in this category.'}
            </div>
          ) : (
            visibleMemories.map((mem) => {
              const sim = semanticScores?.[mem.id];
              return (
                <div
                  key={mem.id}
                  className="py-5 flex items-start justify-between gap-4 hover:bg-[var(--clavion-surface-subtle)]/50 transition-colors rounded-xl px-2 -mx-2"
                >
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[var(--clavion-ink-subtle)]">
                      <span className="capitalize font-medium text-[var(--clavion-ink-muted)]">
                        {mem.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{mem.active ? 'Active' : 'Paused'}</span>
                      {typeof sim === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--clavion-accent-ink)] tabular-nums font-medium">
                            {Math.max(0, Math.round(sim * 100))}% semantic match
                          </span>
                        </>
                      )}
                    </div>

                    {editingId === mem.id ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleSaveEdit(mem.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="flex-1 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-bg)] px-2.5 py-1.5 text-sm text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(mem.id)}
                          className="p-1.5 text-[var(--clavion-success)]"
                          aria-label="Save memory"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <p
                        className={`text-sm leading-relaxed ${
                          mem.active
                            ? 'text-[var(--clavion-ink)]'
                            : 'text-[var(--clavion-ink-subtle)] line-through'
                        }`}
                      >
                        {mem.content}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onUpdateMemory(mem.id, { active: !mem.active })}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] whitespace-nowrap transition-colors cursor-pointer"
                    >
                      {mem.active ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(mem.id);
                        setEditDraft(mem.content);
                      }}
                      className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                      aria-label="Edit memory"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteMemory(mem.id)}
                      className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-error-accent)] cursor-pointer"
                      aria-label="Delete memory"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
          </div>
        </div>
      </div>
    </section>
  );
}
