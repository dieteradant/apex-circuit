import * as THREE from 'three';
import { letGo } from './atmosphere';
import { streakMaterial } from './scene/cityGlow';
import type { Mover } from './temporal';

/** Lamps and signs that stand still: place + size (radius, m), colour x strength (w: free), and the plane of the road beside each: height below the lamp, slope in x and z. */
export interface FixedLamps { at: Float32Array; light: Float32Array; plane: Float32Array; n: number }
/** Lamps per car: left and right in front and behind. */
const PER = 4, BLOCKS = 4;

/**
 * The light of lamps on a wet road. The mirrors of post.ts only find what the picture shows, and only at half its sharpness. So small strong lamps are worked out here one by one: for every pixel of wet
 * ground between lamp and eye, how much of the lamp its rough film throws to the eye (GGX), with a narrow and a wide share for the water in the stones and for the stones, and nearly a mirror where water stands.
 * Drawn over the finished picture from its depth, so it lies on kerbs, puddles and bumps as they are; the bodies of the nearest cars stand in the way of the light.
 * Where the picture goes straight to the screen (low) there is no depth to look at: with `flat` each lamp gets a strip on the road instead, drawn with the scene like those of the street lamps.
 * To count nothing twice the mirrors cut off what is brighter than any sign (LAMP_CAP), and a large sign counts here only as far as the picture does not show it.
 */
