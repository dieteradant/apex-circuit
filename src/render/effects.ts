import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math';
import { letGo } from './atmosphere';
import { LAMPS_AT, lampUniforms } from './effectsLight';
import { keep, tileFbm } from './texgen';

/** Leave the picture's alpha as it is: it tells the camera about the material behind (see post.ts). */
const KEEP_ALPHA = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
const quads = (g: THREE.InstancedBufferGeometry) => { const q = new THREE.PlaneGeometry(1, 1); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); return g; };
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** What the sky and sun of a scene give to anything hanging in the air. Filled in just before drawing. */
const airLight = { sky: { value: new THREE.Color(1, 1, 1) }, sun: { value: new THREE.Color(0, 0, 0) }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, haze: { value: new THREE.Vector4() }, view: { value: new THREE.Vector2(1280, 720) },
  /** Frames drawn, 0 where pictures are not built up over time (low): shifts the grain of thin things. */ tick: { value: 0 }, /** The picture so far, for looking through drops; seenOn 0 = there is none. */ seen: { value: null as THREE.Texture | null }, seenOn: { value: 0 },
  /** Depth of the solid things drawn so far, while Mist draws; near, far, its pixels per pixel drawn, 1 = there is one. */ deep: { value: null as THREE.Texture | null }, deepAt: { value: new THREE.Vector4() }, /** The picture that goes with it. */ scene: { value: null as THREE.Texture | null } };
/** How far away the first solid thing in a pixel is. */
const DEEP = 'uniform highp sampler2D deep; uniform vec4 deepAt; float solid(vec2 p){ if(deepAt.w<.5) return 1e5; vec2 n=deepAt.xy; float d=texelFetch(deep,ivec2(p*deepAt.z),0).r; return 2.*n.x*n.y/(n.y+n.x-(d*2.-1.)*(n.y-n.x)); }';
/** Smoke and water in the air: colour already multiplied by cover. They hide the mirror of a wet road (alpha below 1) but not that a car is behind them (2). */
const VEIL = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendEquationAlpha: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
/** For things that cross the picture in one frame, such as rain: their colour is added, and the 2 they leave in the alpha keeps them out of the mix with earlier frames and out of motion blur (see Temporal). */
const FLEETING = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendEquationAlpha: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor } as const;
/** The sun's shadow map and its two near ranges, for things that ask at a point instead of on a surface. sunEnd: how far each range reaches (0 = no shadows). */
const sunMap = { sunShade: { value: null as THREE.Texture | null }, sunTo: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, sunEnd: { value: new THREE.Vector2() } };
const V4 = new THREE.Vector4(); let card: THREE.WebGLRenderer | null = null;
/** Let go of an effect's material but keep its shader for the next race. */
const free = (m: THREE.Material | THREE.Material[]) => { if (card && m instanceof THREE.ShaderMaterial) letGo(card, m); else [m].flat().forEach((q) => q.dispose()); };
function readLight(r: THREE.WebGLRenderer, scene: THREE.Scene) {
  card = r;
  const f = scene.fog as THREE.FogExp2 | null; if (f) { const c = f.color, l = (c.r + c.g + c.b) / 3; airLight.sky.value.setRGB(c.r * 0.45 + l * 0.6, c.g * 0.45 + l * 0.6, c.b * 0.45 + l * 0.6); /* all of the sky and the ground, not only the horizon: paler */  airLight.haze.value.set(f.color.r, f.color.g, f.color.b, f.density ?? 0); }
  const s = scene.children.find((o) => (o as THREE.Light).isLight && (o.type === 'SunLight' || o.type === 'DirectionalLight')) as THREE.Light | undefined; if (s) { airLight.sun.value.copy(s.color).multiplyScalar(s.intensity / Math.PI); airLight.sunDir.value.copy(s.position).normalize(); }
  const h = s?.castShadow ? ((s as THREE.DirectionalLight).shadow as unknown as { map: THREE.WebGLRenderTarget | null; _matrices?: THREE.Matrix4[]; _cascadeData?: THREE.Vector4[] }) : null, on = h?.map?.depthTexture && h._matrices && h._cascadeData; sunMap.sunShade.value = on ? h.map!.depthTexture : null; sunMap.sunEnd.value.set(0, 0); if (on) { for (let i = 0; i < 2; i++) sunMap.sunTo.value[i].copy(h._matrices![i]); sunMap.sunEnd.value.set(h._cascadeData![0].y, h._cascadeData![1].y); }
  r.getCurrentViewport(V4); airLight.view.value.set(V4.z, V4.w);
}

