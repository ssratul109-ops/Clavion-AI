import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  CloudRain,
  Copy,
  GitBranch,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minus,
  Moon,
  Plus,
  Square,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { MASTER_SKILL_STATS } from '../../shared/masterSkills';
import { authFetch } from '../lib/adminApi';
import { cosmicAudio, triggerCosmicHaptic, type CosmicSoundscape } from '../lib/cosmicAudio';
import {
  BIO_THEMES,
  computeBranchPosition,
  COSMIC_MOOD_STYLES,
  detectMoodAndTopic,
  lerpRgb,
  loadCosmicState,
  resolveBioTimePhase,
  saveCosmicState,
  type BioTimePhase,
  type CosmicCamera,
  type CosmicCitation,
  type CosmicMood,
  type CosmicNode,
  type CosmicToolTrace,
} from '../lib/cosmicEngine';
import type {
  ClavionEngineId,
  IntelligenceMode,
  MemoryItemRecord,
  StreamEvent,
} from '../types/clavion';
import { LiquidLightOrb } from './LiquidLightOrb';
import { MarkdownRenderer } from './MarkdownRenderer';

interface CosmicCanvasProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  preferredModel: ClavionEngineId;
  mode: IntelligenceMode;
  memories: MemoryItemRecord[];
  customInstructions: string;
  onOpenAgentWorkspace?: () => void;
}

interface FloatingComposerState {
  worldX: number;
  worldY: number;
  parentId: string | null;
  draft: string;
}

interface VoidParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: [number, number, number];
}

interface RippleWave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: [number, number, number];
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const NODE_WIDTH = 420;
const NODE_EST_HEIGHT = 280;
const MIN_ZOOM = 0.65;
const MAX_ZOOM = 1.45;

const AGENT_STARTERS: Array<{
  title: string;
  detail: string;
  prompt: string;
  mood: CosmicMood;
}> = [
  {
    title: 'Architect a production system',
    detail: 'Database schema, API contract, scaling trade-offs, and rollout steps.',
    prompt:
      'Design a production SaaS architecture with PostgreSQL schema, API boundaries, idempotency, caching strategy, and rollout plan.',
    mood: 'code',
  },
  {
    title: 'Audit security & edge cases',
    detail: 'Auth flaws, injection risks, race conditions, and concrete fixes.',
    prompt:
      'Run a concise security and reliability audit checklist for an Express + TypeScript API covering auth, validation, rate limiting, and failure modes.',
    mood: 'science',
  },
  {
    title: 'Run a cited research brief',
    detail: 'Synthesize recent developments with verified sources and key takeaways.',
    prompt:
      'Research the most important AI engineering updates this week and deliver a crisp executive brief with verified sources.',
    mood: 'wonder',
  },
  {
    title: 'Plan a 30-60-90 execution',
    detail: 'Milestones, dependencies, risks, and measurable exit criteria.',
    prompt:
      'Build a sharp 30-60-90 day execution plan for launching a paid AI software product with KPIs, acquisition, and risk mitigations.',
    mood: 'history',
  },
];

const AGENT_MODES: Array<{ id: IntelligenceMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'deep_think', label: 'Deep Think' },
  { id: 'research', label: 'Research' },
  { id: 'study', label: 'Study' },
  { id: 'creative', label: 'Creative' },
];

const SOUND_CYCLE: CosmicSoundscape[] = ['off', 'cosmic', 'wind', 'rain'];
const SOUND_LABELS: Record<CosmicSoundscape, string> = {
  off: 'Sound off',
  cosmic: 'Focus pad',
  wind: 'Soft wind',
  rain: 'Gentle rain',
};

const TIME_CYCLE: Array<BioTimePhase | null> = [null, 'dawn', 'day', 'dusk', 'night'];

function extractHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

function buildAncestorHistory(
  nodes: CosmicNode[],
  parentId: string | null,
): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (!parentId) return [];
  const map = new Map(nodes.map((n) => [n.id, n]));
  const chain: CosmicNode[] = [];
  let cursor = map.get(parentId);
  let guard = 0;
  while (cursor && guard < 10) {
    chain.unshift(cursor);
    cursor = cursor.parentId ? map.get(cursor.parentId) : undefined;
    guard++;
  }
  const history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const item of chain) {
    history.push({ role: 'user', content: item.prompt });
    if (item.answer.trim()) {
      history.push({ role: 'assistant', content: item.answer.slice(0, 2600) });
    }
  }
  return history;
}

