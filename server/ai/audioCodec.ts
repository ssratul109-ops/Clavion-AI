import { spawn } from 'node:child_process';

export interface EncodedAudioOutput {
  buffer: Buffer;
  mimeType: 'audio/mpeg' | 'audio/wav';
  format: 'mp3' | 'wav';
}

/**
 * Converts a PCM/WAV audio buffer into a 192kbps MP3 buffer in-memory via ffmpeg (libmp3lame).
 * Falls back cleanly to the original WAV buffer only if ffmpeg is unavailable or fails.
 */
export async function convertWavToMp3Buffer(
  wavBuffer: Buffer,
  timeoutMs = 15_000,
): Promise<EncodedAudioOutput> {
  if (!wavBuffer || wavBuffer.length === 0) {
    throw new Error('Cannot encode an empty audio buffer.');
  }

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
          '192k',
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
    }, timeoutMs);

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