/** Tyre marks: a ring buffer of quads, one strip per wheel. They multiply what is below, so they are right in any light. */
export class SkidMarks {
  private N = 6000; private i = 0; private g = new THREE.BufferGeometry(); private pos: Float32Array; private al: Float32Array; readonly mesh: THREE.Mesh;
  private last = new Map<number, { x: number; y: number; z: number; l: number[] | null; r: number[]; a: number; run: number; fade: number }>();
  constructor() {
    this.pos = new Float32Array(this.N * 12); this.al = new Float32Array(this.N * 16); const idx = new Uint32Array(this.N * 6);
    for (let i = 0; i < this.N; i++) idx.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3], i * 6);
    // a: across -1..1, metres along, strength, 0 rubber .. 1 earth
    this.g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('a', new THREE.BufferAttribute(this.al, 4).setUsage(THREE.DynamicDrawUsage)); this.g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, toneMapped: false, ...KEEP_ALPHA, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { haze: airLight.haze },
      vertexShader: 'attribute vec4 a; varying vec4 v; varying float d; void main(){ v=a; vec4 p=modelViewMatrix*vec4(position,1.); d=-p.z; gl_Position=projectionMatrix*p; }',
      fragmentShader: `varying vec4 v; varying float d; uniform vec4 haze; float h(float x){ return fract(sin(x*91.7)*4373.5); } float n(float x){ float i=floor(x),f=fract(x); return mix(h(i),h(i+1.),f*f*(3.-2.*f)); }
        void main(){ float x=v.x+(n(v.y*.8+3.)-.5)*.16,w=fwidth(x),far=smoothstep(.12,.5,w); float rag=.86+.14*n(v.y*7.+sign(x)*31.),edge=1.-smoothstep(rag-.16-w,rag,abs(x)); // the edge is torn, not ruled
          float rib=smoothstep(.1,.24,abs(fract(x*2.5+.5)-.5)); rib*=1.-.35*smoothstep(.35,.5,abs(fract(v.y*9.+x*1.4)-.5)); // tread grooves
          float shoulder=.55+.62*smoothstep(.3,.8,abs(x)); // the shoulders press hardest and leave two dark lines
          float skip=mix(1.,.55+.45*smoothstep(.2,.6,n(v.y*2.6)),smoothstep(.75,.35,v.z)),patchy=(.6+.55*n(v.y*1.7+floor(x*2.5+.5)*13.)*n(v.y*.31+4.)+.22*n(v.y*23.+x*7.))*skip; // a light tyre hops and leaves gaps
          float speck=.75+.5*h(floor(v.y*60.)+floor(x*9.)*57.); float k=clamp(v.z*edge*shoulder*patchy*mix(mix(1.,rib,.35)*speck,.9,far),0.,.93)*exp(-d*haze.w); gl_FragColor=vec4(mix(vec3(1.),mix(vec3(.15,.15,.16),vec3(.42,.36,.28),v.w),k),1.); }` });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.onBeforeRender = (r, s) => readLight(r as THREE.WebGLRenderer, s as THREE.Scene);
  }
  /** One wheel's contact now. (lx, lz) points to the car's left, w = half the tyre's width, a = how dark, earth = off the road. */
  add(id: number, x: number, y: number, z: number, lx: number, lz: number, w: number, a: number, earth: number) {
    const p = this.last.get(id); if (a <= 0.02 && !p) return; if (!p) { this.last.set(id, { x, y, z, l: null, r: [], a: 0, run: Math.random() * 50, fade: 0 }); return; }
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 0.3) return; if (d > 4) { this.last.delete(id); return; }
    // Across the way the tyre moves: a sliding tyre paints with its length as well as its width
    const ux = dz / d, uz = -dx / d, c = ux * lx + uz * lz, half = Math.abs(c) * w + Math.sqrt(Math.max(0, 1 - c * c)) * 0.075; a = p.a + (a - p.a) * 0.55; if (a < 0.03) a = 0;
    const l = [x + ux * half, y + 0.012, z + uz * half], r = [x - ux * half, y + 0.012, z - uz * half], run = p.run + d;
    if (p.l && (a > 0 || p.a > 0)) { const k = this.i * 12, q = this.i * 16, P = this.g.attributes.position as THREE.BufferAttribute, A = this.g.attributes.a as THREE.BufferAttribute; this.pos.set(p.l, k); this.pos.set(p.r, k + 3); this.pos.set(l, k + 6); this.pos.set(r, k + 9); this.al.set([1, p.run, p.a, earth, -1, p.run, p.a, earth, 1, run, a, earth, -1, run, a, earth], q); P.addUpdateRange(k, 12); A.addUpdateRange(q, 16); P.needsUpdate = A.needsUpdate = true; this.i = (this.i + 1) % this.N; }
    if (a === 0) this.last.delete(id); else { p.x = x; p.y = y; p.z = z; p.l = l; p.r = r; p.a = a; p.run = run; }
  }
  clear() { this.al.fill(0); this.pos.fill(0); this.last.clear(); this.g.attributes.a.needsUpdate = this.g.attributes.position.needsUpdate = true; }
  dispose() { this.g.dispose(); free(this.mesh.material); }
}

/**
 * Four puffs of smoke, each worked out as a real little cloud: heaps of round billows, frayed by noise, through which light from six sides is followed.
 * Upper half of the picture: what the eye gets of light from the right, left, top and bottom. Lower half: from the front, from behind, how thick, fine wisps.
 */
