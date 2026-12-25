import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NEAR_LAMPS } from './atmosphere';
import { iconPlace } from './cockpitDials';
import { alphaHint } from './post';
import { keep, surface, tileCells, tileFbm, tileNoise, type Surface } from './texgen';

export type V3 = [number, number, number];
type Shade = number | ((x: number, y: number, z: number) => number);

/** Collects parts by material and joins them, so a whole interior is a handful of draw calls. Shade is baked into vertex colours. */
export class Kit {
  private parts = new Map<string, THREE.BufferGeometry[]>();
  add(m: string, g: THREE.BufferGeometry, shade: Shade = 1, tint?: THREE.Color) {
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); g.clearGroups();
    const p = g.attributes.position, d = g.attributes.normal, c = new Float32Array(p.count * 3), t = tint ?? WHITE; for (let i = 0; i < d.count; i++) if (!(d.getX(i) || d.getY(i) || d.getZ(i))) d.setXYZ(i, 0, 0, 1); /* corners of faces without any size */ for (let i = 0; i < p.count; i++) { const k = typeof shade === 'number' ? shade : shade(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = t.r * k; c[i * 3 + 1] = t.g * k; c[i * 3 + 2] = t.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); (this.parts.get(m) ?? this.parts.set(m, []).get(m)!).push(g); return g;
  }
  /** A sheet fn(u, v), u and v 0..1. Texture coordinates are in metres. */
  sheet(m: string, fn: (u: number, v: number) => V3, nu: number, nv: number, shade: Shade = 1, flip = false) {
    const pos: number[] = [], uv: number[] = [], ix: number[] = [], at = (i: number, j: number) => new THREE.Vector3(...fn(i / nu, j / nv)), along = (n: number, p: (i: number) => THREE.Vector3) => { let s = 0; for (let i = 0; i < n; i++) s += p(i).distanceTo(p(i + 1)); return s; }, U = along(nu, (i) => at(i, nv >> 1)), V = along(nv, (j) => at(nu >> 1, j)); // round a tube too, where first and last point are the same
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { pos.push(...fn(i / nu, j / nv)); uv.push((i / nu) * U, (j / nv) * V); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; if (flip) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return this.add(m, g, shade);
  }
  /** Lengths of thread, each from a to b, lying `up` on the surface. */
  threads(m: string, list: [V3, V3, V3][], w = 0.0009, shade: Shade = 1) {
    const pos: number[] = [], nor: number[] = [], ix: number[] = [], uv: number[] = [], A = new THREE.Vector3(), B = new THREE.Vector3(), U = new THREE.Vector3(), S = new THREE.Vector3(), q = new THREE.Vector3(); if (!list.length) return;
    for (const [a, b, up] of list) { A.set(...a); B.set(...b); U.set(...up).normalize(); S.subVectors(B, A).cross(U).normalize(); const o = pos.length / 3; // a low roof: two feet and a ridge at the ends, higher in the middle
      for (const [t, h] of [[0, 0.1], [0.5, 1], [1, 0.1]]) for (const s of [-1, 0, 1]) { q.lerpVectors(A, B, t).addScaledVector(S, s * w * (t === 0.5 ? 0.62 : 0.42)).addScaledVector(U, s ? -w * 0.2 : w * 0.75 * h); pos.push(q.x, q.y, q.z); q.copy(U).addScaledVector(S, s * 1.3).normalize(); nor.push(q.x, q.y, q.z); uv.push(0, 0); }
      for (const r of [0, 3]) for (const e of [0, 1]) ix.push(o + r + e, o + r + e + 3, o + r + e + 1, o + r + e + 1, o + r + e + 3, o + r + e + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return this.add(m, g, shade);
  }
  /** One printed sign out of the sheet of symbols (see cockpitDials), facing +z before it is turned. */
  icon(n: number, w: number, x: number, y: number, z: number, rot: V3 = [0, 0, 0], tint?: THREE.Color, round = false) { const g = round ? new THREE.CircleGeometry(w / 4, 28) : new THREE.PlaneGeometry(w, w / 2), [u, v, du, dv] = iconPlace(n), q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, u + (round ? 0.25 + q.getX(i) / 2 : q.getX(i)) * du, v + q.getY(i) * dv); g.applyMatrix4(M4.makeRotationFromEuler(E.set(...rot))); g.translate(x, y, z); return this.add('print', g, 1, tint); }
  /** A flat ring that follows an outline, t wide. */
  frame(m: string, pts: [number, number, number][], t: number, depth: number, x: number, y: number, z: number, bevel = 0.0008, shade: Shade = 1, rot: V3 = [0, 0, 0]) { const s = outline(pts), cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length; s.holes.push(outline(pts.map(([a, b, r]) => [a - Math.sign(a - cx) * t, b - Math.sign(b - cy) * t, Math.max(r - t * 0.7, 0.001)]))); return this.plate(m, s, depth, x, y, z, bevel, shade, rot); }
  /** Rounded box, turned by rx, ry, rz. */
  box(m: string, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.006, rot: V3 = [0, 0, 0], shade: Shade = 1, tint?: THREE.Color) { const g = Math.min(w, h, d) < 0.0035 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, Math.max(w, h, d) < 0.02 ? 1 : 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(w, d), uv.getY(i) * Math.max(h, d)); g.applyMatrix4(M4.makeRotationFromEuler(E.set(...rot))); g.translate(x, y, z); return this.add(m, g, shade, tint); }
  /** Tube along points; r may change along the way. squash flattens it. */
  tube(m: string, pts: V3[], r: number | ((t: number) => number), seg = 24, sides = 10, shade: Shade = 1, closed = false) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), g = new THREE.TubeGeometry(c, seg, 1, sides, closed), p = g.attributes.position, uv = g.attributes.uv, L = c.getLength();
    for (let i = 0; i <= seg; i++) { const o = c.getPointAt(Math.min(i / seg, 1)), k = typeof r === 'number' ? r : r(i / seg); for (let j = 0; j <= sides; j++) { const q = i * (sides + 1) + j; p.setXYZ(q, o.x + (p.getX(q) - o.x) * k, o.y + (p.getY(q) - o.y) * k, o.z + (p.getZ(q) - o.z) * k); uv.setXY(q, uv.getX(q) * L, uv.getY(q) * 0.09); } }
    g.computeVertexNormals(); return this.add(m, g, shade);
  }
  /** Turned part: profile of radius and height along +z, placed at x, y, z. */
  turn(m: string, prof: [number, number][], x: number, y: number, z: number, rot: V3 = [0, 0, 0], seg = 32, shade: Shade = 1) { const g = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), seg); g.rotateX(Math.PI / 2); g.applyMatrix4(M4.makeRotationFromEuler(E.set(...rot))); g.translate(x, y, z); return this.add(m, g, shade); }
  /** Flat shape with a rolled edge, facing +z. */
  plate(m: string, s: THREE.Shape, depth: number, x: number, y: number, z: number, bevel = 0.002, shade: Shade = 1, rot: V3 = [0, 0, 0]) { const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 }); g.applyMatrix4(M4.makeRotationFromEuler(E.set(...rot))); g.translate(x, y, z); return this.add(m, g, shade); }
  build(mats: Record<string, THREE.Material>, to: THREE.Object3D, cast: boolean, made: THREE.BufferGeometry[]) {
    for (const [k, list] of this.parts) { const g = mergeGeometries(list.map((q) => { for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(n)) q.deleteAttribute(n); return q; }))!; list.forEach((q) => q.dispose()); const m = new THREE.Mesh(g, mats[k]); m.castShadow = cast; m.receiveShadow = true; m.renderOrder = -1; /* before the world, which it hides a third of */ to.add(m); made.push(g); }
  }
}
const WHITE = new THREE.Color(1, 1, 1), M4 = new THREE.Matrix4(), E = new THREE.Euler();
/** Closed outline with rounded corners. pts = x, y, corner radius. */
export function outline(pts: [number, number, number][]) {
  const s = new THREE.Shape(), n = pts.length; for (let i = 0; i < n; i++) { const [x, y, r] = pts[i], [ax, ay] = pts[(i + n - 1) % n], [bx, by] = pts[(i + 1) % n], la = Math.hypot(ax - x, ay - y), lb = Math.hypot(bx - x, by - y), a = Math.min(r, la / 2), b = Math.min(r, lb / 2), px = x + ((ax - x) / la) * a, py = y + ((ay - y) / la) * a; if (i) s.lineTo(px, py); else s.moveTo(px, py); s.quadraticCurveTo(x, y, x + ((bx - x) / lb) * b, y + ((by - y) / lb) * b); } s.closePath(); return s;
}

