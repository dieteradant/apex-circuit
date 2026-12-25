import { Rng, TAU } from '../core/math';
import type { EngineType } from '../data/types';

/** Firing order as [fraction of the 720° cycle, strength]. Unequal strengths are what make a cross-plane V8 or a boxer burble. */
interface Tone { fire: [number, number][]; f: [number, number, number]; tau: number; noise: number; sharp: number }
const even = (n: number, amp: number[] = [1]): [number, number][] => Array.from({ length: n }, (_, i) => [i / n, amp[i % amp.length]]);
export const TONES: Record<Exclude<EngineType, 'electric'>, Tone> = {
  i3: { fire: even(3, [1, 0.86, 0.94]), f: [150, 410, 1150], tau: 0.0075, noise: 0.16, sharp: 0.5 },
  i4: { fire: even(4, [1, 0.93, 0.97, 0.9]), f: [165, 520, 1500], tau: 0.006, noise: 0.14, sharp: 0.55 },
  i5: { fire: even(5, [1, 0.72, 0.95, 0.8, 0.88]), f: [150, 480, 1350], tau: 0.0065, noise: 0.13, sharp: 0.6 },
  i6: { fire: even(6, [1, 0.94, 0.98]), f: [180, 560, 1700], tau: 0.005, noise: 0.08, sharp: 0.55 },
  f4: { fire: [[0, 1], [0.225, 0.55], [0.5, 0.95], [0.725, 0.5]], f: [110, 330, 1050], tau: 0.009, noise: 0.16, sharp: 0.4 },
  f6: { fire: even(6, [1, 0.8, 0.92]), f: [170, 640, 2100], tau: 0.0052, noise: 0.17, sharp: 0.75 },
  v6: { fire: even(6, [1, 0.68]), f: [140, 470, 1400], tau: 0.006, noise: 0.13, sharp: 0.55 },
  v8x: { fire: even(8, [1, 0.42, 0.92, 1, 0.4, 0.96, 0.38, 0.44]), f: [88, 260, 880], tau: 0.0085, noise: 0.18, sharp: 0.42 },
  v8f: { fire: even(8, [1, 0.8]), f: [160, 700, 2300], tau: 0.0042, noise: 0.12, sharp: 0.85 },
  v10: { fire: even(10, [1, 0.74, 0.92, 0.8]), f: [170, 760, 2500], tau: 0.0038, noise: 0.1, sharp: 0.9 },
  v12: { fire: even(12, [1, 0.88, 0.95]), f: [190, 820, 2700], tau: 0.0034, noise: 0.07, sharp: 0.85 },
  rotary: { fire: even(4, [1, 0.96]), f: [210, 900, 2900], tau: 0.0032, noise: 0.24, sharp: 1.1 },
};
/** A seamless loop of the engine held at `rpm`. */
export function engineLoop(type: EngineType, rpm: number, load: boolean, sr: number): Float32Array<ArrayBuffer> {
  const rng = new Rng(type + rpm + load), cycle = 120 / rpm, K = Math.max(6, Math.ceil(0.55 / cycle)), n = Math.round(K * cycle * sr), out = new Float32Array(n);
  if (type === 'electric') { // inverter whine over gear noise, pitched to the motor
    const base = Math.round((rpm / 60) * 4 * (n / sr)); for (let i = 0; i < n; i++) { const p = (i / n) * TAU * base; out[i] = Math.sin(p) * 0.5 + Math.sin(p * 2 + 0.4) * 0.28 + Math.sin(p * 6 + Math.sin(p) * 0.5) * (load ? 0.16 : 0.07) + Math.sin(p * 9) * (load ? 0.07 : 0.02); }
  } else {
    const T = TONES[type], len = Math.floor(Math.min(0.06, T.tau * 9) * sr);
    for (let k = 0; k < K; k++) for (const [ph, amp] of T.fire) {
      const at = Math.floor(((k + ph) / K) * n + rng.range(-1, 1) * 0.00012 * sr), a = amp * rng.range(0.9, 1.08) * (load ? 1 : 0.8), nz = T.noise * (load ? 1.1 : 0.7); let lp = 0;
      for (let j = 0; j < len; j++) {
        const t = j / sr, e = Math.exp(-t / T.tau), atk = Math.min(1, t / 0.0004); lp += (rng.range(-1, 1) - lp) * 0.45;
        const s = Math.sin(TAU * T.f[0] * t) * 1.0 + Math.sin(TAU * T.f[1] * t + 0.5) * 0.7 * e + Math.sin(TAU * T.f[2] * t + 1.1) * (load ? T.sharp : T.sharp * 0.25) * e * e + lp * nz * 2.2 * e;
        out[(((at + j) % n) + n) % n] += s * e * atk * a;
      }
    }
  }
  let mean = 0; for (const v of out) mean += v; mean /= n; let sq = 0; for (let i = 0; i < n; i++) { out[i] -= mean; sq += out[i] * out[i]; } const g = 0.24 / Math.sqrt(sq / n || 1); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * g * 1.5) / 1.5; return out;
}
