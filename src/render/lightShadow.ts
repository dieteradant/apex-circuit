import * as THREE from 'three';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import { SunLightShadow } from 'three/examples/jsm/lights/SunLightShadow.js';

/**
 * Sun shadows in three ranges side by side in one map. The two near ranges hold everything and are drawn every frame.
 * The far one holds only things that stand still, so it is kept until the camera has moved a good way: that saves most of its cost.
 */
const RANGES = 3;
/** Metres. The near ranges stretch with the lens, so a car filmed from far away still gets a sharp shadow. */
const ENDS = [15, 72];
/** Picks what goes into one range: nothing when the range is kept, and nothing too small to see. */
class Pick extends THREE.Frustum {
  keep = false; still = false; tiny = 0;
  intersectsObject(o: THREE.Object3D) {
    if (this.keep || (this.still && o.userData.moving)) return false;
    const m = o as THREE.InstancedMesh; if (!m.isInstancedMesh) { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (g.boundingSphere!.radius * o.matrixWorld.getMaxScaleOnAxis() < this.tiny) return false; }
    return super.intersectsObject(o);
  }
}
class Ranges extends SunLightShadow {
  /** Highest thing above the road that can throw a shadow, m */ tall = 150;
  private cams: THREE.OrthographicCamera[]; /** World to shadow picture, and from .. to in metres, for each range */ readonly maps: THREE.Matrix4[]; private picks = Array.from({ length: RANGES }, () => new Pick()); readonly cuts = Array.from({ length: RANGES }, () => new THREE.Vector4()); private spans = new Array<number>(RANGES).fill(0); private kept = new THREE.Vector3(1e9, 0, 0); private age = 1e9;
  constructor() {
    super(); const me = this as unknown as { _cameras: THREE.OrthographicCamera[]; _matrices: THREE.Matrix4[]; _frustums: THREE.Frustum[]; _cascadeData: THREE.Vector4[]; _viewportCount: number; _frameExtents: THREE.Vector2; _viewports: THREE.Vector4[] };
    this.cams = me._cameras = this.picks.map(() => new THREE.OrthographicCamera()); this.maps = me._matrices = this.picks.map(() => new THREE.Matrix4()); me._frustums = this.picks; me._cascadeData = this.cuts; me._viewportCount = RANGES; me._frameExtents.set(RANGES, 1); me._viewports = this.picks.map(() => new THREE.Vector4());
  }
  updateMatrices(light: THREE.Light, view?: THREE.Camera) {
    const v = view as THREE.PerspectiveCamera; if (!v?.isPerspectiveCamera) return; const px = this.mapSize.x, inset = 4 / px, use = 1 - 2 * inset;
    const ty = 1 / v.projectionMatrix.elements[5], tx = 1 / v.projectionMatrix.elements[0], k2 = tx * tx + ty * ty, zoom = THREE.MathUtils.clamp(0.55 / ty, 1, 6), far = this.camera.far * Math.min(zoom, 2), ends = [Math.min(ENDS[0] * zoom, far * 0.3), Math.min(ENDS[1] * zoom, far * 0.7), far];
    DIR.setFromMatrixPosition(light.matrixWorld).normalize(); ROT.lookAt(DIR, ZERO, Math.abs(DIR.y) > 0.99 ? ZED : THREE.Object3D.DEFAULT_UP); INV.copy(ROT).transpose(); const reach = Math.min(900, this.tall / Math.max(DIR.y, 0.05));
    for (let i = 0; i < RANGES; i++) {
      const last = i === RANGES - 1, a = i ? this.cuts[i - 1].z : v.near, b = ends[i], fade = b - (b - (i ? ends[i - 1] : 0)) * 0.14; this.cuts[i].set(i ? a : -1e10, b, fade, this.cuts[i].w);
      // Smallest ball around this slice of the view. Its size is kept in steps so the picture grid stays put while the lens zooms with speed.
      const c = Math.min(b, ((a + b) / 2) * (1 + k2)); let r = Math.sqrt((b - c) ** 2 + b * b * k2) * (last ? 1.16 : 1); r = this.spans[i] >= r && this.spans[i] < r * 1.3 ? this.spans[i] : r * 1.12;
      C.set(0, 0, -c).applyMatrix4(v.matrixWorld); const pick = this.picks[i], fresh = r !== this.spans[i];
      if (last) { pick.keep = !fresh && ++this.age < 90 && C.distanceTo(this.kept) < r * 0.12; if (pick.keep) continue; this.age = 0; this.kept.copy(C); } this.spans[i] = r;
      const texel = (2 * r) / (px * use); this.cuts[i].w = texel; pick.still = last; pick.tiny = texel * 2; C.applyMatrix4(INV); C.x = Math.round(C.x / texel) * texel; C.y = Math.round(C.y / texel) * texel; C.z = Math.ceil(C.z + r + reach); C.applyMatrix4(ROT);
      const cam = this.cams[i]; cam.position.copy(C); cam.quaternion.setFromRotationMatrix(ROT); cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 0; cam.far = Math.ceil(2 * r + reach + 2); cam.coordinateSystem = this.camera.coordinateSystem; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const me = this as unknown as { _viewports: THREE.Vector4[]; _updateMatrix(c: THREE.Camera, m: THREE.Matrix4, f: THREE.Frustum, v: THREE.Vector4): void }; me._viewports[i].set(i + inset, inset, use, use); me._updateMatrix(cam, this.maps[i], pick, me._viewports[i]);
    }
    // The map is wiped before drawing; the scissor protects the kept range
    const m = this.map as unknown as THREE.WebGLRenderTarget; if (m) { m.scissorTest = true; m.scissor.set(0, 0, m.width * (this.picks[RANGES - 1].keep ? (RANGES - 1) / RANGES : 1), m.height); }
  }
}
/** The sun (or moon) of a race. */
export class RaceSun extends SunLight { declare shadow: Ranges; constructor(color: THREE.ColorRepresentation, intensity: number) { super(color, intensity); this.shadow.dispose(); this.shadow = new Ranges(); } }
const DIR = new THREE.Vector3(), ZERO = new THREE.Vector3(), ZED = new THREE.Vector3(0, 0, 1), C = new THREE.Vector3(), ROT = new THREE.Matrix4(), INV = new THREE.Matrix4();

