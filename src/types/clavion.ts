export type IntelligenceMode = 'auto' | 'deep_think' | 'research' | 'expert' | 'creative';

export type ThemePreference = 'light' | 'dark' | 'golden' | 'system';

export type MemoryCategory = 'preference' | 'fact' | 'project' | 'style';

export interface CitationItem {
  title: string;
  url: string;
}

export interface AttachmentMeta {
  name: string;
  mimeType: string;
  size: number;
}

export interface AttachmentPayload extends AttachmentMeta {
  dataBase64?: string;
  textContent?: string;
  previewUrl?: string;
}

export interface ChatMessageRecord {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  mode: IntelligenceMode;
  detectedIntent: string;
  reasoningSummary: string;
  citations: CitationItem[];
  attachments: AttachmentMeta[];
  createdAtMs: number;
}

export interface ConversationRecord {
  id: string;
  userId: string;
  title: string;
  mode: IntelligenceMode;
  pinned: boolean;
  messageCount: number;
  lastMessagePreview: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MemoryItemRecord {
  id: string;
  userId: string;
  content: string;
  category: MemoryCategory;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  theme: ThemePreference;
  defaultMode: IntelligenceMode;
  customInstructions: string;
  memoryEnabled: boolean;
}

export interface MemorySuggestion {
  content: string;
  category: MemoryCategory;
}

export interface StreamEvent {
  type: 'stage' | 'brief' | 'token' | 'citations' | 'memory_suggestion' | 'done' | 'error';
  stage?: string;
  intent?: string;
  resolvedMode?: IntelligenceMode;
  text?: string;
  citations?: CitationItem[];
  memorySuggestion?: MemorySuggestion;
  error?: string;
}
