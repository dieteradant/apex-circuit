import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, fbm, noise2, Rng, smoothstep } from '../../core/math';
import type { Scenery } from '../../track/track';
import { air, NO_METAL } from '../atmosphere';
import { keep } from '../texgen';
import { picture, SLOPE, WALL } from './groundTextures';
import type { Site } from './natureWoods';
import type { Stage } from './stage';

/** Colour of the bare stone, the same as in groundMaterials, and how much moss sits on its upper side. */
const KIND: Partial<Record<Scenery, { tint: [number, number, number]; moss: number }>> = { alpine: { tint: [0.235, 0.225, 0.21], moss: 0.4 }, coast: { tint: [0.31, 0.25, 0.18], moss: 0.12 }, forest: { tint: [0.2, 0.19, 0.175], moss: 0.95 }, speedway: { tint: [0.33, 0.19, 0.12], moss: 0 } };

/** A broken block: it has parted along the beds and joints it once lay between, so it is more or less a crate; a few more breaks took its corners. Faces are plain, only the edges are worn. */
function block(seed: number, detail: number, cliff: boolean): THREE.BufferGeometry {
  return keep(`nature:block${seed}:${detail}:${cliff}`, () => {
    const r = new Rng('block' + seed + cliff), q = new THREE.IcosahedronGeometry(1, detail); q.deleteAttribute('uv'); q.deleteAttribute('normal'); const g = mergeVertices(q, 1e-4), p = g.attributes.position, d = new THREE.Vector3(), cuts: [THREE.Vector3, number][] = [], cut = (x: number, y: number, z: number, o: number, wob: number) => cuts.push([new THREE.Vector3(x + r.range(-wob, wob), y + r.range(-wob, wob), z + r.range(-wob, wob)).normalize(), o]);
    for (const e of [-1, 1]) { cut(e, 0, 0.1, r.range(0.66, 0.84), 0.2); cut(0, e, 0, cliff ? r.range(0.62, 0.78) : r.range(0.5, 0.72), 0.12); cut(0, 0, e, r.range(0.6, 0.8), 0.2); } for (let i = 0; i < (cliff ? 5 : 6); i++) cut(0, 0.1, 0, r.range(0.74, 0.98), 1);
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(p, i).normalize(); let k = 1.15, k2 = 1.4; for (const [n, o] of cuts) { const c = n.dot(d); if (c > 0.05) { const t = o / c; if (t < k) { k2 = k; k = t; } else if (t < k2) k2 = t; } } const worn = Math.pow(clamp(1 - (k2 - k) / 0.09, 0, 1), 2);
      d.multiplyScalar(k * (1 - 0.035 * worn + (fbm(d.x * 3.1 + seed * 7, d.y * 3.1 + d.z * 4.3, 3, seed + 3) - 0.5) * (0.05 + 0.12 * worn))); p.setXYZ(i, d.x, d.y, d.z);
    }
    g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  });
}

