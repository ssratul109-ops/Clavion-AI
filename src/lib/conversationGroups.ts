import type { ChatMessageRecord, ConversationRecord } from '../types/clavion';

export interface ConversationGroup {
  id: 'pinned' | 'today' | 'yesterday' | 'prev_7' | 'prev_30' | 'older';
  label: string;
  items: ConversationRecord[];
}

export function startOfLocalDayMs(referenceMs: number): number {
  const d = new Date(referenceMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function groupConversationsByDate(
  conversations: ConversationRecord[],
  nowMs: number = Date.now(),
): ConversationGroup[] {
  const todayStart = startOfLocalDayMs(nowMs);
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
  const sevenDaysStart = todayStart - 7 * 24 * 60 * 60 * 1000;
  const thirtyDaysStart = todayStart - 30 * 24 * 60 * 60 * 1000;

  const pinned: ConversationRecord[] = [];
  const today: ConversationRecord[] = [];
  const yesterday: ConversationRecord[] = [];
  const prev7: ConversationRecord[] = [];
  const prev30: ConversationRecord[] = [];
  const older: ConversationRecord[] = [];

  const sorted = [...conversations].sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  for (const conv of sorted) {
    if (conv.pinned) {
      pinned.push(conv);
      continue;
    }
    const ts = Number.isFinite(conv.updatedAtMs) ? conv.updatedAtMs : conv.createdAtMs;
    if (ts >= todayStart) {
      today.push(conv);
    } else if (ts >= yesterdayStart) {
      yesterday.push(conv);
    } else if (ts >= sevenDaysStart) {
      prev7.push(conv);
    } else if (ts >= thirtyDaysStart) {
      prev30.push(conv);
    } else {
      older.push(conv);
    }
  }

  const buckets: ConversationGroup[] = [
    { id: 'pinned', label: 'Pinned', items: pinned },
    { id: 'today', label: 'Today', items: today },
    { id: 'yesterday', label: 'Yesterday', items: yesterday },
    { id: 'prev_7', label: 'Previous 7 days', items: prev7 },
    { id: 'prev_30', label: 'Previous 30 days', items: prev30 },
    { id: 'older', label: 'Older', items: older },
  ];

  return buckets.filter((g) => g.items.length > 0);
}

export function buildConversationsJsonExport(params: {
  conversations: ConversationRecord[];
  messagesByConvId: Record<string, ChatMessageRecord[]>;
  userEmail?: string | null;
  exportedAtIso?: string;
}): string {
  const payload = {
    platform: 'Clavion',
    exportedAt: params.exportedAtIso || new Date().toISOString(),
    account: params.userEmail || 'Local Workspace',
    conversationCount: params.conversations.length,
    conversations: params.conversations.map((conv) => ({
      id: conv.id,
      title: conv.title,
      mode: conv.mode,
      pinned: conv.pinned,
      createdAt: new Date(conv.createdAtMs).toISOString(),
      updatedAt: new Date(conv.updatedAtMs).toISOString(),
      messages: (params.messagesByConvId[conv.id] || []).map((msg) => ({
        id: msg.id,
        role: msg.role,
        content: msg.content,
        mode: msg.mode,
        modelUsed: msg.modelUsed || null,
        createdAt: new Date(msg.createdAtMs).toISOString(),
        citations: msg.citations || [],
      })),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function buildConversationsMarkdownExport(params: {
  conversations: ConversationRecord[];
  messagesByConvId: Record<string, ChatMessageRecord[]>;
}): string {
  const lines: string[] = [
    '# Clavion Workspace Export',
    `Exported: ${new Date().toISOString()}`,
    `Conversations: ${params.conversations.length}`,
    '',
  ];

  for (const conv of params.conversations) {
    lines.push(`## ${conv.title || 'Untitled Conversation'}`);
    lines.push(`- Mode: ${conv.mode} | Updated: ${new Date(conv.updatedAtMs).toLocaleString()}`);
    lines.push('');
    const msgs = params.messagesByConvId[conv.id] || [];
    if (msgs.length === 0) {
      lines.push(`*Preview:* ${conv.lastMessagePreview || 'No locally cached messages.'}`);
      lines.push('');
      continue;
    }
    for (const msg of msgs) {
      const speaker = msg.role === 'user' ? 'You' : 'Clavion';
      lines.push(`### ${speaker}`);
      lines.push(msg.content);
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  }
  return lines.join('\n');
}
