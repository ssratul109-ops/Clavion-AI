import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  Presentation,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../lib/adminApi';

export type SlideLayout =
  | 'cover'
  | 'bullets'
  | 'stat'
  | 'two_column'
  | 'timeline'
  | 'quote'
  | 'cta';

export type SlideThemeId =
  | 'royal_cobalt'
  | 'obsidian_gold'
  | 'editorial_cream'
  | 'forest_emerald';

export interface DeckSlide {
  id: string;
  layout: SlideLayout;
  title: string;
  subtitle?: string;
  bullets?: string[];
  statValue?: string;
  statLabel?: string;
  leftHeading?: string;
  leftItems?: string[];
  rightHeading?: string;
  rightItems?: string[];
  speakerNotes?: string;
}

interface SlideTheme {
  id: SlideThemeId;
  label: string;
  swatch: string;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  border: string;
  gradient: string;
}

const SLIDE_THEMES: Record<SlideThemeId, SlideTheme> = {
  royal_cobalt: {
    id: 'royal_cobalt',
    label: 'Royal Cobalt',
    swatch: 'linear-gradient(135deg,#0f172a,#2563eb)',
    bg: '#0b1220',
    surface: 'rgba(255,255,255,0.06)',
    text: '#f8fafc',
    muted: '#94a3b8',
    accent: '#3b82f6',
    accentText: '#60a5fa',
    border: 'rgba(148,163,184,0.2)',
    gradient:
      'radial-gradient(circle at 85% 15%, rgba(59,130,246,0.32), transparent 52%), radial-gradient(circle at 15% 85%, rgba(99,102,241,0.24), transparent 50%), linear-gradient(135deg, #0b1220 0%, #111c36 100%)',
  },
  obsidian_gold: {
    id: 'obsidian_gold',
    label: 'Obsidian Gold',
    swatch: 'linear-gradient(135deg,#111113,#d97706)',
    bg: '#0e0e11',
    surface: 'rgba(255,255,255,0.05)',
    text: '#fafaf9',
    muted: '#a8a29e',
    accent: '#f59e0b',
    accentText: '#fbbf24',
    border: 'rgba(245,158,11,0.22)',
    gradient:
      'radial-gradient(circle at 80% 18%, rgba(245,158,11,0.24), transparent 52%), radial-gradient(circle at 18% 82%, rgba(217,119,6,0.16), transparent 50%), linear-gradient(135deg, #0e0e11 0%, #18181b 100%)',
  },
  editorial_cream: {
    id: 'editorial_cream',
    label: 'Editorial Cream',
    swatch: 'linear-gradient(135deg,#faf7f2,#c2410c)',
    bg: '#faf7f2',
    surface: 'rgba(28,25,23,0.045)',
    text: '#1c1917',
    muted: '#57534e',
    accent: '#c2410c',
    accentText: '#c2410c',
    border: 'rgba(28,25,23,0.12)',
    gradient:
      'radial-gradient(circle at 88% 12%, rgba(194,65,12,0.12), transparent 45%), linear-gradient(135deg, #faf7f2 0%, #f3ede2 100%)',
  },
  forest_emerald: {
    id: 'forest_emerald',
    label: 'Forest Emerald',
    swatch: 'linear-gradient(135deg,#06201a,#10b981)',
    bg: '#061c17',
    surface: 'rgba(255,255,255,0.06)',
    text: '#ecfdf5',
    muted: '#a7f3d0',
    accent: '#10b981',
    accentText: '#34d399',
    border: 'rgba(16,185,129,0.24)',
    gradient:
      'radial-gradient(circle at 82% 20%, rgba(16,185,129,0.28), transparent 50%), radial-gradient(circle at 14% 85%, rgba(6,182,212,0.18), transparent 48%), linear-gradient(135deg, #061c17 0%, #0a2e26 100%)',
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildStandaloneDeckHtml(
  deckTitle: string,
  deckSubtitle: string,
  themeId: SlideThemeId,
  slides: DeckSlide[],
): string {
  const t = SLIDE_THEMES[themeId];
  const slideMarkup = slides
    .map((s, idx) => {
      const total = slides.length;
      const counter = `<div class="meta">${idx + 1} / ${total}</div>`;
      let body = '';
      if (s.layout === 'cover') {
        body = `
          <div class="cover-wrap">
            <div class="eyebrow">CLAVION DECK</div>
            <h1>${escapeHtml(s.title)}</h1>
            ${s.subtitle ? `<p class="lead">${escapeHtml(s.subtitle)}</p>` : ''}
            ${s.bullets?.length ? `<div class="pill-row">${s.bullets.map((b) => `<span class="tag">${escapeHtml(b)}</span>`).join('')}</div>` : ''}
          </div>
        `;
      } else if (s.layout === 'stat') {
        body = `
          <div class="eyebrow">${escapeHtml(s.subtitle || 'KEY METRIC')}</div>
          <h2>${escapeHtml(s.title)}</h2>
          <div class="stat-hero">
            <div class="stat-num">${escapeHtml(s.statValue || '—')}</div>
            <div class="stat-lbl">${escapeHtml(s.statLabel || '')}</div>
          </div>
          ${s.bullets?.length ? `<ul class="bullets compact">${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : ''}
        `;
      } else if (s.layout === 'two_column') {
        body = `
          <h2>${escapeHtml(s.title)}</h2>
          ${s.subtitle ? `<p class="sub">${escapeHtml(s.subtitle)}</p>` : ''}
          <div class="two-col">
            <div class="panel">
              <h3>${escapeHtml(s.leftHeading || 'Key Points')}</h3>
              <ul class="bullets">${(s.leftItems || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
            </div>
            <div class="panel">
              <h3>${escapeHtml(s.rightHeading || 'Details')}</h3>
              <ul class="bullets">${(s.rightItems || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
            </div>
          </div>
        `;
      } else if (s.layout === 'timeline') {
        body = `
          <h2>${escapeHtml(s.title)}</h2>
          ${s.subtitle ? `<p class="sub">${escapeHtml(s.subtitle)}</p>` : ''}
          <div class="timeline">
            ${(s.bullets || []).map((b, i) => `<div class="step"><div class="step-num">0${i + 1}</div><div class="step-body">${escapeHtml(b)}</div></div>`).join('')}
          </div>
        `;
      } else if (s.layout === 'quote') {
        body = `
          <div class="quote-wrap">
            <div class="quote-mark">“</div>
            <blockquote>${escapeHtml(s.title)}</blockquote>
            ${s.subtitle ? `<div class="quote-attr">— ${escapeHtml(s.subtitle)}</div>` : ''}
          </div>
        `;
      } else if (s.layout === 'cta') {
        body = `
          <div class="cover-wrap">
            <div class="eyebrow">NEXT STEPS</div>
            <h2>${escapeHtml(s.title)}</h2>
            ${s.subtitle ? `<p class="lead">${escapeHtml(s.subtitle)}</p>` : ''}
            ${s.bullets?.length ? `<ul class="bullets cta-list">${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : ''}
          </div>
        `;
      } else {
        body = `
          <h2>${escapeHtml(s.title)}</h2>
          ${s.subtitle ? `<p class="sub">${escapeHtml(s.subtitle)}</p>` : ''}
          <ul class="bullets">${(s.bullets || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
        `;
      }
      return `<section class="slide${idx === 0 ? ' active' : ''}" data-index="${idx}">${body}${counter}${s.speakerNotes ? `<aside class="notes">${escapeHtml(s.speakerNotes)}</aside>` : ''}</section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>${escapeHtml(deckTitle)}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,sans-serif;background:${t.bg};color:${t.text};min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;overflow-x:hidden}
  .stage{position:relative;width:min(1120px,100%);aspect-ratio:16/9;border-radius:18px;overflow:hidden;border:1px solid ${t.border};box-shadow:0 28px 80px rgba(0,0,0,0.4)}
  .slide{position:absolute;inset:0;padding:6% 7%;background:${t.gradient};display:none;flex-direction:column;justify-content:center;gap:18px}
  .slide.active{display:flex;animation:fade .25s ease}
  @keyframes fade{from{opacity:.4;transform:translateY(6px)}to{opacity:1;transform:none}}
  .eyebrow{font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:${t.accentText};font-weight:700}
  h1{font-size:clamp(28px,4.6vw,54px);line-height:1.08;letter-spacing:-.025em;max-width:18ch}
  h2{font-size:clamp(22px,3.2vw,38px);line-height:1.15;letter-spacing:-.02em}
  h3{font-size:16px;color:${t.accentText};margin-bottom:10px;text-transform:uppercase;letter-spacing:.08em}
  .lead{font-size:clamp(15px,1.9vw,21px);color:${t.muted};max-width:48ch;line-height:1.5}
  .sub{font-size:16px;color:${t.muted};max-width:60ch}
  .bullets{list-style:none;display:grid;gap:12px;margin-top:8px}
  .bullets li{position:relative;padding-left:22px;font-size:clamp(14px,1.65vw,19px);line-height:1.45;color:${t.text}}
  .bullets li::before{content:'';position:absolute;left:0;top:.55em;width:8px;height:8px;border-radius:99px;background:${t.accent}}
  .two-col{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:8px}
  .panel{background:${t.surface};border:1px solid ${t.border};border-radius:14px;padding:22px}
  .stat-hero{display:flex;flex-direction:column;gap:6px;margin:10px 0}
  .stat-num{font-size:clamp(44px,7vw,86px);font-weight:800;letter-spacing:-.04em;color:${t.accentText};line-height:1}
  .stat-lbl{font-size:clamp(15px,1.8vw,22px);color:${t.muted}}
  .timeline{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:14px;margin-top:12px}
  .step{background:${t.surface};border:1px solid ${t.border};border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:10px}
  .step-num{font-size:24px;font-weight:800;color:${t.accentText}}
  .step-body{font-size:14px;line-height:1.45}
  .quote-wrap{max-width:34ch;margin:0 auto;text-align:center}
  .quote-mark{font-size:72px;line-height:.6;color:${t.accentText};margin-bottom:12px}
  blockquote{font-size:clamp(20px,3vw,34px);font-weight:600;line-height:1.3}
  .quote-attr{margin-top:18px;font-size:15px;color:${t.muted}}
  .pill-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
  .tag{padding:6px 14px;border-radius:99px;background:${t.surface};border:1px solid ${t.border};font-size:13px;color:${t.muted}}
  .meta{position:absolute;right:24px;bottom:18px;font-size:12px;color:${t.muted};font-variant-numeric:tabular-nums}
  .notes{display:none}
  .controls{display:flex;align-items:center;gap:12px;margin-top:16px;font-size:13px;color:${t.muted}}
  button{background:${t.surface};color:${t.text};border:1px solid ${t.border};border-radius:99px;padding:8px 16px;cursor:pointer;font-size:13px}
  button:hover{border-color:${t.accent}}
  @media print{
    body{background:#fff;padding:0;display:block}
    .controls{display:none}
    .stage{width:100%;aspect-ratio:auto;border:none;box-shadow:none;overflow:visible}
    .slide{position:relative;display:flex !important;page-break-after:always;height:100vh;border-radius:0}
  }
</style>
</head>
<body>
  <div class="stage">${slideMarkup}</div>
  <div class="controls">
    <button onclick="go(-1)">← Prev</button>
    <span id="status">1 / ${slides.length} · ${escapeHtml(deckSubtitle || deckTitle)}</span>
    <button onclick="go(1)">Next →</button>
  </div>
<script>
  const slides = Array.from(document.querySelectorAll('.slide'));
  let i = 0;
  function render(){
    slides.forEach((s,idx)=>s.classList.toggle('active', idx===i));
    document.getElementById('status').textContent = (i+1) + ' / ' + slides.length + ' · ${escapeHtml(deckTitle)}';
  }
  function go(d){ i = Math.max(0, Math.min(slides.length-1, i+d)); render(); }
  addEventListener('keydown', (e)=>{
    if(e.key==='ArrowRight'||e.key===' ') { e.preventDefault(); go(1); }
    if(e.key==='ArrowLeft') { e.preventDefault(); go(-1); }
  });
</script>
</body>
</html>`;
}

export interface SlideDeckStudioPanelProps {
  onOpenArtifact: (title: string, language: string, content: string) => void;
}

export function SlideDeckStudioPanel({ onOpenArtifact }: SlideDeckStudioPanelProps) {
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState('');
  const [slideCount, setSlideCount] = useState<number>(8);
  const [themeId, setThemeId] = useState<SlideThemeId>('royal_cobalt');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deckTitle, setDeckTitle] = useState('');
  const [deckSubtitle, setDeckSubtitle] = useState('');
  const [slides, setSlides] = useState<DeckSlide[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const stageContainerRef = useRef<HTMLDivElement>(null);

  const theme = SLIDE_THEMES[themeId];
  const activeSlide = slides[activeIndex] || null;

  const generateDeck = useCallback(async () => {
    const clean = topic.trim();
    if (!clean) {
      setError('Enter a presentation topic first.');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const res = await authFetch('/api/studio/slides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: clean,
          slideCount,
          audience: audience.trim() || undefined,
          theme: themeId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate slides.');
      }
      setDeckTitle(data.title || clean);
      setDeckSubtitle(data.subtitle || '');
      setSlides(Array.isArray(data.slides) ? data.slides : []);
      setActiveIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Slide generation failed.');
    } finally {
      setGenerating(false);
    }
  }, [topic, slideCount, audience, themeId]);

  useEffect(() => {
    if (slides.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        setActiveIndex((prev) => Math.min(slides.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Escape' && fullscreen) {
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slides.length, fullscreen]);

  const updateActiveSlide = useCallback(
    (patch: Partial<DeckSlide>) => {
      setSlides((prev) =>
        prev.map((s, idx) => (idx === activeIndex ? { ...s, ...patch } : s)),
      );
    },
    [activeIndex],
  );

  const addBlankSlide = useCallback(() => {
    const newSlide: DeckSlide = {
      id: `slide_${Date.now()}`,
      layout: 'bullets',
      title: 'New Slide Title',
      subtitle: 'Supporting subtitle',
      bullets: ['Key point one', 'Key point two', 'Key point three'],
      speakerNotes: 'Add talking points here.',
    };
    setSlides((prev) => {
      const next = [...prev];
      next.splice(activeIndex + 1, 0, newSlide);
      return next;
    });
    setActiveIndex((prev) => prev + 1);
  }, [activeIndex]);

  const deleteActiveSlide = useCallback(() => {
    if (slides.length <= 1) return;
    setSlides((prev) => prev.filter((_, idx) => idx !== activeIndex));
    setActiveIndex((prev) => Math.max(0, prev - 1));
  }, [slides.length, activeIndex]);

  const moveSlide = useCallback(
    (delta: number) => {
      const target = activeIndex + delta;
      if (target < 0 || target >= slides.length) return;
      setSlides((prev) => {
        const copy = [...prev];
        const [item] = copy.splice(activeIndex, 1);
        copy.splice(target, 0, item);
        return copy;
      });
      setActiveIndex(target);
    },
    [activeIndex, slides.length],
  );

  const standaloneHtml = useMemo(() => {
    if (slides.length === 0) return '';
    return buildStandaloneDeckHtml(deckTitle || topic, deckSubtitle, themeId, slides);
  }, [deckTitle, deckSubtitle, themeId, slides, topic]);

  const handleDownloadHtml = () => {
    if (!standaloneHtml) return;
    const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(deckTitle || 'clavion-deck').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    if (!standaloneHtml) return;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(standaloneHtml);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => iframe.remove(), 1200);
      }, 250);
    } else {
      iframe.remove();
    }
  };

  const renderSlideCanvas = (slide: DeckSlide, compact = false) => {
    const pad = compact ? 'p-3' : 'p-6 sm:p-10';
    return (
      <div
        className={`relative w-full h-full flex flex-col justify-center overflow-hidden ${pad}`}
        style={{ background: theme.gradient, color: theme.text }}
      >
        {slide.layout === 'cover' && (
          <div className="max-w-[85%] space-y-3">
            <div
              className={
                compact
                  ? 'text-[7px] font-bold tracking-[0.2em]'
                  : 'text-[11px] font-bold tracking-[0.2em] uppercase'
              }
              style={{ color: theme.accentText }}
            >
              Clavion Presentation
            </div>
            <h2
              className={
                compact
                  ? 'text-[11px] font-bold leading-tight line-clamp-2'
                  : 'text-2xl sm:text-4xl font-bold leading-tight tracking-tight'
              }
            >
              {slide.title}
            </h2>
            {!compact && slide.subtitle && (
              <p
                className="text-sm sm:text-base max-w-xl leading-relaxed"
                style={{ color: theme.muted }}
              >
                {slide.subtitle}
              </p>
            )}
            {!compact && slide.bullets && slide.bullets.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {slide.bullets.map((b, i) => (
                  <span
                    key={i}
                    className="px-3 py-1 rounded-full text-xs border"
                    style={{
                      background: theme.surface,
                      borderColor: theme.border,
                      color: theme.muted,
                    }}
                  >
                    {b}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {slide.layout === 'stat' && (
          <div className="space-y-3">
            <div
              className={
                compact
                  ? 'text-[7px] font-bold uppercase'
                  : 'text-[11px] font-bold uppercase tracking-[0.18em]'
              }
              style={{ color: theme.accentText }}
            >
              {slide.subtitle || 'Key Metric'}
            </div>
            <h3
              className={
                compact ? 'text-[10px] font-semibold line-clamp-1' : 'text-xl sm:text-2xl font-bold'
              }
            >
              {slide.title}
            </h3>
            <div
              className={
                compact
                  ? 'text-xl font-extrabold'
                  : 'text-5xl sm:text-6xl font-extrabold tracking-tight leading-none pt-1'
              }
              style={{ color: theme.accentText }}
            >
              {slide.statValue || '—'}
            </div>
            {!compact && (
              <div className="text-sm sm:text-base" style={{ color: theme.muted }}>
                {slide.statLabel}
              </div>
            )}
            {!compact && slide.bullets && slide.bullets.length > 0 && (
              <ul className="space-y-1.5 pt-2 text-xs sm:text-sm">
                {slide.bullets.slice(0, 3).map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: theme.accent }}
                    />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {slide.layout === 'two_column' && (
          <div className="space-y-3 h-full flex flex-col justify-center">
            <h3
              className={
                compact ? 'text-[10px] font-bold line-clamp-1' : 'text-xl sm:text-2xl font-bold'
              }
            >
              {slide.title}
            </h3>
            {!compact && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div
                  className="rounded-xl border p-4"
                  style={{ background: theme.surface, borderColor: theme.border }}
                >
                  <div
                    className="text-[11px] font-bold uppercase tracking-wider mb-2"
                    style={{ color: theme.accentText }}
                  >
                    {slide.leftHeading || 'Column A'}
                  </div>
                  <ul className="space-y-1.5 text-xs sm:text-sm">
                    {(slide.leftItems || []).map((b, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ background: theme.accent }}
                        />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div
                  className="rounded-xl border p-4"
                  style={{ background: theme.surface, borderColor: theme.border }}
                >
                  <div
                    className="text-[11px] font-bold uppercase tracking-wider mb-2"
                    style={{ color: theme.accentText }}
                  >
                    {slide.rightHeading || 'Column B'}
                  </div>
                  <ul className="space-y-1.5 text-xs sm:text-sm">
                    {(slide.rightItems || []).map((b, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ background: theme.accent }}
                        />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}

        {slide.layout === 'timeline' && (
          <div className="space-y-3">
            <h3
              className={
                compact ? 'text-[10px] font-bold line-clamp-1' : 'text-xl sm:text-2xl font-bold'
              }
            >
              {slide.title}
            </h3>
            {!compact && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                {(slide.bullets || []).slice(0, 4).map((b, i) => (
                  <div
                    key={i}
                    className="rounded-xl border p-3.5 flex flex-col gap-2"
                    style={{ background: theme.surface, borderColor: theme.border }}
                  >
                    <span className="text-lg font-extrabold" style={{ color: theme.accentText }}>
                      0{i + 1}
                    </span>
                    <span className="text-xs leading-snug">{b}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {slide.layout === 'quote' && (
          <div className="text-center max-w-[82%] mx-auto space-y-2">
            {!compact && (
              <div className="text-4xl leading-none font-serif" style={{ color: theme.accentText }}>
                “
              </div>
            )}
            <blockquote
              className={
                compact ? 'text-[9px] font-semibold line-clamp-2' : 'text-lg sm:text-2xl font-semibold leading-snug'
              }
            >
              {slide.title}
            </blockquote>
            {!compact && slide.subtitle && (
              <div className="text-xs sm:text-sm pt-1" style={{ color: theme.muted }}>
                — {slide.subtitle}
              </div>
            )}
          </div>
        )}

        {(slide.layout === 'bullets' || slide.layout === 'cta') && (
          <div className="space-y-3 max-w-[90%]">
            {slide.layout === 'cta' && !compact && (
              <div
                className="text-[11px] font-bold uppercase tracking-[0.18em]"
                style={{ color: theme.accentText }}
              >
                Next Steps
              </div>
            )}
            <h3
              className={
                compact
                  ? 'text-[10px] font-bold line-clamp-2'
                  : 'text-xl sm:text-3xl font-bold leading-tight'
              }
            >
              {slide.title}
            </h3>
            {!compact && slide.subtitle && (
              <p className="text-xs sm:text-sm" style={{ color: theme.muted }}>
                {slide.subtitle}
              </p>
            )}
            {!compact && (
              <ul className="space-y-2 pt-1 text-xs sm:text-sm">
                {(slide.bullets || []).map((b, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span
                      className="mt-1.5 w-2 h-2 rounded-full shrink-0"
                      style={{ background: theme.accent }}
                    />
                    <span className="leading-relaxed">{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !generating) {
                e.preventDefault();
                void generateDeck();
              }
            }}
            placeholder="Describe your deck (e.g., Q4 SaaS growth strategy pitch for investors)"
            className="flex-1 px-3 py-2 text-xs rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] outline-none focus:border-[var(--clavion-accent)]"
          />
          <button
            type="button"
            onClick={() => void generateDeck()}
            disabled={generating || !topic.trim()}
            className="px-4 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0 transition-colors"
          >
            {generating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {generating ? 'Generating…' : 'Generate Deck'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--clavion-ink-subtle)]">Slides:</span>
            {[6, 8, 10].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSlideCount(n)}
                className={`px-2.5 py-0.5 rounded-lg border cursor-pointer transition-colors ${
                  slideCount === n
                    ? 'bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] border-[var(--clavion-accent)]'
                    : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[var(--clavion-ink-subtle)]">Theme:</span>
            {(Object.values(SLIDE_THEMES) as SlideTheme[]).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setThemeId(t.id)}
                title={t.label}
                className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border cursor-pointer transition-colors ${
                  themeId === t.id
                    ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] font-medium'
                    : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ background: t.swatch }}
                />
                <span className="hidden md:inline">{t.label.split(' ')[0]}</span>
              </button>
            ))}
          </div>

          <input
            type="text"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            placeholder="Audience (optional)"
            className="px-2.5 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] placeholder:text-[var(--clavion-ink-subtle)] outline-none focus:border-[var(--clavion-accent)] text-[11px] w-40"
          />
        </div>

        {error && (
          <div className="text-xs text-[var(--clavion-error-ink)] bg-[var(--clavion-error-bg)] border border-[var(--clavion-error-border)] rounded-lg px-3 py-2">
            {error}
          </div>
        )}
      </div>

      {slides.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--clavion-border-strong)] p-8 text-center space-y-2.5">
          <Presentation className="w-8 h-8 mx-auto text-[var(--clavion-ink-subtle)]" />
          <p className="text-sm font-medium text-[var(--clavion-ink)]">
            Interactive Slide Deck Studio
          </p>
          <p className="text-xs text-[var(--clavion-ink-subtle)] max-w-md mx-auto">
            Generate polished HTML/SVG presentation decks with themes, speaker notes, live inline editing, keyboard navigation, and offline HTML/PDF export.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {[
              'Startup Pitch Deck for an AI Tutor',
              '2026 Product Roadmap Review',
              'Digital Marketing Strategy for E-Commerce',
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setTopic(sample)}
                className="px-3 py-1 rounded-full border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[11px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer transition-colors"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div
          ref={stageContainerRef}
          className={
            fullscreen
              ? 'fixed inset-0 z-[120] bg-black/95 p-4 sm:p-8 flex flex-col justify-center gap-4'
              : 'space-y-3'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p
                className={`text-xs font-semibold truncate ${
                  fullscreen ? 'text-white' : 'text-[var(--clavion-ink)]'
                }`}
              >
                {deckTitle || 'Untitled Deck'}
              </p>
              <p
                className={`text-[11px] ${
                  fullscreen ? 'text-white/60' : 'text-[var(--clavion-ink-subtle)]'
                }`}
              >
                Slide {activeIndex + 1} of {slides.length} · Use ← / → arrow keys
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFullscreen((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  fullscreen
                    ? 'border-white/25 text-white hover:bg-white/10'
                    : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                {fullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
                {fullscreen ? 'Exit' : 'Present'}
              </button>
              {!fullscreen && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenArtifact(`${deckTitle || 'Slide Deck'}.html`, 'html', standaloneHtml)
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[11px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer transition-colors"
                  >
                    Open in Canvas
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[11px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadHtml}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    HTML Deck
                  </button>
                </>
              )}
            </div>
          </div>

          {activeSlide && (
            <div
              className={`relative w-full aspect-[16/9] rounded-xl overflow-hidden border border-[var(--clavion-border-strong)] shadow-lg ${
                fullscreen ? 'max-w-5xl mx-auto' : ''
              }`}
            >
              {renderSlideCanvas(activeSlide)}
              <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  disabled={activeIndex === 0}
                  className="p-1.5 rounded-full bg-black/45 text-white border border-white/15 disabled:opacity-35 cursor-pointer"
                  aria-label="Previous slide"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2.5 py-1 rounded-full bg-black/45 text-white text-[11px] tabular-nums border border-white/15">
                  {activeIndex + 1}/{slides.length}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => Math.min(slides.length - 1, i + 1))}
                  disabled={activeIndex === slides.length - 1}
                  className="p-1.5 rounded-full bg-black/45 text-white border border-white/15 disabled:opacity-35 cursor-pointer"
                  aria-label="Next slide"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!fullscreen && (
            <>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`relative shrink-0 w-28 aspect-[16/9] rounded-lg overflow-hidden border transition cursor-pointer ${
                      idx === activeIndex
                        ? 'border-[var(--clavion-accent)] ring-2 ring-[var(--clavion-accent)]/30'
                        : 'border-[var(--clavion-border)] opacity-75 hover:opacity-100'
                    }`}
                  >
                    {renderSlideCanvas(s, true)}
                    <span className="absolute bottom-1 right-1 px-1 rounded bg-black/60 text-white text-[9px] tabular-nums">
                      {idx + 1}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={addBlankSlide}
                  className="shrink-0 w-24 aspect-[16/9] rounded-lg border border-dashed border-[var(--clavion-border-strong)] flex flex-col items-center justify-center gap-1 text-[10px] text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Slide
                </button>
              </div>

              {activeSlide && (
                <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-[var(--clavion-ink)]">
                        Edit Slide {activeIndex + 1}
                      </span>
                      <select
                        value={activeSlide.layout}
                        onChange={(e) =>
                          updateActiveSlide({ layout: e.target.value as SlideLayout })
                        }
                        className="px-2 py-1 text-[11px] rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)]"
                      >
                        <option value="cover">Cover</option>
                        <option value="bullets">Bullets</option>
                        <option value="stat">Big Stat</option>
                        <option value="two_column">Two Column</option>
                        <option value="timeline">Timeline</option>
                        <option value="quote">Quote</option>
                        <option value="cta">CTA</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveSlide(-1)}
                        disabled={activeIndex === 0}
                        className="p-1.5 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] disabled:opacity-35 cursor-pointer"
                        title="Move left"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSlide(1)}
                        disabled={activeIndex === slides.length - 1}
                        className="p-1.5 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] disabled:opacity-35 cursor-pointer"
                        title="Move right"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingNotes((v) => !v)}
                        className="px-2 py-1 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[11px] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer"
                      >
                        {editingNotes ? 'Slide Fields' : 'Speaker Notes'}
                      </button>
                      <button
                        type="button"
                        onClick={deleteActiveSlide}
                        disabled={slides.length <= 1}
                        className="p-1.5 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-error)] hover:bg-[var(--clavion-error-bg)] disabled:opacity-35 cursor-pointer"
                        title="Delete slide"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {editingNotes ? (
                    <textarea
                      value={activeSlide.speakerNotes || ''}
                      onChange={(e) => updateActiveSlide({ speakerNotes: e.target.value })}
                      rows={4}
                      placeholder="Speaker notes for this slide…"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] outline-none focus:border-[var(--clavion-accent)]"
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={activeSlide.title}
                        onChange={(e) => updateActiveSlide({ title: e.target.value })}
                        placeholder="Slide title"
                        className="px-3 py-1.5 text-xs rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] outline-none focus:border-[var(--clavion-accent)]"
                      />
                      <input
                        type="text"
                        value={activeSlide.subtitle || ''}
                        onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                        placeholder="Subtitle / attribution"
                        className="px-3 py-1.5 text-xs rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] outline-none focus:border-[var(--clavion-accent)]"
                      />
                      {activeSlide.layout === 'stat' && (
                        <>
                          <input
                            type="text"
                            value={activeSlide.statValue || ''}
                            onChange={(e) => updateActiveSlide({ statValue: e.target.value })}
                            placeholder="Big stat value (e.g. 42%)"
                            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] outline-none focus:border-[var(--clavion-accent)]"
                          />
                          <input
                            type="text"
                            value={activeSlide.statLabel || ''}
                            onChange={(e) => updateActiveSlide({ statLabel: e.target.value })}
                            placeholder="Stat description"
                            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] outline-none focus:border-[var(--clavion-accent)]"
                          />
                        </>
                      )}
                      {activeSlide.layout === 'two_column' ? (
                        <>
                          <textarea
                            value={(activeSlide.leftItems || []).join('\n')}
                            onChange={(e) =>
                              updateActiveSlide({
                                leftItems: e.target.value
                                  .split('\n')
                                  .filter((x) => x.trim().length > 0),
                              })
                            }
                            rows={3}
                            placeholder="Left column items (one per line)"
                            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] outline-none focus:border-[var(--clavion-accent)]"
                          />
                          <textarea
                            value={(activeSlide.rightItems || []).join('\n')}
                            onChange={(e) =>
                              updateActiveSlide({
                                rightItems: e.target.value
                                  .split('\n')
                                  .filter((x) => x.trim().length > 0),
                              })
                            }
                            rows={3}
                            placeholder="Right column items (one per line)"
                            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] outline-none focus:border-[var(--clavion-accent)]"
                          />
                        </>
                      ) : (
                        <textarea
                          value={(activeSlide.bullets || []).join('\n')}
                          onChange={(e) =>
                            updateActiveSlide({
                              bullets: e.target.value
                                .split('\n')
                                .filter((x) => x.trim().length > 0),
                            })
                          }
                          rows={3}
                          placeholder="Bullet points (one per line)"
                          className="sm:col-span-2 px-3 py-1.5 text-xs rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] outline-none focus:border-[var(--clavion-accent)]"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
