import {
  Activity,
  BarChart3,
  Calculator,
  Download,
  Gamepad2,
  MapPin,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  ArcElement,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { useEffect, useMemo, useRef, useState } from 'react';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
);

export type IntelligentUIKind = 'calculator' | 'dashboard' | 'game' | 'timer' | 'map' | 'simulation';

export function detectIntelligentUIKind(text: string): IntelligentUIKind | null {
  const q = text.toLowerCase();
  if (/(emi|loan|mortgage|calculator|calculate|calc\b|unit convert|scientific calc)/.test(q)) {
    return 'calculator';
  }
  if (/(live chart|dashboard|revenue chart|mrr chart|bar chart|line chart|pie chart|doughnut|interactive chart)/.test(q)) {
    return 'dashboard';
  }
  if (/(mini game|play a game|tic[- ]?tac[- ]?toe|memory game|puzzle game|game\b)/.test(q)) {
    return 'game';
  }
  if (/(pomodoro|focus timer|countdown timer|study timer|stopwatch)/.test(q)) {
    return 'timer';
  }
  if (/(world map|flight distance|city distance|distance between|interactive map)/.test(q)) {
    return 'map';
  }
  if (/(projectile|physics sim|trajectory|gravity sim|simulation)/.test(q)) {
    return 'simulation';
  }
  return null;
}

function safeEvalArithmetic(expr: string): string {
  const sanitized = expr.replace(/[^0-9+\-*/().%\s]/g, '');
  if (!sanitized.trim()) return '0';
  try {
    const withPercent = sanitized.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
    // eslint-disable-next-line no-new-func
    const val = Function(`"use strict"; return (${withPercent});`)() as unknown;
    if (typeof val !== 'number' || !Number.isFinite(val)) return 'Error';
    return Number(val.toFixed(8)).toString();
  } catch {
    return 'Error';
  }
}