export function CosmicCanvas({
  open,
  onClose,
  user,
  preferredModel,
  mode: initialMode,
  memories,
  customInstructions,
  onOpenAgentWorkspace,
}: CosmicCanvasProps) {
  const initialState = useMemo(() => loadCosmicState(), []);
  const [nodes, setNodes] = useState<CosmicNode[]>(initialState.nodes);
  const [camera, setCamera] = useState<CosmicCamera>(() => ({
    ...initialState.camera,
    zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, initialState.camera.zoom || 1)),
  }));
  const [timeOverride, setTimeOverride] = useState<BioTimePhase | null>(initialState.timeOverride);
  const [autoPhase, setAutoPhase] = useState<BioTimePhase>(() => resolveBioTimePhase());
  const [soundMode, setSoundMode] = useState<CosmicSoundscape>('off');
  const [agentMode, setAgentMode] = useState<IntelligenceMode>(initialMode || 'auto');
  const [dockDraft, setDockDraft] = useState('');
  const [composer, setComposer] = useState<FloatingComposerState | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [activeMood, setActiveMood] = useState<CosmicMood>('idle');
  const [expandedTraceIds, setExpandedTraceIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceTarget, setVoiceTarget] = useState<'dock' | 'floating'>('dock');
  const [isPanning, setIsPanning] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const dockInputRef = useRef<HTMLTextAreaElement | null>(null);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const abortMapRef = useRef<Map<string, AbortController>>(new Map());
  const nodesRef = useRef<CosmicNode[]>(nodes);
  const cameraRef = useRef<CosmicCamera>(camera);
  const moodRef = useRef<CosmicMood>(activeMood);
  const orbEnergyRef = useRef<number>(0);
  const ripplesRef = useRef<RippleWave[]>([]);
  const voidParticlesRef = useRef<VoidParticle[]>([]);
  const panVelocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const panGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    lastX: number;
    lastY: number;
    lastTs: number;
    moved: boolean;
  } | null>(null);
  const nodeDragRef = useRef<{
    id: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    nodeStartX: number;
    nodeStartY: number;
    samples: Array<{ x: number; y: number; t: number }>;
    moved: boolean;
  } | null>(null);
  const lastTapRef = useRef<{ t: number; x: number; y: number }>({ t: 0, x: 0, y: 0 });

  const activePhase = timeOverride || autoPhase;
  const bioTheme = BIO_THEMES[activePhase];
  const bioThemeRef = useRef(bioTheme);
  useEffect(() => {
    bioThemeRef.current = bioTheme;
  }, [bioTheme]);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);

  useEffect(() => {
    moodRef.current = activeMood;
  }, [activeMood]);

  // Refresh local clock bio-phase every minute
  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setAutoPhase(resolveBioTimePhase()), 60_000);
    return () => window.clearInterval(id);
  }, [open]);

  // Persist workspace safely
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      saveCosmicState({ nodes, camera, timeOverride });
    }, 320);
    return () => window.clearTimeout(timer);
  }, [nodes, camera, timeOverride, open]);

  // Clean up audio & abort active streams on close/unmount
  useEffect(() => {
    if (open) return;
    cosmicAudio.dispose();
    setSoundMode('off');
    abortMapRef.current.forEach((ctrl) => ctrl.abort());
    abortMapRef.current.clear();
  }, [open]);

  useEffect(() => {
    return () => {
      cosmicAudio.dispose();
      speechRef.current?.stop();
      abortMapRef.current.forEach((ctrl) => ctrl.abort());
      abortMapRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (!composer) return;
    const id = window.requestAnimationFrame(() => composerInputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [composer?.worldX, composer?.worldY, composer?.parentId]);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const cam = cameraRef.current;
    return {
      x: (clientX - rect.left - rect.width / 2 - cam.x) / cam.zoom,
      y: (clientY - rect.top - rect.height / 2 - cam.y) / cam.zoom,
    };
  }, []);

  const worldToScreen = useCallback((wx: number, wy: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const cx = (rect?.width ?? window.innerWidth) / 2;
    const cy = (rect?.height ?? window.innerHeight) / 2;
    const cam = cameraRef.current;
    return {
      x: cx + cam.x + wx * cam.zoom,
      y: cy + cam.y + wy * cam.zoom,
    };
  }, []);

  const emitRipple = useCallback((screenX: number, screenY: number, moodOverride?: CosmicMood) => {
    const style = COSMIC_MOOD_STYLES[moodOverride || moodRef.current];
    ripplesRef.current.push({
      x: screenX,
      y: screenY,
      r: 8,
      maxR: 150,
      alpha: bioThemeRef.current.isDark ? 0.34 : 0.24,
      color: style.orbMid,
    });
  }, []);

  const emitVoidBurst = useCallback(
    (screenX: number, screenY: number, color: [number, number, number], count = 42) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.1 + Math.random() * 4.4;
        voidParticlesRef.current.push({
          x: screenX + (Math.random() - 0.5) * 110,
          y: screenY + (Math.random() - 0.5) * 70,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.5,
          r: 1.2 + Math.random() * 2.5,
          alpha: 0.85,
          life: 0,
          maxLife: 32 + Math.random() * 32,
          color,
        });
      }
    },
    [],
  );

  const fitAllNodes = useCallback(() => {
    const list = nodesRef.current;
    if (list.length === 0) {
      setCamera({ x: 0, y: 0, zoom: 1 });
      return;
    }
    const rect = stageRef.current?.getBoundingClientRect();
    const vw = rect?.width ?? window.innerWidth;
    const vh = rect?.height ?? window.innerHeight;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of list) {
      minX = Math.min(minX, n.x - NODE_WIDTH / 2);
      maxX = Math.max(maxX, n.x + NODE_WIDTH / 2);
      minY = Math.min(minY, n.y - NODE_EST_HEIGHT / 2);
      maxY = Math.max(maxY, n.y + NODE_EST_HEIGHT / 2);
    }
    const spanW = Math.max(NODE_WIDTH, maxX - minX + 120);
    const spanH = Math.max(NODE_EST_HEIGHT, maxY - minY + 180);
    const fitZoom = Math.max(MIN_ZOOM, Math.min(1, Math.min(vw / spanW, (vh - 120) / spanH)));
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    panVelocityRef.current = { vx: 0, vy: 0 };
    const nextCam = {
      x: Math.round(-midX * fitZoom),
      y: Math.round(-midY * fitZoom - 24),
      zoom: Number(fitZoom.toFixed(2)),
    };
    cameraRef.current = nextCam;
    setCamera(nextCam);
    triggerCosmicHaptic(8);
  }, []);

  const focusNode = useCallback((wx: number, wy: number, targetZoom?: number) => {
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom ?? Math.max(0.88, cameraRef.current.zoom)));
    panVelocityRef.current = { vx: 0, vy: 0 };
    const nextCam = {
      x: Math.round(-wx * z),
      y: Math.round(-wy * z - 32),
      zoom: z,
    };
    cameraRef.current = nextCam;
    setCamera(nextCam);
  }, []);

  const adjustZoom = useCallback((delta: number) => {
    const cam = cameraRef.current;
    const nextZoom = Number(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.zoom + delta)).toFixed(2));
    const ratio = nextZoom / cam.zoom;
    const nextCam = {
      x: Math.round(cam.x * ratio),
      y: Math.round(cam.y * ratio),
      zoom: nextZoom,
    };
    cameraRef.current = nextCam;
    setCamera(nextCam);
  }, []);

  const cycleSound = useCallback(() => {
    setSoundMode((prev) => {
      const next = SOUND_CYCLE[(SOUND_CYCLE.indexOf(prev) + 1) % SOUND_CYCLE.length];
      cosmicAudio.setMode(next);
      triggerCosmicHaptic(8);
      return next;
    });
  }, []);

  const cycleTimePhase = useCallback(() => {
    setTimeOverride((prev) => {
      const idx = TIME_CYCLE.indexOf(prev);
      return TIME_CYCLE[(idx + 1) % TIME_CYCLE.length];
    });
    triggerCosmicHaptic(8);
  }, []);

  const stopNodeStream = useCallback((id: string) => {
    const ctrl = abortMapRef.current.get(id);
    if (ctrl) {
      ctrl.abort();
      abortMapRef.current.delete(id);
    }
    setNodes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, status: 'done', stage: undefined } : n,
      ),
    );
    setActiveMood('idle');
  }, []);

  const dissolveNode = useCallback(
    (id: string, vx = 0, vy = 0) => {
      const target = nodesRef.current.find((n) => n.id === id);
      if (!target) return;
      const ctrl = abortMapRef.current.get(id);
      if (ctrl) {
        ctrl.abort();
        abortMapRef.current.delete(id);
      }
      const sp = worldToScreen(target.x, target.y);
      const col = COSMIC_MOOD_STYLES[target.mood].orbMid;
      emitVoidBurst(sp.x + vx * 12, sp.y + vy * 12, col, 48);
      cosmicAudio.playTone('dissolve');
      triggerCosmicHaptic([10, 20]);

      setNodes((prev) =>
        prev
          .filter((n) => n.id !== id)
          .map((n) => (n.parentId === id ? { ...n, parentId: target.parentId } : n)),
      );
      if (focusedNodeId === id) setFocusedNodeId(null);
    },
    [emitVoidBurst, focusedNodeId, worldToScreen],
  );

  // Dispatch real Clavion Agent streaming request (/api/agent-tasks/chat when signed in, /api/chat/stream fallback)
  const submitAgentNode = useCallback(
    async (
      promptText: string,
      worldX: number,
      worldY: number,
      parentId: string | null,
      options?: { autoFocus?: boolean },
    ) => {
      const cleaned = promptText.trim();
      if (!cleaned) return;

      setComposer(null);
      setDockDraft('');
      const id = `cn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const detectedMood = detectMoodAndTopic(cleaned);
      setActiveMood('thinking');
      orbEnergyRef.current = 0.95;

      const parentNode = parentId ? nodesRef.current.find((n) => n.id === parentId) : undefined;
      const depth = parentNode ? parentNode.depth + 1 : 0;
      const nextIndex = nodesRef.current.reduce((m, n) => Math.max(m, n.orderIndex || 0), 0) + 1;

      const newNode: CosmicNode = {
        id,
        parentId,
        orderIndex: nextIndex,
        x: Math.round(worldX),
        y: Math.round(worldY),
        depth,
        prompt: cleaned,
        answer: '',
        status: 'streaming',
        stage: 'Planning…',
        toolCalls: [],
        citations: [],
        mood: detectedMood,
        followUps: [],
        createdAtMs: Date.now(),
      };

      const historyBefore = buildAncestorHistory(nodesRef.current, parentId);
      setNodes((prev) => [...prev, newNode]);
      setFocusedNodeId(id);

      if (options?.autoFocus !== false) {
        focusNode(newNode.x, newNode.y, Math.max(0.88, Math.min(1, cameraRef.current.zoom)));
      }

      const sp = worldToScreen(newNode.x, newNode.y);
      emitRipple(sp.x, sp.y, detectedMood);
      cosmicAudio.playTone('spawn');
      triggerCosmicHaptic(12);

      const controller = new AbortController();
      abortMapRef.current.set(id, controller);

      let accumulated = '';
      let modelUsed = '';
      let followUps: string[] = [];
      let toolCalls: CosmicToolTrace[] = [];
      let citations: CosmicCitation[] = [];

      const handleSseBlock = (block: string) => {
        const lines = block
          .split(/\r?\n/)
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim());
        for (const raw of lines) {
          if (!raw || raw === '[DONE]') continue;
          let ev: StreamEvent;
          try {
            ev = JSON.parse(raw) as StreamEvent;
          } catch {
            continue;
          }
          if (ev.type === 'stage' && ev.stage) {
            if (ev.modelUsed) modelUsed = ev.modelUsed;
            setNodes((prev) =>
              prev.map((n) => (n.id === id ? { ...n, stage: ev.stage, modelUsed: modelUsed || n.modelUsed } : n)),
            );
          } else if (ev.type === 'tool_call' && ev.toolCall) {
            const item: CosmicToolTrace = {
              name: ev.toolCall.name,
              summary: ev.toolCall.summary,
            };
            if (!toolCalls.some((t) => t.name === item.name && t.summary === item.summary)) {
              toolCalls = [...toolCalls, item];
              setNodes((prev) =>
                prev.map((n) => (n.id === id ? { ...n, toolCalls } : n)),
              );
            }
          } else if (ev.type === 'citations' && Array.isArray(ev.citations)) {
            citations = ev.citations
              .slice(0, 6)
              .map((c) => ({ title: c.title || extractHost(c.url), url: c.url }));
            setNodes((prev) =>
              prev.map((n) => (n.id === id ? { ...n, citations } : n)),
            );
          } else if (ev.type === 'token' && typeof ev.text === 'string') {
            accumulated += ev.text;
            orbEnergyRef.current = Math.min(1, orbEnergyRef.current + 0.14);
            setNodes((prev) =>
              prev.map((n) =>
                n.id === id ? { ...n, answer: accumulated, stage: undefined } : n,
              ),
            );
          } else if (ev.type === 'followups' && Array.isArray(ev.followUps)) {
            followUps = ev.followUps.slice(0, 3);
            setNodes((prev) =>
              prev.map((n) => (n.id === id ? { ...n, followUps } : n)),
            );
          } else if (ev.type === 'error') {
            throw new Error(ev.error || 'Agent encountered an error.');
          }
        }
      };

      try {
        const activeMems = memories.filter((m) => m.active).slice(0, 20);
        const useAgentRoute = Boolean(user);
        const endpoint = useAgentRoute ? '/api/agent-tasks/chat' : '/api/chat/stream';
        const bodyPayload = useAgentRoute
          ? { prompt: cleaned, history: historyBefore, preferredModel }
          : {
              prompt: cleaned,
              mode: agentMode,
              preferredModel,
              history: historyBefore,
              attachments: [],
              memories: activeMems,
              customInstructions: [
                `You are Clavion Agent with all ${MASTER_SKILL_STATS.totalSkills} master skills across ${MASTER_SKILL_STATS.totalDomains} domains and live tools.`,
                customInstructions?.trim() || '',
                'Deliver concise, executive-grade, structured answers ideal for a spatial workspace node.',
              ]
                .filter(Boolean)
                .join('\n\n'),
              memoryEnabled: activeMems.length > 0,
              toolPreset: 'auto',
            };

        const response = await (useAgentRoute ? authFetch : fetch)(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify(bodyPayload),
        });

        if (!response.ok || !response.body) {
          const errJson = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Request failed (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || '';
          for (const block of blocks) {
            handleSseBlock(block);
          }
        }
        const tail = decoder.decode();
        if (tail) buffer += tail;
        if (buffer.trim()) {
          for (const block of buffer.split(/\r?\n\r?\n/)) {
            handleSseBlock(block);
          }
        }

        const resolvedMood =
          detectedMood === 'thinking'
            ? detectMoodAndTopic(`${cleaned} ${accumulated.slice(0, 240)}`)
            : detectedMood;

        setNodes((prev) =>
          prev.map((n) =>
            n.id === id
              ? {
                  ...n,
                  answer: accumulated || 'Completed.',
                  status: 'done',
                  stage: undefined,
                  mood: resolvedMood,
                  followUps,
                  toolCalls,
                  citations,
                  modelUsed,
                }
              : n,
          ),
        );
        setActiveMood(resolvedMood);
        orbEnergyRef.current = 0.65;
        cosmicAudio.playTone('bloom');
        triggerCosmicHaptic(10);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to reach Clavion Agent right now.';
        setNodes((prev) =>
          prev.map((n) =>
            n.id === id
              ? { ...n, answer: msg, status: 'error', stage: undefined }
              : n,
          ),
        );
        setActiveMood('idle');
      } finally {
        abortMapRef.current.delete(id);
      }
    },
    [
      agentMode,
      customInstructions,
      emitRipple,
      focusNode,
      memories,
      preferredModel,
      user,
      worldToScreen,
    ],
  );

  const handleDockSubmit = useCallback(() => {
    const text = dockDraft.trim();
    if (!text) return;
    const focused = focusedNodeId
      ? nodesRef.current.find((n) => n.id === focusedNodeId)
      : undefined;
    if (focused) {
      const pos = computeBranchPosition(focused, nodesRef.current, NODE_WIDTH, NODE_EST_HEIGHT);
      void submitAgentNode(text, pos.x, pos.y, focused.id);
    } else if (nodesRef.current.length === 0) {
      void submitAgentNode(text, 0, -40, null);
    } else {
      const last = nodesRef.current[nodesRef.current.length - 1];
      const pos = computeBranchPosition(last, nodesRef.current, NODE_WIDTH, NODE_EST_HEIGHT);
      void submitAgentNode(text, pos.x, pos.y, null);
    }
  }, [dockDraft, focusedNodeId, submitAgentNode]);

  const handleBranchFromNode = useCallback(
    (parent: CosmicNode, prefillPrompt?: string) => {
      const pos = computeBranchPosition(parent, nodesRef.current, NODE_WIDTH, NODE_EST_HEIGHT);
      if (prefillPrompt) {
        void submitAgentNode(prefillPrompt, pos.x, pos.y, parent.id);
      } else {
        setFocusedNodeId(parent.id);
        setComposer({ worldX: pos.x, worldY: pos.y, parentId: parent.id, draft: '' });
        focusNode(pos.x, pos.y, Math.max(0.86, cameraRef.current.zoom));
        setActiveMood('listening');
        orbEnergyRef.current = 0.5;
        cosmicAudio.playTone('spawn');
      }
    },
    [focusNode, submitAgentNode],
  );

  const handleCopyAnswer = useCallback((id: string, text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    }).catch(() => undefined);
  }, []);

  const toggleVoiceInput = useCallback(
    (target: 'dock' | 'floating') => {
      if (voiceActive) {
        speechRef.current?.stop();
        setVoiceActive(false);
        return;
      }
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!Rec) return;

      const rec = new Rec();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      setVoiceTarget(target);
      rec.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (target === 'floating') {
          setComposer((prev) => (prev ? { ...prev, draft: transcript } : prev));
        } else {
          setDockDraft(transcript);
        }
        setActiveMood(detectMoodAndTopic(transcript));
        orbEnergyRef.current = 0.85;
      };
      rec.onend = () => setVoiceActive(false);
      rec.onerror = () => setVoiceActive(false);
      speechRef.current = rec;
      setVoiceActive(true);
      try {
        rec.start();
      } catch {
        setVoiceActive(false);
      }
    },
    [voiceActive],
  );

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (composer) {
          setComposer(null);
          setActiveMood('idle');
        } else if (confirmClear) {
          setConfirmClear(false);
        } else {
          onClose();
        }
      } else if (
        e.key === '0' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        fitAllNodes();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [composer, confirmClear, fitAllNodes, onClose, open]);

  // Architectural dot-grid + restrained bio-morphic ambient aura Canvas2D loop
  useEffect(() => {
    if (!open) return;
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let width = Math.max(1, window.innerWidth);
    let height = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const initialMood = COSMIC_MOOD_STYLES[moodRef.current];
    let curAuroraA: [number, number, number] = [...initialMood.auroraA];
    let curAuroraB: [number, number, number] = [...initialMood.auroraB];
    let t = 0;
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      if (!reduced) t += dt;

      // Smooth inertia pan coasting
      const vel = panVelocityRef.current;
      if (!panGestureRef.current && (Math.abs(vel.vx) > 0.08 || Math.abs(vel.vy) > 0.08)) {
        const nextCam = {
          ...cameraRef.current,
          x: cameraRef.current.x + vel.vx,
          y: cameraRef.current.y + vel.vy,
        };
        cameraRef.current = nextCam;
        setCamera(nextCam);
        vel.vx *= 0.9;
        vel.vy *= 0.9;
      } else if (!panGestureRef.current) {
        vel.vx = 0;
        vel.vy = 0;
      }

      const theme = bioThemeRef.current;
      const mStyle = COSMIC_MOOD_STYLES[moodRef.current];
      const lerpAmt = Math.min(1, dt * 1.8);
      curAuroraA = lerpRgb(curAuroraA, mStyle.auroraA, lerpAmt);
      curAuroraB = lerpRgb(curAuroraB, mStyle.auroraB, lerpAmt);

      ctx.clearRect(0, 0, width, height);

      // 1. Clean studio base gradient
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, theme.skyTop);
      sky.addColorStop(0.5, theme.skyMid);
      sky.addColorStop(1, theme.skyBottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // 2. Whisper-quiet peripheral mood aura (keeps center calm & razor-legible)
      const cam = cameraRef.current;
      const auraAlpha = theme.isDark ? 0.095 : 0.065;
      const gA = ctx.createRadialGradient(
        width * 0.14 + Math.sin(t * 0.16) * 40,
        height * 0.16 + Math.cos(t * 0.12) * 30,
        0,
        width * 0.14,
        height * 0.16,
        Math.max(width, height) * 0.48,
      );
      gA.addColorStop(0, `rgba(${Math.round(curAuroraA[0])},${Math.round(curAuroraA[1])},${Math.round(curAuroraA[2])},${auraAlpha})`);
      gA.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gA;
      ctx.fillRect(0, 0, width, height);

      const gB = ctx.createRadialGradient(
        width * 0.86 + Math.cos(t * 0.14) * 36,
        height * 0.84 + Math.sin(t * 0.18) * 28,
        0,
        width * 0.86,
        height * 0.84,
        Math.max(width, height) * 0.46,
      );
      gB.addColorStop(0, `rgba(${Math.round(curAuroraB[0])},${Math.round(curAuroraB[1])},${Math.round(curAuroraB[2])},${auraAlpha})`);
      gB.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gB;
      ctx.fillRect(0, 0, width, height);

      // 3. Precision architectural dot-matrix grid anchored to world pan/zoom
      const gridStep = Math.max(20, 32 * cam.zoom);
      const offsetX = ((width / 2 + cam.x) % gridStep + gridStep) % gridStep;
      const offsetY = ((height / 2 + cam.y) % gridStep + gridStep) % gridStep;
      ctx.fillStyle = theme.isDark
        ? 'rgba(208, 222, 245, 0.085)'
        : 'rgba(30, 41, 59, 0.095)';
      const dotR = Math.max(0.75, 1.05 * Math.min(1, cam.zoom));
      for (let gx = offsetX; gx < width; gx += gridStep) {
        for (let gy = offsetY; gy < height; gy += gridStep) {
          ctx.beginPath();
          ctx.arc(gx, gy, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Subtle visual ripple waves on click/spawn
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rp = ripplesRef.current[i];
        rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 4.8) + 0.6;
        rp.alpha -= dt * 0.55;
        if (rp.alpha <= 0.01 || rp.r >= rp.maxR) {
          ripplesRef.current.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(${Math.round(rp.color[0])},${Math.round(rp.color[1])},${Math.round(rp.color[2])},${rp.alpha})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 5. Refined stardust dissolve burst when flinging cards away
      for (let i = voidParticlesRef.current.length - 1; i >= 0; i--) {
        const p = voidParticlesRef.current[i];
        p.life++;
        if (p.life >= p.maxLife) {
          voidParticlesRef.current.splice(i, 1);
          continue;
        }
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.95;
        p.vy = p.vy * 0.95 - 0.02;
        const fade = 1 - p.life / p.maxLife;
        ctx.fillStyle = `rgba(${Math.round(p.color[0])},${Math.round(p.color[1])},${Math.round(p.color[2])},${p.alpha * fade})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.4 + fade * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [open]);

  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-cosmic-interactive="true"]')) return;

    const now = performance.now();
    const prevTap = lastTapRef.current;
    const isDoubleTap =
      e.pointerType === 'touch' &&
      now - prevTap.t < 320 &&
      Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) < 36;
    lastTapRef.current = { t: now, x: e.clientX, y: e.clientY };

    if (isDoubleTap) {
      const world = screenToWorld(e.clientX, e.clientY);
      setComposer({ worldX: world.x, worldY: world.y, parentId: focusedNodeId, draft: '' });
      setActiveMood('listening');
      orbEnergyRef.current = 0.7;
      emitRipple(e.clientX, e.clientY, 'listening');
      cosmicAudio.playTone('spawn');
      return;
    }

    setFocusedNodeId(null);
    panVelocityRef.current = { vx: 0, vy: 0 };
    panGestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: cameraRef.current.x,
      camStartY: cameraRef.current.y,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTs: now,
      moved: false,
    };
    setIsPanning(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const nd = nodeDragRef.current;
    if (nd && nd.pointerId === e.pointerId) {
      const zoom = cameraRef.current.zoom;
      const dx = (e.clientX - nd.startClientX) / zoom;
      const dy = (e.clientY - nd.startClientY) / zoom;
      if (Math.hypot(e.clientX - nd.startClientX, e.clientY - nd.startClientY) > 4) {
        nd.moved = true;
      }
      const now = performance.now();
      nd.samples.push({ x: e.clientX, y: e.clientY, t: now });
      while (nd.samples.length > 1 && nd.samples[0].t < now - 110) nd.samples.shift();

      setNodes((prev) =>
        prev.map((n) =>
          n.id === nd.id
            ? { ...n, x: Math.round(nd.nodeStartX + dx), y: Math.round(nd.nodeStartY + dy) }
            : n,
        ),
      );
      return;
    }

    const pg = panGestureRef.current;
    if (!pg || pg.pointerId !== e.pointerId) return;
    const dx = e.clientX - pg.startX;
    const dy = e.clientY - pg.startY;
    if (Math.hypot(dx, dy) > 4) pg.moved = true;

    const now = performance.now();
    const dt = Math.max(8, now - pg.lastTs);
    panVelocityRef.current = {
      vx: ((e.clientX - pg.lastX) / dt) * 16,
      vy: ((e.clientY - pg.lastY) / dt) * 16,
    };
    pg.lastX = e.clientX;
    pg.lastY = e.clientY;
    pg.lastTs = now;

    const nextCam = {
      ...cameraRef.current,
      x: pg.camStartX + dx,
      y: pg.camStartY + dy,
    };
    cameraRef.current = nextCam;
    setCamera(nextCam);
  };

  const handleStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const nd = nodeDragRef.current;
    if (nd && nd.pointerId === e.pointerId) {
      let vx = 0;
      let vy = 0;
      if (nd.samples.length >= 2) {
        const first = nd.samples[0];
        const last = nd.samples[nd.samples.length - 1];
        const dt = Math.max(12, last.t - first.t);
        vx = (last.x - first.x) / dt;
        vy = (last.y - first.y) / dt;
      }
      const speed = Math.hypot(vx, vy);
      nodeDragRef.current = null;
      setDraggingNodeId(null);

      if (nd.moved && speed > 1.15) {
        dissolveNode(nd.id, vx * 12, vy * 12);
      }
      return;
    }

    if (panGestureRef.current && panGestureRef.current.pointerId === e.pointerId) {
      panGestureRef.current = null;
      setIsPanning(false);
    }
  };

  const handleStageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-cosmic-interactive="true"]')) return;
    const world = screenToWorld(e.clientX, e.clientY);
    setComposer({ worldX: world.x, worldY: world.y, parentId: null, draft: '' });
    setActiveMood('listening');
    orbEnergyRef.current = 0.72;
    emitRipple(e.clientX, e.clientY, 'listening');
    cosmicAudio.playTone('spawn');
  };

  const handleStageWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-cosmic-scrollable="true"]')) return;

    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cam = cameraRef.current;
    const scaleFactor = e.deltaY < 0 ? 1.07 : 0.93;
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.zoom * scaleFactor));
    const mouseX = e.clientX - rect.left - rect.width / 2;
    const mouseY = e.clientY - rect.top - rect.height / 2;
    const wx = (mouseX - cam.x) / cam.zoom;
    const wy = (mouseY - cam.y) / cam.zoom;
    const nextCam: CosmicCamera = {
      zoom: Number(nextZoom.toFixed(3)),
      x: Math.round(mouseX - wx * nextZoom),
      y: Math.round(mouseY - wy * nextZoom),
    };
    cameraRef.current = nextCam;
    setCamera(nextCam);
  };

  const branchPaths = useMemo(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    return nodes
      .filter((n) => n.parentId && byId.has(n.parentId))
      .map((child) => {
        const parent = byId.get(child.parentId!)!;
        const x1 = parent.x;
        const y1 = parent.y;
        const x2 = child.x;
        const y2 = child.y;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const cx1 = x1 + dx * 0.45;
        const cy1 = y1 + dy * 0.08;
        const cx2 = x2 - dx * 0.45;
        const cy2 = y2 - dy * 0.08;
        return {
          id: `${parent.id}-${child.id}`,
          d: `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`,
          color: COSMIC_MOOD_STYLES[child.mood].tendrilHex,
          streaming: child.status === 'streaming',
        };
      });
  }, [nodes]);

  if (!open) return null;

  const isEmpty = nodes.length === 0 && !composer;
  const moodStyle = COSMIC_MOOD_STYLES[activeMood];
  const focusedNode = focusedNodeId ? nodes.find((n) => n.id === focusedNodeId) : undefined;
  const anyStreaming = nodes.some((n) => n.status === 'streaming');

  const TimeIcon =
    activePhase === 'dawn'
      ? Sunrise
      : activePhase === 'day'
        ? Sun
        : activePhase === 'dusk'
          ? Sunset
          : Moon;
  const SoundIcon =
    soundMode === 'off' ? VolumeX : soundMode === 'rain' ? CloudRain : soundMode === 'wind' ? Wind : Volume2;

  return (
    <div
      ref={stageRef}
      role="dialog"
      aria-modal="true"
      aria-label="Clavion Agent Canvas"
      data-testid="cosmic-canvas"
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      onDoubleClick={handleStageDoubleClick}
      onWheel={handleStageWheel}
      className={`fixed inset-0 z-50 overflow-hidden select-none touch-none ${bioTheme.isDark ? 'dark' : ''}`}
      style={
        {
          color: bioTheme.ink,
          cursor: draggingNodeId || isPanning ? 'grabbing' : 'grab',
          '--clavion-ink': bioTheme.ink,
          '--clavion-ink-muted': bioTheme.inkMuted,
          '--clavion-ink-subtle': bioTheme.inkSubtle,
          '--clavion-border': bioTheme.glassBorder,
          '--clavion-border-strong': bioTheme.glassBorderHover,
          '--clavion-surface': bioTheme.glassBg,
          '--clavion-surface-elevated': bioTheme.glassBgFocused,
          '--clavion-rail': bioTheme.isDark
            ? 'rgba(255,255,255,0.055)'
            : 'rgba(15,23,42,0.035)',
          '--clavion-surface-hover': bioTheme.isDark
            ? 'rgba(255,255,255,0.09)'
            : 'rgba(15,23,42,0.06)',
          '--clavion-surface-subtle': bioTheme.isDark
            ? 'rgba(255,255,255,0.06)'
            : 'rgba(15,23,42,0.045)',
          '--clavion-success': bioTheme.isDark ? '#34D399' : '#059669',
          '--clavion-accent': moodStyle.tendrilHex,
          '--clavion-accent-ink': moodStyle.tendrilHex,
        } as CSSProperties
      }
    >
      {/* 1. Architectural studio dot-grid + subtle peripheral atmosphere */}
      <canvas ref={bgCanvasRef} className="pointer-events-none absolute inset-0 block w-full h-full" />

      {/* 2. Clean minimalist top bar */}
      <div
        data-cosmic-interactive="true"
        className="pointer-events-auto absolute top-0 left-0 right-0 z-40 flex items-center justify-between px-4 py-3"
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Clavion"
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap backdrop-blur-md"
            style={{
              background: bioTheme.controlBg,
              border: `1px solid ${bioTheme.glassBorder}`,
              color: bioTheme.ink,
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Clavion</span>
          </button>
          <span
            className="hidden sm:inline text-[13px] font-medium tracking-tight truncate px-1"
            style={{ color: bioTheme.inkMuted }}
          >
            Agent Canvas
          </span>
          {onOpenAgentWorkspace && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAgentWorkspace();
              }}
              className="hidden md:inline-flex items-center gap-1 px-2.5 h-8 rounded-md text-[12px] font-medium transition-opacity opacity-70 hover:opacity-100 cursor-pointer whitespace-nowrap"
              style={{ color: bioTheme.inkMuted }}
            >
              <span>Full Agent</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {nodes.length > 0 && (
            <div
              className="hidden sm:inline-flex items-center h-9 rounded-lg backdrop-blur-md overflow-hidden"
              style={{
                background: bioTheme.controlBg,
                border: `1px solid ${bioTheme.glassBorder}`,
                color: bioTheme.inkMuted,
              }}
            >
              <button
                type="button"
                onClick={() => adjustZoom(-0.12)}
                disabled={camera.zoom <= MIN_ZOOM + 0.01}
                aria-label="Zoom out"
                className="w-8 h-full flex items-center justify-center cursor-pointer disabled:opacity-35 hover:opacity-100"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-[11.5px] font-mono tabular-nums min-w-[42px] text-center">
                {Math.round(camera.zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => adjustZoom(0.12)}
                disabled={camera.zoom >= MAX_ZOOM - 0.01}
                aria-label="Zoom in"
                className="w-8 h-full flex items-center justify-center cursor-pointer disabled:opacity-35 hover:opacity-100"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {nodes.length > 0 && (
            <button
              type="button"
              onClick={fitAllNodes}
              aria-label="Fit nodes in view"
              title="Fit view (0)"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer backdrop-blur-md"
              style={{
                background: bioTheme.controlBg,
                border: `1px solid ${bioTheme.glassBorder}`,
                color: bioTheme.inkMuted,
              }}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={cycleTimePhase}
            aria-label="Switch atmosphere time"
            title={timeOverride ? `Theme: ${bioTheme.label}` : `Theme: Auto (${bioTheme.label})`}
            className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg text-[12px] font-medium transition-colors cursor-pointer backdrop-blur-md"
            style={{
              background: bioTheme.controlBg,
              border: `1px solid ${bioTheme.glassBorder}`,
              color: bioTheme.inkMuted,
            }}
          >
            <TimeIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline whitespace-nowrap">
              {timeOverride ? bioTheme.label : bioTheme.label}
            </span>
          </button>

          <button
            type="button"
            onClick={cycleSound}
            aria-label={SOUND_LABELS[soundMode]}
            title={SOUND_LABELS[soundMode]}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer backdrop-blur-md"
            style={{
              background: soundMode !== 'off' ? bioTheme.controlHover : bioTheme.controlBg,
              border: `1px solid ${soundMode !== 'off' ? bioTheme.glassBorderHover : bioTheme.glassBorder}`,
              color: soundMode !== 'off' ? bioTheme.ink : bioTheme.inkMuted,
            }}
          >
            <SoundIcon className="w-3.5 h-3.5" />
          </button>

          {nodes.length > 0 &&
            (confirmClear ? (
              <div
                className="inline-flex items-center gap-1 px-2 h-9 rounded-lg backdrop-blur-md text-[12px]"
                style={{
                  background: bioTheme.controlHover,
                  border: `1px solid ${bioTheme.glassBorderHover}`,
                  color: bioTheme.ink,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    abortMapRef.current.forEach((c) => c.abort());
                    abortMapRef.current.clear();
                    setNodes([]);
                    setFocusedNodeId(null);
                    setConfirmClear(false);
                    setActiveMood('idle');
                    setCamera({ x: 0, y: 0, zoom: 1 });
                    cosmicAudio.playTone('dissolve');
                  }}
                  className="px-2 py-1 rounded font-medium cursor-pointer text-rose-500 hover:bg-rose-500/10"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-1.5 py-1 cursor-pointer opacity-75 hover:opacity-100"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                aria-label="Clear canvas"
                title="Clear canvas"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer backdrop-blur-md"
                style={{
                  background: bioTheme.controlBg,
                  border: `1px solid ${bioTheme.glassBorder}`,
                  color: bioTheme.inkMuted,
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            ))}
        </div>
      </div>

      {/* 3. Infinite spatial world layer */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          transform: `translate3d(calc(50% + ${camera.x}px), calc(50% + ${camera.y}px), 0) scale(${camera.zoom})`,
          transformOrigin: '0 0',
          willChange: 'transform',
        }}
      >
        {/* Crisp curved branch connectors */}
        <svg
          className="pointer-events-none absolute overflow-visible"
          style={{ left: 0, top: 0, width: 1, height: 1 }}
        >
          {branchPaths.map((bp) => (
            <g key={bp.id}>
              <path
                d={bp.d}
                fill="none"
                stroke={bioTheme.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)'}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
              <path
                d={bp.d}
                fill="none"
                stroke={bp.color}
                strokeOpacity={bp.streaming ? 0.9 : bioTheme.isDark ? 0.42 : 0.46}
                strokeWidth={bp.streaming ? 2 : 1.2}
                strokeLinecap="round"
                strokeDasharray={bp.streaming ? '6 8' : undefined}
              />
              {bp.streaming && (
                <circle r={3.5} fill={bp.color}>
                  <animateMotion dur="1.3s" repeatCount="indefinite" path={bp.d} />
                </circle>
              )}
            </g>
          ))}
        </svg>

        {/* Crisp studio Agent Node cards */}
        {nodes.map((node, i) => {
          const isFocused = focusedNodeId === node.id;
          const isDragging = draggingNodeId === node.id;
          const nodeMood = COSMIC_MOOD_STYLES[node.mood];
          const traceExpanded = Boolean(expandedTraceIds[node.id]);
          const hasTraces = Boolean(node.toolCalls && node.toolCalls.length > 0);
          const hasCitations = Boolean(node.citations && node.citations.length > 0);
          const labelIndex = String(node.orderIndex || i + 1).padStart(2, '0');

          return (
            <article
              key={node.id}
              data-cosmic-interactive="true"
              data-testid={`cosmic-node-${node.id}`}
              onPointerDown={(e) => {
                const target = e.target as HTMLElement;
                if (target.closest('button, a, [data-cosmic-scrollable="true"]')) return;
                e.stopPropagation();
                setFocusedNodeId(node.id);
                setActiveMood(node.mood);
                setDraggingNodeId(node.id);
                nodeDragRef.current = {
                  id: node.id,
                  pointerId: e.pointerId,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  nodeStartX: node.x,
                  nodeStartY: node.y,
                  samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }],
                  moved: false,
                };
                stageRef.current?.setPointerCapture?.(e.pointerId);
              }}
              style={{
                position: 'absolute',
                left: node.x,
                top: node.y,
                width: NODE_WIDTH,
                transform: `translate(-50%, -50%) scale(${isDragging ? 1.02 : 1})`,
                background: isFocused ? bioTheme.glassBgFocused : bioTheme.glassBg,
                border: `1px solid ${isFocused ? bioTheme.glassBorderHover : bioTheme.glassBorder}`,
                boxShadow: bioTheme.glassShadow,
                color: bioTheme.ink,
                zIndex: isDragging ? 30 : isFocused ? 20 : 10,
                transition: isDragging
                  ? 'box-shadow 150ms ease'
                  : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1), border-color 180ms ease, background-color 180ms ease',
              }}
              className="group pointer-events-auto rounded-2xl backdrop-blur-xl overflow-hidden"
            >
              {/* Node Header */}
              <div
                className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-3 cursor-grab active:cursor-grabbing"
                style={{ borderBottom: `1px solid ${bioTheme.glassBorder}` }}
              >
                <div className="min-w-0 flex-1">
                  <div
                    className="flex items-center gap-1.5 text-[11px] font-medium mb-1"
                    style={{ color: bioTheme.inkSubtle }}
                  >
                    <span className="font-mono tabular-nums">{labelIndex}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {node.status === 'streaming'
                        ? node.stage || 'Running'
                        : node.status === 'error'
                          ? 'Error'
                          : nodeMood.label}
                    </span>
                    {node.modelUsed && node.status === 'done' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[140px]">{node.modelUsed}</span>
                      </>
                    )}
                  </div>
                  <h3
                    className="text-[13.5px] font-semibold leading-snug tracking-[-0.01em]"
                    style={{ color: bioTheme.ink }}
                  >
                    {node.prompt}
                  </h3>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {node.status === 'streaming' ? (
                    <button
                      type="button"
                      onClick={() => stopNodeStream(node.id)}
                      aria-label="Stop generation"
                      title="Stop"
                      className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors hover:bg-rose-500/10 text-rose-500"
                    >
                      <Square className="w-3 h-3 fill-current" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleBranchFromNode(node)}
                        aria-label="Branch follow-up"
                        title="Branch follow-up"
                        className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer opacity-60 hover:opacity-100 transition-opacity"
                        style={{ color: bioTheme.inkMuted }}
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                      </button>
                      {node.answer && (
                        <button
                          type="button"
                          onClick={() => handleCopyAnswer(node.id, node.answer)}
                          aria-label="Copy answer"
                          title="Copy answer"
                          className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer opacity-60 hover:opacity-100 transition-opacity"
                          style={{ color: bioTheme.inkMuted }}
                        >
                          {copiedId === node.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => dissolveNode(node.id)}
                    aria-label="Remove node"
                    title="Remove (or fling fast)"
                    className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer opacity-50 hover:opacity-100 hover:text-rose-500 transition-all"
                    style={{ color: bioTheme.inkMuted }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Live Agent Tool Traces (collapsible, hairline, zero pill clutter) */}
              {hasTraces && (
                <div
                  className="px-4 py-2 text-[11.5px]"
                  style={{
                    borderBottom: `1px solid ${bioTheme.glassBorder}`,
                    background: bioTheme.isDark
                      ? 'rgba(255,255,255,0.02)'
                      : 'rgba(15,23,42,0.02)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTraceIds((prev) => ({
                        ...prev,
                        [node.id]: !prev[node.id],
                      }))
                    }
                    className="flex items-center gap-1.5 w-full text-left font-medium cursor-pointer"
                    style={{ color: bioTheme.inkMuted }}
                  >
                    {traceExpanded ? (
                      <ChevronDown className="w-3 h-3 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3 h-3 shrink-0" />
                    )}
                    <span>
                      {node.toolCalls!.length} tool step{node.toolCalls!.length === 1 ? '' : 's'} used
                    </span>
                  </button>
                  {traceExpanded && (
                    <div className="mt-1.5 space-y-1 pl-4">
                      {node.toolCalls!.map((tc, idx) => (
                        <div
                          key={`${node.id}-tc-${idx}`}
                          className="leading-snug truncate"
                          style={{ color: bioTheme.inkSubtle }}
                        >
                          <span className="font-medium" style={{ color: bioTheme.inkMuted }}>
                            {tc.name}
                          </span>
                          {' · '}
                          {tc.summary}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Crisp Markdown Response */}
              <div
                data-cosmic-scrollable="true"
                className="px-4 py-3.5 max-h-[390px] overflow-y-auto text-[13.5px] leading-relaxed select-text cursor-text"
                style={{ color: bioTheme.ink }}
              >
                {node.answer ? (
                  <MarkdownRenderer content={node.answer} headingIdPrefix={`cosmic-${node.id}`} />
                ) : node.status === 'streaming' ? (
                  <div
                    className="flex items-center gap-2 py-2 text-[13px]"
                    style={{ color: bioTheme.inkMuted }}
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" style={{ color: nodeMood.tendrilHex }} />
                    <span>{node.stage || 'Thinking…'}</span>
                  </div>
                ) : null}
              </div>

              {/* Verified Citations */}
              {hasCitations && (
                <div
                  className="px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]"
                  style={{
                    borderTop: `1px solid ${bioTheme.glassBorder}`,
                    color: bioTheme.inkSubtle,
                  }}
                >
                  {node.citations!.map((cite, idx) => (
                    <a
                      key={`${node.id}-c-${idx}`}
                      href={cite.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:underline truncate max-w-[170px]"
                      style={{ color: bioTheme.inkMuted }}
                    >
                      <span className="truncate">{extractHost(cite.url)}</span>
                      <ArrowUpRight className="w-2.5 h-2.5 shrink-0 opacity-70" />
                    </a>
                  ))}
                </div>
              )}

              {/* Branch follow-up suggestions */}
              {node.status === 'done' && node.followUps.length > 0 && (
                <div
                  className="px-4 py-2.5 space-y-1.5"
                  style={{ borderTop: `1px solid ${bioTheme.glassBorder}` }}
                >
                  {node.followUps.map((fq, idx) => (
                    <button
                      key={`${node.id}-fq-${idx}`}
                      type="button"
                      onClick={() => handleBranchFromNode(node, fq)}
                      className="flex items-start gap-2 w-full text-left text-[12px] leading-snug opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
                      style={{ color: bioTheme.ink }}
                    >
                      <span className="shrink-0 mt-0.5" style={{ color: nodeMood.tendrilHex }} aria-hidden="true">
                        ↳
                      </span>
                      <span>{fq}</span>
                    </button>
                  ))}
                </div>
              )}
            </article>
          );
        })}

        {/* Floating composer spawned on double-click / Branch */}
        {composer && (
          <div
            data-cosmic-interactive="true"
            data-testid="cosmic-floating-composer"
            style={{
              position: 'absolute',
              left: composer.worldX,
              top: composer.worldY,
              width: 380,
              maxWidth: 'calc(100vw - 32px)',
              transform: 'translate(-50%, -50%)',
              background: bioTheme.glassBgFocused,
              border: `1px solid ${bioTheme.glassBorderHover}`,
              boxShadow: bioTheme.glassShadow,
              color: bioTheme.ink,
              zIndex: 45,
            }}
            className="pointer-events-auto rounded-2xl p-3.5 backdrop-blur-xl"
          >
            <div
              className="flex items-center justify-between text-[11px] font-medium mb-1.5"
              style={{ color: bioTheme.inkSubtle }}
            >
              <span>{composer.parentId ? 'Branch from selected node' : 'New agent node'}</span>
              <span>Enter to run</span>
            </div>
            <textarea
              ref={composerInputRef}
              value={composer.draft}
              onChange={(e) => {
                const val = e.target.value;
                setComposer((prev) => (prev ? { ...prev, draft: val } : prev));
                setActiveMood(val.trim() ? detectMoodAndTopic(val) : 'listening');
                orbEnergyRef.current = Math.min(1, orbEnergyRef.current + 0.22);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (composer.draft.trim()) {
                    void submitAgentNode(
                      composer.draft,
                      composer.worldX,
                      composer.worldY,
                      composer.parentId,
                    );
                  }
                }
                if (e.key === 'Escape') {
                  setComposer(null);
                  setActiveMood('idle');
                }
              }}
              placeholder="Assign a task or ask a question…"
              rows={2}
              className="w-full resize-none bg-transparent text-[13.5px] leading-relaxed focus:outline-none select-text"
              style={{ color: bioTheme.ink }}
            />
            <div className="mt-2 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => toggleVoiceInput('floating')}
                aria-label={voiceActive && voiceTarget === 'floating' ? 'Stop voice' : 'Voice input'}
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
                style={{
                  background: voiceActive && voiceTarget === 'floating' ? 'rgba(239,68,68,0.16)' : 'transparent',
                  color: voiceActive && voiceTarget === 'floating' ? '#EF4444' : bioTheme.inkMuted,
                }}
              >
                {voiceActive && voiceTarget === 'floating' ? (
                  <MicOff className="w-3.5 h-3.5" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setComposer(null);
                  setActiveMood('idle');
                }}
                aria-label="Cancel"
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer opacity-70 hover:opacity-100"
                style={{ color: bioTheme.inkMuted }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!composer.draft.trim()}
                onClick={() =>
                  void submitAgentNode(
                    composer.draft,
                    composer.worldX,
                    composer.worldY,
                    composer.parentId,
                  )
                }
                aria-label="Run agent node"
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-35 transition-opacity"
                style={{
                  background: bioTheme.ink,
                  color: bioTheme.skyTop,
                }}
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. Focused executive empty state (only when no nodes exist yet) */}
      {isEmpty && (
        <div
          data-cosmic-interactive="true"
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-5 pt-16 pb-28 sm:pt-12 sm:pb-24"
        >
          <div className="pointer-events-auto flex flex-col items-center text-center w-full max-w-2xl">
            <LiquidLightOrb
              mood={activeMood}
              isDark={bioTheme.isDark}
              size={76}
              energyRef={orbEnergyRef}
              onClick={() => dockInputRef.current?.focus()}
              label="Focus Clavion Agent command bar"
            />
            <h1
              className="mt-4 sm:mt-5 text-[26px] sm:text-[34px] font-semibold tracking-[-0.025em] leading-tight"
              style={{ color: bioTheme.ink, textWrap: 'balance' }}
            >
              Clavion Agent Canvas
            </h1>
            <p
              className="mt-2 text-[13.5px] sm:text-[14px] leading-relaxed max-w-lg"
              style={{ color: bioTheme.inkMuted, textWrap: 'balance' }}
            >
              Plan, research, and branch multi-step agent work across an infinite spatial graph.
              Double-click anywhere to add a node.
            </p>

            <div className="mt-5 sm:mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 w-full text-left">
              {AGENT_STARTERS.map((starter) => (
                <button
                  key={starter.title}
                  type="button"
                  onClick={() => void submitAgentNode(starter.prompt, 0, -40, null)}
                  onMouseEnter={() => setActiveMood(starter.mood)}
                  onMouseLeave={() => setActiveMood('idle')}
                  className="p-3.5 sm:p-4 rounded-xl transition-all duration-150 cursor-pointer flex flex-col gap-1 backdrop-blur-md hover:-translate-y-0.5"
                  style={{
                    background: bioTheme.glassBg,
                    border: `1px solid ${bioTheme.glassBorder}`,
                    boxShadow: bioTheme.glassShadow,
                  }}
                >
                  <span className="text-[13.5px] font-semibold" style={{ color: bioTheme.ink }}>
                    {starter.title}
                  </span>
                  <span className="text-[12.5px] leading-snug" style={{ color: bioTheme.inkMuted }}>
                    {starter.detail}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Sleek persistent bottom Agent Command Bar with integrated reactive Living Orb */}
      <div
        data-cosmic-interactive="true"
        className="pointer-events-auto absolute bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-28px)] max-w-[680px]"
      >
        <div
          className="rounded-2xl px-3.5 py-2.5 backdrop-blur-xl transition-colors"
          style={{
            background: bioTheme.glassBgFocused,
            border: `1px solid ${bioTheme.glassBorderHover}`,
            boxShadow: bioTheme.glassShadow,
          }}
        >
          <div className="flex items-center gap-3">
            <div className="shrink-0 flex items-center justify-center w-9 h-9">
              <LiquidLightOrb
                mood={anyStreaming ? 'thinking' : activeMood}
                isDark={bioTheme.isDark}
                size={32}
                energyRef={orbEnergyRef}
                onClick={() => dockInputRef.current?.focus()}
                label="Clavion Agent living core"
              />
            </div>

            <textarea
              ref={dockInputRef}
              value={dockDraft}
              onChange={(e) => {
                const v = e.target.value;
                setDockDraft(v);
                setActiveMood(v.trim() ? detectMoodAndTopic(v) : anyStreaming ? 'thinking' : 'idle');
                orbEnergyRef.current = Math.min(1, orbEnergyRef.current + 0.18);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleDockSubmit();
                }
              }}
              placeholder={
                focusedNode
                  ? `Branch from “${focusedNode.prompt.slice(0, 26)}${focusedNode.prompt.length > 26 ? '…' : ''}”`
                  : 'Ask Clavion Agent…'
              }
              rows={1}
              className="flex-1 min-w-0 resize-none bg-transparent text-[14px] leading-snug focus:outline-none select-text max-h-28 py-1.5 placeholder:truncate"
              style={{ color: bioTheme.ink }}
            />

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => toggleVoiceInput('dock')}
                aria-label={voiceActive && voiceTarget === 'dock' ? 'Stop voice' : 'Speak task'}
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
                style={{
                  background: voiceActive && voiceTarget === 'dock' ? 'rgba(239,68,68,0.16)' : 'transparent',
                  color: voiceActive && voiceTarget === 'dock' ? '#EF4444' : bioTheme.inkMuted,
                }}
              >
                {voiceActive && voiceTarget === 'dock' ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                disabled={!dockDraft.trim()}
                onClick={handleDockSubmit}
                aria-label="Run agent task"
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-30 transition-opacity"
                style={{
                  background: bioTheme.ink,
                  color: bioTheme.skyTop,
                }}
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            className="mt-2 pt-2 flex items-center justify-between gap-2 text-[11.5px]"
            style={{
              borderTop: `1px solid ${bioTheme.glassBorder}`,
              color: bioTheme.inkSubtle,
            }}
          >
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {AGENT_MODES.map((m) => {
                const active = agentMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAgentMode(m.id)}
                    className="px-2 py-0.5 rounded-md font-medium whitespace-nowrap cursor-pointer transition-colors"
                    style={{
                      background: active
                        ? bioTheme.isDark
                          ? 'rgba(255,255,255,0.12)'
                          : 'rgba(15,23,42,0.09)'
                        : 'transparent',
                      color: active ? bioTheme.ink : bioTheme.inkSubtle,
                    }}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            <span className="hidden sm:inline shrink-0 whitespace-nowrap">
              {user ? 'Agent tools active' : `${MASTER_SKILL_STATS.totalSkills} skills`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
