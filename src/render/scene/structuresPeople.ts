import * as THREE from 'three';
import type { Rng } from '../../core/math';
import { air, NO_METAL } from '../atmosphere';
import { people, type Cast } from '../peopleFile';
import { casts, unlit } from './structuresKit';
import type { Stage } from './stage';

/** Someone placed in the scenery. flip: left and right exchanged. fig: row of the far pictures; for the modelled people also says who it is. */
export interface Who { x: number; y: number; z: number; yaw: number; size: number; fig: number; top: number; bottom: number; ao: number; /** light from the lamps of a garage or a lounge, which are only painted bright */ lamp?: number; seed: number; flip: boolean; /** someone who comes and goes (structuresCrew): how much of him is there, 0..1 */ here?: number }
/** Closer than the first the full shape is drawn, closer than the second the plain one, beyond that a picture, m; for each quality level. */
export const SPAN: [near: number, solid: number][] = [[0, 20], [7, 42], [12, 42]];
/** One version gives way to the next over a short stretch: first the new one appears over the old, then the old one goes, so nobody turns see-through. Shares of the distance at which it begins, is half done, ends. */
const F0 = 0.86, F1 = 0.93, CREW = 130;
export const half = (level: number) => SPAN[level][1] * F1;
/** Distance to a person as it counts here: zoomed in, everything is nearer. GLSL. */
export const DIST = 'float dist(vec3 p){ float f=projectionMatrix[1][1]; return f>0.?distance(cameraPosition,p)*min(1.6/f,1.):1e6; }';
/** For the far pictures: how much of them is there. GLSL. */
export const BACK = (level: number) => `smoothstep(${(SPAN[level][1] * F0).toFixed(2)},${(SPAN[level][1] * F1).toFixed(2)},dist(ctr))`;
/** Grain that leaves out pixels of whoever is fading; it changes from frame to frame where frames are mixed. GLSL. */
export const GRAIN = (level: number) => `varying float vFade; uniform vec4 tick[1]; void thin(){ if(vFade<.999&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))${level ? '+tick[0].z' : ''})>=vFade) discard; }`;
/** Open sky (0..1) and lamp light of someone in one number, and back. */
export const seen = (w: Who) => Math.min(w.ao, 1) * 0.5 + Math.round((w.lamp ?? 0) * 40);
export const SEEN = 'vec2 seen(float v){ return vec2(fract(v)*2.,floor(v)*.025); }';
/** In the rain clothes get darker and shine a little, most where they face the sky; under a roof they stay dry. o: how much sky is seen, n: normal of the picture. GLSL. */
export const SOAK = (o: string, n: string) => `float soak=0.;\n#ifdef USE_FOG\n soak=airMix[0].w*smoothstep(.72,.98,${o})*(.55+.45*max(0.,dot(${n},viewMatrix[1].xyz)));\n#endif\n`;
/** Who does what. rain: dressed for it. */
const ROLES = {
  sit: { dry: ['sknee', 'slap', 'sshade', 'sclap', 'sknee', 'slap'], rain: ['shood', 'sknee', 'shood', 'slap'] }, stand: { dry: ['film', 'fold', 'hipp', 'clap', 'wave', 'film', 'fold', 'hipp', 'boy'], rain: ['rumb', 'rumb', 'hipp', 'fold', 'rumb', 'film'] }, rail: { dry: ['lean', 'film', 'fold', 'lean', 'hipp', 'clap'], rain: ['rumb', 'lean', 'rumb', 'hipp'] },
  cheer: { dry: ['wave', 'fist', 'clap', 'boy'], rain: ['fist', 'clap', 'wave', 'rumb'] }, marshal: { dry: ['mwait', 'mwait', 'mflag'], rain: ['mwait', 'mwait', 'mflag'] }, gun: { dry: ['pgun'], rain: ['pgun'] }, wheel: { dry: ['pwheel'], rain: ['pwheel'] }, jack: { dry: ['pjack'], rain: ['pjack'] }, board: { dry: ['pboard'], rain: ['pboard'] },
  talk: { dry: ['fold', 'hipp', 'fold', 'hipp', 'clap', 'film'], rain: ['rumb', 'fold', 'rumb', 'hipp'] }, mate: { dry: ['fold', 'hipp', 'fold', 'pboard'], rain: ['fold', 'hipp', 'pboard'] },
} as const;
export type Role = keyof typeof ROLES;
/** The first far picture of somebody who can play this part, but not again one of the last two. */
export function pick(c: Cast, role: Role, wet: boolean, rng: Rng, last: string[]) {
  const l = ROLES[role][wet ? 'rain' : 'dry']; let n: string = l[rng.int(0, l.length - 1)]; for (let k = 0; k < 4 && last.includes(n); k++) n = l[rng.int(0, l.length - 1)]; last.unshift(n); last.length = 2; return Math.max(0, c.far.list.findIndex((q) => q.name === n));
}

