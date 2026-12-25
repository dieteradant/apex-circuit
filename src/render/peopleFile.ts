import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * The people of a race weekend, modelled and dressed in Blender (scripts/people, scripts/packPeople.mjs) and stored in public/people/.
 * Everybody comes three times: near, in the middle, and as pictures from eight sides. As long as the files are not there, or if they fail, structuresFigures draws simpler people.
 */
export interface Someone { name: string; /** linear colours by material: fixed, top, bottom, skin, hair, shoes, extra */ tint: number[][]; /** how many key positions besides the first */ keys: number; /** first corner, corners, first index, indices */ near: number[]; mid: number[] }
export interface FarSheet { cols: number; rows: number; wide: number; tall: number; list: { name: string; key: string; size: number }[] }
export interface Cast { people: Someone[]; far: FarSheet; /** metres of a full key position */ move: number; near: THREE.BufferGeometry; mid: THREE.BufferGeometry; tex: Record<'colour' | 'surface' | 'farColour' | 'farNormal' | 'farMask', THREE.Texture> }

let cast: Cast | null = null, wait: Promise<void> | null = null;
export const people = () => cast;
/** 0: the simple people of before, for comparisons (dev pages, `people=0`). */
export const peopleMode = { on: true };

/** Unpack a file of ours. Also runs without a browser. */
export async function glb(buf: ArrayBuffer) {
  await MeshoptDecoder.ready; const v = new DataView(buf); if (v.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb file'); const nj = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, nj))), bin = new Uint8Array(buf, 28 + nj);
  const view = (i: number) => { const e = j.bufferViews[i].extensions.EXT_meshopt_compression, out = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset, e.byteOffset + e.byteLength), e.mode, e.filter); return out.buffer; };
  return { extras: j.extras as unknown, mesh(k: number) { const p = j.meshes[k].primitives[0], A = p.attributes as Record<string, number>, S = j.nodes[k].scale[0] / 32767, d = (n: string) => view(j.accessors[A[n]].bufferView), raw = new Int16Array(d('POSITION')), n = raw.length / 4, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) pos[i * 3 + c] = raw[i * 4 + c] * S; return { n, pos, d, has: (n: string) => A[n] !== undefined, ix: new Uint32Array(view(j.accessors[p.indices].bufferView)) }; } };
}
export async function readPeople(buf: ArrayBuffer) {
  const f = await glb(buf), mesh = (k: number) => {
    const { n, pos, d, ix } = f.mesh(k), g = new THREE.BufferGeometry(), nor = new Int8Array(d('NORMAL')); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(d('TEXCOORD_0')), 2, true));
    for (const [to, from] of [['aP1', '_POS1'], ['aP2', '_POS2']]) { const q = new Int16Array(d(from)); if (to === 'aP1') for (let i = 0; i < n; i++) q[i * 4 + 3] = nor[i * 4 + 3]; /* the material */ g.setAttribute(to, new THREE.BufferAttribute(q, 4, true)); } for (const [to, from] of [['aN1', '_NOR1'], ['aN2', '_NOR2']]) g.setAttribute(to, new THREE.BufferAttribute(new Int8Array(d(from)), 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
  };
  return { ...(f.extras as { people: Someone[]; far: FarSheet; move: number }), near: mesh(0), mid: mesh(1) };
}
export async function picture(url: string, colour: boolean, far: boolean) {
  const r = await fetch(url); if (!r.ok) throw new Error(url); const t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: far ? 'flipY' : 'none' })); t.flipY = false; t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = far ? 1 : 4; t.needsUpdate = true; return t;
}
/** Starts once, from the menu; a race waits for it at most a few seconds. */
export function fetchPeople(base = 'people/') {
  if (typeof createImageBitmap === 'undefined' || !peopleMode.on) return Promise.resolve();
  return (wait ??= (async () => { try { const [f, colour, surface, farColour, farNormal, farMask] = await Promise.all([fetch(base + 'people.glb').then((r) => { if (!r.ok) throw new Error('people.glb'); return r.arrayBuffer(); }).then(readPeople), picture(base + 'colour.webp', true, false), picture(base + 'surface.webp', false, false), picture(base + 'far-colour.webp', true, true), picture(base + 'far-normal.webp', false, true), picture(base + 'far-mask.webp', false, true)]); cast = { ...f, tex: { colour, surface, farColour, farNormal, farMask } }; } catch (e) { if (import.meta.env?.DEV) console.warn('people: ' + (e as Error).message); } })());
}
