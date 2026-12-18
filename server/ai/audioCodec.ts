import { spawn } from 'node:child_process';

export interface EncodedAudioOutput {
  buffer: Buffer;
  mimeType: 'audio/mpeg' | 'audio/wav';
  format: 'mp3' | 'wav';
}

/**
 * Splits long TTS text on paragraph, sentence (English & Bengali দাড়ি `।`), or word boundaries
 * so arbitrarily long scripts (10,000+ words) synthesize cleanly without hitting single-call output caps.
 */
export function splitTextIntoTtsChunks(text: string, maxChars = 3200): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const chunks: string[] = [];
  const paragraphs = normalized.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  let current = '';

  const flushCurrent = () => {
    if (current.trim()) {
      chunks.push(current.trim());
      current = '';
    }
  };

  const pushOversizedSegment = (segment: string) => {
    // Split on sentence endings (., !, ?, Bengali `।`, ;) while keeping punctuation attached
    const sentences = segment
      .split(/(?<=[.!?।;])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sentence of sentences) {
      if (sentence.length <= maxChars) {
        if (!current) {
          current = sentence;
        } else if (current.length + 1 + sentence.length <= maxChars) {
          current += ` ${sentence}`;
        } else {
          flushCurrent();
          current = sentence;
        }
        continue;
      }

      // Sentence itself exceeds maxChars: split by whitespace words
      const words = sentence.split(/\s+/).filter(Boolean);
      for (const word of words) {
        if (word.length > maxChars) {
          flushCurrent();
          for (let i = 0; i < word.length; i += maxChars) {
            chunks.push(word.slice(i, i + maxChars));
          }
          continue;
        }
        if (!current) {
          current = word;
        } else if (current.length + 1 + word.length <= maxChars) {
          current += ` ${word}`;
        } else {
          flushCurrent();
          current = word;
        }
      }
    }
  };

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      pushOversizedSegment(para);
      flushCurrent();
      continue;
    }
    if (!current) {
      current = para;
    } else if (current.length + 2 + para.length <= maxChars) {
      current += `\n\n${para}`;
    } else {
      flushCurrent();
      current = para;
    }
  }
  flushCurrent();

  return chunks;
}

interface ParsedWav {
  fmtPayload: Buffer;
  dataPayload: Buffer;
  sampleRate: number;
  blockAlign: number;
}

function parseWavBuffer(buf: Buffer): ParsedWav | null {
  if (buf.length < 44) return null;
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WAVE') {
    return null;
  }

  let offset = 12;
  let fmtPayload: Buffer | null = null;
  const dataParts: Buffer[] = [];

  while (offset + 8 <= buf.length) {
    const chunkId = buf.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(offset + 4);
    const payloadStart = offset + 8;
    const payloadEnd = Math.min(buf.length, payloadStart + chunkSize);

    if (chunkId === 'fmt ') {
      fmtPayload = buf.subarray(payloadStart, payloadEnd);
    } else if (chunkId === 'data') {
      dataParts.push(buf.subarray(payloadStart, payloadEnd));
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    offset = payloadStart + paddedSize;
    if (chunkSize === 0 && payloadStart >= buf.length) break;
  }

  if (!fmtPayload || fmtPayload.length < 16 || dataParts.length === 0) {
    return null;
  }

  const sampleRate = fmtPayload.readUInt32LE(4) || 24000;
  const blockAlign = fmtPayload.readUInt16LE(12) || 2;
  const dataPayload = dataParts.length === 1 ? dataParts[0] : Buffer.concat(dataParts);
  return { fmtPayload, dataPayload, sampleRate, blockAlign };
}

/**
 * Wraps raw little-endian PCM bytes (e.g. audio/pcm;rate=24000 from Gemini Live API)
 * in a valid 44-byte RIFF/WAVE header.
 */
