import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getEventsByMonth,
  resolveActiveSeasonalEvent,
  SEASONAL_EVENTS,
} from '../src/data/seasonalEvents.ts';

describe('Seasonal Events & 36 Animated Themes', () => {
  it('provides exactly 36 distinct themes across all 12 calendar months (3 per month)', () => {
    assert.equal(SEASONAL_EVENTS.length, 36);

    const uniqueIds = new Set(SEASONAL_EVENTS.map((ev) => ev.id));
    assert.equal(uniqueIds.size, 36);

    const months = getEventsByMonth();
    assert.equal(months.length, 12);
    for (let m = 1; m <= 12; m++) {
      const group = months.find((g) => g.month === m);
      assert.ok(group, `Month ${m} should exist`);
      assert.equal(group.events.length, 3, `Month ${m} should have exactly 3 themes`);
    }
  });

  it('excludes Christmas clichés and defaults late December to Snowfall', () => {
    for (const ev of SEASONAL_EVENTS) {
      assert.equal(ev.title.toLowerCase().includes('christmas'), false);
      assert.equal(ev.shortLabel.toLowerCase().includes('christmas'), false);
      assert.equal(ev.wish.toLowerCase().includes('christmas'), false);
    }

    const dec24 = resolveActiveSeasonalEvent(new Date('2026-12-24T12:00:00Z'));
    assert.equal(dec24.effect, 'snowfall');
    assert.equal(dec24.ledgeStyle, 'snow_drift');
    assert.equal(dec24.buttonCharm, 'knit_beanie');
    assert.equal(dec24.title.toLowerCase().includes('snowfall'), true);
  });

  it('equips every single one of the 36 themes with companion mascot, ledge trim, and button charm', () => {
    for (const ev of SEASONAL_EVENTS) {
      assert.ok(ev.mascot.length > 0);
      assert.ok(ev.mascotLabel.length > 0);
      assert.ok(ev.ledgeStyle.length > 0);
      assert.ok(ev.buttonCharm.length > 0);
      assert.ok(ev.burstPalette.length >= 3);
    }
  });
});