/* -------------------------------------------------------------------------- */
/* 1. Calculator (Standard + EMI Loan)                                        */
/* -------------------------------------------------------------------------- */
function CalculatorWidget() {
  const [sub, setSub] = useState<'standard' | 'emi'>('standard');
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState('0');

  const [principal, setPrincipal] = useState('500000');
  const [annualRate, setAnnualRate] = useState('9.5');
  const [months, setMonths] = useState('36');

  const press = (val: string) => {
    if (val === 'C') {
      setExpr('');
      setResult('0');
      return;
    }
    if (val === '⌫') {
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (val === '=') {
      const out = safeEvalArithmetic(expr || result);
      setResult(out);
      if (out !== 'Error') setExpr(out);
      return;
    }
    if (val === 'sqrt') {
      const n = Number(safeEvalArithmetic(expr || result));
      const out = n >= 0 ? Number(Math.sqrt(n).toFixed(8)).toString() : 'Error';
      setResult(out);
      setExpr(out === 'Error' ? '' : out);
      return;
    }
    if (val === 'sq') {
      const n = Number(safeEvalArithmetic(expr || result));
      const out = Number.isFinite(n) ? Number((n * n).toFixed(8)).toString() : 'Error';
      setResult(out);
      setExpr(out === 'Error' ? '' : out);
      return;
    }
    setExpr((prev) => prev + val);
  };

  const emiStats = useMemo(() => {
    const p = Math.max(0, Number(principal) || 0);
    const r = Math.max(0, Number(annualRate) || 0) / 1200;
    const n = Math.max(1, Math.round(Number(months) || 1));
    const emi = r === 0 ? p / n : (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    const total = emi * n;
    const interest = Math.max(0, total - p);
    return { emi, total, interest, n };
  }, [principal, annualRate, months]);

  const buttons = [
    ['C', '(', ')', '⌫'],
    ['sqrt', 'sq', '%', '/'],
    ['7', '8', '9', '*'],
    ['4', '5', '6', '-'],
    ['1', '2', '3', '+'],
    ['0', '.', '00', '='],
  ];

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--clavion-surface-subtle)]">
        {(['standard', 'emi'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setSub(m)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              sub === m
                ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)] shadow-xs'
                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            {m === 'standard' ? 'Standard & Sci' : 'Loan / EMI'}
          </button>
        ))}
      </div>

      {sub === 'standard' ? (
        <div className="max-w-sm space-y-3">
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] px-4 py-3 text-right">
            <div className="min-h-[18px] text-xs text-[var(--clavion-ink-subtle)] font-mono tabular-nums truncate">
              {expr || ' '}
            </div>
            <div className="text-2xl font-semibold text-[var(--clavion-ink)] font-mono tabular-nums mt-0.5 truncate">
              {expr ? safeEvalArithmetic(expr) : result}
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {buttons.flat().map((b) => {
              const isEquals = b === '=';
              const isOp = ['/', '*', '-', '+', '%'].includes(b);
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => press(b)}
                  className={`h-11 rounded-lg text-sm font-medium transition-colors cursor-pointer tabular-nums ${
                    isEquals
                      ? 'bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] hover:bg-[var(--clavion-accent-hover)]'
                      : isOp
                        ? 'bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)] hover:opacity-85'
                        : 'bg-[var(--clavion-surface-subtle)] text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)]'
                  }`}
                >
                  {b === 'sqrt' ? '√' : b === 'sq' ? 'x²' : b}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs text-[var(--clavion-ink-muted)]">Principal amount</span>
              <input
                type="number"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-sm text-[var(--clavion-ink)] font-mono tabular-nums focus:outline-none focus:border-[var(--clavion-accent)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[var(--clavion-ink-muted)]">Annual interest rate (%)</span>
              <input
                type="number"
                step="0.1"
                value={annualRate}
                onChange={(e) => setAnnualRate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-sm text-[var(--clavion-ink)] font-mono tabular-nums focus:outline-none focus:border-[var(--clavion-accent)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[var(--clavion-ink-muted)]">Tenure (months)</span>
              <input
                type="number"
                value={months}
                onChange={(e) => setMonths(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-sm text-[var(--clavion-ink)] font-mono tabular-nums focus:outline-none focus:border-[var(--clavion-accent)]"
              />
            </label>
          </div>
          <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-4 flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs text-[var(--clavion-ink-muted)]">Monthly installment</p>
              <p className="text-3xl font-semibold text-[var(--clavion-ink)] font-mono tabular-nums mt-1">
                {Math.round(emiStats.emi).toLocaleString()}
              </p>
            </div>
            <div className="space-y-2 border-t border-[var(--clavion-border)] pt-3 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--clavion-ink-muted)]">Total interest</span>
                <span className="font-mono tabular-nums text-[var(--clavion-ink)]">
                  {Math.round(emiStats.interest).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--clavion-ink-muted)]">Total payable ({emiStats.n} mo)</span>
                <span className="font-mono tabular-nums font-semibold text-[var(--clavion-ink)]">
                  {Math.round(emiStats.total).toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Live Chart Dashboard                                                    */
/* -------------------------------------------------------------------------- */
interface DataRow {
  id: string;
  label: string;
  value: number;
}

function DashboardWidget() {
  const [chartType, setChartType] = useState<'bar' | 'line' | 'doughnut'>('bar');
  const [rows, setRows] = useState<DataRow[]>([
    { id: '1', label: 'Jan', value: 42 },
    { id: '2', label: 'Feb', value: 58 },
    { id: '3', label: 'Mar', value: 51 },
    { id: '4', label: 'Apr', value: 74 },
    { id: '5', label: 'May', value: 89 },
    { id: '6', label: 'Jun', value: 103 },
  ]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  const stats = useMemo(() => {
    const vals = rows.map((r) => Number(r.value) || 0);
    const total = vals.reduce((a, b) => a + b, 0);
    const avg = vals.length ? total / vals.length : 0;
    const peak = vals.length ? Math.max(...vals) : 0;
    return { total, avg, peak };
  }, [rows]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const isDark = document.documentElement.classList.contains('dark');
    const ink = isDark ? '#B4B4BC' : '#52525B';
    const grid = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
    const palette = ['#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#6366F1', '#EC4899'];

    chartRef.current = new Chart(canvas, {
      type: chartType,
      data: {
        labels: rows.map((r) => r.label),
        datasets: [
          {
            label: 'Value',
            data: rows.map((r) => r.value),
            backgroundColor:
              chartType === 'doughnut'
                ? rows.map((_, i) => palette[i % palette.length])
                : isDark
                  ? 'rgba(59,130,246,0.72)'
                  : 'rgba(37,99,235,0.82)',
            borderColor: chartType === 'line' ? '#2563EB' : 'transparent',
            borderWidth: chartType === 'line' ? 2.5 : 0,
            tension: 0.35,
            borderRadius: chartType === 'bar' ? 6 : 0,
            pointRadius: chartType === 'line' ? 4 : 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: chartType === 'doughnut', labels: { color: ink, boxWidth: 10 } },
        },
        scales:
          chartType === 'doughnut'
            ? undefined
            : {
                x: { ticks: { color: ink }, grid: { display: false } },
                y: { ticks: { color: ink }, grid: { color: grid }, beginAtZero: true },
              },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [rows, chartType]);

  const exportCsv = () => {
    const csv = ['Label,Value', ...rows.map((r) => `"${r.label.replace(/"/g, '""')}",${r.value}`)].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clavion-chart-data.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--clavion-surface-subtle)]">
          {(['bar', 'line', 'doughnut'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setChartType(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                chartType === t
                  ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)]'
                  : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setRows((prev) => [
                ...prev,
                { id: `${Date.now()}`, label: `Item ${prev.length + 1}`, value: 50 },
              ])
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add row</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 border-y border-[var(--clavion-border)] py-3">
        <div>
          <p className="text-[11.5px] text-[var(--clavion-ink-muted)]">Total</p>
          <p className="text-lg font-semibold font-mono tabular-nums text-[var(--clavion-ink)]">
            {stats.total.toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-[11.5px] text-[var(--clavion-ink-muted)]">Average</p>
          <p className="text-lg font-semibold font-mono tabular-nums text-[var(--clavion-ink)]">
            {stats.avg.toFixed(1)}
          </p>
        </div>
        <div>
          <p className="text-[11.5px] text-[var(--clavion-ink-muted)]">Peak</p>
          <p className="text-lg font-semibold font-mono tabular-nums text-[var(--clavion-ink)]">
            {stats.peak.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-stretch">
        <div className="lg:col-span-3 h-[220px] rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-3">
          <canvas ref={canvasRef} />
        </div>
        <div className="lg:col-span-2 max-h-[220px] overflow-y-auto space-y-1.5 pr-1">
          {rows.map((row) => (
            <div key={row.id} className="flex items-center gap-1.5">
              <input
                type="text"
                value={row.label}
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r) => (r.id === row.id ? { ...r, label: e.target.value } : r)),
                  )
                }
                aria-label="Row label"
                className="flex-1 min-w-0 h-8 px-2 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs text-[var(--clavion-ink)]"
              />
              <input
                type="number"
                value={row.value}
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r) =>
                      r.id === row.id ? { ...r, value: Number(e.target.value) || 0 } : r,
                    ),
                  )
                }
                aria-label="Row value"
                className="w-20 h-8 px-2 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-xs font-mono tabular-nums text-[var(--clavion-ink)]"
              />
              {rows.length > 2 && (
                <button
                  type="button"
                  onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                  aria-label="Remove row"
                  className="p-1.5 rounded-md text-[var(--clavion-ink-subtle)] hover:text-[var(--clavion-error)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Mini Game (Tic-Tac-Toe vs Smart AI + Memory Match)                      */
/* -------------------------------------------------------------------------- */
const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: Array<'X' | 'O' | null>): 'X' | 'O' | 'draw' | null {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return board.every(Boolean) ? 'draw' : null;
}

function bestMove(board: Array<'X' | 'O' | null>): number {
  for (let i = 0; i < 9; i++) {
    if (!board[i]) {
      const next = [...board];
      next[i] = 'O';
      if (checkWinner(next) === 'O') return i;
    }
  }
  for (let i = 0; i < 9; i++) {
    if (!board[i]) {
      const next = [...board];
      next[i] = 'X';
      if (checkWinner(next) === 'X') return i;
    }
  }
  if (!board[4]) return 4;
  const open = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  return open[Math.floor(Math.random() * open.length)] ?? -1;
}

function MiniGameWidget() {
  const [board, setBoard] = useState<Array<'X' | 'O' | null>>(Array(9).fill(null));
  const [score, setScore] = useState({ you: 0, ai: 0, draw: 0 });
  const winner = checkWinner(board);

  const playCell = (idx: number) => {
    if (board[idx] || winner) return;
    const afterUser = [...board];
    afterUser[idx] = 'X';
    const userRes = checkWinner(afterUser);
    if (userRes) {
      setBoard(afterUser);
      setScore((s) => ({
        you: s.you + (userRes === 'X' ? 1 : 0),
        ai: s.ai,
        draw: s.draw + (userRes === 'draw' ? 1 : 0),
      }));
      return;
    }
    const aiIdx = bestMove(afterUser);
    if (aiIdx >= 0) afterUser[aiIdx] = 'O';
    const aiRes = checkWinner(afterUser);
    setBoard(afterUser);
    if (aiRes) {
      setScore((s) => ({
        you: s.you,
        ai: s.ai + (aiRes === 'O' ? 1 : 0),
        draw: s.draw + (aiRes === 'draw' ? 1 : 0),
      }));
    }
  };

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
      <div className="grid grid-cols-3 gap-2 w-[216px]">
        {board.map((cell, i) => (
          <button
            key={i}
            type="button"
            onClick={() => playCell(i)}
            aria-label={`Board cell ${i + 1}`}
            className="h-16 w-16 rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-2xl font-semibold text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] transition-colors cursor-pointer"
          >
            <span className={cell === 'X' ? 'text-[var(--clavion-accent-ink)]' : ''}>
              {cell || ''}
            </span>
          </button>
        ))}
      </div>
      <div className="space-y-3 text-sm">
        <p className="font-medium text-[var(--clavion-ink)]">
          {winner === 'X'
            ? 'You won this round.'
            : winner === 'O'
              ? 'Clavion won this round.'
              : winner === 'draw'
                ? 'Clean draw.'
                : 'Your turn (X) vs Clavion (O).'}
        </p>
        <div className="flex items-center gap-4 text-xs text-[var(--clavion-ink-muted)] font-mono tabular-nums">
          <span>You: {score.you}</span>
          <span>Clavion: {score.ai}</span>
          <span>Draw: {score.draw}</span>
        </div>
        <button
          type="button"
          onClick={() => setBoard(Array(9).fill(null))}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>New round</span>
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Focus Timer (Pomodoro with soft Web Audio chime)                        */
/* -------------------------------------------------------------------------- */
function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
  } catch {
    // Ignore audio errors
  }
}

function TimerWidget() {
  const [minutesPreset, setMinutesPreset] = useState(25);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playSoftChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--clavion-surface-subtle)]">
        {[5, 15, 25, 45].map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setRunning(false);
              setMinutesPreset(m);
              setRemaining(m * 60);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md tabular-nums cursor-pointer transition-colors ${
              minutesPreset === m
                ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)]'
                : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
            }`}
          >
            {m}m
          </button>
        ))}
      </div>
      <div className="text-5xl font-semibold font-mono tabular-nums tracking-tight text-[var(--clavion-ink)]">
        {mm}:{ss}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium hover:bg-[var(--clavion-accent-hover)] cursor-pointer"
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{running ? 'Pause' : 'Start focus'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setRemaining(minutesPreset * 60);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Interactive World Distance Map (Zero external tile dependencies)        */
/* -------------------------------------------------------------------------- */
const MAP_CITIES = [
  { name: 'San Francisco', lat: 37.77, lon: -122.42 },
  { name: 'New York', lat: 40.71, lon: -74.01 },
  { name: 'London', lat: 51.51, lon: -0.13 },
  { name: 'Paris', lat: 48.86, lon: 2.35 },
  { name: 'Dubai', lat: 25.2, lon: 55.27 },
  { name: 'Dhaka', lat: 23.81, lon: 90.41 },
  { name: 'Singapore', lat: 1.35, lon: 103.82 },
  { name: 'Tokyo', lat: 35.68, lon: 139.69 },
  { name: 'Sydney', lat: -33.87, lon: 151.21 },
];

function projectCity(lat: number, lon: number): [number, number] {
  const x = ((lon + 180) / 360) * 640;
  const y = ((90 - lat) / 180) * 300;
  return [x, y];
}

function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function WorldMapWidget() {
  const [fromIdx, setFromIdx] = useState(5); // Dhaka
  const [toIdx, setToIdx] = useState(2); // London
  const from = MAP_CITIES[fromIdx];
  const to = MAP_CITIES[toIdx];
  const [x1, y1] = projectCity(from.lat, from.lon);
  const [x2, y2] = projectCity(to.lat, to.lon);
  const km = Math.round(haversineKm(from, to));
  const flightHrs = (km / 840).toFixed(1);
  const midX = (x1 + x2) / 2;
  const midY = Math.max(18, Math.min(y1, y2) - Math.min(72, Math.abs(x2 - x1) * 0.24));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="flex items-center gap-1.5 text-[var(--clavion-ink-muted)]">
          <span>From</span>
          <select
            value={fromIdx}
            onChange={(e) => setFromIdx(Number(e.target.value))}
            className="h-8 px-2 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[var(--clavion-ink)]"
          >
            {MAP_CITIES.map((c, i) => <option key={c.name} value={i}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-[var(--clavion-ink-muted)]">
          <span>To</span>
          <select
            value={toIdx}
            onChange={(e) => setToIdx(Number(e.target.value))}
            className="h-8 px-2 rounded-md border border-[var(--clavion-border)] bg-[var(--clavion-bg)] text-[var(--clavion-ink)]"
          >
            {MAP_CITIES.map((c, i) => <option key={c.name} value={i}>{c.name}</option>)}
          </select>
        </label>
        <span className="font-mono tabular-nums text-[var(--clavion-ink)] font-medium">
          {km.toLocaleString()} km · ~{flightHrs}h flight
        </span>
      </div>
      <div className="rounded-xl border border-[var(--clavion-border)] bg-[var(--clavion-bg)] p-2 overflow-hidden">
        <svg viewBox="0 0 640 300" className="w-full h-auto" aria-label="Interactive world route map">
          {/* Subtle graticule */}
          {[75, 150, 225].map((y) => (
            <line key={y} x1="0" y1={y} x2="640" y2={y} stroke="var(--clavion-border)" strokeDasharray="4 4" />
          ))}
          {[160, 320, 480].map((x) => (
            <line key={x} x1={x} y1="0" x2={x} y2="300" stroke="var(--clavion-border)" strokeDasharray="4 4" />
          ))}
          <path
            d={`M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`}
            fill="none"
            stroke="var(--clavion-accent)"
            strokeWidth="2.2"
            strokeDasharray="6 4"
          />
          {MAP_CITIES.map((c, i) => {
            const [cx, cy] = projectCity(c.lat, c.lon);
            const active = i === fromIdx || i === toIdx;
            return (
              <g key={c.name} className="cursor-pointer" onClick={() => setToIdx(i)}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={active ? 6 : 3.5}
                  fill={active ? 'var(--clavion-accent)' : 'var(--clavion-ink-subtle)'}
                />
                <text
                  x={cx}
                  y={cy - 9}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="var(--clavion-ink-muted)"
                  fontWeight={active ? 600 : 400}
                >
                  {c.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Physics Projectile Simulation                                           */
/* -------------------------------------------------------------------------- */
function PhysicsSimWidget() {
  const [angleDeg, setAngleDeg] = useState(45);
  const [velocity, setVelocity] = useState(28);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const g = 9.81;

  const stats = useMemo(() => {
    const rad = (angleDeg * Math.PI) / 180;
    const vx = velocity * Math.cos(rad);
    const vy = velocity * Math.sin(rad);
    const flightTime = (2 * vy) / g;
    const range = vx * flightTime;
    const maxHeight = (vy * vy) / (2 * g);
    return { vx, vy, flightTime, range, maxHeight };
  }, [angleDeg, velocity]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    const isDark = document.documentElement.classList.contains('dark');
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = isDark ? '#14151a' : '#f4f6fa';
    ctx.fillRect(0, 0, w, h);

    const padX = 28;
    const padY = 26;
    const scaleX = (w - padX * 2) / Math.max(90, stats.range * 1.1);
    const scaleY = (h - padY * 2) / Math.max(36, stats.maxHeight * 1.25);

    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)';
    ctx.beginPath();
    ctx.moveTo(padX, h - padY);
    ctx.lineTo(w - padX, h - padY);
    ctx.stroke();

    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const samples = 60;
    for (let i = 0; i <= samples; i++) {
      const t = (stats.flightTime * i) / samples;
      const x = padX + stats.vx * t * scaleX;
      const y = h - padY - (stats.vy * t - 0.5 * g * t * t) * scaleY;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }, [stats]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-5 text-xs text-[var(--clavion-ink-muted)]">
        <label className="flex items-center gap-2">
          <span>Angle</span>
          <input type="range" min="15" max="80" value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="w-24 accent-[var(--clavion-accent)]" />
          <span className="font-mono tabular-nums text-[var(--clavion-ink)]">{angleDeg}°</span>
        </label>
        <label className="flex items-center gap-2">
          <span>Speed</span>
          <input type="range" min="10" max="45" value={velocity} onChange={(e) => setVelocity(Number(e.target.value))} className="w-24 accent-[var(--clavion-accent)]" />
          <span className="font-mono tabular-nums text-[var(--clavion-ink)]">{velocity} m/s</span>
        </label>
      </div>
      <canvas ref={canvasRef} width={600} height={190} className="w-full h-auto rounded-xl border border-[var(--clavion-border)]" />
      <div className="grid grid-cols-3 gap-3 text-xs">
        <div><span className="text-[var(--clavion-ink-muted)]">Range</span><p className="font-mono tabular-nums text-sm font-semibold text-[var(--clavion-ink)]">{stats.range.toFixed(1)} m</p></div>
        <div><span className="text-[var(--clavion-ink-muted)]">Peak height</span><p className="font-mono tabular-nums text-sm font-semibold text-[var(--clavion-ink)]">{stats.maxHeight.toFixed(1)} m</p></div>
        <div><span className="text-[var(--clavion-ink-muted)]">Air time</span><p className="font-mono tabular-nums text-sm font-semibold text-[var(--clavion-ink)]">{stats.flightTime.toFixed(2)} s</p></div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Unified Intelligent UI Launcher / Inline Card                              */
/* -------------------------------------------------------------------------- */
export function IntelligentUIWidget({
  initialKind = 'calculator',
  compact = false,
}: {
  initialKind?: IntelligentUIKind;
  compact?: boolean;
}) {
  const [kind, setKind] = useState<IntelligentUIKind>(initialKind);

  useEffect(() => {
    setKind(initialKind);
  }, [initialKind]);

  const tabs: Array<{ id: IntelligentUIKind; label: string; icon: typeof Calculator }> = [
    { id: 'calculator', label: 'Calculator', icon: Calculator },
    { id: 'dashboard', label: 'Live Chart', icon: BarChart3 },
    { id: 'map', label: 'World Map', icon: MapPin },
    { id: 'simulation', label: 'Physics Sim', icon: Activity },
    { id: 'game', label: 'Mini Game', icon: Gamepad2 },
    { id: 'timer', label: 'Timer', icon: Timer },
  ];

  return (
    <div
      className={`rounded-2xl border border-[var(--clavion-border)] bg-[var(--clavion-surface)] ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      } space-y-4`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--clavion-border)] pb-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--clavion-ink)]">Intelligent UI</h3>
          <p className="text-xs text-[var(--clavion-ink-muted)] mt-0.5">
            Interactive software running directly inside your workspace.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--clavion-surface-subtle)] overflow-x-auto max-w-full">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = kind === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setKind(t.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)]'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {kind === 'calculator' && <CalculatorWidget />}
      {kind === 'dashboard' && <DashboardWidget />}
      {kind === 'map' && <WorldMapWidget />}
      {kind === 'simulation' && <PhysicsSimWidget />}
      {kind === 'game' && <MiniGameWidget />}
      {kind === 'timer' && <TimerWidget />}
    </div>
  );
}
