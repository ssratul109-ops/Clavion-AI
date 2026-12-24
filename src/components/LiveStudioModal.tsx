import {
  Camera,
  CameraOff,
  Captions,
  Hand,
  Loader2,
  Mic,
  MonitorOff,
  MonitorUp,
  Send,
  Settings2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceCatalogItem } from '../types/clavion';
import { fetchVoiceCatalogCached } from '../lib/voiceCatalog';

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
  const [showCaptions, setShowCaptions] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const transcriptsRef = useRef<TranscriptEntry[]>([]);
  const finalDictationRef = useRef('');
  const hasSavedCurrentRef = useRef(false);

  useEffect(() => {
    if (!settingsOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [settingsOpen]);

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

  const isLive = connected || connecting;
  const orbState = interactionBusy
    ? 'thinking'
    : aiSpeaking
      ? 'speaking'
      : connected
        ? 'listening'
        : connecting
          ? 'thinking'
          : 'idle';

  const statusLabel = connecting
    ? 'Connecting…'
    : connected
      ? interactionBusy
        ? 'Thinking'
        : aiSpeaking
          ? 'Speaking'
          : 'Listening'
      : tab === 'translate'
        ? 'Tap to start translating'
        : tab === 'transcribe'
          ? 'Tap to start dictation'
          : 'Ready';

  const clampedAmp = Math.min(1, Math.max(0, liveAmp));
  const orbScale =
    orbState === 'speaking'
      ? 1 + clampedAmp * 0.24
      : orbState === 'listening'
        ? 1 + clampedAmp * 0.16
        : orbState === 'thinking'
          ? 1.03
          : 1;

  const handleCloseModal = () => {
    setSettingsOpen(false);
    flushTranscriptToHistory();
    stopSession();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm clavion-overlay-enter"
      style={{ backgroundColor: 'var(--clavion-overlay)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-studio-title"
      onClick={handleCloseModal}
    >
      <div
        style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
        className="relative w-full max-w-[460px] sm:max-w-[500px] h-[min(640px,88vh)] rounded-[28px] border border-[var(--clavion-border)] bg-[var(--clavion-bg)] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimal top bar: clean mode tabs + tucked settings popover */}
        <header className="flex items-center justify-between gap-2 px-5 pt-4 pb-2 shrink-0">
          <h2 id="live-studio-title" className="sr-only">
            Clavion Voice Mode
          </h2>

          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--clavion-surface-subtle)]/90">
            {(
              [
                { id: 'voice', label: 'Voice' },
                { id: 'translate', label: 'Translate' },
                { id: 'transcribe', label: 'Dictate' },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isLive}
                  onClick={() => {
                    setTab(item.id);
                    setError(null);
                  }}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium transition-all cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-[var(--clavion-bg)] text-[var(--clavion-ink)] shadow-xs'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div ref={settingsRef} className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              aria-expanded={settingsOpen}
              aria-label="Voice settings"
              title="Voice settings"
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                settingsOpen
                  ? 'bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)]'
                  : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)]'
              }`}
            >
              <Settings2 className="w-[17px] h-[17px]" />
            </button>

            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Close voice mode"
              title="Close"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
            >
              <X className="w-[18px] h-[18px]" />
            </button>

            {settingsOpen && (
              <div
                style={{ boxShadow: 'var(--clavion-shadow-elevated)' }}
                className="absolute right-0 top-11 z-30 w-[264px] rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-3.5 space-y-3"
              >
                {tab === 'voice' && (
                  <>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                        Voice
                      </label>
                      <select
                        value={voiceName}
                        disabled={isLive}
                        onChange={(e) => setVoiceName(e.target.value)}
                        className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-2.5 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] disabled:opacity-60"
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
                      <label className="block text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                        Thinking depth
                      </label>
                      <select
                        value={thinkingLevel}
                        disabled={isLive}
                        onChange={(e) => setThinkingLevel(e.target.value as LiveThinking)}
                        className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-2.5 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] disabled:opacity-60"
                      >
                        <option value="minimal">Fast</option>
                        <option value="low">Balanced</option>
                        <option value="medium">Deep</option>
                        <option value="high">Maximum</option>
                      </select>
                    </div>
                  </>
                )}

                {tab === 'translate' && (
                  <>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                        Translate to
                      </label>
                      <select
                        value={targetLang}
                        disabled={isLive}
                        onChange={(e) => setTargetLang(e.target.value)}
                        className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-2.5 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] disabled:opacity-60"
                      >
                        {TARGET_LANGUAGES.map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {lang.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                        Output voice
                      </label>
                      <select
                        value={translateVoice}
                        disabled={isLive}
                        onChange={(e) => setTranslateVoice(e.target.value)}
                        className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-2.5 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] disabled:opacity-60"
                      >
                        <option value="mirror">Mirror speaker voice</option>
                        {voices.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.display_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-[var(--clavion-ink-subtle)]">
                    Speech language
                  </label>
                  <select
                    value={sourceLang}
                    disabled={isLive}
                    onChange={(e) => setSourceLang(e.target.value)}
                    aria-label="Speech language"
                    className="w-full rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-2.5 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)] disabled:opacity-60"
                  >
                    <option value="auto">Auto-detect</option>
                    <option value="bn-BD">বাংলা / Banglish</option>
                    <option value="en-US">English</option>
                    <option value="hi-IN">हिन्दी (Hindi)</option>
                    <option value="ur-PK">اردو (Urdu)</option>
                    <option value="ar-SA">العربية (Arabic)</option>
                    <option value="es-ES">Español</option>
                    <option value="fr-FR">Français</option>
                    <option value="ja-JP">日本語</option>
                    <option value="zh-CN">中文</option>
                    <option value="ko-KR">한국어</option>
                  </select>
                </div>

                {onSaveTranscriptToChat && (
                  <label className="flex items-center justify-between gap-2 pt-1 text-xs text-[var(--clavion-ink-muted)] cursor-pointer select-none">
                    <span>Save to history</span>
                    <input
                      type="checkbox"
                      checked={autoSaveChat}
                      onChange={(e) => setAutoSaveChat(e.target.checked)}
                      className="rounded accent-[var(--clavion-accent)]"
                    />
                  </label>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Center Focus Stage */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-6 py-4 overflow-y-auto">
          {tab === 'voice' ? (
            <div className="w-full flex-1 flex flex-col items-center justify-center gap-6 min-h-0">
              {cameraEnabled ? (
                <div className="w-full max-w-[380px] space-y-3">
                  <div className="relative rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-rail)] overflow-hidden">
                    <video
                      ref={videoElRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full aspect-video object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-[13px] text-[var(--clavion-ink-muted)]">
                      <span
                        className={`w-2.5 h-2.5 rounded-full transition-colors ${
                          orbState === 'idle'
                            ? 'bg-[var(--clavion-ink-subtle)]/50'
                            : 'bg-[var(--clavion-accent)] animate-pulse'
                        }`}
                      />
                      <span>{statusLabel}</span>
                    </div>
                    {connected && (
                      <button
                        type="button"
                        onClick={analyzeSnapshotNow}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--clavion-surface)] border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Analyze frame</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-7">
                  {/* Iconic luminous radial Voice Orb */}
                  <div className="relative flex items-center justify-center w-[220px] h-[220px] sm:w-[244px] sm:h-[244px]">
                    {(orbState === 'speaking' || orbState === 'listening') && (
                      <span
                        aria-hidden="true"
                        className="clavion-voice-orb-pulse-ring absolute inset-2 rounded-full border border-[var(--clavion-accent)]/35 pointer-events-none"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (!isLive) void startSession();
                        else if (aiSpeaking) interruptAiNow();
                      }}
                      aria-label={
                        !isLive
                          ? 'Start voice mode'
                          : aiSpeaking
                            ? 'Interrupt Clavion'
                            : 'Voice mode active'
                      }
                      className={`clavion-voice-orb-shell w-[184px] h-[184px] sm:w-[204px] sm:h-[204px] ${
                        isLive
                          ? 'clavion-voice-orb-active cursor-pointer'
                          : 'clavion-voice-orb-idle cursor-pointer hover:scale-[1.02]'
                      } ${
                        orbState === 'speaking'
                          ? 'clavion-voice-orb-speaking'
                          : orbState === 'thinking'
                            ? 'clavion-voice-orb-thinking'
                            : ''
                      }`}
                      style={{ transform: `scale(${orbScale.toFixed(3)})` }}
                    >
                      {isLive && (
                        <>
                          <span className="clavion-voice-orb-swirl" aria-hidden="true" />
                          <span className="clavion-voice-orb-cloud" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </div>

                  <div className="text-[14px] font-medium tracking-[-0.01em] text-[var(--clavion-ink-muted)] min-h-[22px] text-center">
                    {statusLabel}
                  </div>
                </div>
              )}

              {/* Optional clean captions drawer — hidden by default for pure Voice calm */}
              {showCaptions && (
                <div className="w-full max-w-[420px] rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/85 overflow-hidden flex flex-col max-h-[190px]">
                  <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2 text-[12.5px] leading-relaxed">
                    {transcripts.length === 0 ? (
                      <p className="text-[var(--clavion-ink-subtle)] text-center py-4">
                        {connected
                          ? 'Live captions will appear as you speak.'
                          : 'Start voice to see live captions.'}
                      </p>
                    ) : (
                      transcripts.map((entry) => (
                        <div
                          key={entry.id}
                          className={
                            entry.speaker === 'you'
                              ? 'text-[var(--clavion-ink)]'
                              : entry.speaker === 'system'
                                ? 'text-[var(--clavion-ink-subtle)] font-mono-code text-[11.5px]'
                                : 'text-[var(--clavion-accent-ink)]'
                          }
                        >
                          <span className="font-semibold mr-1.5 text-[11px] opacity-75">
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
                  {connected && (
                    <div className="flex items-center gap-1.5 px-2.5 py-2 border-t border-[var(--clavion-border)] bg-[var(--clavion-bg)]/70">
                      <input
                        type="text"
                        value={liveNoteText}
                        onChange={(e) => setLiveNoteText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') sendLiveText();
                        }}
                        placeholder="Send a text cue…"
                        className="flex-1 min-w-0 bg-transparent px-2 py-1 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={sendLiveText}
                        aria-label="Send live text"
                        className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--clavion-ink)] text-[var(--clavion-bg)] hover:opacity-85 transition-opacity cursor-pointer shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : tab === 'transcribe' ? (
            <div className="w-full flex-1 flex flex-col gap-4 min-h-0">
              <div className="flex items-center justify-center gap-2 text-[13px] text-[var(--clavion-ink-muted)] pt-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    connected
                      ? 'bg-[var(--clavion-accent)] animate-pulse'
                      : 'bg-[var(--clavion-ink-subtle)]/50'
                  }`}
                />
                <span>{statusLabel}</span>
              </div>

              <div className="flex-1 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/70 p-5 overflow-y-auto text-[14.5px] leading-[1.7] text-[var(--clavion-ink)] whitespace-pre-wrap">
                {finalDictation}
                {interimText && (
                  <span className="text-[var(--clavion-ink-muted)] italic">
                    {finalDictation ? ' ' : ''}
                    {interimText}
                  </span>
                )}
                {!finalDictation && !interimText && (
                  <span className="text-[var(--clavion-ink-subtle)] text-[13.5px]">
                    Start speaking to see live dictation appear here.
                  </span>
                )}
              </div>

              {finalDictation && (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setFinalDictation('')}
                    className="px-3 py-1.5 rounded-full text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onInsertTranscript(finalDictation.trim());
                      handleCloseModal();
                    }}
                    className="px-4 py-1.5 rounded-full text-xs font-medium bg-[var(--clavion-ink)] text-[var(--clavion-bg)] hover:opacity-90 cursor-pointer"
                  >
                    Insert into chat
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="w-full flex-1 flex flex-col gap-4 min-h-0">
              <div className="flex items-center justify-center gap-2 text-[13px] text-[var(--clavion-ink-muted)] pt-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    connected
                      ? 'bg-[var(--clavion-accent)] animate-pulse'
                      : 'bg-[var(--clavion-ink-subtle)]/50'
                  }`}
                />
                <span>{statusLabel}</span>
              </div>

              <div className="flex-1 rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)]/70 p-5 overflow-y-auto space-y-3">
                {transcripts.length === 0 ? (
                  <p className="text-[13.5px] text-[var(--clavion-ink-subtle)] text-center py-14">
                    {connected
                      ? 'Speak naturally — live translation will stream here.'
                      : 'Real-time voice translation across 70+ languages.'}
                  </p>
                ) : (
                  transcripts.map((entry) => (
                    <div
                      key={entry.id}
                      className={`text-[13.5px] leading-relaxed ${
                        entry.speaker === 'you'
                          ? 'text-[var(--clavion-ink)]'
                          : entry.speaker === 'system'
                            ? 'text-[var(--clavion-ink-subtle)] font-mono-code text-xs'
                            : 'text-[var(--clavion-accent-ink)]'
                      }`}
                    >
                      <span className="font-semibold mr-2 text-[11px] opacity-70">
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
            </div>
          )}

          {(savedNotice || error) && (
            <div className="w-full max-w-[420px] pt-3 text-center">
              {error ? (
                <p className="text-xs text-[var(--clavion-error-ink)] bg-[var(--clavion-error-bg)] border border-[var(--clavion-error-border)] rounded-xl px-3 py-2">
                  {error}
                </p>
              ) : (
                <p className="text-xs text-[var(--clavion-accent-ink)]">{savedNotice}</p>
              )}
            </div>
          )}
        </div>

        {/* Clean ChatGPT-style circular bottom dock */}
        <footer className="px-6 pb-7 pt-3 flex items-center justify-center gap-3.5 shrink-0">
          {tab === 'voice' && (
            <button
              type="button"
              onClick={() =>
                void switchVisionMode(visionMode === 'camera' ? 'off' : 'camera')
              }
              aria-label={visionMode === 'camera' ? 'Turn off camera' : 'Turn on camera'}
              title={visionMode === 'camera' ? 'Turn off camera' : 'Camera'}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                visionMode === 'camera'
                  ? 'bg-[var(--clavion-ink)] text-[var(--clavion-bg)]'
                  : 'bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
              }`}
            >
              {visionMode === 'camera' ? (
                <Camera className="w-[19px] h-[19px]" />
              ) : (
                <CameraOff className="w-[19px] h-[19px]" />
              )}
            </button>
          )}

          {tab === 'voice' && (
            <button
              type="button"
              onClick={() =>
                void switchVisionMode(visionMode === 'screen' ? 'off' : 'screen')
              }
              aria-label={
                visionMode === 'screen' ? 'Stop sharing screen' : 'Share screen'
              }
              title={visionMode === 'screen' ? 'Stop sharing screen' : 'Share screen'}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                visionMode === 'screen'
                  ? 'bg-[var(--clavion-ink)] text-[var(--clavion-bg)]'
                  : 'bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
              }`}
            >
              {visionMode === 'screen' ? (
                <MonitorUp className="w-[19px] h-[19px]" />
              ) : (
                <MonitorOff className="w-[19px] h-[19px]" />
              )}
            </button>
          )}

          {/* Primary center action */}
          {!isLive ? (
            <button
              type="button"
              onClick={() => void startSession()}
              aria-label="Start voice session"
              title="Start"
              className="w-14 h-14 rounded-full flex items-center justify-center bg-[var(--clavion-ink)] text-[var(--clavion-bg)] hover:opacity-90 active:scale-95 transition-all cursor-pointer shadow-sm"
            >
              <Mic className="w-[22px] h-[22px]" />
            </button>
          ) : aiSpeaking ? (
            <button
              type="button"
              onClick={interruptAiNow}
              aria-label="Interrupt speaking"
              title="Interrupt"
              className="w-14 h-14 rounded-full flex items-center justify-center bg-[var(--clavion-surface-hover)] text-[var(--clavion-ink)] hover:opacity-90 active:scale-95 transition-all cursor-pointer border border-[var(--clavion-border-strong)]"
            >
              <Hand className="w-[21px] h-[21px]" />
            </button>
          ) : connecting ? (
            <div
              aria-label="Connecting"
              className="w-14 h-14 rounded-full flex items-center justify-center bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink-muted)]"
            >
              <Loader2 className="w-[21px] h-[21px] animate-spin" />
            </div>
          ) : (
            <div
              aria-label="Microphone listening"
              title="Listening"
              className="w-14 h-14 rounded-full flex items-center justify-center bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]"
            >
              <Mic className="w-[22px] h-[22px]" />
            </div>
          )}

          {tab === 'voice' && (
            <button
              type="button"
              onClick={() => setShowCaptions((prev) => !prev)}
              aria-pressed={showCaptions}
              aria-label={showCaptions ? 'Hide captions' : 'Show captions'}
              title={showCaptions ? 'Hide captions' : 'Captions'}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                showCaptions
                  ? 'bg-[var(--clavion-ink)] text-[var(--clavion-bg)]'
                  : 'bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
              }`}
            >
              <Captions className="w-[19px] h-[19px]" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (isLive) {
                flushTranscriptToHistory();
                stopSession();
              } else {
                handleCloseModal();
              }
            }}
            aria-label={isLive ? 'End voice session' : 'Close voice mode'}
            title={isLive ? 'End session' : 'Close'}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isLive
                ? 'bg-[#EF4444] text-white hover:bg-[#DC2626]'
                : 'bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
            }`}
          >
            <X className="w-[20px] h-[20px]" />
          </button>
        </footer>
      </div>
    </div>
  );
}
