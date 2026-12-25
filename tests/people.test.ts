import { readFileSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { glb, readPeople } from '../src/render/peopleFile';

const file = (name: string) => { const b = readFileSync(`public/people/${name}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
/** Directions that are none. A shader makes "not a number" of them, and one such pixel ends up on everything that mirrors it. */
const none = (a: ArrayLike<number>, step: number, scale: number) => { let n = 0; for (let i = 0; i < a.length; i += step) if (!(Math.hypot(a[i], a[i + 1], a[i + 2]) * scale > 0.3)) n++; return n; };

it('everybody in the files has usable normals, corners and both shapes', async () => {
  const f = await readPeople(file('people.glb')), look = (g: BufferGeometry) => { const p = g.attributes.position.array, ix = g.index!.array; let far = 0, top = 0; for (const v of p) if (!(Math.abs(v) < 3)) far++; for (const i of ix) if (i > top) top = i; return { bad: none(g.attributes.normal.array, 4, 1 / 127), far, fits: top < g.attributes.position.count }; };
  expect(look(f.near)).toEqual({ bad: 0, far: 0, fits: true }); expect(look(f.mid)).toEqual({ bad: 0, far: 0, fits: true });
  expect(f.people.every((p) => p.near[3] > p.mid[3] && p.mid[3] > 0)).toBe(true); for (const p of f.people) expect(f.far.list.some((q) => q.name === p.name), p.name).toBe(true);
});
it('the driver in the file has usable normals', async () => {
  const f = await glb(file('driver.glb')); for (const k of [0, 1, 2]) { const m = f.mesh(k); expect(none(new Int8Array(m.d('NORMAL')), 4, 1 / 127), `shape ${k}`).toBe(0); expect(m.pos.every((v) => Math.abs(v) < 3)).toBe(true); }
});