/** The rock of the ground laid on from three sides in the same size and place, so an outcrop and the slope round it are one; on it beds with dark joints between them, cracks, lichen, moss where rain settles and earth at the foot. */
function stoneMaterial(tint: [number, number, number], moss: number) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  m.onBeforeCompile = (s) => {
    s.uniforms.airMix = air.airMix; s.uniforms.tRock = { value: picture('rock') }; s.uniforms.tCliff = { value: picture('cliff') }; s.uniforms.tMac = { value: picture('macro') }; s.uniforms.rock = { value: new THREE.Vector4(...tint, moss) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp,vWn; varying float vLow;').replace('#include <project_vertex>', '#include <project_vertex>\n { mat4 im=modelMatrix*instanceMatrix; vWp=(im*vec4(transformed,1.)).xyz; vWn=transpose(inverse(mat3(im)))*objectNormal; vLow=position.y; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp,vWn; varying float vLow; uniform sampler2D tRock,tCliff,tMac; uniform vec4 rock;
      vec4 face(sampler2D t,vec3 q,vec3 a,out vec3 n){ vec4 x=texture2D(t,q.zy),y=texture2D(t,q.xz),z=texture2D(t,q.xy+.37); n=vec3(0.,x.y-.5,x.x-.5)*a.x+vec3(y.x-.5,0.,y.y-.5)*a.y+vec3(z.x-.5,z.y-.5,0.)*a.z; return x*a.x+y*a.y+z*a.z; }
      float rn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(12.9,78.2)),dot(i+vec2(1,0),vec2(12.9,78.2)),dot(i+vec2(0,1),vec2(12.9,78.2)),dot(i+vec2(1,1),vec2(12.9,78.2))))*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }`)
      .replace('#include <map_fragment>', `vec3 fc=normalize(cross(dFdx(vWp),dFdy(vWp))), wn=normalize(vWn); wn=normalize(mix(wn,fc*sign(dot(fc,wn)),.85)); /* breaks are plain, their edges sharp */ vec3 tw=pow(abs(wn),vec3(4.)), n1,n3, q=vWp; tw/=tw.x+tw.y+tw.z; q.y+=(q.x-q.z)*.13+(texture2D(tMac,vWp.xz/137.).r-.5)*9.; // the same lie of the beds as rockFace() in the ground
        vec4 c1=face(tCliff,q/${WALL}.,tw,n1),c3=face(tRock,vWp/4.3,tw,n3); float tone=max((1.+(c1.b-.5)*1.9)*(1.+(c3.b-.5)*.9),.12);
        vec3 rk=rock.rgb*tone, rn3=n1*.8+n3*.4, wN=normalize(wn-(rn3-wn*dot(rn3,wn))*${(2 * SLOPE).toFixed(1)});
        // Beds a hand to a forearm thick, each of its own tone and stepping back a little under the next; upright cracks that stop at a joint
        vec2 side=abs(wn.x)>abs(wn.z)?vWp.zy:vWp.xy; float far_=smoothstep(60.,18.,length(vViewPosition)), bend=rn(vWp.xz*.7+vWp.y*.3), bed=q.y*2.1+bend*1.6+rn(vWp.xz*.23)*3., bi=floor(bed), bf=bed-bi, up=1.-abs(wn.y);
        float joint=smoothstep(.0,.07,bf)*smoothstep(1.,.86,bf), cr=abs(rn(vec2(side.x*1.5+bi*7.3,side.y*.45+bi*3.1))-.5), cr2=abs(rn(vec2(side.x*3.7+3.,side.y*2.6))-.5), crack=min(smoothstep(0.,.035,cr),.35+.65*smoothstep(0.,.03,cr2));
        rk*=mix(1.,(.74+.52*fract(sin(bi*12.7)*437.5))*(.86+.28*bf),up); rk*=mix(1.,mix(.34,1.,joint),up*far_)*mix(1.,mix(.3,1.,crack),far_); wN=normalize(wN+vec3(0.,(bf-.5)*.5*up,0.)); rk*=.62+.38*smoothstep(-.5,.55,wN.y);
        float li=rn(vWp.xz*3.1+vWp.y*2.3)*.6+rn(vWp.zx*11.+vWp.y*8.)*.4; rk=mix(rk,vec3(.36,.37,.29)*(.7+.5*c3.b),smoothstep(.6,.68,li)*.55*far_); rk=mix(rk,vec3(.33,.21,.06),smoothstep(.72,.78,rn(vWp.zy*5.3+vWp.x*4.)*.6+rn(vWp.xy*19.+vWp.z*13.)*.4)*.3*far_);
        rk=mix(rk,vec3(.07,.055,.034),smoothstep(-.1,-.55,vLow+li*.4-.2)*.75);
        float ms=rock.w*smoothstep(.35,.75,wN.y+.5*(rn(vWp.xz*1.7)*.6+rn(vWp.xz*6.+vWp.y)*.4)-.18); rk=mix(rk,vec3(.062,.082,.022)*(.6+rn(vWp.xz*23.+vWp.y*9.)*.9),ms); diffuseColor.rgb=rk*(1.-.35*airMix[0].w);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.88,1.,ms),.35,airMix[0].w*(1.-ms*.7));')
      .replace('#include <metalnessmap_fragment>', NO_METAL).replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(wN,0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'natureStone'; return m;
}

