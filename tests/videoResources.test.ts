import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FFMPEG_RECIPES } from '../src/data/ffmpegRecipes.ts';
import { FREE_VIDEO_RESOURCES, VIDEO_RESOURCE_CATEGORIES } from '../src/data/videoResources.ts';
import {
  formatAsSrt,
  formatAsVtt,
  formatTimecode,
  generateSubtitleCues,
} from '../src/lib/subtitleTools.ts';

describe('Video Editing Resources, FFmpeg Recipes & Subtitle Tools', () => {
  it('contains unique, verified HTTPS video editing resources across every category', () => {
    assert.ok(FREE_VIDEO_RESOURCES.length >= 60, `Expected >= 60 resources, got ${FREE_VIDEO_RESOURCES.length}`);
    const ids = new Set<string>();
    const coveredCategories = new Set<string>();

    for (const item of FREE_VIDEO_RESOURCES) {
      assert.ok(!ids.has(item.id), `Duplicate resource id: ${item.id}`);
      ids.add(item.id);
      assert.ok(item.url.startsWith('https://'), `Invalid URL for ${item.name}: ${item.url}`);
      assert.ok(!item.url.includes('bbcrecordingsarchive'), 'Outdated BBC SFX domain must not be present');
      assert.ok(item.license.trim().length > 0, `Missing license for ${item.name}`);
      assert.ok(item.description.trim().length > 10, `Short description for ${item.name}`);
      coveredCategories.add(item.category);
    }

    for (const category of VIDEO_RESOURCE_CATEGORIES) {
      assert.ok(coveredCategories.has(category), `Missing coverage for category: ${category}`);
    }
  });

  it('builds valid customizable FFmpeg recipes with filter path escaping and HEVC CRF scaling', () => {
    assert.ok(FFMPEG_RECIPES.length >= 15);
    const sample = {
      input: 'raw_clip.mp4',
      output: 'final_out.mp4',
      start: '00:00:03',
      duration: '15',
      crf: '18',
      subFile: "C:\\Users\\editor\\bn's subs.srt",
      lutFile: 'C:\\luts\\film.cube',
      musicFile: 'bed.mp3',
    };

    for (const recipe of FFMPEG_RECIPES) {
      const cmd = recipe.build(sample);
      assert.ok(cmd.startsWith('ffmpeg '), `Recipe ${recipe.id} should start with ffmpeg`);
      assert.ok(!cmd.includes('undefined'), `Recipe ${recipe.id} leaked undefined`);
    }

    const burn = FFMPEG_RECIPES.find((r) => r.id === 'burn-subtitles')!.build(sample);
    assert.ok(burn.includes('C\\:/Users/editor/bn\\\'s subs.srt'), `Expected escaped Windows path, got: ${burn}`);

    const hevc = FFMPEG_RECIPES.find((r) => r.id === 'tiny-h265')!.build(sample);
    assert.ok(hevc.includes('-crf 23'), `Expected H.265 CRF+5 (23), got: ${hevc}`);
    assert.ok(hevc.includes('-pix_fmt yuv420p'), `Expected yuv420p in HEVC recipe`);
  });

  it('generates valid SRT/VTT timecodes without millisecond overflow or NaN bugs', () => {
    assert.equal(formatTimecode(1.9999, ','), '00:00:02,000');
    assert.equal(formatTimecode(59.9996, ','), '00:01:00,000');
    assert.equal(formatTimecode(3599.9999, '.'), '01:00:00.000');
    assert.equal(formatTimecode(NaN, ','), '00:00:00,000');
    assert.equal(formatTimecode(-5, ','), '00:00:00,000');

    const cues = generateSubtitleCues(
      'আজকের ভিডিওতে আমরা দেখবো কীভাবে ফ্রি টুল দিয়ে প্রো লেভেলের এডিটিং করা যায়। Let us dive right in!',
      { wpm: 150, maxCharsPerLine: 42, maxLinesPerCue: 2, offsetSec: 1 },
    );

    assert.ok(cues.length >= 2, `Expected at least 2 cues, got ${cues.length}`);
    assert.ok(cues[0].startSec >= 1);
    assert.ok(cues[0].endSec > cues[0].startSec);

    const srt = formatAsSrt(cues);
    assert.match(srt, /1\n\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}\n/);

    const vtt = formatAsVtt(cues);
    assert.ok(vtt.startsWith('WEBVTT\n\n'));
    assert.match(vtt, /\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}/);
  });
});
