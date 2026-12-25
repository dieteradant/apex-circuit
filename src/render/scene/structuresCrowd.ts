import * as THREE from 'three';
import { Rng } from '../../core/math';
import { air, NO_METAL } from '../atmosphere';
import { flushGlow } from './cityGlow';
import { CH, CHEER, COLS, CW, JOINT_V, joints, LIMBS, limbShape, pictures, ROWS, SIT, SKULL, STAND, TALL, WIDE } from './structuresFigures';
import { people, type Cast } from '../peopleFile';
import { crews } from './structuresCrew';
import { BACK, bodies, BUSY, DIST, eye, GRAIN, half, hat, look, pick, SEEN, seen, SOAK, type Role, type Who } from './structuresPeople';
import { flushCars } from './structuresCars';
import { flushFlags } from './structuresFlags';
import { casts, REACH, unlit, yard } from './structuresKit';
import type { Stage } from './stage';

/**
 * Spectators, marshals and mechanics. Every person is one upright card that always faces the camera and shows the picture of its figure from the
 * nearest of eight sides, dressed in its own colours and lit like a body (a little more in the shade: cloth and skin catch what comes back from the ground). Those who stand near the road are solid when the camera comes close.
 */
/** Closer than this a solid body takes the place of the card of the simple people, m. */
const SOLID = 42;
/** The first three for anybody; the others only show with the modelled people, and are drawn standing without them. */
export type Pose = Role;
const COAT = /* glsl */ `float k1=fract(vWho.y*13.7),k2=fract(vWho.y*37.3); vec3 hair=k2<.35?vec3(.012,.01,.009):k2<.65?vec3(.05,.027,.014):k2<.85?vec3(.17,.1,.045):vec3(.24,.23,.22),skin=mix(vec3(.46,.27,.185),vec3(.12,.06,.038),k1*k1*k1);`;
const HEAD = /* glsl */ `attribute vec3 iTop,iBot,iWho; varying vec3 vTop,vBot,vR,vN,vWho;\n#ifdef USE_FOG\n uniform vec4 airMix[1];\n#endif`;
/** Card corner for a viewer in direction wc: turns to it and picks the picture. */
const CARD = /* glsl */ `vec3 fw=normalize(instanceMatrix[2].xyz),rt=normalize(instanceMatrix[0].xyz); float an=atan(dot(wc,rt),dot(wc,fw)),vw=floor(abs(an)/.785398+.5),mir=vw>.5&&vw<3.5?sign(an):1.; vec3 transformed=vec3(position.x*cos(an),position.y,-position.x*sin(an)); float fig=iWho.x;`;
const CELL = /* glsl */ `vec2 cut=fig<8.5?vec2(.74,.65):fig<11.5?vec2(.9,.8):fig<25.5?vec2(.8,.84):vec2(.94,.99); transformed.xz*=cut.x; transformed.y*=cut.y; float cell=fig*5.+vw; vUv2=vec2((mod(cell,${COLS}.)+.5+(uv.x-.5)*cut.x*mir)/${COLS}.,(floor(cell/${COLS}.)+uv.y*cut.y)/${ROWS}.);`;

