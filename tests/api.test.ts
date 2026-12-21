import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createClavionApp } from '../server.ts';
import { setClavionDbPath } from '../server/store/biStore.ts';

let server: Server;
let baseUrl = '';

before(async () => {
  setClavionDbPath(':memory:');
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

  it('allows any file attachment including video/mp4 and svg', async () => {
    const res = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Analyze this file',
        attachments: [
          {
            name: 'media.mp4',
            mimeType: 'video/mp4',
            size: 120,
            dataBase64: Buffer.from('fake video data').toString('base64'),
          },
        ],
      }),
    });
    assert.equal(res.status, 200);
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

  it('rejects more than 50 attachments per message', async () => {
    const attachments = Array.from({ length: 51 }, (_, i) => ({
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
    assert.match(body.error, /Maximum 50 attachments/);
  });

  it('rejects single binary attachment exceeding 25 MB', async () => {
    const res = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Inspect huge PDF',
        attachments: [
          {
            name: 'huge.pdf',
            mimeType: 'application/pdf',
            size: 28_000_000,
            dataBase64: 'AAAA',
          },
        ],
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /25 MB file size limit/);
  });

  it('rejects combined binary attachments exceeding 250 MB', async () => {
    const attachments = Array.from({ length: 11 }, (_, i) => ({
      name: `file-${i}.bin`,
      mimeType: 'application/octet-stream',
      size: 24_000_000, // 11 * 24MB = 264MB > 250MB
      dataBase64: 'AAAA',
    }));
    const res = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Inspect multiple files',
        attachments,
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /250 MB request limit/);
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

  it('splits 10,000+ word scripts cleanly on sentence boundaries and stitches multi-part WAV into valid MP3', async () => {
    const { concatWavBuffers, convertWavToMp3Buffer, splitTextIntoTtsChunks } = await import(
      '../server/ai/audioCodec.ts'
    );

    // Build a >10,000 word multilingual (English + Bengali দাড়ি) script
    const unitSentence =
      'ক্লাভিওন এআই এখন আনলিমিটেড টেক্সট টু স্পিচ সাপোর্ট করে। Clavion AI processes long scripts seamlessly without truncation. ';
    const hugeScript = unitSentence.repeat(680); // ~10,880 words
    const wordCount = hugeScript.trim().split(/\s+/).length;
    assert.ok(wordCount >= 10000, `Expected >= 10000 words, got ${wordCount}`);

    const chunks = splitTextIntoTtsChunks(hugeScript, 3000);
    assert.ok(chunks.length >= 20);
    for (const c of chunks) {
      assert.ok(c.length <= 3000 && c.length > 0);
    }

    // Create two 24kHz WAV clips and stitch them seamlessly
    const makeToneWav = (freq: number) => {
      const sampleRate = 24000;
      const numSamples = 1200;
      const dataBytes = numSamples * 2;
      const buf = Buffer.alloc(44 + dataBytes);
      buf.write('RIFF', 0);
      buf.writeUInt32LE(36 + dataBytes, 4);
      buf.write('WAVE', 8);
      buf.write('fmt ', 12);
      buf.writeUInt32LE(16, 16);
      buf.writeUInt16LE(1, 20);
      buf.writeUInt16LE(1, 22);
      buf.writeUInt32LE(sampleRate, 24);
      buf.writeUInt32LE(sampleRate * 2, 28);
      buf.writeUInt16LE(2, 32);
      buf.writeUInt16LE(16, 34);
      buf.write('data', 36);
      buf.writeUInt32LE(dataBytes, 40);
      for (let i = 0; i < numSamples; i += 1) {
        buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / sampleRate) * 7000), 44 + i * 2);
      }
      return buf;
    };

    const stitched = concatWavBuffers([makeToneWav(440), makeToneWav(660)], 100);
    assert.equal(stitched.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.ok(stitched.length > 44 + 4800);

    const mp3 = await convertWavToMp3Buffer(stitched);
    assert.equal(mp3.mimeType, 'audio/mpeg');
    assert.equal(mp3.format, 'mp3');
    assert.ok(mp3.buffer.length > 200);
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

  it('validates /api/video/edit rejects missing or short script with 400', async () => {
    const res = await fetch(`${baseUrl}/api/video/edit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ script: 'hi' }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /Provide a valid script/);
  });

  it('exposes /api/apex/health, /api/apex/heal, /api/apex/safety-audit, /api/apex/memory-search, and /api/apex/predict cleanly', async () => {
    const healthRes = await fetch(`${baseUrl}/api/apex/health`);
    assert.equal(healthRes.status, 200);
    const healthData = (await healthRes.json()) as { overallStatus: string; circuits: unknown[] };
    assert.ok(Array.isArray(healthData.circuits) && healthData.circuits.length >= 1);

    const healRes = await fetch(`${baseUrl}/api/apex/heal`, { method: 'POST' });
    assert.equal(healRes.status, 200);
    const healData = (await healRes.json()) as { healed: boolean };
    assert.equal(healData.healed, true);

    const safetyRes = await fetch(`${baseUrl}/api/apex/safety-audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: 'My test SSN is 123-45-6789 for verification' }),
    });
    assert.equal(safetyRes.status, 200);
    const safetyData = (await safetyRes.json()) as {
      safe: boolean;
      piiDetected: string[];
      redactedText: string;
    };
    assert.equal(safetyData.safe, true);
    assert.ok(safetyData.piiDetected.includes('SSN Pattern'));
    assert.match(safetyData.redactedText, /\[REDACTED_SSN\]/);

    const memRes = await fetch(`${baseUrl}/api/apex/memory-search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: 'video editing voiceover transitions',
        memories: [
          { content: 'User produces cinematic YouTube documentaries with whip-pan cuts', category: 'project' },
          { content: 'User likes tea without sugar', category: 'preference' },
        ],
      }),
    });
    assert.equal(memRes.status, 200);
    const memData = (await memRes.json()) as { hits: Array<{ content: string }> };
    assert.match(memData.hits[0]?.content || '', /YouTube documentaries/);

    const badSolveRes = await fetch(`${baseUrl}/api/apex/solve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problem: 'hi' }),
    });
    assert.equal(badSolveRes.status, 400);
  });

  it('serves HyperFrames presets/compile endpoints and PWA manifest + Android TWA assetlinks', async () => {
    const presetsRes = await fetch(`${baseUrl}/api/video/hyperframes/presets`);
    assert.equal(presetsRes.status, 200);
    const presets = (await presetsRes.json()) as {
      colorPresets: Array<{ id: string }>;
      vfxNodes: Array<{ id: string }>;
    };
    assert.ok(presets.colorPresets.length >= 10);
    assert.ok(presets.vfxNodes.length >= 4);

    const compileRes = await fetch(`${baseUrl}/api/video/hyperframes/compile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gradingPreset: 'warm-daylight',
        vfxId: 'noise',
        project: {
          projectTitle: 'API Test Film',
          totalEstimatedDuration: '00:08',
          aspectRatio: '9:16 (Shorts)',
          styleVibe: 'Cinematic',
          audioDuckingNote: '-16dB',
          scenes: [
            {
              sceneNumber: 1,
              timecode: '00:00 - 00:04',
              assetType: 'image',
              assetName: 'shot1.png',
              scriptSnippet: 'Scene one line',
              voiceoverCue: 'Hook',
              selectedTransition: 'Whip Pan',
              selectedEffect: 'Ken Burns',
              colorGrade: 'warm-daylight',
              motionInstruction: 'Scale 1.0 -> 1.1',
            },
          ],
          appliedFreeEffects: ['Ken Burns'],
          appliedTransitions: ['Whip Pan'],
          exportFormats: ['HTML5'],
          renderedMarkdownScript: 'Scene one line',
        },
      }),
    });
    assert.equal(compileRes.status, 200);
    const compiled = (await compileRes.json()) as {
      hyperframesHtml: string;
      hyperframesStats: { resolution: string; gradingPreset: string };
    };
    assert.match(compiled.hyperframesHtml, /data-color-grading=/);
    assert.equal(compiled.hyperframesStats.resolution, '720x1280 (9:16)');
    assert.equal(compiled.hyperframesStats.gradingPreset, 'warm-daylight');

    const assetlinksRes = await fetch(`${baseUrl}/.well-known/assetlinks.json`);
    assert.equal(assetlinksRes.status, 200);
    const assetlinks = (await assetlinksRes.json()) as Array<{
      relation: string[];
      target: { namespace: string; package_name: string };
    }>;
    assert.equal(assetlinks[0]?.target.namespace, 'android_app');

    const manifestRes = await fetch(`${baseUrl}/manifest.json`);
    assert.equal(manifestRes.status, 200);
    const manifest = (await manifestRes.json()) as { short_name: string; display: string };
    assert.equal(manifest.short_name, 'Clavion');
    assert.equal(manifest.display, 'standalone');
  });

  it('serves /api/app/apk-status, protects admin APK endpoints, and streams uploaded APK files cleanly', async () => {
    const {
      isValidSafeApkUrl,
      validateApkBuffer,
      saveUploadedApkBuffer,
      removeUploadedApkFile,
    } = await import('../server/store/apkDistribution.ts');

    // URL validation rejects private/localhost SSRF and accepts HTTPS release links
    assert.equal(isValidSafeApkUrl('https://github.com/ssratul100-ops/Clavion-AI/releases/download/v1/Clavion-AI.apk'), true);
    assert.equal(isValidSafeApkUrl('http://127.0.0.1:8080/test.apk'), false);
    assert.equal(isValidSafeApkUrl('javascript:alert(1)'), false);

    // Rejects non-APK/non-ZIP payloads and small fake ZIP stubs without AndroidManifest.xml
    const invalidCheck = validateApkBuffer(Buffer.from('not-an-apk-binary'));
    assert.equal(invalidCheck.ok, false);
    const tinyStub = Buffer.alloc(512, 0);
    tinyStub[0] = 0x50;
    tinyStub[1] = 0x4b;
    tinyStub[2] = 0x03;
    tinyStub[3] = 0x04;
    assert.equal(validateApkBuffer(tinyStub).ok, false);

    // Public status endpoint works for all visitors and does not serve broken stubs
    const statusRes = await fetch(`${baseUrl}/api/app/apk-status`);
    assert.equal(statusRes.status, 200);
    const statusData = (await statusRes.json()) as { available: boolean; fileName: string; source: string };
    assert.equal(statusData.fileName, 'Clavion-AI.apk');
    assert.equal(statusData.available, false);
    assert.equal(statusData.source, 'none');

    // Admin upload/url endpoints enforce RBAC
    const unauthUpload = await fetch(`${baseUrl}/api/admin/apk/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'Clavion-AI.apk', base64Data: 'UEs=', reason: 'test', confirm: true }),
    });
    assert.equal(unauthUpload.status, 401);

    const unauthUrl = await fetch(`${baseUrl}/api/admin/apk/url`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ downloadUrl: 'https://example.com/app.apk', reason: 'test', confirm: true }),
    });
    assert.equal(unauthUrl.status, 401);

    // Simulate owner uploading a valid ZIP/APK buffer (>=64KB with AndroidManifest.xml) and verify streaming + cleanup
    const validApk = Buffer.alloc(70 * 1024, 0);
    validApk[0] = 0x50; // P
    validApk[1] = 0x4b; // K
    validApk[2] = 0x03;
    validApk[3] = 0x04;
    Buffer.from('AndroidManifest.xml', 'utf8').copy(validApk, 30);
    try {
      const savedStatus = saveUploadedApkBuffer(validApk);
      assert.equal(savedStatus.available, true);
      assert.equal(savedStatus.source, 'uploaded');
      assert.equal(savedStatus.downloadUrl, '/downloads/clavion-ai.apk');

      const dlRes = await fetch(`${baseUrl}/downloads/clavion-ai.apk`);
      assert.equal(dlRes.status, 200);
      assert.match(dlRes.headers.get('content-type') || '', /application\/vnd\.android\.package-archive/);
      assert.match(dlRes.headers.get('content-disposition') || '', /Clavion-AI\.apk/);
    } finally {
      removeUploadedApkFile();
    }
  });

  it('validates /api/autopilot/council/stream and /api/autopilot/factory/stream inputs cleanly', async () => {
    const shortCouncil = await fetch(`${baseUrl}/api/autopilot/council/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'hi' }),
    });
    assert.equal(shortCouncil.status, 400);
    const councilErr = (await shortCouncil.json()) as { error: string };
    assert.match(councilErr.error, /between 4 and 16,000/);

    const shortFactory = await fetch(`${baseUrl}/api/autopilot/factory/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goal: 'no' }),
    });
    assert.equal(shortFactory.status, 400);
    const factoryErr = (await shortFactory.json()) as { error: string };
    assert.match(factoryErr.error, /4 to 8,000/);
  });
});