/** All stones of a track: fine blocks near the camera, coarse ones further off, listed anew for every camera so only those in view are drawn. */
class Stones extends THREE.Object3D {
  readonly isLOD = true; readonly autoUpdate = true; private lists: { near: THREE.InstancedMesh; far: THREE.InstancedMesh; cast: THREE.InstancedMesh | null; casts: number }[] = []; private ball: Float32Array;
  constructor(S: Stage, shapes: [THREE.BufferGeometry, THREE.BufferGeometry][], m: THREE.Material, private all: { k: number; m: THREE.Matrix4 }[]) {
    super(); this.ball = new Float32Array(all.length * 4); const sp = new THREE.Sphere(); this.shadowFar = S.q.shadowFar;
    all.forEach((q, i) => { sp.copy(shapes[q.k][0].boundingSphere!).applyMatrix4(q.m); this.ball.set([sp.center.x, sp.center.y, sp.center.z, sp.radius], i * 4); });
    shapes.forEach((g, k) => {
      const n = all.filter((q) => q.k === k).length || 1, mesh = (g0: THREE.BufferGeometry) => { const q = new THREE.InstancedMesh(g0, m, n); q.count = 0; q.frustumCulled = false; q.receiveShadow = true; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.add(q); S.disposables.push(q); return q; }, l = { near: mesh(g[0]), far: mesh(g[1]), cast: null as THREE.InstancedMesh | null, casts: 0 }; this.lists.push(l);
      if (S.q.shadows) { const c = (l.cast = mesh(g[1])); c.castShadow = true; c.receiveShadow = false; c.frustumCulled = true; c.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); c.onBeforeShadow = () => { c.count = l.casts; }; c.onAfterShadow = () => { c.count = 0; }; } // drawn into the shadow maps only
    });
  }
  private shadowFar: number;
  update(cam: THREE.Camera) {
    const e = cam.matrixWorld.elements, B = this.ball, small = cam.projectionMatrix.elements[5] < 0 /* a side of the mirror picture for car paint */, k = clamp(1.732 / cam.projectionMatrix.elements[5], 0.4, 1.2); FR.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const l of this.lists) { l.near.count = l.far.count = 0; l.casts = 0; }
    for (let i = 0; i < this.all.length; i++) {
      const o = i * 4, q = this.all[i], l = this.lists[q.k], r = B[o + 3], d = Math.hypot(B[o] - e[12], B[o + 1] - e[13], B[o + 2] - e[14]); SP.center.set(B[o], B[o + 1], B[o + 2]); SP.radius = r; if (FR.intersectsSphere(SP)) { const to = !small && (d - r) * k < 9 + r * 4.5 ? l.near : l.far; to.setMatrixAt(to.count++, q.m); }
      if (l.cast && !small && d < Math.min(this.shadowFar, 12 + r * 45) + r) { SP.radius = r * 5 + 25; if (FR.intersectsSphere(SP)) l.cast.setMatrixAt(l.casts++, q.m); }
    }
    for (const l of this.lists) for (const [q, n] of [[l.near, l.near.count], [l.far, l.far.count], [l.cast, l.casts]] as [THREE.InstancedMesh | null, number][]) if (q && n) { const a = q.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, n * 16); a.needsUpdate = true; }
  }
}
const FR = new THREE.Frustum(), M4 = new THREE.Matrix4(), SP = new THREE.Sphere();

