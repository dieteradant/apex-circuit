import * as THREE from 'three';
import { Rng } from '../../core/math';
import { NO_METAL } from '../atmosphere';
import { flushGlow } from './cityGlow';
import { CH, CHEER, COLS, CW, JOINT_V, joints, LIMBS, limbShape, pictures, ROWS, SIT, SKULL, STAND, TALL, WIDE } from './structuresFigures';
import { flushCars } from './structuresCars';
import { flushFlags } from './structuresFlags';
import { casts, REACH, unlit, yard } from './structuresKit';
import type { Stage } from './stage';

/**
 * Spectators, marshals and mechanics. Every person is one upright card that always faces the camera and shows the picture of its figure from the
 * nearest of eight sides, dressed in its own colours and lit like a body (a little more in the shade: cloth and skin catch what comes back from the ground). Those who stand near the road are solid when the camera comes close.
 */
export type Pose = 'sit' | 'stand' | 'cheer';
/** Closer than this a solid body takes the place of the card, m. */
const SOLID = 42;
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
      .replace('#include <metalnessmap_fragment>', NO_METAL).replace('#include <lights_fragment_begin>', unlit()).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float o=smoothstep(-.15,.95,vH)*vWho.z; reflectedLight.indirectDiffuse*=o*1.7; reflectedLight.indirectSpecular*=o; reflectedLight.directDiffuse*=.65+.35*o; }').replace('#include <normal_fragment_maps>', 'vec2 nn=fo.rg*2.-1.; normal=normalize((viewMatrix*vec4(vR*nn.x+vec3(0.,nn.y,0.)+vN*sqrt(max(0.,1.-dot(nn,nn))+.02),0.)).xyz);');
  }; m.customProgramCacheKey = () => 'st-crowd' + +solid; return m;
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

interface Who { x: number; y: number; z: number; yaw: number; size: number; fig: number; top: number; bottom: number; ao: number }
const lists = new WeakMap<Stage, { rng: Rng; at: Map<string, Who[]> }>();
/** Most people wear something dark; one in seven stands out. */
const DARKS = [0x23272e, 0x2b2f36, 0x1b1e23, 0x2c3a54, 0x35455f, 0x263149, 0x3b4048, 0x474d54, 0x5a6067, 0x30373a, 0x283246, 0x3d4d68], MIDS = [0x5d6166, 0x77797a, 0x4a4438, 0x3f4a38, 0x565048, 0x5a3a34, 0x40566b, 0x8f8c84], LOUD = [0xb9b7ae, 0x8a2626, 0xc4c2ba, 0x9d7a2a, 0x2f5a8c, 0x8c4a26, 0xa9a59a, 0x6f2230], BOTTOMS = [0x263349, 0x2a3a52, 0x1c1f24, 0x202329, 0x2e333a, 0x384a68, 0x5a5344, 0x6b6557, 0x42474d];
/** Put someone at x, y, z in the local frame of p (z towards the road). Colours are drawn at random unless given. crowd: one of many in a stand, never seen close. ao: how much sky is seen from there. */
export function person(S: Stage, p: { x: number; y: number; z: number; yaw: number }, x: number, y: number, z: number, pose: Pose, top?: number, bottom?: number, o: { crowd?: boolean; ao?: number } = {}) {
  let l = lists.get(S); if (!l) lists.set(S, (l = { rng: new Rng(S.t.def.id + 'people'), at: new Map() })); const r = l.rng, c = Math.cos(p.yaw), s = Math.sin(p.yaw), wx = p.x + x * c + z * s, wz = p.z - x * s + z * c, cell = o.crowd ? 140 : S.theme.city ? 160 : 100, k = `${Math.floor(wx / cell)},${Math.floor(wz / cell)},${+!!o.crowd}`, [a, b] = pose === 'sit' ? [SIT[0], SIT[1]] : pose === 'stand' ? STAND : CHEER, u = r.next();
  (l.at.get(k) ?? l.at.set(k, []).get(k)!).push({ x: wx, y: p.y + y, z: wz, yaw: p.yaw + r.range(-0.5, 0.5) * (pose === 'sit' ? 0.5 : 1), size: r.range(0.9, 1.07), fig: r.int(a, b - 1), top: top ?? r.pick(u < 0.66 ? DARKS : u < 0.87 ? MIDS : LOUD), bottom: bottom ?? r.pick(BOTTOMS), ao: o.ao ?? 1 });
}
/** Draw everyone placed so far, sorted by area. */
function flushPeople(S: Stage) {
  const l = lists.get(S); if (!l) return; lists.delete(S); const card = new THREE.PlaneGeometry(WIDE, TALL), near = S.q.level > 0, mats = [crowdMaterial(near), crowdMaterial(false)], shade = shadeMaterial(), hard = solidMaterial(), o = new THREE.Object3D(), c = new THREE.Color(); card.translate(0, TALL / 2, 0); S.disposables.push(card, ...mats, shade, hard);
  const { pos, uv, idx } = limbShape(S.q.level > 1 ? 7 : 5, LIMBS), solid = new THREE.BufferGeometry(); solid.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); solid.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3)); solid.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); solid.setIndex(idx); S.disposables.push(solid);
  for (const [key, list] of l.at) {
    const crowd = key.endsWith('1'), n = list.length, T = new Float32Array(n * 3), B = new Float32Array(n * 3), I = new Float32Array(n * 3), M = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); list.forEach((q, i) => { o.position.set(q.x, q.y, q.z); o.rotation.y = q.yaw; o.scale.setScalar(q.size); o.updateMatrix(); o.matrix.toArray(M.array, i * 16); c.set(q.top).toArray(T, i * 3); c.set(q.bottom).toArray(B, i * 3); I.set([q.fig, l.rng.next(), q.ao], i * 3); });
    const own = ([['iTop', T], ['iBot', B], ['iWho', I]] as const).map(([k, a]) => [k, new THREE.InstancedBufferAttribute(a, 3)] as const), make = (base: THREE.BufferGeometry, m: THREE.Material, reach: number) => { const g = new THREE.InstancedBufferGeometry(); g.setIndex(base.index); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, base.getAttribute(k)); for (const [k, a] of own) g.setAttribute(k, a); const im = new THREE.InstancedMesh(g, m, 0); im.count = n; im.instanceMatrix = M; im.receiveShadow = casts(S); S.disposables.push(g); S.show(im, reach); return im; };
    const im = make(card, mats[+crowd], REACH.people * (crowd || S.q.level > 1 ? 1 : 0.7)); if (!crowd && S.q.shadows && casts(S)) { im.castShadow = true; im.customDepthMaterial = shade; } if (!crowd && near) make(solid, hard, SOLID + 2);
  }
}
/** Draw what the builders have gathered. The last part to be built calls this. */
export function finish(S: Stage) { yard(S).flush(); flushCars(S); flushPeople(S); flushFlags(S); flushGlow(S); }