const puffs = () => keep('puffs', () => {
  const T = 112, Z = 28, S = T * 2, out = new Uint8Array(S * S * 2 * 4), n = T * T * Z, D = new Float32Array(n), M = 32, R = new Float32Array(M ** 3); let q = 1; const rnd = () => ((q = Math.imul(q ^ (q >>> 15), 2246822519) + 0x9e3779b9), ((q ^ (q >>> 13)) >>> 0) / 4294967296); for (let i = 0; i < R.length; i++) R[i] = rnd();
  const noise = (x: number, y: number, z: number) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, a = i & 31, b = (i + 1) & 31, c = (j & 31) * M, d = ((j + 1) & 31) * M, e = (k & 31) * M * M, f = ((k + 1) & 31) * M * M, p = R[a + c + e], r = R[a + d + e], s = R[a + c + f], t = R[a + d + f], g = p + (R[b + c + e] - p) * u, h = r + (R[b + d + e] - r) * u, l = s + (R[b + c + f] - s) * u, m = t + (R[b + d + f] - t) * u, o = g + (h - g) * v; return o + (l + (m - l) * v - o) * w; };
  const light = Array.from({ length: 6 }, () => new Float32Array(n)), THICK = 9 / T;
  for (let k = 0; k < 4; k++) {
    const balls = Array.from({ length: 13 }, (_, i) => { const a = rnd() * 6.283, e = i ? 0.2 + rnd() * 0.34 : 0; return [Math.cos(a) * e, Math.sin(a) * e, (rnd() - 0.5) * 0.7, i ? 0.17 + rnd() * 0.2 : 0.42]; }), o = k * 40 + 7;
    for (let z = 0, i = 0; z < Z; z++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++, i++) {
      const X = ((x + 0.5) / T) * 2 - 1, Y = ((y + 0.5) / T) * 2 - 1, W = ((z + 0.5) / Z) * 2 - 1, edge = 0.97 - Math.sqrt(X * X + Y * Y + W * W * 0.7); if (edge <= 0) { D[i] = 0; continue; }
      const bx = noise(X * 2.2 + o, Y * 2.2, W * 2.2) - 0.5, by = noise(X * 2.2, Y * 2.2 + o, W * 2.2 + 9) - 0.5; let f = -1; for (const b of balls) { const dx = X + bx * 0.3 - b[0], dy = Y + by * 0.3 - b[1], dz = W - b[2]; f = Math.max(f, 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / b[3]); }
      const fray = noise(X * 4 + bx * 2 + o, Y * 4 + by * 2, W * 4) * 0.45 + noise(X * 9 + by * 3, Y * 9 + o, W * 9) * 0.33 + noise(X * 20, Y * 20, W * 20 + o) * 0.22; D[i] = clamp((f * 0.8 + (0.56 - fray) * 1.7 - 0.02) * 1.7, 0, 1) * Math.min(1, edge * 3.2);
    }
    // Light that gets through from each side, summed layer by layer; part of it is scattered on, so it reaches deeper than straight rays do
    const run = (L: Float32Array, step: number, lines: (f: (i: number) => void) => void, len: number, back: boolean) => lines((i0) => { let t = 0; for (let c = 0; c < len; c++) { const i = i0 + (back ? len - 1 - c : c) * step; t += D[i]; L[i] = 0.62 * Math.exp(-t * THICK * (step === T * T ? T / Z : 1)) + 0.38 * Math.exp(-t * THICK * 0.28 * (step === T * T ? T / Z : 1)); } });
    const rows = (f: (i: number) => void) => { for (let i = 0; i < n; i += T) f(i); }, cols = (f: (i: number) => void) => { for (let z = 0; z < Z; z++) for (let x = 0; x < T; x++) f(z * T * T + x); }, deep = (f: (i: number) => void) => { for (let i = 0; i < T * T; i++) f(i); };
    run(light[0], 1, rows, T, true); run(light[1], 1, rows, T, false); run(light[2], T, cols, T, true); run(light[3], T, cols, T, false); run(light[4], T * T, deep, Z, true); run(light[5], T * T, deep, Z, false);
    const ox = (k & 1) * T, oy = (k >> 1) * T, sum = [0, 0, 0, 0, 0, 0];
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { // seen from the front, which is the last layer
      sum.fill(0); let t = 1; for (let z = Z - 1; z >= 0; z--) { const i = z * T * T + y * T + x, a = t * (1 - Math.exp(-D[i] * 12 / Z)); if (a <= 0) continue; for (let j = 0; j < 6; j++) sum[j] += a * light[j][i]; t *= Math.exp(-D[i] * 12 / Z); }
      const a = 1 - t, m = 255 / Math.max(a, 1e-3), p = ((oy + y) * S + ox + x) * 4, p2 = p + S * S * 4; for (let j = 0; j < 4; j++) out[p + j] = a > 1e-3 ? sum[j] * m : 128; out[p2] = a > 1e-3 ? sum[4] * m : 200; out[p2 + 1] = a > 1e-3 ? sum[5] * m : 200; out[p2 + 2] = a * 255; out[p2 + 3] = clamp(tileFbm(x / T, y / T, 5, 4, k * 31 + 3) * 1.5 - 0.25, 0, 1) * 255;
    }
  }
  const t = new THREE.DataTexture(out, S, S * 2, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
});

/** Kinds of particle. */
export const PUFF = 0, SPARK = 1, DROP = 2; const W = 20;
/**
 * Smoke, dust, spray and sparks in one draw call. Puffs are turning, growing sprites with their own relief, lit by sun, sky and
 * lamps; they thin out near the ground and near the camera, so no edges show. Sparks and drops are streaks along their path.
 */
