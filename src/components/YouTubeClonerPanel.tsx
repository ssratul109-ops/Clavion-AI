import {
  Bot,
  Check,
  Clapperboard,
  Copy,
  ExternalLink,
  Film,
  Flame,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  PanelRightOpen,
  Search,
  Tags,
  Trash2,
  Volume2,
  Youtube,
} from 'lucide-react';
import { useState } from 'react';
import { authFetch } from '../lib/adminApi';
import type {
  ArtifactItem,
  YouTubeChannelProfile,
  YouTubeProductionPackage,
  YouTubePromptType,
} from '../types/clavion';

interface YouTubeClonerPanelProps {
  clonedChannel: YouTubeChannelProfile | null;
  assistantActive: boolean;
  onChannelCloned: (profile: YouTubeChannelProfile, activateAssistant?: boolean) => void;
  onToggleAssistant: (active: boolean) => void;
  onClearChannel: () => void;
  onSendVoiceoverToTts: (voiceoverText: string, languageHint: string) => void;
  onSendPromptToVisualStudio: (
    prompt: string,
    style: 'thumbnail' | 'illustration',
    aspect: '16:9' | '1:1' | '4:3',
  ) => void;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
  onDiscussInChat?: (prompt: string) => void;
  onError: (msg: string | null) => void;
}

type OutputViewTab = 'script' | 'prompts' | 'metadata';

const VISUAL_STYLES = [
  'Cinematic Dark Mystery',
  'Hyper-Real Documentary',
  'High-Contrast Viral Story',
  'Minimalist Motion Graphics',
  'Anime / Stylized 3D',
  'Clean Faceless Editorial',
];

const LANGUAGE_OPTIONS = [
  { value: 'auto', label: 'Auto (Match Channel)' },
  { value: 'Bengali (বাংলা)', label: 'Bengali (বাংলা)' },
  { value: 'Banglish (Natural Spoken)', label: 'Banglish' },
  { value: 'English', label: 'English' },
  { value: 'Hindi', label: 'Hindi' },
];

