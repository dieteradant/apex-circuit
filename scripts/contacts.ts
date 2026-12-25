// How often rivals touch, how hard and where. Usage: contacts.mjs <part> <parts> [seeds], BLIND=1 makes one mid-grid car ignore the others
// A touch is one spell of contact between two cars; spells less than a second apart count once.
import { Session, type Entrant } from '../src/race/session';
import { buildField } from '../src/race/build';
import { CARS } from '../src/data/cars';
import { TRACKS } from '../src/data/tracks';
import { performanceRating } from '../src/physics/params';
import { Track } from '../src/track/track';
import { loopDelta } from '../src/core/math';

export interface Contacts { touches: number; hard: number; rear: number; side: number; start: number; corner: number; worst: number; carKm: number; resets: number; off: number; finished: number; cars: number; passes: number; time: number; walls: number; blind: number }
/** Runs a race to the flag and counts the touches in it. */
export function contactsIn(s: Session, max = 900, blind = -1): Contacts {
  if (blind >= 0) { const d = s.cars[blind].driver, drive = d.update.bind(d); d.update = (dt, _others, self, time) => drive(dt, [], self, time); } // a driver who looks at nobody
  const L = s.track.length, open = new Map<number, { last: number; peak: number }>(), n = s.cars.length;
  const r: Contacts = { touches: 0, hard: 0, rear: 0, side: 0, start: 0, corner: 0, worst: 0, carKm: 0, resets: 0, off: 0, finished: 0, cars: n, passes: 0, time: 0, walls: 0, blind: 0 };
  const ahead = new Map<number, boolean>(), wall = new Array(n).fill(-9);
  const close = (c: { peak: number }) => { if (c.peak > 1.5) r.hard++; r.worst = Math.max(r.worst, c.peak); };
  while (!s.over && s.time < max) {
    s.step(); const touched = new Set<Entrant>();
    for (const e of s.events) {
      if (e.type === 'contact') {
        touched.add(e.a); touched.add(e.b);
        const id = e.a.index * 64 + e.b.index, was = open.get(id);
        if (was && s.time - was.last < 1) { was.last = s.time; was.peak = Math.max(was.peak, e.speed); continue; }
        if (was) close(was);
        open.set(id, { last: s.time, peak: e.speed }); r.touches++; if (e.a.index === blind || e.b.index === blind) r.blind++;
        const lat = Math.abs(e.a.r.d - e.b.r.d), over = e.a.v.p.halfW + e.b.v.p.halfW - lat, len = e.a.v.p.halfL + e.b.v.p.halfL - Math.abs(loopDelta(e.a.r.s, e.b.r.s, L));
        if (len < over) r.rear++; else r.side++;
        if (s.time < 20) r.start++;
        if (Math.abs(s.track.lineK[e.a.v.hit.i]) > 0.004) r.corner++;
      }
    }
    for (const e of s.events) if (e.type === 'hit' && !touched.has(e.e)) { if (s.time - wall[e.e.index] > 1) r.walls++; wall[e.e.index] = s.time; }
    s.events.length = 0;
    for (const e of s.cars) { if (e.resetT > 2.495) r.resets++; if (e.offTime > 0) r.off += 1 / 120; }
    if (Math.round(s.clock * 120) % 30 === 0 && s.time > 20) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = s.cars[i], b = s.cars[j]; if (a.finished || b.finished) continue;
      const g = a.progress - b.progress; if (Math.abs(g) < 6) continue; // a pass counts once the cars are clear of each other
      const id = i * 64 + j, now = g > 0; if (ahead.has(id) && ahead.get(id) !== now) r.passes++; ahead.set(id, now);
    }
  }
  for (const c of open.values()) close(c);
  r.finished = s.cars.filter((e) => e.finished).length; r.carKm = s.cars.reduce((a, e) => a + e.progress / 1000, 0);
  r.time = s.cars.reduce((a, e) => a + (e.finished ? e.finishTime : max), 0) / n;
  return r;
}
/** The field a player meets: mixed cars near one rating, built the way the game builds them. */
export function fieldRace(k: number, seed: number, laps = 2) {
  const def = TRACKS[k % TRACKS.length], rev = Math.floor(k / TRACKS.length) % 2 === 1, wet = (k + seed) % 3 === 2;
  const lo = [300, 420, 540, 660][(k + seed) % 4], level = [0.25, 0.5, 0.75, 0.95][(k * 3 + seed) % 4];
  const pool = CARS.filter((c) => { const p = performanceRating(c); return p > lo - 60 && p < lo + 90; });
  const entrants = buildField({ pool, field: [lo, lo + 70], level, rivals: 12, seed: seed * 100 + k });
  return { name: `${def.id}${rev ? ':r' : ''} ${wet ? 'wet' : 'dry'} pr${lo} lvl${level}`, s: new Session({ track: new Track(def, rev), weather: wet ? 'wet' : 'dry', laps, mode: 'race', pits: false, seed, entrants }) };
}
if (process.argv[1]?.includes('contacts')) {
  const [, , part = '0', parts = '1', seeds = '1'] = process.argv;
  for (const seed of seeds.split(',').map(Number)) for (let k = 0; k < 16; k++) if (k % +parts === +part) {
    const { name, s } = fieldRace(k, seed); console.log(JSON.stringify({ name, seed, ...contactsIn(s, 900, process.env.BLIND ? 7 : -1) }));
  }
}
