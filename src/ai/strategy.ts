import { gripLoss } from '../physics/vehicle';
import { PIT_STOP, type Track } from '../track/track';

/** The speed rivals aim for in the pit lane, just under the limiter. */
export const PIT_PACE = 20.3;

/** Seconds a stop costs against driving past, for a car with this speed profile. */
export function stopCost(t: Track, profile: Float64Array) {
  const { from, to } = t.pit, n = Math.round(((to - from + t.length) % t.length) / t.ds), a = Math.round(from / t.ds); let s = PIT_STOP + 7; // braking for the box, and getting going again
  for (let i = 0; i < n; i++) s += t.ds * (1 / PIT_PACE - 1 / Math.max(profile[(a + i) % t.n], PIT_PACE));
  return s;
}

/**
 * Stop now, or stay out? Compares the time still to come both ways, using only what a driver can know:
 * how worn the tyres are, how much a lap takes out of them, and how many full laps are left after this one.
 */
export function shouldStop(wear: number, perLap: number, lapsLeft: number, lapTime: number, stop: number): boolean {
  if (lapsLeft < 1 || perLap <= 0) return false;
  const lap = (w: number) => { let s = 0; for (let q = 1; q <= 5; q++) s += 1 / Math.sqrt(1 - gripLoss(Math.min(w + (perLap * q) / 5, 1))) - 1; return (s / 5) * lapTime * 0.9; }; // corner speed goes with the root of the grip, and most of a lap is corners
  const fresh: number[] = [0]; // best cost of the last k laps, starting on new tyres
  const best = (w: number, k: number) => { let min = Infinity, run = 0; for (let j = 0; j <= k; j++) { min = Math.min(min, run + (j < k ? stop + fresh[k - j] : 0)); if (j < k) run += lap(w + perLap * j); } return min; };
  for (let k = 1; k <= lapsLeft; k++) { let run = 0, min = Infinity; for (let j = 1; j <= k; j++) { run += lap(perLap * (j - 1)); min = Math.min(min, run + (j < k ? stop + fresh[k - j] : 0)); } fresh[k] = min; }
  const now = stop + fresh[lapsLeft], stay = lap(wear) + (lapsLeft > 1 ? best(wear + perLap, lapsLeft - 1) : 0);
  return now < stay;
}
