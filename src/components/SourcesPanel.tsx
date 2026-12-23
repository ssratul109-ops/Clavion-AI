import { ChevronRight, ExternalLink, Globe, MapPin, X } from 'lucide-react';
import { useState } from 'react';
import type { CitationItem, PlaceCitationItem } from '../types/clavion';
import { enrichCitationsFromCache, getCitationHost, getFaviconUrl } from '../lib/citationCache';

export function SourceFavicon({
  url,
  source,
  size = 16,
  className = '',
}: {
  url: string;
  source?: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span
        style={{ width: size, height: size }}
        className={`inline-flex items-center justify-center rounded-full bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink-subtle)] shrink-0 ${className}`}
      >
        <Globe className="w-[70%] h-[70%]" />
      </span>
    );
  }
  return (
    <img
      src={getFaviconUrl(url, source)}
      alt=""
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={`rounded-full object-cover bg-white shrink-0 ${className}`}
    />
  );
}

export function FaviconStack({
  citations,
  max = 3,
}: {
  citations: CitationItem[];
  max?: number;
}) {
  const uniqueByHost: CitationItem[] = [];
  const seenHosts = new Set<string>();
  for (const c of citations) {
    const host = getCitationHost(c.url, c.source);
    if (seenHosts.has(host)) continue;
    seenHosts.add(host);
    uniqueByHost.push(c);
    if (uniqueByHost.length >= max) break;
  }

  return (
    <span className="inline-flex items-center -space-x-1.5 shrink-0">
      {uniqueByHost.map((c, idx) => (
        <span
          key={`${c.url}_${idx}`}
          className="inline-flex rounded-full ring-2 ring-[var(--clavion-surface)] overflow-hidden"
        >
          <SourceFavicon url={c.url} source={c.source} size={16} />
        </span>
      ))}
    </span>
  );
}

interface SourcesPanelProps {
  open: boolean;
  citations: CitationItem[];
  places?: PlaceCitationItem[];
  queryLabel?: string;
  isStreaming?: boolean;
  onExpand: () => void;
  onCollapse: () => void;
}

