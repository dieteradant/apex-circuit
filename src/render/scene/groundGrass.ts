import * as THREE from 'three';
import { Rng, wrap } from '../../core/math';
import { air, NO_METAL } from '../atmosphere';
import { bladeReach, COLS, LEAF, TINT, v3, type Land } from './groundMaterials';
import { picture } from './groundTextures';
import type { Stage } from './stage';

/**
 * What stands on the verge round the camera: grass blade by blade, and loose stones on gravel. The verge is divided into patches of about two by one
 * metre. One mesh holds what grows on a patch; it is drawn once for every patch in sight, and the vertex shader reads from two tables where
 * that patch lies and what the ground is like there. Nothing is built or moved while driving.
 */
interface Ring { /** Seen up to, m */ to: number; /** Tufts or stones on a patch */ n: number; /** Rows of points along a blade */ rows: number; blades: number }
/** Share of the tufts that still stands at a distance. The rest has sunk into the ground, one after the other; those left grow wider. */
const THIN = 0.0118;

export function grass(S: Stage, L: Land, tables: [THREE.DataTexture, THREE.DataTexture]) {
  const high = S.q.level === 2, far = bladeReach(S), find = patches(S, tables, true, far); S.disposables.push(...tables);
  const rings: Ring[] = high ? [{ to: 6, n: 150, rows: 4, blades: 11 }, { to: 10, n: 106, rows: 3, blades: 8 }, { to: 15, n: 70, rows: 3, blades: 8 }, { to: 23, n: 42, rows: 2, blades: 7 }, { to: far, n: 21, rows: 2, blades: 7 }] : [{ to: 5, n: 96, rows: 4, blades: 9 }, { to: 9, n: 75, rows: 3, blades: 7 }, { to: 14, n: 50, rows: 3, blades: 7 }, { to: far, n: 29, rows: 2, blades: 6 }]; // no ring holds more tufts than still stand where it begins
  rings.forEach((o, k) => stand(S, tufts(o, rings[0].n), bladeMaterial(S, L, tables, far, o), find, k ? rings[k - 1].to : 0, o.to));
  const near = high ? 13 : 8, beds = patches(S, tables, false, near); stand(S, pebbles(high ? 210 : 120), stoneMaterial(S, L, tables, near), beds, 0, near);
}

