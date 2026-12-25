// Do rivals make clean pit stops? Usage: pits.mjs <part> <parts> [seeds] [mix]. Every car (or, with mix, every other car) is called in at the end of lap one, on all 16 layouts.
import { Session } from '../src/race/session';
import { loopDelta, wrap } from '../src/core/math';
import { fieldRace } from './contacts';

export interface Stops { called: number; stops: number; touches: number; hard: number; walls: number; grass: number; resets: number; finished: number; miss: number; longest: number }
/** Runs a race in which the chosen cars are called in at the end of the first lap. */
export function stopsIn(s: Session, who = (_i: number) => true, max = 900): Stops {
  const r: Stops = { called: 0, stops: 0, touches: 0, hard: 0, walls: 0, grass: 0, resets: 0, finished: 0, miss: 0, longest: 0 }, t = s.track, L = t.length, last = new Map<number, number>(), wall = new Map<number, number>(), since = new Map<number, number>();
  const busy = (e: Session['cars'][number]) => !!e.driver.pit;
  while (!s.over && s.time < max) {
    for (const e of s.cars) if (who(e.index) && !e.driver.pit && !e.pitStops && !e.finished && e.lap === 0 && e.progress > 0 && wrap(t.pit.from - e.r.s, L) < 450 && e.progress > L * 0.3) {
      e.driver.comeIn(s.boxOf(e)); r.called++; since.set(e.index, s.time); for (const w of e.v.wheels) w.wear = Math.max(w.wear, 0.05);
    }
    s.step();
    for (const q of s.events) {
      if (q.type === 'pit') { r.stops++; r.miss = Math.max(r.miss, Math.abs(loopDelta(q.e.r.s, q.e.driver.pit?.box ?? q.e.r.s, L))); }
      if (q.type === 'contact' && (busy(q.a) || busy(q.b))) { const id = q.a.index * 64 + q.b.index; if (s.time - (last.get(id) ?? -9) > 1) { r.touches++; if (q.speed > 1.5) r.hard++; } last.set(id, s.time); }
      if (q.type === 'hit' && busy(q.e) && s.time - (wall.get(q.e.index) ?? -9) > 1 && !s.events.some((c) => c.type === 'contact' && (c.a === q.e || c.b === q.e))) { r.walls++; wall.set(q.e.index, s.time); }
    }
    s.events.length = 0;
    for (const e of s.cars) { if (busy(e)) { if (e.offTime > 0) r.grass += 1 / 120; r.longest = Math.max(r.longest, s.time - since.get(e.index)!); } if (e.resetT > 2.495) r.resets++; }
  }
  r.finished = s.cars.filter((e) => e.finished).length; return r;
}
if (process.argv[1]?.includes('pits')) {
  const [, , part = '0', parts = '1', seeds = '1', mix = ''] = process.argv;
  for (const seed of seeds.split(',').map(Number)) for (let k = 0; k < 16; k++) if (k % +parts === +part) {
    const { name, s } = fieldRace(k, seed); s.def.pits = true; const r = stopsIn(s, mix ? (i) => i % 2 === 0 : undefined);
    console.log(name.padEnd(36), 'seed', seed, Object.entries(r).map(([a, b]) => `${a} ${+b.toFixed(1)}`).join('  '));
  }
}
