import * as THREE from 'three';
import { F, yard } from './structuresKit';
import type { Stage } from './stage';

interface Flag { x: number; y: number; z: number; color: number }
const lists = new WeakMap<Stage, Flag[]>();
/** A flag on a pole standing on a roof or on the ground. */
export function flag(S: Stage, x: number, y: number, z: number, height: number, color: number) { yard(S).kit(x, y, z, 0, 'small').bar([0, 0, 0], [0, height, 0], 0.035, F.alu, 5, 0.02); (lists.get(S) ?? lists.set(S, []).get(S)!).push({ x, y: y + height - 0.08, z, color }); }
/** All flags in one draw, streaming in the wind. */
export function flushFlags(S: Stage) {
  const list = lists.get(S); if (!list) return; lists.delete(S); const g = new THREE.PlaneGeometry(1.9, 1.15, 10, 2); g.translate(0.95, -0.58, 0); const m = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vF;\n#ifdef USE_FOG\n uniform vec4 airMix[1];\n#endif').replace('#include <beginnormal_vertex>', `float ti=0.;
      #ifdef USE_FOG
        ti=airMix[0].z;
      #endif
      float fx=position.x/1.9,ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.4,wv=fx*7.5-ti*6.5+ph+position.y*1.3,w2=fx*17.-ti*11.+ph*2.-position.y*3.; vec3 objectNormal=normalize(vec3(-cos(wv)*fx*1.35-cos(w2)*fx*.5,-cos(w2)*fx*.25,1.)); vF=vec4(fx,-position.y/1.15,fract(ph*3.7),objectNormal.x);`).replace('#include <begin_vertex>', 'vec3 transformed=position; transformed.z+=sin(wv)*fx*.27+sin(w2)*fx*.045+fx*fx*.25*sin(ti*.9+ph); transformed.y-=fx*fx*(.22+.12*sin(ti*1.7+ph)); transformed.x*=.94;');
    // plain, a white band, a chequered end or a diagonal; folds that shade one another, hem and stitching
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vF;').replace('#include <color_fragment>', `#include <color_fragment>
 vec3 wh=vec3(.72,.71,.68); float k=vF.z<.25?0.:vF.z<.55?step(.34,vF.y)*step(vF.y,.66):vF.z<.75?step(.55,vF.x)*mod(floor(vF.x*10.)+floor(vF.y*6.),2.):step(vF.x,vF.y*.8);
 diffuseColor.rgb=mix(diffuseColor.rgb,wh,k)*(.62+.38*smoothstep(-.75,.35,vF.w))*(.9-.25*step(.965,vF.x));`);
  }; m.customProgramCacheKey = () => 'st-flag';
  const im = new THREE.InstancedMesh(g, m, list.length), o = new THREE.Object3D(), c = new THREE.Color(); list.forEach((f, i) => { o.position.set(f.x, f.y, f.z); o.rotation.y = 0.6 + Math.sin(i * 2.4) * 0.15; o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(f.color)); }); im.computeBoundingSphere(); im.receiveShadow = true; S.group.add(im); S.disposables.push(g, m);
}
