export type NotificationCategory = 'reply' | 'digest' | 'system' | 'seasonal' | 'workspace';

export interface NotificationPrefs {
  screenEnabled: boolean;
  appEnabled: boolean;
  browserEnabled: boolean;
}

export interface AppNotificationItem {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  createdAtMs: number;
  read: boolean;
  conversationId?: string;
}

export interface EmitNotificationInput {
  title: string;
  body: string;
  category?: NotificationCategory;
  tag?: string;
  conversationId?: string;
  /** When false, OS/browser popup is only shown when tab is backgrounded/minimized. Defaults to true for high-signal events. */
  alwaysShowBrowser?: boolean;
}

const PREFS_KEY = 'clavion_notification_prefs_v1';
const INBOX_KEY = 'clavion_notification_inbox_v1';
const MAX_INBOX_ITEMS = 40;

export const NOTIFICATIONS_UPDATED_EVENT = 'clavion:notifications-updated';
export const SCREEN_NOTIFICATION_EVENT = 'clavion:screen-notification';

const DEFAULT_PREFS: NotificationPrefs = {
  screenEnabled: true,
  appEnabled: true,
  browserEnabled: true,
};

export function loadNotificationPrefs(): NotificationPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      screenEnabled: typeof parsed.screenEnabled === 'boolean' ? parsed.screenEnabled : true,
      appEnabled: typeof parsed.appEnabled === 'boolean' ? parsed.appEnabled : true,
      browserEnabled: typeof parsed.browserEnabled === 'boolean' ? parsed.browserEnabled : true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  if (Notification.permission === 'denied') {
    return 'denied';
  }
  try {
    const result = await Notification.requestPermission();
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
    return result;
  } catch {
    return Notification.permission;
  }
}

export function loadNotificationInbox(): AppNotificationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(INBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AppNotificationItem[]).slice(0, MAX_INBOX_ITEMS) : [];
  } catch {
    return [];
  }
}

function saveNotificationInbox(items: AppNotificationItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INBOX_KEY, JSON.stringify(items.slice(0, MAX_INBOX_ITEMS)));
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function markNotificationRead(id: string): void {
  const next = loadNotificationInbox().map((item) =>
    item.id === id ? { ...item, read: true } : item,
  );
  saveNotificationInbox(next);
}

export function markAllNotificationsRead(): void {
  const next = loadNotificationInbox().map((item) => ({ ...item, read: true }));
  saveNotificationInbox(next);
}

export function clearNotificationInbox(): void {
  saveNotificationInbox([]);
}

async function dispatchNativeBrowserAlert(
  title: string,
  body: string,
  tag: string,
): Promise<void> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/favicon-32x32.png',
    tag,
    silent: true, // Strictly silent per user preference
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.active && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Fall back to standard Notification constructor below
  }

  try {
    const n = new Notification(title, options);
    n.onclick = () => {
      try {
        window.focus();
        n.close();
      } catch {
        // Ignore window focus restrictions in iframes
      }
    };
  } catch {
    // Ignore restricted frame/WebView errors
  }
}

/**
 * Dispatches a unified silent notification across:
 * 1) In-App Inbox (Bell drawer)
 * 2) Screen Banner Stack (on-screen visual card)
 * 3) Native Browser / Desktop / PWA OS Notification (ServiceWorker + Notification API)
 */
export function emitAppNotification(input: EmitNotificationInput): AppNotificationItem | null {
  if (typeof window === 'undefined') return null;

  const prefs = loadNotificationPrefs();
  const item: AppNotificationItem = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: input.title.trim(),
    body: input.body.trim(),
    category: input.category || 'system',
    createdAtMs: Date.now(),
    read: false,
    ...(input.conversationId ? { conversationId: input.conversationId } : {}),
  };

  if (prefs.appEnabled) {
    const current = loadNotificationInbox();
    saveNotificationInbox([item, ...current].slice(0, MAX_INBOX_ITEMS));
  }

  if (prefs.screenEnabled) {
    window.dispatchEvent(new CustomEvent<AppNotificationItem>(SCREEN_NOTIFICATION_EVENT, { detail: item }));
  }

  const isBackgrounded =
    typeof document !== 'undefined' && document.visibilityState === 'hidden';
  if (prefs.browserEnabled && (input.alwaysShowBrowser !== false || isBackgrounded)) {
    void dispatchNativeBrowserAlert(
      item.title,
      item.body,
      input.tag || `clavion-${item.category}`,
    );
  }

  return item;
}
