import {
  Check,
  Code2,
  Copy,
  FileText,
  Kanban,
  MessageSquare,
  Plus,
  Presentation,
  Send,
  Share2,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';

type SpaceTab = 'document' | 'presentation' | 'page' | 'board';

interface SpaceTask {
  id: string;
  title: string;
  status: 'todo' | 'doing' | 'done';
  owner: string;
}

interface SpaceComment {
  id: string;
  author: string;
  text: string;
  createdAt: number;
}

interface SpaceSlide {
  id: string;
  title: string;
  bullets: string;
}

interface SpaceData {
  roomName: string;
  roomCode: string;
  docTitle: string;
  docBody: string;
  slides: SpaceSlide[];
  pageHtml: string;
  tasks: SpaceTask[];
  comments: SpaceComment[];
}

const STORAGE_KEY = 'clavion:space:v1';

const DEFAULT_SPACE: SpaceData = {
  roomName: 'Product Launch Space',
  roomCode: 'CLV-' + Math.random().toString(36).slice(2, 6).toUpperCase(),
  docTitle: 'Q1 Product Direction Brief',
  docBody:
    '# Objectives\n- Unify chat, interactive tools, and live voice into one calm workspace.\n- Ship Clavion Space so teams and AI co-edit docs, decks, and tasks together.\n\n# Milestones\n1. Finalize core Intelligent UI components.\n2. Run 3D Virtual Lab walkthrough with pilot students.\n3. Open Creative Studio beta for video and audio workflows.',
  slides: [
    { id: 's1', title: 'Clavion Vision', bullets: 'One adaptive workspace for thinking, building, and collaborating.' },
    { id: 's2', title: 'Intelligent UI', bullets: 'Calculators, live charts, timers, and tools generated inside chat.' },
    { id: 's3', title: 'Live Voice & Vision', bullets: 'Natural camera, screen share, and instant barge-in conversations.' },
  ],
  pageHtml: `<div style="font-family:system-ui,sans-serif;padding:28px;max-width:520px;margin:auto;border:1px solid rgba(128,128,128,.2);border-radius:16px;">
  <p style="font-size:12px;opacity:.6;margin:0 0 8px;">Interactive Launch Card</p>
  <h2 style="margin:0 0 8px;font-size:22px;">Ship faster with Clavion Space</h2>
  <p style="margin:0 0 18px;font-size:14px;line-height:1.5;opacity:.8;">Draft documents, plan sprints, and preview live web pages side by side with your team.</p>
  <button onclick="this.textContent='Joined waitlist'" style="padding:10px 18px;border:0;border-radius:10px;background:#2563EB;color:#fff;font-weight:600;cursor:pointer;">Reserve workspace</button>
</div>`,
  tasks: [
    { id: 't1', title: 'Finalize launch brief', status: 'doing', owner: 'You' },
    { id: 't2', title: 'Review 3D lab scenes', status: 'todo', owner: 'Team' },
    { id: 't3', title: 'Publish creative assets', status: 'done', owner: 'You' },
  ],
  comments: [
    {
      id: 'c1',
      author: 'You',
      text: 'Shared this room for our Q1 planning sprint. Drop feedback directly below.',
      createdAt: Date.now() - 3600 * 1000,
    },
  ],
};

function loadSpace(): SpaceData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SPACE;
    const parsed = JSON.parse(raw) as Partial<SpaceData>;
    return {
      ...DEFAULT_SPACE,
      ...parsed,
      slides: Array.isArray(parsed.slides) && parsed.slides.length ? parsed.slides : DEFAULT_SPACE.slides,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : DEFAULT_SPACE.tasks,
      comments: Array.isArray(parsed.comments) ? parsed.comments : DEFAULT_SPACE.comments,
    };
  } catch {
    return DEFAULT_SPACE;
  }
}