/** The place of the eye for the shadow pass, whose own camera is the sun: people drawn as shapes throw their own shadow, the others that of their picture. */
export const eye = { value: new THREE.Vector4() };
export const lens = (cam: THREE.Camera) => { const f = cam.projectionMatrix.elements[5]; return f > 0 ? Math.min(1.6 / f, 1) : 1e6; };
export const look = (cam: THREE.Camera) => { const e = cam.matrixWorld.elements; eye.value.set(e[12], e[13], e[14], lens(cam)); };
/** How far a key position is taken: bursts of movement with pauses, everybody in his own time. */
export const BUSY = /* glsl */ `vec2 busy(float t,float seed,float rate,float x){ float ph=seed*61.,on=smoothstep(.15,.6,sin(t*(.35+seed*.4)+ph)+.45*sin(t*.23+x*.05)),s=sin(t*rate*(.85+seed*.3)+ph); return on*vec2(max(s,0.),max(-s,0.)); }`;
const RATE: Record<string, number> = { clap: 13, sclap: 12, wave: 5, fist: 6, boy: 7 };

/**
 * Everybody who can come close, in one object: one call to the graphics card, however many there are. Each has two entries, first those of the plain shape,
 * then those of the full one, because while one gives way to the other both are drawn. Shadows are thrown by the plain ones.
 */
