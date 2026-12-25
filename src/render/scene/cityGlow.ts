import * as THREE from 'three';
import { footing } from '../effects';
import { grime } from './structuresKit';
import type { Stage } from './stage';

/** A lamp or a lit sign as seen from the street: how strong it is, how large (radius, m), and how wide its glow in the haze reaches. */
export interface Glow { x: number; y: number; z: number; color: THREE.ColorRepresentation; power: number; size: number; halo: number; /** Middle of the road beside it: its light is mirrored there. */ i: number; /** The wall it hangs on, which it lights: a spot there, x and y of the sign, and how far the wall goes. */ wall?: { at: (x: number, y: number) => { x: number; y: number; z: number }; x: number; y: number; x0: number; x1: number; y1: number } }
const lists = new WeakMap<Stage, Glow[]>();
export function glow(S: Stage, g: Glow) { (lists.get(S) ?? lists.set(S, []).get(S)!).push(g); }

/** Added to the picture without touching the hints in its alpha. */
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide } as const;
const OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
/** Moves a corner towards the eye in depth only, so that walls and bumps close behind do not cut through it. */
const NEARER = (m: string) => `vec4 c0=projectionMatrix*viewMatrix*vec4(w,1.),c1=projectionMatrix*viewMatrix*vec4(mix(w,cameraPosition,min(${m}/max(distance(w,cameraPosition),.1),.5)),1.); gl_Position=vec4(c0.xy,c1.z/c1.w*c0.w,c0.w);`;

/** The material of such streaks. a: how rough the road is. cars: lamps that move, with the way they shine in iW. `follow` tells it, before every picture, how the road lies below the eye. */
export function streakMaterial(a: number, k: number, cars = false) {
  // Between the lamp and the eye the road bends: the strip follows a curve that fits its height and slope at both ends. under: the ground below the eye (height, slope in x and z), as the nearest car feels it; 0 = no car near
  const under = { value: new THREE.Vector4() };
  const m = new THREE.ShaderMaterial({ ...ADD, defines: { ...(cars ? { CARS: 1 } : {}), LIFT: cars ? '.04' : '.012' }, uniforms: { under, grime: { value: grime() }, a: { value: a }, k: { value: k } }, vertexShader: `
#ifdef CARS
#define LOW_ .2
attribute vec4 iW;
#else
#define LOW_ 2.
#endif
attribute vec4 iA,iB; attribute vec3 iG; varying vec3 w; varying vec2 q; flat varying vec3 col,at,up; flat varying float size; uniform float a; uniform vec4 under;
      void main(){ vec2 v=iA.xz-cameraPosition.xz; float D=length(v),t=.06+(position.y+.5)*(LOW_<1.?1.1:1.04); vec2 d=v/max(D,.01); float h=iA.y-iG.x,near=step(LOW_,h)*step(3.*LOW_,D)*step(D,150.); col=iB.rgb*smoothstep(150.,95.,D);
      #ifdef CARS
        float c=dot(iW.xyz,normalize(cameraPosition-iA.xyz)); col*=iW.w>1.5?1.1*pow(max(c,0.),10.)+.08*smoothstep(0.,.2,c):smoothstep(-.05,.5,c); // head lamps throw a beam, tail lamps shine wide
      #endif
      at=iA.xyz; size=iA.w; up=normalize(vec3(-iG.y,1.,-iG.z));
      float half_=(iA.w+a*5.*t*(1.04-t)*min(D,60.)+.3)*near; q=vec2(position.x,position.y+.5); vec2 p=cameraPosition.xz+d*D*t+vec2(-d.y,d.x)*position.x*half_; vec3 g0=mix(vec3(iG.x-dot(v,iG.yz),iG.yz),under.xyz,under.w); float s0=dot(g0.yz,d)*D,s1=dot(iG.yz,d)*D,T=min(t,1.),u=1.-T; float y=g0.x*(1.+2.*T)*u*u+s0*T*u*u+iG.x*T*T*(3.-2.*T)-s1*T*T*u+s1*(t-T); w=vec3(p.x,y+dot(mix(g0.yz,iG.yz,T),vec2(-d.y,d.x))*position.x*half_+.02,p.y); float r=distance(w,cameraPosition),far_=smoothstep(7.,35.,r); ${NEARER('max(.02+far_*(.13+.016*r),mix(LIFT,.06,far_)*r/max(cameraPosition.y-w.y,.3))')} /* as if it lay higher, or the ribs of a kerb would cut a sawtooth out of the strip; close by hardly, or it would lie over the feet of the tyres */ }`,
    fragmentShader: `varying vec3 w; varying vec2 q; flat varying vec3 col,at,up; flat varying float size; uniform sampler2D grime; uniform float a,k; void main(){ float soft=1.-q.x*q.x; soft*=soft*smoothstep(0.,.16,q.y)*smoothstep(1.,.86,q.y); /* never a straight end */ if(soft<.004) discard; vec3 V=normalize(cameraPosition-w),l=at-w; float d2=dot(l,l); vec3 L=l/sqrt(d2),H=normalize(V+L); float g=texture2D(grime,w.xz*.045).r,f=texture2D(grime,w.xz*.9).b,r=a*(.55+.9*g)+size*size*.25/d2,nh=dot(up,H),q=nh*nh*(r*r-1.)+1.,F=.03+.97*pow(1.-dot(V,H),5.);
      float s=r*r/(3.14*q*q)*F*max(dot(up,L),0.)/(4.*max(dot(up,V),.03))/d2;
      #ifdef CARS
        s+=.05*(.5+g)*max(dot(up,L),0.)/(d2+.3); // the lamp also lights the wet stones below it: that joins the streak to the car
      #endif
      gl_FragColor=vec4(col*min(s*k*(.6+.8*f),.6)*30.*soft,0.); ${OUT} }`.replaceAll('#', '\n#') });
  return { m, follow: (c: THREE.Camera) => {
    const e = c.matrixWorld.elements; let best = 1600, f; for (const q of footing) { const d2 = (q.p.x - e[12]) ** 2 + (q.p.z - e[14]) ** 2; if (d2 < best) { best = d2; f = q; } }
    if (!f) { under.value.set(0, 0, 0, 0); return; } const gx = -f.up.x / Math.max(f.up.y, 0.3), gz = -f.up.z / Math.max(f.up.y, 0.3); under.value.set(f.p.y + (e[12] - f.p.x) * gx + (e[14] - f.p.z) * gz, gx, gz, Math.min(1, 2 - Math.sqrt(best) / 20));
  } };
}

