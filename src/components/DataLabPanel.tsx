import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chart, registerables } from 'chart.js';
import {
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  Download,
  FileSpreadsheet,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { authFetch } from '../lib/adminApi';

Chart.register(...registerables);

type CellValue = string | number | boolean | null;
type RowRecord = Record<string, CellValue>;

interface ColumnProfile {
  name: string;
  kind: 'number' | 'date' | 'text';
  total: number;
  nullCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  anomalyCount: number;
}

interface AnomalyItem {
  column: string;
  rowIndex: number;
  value: number;
  lowerBound: number;
  upperBound: number;
}

interface AiInsights {
  executiveSummary: string;
  keyFindings: string[];
  anomaliesExplained: string[];
  recommendedActions: string[];
  suggestedChart: string;
  modelUsed?: string;
}

const SAMPLE_CSV = `Month,Region,Product,Revenue,Units,MarginPct
2026-01,Dhaka,Clavion Pro,48200,320,64
2026-01,Chattogram,Clavion Pro,21500,145,61
2026-01,Sylhet,Clavion Team,16400,60,68
2026-02,Dhaka,Clavion Pro,52900,350,65
2026-02,Chattogram,Clavion Team,24800,88,69
2026-02,Sylhet,Clavion Pro,18900,126,62
2026-03,Dhaka,Clavion Enterprise,118400,140,73
2026-03,Chattogram,Clavion Pro,26400,175,63
2026-03,Sylhet,Clavion Team,21200,76,67
2026-04,Dhaka,Clavion Pro,59800,398,66
2026-04,Chattogram,Clavion Pro,29100,192,64
2026-04,Sylhet,Clavion Enterprise,41000,52,71`;

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function coerceValue(raw: string): CellValue {
  if (raw === '' || raw.toLowerCase() === 'null' || raw.toLowerCase() === 'n/a') return null;
  const cleanedNum = raw.replace(/[$,\s]/g, '');
  if (/^-?\d+(\.\d+)?$/.test(cleanedNum)) {
    const n = Number(cleanedNum);
    if (Number.isFinite(n)) return n;
  }
  if (raw.toLowerCase() === 'true') return true;
  if (raw.toLowerCase() === 'false') return false;
  return raw;
}

function parseDatasetText(text: string): { headers: string[]; rows: RowRecord[] } {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Dataset input is empty.');

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const arr: Record<string, unknown>[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.data)
        ? parsed.data
        : [parsed];
    if (arr.length === 0) throw new Error('JSON array contains no rows.');
    const headers = Array.from(
      new Set(arr.flatMap((item) => (item && typeof item === 'object' ? Object.keys(item) : []))),
    ).slice(0, 40);
    const rows: RowRecord[] = arr.slice(0, 5000).map((item) => {
      const row: RowRecord = {};
      for (const h of headers) {
        const v = (item as Record<string, unknown>)[h];
        if (v === null || v === undefined) row[h] = null;
        else if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') row[h] = v;
        else row[h] = JSON.stringify(v);
      }
      return row;
    });
    return { headers, rows };
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) throw new Error('Provide at least a header row and one data row.');
  const first = lines[0];
  const delimiter =
    first.split('\t').length > first.split(',').length
      ? '\t'
      : first.split(';').length > first.split(',').length
        ? ';'
        : ',';
  const headers = parseDelimitedLine(first, delimiter).map((h, i) => h || `Column_${i + 1}`);
  const rows: RowRecord[] = lines.slice(1, 5001).map((line) => {
    const cols = parseDelimitedLine(line, delimiter);
    const row: RowRecord = {};
    headers.forEach((h, idx) => {
      row[h] = coerceValue(cols[idx] ?? '');
    });
    return row;
  });
  return { headers, rows };
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base] ?? 0;
}

export interface DataLabPanelProps {
  onOpenArtifact: (title: string, language: string, content: string) => void;
}