export class Particles {
  readonly mesh: THREE.Mesh; private n: number; private d: Float32Array; private live = 0; private buf: THREE.InstancedInterleavedBuffer; private g: THREE.InstancedBufferGeometry;
  // Per particle: position 3, size | velocity 3, turn | colour 3, strength | ground, kind + picture, age 0..1, turn speed | life, size at start, size to gain, drag
  private s: Float32Array; private order: Uint16Array; private key: Uint16Array; private steps = new Uint16Array(514); readonly eye = new THREE.Vector3(); private was = new THREE.Vector3(); private camV = { value: new THREE.Vector3() }; readonly rich: boolean; /** part of the full number of puffs */ readonly detail: number;
  constructor(n: number) {
    this.rich = n > 100; this.detail = n > 300 ? 0.62 : n > 100 ? 0.48 : 0.25; this.n = n * (this.rich ? 4 : 2); this.s = new Float32Array(this.n * W); this.d = new Float32Array(this.n * 16); this.order = new Uint16Array(this.n); this.key = new Uint16Array(this.n);
    const g = (this.g = quads(new THREE.InstancedBufferGeometry())), b = (this.buf = new THREE.InstancedInterleavedBuffer(this.d, 16)); b.setUsage(THREE.DynamicDrawUsage); ['p', 'v', 'c', 'm'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = 0;
    const U = { map: { value: puffs() }, camV: this.camV, ...sunMap, ...airLight, ...lampUniforms };
    const vertexShader = `attribute vec4 p,v,c,m; uniform vec3 sky,sun,sunDir; uniform vec4 haze; uniform vec2 view; uniform vec3 camV; uniform mediump sampler2DShadow sunShade; uniform mat4 sunTo[2]; uniform vec2 sunEnd; varying vec4 col; varying vec3 lit,L; varying vec2 u,q,up; varying vec4 k,air; varying vec2 soft; ${LAMPS_AT}
        float inSun(vec3 p,float d){ if(d>=sunEnd.y) return 1.; vec3 u=((d<sunEnd.x?sunTo[0]:sunTo[1])*vec4(p,1.)).xyz; return u.x<0.||u.x>1.||u.y<0.||u.y>1.?1.:textureLod(sunShade,vec3(u.xy,u.z-.0006),0.); }
        void main(){ float kind=floor(m.y/8.),pic=mod(m.y,8.); vec4 o=viewMatrix*vec4(p.xyz,1.); float dist=-o.z; vec3 lamp=lampsAt(p.xyz),amb=sky*1.05+lamp; col=c; q=position.xy*2.; L=vec3(0.);
          #ifndef STREAK
            if(kind>.5){ gl_Position=vec4(2.,2.,2.,1.); return; }
            float a=v.w,cs=cos(a),sn=sin(a),asp=1.08+.1*mod(pic,4.); vec2 e=vec2(position.x*asp*cs-position.y/asp*sn,position.x*asp*sn+position.y/asp*cs)*p.w; /* no puff is round */ vec3 mv=(viewMatrix*vec4(v.xyz-camV,0.)).xyz; float near=smoothstep(.7,2.6+p.w*.35+max(mv.z,0.)*.055,dist); /* the faster it comes, the earlier it thins out, or it would swell and be gone within two frames */ col.a*=near*smoothstep(260.,120.,dist)*mix(1.,.6,smoothstep(.45,1.3,p.w/dist)); if(col.a<.004){ gl_Position=vec4(2.,2.,2.,1.); return; }
            vec2 go=mv.xy-o.xy*mv.z/min(o.z,-.5); float gl=length(go); if(gl>.5){ vec2 gd=go/gl; o.xy+=gd*dot(e,gd)/p.w*min(gl*.02,p.w*1.3); } // smeared by the shutter
            o.xy+=e; vec3 s=(viewMatrix*vec4(sunDir,0.)).xyz; L=vec3(s.x*cs+s.y*sn,-s.x*sn+s.y*cs,s.z); up=vec2(sn,cs); u=(position.xy+.5)*.5; u+=vec2(mod(pic,2.),floor(pic*.5))*.5; u.y*=.5;
            float hi=dot(vec4(o.xyz,1.)-viewMatrix[3],viewMatrix[1]); k=vec4(hi-m.x,.12+p.w*.2,m.z,(1.+1.9*pow(clamp(dot(normalize(o.xyz),s),0.,1.),7.))*(inSun(p.xyz-vec3(0.,p.w*.2,0.),dist)+inSun(p.xyz+vec3(0.,p.w*.3,0.),dist))*.5); lit=amb;
          #else // never thinner than a pixel; thin ones get fainter instead
            if(kind<.5||p.w<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
            vec3 vel=(viewMatrix*vec4(v.xyz-camV*.8,0.)).xyz; vec4 tail=o-vec4(vel*v.w,0.); float px=1.1*dist/(projectionMatrix[1][1]*view.y*.5),w=max(p.w,px); vec2 dir=tail.xy/min(tail.z,-.1)-o.xy/min(o.z,-.1); vec2 nn=normalize(vec2(-dir.y,dir.x)+1e-5);
            o=mix(o,tail,position.y+.5); o.xy+=nn*position.x*w; col.a*=p.w/w; k=vec4(1.,-1.,m.z,0.); u=vec2(kind,0.); lit=kind<1.5?vec3(1.):amb+sun*.5; up=vec2(p.y<cameraPosition.y?0.:2.,0.); // as with the rain: what the wet road mirrors behind it stays
          #endif
          soft=vec2(dist,.3+p.w*.5); air=vec4(haze.rgb,1.-exp(-haze.w*dist)); gl_Position=projectionMatrix*o; }`;
    const fragmentShader = `uniform sampler2D map; uniform vec3 sun; varying vec4 col; varying vec3 lit,L; varying vec2 u,q,up; varying vec4 k,air; varying vec2 soft; ${DEEP}
        void main(){
          #ifdef STREAK
            float e=max(1.-q.x*q.x,0.)*max(1.-q.y*q.y,0.)*col.a; if(e<.02) discard; gl_FragColor=vec4(col.rgb*lit*e,up.x); ${OUT}
          #else
          vec4 B=texture2D(map,u+vec2(0.,.5)); float wear=k.z*.42,body=smoothstep(1.,.05,length(q)+(B.a-.5)*.7),d=body*smoothstep(wear,wear+1.1,B.b)*mix(1.,B.a*1.5,.35+.45*k.z); /* thins out from the middle, torn by its wisps: nowhere an edge */ float a=col.a*d*smoothstep(0.,k.y,k.x)*smoothstep(0.,soft.y,solid(gl_FragCoord.xy)-soft.x); if(a<.003) discard;
          vec4 A=texture2D(map,u); vec3 s=L*L; float fromSun=s.x*(L.x>0.?A.r:A.g)+s.y*(L.y>0.?A.b:A.a)+s.z*(L.z>0.?B.r:B.g); vec2 h=up*up; float fromSky=h.x*(up.x>0.?A.r:A.g)+h.y*(up.y>0.?A.b:A.a);
          fromSun=mix(.45,fromSun,body); fromSky=mix(.6,fromSky,body); /* the thin rim holds as little light as the rest, or it would draw a ring */ vec3 c=col.rgb*(lit*(.38+.5*fromSky+.15*B.r)+sun*fromSun*sqrt(fromSun)*k.w*1.1); gl_FragColor=vec4(mix(c,air.rgb,air.a),1.); ${OUT} gl_FragColor=vec4(gl_FragColor.rgb*a,a);
          #endif
        }`; // film curve first, then cover: on low this goes straight to the screen
    const make = (o: THREE.ShaderMaterialParameters) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader, fragmentShader, ...o }), streaks = new THREE.Mesh(g, make({ ...FLEETING, blendDst: THREE.OneFactor, defines: { STREAK: 1 } })); streaks.frustumCulled = false; streaks.renderOrder = 15;
    this.mesh = new THREE.Mesh(g, make(VEIL)); this.mesh.add(streaks); this.mesh.frustumCulled = false; this.mesh.renderOrder = 14; streaks.onBeforeRender = (r, s) => readLight(r as THREE.WebGLRenderer, s as THREE.Scene);
  }
  /** Free form particle; a shrinking one (grow below 0) is a spark. */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, grow: number, life: number, r: number, g: number, b: number, a: number) {
    if (grow >= 0) { this.add(PUFF, x, y, z, vx, vy, vz, size, grow * life, life, r, g, b, a, y - size, 1.5); return; }
    for (let i = this.rich ? 4 : 2; i > 0; i--) { const k = 0.3 + Math.random() * 1.1, h = 10 + Math.random() * 26; this.add(SPARK, x, y, z, vx * k + (Math.random() - 0.5) * 3, vy * k * 1.3, vz * k + (Math.random() - 0.5) * 3, 0.007 + Math.random() * 0.006, 0, life * (0.5 + Math.random() * 1.3), r * h, g * h * 0.55, b * h * 0.28, a, y - 0.4, 0.6); }
  }
  /** A puff is made of two smaller ones side by side: together they cover no more of the picture, but have no outline of their own. */
  add(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, gain: number, life: number, r: number, g: number, b: number, a: number, ground: number, drag: number) {
    if (kind !== PUFF || !this.rich) { this.one(kind, x, y, z, vx, vy, vz, size, gain, life, r, g, b, a, ground, drag); return; }
    const t = Math.random() * 6.283, dx = Math.cos(t) * 0.45, dz = Math.sin(t) * 0.45, h = Math.random() * 0.5; for (let i = -1; i < 2; i += 2) { const s = 0.74 + i * (h - 0.25) * 0.5; this.one(kind, x + dx * i * size, y + h * i * size * 0.4, z + dz * i * size, vx + dx * i * gain * 0.5, vy + h * i * 0.5, vz + dz * i * gain * 0.5, size * s, gain * s, life * (0.9 + h * 0.4 * i), r, g, b, Math.min(a * 1.15, 0.95), ground, drag); }
  }
  private one(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, gain: number, life: number, r: number, g: number, b: number, a: number, ground: number, drag: number) {
    let i = this.live; if (i >= this.n) i = (Math.random() * this.n) | 0; else this.live++; // when full, replace any one: nobody sees a single puff go
    const s = this.s, k = i * W, turn = kind === PUFF ? Math.random() * 6.283 : kind === SPARK ? 0.022 : 0.016; s[k] = x; s[k + 1] = y; s[k + 2] = z; s[k + 3] = size; s[k + 4] = vx; s[k + 5] = vy; s[k + 6] = vz; s[k + 7] = turn; s[k + 8] = r; s[k + 9] = g; s[k + 10] = b; s[k + 11] = a; s[k + 12] = ground; s[k + 13] = kind * 8 + ((Math.random() * 4) | 0); s[k + 14] = 0; s[k + 15] = (Math.random() - 0.5) * 1.6; s[k + 16] = life; s[k + 17] = size; s[k + 18] = gain; s[k + 19] = drag;
  }
  update(dt: number) {
    const s = this.s, wx = 0.9, wz = 0.5; airLight.tick.value = this.rich ? (airLight.tick.value + 1) % 64 : 0; if (dt > 0) { this.camV.value.subVectors(this.eye, this.was).multiplyScalar(1 / dt); if (this.camV.value.lengthSq() > 14400) this.camV.value.set(0, 0, 0); this.was.copy(this.eye); }
    for (let i = 0; i < this.live; i++) {
      let k = i * W; s[k + 14] += dt / s[k + 16]; if (s[k + 14] >= 1) { this.live--; if (i < this.live) s.copyWithin(k, this.live * W, this.live * W + W); i--; continue; }
      const kind = s[k + 13] >> 3, d = Math.exp(-s[k + 19] * dt), age = s[k + 14];
      s[k] += s[k + 4] * dt; s[k + 1] += s[k + 5] * dt; s[k + 2] += s[k + 6] * dt;
      if (kind === PUFF) { s[k + 4] = wx + (s[k + 4] - wx) * d; s[k + 5] *= d; s[k + 6] = wz + (s[k + 6] - wz) * d; s[k + 7] += s[k + 15] * dt * (1 - age * 0.6); const eddy = s[k + 7] * 2.3 + age * 4; s[k + 4] += Math.sin(eddy) * 1.5 * dt; s[k + 5] += Math.cos(eddy * 1.3) * 0.9 * dt; s[k + 6] += Math.cos(eddy) * 1.5 * dt; s[k + 3] = s[k + 17] + s[k + 18] * (1 - Math.exp(-2.6 * age)) * 1.08; const low = s[k + 12] + s[k + 3] * 0.3; if (s[k + 1] < low) s[k + 1] += (low - s[k + 1]) * Math.min(1, dt * 8); }
      else { s[k + 4] *= d; s[k + 6] *= d; s[k + 5] = s[k + 5] * d - 9.8 * dt; if (s[k + 1] < s[k + 12] && s[k + 5] < 0) { if (kind === DROP) s[k + 14] = 1; s[k + 1] = s[k + 12]; s[k + 5] *= -0.38; s[k + 4] *= 0.7; s[k + 6] *= 0.7; } }
    }
    // Far ones first, so near smoke covers them. Sorted into 17 cm steps of distance: ten times quicker than a full sort, and nobody sees the rest
    const n = this.live, e = this.eye, o = this.order, key = this.key, D = this.d, at = this.steps.fill(0); for (let i = 0; i < n; i++) { const k = i * W, b = (key[i] = Math.max(0, 511 - ((Math.hypot(s[k] - e.x, s[k + 1] - e.y, s[k + 2] - e.z) * 6) | 0))); at[b + 1]++; } for (let b = 1; b < 513; b++) at[b] += at[b - 1]; for (let i = 0; i < n; i++) o[at[key[i]]++] = i;
    for (let i = 0; i < n; i++) { const k = o[i] * W, q = i * 16; for (let j = 0; j < 15; j++) D[q + j] = s[k + j]; const f = s[k + 14], kind = s[k + 13] >> 3; D[q + 11] = s[k + 11] * (kind === PUFF ? Math.min(1, f * 12) * (1 - f) ** 1.4 : kind === SPARK ? (1 - f) ** 1.2 : 1 - f); }
    this.g.instanceCount = n; this.mesh.visible = n > 0; if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * 16); this.buf.needsUpdate = true; }
  }
  dispose() { this.g.dispose(); for (const m of [this.mesh, this.mesh.children[0] as THREE.Mesh]) free(m.material); }
}