export function ClavionSpacePanel({
  onAskClavion,
  onOpenSlidesStudio,
}: {
  onAskClavion?: (prompt: string) => void;
  onOpenSlidesStudio?: () => void;
}) {
  const [space, setSpace] = useState<SpaceData>(() => loadSpace());
  const [tab, setTab] = useState<SpaceTab>('document');
  const [newTask, setNewTask] = useState('');
  const [newComment, setNewComment] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(space));
    } catch {
      // Ignore quota errors
    }
  }, [space]);

  const copyInvite = async () => {
    const invite = `${window.location.origin}/?space=${space.roomCode}`;
    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const addTask = () => {
    const title = newTask.trim();
    if (!title) return;
    setSpace((prev) => ({
      ...prev,
      tasks: [{ id: `t-${Date.now()}`, title, status: 'todo', owner: 'You' }, ...prev.tasks],
    }));
    setNewTask('');
  };

  const moveTask = (id: string, status: SpaceTask['status']) => {
    setSpace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, status } : t)),
    }));
  };

  const addComment = () => {
    const text = newComment.trim();
    if (!text) return;
    setSpace((prev) => ({
      ...prev,
      comments: [
        ...prev.comments,
        { id: `c-${Date.now()}`, author: 'You', text, createdAt: Date.now() },
      ],
    }));
    setNewComment('');
  };

  return (
    <div className="space-y-5">
      {/* Room header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--clavion-border)]">
        <div className="min-w-0">
          <input
            type="text"
            value={space.roomName}
            onChange={(e) => setSpace((p) => ({ ...p, roomName: e.target.value }))}
            aria-label="Space room name"
            className="text-base font-semibold text-[var(--clavion-ink)] bg-transparent border-b border-transparent focus:border-[var(--clavion-accent)] focus:outline-none max-w-full"
          />
          <p className="text-xs text-[var(--clavion-ink-muted)] mt-0.5 flex items-center gap-2">
            <Users className="w-3.5 h-3.5" />
            <span>Room {space.roomCode}</span>
            <span aria-hidden="true">·</span>
            <span>{space.tasks.length} tasks</span>
            <span aria-hidden="true">·</span>
            <span>{space.slides.length} slides</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void copyInvite()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[var(--clavion-success)]" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{copied ? 'Invite copied' : 'Copy invite link'}</span>
          </button>
          {onAskClavion && (
            <button
              type="button"
              onClick={() =>
                onAskClavion(
                  `Help me refine this collaborative workspace document "${space.docTitle}":\n\n${space.docBody}`,
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium hover:bg-[var(--clavion-accent-hover)] cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Co-write in chat</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--clavion-surface-subtle)] overflow-x-auto max-w-full">
        {(
          [
            { id: 'document', label: 'Document', icon: FileText },
            { id: 'presentation', label: 'Presentation', icon: Presentation },
            { id: 'page', label: 'Interactive Page', icon: Code2 },
            { id: 'board', label: 'Project Board', icon: Kanban },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)]'
                  : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Main collaborative canvas */}
        <div className="lg:col-span-2 space-y-3">
          {tab === 'document' && (
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-4 space-y-3">
              <input
                type="text"
                value={space.docTitle}
                onChange={(e) => setSpace((p) => ({ ...p, docTitle: e.target.value }))}
                aria-label="Document title"
                className="w-full text-lg font-semibold text-[var(--clavion-ink)] bg-transparent border-b border-[var(--clavion-border)] pb-2 focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <textarea
                value={space.docBody}
                onChange={(e) => setSpace((p) => ({ ...p, docBody: e.target.value }))}
                rows={11}
                aria-label="Collaborative document editor"
                className="w-full bg-transparent text-sm leading-relaxed text-[var(--clavion-ink)] focus:outline-none resize-y font-mono"
              />
            </div>
          )}

          {tab === 'presentation' && (
            <div className="space-y-3">
              {space.slides.map((slide, idx) => (
                <div
                  key={slide.id}
                  className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono tabular-nums text-[var(--clavion-ink-subtle)]">
                      Slide {String(idx + 1).padStart(2, '0')}
                    </span>
                    {space.slides.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSpace((p) => ({
                            ...p,
                            slides: p.slides.filter((s) => s.id !== slide.id),
                          }))
                        }
                        aria-label="Delete slide"
                        className="p-1 text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-error)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={slide.title}
                    onChange={(e) =>
                      setSpace((p) => ({
                        ...p,
                        slides: p.slides.map((s) =>
                          s.id === slide.id ? { ...s, title: e.target.value } : s,
                        ),
                      }))
                    }
                    className="w-full text-sm font-semibold text-[var(--clavion-ink)] bg-transparent focus:outline-none"
                  />
                  <textarea
                    value={slide.bullets}
                    onChange={(e) =>
                      setSpace((p) => ({
                        ...p,
                        slides: p.slides.map((s) =>
                          s.id === slide.id ? { ...s, bullets: e.target.value } : s,
                        ),
                      }))
                    }
                    rows={2}
                    className="w-full text-xs text-[var(--clavion-ink-muted)] bg-transparent focus:outline-none resize-none"
                  />
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSpace((p) => ({
                      ...p,
                      slides: [
                        ...p.slides,
                        { id: `s-${Date.now()}`, title: 'New Slide', bullets: 'Add key takeaway here.' },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add slide</span>
                </button>
                {onOpenSlidesStudio && (
                  <button
                    type="button"
                    onClick={onOpenSlidesStudio}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-accent-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                  >
                    <Presentation className="w-3.5 h-3.5" />
                    <span>Open full Slide Deck Studio</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'page' && (
            <div className="space-y-3">
              <iframe
                title="Interactive Page Preview"
                sandbox="allow-scripts"
                srcDoc={space.pageHtml}
                className="w-full h-[230px] rounded-xl border border-[var(--clavion-border)] bg-white"
              />
              <textarea
                value={space.pageHtml}
                onChange={(e) => setSpace((p) => ({ ...p, pageHtml: e.target.value }))}
                rows={7}
                aria-label="Interactive page HTML"
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 text-xs font-mono text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
            </div>
          )}

          {tab === 'board' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newTask}
                  onChange={(e) => setNewTask(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addTask(); }}
                  placeholder="Add a project task..."
                  className="flex-1 h-9 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />
                <button
                  type="button"
                  onClick={addTask}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    { id: 'todo', label: 'To do' },
                    { id: 'doing', label: 'In progress' },
                    { id: 'done', label: 'Done' },
                  ] as const
                ).map((col) => {
                  const colTasks = space.tasks.filter((t) => t.status === col.id);
                  return (
                    <div
                      key={col.id}
                      className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 space-y-2 min-h-[180px]"
                    >
                      <div className="flex items-center justify-between text-xs font-medium text-[var(--clavion-ink-muted)] pb-1 border-b border-[var(--clavion-border)]">
                        <span>{col.label}</span>
                        <span className="font-mono tabular-nums">{colTasks.length}</span>
                      </div>
                      {colTasks.map((t) => (
                        <div
                          key={t.id}
                          className="rounded-lg bg-[var(--clavion-surface)] p-2.5 space-y-2 border border-[var(--clavion-border)]"
                        >
                          <p className="text-xs font-medium text-[var(--clavion-ink)] leading-snug">
                            {t.title}
                          </p>
                          <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--clavion-ink-subtle)]">
                            <span>{t.owner}</span>
                            <div className="flex items-center gap-1">
                              {col.id !== 'done' && (
                                <button
                                  type="button"
                                  onClick={() => moveTask(t.id, col.id === 'todo' ? 'doing' : 'done')}
                                  className="text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                                >
                                  Advance
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setSpace((p) => ({
                                    ...p,
                                    tasks: p.tasks.filter((x) => x.id !== t.id),
                                  }))
                                }
                                aria-label="Delete task"
                                className="hover:text-[var(--clavion-error)] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Team notes & social collaboration sidebar */}
        <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-4 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--clavion-ink)]">
            <MessageSquare className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
            <span>Team discussion</span>
          </div>
          <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
            {space.comments.map((c) => (
              <div key={c.id} className="space-y-0.5 pb-2 border-b border-[var(--clavion-border)] last:border-b-0">
                <div className="flex items-center justify-between text-[11px] text-[var(--clavion-ink-subtle)]">
                  <span className="font-medium text-[var(--clavion-ink)]">{c.author}</span>
                  <span className="tabular-nums">
                    {new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-xs text-[var(--clavion-ink-muted)] leading-relaxed">{c.text}</p>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addComment(); }}
              placeholder="Write a note..."
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
            <button
              type="button"
              onClick={addComment}
              aria-label="Send comment"
              className="h-8 w-8 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] flex items-center justify-center cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
