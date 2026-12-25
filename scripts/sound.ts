// Checks every synthesised engine loop: level, clipping, seam, and that the firing frequency is really there.
import { engineLoop, TONES } from '../src/audio/engineTone'; import type { EngineType } from '../src/data/types';
const sr = 48000, at = (d: Float32Array, f: number) => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const w = (2 * Math.PI * f * i) / sr; a += d[i] * Math.cos(w); b += d[i] * Math.sin(w); } return (2 * Math.hypot(a, b)) / d.length; };
let bad = 0; for (const type of [...Object.keys(TONES), 'electric'] as EngineType[]) for (const rpm of [1400, 4800, 7600]) for (const load of [true, false]) {
  const t0 = performance.now(), d = engineLoop(type, rpm, load, sr), ms = performance.now() - t0; let pk = 0, sq = 0, step = 0; for (let i = 0; i < d.length; i++) { pk = Math.max(pk, Math.abs(d[i])); sq += d[i] ** 2; if (i) step = Math.max(step, Math.abs(d[i] - d[i - 1])); }
  const seam = Math.abs(d[0] - d[d.length - 1]), cyc = rpm / 120, n = type === 'electric' ? 8 : TONES[type].fire.length, fire = cyc * n, tone = at(d, fire), off = at(d, fire * 1.11), rms = Math.sqrt(sq / d.length), ok = pk < 1 && rms > 0.1 && seam <= step * 1.05 && tone > off * 4; if (!ok) bad++;
  if (load || !ok) console.log(type.padEnd(9), rpm, load ? 'on ' : 'off', 'rms', rms.toFixed(2), 'peak', pk.toFixed(2), 'firing', fire.toFixed(0) + 'Hz', tone.toFixed(3), 'off', off.toFixed(4), ms.toFixed(0) + 'ms', ok ? '' : 'BAD'); }
console.log(bad ? bad + ' bad' : 'all good');
