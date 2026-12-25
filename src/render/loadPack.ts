import * as THREE from 'three';

/** Sends finished pictures and shapes from a worker to the page: plain numbers go across, three.js objects are put together again on the other side. */
const LOOK = ['wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'generateMipmaps', 'flipY', 'colorSpace'] as const;
type Raw = THREE.TypedArray; type Dict = Record<string, unknown>;
/** Fails on anything it cannot rebuild, such as a canvas. `move` collects what is handed over rather than copied. */
export function pack(v: unknown, move: Transferable[]): unknown {
  const raw = (a: Raw) => { const c = a.slice(); move.push(c.buffer); return c; };
  if (v instanceof THREE.Texture) { const { data, width, height } = v.image as { data: Raw; width: number; height: number }; if (!data) throw new Error('not plain numbers'); return { is: 'picture', data: raw(data), width, height, look: LOOK.map((k) => v[k]), mips: (v.mipmaps as unknown as { data: Raw; width: number; height: number }[]).map((m) => ({ data: raw(m.data), width: m.width, height: m.height })) }; }
  if (v instanceof THREE.BufferGeometry) return { is: 'shape', attr: (Object.entries(v.attributes) as [string, THREE.BufferAttribute][]).map(([k, a]) => [k, raw(a.array), a.itemSize, a.normalized]), index: v.index && raw(v.index.array) };
  if (ArrayBuffer.isView(v)) return raw(v as Raw); if (Array.isArray(v)) return v.map((q) => pack(q, move)); if (typeof v !== 'object' || !v) return v;
  if (Object.getPrototypeOf(v) !== Object.prototype) throw new Error('not a plain object'); return Object.fromEntries(Object.entries(v).filter(([, q]) => typeof q !== 'function').map(([k, q]) => [k, pack(q, move)]));
}
export function unpack(v: unknown): unknown {
  if (typeof v !== 'object' || !v || ArrayBuffer.isView(v)) return v; if (Array.isArray(v)) return v.map(unpack);
  const o = v as Dict; if (o.is === 'picture') { const m = o.mips as unknown[], t = new THREE.DataTexture(o.data as Uint8Array<ArrayBuffer>, o.width as number, o.height as number); LOOK.forEach((k, i) => ((t as unknown as Dict)[k] = (o.look as unknown[])[i])); if (m.length) t.mipmaps = m as THREE.DataTexture['mipmaps']; t.needsUpdate = true; return t; }
  if (o.is === 'shape') { const g = new THREE.BufferGeometry(); for (const [k, a, n, norm] of o.attr as [string, Raw, number, boolean][]) g.setAttribute(k, new THREE.BufferAttribute(a, n, norm)); if (o.index) g.setIndex(new THREE.BufferAttribute(o.index as Raw, 1)); return g; }
  const r = Object.fromEntries(Object.entries(o).map(([k, q]) => [k, unpack(q)])); if (r.normalMap) r.dispose = () => { for (const t of Object.values(r)) if (t instanceof THREE.Texture) t.dispose(); }; return r;
}
