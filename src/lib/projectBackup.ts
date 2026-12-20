import type {
  ChatMessageRecord,
  ConversationRecord,
  IntelligenceMode,
  MemoryCategory,
  MemoryItemRecord,
  ProjectWorkspace,
} from '../types/clavion';

export interface ProjectBackupPayload {
  format: 'clavion-project-backup-v1';
  exportedAt: string;
  project: {
    id: string;
    name: string;
    description: string;
    instructions: string;
  };
  conversations: Array<{
    title: string;
    mode: IntelligenceMode;
    pinned: boolean;
    messages: Array<{
      role: 'user' | 'assistant';
      content: string;
      mode: IntelligenceMode;
    }>;
  }>;
  memories: Array<{
    content: string;
    category: MemoryCategory;
    active: boolean;
  }>;
}

const VALID_MODES = new Set<IntelligenceMode>(['auto', 'deep_think', 'research', 'expert', 'creative']);
const VALID_CATEGORIES = new Set<MemoryCategory>(['preference', 'project', 'style', 'fact']);

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildProjectBackupJson(
  project: ProjectWorkspace,
  conversations: ConversationRecord[],
  messagesByConv: Record<string, ChatMessageRecord[]>,
  memories: MemoryItemRecord[],
): string {
  const payload: ProjectBackupPayload = {
    format: 'clavion-project-backup-v1',
    exportedAt: new Date().toISOString(),
    project: {
      id: project.id,
      name: project.name.slice(0, 80),
      description: project.description.slice(0, 200),
      instructions: project.instructions.slice(0, 3000),
    },
    conversations: conversations.slice(0, 60).map((c) => ({
      title: c.title.slice(0, 160),
      mode: VALID_MODES.has(c.mode) ? c.mode : 'auto',
      pinned: Boolean(c.pinned),
      messages: (messagesByConv[c.id] || []).slice(0, 150).map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content.slice(0, 65000),
        mode: VALID_MODES.has(m.mode) ? m.mode : 'auto',
      })),
    })),
    memories: memories.slice(0, 120).map((m) => ({
      content: m.content.slice(0, 600),
      category: VALID_CATEGORIES.has(m.category) ? m.category : 'fact',
      active: m.active !== false,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseProjectBackupJson(rawJson: string): {
  data: ProjectBackupPayload | null;
  error?: string;
} {
  if (!rawJson || rawJson.length > 5_000_000) {
    return { data: null, error: 'Project backup file is empty or exceeds 5 MB.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { data: null, error: 'Invalid JSON file.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { data: null, error: 'Invalid backup structure.' };
  }
  const obj = parsed as Partial<ProjectBackupPayload>;
  if (!obj.project || typeof obj.project.name !== 'string' || !obj.project.name.trim()) {
    return { data: null, error: 'Backup is missing project details.' };
  }
  const project: ProjectBackupPayload['project'] = {
    id: typeof obj.project.id === 'string' && obj.project.id.trim() ? obj.project.id.trim() : `proj_${Date.now()}`,
    name: obj.project.name.trim().slice(0, 80),
    description: typeof obj.project.description === 'string' ? obj.project.description.trim().slice(0, 200) : '',
    instructions: typeof obj.project.instructions === 'string' ? obj.project.instructions.trim().slice(0, 3000) : '',
  };

  const conversations: ProjectBackupPayload['conversations'] = Array.isArray(obj.conversations)
    ? obj.conversations
        .slice(0, 60)
        .filter((c): c is NonNullable<typeof c> => Boolean(c && typeof c === 'object' && typeof c.title === 'string'))
        .map((c) => ({
          title: c.title.trim().slice(0, 160) || 'Restored Chat',
          mode: VALID_MODES.has(c.mode) ? c.mode : 'auto',
          pinned: Boolean(c.pinned),
          messages: Array.isArray(c.messages)
            ? c.messages
                .slice(0, 150)
                .filter((m): m is NonNullable<typeof m> => Boolean(m && typeof m === 'object' && typeof m.content === 'string'))
                .map((m) => ({
                  role: m.role === 'assistant' ? 'assistant' : 'user',
                  content: m.content.slice(0, 65000),
                  mode: VALID_MODES.has(m.mode) ? m.mode : 'auto',
                }))
            : [],
        }))
    : [];

  const memories: ProjectBackupPayload['memories'] = Array.isArray(obj.memories)
    ? obj.memories
        .slice(0, 120)
        .filter((m): m is NonNullable<typeof m> => Boolean(m && typeof m === 'object' && typeof m.content === 'string' && m.content.trim().length >= 2))
        .map((m) => ({
          content: m.content.trim().slice(0, 600),
          category: VALID_CATEGORIES.has(m.category) ? m.category : 'fact',
          active: m.active !== false,
        }))
    : [];

  return {
    data: {
      format: 'clavion-project-backup-v1',
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      project,
      conversations,
      memories,
    },
  };
}

export function buildProjectExportHtml(
  project: ProjectWorkspace,
  conversations: ConversationRecord[],
  messagesByConv: Record<string, ChatMessageRecord[]>,
  memories: MemoryItemRecord[],
): string {
  const safeName = escapeHtml(project.name);
  const safeDesc = project.description ? `<p class="desc" dir="auto">${escapeHtml(project.description)}</p>` : '';
  const safeInstr = project.instructions
    ? `<section class="card"><h2>Workspace Instructions</h2><pre class="plain" dir="auto">${escapeHtml(project.instructions)}</pre></section>`
    : '';

  const memSection =
    memories.length > 0
      ? `<section class="card"><h2>Saved Memories (${memories.length})</h2><ul>${memories
          .map(
            (m) =>
              `<li dir="auto"><strong>${escapeHtml(m.category)}</strong>: ${escapeHtml(m.content)}${m.active ? '' : ' <em>(paused)</em>'}</li>`,
          )
          .join('')}</ul></section>`
      : '';

  const chatsSection =
    conversations.length > 0
      ? conversations
          .map((c, idx) => {
            const msgs = messagesByConv[c.id] || [];
            const turnsHtml = msgs
              .map(
                (m) =>
                  `<div class="turn ${m.role}"><div class="role">${m.role === 'user' ? 'You' : 'Clavion'}</div><div class="text" dir="auto">${escapeHtml(m.content)}</div></div>`,
              )
              .join('\n');
            return `<section class="chat-block"><h2 dir="auto">${idx + 1}. ${escapeHtml(c.title)}</h2>${
              turnsHtml || '<p class="muted">No messages saved in this chat.</p>'
            }</section>`;
          })
          .join('\n')
      : '<section class="card"><p class="muted">No chats linked to this project yet.</p></section>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeName} — Clavion Project Export</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;600&family=Noto+Sans+Bengali:wght@400;600&family=Noto+Sans+Devanagari:wght@400;600&family=Noto+Sans+JP:wght@400;600&family=Noto+Sans+KR:wght@400;600&family=Noto+Sans+SC:wght@400;600&family=Noto+Sans:wght@400;600&display=swap" rel="stylesheet" />
<style>
  @page { margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  body { font-family: "Noto Sans", "Noto Sans Bengali", "Noto Sans Devanagari", "Noto Sans Arabic", "Noto Sans SC", "Noto Sans JP", "Noto Sans KR", "Plus Jakarta Sans", system-ui, sans-serif; color: #1F1D1A; background: #FFFFFF; max-width: 820px; margin: 28px auto; padding: 0 20px; line-height: 1.65; }
  header { border-bottom: 1px solid #E5E0D6; padding-bottom: 14px; margin-bottom: 22px; }
  h1 { margin: 0 0 6px; font-size: 24px; }
  h2 { margin: 0 0 10px; font-size: 16px; color: #1F1D1A; }
  .desc { margin: 0 0 6px; color: #5C574F; font-size: 14px; }
  .meta, .muted { color: #7B746A; font-size: 12px; }
  .card { border: 1px solid #E5E0D6; border-radius: 12px; padding: 14px 16px; margin-bottom: 18px; break-inside: avoid-page; }
  .plain { margin: 0; white-space: pre-wrap; font-family: inherit; font-size: 13px; color: #3D3934; }
  ul { margin: 6px 0 0 18px; padding: 0; font-size: 13px; }
  li { margin-bottom: 4px; }
  .chat-block { margin-bottom: 24px; page-break-inside: auto; }
  .turn { border: 1px solid #ECE8DF; border-radius: 10px; padding: 10px 14px; margin-bottom: 10px; break-inside: avoid-page; }
  .turn.user { background: #F5F2EC; }
  .role { font-size: 11px; font-weight: 700; color: #4349B0; margin-bottom: 4px; }
  .text { white-space: pre-wrap; word-break: break-word; font-size: 13.5px; }
</style>
</head>
<body>
  <header>
    <h1 dir="auto">${safeName}</h1>
    ${safeDesc}
    <div class="meta">Exported from Clavion · ${escapeHtml(new Date().toLocaleString())} · ${conversations.length} chats · ${memories.length} memories</div>
  </header>
  ${safeInstr}
  ${memSection}
  ${chatsSection}
</body>
</html>`;
}

export function triggerPrintablePdf(html: string): boolean {
  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => iframe.remove(), 1200);
      }
    };
    return true;
  } catch {
    return false;
  }
}

export function downloadTextFile(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
