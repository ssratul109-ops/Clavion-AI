import { BarChart3, Play, Terminal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

export function parseCsvRows(raw: string): string[][] {
  const lines = raw
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 60);
  return lines.map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });
}

export function buildHtmlPreviewDoc(code: string, isSvg: boolean, previewId?: string): string {
  const safeId = JSON.stringify(previewId || 'preview').replace(/</g, '\\u003c');
  const origin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const errorBridge = `<script>(function(){var pid=${safeId};function sendErr(msg){try{parent.postMessage({source:'clavion-preview-error',previewId:pid,message:String(msg||'Runtime error')},'*');}catch(_){}}window.addEventListener('error',function(e){sendErr((e.message||'Script error')+(e.lineno?' (line '+e.lineno+')':''));});window.addEventListener('unhandledrejection',function(e){var r=e.reason;sendErr(r&&r.message?r.message:String(r||'Unhandled promise rejection'));});var selEl=null;function clearSel(){if(selEl){try{selEl.style.outline='';selEl.style.outlineOffset='';}catch(_){}selEl=null;}}function cssPath(el){var parts=[];var cur=el;while(cur&&cur.nodeType===1&&parts.length<5){var tag=cur.tagName.toLowerCase();if(cur.id){parts.unshift(tag+'#'+cur.id);break;}var cls=(cur.getAttribute('class')||'').trim().split(/\\s+/).filter(Boolean).slice(0,2).join('.');parts.unshift(cls?tag+'.'+cls:tag);cur=cur.parentElement;}return parts.join(' > ');}function selectTarget(el){if(!el||el.tagName==='HTML'||el.tagName==='BODY'){clearSel();try{parent.postMessage({source:'clavion-preview-select',previewId:pid,cleared:true},'*');}catch(_){}return;}clearSel();selEl=el;try{el.style.outline='2px dashed #6366f1';el.style.outlineOffset='3px';}catch(_){}var clone=el.cloneNode(true);try{clone.style.outline='';clone.style.outlineOffset='';}catch(_){}var outer=(clone.outerHTML||'').slice(0,1400);var txt=(el.innerText||el.textContent||'').replace(/\\s+/g,' ').trim().slice(0,160);try{parent.postMessage({source:'clavion-preview-select',previewId:pid,selector:cssPath(el),outerHtml:outer,textSnippet:txt},'*');}catch(_){}}document.addEventListener('contextmenu',function(e){e.preventDefault();selectTarget(e.target);});document.addEventListener('click',function(e){if(e.altKey){e.preventDefault();e.stopPropagation();selectTarget(e.target);}});window.addEventListener('keydown',function(e){if(e.key==='Escape'&&selEl){clearSel();try{parent.postMessage({source:'clavion-preview-select',previewId:pid,cleared:true},'*');}catch(_){}}});window.addEventListener('message',function(e){if(e.data&&e.data.source==='clavion-clear-selection'){clearSel();}});})();</script>`;

  if (isSvg) {
    return `<!doctype html><html><head><meta charset="utf-8">${errorBridge}<style>*,*::before,*::after{box-sizing:border-box;}html,body{margin:0;padding:12px;width:100%;height:100%;background:#f8fafc;color:#0f172a;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;overflow:hidden;}svg{max-width:100%;max-height:100%;width:auto;height:auto;display:block;border-radius:10px;}</style></head><body>${code}</body></html>`;
  }

  let processed = code;
  const importMap = origin
    ? `<script type="importmap">${JSON.stringify({
        imports: {
          three: `${origin}/vendor/three/build/three.module.js`,
          'three/addons/': `${origin}/vendor/three/examples/jsm/`,
        },
      }).replace(/</g, '\\u003c')}</script>`
    : '';
  const needsChartAuto =
    origin &&
    /\bnew\s+Chart\s*\(/.test(processed) &&
    !/chart\.umd|chart\.js/i.test(processed);
  const chartTag = needsChartAuto
    ? `<script src="${origin}/vendor/chartjs/chart.umd.min.js"></script>`
    : '';

  if (origin) {
    processed = processed
      .replace(
        /https?:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/chart\.js[^"'\s>]*/gi,
        `${origin}/vendor/chartjs/chart.umd.min.js`,
      )
      .replace(
        /https?:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/three@[^/"'\s>]+\/build\/three\.module(?:\.min)?\.js/gi,
        `${origin}/vendor/three/build/three.module.js`,
      )
      .replace(
        /https?:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/three@[^/"'\s>]+\/examples\/jsm\//gi,
        `${origin}/vendor/three/examples/jsm/`,
      );
  }

  const headInject = `${errorBridge}${importMap}${chartTag}`;
  const hasHtmlShell = /<html[\s>]/i.test(processed) || /<!doctype/i.test(processed);
  if (hasHtmlShell) {
    if (/<head[^>]*>/i.test(processed)) {
      return processed.replace(/<head([^>]*)>/i, (_match, attrs: string) => `<head${attrs}>${headInject}`);
    }
    if (/<body[^>]*>/i.test(processed)) {
      return processed.replace(/<body([^>]*)>/i, (_match, attrs: string) => `<body${attrs}>${headInject}`);
    }
    return `${headInject}${processed}`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${headInject}<style>body{margin:0;padding:16px;font-family:system-ui,-apple-system,sans-serif;background:#ffffff;color:#0f172a;line-height:1.5;}</style></head><body>${processed}</body></html>`;
}

export function buildJsRunnerDoc(code: string, runId: string): string {
  const safeRunId = JSON.stringify(runId).replace(/</g, '\\u003c');
  const safeCode = JSON.stringify(code).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8"></head><body><script>
(function(){
  const runId = ${safeRunId};
  const logs = [];
  const fmt = (v) => {
    if (typeof v === 'string') return v;
    try { return JSON.stringify(v, null, 2); } catch { return String(v); }
  };
  console.log = (...a) => logs.push({ level: 'log', text: a.map(fmt).join(' ') });
  console.warn = (...a) => logs.push({ level: 'warn', text: a.map(fmt).join(' ') });
  console.error = (...a) => logs.push({ level: 'error', text: a.map(fmt).join(' ') });
  const t0 = performance.now();
  try {
    const fn = new Function(${safeCode});
    const ret = fn();
    Promise.resolve(ret).then((resolved) => {
      parent.postMessage({ source: 'clavion-sandbox', runId, ok: true, logs, result: resolved === undefined ? null : fmt(resolved), durationMs: Math.round(performance.now() - t0) }, '*');
    }).catch((err) => {
      parent.postMessage({ source: 'clavion-sandbox', runId, ok: false, logs, error: err && err.message ? err.message : String(err), durationMs: Math.round(performance.now() - t0) }, '*');
    });
  } catch (err) {
    parent.postMessage({ source: 'clavion-sandbox', runId, ok: false, logs, error: err && err.message ? err.message : String(err), durationMs: Math.round(performance.now() - t0) }, '*');
  }
})();
</script></body></html>`;
}

export function isSandboxSupported(language: string, code: string): 'html' | 'svg' | 'js' | 'csv' | null {
  const lang = language.trim().toLowerCase();
  if (lang === 'html' || lang === 'htm') return 'html';
  if (lang === 'svg') return 'svg';
  if (lang === 'js' || lang === 'javascript') return 'js';
  if (lang === 'csv' && code.includes(',') && code.includes('\n')) return 'csv';
  return null;
}

export function SandboxTriggerButton({
  kind,
  active,
  onToggle,
}: {
  kind: 'html' | 'svg' | 'js' | 'csv';
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
        active
          ? 'text-[var(--clavion-accent-ink)]'
          : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
      }`}
      aria-label={kind === 'csv' ? 'Visualize dataset' : kind === 'js' ? 'Run JavaScript' : 'Preview output'}
    >
      {kind === 'csv' ? (
        <BarChart3 className="w-3.5 h-3.5" />
      ) : kind === 'js' ? (
        <Terminal className="w-3.5 h-3.5" />
      ) : (
        <Play className="w-3.5 h-3.5" />
      )}
      <span>
        {active ? (
          <>
            <span className="sm:hidden">Hide</span>
            <span className="hidden sm:inline">{kind === 'svg' ? 'Hide Preview' : 'Hide Sandbox'}</span>
          </>
        ) : kind === 'csv' ? (
          'Visualize'
        ) : kind === 'js' ? (
          'Run'
        ) : (
          'Preview'
        )}
      </span>
    </button>
  );
}

export function CodeSandboxPanel({
  kind,
  code,
  onClose,
}: {
  kind: 'html' | 'svg' | 'js' | 'csv';
  code: string;
  onClose: () => void;
}) {
  const [runNonce, setRunNonce] = useState(1);
  const jsIframeRef = useRef<HTMLIFrameElement | null>(null);
  const [jsOutput, setJsOutput] = useState<{
    running: boolean;
    ok?: boolean;
    logs: Array<{ level: string; text: string }>;
    result?: string | null;
    error?: string;
    durationMs?: number;
  }>({ running: kind === 'js', logs: [] });

  const runId = useMemo(() => `sbx_${runNonce}_${code.length}`, [runNonce, code.length]);

  useEffect(() => {
    if (kind !== 'js') return;
    setJsOutput({ running: true, logs: [] });

    const onMessage = (ev: MessageEvent) => {
      if (jsIframeRef.current?.contentWindow && ev.source !== jsIframeRef.current.contentWindow) {
        return;
      }
      const data = ev.data as {
        source?: string;
        runId?: string;
        ok?: boolean;
        logs?: Array<{ level: string; text: string }>;
        result?: string | null;
        error?: string;
        durationMs?: number;
      } | null;
      if (!data || data.source !== 'clavion-sandbox' || data.runId !== runId) return;
      setJsOutput({
        running: false,
        ok: Boolean(data.ok),
        logs: Array.isArray(data.logs) ? data.logs : [],
        result: data.result ?? null,
        error: data.error,
        durationMs: data.durationMs,
      });
    };

    window.addEventListener('message', onMessage);
    const timeout = window.setTimeout(() => {
      setJsOutput((prev) =>
        prev.running
          ? {
              running: false,
              ok: false,
              logs: prev.logs,
              error: 'Execution timed out after 4000ms.',
            }
          : prev,
      );
    }, 4000);

    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timeout);
    };
  }, [kind, runId]);

  const csvParsed = useMemo(() => {
    if (kind !== 'csv') return null;
    const rows = parseCsvRows(code);
    if (rows.length < 2) return null;
    const headers = rows[0];
    const body = rows.slice(1);
    const numericCols = headers
      .map((h, idx) => {
        const vals = body.map((r) => Number(String(r[idx] || '').replace(/[$,%]/g, '')));
        const validCount = vals.filter((v) => Number.isFinite(v)).length;
        return validCount >= Math.ceil(body.length * 0.7) ? { idx, name: h, vals } : null;
      })
      .filter((c): c is { idx: number; name: string; vals: number[] } => Boolean(c));
    return { headers, body, numericCols };
  }, [kind, code]);

  return (
    <div className="border-t border-[var(--clavion-border)] bg-[var(--clavion-bg)]">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs">
        <span className="font-medium text-[var(--clavion-ink)]">
          {kind === 'csv'
            ? 'Interactive Data Table & Chart'
            : kind === 'js'
              ? 'Isolated JavaScript Sandbox'
              : 'Sandboxed Live Preview'}
        </span>
        <div className="flex items-center gap-2">
          {kind === 'js' && (
            <button
              type="button"
              onClick={() => setRunNonce((n) => n + 1)}
              className="px-2 py-0.5 rounded-md border border-[var(--clavion-border)] hover:border-[var(--clavion-accent)] text-[11px] text-[var(--clavion-ink)] cursor-pointer"
            >
              Re-run
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-ink)] cursor-pointer"
            aria-label="Close sandbox"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {(kind === 'html' || kind === 'svg') && (
        <iframe
          title="Clavion Sandboxed UI Preview"
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={buildHtmlPreviewDoc(code, kind === 'svg')}
          className={`w-full border-0 ${kind === 'svg' ? 'h-[280px] sm:h-[340px] bg-[#f8fafc]' : 'h-[320px] bg-white'}`}
        />
      )}

      {kind === 'js' && (
        <div className="p-3.5 space-y-2 text-xs font-mono-code">
          <iframe
            ref={jsIframeRef}
            key={runId}
            title="Clavion Isolated JS Worker"
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            srcDoc={buildJsRunnerDoc(code, runId)}
            className="hidden"
          />
          {jsOutput.running ? (
            <div className="text-[var(--clavion-ink-muted)]">Running in isolated sandbox…</div>
          ) : (
            <>
              <div className="flex items-center justify-between text-[11px] text-[var(--clavion-ink-subtle)]">
                <span className={jsOutput.ok ? 'text-[var(--clavion-success)]' : 'text-[var(--clavion-error-accent)]'}>
                  {jsOutput.ok ? 'Completed cleanly' : 'Execution failed'}
                </span>
                {typeof jsOutput.durationMs === 'number' && (
                  <span className="tabular-nums">{jsOutput.durationMs} ms</span>
                )}
              </div>

              {jsOutput.logs.length > 0 && (
                <div className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-2.5 space-y-1 max-h-44 overflow-y-auto">
                  {jsOutput.logs.map((entry, idx) => (
                    <div
                      key={idx}
                      className={
                        entry.level === 'error'
                          ? 'text-[var(--clavion-error-accent)]'
                          : entry.level === 'warn'
                            ? 'text-[var(--clavion-warning-ink)]'
                            : 'text-[var(--clavion-ink)]'
                      }
                    >
                      {entry.text}
                    </div>
                  ))}
                </div>
              )}

              {jsOutput.result !== null && jsOutput.result !== undefined && (
                <div className="rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-2.5 text-[var(--clavion-ink)]">
                  Return: {jsOutput.result}
                </div>
              )}

              {jsOutput.error && (
                <div className="rounded-lg border border-[var(--clavion-error-border)] bg-[var(--clavion-error-bg)] p-2.5 text-[var(--clavion-error-ink)]">
                  Error: {jsOutput.error}
                </div>
              )}

              {jsOutput.ok && jsOutput.logs.length === 0 && !jsOutput.result && (
                <div className="text-[var(--clavion-ink-subtle)]">No console output returned.</div>
              )}
            </>
          )}
        </div>
      )}

      {kind === 'csv' && csvParsed && (
        <div className="p-3.5 space-y-4">
          {csvParsed.numericCols.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[var(--clavion-ink-muted)]">
                Chart: {csvParsed.numericCols[0].name}
              </div>
              {(() => {
                const col = csvParsed.numericCols[0];
                const slice = col.vals.slice(0, 14).map((v) => (Number.isFinite(v) ? v : 0));
                const maxVal = Math.max(...slice.map((v) => Math.abs(v)), 1);
                return (
                  <div className="space-y-1.5">
                    {slice.map((val, idx) => {
                      const label = csvParsed.body[idx]?.[0] || `Row ${idx + 1}`;
                      const pct = Math.max(2, Math.round((Math.abs(val) / maxVal) * 100));
                      return (
                        <div key={idx} className="flex items-center gap-2 text-[11px]">
                          <span className="w-24 truncate text-[var(--clavion-ink-muted)]">{label}</span>
                          <div className="flex-1 h-2.5 rounded-full bg-[var(--clavion-surface)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--clavion-accent)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-16 text-right font-mono-code tabular-nums text-[var(--clavion-ink)]">
                            {val.toLocaleString()}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-[var(--clavion-border)]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[var(--clavion-surface)] border-b border-[var(--clavion-border)]">
                <tr>
                  {csvParsed.headers.map((h, i) => (
                    <th key={i} className="px-3 py-2 font-semibold text-[var(--clavion-ink)]">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {csvParsed.body.slice(0, 25).map((row, rIdx) => (
                  <tr key={rIdx} className="border-t border-[var(--clavion-border)]">
                    {csvParsed.headers.map((_, cIdx) => (
                      <td key={cIdx} className="px-3 py-1.5 text-[var(--clavion-ink-muted)] tabular-nums">
                        {row[cIdx] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
