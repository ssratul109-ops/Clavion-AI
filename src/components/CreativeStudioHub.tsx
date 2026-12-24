import {
  Download,
  Film,
  Headphones,
  Image as ImageIcon,
  Music,
  Pause,
  Play,
  Sparkles,
  Volume2,
  Youtube,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { LabTab } from './WorkbenchModal';

type StudioPane = 'overview' | 'animation' | 'audio';

const NOTES = [
  { label: 'C4', freq: 261.63 },
  { label: 'D4', freq: 293.66 },
  { label: 'E4', freq: 329.63 },
  { label: 'G4', freq: 392.0 },
  { label: 'A4', freq: 440.0 },
  { label: 'C5', freq: 523.25 },
];

export function CreativeStudioHub({
  onJumpToTab,
}: {
  onJumpToTab?: (tab: LabTab) => void;
}) {
  const [pane, setPane] = useState<StudioPane>('overview');

  // Keyframe Motion Studio state
  const animCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [animPlaying, setAnimPlaying] = useState(true);
  const [motionStyle, setMotionStyle] = useState<'orbit' | 'wave' | 'pulse'>('orbit');
  const [motionLabel, setMotionLabel] = useState('Clavion Studio');

  // Beat / Ambient Synth Sequencer state
  const [steps, setSteps] = useState<boolean[][]>(() => [
    [true, false, false, false, true, false, false, false],
    [false, false, true, false, false, false, true, false],
    [true, false, true, false, false, true, false, true],
    [false, true, false, true, false, false, true, false],
  ]);
  const [bpm, setBpm] = useState(108);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Canvas motion preview
  useEffect(() => {
    if (pane !== 'animation') return;
    const canvas = animCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;
    const render = () => {
      raf = window.requestAnimationFrame(render);
      if (animPlaying) t += 0.025;
      const w = canvas.width;
      const h = canvas.height;
      const isDark = document.documentElement.classList.contains('dark');

      ctx.fillStyle = isDark ? '#14151a' : '#f4f6fa';
      ctx.fillRect(0, 0, w, h);

      // Subtle motion shapes
      const cx = w / 2;
      const cy = h / 2;
      for (let i = 0; i < 6; i++) {
        const phase = t + i * 0.65;
        let x = cx;
        let y = cy;
        let r = 18;
        if (motionStyle === 'orbit') {
          x = cx + Math.cos(phase) * (88 + i * 16);
          y = cy + Math.sin(phase * 1.15) * (46 + i * 9);
          r = 14 + (i % 3) * 5;
        } else if (motionStyle === 'wave') {
          x = 90 + (i / 5) * (w - 180);
          y = cy + Math.sin(phase * 1.6) * 52;
          r = 18;
        } else {
          r = 26 + Math.abs(Math.sin(phase)) * (18 + i * 18);
        }
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(37, 99, 235, ${motionStyle === 'pulse' ? 0.1 : 0.22 + (i % 2) * 0.18})`;
        ctx.fill();
      }

      ctx.fillStyle = isDark ? '#ececec' : '#0d0d0d';
      ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(motionLabel || 'Clavion Studio', cx, cy + (motionStyle === 'wave' ? Math.sin(t * 2) * 6 : 0));
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [pane, animPlaying, motionStyle, motionLabel]);

  // Step sequencer playback
  useEffect(() => {
    if (!audioPlaying) {
      setCurrentStep(-1);
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current && AudioCtx) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    const intervalMs = Math.max(110, Math.round((60 / bpm / 2) * 1000));
    let idx = 0;
    const id = window.setInterval(() => {
      const ctx = audioCtxRef.current;
      setCurrentStep(idx);
      if (ctx) {
        steps.forEach((row, rIdx) => {
          if (!row[idx]) return;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = rIdx === 0 ? 'sine' : rIdx === 1 ? 'triangle' : 'sine';
          const freq = rIdx === 0 ? 110 : rIdx === 1 ? 220 : rIdx === 2 ? NOTES[(idx + 1) % NOTES.length].freq : NOTES[(idx + 3) % NOTES.length].freq;
          osc.frequency.setValueAtTime(freq, ctx.currentTime);
          if (rIdx === 0) osc.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + 0.14);
          gain.gain.setValueAtTime(rIdx === 0 ? 0.16 : 0.06, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.24);
        });
      }
      idx = (idx + 1) % 8;
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [audioPlaying, bpm, steps]);

  const exportAnimationFrame = () => {
    const canvas = animCanvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'clavion-motion-frame.png';
    a.click();
  };

  const trackNames = ['Kick', 'Pulse', 'Melody', 'Chime'];

  const studioShortcuts: Array<{ label: string; desc: string; tab: LabTab; icon: typeof ImageIcon }> = [
    { label: 'Image Studio', desc: 'Generate visuals, color tune, and remove backgrounds.', tab: 'visual_studio', icon: ImageIcon },
    { label: 'Video Editor', desc: 'Assemble clips, voiceovers, subtitles, and transitions.', tab: 'video_editor', icon: Film },
    { label: 'Voice Studio', desc: 'Natural TTS narration with MP3/WAV downloads.', tab: 'tts', icon: Volume2 },
    { label: 'Podcast Summary', desc: 'Turn articles or notes into a two-host conversation.', tab: 'podcast', icon: Headphones },
    { label: 'YouTube Helper', desc: 'Scripts, titles, and retention-focused hooks.', tab: 'youtube', icon: Youtube },
  ];

  return (
    <div className="space-y-5">
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--clavion-surface-subtle)]">
        {(
          [
            { id: 'overview', label: 'All Workflows', icon: Sparkles },
            { id: 'animation', label: 'Animation Lab', icon: Film },
            { id: 'audio', label: 'Audio Mixer', icon: Music },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = pane === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPane(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)]'
                  : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {pane === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {studioShortcuts.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.tab}
                type="button"
                onClick={() => onJumpToTab?.(s.tab)}
                className="text-left rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-4 hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer space-y-2"
              >
                <Icon className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
                <div>
                  <p className="text-sm font-semibold text-[var(--clavion-ink)]">{s.label}</p>
                  <p className="text-xs text-[var(--clavion-ink-muted)] mt-1 leading-relaxed">{s.desc}</p>
                </div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setPane('animation')}
            className="text-left rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-4 hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer space-y-2"
          >
            <Sparkles className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
            <div>
              <p className="text-sm font-semibold text-[var(--clavion-ink)]">Motion & Audio Pads</p>
              <p className="text-xs text-[var(--clavion-ink-muted)] mt-1 leading-relaxed">
                Preview live canvas keyframes or sketch background synth loops.
              </p>
            </div>
          </button>
        </div>
      )}

      {pane === 'animation' && (
        <div className="space-y-4">
          <canvas
            ref={animCanvasRef}
            width={760}
            height={280}
            className="w-full h-auto rounded-2xl border border-[var(--clavion-border)]"
          />
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={motionLabel}
              onChange={(e) => setMotionLabel(e.target.value)}
              aria-label="Title text"
              className="h-9 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
            />
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--clavion-surface-subtle)]">
              {(['orbit', 'wave', 'pulse'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMotionStyle(m)}
                  className={`px-2.5 py-1 text-xs font-medium capitalize rounded-md cursor-pointer ${
                    motionStyle === m
                      ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)]'
                      : 'text-[var(--clavion-ink-muted)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setAnimPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] cursor-pointer"
            >
              {animPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{animPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={exportAnimationFrame}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export PNG frame</span>
            </button>
          </div>
        </div>
      )}

      {pane === 'audio' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setAudioPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
            >
              {audioPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{audioPlaying ? 'Stop loop' : 'Play loop'}</span>
            </button>
            <label className="flex items-center gap-2 text-xs text-[var(--clavion-ink-muted)]">
              <span>Tempo</span>
              <input
                type="range"
                min="72"
                max="150"
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="w-28 accent-[var(--clavion-accent)]"
              />
              <span className="font-mono tabular-nums text-[var(--clavion-ink)]">{bpm} BPM</span>
            </label>
          </div>

          <div className="space-y-2 overflow-x-auto">
            {steps.map((row, rIdx) => (
              <div key={trackNames[rIdx]} className="flex items-center gap-2 min-w-[380px]">
                <span className="w-16 text-xs font-medium text-[var(--clavion-ink-muted)] shrink-0">
                  {trackNames[rIdx]}
                </span>
                <div className="grid grid-cols-8 gap-1.5 flex-1">
                  {row.map((active, cIdx) => {
                    const isNow = currentStep === cIdx;
                    return (
                      <button
                        key={cIdx}
                        type="button"
                        onClick={() =>
                          setSteps((prev) =>
                            prev.map((rr, ri) =>
                              ri === rIdx ? rr.map((val, ci) => (ci === cIdx ? !val : val)) : rr,
                            ),
                          )
                        }
                        aria-label={`${trackNames[rIdx]} step ${cIdx + 1}`}
                        className={`h-9 rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--clavion-accent)] border-[var(--clavion-accent)]'
                            : 'bg-[var(--clavion-bg)] border-[var(--clavion-border)] hover:bg-[var(--clavion-surface-hover)]'
                        } ${isNow ? 'ring-2 ring-[var(--clavion-ink)]/30' : ''}`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