/** Road below each car, so splashes know where the ground is: x, y, z and the up direction. Set by CarEffects. */
export const footing: { p: THREE.Vector3; up: THREE.Vector3 }[] = [];

/** Water on glass: beads that sit and shrink, and runs that crawl. Gives slope (xy) and cover (z); p is in units of about one large drop. */
export const DROPS = /* glsl */ `
vec3 dh(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
vec3 beads(vec2 p,float t,float amount){ vec2 id=floor(p),f=fract(p)-.5; vec3 h=dh(id+3.1); float age=fract(t*(.05+.09*h.y)+h.z),r=(.05+.17*h.x*h.x*h.x)*smoothstep(0.,.03,age)*smoothstep(1.,.55,age); if(h.z*1.0001>amount) return vec3(0.); vec2 d=f-(h.xy-.5)*.42; d+=.16*r*vec2(sin(d.y/max(r,.02)*1.7+h.x*9.),sin(d.x/max(r,.02)*1.5+h.y*7.)); float l=length(d)/max(r,1e-3); return vec3(d/max(r,1e-3),1.)*smoothstep(1.,.8,l); }
vec3 runs(vec2 p,float t,vec2 way,float amount){ vec2 a=normalize(way),b=vec2(-a.y,a.x); vec2 q=vec2(dot(p,b),dot(p,a)); q*=vec2(1.1,.32); float col=floor(q.x); vec3 h=dh(vec2(col,7.)); if(h.x>amount) return vec3(0.); q.y-=t*(.12+.3*h.y)+h.z*9.; vec2 id=vec2(col,floor(q.y)); h=dh(id); vec2 f=fract(q)-.5; float wob=(h.x-.5)*.5+.09*sin(p.y*3.+h.y*6.); float head=length(vec2((f.x-wob),(f.y-.3)*2.6))/.13; float m=smoothstep(1.,.75,head); vec2 n=vec2((f.x-wob)/.13,(f.y-.3)*2.6/.13); float w=.045*smoothstep(-.5,.3,f.y); float tr=smoothstep(w,w*.4,abs(f.x-wob))*step(f.y,.3)*.55; vec2 nn=mix(vec2((f.x-wob)/max(w,.01),0.),n,m); return vec3(b*nn.x+a*nn.y,1.)*max(m,tr); }`;
/** A drop is a tiny wide lens: it shows the world upside down with a dark rim. With the picture at hand (seen) it really does; otherwise road at its top and sky at its bottom. `loud` makes up for a cover below 1. */
export const DROP_LOOK = /* glsl */ `uniform sampler2D seen; uniform float seenOn;
vec4 dropLook(vec3 d,vec3 sky,vec3 ground,vec3 lamp,float loud){ float l=length(d.xy),up=-d.y; vec3 c=mix(ground,sky,smoothstep(-.35,.4,up));
  if(seenOn>.5){ vec2 at=gl_FragCoord.xy/vec2(textureSize(seen,0)); vec3 h=texture2D(seen,at).rgb; vec2 q=at-d.xy*(.1+.16*l*l)*vec2(.6,1.); c=min(texture2D(seen,clamp(q,.003,.997)).rgb,vec3(30.)); c*=1.12-.62*smoothstep(.5,1.,l); c+=(c-h)*loud; return vec4(c,d.z); }
  c*=1.-.3*smoothstep(.55,1.,l); c+=(sky*.8+lamp*1.5)*smoothstep(.26,.0,length(d.xy-vec2(-.25,.42))); return vec4(c,d.z); }
vec4 dropLook(vec3 d,vec3 sky,vec3 ground,vec3 lamp){ return dropLook(d,sky,ground,lamp,1.); }`;
export { airLight, DEEP, FLEETING, free, readLight, KEEP_ALPHA, OUT, quads, sunMap, VEIL };

