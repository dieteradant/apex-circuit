import { describe, expect, it } from 'vitest';
import { Pacer } from '../src/render/pacer';
import { density, QUALITY } from '../src/render/quality';

/** Runs a machine that needs `full` ms for a frame at full size (`fixed` ms of it not depending on size) on a 60 Hz screen. */
const drive = (full: number, fixed: number, seconds: number) => {
  const p = new Pacer(); let t = 0, late = 0, n = 0, changes = 0;
  while (t < seconds) { const need = fixed + (full - fixed) * p.scale ** 2, ms = Math.max(1, Math.ceil(need / 16.67 - 1e-6)) * 16.67; if (p.tick(ms / 1000)) changes++; t += ms / 1000; if (t > seconds / 2) { n++; if (ms > 17) late++; } }
  return { scale: p.scale, late: late / n, changes };
};
describe('dynamic resolution', () => {
  it('leaves a fast machine at full size', () => expect(drive(9, 3, 60)).toEqual({ scale: 1, late: 0, changes: 0 }));
  it('gets a slower laptop to a steady 60 fps by drawing fewer pixels', () => { const r = drive(26, 5, 120); expect(r.scale).toBeLessThan(0.8); expect(r.late).toBeLessThan(0.05); });
  it('does not blur the picture when fewer pixels do not help', () => expect(drive(30, 29, 30).scale).toBe(1));
  it('never draws more pixels than the limit of the quality level', () => {
    Object.assign(globalThis, { devicePixelRatio: 2 });
    for (const q of Object.values(QUALITY)) { expect(density(q, 2560, 1440) ** 2 * 2560 * 1440).toBeLessThanOrEqual(q.megapixels * 1e6 + 1); expect(density(q, 1280, 720)).toBe(q.pixelRatio); }
  });
});
