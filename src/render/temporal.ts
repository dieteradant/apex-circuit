import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { letGo } from './atmosphere';

/** Something that moves on its own: where it is now, where it was in the last frame, and half its size around its middle. */
export interface Mover { now: THREE.Matrix4; old: THREE.Matrix4; half: THREE.Vector3; mid: THREE.Vector3 }
export const MOVERS = 12;
const STEPS = 16, halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

/**
 * Builds each picture from the last ones. Every frame looks through a slightly different spot of each pixel; the result is looked up where the
 * same thing was in the last picture and mixed in. That smooths leaves, fences and thin lines, and it draws a large picture from a smaller one.
 * The camera's movement comes from the depth, that of the cars (alpha 2 in the picture; 3 where something moves on them, like the picture in a mirror; 4 where all of it has just changed, like the figures of a screen) from their own positions.
 */
export class Temporal {
  private eyes = new Map<THREE.Camera, { a: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget; view: THREE.Matrix4; at: THREE.Vector3; fresh: boolean }>();
  private n = 0; readonly jitter = new THREE.Vector2(); private quad: FullScreenQuad; private mat: THREE.ShaderMaterial;
  constructor(private r: THREE.WebGLRenderer) {
    const v2 = () => ({ value: new THREE.Vector2() }), M = () => Array.from({ length: MOVERS }, () => new THREE.Matrix4());
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, defines: { MOVERS },
      uniforms: { t: { value: null }, old: { value: null }, tA: { value: null }, tDepth: { value: null }, size: v2(), full: v2(), jit: v2(), ray: v2(), nf: v2(), back: { value: new THREE.Matrix4() }, box: { value: M() }, trail: { value: M() }, many: { value: 0 }, keep: { value: 0 }, expo: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D t,old,tA; uniform highp sampler2D tDepth; uniform vec2 size,full,jit,ray,nf; uniform mat4 back,box[MOVERS],trail[MOVERS]; uniform int many; uniform float keep,expo;
      float far(float d){ return 2.*nf.x*nf.y/(nf.y+nf.x-(d*2.-1.)*(nf.y-nf.x)); }
      // Compare colours as the eye sees them: bright pixels count less, and brightness is kept apart from hue
      vec3 enc(vec3 c){ c=max(c,0.)*expo; c/=1.+max(c.r,max(c.g,c.b)); return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,dot(c,vec3(-.25,.5,-.25))*2.); }
      vec3 dec(vec3 y){ float g=y.x+y.z*.5,m=y.x-y.z*.5; vec3 c=clamp(vec3(m+y.y*.5,g,m-y.y*.5),0.,.9985); return c/(1.-max(c.r,max(c.g,c.b)))/expo; }
      vec3 past(vec2 u){ vec2 p=u*full,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2; vec2 a=(c-1.)/full,b=(c+w2/w)/full,d=(c+2.)/full;
        vec3 A=texture2D(old,vec2(b.x,a.y)).rgb,B=texture2D(old,vec2(a.x,b.y)).rgb,C=texture2D(old,b).rgb,D=texture2D(old,vec2(d.x,b.y)).rgb,E=texture2D(old,vec2(b.x,d.y)).rgb; vec4 s=vec4(A,1.)*w.x*w0.y+vec4(B,1.)*w0.x*w.y+vec4(C,1.)*w.x*w.y+vec4(D,1.)*w3.x*w.y+vec4(E,1.)*w.x*w3.y;
        return clamp(s.rgb/s.a,min(C,min(min(A,B),min(D,E))),max(C,max(max(A,B),max(D,E)))); /* this filter overshoots at hard edges, and from frame to frame that would grow into a fringe */ }
      void main(){
        vec2 p=vUv*size+jit; ivec2 c=ivec2(floor(p)),top=ivec2(size)-1; float fine=2.4*full.x/size.x; /* a narrower share for each when a large picture is drawn from a small one */ vec3 wide=vec3(0.),s=vec3(0.),q=vec3(0.),lo=vec3(9.),hi=-lo; float ww=0.,sw=0.,best=0.,z=1.; ivec2 near=c;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 k=clamp(c+ivec2(x,y),ivec2(0),top); vec3 e=enc(texelFetch(t,k,0).rgb); vec2 d=vec2(k)+.5-p; float w=exp(-fine*dot(d,d)); s+=e*w; sw+=w; float g=max(1.-.44*dot(d,d),0.); /* wide, which takes the turning noise out of a single frame, but nothing at the rim: where the nine pixels change there must be no step, or rain and glare show the coarse grid */ wide+=e*g; ww+=g; best=max(best,w); q+=e*e*g; lo=min(lo,e); hi=max(hi,e); float f=texelFetch(tDepth,k,0).r; if(f<z){ z=f; near=k; } }
        float hint=max(texelFetch(tA,near,0).a,texelFetch(tA,c,0).a); /* rain has no depth, so the nearest thing says nothing about it: it counts where it is drawn */ bool own=hint>1.1; /* 1.2: rain */ float tag=own?1.:0.; vec3 m=wide/ww,now=hint>3.5?s/sw:m; /* soft while there is no past to lean on */ gl_FragColor=vec4(dec(now),tag*.5); if(keep<=0.||hint>3.5) return; /* a screen that has just been redrawn begins anew */
        vec3 dev=sqrt(max(q/ww-m*m,0.)); vec4 v=vec4(vec3((vUv*2.-1.)*ray,-1.)*far(z),1.),o=back*v; float in_=1.;
        // Boxes of cars that touch overlap: the one whose middle is nearer has it
        if(own) for(int i=0;i<many;i++){ vec3 l=abs((box[i]*v).xyz); float r=max(l.x,max(l.y,l.z)); if(r<in_){ in_=r; o=trail[i]*v; } }
        vec2 u=o.xy/o.w*.5+.5; if(o.w<=0.||u!=clamp(u,0.,1.)) return;
        // The past's alpha holds its age in frames and (after the point) whether it was a car. The outline of a car wavers by part of a pixel from frame to frame, so that mark is averaged as well; only where a car has really left or come does the past not count
        vec2 h0=u*full-.5,hf=fract(h0); ivec2 hi0=ivec2(floor(h0)); float was=0.,age=14.; for(int i=0;i<4;i++){ ivec2 k=ivec2(i&1,i>>1); float a=texelFetch(old,clamp(hi0+k,ivec2(0),ivec2(full)-1),0).a; was+=fract(a)*2.*mix(1.-hf.x,hf.x,float(k.x))*mix(1.-hf.y,hf.y,float(k.y)); age=min(age,floor(a)); }
        float held=1.-smoothstep(.6,.95,abs(was-tag)); if(held<=0.) return;
        // Leaves against the sky differ widely from pixel to pixel: there the past may differ as much
        vec3 h=enc(past(u)),half_=dev*(own?1.35:mix(1.35,2.3,smoothstep(.04,.16,dev.x)))+.002,d; d=(h-m)/half_; float far_=max(abs(d.x),max(abs(d.y),abs(d.z))); if(far_>1.) h=m+(h-m)/far_; h=clamp(h,lo,hi); /* between bright cloud and blue sky the spread alone would let a dark leaf pass that is long gone */
        age=min(age,mix(14.,1.,smoothstep(2.5,6.,far_))); now=mix(now,s/sw,held*min(age/6.,1.));
        float k=max((1.-keep)*max(best,.3)*(own?1.:mix(1.,.5,smoothstep(.05,.2,dev.x))),1./(age+2.)); if(hint>2.5) k=max(k,.4); gl_FragColor=vec4(dec(mix(h,now,mix(1.,k,held))),min(age+1.,14.)+.5*mix(tag,min(was,.99),.85*held)*.99); }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  /** Shift the camera by part of a pixel for this frame. Returns a function that puts it back. */
  shake(cam: THREE.PerspectiveCamera, w: number, h: number, scale: number) {
    const k = (this.n = (this.n + 1) % Math.max(STEPS, Math.ceil(8 / (scale * scale)))), e = cam.projectionMatrix.elements, x = halton(k + 1, 2) - 0.5, y = halton(k + 1, 3) - 0.5, a = e[8], b = e[9]; this.jitter.set(x, y); e[8] -= (2 * x) / w; e[9] -= (2 * y) / h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    return () => { e[8] = a; e[9] = b; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); };
  }
  /** Mix the finished picture `t` (drawn w × h, with depth) into the last large one and return the new one. */
  resolve(cam: THREE.PerspectiveCamera, t: THREE.Texture, hints: THREE.Texture, depth: THREE.Texture, w: number, h: number, W: number, H: number, movers: Mover[], expo: number): THREE.WebGLRenderTarget {
    let e = this.eyes.get(cam); const u = this.mat.uniforms, vp = VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), at = AT.setFromMatrixPosition(cam.matrixWorld);
    if (!e || e.a.width !== W || e.a.height !== H) { e?.a.dispose(); e?.b.dispose(); const rt = () => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false }); e = { a: rt(), b: rt(), view: vp.clone(), at: at.clone(), fresh: true }; this.eyes.set(cam, e); }
    if (at.distanceToSquared(e.at) > 25) e.fresh = true;
    u.t.value = t; u.tA.value = hints; u.old.value = e.a.texture; u.tDepth.value = depth; u.size.value.set(w, h); u.full.value.set(W, H); u.jit.value.copy(this.jitter); u.ray.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5]); u.nf.value.set(cam.near, cam.far); u.keep.value = e.fresh ? 0 : 0.92; u.expo.value = expo;
    u.back.value.multiplyMatrices(e.view, cam.matrixWorld); const n = (u.many.value = Math.min(movers.length, MOVERS));
    for (let i = 0; i < n; i++) { const m = movers[i], inv = INV.copy(m.now).invert().multiply(cam.matrixWorld); u.trail.value[i].multiplyMatrices(e.view, m.old).multiply(inv); u.box.value[i].makeScale(1 / m.half.x, 1 / m.half.y, 1 / m.half.z).multiply(SH.makeTranslation(-m.mid.x, -m.mid.y, -m.mid.z)).multiply(inv); }
    this.r.setRenderTarget(e.b); this.quad.render(this.r); const out = e.b; e.b = e.a; e.a = out; e.view.copy(vp); e.at.copy(at); e.fresh = false; return out;
  }
  dispose() { this.eyes.forEach((e) => { e.a.dispose(); e.b.dispose(); }); this.eyes.clear(); letGo(this.r, this.mat); this.quad.dispose(); }
}
const VP = new THREE.Matrix4(), INV = new THREE.Matrix4(), SH = new THREE.Matrix4(), AT = new THREE.Vector3();
