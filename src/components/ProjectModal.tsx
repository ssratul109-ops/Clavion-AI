import { FolderKanban, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ProjectWorkspace } from '../types/clavion';

interface ProjectModalProps {
  open: boolean;
  projects: ProjectWorkspace[];
  activeProjectId: string | null;
  onClose: () => void;
  onSelectProject: (projectId: string | null) => void;
  onSaveProject: (project: { id?: string; name: string; description: string; instructions: string }) => void;
  onDeleteProject: (projectId: string) => void;
}

export function ProjectModal({
  open,
  projects,
  activeProjectId,
  onClose,
  onSelectProject,
  onSaveProject,
  onDeleteProject,
}: ProjectModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setInstructions('');
  };

  const handleLoadProject = (proj: ProjectWorkspace) => {
    setEditingId(proj.id);
    setName(proj.name);
    setDescription(proj.description);
    setInstructions(proj.instructions);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSaveProject({
      id: editingId || undefined,
      name: name.trim().slice(0, 80),
      description: description.trim().slice(0, 200),
      instructions: instructions.trim().slice(0, 3000),
    });
    resetForm();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full max-w-xl rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] overflow-hidden flex flex-col max-h-[86vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--clavion-border)]">
          <div className="flex items-center gap-2.5">
            <FolderKanban className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
            <div>
              <h2
                id="project-modal-title"
                className="font-display text-lg font-semibold text-[var(--clavion-ink)]"
              >
                Projects &amp; Workspaces
              </h2>
              <p className="text-xs text-[var(--clavion-ink-muted)]">
                Organize chats by channel, client, or codebase with dedicated instructions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
            aria-label="Close projects dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--clavion-ink-muted)]">
                Your Workspaces ({projects.length})
              </span>
              {activeProjectId && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectProject(null);
                    onClose();
                  }}
                  className="text-xs text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                >
                  Show All Conversations
                </button>
              )}
            </div>

            {projects.length === 0 ? (
              <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-4 py-4 text-xs text-[var(--clavion-ink-muted)]">
                No projects yet. Create one for a YouTube channel, Facebook page, SaaS codebase, or research stream.
              </div>
            ) : (
              <div className="space-y-2">
                {projects.map((proj) => {
                  const selected = activeProjectId === proj.id;
                  return (
                    <div
                      key={proj.id}
                      className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                        selected
                          ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
                          : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(proj.id);
                          onClose();
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-[var(--clavion-ink)] truncate">
                          {proj.name}
                        </div>
                        {proj.description && (
                          <div className="text-[11px] text-[var(--clavion-ink-muted)] truncate mt-0.5">
                            {proj.description}
                          </div>
                        )}
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadProject(proj)}
                          className="px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-error-accent)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                          aria-label={`Delete ${proj.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-[var(--clavion-ink)]">
                {editingId ? 'Edit Project Workspace' : 'Create New Project'}
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Project name (e.g. YouTube Tech Channel or Client SaaS)"
              required
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />

            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description (optional)"
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />

            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              rows={3}
              placeholder="Project-specific AI instructions (target audience, tone, tech stack, channel URL, brand guidelines)..."
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!name.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{editingId ? 'Save Changes' : 'Create Project'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
