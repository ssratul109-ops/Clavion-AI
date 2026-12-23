import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import type { ClavionEngineId, IntelligenceMode } from '../types/clavion';
import { auth, db } from './firebase';

export interface CustomAgent {
  id: string;
  name: string;
  role: string;
  emoji: string;
  instructions: string;
  defaultMode: IntelligenceMode;
  defaultModel: ClavionEngineId;
  pinnedPluginIds: string[];
  starterPrompt: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export const AGENTS_STORAGE_KEY = 'clavion_custom_agents_v1';
export const ACTIVE_AGENT_STORAGE_KEY = 'clavion_active_agent_id_v1';
export const AGENTS_UPDATED_EVENT = 'clavion:agents-updated';

export const STARTER_AGENT_TEMPLATES: Array<Omit<CustomAgent, 'id' | 'createdAtMs' | 'updatedAtMs'>> = [
  {
    name: 'Brand Designer',
    role: 'Visual systems, social graphics & editable SVG layouts',
    emoji: '🎨',
    instructions:
      'Think like a senior brand and art director. Suggest strong typography pairings, clear hierarchy, high-contrast color palettes, and when asked for visuals or social posts, produce crisp layered editable SVG code blocks with clean viewBox and separate text/shape layers.',
    defaultMode: 'creative',
    defaultModel: 'auto',
    pinnedPluginIds: ['eco_canva', 'eco_figma'],
    starterPrompt: 'Design a clean, modern Instagram promo post (1080x1080 editable SVG) for: ',
  },
  {
    name: 'Client Manager',
    role: 'Professional emails, proposals & follow-up drafts',
    emoji: '💼',
    instructions:
      'Write concise, confident, warm client communication. Keep proposals structured with scope, timeline, deliverables, and clear next steps. Never sound robotic or pushy.',
    defaultMode: 'auto',
    defaultModel: 'auto',
    pinnedPluginIds: ['eco_gmail', 'eco_google_calendar'],
    starterPrompt: 'Write a crisp, polite follow-up email to a client regarding: ',
  },
  {
    name: 'Growth & SEO Strategist',
    role: 'Search-ready content, YouTube titles & conversion copy',
    emoji: '📈',
    instructions:
      'Focus on retention, click-through rate, search intent, and concrete differentiation. Always back claims with clear logic and include practical A/B test alternatives.',
    defaultMode: 'research',
    defaultModel: 'auto',
    pinnedPluginIds: ['eco_google_drive'],
    starterPrompt: 'Create a 30-day content & SEO growth plan for: ',
  },
  {
    name: 'Principal Engineer',
    role: 'Architecture, debugging, security & clean code reviews',
    emoji: '🛠️',
    instructions:
      'Respond like a staff/principal software engineer. Flag subtle edge cases, security risks, and maintainability trade-offs directly. Prefer minimal, clean, strongly-typed production code.',
    defaultMode: 'expert',
    defaultModel: 'gemini-helium',
    pinnedPluginIds: ['eco_github'],
    starterPrompt: 'Review this architecture/code for bugs, performance, and security risks:\n\n',
  },
];

function emitAgentsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AGENTS_UPDATED_EVENT));
  }
}

export function loadCustomAgents(): CustomAgent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(AGENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomAgentsLocal(agents: CustomAgent[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AGENTS_STORAGE_KEY, JSON.stringify(agents.slice(0, 40)));
  } catch {
    // Ignore storage quota issues
  }
  emitAgentsUpdated();
}

export function loadActiveAgentId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(ACTIVE_AGENT_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function setActiveAgentId(agentId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (agentId) {
      window.localStorage.setItem(ACTIVE_AGENT_STORAGE_KEY, agentId);
    } else {
      window.localStorage.removeItem(ACTIVE_AGENT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  emitAgentsUpdated();
}

export function getActiveCustomAgent(): CustomAgent | null {
  const id = loadActiveAgentId();
  if (!id) return null;
  return loadCustomAgents().find((a) => a.id === id) || null;
}

export async function syncCustomAgentsFromCloud(uid: string): Promise<CustomAgent[]> {
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'custom_agents'));
    if (snap.empty) {
      return loadCustomAgents();
    }
    const cloudAgents: CustomAgent[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      cloudAgents.push({
        id: docSnap.id,
        name: String(d.name || 'Agent').slice(0, 60),
        role: String(d.role || '').slice(0, 140),
        emoji: String(d.emoji || '✨').slice(0, 8),
        instructions: String(d.instructions || '').slice(0, 4000),
        defaultMode: (d.defaultMode as IntelligenceMode) || 'auto',
        defaultModel: (d.defaultModel as ClavionEngineId) || 'auto',
        pinnedPluginIds: Array.isArray(d.pinnedPluginIds) ? d.pinnedPluginIds.slice(0, 8) : [],
        starterPrompt: String(d.starterPrompt || '').slice(0, 500),
        createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : Date.now(),
        updatedAtMs: typeof d.updatedAtMs === 'number' ? d.updatedAtMs : Date.now(),
      });
    });
    const mergedById = new Map<string, CustomAgent>();
    for (const a of loadCustomAgents()) mergedById.set(a.id, a);
    for (const a of cloudAgents) mergedById.set(a.id, a);
    const merged = Array.from(mergedById.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    saveCustomAgentsLocal(merged);
    return merged;
  } catch {
    return loadCustomAgents();
  }
}

export async function upsertCustomAgent(
  input: Omit<CustomAgent, 'id' | 'createdAtMs' | 'updatedAtMs'> & { id?: string },
): Promise<CustomAgent> {
  const now = Date.now();
  const list = loadCustomAgents();
  const existing = input.id ? list.find((a) => a.id === input.id) : undefined;
  const cleanId =
    existing?.id ||
    `agent_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const record: CustomAgent = {
    id: cleanId,
    name: input.name.trim().slice(0, 60) || 'Custom Agent',
    role: input.role.trim().slice(0, 140),
    emoji: (input.emoji.trim() || '✨').slice(0, 8),
    instructions: input.instructions.trim().slice(0, 4000),
    defaultMode: input.defaultMode || 'auto',
    defaultModel: input.defaultModel || 'auto',
    pinnedPluginIds: input.pinnedPluginIds.slice(0, 8),
    starterPrompt: input.starterPrompt.trim().slice(0, 500),
    createdAtMs: existing?.createdAtMs || now,
    updatedAtMs: now,
  };
  const next = [record, ...list.filter((a) => a.id !== record.id)];
  saveCustomAgentsLocal(next);

  const uid = auth.currentUser?.uid;
  if (uid && auth.currentUser?.emailVerified) {
    try {
      await setDoc(doc(db, 'users', uid, 'custom_agents', record.id), {
        userId: uid,
        name: record.name,
        role: record.role,
        emoji: record.emoji,
        instructions: record.instructions,
        defaultMode: record.defaultMode,
        defaultModel: record.defaultModel,
        pinnedPluginIds: record.pinnedPluginIds,
        starterPrompt: record.starterPrompt,
        createdAtMs: record.createdAtMs,
        updatedAtMs: record.updatedAtMs,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Offline/local fallback already saved
    }
  }
  return record;
}

export async function removeCustomAgent(agentId: string): Promise<void> {
  const next = loadCustomAgents().filter((a) => a.id !== agentId);
  saveCustomAgentsLocal(next);
  if (loadActiveAgentId() === agentId) {
    setActiveAgentId(null);
  }
  const uid = auth.currentUser?.uid;
  if (uid) {
    try {
      await deleteDoc(doc(db, 'users', uid, 'custom_agents', agentId));
    } catch {
      // Ignore remote deletion error
    }
  }
}