export function YouTubeClonerPanel({
  clonedChannel,
  assistantActive,
  onChannelCloned,
  onToggleAssistant,
  onClearChannel,
  onSendVoiceoverToTts,
  onSendPromptToVisualStudio,
  onOpenArtifact,
  onDiscussInChat,
  onError,
}: YouTubeClonerPanelProps) {
  const [channelInput, setChannelInput] = useState(clonedChannel?.channelUrl || '');
  const [cloning, setCloning] = useState(false);

  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [topicText, setTopicText] = useState(clonedChannel?.viralTopics?.[0]?.title || '');
  const [format, setFormat] = useState<'shorts' | 'long'>(
    clonedChannel?.viralTopics?.[0]?.recommendedFormat || 'shorts',
  );
  const [promptType, setPromptType] = useState<YouTubePromptType>('both');
  const [language, setLanguage] = useState('auto');
  const [visualStyle, setVisualStyle] = useState(VISUAL_STYLES[0]);
  const [customDemand, setCustomDemand] = useState('');

  const [producing, setProducing] = useState(false);
  const [production, setProduction] = useState<YouTubeProductionPackage | null>(null);
  const [outputTab, setOutputTab] = useState<OutputViewTab>('script');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = (key: string, value: string) => {
    void navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  };

  const handleCloneChannel = async () => {
    if (!channelInput.trim() || cloning) return;
    onError(null);
    setCloning(true);
    try {
      const res = await authFetch('/api/youtube/clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelUrl: channelInput.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: YouTubeChannelProfile;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        throw new Error(data.error || 'Could not clone this YouTube channel.');
      }
      onChannelCloned(data.profile, true);
      if (data.profile.viralTopics.length > 0) {
        const first = data.profile.viralTopics[0];
        setSelectedTopicId(first.id);
        setTopicText(first.title);
        setFormat(first.recommendedFormat);
      }
      setProduction(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Channel clone failed.');
    } finally {
      setCloning(false);
    }
  };

  const handleSelectTopic = (topicId: string) => {
    const found = clonedChannel?.viralTopics.find((t) => t.id === topicId);
    if (!found) return;
    setSelectedTopicId(found.id);
    setTopicText(found.title);
    setFormat(found.recommendedFormat);
  };

  const handleProduce = async () => {
    if (!topicText.trim() || producing) return;
    onError(null);
    setProducing(true);
    try {
      const res = await authFetch('/api/youtube/produce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelProfile: clonedChannel ?? undefined,
          topic: topicText.trim(),
          format,
          promptType,
          visualStyle,
          language,
          customDemand: customDemand.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        production?: YouTubeProductionPackage;
        error?: string;
      };
      if (!res.ok || !data.production) {
        throw new Error(data.error || 'Script and production generation failed.');
      }
      setProduction(data.production);
      setOutputTab('script');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to generate YouTube production package.');
    } finally {
      setProducing(false);
    }
  };

  const buildAllPromptsText = (pkg: YouTubeProductionPackage): string => {
    return pkg.scenes
      .map((s) => {
        const lines = [`Scene ${s.sceneNumber} (${s.timecode}) — ${s.sectionLabel}`];
        if (s.imagePrompt) lines.push(`Image Prompt: ${s.imagePrompt}`);
        if (s.videoPrompt) lines.push(`Video Prompt: ${s.videoPrompt}`);
        return lines.join('\n');
      })
      .join('\n\n');
  };

  return (
    <div className="space-y-4" data-testid="youtube-cloner-panel">
      {/* Step 1: Channel URL Input */}
      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Youtube className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--clavion-ink)]">
              YouTube Channel Cloner &amp; Growth Assistant
            </span>
          </div>
          <span className="text-[11px] text-[var(--clavion-ink-muted)]">
            Clone niche DNA · Viral topics · Scripts · Image/Video prompts · SEO
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="yt-channel-input"
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleCloneChannel();
                }
              }}
              placeholder="Paste YouTube channel URL (e.g. https://www.youtube.com/@handle) or @handle…"
              aria-label="YouTube channel link or handle"
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
            />
          </div>
          <button
            type="button"
            data-testid="yt-clone-btn"
            disabled={cloning || !channelInput.trim()}
            onClick={() => void handleCloneChannel()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium whitespace-nowrap cursor-pointer"
          >
            {cloning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Clapperboard className="w-3.5 h-3.5" />}
            <span>{cloning ? 'Cloning Channel…' : 'Clone Channel'}</span>
          </button>
        </div>
      </div>

      {/* Step 2: Cloned Channel DNA Card + Persistent Assistant Toggle */}
      {clonedChannel && (
        <div
          data-testid="yt-cloned-dna-card"
          className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {clonedChannel.avatarUrl ? (
                <img
                  src={clonedChannel.avatarUrl}
                  alt={clonedChannel.channelTitle}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-xl object-cover border border-[var(--clavion-border)] shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] flex items-center justify-center text-sm font-bold shrink-0">
                  {clonedChannel.channelTitle.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-[var(--clavion-ink)] truncate">
                    {clonedChannel.channelTitle}
                  </h3>
                  <a
                    href={clonedChannel.channelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-[var(--clavion-accent-ink)] hover:underline inline-flex items-center gap-0.5"
                  >
                    <span>Channel</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p className="text-[11.5px] text-[var(--clavion-ink-muted)] truncate">
                  {clonedChannel.coreNiche} · {clonedChannel.detectedLanguage} ·{' '}
                  {clonedChannel.dominantFormat.toUpperCase()}
                  {clonedChannel.avgViewsRecentUploads !== null
                    ? ` · Avg ${clonedChannel.avgViewsRecentUploads.toLocaleString()} views`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="yt-assistant-toggle"
                onClick={() => onToggleAssistant(!assistantActive)}
                aria-pressed={assistantActive}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  assistantActive
                    ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                    : 'border-[var(--clavion-border)] bg-[var(--clavion-rail)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                <span>{assistantActive ? 'Assistant Active' : 'Set as Assistant'}</span>
              </button>

              {onDiscussInChat && (
                <button
                  type="button"
                  onClick={() =>
                    onDiscussInChat(
                      `As my YouTube Channel Assistant for "${clonedChannel.channelTitle}" (${clonedChannel.coreNiche}), review my channel bottlenecks and give me a 7-day viral growth plan.`,
                    )
                  }
                  title="Open 7-day growth plan in main chat"
                  className="p-1.5 rounded-lg border border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onClearChannel}
                title="Remove cloned channel"
                aria-label="Remove cloned channel"
                className="p-1.5 rounded-lg border border-[var(--clavion-border)] text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-error-ink)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-rail)] p-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-[var(--clavion-ink)]">
                Voice &amp; Hook DNA
              </div>
              <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
                {clonedChannel.voiceAndHookSignature}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-rail)] p-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-[var(--clavion-ink)]">
                Growth Bottlenecks to Fix
              </div>
              <ul className="text-[11.5px] text-[var(--clavion-ink-muted)] space-y-0.5 list-disc pl-4">
                {clonedChannel.growthBottlenecks.slice(0, 3).map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Viral Topic Radar */}
          {clonedChannel.viralTopics.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--clavion-ink)]">
                  <Flame className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                  <span>Top Viral Opportunities in Your Niche (Click to Write Script)</span>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {clonedChannel.viralTopics.map((topic) => {
                  const selected = selectedTopicId === topic.id || topicText === topic.title;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      data-testid={`yt-viral-topic-${topic.id}`}
                      onClick={() => handleSelectTopic(topic.id)}
                      className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer space-y-1 ${
                        selected
                          ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
                          : 'border-[var(--clavion-border)] bg-[var(--clavion-bg)] hover:border-[var(--clavion-border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold uppercase tracking-wide">
                        <span className="text-[var(--clavion-accent-ink)]">
                          {topic.recommendedFormat === 'shorts' ? 'Shorts' : 'Long-Form'} ·{' '}
                          {topic.subNiche}
                        </span>
                        <span className="text-[var(--clavion-ink)] tabular-nums">
                          Viral {topic.viralScore}/100
                        </span>
                      </div>
                      <div className="text-xs font-medium text-[var(--clavion-ink)] leading-snug">
                        {topic.title}
                      </div>
                      <div className="text-[11px] text-[var(--clavion-ink-muted)] line-clamp-2">
                        {topic.hookAngle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Step 3: Script, Visual Prompt & Metadata Generator Controls */}
      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--clavion-ink)]">
            <Clapperboard className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
            <span>High-Retention Script, Scene Prompts &amp; SEO Generator</span>
          </span>
        </div>

        <input
          type="text"
          data-testid="yt-topic-input"
          value={topicText}
          onChange={(e) => {
            setTopicText(e.target.value);
            setSelectedTopicId('');
          }}
          placeholder="Select a viral topic above or type your own video topic…"
          className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Format selector */}
          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-[var(--clavion-ink-muted)]">
              Video Format
            </span>
            <div className="grid grid-cols-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-0.5">
              <button
                type="button"
                data-testid="yt-format-shorts"
                onClick={() => setFormat('shorts')}
                className={`py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  format === 'shorts'
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)]'
                    : 'text-[var(--clavion-ink-muted)]'
                }`}
              >
                Shorts (30–60s)
              </button>
              <button
                type="button"
                data-testid="yt-format-long"
                onClick={() => setFormat('long')}
                className={`py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  format === 'long'
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)]'
                    : 'text-[var(--clavion-ink-muted)]'
                }`}
              >
                Long-Form (8–14m)
              </button>
            </div>
          </div>

          {/* Prompt Demand selector */}
          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-[var(--clavion-ink-muted)]">
              Visual Prompt Demand
            </span>
            <div className="grid grid-cols-3 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-0.5">
              <button
                type="button"
                data-testid="yt-prompt-image"
                onClick={() => setPromptType('image')}
                className={`py-1.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                  promptType === 'image'
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)]'
                    : 'text-[var(--clavion-ink-muted)]'
                }`}
              >
                Image
              </button>
              <button
                type="button"
                data-testid="yt-prompt-video"
                onClick={() => setPromptType('video')}
                className={`py-1.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                  promptType === 'video'
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)]'
                    : 'text-[var(--clavion-ink-muted)]'
                }`}
              >
                Video
              </button>
              <button
                type="button"
                data-testid="yt-prompt-both"
                onClick={() => setPromptType('both')}
                className={`py-1.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                  promptType === 'both'
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border border-[var(--clavion-border)]'
                    : 'text-[var(--clavion-ink-muted)]'
                }`}
              >
                Both
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[var(--clavion-ink-muted)]">
              Script Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[var(--clavion-ink-muted)]">
              Visual Direction Style
            </label>
            <select
              value={visualStyle}
              onChange={(e) => setVisualStyle(e.target.value)}
              className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] focus:outline-none focus:border-[var(--clavion-accent)]"
            >
              {VISUAL_STYLES.map((style) => (
                <option key={style} value={style}>
                  {style}
                </option>
              ))}
            </select>
          </div>
        </div>

        <input
          type="text"
          value={customDemand}
          onChange={(e) => setCustomDemand(e.target.value)}
          placeholder="Optional instructions (e.g. 'Focus on shock mystery hook, dark moody lighting, Bangla casual storytelling')…"
          className="w-full rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 text-xs text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] focus:outline-none focus:border-[var(--clavion-accent)]"
        />

        <div className="flex justify-end">
          <button
            type="button"
            data-testid="yt-produce-btn"
            disabled={producing || topicText.trim().length < 3}
            onClick={() => void handleProduce()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] disabled:opacity-50 text-[var(--clavion-accent-contrast)] text-xs font-medium cursor-pointer"
          >
            {producing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Clapperboard className="w-3.5 h-3.5" />}
            <span>
              {producing
                ? 'Crafting Script, Scene Prompts & SEO…'
                : 'Generate Script, Prompts & Best Metadata'}
            </span>
          </button>
        </div>
      </div>

      {/* Step 4: Production Deliverables */}
      {production && (
        <div
          data-testid="yt-production-output"
          className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)]">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'script', label: 'Master Script' },
                  {
                    id: 'prompts',
                    label: `Scene Prompts (${production.scenes.length})`,
                  },
                  { id: 'metadata', label: 'Titles, Tags & SEO' },
                ] as const
              ).map((item) => {
                const active = outputTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`yt-out-tab-${item.id}`}
                    onClick={() => setOutputTab(item.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] border-[var(--clavion-border)]'
                        : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] border-transparent'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-[var(--clavion-ink-muted)]">
              {production.format.toUpperCase()} · {production.estimatedDuration} · {production.language}
            </span>
          </div>

          <div className="p-4 space-y-4">
            {outputTab === 'script' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="yt-send-to-tts"
                      disabled={!production.cleanVoiceoverText}
                      onClick={() =>
                        onSendVoiceoverToTts(production.cleanVoiceoverText, production.language)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Send Voiceover to TTS (MP3)</span>
                    </button>
                    {onOpenArtifact && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenArtifact({
                            id: `yt_script_${Date.now()}`,
                            title: `Script: ${production.topic}`,
                            kind: 'markdown',
                            content: production.fullScriptMarkdown,
                            language: 'markdown',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:border-[var(--clavion-accent)] cursor-pointer"
                      >
                        <PanelRightOpen className="w-3.5 h-3.5" />
                        <span>Open in Canvas</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => copyText('full_script', production.fullScriptMarkdown)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                  >
                    {copiedKey === 'full_script' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'full_script' ? 'Copied Script' : 'Copy Script'}</span>
                  </button>
                </div>

                {production.hookVariations.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">
                      3 Scroll-Stopper Hook Variants (0–3s)
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {production.hookVariations.map((hook, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-rail)] px-3 py-2 flex items-start justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-[var(--clavion-accent-ink)] mr-2">
                              [{hook.style}]
                            </span>
                            <span className="text-[var(--clavion-ink)]">{hook.hookLine}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(`hook_${idx}`, hook.hookLine)}
                            className="text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] shrink-0 cursor-pointer"
                            aria-label="Copy hook"
                          >
                            {copiedKey === `hook_${idx}` ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3.5 max-h-80 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-[var(--clavion-ink)]">
                  {production.fullScriptMarkdown}
                </div>
              </div>
            )}

            {outputTab === 'prompts' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--clavion-ink-muted)]">
                    Synchronized Scene Storyboard ({production.promptType.toUpperCase()} prompts ·{' '}
                    {production.visualStyle})
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('all_prompts', buildAllPromptsText(production))}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                  >
                    {copiedKey === 'all_prompts' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'all_prompts' ? 'Copied All' : 'Copy All Scene Prompts'}</span>
                  </button>
                </div>

                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {production.scenes.map((scene) => (
                    <div
                      key={scene.sceneNumber}
                      className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--clavion-ink)]">
                          Scene {scene.sceneNumber} · {scene.sectionLabel}
                        </span>
                        <span className="font-mono-code text-[11px] text-[var(--clavion-accent-ink)]">
                          {scene.timecode}
                        </span>
                      </div>

                      <p className="text-[11.5px] text-[var(--clavion-ink-muted)] leading-relaxed">
                        <span className="font-medium text-[var(--clavion-ink)]">Voiceover:</span>{' '}
                        {scene.voiceoverLine}
                      </p>

                      {scene.onScreenText && (
                        <div className="text-[11px] text-[var(--clavion-ink-subtle)]">
                          Caption: <strong className="text-[var(--clavion-ink)]">{scene.onScreenText}</strong> ·{' '}
                          {scene.deliveryAndSfxCue}
                        </div>
                      )}

                      {scene.imagePrompt && (
                        <div className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--clavion-accent-ink)]">
                              <ImageIcon className="w-3 h-3" />
                              <span>Image Prompt</span>
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onSendPromptToVisualStudio(
                                    scene.imagePrompt!,
                                    'illustration',
                                    production.format === 'shorts' ? '4:3' : '16:9',
                                  )
                                }
                                className="text-[11px] text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                              >
                                Visual Studio
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  copyText(`img_${scene.sceneNumber}`, scene.imagePrompt!)
                                }
                                className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                              >
                                {copiedKey === `img_${scene.sceneNumber}` ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>Copy</span>
                              </button>
                            </div>
                          </div>
                          <p className="text-[11.5px] text-[var(--clavion-ink)] leading-relaxed">
                            {scene.imagePrompt}
                          </p>
                        </div>
                      )}

                      {scene.videoPrompt && (
                        <div className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--clavion-accent-ink)]">
                              <Film className="w-3 h-3" />
                              <span>AI Video Prompt</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                copyText(`vid_${scene.sceneNumber}`, scene.videoPrompt!)
                              }
                              className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                            >
                              {copiedKey === `vid_${scene.sceneNumber}` ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>Copy</span>
                            </button>
                          </div>
                          <p className="text-[11.5px] text-[var(--clavion-ink)] leading-relaxed">
                            {scene.videoPrompt}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {outputTab === 'metadata' && (
              <div className="space-y-3.5 text-xs max-h-[440px] overflow-y-auto pr-1">
                {/* Viral Titles */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">
                    5 Viral High-CTR Titles
                  </div>
                  <div className="space-y-1.5">
                    {production.metadata.viralTitles.map((t, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-3 py-2 flex items-start justify-between gap-2"
                      >
                        <div className="space-y-0.5">
                          <div className="font-semibold text-[var(--clavion-ink)]">{t.title}</div>
                          <div className="text-[11px] text-[var(--clavion-ink-muted)]">
                            {t.angle} — {t.ctrReason}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(`title_${idx}`, t.title)}
                          className="text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] shrink-0 cursor-pointer"
                          aria-label="Copy title"
                        >
                          {copiedKey === `title_${idx}` ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* SEO Description */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">
                      SEO Description
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('seo_desc', production.metadata.seoDescription)}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                    >
                      {copiedKey === 'seo_desc' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>Copy Description</span>
                    </button>
                  </div>
                  <pre className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 text-[11.5px] whitespace-pre-wrap font-sans text-[var(--clavion-ink)]">
                    {production.metadata.seoDescription}
                  </pre>
                </div>

                {/* Tags & Hashtags */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">
                      <Tags className="w-3 h-3" />
                      <span>YouTube Tags &amp; Hashtags</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          'tags',
                          `${production.metadata.tags.join(', ')}\n\n${production.metadata.hashtags.join(' ')}`,
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                    >
                      {copiedKey === 'tags' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>Copy All Tags</span>
                    </button>
                  </div>
                  <div className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 space-y-1.5 text-[11.5px] text-[var(--clavion-ink)]">
                    <div>{production.metadata.tags.join(', ')}</div>
                    <div className="text-[var(--clavion-accent-ink)] font-medium">
                      {production.metadata.hashtags.join(' ')}
                    </div>
                  </div>
                </div>

                {/* Pinned Comment */}
                {production.metadata.pinnedComment && (
                  <div className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-semibold text-[var(--clavion-ink-muted)]">
                        Pinned Comment Hook (Engagement Booster)
                      </div>
                      <p className="text-xs text-[var(--clavion-ink)]">
                        {production.metadata.pinnedComment}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText('pinned', production.metadata.pinnedComment)}
                      className="text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] shrink-0 cursor-pointer"
                    >
                      {copiedKey === 'pinned' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}

                {/* Thumbnail Blueprints */}
                {production.metadata.thumbnailConcepts.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--clavion-ink-muted)]">
                      High-CTR Thumbnail Concepts &amp; Image Prompts
                    </div>
                    <div className="space-y-2">
                      {production.metadata.thumbnailConcepts.map((th, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--clavion-ink)]">
                              {th.conceptTitle} · Text: &ldquo;{th.overlayText}&rdquo;
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onSendPromptToVisualStudio(
                                    th.thumbnailImagePrompt,
                                    'thumbnail',
                                    '16:9',
                                  )
                                }
                                className="text-[11px] text-[var(--clavion-accent-ink)] hover:underline cursor-pointer"
                              >
                                Visual Studio
                              </button>
                              <button
                                type="button"
                                onClick={() => copyText(`thumb_${idx}`, th.thumbnailImagePrompt)}
                                className="text-[11px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                              >
                                {copiedKey === `thumb_${idx}` ? 'Copied' : 'Copy Prompt'}
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] text-[var(--clavion-ink-muted)]">
                            {th.composition}
                          </p>
                          <p className="text-[11px] text-[var(--clavion-ink-subtle)]">
                            Prompt: {th.thumbnailImagePrompt}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
