import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearNotificationInbox,
  emitAppNotification,
  loadNotificationInbox,
  loadNotificationPrefs,
  markAllNotificationsRead,
  markNotificationRead,
  saveNotificationPrefs,
  SCREEN_NOTIFICATION_EVENT,
} from '../src/lib/notificationCenter.ts';

function installMockBrowser(permission: NotificationPermission = 'granted') {
  const storage = new Map<string, string>();
  const dispatched: Array<{ type: string; detail?: unknown }> = [];
  const nativeCalls: Array<{ title: string; options: NotificationOptions | undefined }> = [];

  class MockCustomEvent<T = unknown> {
    type: string;
    detail?: T;
    constructor(type: string, init?: { detail?: T }) {
      this.type = type;
      this.detail = init?.detail;
    }
  }

  class MockNotification {
    static permission = permission;
    static async requestPermission(): Promise<NotificationPermission> {
      return permission;
    }
    onclick: (() => void) | null = null;
    close() {}
    constructor(title: string, options?: NotificationOptions) {
      nativeCalls.push({ title, options });
    }
  }

  const mockWindow = {
    localStorage: {
      getItem: (k: string) => (storage.has(k) ? storage.get(k)! : null),
      setItem: (k: string, v: string) => {
        storage.set(k, v);
      },
      removeItem: (k: string) => {
        storage.delete(k);
      },
    },
    dispatchEvent: (ev: { type: string; detail?: unknown }) => {
      dispatched.push({ type: ev.type, detail: ev.detail });
      return true;
    },
    focus: () => {},
  };

  Object.assign(globalThis, {
    window: mockWindow,
    CustomEvent: MockCustomEvent,
    Notification: MockNotification,
    document: { visibilityState: 'visible' },
  });

  return { dispatched, nativeCalls, storage };
}

describe('Silent Unified Notification Center (Screen · App · Browser)', () => {
  beforeEach(() => {
    installMockBrowser('granted');
  });

  it('defaults screen, app inbox, and browser alerts to enabled', () => {
    const prefs = loadNotificationPrefs();
    assert.deepEqual(prefs, {
      screenEnabled: true,
      appEnabled: true,
      browserEnabled: true,
    });
  });

  it('emits silent notifications to screen event, app inbox, and native Browser Notification', async () => {
    const { dispatched, nativeCalls } = installMockBrowser('granted');

    const created = emitAppNotification({
      title: 'Reply ready',
      body: 'Completed analysis with structured steps.',
      category: 'reply',
      conversationId: 'conv_123',
      alwaysShowBrowser: true,
    });

    assert.ok(created);
    assert.equal(created.read, false);
    assert.equal(created.conversationId, 'conv_123');

    const inbox = loadNotificationInbox();
    assert.equal(inbox.length, 1);
    assert.equal(inbox[0]?.title, 'Reply ready');

    const screenEvents = dispatched.filter((e) => e.type === SCREEN_NOTIFICATION_EVENT);
    assert.equal(screenEvents.length, 1);

    // Wait a tick for async dispatchNativeBrowserAlert
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(nativeCalls.length, 1);
    assert.equal(nativeCalls[0]?.title, 'Reply ready');
    assert.equal(nativeCalls[0]?.options?.silent, true);
  });

  it('caps in-app inbox history at 40 items and handles read/clear operations', () => {
    for (let i = 0; i < 45; i++) {
      emitAppNotification({
        title: `Update ${i}`,
        body: `Message ${i}`,
        category: 'system',
        alwaysShowBrowser: false,
      });
    }

    const inbox = loadNotificationInbox();
    assert.equal(inbox.length, 40);
    assert.equal(inbox[0]?.title, 'Update 44');

    markNotificationRead(inbox[0]!.id);
    assert.equal(loadNotificationInbox()[0]?.read, true);

    markAllNotificationsRead();
    assert.equal(
      loadNotificationInbox().every((item) => item.read),
      true,
    );

    clearNotificationInbox();
    assert.equal(loadNotificationInbox().length, 0);
  });

  it('respects individual channel toggles when saving preferences', () => {
    const { dispatched, nativeCalls } = installMockBrowser('granted');
    saveNotificationPrefs({
      screenEnabled: false,
      appEnabled: true,
      browserEnabled: false,
    });

    emitAppNotification({
      title: 'Digest Ready',
      body: 'Morning brief completed.',
      category: 'digest',
      alwaysShowBrowser: true,
    });

    assert.equal(loadNotificationInbox().length, 1);
    assert.equal(dispatched.filter((e) => e.type === SCREEN_NOTIFICATION_EVENT).length, 0);
    assert.equal(nativeCalls.length, 0);
  });

  it('ensures ambient Soundscape and burst sound effects are completely removed', () => {
    const appSource = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    const overlaySource = fs.readFileSync(path.resolve('src/components/SeasonalOverlay.tsx'), 'utf8');

    assert.equal(appSource.includes('supernaturalAudio'), false);
    assert.equal(appSource.includes('Soundscape'), false);
    assert.equal(overlaySource.includes('playBurstSound'), false);
    assert.equal(fs.existsSync(path.resolve('src/lib/supernaturalAudio.ts')), false);
  });
});
