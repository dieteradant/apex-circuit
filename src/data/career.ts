import type { CarClass, CarSpec, Drivetrain, EngineType, TimeOfDay, Weather } from './types';
import { makerById } from './makers';
import { TRACKS, trackById } from './tracks';

export interface Rules { maxPR: number; cls?: CarClass[]; drive?: Drivetrain[]; country?: string; region?: string; maker?: string; engine?: EngineType[]; asp?: CarSpec['aspiration'][]; minYear?: number; maxYear?: number; maxWeight?: number }
export interface Round { track: string; laps: number; weather?: Weather; time?: TimeOfDay }
export interface CareerEvent {
  id: string; tier: number; name: string; blurb: string; rounds: Round[]; rules: Rules;
  /** Rating range the rivals are drawn from, and how good their drivers are before the difficulty setting. */
  field: [number, number]; level: number; rivals: number; pits?: boolean; wear?: number; prizeCar?: string;
}
export const TIERS = [
  { name: 'Clubman', licence: 'C', wins: 0, blurb: 'Cheap cars, short races, close walls.' },
  { name: 'Regional', licence: 'B', wins: 3, blurb: 'Themed grids and the first real power.' },
  { name: 'National', licence: 'A', wins: 4, blurb: 'Longer races against drivers who defend.' },
  { name: 'International', licence: 'S', wins: 4, blurb: 'Supercars and touring cars on the big circuits.' },
  { name: 'World', licence: 'S', wins: 5, blurb: 'GT machinery, prototypes and pit stops.' },
] as const;

