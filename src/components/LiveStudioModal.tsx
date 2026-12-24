import {
  AudioWaveform,
  Camera,
  Hand,
  Languages,
  Mic,
  MicOff,
  Radio,
  Send,
  Type as TypeIcon,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceCatalogItem } from '../types/clavion';
import { fetchVoiceCatalogCached } from '../lib/voiceCatalog';
import { AnimatedPersonality } from './AnimatedPersonality';

type StudioTab = 'voice' | 'translate' | 'transcribe';
type LiveThinking = 'minimal' | 'low' | 'medium' | 'high';

interface TranscriptEntry {
  id: string;
  speaker: 'you' | 'clavion' | 'system';
  text: string;
}

interface LiveStudioModalProps {
  open: boolean;
  initialTab?: StudioTab;
  defaultVoice: string;
  onClose: () => void;
  onInsertTranscript: (text: string) => void;
  onSaveTranscriptToChat?: (
    title: string,
    turns: Array<{ role: 'user' | 'assistant'; content: string }>,
  ) => Promise<void> | void;
}

const TARGET_LANGUAGES = [
  { code: 'bn', label: 'Bengali' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ar', label: 'Arabic' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'zh', label: 'Chinese' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'it', label: 'Italian' },
  { code: 'en', label: 'English' },
];

const FALLBACK_VOICES: VoiceCatalogItem[] = [
  { id: 'Zephyr', display_name: 'Zephyr' },
  { id: 'Kore', display_name: 'Kore' },
  { id: 'Puck', display_name: 'Puck' },
  { id: 'Charon', display_name: 'Charon' },
  { id: 'Fenrir', display_name: 'Fenrir' },
];

function float32ToPcm16Base64(float32: Float32Array): string {
  const buf = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = Math.floor(len / 2);
  const float32 = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export function LiveStudioModal({
  open,
  initialTab = 'voice',
  defaultVoice,
  onClose,
  onInsertTranscript,
  onSaveTranscriptToChat,
}: LiveStudioModalProps) {
  const [tab, setTab] = useState<StudioTab>(initialTab);
  const [voices, setVoices] = useState<VoiceCatalogItem[]>(FALLBACK_VOICES);
  const [voiceName, setVoiceName] = useState(defaultVoice || 'Zephyr');
  const [translateVoice, setTranslateVoice] = useState('mirror');
  const [targetLang, setTargetLang] = useState('bn');
  const [sourceLang, setSourceLang] = useState<string>('auto');
  const [autoSaveChat, setAutoSaveChat] = useState(true);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [thinkingLevel, setThinkingLevel] = useState<LiveThinking>('minimal');
  const [visionMode, setVisionMode] = useState<'off' | 'camera' | 'screen'>('off');
  const cameraEnabled = visionMode !== 'off';

  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [interactionBusy, setInteractionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [interimText, setInterimText] = useState('');
  const [finalDictation, setFinalDictation] = useState('');
  const [liveNoteText, setLiveNoteText] = useState('');
  const [liveAmp, setLiveAmp] = useState(0);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const transcriptsRef = useRef<TranscriptEntry[]>([]);
  const finalDictationRef = useRef('');
  const hasSavedCurrentRef = useRef(false);

  useEffect(() => {
    transcriptsRef.current = transcripts;
  }, [transcripts]);

  useEffect(() => {
    finalDictationRef.current = finalDictation;
  }, [finalDictation]);

  const wsRef = useRef<WebSocket | null>(null);
  const connectedRef = useRef(false);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const frameIntervalRef = useRef<number | null>(null);
  const videoAssignTimerRef = useRef<number | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void fetchVoiceCatalogCached().then((catalog) => {
      if (active && catalog && catalog.voices.length > 0) {
        setVoices(catalog.voices);
      }
    });
    return () => {
      active = false;
    };
  }, [open]);

  const clearAudioQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped source
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const stopSession = useCallback(() => {
    connectedRef.current = false;
    setConnected(false);
    setConnecting(false);
    setInteractionBusy(false);

    if (videoAssignTimerRef.current) {
      window.clearTimeout(videoAssignTimerRef.current);
      videoAssignTimerRef.current = null;
    }
    if (frameIntervalRef.current) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    clearAudioQueue();
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
    setVisionMode('off');
  }, [clearAudioQueue]);

  const flushTranscriptToHistory = useCallback(() => {
    if (!autoSaveChat || !onSaveTranscriptToChat || hasSavedCurrentRef.current) return;
    const convTurns = transcriptsRef.current
      .filter((t) => t.speaker === 'you' || t.speaker === 'clavion')
      .map((t) => ({
        role: (t.speaker === 'you' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: t.text.trim(),
      }))
      .filter((t) => t.content.length > 0);

    const dictation = finalDictationRef.current.trim();
    if (convTurns.length > 0) {
      hasSavedCurrentRef.current = true;
      const titleBase = convTurns[0].content.slice(0, 48) || 'Voice Conversation';
      void onSaveTranscriptToChat(`Voice · ${titleBase}`, convTurns);
      setSavedNotice('Transcript saved to chat history.');
    } else if (dictation.length >= 6) {
      hasSavedCurrentRef.current = true;
      void onSaveTranscriptToChat(`Dictation · ${dictation.slice(0, 44)}`, [
        { role: 'user', content: dictation },
      ]);
      setSavedNotice('Dictation saved to chat history.');
    }
  }, [autoSaveChat, onSaveTranscriptToChat]);

  useEffect(() => {
    if (!open) {
      stopSession();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        flushTranscriptToHistory();
        stopSession();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, stopSession, flushTranscriptToHistory]);

  useEffect(() => stopSession, [stopSession]);

  const appendTranscript = (speaker: TranscriptEntry['speaker'], text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker && prev.length > 0 && last.text.length < 280) {
        return [...prev.slice(0, -1), { ...last, text: `${last.text} ${clean}` }];
      }
      return [
        ...prev.slice(-29),
        { id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, speaker, text: clean },
      ];
    });
  };

  const play24kPcmChunk = (base64Audio: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const float32 = base64Pcm16ToFloat32(base64Audio);
    if (float32.length === 0) return;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.015, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.add(source);
    setAiSpeaking(true);
    // Estimate speaking energy from PCM chunk for crisp AnimatedPersonality lip-sync
    let sumSq = 0;
    const stride = Math.max(1, Math.floor(float32.length / 64));
    let samplesCount = 0;
    for (let i = 0; i < float32.length; i += stride) {
      sumSq += float32[i] * float32[i];
      samplesCount++;
    }
    const rms = samplesCount ? Math.sqrt(sumSq / samplesCount) : 0;
    setLiveAmp(Math.min(1, rms * 3.8));
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setAiSpeaking(false);
        setLiveAmp(0);
      }
    };
  };

  const stopVisionStream = useCallback(() => {
    if (videoAssignTimerRef.current) {
      window.clearTimeout(videoAssignTimerRef.current);
      videoAssignTimerRef.current = null;
    }
    if (frameIntervalRef.current) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setVisionMode('off');
  }, []);

  const switchVisionMode = async (nextMode: 'off' | 'camera' | 'screen') => {
    if (nextMode === visionMode) return;
    stopVisionStream();
    if (nextMode === 'off') return;

    try {
      setError(null);
      const stream =
        nextMode === 'screen'
          ? await navigator.mediaDevices.getDisplayMedia({
              video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 5 } },
              audio: false,
            })
          : await navigator.mediaDevices.getUserMedia({
              video: { width: 640, height: 480, facingMode: 'user' },
            });

      const primaryTrack = stream.getVideoTracks()[0];
      if (primaryTrack) {
        primaryTrack.onended = () => {
          stopVisionStream();
        };
      }

      camStreamRef.current = stream;
      setVisionMode(nextMode);

      videoAssignTimerRef.current = window.setTimeout(() => {
        videoAssignTimerRef.current = null;
        if (videoElRef.current && camStreamRef.current === stream) {
          videoElRef.current.srcObject = stream;
        }
      }, 40);

      const canvas = document.createElement('canvas');
      canvas.width = nextMode === 'screen' ? 960 : 512;
      canvas.height = nextMode === 'screen' ? 540 : 384;
      const ctx2d = canvas.getContext('2d');

      // Stream <= 1 frame per second per Live API best practices
      frameIntervalRef.current = window.setInterval(() => {
        const ws = wsRef.current;
        const vid = videoElRef.current;
        if (!connectedRef.current || !ws || ws.readyState !== WebSocket.OPEN || !vid || !ctx2d) {
          return;
        }
        if (vid.readyState < 2) return;
        ctx2d.drawImage(vid, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', nextMode === 'screen' ? 0.78 : 0.72);
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          try {
            ws.send(JSON.stringify({ video: base64 }));
          } catch {
            // Socket closed concurrently before frame flush
          }
        }
      }, 1000);
    } catch {
      stopVisionStream();
      setError(
        nextMode === 'screen'
          ? 'Screen share cancelled or permission denied.'
          : 'Camera permission denied or unavailable.',
      );
    }
  };

  const startSession = async () => {
    stopSession();
    setError(null);
    setConnecting(true);
    setInterimText('');

    setSavedNotice(null);
    hasSavedCurrentRef.current = false;

    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, sampleRate: 16000, echoCancellation: true, noiseSuppression: true },
      });
      micStreamRef.current = micStream;

      const AudioCtxCtor =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) {
        throw new Error('AudioContext is not supported in this browser.');
      }
      const createSafeAudioCtx = (sampleRate: number): AudioContext => {
        try {
          return new AudioCtxCtor({ sampleRate });
        } catch {
          return new AudioCtxCtor();
        }
      };

      const inputCtx = createSafeAudioCtx(16000);
      if (inputCtx.state === 'suspended') {
        void inputCtx.resume().catch(() => {});
      }
      inputCtxRef.current = inputCtx;
      if (tab !== 'transcribe') {
        const outputCtx = createSafeAudioCtx(24000);
        if (outputCtx.state === 'suspended') {
          void outputCtx.resume().catch(() => {});
        }
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({ mode: tab });
      if (sourceLang !== 'auto') {
        params.set('sourceLang', sourceLang);
      }
      if (tab === 'voice') {
        params.set('voice', voiceName);
        params.set('thinking', thinkingLevel);
        if (cameraEnabled) params.set('proactiveVideo', '1');
      } else if (tab === 'translate') {
        params.set('targetLang', targetLang);
        params.set('voice', translateVoice);
      }

      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live?${params.toString()}`);
      wsRef.current = ws;

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(micStream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (e) => {
          if (!connectedRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
            return;
          }
          const samples = e.inputBuffer.getChannelData(0);
          // Compute subtle mic level when AI is idle so the companion visibly hears you
          if (activeSourcesRef.current.size === 0) {
            let sq = 0;
            for (let i = 0; i < samples.length; i += 16) sq += samples[i] * samples[i];
            const micRms = Math.sqrt(sq / Math.max(1, samples.length / 16));
            setLiveAmp(Math.min(1, micRms * 4.2));
          }
          const pcmBase64 = float32ToPcm16Base64(samples);
          wsRef.current.send(JSON.stringify({ audio: pcmBase64 }));
        };

        source.connect(processor);
        processor.connect(inputCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type: string;
            audio?: string;
            text?: string;
            error?: string;
            status?: string;
            toolCall?: { name: string; summary: string };
          };

          if (msg.type === 'ready') {
            connectedRef.current = true;
            setConnected(true);
            setConnecting(false);
          } else if (msg.type === 'audio' && msg.audio) {
            play24kPcmChunk(msg.audio);
          } else if (msg.type === 'interrupted') {
            clearAudioQueue();
          } else if (msg.type === 'input_transcript' && msg.text) {
            appendTranscript('you', msg.text);
          } else if (msg.type === 'output_transcript' && msg.text) {
            appendTranscript('clavion', msg.text);
          } else if (msg.type === 'interim_transcript' && typeof msg.text === 'string') {
            setInterimText(msg.text);
          } else if (msg.type === 'transcript' && msg.text) {
            setInterimText('');
            setFinalDictation((prev) => (prev ? `${prev} ${msg.text}` : msg.text || ''));
          } else if (msg.type === 'interaction_status') {
            setInteractionBusy(msg.status === 'in_progress');
          } else if (msg.type === 'tool_call' && msg.toolCall) {
            appendTranscript('system', `Tool ${msg.toolCall.name}: ${msg.toolCall.summary}`);
          } else if (msg.type === 'error') {
            setError(msg.error || 'Live stream error.');
            stopSession();
          } else if (msg.type === 'closed') {
            stopSession();
          }
        } catch {
          // Ignore malformed event
        }
      };

      ws.onerror = () => {
        setError('Unable to establish live audio WebSocket connection.');
        stopSession();
      };

      ws.onclose = () => {
        if (connectedRef.current) {
          stopSession();
        } else {
          setConnecting(false);
        }
      };
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Microphone access is required for Gemini Live.',
      );
      stopSession();
    }
  };

  const sendLiveText = () => {
    const clean = liveNoteText.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ text: clean }));
    appendTranscript('you', clean);
    setLiveNoteText('');
  };

  const interruptAiNow = () => {
    clearAudioQueue();
    setAiSpeaking(false);
    setLiveAmp(0);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ text: 'Hold on, let me jump in with a quick follow-up.' }));
      appendTranscript('system', 'Interrupted speech — listening for your turn.');
    }
  };

  const analyzeSnapshotNow = () => {
    const vid = videoElRef.current;
    const ws = wsRef.current;
    if (!vid || vid.readyState < 2 || !ws || ws.readyState !== WebSocket.OPEN) {
      setError('Start the live session with Camera or Screen Share active first.');
      return;
    }
    const c = document.createElement('canvas');
    c.width = visionMode === 'screen' ? 960 : 640;
    c.height = visionMode === 'screen' ? 540 : 480;
    const g = c.getContext('2d');
    if (!g) return;
    g.drawImage(vid, 0, 0, c.width, c.height);
    const b64 = c.toDataURL('image/jpeg', 0.82).split(',')[1];
    if (!b64) return;
    ws.send(JSON.stringify({ video: b64 }));
    ws.send(
      JSON.stringify({
        text: 'Look closely at what I am showing right now and give clear, actionable advice.',
      }),
    );
    appendTranscript('you', '[Shared live snapshot for analysis]');
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs clavion-overlay-enter"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-studio-title"
      onClick={() => {
        flushTranscriptToHistory();
        stopSession();
        onClose();
      }}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="w-full max-w-2xl rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-4 border-b border-[var(--clavion-border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Radio className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
            <div className="min-w-0">
              <h2
                id="live-studio-title"
                className="font-display text-lg font-semibold text-[var(--clavion-ink)] truncate"
              >
                Clavion Live Studio
              </h2>
              <p className="text-xs text-[var(--clavion-ink-muted)] truncate">
                Real-time bidirectional voice, vision, 70+ language translation, and streaming dictation.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              flushTranscriptToHistory();
              stopSession();
              onClose();
            }}
            className="p-2 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors shrink-0 cursor-pointer"
            aria-label="Close live studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 sm:px-6 pt-3 pb-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'voice', label: 'Live Voice & Vision', icon: <AudioWaveform className="w-3.5 h-3.5" /> },
              { id: 'translate', label: 'Live Translator', icon: <Languages className="w-3.5 h-3.5" /> },
              { id: 'transcribe', label: 'Live Dictation', icon: <TypeIcon className="w-3.5 h-3.5" /> },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={connected || connecting}
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                  active
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border-[var(--clavion-border)]'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {tab === 'voice' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-[11.5px] font-medium text-[var(--clavion-ink-muted)]">
                  Voice Persona
                </label>
                <select
                  value={voiceName}
                  disabled={connected || connecting}
                  onChange={(e) => setVoiceName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.display_name}
                      {v.accent ? ` (${v.accent})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11.5px] font-medium text-[var(--clavion-ink-muted)]">
                  Thinking Depth
                </label>
                <select
                  value={thinkingLevel}
                  disabled={connected || connecting}
                  onChange={(e) => setThinkingLevel(e.target.value as LiveThinking)}
                  className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                >
                  <option value="minimal">Minimal (Fastest)</option>
                  <option value="low">Low (+ Live Tools)</option>
                  <option value="medium">Medium (+ Live Tools)</option>
                  <option value="high">High (Deep + Tools)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11.5px] font-medium text-[var(--clavion-ink-muted)]">
                  Live Vision
                </label>
                <select
                  value={visionMode}
                  onChange={(e) => void switchVisionMode(e.target.value as 'off' | 'camera' | 'screen')}
                  aria-label="Live vision source"
                  className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] cursor-pointer"
                >
                  <option value="off">Off</option>
                  <option value="camera">Camera</option>
                  <option value="screen">Screen Share</option>
                </select>
              </div>
            </div>
          )}

          {tab === 'translate' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11.5px] font-medium text-[var(--clavion-ink-muted)]">
                  Target Translation Language
                </label>
                <select
                  value={targetLang}
                  disabled={connected || connecting}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                >
                  {TARGET_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11.5px] font-medium text-[var(--clavion-ink-muted)]">
                  Output Voice
                </label>
                <select
                  value={translateVoice}
                  disabled={connected || connecting}
                  onChange={(e) => setTranslateVoice(e.target.value)}
                  className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
                >
                  <option value="mirror">Mirror speaker voice</option>
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.display_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {tab === 'voice' && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-5 py-2">
              <div className="flex flex-col items-center gap-2">
                <AnimatedPersonality
                  size={108}
                  amplitude={liveAmp}
                  mood={
                    interactionBusy
                      ? 'thinking'
                      : aiSpeaking
                        ? 'speaking'
                        : connected
                          ? 'listening'
                          : connecting
                            ? 'curious'
                            : 'idle'
                  }
                  showLabel
                />
                {connected && (
                  <div className="w-24 h-1 rounded-full bg-[var(--clavion-surface-subtle)] overflow-hidden" aria-hidden="true">
                    <div
                      className="h-full bg-[var(--clavion-accent)] transition-all duration-100"
                      style={{ width: `${Math.max(4, Math.round(liveAmp * 100))}%` }}
                    />
                  </div>
                )}
              </div>
              {cameraEnabled && (
                <div className="w-full max-w-xs space-y-2">
                  <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] overflow-hidden">
                    <video
                      ref={videoElRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full aspect-video object-cover"
                    />
                  </div>
                  {connected && (
                    <button
                      type="button"
                      onClick={analyzeSnapshotNow}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                      <span>Analyze this moment</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 text-[var(--clavion-ink-muted)]">
              <span>Speech language</span>
              <select
                value={sourceLang}
                disabled={connected || connecting}
                onChange={(e) => setSourceLang(e.target.value)}
                aria-label="Speech language"
                className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-2.5 py-1 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
              >
                <option value="auto">Auto (All Languages)</option>
                <option value="bn-BD">বাংলা / Banglish (Bangla)</option>
                <option value="en-US">English</option>
                <option value="hi-IN">हिन्दी (Hindi)</option>
                <option value="ur-PK">اردو (Urdu)</option>
                <option value="ar-SA">العربية (Arabic)</option>
                <option value="es-ES">Español (Spanish)</option>
                <option value="fr-FR">Français (French)</option>
                <option value="ja-JP">日本語 (Japanese)</option>
                <option value="zh-CN">中文 (Chinese)</option>
                <option value="ko-KR">한국어 (Korean)</option>
              </select>
            </label>

            {onSaveTranscriptToChat && (
              <label className="inline-flex items-center gap-2 text-[var(--clavion-ink-muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoSaveChat}
                  onChange={(e) => setAutoSaveChat(e.target.checked)}
                  className="rounded accent-[var(--clavion-accent)]"
                />
                <span>Auto-save transcript to history</span>
              </label>
            )}
          </div>

          {savedNotice && (
            <div className="text-xs text-[var(--clavion-accent-ink)] px-1">{savedNotice}</div>
          )}

          {error && (
            <div className="rounded-xl border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] px-3.5 py-2.5 text-xs text-[var(--clavion-error-ink)]">
              {error}
            </div>
          )}

          {tab === 'transcribe' ? (
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 min-h-[160px] space-y-2">
              <div className="text-[11.5px] font-medium text-[var(--clavion-ink-subtle)]">
                Streaming Dictation Output
              </div>
              <div className="text-sm leading-relaxed text-[var(--clavion-ink)] whitespace-pre-wrap">
                {finalDictation}
                {interimText && (
                  <span className="text-[var(--clavion-ink-muted)] italic">
                    {finalDictation ? ' ' : ''}
                    {interimText}
                  </span>
                )}
                {!finalDictation && !interimText && (
                  <span className="text-[var(--clavion-ink-subtle)]">
                    Start live dictation to stream real-time speech directly into text.
                  </span>
                )}
              </div>
              {finalDictation && (
                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setFinalDictation('')}
                    className="px-3 py-1.5 rounded-lg text-xs text-[var(--clavion-ink-muted)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onInsertTranscript(finalDictation.trim());
                      flushTranscriptToHistory();
                      stopSession();
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] hover:bg-[var(--clavion-accent-hover)] cursor-pointer"
                  >
                    Insert into Composer
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 min-h-[180px] max-h-[260px] overflow-y-auto space-y-2.5">
              {transcripts.length === 0 ? (
                <div className="text-xs text-[var(--clavion-ink-subtle)] text-center py-10">
                  {connected
                    ? tab === 'translate'
                      ? 'Speak naturally — Clavion will translate your speech in real time.'
                      : 'Listening — speak naturally or interrupt anytime.'
                    : 'Press Start Live Session to begin.'}
                </div>
              ) : (
                transcripts.map((entry) => (
                  <div
                    key={entry.id}
                    className={`text-xs leading-relaxed ${
                      entry.speaker === 'you'
                        ? 'text-[var(--clavion-ink)]'
                        : entry.speaker === 'system'
                          ? 'text-[var(--clavion-ink-subtle)] font-mono-code'
                          : 'text-[var(--clavion-accent-ink)]'
                    }`}
                  >
                    <span className="font-semibold mr-2 text-[11px]">
                      {entry.speaker === 'you'
                        ? 'You'
                        : entry.speaker === 'system'
                          ? 'Tool'
                          : 'Clavion'}
                    </span>
                    <span>{entry.text}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'voice' && connected && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={liveNoteText}
                onChange={(e) => setLiveNoteText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') sendLiveText();
                }}
                placeholder="Send a text cue or question into the live session..."
                className="flex-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3.5 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
              />
              <button
                type="button"
                onClick={sendLiveText}
                className="p-2 rounded-xl bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] hover:bg-[var(--clavion-accent-hover)] cursor-pointer"
                aria-label="Send live text"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--clavion-border)] flex items-center justify-between gap-3 bg-[var(--clavion-rail)]">
          <div className="text-xs text-[var(--clavion-ink-muted)] flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                connected
                  ? 'bg-[var(--clavion-success)] animate-pulse'
                  : connecting
                    ? 'bg-[var(--clavion-accent)] animate-pulse'
                    : 'bg-[var(--clavion-ink-subtle)]'
              }`}
            />
            <span>
              {connected
                ? interactionBusy
                  ? 'Reasoning / running tools…'
                  : 'Live connected'
                : connecting
                  ? 'Connecting to Gemini Live…'
                  : 'Ready'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {connected && aiSpeaking && (
              <button
                type="button"
                onClick={interruptAiNow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--clavion-border-strong)] bg-[var(--clavion-surface)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
              >
                <Hand className="w-3.5 h-3.5" />
                <span>Interrupt</span>
              </button>
            )}
            {connected || connecting ? (
              <button
                type="button"
                onClick={() => {
                  flushTranscriptToHistory();
                  stopSession();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-error)] text-[var(--clavion-accent-contrast)] text-xs font-medium hover:opacity-90 cursor-pointer"
              >
                <MicOff className="w-3.5 h-3.5" />
                <span>End Session</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startSession()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Start Live Session</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
