import { clearWorkspaceAccessToken } from './firebase';

export class WorkspaceAuthError extends Error {
  constructor(message = 'Your Google Workspace session expired. Please sign in again.') {
    super(message);
    this.name = 'WorkspaceAuthError';
  }
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start: string;
  end: string;
  isAllDay: boolean;
}

async function wsFetch(url: string, token: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) {
      clearWorkspaceAccessToken();
    }
    const errBody = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    const msg =
      errBody?.error?.message ||
      (res.status === 401
        ? 'Your Google session expired. Please reconnect Google Workspace.'
        : 'Permission denied for this Google Workspace action. Please reconnect with permissions.');
    throw new WorkspaceAuthError(msg);
  }
  return res;
}

function escapeDriveQuery(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function searchDriveFiles(
  token: string,
  searchQuery = '',
  pageSize = 20,
): Promise<DriveFileItem[]> {
  const qParts = ['trashed = false'];
  const cleaned = searchQuery.trim();
  if (cleaned) {
    qParts.push(`name contains '${escapeDriveQuery(cleaned)}'`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    pageSize: String(Math.min(50, Math.max(5, pageSize))),
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
  });
  const res = await wsFetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    token,
  );
  if (!res.ok) {
    throw new Error(`Could not load Google Drive files (${res.status}).`);
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function readDriveFileContent(
  token: string,
  file: DriveFileItem,
): Promise<string> {
  const googleMimeExport: Record<string, string> = {
    'application/vnd.google-apps.document': 'text/plain',
    'application/vnd.google-apps.spreadsheet': 'text/csv',
    'application/vnd.google-apps.presentation': 'text/plain',
  };
  const exportMime = googleMimeExport[file.mimeType];
  if (exportMime) {
    const res = await wsFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(exportMime)}`,
      token,
    );
    if (!res.ok) {
      throw new Error(`Unable to export "${file.name}" (${res.status}).`);
    }
    return (await res.text()).slice(0, 28_000);
  }

  const isTextLike =
    file.mimeType.startsWith('text/') ||
    file.mimeType === 'application/json' ||
    file.mimeType === 'application/xml' ||
    /\.(txt|md|csv|json|js|ts|tsx|py|html|css|xml|yaml|yml|log)$/i.test(file.name);
  if (!isTextLike) {
    throw new Error(
      `Direct text preview is available for Google Docs, Sheets, Slides, and text/code files. Open "${file.name}" in Drive for binary files.`,
    );
  }

  const res = await wsFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
    token,
  );
  if (!res.ok) {
    throw new Error(`Unable to read "${file.name}" (${res.status}).`);
  }
  return (await res.text()).slice(0, 28_000);
}

function decodeBase64Url(input: string): string {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 ? '='.repeat(4 - (normalized.length % 4)) : '';
    const binary = window.atob(normalized + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '';
  }
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

function extractPlainTextFromPayload(payload?: GmailPayloadPart): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return decodeBase64Url(part.body.data);
      }
    }
    for (const part of payload.parts) {
      const nested = extractPlainTextFromPayload(part);
      if (nested) return nested;
    }
  }
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

function getHeader(headers: Array<{ name?: string; value?: string }> | undefined, name: string): string {
  if (!headers) return '';
  const hit = headers.find((h) => h.name?.toLowerCase() === name.toLowerCase());
  return hit?.value || '';
}

export async function listGmailMessages(
  token: string,
  searchQuery = '',
  maxResults = 12,
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams({
    maxResults: String(Math.min(25, Math.max(1, maxResults))),
  });
  if (searchQuery.trim()) {
    params.set('q', searchQuery.trim());
  }
  const listRes = await wsFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    token,
  );
  if (!listRes.ok) {
    throw new Error(`Could not list Gmail messages (${listRes.status}).`);
  }
  const listData = (await listRes.json()) as {
    messages?: Array<{ id: string; threadId: string }>;
  };
  const ids = listData.messages || [];
  if (ids.length === 0) return [];

  const summaries = await Promise.all(
    ids.map(async (item): Promise<GmailMessageSummary | null> => {
      try {
        const metaRes = await wsFetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          token,
        );
        if (!metaRes.ok) return null;
        const msg = (await metaRes.json()) as {
          id: string;
          threadId: string;
          snippet?: string;
          payload?: { headers?: Array<{ name?: string; value?: string }> };
        };
        return {
          id: msg.id,
          threadId: msg.threadId,
          subject: getHeader(msg.payload?.headers, 'Subject') || '(No subject)',
          from: getHeader(msg.payload?.headers, 'From') || 'Unknown sender',
          date: getHeader(msg.payload?.headers, 'Date'),
          snippet: msg.snippet || '',
        };
      } catch {
        return null;
      }
    }),
  );

  return summaries.filter((m): m is GmailMessageSummary => Boolean(m));
}

export async function getGmailMessageDetail(
  token: string,
  messageId: string,
): Promise<GmailMessageDetail> {
  const res = await wsFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`,
    token,
  );
  if (!res.ok) {
    throw new Error(`Could not open email (${res.status}).`);
  }
  const msg = (await res.json()) as {
    id: string;
    threadId: string;
    snippet?: string;
    payload?: GmailPayloadPart & { headers?: Array<{ name?: string; value?: string }> };
  };
  const bodyText = extractPlainTextFromPayload(msg.payload).trim() || msg.snippet || '';
  return {
    id: msg.id,
    threadId: msg.threadId,
    subject: getHeader(msg.payload?.headers, 'Subject') || '(No subject)',
    from: getHeader(msg.payload?.headers, 'From') || 'Unknown sender',
    date: getHeader(msg.payload?.headers, 'Date'),
    snippet: msg.snippet || '',
    bodyText: bodyText.slice(0, 16_000),
  };
}

function encodeBase64UrlUtf8(raw: string): string {
  const bytes = new TextEncoder().encode(raw);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createGmailDraft(
  token: string,
  draft: { to: string; subject: string; body: string },
): Promise<{ id: string }> {
  const lines = [
    draft.to.trim() ? `To: ${draft.to.trim()}` : '',
    `Subject: ${draft.subject.trim() || '(Draft)'}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    '',
    draft.body,
  ].filter((line, idx) => idx >= 2 || line.length > 0);
  const raw = encodeBase64UrlUtf8(lines.join('\r\n'));

  const res = await wsFetch('https://gmail.googleapis.com/gmail/v1/users/me/drafts', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { raw } }),
  });
  if (!res.ok) {
    throw new Error(`Could not create Gmail draft (${res.status}).`);
  }
  const data = (await res.json()) as { id?: string };
  return { id: data.id || 'created' };
}

export async function listCalendarEvents(
  token: string,
  maxResults = 15,
): Promise<CalendarEventItem[]> {
  const now = new Date();
  const timeMin = now.toISOString();
  const params = new URLSearchParams({
    timeMin,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(Math.min(50, Math.max(1, maxResults))),
  });
  const res = await wsFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    token,
  );
  if (!res.ok) {
    throw new Error(`Could not load Calendar events (${res.status}).`);
  }
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };
  return (data.items || []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(Untitled event)',
    description: ev.description,
    location: ev.location,
    htmlLink: ev.htmlLink,
    start: ev.start?.dateTime || ev.start?.date || '',
    end: ev.end?.dateTime || ev.end?.date || '',
    isAllDay: Boolean(ev.start?.date && !ev.start?.dateTime),
  }));
}

export async function createCalendarEvent(
  token: string,
  event: {
    summary: string;
    startIso: string;
    endIso: string;
    description?: string;
    location?: string;
  },
): Promise<{ id: string; htmlLink?: string }> {
  const res = await wsFetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: event.summary.trim(),
        description: event.description?.trim() || undefined,
        location: event.location?.trim() || undefined,
        start: { dateTime: new Date(event.startIso).toISOString() },
        end: { dateTime: new Date(event.endIso).toISOString() },
      }),
    },
  );
  if (!res.ok) {
    throw new Error(`Could not create Calendar event (${res.status}).`);
  }
  const data = (await res.json()) as { id?: string; htmlLink?: string };
  return { id: data.id || 'created', htmlLink: data.htmlLink };
}
