import * as THREE from 'three';
import type { TimeOfDay, Weather } from '../data/types';
import { air, letGo, RH, RW, setRing } from './atmosphere';
import { CURLS, HEAPS, LUT_M, LUT_T, NOISE3, QUAD, RING, SHOW, SHOW_V, SKY } from './skyShaders';

/** Light for one time of day and weather. The sky, the colour of the sun and the haze all follow from the sun's height and the air. */
export interface Light {
  /** to the sun, or the moon at night */ sun: THREE.Vector3; sunColor: THREE.Color; sunI: number;
  /** where the sun stands in the sky picture. Close to `sun`, but may be lower: the light on the ground needs some height, the colours of a sunset do not */ skySun: THREE.Vector3;
  /** sunlight above the air, how much brighter than that it is taken to be on the ground, haze in the air (1 = clear day), haze per metre near the ground and how fast it thins out with height (per metre) */ power: number; sunK: number; haze: number; /** how much brighter the camera sees the sky than a meter would */ gain: number; fogD: number; mist: number; /** how clearly sunbeams stand in the haze */ beams: number;
  /** what the land throws back, light of towns on the sky */ ground: THREE.Color; town: THREE.Color;
  /** camera exposure, environment light strength, how much more of it falls on things than they mirror, 0 day .. 1 night */ exposure: number; env: number; fill: number; night: number;
  /** cloud cover 0..1, base and top in km, how heavy, thin high cloud 0..1, round heaps 0 .. long flat banks 1 */ cover: number; base: number; top: number; dense: number; cirrus: number; bank: number;
  /** picture: white balance, colour strength, contrast */ tint: THREE.Vector3; saturation: number; contrast: number; glare: number;
}
/** Colour of sunlight after crossing the air from direction y (sine of its height). */
function through(y: number, haze: number): THREE.Color {
  const o = [0, 0, 0], RG = 6360, r0 = RG + 0.1, end = -r0 * y + Math.sqrt(r0 * r0 * (y * y - 1) + 6460 ** 2); let last = 0;
  for (let i = 0; i < 60; i++) { const t1 = end * ((i + 1) / 60) ** 2, dt = t1 - last, t = (t1 + last) / 2, h = Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * y) - RG, a = Math.exp(-h / 8), m = Math.exp(-h / 1.2) * 0.0044 * haze, z = Math.max(0, 1 - Math.abs(h - 25) / 15); last = t1; [[5.802e-3, 0.65e-3], [13.558e-3, 1.881e-3], [33.1e-3, 0.085e-3]].forEach((k, q) => (o[q] += (k[0] * a + m + k[1] * z) * dt)); }
  return new THREE.Color(Math.exp(-o[0]), Math.exp(-o[1]), Math.exp(-o[2]));
}
const WHITE = new THREE.Color(1, 1, 1), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize(), RGB = (r: number, g: number, b: number) => new THREE.Color(r, g, b), T3 = (r: number, g: number, b: number) => new THREE.Vector3(r, g, b);
/** `town` 0..1: how much light a nearby city throws on the night sky. */
export function lighting(t: TimeOfDay, w: Weather, town = 0.25): Light {
  const base = { env: 1, beams: 1, sunK: 1, gain: 1, fill: 1.2, night: 0, town: RGB(0, 0, 0), glare: 0.035, mist: 0.007 };
  const L: Record<TimeOfDay, () => Omit<Light, 'sunColor' | 'sunI'>> = {
    dawn: () => ({ ...base, sun: V(-0.75, 0.17, 0.55), skySun: V(-0.75, 0.085, 0.55), power: 7.2, sunK: 1.15, fill: 1.5, haze: 4.2, fogD: 0.0026, mist: 0.045, ground: RGB(0.085, 0.085, 0.05), exposure: 2.3, cover: 0.34, base: 1.5, top: 2.3, dense: 0.8, cirrus: 0.9, bank: 0.6, tint: T3(0.97, 0.98, 1.1), saturation: 1.02, contrast: 0 }),
    noon: () => ({ ...base, gain: 1.4, sunK: 1.3, fill: 0.92, sun: V(0.5, 0.78, 0.38), skySun: V(0.5, 0.78, 0.38), power: 7.2, haze: 2, fogD: 0.0005, beams: 0.35, ground: RGB(0.1, 0.105, 0.06), exposure: 0.95, cover: 0.46, base: 1.2, top: 2.6, dense: 1, cirrus: 0.3, bank: 0, tint: T3(1, 1, 1), saturation: 1.04, contrast: 0 }),
    sunset: () => ({ ...base, gain: 1.15, sun: V(0.8, 0.15, -0.45), skySun: V(0.8, 0.095, -0.45), power: 7.6, sunK: 1.15, fill: 1.3, haze: 1.9, fogD: 0.00034, ground: RGB(0.09, 0.08, 0.05), exposure: 1.95, night: 0.25, cover: 0.46, base: 1.9, top: 3, dense: 0.9, cirrus: 1, bank: 0.7, tint: T3(1.07, 0.99, 0.93), saturation: 1.1, contrast: 0 }),
    night: () => ({ ...base, sun: V(0.35, 0.72, 0.4), skySun: V(0.35, 0.52, 0.6), power: 0.16, sunK: 1.6, haze: 1.4, fogD: 0.00045, ground: RGB(0.05, 0.05, 0.05), exposure: 1.9 - town * 0.35, env: 1.7, fill: 4.2, night: 1, town: RGB(0.0105, 0.0088, 0.0072).multiplyScalar(0.35 + town * 1.6), cover: 0.4, base: 1.6, top: 2.6, dense: 0.9, cirrus: 0.5, bank: 0.3, tint: T3(1, 1, 1), saturation: 1.05, contrast: 0, glare: 0.07 }),
  };
  const l = L[t]() as Light; l.sunColor = through((l.sun.y + l.skySun.y) / 2, l.haze); const m = Math.max(l.sunColor.r, l.sunColor.g, l.sunColor.b); l.sunI = l.power * l.sunK * m; l.sunColor.multiplyScalar(1 / m);
  if (t === 'night') l.sunColor.setRGB(0.72, 0.84, 1); else { l.sunColor.lerp(WHITE, 0.1); if (t === 'noon') l.sunColor.multiply(RGB(1, 0.965, 0.88)); } // some of the reddened light has been scattered and comes from beside the sun
  // Rain: the deck hides the sun, so all light comes from the sky
  if (w === 'wet') { l.sunI = 0; l.fill = t === 'night' ? 4.2 : 1.05; l.cover = 1; l.mist = 0.007; l.fogD = { dawn: 0.0021, noon: 0.0012, sunset: 0.0015, night: 0.0008 }[t]; l.glare = t === 'night' ? 0.085 : 0.03; if (t !== 'night') { l.contrast = 0.14; l.saturation *= 1.07; } l.exposure = { dawn: 4.6, noon: 1.7, sunset: 4.4, night: l.exposure }[t]; l.skySun.copy(l.sun); }
  return l;
}

