import type { BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { CARS } from '../src/data/cars';
import { buildBody, makerWheel, wheelWidth } from '../src/render/carBody';
import { manned } from '../src/render/carDriver';
import { wheelGeometry } from '../src/render/wheels';

/** Corners whose normal is not a direction. A shader makes "not a number" of such a normal, and one pixel of that in the picture cars mirror ends up on all of them. */
function broken(g: BufferGeometry) { const a = g.attributes.normal, p = g.attributes.position; let n = 0; for (let i = 0; i < a.count; i++) if (!(Math.hypot(a.getX(i), a.getY(i), a.getZ(i)) > 0.3) || !Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))) n++; return n; }

it('every corner of every car, its wheels and its driver has a usable normal', () => {
  const bad: Record<string, number> = {}; const look = (what: string, g: BufferGeometry) => { const n = broken(g); if (n) bad[what] = n; };
  for (const car of CARS) {
    const b = buildBody(car), S = b.surface, race = S.race, full = manned(car, b, true);
    b.levels.forEach((l, i) => { look(`${car.id} skin ${i}`, l.skin); look(`${car.id} glass ${i}`, l.glass); look(`${car.id} parts ${i}`, l.parts); look(`${car.id} parts and driver ${i}`, full[i]); });
    for (const rear of [false, true]) for (const [k, g] of Object.entries(wheelGeometry(makerWheel(car), S.rim, wheelWidth(car, rear), car.maker, 0x9a9da0, race))) if ((g as BufferGeometry).isBufferGeometry) look(`${car.id} wheel ${k}`, g as BufferGeometry);
  }
  expect(bad).toEqual({});
});