function crowdMaterial(solid: boolean) {
  const s2 = pictures(), m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, alphaTest: 0.42, alphaToCoverage: true, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.who = { value: s2.id }; s.uniforms.form = { value: s2.form };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}\nvarying vec2 vUv2; varying float vH;`)
      .replace('#include <begin_vertex>', `vec3 ctr=instanceMatrix[3].xyz,wc=cameraPosition-ctr; ${CARD} float ti=0.;
        #ifdef USE_FOG
          ti=airMix[0].z;
        #endif
        float ph=iWho.y*61.; if(fig>25.5||(fig<8.5&&fract(iWho.y*7.7)<.3)){ float up=step(.45,sin(ti*(.5+iWho.y)+ph)+.35*sin(ti*.23+ctr.x*.05)); if(fig<8.5) fig=mix(fig,9.+floor(fract(iWho.y*31.)*3.),up); transformed.y+=up*abs(sin(ti*(4.5+iWho.y*2.)+ph))*.05; } transformed.x+=position.y*sin(ti*(.6+iWho.y)+ph)*.012;
        // Trim the card to its figure: empty card costs as much as a person
        ${CELL} vTop=iTop; vBot=iBot; vR=(rt*cos(an)-fw*sin(an))*mir; vN=fw*cos(an)+rt*sin(an); vWho=iWho; vH=fig<11.5?position.y:2.;
        ${solid ? `if(projectionMatrix[1][1]>0.&&length(wc)*min(1.6/projectionMatrix[1][1],1.)<${SOLID}.) transformed*=0.;` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTop,vBot,vR,vN,vWho; varying vec2 vUv2; varying float vH; uniform sampler2D who,form;')
      .replace('#include <map_fragment>', `vec4 wh=texture2D(who,vUv2),fo=texture2D(form,vUv2); vec2 tx=vUv2*vec2(${COLS * CW}.,${ROWS * CH}.); float lod=max(0.,.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx))))); diffuseColor.a=wh.a*(1.+lod*.28); ${COAT}
        diffuseColor.rgb=(vTop*wh.r+vBot*wh.g+skin*wh.b+hair*max(0.,1.-wh.r-wh.g-wh.b))*(fo.b/.55);`)
      .replace('#include <metalnessmap_fragment>', NO_METAL).replace('#include <lights_fragment_begin>', unlit()).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float o=smoothstep(-.15,.95,vH)*vWho.z; reflectedLight.indirectDiffuse*=o*1.7; reflectedLight.indirectSpecular*=o; reflectedLight.directDiffuse*=.65+.35*o; }').replace('#include <normal_fragment_maps>', 'vec2 nn=fo.rg*2.-1.; normal=normalize((viewMatrix*vec4(vR*nn.x+vec3(0.,nn.y,0.)+vN*sqrt(max(0.,1.-dot(nn,nn))+.02),0.)).xyz); ' + SOAK('vWho.z', 'normal') + ' diffuseColor.rgb*=1.-.34*soak;').replace('#include <lights_physical_fragment>', 'roughnessFactor=mix(roughnessFactor,.36,soak*.7);\n#include <lights_physical_fragment>');
  }; m.customProgramCacheKey = () => 'st-crowd' + +solid; return m;
}
/** The same for the modelled people: eight sides, a size for each row of pictures, and the key positions one row after the other. */
const sheet = (c: Cast) => { const n = c.far.list.length, keys = c.far.list.map((q, i) => (q.key ? 0 : c.far.list.filter((o, k) => k > i && o.name === q.name).length)); return `const float SZ[${n}]=float[${n}](${c.far.list.map((q) => q.size.toFixed(3)).join()}); const int KN[${n}]=int[${n}](${keys.join()}); ${BUSY}`; };
const SIDE = (c: Cast) => /* glsl */ `vec3 fw=normalize(instanceMatrix[2].xyz),rt=normalize(instanceMatrix[0].xyz); int row=int(iWho.x+.5); float an=atan(dot(wc,rt),dot(wc,fw)),vw=mod(floor(an/.785398+8.5),8.),zs=SZ[row]; if(KN[row]>0){ vec2 b=busy(ti,iWho.y,KN[row]>1?9.:6.,ctr.x); if(b.x>.5) row+=1; else if(b.y>.5&&KN[row]>1) row+=2; }
  vec3 transformed=vec3(position.x*cos(an),position.y,-position.x*sin(an))*zs; float mi=fract(iWho.x)>.1&&fract(iWho.x)<.5?-1.:1.; if(mi<0.) vw=mod(8.-vw,8.); float cell=float(row)*8.+vw; vUv2=vec2((mod(cell,${c.far.cols}.)+.5+(uv.x-.5)*mi)/${c.far.cols}.,(floor(cell/${c.far.cols}.)+uv.y)/${c.far.rows}.);`;