const E: CareerEvent[] = [];
type Extra = Partial<Omit<CareerEvent, 'rules'>> & Partial<Rules> & { weather?: Weather; time?: TimeOfDay };
let tier = 0;
function ev(id: string, name: string, track: string, laps: number, maxPR: number, blurb: string, x: Extra = {}) {
  const { weather, time, field, level, rivals, pits, wear, rounds, prizeCar, ...rules } = x;
  E.push({ id, tier, name, blurb, rounds: rounds ?? [{ track, laps, weather, time }], rules: { ...rules, maxPR }, field: field ?? [maxPR - 70, maxPR], level: level ?? [0.3, 0.42, 0.56, 0.7, 0.84][tier], rivals: rivals ?? [7, 9, 11, 11, 11][tier], pits, wear, prizeCar });
}
const RWD: Drivetrain[] = ['FR', 'MR', 'RR'];
tier = 0;
ev('sunday-cup', 'Sunday Cup', 'alder-park', 2, 185, 'The race everybody starts with. Any small car will do.', { field: [139, 180], level: 0.18, rivals: 5 });
ev('small-change', 'Small Change', 'alder-park:r', 3, 215, 'City cars only, the wrong way round Alder Park.', { cls: ['City'], field: [139, 205], level: 0.24, rivals: 7 });
ev('first-bank', 'First Bank', 'redstone', 2, 235, 'Three wide on the banking. Stay in the slipstream.', { field: [165, 230] });
ev('old-dogs', 'Old Dogs', 'tessenhof', 2, 245, 'For cars built before 1990.', { maxYear: 1989, field: [190, 245] });
ev('front-row', 'Pull, Don’t Push', 'jarnskog', 1, 245, 'Front-wheel drive over the crests of Järnskog.', { drive: ['FF'], field: [165, 245] });
ev('harbour-lights', 'Harbour Lights', 'hoshino-bay', 1, 250, 'A single lap of the city, after dark.', { field: [180, 250] });
ev('wet-weekend', 'Wet Weekend', 'alder-park', 3, 250, 'It always rains on the second Sunday.', { weather: 'wet', field: [180, 250] });
ev('under-a-tonne', 'Under a Tonne', 'tessenhof:r', 2, 265, 'Nothing over 1,000 kg.', { maxWeight: 1000, field: [165, 265] });
ev('rear-guard', 'Rear Guard', 'costa-serrada', 1, 265, 'Rear-wheel drive on the coast road.', { drive: RWD, field: [184, 265] });
ev('clubman-trophy', 'Clubman Trophy', '', 0, 265, 'Three rounds, points for the top ten. The overall winner takes home a Kaze.', { rounds: [{ track: 'alder-park', laps: 3 }, { track: 'redstone', laps: 2 }, { track: 'tessenhof', laps: 2 }], field: [195, 265], prizeCar: 'shirogane-kaze' });
tier = 1;
ev('hatch-wars', 'Hatch Wars', 'tessenhof', 2, 345, 'Hot hatches and hotter tempers.', { cls: ['Hot Hatch'], field: [240, 340] });
ev('boost-club', 'Boost Club', 'jarnskog:r', 2, 345, 'Turbocharged cars only.', { asp: ['Turbo'], field: [255, 345] });
ev('muscle-memory', 'Muscle Memory', 'redstone', 4, 330, 'Big V8s, small corners. Luckily there are only two.', { cls: ['Muscle'], field: [268, 330] });
ev('roadster-weekend', 'Roadster Weekend', 'costa-serrada', 2, 330, 'Roofs down, sunset, sea on the left.', { cls: ['Roadster'], field: [184, 330] });
ev('rising-sun', 'Rising Sun', 'hoshino-bay:r', 2, 350, 'Japanese cars on home streets.', { country: 'Japan', field: [240, 350] });
ev('nordic-night', 'Nordic Night', 'jarnskog', 2, 335, 'The forest without the daylight.', { time: 'night', field: [250, 330] });
ev('hill-start', 'Hill Start', 'col-de-verane', 1, 335, 'Up the hairpins, then down again.', { field: [240, 335] });
ev('silent-running', 'Silent Running', 'hoshino-bay', 2, 400, 'Electric cars. You will hear the tyres.', { cls: ['Electric'], field: [205, 380], rivals: 7 });
ev('rain-check', 'Rain Check', 'tessenhof', 2, 350, 'A technical circuit with standing water.', { weather: 'wet', field: [270, 350] });
ev('regional-series', 'Regional Series', '', 0, 350, 'Four rounds, one points table. The champion drives away in a Drover GT.', { rounds: [{ track: 'tessenhof', laps: 2 }, { track: 'costa-serrada:r', laps: 2 }, { track: 'jarnskog', laps: 2 }, { track: 'alder-park', laps: 4, weather: 'wet' }], field: [280, 350], prizeCar: 'stallard-drover-gt' });
tier = 2;
ev('saloon-challenge', 'Saloon Challenge', 'tessenhof:r', 3, 440, 'Four doors, no manners.', { cls: ['Sports Sedan'], field: [340, 430] });
ev('coupe-cup', 'Coupe Cup', 'costa-serrada:r', 3, 440, 'Coupes against the evening sun.', { cls: ['Coupe'], field: [328, 430] });
ev('all-paws', 'All Paws', 'col-de-verane:r', 1, 450, 'Four-wheel drive on the pass, in the rain.', { drive: ['AWD'], weather: 'wet', field: [340, 450] });
ev('oval-office', 'Oval Office', 'redstone:r', 5, 450, 'Five laps of drafting. The last corner decides it.', { field: [370, 450] });
ev('euro-tour', 'Euro Tour', 'lorval', 1, 450, 'European cars, one long lap of Lorval.', { region: 'Europe', field: [350, 450] });
ev('fuel-crisis', 'Fuel Crisis', 'jarnskog', 2, 400, 'Cars from the seventies, when petrol first got expensive.', { minYear: 1970, maxYear: 1979, field: [250, 360] });
ev('midnight-run', 'Midnight Run', 'hoshino-bay', 3, 450, 'Three laps between the towers.', { field: [360, 450] });
ev('breathe-in', 'Breathe In', 'costa-serrada', 3, 440, 'Naturally aspirated engines only.', { asp: ['NA'], field: [345, 430] });
ev('over-the-pass', 'Over the Pass', 'col-de-verane', 2, 450, 'Two full crossings. Watch the drop.', { field: [360, 450] });
ev('national-championship', 'National Championship', '', 0, 450, 'Five rounds across Europe. First prize is a Peregrine.', { rounds: [{ track: 'tessenhof', laps: 3 }, { track: 'lorval', laps: 1 }, { track: 'col-de-verane', laps: 1 }, { track: 'jarnskog:r', laps: 2, weather: 'wet' }, { track: 'costa-serrada', laps: 3 }], field: [370, 450], prizeCar: 'wrenfield-peregrine' });
tier = 3;
ev('supercar-sunday', 'Supercar Sunday', 'lorval:r', 1, 620, 'Lorval in reverse, with a great deal of money on the grid.', { cls: ['Supercar'], field: [420, 590] });
ev('touring-masters', 'Touring Masters', 'tessenhof', 3, 560, 'Touring cars and anything tuned to match, pulled along by the front wheels.', { drive: ['FF', 'AWD'], field: [510, 545] });
ev('v8-thunder', 'V8 Thunder', 'redstone', 6, 610, 'Eight cylinders, two corners, six laps.', { engine: ['v8x', 'v8f'], field: [420, 590] });
ev('coastal-grand-prix', 'Coastal Grand Prix', 'costa-serrada', 4, 600, 'The harbour closes for it every September.', { field: [470, 590] });
ev('storm-front', 'Storm Front', 'lorval', 1, 600, 'Two straights you cannot see the end of.', { weather: 'wet', field: [470, 590] });
ev('crown-of-lights', 'Crown of Lights', 'hoshino-bay:r', 3, 600, 'The fastest cars the city will allow.', { field: [470, 590] });
ev('house-of-reinhalt', 'House of Reinhalt', 'jarnskog:r', 3, 560, 'A one-make series for the factory with the directors watching.', { maker: 'reinhalt', field: [340, 430] });
ev('current-affairs', 'Current Affairs', 'tessenhof:r', 3, 560, 'Fast electric cars, instant arguments.', { cls: ['Electric'], field: [370, 450] });
ev('italian-opera', 'Italian Opera', 'costa-serrada:r', 3, 640, 'Italian cars. Bring your own ear protection.', { country: 'Italy', field: [330, 580] });
ev('international-championship', 'International Championship', '', 0, 620, 'Five rounds in the biggest road cars there are. The winner keeps a Falchetto.', { rounds: [{ track: 'redstone', laps: 5 }, { track: 'hoshino-bay', laps: 3 }, { track: 'lorval', laps: 1 }, { track: 'col-de-verane:r', laps: 2 }, { track: 'tessenhof', laps: 3, weather: 'wet' }], field: [510, 610], prizeCar: 'torvani-falchetto' });
tier = 4;
ev('gt-sprint', 'GT Sprint', 'tessenhof', 4, 730, 'GT cars, four laps, no excuses.', { cls: ['GT Race'], field: [660, 710] });
ev('lorval-endurance', 'Lorval Endurance', 'lorval', 4, 730, 'Tyres will not last. Choose your moment and take the pit lane.', { cls: ['GT Race'], pits: true, wear: 30, field: [660, 710] });
ev('speed-week', 'Speed Week', 'redstone', 8, 780, 'Eight laps with the needle against the stop.', { field: [660, 745] });
ev('alpine-supertrophy', 'Alpine Supertrophy', 'col-de-verane', 2, 760, 'Seven hundred horsepower and a guard rail.', { field: [580, 745] });
ev('prototype-cup', 'Prototype Cup', 'costa-serrada', 4, 1000, 'Purpose-built, single-minded, extremely loud.', { cls: ['Prototype'], field: [770, 955] });
ev('night-shift', 'Night Shift', 'lorval', 3, 1000, 'Lorval after midnight, with tyres to manage.', { time: 'night', cls: ['Prototype'], pits: true, wear: 48, field: [770, 955] });
ev('old-gods', 'The Old Gods', 'jarnskog', 4, 1000, 'Twelve-cylinder cars in the forest.', { engine: ['v12'], field: [420, 955] });
ev('invitational', 'The Invitational', 'jarnskog:r', 4, 760, 'By invitation. This is yours.', { field: [660, 745] });
ev('city-of-light', 'Last Train Home', 'hoshino-bay', 4, 760, 'Wet streets, neon, and the best drivers in the world.', { weather: 'wet', field: [660, 745] });
ev('world-championship', 'World Championship', '', 0, 1000, 'Six rounds, every kind of circuit. The champion is given the P5.', { rounds: [{ track: 'tessenhof', laps: 4 }, { track: 'redstone', laps: 6 }, { track: 'costa-serrada', laps: 3 }, { track: 'hoshino-bay', laps: 3, weather: 'wet' }, { track: 'jarnskog', laps: 3 }, { track: 'lorval', laps: 2 }], cls: ['Prototype'], field: [770, 955], prizeCar: 'torvani-p5' });
export const EVENTS: readonly CareerEvent[] = E;
export const eventById = (id: string) => E.find((e) => e.id === id)!;
export const isChampionship = (e: CareerEvent) => e.rounds.length > 1;

