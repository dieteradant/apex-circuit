import * as THREE from 'three';
import type { Stage } from './stage';

type P = { x: number; y: number; z: number };
const lists = new WeakMap<Stage, number[]>();
/** A straight piece of cable between two spots, r = half its thickness, m. All of them are drawn together by `flushWires`. */
export function wire(S: Stage, a: P, b: P, r: number) { (lists.get(S) ?? lists.set(S, []).get(S)!).push(a.x, a.y, a.z, r, b.x, b.y, b.z, 0); }

/**
 * Cables are thinner than a pixel from a few metres on: as solid shapes they broke up into dashes, because a pixel shows a wire only when its middle lies on it. Here each is a
 * ribbon turned to the eye that is never narrower than about a pixel; what it covers in truth becomes its opacity. One draw call, two triangles a piece.
 */
export function flushWires(S: Stage) {
  const l = lists.get(S); if (!l) return; lists.delete(S); const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), d = new THREE.InstancedInterleavedBuffer(Float32Array.from(l), 8);
  g.setIndex(base.index); g.setAttribute('position', base.getAttribute('position')); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(d, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(d, 4, 4)); g.instanceCount = l.length / 8;
  const m = new THREE.MeshBasicMaterial({ color: 0x101114, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); if (S.time === 'night') m.color.multiplyScalar(0.25);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA,iB; varying float vOpen;').replace('#include <begin_vertex>', `vec3 p0=mix(iA.xyz,iB.xyz,position.y+.5),e0=p0-cameraPosition; float d0=length(e0),thin=d0*${(1.3 / (1080 * S.q.scale)).toFixed(6)}/projectionMatrix[1][1],w0=max(iA.w,thin); vOpen=min(iA.w/thin,1.)*smoothstep(420.,300.,d0);
      vec3 transformed=p0+normalize(cross(iB.xyz-iA.xyz,e0)+vec3(0.,1e-5,0.))*position.x*2.*w0*step(d0,420.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOpen;').replace('#include <map_fragment>', 'diffuseColor.a=vOpen; if(vOpen<.01) discard;');
  }; m.customProgramCacheKey = () => 'st-wire' + S.q.scale;
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; S.group.add(o); S.disposables.push(g, m, base);
}
