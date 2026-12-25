import type { BufferGeometry } from 'three';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Texture } from 'three';
import { expect, it } from 'vitest';
import { CARS } from '../src/data/cars';
import { buildBody, makerWheel, wheelWidth } from '../src/render/carBody';
import { CAR_FILES, FILE_TEX, fitCar, readCar } from '../src/render/carFile';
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

it('cars that come from files are whole, fit their sizes and have usable normals', async () => {
  const bad: Record<string, number> = {}, print = new Texture();
  for (const [id, e] of Object.entries(CAR_FILES)) {
    const car = CARS.find((c) => c.id === id)!, path = join(import.meta.dirname, '../public/cars', e.file + '.glb'); expect(car, id).toBeTruthy(); expect(existsSync(path), path).toBe(true); const b = readFileSync(path), raw = await readCar(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    for (const type of [car.body.type, 'gt'] as const) for (const driver of [true, false]) { // the same car on the road, and dressed for racing
      const spec = { ...car, body: { ...car.body, type } }, F = fitCar(raw, spec, !!e.wing, !!e.badge, driver, print), look = (what: string, g: BufferGeometry) => { const n = broken(g); if (n) bad[`${id} ${type} ${what}`] = n; const ix = g.index!; let top = 0; for (let i = 0; i < ix.count; i++) top = Math.max(top, ix.getX(i)); expect(top, what).toBeLessThan(g.attributes.position.count); };
      expect(F.levels.length).toBe(3); F.levels.forEach((l, i) => { look(`body ${i}`, l.body); if (l.glass) look(`glass ${i}`, l.glass); expect(l.shadow[1]).toBeGreaterThan(900); expect(l.show[0] + l.show[1]).toBe(l.shadow[0]); expect(l.shadow[0] + l.shadow[1]).toBe(l.body.index!.count); });
      for (const l of F.levels.slice(1)) for (const t of [FILE_TEX.spoke, FILE_TEX.spun]) { const m = l.body.attributes.aMat; let n = 0; for (let i = 0; i < m.count; i++) if (Math.round(m.getW(i) * 12.75) === t) n++; expect(n, `${e.file}: spokes and disc for fast wheels far away; pack the file again with scripts/packCars.ts`).toBeGreaterThan(0); }
      F.wheel.forEach((w, i) => { look(`wheel ${i}`, w.sharp); look(`disc ${i}`, w.smear); w.round.forEach((g) => look(`round ${i}`, g)); w.caliper?.forEach((g) => look(`caliper ${i}`, g)); w.sharp.computeBoundingBox(); expect(Math.abs(w.sharp.boundingBox!.max.y - car.body.rim!)).toBeLessThan(0.004); });
      const box = F.levels[0].body.boundingBox!; expect(Math.abs(box.max.z - box.min.z - car.body.length)).toBeLessThan(0.2); expect(F.seat[0][2] - F.seat[1][2]).toBeCloseTo(car.body.wheelbase, 3); expect(F.seat[0][0] + F.half[0]).toBeLessThan(car.body.width / 2 + 0.03); expect(F.meta.head[2]).toBeGreaterThan(F.seat[0][2]); expect(F.meta.tail[2]).toBeLessThan(F.seat[1][2]);
    }
  }
  expect(bad).toEqual({});
});