// ---- Surfaces: near white, so the material's colour decides. Metres per repeat in the names' order
const tex = {
  /** Moulded soft plastic and leather: small raised cells with creases. */
  grain: () => keep('ck-grain', () => surface(256, 256, [0.06, 0.06], (u, v, o) => { const [a, b, id] = tileCells(u, v, 26, 3), e = Math.min((b - a) * 2.4, 1), w = tileFbm(u, v, 6, 3, 5); o.h = (e ** 0.6 * 0.00035 + w * 0.0002) * (0.8 + id * 0.3); const k = 0.86 + 0.14 * e; o.r = o.g = o.b = k; o.rough = 0.62 + 0.16 * (1 - e) + w * 0.06; })),
  /** Leather with rows of punched holes, for the sides of a wheel. */
  punched: () => keep('ck-punched', () => surface(128, 128, [0.008, 0.008], (u, v, o) => { const a = Math.hypot(Math.min(u, 1 - u), Math.min(v, 1 - v)), b = Math.hypot(u - 0.5, v - 0.5), d = Math.min(a, b), h = Math.min(1, Math.max(0, (d - 0.085) / 0.05)), w = tileFbm(u, v, 9, 3, 5); o.h = -(1 - h) * 0.0004 + w * 0.00006; o.r = o.g = o.b = (0.12 + 0.8 * h) * (0.9 + 0.2 * w); o.rough = 0.62 + 0.3 * (1 - h); })),
  suede: () => keep('ck-suede', () => surface(256, 256, [0.05, 0.05], (u, v, o) => { const a = tileFbm(u, v, 40, 3, 9), b = tileFbm(u, v, 7, 3, 2); o.h = a * 0.0004; const k = 0.8 + 0.16 * a + (b - 0.5) * 0.07; o.r = o.g = o.b = k; o.rough = 0.98; })),
  weave: () => keep('ck-weave', () => surface(128, 128, [0.012, 0.012], (u, v, o) => { const x = u * 12, y = v * 12, s = (Math.floor(x) + Math.floor(y)) % 2, a = Math.sin((x % 1) * Math.PI), b = Math.sin((y % 1) * Math.PI); o.h = (s ? a * (0.6 + 0.4 * b) : b * (0.6 + 0.4 * a)) * 0.0002; const k = 0.7 + 0.3 * (s ? a : b) - 0.06 * tileNoise(u * 24, v * 24, 24); o.r = o.g = o.b = k; o.rough = 0.92; })),
  carbon: () => keep('ck-carbon', () => surface(128, 128, [0.024, 0.024], (u, v, o) => { const n = 8, x = Math.floor(u * n), y = Math.floor(v * n), warp = (x + y) % 4 < 2, q = warp ? (u * n) % 1 : (v * n) % 1, f = 0.55 + 0.45 * Math.sin(q * Math.PI), th = 0.88 + 0.12 * Math.sin((warp ? u : v) * n * 40); o.h = f * 0.00012; const k = (warp ? 1 : 0.42) * f * th; o.r = o.g = o.b = 0.25 + 0.75 * k; o.rough = warp ? 0.3 : 0.42; })),
};
/**
 * Light in the cabin. Shadow maps are too coarse for a steering wheel half a metre away, so sun through the windscreen is worked
 * out here: a point is lit when the line to the sun misses the roof. Sky light is not as weak as the real fraction would be: eyes
 * and cameras open up in there.
 */
