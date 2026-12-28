import {
  AlertTriangle,
  Calendar,
  Check,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  createCalendarEvent,
  createGmailDraft,
  getGmailMessageDetail,
  listCalendarEvents,
  listGmailMessages,
  readDriveFileContent,
  searchDriveFiles,
  WorkspaceAuthError,
  type CalendarEventItem,
  type DriveFileItem,
  type GmailMessageDetail,
  type GmailMessageSummary,
} from '../lib/googleWorkspace';
import { subscribeWorkspaceAccessToken } from '../lib/firebase';

export type WorkspaceTab = 'drive' | 'gmail' | 'calendar';

interface PendingConfirmState {
  kind: 'gmail_draft' | 'calendar_event';
  title: string;
  summaryLines: string[];
  onConfirm: () => Promise<void>;
}

interface GoogleWorkspacePanelProps {
  initialTab?: WorkspaceTab;
  onReconnect: () => Promise<string | null>;
  isConnecting?: boolean;
  onInsertIntoChat?: (text: string) => void;
}

function GoogleSignInButton({
  onClick,
  loading,
  label = 'Sign in with Google',
}: {
  onClick: () => void;
  loading?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="inline-flex items-center justify-center gap-3 h-11 px-5 rounded-full border border-[#dadce0] dark:border-white/20 bg-white dark:bg-[#131314] hover:bg-[#f8f9fa] dark:hover:bg-[#1f2023] text-[#1f1f1f] dark:text-[#e3e3e3] text-[14px] font-medium shadow-xs transition-colors cursor-pointer disabled:opacity-60"
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : (
        <svg viewBox="0 0 48 48" className="w-4.5 h-4.5 shrink-0" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
      )}
      <span>{loading ? 'Connecting…' : label}</span>
    </button>
  );
}

function formatMimeLabel(mime: string): string {
  if (mime === 'application/vnd.google-apps.document') return 'Google Doc';
  if (mime === 'application/vnd.google-apps.spreadsheet') return 'Google Sheet';
  if (mime === 'application/vnd.google-apps.presentation') return 'Google Slides';
  if (mime === 'application/vnd.google-apps.folder') return 'Folder';
  if (mime === 'application/pdf') return 'PDF';
  if (mime.startsWith('image/')) return 'Image';
  if (mime.startsWith('text/')) return 'Text';
  return 'File';
}

