import * as THREE from 'three';
import { keep, kept } from '../texgen';

/** Photographs of far trees (natureFlora). Each kind is only ever photographed once and kept by itself; for the track at hand they are put together, one row of pictures below the other. */
export interface Photo { map: THREE.DataTexture; aux: THREE.DataTexture; high: THREE.DataTexture; low: THREE.DataTexture; /** half the width of the outline at a few heights, share of its cell: cards are cut to it, so little empty picture is drawn */ wide: number[] }
interface Photos { map: THREE.DataTexture; aux: THREE.DataTexture; sun: THREE.DataTexture; wide: number[] }
interface Tree { species: string; variant: number }
let last = '';
/** All kinds in one, with the light of a high or a low sun. Only one track's set is held at a time. */
export function photos(kinds: Tree[], low: boolean, take: (k: Tree) => Photo): Photos {
  const name = (k: Tree) => k.species + k.variant, key = `nature:far:${kinds.map(name).join()}${low ? '~low' : ''}`, rows = kinds.map((k) => keep('nature:photo:' + name(k), () => take(k)));
  if (last && last !== key) { const p = kept.get(last) as Photos | undefined; if (p) for (const t of [p.map, p.aux, p.sun]) t.dispose(); kept.delete(last); } last = key;
  const join = (m: 'map' | 'aux' | 'high' | 'low') => { const t = rows[0][m], size = t.image.data!.length, d = new Uint8Array(size * rows.length), q = t.clone(); rows.forEach((r, i) => d.set(r[m].image.data as Uint8Array, i * size)); q.source = new THREE.TextureSource({ data: d, width: t.image.width, height: t.image.height * rows.length }); q.needsUpdate = true; return q; };
  return keep(key, () => ({ map: join('map'), aux: join('aux'), sun: join(low ? 'low' : 'high'), wide: rows.flatMap((r) => r.wide) }));
}
