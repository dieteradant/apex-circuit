import * as THREE from 'three';
import { smoothstep } from '../core/math';
import { shell } from './cockpitParts';
import { glb, peopleMode, picture } from './peopleFile';

/**
 * The driver, modelled in Blender around a steering wheel (scripts/people/driver.py): his arms as he sees them himself, and all of him as seen through the windscreen.
 * As long as the file is not there, cockpitHands and carDriver work with simpler shapes. File space: x to his left, y up, z forwards, metres; the eyes at `eye`.
 */
interface Meta { joints: Record<'shoulder' | 'elbow' | 'wrist', number[]>; eye: number[]; wheel: number[]; tint: number[][]; tintBody: number[][]; tilt: number; R: number; ha: number }
interface Shape { pos: Float32Array; nor: Int8Array; ix: Uint32Array; uv?: Uint16Array; /** weights of upper arm, forearm, hand; the material */ w?: Uint8Array; col?: Uint8Array; kind: Uint8Array }
export interface DriverFile { meta: Meta; arm: Shape; body: Shape; bodyFar: Shape; colour: THREE.Texture; surface: THREE.Texture }
let file: DriverFile | null = null, wait: Promise<void> | null = null;
export const driverFile = () => file;
export function fetchDriver(base = 'people/') {
  if (typeof createImageBitmap === 'undefined' || !peopleMode.on) return Promise.resolve();
  return (wait ??= (async () => { try {
    const [f, colour, surface] = await Promise.all([fetch(base + 'driver.glb').then((r) => { if (!r.ok) throw new Error('driver.glb'); return r.arrayBuffer(); }).then(glb), picture(base + 'arm-colour.webp', true, false), picture(base + 'arm-surface.webp', false, false)]);
    const S = (k: number): Shape => { const m = f.mesh(k), nor = new Int8Array(m.d('NORMAL')), n = nor.length / 4, kind = new Uint8Array(n); for (let i = 0; i < n; i++) { kind[i] = nor[i * 4 + 3]; nor[i * 4 + 3] = 0; } return { pos: m.pos, nor, ix: m.ix, kind, ...(m.has('TEXCOORD_0') ? { uv: new Uint16Array(m.d('TEXCOORD_0')) } : {}), ...(m.has('_WEIGHT') ? { w: new Uint8Array(m.d('_WEIGHT')) } : {}), ...(m.has('COLOR_0') ? { col: new Uint8Array(m.d('COLOR_0')) } : {}) }; };
    colour.anisotropy = surface.anisotropy = 8; file = { meta: f.extras as Meta, arm: S(0), body: S(1), bodyFar: S(2), colour, surface };
  } catch (e) { if (import.meta.env?.DEV) console.warn('driver: ' + (e as Error).message); } })());
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), M = () => new THREE.Matrix4();
/** Turns with the columns a, b × a and what is left: a along the bone, n the axis the elbow turns about. */
const frame = (m: THREE.Matrix4, at: THREE.Vector3, along: THREE.Vector3, n: THREE.Vector3) => { const a = along.clone().normalize(), b = n.clone().addScaledVector(a, -n.dot(a)).normalize(); return m.makeBasis(a, b, a.clone().cross(b)).setPosition(at); };
/** Two arms in the cabin (x right, y up, z back, the eyes at the origin). `set` is told how far the wheel is turned; hands go with the rim, elbows and shoulders follow. */
export function arms(f: DriverFile, at: { wheel: [number, number, number]; tilt: number; R: number; ha: number }, suit: THREE.Color, race: boolean) {
  const q = f.meta, e = q.eye, P = (a: number[]) => V(-(a[0] - e[0]), a[1] - e[1], -(a[2] - e[2])), S0 = P(q.joints.shoulder), E0 = P(q.joints.elbow), W0 = P(q.joints.wrist), C0 = P(q.wheel), n = f.arm.kind.length;
  // The rim where the hand holds it: along x away from the middle, along z towards the driver
  const rim = (c: THREE.Vector3, tilt: number, R: number, ha: number, turn: number) => M().makeTranslation(c.x, c.y, c.z).multiply(M().makeRotationX(-tilt)).multiply(M().makeRotationZ(ha - turn)).multiply(M().makeTranslation(R, 0, 0)), back = rim(C0, q.tilt, q.R, q.ha, 0).invert(), C = V(...at.wheel);
  const l1 = S0.distanceTo(E0), l2 = E0.distanceTo(W0), axis = (s: THREE.Vector3, el: THREE.Vector3, w: THREE.Vector3) => w.clone().sub(s).cross(el.clone().sub(s)).normalize(), n0 = axis(S0, E0, W0), U0 = frame(M(), S0, E0.clone().sub(S0), n0).invert(), F0 = frame(M(), E0, W0.clone().sub(E0), n0).invert(), down0 = E0.clone().sub(S0).addScaledVector(W0.clone().sub(S0).normalize(), -E0.clone().sub(S0).dot(W0.clone().sub(S0).normalize())).normalize(), d0 = W0.clone().sub(S0).normalize();
  const g = new THREE.BufferGeometry(), a = f.arm, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), T = q.tint.map((t) => new THREE.Color(...(t as [number, number, number]))); T[1] = suit; if (!race) T[2] = new THREE.Color(0.055, 0.05, 0.046);
  for (let i = 0; i < n; i++) { pos[i * 3] = -(a.pos[i * 3] - e[0]); pos[i * 3 + 1] = a.pos[i * 3 + 1] - e[1]; pos[i * 3 + 2] = -(a.pos[i * 3 + 2] - e[2]); nor[i * 4] = -a.nor[i * 4]; nor[i * 4 + 1] = a.nor[i * 4 + 1]; nor[i * 4 + 2] = -a.nor[i * 4 + 2]; T[a.kind[i]].toArray(col, i * 3); for (let k = 0; k < 3; k++) { si[i * 4 + k] = k; sw[i * 4 + k] = a.w![i * 4 + k]; } }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(a.uv!, 2, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(a.ix, 1));
  const m = shell(new THREE.MeshStandardMaterial({ map: f.colour, normalMap: f.surface, vertexColors: true, roughness: 0.82, side: THREE.FrontSide, normalScale: new THREE.Vector2(1, -1) }), 1.35), inner = m.onBeforeCompile, key = m.customProgramCacheKey; m.defines = { ...m.defines, FUZZ: 1 };
  // The picture of the surface holds two numbers of the direction, and in the third how much sky a place sees
  m.onBeforeCompile = (s, r) => { inner.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'vec4 sf=texture2D(normalMap,vNormalMapUv); vec3 mapN=vec3((sf.xy*2.-1.)*normalScale,0.); mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy))); normal=normalize(tbn*mapN);').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=sf.b; reflectedLight.indirectSpecular*=sf.b*sf.b; reflectedLight.directDiffuse*=.6+.4*sf.b;'); }; m.customProgramCacheKey = () => 'arm' + key.call(m);
  const list = [1, -1].map((s) => { const mesh = new THREE.SkinnedMesh(g, m), bones = [0, 1, 2].map(() => new THREE.Bone()); mesh.bindMode = THREE.DetachedBindMode; mesh.bind(new THREE.Skeleton(bones, bones.map(() => M())), M()); mesh.scale.x = s; mesh.frustumCulled = false; mesh.receiveShadow = false; return { mesh, bones, s }; });
  const H = M(), U = M(), F = M(), W = V(0, 0, 0), S = V(0, 0, 0), E = V(0, 0, 0), D = V(0, 0, 0), pole = V(0, 0, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), tw = M();
  return {
    meshes: list.map((l) => l.mesh), geometry: g, material: m,
    set(turn: number) {
      for (const l of list) {
        H.copy(rim(C, at.tilt, at.R, at.ha, turn * l.s)).multiply(back); W.copy(W0).applyMatrix4(H); S.copy(S0); D.copy(W).sub(S); let d = D.length(); const most = (l1 + l2) * 0.985; if (d > most) { S.addScaledVector(D, 1 - most / d); d = most; } D.normalize(); // a long reach pulls the shoulder along
        q1.setFromUnitVectors(d0, D); pole.copy(down0).applyQuaternion(q1); pole.y -= 0.25; pole.addScaledVector(D, -pole.dot(D)).normalize(); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); E.copy(S).addScaledVector(D, x).addScaledVector(pole, h); const nn = axis(S, E, W);
        frame(U, S, E.clone().sub(S), nn).multiply(U0); frame(F, E, W.clone().sub(E), nn).multiply(F0);
        // Half of the turn of the hand happens in the forearm
        q1.setFromRotationMatrix(F).invert().multiply(q2.setFromRotationMatrix(H)); D.copy(W0).sub(E0).normalize(); const t = 2 * Math.atan2(q1.x * D.x + q1.y * D.y + q1.z * D.z, q1.w), half = Math.atan2(Math.sin(t), Math.cos(t)) * 0.55; tw.makeRotationAxis(D, half); F.multiply(M().makeTranslation(E0.x, E0.y, E0.z)).multiply(tw).multiply(M().makeTranslation(-E0.x, -E0.y, -E0.z));
        l.bones[0].matrixWorld.copy(U); l.bones[1].matrixWorld.copy(F); l.bones[2].matrixWorld.copy(H);
      }
    },
    dispose() { g.dispose(); m.dispose(); for (const l of list) l.mesh.skeleton.dispose(); },
  };
}
/** How strongly a place on the driver's body belongs to the outstretched arms: 0 at the chest, 1 at the wheel. */
export const reachOf = (z: number, eye: number, wheel: number) => smoothstep(eye - 0.02, wheel - 0.08, z);
