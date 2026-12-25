import type { CarSpec, Setup, UpgradeLevels, Weather } from '../data/types';
import type { GhostData } from '../race/replay';
import type { QualityName } from '../render/quality';
import type { ViewName } from '../render/cameras';
import { carById, CARS, findCar } from '../data/cars';
import { EVENTS } from '../data/career';
import { LICENCES, TESTS, testsFor, type LicenceId } from '../data/licences';
import { TRACKS } from '../data/tracks';
import { SETUP_FIELDS, UPGRADE_IDS, upgradeSpend } from '../data/upgrades';
import { NO_UPGRADES } from '../physics/params';
import { clamp, Rng } from '../core/math';

export interface OwnedCar { uid: number; id: string; up: UpgradeLevels; setup: Setup | null; color: string; wheel: number | null; km: number; prize?: boolean }
export interface UsedCar { key: string; id: string; price: number; km: number; color: string }
export interface Settings { quality: QualityName; units: 'kmh' | 'mph'; difficulty: 0 | 1 | 2; view: ViewName; line: boolean; abs: boolean; tc: boolean; stability: boolean; auto: boolean; vol: { master: number; engine: number; effects: number } }
export interface ChampState { round: number; points: Record<string, number>; seed: number }
export interface Profile {
  v: 1; name: string; credits: number; cars: OwnedCar[]; active: number | null; nextUid: number;
  tests: Record<string, { medal: number; time: number }>; events: Record<string, { best: number; wins: number; runs: number; tired: number }>; champs: Record<string, ChampState>;
  bought: string[]; everOwned: string[]; records: Record<string, { time: number; car: string }>; settings: Settings; stats: { races: number; wins: number; km: number; earned: number }; seed: number;
}
export const START_CREDITS = 12000;
export const defaultSettings = (): Settings => ({ quality: 'medium', units: 'kmh', difficulty: 1, view: 'chase', line: true, abs: true, tc: true, stability: true, auto: true, vol: { master: 0.8, engine: 0.8, effects: 0.8 } });
export const newProfile = (name: string, settings = defaultSettings()): Profile => ({ v: 1, name, credits: START_CREDITS, cars: [], active: null, nextUid: 1, tests: {}, events: {}, champs: {}, bought: [], everOwned: [], records: {}, settings, stats: { races: 0, wins: 0, km: 0, earned: 0 }, seed: Math.floor(Math.random() * 1e6) });

const KEY = 'apex-circuit-save', GHOST = 'apex-circuit-ghost:';
export function save(p: Profile): boolean { try { localStorage.setItem(KEY, JSON.stringify(p)); return true; } catch { return false; } }
export function load(): Profile | null { try { const t = localStorage.getItem(KEY); return t ? sanitise(JSON.parse(t)) : null; } catch { return null; } }
export const erase = () => { try { for (const k of Object.keys(localStorage)) if (k === KEY || k.startsWith(GHOST)) localStorage.removeItem(k); } catch { /* storage unavailable */ } };
export const ghostKey = (track: string, w: Weather) => `${track}|${w}`;
export function loadGhost(k: string): GhostData | null { try { const t = localStorage.getItem(GHOST + k), g = t && JSON.parse(t); return goodGhost(g) ? g : null; } catch { return null; } }
export function saveGhost(k: string, g: GhostData): boolean { try { localStorage.setItem(GHOST + k, JSON.stringify(g)); return true; } catch { return false; } }
const goodGhost = (g: unknown): g is GhostData => { const q = g as GhostData; return !!q && typeof q === 'object' && typeof q.data === 'string' && /^[A-Za-z0-9+/=]+$/.test(q.data) && Number.isFinite(q.time) && !!findCar(q.car) && isColor(q.color); };
const isColor = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
export function exportSave(p: Profile): string { const ghosts: Record<string, GhostData> = {}; try { for (const k of Object.keys(localStorage)) if (k.startsWith(GHOST)) { const g = loadGhost(k.slice(GHOST.length)); if (g) ghosts[k.slice(GHOST.length)] = g; } } catch { /* storage unavailable */ } return JSON.stringify({ game: 'Apex Circuit', profile: p, ghosts }); }
/** Throws with a readable message when the file is not a save. */
export function importSave(text: string): Profile { let d: { game?: string; profile?: unknown; ghosts?: Record<string, unknown> }; try { d = JSON.parse(text); } catch { throw new Error('That file is not an Apex Circuit save.'); } const p = d?.game === 'Apex Circuit' ? sanitise(d.profile) : null; if (!p) throw new Error('That file is not an Apex Circuit save.'); for (const [k, g] of Object.entries(d.ghosts ?? {})) if (/^[a-z-]+(:r)?\|(dry|wet)$/.test(k) && goodGhost(g)) saveGhost(k, g); return p; }