/**
 * Light that hangs in damp air round every lamp and sign, and the long streaks they draw on the road. A streak is worked out from the roughness
 * of the surface (GGX) on a strip between the eye and the foot of the lamp, so it stretches, narrows and moves as it does on real asphalt, dry or wet.
 */
export function flushGlow(S: Stage) {
  const all = lists.get(S); if (!all) return; lists.delete(S); if (S.q.level) pools(S, all); const lamps = all.filter((g) => g.size < 1), wet = S.weather === 'wet', list = S.q.level || wet ? [...lamps, ...all.filter((g) => g.size >= 1)] : lamps; const t = S.t, n = list.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4), G = new Float32Array(n * 3), c = new THREE.Color();
  // The plane of the road beside each: how it climbs along the lap and how it leans to the side
  list.forEach((g, k) => { const m = g.i % t.n, a = (m + t.n - 10) % t.n, b = (m + 10) % t.n, dx = t.x[b] - t.x[a], dz = t.z[b] - t.z[a], s = (t.y[b] - t.y[a]) / Math.max(dx * dx + dz * dz, 1), w = t.half[m] * 0.85, e = (t.heightAt(m, w) - t.heightAt(m, -w)) / (2 * w), gx = dx * s + t.lx[m] * e, gz = dz * s + t.lz[m] * e; c.set(g.color); A.set([g.x, g.y, g.z, g.size], k * 4); B.set([c.r * g.power, c.g * g.power, c.b * g.power, g.halo], k * 4); G.set([t.heightAt(m, 0) + (g.x - t.x[m]) * gx + (g.z - t.z[m]) * gz, gx, gz], k * 3); });
  const make = (base: THREE.BufferGeometry, m: THREE.ShaderMaterial, order: number, count = n) => { const g = new THREE.InstancedBufferGeometry(); g.setIndex(base.index); g.setAttribute('position', base.getAttribute('position')); g.instanceCount = count; for (const [k, a, z] of [['iA', A, 4], ['iB', B, 4], ['iG', G, 3]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, z)); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; S.group.add(o); S.disposables.push(g, m, base); return o; };
  make(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...ADD, uniforms: { k: { value: wet ? 0.05 : 0.026 } }, vertexShader: `attribute vec4 iA,iB; varying vec2 q; varying vec3 col; varying float core; uniform float k; void main(){ q=position.xy*.62; core=iB.w/(iA.w+.12); float d=distance(iA.xyz,cameraPosition),f=smoothstep(2.,14.,d)*exp(-d*.0028); f*=1.-.85*step(6.,core)*smoothstep(0.,4.,cameraPosition.y-iA.y); /* from above, the housing hides the lamp */ col=iB.rgb*k*f; vec3 w=iA.xyz+(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*q.x+vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*q.y)*iB.w*step(.0,f-.02); ${NEARER('iB.w*.8')} }`,
    fragmentShader: `varying vec2 q; varying vec3 col; varying float core; void main(){ float r=length(q); if(r>1.) discard; float e=1.-r; gl_FragColor=vec4(col*(exp(-r*r*core*core*6.)*min(core*core*.8,60.)+exp(-r*11.)*.55+.05)*e*e,0.); ${OUT} }`.replaceAll('#', '\n#') }), 6, lamps.length); // the bloom of the lens does the same for large signs, and only from the front
  if (!S.q.level && !wet) return; const late = wet && S.q.mirror > 0; if (late) S.lamps = { at: A, light: B.map((v, i) => v * (A[(i & ~3) + 3] < 1 ? 3.4 : 1.5)), plane: G, n }; // in the wet the main picture draws them later and finer (lightStreaks.ts); mirrors and car paint still get these strips
  const { m, follow } = streakMaterial(wet ? 0.1 : 0.27, wet ? (S.q.level ? 0.42 : 0.6) /* on low they are the only mirror */ : 0.55), strip = make(new THREE.PlaneGeometry(2, 1, 1, 8), m, 1.9 /* before the shade under the cars, which darkens it too */); strip.onBeforeRender = (r, _s, c) => {
    if (late) { const main = !!r.getRenderTarget()?.depthTexture; (strip.geometry as THREE.InstancedBufferGeometry).instanceCount = main ? 0 : n; if (main) return; } follow(c);
  };
}

