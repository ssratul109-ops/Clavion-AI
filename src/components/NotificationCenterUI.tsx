import {
  Bell,
  BellRing,
  CalendarClock,
  Check,
  CheckCheck,
  MessageSquare,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  clearNotificationInbox,
  emitAppNotification,
  getBrowserNotificationPermission,
  loadNotificationInbox,
  loadNotificationPrefs,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATIONS_UPDATED_EVENT,
  requestBrowserNotificationPermission,
  saveNotificationPrefs,
  SCREEN_NOTIFICATION_EVENT,
  type AppNotificationItem,
  type NotificationCategory,
  type NotificationPrefs,
} from '../lib/notificationCenter';

function CategoryIcon({
  category,
  className = 'w-4 h-4',
}: {
  category: NotificationCategory;
  className?: string;
}) {
  switch (category) {
    case 'reply':
      return <MessageSquare className={className} />;
    case 'digest':
      return <CalendarClock className={className} />;
    case 'seasonal':
      return <Sparkles className={className} />;
    default:
      return <Bell className={className} />;
  }
}

function formatRelativeTime(createdAtMs: number): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - createdAtMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

/**
 * Crisp glassmorphic on-screen notification banner stack (top-right, silent, auto-dismissing).
 */
export function ScreenNotificationStack({
  onSelectConversation,
}: {
  onSelectConversation?: (convId: string) => void;
}) {
  const [banners, setBanners] = useState<AppNotificationItem[]>([]);

  useEffect(() => {
    const timers = new Map<string, number>();

    const onScreen = (ev: Event) => {
      const item = (ev as CustomEvent<AppNotificationItem>).detail;
      if (!item) return;

      setBanners((prev) => [item, ...prev].slice(0, 3));
      const tid = window.setTimeout(() => {
        setBanners((prev) => prev.filter((b) => b.id !== item.id));
        timers.delete(item.id);
      }, 4200);
      timers.set(item.id, tid);
    };

    window.addEventListener(SCREEN_NOTIFICATION_EVENT, onScreen);
    return () => {
      window.removeEventListener(SCREEN_NOTIFICATION_EVENT, onScreen);
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  if (banners.length === 0) return null;

  return (
    <div
      data-testid="screen-notification-stack"
      aria-live="polite"
      className="pointer-events-none fixed top-15 right-3 sm:right-5 z-[60] flex flex-col gap-2 w-[min(340px,calc(100vw-1.5rem))]"
    >
      {banners.map((item) => (
        <div
          key={item.id}
          role="status"
          style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
          className="pointer-events-auto clavion-sheet-enter rounded-2xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)]/95 backdrop-blur-xl px-3.5 py-2.5 flex items-start gap-2.5"
        >
          <span className="mt-0.5 w-7 h-7 rounded-xl bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] flex items-center justify-center shrink-0">
            <CategoryIcon category={item.category} className="w-3.5 h-3.5" />
          </span>
          <button
            type="button"
            onClick={() => {
              markNotificationRead(item.id);
              if (item.conversationId && onSelectConversation) {
                onSelectConversation(item.conversationId);
              }
              setBanners((prev) => prev.filter((b) => b.id !== item.id));
            }}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="text-[12.5px] font-semibold text-[var(--clavion-ink)] truncate">
              {item.title}
            </div>
            {item.body && (
              <div className="text-[11.5px] text-[var(--clavion-ink-muted)] line-clamp-2 mt-0.5 leading-snug">
                {item.body}
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => setBanners((prev) => prev.filter((b) => b.id !== item.id))}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

/**
 * Header Notification Bell & App/Browser Alert Center.
 */
export function HeaderNotificationBell({
  onSelectConversation,
  onOpenSettings,
}: {
  onSelectConversation?: (convId: string) => void;
  onOpenSettings?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [inbox, setInbox] = useState<AppNotificationItem[]>(() => loadNotificationInbox());
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs());
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission(),
  );
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sync = () => {
      setInbox(loadNotificationInbox());
      setPrefs(loadNotificationPrefs());
      setPermission(getBrowserNotificationPermission());
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const unreadCount = inbox.filter((i) => !i.read).length;

  const handleEnableBrowserAlerts = async () => {
    const nextPrefs: NotificationPrefs = { ...prefs, screenEnabled: true, appEnabled: true, browserEnabled: true };
    saveNotificationPrefs(nextPrefs);
    setPrefs(nextPrefs);
    const result = await requestBrowserNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      emitAppNotification({
        title: 'Notifications Active',
        body: 'Silent alerts enabled across Screen, App Inbox, and Browser.',
        category: 'system',
        alwaysShowBrowser: true,
      });
    } else if (result === 'denied') {
      emitAppNotification({
        title: 'Browser Permission Blocked',
        body: 'Screen & In-App alerts stay active. Allow Notifications in site settings for desktop alerts.',
        category: 'system',
        alwaysShowBrowser: false,
      });
    }
  };

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        type="button"
        data-testid="header-notifications-btn"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications (Screen, App & Browser)'
        }
        title="Notifications (Screen · App · Browser)"
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)]"
      >
        <Bell className="w-[17px] h-[17px] stroke-[1.75]" />
        {unreadCount > 0 && (
          <span
            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--clavion-accent)] ring-2 ring-[var(--clavion-bg)]"
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications Center"
          style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
          className="absolute right-0 mt-1.5 w-[310px] sm:w-[350px] max-h-[76vh] flex flex-col rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] z-50 overflow-hidden clavion-sheet-enter"
        >
          <div className="px-4 py-3 border-b border-[var(--clavion-border)] flex items-center justify-between gap-2">
            <div>
              <div className="text-[13.5px] font-semibold text-[var(--clavion-ink)]">
                Notifications
              </div>
              <div className="text-[11px] text-[var(--clavion-ink-subtle)]">
                Silent · Screen, App &amp; Browser synced
              </div>
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead()}
                  title="Mark all as read"
                  aria-label="Mark all notifications as read"
                  className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                </button>
              )}
              {inbox.length > 0 && (
                <button
                  type="button"
                  onClick={() => clearNotificationInbox()}
                  title="Clear notifications"
                  aria-label="Clear notifications"
                  className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-rose-500 hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Browser / OS Notification Activation Banner */}
          <div className="px-3.5 py-2.5 border-b border-[var(--clavion-border)] bg-[var(--clavion-surface)]/70 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11.5px] font-medium text-[var(--clavion-ink)] truncate">
                {permission === 'granted' && prefs.browserEnabled
                  ? 'Browser & Device Alerts Active'
                  : permission === 'denied'
                    ? 'Browser Permission Blocked'
                    : 'Enable Browser & OS Alerts'}
              </div>
              <div className="text-[10.5px] text-[var(--clavion-ink-subtle)] truncate">
                {permission === 'granted' && prefs.browserEnabled
                  ? 'Notifies even when minimized'
                  : permission === 'denied'
                    ? 'Allow in browser site settings'
                    : 'Get silent alerts on screen & desktop'}
              </div>
            </div>
            {permission === 'granted' && prefs.browserEnabled ? (
              <button
                type="button"
                data-testid="test-all-notifications-btn"
                onClick={() =>
                  emitAppNotification({
                    title: 'Clavion Alert Ready',
                    body: 'Screen banner, App Inbox, and Browser OS alert are working.',
                    category: 'system',
                    alwaysShowBrowser: true,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-elevated)] hover:border-[var(--clavion-accent)] text-[11px] font-medium text-[var(--clavion-ink)] shrink-0 cursor-pointer"
              >
                <Check className="w-3 h-3 text-emerald-500" />
                <span>Test</span>
              </button>
            ) : permission !== 'unsupported' && permission !== 'denied' ? (
              <button
                type="button"
                data-testid="enable-browser-notifications-btn"
                onClick={() => void handleEnableBrowserAlerts()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-[11px] font-medium shrink-0 cursor-pointer"
              >
                <BellRing className="w-3 h-3" />
                <span>Turn On</span>
              </button>
            ) : null}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--clavion-border)]/70">
            {inbox.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-1.5">
                <Bell className="w-5 h-5 mx-auto text-[var(--clavion-ink-subtle)] opacity-60" />
                <div className="text-xs font-medium text-[var(--clavion-ink-muted)]">
                  All caught up
                </div>
                <div className="text-[11px] text-[var(--clavion-ink-subtle)]">
                  Reply alerts, scheduled digests, and workspace updates appear here silently.
                </div>
              </div>
            ) : (
              inbox.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    markNotificationRead(item.id);
                    if (item.conversationId && onSelectConversation) {
                      onSelectConversation(item.conversationId);
                      setOpen(false);
                    }
                  }}
                  className={`w-full px-3.5 py-2.5 flex items-start gap-2.5 text-left transition-colors cursor-pointer ${
                    item.read
                      ? 'hover:bg-[var(--clavion-surface-hover)] opacity-80'
                      : 'bg-[var(--clavion-accent-soft)]/35 hover:bg-[var(--clavion-accent-soft)]/55'
                  }`}
                >
                  <span className="mt-0.5 w-7 h-7 rounded-lg bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-[var(--clavion-accent-ink)] flex items-center justify-center shrink-0">
                    <CategoryIcon category={item.category} className="w-3.5 h-3.5" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[var(--clavion-ink)] truncate">
                        {item.title}
                      </span>
                      <span className="text-[10px] text-[var(--clavion-ink-subtle)] shrink-0">
                        {formatRelativeTime(item.createdAtMs)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--clavion-ink-muted)] line-clamp-2 mt-0.5 leading-snug">
                      {item.body}
                    </div>
                  </div>
                  {!item.read && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--clavion-accent)] mt-2 shrink-0" />
                  )}
                </button>
              ))
            )}
          </div>

          {onOpenSettings && (
            <div className="px-3.5 py-2 border-t border-[var(--clavion-border)] bg-[var(--clavion-surface)] flex items-center justify-between text-[11px]">
              <span className="text-[var(--clavion-ink-subtle)]">
                Screen {prefs.screenEnabled ? 'On' : 'Off'} · App {prefs.appEnabled ? 'On' : 'Off'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
                className="font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
              >
                Notification Settings
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