export function SourcesPanel({
  open,
  citations,
  places = [],
  queryLabel,
  isStreaming = false,
  onExpand,
  onCollapse,
}: SourcesPanelProps) {
  const enriched = enrichCitationsFromCache(citations);
  const totalCount = enriched.length + places.length;

  if (totalCount === 0 && !isStreaming) {
    return null;
  }

  // Desktop collapsed Perplexity-style Sources trigger docked cleanly on the right
  if (!open) {
    return (
      <div className="hidden lg:flex shrink-0 items-start pt-3 pr-5">
        <button
          type="button"
          onClick={onExpand}
          aria-label={`Open Sources panel (${totalCount} sources)`}
          className="group w-[224px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface-elevated)] transition-colors shadow-[inset_0_1px_0_0_var(--clavion-specular)] cursor-pointer"
        >
          <span className="text-[13px] font-medium text-[var(--clavion-ink)] whitespace-nowrap">
            Sources
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            {enriched.length > 0 && <FaviconStack citations={enriched} max={3} />}
            <span className="text-[12px] font-medium text-[var(--clavion-ink-muted)] tabular-nums">
              {totalCount}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] group-hover:text-[var(--clavion-ink)] group-hover:translate-x-0.5 transition-all" />
          </span>
        </button>
      </div>
    );
  }

  const panelBody = (
    <div className="flex flex-col h-full min-h-0">
      <div className="h-[52px] shrink-0 px-4 flex items-center justify-between gap-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-bg)]">
        <div className="flex items-center gap-2 min-w-0">
          <Globe className="w-4 h-4 text-[var(--clavion-accent-ink)] shrink-0" />
          <span className="text-[13.5px] font-semibold text-[var(--clavion-ink)] whitespace-nowrap">
            Sources
          </span>
          <span className="text-[12px] text-[var(--clavion-ink-subtle)] tabular-nums">
            {totalCount}
          </span>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Close Sources panel"
          className="p-1.5 rounded-lg text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-subtle)] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {queryLabel && (
        <div className="px-4 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-rail)]/55 text-[11.5px] text-[var(--clavion-ink-muted)] truncate">
          {queryLabel}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5">
        {isStreaming && totalCount === 0 ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((n) => (
              <div
                key={n}
                className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3 space-y-2 animate-pulse"
              >
                <div className="h-3 w-28 rounded bg-[var(--clavion-surface-subtle)]" />
                <div className="h-3.5 w-full rounded bg-[var(--clavion-surface-subtle)]" />
                <div className="h-3 w-4/5 rounded bg-[var(--clavion-surface-subtle)]" />
              </div>
            ))}
          </div>
        ) : (
          <>
            {enriched.map((cit, idx) => {
              const host = getCitationHost(cit.url, cit.source);
              return (
                <a
                  key={`${cit.url}_${idx}`}
                  href={cit.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group/src block rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] hover:bg-[var(--clavion-surface-elevated)] p-3 transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <SourceFavicon url={cit.url} source={cit.source} size={16} />
                      <span className="text-[11.5px] font-medium text-[var(--clavion-ink-muted)] truncate">
                        {host}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10.5px] font-mono-code tabular-nums text-[var(--clavion-ink-subtle)]">
                        {idx + 1}
                      </span>
                      <ExternalLink className="w-3 h-3 text-[var(--clavion-ink-subtle)] opacity-0 group-hover/src:opacity-100 transition-opacity" />
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[13px] font-semibold text-[var(--clavion-ink)] leading-snug line-clamp-2 group-hover/src:text-[var(--clavion-accent-ink)] transition-colors">
                        {cit.title}
                      </div>
                      {cit.snippet && (
                        <p className="text-[12px] text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-3">
                          {cit.snippet}
                        </p>
                      )}
                    </div>
                    {cit.imageUrl && (
                      <img
                        src={cit.imageUrl}
                        alt={cit.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                        className="w-12 h-12 rounded-lg object-cover border border-[var(--clavion-border)] shrink-0 bg-[var(--clavion-surface-subtle)]"
                      />
                    )}
                  </div>
                </a>
              );
            })}

            {places.length > 0 && (
              <div className="pt-2 space-y-2">
                <div className="flex items-center gap-1.5 px-1 text-[11.5px] font-medium text-[var(--clavion-ink-muted)]">
                  <MapPin className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                  <span>Maps &amp; Places ({places.length})</span>
                </div>
                {places.map((place, idx) => (
                  <a
                    key={`pl_${place.url}_${idx}`}
                    href={place.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group/src block rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] hover:border-[var(--clavion-border-strong)] p-3 transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[var(--clavion-ink)] truncate">
                        {place.title}
                      </span>
                      <ExternalLink className="w-3 h-3 text-[var(--clavion-ink-subtle)] shrink-0" />
                    </div>
                    {place.snippets[0] && (
                      <p className="text-[12px] text-[var(--clavion-ink-muted)] leading-relaxed line-clamp-2">
                        “{place.snippets[0]}”
                      </p>
                    )}
                  </a>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile / Tablet overlay drawer */}
      <div
        className="lg:hidden fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
        onClick={onCollapse}
      >
        <aside
          aria-label="Research Sources"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[360px] h-full bg-[var(--clavion-bg)] border-l border-[var(--clavion-border)] shadow-2xl flex flex-col"
        >
          {panelBody}
        </aside>
      </div>

      {/* Desktop right-side docked Perplexity Sources sidebar */}
      <aside
        aria-label="Research Sources"
        className="hidden lg:flex w-[320px] xl:w-[356px] shrink-0 flex-col border-l border-[var(--clavion-border)] bg-[var(--clavion-bg)] min-h-0"
      >
        {panelBody}
      </aside>
    </>
  );
}