export class Crowd extends THREE.BatchedMesh {
  private readonly geo: [near: number, mid: number][]; private readonly near: number; private readonly o = new THREE.Object3D();
  constructor(readonly c: Cast, readonly who: Who[], m: THREE.Material, private readonly level: number, readonly tints: THREE.DataTexture) {
    const N = c.near, M = c.mid, near = SPAN[level][0], two = near > 0; super(who.length * (two ? 2 : 1), M.attributes.position.count + (two ? N.attributes.position.count : 0), M.index!.count + (two ? N.index!.count : 0), m); this.near = near; this.sortObjects = false; this.frustumCulled = false;
    const part = (g: THREE.BufferGeometry, [v0, vn, i0, n]: number[]) => { const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) q.setAttribute(k, new THREE.BufferAttribute(a.array.subarray(v0 * a.itemSize, (v0 + vn) * a.itemSize), a.itemSize, a.normalized)); q.setIndex(new THREE.BufferAttribute(g.index!.array.subarray(i0, i0 + n), 1)); return this.addGeometry(q); };
    this.geo = c.people.map((p) => [two ? part(N, p.near) : -1, part(M, p.mid)]); for (const l of two ? [1, 0] : [1]) for (const w of who) this.setVisibleAt(this.addInstance(this.geo[c.far.list[w.fig] ? this.one(w) : 0][l]), false); who.forEach((_, i) => this.stand(i));
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.79); // nobody hides the sky from the ground around him (lightCover)
  }
  private one(w: Who) { const n = this.c.far.list[w.fig].name; return this.c.people.findIndex((p) => p.name === n); }
  /** Take over the place of someone who has moved. */
  stand(i: number) { const w = this.who[i], o = this.o; o.position.set(w.x, w.y, w.z); o.rotation.y = w.yaw; o.scale.setScalar(w.size); o.updateMatrix(); this.setMatrixAt(i, o.matrix); if (this.near) this.setMatrixAt(i + this.who.length, o.matrix); }
  private choose(cam: THREE.Camera, shade: boolean) {
    const k = lens(cam), e = cam.matrixWorld.elements, n = this.who.length, far = SPAN[this.level][1]; for (let i = 0; i < n; i++) { const w = this.who[i], d = w.here === 0 ? 1e9 : Math.hypot(w.x - e[12], w.y - e[13], w.z - e[14]) * k, end = w.here === undefined ? far : CREW; this.setVisibleAt(i, shade ? d < end * F1 : d < end && d >= this.near * F0); if (this.near) this.setVisibleAt(i + n, !shade && d < this.near); }
  }
  override onBeforeRender(r: THREE.WebGLRenderer, s: THREE.Scene, cam: THREE.Camera, g: THREE.BufferGeometry, m: THREE.Material, q: THREE.Group) { this.choose(cam, false); super.onBeforeRender(r, s, cam, g, m, q); }
  override onBeforeShadow(r: THREE.WebGLRenderer, o: THREE.Scene, cam: THREE.Camera, sun: THREE.Camera, g: THREE.BufferGeometry, m: THREE.Material, q: THREE.Group) { look(cam); this.choose(cam, true); super.onBeforeShadow(r, o, cam, sun, g, m, q); }
}
/** Colours of caps, umbrellas. */
const HATS: Record<string, number[]> = { film: [0x1a2740, 0xb5b2a8, 0x7a1c1c, 0x1d3324, 0x15171b, 0x8a7a58], rumb: [0x18263f, 0x111216, 0x173026, 0x4b1a22, 0x8d9092, 0x9a7418] };
/** The far picture has one colour of cap and one of umbrella: by how much to multiply it for this person. */
export function hat(c: Cast, w: Who, q: THREE.Color) { const n = c.far.list[w.fig].name, l = HATS[n]; if (!l) return q.setRGB(1, 1, 1); const t = c.people.find((p) => p.name === n)!.tint[6]; q.set(l[Math.floor(w.seed * 57) % 6]); return q.setRGB(q.r / t[0], q.g / t[1], q.b / t[2]); }
/** Colours of everybody by material, one row each. What is left over in the fourth number: 0 open sky and lamps, 1 seed, 2 pace, 3 left and right exchanged, 4 gets wet, 5 how far off the shape is still drawn, 6 how much of him is there. */
function colours(c: Cast, who: Who[], skin: (seed: number) => number, level: number) {
  const t = new THREE.DataTexture(new Float32Array(who.length * 28), 7, who.length, THREE.RGBAFormat, THREE.FloatType); who.forEach((_, i) => dress(t, c, who, i, skin, level)); t.needsUpdate = true; return t;
}
export function dress(to: THREE.DataTexture, c: Cast, who: Who[], i: number, skin: (seed: number) => number, level: number) {
  const d = to.image.data as unknown as Float32Array, q = new THREE.Color(), w = who[i], f = c.far.list[w.fig], p = c.people.find((p) => p.name === f.name)!, l = HATS[p.name]; for (let k = 0; k < 7; k++) { const t = k === 1 && w.top >= 0 ? q.set(w.top).toArray() : k === 2 && w.bottom >= 0 ? q.set(w.bottom).toArray() : k === 6 && l ? q.set(l[Math.floor(w.seed * 57) % 6]).toArray() : p.tint[k], g = k === 3 ? skin(w.seed) : k === 4 ? 0.7 + ((w.seed * 31.3) % 1) : 1; for (let a = 0; a < 3; a++) d[(i * 7 + k) * 4 + a] = t[a] * g; }
  [seen(w), w.seed, p.keys ? RATE[p.name] ?? 5 : 0, +w.flip, +(p.name !== 'rumb'), w.here === undefined ? SPAN[level][1] : CREW, w.here ?? 1].forEach((v, k) => (d[(i * 7 + k) * 4 + 3] = v));
}
const VERTEX = /* glsl */ `int me=int(getIndirectIndex(gl_DrawID)); bool full=me>=crowd; if(full) me-=crowd; vec4 w0=texelFetch(tints,ivec2(0,me),0),w1=texelFetch(tints,ivec2(1,me),0),w2=texelFetch(tints,ivec2(2,me),0); float turn=1.-2.*texelFetch(tints,ivec2(3,me),0).a; vec2 kp=vec2(0.); float ti=0.;
  #ifdef USE_FOG
    ti=airMix[0].z;
  #endif
  if(w2.a>0.) kp=busy(ti,w1.a,w2.a,getBatchingMatrix(getIndirectIndex(gl_DrawID))[3].x);`;
