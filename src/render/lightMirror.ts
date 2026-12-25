import * as THREE from 'three';
import { clamp } from '../core/math';
import type { RaceSun } from './lightShadow';

/**
 * A live picture of everything around the player's car, road and other cars included, for paint and glass to reflect. One side of the
 * cube is drawn every third frame, without the things too fine to be made out in it. Where nothing stands in the way (alpha 0) the material keeps the finer sky reflection.
 */
export class Around {
  private rt: THREE.WebGLCubeRenderTarget; private cams: THREE.CubeCamera; private n = 0; private rest = 0; private fine: THREE.Object3D[] | null = null; private spot = new THREE.Vector3(1e6, 0, 0); private undo: (() => void)[] = []; private cars = new Set<THREE.Object3D>();
  /** Shared by all patched materials. While the cube itself is drawn they look at an empty one. */ private map: { value: THREE.CubeTexture }; private none = new THREE.CubeTexture();
  constructor(size: number) { this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cams = new THREE.CubeCamera(0.4, 190, this.rt); this.map = { value: this.rt.texture }; }
  /** Let every shiny material of the car `o` use the picture, and show the car in it. */
  use(o: THREE.Object3D, seen: Set<THREE.Material>) {
    this.cars.add(o); o.traverse((q) => { if (q instanceof THREE.Mesh) for (const m of ([] as THREE.Material[]).concat(q.material)) if (m instanceof THREE.MeshStandardMaterial && !seen.has(m)) { seen.add(m); if (m.roughness < 0.5 || (m instanceof THREE.MeshPhysicalMaterial && m.clearcoat > 0)) this.patch(m); } });
  }
  private patch(m: THREE.MeshStandardMaterial) {
    const old = m.onBeforeCompile, key = m.customProgramCacheKey(), u = { aroundMap: this.map, aroundAt: { value: this.spot } }, size = this.rt.width; m.customProgramCacheKey = () => key + '|around';
    // The ray is followed to the road or to a wall 16 m away, whichever comes first, and the cube is asked in that direction: so kerbs and trees slide along the doors
    m.onBeforeCompile = function (s, r) {
      old.call(this, s, r); Object.assign(s.uniforms, u);
      s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', `#define AROUND\n#define TEXEL ${(2 / size).toFixed(5)}\n` + '#ifndef HEIGHT\n#define HEIGHT .6\n#endif\nuniform samplerCube aroundMap; uniform vec3 aroundAt; float solid=0.;\n' + THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );', `$&
        { vec3 o=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition-aroundAt; float off=length(o.xz); o.xz*=min(1.,3./max(off,1e-3)); o.y=HEIGHT-${EYE.toFixed(2)};
          vec2 d=reflectVec.xz; float a=max(dot(d,d),1e-4),b=dot(o.xz,d),tw=(sqrt(b*b-a*(dot(o.xz,o.xz)-256.))-b)/a,tg=reflectVec.y<0.?max(HEIGHT,.02)/-reflectVec.y:1e4;
          vec3 q=o+reflectVec*min(tw,tg); float lod=max(6.5*sqrt(roughness)-1.1,0.); vec4 near;
          if(lod<.4){ vec3 e=normalize(cross(q,vec3(.13,1.,.21))),g=normalize(cross(q,e)); float t=length(q)*TEXEL; near=.25*(textureLod(aroundMap,q+(e*.9+g*.4)*t,0.)+textureLod(aroundMap,q+(g*.9-e*.4)*t,0.)+textureLod(aroundMap,q-(e*.9+g*.4)*t,0.)+textureLod(aroundMap,q-(g*.9-e*.4)*t,0.)); } // rounds off the steps of a small picture
          else near=textureLod(aroundMap,q,lod); float k=1.-smoothstep(60.,110.,off); envMapColor.rgb=mix(envMapColor.rgb,envMapColor.rgb*(1.-smoothstep(0.,.6,near.a))+near.rgb,k); solid=min(near.a,1.)*k; /* cars carry the mark 2 */ }`));
    };
  }
  private set(o: THREE.Object3D, on: boolean) { if (o.visible !== on) { o.visible = on; this.undo.push(() => (o.visible = !on)); } }
  /** Draw the next side, seen from `at`, half a metre above the car's middle. `keep` lists what else may show up in the picture. */
  update(r: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, keep: Set<THREE.Object3D>, sun: RaceSun) {
    const far = this.spot.distanceToSquared(at) > 900, c = this.cams; if (!far && ++this.rest < 3) return; this.rest = 0; if (c.coordinateSystem !== r.coordinateSystem) { c.coordinateSystem = r.coordinateSystem; c.updateCoordinateSystem(); }
    this.spot.copy(at); c.position.copy(at); c.updateMatrixWorld(true);
    for (const o of scene.children) {
      const d = this.cars.has(o) ? o.position.distanceToSquared(at) : -1; if (d < 0 ? !keep.has(o) : d < 6 || d > 2500) { this.set(o, false); continue; }
      // Neighbours in their light version, which carries its wheels itself
      if (d > 0 && o.visible) for (const p of o.children) { const l = p.children[0] as THREE.LOD; if (!l?.isLOD) { this.set(p, false); continue; } this.set(l, true); l.autoUpdate = false; this.undo.push(() => (l.autoUpdate = true)); l.levels.forEach((v, i) => this.set(v.object, i === l.levels.length - 1)); }
    }
    if (!this.fine) { this.fine = []; keep.forEach((k) => k.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && FINE.test(m.customProgramCacheKey())) this.fine!.push(o); })); } for (const o of this.fine) o.layers.mask = 0; // a layer, because what depends on distance sets `visible` anew for every camera
    // The shadow ranges belong to the main camera; here everything counts as lit, by a sun as much weaker as a low one is hidden more often
    const auto = r.shadowMap.autoUpdate, col = r.getClearColor(CLEAR), al = r.getClearAlpha(), k = sun.shadow.intensity, power = sun.intensity; sun.intensity *= clamp(0.3 + sun.position.y / sun.position.length(), 0.4, 1); r.shadowMap.autoUpdate = false; sun.shadow.intensity = 0; r.setClearColor(0, 0); this.map.value = this.none;
    for (let i = 0; i < (far ? 6 : 1); i++) { const s = far ? i : SIDES[this.n++ % SIDES.length]; r.setRenderTarget(this.rt, s); r.render(scene, c.children[s] as THREE.PerspectiveCamera); }
    r.setClearColor(col, al); r.shadowMap.autoUpdate = auto; sun.shadow.intensity = k; sun.intensity = power; this.map.value = this.rt.texture; for (const o of this.fine) o.layers.mask = 1; while (this.undo.length) this.undo.pop()!();
  }
  dispose() { this.rt.dispose(); this.none.dispose(); }
}
/** Height of the cube's middle above the road, m. */
const EYE = 0.95;
/** Grass, road paint, people, nets, flags, single leaves. */
const FINE = /tuft|:mark|:blade|:stone|crowd|fence|flag|^plant[LW]/;
/** Left, right, ahead, behind, up and down, the ones that matter most twice in a round. */
const SIDES = [0, 4, 1, 5, 2, 0, 4, 1, 5, 3], CLEAR = new THREE.Color();