/** Accept anything, keep only what is valid. Protects against hand-edited and older saves. */
export function sanitise(raw: unknown): Profile | null {
  const r = raw as Partial<Profile> | null; if (!r || typeof r !== 'object' || r.v !== 1) return null; const num = (v: unknown, d: number, a = 0, b = 1e12) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d), p = newProfile(typeof r.name === 'string' ? r.name.slice(0, 20) : 'Driver');
  p.credits = Math.round(num(r.credits, START_CREDITS)); p.seed = Math.floor(num(r.seed, p.seed));
  for (const c of Array.isArray(r.cars) ? r.cars : []) { const spec = findCar(c?.id); if (!spec) continue; const up = { ...NO_UPGRADES }; for (const k of UPGRADE_IDS) up[k] = Math.round(num(c.up?.[k], 0, 0, 3)); let setup: Setup | null = null; if (c.setup && SETUP_FIELDS.every((f) => typeof c.setup![f.key] === 'number')) { setup = { ...c.setup }; for (const f of SETUP_FIELDS) setup[f.key] = num(c.setup[f.key], 0, f.min, f.max); } p.cars.push({ uid: Math.round(num(c.uid, p.nextUid, 1)), id: spec.id, up, setup, color: isColor(c.color) ? c.color : spec.colors[0], wheel: typeof c.wheel === 'number' ? Math.round(clamp(c.wheel, 0, 8)) : null, km: num(c.km, 0), prize: c.prize === true || undefined }); }
  const seen = new Set<number>(); for (const c of p.cars) { while (seen.has(c.uid)) c.uid++; seen.add(c.uid); } p.nextUid = Math.max(0, ...seen) + 1; p.active = p.cars.some((c) => c.uid === r.active) ? r.active! : (p.cars[0]?.uid ?? null);
  for (const t of TESTS) { const q = r.tests?.[t.id]; if (q) p.tests[t.id] = { medal: Math.round(num(q.medal, 0, 0, 3)), time: num(q.time, 999) }; }
  for (const e of EVENTS) { const q = r.events?.[e.id]; if (q) p.events[e.id] = { best: Math.round(num(q.best, 99, 1, 99)), wins: Math.round(num(q.wins, 0)), runs: Math.round(num(q.runs, 0)), tired: Math.round(num(q.tired, 0, 0, 20)) }; const c = r.champs?.[e.id]; if (c && e.rounds.length > 1 && c.points && typeof c.points === 'object') p.champs[e.id] = { round: Math.round(num(c.round, 0, 0, e.rounds.length - 1)), seed: Math.round(num(c.seed, 1)), points: Object.fromEntries(Object.entries(c.points).filter(([, v]) => Number.isFinite(v)).map(([k, v]) => [k.slice(0, 40), num(v, 0)])) }; }
  p.bought = (Array.isArray(r.bought) ? r.bought : []).filter((x): x is string => typeof x === 'string').slice(-20); p.everOwned = CARS.map((c) => c.id).filter((id) => (Array.isArray(r.everOwned) && r.everOwned.includes(id)) || p.cars.some((c) => c.id === id));
  for (const [k, v] of Object.entries(r.records ?? {})) if (/^[a-z-]+(:r)?\|(dry|wet)$/.test(k) && TRACKS.some((t) => t.id === k.split(/[:|]/)[0]) && findCar(v?.car) && Number.isFinite(v.time)) p.records[k] = { time: v.time, car: v.car };
  const s = (r.settings ?? {}) as Partial<Settings>, d = p.settings, pick = <T,>(v: unknown, o: readonly T[], f: T) => (o.includes(v as T) ? (v as T) : f); d.quality = pick(s.quality, ['low', 'medium', 'high'] as const, d.quality); d.units = pick(s.units, ['kmh', 'mph'] as const, d.units); d.difficulty = pick(s.difficulty, [0, 1, 2] as const, d.difficulty); d.view = pick(s.view, ['chase', 'bonnet', 'cockpit'] as const, d.view); for (const k of ['line', 'abs', 'tc', 'stability', 'auto'] as const) if (typeof s[k] === 'boolean') d[k] = s[k]!; for (const k of ['master', 'engine', 'effects'] as const) d.vol[k] = num(s.vol?.[k], 0.8, 0, 1);
  for (const k of ['races', 'wins', 'km', 'earned'] as const) p.stats[k] = num(r.stats?.[k], 0); return p;
}

