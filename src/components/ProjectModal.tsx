import { Download, FolderKanban, Loader2, Plus, Printer, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { indexFileIntoProjectNotebook } from '../lib/projectNotebook';
import type { ProjectWorkspace } from '../types/clavion';

interface ProjectModalProps {
  open: boolean;
  projects: ProjectWorkspace[];
  activeProjectId: string | null;
  onClose: () => void;
  onSelectProject: (projectId: string | null) => void;
  onSaveProject: (project: { id?: string; name: string; description: string; instructions: string }) => void;
  onDeleteProject: (projectId: string) => void;
  onExportProjectPdf?: (project: ProjectWorkspace) => Promise<void>;
  onExportProjectBackup?: (project: ProjectWorkspace) => Promise<void>;
  onRestoreProjectBackup?: (file: File) => Promise<string>;
}

export function ProjectModal({
  open,
  projects,
  activeProjectId,
  onClose,
  onSelectProject,
  onSaveProject,
  onDeleteProject,
  onExportProjectPdf,
  onExportProjectBackup,
  onRestoreProjectBackup,
}: ProjectModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleDropFilesIntoProject = async (targetProjectId: string, projectLabel: string, fileList: FileList | null) => {
    const files = Array.from(fileList || []).slice(0, 6);
    if (files.length === 0) return;
    setBusyProjectId(targetProjectId);
    setStatusNote(`Indexing ${files.length} source(s) into "${projectLabel}"…`);
    let indexedCount = 0;
    let totalPages = 0;
    for (const file of files) {
      try {
        const doc = await indexFileIntoProjectNotebook(targetProjectId, file);
        indexedCount += 1;
        totalPages += doc.pageCount;
      } catch (err) {
        setStatusNote(err instanceof Error ? err.message : `Could not index ${file.name}.`);
      }
    }
    setBusyProjectId(null);
    if (indexedCount > 0) {
      setStatusNote(`Indexed ${indexedCount} source(s) (${totalPages} pages) into "${projectLabel}".`);
    }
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs clavion-overlay-enter"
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--clavion-ink-muted)]">
                Your Workspaces ({projects.length})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {onRestoreProjectBackup && (
                  <>
                    <input
                      ref={restoreInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setStatusNote('Restoring backup…');
                        try {
                          const msg = await onRestoreProjectBackup(file);
                          setStatusNote(msg);
                        } catch (err) {
                          setStatusNote(err instanceof Error ? err.message : 'Restore failed.');
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => restoreInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Restore backup</span>
                    </button>
                  </>
                )}
                {activeProjectId && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProject(null);
                      onClose();
                    }}
                    className="text-xs text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                  >
                    Show All
                  </button>
                )}
              </div>
            </div>

            {statusNote && (
              <div className="text-[11.5px] text-[var(--clavion-accent-ink)] px-1">
                {statusNote}
              </div>
            )}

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
                      onDragOver={(e: DragEvent<HTMLDivElement>) => {
                        if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
                      }}
                      onDrop={(e: DragEvent<HTMLDivElement>) => {
                        if (!e.dataTransfer?.files?.length) return;
                        e.preventDefault();
                        void handleDropFilesIntoProject(proj.id, proj.name, e.dataTransfer.files);
                      }}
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
                        {onExportProjectPdf && (
                          <button
                            type="button"
                            disabled={busyProjectId === proj.id}
                            onClick={async () => {
                              setBusyProjectId(proj.id);
                              setStatusNote(null);
                              try {
                                await onExportProjectPdf(proj);
                                setStatusNote(`Opened PDF print preview for "${proj.name}".`);
                              } catch (err) {
                                setStatusNote(err instanceof Error ? err.message : 'PDF export failed.');
                              } finally {
                                setBusyProjectId(null);
                              }
                            }}
                            className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] disabled:opacity-40 cursor-pointer"
                            title="Export project & chats as PDF"
                            aria-label={`Export ${proj.name} as PDF`}
                          >
                            {busyProjectId === proj.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Printer className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        {onExportProjectBackup && (
                          <button
                            type="button"
                            disabled={busyProjectId === proj.id}
                            onClick={async () => {
                              setBusyProjectId(proj.id);
                              setStatusNote(null);
                              try {
                                await onExportProjectBackup(proj);
                                setStatusNote(`Downloaded JSON backup for "${proj.name}".`);
                              } catch (err) {
                                setStatusNote(err instanceof Error ? err.message : 'Backup failed.');
                              } finally {
                                setBusyProjectId(null);
                              }
                            }}
                            className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] disabled:opacity-40 cursor-pointer"
                            title="Download full project backup (.json)"
                            aria-label={`Backup ${proj.name}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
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
            onDragOver={(e: DragEvent<HTMLFormElement>) => {
              if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
            }}
            onDrop={(e: DragEvent<HTMLFormElement>) => {
              if (!e.dataTransfer?.files?.length) return;
              e.preventDefault();
              const targetId = editingId || activeProjectId;
              const targetObj = projects.find((p) => p.id === targetId);
              if (targetId && targetObj) {
                void handleDropFilesIntoProject(targetId, targetObj.name, e.dataTransfer.files);
              } else {
                setStatusNote('Select or create a project first, then drop PDFs/notes to index them.');
              }
            }}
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