function formatEventDate(start: string, isAllDay: boolean): string {
  if (!start) return '';
  const d = new Date(start);
  if (Number.isNaN(d.getTime())) return start;
  if (isAllDay) {
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function toLocalDateTimeInput(offsetMinutes: number): string {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function GoogleWorkspacePanel({
  initialTab = 'drive',
  onReconnect,
  isConnecting = false,
  onInsertIntoChat,
}: GoogleWorkspacePanelProps) {
  const [token, setToken] = useState<string | null>(null);
  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Drive state
  const [driveQuery, setDriveQuery] = useState('');
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveReadingId, setDriveReadingId] = useState<string | null>(null);

  // Gmail state
  const [gmailQuery, setGmailQuery] = useState('');
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [gmailLoading, setGmailLoading] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<GmailMessageDetail | null>(null);
  const [emailDetailLoading, setEmailDetailLoading] = useState(false);
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [draftTo, setDraftTo] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');

  // Calendar state
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventStart, setEventStart] = useState(() => toLocalDateTimeInput(60));
  const [eventEnd, setEventEnd] = useState(() => toLocalDateTimeInput(120));
  const [eventLocation, setEventLocation] = useState('');
  const [eventDesc, setEventDesc] = useState('');

  useEffect(() => {
    return subscribeWorkspaceAccessToken(setToken);
  }, []);

  const loadDrive = useCallback(async (activeToken: string, queryText = '') => {
    setDriveLoading(true);
    setError(null);
    try {
      const files = await searchDriveFiles(activeToken, queryText);
      setDriveFiles(files);
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load Google Drive files.');
      }
    } finally {
      setDriveLoading(false);
    }
  }, []);

  const loadGmail = useCallback(async (activeToken: string, queryText = '') => {
    setGmailLoading(true);
    setError(null);
    try {
      const list = await listGmailMessages(activeToken, queryText);
      setGmailMessages(list);
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load Gmail messages.');
      }
    } finally {
      setGmailLoading(false);
    }
  }, []);

  const loadCalendar = useCallback(async (activeToken: string) => {
    setCalendarLoading(true);
    setError(null);
    try {
      const events = await listCalendarEvents(activeToken);
      setCalendarEvents(events);
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load Calendar events.');
      }
    } finally {
      setCalendarLoading(false);
    }
  }, []);

  const fetchedTabsRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    fetchedTabsRef.current = {};
  }, [token]);

  useEffect(() => {
    if (!token) return;
    if (tab === 'drive' && !fetchedTabsRef.current.drive && driveFiles.length === 0 && !driveLoading) {
      fetchedTabsRef.current.drive = true;
      void loadDrive(token, driveQuery);
    } else if (tab === 'gmail' && !fetchedTabsRef.current.gmail && gmailMessages.length === 0 && !gmailLoading) {
      fetchedTabsRef.current.gmail = true;
      void loadGmail(token, gmailQuery);
    } else if (tab === 'calendar' && !fetchedTabsRef.current.calendar && calendarEvents.length === 0 && !calendarLoading) {
      fetchedTabsRef.current.calendar = true;
      void loadCalendar(token);
    }
  }, [token, tab]);

  const handleConnect = async () => {
    setError(null);
    const nextToken = await onReconnect();
    if (nextToken) {
      if (tab === 'drive') void loadDrive(nextToken, driveQuery);
      if (tab === 'gmail') void loadGmail(nextToken, gmailQuery);
      if (tab === 'calendar') void loadCalendar(nextToken);
    }
  };

  const handleDriveRead = async (file: DriveFileItem) => {
    if (!token) return;
    setDriveReadingId(file.id);
    setError(null);
    try {
      const content = await readDriveFileContent(token, file);
      const formatted = `From Google Drive file "${file.name}" (${formatMimeLabel(file.mimeType)}):\n\n${content}\n\nPlease summarize the key points or help me work with this.`;
      onInsertIntoChat?.(formatted);
      setStatusNote(`Inserted "${file.name}" into your chat box.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read Drive file.');
    } finally {
      setDriveReadingId(null);
    }
  };

  const handleOpenEmail = async (msg: GmailMessageSummary) => {
    if (!token) return;
    setEmailDetailLoading(true);
    setError(null);
    try {
      const detail = await getGmailMessageDetail(token, msg.id);
      setSelectedEmail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load email details.');
    } finally {
      setEmailDetailLoading(false);
    }
  };

  const handleRequestDraftConfirm = (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (!draftSubject.trim() && !draftBody.trim()) {
      setError('Add a subject or message before saving a Gmail draft.');
      return;
    }
    setPendingConfirm({
      kind: 'gmail_draft',
      title: 'Save new draft in Gmail?',
      summaryLines: [
        `To: ${draftTo.trim() || '(No recipient yet)'}`,
        `Subject: ${draftSubject.trim() || '(Draft)'}`,
        `Preview: ${(draftBody.trim() || '(Empty body)').slice(0, 140)}`,
      ],
      onConfirm: async () => {
        await createGmailDraft(token, {
          to: draftTo,
          subject: draftSubject,
          body: draftBody,
        });
        setShowDraftForm(false);
        setDraftTo('');
        setDraftSubject('');
        setDraftBody('');
        setStatusNote('Draft saved directly to your Gmail Drafts folder.');
      },
    });
  };

  const handleRequestEventConfirm = (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (!eventTitle.trim()) {
      setError('Enter an event title before adding to Google Calendar.');
      return;
    }
    const startMs = new Date(eventStart).getTime();
    const endMs = new Date(eventEnd).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      setError('End time must be after the start time.');
      return;
    }
    setPendingConfirm({
      kind: 'calendar_event',
      title: 'Create event in Google Calendar?',
      summaryLines: [
        `Event: ${eventTitle.trim()}`,
        `Starts: ${new Date(startMs).toLocaleString()}`,
        `Ends: ${new Date(endMs).toLocaleString()}`,
        eventLocation.trim() ? `Location: ${eventLocation.trim()}` : 'Location: None',
      ],
      onConfirm: async () => {
        await createCalendarEvent(token, {
          summary: eventTitle,
          startIso: eventStart,
          endIso: eventEnd,
          description: eventDesc,
          location: eventLocation,
        });
        setShowEventForm(false);
        setEventTitle('');
        setEventLocation('');
        setEventDesc('');
        setStatusNote('Event added to your primary Google Calendar.');
        void loadCalendar(token);
      },
    });
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    setError(null);
    try {
      await pendingConfirm.onConfirm();
      setPendingConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
      setPendingConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  if (!token) {
    return (
      <div className="max-w-xl mx-auto py-10 px-4 text-center space-y-6">
        <div className="inline-flex items-center gap-3 justify-center">
          <div className="w-11 h-11 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] flex items-center justify-center text-sky-500">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div className="w-11 h-11 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] flex items-center justify-center text-rose-500">
            <Mail className="w-5 h-5" />
          </div>
          <div className="w-11 h-11 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] flex items-center justify-center text-emerald-500">
            <Calendar className="w-5 h-5" />
          </div>
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-semibold text-[var(--clavion-ink)]">
            Connect Google Workspace
          </h3>
          <p className="text-sm text-[var(--clavion-ink-muted)] leading-relaxed">
            Access your live <strong className="font-semibold text-[var(--clavion-ink)]">Google Drive</strong> files, read and draft <strong className="font-semibold text-[var(--clavion-ink)]">Gmail</strong> messages, and view or create <strong className="font-semibold text-[var(--clavion-ink)]">Google Calendar</strong> events right inside Clavion. Every write action asks for your confirmation first.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left text-xs">
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3">
            <div className="font-semibold text-[var(--clavion-ink)]">Drive (Read)</div>
            <p className="text-[var(--clavion-ink-subtle)] mt-1">Search docs, sheets &amp; insert text straight into chat.</p>
          </div>
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3">
            <div className="font-semibold text-[var(--clavion-ink)]">Gmail (Read &amp; Draft)</div>
            <p className="text-[var(--clavion-ink-subtle)] mt-1">Summarize threads &amp; save new drafts cleanly.</p>
          </div>
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3">
            <div className="font-semibold text-[var(--clavion-ink)]">Calendar (Events)</div>
            <p className="text-[var(--clavion-ink-subtle)] mt-1">Check upcoming schedule &amp; create events.</p>
          </div>
        </div>
        <div className="pt-1 flex flex-col items-center gap-2">
          <GoogleSignInButton onClick={() => void handleConnect()} loading={isConnecting} />
          <p className="text-[11px] text-[var(--clavion-ink-subtle)]">
            Your session token stays strictly in memory and clears when you sign out.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]">
          {(
            [
              { id: 'drive', label: 'Drive', icon: FolderOpen },
              { id: 'gmail', label: 'Gmail', icon: Mail },
              { id: 'calendar', label: 'Calendar', icon: Calendar },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                  setStatusNote(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (tab === 'drive') void loadDrive(token, driveQuery);
              if (tab === 'gmail') void loadGmail(token, gmailQuery);
              if (tab === 'calendar') void loadCalendar(token);
            }}
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {statusNote && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" />
            {statusNote}
          </span>
          <button type="button" onClick={() => setStatusNote(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] text-xs text-[var(--clavion-error-ink)]">
          <span className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => void handleConnect()}
            className="px-2.5 py-1 rounded-lg bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[var(--clavion-ink)] font-medium cursor-pointer shrink-0"
          >
            Reconnect
          </button>
        </div>
      )}

      {tab === 'drive' && (
        <div className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadDrive(token, driveQuery);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={driveQuery}
                onChange={(e) => setDriveQuery(e.target.value)}
                placeholder="Search Google Drive files by name…"
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 h-9 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer hover:bg-[var(--clavion-accent-hover)]"
            >
              Search
            </button>
          </form>

          {driveLoading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((n) => (
                <div key={n} className="h-14 rounded-xl bg-[var(--clavion-surface-subtle)] animate-pulse" />
              ))}
            </div>
          ) : driveFiles.length === 0 ? (
            <div className="py-10 text-center rounded-2xl border border-dashed border-[var(--clavion-border)] text-xs text-[var(--clavion-ink-subtle)]">
              No Google Drive files matched your search.
            </div>
          ) : (
            <div className="divide-y divide-[var(--clavion-border)] rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden">
              {driveFiles.map((file) => (
                <div key={file.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--clavion-ink)] truncate">
                        {file.name}
                      </div>
                      <div className="text-[11px] text-[var(--clavion-ink-subtle)]">
                        {formatMimeLabel(file.mimeType)}
                        {file.modifiedTime ? ` · ${new Date(file.modifiedTime).toLocaleDateString()}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onInsertIntoChat && file.mimeType !== 'application/vnd.google-apps.folder' && (
                      <button
                        type="button"
                        disabled={driveReadingId === file.id}
                        onClick={() => void handleDriveRead(file)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[11px] font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
                      >
                        {driveReadingId === file.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>Use in Chat</span>
                      </button>
                    )}
                    {file.webViewLink && (
                      <a
                        href={file.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg border border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]"
                        title="Open in Google Drive"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'gmail' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadGmail(token, gmailQuery);
              }}
              className="flex-1 min-w-[200px] flex items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={gmailQuery}
                  onChange={(e) => setGmailQuery(e.target.value)}
                  placeholder="Search Gmail (e.g. invoice, from:alex)…"
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 h-9 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
              >
                Search
              </button>
            </form>
            <button
              type="button"
              onClick={() => setShowDraftForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-accent)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Draft</span>
            </button>
          </div>

          {showDraftForm && (
            <form
              onSubmit={handleRequestDraftConfirm}
              className="rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] p-4 space-y-2.5"
            >
              <div className="text-xs font-semibold text-[var(--clavion-ink)]">Create Gmail Draft</div>
              <input
                type="email"
                value={draftTo}
                onChange={(e) => setDraftTo(e.target.value)}
                placeholder="To (optional)"
                className="w-full h-8 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <input
                type="text"
                value={draftSubject}
                onChange={(e) => setDraftSubject(e.target.value)}
                placeholder="Subject"
                className="w-full h-8 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <textarea
                rows={4}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                placeholder="Write your draft message…"
                className="w-full px-3 py-2 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDraftForm(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  <span>Save Draft</span>
                </button>
              </div>
            </form>
          )}

          {gmailLoading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((n) => (
                <div key={n} className="h-16 rounded-xl bg-[var(--clavion-surface-subtle)] animate-pulse" />
              ))}
            </div>
          ) : selectedEmail ? (
            <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--clavion-ink)]">{selectedEmail.subject}</div>
                  <div className="text-[11px] text-[var(--clavion-ink-subtle)] mt-0.5 truncate">
                    From: {selectedEmail.from} · {selectedEmail.date}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEmail(null)}
                  className="p-1 rounded-lg text-[var(--clavion-ink-subtle)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-[var(--clavion-ink)] max-h-64 overflow-y-auto rounded-xl bg-[var(--clavion-bg)] border border-[var(--clavion-border)] p-3 leading-relaxed">
                {selectedEmail.bodyText || '(Empty email body)'}
              </pre>
              {onInsertIntoChat && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onInsertIntoChat(
                        `Summarize this Gmail message and draft a clear, polite reply:\n\nSubject: ${selectedEmail.subject}\nFrom: ${selectedEmail.from}\n\n${selectedEmail.bodyText}`,
                      );
                      setStatusNote('Email inserted into your chat box.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Summarize &amp; Draft Reply</span>
                  </button>
                </div>
              )}
            </div>
          ) : emailDetailLoading ? (
            <div className="h-32 rounded-2xl bg-[var(--clavion-surface-subtle)] animate-pulse" />
          ) : gmailMessages.length === 0 ? (
            <div className="py-10 text-center rounded-2xl border border-dashed border-[var(--clavion-border)] text-xs text-[var(--clavion-ink-subtle)]">
              No Gmail messages found.
            </div>
          ) : (
            <div className="divide-y divide-[var(--clavion-border)] rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden">
              {gmailMessages.map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => void handleOpenEmail(msg)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--clavion-ink)] truncate">{msg.subject}</span>
                    <span className="text-[10.5px] text-[var(--clavion-ink-subtle)] shrink-0">
                      {msg.date ? msg.date.split(',')[0] : ''}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--clavion-ink-muted)] truncate mt-0.5">{msg.from}</div>
                  <div className="text-[11px] text-[var(--clavion-ink-subtle)] truncate mt-0.5">{msg.snippet}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'calendar' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-[var(--clavion-ink-muted)]">Upcoming events</div>
            <button
              type="button"
              onClick={() => setShowEventForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Event</span>
            </button>
          </div>

          {showEventForm && (
            <form
              onSubmit={handleRequestEventConfirm}
              className="rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] p-4 space-y-2.5"
            >
              <div className="text-xs font-semibold text-[var(--clavion-ink)]">Create Calendar Event</div>
              <input
                type="text"
                required
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Event title"
                className="w-full h-8 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px] text-[var(--clavion-ink-subtle)]">
                  <span>Start</span>
                  <input
                    type="datetime-local"
                    value={eventStart}
                    onChange={(e) => setEventStart(e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-[var(--clavion-ink-subtle)]">
                  <span>End</span>
                  <input
                    type="datetime-local"
                    value={eventEnd}
                    onChange={(e) => setEventEnd(e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
                  />
                </label>
              </div>
              <input
                type="text"
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
                placeholder="Location or meeting link (optional)"
                className="w-full h-8 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
              />
              <textarea
                rows={2}
                value={eventDesc}
                onChange={(e) => setEventDesc(e.target.value)}
                placeholder="Notes (optional)"
                className="w-full px-3 py-2 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEventForm(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  Review &amp; Create
                </button>
              </div>
            </form>
          )}

          {calendarLoading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((n) => (
                <div key={n} className="h-14 rounded-xl bg-[var(--clavion-surface-subtle)] animate-pulse" />
              ))}
            </div>
          ) : calendarEvents.length === 0 ? (
            <div className="py-10 text-center rounded-2xl border border-dashed border-[var(--clavion-border)] text-xs text-[var(--clavion-ink-subtle)]">
              No upcoming events on your primary calendar.
            </div>
          ) : (
            <div className="divide-y divide-[var(--clavion-border)] rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden">
              {calendarEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--clavion-ink)] truncate">{ev.summary}</div>
                    <div className="text-[11px] text-[var(--clavion-ink-subtle)] mt-0.5">
                      {formatEventDate(ev.start, ev.isAllDay)}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onInsertIntoChat && (
                      <button
                        type="button"
                        onClick={() => {
                          onInsertIntoChat(
                            `Help me prepare a quick agenda and talking points for my upcoming event "${ev.summary}" scheduled for ${formatEventDate(ev.start, ev.isAllDay)}${ev.location ? ` at ${ev.location}` : ''}.`,
                          );
                          setStatusNote('Event context inserted into chat.');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[11px] font-medium cursor-pointer"
                      >
                        Prep
                      </button>
                    )}
                    {ev.htmlLink && (
                      <a
                        href={ev.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg border border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]"
                        title="Open in Google Calendar"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mandatory Confirmation Dialog for Workspace Write Operations */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={pendingConfirm.title}
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onClick={() => !confirmBusy && setPendingConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] p-5 space-y-4 shadow-2xl"
          >
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-[var(--clavion-ink)]">{pendingConfirm.title}</h4>
              <p className="text-xs text-[var(--clavion-ink-muted)]">
                Please confirm before Clavion writes to your Google account.
              </p>
            </div>
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 space-y-1 text-xs text-[var(--clavion-ink)]">
              {pendingConfirm.summaryLines.map((line, i) => (
                <div key={i} className="truncate">{line}</div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executeConfirmedAction()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {confirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
