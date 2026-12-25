import { describe, expect, it } from 'vitest'; import { EVENTS } from '../src/data/career'; import { trackById } from '../src/data/tracks'; import { eventField } from '../src/race/build'; import { Session } from '../src/race/session'; import { Track } from '../src/track/track';
const run = (s: Session, max: number) => { while (!s.over && s.time < max) { s.step(); s.events.length = 0; } };
describe('career events', () => {
  it.each([0, 1, 2])('a tier %i event runs to the flag', (tier) => { const e = EVENTS.filter((q) => q.tier === tier).sort((a, b) => a.rounds[0].laps - b.rounds[0].laps)[0], r = e.rounds[0], [id, rev] = r.track.split(':'); const s = new Session({ track: new Track(trackById(id), !!rev), weather: r.weather ?? 'dry', laps: 1, mode: 'race', pits: true, seed: 1, entrants: eventField(e, 1, 1) }); run(s, 500); expect(s.cars.filter((q) => q.finished).length).toBe(s.cars.length); });
});
