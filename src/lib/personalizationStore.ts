export type UserPersonaId =
  | 'balanced'
  | 'developer'
  | 'designer'
  | 'researcher'
  | 'creator'
  | 'student'
  | 'founder';

export type AdaptiveWidgetId =
  | 'personality'
  | 'intelligent_ui'
  | 'live_voice'
  | 'virtual_lab'
  | 'creative_studio'
  | 'clavion_space'
  | 'agents_work'
  | 'scratchpad'
  | 'recent_chats';

export type HomeLayoutMode = 'minimal' | 'adaptive';

export interface PersonaProfile {
  id: UserPersonaId;
  label: string;
  tagline: string;
  greeting: string;
  accentHint: string;
  defaultWidgets: AdaptiveWidgetId[];
  starters: Array<{ label: string; prompt: string; mode: 'auto' | 'deep_think' | 'research' | 'creative' | 'expert' }>;
  defaultToolLabel: string;
}

export const PERSONA_PROFILES: Record<UserPersonaId, PersonaProfile> = {
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    tagline: 'Clean all-round workspace for writing, building, and exploring.',
    greeting: 'Where should we begin?',
    accentHint: 'Adaptive mode matches your task automatically',
    defaultWidgets: [
      'personality',
      'intelligent_ui',
      'live_voice',
      'clavion_space',
      'virtual_lab',
      'creative_studio',
      'agents_work',
      'scratchpad',
    ],
    starters: [
      { label: 'Build a calculator', prompt: 'Open an interactive loan & scientific calculator right here.', mode: 'auto' },
      { label: 'Plan my week', prompt: 'Help me build a focused weekly schedule with priorities and breaks.', mode: 'deep_think' },
      { label: 'Create a slide deck', prompt: 'Draft a 6-slide presentation outline on modern AI workflows.', mode: 'creative' },
    ],
    defaultToolLabel: 'General Studio',
  },
  developer: {
    id: 'developer',
    label: 'Developer',
    tagline: 'Prioritizes interactive tools, code sandboxes, agents, and docs.',
    greeting: 'Ready to ship something sharp?',
    accentHint: 'Tools-first layout for engineering flow',
    defaultWidgets: [
      'intelligent_ui',
      'agents_work',
      'clavion_space',
      'virtual_lab',
      'personality',
      'scratchpad',
      'recent_chats',
      'live_voice',
    ],
    starters: [
      { label: 'API architecture review', prompt: 'Compare REST vs GraphQL vs tRPC for a real-time SaaS workspace.', mode: 'expert' },
      { label: 'Live data dashboard', prompt: 'Open a live chart dashboard to model monthly SaaS MRR and churn.', mode: 'auto' },
      { label: 'Debug checklist', prompt: 'Create a concise production incident debugging checklist.', mode: 'deep_think' },
    ],
    defaultToolLabel: 'Code & Tools',
  },
  designer: {
    id: 'designer',
    label: 'Designer',
    tagline: 'Surfaces Creative Studio, Space boards, and visual workflows.',
    greeting: 'What are we shaping today?',
    accentHint: 'Visual-first canvas & studio layout',
    defaultWidgets: [
      'creative_studio',
      'clavion_space',
      'personality',
      'intelligent_ui',
      'live_voice',
      'scratchpad',
      'virtual_lab',
    ],
    starters: [
      { label: 'Design system tokens', prompt: 'Generate a balanced light/dark typography and neutral spacing token scale.', mode: 'creative' },
      { label: 'UX critique rubric', prompt: 'Write a practical 10-point usability audit for a mobile AI app.', mode: 'deep_think' },
      { label: 'Animate a hero reveal', prompt: 'Suggest subtle compositor-only motion curves for a crisp studio app.', mode: 'creative' },
    ],
    defaultToolLabel: 'Creative Studio',
  },
  researcher: {
    id: 'researcher',
    label: 'Researcher',
    tagline: 'Focuses on 3D simulations, deep research, notes, and structured data.',
    greeting: 'Which hypothesis are we testing?',
    accentHint: 'Evidence & simulation-first layout',
    defaultWidgets: [
      'virtual_lab',
      'intelligent_ui',
      'agents_work',
      'scratchpad',
      'clavion_space',
      'personality',
      'recent_chats',
    ],
    starters: [
      { label: 'Compare papers', prompt: 'Help me build a structured literature comparison matrix with evidence columns.', mode: 'research' },
      { label: 'Wave interference notes', prompt: 'Explain constructive vs destructive wave interference with key equations.', mode: 'deep_think' },
      { label: 'Dataset profiling', prompt: 'What anomalies should I check first in a noisy survey CSV dataset?', mode: 'expert' },
    ],
    defaultToolLabel: 'Virtual Lab & Research',
  },
  creator: {
    id: 'creator',
    label: 'Creator',
    tagline: 'Unified Image, Video, Animation, Voice & Script studio up front.',
    greeting: 'Let’s craft your next release.',
    accentHint: 'Production hub for audio & video',
    defaultWidgets: [
      'creative_studio',
      'live_voice',
      'clavion_space',
      'personality',
      'agents_work',
      'scratchpad',
      'intelligent_ui',
    ],
    starters: [
      { label: 'YouTube hook ideas', prompt: 'Write 5 high-retention opening hooks for a 6-minute tech explainer.', mode: 'creative' },
      { label: 'Podcast outline', prompt: 'Outline a lively 15-minute two-host episode on personal AI tools.', mode: 'creative' },
      { label: 'Voiceover script', prompt: 'Write a calm, punchy 60-second narration script for a product demo.', mode: 'creative' },
    ],
    defaultToolLabel: 'Video & Audio',
  },
  student: {
    id: 'student',
    label: 'Student',
    tagline: 'Puts 3D Virtual Lab, interactive quizzes, voice tutor & notes first.',
    greeting: 'What should we master today?',
    accentHint: 'Interactive visual learning layout',
    defaultWidgets: [
      'virtual_lab',
      'personality',
      'intelligent_ui',
      'live_voice',
      'scratchpad',
      'clavion_space',
      'recent_chats',
    ],
    starters: [
      { label: 'Bohr atom explained', prompt: 'Teach me Bohr atomic shells step by step with an intuitive analogy.', mode: 'deep_think' },
      { label: 'Exam revision plan', prompt: 'Create a realistic 7-day spaced repetition study schedule.', mode: 'auto' },
      { label: 'Math practice', prompt: 'Quiz me on 5 quadratic equation problems from easy to tricky.', mode: 'expert' },
    ],
    defaultToolLabel: '3D Virtual Lab',
  },
  founder: {
    id: 'founder',
    label: 'Founder',
    tagline: 'Highlights Clavion Work agents, Space docs, charts & decision tools.',
    greeting: 'What moves the needle today?',
    accentHint: 'Executive clarity & team workspace',
    defaultWidgets: [
      'clavion_space',
      'agents_work',
      'intelligent_ui',
      'live_voice',
      'creative_studio',
      'scratchpad',
      'personality',
    ],
    starters: [
      { label: 'Investor memo draft', prompt: 'Structure a crisp 1-page seed memo covering traction, moat, and roadmap.', mode: 'deep_think' },
      { label: 'Runway model', prompt: 'Help me compare burn-rate scenarios with 12, 18, and 24-month runway.', mode: 'expert' },
      { label: 'Launch checklist', prompt: 'Create a practical go-to-market launch checklist for a small team.', mode: 'auto' },
    ],
    defaultToolLabel: 'Space & Agents',
  },
};

