import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createClavionApp } from '../server.ts';

let server: Server;
let baseUrl = '';

before(async () => {
  const app = await createClavionApp({ enableViteDev: false });
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

describe('Clavion API Security & Input Validation Integration Tests', () => {
  it('GET /api/health returns service status and hardened security headers', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.match(res.headers.get('permissions-policy') ?? '', /camera=\(self\)/);
    assert.match(res.headers.get('permissions-policy') ?? '', /geolocation=\(self\)/);
    assert.match(res.headers.get('permissions-policy') ?? '', /microphone=\(self\)/);
    const body = (await res.json()) as { ok: boolean; service: string };
    assert.deepEqual(body, { ok: true, service: 'clavion-ai' });
  });

  it('returns clean JSON 400 on malformed JSON request body', async () => {
    const res = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"prompt": invalid json',
    });
    assert.equal(res.status, 400);
    assert.match(res.headers.get('content-type') ?? '', /application\/json/);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /Malformed JSON/);
  });

  it('rejects empty prompt on /api/chat/stream with 400', async () => {
    const res = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '   ' }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /non-empty prompt/i);
  });

  it('rejects binary image/svg+xml attachments to prevent active SVG payload injection', async () => {
    const res = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Analyze this file',
        attachments: [
          {
            name: 'vector.svg',
            mimeType: 'image/svg+xml',
            size: 120,
            dataBase64: Buffer.from('<svg onload="alert(1)"></svg>').toString('base64'),
          },
        ],
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /Unsupported attachment format: image\/svg\+xml/);
  });

  it('rejects malformed base64 data in binary attachments', async () => {
    const res = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Check image',
        attachments: [
          {
            name: 'bad.png',
            mimeType: 'image/png',
            size: 16,
            dataBase64: '!!!not-base64!!!',
          },
        ],
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /invalid binary encoding/i);
  });

  it('rejects more than 5 attachments per message', async () => {
    const attachments = Array.from({ length: 6 }, (_, i) => ({
      name: `note-${i}.txt`,
      mimeType: 'text/plain',
      size: 10,
      textContent: 'hello',
    }));
    const res = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Summarize', attachments }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /Maximum 5 attachments/);
  });

  it('rejects single binary attachment exceeding 12 MB', async () => {
    const oversizedChars = 17_000_000; // ~12.75 MB decoded
    const fakeBase64 = 'A'.repeat(oversizedChars);
    const res = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Inspect huge PDF',
        attachments: [
          {
            name: 'huge.pdf',
            mimeType: 'application/pdf',
            size: 13_000_000,
            dataBase64: fakeBase64,
          },
        ],
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /12 MB file size limit/);
  });

  it('rejects combined binary attachments exceeding 16 MB', async () => {
    const eachChars = 12_000_000; // ~9 MB each => ~18 MB combined
    const fakeBase64 = 'A'.repeat(eachChars);
    const res = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Inspect two PDFs',
        attachments: [
          { name: 'a.pdf', mimeType: 'application/pdf', size: 9_000_000, dataBase64: fakeBase64 },
          { name: 'b.pdf', mimeType: 'application/pdf', size: 9_000_000, dataBase64: fakeBase64 },
        ],
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /16 MB request limit/);
  });

  it('rejects unsupported audio MIME types and malformed audio base64 on /api/audio/transcribe', async () => {
    const badMime = await fetch(`${baseUrl}/api/audio/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: 'AAAA', mimeType: 'application/x-msdownload' }),
    });
    assert.equal(badMime.status, 400);

    const badB64 = await fetch(`${baseUrl}/api/audio/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: '$$$invalid$$$', mimeType: 'audio/webm' }),
    });
    assert.equal(badB64.status, 400);
  });

  it('rejects empty TTS text and empty title prompts with 400', async () => {
    const tts = await fetch(`${baseUrl}/api/audio/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ' }),
    });
    assert.equal(tts.status, 400);

    const title = await fetch(`${baseUrl}/api/chat/title`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '' }),
    });
    assert.equal(title.status, 400);
  });

  it('validates /api/embeddings, /api/decisions/analyze, /api/structured, and /api/audio/podcast inputs', async () => {
    const emptyEmbed = await fetch(`${baseUrl}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: [] }),
    });
    assert.equal(emptyEmbed.status, 400);

    const emptyDec = await fetch(`${baseUrl}/api/decisions/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: '   ' }),
    });
    assert.equal(emptyDec.status, 400);

    const badChoice = await fetch(`${baseUrl}/api/decisions/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'custom',
        input: 'Sample context',
        question: 'Pick one',
        questionType: 'choice',
        options: ['OnlyOne'],
      }),
    });
    assert.equal(badChoice.status, 400);

    const emptyStruct = await fetch(`${baseUrl}/api/structured`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: '' }),
    });
    assert.equal(emptyStruct.status, 400);

    const emptyPod = await fetch(`${baseUrl}/api/audio/podcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '  ' }),
    });
    assert.equal(emptyPod.status, 400);
  });

  it('validates /api/prompt/enhance, /api/chat/followups, and /api/research/deep inputs with 400', async () => {
    const emptyEnhance = await fetch(`${baseUrl}/api/prompt/enhance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '   ' }),
    });
    assert.equal(emptyEnhance.status, 400);

    const tooLongEnhance = await fetch(`${baseUrl}/api/prompt/enhance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'x'.repeat(4005) }),
    });
    assert.equal(tooLongEnhance.status, 400);

    const emptyFollowups = await fetch(`${baseUrl}/api/chat/followups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'hi', reply: '' }),
    });
    assert.equal(emptyFollowups.status, 400);

    const emptyDeepResearch = await fetch(`${baseUrl}/api/research/deep`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: '' }),
    });
    assert.equal(emptyDeepResearch.status, 400);
  });

  it('validates /api/studio/visual empty and oversized prompts with 400', async () => {
    const emptyVisual = await fetch(`${baseUrl}/api/studio/visual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '   ', style: 'diagram', aspect: '16:9' }),
    });
    assert.equal(emptyVisual.status, 400);

    const oversizedVisual = await fetch(`${baseUrl}/api/studio/visual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'a'.repeat(2005) }),
    });
    assert.equal(oversizedVisual.status, 400);
  });

  it('encodes 24kHz mono WAV PCM into valid MP3 (audio/mpeg) bytes via convertWavToMp3Buffer', async () => {
    const { convertWavToMp3Buffer } = await import('../server/ai/audioCodec.ts');
    const sampleRate = 24000;
    const numSamples = 2400; // 0.1s sine tone
    const dataBytes = numSamples * 2;
    const wav = Buffer.alloc(44 + dataBytes);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(36 + dataBytes, 4);
    wav.write('WAVE', 8);
    wav.write('fmt ', 12);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(sampleRate, 24);
    wav.writeUInt32LE(sampleRate * 2, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(dataBytes, 40);
    for (let i = 0; i < numSamples; i += 1) {
      wav.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 8000), 44 + i * 2);
    }

    const encoded = await convertWavToMp3Buffer(wav);
    assert.equal(encoded.mimeType, 'audio/mpeg');
    assert.equal(encoded.format, 'mp3');
    assert.ok(encoded.buffer.length > 100);
    const isId3 = encoded.buffer.subarray(0, 3).toString('ascii') === 'ID3';
    const isMpegSync = encoded.buffer[0] === 0xff && (encoded.buffer[1] & 0xe0) === 0xe0;
    assert.ok(isId3 || isMpegSync, 'Expected valid ID3 or MPEG sync header on encoded MP3 buffer');
  });

  it('normalizes YouTube handles/URLs, parses Atom RSS feeds, and enforces strict YouTube-only SSRF guards', async () => {
    const { normalizeYouTubeChannelUrl, parseYouTubeAtomFeed } = await import(
      '../server/ai/youtube.ts'
    );
    const { buildSystemInstruction } = await import('../server/ai/engine.ts');

    const handleRes = normalizeYouTubeChannelUrl('@MrBeast');
    assert.equal(handleRes.ok, true);
    if (handleRes.ok) {
      assert.equal(handleRes.url, 'https://www.youtube.com/@MrBeast');
      assert.equal(handleRes.handle, '@MrBeast');
    }

    const cidRes = normalizeYouTubeChannelUrl('UCX6OQ3DkcsbYNE6H8uQQuVA');
    assert.equal(cidRes.ok, true);
    if (cidRes.ok) {
      assert.equal(cidRes.url, 'https://www.youtube.com/channel/UCX6OQ3DkcsbYNE6H8uQQuVA');
    }

    const ssrfRes = normalizeYouTubeChannelUrl('http://127.0.0.1:8080/@evil');
    assert.equal(ssrfRes.ok, false);

    const nonYtRes = normalizeYouTubeChannelUrl('https://evil.example.com/@channel');
    assert.equal(nonYtRes.ok, false);

    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
        <author><name>Dark Mystery Studio</name></author>
        <entry>
          <yt:videoId>abc123XYZ99</yt:videoId>
          <title>Haunted Mystery #shorts</title>
          <link rel="alternate" href="https://www.youtube.com/shorts/abc123XYZ99"/>
          <published>2026-10-01T12:00:00+00:00</published>
          <media:group>
            <media:description>A chilling urban legend</media:description>
            <media:community><media:statistics views="42000"/></media:community>
          </media:group>
        </entry>
      </feed>`;
    const parsed = parseYouTubeAtomFeed(sampleXml);
    assert.equal(parsed.feedChannelName, 'Dark Mystery Studio');
    assert.equal(parsed.videos.length, 1);
    assert.equal(parsed.videos[0].isShort, true);
    assert.equal(parsed.videos[0].views, 42000);

    const sysPrompt = buildSystemInstruction({
      resolvedMode: 'creative',
      intent: 'youtube growth',
      complexity: 'high',
      includeBrief: false,
      memories: [],
      pastThreads: [],
      customInstructions: '',
      hasSearch: false,
      hasUrls: false,
      hasMaps: false,
      hasPython: false,
      isBookQuery: false,
      isGrowthQuery: true,
      isCreatorQuery: false,
      allowMemoryTag: false,
      youtubeChannelContext: {
        channelTitle: 'Dark Mystery Studio',
        channelUrl: 'https://www.youtube.com/@DarkMysteryStudio',
        coreNiche: 'Supernatural Storytelling',
        subNiches: ['Urban Legends'],
        detectedLanguage: 'Bengali',
        audiencePersona: 'Young horror fans',
        voiceAndHookSignature: 'Whispered tension hooks',
        winningPatterns: ['0-2s visual shock'],
        growthBottlenecks: ['Weak mid-video retention'],
        topRecentTitles: ['Haunted Mystery'],
      },
    });
    assert.match(sysPrompt, /ACTIVE CLONED YOUTUBE CHANNEL ASSISTANT PROFILE/);
    assert.match(sysPrompt, /Dark Mystery Studio/);
  });

  it('validates /api/youtube/clone and /api/youtube/produce inputs cleanly with 400', async () => {
    const emptyClone = await fetch(`${baseUrl}/api/youtube/clone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channelUrl: '' }),
    });
    assert.equal(emptyClone.status, 400);

    const nonYtClone = await fetch(`${baseUrl}/api/youtube/clone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channelUrl: 'https://example.com/@fake' }),
    });
    assert.equal(nonYtClone.status, 400);

    const emptyProduce = await fetch(`${baseUrl}/api/youtube/produce`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'hi', format: 'shorts', promptType: 'video' }),
    });
    assert.equal(emptyProduce.status, 400);
  });
});