export function placeRocks(S: Stage, n: number) {
  const t = S.t, th = S.theme, K = KIND[t.def.scenery] ?? KIND.alpine!, lv = S.q.level, m = stoneMaterial(K.tint, K.moss), G = S.grid, span = G.n * G.cell, site = S.group.userData.site as Site; S.disposables.push(m);
  const shapes = [0, 1, 2, 3, 4, 5].map((i) => [block(i % 3, i < 3 ? [2, 4, 5][lv] : [4, 7, 10][lv], i > 2), block(i % 3, i < 3 ? 2 : [3, 3, 4][lv], i > 2)] as [THREE.BufferGeometry, THREE.BufferGeometry]), all: { k: number; m: THREE.Matrix4 }[] = [], o = new THREE.Object3D();
  const put = (k: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx: number, yaw: number, rz: number) => { o.position.set(x, y, z); o.rotation.set(rx, yaw, rz, 'YXZ'); o.scale.set(sx, sy, sz); o.updateMatrix(); all.push({ k, m: o.matrix.clone() }); };
  const grade = (x: number, z: number) => { const a = S.groundY(x + 5, z) - S.groundY(x - 5, z), b = S.groundY(x, z + 5) - S.groundY(x, z - 5); return { s: Math.hypot(a, b) / 10, yaw: Math.atan2(-a, -b) }; };
  // Loose stones: families of one large and several small, sunk by a third
  let c = 0; const N = Math.round(n * [0.4, 0.8, 1][lv]); for (let k = 0; k < N * 5 && c < N; k++) {
    const r = new Rng(`${t.def.id}stone${k}`), i = r.int(0, t.n - 1), sg = r.next() < 0.5 ? 1 : -1, s = 0.35 + 2 * r.next() ** 3, d = (sg > 0 ? t.barL[i] : t.barR[i]) + 1.6 + s * 1.5 + r.next() ** 2 * 60, x0 = t.x[i] + t.lx[i] * sg * d, z0 = t.z[i] + t.lz[i] * sg * d; if (t.inPitRange(i) && sg === t.pit.side) continue;
    for (let q = 0, w = r.int(1, 5); q < w; q++) { const f = q ? r.range(0.18, 0.5) : 1, a = r.range(0, 6.28), x = x0 + (q ? Math.cos(a) * s * r.range(1.1, 2.4) : 0), z = z0 + (q ? Math.sin(a) * s * r.range(1.1, 2.4) : 0), e = s * f; if (S.clearance(x, z) < e * 1.35 + 0.7 || (th.sea !== undefined && S.groundY(x, z) < th.sea - 1) || site.busy(x, z, e)) continue; put(r.int(0, 2), x, site.y(x, z) + e * 0.12, z, e * r.range(0.9, 1.35), e * r.range(0.6, 0.95), e * r.range(0.9, 1.3), r.range(-0.25, 0.25), r.range(0, 6.28), r.range(-0.25, 0.25)); c++; }
  }
  // Outcrops: bedrock breaking through where the land is steep, and along the water
  const big = Math.round((th.cliff ? 150 : th.sea !== undefined ? 240 : 14) * [0.4, 0.75, 1][lv]); let b = 0;
  for (let k = 0; k < big * 60 && b < big; k++) {
    const r = new Rng(`${t.def.id}ledge${k}`), ti = r.int(0, t.n - 1), sd = r.next() < 0.5 ? 1 : -1, td = sd * ((sd > 0 ? t.barL[ti] : t.barR[ti]) + 5 + r.next() * 110), side = k % 2 === 0, x = side ? t.x[ti] + t.lx[ti] * td : G.x0 + r.next() * span, z = side ? t.z[ti] + t.lz[ti] * td : G.z0 + r.next() * span, y = S.groundY(x, z), g = grade(x, z), shore = th.sea !== undefined && Math.abs(y - th.sea - 1.5) < 4; if (th.sea !== undefined && !shore && (g.s < 0.4 || y < th.sea)) continue; if (th.cliff && g.s < 0.5 + 0.3 * noise2(x / 60, z / 60, 4)) continue;
    // One ledge: blocks shoulder to shoulder along the contour line, largest in the middle
    const s0 = shore ? r.range(1.5, 4.5) : th.cliff ? r.range(1.4, 3.6) : r.range(1.6, 2.8), m0 = r.int(shore ? 1 : 3, th.cliff ? 9 : 4), ax = Math.cos(g.yaw), az = -Math.sin(g.yaw); let px = x, pz = z;
    for (let q = 0; q < m0; q++) {
      const s = s0 * (1 - 0.55 * Math.abs((q / m0) * 2 - 1)) * r.range(0.75, 1.15), wide = s * r.range(1.1, 1.7); if (q) { px += ax * wide * 1.05 + r.range(-0.3, 0.3) * s; pz += az * wide * 1.05 + r.range(-0.3, 0.3) * s; } if (S.clearance(px, pz) < wide * 1.1 + 1.5 || px < G.x0 || pz < G.z0 || px > G.x0 + span || pz > G.z0 + span || site.busy(px, pz, wide)) continue;
      const g2 = grade(px, pz); const into = s * 0.45 * smoothstep(0.35, 0.9, g2.s), qx = px - Math.sin(g2.yaw) * into, qz = pz - Math.cos(g2.yaw) * into; put(3 + r.int(0, 2), qx, site.y(qx, qz) - s * 0.32, qz, wide, s * r.range(0.8, 1.3) * (1 + 0.5 * clamp(g2.s - 0.6, 0, 1)), s, -clamp(g2.s, 0, 1.2) * 0.35, g2.yaw + r.range(-0.25, 0.25), r.range(-0.1, 0.1)); b++; // set into the slope and leaning back with it
    }
  }
  if (all.length) S.group.add(new Stones(S, shapes, m, all));
}