export interface WidgetMeta {
  id: AdaptiveWidgetId;
  title: string;
  description: string;
}

export const WIDGET_CATALOG: Record<AdaptiveWidgetId, WidgetMeta> = {
  personality: {
    id: 'personality',
    title: 'Companion',
    description: 'Animated AI personality that reacts as you type, think, and speak.',
  },
  intelligent_ui: {
    id: 'intelligent_ui',
    title: 'Intelligent UI',
    description: 'Launch interactive calculators, live charts, timers, and mini games.',
  },
  live_voice: {
    id: 'live_voice',
    title: 'Voice & Vision',
    description: 'Talk live with camera or screen share and interrupt anytime.',
  },
  virtual_lab: {
    id: 'virtual_lab',
    title: '3D Virtual Lab',
    description: 'Explore interactive 3D orbits, atoms, wave physics, and DNA.',
  },
  creative_studio: {
    id: 'creative_studio',
    title: 'Creative Studio',
    description: 'Unified workflow for images, video, animation, and audio.',
  },
  clavion_space: {
    id: 'clavion_space',
    title: 'Clavion Space',
    description: 'Co-create docs, presentations, interactive pages, and team boards.',
  },
  agents_work: {
    id: 'agents_work',
    title: 'Clavion Work',
    description: 'Manage personal AI agents and recurring research routines.',
  },
  scratchpad: {
    id: 'scratchpad',
    title: 'Scratchpad',
    description: 'Persistent quick notes saved locally on your device.',
  },
  recent_chats: {
    id: 'recent_chats',
    title: 'Recent Chats',
    description: 'Jump right back into your latest threads.',
  },
};