type Finder = (cam: THREE.Camera, from: number, to: number, out: Float32Array) => number;
/** Sorts out once which patches of the verge can hold something, and finds those in sight of a camera, nearest first. */
function patches(S: Stage, tables: THREE.DataTexture[], green: boolean, reach: number): Finder {
  const t = S.t, W = COLS * 2, [P, K] = tables.map((q) => q.image.data as unknown as Float32Array), at: number[] = [], first = new Int32Array(t.n + 1), what = (i: number, c: number) => (green ? P[(i * W + c) * 4 + 3] : K[(i * W + c) * 4 + 1]);
  for (let i = 0; i < t.n; i++) {
    first[i] = at.length / 8; const j = wrap(i + 1, t.n);
    for (let c = 0; c < W; c++) {
      if (c % COLS === COLS - 1 || Math.max(what(i, c), what(i, c + 1), what(j, c), what(j, c + 1)) <= 0.01) continue; const a = (i * W + c) * 4, b = (j * W + c) * 4, wide = Math.hypot(P[a + 4] - P[a], P[a + 6] - P[a + 2]), m = Math.max(1, Math.round(wide / 1.15)); if (wide < 0.05) continue;
      for (let q = 0; q < m; q++) { const f = (q + 0.5) / m, mid = (u: number) => ((P[a + u] + P[b + u]) * (1 - f) + (P[a + 4 + u] + P[b + 4 + u]) * f) / 2; at.push(mid(0), mid(1), mid(2), Math.hypot(P[b] - P[a], P[b + 2] - P[a + 2], wide / m) / 2 + 0.35, i, c, q / m, 1 / m); }
    }
  }
  first[t.n] = at.length / 8; const A = new Float32Array(at), cells = new Map<string, number[]>(), key = (x: number, z: number) => `${Math.floor(x / 32)},${Math.floor(z / 32)}`; for (let i = 0; i < t.n; i++) { if (first[i] === first[i + 1]) continue; const q = key(t.x[i], t.z[i]); (cells.get(q) ?? cells.set(q, []).get(q)!).push(i); }
  const fr = new THREE.Frustum(), M = new THREE.Matrix4(), last = new THREE.Matrix4(), order = new Float64Array(6000); let n = 0, list = order.subarray(0, 0);
  /** Every ring asks in turn for the same camera: they share one search. */
  const search = (e: number[]) => {
    const x = e[12], y = e[13], z = e[14], cx = Math.floor(x / 32), cz = Math.floor(z / 32), R = Math.ceil((reach + 26) / 32), pl = fr.setFromProjectionMatrix(M).planes; n = 0;
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (const i of cells.get(`${cx + a},${cz + b}`) ?? []) for (let k = first[i]; k < first[i + 1] && n < order.length; k++) {
      const o = k * 8, X = A[o], Y = A[o + 1], Z = A[o + 2], r = A[o + 3], q = (X - x) ** 2 + (Y - y) ** 2 + (Z - z) ** 2; if (q >= reach * reach) continue;
      let seen = true; for (let p = 0; p < 4 && seen; p++) { const f = pl[p], v = f.normal; seen = v.x * X + v.y * Y + v.z * Z + f.constant > -r; } if (seen) order[n++] = Math.round(Math.sqrt(q) * 32) * 1048576 + k;
    }
    list = order.subarray(0, n).sort(); last.copy(M);
  };
  return (cam, from, to, out) => {
    if (!M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).equals(last)) search(cam.matrixWorld.elements); let m = 0;
    for (let i = 0; i < n && m < LIST; i++) { const d = Math.floor(list[i] / 1048576) / 32; if (d < from) continue; if (d >= to) break; const o = (list[i] % 1048576) * 8; for (let q = 0; q < 4; q++) out[m * 4 + q] = A[o + 4 + q]; m++; } return m;
  };
}
/** Draws `g` once per patch found between two distances. Chosen per camera, so each half of a split screen has its own. */
function stand(S: Stage, g: THREE.InstancedBufferGeometry, m: THREE.Material & { list: THREE.DataTexture }, find: Finder, from: number, to: number) {
  const list = m.list, out = list.image.data as unknown as Float32Array, mesh = S.mesh(g, m); S.disposables.push(list); mesh.frustumCulled = false; g.instanceCount = 0;
  mesh.onBeforeRender = (_r, _s, cam) => { g.instanceCount = cam.projectionMatrix.elements[5] < 0 ? 0 : find(cam, from, to, out); list.needsUpdate = g.instanceCount > 0; }; // not in the sides of the picture that car paint mirrors
}
const LIST = 1024, newList = () => { const t = new THREE.DataTexture(new Float32Array(LIST * 4), LIST, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };

/** All blades of one patch. position: side -1..1, height 0..1, blade within the tuft. aT: place on the patch, order in which tufts sink away, random. aB: direction, lean, length, random. */
function tufts(o: Ring, all: number) {
  const g = new THREE.InstancedBufferGeometry(), r = new Rng(151), pos: number[] = [], T: number[] = [], B: number[] = [], idx: number[] = [];
  for (let i = 0; i < o.n; i++) { // the first tufts of every ring are the same ones, so nothing changes place between rings
    const q = [(((i * 0.754877) % 1) + r.next() * 0.09) % 1, (((i * 0.56984) % 1) + r.next() * 0.09) % 1, (i + 0.5) / all, r.next()], own = new Rng(977 + i);
    for (let b = 0; b < o.blades; b++) { const v = [own.next() * 6.283, own.next(), own.next(), own.next()], base = pos.length / 3; for (let k = 0; k < o.rows; k++) for (const s of o.rows === 2 && k ? [0] : [-1, 1]) { pos.push(s, k / (o.rows - 1), b); T.push(...q); B.push(...v); } for (let k = 0; k + 1 < o.rows; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 2); if (o.rows > 2) idx.push(a + 2, a + 1, a + 3); } }
  }
  const at = new THREE.Float32BufferAttribute(pos, 3); g.setAttribute('position', at); g.setAttribute('normal', at); /* without one, three.js would shade every face flat */ g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(idx); return g;
}
/** Stones of one patch of gravel: cubes with their corners pulled about. */
function pebbles(n: number) {
  const g = new THREE.InstancedBufferGeometry(), r = new Rng(211), pos: number[] = [], nor: number[] = [], T: number[] = [], idx: number[] = [], F = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];
  for (let i = 0; i < n; i++) {
    const q = [r.next(), r.next(), (i + 0.5) / n, r.next()], s = 0.006 + 0.017 * r.next() ** 2.2, a = r.next() * 6.283, c = Math.cos(a), d = Math.sin(a), wx = s * (0.8 + 0.5 * r.next()), wz = s * (0.6 + 0.4 * r.next()), hy = s * (0.45 + 0.4 * r.next()), base = pos.length / 3, sink = r.next() * 0.7 - 0.25;
    for (let k = 0; k < 8; k++) { const x = (k & 1 ? 1 : -1) * (0.55 + 0.45 * r.next()), z = (k & 2 ? 1 : -1) * (0.55 + 0.45 * r.next()), up = k & 4 ? 0 : 1, y = (up ? 1 : -1) * (0.7 + 0.3 * r.next()), px = x * wx * (up ? 0.72 : 1), pz = z * wz * (up ? 0.72 : 1); pos.push(px * c - pz * d, (y + sink) * hy, px * d + pz * c); const l = Math.hypot(x, y * 1.3, z); nor.push((x * c - z * d) / l, (y * 1.3) / l, (x * d + z * c) / l); T.push(...q); }
    for (const k of F) idx.push(base + k);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 4)); g.setIndex(idx); return g;
}

