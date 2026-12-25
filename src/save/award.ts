import { champPrize, fatigueFactor, isChampionship, POINTS, SHARE, TIERS, winPrize, type CareerEvent } from '../data/career';
import { carById } from '../data/cars';
import { MEDAL_PAY, medalFor, TESTS } from '../data/licences';
import type { RaceResult } from '../race/raceScreen';
import { addCar, eventWon, hasLicence, type Profile } from './profile';
import { EVENTS } from '../data/career';

export const ME = 'you';
export interface Award { lines: [string, number][]; total: number; notes: string[]; prizeCar?: string; table?: { name: string; points: number; me: boolean }[]; champDone?: boolean; champPos?: number }
export const tierWins = (p: Profile, tier: number) => EVENTS.filter((e) => e.tier === tier && eventWon(p, e.id)).length;
/** Why a tier is still closed, or null when it is open. */
export function tierLocked(p: Profile, tier: number): string | null {
  const t = TIERS[tier]; if (!hasLicence(p, t.licence)) return `Needs the ${t.licence} licence`; const w = tier ? tierWins(p, tier - 1) : 0; return w < t.wins ? `Win ${t.wins - w} more ${TIERS[tier - 1].name} ${t.wins - w === 1 ? 'event' : 'events'}` : null;
}
const pay = (p: Profile, a: Award, label: string, n: number) => { a.lines.push([label, n]); a.total += n; p.credits += n; p.stats.earned += n; };
/** Pay out a finished career race and update every record that depends on it. */
export function settleRace(p: Profile, e: CareerEvent, r: Pick<RaceResult, 'order' | 'position' | 'km'>): Award {
  const a: Award = { lines: [], total: 0, notes: [] }, ch = p.champs[e.id], round = isChampionship(e) ? (ch?.round ?? 0) : 0, log = (p.events[e.id] ??= { best: 99, wins: 0, runs: 0, tired: 0 }), first = log.wins === 0;
  const f = fatigueFactor(log.tired), prize = Math.round((winPrize(e, round) * (SHARE[r.position - 1] ?? 0.04) * f) / 10) * 10; pay(p, a, `Prize money, ${ord(r.position)} place`, prize);
  if (log.tired > 0) a.notes.push('The same event pays less each time you repeat it. Race something else and it recovers.');
  p.stats.races++; if (r.position === 1) p.stats.wins++; p.stats.km += r.km; const own = p.cars.find((c) => c.uid === p.active); if (own) own.km += r.km;
  for (const [id, q] of Object.entries(p.events)) if (id !== e.id) q.tired = Math.max(0, q.tired - 1);
  if (!isChampionship(e)) { log.runs++; log.tired++; log.best = Math.min(log.best, r.position); if (r.position === 1) { log.wins++; if (first) pay(p, a, 'First win bonus', Math.round(winPrize(e) / 100) * 50); } return a; }
  const st = (p.champs[e.id] ??= { round: 0, points: {}, seed: p.stats.races * 97 + 11 }); r.order.forEach((o, i) => { const k = o.player !== undefined ? ME : o.name; st.points[k] = (st.points[k] ?? 0) + (POINTS[i] ?? 0); }); st.round++;
  a.table = Object.entries(st.points).map(([k, v]) => ({ name: k === ME ? p.name : k, points: v, me: k === ME })).sort((x, y) => y.points - x.points || (x.me ? -1 : y.me ? 1 : 0));
  if (st.round >= e.rounds.length) {
    const pos = a.table.findIndex((q) => q.me) + 1; a.champDone = true; a.champPos = pos; delete p.champs[e.id]; log.runs++; log.tired += 2; log.best = Math.min(log.best, pos);
    if (pos <= 3) pay(p, a, `Championship, ${ord(pos)} overall`, Math.round((champPrize(e) * [1, 0.5, 0.3][pos - 1] * f) / 50) * 50);
    if (pos === 1) { log.wins++; if (first && e.prizeCar) { const c = carById(e.prizeCar)!, was = p.active; addCar(p, c, c.colors[0], 0, true); p.active = was; a.prizeCar = c.id; } }
  } return a;
}
export function settleTest(p: Profile, id: string, time: number): Award & { medal: number; better: boolean; licence: string | null } {
  const t = TESTS.find((q) => q.id === id)!, medal = medalFor(id, time), old = p.tests[id], a: Award = { lines: [], total: 0, notes: [] }, had = hasLicence(p, t.licence), was = old?.medal ?? 0, better = medal > was || (medal > 0 && medal === was && time < old!.time);
  if (medal > was) pay(p, a, `${['', 'Bronze', 'Silver', 'Gold'][medal]} medal`, MEDAL_PAY[t.licence][medal] - MEDAL_PAY[t.licence][was]); if (better) p.tests[id] = { medal, time: old && old.time < time ? old.time : time }; return { ...a, medal, better, licence: !had && hasLicence(p, t.licence) ? t.licence : null };
}
const ord = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
