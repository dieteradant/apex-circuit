import type { CareerEvent } from '../data/career';
import { ineligible } from '../data/career';
import { CARS } from '../data/cars';
import { DRIVERS } from '../data/drivers';
import type { CarSpec, UpgradeId, UpgradeLevels } from '../data/types';
import { UPGRADE_IDS, upgradeFits } from '../data/upgrades';
import { clamp, Rng } from '../core/math';
import { NO_UPGRADES, performanceRating } from '../physics/params';
import type { Profile } from '../save/profile';
import type { Assists } from '../physics/vehicle';
import type { EntrantDef } from './session';

const base = new Map<string, number>();
export const rating = (c: CarSpec) => base.get(c.id) ?? base.set(c.id, performanceRating(c)).get(c.id)!;
/** Tune a car with real parts until it reaches a rating, never past it. */
export function tuneTo(c: CarSpec, target: number, rng: Rng): UpgradeLevels {
  const up = { ...NO_UPGRADES }, ids = rng.shuffle(UPGRADE_IDS.filter((i) => upgradeFits(c, i) && i !== 'turbo')) as UpgradeId[]; let pr = rating(c);
  for (let l = 1; l <= 3 && pr < target - 4; l++) for (const id of ids) { if (pr >= target - 4) break; const next = { ...up, [id]: l }, q = performanceRating(c, next); if (q <= target + 2) { up[id] = l; pr = q; } } return up;
}
export const DIFFICULTY = [-0.2, 0, 0.16];
export interface FieldSpec { pool: CarSpec[]; field: [number, number]; level: number; rivals: number; seed: number }
/** Rivals for a race, slowest at the back. Seeded, so a championship keeps the same drivers and cars. */
export function buildField({ pool, field, level, rivals, seed }: FieldSpec): EntrantDef[] {
  const rng = new Rng(seed), names = rng.shuffle([...DRIVERS]), used = new Map<string, number>(), out: (EntrantDef & { pr: number })[] = [];
  for (let i = 0; i < rivals; i++) {
    const target = field[0] + (field[1] - field[0]) * clamp((i + rng.next()) / rivals, 0, 1); let c = pool.filter((q) => rating(q) <= field[1] + 1 && rating(q) <= target + 14 && rating(q) >= target - 70); if (!c.length) { const lo = pool.filter((q) => rating(q) <= field[1] + 1).sort((a, b) => rating(b) - rating(a)); c = lo.length ? lo.slice(0, 3) : [...pool].sort((a, b) => rating(a) - rating(b)).slice(0, 2); }
    const least = Math.min(...c.map((q) => used.get(q.id) ?? 0)), car = rng.pick(c.filter((q) => (used.get(q.id) ?? 0) === least)); used.set(car.id, (used.get(car.id) ?? 0) + 1); const up = tuneTo(car, target, rng);
    out.push({ name: names[i % names.length], car, up, color: rng.pick(car.colors), level: clamp(level + rng.range(-0.08, 0.08), 0, 1), pr: performanceRating(car, up) });
  }
  return out.sort((a, b) => b.pr + b.level! * 60 - a.pr - a.level! * 60).map(({ pr: _, ...e }) => e);
}
export const eventPool = (e: CareerEvent) => CARS.filter((c) => !ineligible({ ...e.rules, maxPR: 9999 }, c, rating(c)));
export const eventField = (e: CareerEvent, difficulty: number, seed: number) => buildField({ pool: eventPool(e), field: e.field, level: clamp(e.level + DIFFICULTY[difficulty], 0.02, 1), rivals: e.rivals, seed });
/** The player starts a little behind the middle of the grid. */
export const insertPlayer = (field: EntrantDef[], me: EntrantDef): EntrantDef[] => { const at = Math.round(field.length * 0.62); return [...field.slice(0, at), me, ...field.slice(at)]; };
export const assistsOf = (p: Profile): Assists => ({ abs: p.settings.abs, tc: p.settings.tc, esc: p.settings.stability, auto: p.settings.auto });
