import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AttachmentMeta,
  ChatMessageRecord,
  CitationItem,
  ConversationRecord,
  IntelligenceMode,
  MemoryCategory,
  MemoryItemRecord,
  ThemePreference,
  UserProfileRecord,
} from '../types/clavion';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';

export function generateRecordId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'rec';
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${cleanPrefix}_${uuid}`.slice(0, 128);
}

function tsToMillis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (value && typeof value === 'object' && 'toMillis' in value) {
    const fn = (value as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn.call(value);
  }
  return Date.now();
}

function sanitizeCitations(citations: CitationItem[]): CitationItem[] {
  return citations
    .filter(
      (c) =>
        c &&
        typeof c.url === 'string' &&
        /^https?:\/\/.+/i.test(c.url.trim()) &&
        typeof c.title === 'string',
    )
    .slice(0, 12)
    .map((c) => ({
      title: (c.title.trim() || c.url).slice(0, 200),
      url: c.url.trim().slice(0, 500),
    }));
}

function sanitizeAttachments(attachments: AttachmentMeta[]): AttachmentMeta[] {
  return attachments
    .filter((a) => a && typeof a.name === 'string' && typeof a.mimeType === 'string')
    .slice(0, 5)
    .map((a) => ({
      name: (a.name.trim() || 'attachment').slice(0, 200),
      mimeType: (a.mimeType.trim() || 'application/octet-stream').slice(0, 120),
      size: Math.max(0, Math.min(25_000_000, Math.trunc(a.size || 0))),
    }));
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
): Promise<UserProfileRecord> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid,
        displayName: String(data.displayName || displayName || 'User').slice(0, 100),
        theme: (data.theme as ThemePreference) || 'system',
        defaultMode: (data.defaultMode as IntelligenceMode) || 'auto',
        customInstructions: String(data.customInstructions || '').slice(0, 2000),
        memoryEnabled: data.memoryEnabled !== false,
      };
    }

    const cleanName = (displayName.trim() || 'Clavion User').slice(0, 100);
    await setDoc(ref, {
      uid,
      displayName: cleanName,
      theme: 'system',
      defaultMode: 'auto',
      customInstructions: '',
      memoryEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid,
      displayName: cleanName,
      theme: 'system',
      defaultMode: 'auto',
      customInstructions: '',
      memoryEnabled: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Omit<UserProfileRecord, 'uid'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.displayName === 'string') {
      payload.displayName = (updates.displayName.trim() || 'User').slice(0, 100);
    }
    if (updates.theme) {
      payload.theme = updates.theme === 'golden' ? 'light' : updates.theme;
    }
    if (updates.defaultMode) {
      payload.defaultMode = updates.defaultMode;
    }
    if (typeof updates.customInstructions === 'string') {
      payload.customInstructions = updates.customInstructions.slice(0, 2000);
    }
    if (typeof updates.memoryEnabled === 'boolean') {
      payload.memoryEnabled = updates.memoryEnabled;
    }
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeConversations(
  uid: string,
  onData: (conversations: ConversationRecord[]) => void,
  onError: (error: Error) => void,
): () => void {
  const path = 'conversations';
  const q = query(collection(db, path), where('userId', '==', uid), limit(80));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ConversationRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId),
          title: String(data.title || 'New Conversation'),
          mode: (data.mode as IntelligenceMode) || 'auto',
          pinned: Boolean(data.pinned),
          messageCount: Number(data.messageCount || 0),
          lastMessagePreview: String(data.lastMessagePreview || ''),
          createdAtMs: tsToMillis(data.createdAt),
          updatedAtMs: tsToMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAtMs - a.updatedAtMs;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeMessages(
  uid: string,
  conversationId: string,
  onData: (messages: ChatMessageRecord[]) => void,
  onError: (error: Error) => void,
): () => void {
  const path = `conversations/${conversationId}/messages`;
  const q = query(collection(db, path), where('userId', '==', uid), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ChatMessageRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId),
          role: data.role === 'assistant' ? 'assistant' : 'user',
          content: String(data.content || ''),
          mode: (data.mode as IntelligenceMode) || 'auto',
          detectedIntent: String(data.detectedIntent || ''),
          reasoningSummary: String(data.reasoningSummary || ''),
          citations: Array.isArray(data.citations) ? (data.citations as CitationItem[]) : [],
          attachments: Array.isArray(data.attachments)
            ? (data.attachments as AttachmentMeta[])
            : [],
          createdAtMs: tsToMillis(data.createdAt),
        };
      });
      items.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createConversation(
  uid: string,
  conversationId: string,
  title: string,
  mode: IntelligenceMode,
): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    await setDoc(doc(db, 'conversations', conversationId), {
      userId: uid,
      title: (title.trim() || 'New Conversation').slice(0, 160),
      mode,
      pinned: false,
      messageCount: 0,
      lastMessagePreview: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameOrPinConversation(
  conversationId: string,
  updates: { title?: string; pinned?: boolean },
): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.title === 'string') {
      payload.title = (updates.title.trim() || 'New Conversation').slice(0, 160);
    }
    if (typeof updates.pinned === 'boolean') {
      payload.pinned = updates.pinned;
    }
    await updateDoc(doc(db, 'conversations', conversationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateConversationActivity(
  conversationId: string,
  updates: {
    title?: string;
    messageCount: number;
    lastMessagePreview: string;
    mode: IntelligenceMode;
  },
): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    const payload: Record<string, unknown> = {
      messageCount: Math.max(0, Math.min(10000, Math.trunc(updates.messageCount))),
      lastMessagePreview: updates.lastMessagePreview.slice(0, 240),
      mode: updates.mode,
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.title === 'string' && updates.title.trim()) {
      payload.title = updates.title.trim().slice(0, 160);
    }
    await updateDoc(doc(db, 'conversations', conversationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteConversation(uid: string, conversationId: string): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    while (true) {
      const msgQuery = query(
        collection(db, `conversations/${conversationId}/messages`),
        where('userId', '==', uid),
        limit(200),
      );
      const snap = await getDocs(msgQuery);
      if (snap.empty) break;
      const batch = writeBatch(db);
      for (const msgDoc of snap.docs) {
        batch.delete(msgDoc.ref);
      }
      await batch.commit();
      if (snap.size < 200) break;
    }
    await deleteDoc(doc(db, 'conversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createChatMessage(
  uid: string,
  conversationId: string,
  message: {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    mode: IntelligenceMode;
    detectedIntent?: string;
    reasoningSummary?: string;
    citations?: CitationItem[];
    attachments?: AttachmentMeta[];
  },
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${message.id}`;
  try {
    await setDoc(doc(db, 'conversations', conversationId, 'messages', message.id), {
      userId: uid,
      role: message.role,
      content: message.content.slice(0, 65000),
      mode: message.mode,
      detectedIntent: (message.detectedIntent || '').slice(0, 80),
      reasoningSummary: (message.reasoningSummary || '').slice(0, 2000),
      citations: sanitizeCitations(message.citations || []),
      attachments: sanitizeAttachments(message.attachments || []),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChatMessage(
  conversationId: string,
  messageId: string,
  updates: {
    content: string;
    mode: IntelligenceMode;
    detectedIntent?: string;
    reasoningSummary?: string;
    citations?: CitationItem[];
  },
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      content: updates.content.slice(0, 65000),
      mode: updates.mode,
      detectedIntent: (updates.detectedIntent || '').slice(0, 80),
      reasoningSummary: (updates.reasoningSummary || '').slice(0, 2000),
      citations: sanitizeCitations(updates.citations || []),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChatMessage(
  conversationId: string,
  messageId: string,
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'conversations', conversationId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeMemories(
  uid: string,
  onData: (memories: MemoryItemRecord[]) => void,
  onError: (error: Error) => void,
): () => void {
  const path = 'memories';
  const q = query(collection(db, path), where('userId', '==', uid), limit(60));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: MemoryItemRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId),
          content: String(data.content || ''),
          category: (data.category as MemoryCategory) || 'fact',
          active: data.active !== false,
          createdAtMs: tsToMillis(data.createdAt),
          updatedAtMs: tsToMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createMemoryItem(
  uid: string,
  content: string,
  category: MemoryCategory,
): Promise<string> {
  const memoryId = generateRecordId('mem');
  const path = `memories/${memoryId}`;
  try {
    await setDoc(doc(db, 'memories', memoryId), {
      userId: uid,
      content: content.trim().slice(0, 600),
      category,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return memoryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMemoryItem(
  memoryId: string,
  updates: { content?: string; category?: MemoryCategory; active?: boolean },
): Promise<void> {
  const path = `memories/${memoryId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.content === 'string') {
      payload.content = updates.content.trim().slice(0, 600);
    }
    if (updates.category) {
      payload.category = updates.category;
    }
    if (typeof updates.active === 'boolean') {
      payload.active = updates.active;
    }
    await updateDoc(doc(db, 'memories', memoryId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMemoryItem(memoryId: string): Promise<void> {
  const path = `memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'memories', memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
