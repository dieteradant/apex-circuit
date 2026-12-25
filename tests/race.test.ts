import { describe, expect, it } from 'vitest'; import { trackById, TRACKS } from '../src/data/tracks'; import { Session } from '../src/race/session'; import { Track } from '../src/track/track'; import { CARS } from '../src/data/cars'; import { performanceRating } from '../src/physics/params'; import { soloLap } from '../scripts/lap';
const run = (s: Session, max: number) => { while (!s.over && s.time < max) { s.step(); s.events.length = 0; } };
const twelve = (seed: number) => new Session({ track: new Track(trackById('alder-park'), false), weather: 'dry', laps: 2, mode: 'race', pits: true, seed, entrants: CARS.filter((c) => { const p = performanceRating(c); return p > 300 && p < 420; }).slice(0, 12).map((car, i) => ({ name: 'D' + i, car, color: '#fff', level: i / 11 })) });
describe('racing', () => {
  it('a 12-car race finishes with every car classified', () => { const s = twelve(3); expect(s.cars.length).toBe(12); run(s, 400); expect(s.cars.every((e) => e.finished)).toBe(true); });
  it('the same seed gives the same race', () => { const a = twelve(9), b = twelve(9); for (let i = 0; i < 120 * 25; i++) { a.step(); b.step(); a.events.length = b.events.length = 0; } expect(a.cars.map((e) => e.progress)).toEqual(b.cars.map((e) => e.progress)); });
  it('better drivers win by driving better, in identical cars', () => { const car = CARS.find((c) => c.id === 'norrvik-85-r')!, t = [0.1, 1].map((level) => { const s = new Session({ track: new Track(trackById('alder-park'), false), weather: 'dry', laps: 2, mode: 'race', pits: false, seed: 2, entrants: [{ name: 'a', car, color: '#fff', level }] }); run(s, 300); return s.cars[0].finishTime; }); expect(t[1]).toBeLessThan(t[0] - 1); });
  it('knows every track by id', () => TRACKS.forEach((t) => expect(trackById(t.id)).toBe(t)));
});

// This car used to weave down the straights in ever wider swings and spend a minute in the grass
it.each([['lorval', false, 1], ['lorval', true, 1], ['col-de-verane', true, 0]] as const)('the 760 hp Hellion holds the road: %s reverse %s wet %s', (id, reverse, wet) => {
  const r = soloLap('stallard-drover-hellion', new Track(trackById(id), reverse), wet, 0.985, 1);
  expect(r.times).toHaveLength(1); expect(r.off).toBeLessThan(3); expect(r.hits).toBe(0); expect(r.resets).toBe(0);
});