/** Rain: streaks that follow camera movement, splashes on the road around it, and drops on the lens of an outside camera. */
export class Rain {
  readonly mesh = new THREE.Group(); private mats: THREE.Material[] = []; private geos: THREE.BufferGeometry[] = []; private t = { value: 0 }; private cam = { value: new THREE.Vector3() }; private vel = { value: new THREE.Vector3() }; private speed = { value: 0 };
  constructor(n: number, night: number) {
    const rich = n > 1000, U = { t: this.t, cam: this.cam, vel: this.vel, speed: this.speed, ...airLight, ...lampUniforms }, dark = night > 0.9;
    const add = (g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, extra: THREE.ShaderMaterialParameters, order: number, defines: Record<string, unknown> = {}) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...KEEP_ALPHA, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader, fragmentShader, defines, ...extra, uniforms: { ...U, ...(extra.uniforms ?? {}) } }); const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = order; this.mesh.add(q); this.mats.push(m); this.geos.push(g); return q; };
    // Falling streaks: many small near ones, fewer in a wider box behind them
    const many = rich ? n * 3.4 : n, g = quads(new THREE.InstancedBufferGeometry()), a = new Float32Array(Math.floor(many) * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = a.length / 4;
    const fall = add(g, `attribute vec4 a; uniform float t; uniform vec3 cam,vel,sky; uniform vec2 view; varying vec3 c; varying vec2 q; varying float k,m; ${LAMPS_AT}
      void main(){ vec3 b=a.w<.45?vec3(12.,9.,12.):a.w<.8?vec3(26.,14.,26.):vec3(60.,24.,60.); vec3 wind=vec3(1.6,-8.6-a.w*1.5,.9); vec3 o=mod(a.xyz*b+wind*t-cam+b*.5,b)-b*.5; vec3 s=(wind-vel*.75)*.0085; vec3 w=cam+o; vec4 h=viewMatrix*vec4(w,1.),e=viewMatrix*vec4(w-s,1.); q=position.xy*2.;
        float px=1.05*max(-h.z,.2)/(projectionMatrix[1][1]*view.y*.5),W=max(.0013+.001*fract(a.w*37.),px*2.); vec2 dir=e.xy/min(e.z,-.1)-h.xy/min(h.z,-.1); vec2 n=normalize(vec2(-dir.y,dir.x)+1e-6); vec4 p=mix(h,e,position.y+.5); p.xy+=n*position.x*W; float r=length(o.xz)/(b.x*.5);
        k=clamp(.0022/W*1.5,.1,1.)*smoothstep(1.,.7,r)*smoothstep(.8,3.,-h.z)*step(.2,-e.z)*clamp(.25/length(s),.4,1.)*.6; vec3 l=lampsAt(w); c=(sky*1.15+l*2.2)*k; m=o.y<0.?0.:1.2; gl_Position=projectionMatrix*p; if(k<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
      `varying vec3 c; varying vec2 q; varying float k,m; void main(){ float e=pow(max(1.-q.x*q.x,0.),1.5)*max(1.-q.y*q.y*q.y*q.y,0.); if(e*k<.012) discard; gl_FragColor=vec4(c*e,m); ${OUT} }`, FLEETING, 16); // m: below the horizon the mirror in the wet road behind the drop must stay; above it 1.2 tells the motion blur (post.ts) that this is a drop and no car
    fall.onBeforeRender = (r, s) => readLight(r as THREE.WebGLRenderer, s as THREE.Scene);
    // Splashes: each lives a tenth of a second at a new place on the road around the camera
    if (rich) {
      const h = quads(new THREE.InstancedBufferGeometry()), N = 600, b = new Float32Array(N * 3); for (let i = 0; i < b.length; i++) b[i] = Math.random(); h.setAttribute('a', new THREE.InstancedBufferAttribute(b, 3)); h.instanceCount = N; const foot = { value: new THREE.Vector3() }, up = { value: new THREE.Vector3(0, 1, 0) };
      const m = add(h, `attribute vec3 a; uniform float t; uniform vec3 cam,foot,up,sky; varying vec2 q; varying vec3 c; varying float k,l,id,flat_; ${LAMPS_AT} float H(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
        void main(){ float T=t*(4.6+a.z*2.)+a.x*37.,n=floor(T); l=fract(T); id=floor(a.x*97.)+a.y; vec2 r=vec2(H(vec2(a.x,n*.013)),H(vec2(a.y,n*.017)))*26.; vec2 C=cam.xz-9.*normalize(vec2(viewMatrix[0][2],viewMatrix[2][2])+1e-5),w=mod(r-C+13.,26.)-13.; vec3 p=vec3(C.x+w.x,0.,C.y+w.y); /* in front, where one looks */ p.y=foot.y-(up.x*(p.x-foot.x)+up.z*(p.z-foot.z))/max(up.y,.3); float s=.03+.04*a.z*a.z; vec4 v=viewMatrix*vec4(p,1.); k=smoothstep(13.,7.,length(w))*smoothstep(.8,2.,-v.z)*step(abs(p.y-foot.y),3.); q=position.xy*2.; v.xy+=vec2(position.x*s*(1.+l),0.); v.xyz+=(viewMatrix*vec4(0.,(position.y+.25)*s*1.1,0.,0.)).xyz; c=sky*.95+lampsAt(p)*3.; flat_=clamp((cam.y-p.y)/length(cam-p),.12,1.)*.8; gl_Position=k<.01?vec4(2.,2.,2.,1.):projectionMatrix*v; }`,
        `varying vec2 q; varying vec3 c; varying float k,l,id,flat_; void main(){ float y=q.y*.5+.33,x=q.x,ring=abs(length(vec2(x,(y-.08)/flat_))-l*.85); float a=0.; for(int i=0;i<5;i++){ vec3 h=fract(vec3(.37,.71,.13)*(float(i)*1.7+id)*vec3(7.1,3.7,11.3)); float d=(float(i)-2.+h.x-.5)*.42,e=(.5+h.y)*l*(2.2-2.*l),t=clamp(y/max(e,.05),0.,1.); a+=.5*smoothstep(.05+.03*h.z,.0,abs(x-d*(.25+l)*t))*step(0.,y)*step(y,e)*(1.-.6*t); /* a spike of water with a bead at its tip */ a+=.8*smoothstep(.05+.05*h.y,.0,length(vec2(x-d*(.25+l),(y-e)*.8))); } a+=.4*smoothstep(.12,.0,ring); gl_FragColor=vec4(c,clamp(a,0.,1.)*(1.-l)*k*.62); ${OUT} }`, { uniforms: { foot, up } }, 15);
      m.onBeforeRender = (_r, _s, c) => { let best = 1e9; const e = c.matrixWorld.elements; for (const f of footing) { const d = (f.p.x - e[12]) ** 2 + (f.p.z - e[14]) ** 2 + 3 * (f.p.y - e[13]) ** 2; if (d < best) { best = d; foot.value.copy(f.p); up.value.copy(f.up); } } };
      // Water on the lens or windscreen. Cameras say what they are: userData.lens above 0 = out in the rain, below 0 = behind a windscreen, which draws its own drops. Both look through the picture drawn so far
      const look = new THREE.Mesh(new THREE.PlaneGeometry(0, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true })); look.frustumCulled = false; look.renderOrder = 29; this.mesh.add(look); this.geos.push(look.geometry); this.mats.push(look.material);
      look.onBeforeRender = (r, _s, c) => { airLight.seenOn.value = 0; if (c.userData.lens) this.look(r as THREE.WebGLRenderer); };
      const lens = { value: 0 }, asp = { value: 1.7 }, L = add(new THREE.PlaneGeometry(2, 2), 'varying vec2 u; uniform float lens; void main(){ u=position.xy; gl_Position=lens>0.?vec4(position.xy,0.,1.):vec4(2.,2.,2.,1.); }',
        `varying vec2 u; uniform float t,lens,asp,speed; uniform vec3 sky,near; ${DROPS} ${DROP_LOOK} void main(){ vec2 p=u*vec2(asp,1.); vec3 d=beads(p*1.7+4.,t*2.,.42*lens),e=beads(p*3.4+17.,t*2.4,.5*lens); if(e.z>d.z) d=e; e=runs(p*2.1,t*(.5+speed*.05),vec2(p.x*.0+.12,speed>12.?1.:-1.),.3*lens); if(e.z>d.z) d=e; e=beads(p*8.+11.,t*2.8,.6*lens); if(e.z>d.z) d=e; e=beads(p*17.+2.,t*3.,.45*lens); if(e.z>d.z) d=e; if(d.z<.01) discard;
          vec4 c=dropLook(d,sky*1.05,sky*.22,near,0.); gl_FragColor=vec4(c.rgb,c.a*(.45+.45*smoothstep(.1,.9,length(u)))); ${OUT} }`, { uniforms: { lens, asp, near: { value: new THREE.Vector3().setScalar(dark ? 0.03 : 0) } }, depthTest: false }, 40);
      L.onBeforeRender = (_r, _s, c) => { lens.value = Math.max(0, c.userData.lens ?? 0); asp.value = (c as THREE.PerspectiveCamera).aspect ?? 1.7; };
    }
  }
  private pic: THREE.FramebufferTexture | null = null;
  /** Copy the picture drawn so far, with smaller copies for the wide view inside a drop. */
  private look(r: THREE.WebGLRenderer) {
    const to = r.getRenderTarget(); if (!to || to.samples) return; const { width: w, height: h } = to, g = r.getContext() as WebGL2RenderingContext;
    if (this.pic?.image.width !== w || this.pic.image.height !== h) { this.pic?.dispose(); const p = (this.pic = new THREE.FramebufferTexture(w, h)); p.type = THREE.HalfFloatType; p.magFilter = THREE.LinearFilter; p.minFilter = THREE.LinearMipmapLinearFilter; p.generateMipmaps = true; }
    r.copyFramebufferToTexture(this.pic); r.state.bindTexture(g.TEXTURE_2D, (r.properties.get(this.pic) as { __webglTexture: WebGLTexture }).__webglTexture); g.generateMipmap(g.TEXTURE_2D); r.state.unbindTexture(); airLight.seen.value = this.pic; airLight.seenOn.value = 1;
  }
  update(dt: number) { this.t.value = (this.t.value + dt) % 1600; }
  follow(cam: THREE.Vector3, vel: THREE.Vector3) { this.cam.value.copy(cam); this.vel.value.copy(vel).clampLength(0, 70); this.speed.value = this.vel.value.length(); }
  dispose() { this.geos.forEach((g) => g.dispose()); this.mats.forEach(free); this.pic?.dispose(); airLight.seen.value = null; airLight.seenOn.value = 0; }
}