export class Streaks {
  readonly mesh: THREE.Mesh; private mat: THREE.ShaderMaterial; private at: THREE.InstancedBufferAttribute; private light: THREE.InstancedBufferAttribute; private plane: THREE.InstancedBufferAttribute; private way: THREE.InstancedBufferAttribute; private near: { m: Mover; d: number }[] = [];
  constructor(private cars: number, fixed: FixedLamps | null, grime: THREE.Texture, haze: number, private flat = false) {
    const k = cars * PER, n = k + (fixed?.n ?? 0), g = new THREE.InstancedBufferGeometry(), A = (name: string, z: number, still?: Float32Array) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * z), z); if (still) a.array.set(still, k * z); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    this.at = A('iA', 4, fixed?.at); this.light = A('iB', 4, fixed?.light); this.plane = A('iG', 3, fixed?.plane); this.way = A('iW', 4);
    if (flat) { const b = new THREE.PlaneGeometry(2, 1, 1, 8), q = streakMaterial(0.12, 0.016, true); g.setIndex(b.index); g.setAttribute('position', b.attributes.position); this.mesh = new THREE.Mesh(g, (this.mat = q.m)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.onBeforeRender = (_r, _s, c) => q.follow(c); return; }
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { VP: { value: new THREE.Matrix4() }, cw: { value: new THREE.Matrix4() }, tA: { value: null }, tDepth: { value: null }, tZ: { value: null }, grime: { value: grime }, ray: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, box: { value: Array.from({ length: BLOCKS }, () => new THREE.Matrix4()) }, half_: { value: Array.from({ length: BLOCKS }, () => new THREE.Vector3()) }, haze: { value: haze } },
      vertexShader: /* glsl */ `attribute vec4 iA,iB,iW; attribute vec3 iG; uniform mat4 VP,cw; uniform sampler2D tZ,tA; uniform vec2 ray; flat varying vec4 at,way; flat varying vec3 col,up;
      void main(){ gl_Position=vec4(2.,2.,2.,1.); vec3 eye=cw[3].xyz; vec2 v=iA.xz-eye.xz; float D=length(v); vec2 d=v/max(D,.01); at=iA; way=iW; up=normalize(vec3(-iG.y,1.,-iG.z)); col=iB.rgb*smoothstep(170.,110.,D); if(D<1.5||max(col.r,max(col.g,col.b))<.002) return;
        vec4 c=VP*vec4(iA.xyz,1.); vec2 u=c.xy/c.w*.5+.5; // what of it does the picture show? A car in front hides it from the eye but not from the road; a house hides it from both
        if(c.w>0.&&u==clamp(u,0.,1.)&&iW.w<.5){ float seen=0.,shut=0.,z=dot(iA.xyz-eye,-cw[2].xyz); for(int i=0;i<5;i++){ vec2 q=u+vec2(i==1?1.:i==2?-1.:0.,i==3?1.:i==4?-1.:0.)*.25*iA.w/(ray*z); float s=textureLod(tZ,q,0.).r; if(s>z-1.5-iA.w) seen+=.2; else if(textureLod(tA,q,0.).a<1.5&&s>9.) shut+=.2; }
          vec2 e=smoothstep(vec2(0.),vec2(.06),u)*smoothstep(vec2(1.),vec2(.94,.9),u); col*=mix(1.,.12,shut)*(iA.w<.9?1.:1.-.7*seen*e.x*e.y); }
        float h2=max(iA.y-iG.x,.1),h1=max(eye.y-iG.x+dot(v,iG.yz),.3),t=mix(.02,1.35,position.y),w=iA.w+.2+.62*(h1*abs(1.-t)+h2*t); vec2 p=eye.xz+v*t+vec2(-d.y,d.x)*position.x*w; gl_Position=VP*vec4(p.x,iG.x+dot(p-iA.xz,iG.yz),p.y,1.); }`,
      fragmentShader: /* glsl */ `flat varying vec4 at,way; flat varying vec3 col,up; uniform mat4 cw,box[${BLOCKS}]; uniform vec3 half_[${BLOCKS}]; uniform sampler2D tA,tDepth,grime; uniform vec2 ray,nf,px; uniform float haze;
      float far(ivec2 p){ return 2.*nf.x*nf.y/(nf.y+nf.x-(texelFetch(tDepth,p,0).r*2.-1.)*(nf.y-nf.x)); }
      vec3 spot(vec2 p,float z){ return vec3((p*px*2.-1.)*ray,-1.)*z; }
      float ggx(float a,float a0,float nh,float nl,float nv){ float a2=a*a,q=nh*nh*(a2-1.)+1.,s=a0/a; /* a lamp has a size: the lobe grows wider, not brighter */ return a2*s*s/(3.1416*q*q)*.5/max(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2),1e-3); }
      void main(){ ivec2 i=ivec2(gl_FragCoord.xy); float m=1.-texelFetch(tA,i,0).a; if(m<.02) discard; float z=far(i); if(z>400.) discard; vec2 f=gl_FragCoord.xy; vec3 q=spot(f,z),P=(cw*vec4(q,1.)).xyz,L=at.xyz-P; float l=length(L); L/=l; vec3 V=normalize(cw[3].xyz-P);
        // Close by the ground leans as the depth says, far away as the road does there
        vec3 n=up; if(z<24.){ ivec2 dx=ivec2(1,0),dy=ivec2(0,1); vec3 r=spot(f+vec2(dx),far(i+dx))-q,s=q-spot(f-vec2(dx),far(i-dx)),t=spot(f+vec2(dy),far(i+dy))-q,b=q-spot(f-vec2(dy),far(i-dy)); vec3 g=mat3(cw)*normalize(cross(abs(r.z)<abs(s.z)?r:s,abs(t.z)<abs(b.z)?t:b)); if(g.y<.8) discard; n=normalize(mix(g,up,smoothstep(8.,24.,z))); }
        float film=min(m*2.,1.),pud=clamp((m-.5)/.46,0.,1.); vec4 g0=texture2D(grime,P.xz*.21),g1=texture2D(grime,P.xz*1.3); vec4 g2=texture2D(grime,P.zx*4.7+.37); vec2 lean=(vec2(g1.b,g1.r)-.5)*.13+(g2.rb-.5)*.12+(vec2(g0.b,g0.r)-.5)*.05; vec3 nr=normalize(n+vec3(lean.x,0.,lean.y)*(1.-pud));
        vec3 H=normalize(L+V); float nl=dot(nr,L),nv=max(dot(nr,V),.01); if(nl<=0.) discard; float nh=min(dot(nr,H),1.),vh=clamp(dot(V,H),0.,1.),big=.5*at.w/l,F=.02+.98*pow(1.-clamp(vh+.03*(1.-pud),0.,1.),5.);
        float core=mix(.05,.006,sqrt(pud)),s=mix(ggx(core+big,core,nh,nl,nv)*.62+ggx(.17+big,.17,nh,nl,nv)*.5,ggx(core+big,core,nh,nl,nv),pud); s*=F*nl/(l*l)*film*mix(.55+.9*g1.b*(.5+g0.r),1.,pud);
        if(way.w>0.){ float c=dot(way.xyz,-L); s*=way.w>1.5?.08+1.1*pow(max(c,0.),10.):smoothstep(-.05,.5,c); } // head lamps throw a beam, tail lamps shine wide
        vec3 c=col*s*exp(-haze*(z+l)); if(max(c.r,max(c.g,c.b))<.0015) discard;
        for(int k=0;k<${BLOCKS};k++){ if(half_[k].x<=0.) continue; vec3 a=(box[k]*vec4(P,1.)).xyz,r=(box[k]*vec4(at.xyz,1.)).xyz-a; r+=vec3(equal(r,vec3(0.)))*1e-5; vec3 t0=(-half_[k]-a)/r,t1=(half_[k]-a)/r,lo=min(t0,t1),hi=max(t0,t1); float x=max(max(lo.x,lo.y),max(lo.z,0.)),y=min(min(hi.x,hi.y),min(hi.z,1.)); c*=1.-smoothstep(0.,mix(.9,.15,pud),(y-x)*l); }
        gl_FragColor=vec4(c/(1.+max(c.r,max(c.g,c.b))*.05),0.); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
  }
  /** One lamp of a car for this frame. q: 0, 1 in front, 2, 3 behind. f: where it shines. power: radiance x area. up, y: the road below the car. */
  lamp(car: number, q: number, p: THREE.Vector3, size: number, r: number, g: number, b: number, f: THREE.Vector3, sign: number, foot: THREE.Vector3, up: THREE.Vector3) {
    const i = car * PER + q, y = Math.max(up.y, 0.3), gx = -up.x / y, gz = -up.z / y; this.at.setXYZW(i, p.x, p.y, p.z, size); this.light.setXYZW(i, r, g, b, 0); this.plane.setXYZ(i, foot.y + (p.x - foot.x) * gx + (p.z - foot.z) * gz, gx, gz); this.way.setXYZW(i, f.x * sign, f.y * sign, f.z * sign, sign > 0 ? 2 : 1);
    if (this.flat) this.at.needsUpdate = this.light.needsUpdate = this.plane.needsUpdate = this.way.needsUpdate = true;
  }
  /** Add the streaks to `to`. tex: the scene, whose alpha says how wet; z: distances, half as fine. */
  draw(r: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget, cam: THREE.PerspectiveCamera, tex: THREE.Texture, depth: THREE.Texture, z: THREE.Texture, movers: Mover[]) {
    for (const a of [this.at, this.light, this.plane, this.way]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.cars * PER * a.itemSize); a.needsUpdate = true; }
    const u = this.mat.uniforms, e = cam.projectionMatrix.elements; u.VP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.cw.value.copy(cam.matrixWorld); u.tA.value = tex; u.tDepth.value = depth; u.tZ.value = z; u.ray.value.set(1 / e[0], 1 / e[5]); u.nf.value.set(cam.near, cam.far); u.px.value.set(1 / to.width, 1 / to.height);
    const n = this.near; n.length = 0; for (const m of movers) n.push({ m, d: AT.setFromMatrixPosition(m.now).distanceToSquared(cam.position) }); n.sort((a, b) => a.d - b.d);
    for (let i = 0; i < BLOCKS; i++) { const m = n[i]?.m, h = u.half_.value[i] as THREE.Vector3; if (!m) { h.setScalar(0); continue; } h.set(m.half.x - 0.5, 0.48, m.half.z - 0.55); (u.box.value[i] as THREE.Matrix4).makeTranslation(0, -0.68, 0).multiply(INV.copy(m.now).invert()); }
    r.setRenderTarget(to); r.render(this.mesh, cam);
  }
  prepare(r: THREE.WebGLRenderer, cam: THREE.Camera) { r.compile(this.mesh, cam); }
  dispose(r: THREE.WebGLRenderer) { this.mesh.geometry.dispose(); letGo(r, this.mat); }
}
/** Brighter than this the mirrors of post.ts show nothing at night: lit signs reach about 2.5, lamps ten times that. */
export const LAMP_CAP = 2.6;
const AT = new THREE.Vector3(), INV = new THREE.Matrix4();
