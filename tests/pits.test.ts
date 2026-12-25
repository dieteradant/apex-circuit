import { describe, expect, it } from 'vitest'; import { trackById, TRACKS } from '../src/data/tracks'; import { eventById } from '../src/data/career'; import { eventField } from '../src/race/build'; import { Session } from '../src/race/session'; import { PIT_GAP, PIT_SLIP, PIT_W, Track } from '../src/track/track'; import { wrap } from '../src/core/math'; import { shouldStop } from '../src/ai/strategy'; import { fieldRace } from '../scripts/contacts'; import { stopsIn } from '../scripts/pits';

describe('pit stops', () => {
  it('no wall stands in a pit lane', () => { for (const d of TRACKS) for (const r of [false, true]) { const t = new Track(d, r), n = Math.round(wrap(t.pit.to - t.pit.from, t.length) / t.ds), a = Math.round(t.pit.from / t.ds); for (let q = 0; q <= n; q++) { const i = (a + q) % t.n; expect((t.pit.side > 0 ? t.barL : t.barR)[i] - t.half[i], `${t.key} ${q}`).toBeGreaterThan(PIT_GAP + PIT_W); } expect(n * t.ds).toBeGreaterThan(PIT_SLIP * 5); } });
  // Hoshino Bay has a hairpin just before the lane; both ways round used to have a wall across its mouth
  it.each([[5, 'Hoshino Bay'], [12, 'Costa Serrada reversed']])('a whole field stops at once and gets away again: layout %i, %s', (k, _name) => {
    const { s } = fieldRace(k, 1); s.def.pits = true; const r = stopsIn(s);
    expect(r).toMatchObject({ called: 12, stops: 12, finished: 12, resets: 0, walls: 0 }); expect(r.touches).toBeLessThan(8); expect(r.longest).toBeLessThan(100);
  });
  it('rivals change tyres in the endurance race and race on', () => {
    const e = eventById('lorval-endurance'), s = new Session({ track: new Track(trackById('lorval'), false), weather: 'dry', laps: e.rounds[0].laps, mode: 'race', pits: true, wearScale: e.wear, seed: 1, entrants: eventField(e, 1, 1).slice(0, 5) });
    while (!s.over && s.time < 900) { s.step(); s.events.length = 0; }
    for (const c of s.cars) { expect(c.finished).toBe(true); expect(c.pitStops).toBe(1); expect(c.laps[3]).toBeLessThan(c.laps[0]); expect(c.driver.pit).toBeNull(); }
  });
  it('stops only when it pays', () => {
    expect(shouldStop(0.65, 0.33, 2, 130, 35)).toBe(true);    // two laps to go on tyres that will not last
    expect(shouldStop(0.65, 0.33, 0, 130, 35)).toBe(false);   // last lap
    expect(shouldStop(0.03, 0.015, 8, 130, 35)).toBe(false);  // an ordinary race
    expect(shouldStop(0.33, 0.33, 3, 130, 35)).toBe(false);   // too soon: next lap is better
  });
});
