import { Film, Image as ImageIcon, Sparkles, Video, Play, Download, Check, Trash2, Plus, ArrowRight } from 'lucide-react';
import { useState } from 'react';
import type { VideoEditingProject, VideoEditingSceneItem } from '../types/clavion';
import { authFetch } from '../lib/adminApi';

interface VideoEditorPanelProps {
  onClose?: () => void;
}

export function VideoEditorPanel({ onClose }: VideoEditorPanelProps) {
  const [script, setScript] = useState('');
  const [voiceoverInfo, setVoiceoverInfo] = useState('');
  const [instructions, setInstructions] = useState('Create a high-retention video with dynamic scene changes, cinematic light leaks, color grading, and smooth audio ducking.');
  const [aspectRatio, setAspectRatio] = useState('16:9 (YouTube)');
  const [styleVibe, setStyleVibe] = useState('Cinematic Obsidian & Teal & Orange');

  const [images, setImages] = useState<Array<{ name: string; description: string }>>([
    { name: 'hook_intro_bg.jpg', description: 'Dark haunted forest with glowing mystical embers' },
    { name: 'gothic_castle.png', description: 'Distant Gothic castle under blood-red moon' },
  ]);
  const [videos, setVideos] = useState<Array<{ name: string; durationSec: number }>>([
    { name: 'b_roll_drone_fog.mp4', durationSec: 6 },
    { name: 'spectral_silhouette.mp4', durationSec: 4 },
  ]);

  const [newImageName, setNewImageName] = useState('');
  const [newImageDesc, setNewImageDesc] = useState('');
  const [newVideoName, setNewVideoName] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projectResult, setProjectResult] = useState<VideoEditingProject | null>(null);

  const handleAddImage = () => {
    if (!newImageName.trim()) return;
    setImages((prev) => [...prev, { name: newImageName.trim(), description: newImageDesc.trim() }]);
    setNewImageName('');
    setNewImageDesc('');
  };

  const handleAddVideo = () => {
    if (!newVideoName.trim()) return;
    setVideos((prev) => [...prev, { name: newVideoName.trim(), durationSec: 5 }]);
    setNewVideoName('');
  };

  const handleProduceEdit = async () => {
    if (!script.trim()) {
      setError('Please provide a script or voiceover narration.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/video/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script,
          voiceoverInfo,
          instructions,
          aspectRatio,
          styleVibe,
          images,
          videos,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to produce AI video edit.');
      }
      setProjectResult(data.project);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video editing failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto rounded-3xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-6 space-y-6 shadow-2xl overflow-y-auto max-h-[88vh]">
      <div className="flex items-center justify-between border-b border-[var(--clavion-border)] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--clavion-accent-soft)] flex items-center justify-center">
            <Film className="w-5 h-5 text-[var(--clavion-accent-ink)]" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--clavion-ink)]">
              AI Professional Video Editing Studio
            </h2>
            <p className="text-xs text-[var(--clavion-ink-muted)]">
              Upload images & video clips, add script/voiceover, and let Clavion AI automatically edit, sync, and apply free cinematic effects & transitions.
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] px-3 py-1.5 rounded-lg bg-[var(--clavion-surface)] border border-[var(--clavion-border)] cursor-pointer"
          >
            Close
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Inputs & Assets */}
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
              Script / Narration Content <span className="text-[var(--clavion-accent-ink)]">*</span>
            </label>
            <textarea
              rows={4}
              value={script}
              onChange={(e) => setScript(e.target.value)}
              placeholder="Enter your video script, voiceover dialogue, or narration text here..."
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
              Voiceover & Audio Notes
            </label>
            <input
              type="text"
              value={voiceoverInfo}
              onChange={(e) => setVoiceoverInfo(e.target.value)}
              placeholder="e.g., Deep narrative voiceover, upbeat tone, natural pauses at scene transitions"
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">
              Custom Editing Instructions & Pacing
            </label>
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g., Fast-paced cuts, epic light leaks, cinematic color grading, zoom punch on hooks"
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">Aspect Ratio</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none"
              >
                <option value="16:9 (YouTube)">16:9 (YouTube / Desktop)</option>
                <option value="9:16 (Shorts / Reels / TikTok)">9:16 (Shorts / Reels / TikTok)</option>
                <option value="1:1 (Square Post)">1:1 (Square Post)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--clavion-ink)] mb-1">Style Vibe</label>
              <select
                value={styleVibe}
                onChange={(e) => setStyleVibe(e.target.value)}
                className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none"
              >
                <option value="Cinematic Obsidian & Teal & Orange">Cinematic Obsidian</option>
                <option value="Cyberpunk Neon High-Energy">Cyberpunk Neon</option>
                <option value="Minimalist Documentary">Minimalist Documentary</option>
                <option value="Dark Supernatural & Mysterious">Dark Supernatural</option>
              </select>
            </div>
          </div>

          {/* Image Assets Manager */}
          <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--clavion-ink)] flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                Image Assets ({images.length})
              </span>
            </div>
            <div className="space-y-2 max-h-36 overflow-y-auto">
              {images.map((img, idx) => (
                <div key={idx} className="flex items-center justify-between bg-[var(--clavion-surface-elevated)] px-3 py-1.5 rounded-xl border border-[var(--clavion-border)] text-xs">
                  <span className="truncate font-medium text-[var(--clavion-ink)]">{img.name}</span>
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[var(--clavion-danger)] hover:opacity-80"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newImageName}
                onChange={(e) => setNewImageName(e.target.value)}
                placeholder="Image filename (e.g. bg1.jpg)"
                className="flex-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] px-3 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddImage}
                className="px-3 py-1.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          {/* Video Clips Manager */}
          <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--clavion-ink)] flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                Video Clips ({videos.length})
              </span>
            </div>
            <div className="space-y-2 max-h-36 overflow-y-auto">
              {videos.map((vid, idx) => (
                <div key={idx} className="flex items-center justify-between bg-[var(--clavion-surface-elevated)] px-3 py-1.5 rounded-xl border border-[var(--clavion-border)] text-xs">
                  <span className="truncate font-medium text-[var(--clavion-ink)]">{vid.name}</span>
                  <button
                    type="button"
                    onClick={() => setVideos((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[var(--clavion-danger)] hover:opacity-80"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newVideoName}
                onChange={(e) => setNewVideoName(e.target.value)}
                placeholder="Video filename (e.g. clip1.mp4)"
                className="flex-1 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] px-3 py-1.5 text-xs text-[var(--clavion-ink)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddVideo}
                className="px-3 py-1.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleProduceEdit()}
            className="w-full py-3 rounded-2xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] font-semibold text-xs inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg disabled:opacity-50"
          >
            {loading ? (
              <span>AI is editing video, matching assets & applying transitions…</span>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Run AI Professional Video Editor</span>
              </>
            )}
          </button>
          {error && <p className="text-xs text-[var(--clavion-danger)] text-center">{error}</p>}
        </div>

        {/* Right Column: Generated Timeline & Results */}
        <div className="rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-5 space-y-4 overflow-y-auto max-h-[70vh]">
          <h3 className="font-display text-sm font-bold text-[var(--clavion-ink)] flex items-center gap-2">
            <Play className="w-4 h-4 text-[var(--clavion-accent-ink)]" />
            AI Video Edit Timeline & Storyboard
          </h3>

          {!projectResult ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-[var(--clavion-ink-muted)] border border-dashed border-[var(--clavion-border)] rounded-2xl">
              <Film className="w-8 h-8 opacity-40 mb-2" />
              <p className="text-xs">
                Provide your script and assets on the left, then click <strong>Run AI Professional Video Editor</strong> to generate the timeline, transitions, and effects.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--clavion-accent)]/30 bg-[var(--clavion-accent-soft)] p-3 space-y-1">
                <div className="font-semibold text-xs text-[var(--clavion-ink)]">{projectResult.projectTitle}</div>
                <div className="flex flex-wrap gap-2 text-[11px] text-[var(--clavion-ink-muted)]">
                  <span>Duration: {projectResult.totalEstimatedDuration}</span>
                  <span>•</span>
                  <span>Format: {projectResult.aspectRatio}</span>
                  <span>•</span>
                  <span>Vibe: {projectResult.styleVibe}</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--clavion-ink)]">Scenes & Transition Plan:</div>
                {projectResult.scenes.map((scene: VideoEditingSceneItem) => (
                  <div key={scene.sceneNumber} className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-elevated)] p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between font-semibold text-[var(--clavion-ink)]">
                      <span>Scene {scene.sceneNumber} ({scene.timecode})</span>
                      <span className="px-2 py-0.5 rounded-md bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[10px]">
                        {scene.assetType}: {scene.assetName}
                      </span>
                    </div>
                    <p className="text-[var(--clavion-ink-muted)] italic">"{scene.scriptSnippet}"</p>
                    <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-[var(--clavion-ink-subtle)]">
                      <span>Transition: <strong className="text-[var(--clavion-ink)]">{scene.selectedTransition}</strong></span>
                      <span>•</span>
                      <span>Effect: <strong className="text-[var(--clavion-ink)]">{scene.selectedEffect}</strong></span>
                      <span>•</span>
                      <span>Grade: <strong className="text-[var(--clavion-ink)]">{scene.colorGrade}</strong></span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1 text-xs">
                <div className="font-semibold text-[var(--clavion-ink)]">Applied Free Effects & Transitions:</div>
                <div className="flex flex-wrap gap-1.5">
                  {projectResult.appliedFreeEffects.map((eff: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 rounded-lg bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink)] border border-[var(--clavion-border)] text-[11px]">
                      ✨ {eff}
                    </span>
                  ))}
                  {projectResult.appliedTransitions.map((tr: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 rounded-lg bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-[11px]">
                      🎬 {tr}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
