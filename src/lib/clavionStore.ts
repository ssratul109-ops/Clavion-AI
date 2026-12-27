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
        theme: data.theme === 'light' || data.theme === 'dark' || data.theme === 'system' ? data.theme : 'light',
        defaultMode: (data.defaultMode as IntelligenceMode) || 'auto',
        customInstructions: String(data.customInstructions || '').slice(0, 2000),
        memoryEnabled: data.memoryEnabled !== false,
      };
    }

    const cleanName = (displayName.trim() || 'Clavion User').slice(0, 100);
    await setDoc(ref, {
      uid,
      displayName: cleanName,
      theme: 'light',
      defaultMode: 'auto',
      customInstructions: '',
      memoryEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid,
      displayName: cleanName,
      theme: 'light',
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
      payload.theme =
        updates.theme === 'light' || updates.theme === 'dark' || updates.theme === 'system'
          ? updates.theme
          : 'system';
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

export async function fetchConversationMessages(
  uid: string,
  conversationId: string,
): Promise<ChatMessageRecord[]> {
  const path = `conversations/${conversationId}/messages`;
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(200));
    const snapshot = await getDocs(q);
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
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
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
  const q = query(collection(db, path), where('userId', '==', uid), limit(120));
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

export interface SharedChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface SharedChatRecord {
  shareId: string;
  title: string;
  turns: SharedChatTurn[];
  turnCount: number;
  createdAtMs: number;
}

export async function createSharedChat(
  uid: string,
  title: string,
  messages: ChatMessageRecord[],
): Promise<{ shareId: string; url: string }> {
  const shareId = generateRecordId('shr');
  const path = `shared_chats/${shareId}`;
  const turns: SharedChatTurn[] = messages
    .filter((m) => m.content && m.content.trim().length > 0)
    .slice(0, 60)
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content.slice(0, 32000),
    }));
  if (turns.length === 0) {
    throw new Error('There are no messages to share yet.');
  }
  try {
    await setDoc(doc(db, 'shared_chats', shareId), {
      ownerId: uid,
      title: (title.trim() || 'Shared Conversation').slice(0, 160),
      turns,
      turnCount: turns.length,
      createdAt: serverTimestamp(),
    });
    const base =
      typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
    return { shareId, url: `${base}?share=${shareId}` };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getSharedChat(shareId: string): Promise<SharedChatRecord | null> {
  const cleanId = shareId.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) return null;
  const path = `shared_chats/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'shared_chats', cleanId));
    if (!snap.exists()) return null;
    const data = snap.data();
    const rawTurns = Array.isArray(data.turns) ? data.turns : [];
    return {
      shareId: snap.id,
      title: String(data.title || 'Shared Conversation'),
      turns: rawTurns.map((t: Record<string, unknown>) => ({
        role: t.role === 'assistant' ? 'assistant' : 'user',
        content: String(t.content || ''),
      })),
      turnCount: Number(data.turnCount || rawTurns.length || 0),
      createdAtMs: tsToMillis(data.createdAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteSharedChat(shareId: string): Promise<void> {
  const path = `shared_chats/${shareId}`;
  try {
    await deleteDoc(doc(db, 'shared_chats', shareId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CloudPromptTemplate {
  id: string;
  title: string;
  category: string;
  prompt: string;
}

export async function fetchPromptTemplates(uid: string): Promise<CloudPromptTemplate[]> {
  const path = 'prompt_templates';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ''),
          category: String(data.category || 'General'),
          prompt: String(data.prompt || ''),
          updatedAtMs: tsToMillis(data.updatedAt),
        };
      })
      .filter((t) => t.title && t.prompt)
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .map(({ id, title, category, prompt }) => ({ id, title, category, prompt }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePromptTemplateCloud(
  uid: string,
  tpl: CloudPromptTemplate,
  isNew: boolean,
): Promise<void> {
  const cleanId = tpl.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || generateRecordId('tpl');
  const path = `prompt_templates/${cleanId}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'prompt_templates', cleanId), {
        userId: uid,
        title: tpl.title.trim().slice(0, 120),
        category: (tpl.category.trim() || 'General').slice(0, 48),
        prompt: tpl.prompt.trim().slice(0, 8000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'prompt_templates', cleanId), {
        title: tpl.title.trim().slice(0, 120),
        category: (tpl.category.trim() || 'General').slice(0, 48),
        prompt: tpl.prompt.trim().slice(0, 8000),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deletePromptTemplateCloud(templateId: string): Promise<void> {
  const path = `prompt_templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'prompt_templates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function replacePromptTemplatesCloud(
  uid: string,
  previousIds: string[],
  nextTemplates: CloudPromptTemplate[],
): Promise<CloudPromptTemplate[]> {
  const path = 'prompt_templates';
  try {
    const batch = writeBatch(db);
    for (const rawId of previousIds.slice(0, 100)) {
      const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      if (cleanId) {
        batch.delete(doc(db, 'prompt_templates', cleanId));
      }
    }
    const created: CloudPromptTemplate[] = nextTemplates.slice(0, 30).map((tpl) => {
      const newId = generateRecordId('tpl');
      const item: CloudPromptTemplate = {
        id: newId,
        title: tpl.title.trim().slice(0, 120),
        category: (tpl.category.trim() || 'General').slice(0, 48),
        prompt: tpl.prompt.trim().slice(0, 8000),
      };
      batch.set(doc(db, 'prompt_templates', newId), {
        userId: uid,
        title: item.title,
        category: item.category,
        prompt: item.prompt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return item;
    });
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchMessageFeedbackMap(
  uid: string,
): Promise<Record<string, 'up' | 'down'>> {
  const path = 'message_feedback';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(200));
    const snap = await getDocs(q);
    const out: Record<string, 'up' | 'down'> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const mid = String(data.messageId || '');
      const rating = data.rating === 'up' || data.rating === 'down' ? data.rating : null;
      if (mid && rating) out[mid] = rating;
    }
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function buildFeedbackDocId(uid: string, messageId: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const safeMsg = messageId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 72);
  return `${safeUid}_${safeMsg}`;
}

export async function saveMessageFeedbackCloud(
  uid: string,
  conversationId: string,
  messageId: string,
  rating: 'up' | 'down',
  modelUsed?: string,
): Promise<void> {
  const docId = buildFeedbackDocId(uid, messageId);
  const cleanConvId = conversationId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const cleanMsgId = messageId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `message_feedback/${docId}`;
  const ref = doc(db, 'message_feedback', docId);
  let exists = false;
  try {
    const existing = await getDoc(ref);
    exists = existing.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
  try {
    if (exists) {
      await updateDoc(ref, {
        rating,
        modelUsed: (modelUsed || '').slice(0, 100),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        conversationId: cleanConvId,
        messageId: cleanMsgId,
        rating,
        modelUsed: (modelUsed || '').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMessageFeedbackCloud(
  uid: string,
  messageId: string,
): Promise<void> {
  const docId = buildFeedbackDocId(uid, messageId);
  const path = `message_feedback/${docId}`;
  try {
    await deleteDoc(doc(db, 'message_feedback', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface AnswerVersionEntry {
  content: string;
  modelUsed?: string;
}

export async function fetchAnswerVersionsCloud(uid: string): Promise<{
  versionsByMsgId: Record<string, AnswerVersionEntry[]>;
  activeIdxByMsgId: Record<string, number>;
}> {
  const path = `users/${uid}/answer_versions`;
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(40));
    const snap = await getDocs(q);
    const versionsByMsgId: Record<string, AnswerVersionEntry[]> = {};
    const activeIdxByMsgId: Record<string, number> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const raw = Array.isArray(data.versions) ? data.versions : [];
      if (raw.length === 0) continue;
      versionsByMsgId[d.id] = raw.slice(0, 10).map((entry: Record<string, unknown>) => ({
        content: String(entry.content || ''),
        modelUsed: entry.modelUsed ? String(entry.modelUsed) : undefined,
      }));
      const idx = Number(data.activeIndex);
      activeIdxByMsgId[d.id] = Number.isInteger(idx)
        ? Math.max(0, Math.min(raw.length - 1, idx))
        : raw.length - 1;
    }
    return { versionsByMsgId, activeIdxByMsgId };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAnswerVersionStackCloud(
  uid: string,
  messageId: string,
  versions: AnswerVersionEntry[],
  activeIndex: number,
): Promise<void> {
  const cleanMsgId = messageId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanMsgId || versions.length === 0) return;
  const bounded = versions.slice(-10).map((v) => ({
    content: v.content.slice(0, 45000),
    modelUsed: (v.modelUsed || '').slice(0, 100),
  }));
  const clampedIdx = Math.max(0, Math.min(bounded.length - 1, Math.trunc(activeIndex)));
  const path = `users/${uid}/answer_versions/${cleanMsgId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'answer_versions', cleanMsgId), {
      userId: uid,
      messageId: cleanMsgId,
      versions: bounded,
      activeIndex: clampedIdx,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