/** Where a point of a patch lies: P = place and height of grass, I = metres from the road edge, gravel, kerb, metres outside the barrier. */
const PLACE = /* glsl */ `
  uniform highp sampler2D tList,tVerge,tKind; uniform sampler2D tMac,tSward;
  void place(vec2 q,out vec4 P,out vec4 I,out vec3 up,out vec3 along,out float seed){
    vec4 k=texelFetch(tList,ivec2(gl_InstanceID,0),0); int r0=int(k.x),r1=(r0+1)%textureSize(tVerge,0).y,c=int(k.y); seed=fract(sin(dot(k.xyz,vec3(12.9898,78.233,37.719)))*4375.85); q=fract(q+vec2(seed,fract(seed*61.7))); q.y=k.z+q.y*k.w;
    vec4 a=texelFetch(tVerge,ivec2(c,r0),0),b=texelFetch(tVerge,ivec2(c+1,r0),0),d=texelFetch(tVerge,ivec2(c,r1),0),e=texelFetch(tVerge,ivec2(c+1,r1),0); P=mix(mix(a,b,q.y),mix(d,e,q.y),q.x); up=normalize(cross(d.xyz-a.xyz,b.xyz-a.xyz)); up*=sign(up.y); along=normalize(d.xyz-a.xyz+1e-5);
    I=mix(mix(texelFetch(tKind,ivec2(c,r0),0),texelFetch(tKind,ivec2(c+1,r0),0),q.y),mix(texelFetch(tKind,ivec2(c,r1),0),texelFetch(tKind,ivec2(c+1,r1),0),q.y),q.x); }`;
const PLAIN = (s: { fragmentShader: string }, rough: string, shine: string) => { s.fragmentShader = 'varying vec3 vTint;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb=vTint;').replace('#include <roughnessmap_fragment>', `float roughnessFactor=${rough};`).replace('#include <metalnessmap_fragment>', NO_METAL).replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal), nonPerturbedNormal=normal;').replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n material.specularColor*=${shine}; material.specularColorBlended*=${shine}; material.specularF90*=${shine};`); };
const shared = (S: Stage, L: Land, tables: [THREE.DataTexture, THREE.DataTexture], list: THREE.DataTexture) => ({ tMac: { value: picture('macro') }, tSward: { value: picture('sward') }, tVerge: { value: tables[0] }, tKind: { value: tables[1] }, tList: { value: list }, uLush: v3(L.lush), uTurf: v3(L.turf), uStraw: v3(L.straw), uSoil: v3(L.soil), uGrav: v3(L.gravel), uLand: { value: new THREE.Vector4(L.dry, L.bare, L.farm, L.wood) }, uMown: { value: L.mown }, airMix: air.airMix });