export const cabinSun = { /** world to cabin space */ inv: { value: new THREE.Matrix4() }, /** direction to the sun in cabin space */ sun: { value: new THREE.Vector3(0, 1, 0) }, /** middle x, half width, roof height, how far ahead the roof starts */ roof: { value: new THREE.Vector4(0, 0.7, 0.2, 0.36) }, /** windscreen pillars: height of their feet, metres ahead, half the width between them at the foot and at the roof */ pil: { value: new THREE.Vector4(-0.3, 1, 0.7, 0.55) }, /** makes up for the contact shade of Post, which finds everything this close to the camera deep in a corner. x: sky light, y: direct light */ gain: { value: new THREE.Vector2(1, 1) }, /** soft light from the instruments at night: where they are, how strong, and its colour */ dials: { value: new THREE.Vector4(0, -0.3, -0.68, 0) }, glow: { value: new THREE.Color(1, 1, 1) } };
export function shell<T extends THREE.MeshStandardMaterial>(m: T, k: number): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.cabInv = cabinSun.inv; s.uniforms.cabSun = cabinSun.sun; s.uniforms.cabRoof = cabinSun.roof; s.uniforms.cabGain = cabinSun.gain; s.uniforms.cabPil = cabinSun.pil; s.uniforms.cabDials = cabinSun.dials; s.uniforms.cabGlow = cabinSun.glow;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform mat4 cabInv; uniform vec3 cabSun,cabGlow; uniform vec4 cabRoof,cabPil,cabDials; uniform vec2 cabGain; const float cabLamp=.7; uniform vec4 airLamp[${NEAR_LAMPS * 2}];
      // Does light from direction l reach the point q, or do the roof, the doors or one of the two pillars beside the windscreen stand in its way?
      float cabOpen(vec3 q,vec3 l){ float t=(cabRoof.z-q.y)/max(l.y,.02); vec3 h=q+l*t; float w=.012+.02*max(t,0.); float roof=smoothstep(-cabRoof.w-w,-cabRoof.w+w,h.z)*smoothstep(cabRoof.y+w,cabRoof.y-w,abs(h.x-cabRoof.x))*step(cabRoof.w,5.)*step(0.,t); float d=(cabRoof.y-(q.x-cabRoof.x)*sign(l.x))/max(abs(l.x),.02); float door=1.-smoothstep(-.03,.03,q.y+l.y*d+.27); float v=1.-max(roof,door);
        for(int i=0;i<2;i++){ float s=float(i)*2.-1.; vec3 a=vec3(cabRoof.x+s*cabPil.z,cabPil.x,-cabPil.y),e=vec3(cabRoof.x+s*cabPil.w,cabRoof.z,-cabRoof.w+.07)-a,n=cross(l,e); float m=length(n),k=dot(cross(a-q,l),n)/max(m*m,1e-5),f=dot(cross(a-q,e),n); if(f>0.&&k>-.05&&k<1.05) v*=smoothstep(.024,.05+.02*f/max(m*m,1e-3),abs(dot(a-q,n))/max(m,1e-3)); }
        return v; }`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 wp=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition,q=(cabInv*vec4(wp,1.)).xyz; float v=cabOpen(q,cabSun);
        #ifdef FUZZ
          { float g=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.); reflectedLight.indirectDiffuse*=1.+2.2*g*g*g; reflectedLight.directDiffuse*=1.+1.2*g*g*g; }
        #endif
        reflectedLight.directDiffuse*=v*cabGain.y; reflectedLight.directSpecular*=v*min(cabGain.y,1.); reflectedLight.indirectDiffuse*=${k.toFixed(2)}*cabGain.x; reflectedLight.indirectSpecular*=${(Math.min(k, 1) * 0.8).toFixed(2)}*cabGain.x;
        if(cabDials.w>0.){ // night: street lamps and signs one by one, whose light comes through the windows and wanders across the cabin as they pass; and the glow of the instruments
          vec3 V=normalize(vViewPosition); float a=max(material.roughness*material.roughness,.03),K=min(2./(a*a),900.);
          #ifdef USE_CLEARCOAT
            K=900.;
          #endif
          for(int i=0;i<${NEAR_LAMPS};i++){ vec4 L=airLamp[i*2]; vec3 d=L.xyz-wp; float l2=dot(d,d),w=max(1.-l2/(L.w*L.w*1.7),0.); if(w<=0.) continue; d*=inversesqrt(l2); vec3 e=airLamp[i*2+1].rgb*w*w/(l2+4.)*cabOpen(q,mat3(cabInv)*d)*cabLamp,l=mat3(viewMatrix)*d; reflectedLight.directDiffuse+=e*diffuseColor.rgb*max(dot(normal,l),0.); reflectedLight.directSpecular+=e*mix(vec3(.05),diffuseColor.rgb,metalnessFactor)*min(K*.08,30.)*exp(-K*(1.-dot(reflect(-V,normal),l)))*smoothstep(0.,.1,dot(normal,l)); }
          vec3 l=cabDials.xyz-q; float d=dot(l,l); vec3 n=normalize(mat3(cabInv)*(vec4(normal,0.)*viewMatrix).xyz),r=mat3(cabInv)*(vec4(reflect(-V,normal),0.)*viewMatrix).xyz; float shine=max(dot(r,l)/sqrt(d),0.); reflectedLight.directDiffuse+=cabGlow*cabDials.w*smoothstep(-.06,.05,-l.z)/(d*42.+1.)*(diffuseColor.rgb*(.2+.8*max(dot(n,l)/sqrt(d),0.))+mix(.05,.6,metalnessFactor)*pow(shine,mix(24.,4.,material.roughness))); }
        #ifdef USE_COLOR
          reflectedLight.indirectSpecular*=min(vColor.g*1.2,1.); reflectedLight.directSpecular*=min(vColor.g*1.5,1.);
        #endif
      }`);
  }; m.customProgramCacheKey = () => `cabin${k}`; return alphaHint(m, '2.0');
}
function mat(color: number, rough: number, t: Surface | null, metres: number, o: THREE.MeshPhysicalMaterialParameters & { k?: number; bump?: number } = {}) {
  const { k = 1.6, bump = 1, ...rest } = o, p = { color, roughness: rough, vertexColors: true, side: THREE.DoubleSide, ...rest }, m = 'clearcoat' in rest ? new THREE.MeshPhysicalMaterial(p) : new THREE.MeshStandardMaterial(p);
  if (t) for (const n of ['map', 'normalMap', 'roughnessMap'] as const) { const q = t[n].clone(); q.repeat.setScalar(1 / metres); q.needsUpdate = true; m[n] = q; } m.normalScale.setScalar(bump); if (rough > 0.9) m.defines = { ...m.defines, FUZZ: 1 }; /* suede and cloth are lit along their edges by standing fibres */ return shell(m, k);
}
export type CabinStyle = 'race' | 'modern' | 'older' | 'classic';
export function cabinMaterials(style: CabinStyle, accent: THREE.Color, signs: THREE.Texture | null = null) {
  // Hide on doors and lower dash: brown with cool or pale paint, black with warm paint. The driver's suit takes after the car
  const g = tex.grain(), old = style === 'classic', race = style === 'race', modern = style === 'modern', h = accent.getHSL({ h: 0, s: 0, l: 0 }), warm = h.s > 0.35 && (h.h < 0.2 || h.h > 0.9), hide = warm ? 0x202124 : [0x4b3324, 0x232427, 0x5d574c][Math.floor(h.l * 97) % 3], suit = new THREE.Color(0x23262c).lerp(accent, h.s > 0.2 ? 0.1 : 0.06);
  const print = mat(0xffffff, 0.42, null, 1, { k: 1 }) as THREE.MeshStandardMaterial; print.map = print.emissiveMap = signs; print.emissive.set(0xffffff); print.emissiveIntensity = 0; const led = mat(0x90979c, 0.35, null, 1, { k: 1 }) as THREE.MeshStandardMaterial; led.emissive.set(0xffffff); led.emissiveIntensity = 0;
  return {
    /** The part of the dash under the windscreen: matt, or it would show in the glass. */ soft: mat(old ? 0x221b17 : race ? 0x18191b : 0x1d1e20, 0.9, g, 0.034, { bump: 0.7 }),
    dash: race || modern ? mat(race ? 0x202124 : 0x1f2023, 0.97, tex.suede(), 0.09, { bump: 0.7 }) : mat(old ? 0x2a211b : 0x232427, 0.72, g, 0.06, { bump: 1.3 }),
    lower: race ? mat(0x3a3c40, 0.5, tex.carbon(), 0.024, { clearcoat: 0.8, clearcoatRoughness: 0.12 }) : mat(old ? 0x8a5330 : modern ? hide : 0x303236, 0.58, g, 0.06, { bump: 1.4 }),
    accent: race || modern ? mat(0x4a4c50, 0.45, tex.carbon(), 0.024, { clearcoat: 1, clearcoatRoughness: 0.08 }) : old ? mat(0x5b3018, 0.35, null, 1, { clearcoat: 1, clearcoatRoughness: 0.1 }) : mat(0x2b2d30, 0.42, null, 1),
    gloss: mat(0x0b0c0d, 0.14, null, 1, { k: 1.8 }), metal: mat(0xb9bdc1, 0.24, null, 1, { metalness: 1, k: 1.2 }), /** Brushed or anodised, never a mirror. */ satin: mat(old ? 0xb4b7ba : 0x80858a, 0.46, null, 1, { metalness: 1, k: 1.2 }), roof: mat(old ? 0x8d8576 : race ? 0x26282b : 0x3c3e42, 0.98, tex.weave(), 0.012, { k: 1.2, bump: 0.25 }),
    rim: race ? mat(0x26282b, 0.97, tex.suede(), 0.05) : old ? mat(0x5a3018, 0.3, null, 1, { clearcoat: 1, clearcoatRoughness: 0.07 }) : mat(0x1f2023, 0.5, g, 0.05, { bump: 1.2 }), /** Where the hands lie. */ grip: race ? mat(0x1d1e21, 0.96, tex.suede(), 0.05) : mat(0x26272a, 0.62, tex.punched(), 0.008, { bump: 1.2 }),
    stitch: mat(race ? 0xb03426 : modern && warm ? 0xc23a24 : 0xb5aca0, 0.75, null, 1), glove: mat(0xffffff, 0.66, g, 0.05, { k: 1.25, bump: 0.55 }), suit: mat(suit.getHex(), 0.92, tex.weave(), 0.012, { k: 1.2, bump: 0.3 }),
    paint: mat(accent.getHex(), 0.35, null, 1, { clearcoat: 1, clearcoatRoughness: 0.06, k: 0.9 }), rubber: mat(0x101113, 0.7, null, 1, { k: 1 }), /** Coloured by its corners: caps of buttons and switches. */ cap: mat(0xffffff, 0.38, null, 1, { k: 1.2 }), print, led,
  };
}