const PARS = /* glsl */ `uniform highp sampler2D tints; uniform float move; uniform int crowd; attribute vec4 aP1,aP2,aN1,aN2; ${BUSY}\n#ifdef USE_FOG\n uniform vec4 airMix[1];\n#endif\n`;
const MOVE = /* glsl */ `transformed+=(aP1.xyz*kp.x+aP2.xyz*kp.y)*move; { float ph=w1.a*61.,h=max(0.,transformed.y-.3); transformed.xz+=h*vec2(.006*sin(ti*(.5+w1.a)+ph),.005*sin(ti*(.37+w1.a*.6)+ph*1.7)); transformed.x*=turn; }`;
function skinMaterial(c: Cast, tints: THREE.Texture, n: number, level: number) {
  const near = SPAN[level][0], [a, b, e] = [near * F0, near * F1, near].map((v) => v.toFixed(2));
  const m = new THREE.MeshStandardMaterial({ map: c.tex.colour, normalMap: c.tex.surface, normalScale: new THREE.Vector2(1, -1), roughness: 0.8, metalness: 0, alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => {
    s.uniforms.tints = { value: tints }; s.uniforms.move = { value: c.move }; s.uniforms.crowd = { value: n }; s.uniforms.tick = air.beamN;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec4 vTint; varying vec4 vWho; varying float vFade; ${DIST} ${SEEN}`).replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${PARS}`).replace('#include <beginnormal_vertex>', `${VERTEX} vec3 objectNormal=normalize(normal.xyz+(aN1.xyz*kp.x+aN2.xyz*kp.y)*2.); objectNormal.x*=turn; int kind=int(aP1.w*32767.+.5); vec2 se=seen(w0.a); vTint=vec4(texelFetch(tints,ivec2(kind,me),0).rgb,se.y); vWho=vec4(se.x,float(kind),turn,kind==6?1.:texelFetch(tints,ivec2(4,me),0).a); { float dd=dist(batchingMatrix[3].xyz),to=texelFetch(tints,ivec2(5,me),0).a; vFade=(full?1.-smoothstep(${b},${e},dd):min(1.-smoothstep(to*${F1},to,dd),${near ? `smoothstep(${a},${b},dd)` : '1.'}))*texelFetch(tints,ivec2(6,me),0).a; }`).replace('#include <begin_vertex>', `vec3 transformed=position; ${MOVE}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vTint; varying vec4 vWho; ${GRAIN(level)}`).replace('#include <map_fragment>', 'thin();\n#include <map_fragment>\n vec4 sf=texture2D(normalMap,vNormalMapUv); diffuseColor.rgb*=vTint.rgb; if(gl_FrontFacing!=(vWho.z>0.)&&vWho.y!=4.) diffuseColor.rgb*=.35;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing', '(gl_FrontFacing==(vWho.z>0.))'))
      .replace('#include <normal_fragment_maps>', 'vec3 mapN=vec3((sf.xy*2.-1.)*normalScale,0.); mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy))); normal=normalize(tbn*mapN); ' + SOAK('vWho.x', 'normal') + ' soak*=vWho.w; diffuseColor.rgb*=1.-(vWho.y==3.?.1:.38)*soak;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vWho.y==3.?.52:vWho.y==5.?.6:vWho.y==0.?.55:vWho.y==4.?.62:.86;').replace('#include <metalnessmap_fragment>', NO_METAL).replace('#include <lights_physical_fragment>', 'roughnessFactor=mix(roughnessFactor,.34,soak*.75);\n#include <lights_physical_fragment>').replace('#include <lights_fragment_begin>', unlit())
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float o=sf.b*vWho.x; reflectedLight.indirectDiffuse*=o*(1.15+.35*(1.-sf.b)); reflectedLight.indirectSpecular*=o*o; reflectedLight.directDiffuse*=.55+.45*sf.b; reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.97,.9)*vTint.a*(.62+.38*dot(normal,viewMatrix[1].xyz))*sf.b; if(vWho.y==3.) reflectedLight.directDiffuse+=reflectedLight.directDiffuse*vec3(.10,.0,-.03)*(1.-sf.b*.5); }');
  }; m.customProgramCacheKey = () => 'st-people' + level; return m;
}
function depthMaterial(c: Cast, tints: THREE.Texture, n: number) {
  const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = (s) => { s.uniforms.tints = { value: tints }; s.uniforms.move = { value: c.move }; s.uniforms.crowd = { value: n }; s.vertexShader = s.vertexShader.replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${PARS}`).replace('#include <begin_vertex>', `${VERTEX} vec3 transformed=position; ${MOVE}`); }; m.customProgramCacheKey = () => 'st-people-shade'; return m;
}
/** Shapes for all who can be seen from close by. */
export function bodies(S: Stage, who: Who[], skin: (seed: number) => number) {
  const c = people(); if (!c || !who.length) return null; const level = S.q.level, tints = colours(c, who, skin, level), m = skinMaterial(c, tints, who.length, level), b = new Crowd(c, who, m, level, tints); b.castShadow = S.q.shadows && casts(S); b.receiveShadow = casts(S); b.customDepthMaterial = depthMaterial(c, tints, who.length); S.group.add(b); S.disposables.push(b, m, b.customDepthMaterial, tints); return b;
}