export function wrapPcmToWavBuffer(
  pcmBuffer: Buffer,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16,
): Buffer {
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Stitches multiple RIFF/WAVE PCM buffers into one seamless WAV buffer with a clean header.
 */
export function concatWavBuffers(wavBuffers: readonly Buffer[], interChunkSilenceMs = 110): Buffer {
  if (wavBuffers.length === 0) {
    throw new Error('Cannot concatenate empty WAV buffer list.');
  }
  if (wavBuffers.length === 1) {
    return wavBuffers[0];
  }

  const parsed = wavBuffers.map(parseWavBuffer);
  if (parsed.some((p) => p === null)) {
    throw new Error('Malformed WAV chunk returned by speech synthesizer.');
  }

  const first = parsed[0]!;
  const silenceByteCount =
    Math.max(0, Math.round((first.sampleRate * interChunkSilenceMs) / 1000)) * first.blockAlign;
  const silenceBuffer = silenceByteCount > 0 ? Buffer.alloc(silenceByteCount, 0) : null;

  const dataSegments: Buffer[] = [];
  let totalDataBytes = 0;

  for (let i = 0; i < parsed.length; i += 1) {
    const item = parsed[i]!;
    if (i > 0 && silenceBuffer) {
      dataSegments.push(silenceBuffer);
      totalDataBytes += silenceBuffer.length;
    }
    dataSegments.push(item.dataPayload);
    totalDataBytes += item.dataPayload.length;
  }

  const fmtSize = first.fmtPayload.length;
  const headerSize = 12 + 8 + fmtSize + 8;
  const header = Buffer.alloc(headerSize);

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(headerSize - 8 + totalDataBytes, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(fmtSize, 16);
  first.fmtPayload.copy(header, 20);
  const dataHeaderOffset = 20 + fmtSize;
  header.write('data', dataHeaderOffset, 'ascii');
  header.writeUInt32LE(totalDataBytes, dataHeaderOffset + 4);

  return Buffer.concat([header, ...dataSegments]);
}

/**
 * Converts a PCM/WAV audio buffer into a 192kbps MP3 buffer in-memory via ffmpeg (libmp3lame).
 * Scales encoding timeout with buffer size and falls back cleanly to WAV if ffmpeg fails.
 */
export async function convertWavToMp3Buffer(
  wavBuffer: Buffer,
  timeoutMs = 15_000,
): Promise<EncodedAudioOutput> {
  if (!wavBuffer || wavBuffer.length === 0) {
    throw new Error('Cannot encode an empty audio buffer.');
  }

  const scaledTimeoutMs = Math.max(
    timeoutMs,
    Math.min(180_000, Math.ceil(wavBuffer.length / 4096) * 25),
  );

  const mp3Bitrate = wavBuffer.length > 15_000_000 ? '128k' : '192k';

  return new Promise<EncodedAudioOutput>((resolve) => {
    let settled = false;
    const finish = (out: EncodedAudioOutput) => {
      if (settled) return;
      settled = true;
      resolve(out);
    };

    let proc;
    try {
      proc = spawn(
        'ffmpeg',
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-f',
          'wav',
          '-i',
          'pipe:0',
          '-codec:a',
          'libmp3lame',
          '-b:a',
          mp3Bitrate,
          '-f',
          'mp3',
          'pipe:1',
        ],
        { stdio: ['pipe', 'pipe', 'pipe'] },
      );
    } catch {
      finish({ buffer: wavBuffer, mimeType: 'audio/wav', format: 'wav' });
      return;
    }

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];

    const timer = setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch {
        // Ignore already exited
      }
      finish({ buffer: wavBuffer, mimeType: 'audio/wav', format: 'wav' });
    }, scaledTimeoutMs);

    proc.stdout.on('data', (chunk: Buffer) => {
      stdoutChunks.push(chunk);
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk);
    });

    proc.on('error', () => {
      clearTimeout(timer);
      finish({ buffer: wavBuffer, mimeType: 'audio/wav', format: 'wav' });
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        const mp3Buffer = Buffer.concat(stdoutChunks);
        if (mp3Buffer.length > 0) {
          finish({ buffer: mp3Buffer, mimeType: 'audio/mpeg', format: 'mp3' });
          return;
        }
      }
      if (stderrChunks.length > 0) {
        console.warn('ffmpeg MP3 conversion fallback to WAV:', Buffer.concat(stderrChunks).toString('utf8'));
      }
      finish({ buffer: wavBuffer, mimeType: 'audio/wav', format: 'wav' });
    });

    proc.stdin.on('error', () => {
      // Ignore EPIPE if process exits early; close handler will resolve fallback
    });
    proc.stdin.end(wavBuffer);
  });
}
