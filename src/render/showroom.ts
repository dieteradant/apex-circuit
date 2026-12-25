import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import type { CarSpec } from '../data/types';
import { FILM } from './atmosphere';
import { expected } from './carFile';
import { carMaterials, createCarModel, type CarModel } from './carModel';
import type { Quality } from './quality';
import { groundShade, studioLight } from './showroomLight';

/**
 * A hall of bare concrete with one car in it, behind every menu. The scene holds only the car; its picture's alpha says how much of
 * the room it hides. The room is worked out in the last pass: cast panels with joints and tie holes, sun through openings in the roof,
 * and a dark polished floor that mirrors walls and car and takes the car's shade and its shadow. Car, glass and room are put together as light, then go through the film curve as one.
 */
/** Towards the sun. */
const SUN = new THREE.Vector3(5, 6.4, 3.6).normalize();
const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
const FS = /* glsl */ `
varying vec2 u; uniform sampler2D tCar,tMir,tMirZ,tShade; uniform mat4 invVP,mirInv; uniform vec3 eye; uniform vec4 turn; uniform vec2 px; uniform float has,side; ${FILM}
const vec3 SUN=vec3(${SUN.toArray().map((q) => q.toFixed(5)).join()}); const vec3 PAGE=vec3(2.5445,2.7802,2.9648); // becomes the menus' background, #dfe2e4
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 world(mat4 m,vec2 q,float d){ vec4 p=m*vec4(q*2.-1.,d*2.-1.,1.); return p.xyz/p.w; }
float hash(vec2 p){ p=fract(p*vec2(.1031,.1137)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f*=f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.1+7.)*.27+vn(p*4.7+3.)*.15+vn(p*11.)*.08; }
const float ROOF=5.6,WALL=13.;
const vec3 SUNLIT=vec3(1.08,1.,.87),DAY=vec3(.985,1.,1.012);
/** Does the sun reach this point through the openings in the roof? One large one over the car, narrow ones further out. */
float sunAt(vec3 p){ vec2 q=p.xz+SUN.xz*(ROOF-p.y)/SUN.y-SUN.xz*ROOF/SUN.y; float w=.03+.018*(ROOF-p.y); vec2 e=smoothstep(vec2(w),vec2(-w),abs(q)-vec2(3.5,4.1)); float z=abs(abs(q.y)-7.4)-1.5,bars=smoothstep(w,-w,z)*smoothstep(-w,w,abs(fract(q.x/2.4)-.5)*2.4-.16)*smoothstep(w,-w,abs(q.x)-8.4); return max(e.x*e.y,bars); }
/** Wall seen from o along v. fine: joints and stains, left out in blurred mirror images. */
vec3 wall(vec3 o,vec3 v,float fine){
  vec2 t=(sign(v.xz)*WALL-o.xz)/v.xz; bool X=t.x<t.y; float d=min(t.x,t.y); vec3 p=o+v*d,N=X?vec3(-sign(v.x),0,0):vec3(0,0,-sign(v.z)); if(p.y>ROOF){ p=o+v*(ROOF-o.y)/v.y; vec2 l=smoothstep(vec2(.45),vec2(-.45),abs(p.xz)-vec2(.45,12.)); return PAGE*(.06+3.*l.x*l.y); } // dark ceiling with the light over the car
  vec2 q=vec2(X?p.z:p.x,p.y); float k=1.,px1=d*.0006;
  if(fine>.5){ vec2 P=vec2(3.25,1.866),c=q/P,g=abs(fract(c)-.5)*P,id=floor(c); k=.86+.1*hash(id+.5)+.22*(fbm(q*vec2(.9,.55)+id*3.)-.5)+.07*(fbm(q*7.)-.5); k*=1.-.1*fbm(vec2(q.x*5.,q.y*.25))*smoothstep(1.5,5.,q.y);
    float seam=min(P.x*.5-g.x,P.y*.5-g.y); k*=1.-.5*smoothstep(.012+px1,.004,seam); vec2 h=abs(g-vec2(P.x*.5-.55,P.y*.5-.42)); float hole=length(h); k*=1.-.62*smoothstep(.03+px1,.026-px1,hole); }
  float amb=mix(.10,.20,smoothstep(0.,ROOF,p.y))*mix(.86,1.,abs(N.x)),corner=mix(.72,1.,smoothstep(0.,2.6,WALL-abs(X?p.z:p.x))); vec3 L=DAY*amb*corner+SUNLIT*sunAt(p)*max(dot(N,SUN),0.)*.55+vec3(1.05,1.,.92)*.05*exp(-q.y*.8);
  return mix(PAGE*L*k*mix(1.,.3,smoothstep(.10+px1,.09-px1,p.y)),PAGE*.06,(1.-fine)*smoothstep(ROOF-2.6,ROOF,p.y)); // in the floor the walls fade into the dark ceiling; a dark gap where the wall stands on the floor
}
void main(){
  vec4 car=texture2D(tCar,u); car.rgb/=max(1.-max(car.r,max(car.g,car.b)),1e-3); /* see MIX */ vec3 bg=vec3(0.); float n=ign(gl_FragCoord.xy);
  if(car.a<.999){
    vec3 far=world(invVP,u,1.),v=normalize(far-eye); float down=max(-v.y,1e-4); vec3 p=eye-v*(eye.y/v.y);
    if(v.y<0.&&max(abs(p.x),abs(p.z))<WALL){
      vec2 J=vec2(4.4,5.2),c=p.xz/J+.5,g=(.5-abs(fract(c)-.5))*J; float seam=min(g.x,g.y),w=.0011*length(p-eye)*(.25+1./max(down*8.,1.)),m1=fbm(p.xz*.8+floor(c)*5.),m2=fbm(p.xz*6.); float k=(.9+.24*(m1-.5)+.12*(m2-.5))*(1.-.5*smoothstep(.006+w,.003,seam)*min(1.,.008/w+.3));
      vec2 ao=vec2(1.); if(has>0.){ vec2 q=mat2(turn.x,turn.y,-turn.y,turn.x)*p.xz,s=texture2D(tShade,q/turn.zw+.5).rg; float edge=smoothstep(1.,.86,max(abs(q.x/turn.z),abs(q.y/turn.w))*2.); ao=mix(vec2(1.),vec2(s.r*s.r,s.g),edge); }
      bg=PAGE*k*(DAY*.055*mix(.05,1.,ao.x)+SUNLIT*.13*sunAt(p)*ao.y)*mix(.7,1.,smoothstep(WALL,WALL-2.2,max(abs(p.x),abs(p.z))));
      // Polished concrete: the further the mirrored thing is from the floor, the softer its image. A first ring of samples finds how far
      float F=(.09+.75*pow(1.-down,4.))*(.7+.55*m1); vec3 seen=wall(p,normalize(reflect(v,vec3(0,1,0))+vec3(m2-.5,0.,m1-.5)*.01),0.); vec4 cr=vec4(0.);
      if(has>0.&&length(p.xz)<9.){
        float t=0.,s=0.,a0=n*6.2832; vec2 m=vec2(u.x,1.-u.y),R=vec2(px.x/px.y,1.); for(int i=0;i<8;i++){ float a=a0+float(i)*2.4; vec2 o=m+vec2(cos(a),sin(a))*R*(float(i)+.5)*.0032; float z=texture2D(tMirZ,o).r; if(z<1.){ t+=max(world(mirInv,o,z).y,0.); s+=1.; } }
        if(s>0.){ float h=t/s,rad=(.0007+h*.014)*(.75+.5*m1)*7./length(p-eye),kk=0.; for(int i=0;i<TAPS;i++){ float f=sqrt((float(i)+.5)/float(TAPS)),a=a0+float(i)*2.39996; vec2 o=vec2(cos(a),sin(a)*1.7)*R*f*rad; float gg=exp(-f*f*2.); vec4 e=texture2D(tMir,m+o); e.rgb/=1.+max(e.r,max(e.g,e.b)); cr+=e*gg; kk+=gg; } cr/=kk; cr.rgb/=max(1.-max(cr.r,max(cr.g,cr.b)),.1); }
      }
      bg=bg*(1.-F)+F*(seen*(1.-cr.a)*mix(.4,1.,ao.x)+cr.rgb*1.42*mix(.2,1.,ao.x));
    } else bg=wall(eye,v,1.);
    bg=mix(bg,PAGE,side*smoothstep(.60,.2,u.x)); // the lists stand on the left
  }
  vec3 c=filmCurve(bg*(1.-car.a)+car.rgb*1.42); c=max(mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.+.15*car.a),0.); c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); gl_FragColor=vec4(c+(n-.5)/200.,1.);
}`;
/** The car is drawn several times a frame, each time shifted by a part of a pixel, and the mean is shown: gaps between panels and polished edges are thinner than a pixel and would be dotted lines. Bright glints are pressed together for the sum, or a single one would outweigh all others. */
const MIX = 'varying vec2 u; uniform sampler2D t; uniform float k; void main(){ vec4 c=clamp(texture2D(t,u),0.,60.); gl_FragColor=vec4(c.rgb/(1.+max(c.r,max(c.g,c.b))),min(c.a,1.))*k; }';
/** How often, by quality. On a dense screen a dotted line is finer, and every time costs more: three will do there. */
const TIMES = [3, 4, 5], DENSE = 1.4;
/** How long the floor stays empty for a body that is still on its way, s. After that the drawn one is shown, and stays until something else is asked for. */
const PATIENCE = 6;
/** In a race the picture's alpha carries hints for the camera (see alphaHint in post.ts). Here it has to say how much of the room is hidden. */
function covering(o: THREE.Object3D, done: WeakSet<THREE.Material>) {
  o.traverse((q) => { const m = (q as THREE.Mesh).material as THREE.Material | undefined; if (!m || done.has(m)) return; done.add(m);
    if (m.transparent) { m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; } const old = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = function (s, r) { old.call(this, s, r); s.fragmentShader = s.fragmentShader.replace(/gl_FragColor\.a=2\.0?;/g, ''); }; m.customProgramCacheKey = () => key + '|room'; });
}

