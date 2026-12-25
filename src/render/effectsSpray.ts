import * as THREE from 'three';
import { clamp } from '../core/math';
import { airLight, DEEP, free, OUT, quads, readLight, VEIL } from './effects';
import { lampUniforms, LAMPS_AT } from './effectsLight';
import { keep } from './texgen';

/** Torn water in a cube of air that repeats on all sides: how thick it is (r), and how much light reaches each spot from above (g). */
const CUBE = 32; let cube: THREE.Data3DTexture | null = null;
const billows = () => (cube ??= (() => {
  const N = CUBE, d = keep('fx-billows', () => {
    const h = (x: number, y: number, z: number, s: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, D = new Float32Array(N ** 3), o = new Uint8Array(N ** 3 * 2);
    for (let e = 0, a = 1; e < 3; e++, a *= 0.55) { const c = 4 << e, q = N / c; for (let z = 0, k = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { let v = 0; const X = Math.floor(x / q), Y = Math.floor(y / q), Z = Math.floor(z / q), u = [x / q - X, y / q - Y, z / q - Z].map((t) => t * t * (3 - 2 * t)); for (let i = 0; i < 8; i++) { const I = i & 1, J = (i >> 1) & 1, K = i >> 2; v += h((X + I) % c, (Y + J) % c, (Z + K) % c, e) * (I ? u[0] : 1 - u[0]) * (J ? u[1] : 1 - u[1]) * (K ? u[2] : 1 - u[2]); } D[k] += (v - 0.5) * a; } }
    for (let z = 0, k = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { let over = 0; for (let i = 1; i < 7; i++) over += D[z * N * N + ((y + i) % N) * N + x]; o[k * 2] = clamp(D[k] * 1.25 + 0.5, 0, 1) * 255; o[k * 2 + 1] = clamp(0.5 - over * 0.32 + D[k] * 0.25, 0, 1) * 255; }
    return o;
  }), t = new THREE.Data3DTexture(d as Uint8Array<ArrayBuffer>, N, N, N); t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
})());
const T = new THREE.Vector3(), L = new THREE.Vector3(), OLD = new THREE.Color();

/**
 * Draws everything soft that hangs in the air (spray, smoke, beams) as one picture of half the width that knows how far away the solid things are: smoke
 * wraps round a car and ends softly on the road, water hides only what is really behind it, and thick clouds cost a quarter. Then lays it over the scene,
 * each pixel taken from neighbours at its own distance. Where there is no depth to look at (low, mirrors) the layers simply draw themselves.
 */
export class Mist {
  readonly mesh: THREE.Mesh; private half: THREE.WebGLRenderTarget | null = null; private flat = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }); private on: WebGLTexture | null = null; private fb: WebGLFramebuffer | null = null; private gl: WebGL2RenderingContext | null = null; private soft = false;
  constructor(private layers: THREE.Mesh[]) {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, ...VEIL, uniforms: { mist: { value: null }, deep: airLight.deep, deepAt: airLight.deepAt }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D mist; ${DEEP} void main(){ ivec2 top=textureSize(mist,0)-1; vec2 u=gl_FragCoord.xy*.5-.5,b=floor(u),f=u-b; float z=solid(gl_FragCoord.xy),w=0.; vec4 s=vec4(0.);
        for(int i=0;i<4;i++){ ivec2 k=ivec2(i&1,i>>1),q=clamp(ivec2(b)+k,ivec2(0),top); vec2 m=mix(1.-f,f,vec2(k)); float g=m.x*m.y/(.03+abs(solid(vec2(q)*2.)-z)/z)+1e-5; s+=texelFetch(mist,q,0)*g; w+=g; } s/=w; if(s.a+s.r<.002) discard; gl_FragColor=s; }` });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; this.mesh.onBeforeRender = (r, s, c) => this.draw(r as THREE.WebGLRenderer, s as THREE.Scene, c as THREE.PerspectiveCamera);
    for (const l of layers) { const g = l.geometry as THREE.InstancedBufferGeometry; let n = 0; l.onBeforeRender = (r, s) => { readLight(r as THREE.WebGLRenderer, s as THREE.Scene); n = g.instanceCount; if (this.soft) g.instanceCount = 0; }; l.onAfterRender = () => { g.instanceCount = n; }; }
  }
  private draw(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const to = r.getRenderTarget(), d = to?.depthTexture, range = this.mesh.geometry.drawRange, m = this.mesh.material as THREE.ShaderMaterial; range.count = 0; this.soft = !!d && !to!.samples; if (!this.soft) return;
    const { width: w, height: h } = to!, gl = (this.gl = r.getContext() as WebGL2RenderingContext), tex = (r.properties.get(to!.texture) as { __webglTexture: WebGLTexture }).__webglTexture;
    if (this.on !== tex) { // the scene's colour without its depth, so that the depth may be read meanwhile
      this.half?.dispose(); this.half = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.on = tex; if (this.fb) gl.deleteFramebuffer(this.fb); this.fb = gl.createFramebuffer()!; r.state.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); this.flat.setSize(w, h); (r as unknown as { setRenderTargetFramebuffer(t: THREE.WebGLRenderTarget, f: WebGLFramebuffer): void }).setRenderTargetFramebuffer(this.flat, this.fb);
    }
    const show = (o: THREE.Mesh, q: THREE.ShaderMaterial) => { q.uniformsNeedUpdate = true; r.renderBufferDirect(cam, scene, o.geometry, q, o, null as never); }, { deep, deepAt } = airLight, a = r.getClearAlpha(); r.getClearColor(OLD);
    r.setRenderTarget(this.half); readLight(r, scene); r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(OLD, a); deep.value = d!; airLight.scene.value = to!.texture; deepAt.value.set(cam.near, cam.far, 2, 1);
    for (const l of this.layers) if (l.visible) { const q = l.material as THREE.ShaderMaterial, e = q.blendEquationAlpha; q.blendEquationAlpha = THREE.AddEquation; show(l, q); q.blendEquationAlpha = e; } // here covers add up; over the scene the larger one counts
    airLight.scene.value = null; r.setRenderTarget(this.flat); m.uniforms.mist.value = this.half!.texture; deepAt.value.z = 1; range.count = Infinity; show(this.mesh, m); range.count = 0; m.uniforms.mist.value = deep.value = null; deepAt.value.w = 0; r.setRenderTarget(to);
  }
  /** Once a frame, when the layers know whether they have anything to show. */
  update() { this.mesh.visible = this.layers.some((l) => l.visible); }
  dispose() { this.half?.dispose(); if (this.fb) this.gl!.deleteFramebuffer(this.fb); this.mesh.geometry.dispose(); free(this.mesh.material); }
}

/**
 * Rain that bursts on roofs and bonnets into a fine low mist. Each drop picks a place above one of the nearest cars and looks up in the scene's depth where that is
 * on the bodywork, so it sits right on any shape. Drawn by Mist only.
 */
export class Patter {
  readonly mesh: THREE.Mesh; private t = { value: 0 }; private at = [0, 1, 2].map(() => new THREE.Vector4()); private way = [0, 1, 2].map(() => new THREE.Vector4());
  constructor(n: number) {
    const g = quads(new THREE.InstancedBufferGeometry()); g.setAttribute('a', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => Math.random()), 4)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...VEIL, uniforms: { t: this.t, at: { value: this.at }, way: { value: this.way }, ...airLight, ...lampUniforms },
      vertexShader: `attribute vec4 a; uniform float t; uniform vec4 at[3],way[3]; uniform vec3 sky; uniform sampler2D scene; varying vec2 q; varying vec4 c; ${DEEP} ${LAMPS_AT} float H(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
        vec3 hit(ivec2 p,vec2 size){ return vec3(((vec2(p)+.5)/size*2.-1.)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.)*solid((vec2(p)+.1)/deepAt.z); }
        void main(){ gl_Position=vec4(2.,2.,2.,1.); if(deepAt.w<.5) return; float T=t*(6.+a.z*4.)+a.x*37.,n=floor(T),l=T-n; int i=int(a.w*2.99); vec4 A=at[i],W=way[i]; vec2 r=vec2(H(vec2(a.x,n*.013)),H(vec2(a.y,n*.017)))-.5;
          vec4 s=projectionMatrix*viewMatrix*vec4(A.x+W.x*r.y*W.z+W.y*r.x*A.w,A.y+.5+a.y*.95,A.z+W.y*r.y*W.z-W.x*r.x*A.w,1.); vec2 size=vec2(textureSize(deep,0)); ivec2 p=ivec2((s.xy/s.w*.5+.5)*size); if(s.w<1.||any(lessThan(p,ivec2(1)))||any(greaterThan(vec2(p),size-6.))||texelFetch(scene,p,0).a<1.5) return;
          vec3 v=hit(p,size),x=hit(p+ivec2(4,0),size)-v,y=hit(p+ivec2(0,4),size)-v,z=v-hit(p-ivec2(0,4),size),up=viewMatrix[1].xyz; if(-v.z<1.2||-v.z>24.||abs(v.z+s.w)>.4||max(abs(x.z),abs(y.z))>.35||min(dot(normalize(cross(x,y)),up),dot(normalize(cross(x,z)),up))<.8) return; // only where it is flat on both sides, not the mesh of a grille
          float S=.013+.022*a.z*a.z; q=position.xy*2.; c=vec4(sky*1.5+lampsAt((vec4(v,0.)*viewMatrix).xyz+cameraPosition)*1.8,(1.-l)*.6*W.w); v+=up*S*(.3+l*.5); v.xy+=position.xy*2.*S*(.7+l)*vec2(1.2,.8); gl_Position=projectionMatrix*vec4(v,1.); }`,
      fragmentShader: `varying vec2 q; varying vec4 c; void main(){ float o=c.a*max(1.-dot(q,q),0.); if(o<.01) discard; gl_FragColor=vec4(c.rgb,1.); ${OUT} gl_FragColor=vec4(gl_FragColor.rgb*o,o); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 13;
  }
  /** The n-th nearest car: its middle on the road, where it points, how wide and long. */
  car(n: number, p: THREE.Vector3, f: THREE.Vector3, w: number, len: number, speed: number) { this.at[n].set(p.x, p.y, p.z, w * 1.8); this.way[n].set(f.x, f.z, len * 0.92, 1 / (1 + speed * 0.03)); }
  update(dt: number) { this.t.value = (this.t.value + dt) % 900; }
  dispose() { this.mesh.geometry.dispose(); free(this.mesh.material); }
}

const SIZE = 'const float AHEAD=3.4,HIGH=4.6;';
/** A heap of water exp(-|p|²) along part of the line of sight, summed exactly instead of in steps, so without grain. p: from its middle, d: way per metre, both in sizes of the heap; a, b: where the part begins and ends. Gives how close the whole line comes to the middle (0..1), and the sum. */
const HEAP = /* glsl */ `
vec2 heap(vec2 p,vec2 d,float a,float b){ float c=max(dot(d,d),1e-4),m=dot(p,d),q=sqrt(c),e=exp(-max(dot(p,p)-m*m/c,0.)); vec2 x=vec2(b*q+m/q,-a*q-m/q),s=sign(x),k=abs(x); k=1.+k*(.278393+k*(.230389+k*(.000972+k*.078108))); k*=k; k=s-s/(k*k); return vec2(e,e*.886*(k.x+k.y)/q); }`;

/**
 * The veil of water behind every car in the rain. Each is one box in which the shader adds up thin water along the line of sight: two plumes that rise off the
 * rear tyres, widen, join and sink into a mist over the road. The line is cut into shells round the eye, each a fixed share further out than the last; within a shell the
 * plumes are summed exactly, so there is no grain, and the torn water comes from one look into a cube of noise per shell. As a shell has the same distance in all
 * directions, that look is a plain cut through the cube: whatever way one looks, along the road or across, nothing is drawn out into rings, rays or steps.
 */
export class Spray {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private a: THREE.InstancedBufferAttribute[]; private cars: { k: number; run: number; bend: number; lift: number; glow: number; d: number; back: number; at: THREE.Vector3; f: THREE.Vector3; up: THREE.Vector3; w: number }[] = [];
  constructor(n: number, private level: number, night: boolean) {
    const b = new THREE.BoxGeometry(1, 1, 1, 1, 1, 4); this.g.setIndex(b.index); this.g.setAttribute('position', b.attributes.position); this.a = ['o', 'f', 'e', 's'].map((k, i) => { const z = i < 3 ? 4 : 3, q = new THREE.InstancedBufferAttribute(new Float32Array(n * z), z).setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, q); return q; }); this.g.instanceCount = 0;
    for (let i = 0; i < n; i++) this.cars.push({ k: 0, run: i * 7.3, bend: 0, lift: 0, glow: 0, d: 0, back: 0, at: new THREE.Vector3(), f: new THREE.Vector3(), up: new THREE.Vector3(), w: 0.9 });
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...VEIL, defines: { LONG: level ? '34.' : '19.', SHELLS: [2, 4, 6][level], DIM: night ? '.24' : '1.', THICK: night ? '.68' : '.95', OWN: night ? '.24' : '.55', /* by night a thin veil before the eye already turns the whole picture grey */ ...(night ? (level > 1 ? { NIGHT: 1 } : { NEAR_LAMPS: 1 }) : {}) }, uniforms: { noise: { value: billows() }, ...airLight, ...lampUniforms },
      // o: point on the road below the tail, strength. f: way of the car, bend of its path. e: up, half width. s: metres run, red light of the tail lamps, how the road rises behind
      vertexShader: `${SIZE} attribute vec4 o,f,e; attribute vec3 s; varying vec3 wp,lp; varying vec3 lc,b0,b1; varying vec3 k; varying vec3 run,lit; varying float vz; varying vec2 cut; uniform vec4 deepAt; ${LAMPS_AT}
        void main(){ vec3 l=normalize(cross(e.xyz,f.xyz)); float c=f.w*LONG*LONG*.5; float r=s.z*LONG*LONG*.5; vec3 A=vec3(min(c,0.)-e.w*2.8,min(r,0.)-.3,-AHEAD),B=vec3(max(c,0.)+e.w*2.8,HIGH+max(r,0.),LONG); b0=A; b1=B; k=vec3(o.w,f.w,e.w); run=s; vec3 v=cameraPosition-o.xyz; lc=vec3(dot(v,l),dot(v,e.xyz),-dot(v,f.xyz));
          float n0=max(length(max(max(A-lc,lc-B),0.)),1.6)*.98; cut=vec2(n0,pow(length(max(abs(lc-A),abs(lc-B)))*1.02/n0,1./float(SHELLS))); // where the first shell begins, and how much further out each next one does
          // From outside the near sides are drawn, so that cars in front hide it early; from inside, the far ones. Where only that hides it, the water starts 9 m away, behind the player's own car. Looked at from the side or from in front, nothing stands between
          bool inside=all(greaterThan(lc,A-.8))&&all(lessThan(lc,B+.8));
          // The hull follows the water: low and narrow at the tail, round the bend behind
          int i=int(position.z*4.+2.5); float z=i==0?-AHEAD:i==1?1.:i==2?7.:i==3?18.:LONG,W=e.w*(i==0?1.6:i==1?2.:i==2?2.5:2.8),x=f.w*z*abs(z)*.5,h=c/LONG*max(z,0.),y=s.z*z*max(z,0.)*.5,v0=r/LONG*max(z,0.); float t=inside?position.x:-position.x;
          vec3 q=vec3(t<0.?min(x,h)-W:max(x,h)+W,position.y<0.?min(y,v0)-.3:max(y,v0)+(i==0?.9:i==1?2.1:i==2?3.4:HIGH),z); lp=q; wp=o.xyz+l*q.x+e.xyz*q.y-f.xyz*q.z; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); vz=gl_Position.w; if(deepAt.w<.5){ float first=lc.z<0.?1.6:9.; gl_Position.z=gl_Position.w*(projectionMatrix[3][2]/(inside?first:max(vz,first))-projectionMatrix[2][2]); }
          #ifdef NEAR_LAMPS
            lit=lampsAt(wp)*.42;
          #endif
        }`,
      fragmentShader: `${SIZE} precision highp sampler3D; varying vec3 wp,lp; varying vec3 lc,b0,b1; varying vec3 k; varying vec3 run,lit; varying float vz; varying vec2 cut; uniform sampler3D noise; uniform vec3 sky; uniform vec4 haze; ${DEEP} ${LAMPS_AT} ${HEAP}
        void main(){ vec3 d=lp-lc; float len=length(d); vec3 r=d/len; r+=vec3(equal(r,vec3(0.)))*1e-5; vec3 a=(b0-vec3(8.,0.,0.)-lc)/r,b=(b1+vec3(8.,5.,0.)-lc)/r,lo=min(a,b),hi=max(a,b); float W=k.z,t0=max(max(max(lo.x,lo.y),lo.z),1.6),t1=min(min(min(hi.x,hi.y),hi.z),solid(gl_FragCoord.xy)*len/vz);
          if(deepAt.w<.5){ t0=max(t0,(lc.z<0.?1.6:9.)*len/vz); if(r.y<0.&&run.z<.001) t1=min(t1,-lc.y/r.y); float q=-lc.z/r.z; if(r.z<0.&&q>0.&&abs(lc.x+r.x*q)<W&&lc.y+r.y*q<1.1) t1=min(t1,q); } // nothing to look at: the road is flat and the car a box
          if(t1<=t0) discard; float own=smoothstep(8.5,6.,lc.z)*smoothstep(1.6,.9,abs(lc.x)),sum=0.,at=0.,li=0.,red=0.,end=cut.x; vec3 past=vec3(-run.x*.18,-run.x*.011,run.x*.004);
          for(int i=0;i<SHELLS;i++){ float s0=end; end*=cut.y; float ta=max(s0,t0),tb=min(end,t1); if(tb<=ta) continue; float t=(ta+tb)*.5,T=tb-t; vec3 p=lc+r*t;
            // The road bends and rises behind the car: follow it with a straight line that touches it here. Where that line passes the middle of the water counts for its shape; looking right along the road that is no one place, so it stays in the middle of the shell
            float z=p.z,back=max(z,0.); vec2 q=vec2(p.x-k.y*z*abs(z)*.5,p.y-run.z*back*back*.5),e=vec2(r.x-k.y*abs(z)*r.z,r.y-run.z*back*r.z); float c=clamp(-dot(q-vec2(0.,.7),e)/(dot(e,e)+.03),-T,T); z+=r.z*c; back=max(z,0.);
            float rise=1.-exp(-back*.16),fast=min(.4+k.x*.75,1.45),mid=W*(.78*exp(-back*.12)+.1),wide=.2+1.5*(1.-exp(-back*.075)),y=.2+.95*rise*fast,h=.24+1.05*rise*fast; vec2 S=1./vec2(wide,h),M=1./vec2(W*1.15+.045*back,.55+.6*rise);
            vec2 A=heap((q-vec2(mid,y))*S,e*S,-T,T),B=heap((q-vec2(-mid,y))*S,e*S,-T,T),C=heap(q*M,e*M,-T,T); float E=min(max(A.x+B.x,C.x),1.),I=((A.y+B.y)*(.2*exp(-back*.07)+.75*exp(-back*.3))+C.y*.34*rise*exp(-back*.03))*smoothstep(LONG,LONG*.45,z)*smoothstep(-2.8,.4,z); if(I<.002) continue;
            // Torn water: a plain cut through the cube, half as far again out in this shell for every direction. Long shells hold many billows, which even out
            float far=ta+c+T; vec3 g=(lc+r*(s0+end)*.5)*vec3(.21,.21,.13); vec2 n=texture(noise,g+past.zyx).rg;
            #if SHELLS>2
              n=mix(n,texture(noise,g.zxy*2.3+past.xzy*1.7).rg,.36);
            #endif
            n=.5+(n-.5)*1.5*smoothstep(1.2,7.,far)/sqrt(1.+T*.3); float x=I*k.x*smoothstep(.05,.95,E*.75+(n.r-.4)*1.35*(.35+.65*rise))*(.3+1.4*n.r)*mix(mix(.16,1.,smoothstep(3.,24.,far)),OWN*(1.+1.6*exp(-back*.8))*smoothstep(2.,5.,far)*mix(1.,.3,smoothstep(.5,-.5,lc.z))*.6,own),o=(1.-exp(-x))*exp(-sum);
            sum+=x; at+=far*o; li+=o*(.55+.33*smoothstep(0.,h*1.8,q.y+e.y*c)+.34*(n.g-.5)); /* low on the road it stands in its own shade */ }
          float o=1.-exp(-sum); if(o<.004) discard; at/=o; for(float q=-1.;q<2.;q+=2.){ vec3 L=vec3(q*W*.72,.7,.1)-lc; float x=clamp(dot(L,r),t0,t1); L-=r*x; red+=exp(-dot(L,L)*3.4); } vec3 c=sky*DIM*li/o+vec3(1.,.05,.02)*run.y*red*mix(.2,.07,own); // the water glows round each tail lamp
          #ifdef NIGHT
            c+=lampsAt(cameraPosition+(wp-cameraPosition)*at/len)*.42; // once, in the middle of the water
          #elif defined(NEAR_LAMPS)
            c+=lit;
          #endif
          o*=THICK; gl_FragColor=vec4(mix(c,haze.rgb,1.-exp(-haze.w*at)),1.); ${OUT} gl_FragColor=vec4(gl_FragColor.rgb*o,o); }` });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 13;
  }
  /** One car now. on: how much of the rear tyres runs on wet road 0..1; tail: from the car's middle to its tail; glow: its tail lamps. */
  car(i: number, dt: number, at: THREE.Vector3, f: THREE.Vector3, up: THREE.Vector3, speed: number, on: number, w: number, tail: number, glow: number, eye: THREE.Vector3) {
    const c = this.cars[i], want = Math.min(Math.max((speed - 5) / 30, 0), 1.9) ** 1.15 * on, ease = 1 - Math.exp(-dt * 4);
    // How the way of the car turned over the last metres is how the road behind it bends, sideways and up a bank
    if (dt > 0) { const go = speed > 6 ? 1 / Math.max(speed * dt, 0.05) : 0, lim = (x: number) => Math.min(0.03, Math.max(-0.03, x * go)); T.subVectors(f, c.f); const lift = T.dot(up); c.bend += (lim(T.dot(L.crossVectors(up, f))) - c.bend) * ease * 0.7; c.lift += (lim(lift) * 0.8 - c.lift) * ease * 0.5; c.k += (want - c.k) * (c.k ? ease : 1); }
    c.run = (c.run + speed * dt * 0.62) % 1000; c.at.copy(at).addScaledVector(f, -tail); c.f.copy(f); c.up.copy(up); c.w = w; c.glow = glow; c.d = c.at.distanceToSquared(eye); c.back = T.subVectors(c.at, eye).dot(f); // m from the eye forward to the tail: above 0 one looks along the water from behind
  }
  update() {
    const far = [70, 150, 170][this.level], [o, f, e, s] = this.a, power = (c: { k: number; d: number; back: number }) => { const d = Math.sqrt(c.d); return c.k * Math.min(1, (far - d) / 30) * (this.level ? 1 : Math.min(1, Math.max(0, (d - 9) / 8, 1 - c.back))); }, list = this.cars.filter((c) => power(c) > 0.02).sort((a, b) => b.d - a.d);
    list.forEach((c, i) => { o.setXYZW(i, c.at.x, c.at.y, c.at.z, power(c)); f.setXYZW(i, c.f.x, c.f.y, c.f.z, c.bend); e.setXYZW(i, c.up.x, c.up.y, c.up.z, c.w); s.setXYZ(i, c.run, c.glow, c.lift); });
    this.g.instanceCount = list.length; this.mesh.visible = list.length > 0; for (const q of this.a) q.needsUpdate = true;
  }
  dispose() { this.g.dispose(); free(this.mesh.material); }
}
