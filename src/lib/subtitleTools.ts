export interface SubtitleCue {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
}

export interface SubtitleOptions {
  wpm: number;
  maxCharsPerLine: number;
  maxLinesPerCue: number;
  offsetSec?: number;
}

function pad(n: number, digits = 2): string {
  return String(Math.floor(n)).padStart(digits, '0');
}

export function formatTimecode(seconds: number, separator: ',' | '.' = ','): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  // Convert to integer milliseconds first so fractional rounding (e.g. 1.9999 -> 2.000) never produces ",1000"
  const totalMs = Math.round(safe * 1000);
  const hours = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}${separator}${pad(ms, 3)}`;
}

function wrapIntoLines(words: string[], maxChars: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function generateSubtitleCues(script: string, opts: SubtitleOptions): SubtitleCue[] {
  const cleaned = script.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const wpm = Number.isFinite(opts.wpm) ? Math.max(60, Math.min(260, opts.wpm)) : 145;
  const maxChars = Number.isFinite(opts.maxCharsPerLine)
    ? Math.max(14, Math.min(64, opts.maxCharsPerLine))
    : 42;
  const maxLines = Number.isFinite(opts.maxLinesPerCue)
    ? Math.max(1, Math.min(3, opts.maxLinesPerCue))
    : 2;
  const offset = Number.isFinite(opts.offsetSec) ? Math.max(0, opts.offsetSec!) : 0;
  const secPerWord = 60 / wpm;

  // Split by explicit newlines and natural punctuation (English & Bangla danda '।')
  const rawSentences = cleaned
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const cues: SubtitleCue[] = [];
  let cursor = offset;

  for (const sentence of rawSentences) {
    const words = sentence.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    const lines = wrapIntoLines(words, maxChars);
    for (let i = 0; i < lines.length; i += maxLines) {
      const chunkLines = lines.slice(i, i + maxLines);
      const text = chunkLines.join('\n');
      const chunkWordCount = text.split(/\s+/).filter(Boolean).length;
      const duration = Math.max(1.15, Math.min(6.5, chunkWordCount * secPerWord));
      const startSec = cursor;
      const endSec = cursor + duration;
      cues.push({
        index: cues.length + 1,
        startSec,
        endSec,
        text,
      });
      cursor = endSec + 0.08;
    }
  }

  return cues;
}

export function formatAsSrt(cues: SubtitleCue[]): string {
  return cues
    .map(
      (c) =>
        `${c.index}\n${formatTimecode(c.startSec, ',')} --> ${formatTimecode(c.endSec, ',')}\n${c.text}`,
    )
    .join('\n\n');
}

export function formatAsVtt(cues: SubtitleCue[]): string {
  const body = cues
    .map(
      (c) =>
        `${formatTimecode(c.startSec, '.')} --> ${formatTimecode(c.endSec, '.')}\n${c.text}`,
    )
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}