const showMat = (map: THREE.Texture, l: Light, bodies: boolean, fine: THREE.Texture | null = null) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, defines: { ...(bodies ? { BODIES: 1 } : {}), ...(fine ? { FINE: 1 } : {}) }, uniforms: { map: { value: map }, fine: { value: fine }, sun: { value: l.skySun }, disc: { value: l.night > 0.9 ? new THREE.Vector3(1.5, 1.55, 1.6) : new THREE.Vector3().setFromColor(through(l.skySun.y, l.haze)).multiplyScalar(260 * Math.min(1, l.power / 7)) }, night: { value: l.night > 0.9 ? 1 : 0 }, rad: { value: l.night > 0.9 ? 0.0085 : 0.0062 }, time: { value: 0 } }, vertexShader: SHOW_V, fragmentShader: SHOW });

/** Kept from race to race, with its shaders. */ let maker: THREE.PMREMGenerator | null = null;
export class Sky {
  readonly mesh: THREE.Mesh; private cube: THREE.WebGLCubeRenderTarget; private curls = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  /** Sky colour just above the horizon, away from the sun and towards it. */
  readonly horizon = new THREE.Color(); readonly glow = new THREE.Color();
  constructor(private r: THREE.WebGLRenderer, readonly l: Light, size = 1024, seed = 0) {
    const tm = r.toneMapping, old = r.getRenderTarget(); r.toneMapping = THREE.NoToneMapping; this.cube = this.bake(size, seed); const ring = this.target(RW, RH, false); this.pass(RING, { map: { value: this.cube.texture } }, ring); r.readRenderTargetPixels(ring, 0, 0, RW, RH, this.ring); ring.dispose(); r.setRenderTarget(old); r.toneMapping = tm;
    const m = showMat(this.cube.texture, l, true, size > 600 ? this.curls.texture : null); this.mesh = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.measure(); // drawn after solid things, so hidden sky costs nothing
  }
  private target(w: number, h: number, linear: boolean) { return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: linear ? THREE.LinearFilter : THREE.NearestFilter, magFilter: linear ? THREE.LinearFilter : THREE.NearestFilter }); }
  private pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, to: THREE.WebGLRenderTarget, layers?: (z: number) => void) {
    const m = new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), c = new THREE.Camera(); q.frustumCulled = false;
    if (layers) for (let i = 0; i < to.depth; i++) { layers(i); this.r.setRenderTarget(to, i); this.r.render(q, c); } else { this.r.setRenderTarget(to); this.r.render(q, c); } letGo(this.r, m); q.geometry.dispose();
  }
  private bake(size: number, seed: number) {
    const l = this.l, haze = { value: l.haze }, lutT = this.target(256, 64, true), lutM = this.target(32, 32, true); this.pass(LUT_T, { haze }, lutT); this.pass(LUT_M, { haze, lutT: { value: lutT.texture } }, lutM);
    const box = new THREE.WebGL3DRenderTarget(128, 128, 128, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), z = { value: 0 }; box.texture.wrapS = box.texture.wrapT = box.texture.wrapR = THREE.RepeatWrapping; this.pass(NOISE3, { z }, box as unknown as THREE.WebGLRenderTarget, (i) => (z.value = (i + 0.5) / 128));
    if (size > 600) this.pass(CURLS, { N: { value: box.texture } }, this.curls);
    const f = (k: number) => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    const cover = { value: l.cover }, N = { value: box.texture }, sd = { value: new THREE.Vector3(f(1), f(2), f(3)) }, heaps = this.target(512, 512, true); heaps.texture.wrapS = heaps.texture.wrapT = THREE.RepeatWrapping; if (l.cover < 0.95) this.pass(HEAPS, { N, seed: sd, cover, bank: { value: l.bank }, thick: { value: l.top - l.base } }, heaps);
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d; void main(){ d=(modelMatrix*vec4(position,0.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY, uniforms: { haze, lutT: { value: lutT.texture }, lutM: { value: lutM.texture }, N, heaps: { value: heaps.texture }, sun: { value: l.skySun }, town: { value: l.town }, cover, base: { value: l.base }, top: { value: l.top }, dense: { value: l.dense }, E: { value: l.power }, gain: { value: l.gain }, night: { value: l.night }, cirrus: { value: l.cirrus }, seed: sd, steps: { value: size > 900 ? 74 : 54 } } });
    const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), s = new THREE.Scene(), b = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), m); s.add(b); new THREE.CubeCamera(0.1, 100, rt).update(this.r, s); b.geometry.dispose(); letGo(this.r, m); lutT.dispose(); lutM.dispose(); box.dispose(); heaps.dispose(); return rt;
  }
  private ring = new Uint16Array(RW * RH * 4);
  private measure() {
    const n = RW, buf = this.ring.subarray(RW * 4 * 6), F = THREE.DataUtils.fromHalfFloat, a = (Math.atan2(this.l.skySun.z, this.l.skySun.x) / (Math.PI * 2) + 1) % 1;
    const sum = (near: boolean, o: THREE.Color) => { let c = 0; o.setRGB(0, 0, 0); for (let i = 0; i < n; i++) { let e = Math.abs((i + 0.5) / n - a); e = Math.min(e, 1 - e); if (near ? e < 0.06 : e > 0.2) { o.r += F(buf[i * 4]); o.g += F(buf[i * 4 + 1]); o.b += F(buf[i * 4 + 2]); c++; } } o.multiplyScalar(1 / c); };
    sum(false, this.horizon); sum(true, this.glow);
  }
  /** Light and reflections for every material (its texture is the scene's environment): this sky, a dark line of land and trees, and the ground. */
  environment(): THREE.WebGLRenderTarget {
    const s = new THREE.Scene(), l = this.l; s.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), showMat(this.cube.texture, l, false)));
    const down = l.sunColor.clone().multiplyScalar((l.sunI * Math.max(l.sun.y, 0.05)) / Math.PI).multiplyScalar(0.35).add(this.horizon.clone().multiplyScalar(l.cover >= 1 ? 1.1 : 0.55)).add(l.town.clone().multiplyScalar(1.5)), lit = l.ground.clone().multiply(down);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: lit })); disc.rotation.x = -Math.PI / 2; disc.position.y = -0.35; s.add(disc);
    const land = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 0.7, 72, 1, true), new THREE.MeshBasicMaterial({ color: lit.clone().multiplyScalar(0.5).lerp(this.horizon, 0.12), side: THREE.BackSide })), p = land.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, 0.06 + 0.16 * Math.abs(Math.sin(i * 2.7) * Math.cos(i * 1.3))); s.add(land);
    const tm = this.r.toneMapping; this.r.toneMapping = THREE.NoToneMapping; const t = (maker ??= new THREE.PMREMGenerator(this.r)).fromScene(s, 0, 0.1, 50); this.r.toneMapping = tm; s.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); letGo(this.r, o.material as THREE.Material); } }); return t;
  }
  /** Give the haze this sky's colours. `ground` is the height where haze is thickest. */
  apply(scene: THREE.Scene, ground: number) { scene.fog = new THREE.FogExp2(0, this.l.fogD); scene.fog.color.copy(this.horizon).multiply(RGB(0.6, 0.78, 0.98)); air.airSun.value[0].copy(this.l.sun); air.airFill.value[0].set(...(this.l.night > 0.9 ? [0.9, 1, 1.16] : this.l.sun.y > 0.5 ? [1, 1, 1] : [1.05, 1, 0.95]) as [number, number, number], 0).multiplyScalar(this.l.fill).setW(this.l.sun.y > 0.5 && this.l.sunI > 1 ? 0.72 : 0.6); air.airBounce.value[0].set(0.2, 0.175, 0.125).multiply(T3(this.l.sunColor.r, this.l.sunColor.g, this.l.sunColor.b)).multiplyScalar(this.l.sunI * Math.max(this.l.sun.y, 0.3) * 1.5); setRing(this.ring); air.airMix.value[0].x = ground; air.airMix.value[0].y = this.l.mist; }
  update(time: number) { (this.mesh.material as THREE.ShaderMaterial).uniforms.time.value = time; }
  dispose() { letGo(this.r, this.mesh.material as THREE.Material); this.mesh.geometry.dispose(); this.cube.dispose(); this.curls.dispose(); }
}