/** The light a sign throws on the wall behind it: strong close by, gone a few metres on. */
function pools(S: Stage, all: Glow[]) {
  const pos: number[] = [], q: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(); for (const g of all) { const w = g.wall; if (!w) continue; const r = g.size + 2.2 + g.halo * 0.25, x0 = Math.max(w.x0, w.x - r), x1 = Math.min(w.x1, w.x + r), y0 = Math.max(0.1, w.y - r), y1 = Math.min(w.y1, w.y + r), s = pos.length / 3; c.set(g.color).multiplyScalar(g.power); for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) { const p = w.at(x, y); pos.push(p.x, p.y, p.z); q.push((x - w.x) / r, (y - w.y) / r, g.size / r); col.push(c.r, c.g, c.b); } idx.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  if (!idx.length) return; const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['q', q], ['col', col]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ ...ADD, side: THREE.FrontSide, uniforms: { grime: { value: grime() } }, vertexShader: `attribute vec3 q,col; varying vec3 vQ,vC,w; void main(){ vQ=q; w=position; vC=col*smoothstep(260.,160.,distance(w,cameraPosition)); ${NEARER('.12')} }`, fragmentShader: `varying vec3 vQ,vC,w; uniform sampler2D grime; void main(){ float d=max(length(vQ.xy)-vQ.z*.6,0.),e=max(1.-dot(vQ.xy,vQ.xy),0.); if(e<=0.) discard; gl_FragColor=vec4(vC*(e*e*.075/(1.+30.*d*d)*(.55+.9*texture2D(grime,vec2(w.x+w.z,w.y)*.23).b)),0.); ${OUT} }`.replaceAll('#', '\n#') });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; S.group.add(o); S.disposables.push(g, m);
}