export function DataLabPanel({ onOpenArtifact }: DataLabPanelProps) {
  const [datasetName, setDatasetName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<RowRecord[]>([]);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [chartType, setChartType] = useState<'bar' | 'line' | 'doughnut'>('bar');
  const [xCol, setXCol] = useState('');
  const [yCol, setYCol] = useState('');
  const [aggMode, setAggMode] = useState<'sum' | 'avg'>('sum');

  const [tableView, setTableView] = useState<'table' | 'profile'>('table');
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);

  const [insights, setInsights] = useState<AiInsights | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [isDarkTheme, setIsDarkTheme] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartInstanceRef = useRef<Chart | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDarkTheme(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const loadParsed = useCallback((name: string, text: string) => {
    try {
      const parsed = parseDatasetText(text);
      setDatasetName(name);
      setHeaders(parsed.headers);
      setRows(parsed.rows);
      setError(null);
      setInsights(null);
      setPage(0);
      setSearch('');
      setSortCol('');
      setPasteMode(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse dataset.');
    }
  }, []);

  const handleFile = useCallback(
    async (file: File) => {
      const text = await file.text();
      loadParsed(file.name, text);
    },
    [loadParsed],
  );

  const { profiles, anomalies, numericCols, totalNulls } = useMemo(() => {
    const profs: ColumnProfile[] = [];
    const anomList: AnomalyItem[] = [];
    const numCols: string[] = [];
    let nulls = 0;

    for (const h of headers) {
      const vals = rows.map((r) => r[h]);
      const nonNull = vals.filter((v) => v !== null && v !== '');
      const nullCount = vals.length - nonNull.length;
      nulls += nullCount;
      const uniqueCount = new Set(nonNull.map((v) => String(v))).size;

      const numericVals = nonNull.filter((v): v is number => typeof v === 'number');
      const isNumber = nonNull.length > 0 && numericVals.length / nonNull.length >= 0.7;
      const dateMatches = nonNull.filter(
        (v) => typeof v === 'string' && /^\d{4}-\d{2}(-\d{2})?/.test(v),
      ).length;
      const kind: ColumnProfile['kind'] = isNumber
        ? 'number'
        : nonNull.length > 0 && dateMatches / nonNull.length >= 0.7
          ? 'date'
          : 'text';

      if (kind === 'number' && numericVals.length > 0) {
        numCols.push(h);
        const sorted = [...numericVals].sort((a, b) => a - b);
        const sum = numericVals.reduce((a, b) => a + b, 0);
        const mean = sum / numericVals.length;
        const median = quantile(sorted, 0.5);
        const q1 = quantile(sorted, 0.25);
        const q3 = quantile(sorted, 0.75);
        const iqr = q3 - q1;
        const lower = q1 - 1.5 * iqr;
        const upper = q3 + 1.5 * iqr;
        let anomalyCount = 0;
        if (iqr > 0 && sorted.length >= 6) {
          rows.forEach((r, idx) => {
            const v = r[h];
            if (typeof v === 'number' && (v < lower || v > upper)) {
              anomalyCount++;
              if (anomList.length < 25) {
                anomList.push({
                  column: h,
                  rowIndex: idx + 1,
                  value: v,
                  lowerBound: Number(lower.toFixed(2)),
                  upperBound: Number(upper.toFixed(2)),
                });
              }
            }
          });
        }
        profs.push({
          name: h,
          kind,
          total: vals.length,
          nullCount,
          uniqueCount,
          min: sorted[0],
          max: sorted[sorted.length - 1],
          mean: Number(mean.toFixed(2)),
          median: Number(median.toFixed(2)),
          anomalyCount,
        });
      } else {
        profs.push({
          name: h,
          kind,
          total: vals.length,
          nullCount,
          uniqueCount,
          anomalyCount: 0,
        });
      }
    }

    return { profiles: profs, anomalies: anomList, numericCols: numCols, totalNulls: nulls };
  }, [headers, rows]);

  useEffect(() => {
    if (headers.length === 0) return;
    if (!xCol || !headers.includes(xCol)) {
      const cat = profiles.find((p) => p.kind !== 'number')?.name || headers[0];
      setXCol(cat);
    }
    if (!yCol || !numericCols.includes(yCol)) {
      setYCol(numericCols[0] || '');
    }
  }, [headers, profiles, numericCols, xCol, yCol]);

  const chartSeries = useMemo(() => {
    if (!xCol || !yCol || rows.length === 0) return { labels: [] as string[], values: [] as number[] };
    const buckets = new Map<string, { sum: number; count: number }>();
    for (const r of rows) {
      const key = r[xCol] === null ? '(blank)' : String(r[xCol]);
      const yVal = r[yCol];
      if (typeof yVal !== 'number') continue;
      const cur = buckets.get(key) || { sum: 0, count: 0 };
      cur.sum += yVal;
      cur.count += 1;
      buckets.set(key, cur);
    }
    const entries = Array.from(buckets.entries()).slice(0, 18);
    return {
      labels: entries.map(([k]) => k),
      values: entries.map(([, v]) =>
        Number((aggMode === 'avg' ? v.sum / Math.max(1, v.count) : v.sum).toFixed(2)),
      ),
    };
  }, [rows, xCol, yCol, aggMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || chartSeries.labels.length === 0) {
      chartInstanceRef.current?.destroy();
      chartInstanceRef.current = null;
      return;
    }

    chartInstanceRef.current?.destroy();
    const palette = [
      '#2563eb',
      '#10b981',
      '#f59e0b',
      '#8b5cf6',
      '#ec4899',
      '#06b6d4',
      '#f97316',
      '#6366f1',
      '#14b8a6',
      '#ef4444',
    ];
    const tickColor = isDarkTheme ? '#a1a1aa' : '#52525b';
    const gridColor = isDarkTheme ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';

    chartInstanceRef.current = new Chart(canvas, {
      type: chartType,
      data: {
        labels: chartSeries.labels,
        datasets: [
          {
            label: `${aggMode === 'avg' ? 'Avg' : 'Total'} ${yCol}`,
            data: chartSeries.values,
            backgroundColor:
              chartType === 'doughnut'
                ? chartSeries.labels.map((_, i) => palette[i % palette.length])
                : chartType === 'line'
                  ? 'rgba(37, 99, 235, 0.16)'
                  : palette[0],
            borderColor: chartType === 'doughnut' ? (isDarkTheme ? '#2b2b2e' : '#ffffff') : palette[0],
            borderWidth: chartType === 'line' ? 2.5 : 1.5,
            borderRadius: chartType === 'bar' ? 6 : 0,
            fill: chartType === 'line',
            tension: 0.32,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: chartType === 'doughnut',
            position: 'right',
            labels: { color: tickColor },
          },
        },
        scales:
          chartType === 'doughnut'
            ? undefined
            : {
                x: {
                  grid: { display: false },
                  ticks: { color: tickColor, maxRotation: 30, autoSkip: true },
                },
                y: {
                  beginAtZero: true,
                  grid: { color: gridColor },
                  ticks: { color: tickColor },
                },
              },
      },
    });

    return () => {
      chartInstanceRef.current?.destroy();
      chartInstanceRef.current = null;
    };
  }, [chartSeries, chartType, yCol, aggMode, isDarkTheme]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? rows.filter((r) => headers.some((h) => String(r[h] ?? '').toLowerCase().includes(q)))
      : [...rows];
    if (sortCol) {
      list.sort((a, b) => {
        const av = a[sortCol];
        const bv = b[sortCol];
        if (typeof av === 'number' && typeof bv === 'number') {
          return sortDir === 'asc' ? av - bv : bv - av;
        }
        return sortDir === 'asc'
          ? String(av ?? '').localeCompare(String(bv ?? ''))
          : String(bv ?? '').localeCompare(String(av ?? ''));
      });
    }
    return list;
  }, [rows, headers, search, sortCol, sortDir]);

  const pageSize = 12;
  const pageRows = filteredRows.slice(page * pageSize, (page + 1) * pageSize);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));

  const runAiInsights = useCallback(async () => {
    if (profiles.length === 0) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await authFetch('/api/studio/data-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          datasetName: datasetName || 'Dataset',
          rowCount: rows.length,
          columns: profiles,
          sampleRows: rows.slice(0, 20),
          anomalies,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI analysis failed.');
      setInsights(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }, [profiles, datasetName, rows, anomalies]);

  const handleExportCsv = () => {
    if (headers.length === 0) return;
    const esc = (v: CellValue) => {
      const s = v === null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [
      headers.map(esc).join(','),
      ...filteredRows.map((r) => headers.map((h) => esc(r[h])).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cleaned-${(datasetName || 'data').replace(/\.[^.]+$/, '')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenReportInCanvas = () => {
    const lines = [
      `# Data Report: ${datasetName || 'Uploaded Dataset'}`,
      ``,
      `- **Rows:** ${rows.length}`,
      `- **Columns:** ${headers.length}`,
      `- **Missing Values:** ${totalNulls}`,
      `- **IQR Anomalies:** ${anomalies.length}`,
      ``,
      `## Column Summary`,
      `| Column | Type | Unique | Missing | Min | Max | Mean |`,
      `| --- | --- | --- | --- | --- | --- | --- |`,
      ...profiles.map(
        (p) =>
          `| ${p.name} | ${p.kind} | ${p.uniqueCount} | ${p.nullCount} | ${p.min ?? '—'} | ${p.max ?? '—'} | ${p.mean ?? '—'} |`,
      ),
    ];
    if (insights) {
      lines.push(
        ``,
        `## Executive Summary`,
        insights.executiveSummary,
        ``,
        `## Key Findings`,
        ...insights.keyFindings.map((k) => `- ${k}`),
        ``,
        `## Recommended Actions`,
        ...insights.recommendedActions.map((k) => `- ${k}`),
      );
    }
    onOpenArtifact(`${datasetName || 'data'}-report.md`, 'markdown', lines.join('\n'));
  };

  const toggleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-4">
      {rows.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFile(f);
          }}
          className={`rounded-xl border border-dashed p-8 text-center transition space-y-3 ${
            dragActive
              ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)]'
              : 'border-[var(--clavion-border-strong)] bg-[var(--clavion-surface-subtle)]'
          }`}
        >
          <FileSpreadsheet className="w-8 h-8 mx-auto text-[var(--clavion-ink-subtle)]" />
          <div>
            <p className="text-sm font-medium text-[var(--clavion-ink)]">
              Live Data &amp; CSV Dashboard Lab
            </p>
            <p className="text-xs text-[var(--clavion-ink-subtle)] mt-1 max-w-md mx-auto">
              Upload or paste CSV, TSV, or JSON data to get instant profiling, KPI cards, anomaly detection, interactive Chart.js graphs, and AI analyst insights.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.json,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
          />

          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload CSV / JSON
            </button>
            <button
              type="button"
              onClick={() => setPasteMode((v) => !v)}
              className="px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer transition-colors"
            >
              Paste Raw Data
            </button>
            <button
              type="button"
              onClick={() => loadParsed('sample-sales-2026.csv', SAMPLE_CSV)}
              className="px-3.5 py-2 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer transition-colors"
            >
              Load Sample Dataset
            </button>
          </div>

          {pasteMode && (
            <div className="text-left max-w-xl mx-auto pt-2 space-y-2">
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={6}
                placeholder="Paste CSV, TSV, or JSON array here…"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] outline-none focus:border-[var(--clavion-accent)]"
              />
              <button
                type="button"
                onClick={() => loadParsed('pasted-dataset.csv', pasteText)}
                disabled={!pasteText.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium disabled:opacity-50 cursor-pointer"
              >
                Analyze Pasted Data
              </button>
            </div>
          )}

          {error && <p className="text-xs text-[var(--clavion-error-ink)]">{error}</p>}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[var(--clavion-ink)]">{datasetName}</p>
              <p className="text-[11px] text-[var(--clavion-ink-subtle)]">
                {rows.length.toLocaleString()} rows · {headers.length} columns
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void runAiInsights()}
                disabled={analyzing}
                className="px-3 py-1.5 rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
              >
                {analyzing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {analyzing ? 'Analyzing…' : 'Analyze with AI'}
              </button>
              <button
                type="button"
                onClick={handleOpenReportInCanvas}
                className="px-2.5 py-1.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] cursor-pointer transition-colors"
              >
                Open Report
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-2.5 py-1.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-xs text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)] inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setRows([]);
                  setHeaders([]);
                  setInsights(null);
                  setDatasetName('');
                }}
                className="p-1.5 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-error)] cursor-pointer transition-colors"
                title="Clear dataset"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {error && (
            <div className="text-xs text-[var(--clavion-error-ink)] bg-[var(--clavion-error-bg)] border border-[var(--clavion-error-border)] rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] p-3">
              <div className="text-[11px] text-[var(--clavion-ink-subtle)]">Rows</div>
              <div className="text-xl font-bold text-[var(--clavion-ink)] tabular-nums">
                {rows.length.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] p-3">
              <div className="text-[11px] text-[var(--clavion-ink-subtle)]">Columns</div>
              <div className="text-xl font-bold text-[var(--clavion-ink)] tabular-nums">
                {headers.length}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] p-3">
              <div className="text-[11px] text-[var(--clavion-ink-subtle)]">Missing Cells</div>
              <div className="text-xl font-bold text-[var(--clavion-ink)] tabular-nums">
                {totalNulls}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] p-3">
              <div className="text-[11px] text-[var(--clavion-ink-subtle)]">IQR Anomalies</div>
              <div
                className={`text-xl font-bold tabular-nums ${
                  anomalies.length > 0 ? 'text-amber-500' : 'text-[var(--clavion-ink)]'
                }`}
              >
                {anomalies.length}
              </div>
            </div>
          </div>

          {insights && (
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface-subtle)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--clavion-ink)]">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--clavion-accent-ink)]" />
                  AI Analyst Insights
                </div>
                {insights.suggestedChart && (
                  <span className="text-[10px] text-[var(--clavion-ink-subtle)]">
                    Suggested: {insights.suggestedChart}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--clavion-ink)] leading-relaxed">
                {insights.executiveSummary}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="font-semibold text-[var(--clavion-ink)] mb-1">Key Findings</div>
                  <ul className="space-y-1 text-[var(--clavion-ink-muted)] list-disc pl-4">
                    {insights.keyFindings.map((k, i) => (
                      <li key={i}>{k}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-[var(--clavion-ink)] mb-1">
                    Recommended Actions
                  </div>
                  <ul className="space-y-1 text-[var(--clavion-ink-muted)] list-disc pl-4">
                    {insights.recommendedActions.map((k, i) => (
                      <li key={i}>{k}</li>
                    ))}
                  </ul>
                </div>
              </div>
              {insights.anomaliesExplained.length > 0 && (
                <div className="text-xs">
                  <div className="font-semibold text-amber-600 dark:text-amber-400 mb-1 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Anomaly Notes
                  </div>
                  <ul className="space-y-1 text-[var(--clavion-ink-muted)] list-disc pl-4">
                    {insights.anomaliesExplained.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {numericCols.length > 0 && (
            <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--clavion-ink)]">
                  <BarChart3 className="w-3.5 h-3.5" />
                  Interactive Chart
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['bar', 'line', 'doughnut'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setChartType(t)}
                      className={`px-2.5 py-1 rounded-lg border capitalize cursor-pointer transition-colors ${
                        chartType === t
                          ? 'bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] border-[var(--clavion-accent)]'
                          : 'border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                  <select
                    value={xCol}
                    onChange={(e) => setXCol(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)]"
                    aria-label="X axis column"
                  >
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        X: {h}
                      </option>
                    ))}
                  </select>
                  <select
                    value={yCol}
                    onChange={(e) => setYCol(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)]"
                    aria-label="Y axis column"
                  >
                    {numericCols.map((h) => (
                      <option key={h} value={h}>
                        Y: {h}
                      </option>
                    ))}
                  </select>
                  <select
                    value={aggMode}
                    onChange={(e) => setAggMode(e.target.value as 'sum' | 'avg')}
                    className="px-2 py-1 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)]"
                    aria-label="Aggregation"
                  >
                    <option value="sum">Sum</option>
                    <option value="avg">Average</option>
                  </select>
                </div>
              </div>
              <div className="relative h-64 w-full">
                <canvas ref={canvasRef} />
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[var(--clavion-surface-subtle)] border-b border-[var(--clavion-border)]">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTableView('table')}
                  className={`px-2.5 py-1 rounded-lg text-xs cursor-pointer transition-colors ${
                    tableView === 'table'
                      ? 'bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] font-medium'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  Data Table
                </button>
                <button
                  type="button"
                  onClick={() => setTableView('profile')}
                  className={`px-2.5 py-1 rounded-lg text-xs cursor-pointer transition-colors ${
                    tableView === 'profile'
                      ? 'bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] font-medium'
                      : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  Column Profile
                </button>
              </div>
              {tableView === 'table' && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--clavion-ink-subtle)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(0);
                    }}
                    placeholder="Filter rows…"
                    className="pl-8 pr-3 py-1 text-xs rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-surface)] text-[var(--clavion-ink)] outline-none focus:border-[var(--clavion-accent)] w-48"
                  />
                </div>
              )}
            </div>

            {tableView === 'profile' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink-subtle)]">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Column</th>
                      <th className="text-left px-3 py-2 font-medium">Type</th>
                      <th className="text-right px-3 py-2 font-medium">Unique</th>
                      <th className="text-right px-3 py-2 font-medium">Nulls</th>
                      <th className="text-right px-3 py-2 font-medium">Min</th>
                      <th className="text-right px-3 py-2 font-medium">Max</th>
                      <th className="text-right px-3 py-2 font-medium">Mean</th>
                      <th className="text-right px-3 py-2 font-medium">Anomalies</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--clavion-border)]">
                    {profiles.map((p) => (
                      <tr key={p.name} className="hover:bg-[var(--clavion-surface-subtle)]">
                        <td className="px-3 py-2 font-medium text-[var(--clavion-ink)]">
                          {p.name}
                        </td>
                        <td className="px-3 py-2 text-[var(--clavion-ink-subtle)] capitalize">
                          {p.kind}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-[var(--clavion-ink-muted)]">
                          {p.uniqueCount}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-[var(--clavion-ink-muted)]">
                          {p.nullCount}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-[var(--clavion-ink-muted)]">
                          {p.min ?? '—'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-[var(--clavion-ink-muted)]">
                          {p.max ?? '—'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-[var(--clavion-ink-muted)]">
                          {p.mean ?? '—'}
                        </td>
                        <td
                          className={`px-3 py-2 text-right tabular-nums ${
                            p.anomalyCount > 0
                              ? 'text-amber-500 font-semibold'
                              : 'text-[var(--clavion-ink-muted)]'
                          }`}
                        >
                          {p.anomalyCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink-subtle)]">
                      <tr>
                        {headers.map((h) => (
                          <th
                            key={h}
                            className="text-left px-3 py-2 font-medium whitespace-nowrap"
                          >
                            <button
                              type="button"
                              onClick={() => toggleSort(h)}
                              className="inline-flex items-center gap-1 hover:text-[var(--clavion-ink)] cursor-pointer"
                            >
                              {h}
                              <ArrowUpDown className="w-3 h-3 opacity-60" />
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--clavion-border)]">
                      {pageRows.map((r, i) => (
                        <tr key={i} className="hover:bg-[var(--clavion-surface-subtle)]">
                          {headers.map((h) => (
                            <td
                              key={h}
                              className="px-3 py-2 whitespace-nowrap text-[var(--clavion-ink-muted)] tabular-nums"
                            >
                              {r[h] === null ? (
                                <span className="text-[var(--clavion-ink-subtle)] italic">
                                  null
                                </span>
                              ) : (
                                String(r[h])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--clavion-border)] text-[11px] text-[var(--clavion-ink-subtle)]">
                    <span>
                      Page {page + 1} of {totalPages} ({filteredRows.length} rows)
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPage((p) => Math.max(0, p - 1))}
                        disabled={page === 0}
                        className="px-2 py-1 rounded border border-[var(--clavion-border)] disabled:opacity-40 cursor-pointer"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                        disabled={page >= totalPages - 1}
                        className="px-2 py-1 rounded border border-[var(--clavion-border)] disabled:opacity-40 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