/** null when the car may enter, otherwise the reason it may not. */
export function ineligible(r: Rules, c: CarSpec, pr: number): string | null {
  if (r.cls && !r.cls.includes(c.cls)) return `Needs a ${r.cls.join(' or ')} car`;
  if (r.drive && !r.drive.includes(c.drive)) return r.drive.length > 1 ? 'Needs rear-wheel drive' : `Needs ${DRIVE_NAME[r.drive[0]]}`;
  const m = makerById(c.maker); if (r.maker && r.maker !== c.maker) return `Needs a ${makerById(r.maker).name}`; if (r.country && m.country !== r.country) return `Needs a car from ${r.country}`; if (r.region && m.region !== r.region) return `Needs a car from ${r.region}`;
  if (r.engine && !r.engine.includes(c.engine)) return `Needs a ${r.engine.some((q) => q === 'v12') ? 'V12' : 'V8'} engine`; if (r.asp && !r.asp.includes(c.aspiration)) return r.asp[0] === 'NA' ? 'Needs a naturally aspirated engine' : 'Needs a turbocharged engine';
  if (r.minYear && c.year < r.minYear) return `Needs a car from ${r.minYear} or later`; if (r.maxYear && c.year > r.maxYear) return `Needs a car from ${r.maxYear} or earlier`; if (r.maxWeight && c.weight > r.maxWeight) return `Must weigh ${r.maxWeight.toLocaleString('en-US')} kg or less`;
  if (pr > r.maxPR) return `Rating ${pr} is over the ${r.maxPR} limit`; return null;
}
export const DRIVE_NAME: Record<Drivetrain, string> = { FF: 'front-wheel drive', FR: 'front engine, rear drive', MR: 'mid engine, rear drive', RR: 'rear engine, rear drive', AWD: 'four-wheel drive' };
export function rulesText(r: Rules): string[] {
  const o = [`Rating ${r.maxPR} or less`]; if (r.cls) o.push(r.cls.join(', ')); if (r.drive) o.push(r.drive.length > 1 ? 'Rear-wheel drive' : cap(DRIVE_NAME[r.drive[0]])); if (r.maker) o.push(makerById(r.maker).name); if (r.country) o.push(`Built in ${r.country}`); if (r.region) o.push(`Built in ${r.region}`);
  if (r.engine) o.push(r.engine.includes('v12') ? 'V12 engine' : 'V8 engine'); if (r.asp) o.push(r.asp[0] === 'NA' ? 'Naturally aspirated' : 'Turbocharged'); if (r.minYear && r.maxYear) o.push(`${r.minYear} to ${r.maxYear}`); else if (r.maxYear) o.push(`Built before ${r.maxYear + 1}`); else if (r.minYear) o.push(`Built since ${r.minYear}`); if (r.maxWeight) o.push(`Up to ${r.maxWeight.toLocaleString('en-US')} kg`); return o;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// --- Prize money -----------------------------------------------------------------------------
/** Credits per minute of racing for a win, by tier. Prizes scale with race length so no event is the best grind. */
export const RATE = [1000, 2700, 6800, 17000, 42000];
const PACE: Record<string, number> = { 'alder-park': 1, redstone: 1.52, tessenhof: 0.92, 'col-de-verane': 0.97, 'costa-serrada': 1.1, 'hoshino-bay': 0.86, jarnskog: 1.14, lorval: 1.42 };
const LEN: Record<string, number> = { 'alder-park': 1877, redstone: 2800, tessenhof: 3193, 'col-de-verane': 3839, 'costa-serrada': 3022, 'hoshino-bay': 3369, jarnskog: 3693, lorval: 8283 };
export const trackLength = (id: string) => LEN[id.split(':')[0]];
export const minutes = (r: Round, pr: number) => ((trackLength(r.track) * r.laps) / ((22 + pr * 0.0265) * PACE[r.track.split(':')[0]] * (r.weather === 'wet' ? 0.92 : 1)) + 9) / 60;
export const SHARE = [1, 0.62, 0.42, 0.28, 0.2, 0.15, 0.12, 0.1, 0.08, 0.07, 0.06, 0.05];
export const winPrize = (e: CareerEvent, round = 0) => Math.round((RATE[e.tier] * minutes(e.rounds[round], (e.field[0] + e.field[1]) / 2)) / 50) * 50;
/** The same event pays less each time it is run back to back; it recovers as other events are raced. */
export const fatigueFactor = (n: number) => Math.max(0.25, 0.75 ** n);
export const champPrize = (e: CareerEvent) => Math.round((RATE[e.tier] * 5) / 100) * 100;
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const trackName = (key: string) => { const [id, r] = key.split(':'); return trackById(id).name + (r ? ', reverse' : ''); };
export const TRACK_KEYS = TRACKS.flatMap((t) => [t.id, t.id + ':r']);