export interface PersonalizationState {
  persona: UserPersonaId;
  layoutMode: HomeLayoutMode;
  companionName: string;
  responseTone: 'concise' | 'warm' | 'analytical' | 'creative';
  widgetOrder: AdaptiveWidgetId[];
  hiddenWidgets: AdaptiveWidgetId[];
  scratchpad: string;
  displayNameOverride: string;
  useAdaptivePromptContext: boolean;
}

const STORAGE_KEY = 'clavion:personalization:v1';

const ALL_WIDGET_IDS: AdaptiveWidgetId[] = [
  'personality',
  'intelligent_ui',
  'live_voice',
  'virtual_lab',
  'creative_studio',
  'clavion_space',
  'agents_work',
  'scratchpad',
  'recent_chats',
];

export function createDefaultPersonalization(): PersonalizationState {
  return {
    persona: 'balanced',
    layoutMode: 'minimal',
    companionName: 'Clavion',
    responseTone: 'concise',
    widgetOrder: [...PERSONA_PROFILES.balanced.defaultWidgets, 'recent_chats'],
    hiddenWidgets: ['recent_chats'],
    scratchpad: '',
    displayNameOverride: '',
    useAdaptivePromptContext: true,
  };
}

export function loadPersonalization(): PersonalizationState {
  const fallback = createDefaultPersonalization();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersonalizationState>;
    const validOrder = Array.isArray(parsed.widgetOrder)
      ? parsed.widgetOrder.filter((id): id is AdaptiveWidgetId => ALL_WIDGET_IDS.includes(id))
      : [];
    const missing = ALL_WIDGET_IDS.filter((id) => !validOrder.includes(id));
    const persona: UserPersonaId =
      parsed.persona && parsed.persona in PERSONA_PROFILES ? parsed.persona : 'balanced';
    return {
      persona,
      layoutMode: parsed.layoutMode === 'adaptive' ? 'adaptive' : 'minimal',
      companionName:
        typeof parsed.companionName === 'string' && parsed.companionName.trim()
          ? parsed.companionName.trim().slice(0, 24)
          : 'Clavion',
      responseTone:
        parsed.responseTone === 'warm' ||
        parsed.responseTone === 'analytical' ||
        parsed.responseTone === 'creative'
          ? parsed.responseTone
          : 'concise',
      widgetOrder: [...validOrder, ...missing],
      hiddenWidgets: Array.isArray(parsed.hiddenWidgets)
        ? parsed.hiddenWidgets.filter((id): id is AdaptiveWidgetId => ALL_WIDGET_IDS.includes(id))
        : [],
      scratchpad: typeof parsed.scratchpad === 'string' ? parsed.scratchpad : '',
      displayNameOverride:
        typeof parsed.displayNameOverride === 'string' ? parsed.displayNameOverride : '',
      useAdaptivePromptContext: parsed.useAdaptivePromptContext !== false,
    };
  } catch {
    return fallback;
  }
}

export function savePersonalization(state: PersonalizationState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent('clavion:personalization-updated', { detail: state }));
  } catch {
    // Ignore quota errors
  }
}

export function applyPersonaPreset(
  prev: PersonalizationState,
  persona: UserPersonaId,
): PersonalizationState {
  const preset = PERSONA_PROFILES[persona];
  const rest = ALL_WIDGET_IDS.filter((id) => !preset.defaultWidgets.includes(id));
  return {
    ...prev,
    persona,
    widgetOrder: [...preset.defaultWidgets, ...rest],
    hiddenWidgets: rest,
  };
}

export function buildPersonalizationSummary(state: PersonalizationState): string {
  if (!state.useAdaptivePromptContext) return '';
  const profile = PERSONA_PROFILES[state.persona];
  return `User workspace profile: ${profile.label}. Preferred response tone: ${state.responseTone}.`;
}