/** Grass. Colour comes from the same rule as the turf under it, so the last blades melt into the ground. */
function bladeMaterial(S: Stage, L: Land, tables: [THREE.DataTexture, THREE.DataTexture], reach: number, o: Ring) {
  const wet = S.weather === 'wet', m = Object.assign(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide }), { list: newList() });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared(S, L, tables, m.list));
    s.vertexShader = `attribute vec4 aT,aB; uniform vec4 airMix[1]; uniform float uMown; uniform vec3 uSoil; varying vec3 vTint;\n${PLACE}\n${TINT}\n` + s.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */ `
      vec4 P,I; vec3 up,along; float seed; place(aT.xy,P,I,up,along,seed); float dist=distance(P.xyz,cameraPosition), rnd=fract(aT.w+seed), T=airMix[0].z, f=position.y, left=1./(1.+dist*dist*${THIN});
      if(left<aT.z||P.w<.01){ gl_Position=vec4(0.,0.,-2.,1.); return; } // sunk into the ground
      vec4 mA=textureLod(tMac,P.xz/137.,0.),mB=textureLod(tMac,P.zx/29.+.31,0.),mC=textureLod(tMac,P.xz/6.7+.17,0.),sw=textureLod(tSward,mat2(.8,.6,-.6,.8)*P.xz/8.,3.); float wild=smoothstep(.11,.22,P.w),dry=dryness(mA,mB,wild),clump=clamp(mC.b*.3+mC.a*.25+sw.a*.45+(sw.b-.5)*.9,0.,1.);
      float stripe=clamp(uMown*sin(I.x*2.6+mB.a*.3)*4.,-1.,1.)*(1.-wild), bare=smoothstep(-.12,.12,wornAt(mB,mC,dry))+smoothstep(.02,.3,I.y)+rutAt(I.x-1.74,I.z,mA,mB)*step(I.w,-.9);
      float grow=smoothstep(0.,.09,left-aT.z)*smoothstep(${reach.toFixed(1)},${(reach * 0.7).toFixed(1)},dist+rnd*4.)*(1.-clamp(bare*1.25-rnd*.3,0.,1.)*step(.05,rnd))*smoothstep(.4,.46,I.x-1.3*I.z+step(I.z,.5)*.4), tall=P.w*mix(.5+1.45*clump,.35+1.3*clump*clump+.25*mB.g,wild)*grow*(.34+.66*aB.z)*mix(1.,.5,aT.w*aT.w);
      // Some stalks carry a seed head, some a flower; the rest are blades
      float pick=fract(rnd*31.7+aB.w*.37), stalk=position.z<.5&&wild>.3?step(pick,.34):0., bloom=position.z>.5&&position.z<1.5?step(pick,.45*smoothstep(.56,.76,mB.b)*mix(.3,1.,wild)):0.;
      float wide=mix(.0032,.0042,wild)*(.7+.6*aB.w)*(1.-.92*f*f), an=aB.x+seed*6.283; vec3 out_=vec3(cos(an),0.,sin(an)); out_-=up*dot(out_,up);
      ${o.rows === 4 ? 'if(stalk>.5){ tall*=1.75; f=f<.5?f*1.5:f<.9?.76:1.; wide=f<.7?.0009:f<.9?.0035:.001; } else if(bloom>.5){ tall=tall*1.12+.015*grow; f=f<.5?f*2.7:f<.9?.93:1.; wide=f<.92?.0009:f<.96?.005:.004; }' : 'if(stalk>.5) tall*=1.6; if(bloom>.5){ tall=tall*1.1+.015*grow; wide=mix(.001,.005,f); }'}
      wide=max(wide,dist*${(0.0008 * (S.q.level === 2 ? 1 : 1.3)).toFixed(6)}*(1.-.75*f*f)*(stalk+bloom>.5?.8:1.)); vec3 side=normalize(cross(up,out_)+vec3(0.,0.,1e-4));
      // Tufts spread from their root; mowers and wind lay them over
      float lean=(.14+.95*aB.y*aB.y)*(stalk+bloom>.5?.3:1.); vec2 g=P.xz*.045-vec2(.8,.55)*T*.34; float gust=textureLod(tMac,g*.35,0.).b, sway=(.25+.9*gust)*(.7+.3*sin(T*(3.1+rnd)+rnd*40.+P.x*.7))*mix(.16,.36,wild);
      vec3 bend=out_*lean+along*stripe*.34+vec3(.82,0.,.57)*sway; vec3 at=P.xyz+out_*(.015+(.17-.05*wild)*fract(aB.w*7.3))+up*(tall*f*(1.-.22*dot(bend,bend)*f)-.008)+bend*tall*f*f+side*position.x*wide;
      vec3 face=normalize(cross(side,up*(1.-.3*f)+bend*2.*f)); face*=sign(dot(face,up)+.15); vec3 objectNormal=normalize(up*1.05+face*.75+side*position.x*.35);
      vec3 c=turfTint(clamp(dry+(aB.w-.5)*.34+(fract(rnd*7.7)-.5)*.3+(sw.b-.5)*.36,0.,1.),mB)*(.78+.4*fract(aB.w*13.1))*(1.+stripe*.14+(mC.b-.5)*.24)*(1.+(sw.b-.5)*1.3); c=mix(c,uStraw*1.05,stalk*.85*smoothstep(.2,.7,f));
      float deep=mix(.3,mix(1.4,1.15,dry),pow(f,.8)); if(bloom>.5){ float k=fract(rnd*5.3+floor(mA.g*9.)*.31); if(f>.9) c=k<.5?vec3(.46,.45,.39):k<.85?vec3(.45,.33,.04):vec3(.27,.16,.29); deep=mix(.5,1.,f); }
      vTint=c*mix(deep,1.02,smoothstep(${(reach * 0.45).toFixed(1)},${(reach * 0.95).toFixed(1)},dist)*.6)${wet ? '*.52' : ''};`)
      .replace('#include <begin_vertex>', 'vec3 transformed=grow<.02||tall<.006?vec3(0.):at;');
    PLAIN(s, wet ? '.42' : '.56', wet ? '.9' : '.6'); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', LEAF.replace('gLeaf', '1.'));
  };
  m.customProgramCacheKey = () => `ground:blade${wet},${reach},${o.rows},${S.q.level}`; return m;
}
/** Loose stones, in the colours of the gravel under them. */
function stoneMaterial(S: Stage, L: Land, tables: [THREE.DataTexture, THREE.DataTexture], reach: number) {
  const wet = S.weather === 'wet', m = Object.assign(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), { list: newList() });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared(S, L, tables, m.list));
    s.vertexShader = `attribute vec4 aT; uniform vec3 uGrav; varying vec3 vTint;\n${PLACE}\n` + s.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */ `
      vec4 P,I; vec3 up,along; float seed; place(aT.xy,P,I,up,along,seed); float dist=distance(P.xyz,cameraPosition),rnd=fract(aT.w+seed); vec4 mB=textureLod(tMac,P.zx/29.+.31,0.),mC=textureLod(tMac,P.xz/6.7+.17,0.);
      float grow=smoothstep(.25,.7,I.y+(mB.a-.5)*.3+(mC.a-.5)*.2-rnd*.15)*smoothstep(0.,.15,1.-smoothstep(${(reach * 0.35).toFixed(1)},${reach.toFixed(1)},dist)-aT.z)*smoothstep(-.3,-.8,I.w); grow=max(grow,step(rnd,.05*smoothstep(-.12,.05,I.y))*step(I.w,-.4)*smoothstep(${reach.toFixed(1)},${(reach * 0.6).toFixed(1)},dist));
      vec3 objectNormal=normal; vTint=uGrav*mix(vec3(.9,.96,1.06),vec3(1.1,1.,.86),fract(rnd*7.))*(.55+.95*fract(rnd*23.))*(.62+.38*smoothstep(-.6,.6,normal.y))${wet ? '*.55' : ''};`).replace('#include <begin_vertex>', 'vec3 transformed=grow<.02?vec3(0.):P.xyz+position*grow*1.15;');
    PLAIN(s, wet ? '.35' : '.9', wet ? '1.' : '.5');
  };
  m.customProgramCacheKey = () => `ground:stone${wet},${reach}`; return m;
}