export class Showroom {
  readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(27, 1, 0.5, 60); private model: CarModel | null = null; private key = ''; private want: [CarSpec, string, number | null] | null = null; private t = 0; private turntable = new THREE.Group(); private mats = carMaterials(); private done = new WeakSet<THREE.Material>();
  private yaw = 0.7; private spin = 0; private drag = 0; private rise = 1; private pitch = 0.13; private pitchWant = 0.13; private dist = 11; private wantDist = 11; private shift = 0.17; private wantShift = 0.17; private lift = 0.075; private wantLift = 0.075; idle = true;
  private one: THREE.WebGLRenderTarget | null = null; private car: THREE.WebGLRenderTarget | null = null; private mix: THREE.ShaderMaterial; private waited = 0; private mir: THREE.WebGLRenderTarget | null = null; private shade: THREE.WebGLRenderTarget | null = null; private out: THREE.ShaderMaterial; private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private flat = new THREE.Camera(); private mcam = new THREE.PerspectiveCamera(); private sun: THREE.DirectionalLight; private size = '';
  constructor(private r: THREE.WebGLRenderer, private q: () => Quality) {
    this.scene.environment = studioLight(r); this.scene.add(this.turntable);
    // The sun through the opening in the roof
    const s = (this.sun = new THREE.DirectionalLight(0xffeed8, 1.9)); s.position.copy(SUN).multiplyScalar(9); s.shadow.camera.left = s.shadow.camera.bottom = -3.4; s.shadow.camera.right = s.shadow.camera.top = 3.4; s.shadow.camera.near = 2; s.shadow.camera.far = 14; s.shadow.mapSize.set(2048, 2048); s.shadow.radius = 5; s.shadow.normalBias = 0.012; s.shadow.intensity = 0.85; this.scene.add(s);
    this.out = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, defines: { TAPS: 40 }, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tCar: { value: null }, tMir: { value: null }, tMirZ: { value: null }, tShade: { value: null }, invVP: { value: new THREE.Matrix4() }, mirInv: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, turn: { value: new THREE.Vector4(1, 0, 1, 1) }, px: { value: new THREE.Vector2() }, has: { value: 0 }, side: { value: 0 } } });
    this.mix = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: MIX, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { t: { value: null }, k: { value: 1 } } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.out); this.quad.frustumCulled = false;
  }
  /** Ask for a car. Rebuilt a moment later so scrolling a list stays smooth. */
  show(car: CarSpec | null, color = '', wheel: number | null = null) { if (car?.id !== this.want?.[0].id) this.waited = 0; this.want = car ? [car, color || car.colors[0], wheel] : null; if (!car) this.clear(); else if (this.key !== this.id(this.want!)) this.t = this.model ? 0.07 : 0; }
  private id(w: [CarSpec, string, number | null]) { return `${w[0].id}|${w[1]}|${w[2]}|${this.q().level}`; }
  private clear() { this.key = ''; if (this.model) { this.turntable.remove(this.model.root); this.model.dispose(); this.model = null; } if (!this.want) this.free(); }
  /** Between menus and races the pictures are given back. */
  private free() { for (const t of [this.one, this.car, this.mir, this.shade]) { t?.depthTexture?.dispose(); t?.dispose(); } this.one = this.car = this.mir = this.shade = null; this.size = ''; }
  private build() {
    const [car, color, wheel] = this.want!, same = this.key.split('|')[0] === car.id, soft = this.q().shadows; this.clear(); this.key = this.id(this.want!); const m = (this.model = createCarModel(car, { color, wheel: wheel ?? undefined, clearcoat: true, shadows: soft, mats: this.mats, driver: false })); m.setLights(false, 0); covering(m.root, this.done);
    m.root.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = soft && !(o.material as THREE.Material).transparent; }); this.sun.castShadow = soft; this.turntable.rotation.y = 0; this.turntable.add(m.root); this.shade?.dispose(); this.shade = groundShade(this.r, m.root, car.body.width + 2.6, m.length + 2.6, SUN); if (!same) this.rise = 0;
  }
  rotate(d: number) { this.spin += d; } tilt(d: number) { this.pitchWant = clamp(this.pitchWant + d, 0.03, 0.6); }
  pose(o: { shift?: number; dist?: number; lift?: number }) { this.wantLift = o.lift ?? 0.075; this.wantShift = o.shift ?? 0.17; this.wantDist = o.dist ?? 11; }
  frame(dt: number, w: number, h: number) {
    if (this.want && this.key !== this.id(this.want) && (this.t -= dt) <= 0) { if (expected(this.want[0]) && (this.waited += dt) < PATIENCE) { if (this.model) this.clear(); } else this.build(); }
    this.rise = Math.min(1, this.rise + dt * 2.6); const e = 1 - (1 - this.rise) ** 3; this.turntable.rotation.y = (1 - e) * -0.28; const k = 1 - Math.exp(-dt * 5);
    if (Math.abs(this.spin) > 0.001) { this.yaw += this.spin * k * 1.4; this.spin *= 1 - k; this.drag = 3; } else if (this.idle && (this.drag -= dt) < 0) this.yaw += dt * 0.12; this.pitch = lerp(this.pitch, this.pitchWant, k); this.shift = lerp(this.shift, this.wantShift, k); this.dist = lerp(this.dist, this.wantDist, k); this.lift = lerp(this.lift, this.wantLift, k);
    const portrait = clamp(1.5 / (w / h), 1, 1.9), d = this.dist * portrait * (this.model ? clamp(this.model.length / 4.4, 0.86, 1.12) : 1), c = this.cam; c.position.set(Math.sin(this.yaw) * Math.cos(this.pitch) * d, 0.6 + Math.sin(this.pitch) * d, Math.cos(this.yaw) * Math.cos(this.pitch) * d); c.lookAt(0, 0.6, 0); c.aspect = w / h; c.setViewOffset(w, h, -w * this.shift, h * this.lift, w, h); c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.draw(w, h);
  }
  private draw(w: number, h: number) {
    const r = this.r, c = this.cam, q = this.q(), U = this.out.uniforms, pr = r.getPixelRatio(), W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)), id = `${W}x${H}|${q.level}`, HF = THREE.HalfFloatType;
    if (id !== this.size) { this.size = id; for (const t of [this.one, this.car, this.mir]) { t?.depthTexture?.dispose(); t?.dispose(); } this.one = new THREE.WebGLRenderTarget(W, H, { type: HF, samples: 4 }); this.car = new THREE.WebGLRenderTarget(W, H, { type: HF, depthBuffer: false }); const a = Math.ceil(W / 2), b = Math.ceil(H / 2); this.mir = new THREE.WebGLRenderTarget(a, b, { type: HF, samples: 4, depthTexture: new THREE.DepthTexture(a, b, THREE.UnsignedIntType) }); this.out.defines.TAPS = q.level ? 40 : 20; this.out.needsUpdate = true; }
    const auto = r.autoClear, alpha = r.getClearAlpha(); r.getClearColor(OLD); r.setClearColor(0, 0); r.autoClear = true; r.setScissorTest(false); const shadows = r.shadowMap.autoUpdate, n = this.model ? (pr >= DENSE ? 3 : TIMES[q.level]) : 1, V = c.view!, x0 = V.offsetX, y0 = V.offsetY;
    r.setRenderTarget(this.car); r.clear(); this.mix.uniforms.t.value = this.one!.texture; this.mix.uniforms.k.value = 1 / n;
    for (let i = 0; i < n; i++) {
      V.offsetX = x0 + ((i + 0.5) / n - 0.5) / pr; V.offsetY = y0 + (((i * 0.618034 + 0.31) % 1) - 0.5) / pr; c.updateProjectionMatrix(); r.autoClear = true; r.setRenderTarget(this.one); r.render(this.scene, c); r.shadowMap.autoUpdate = false;
      r.autoClear = false; r.setRenderTarget(this.car); this.quad.material = this.mix; r.render(this.quad, this.flat);
    }
    this.quad.material = this.out; r.autoClear = true; V.offsetX = x0; V.offsetY = y0; c.updateProjectionMatrix();
    // The same camera under the floor, looking up at the car. Its picture is upside down, so the last pass reads it the other way up
    const m = this.mcam; m.matrixWorldAutoUpdate = false; m.matrixWorld.multiplyMatrices(FLIP, c.matrixWorld).multiply(FLIP); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.projectionMatrix.multiplyMatrices(FLIP, c.projectionMatrix).multiply(FLIP); m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    r.shadowMap.autoUpdate = false; r.setRenderTarget(this.mir); r.render(this.scene, m); r.shadowMap.autoUpdate = shadows;
    U.tCar.value = this.car!.texture; U.tMir.value = this.mir!.texture; U.tMirZ.value = this.mir!.depthTexture; U.tShade.value = this.shade?.texture ?? null; U.invVP.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); U.mirInv.value.multiplyMatrices(m.matrixWorld, m.projectionMatrixInverse); U.eye.value.copy(c.position); U.px.value.set(1 / W, 1 / H); U.has.value = this.model ? 1 : 0; U.side.value = clamp(this.shift * 6, 0, 1); const a = this.turntable.rotation.y, b = this.model; U.turn.value.set(Math.cos(a), Math.sin(a), b ? this.want![0].body.width + 2.6 : 1, b ? b.length + 2.6 : 1);
    r.setRenderTarget(null); r.setViewport(0, 0, w, h); r.render(this.quad, this.flat); r.setClearColor(OLD, alpha); r.autoClear = auto;
  }
}
const FLIP = new THREE.Matrix4().makeScale(1, -1, 1), OLD = new THREE.Color();
