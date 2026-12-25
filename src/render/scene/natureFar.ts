import * as THREE from 'three';
import { fbm, smoothstep } from '../../core/math';
import type { Scenery } from '../../track/track';
import { air, hazeByCorner, NO_METAL } from '../atmosphere';
import type { Stage } from './stage';

/** Which part of the far country is wooded (0..1), how high the trees stand, m, their share of conifers, and how high up they grow. */
const LAND: Partial<Record<Scenery, { share: number; high: number; fir: number; top: number }>> = { park: { share: 0.42, high: 19, fir: 0.1, top: 1e4 }, technical: { share: 0.45, high: 21, fir: 0.35, top: 1e4 }, endurance: { share: 0.45, high: 21, fir: 0.3, top: 1e4 }, forest: { share: 0.62, high: 22, fir: 0.85, top: 1e4 }, alpine: { share: 0.55, high: 20, fir: 1, top: 330 } };

/** Woods and hedgerows on the hills round the circuit, beyond the last single tree: upright strips standing on the rings of the far land, one behind the other, cut to a row of crowns. One mesh, one draw. */
export function farWoods(S: Stage) {
  const L = LAND[S.t.def.scenery]; if (!L) return; const pos: number[] = [], at: number[] = [], idx: number[] = [], lim = 0.5 + (0.5 - L.share) * 0.45;
  for (const o of S.group.children) {
    const g = (o as THREE.Mesh).geometry, P = g?.attributes?.position, B = g?.attributes?.aB; if (!P || !B || !g.index || B.getX(B.count - 1) < 3000) continue; const c = g.index.getX(2), rings = P.count / c; let last = 0;
    for (let r = 3; r < rings - 1; r++) {
      const out = B.getX(r * c + (c >> 1)); if (out - last < 45 + out * 0.03) continue; last = out; let u = r * 977, on = false;
      for (let i = 0; i < c; i++) {
        const k = r * c + i, x = P.getX(k), y = P.getY(k), z = P.getZ(k); if (i) u += Math.hypot(x - P.getX(k - 1), z - P.getZ(k - 1));
        const wood = fbm(x / 520 + 9, z / 520, 3, 21), hedge = Math.abs(fbm(x / 300, z / 300 + 5, 2, 8) - 0.5) < 0.025 && L.fir < 0.5 ? 0.35 : 0, h = L.high * Math.max(hedge, smoothstep(lim, lim + 0.05, wood)) * (1 - smoothstep(L.top * 0.8, L.top, y)), n = pos.length / 3; if (i && (h > 1 || on)) idx.push(n - 2, n, n - 1, n - 1, n, n + 1);
        pos.push(x, y - 2, z, x, y - 2 + (h > 1 ? h + 2 : 0), z); at.push(u, 0, wood, out, u, 1, wood, out); on = h > 1;
      }
    }
  }
  if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('strip', new THREE.Float32BufferAttribute(at, 4)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => {
    s.uniforms.fir = { value: L.fir }; s.uniforms.airMix = air.airMix; hazeByCorner(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 strip; varying vec4 vS; uniform vec4 airMix[1];').replace('#include <begin_vertex>', '#include <begin_vertex>\n vS=strip;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vS; uniform float fir;
      float r1(float x){ return fract(sin(x*127.1)*43758.55); }
      // One row of crowns: height of the outline, place on the crown, which crown
      vec3 row(float u,float wide,float s){ float p=u/wide+s,i=floor(p),f=(p-i-.5)*2.,a=r1(i+s*31.),b=r1(i*1.7+s*7.); f=clamp((f+(b-.5)*.5)*(.72+.3*a),-1.,1.); float q=step(b,fir); return vec3((.62+.38*a)*mix(sqrt(1.-f*f*.86),1.05-abs(f)*.95,q),f,a); }`)
      .replace('#include <map_fragment>', `float wide=fwidth(vS.x), blur=smoothstep(2.,9.,wide), fine=(r1(floor(vS.x*1.4)+floor(vS.y*22.)*57.)-.5)*.09*(1.-blur); vec3 a=row(vS.x,8.,.3),b=row(vS.x,6.,.7); b.x*=.86; float front=step(vS.y,b.x*.78+fine); vec3 c=front>.5?b:a; float top=mix(max(a.x,b.x)+fine,.84,blur); if(vS.y>top) discard;
        float up=clamp(vS.y/max(c.x*(front>.5?.78:1.),.05),0.,1.); diffuseColor.rgb=mix(vec3(.05,.068,.018),vec3(.028,.044,.018),step(.5,fir)*.8+.2*c.z)*(.75+.5*c.z)*mix(.22+.78*up*up,.62,blur);`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 toCam=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); toCam*=sign(toCam.z); vec3 sky=viewMatrix[1].xyz, along=normalize(cross(sky,toCam)); vec3 normal=normalize(toCam*.55+along*c.y*.8*(1.-blur)+sky*(.25+.7*up)); vec3 nonPerturbedNormal=normal;')
      .replace('#include <metalnessmap_fragment>', NO_METAL);
  }; m.customProgramCacheKey = () => 'natureFar';
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; S.disposables.push(g, m); S.group.add(mesh);
}