// --- Rules of ownership and money --------------------------------------------------------------
export const hasLicence = (p: Profile, l: LicenceId) => testsFor(l).every((t) => (p.tests[t.id]?.medal ?? 0) > 0);
export const topLicence = (p: Profile): LicenceId | null => { let o: LicenceId | null = null; for (const l of LICENCES) if (hasLicence(p, l)) o = l; else break; return o; };
export const licenceOpen = (p: Profile, l: LicenceId) => { const i = LICENCES.indexOf(l); return i === 0 || hasLicence(p, LICENCES[i - 1]); };
export const eventWon = (p: Profile, id: string) => (p.events[id]?.wins ?? 0) > 0;
/** Trade-in value. Always below any price the game sells the same car for, so buying and selling never makes money. */
export const sellValue = (c: OwnedCar) => { const s = carById(c.id)!; return Math.round((s.price * 0.5 * (1 - Math.min(c.km / 60000, 0.2)) + upgradeSpend(s, c.up) * 0.3) / 50) * 50; };
export function addCar(p: Profile, spec: CarSpec, color: string, km = 0, prize = false): OwnedCar { const c: OwnedCar = { uid: p.nextUid++, id: spec.id, up: { ...NO_UPGRADES }, setup: null, color, wheel: null, km, ...(prize ? { prize: true } : {}) }; p.cars.push(c); if (!p.everOwned.includes(spec.id)) p.everOwned.push(spec.id); p.active = c.uid; return c; }
export const NEW_SINCE = 2000;
export const LOT_RACES = 3;
/** The used lot: ten cars, changing every three races. Cars built before 2000 are only ever sold here. */
export function usedLot(p: Profile): UsedCar[] {
  const turn = Math.floor(p.stats.races / LOT_RACES), rng = new Rng(p.seed * 131 + turn * 7919), out: UsedCar[] = [], taken = new Set<string>();
  const add = (pool: CarSpec[]) => { const o = pool.filter((c) => !taken.has(c.id)); if (!o.length) return; const c = rng.pick(o); taken.add(c.id); const old = c.year < NEW_SINCE, f = old ? rng.range(0.82, 1) : rng.range(0.62, 0.84); out.push({ key: `${turn}:${c.id}`, id: c.id, price: Math.round((c.price * f) / 50) * 50, km: Math.round(rng.range(old ? 38000 : 9000, old ? 180000 : 90000) / 100) * 100, color: rng.pick(c.colors) }); };
  const between = (a: number, b: number) => CARS.filter((c) => c.price >= a && c.price < b); add(between(0, 7500)); add(between(0, 11000)); add(between(5000, 16000)); add(between(9000, 30000)); add(between(12000, 45000)); add(between(25000, 80000)); add(between(40000, 130000)); add(between(70000, 300000)); add(between(200000, 700000)); add(between(600000, 3e6));
  return out.filter((c) => !p.bought.includes(c.key)).sort((a, b) => a.price - b.price);
}
/** Cars available outside the career: everything you have ever owned, plus loan cars that open up with each licence. */
export const loanLimit = (p: Profile) => ({ none: 230, C: 320, B: 430, A: 620, S: 1000 })[topLicence(p) ?? 'none'];
