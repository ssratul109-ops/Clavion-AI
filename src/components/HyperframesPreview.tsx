import '@hyperframes/player';
import { useEffect, useRef } from 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'hyperframes-player': any;
    }
  }
}

interface HyperframesPreviewProps {
  html: string;
  aspectRatio?: string;
  title?: string;
}

export function injectLocalMediaIntoHyperframesHtml(
  baseHtml: string,
  assetUrls: Record<string, string>,
  audioUrl?: string,
): string {
  if (!baseHtml) return '';
  let updated = baseHtml;
  for (const [assetName, url] of Object.entries(assetUrls)) {
    if (!url || !assetName) continue;
    const escapedName = assetName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Replace placeholder backdrop div matching data-clavion-asset with a real <img> or <video>
    const placeholderRegex = new RegExp(
      `<div[^>]*data-clavion-asset=["']${escapedName}["'][^>]*>[\\s\\S]*?<\\/div>\\s*<\\/div>`,
      'gi',
    );
    const isVideo = /\.(mp4|webm|mov|mkv|avi)$/i.test(assetName);
    const replacement = isVideo
      ? `<video src="${url}" data-clavion-asset="${assetName}" muted playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;"></video>`
      : `<img src="${url}" data-clavion-asset="${assetName}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" alt="${assetName}" />`;
    updated = updated.replace(placeholderRegex, replacement);
  }
  if (audioUrl) {
    if (updated.includes('data-clavion-audio="master"')) {
      updated = updated.replace(
        /(<audio[^>]*data-clavion-audio="master"[^>]*src=")[^"]*(")/i,
        `$1${audioUrl}$2`,
      );
    } else {
      updated = updated.replace(
        /(<div[^>]*id="root"[^>]*>)/i,
        `$1\n<audio id="voiceover-master" src="${audioUrl}" data-clavion-audio="master" data-start="0" data-duration="120"></audio>`,
      );
    }
  }
  return updated;
}

export function HyperframesPreview({ html, aspectRatio = '16:9', title }: HyperframesPreviewProps) {
  const playerRef = useRef<HTMLElement & { srcdoc?: string; play?: () => void; pause?: () => void }>(null);

  const isPortrait = /9\s*:\s*16|shorts|reels|tiktok/i.test(aspectRatio);
  const isSquare = /1\s*:\s*1|square/i.test(aspectRatio);

  useEffect(() => {
    const el = playerRef.current;
    if (!el || !html) return;
    el.setAttribute('srcdoc', html);
  }, [html]);

  return (
    <div
      className="w-full flex flex-col items-center justify-center rounded-xl border border-[var(--clavion-border)] bg-black/90 p-2 overflow-hidden"
      data-testid="hyperframes-player-wrapper"
    >
      <div
        className={`relative w-full overflow-hidden rounded-lg bg-black ${
          isPortrait ? 'max-w-[260px] aspect-[9/16]' : isSquare ? 'max-w-[340px] aspect-square' : 'aspect-video'
        }`}
      >
        <hyperframes-player
          ref={playerRef as any}
          title={title || 'Clavion HyperFrames Composition'}
          controls=""
          loop=""
          fit="contain"
          width={isPortrait ? '720' : isSquare ? '1080' : '1280'}
          height={isPortrait ? '1280' : isSquare ? '1080' : '720'}
          style={{ width: '100%', height: '100%', display: 'block' }}
        />
      </div>
    </div>
  );
}
