import type { TimeOfDay, Weather } from './types';
import times from './licenceTimes.json';

export interface LicenceTest {
  id: string; licence: 'C' | 'B' | 'A' | 'S'; name: string; brief: string; tip: string; car: string; track: string; from: number; to: number; speed: number; stopZone?: [number, number]; weather?: Weather; time?: TimeOfDay;
}
const T = (id: string, name: string, brief: string, tip: string, car: string, track: string, from: number, to: number, speed: number, x: Partial<LicenceTest> = {}): LicenceTest => ({ id, licence: id[0].toUpperCase() as 'C', name, brief, tip, car, track, from, to, speed, ...x });
/** from and to are metres from the start line. Speed is the entry speed in m/s. */
export const TESTS: LicenceTest[] = [
  T('c1', 'Go and stop', 'From rest, accelerate and stop with the nose inside the box.', 'Full throttle, then full brake when the counter reads about 32 m.', 'daon-nabi', 'redstone', 1245, 1505, 0, { stopZone: [190, 200] }),
  T('c2', 'The first corner', 'Take the opening left at Alder Park.', 'Brake in a straight line, turn in late, and let the car run out to the kerb.', 'auvrel-piaf-1-2', 'alder-park', 40, 490, 24),
  T('c3', 'Hairpin', 'Slow in, fast out. Keep at least one wheel on the road.', 'Front-wheel drive pushes wide if you open the throttle too early.', 'wrenfield-finch', 'alder-park', 965, 1260, 24),
  T('c4', 'Linked corners', 'A left, a right and a left without a pause.', 'Give up a little speed in the first to be in the right place for the last.', 'zelenka-130-r', 'alder-park', 180, 1000, 24),
  T('c5', 'One clean lap', 'A full lap of Alder Park.', 'Everything from the first four tests, in order.', 'daon-hwasal-2-0', 'alder-park', 1790, 1790, 30),
  T('b1', 'Braking from speed', 'Arrive at 160 km/h and stop with the nose inside the box.', 'Squeeze the brake to the floor and let the ABS work.', 'reinhalt-r20', 'redstone', 60, 400, 45, { stopZone: [168, 177] }),
  T('b2', 'City blocks', 'Three right angles between concrete walls.', 'Use all of the road, but only the road.', 'shirogane-kaze', 'hoshino-bay', 300, 860, 26),
  T('b3', 'Standing water', 'The first two corners at Tessenhof, in the rain.', 'Grip falls by about a quarter. Brake earlier than feels natural.', 'norrvik-85-r', 'tessenhof', 160, 860, 28, { weather: 'wet' }),
  T('b4', 'Mind the throttle', 'Rear-wheel drive and a large engine through the middle sector.', 'Straighten the wheel before you ask for all of it.', 'stallard-drover-302', 'tessenhof', 1740, 2560, 26),
  T('b5', 'Tessenhof, complete', 'A full lap of the technical circuit.', 'The lap is won in the slow corners.', 'wrenfield-linnet', 'tessenhof', 3080, 3080, 30),
  T('a1', 'Commitment', 'Fast sweepers above the sea.', 'A small lift settles the nose better than the brake does.', 'reinhalt-r35', 'costa-serrada', 240, 1260, 38),
  T('a2', 'Stacked hairpins', 'The climb out of the valley.', 'Short bursts, hard stops. Use second gear.', 'shirogane-hibari-r', 'col-de-verane', 560, 1610, 28),
  T('a3', 'Blind crests', 'Through the trees at Järnskog.', 'The car goes light over the top. Be straight before you get there.', 'shirogane-raiden-gt', 'jarnskog', 1100, 2440, 36),
  T('a4', 'Emergency stop', 'Arrive at 200 km/h on a wet road and stop with the nose inside the box.', 'Rain makes the distance longer, not the technique different.', 'daon-taeyang-3-3t', 'redstone', 20, 500, 55, { stopZone: [262, 272], weather: 'wet' }),
  T('a5', 'Costa Serrada, complete', 'A full lap of the coast road.', 'Look for the exit wall early.', 'wrenfield-peregrine', 'costa-serrada', 2880, 2880, 36),
  T('s1', 'The end of the straight', 'From flat out into the chicane that ends Lorval’s back straight.', 'Pick a marker and trust it.', 'torvani-falchetto', 'lorval', 4900, 6100, 62),
  T('s2', 'Wet neon', 'Four corners of the city, at night, in the rain.', 'Four driven wheels pull you out. They do not help you stop.', 'shirogane-raiden-gt-x', 'hoshino-bay', 1240, 2120, 28, { weather: 'wet', time: 'night' }),
  T('s3', 'The descent', 'Down from the pass with 700 horsepower behind you.', 'Downhill, the front tyres do nearly all the braking.', 'wrenfield-osprey', 'col-de-verane', 2130, 3640, 34),
  T('s4', 'Slicks and wings', 'A GT car through the heart of Tessenhof.', 'Downforce means the fast corners are faster than you think.', 'reinhalt-elf-pokal', 'tessenhof', 1160, 2560, 40),
  T('s5', 'Lorval, complete', 'Eight kilometres in a prototype.', 'Long laps are lost one small mistake at a time.', 'wrenfield-wr-9', 'lorval', 8200, 8200, 70),
];
export const LICENCES = ['C', 'B', 'A', 'S'] as const; export type LicenceId = (typeof LICENCES)[number];
export const testsFor = (l: string) => TESTS.filter((t) => t.licence === l);
/** Gold, silver, bronze in seconds. Measured by scripts/licences.ts from laps driven by the game's own AI. */
export const targets = (id: string): [number, number, number] => (times as unknown as Record<string, number[]>)[id] as [number, number, number];
export const medalFor = (id: string, t: number) => { const [g, s, b] = targets(id); return t <= g ? 3 : t <= s ? 2 : t <= b ? 1 : 0; };
export const MEDALS = ['No medal', 'Bronze', 'Silver', 'Gold'] as const;
export const MEDAL_PAY: Record<LicenceId, [number, number, number, number]> = { C: [0, 200, 400, 800], B: [0, 600, 1200, 2400], A: [0, 1800, 3600, 7200], S: [0, 5000, 10000, 20000] };