const TIME = 'float ti=0.;\n#ifdef USE_FOG\n ti=airMix[0].z;\n#endif\n';
function farMaterial(c: Cast, solid: boolean, level: number) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, alphaTest: 0.42, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.fc = { value: c.tex.farColour }; s.uniforms.fn = { value: c.tex.farNormal }; s.uniforms.fm = { value: c.tex.farMask }; s.uniforms.tick = air.beamN;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}\n${sheet(c)}\n${DIST} ${SEEN} attribute vec3 iHat; varying vec3 vHat; varying vec2 vUv2; varying float vH,vFade,vLamp;`).replace('#include <begin_vertex>', `vec3 ctr=instanceMatrix[3].xyz,wc=cameraPosition-ctr; ${TIME} ${SIDE(c)} transformed.x+=position.y*sin(ti*(.6+iWho.y)+iWho.y*61.)*.006; vTop=iTop; vBot=iBot; vR=(rt*cos(an)-fw*sin(an))*mi; vN=fw*cos(an)+rt*sin(an); vec2 se=seen(iWho.z); vWho=vec3(iWho.xy,se.x); vLamp=se.y; vHat=iHat; vH=position.y*zs; vFade=${solid ? BACK(level) : '1.'}; if(vFade<=0.) transformed*=0.;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTop,vBot,vR,vN,vWho,vHat; varying vec2 vUv2; varying float vH,vLamp; uniform sampler2D fc,fn,fm; ${GRAIN(level)}`)
      .replace('#include <map_fragment>', `thin(); vec4 co=texture2D(fc,vUv2),fo=texture2D(fn,vUv2),ma=texture2D(fm,vUv2); vec2 tx=vUv2*vec2(${c.far.cols * 64}.,${c.far.rows * 128}.); float lod=max(0.,.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx))))); diffuseColor.a=ma.r*(1.+lod*.28); ma.gb=min(ma.gb/max(ma.r,.04),1.); float own=max(0.,1.-ma.g-ma.b); if(vHat.x!=1.) co.rgb*=mix(vec3(1.),vHat,own*smoothstep(1.3,1.8,co.b/max(co.r,1e-4))); /* what is blue is the cap or the umbrella */ co.rgb=mix(vec3(dot(co.rgb,vec3(.3,.59,.11))),co.rgb,1.-.22*own); /* faces, many and small, look redder than they are */ diffuseColor.rgb=co.rgb*(vec3(own)+vTop*ma.g+vBot*ma.b);`)
      .replace('#include <metalnessmap_fragment>', NO_METAL).replace('#include <lights_fragment_begin>', unlit()).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float o=smoothstep(-.2,.9,vH)*vWho.z; reflectedLight.indirectDiffuse*=o*1.3; reflectedLight.indirectSpecular*=o; reflectedLight.directDiffuse*=.7+.3*o; reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.97,.9)*vLamp*(.55+.35*dot(normal,viewMatrix[1].xyz)); }').replace('#include <normal_fragment_maps>', 'vec2 nn=fo.rg*2.-1.; normal=normalize((viewMatrix*vec4(vR*nn.x+vec3(0.,nn.y,0.)+vN*sqrt(max(0.,1.-dot(nn,nn))+.02),0.)).xyz);');
  }; m.customProgramCacheKey = () => 'st-far' + +solid + level; return m;
}
function farShade(c: Cast, level: number) {
  const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = (s) => {
    s.uniforms.fm = { value: c.tex.farMask }; s.uniforms.eye = eye; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 iWho; varying vec2 vUv2; uniform vec4 eye;\n${sheet(c)}`).replace('#include <begin_vertex>', `vec3 ctr=instanceMatrix[3].xyz,wc=vec3(viewMatrix[0][2],0.,viewMatrix[2][2]); float ti=0.; ${SIDE(c)} if(distance(eye.xyz,ctr)*eye.w<${half(level).toFixed(2)}) transformed*=0.;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vUv2; uniform sampler2D fm;').replace('#include <map_fragment>', 'if(texture2D(fm,vUv2).r<.45) discard;');
  }; m.customProgramCacheKey = () => 'st-far-shade'; return m;
}
/** The shadow of someone on foot: the card turned to the sun, a hand's breadth behind the body so that it does not darken it. */
function shadeMaterial() {
  const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = (s) => {
    s.uniforms.who = { value: pictures().id }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iWho; varying vec2 vUv2;').replace('#include <begin_vertex>', `vec3 wc=vec3(viewMatrix[0][2],0.,viewMatrix[2][2]); ${CARD} ${CELL} transformed-=vec3(sin(an),0.,cos(an))*.12;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vUv2; uniform sampler2D who;').replace('#include <map_fragment>', 'if(texture2D(who,vUv2).a<.45) discard;');
  }; m.customProgramCacheKey = () => 'st-shade'; return m;
}
function solidMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0 }); m.onBeforeCompile = (s) => {
    s.uniforms.joints = { value: joints() }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}\nuniform highp sampler2D joints; varying vec4 vMat;`)
      .replace('#include <beginnormal_vertex>', `int fig=int(iWho.x+.5); ${JOINT_V}`).replace('#include <begin_vertex>', `vTop=iTop; vBot=iBot; vWho=iWho; vMat=vec4(transformed-texelFetch(joints,ivec2(${SKULL * 3 + 1},fig),0).xyz,j2.w); { vec2 t=texelFetch(joints,ivec2(${SKULL * 3 + 2},fig),0).xy; vMat.xz=vec2(dot(vMat.xz,t),dot(vMat.xz,vec2(-t.y,t.x))); if(int(uv.x)!=${SKULL}) vMat.z=-1.; } if(distance(cameraPosition,instanceMatrix[3].xyz)*min(1.6/abs(projectionMatrix[1][1]),1.)>=${SOLID}.) transformed*=0.;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTop,vBot,vWho; varying vec4 vMat;').replace('#include <map_fragment>', `${COAT} float id=floor(vMat.w+.001),sd=fract(vMat.w+.001)*4.; diffuseColor.rgb=(id<1.5?vTop:id<2.5?vBot:id<3.5?skin:id<4.5?hair:vec3(.018))*sd;
        if(vMat.z>.0) diffuseColor.rgb*=1.-.75*smoothstep(1.35,.6,length((vec2(abs(vMat.x),vMat.y)-vec2(.031,-.004))/vec2(.017,.011)));`)
      .replace('#include <metalnessmap_fragment>', NO_METAL).replace('#include <lights_fragment_begin>', unlit()).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=vWho.z*(1.3+.4*normal.y); reflectedLight.indirectSpecular*=vWho.z;');
  }; m.customProgramCacheKey = () => 'st-solid'; return m;
}

const lists = new WeakMap<Stage, { rng: Rng; at: Map<string, Who[]>; last: string[]; /** who stands in each square metre, so that nobody stands in somebody else */ spots: Map<string, Who[]> }>();
/** Most people wear something dark; one in seven stands out. */
const DARKS = [0x23272e, 0x2b2f36, 0x1b1e23, 0x2c3a54, 0x35455f, 0x263149, 0x3b4048, 0x474d54, 0x5a6067, 0x30373a, 0x283246, 0x3d4d68], MIDS = [0x5d6166, 0x77797a, 0x4a4438, 0x3f4a38, 0x565048, 0x5a3a34, 0x40566b, 0x8f8c84], LOUD = [0xb9b7ae, 0x8a2626, 0xc4c2ba, 0x9d7a2a, 0x2f5a8c, 0x8c4a26, 0xa9a59a, 0x6f2230], BOTTOMS = [0x263349, 0x2a3a52, 0x1c1f24, 0x202329, 0x2e333a, 0x384a68, 0x5a5344, 0x6b6557, 0x42474d];
/** Put someone at x, y, z in the local frame of p (z towards the road). Colours are drawn at random unless given. crowd: one of many in a stand, never seen close. ao: how much sky is seen from there. lamp: light from painted lamps. */
export function person(S: Stage, p: { x: number; y: number; z: number; yaw: number }, x: number, y: number, z: number, pose: Pose, top?: number, bottom?: number, o: { crowd?: boolean; ao?: number; lamp?: number } = {}) {
  let l = lists.get(S); if (!l) lists.set(S, (l = { rng: new Rng(S.t.def.id + 'people'), at: new Map(), last: [], spots: new Map() })); const r = l.rng, c = Math.cos(p.yaw), s = Math.sin(p.yaw), wx = p.x + x * c + z * s, wz = p.z - x * s + z * c, cell = o.crowd ? 140 : S.theme.city ? 160 : 100, k = `${Math.floor(wx / cell)},${Math.floor(wz / cell)},${+!!o.crowd}`, [a, b] = pose === 'sit' ? [SIT[0], SIT[1]] : pose === 'cheer' ? CHEER : STAND, cast = people(), u = r.next(), work = pose !== 'sit' && pose !== 'stand' && pose !== 'cheer' && pose !== 'rail' && pose !== 'talk';
  const w: Who = { x: wx, y: p.y + y, z: wz, yaw: p.yaw + r.range(-0.5, 0.5) * (pose === 'sit' ? 0.5 : work ? 0 : pose === 'rail' ? 0.2 : pose === 'talk' ? 0.6 : 1), size: cast ? r.range(0.95, 1.05) : r.range(0.9, 1.07), fig: cast ? pick(cast, pose, S.weather === 'wet', r, l.last) : r.int(a, b - 1), top: top ?? (pose === 'marshal' ? 0xb8480a : r.pick(u < (cast ? 0.38 : 0.66) ? DARKS : u < (cast ? 0.66 : 0.87) ? MIDS : LOUD)), bottom: bottom ?? (pose === 'marshal' ? 0xb8480a : r.pick(BOTTOMS)), ao: o.ao ?? 1, lamp: o.lamp, seed: r.next(), flip: !!cast && !work && r.next() < 0.5 };
  if (cast && !o.crowd) { const X = Math.floor(wx), Z = Math.floor(wz); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of l.spots.get(`${X + a},${Z + b}`) ?? []) if (Math.abs(q.y - w.y) < 1.5 && Math.hypot(q.x - wx, q.z - wz) < 0.4) return; const at = `${X},${Z}`; (l.spots.get(at) ?? l.spots.set(at, []).get(at)!).push(w); }
  (l.at.get(k) ?? l.at.set(k, []).get(k)!).push(w);
}
const kept = new WeakMap<Stage, ((w: Who) => boolean)[]>();
/** A board or a mast stands at p, w wide and from z0 to z1 in its frame: nobody inside it, nor behind it where he would see nothing. In whatever order they are built. */
export function keepOff(S: Stage, p: { x: number; y: number; z: number; yaw: number }, w: number, z0: number, z1: number) {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), { x, y, z } = p; (kept.get(S) ?? kept.set(S, []).get(S)!).push((q) => { const X = q.x - x, Z = q.z - z, d = X * s + Z * c; return Math.abs(X * c - Z * s) < w / 2 && d > z0 && d < z1 && Math.abs(q.y - y) < 2.5; });
}
/** Skin of someone of the modelled people, a little lighter or darker than its picture. */
const tan = (seed: number) => 1.06 - 0.3 * ((seed * 13.7) % 1);
/** Draw everyone placed so far, sorted by area. */
function flushPeople(S: Stage) {
  const l = lists.get(S); if (!l) return; lists.delete(S); const off = kept.get(S) ?? []; for (const [k, q] of l.at) if (!k.endsWith('1')) { const n = q.filter((w) => !off.some((f) => f(w))); if (n.length) l.at.set(k, n); else l.at.delete(k); } const c0 = people(), W = c0?.far.wide ?? WIDE, H = c0?.far.tall ?? TALL, card = new THREE.PlaneGeometry(W, H), near = S.q.level > 0 || !!c0, mats = c0 ? [farMaterial(c0, near, S.q.level), farMaterial(c0, false, S.q.level)] : [crowdMaterial(near), crowdMaterial(false)], shade = c0 ? farShade(c0, S.q.level) : shadeMaterial(), hard = c0 ? null : solidMaterial(), o = new THREE.Object3D(), c = new THREE.Color(); card.translate(0, H / 2, 0); S.disposables.push(card, ...mats, shade); if (hard) S.disposables.push(hard); if (c0) crews(S, [...l.at].flatMap(([k, q]) => (k.endsWith('1') ? [] : q)), tan);
  const solid = new THREE.BufferGeometry(); if (hard) { const { pos, uv, idx } = limbShape(S.q.level > 1 ? 7 : 5, LIMBS); solid.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); solid.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3)); solid.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); solid.setIndex(idx); S.disposables.push(solid); }
  for (const [key, list] of l.at) {
    const crowd = key.endsWith('1'), n = list.length, T = new Float32Array(n * 3), B = new Float32Array(n * 3), I = new Float32Array(n * 3), A = new Float32Array(c0 ? n * 3 : 0), M = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); list.forEach((q, i) => { o.position.set(q.x, q.y, q.z); o.rotation.y = q.yaw; o.scale.setScalar(q.size); o.updateMatrix(); o.matrix.toArray(M.array, i * 16); c.set(q.top).toArray(T, i * 3); c.set(q.bottom).toArray(B, i * 3); I.set([q.fig + (q.flip ? 0.25 : 0), q.seed, c0 ? seen(q) : q.ao], i * 3); if (c0) hat(c0, q, c).toArray(A, i * 3); });
    const own = ([['iTop', T], ['iBot', B], ['iWho', I], ...(c0 ? [['iHat', A] as const] : [])] as const).map(([k, a]) => [k, new THREE.InstancedBufferAttribute(a, 3)] as const), make = (base: THREE.BufferGeometry, m: THREE.Material, reach: number) => { const g = new THREE.InstancedBufferGeometry(); g.setIndex(base.index); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, base.getAttribute(k)); for (const [k, a] of own) g.setAttribute(k, a); const im = new THREE.InstancedMesh(g, m, 0); im.count = n; im.instanceMatrix = M; im.receiveShadow = casts(S); S.disposables.push(g); S.show(im, reach); return im; };
    const im = make(card, mats[+crowd], REACH.people * (crowd || S.q.level > 1 ? 1 : 0.7)); if (!crowd && S.q.shadows && casts(S)) { im.castShadow = true; im.customDepthMaterial = shade; if (c0) im.onBeforeShadow = (_r, _o, cam) => look(cam); } if (!crowd && near && hard) make(solid, hard, SOLID + 2);
  }
}
/** Draw what the builders have gathered. The last part to be built calls this. */
export function finish(S: Stage) { yard(S).flush(); flushCars(S); flushPeople(S); flushFlags(S); flushGlow(S); }