/**
 * Shader side. Real sun shadows are sharp where the caster touches and soften with its distance, because the sun is a disc. Two looks towards the
 * sun tell how far up the caster is; that sets the width of the blur. The few samples turn with every frame, and the temporal step averages them.
 * Each sample is moved along the plane of the surface, so none of this needs the usual push away from it.
 */
export const SUN_SHADOW = /* glsl */ `
  #if NUM_SUN_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
    #ifndef BEAMS_ON
      uniform vec4 beamN[1];
    #endif
    #define FRAME_NOISE 1
    // Cars move, so the frames before are of less help there: the same pattern everywhere, and more looks
    #ifdef CALM
      #define TAPS 7
      float frameNoise(float k){ return .37; }
    #else
      #define TAPS 3
      float frameNoise(float k){ return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+beamN[0].z+k*.618); }
    #endif
    vec3 u; vec2 s,tilt; float sz,t;
    void sunSpot(int i,vec3 P,vec3 n){ // where P lies in the picture of range i
      mat4 M=sunShadowMatrix[i]; vec3 X=vec3(M[0][0],M[1][0],M[2][0]),Y=vec3(M[0][1],M[1][1],M[2][1]),Z=vec3(M[0][2],M[1][2],M[2][2]); sz=length(Z); t=sunShadowCascade[i].w; s=vec2(length(X),length(Y)); vec3 L=-Z/sz;
      tilt=-vec2(dot(n,X)/s.x,dot(n,Y)/s.y)/max(dot(n,L),.12)*sz; tilt*=min(1.,sz*2.2/max(length(tilt),1e-6)); // depth per metre sideways on this surface
      u=(M*vec4(P+n*(t*.55+.006)+L*(t*.5+.004),1.)).xyz; }
    float sunRange(sampler2DShadow map,int i,vec3 P,vec3 n,float g){
      sunSpot(max(i,1),P,n); if(u.z>=1.) return 1.;
      float a=g*6.2831853,r=t*1.1; vec2 d=vec2(cos(a),sin(a));
      #define TAP(o,h) texture(map,u+vec3((o)*s,-dot(o,tilt)-(h)*sz))
      if(i==2) return (TAP(d*r*.5,0.)+TAP(-d*r,0.))*.5;
      // The wide edge of a shadow from far up is read from the coarser range, where each look already covers more ground: read finely, a few looks would find a leaf here and a gap there, which is grain
      float o1=TAP(d*.07,1.2),o2=TAP(-d*.24,9.); r=(.25+(1.-o1)*3.+(1.-o2)*14.)*.0145; if(i==0&&r<t*1.1){ sunSpot(0,P,n); if(u.z>=1.) return 1.; } r=max(r,t*.8);
      float v=0.; for(int k=0;k<TAPS;k++){ v+=TAP(d*r*sqrt((float(k)+.5)/float(TAPS)),0.); d=vec2(d.x*-.7373688-d.y*.6754903,d.x*.6754903-d.y*.7373688); }
      v/=float(TAPS);
      #ifdef CALM
        return v; // looks added only in places would leave a hard rim where they begin
      #endif
      if(abs(v-.5)>.49&&abs(v-o2)<.02) return v;
      // Half in shadow, a small part of the picture: here more looks are worth their price
      float m=0.; for(int k=0;k<5;k++){ m+=TAP(d*r*sqrt((float(k)+.7)*.2),0.); d=vec2(d.x*-.7373688-d.y*.6754903,d.x*.6754903-d.y*.7373688); } return (v*float(TAPS)+m)/float(TAPS+5);
    }
    float getSunShadow(sampler2DShadow map,SunLightShadow s,int index){
      vec3 P=vSunShadowWorldPosition.xyz,n=normalize(cross(dFdx(P),dFdy(P))+1e-9); float d=vSunShadowWorldPosition.w,g=frameNoise(0.); if(dot(n,cameraPosition-P)<0.) n=-n;
      if(d>=sunShadowCascade[SUN_LIGHT_CASCADES-1].y) return 1.;
      // Where two ranges meet, noise picks one of them for each pixel
      int i=0; for(int k=0;k<SUN_LIGHT_CASCADES;k++){ vec4 c=sunShadowCascade[k]; i=k; if(d<mix(c.z,c.y,fract(g*7.31))) break; if(k==SUN_LIGHT_CASCADES-1) return 1.; }
      float v=sunRange(map,i,P,n,g);
      #ifdef CALM // where the sun only just grazes a panel its shadow map cannot tell light from shade and leaves smudges, so the light runs out softly before that
        vec3 N=(vec4(vNormal,0.)*viewMatrix).xyz; mat4 M=sunShadowMatrix[0]; vec3 L=-normalize(vec3(M[0][2],M[1][2],M[2][2])); v*=smoothstep(.01,.19,abs(dot(normalize(N),L)));
      #endif
      return mix(1.,v,s.shadowIntensity);
    }
    /** Is there sun on the ground beside this point? */
    float sunBeside(sampler2DShadow map,vec3 P,vec3 n,float d){ int i=d<sunShadowCascade[0].z?0:d<sunShadowCascade[1].z?1:2; if(d>sunShadowCascade[2].z) return 1.; float g=frameNoise(3.); vec3 u=(sunShadowMatrix[i]*vec4(P+vec3(n.x,0.,n.z)*(.5+2.5*g)+vec3(0.,.1,0.),1.)).xyz; return u.z>=1.?1.:texture(map,u); }
  #endif\n`;
/** Swap three.js's two-range lookup for the one above. */
export function installSunShadow(C: Record<string, string>) {
  const k = 'shadowmap_pars_fragment', s = C[k].replace('#define SUN_LIGHT_CASCADES 2', `#define SUN_LIGHT_CASCADES ${RANGES}`), a = s.indexOf('#if NUM_SUN_LIGHT_SHADOWS > 0', s.indexOf('float getShadow(')), b = s.indexOf('#if NUM_POINT_LIGHT_SHADOWS > 0', a);
  C[k] = s.slice(0, a) + SUN_SHADOW + s.slice(b);
}
