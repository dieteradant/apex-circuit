import * as THREE from 'three';
import { air, BEAMS } from './atmosphere';
import { airLight, DEEP, free } from './effects';

/**
 * Light that the cars themselves throw at night, as a small moving map seen from above: one picture for the whole field
 * instead of a dozen real lamps. Every material reads it, so roads, kerbs, barriers, other cars, smoke and rain all catch
 * the beams. Stored per point: r, g = level light and where it travels (x, z), b = white light on the road, a = red light.
 */
const SPAN = 170, AHEAD = 56, SIZE = 512;
const picture = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, depthBuffer: false }), rect = new Float32Array(8);
/**
 * three.js gives each material its own copy of plain uniform values, of three.js objects and of arrays of them, but passes typed
 * arrays and plain objects on as they are. So these two stay live in every material.
 * carRect: x0, z0, 1/size, 1/size (0 = off), road height near the camera, how much stronger the pools show on the ground
 * (wet asphalt is so dark that it needs that; what stands beside it does not). POOL: the share of that a material takes; leaves hardly look up at a pool
 */
export const carLight = { carMap: { value: { 0: picture.texture, length: 1 } }, carRect: { value: rect } };
const DECL = 'uniform sampler2D carMap[1]; uniform vec4 carRect[2];';
const WHITE = 'vec3(1.,.93,.82)', RED = 'vec3(1.,.035,.012)';

// Patched in when this file loads, before the first shader is built: three.js reuses programs, so a later patch would miss some
const C = THREE.ShaderChunk as Record<string, string>;
C.lights_pars_begin += `\n${DECL}\n#ifndef POOL\n  #define POOL 1.\n#endif\n#ifndef TAIL // the same for the red light, where no wet mirrors show the lamps themselves\n  #define TAIL 1.\n#endif\n`;
C.lights_fragment_begin += `
#if defined( RE_IndirectDiffuse )
  if(carRect[0].z>0.){
    vec3 cp=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition; vec2 cu=(cp.xz-carRect[0].xy)*carRect[0].zw;
    if(cu.x>0.&&cu.x<1.&&cu.y>0.&&cu.y<1.){
      vec4 cl=texture2D(carMap[0],cu); vec3 cn=(vec4(geometryNormal,0.)*viewMatrix).xyz; float up=cp.y-carRect[1].x;
      irradiance+=${WHITE}*(cl.b*(POOL)*clamp(cn.y,0.,1.)*smoothstep(4.,1.,up)+max(-dot(cn.xz,cl.rg),0.)*smoothstep(5.,.7,up))+${RED}*cl.a*(TAIL)*mix(.5,smoothstep(.8,.3,up),clamp(cn.y,0.,1.))*smoothstep(2.5,.2,up); // tail lamps light the road from above, but no bonnet
    }
  }
#endif\n`;
const libs = [THREE.UniformsLib.lights, ...Object.values(THREE.ShaderLib).map((s) => s.uniforms).filter((u) => u.lightProbe || u.fogColor)] as Record<string, unknown>[];
for (const u of libs) Object.assign(u, carLight);

/** Lamp light (street lamps, cars and the nearest headlights) at a point in the air, for smoke, spray and rain. */
export const lampUniforms = { lampMap: air.lampMap, lampRect: air.lampRect, airBeam: air.airBeam, beamN: air.beamN, ...carLight };
export const LAMPS_AT = /* glsl */ `uniform sampler2D lampMap[1]; uniform vec4 lampRect[1],airBeam[${BEAMS * 2}],beamN[1]; ${DECL}
vec3 lampsAt(vec3 p){ vec3 c=vec3(0.); if(lampRect[0].z>0.) c=texture2D(lampMap[0],(p.xz-lampRect[0].xy)*lampRect[0].zw).rgb*.7;
  if(carRect[0].z>0.){ vec2 u=(p.xz-carRect[0].xy)*carRect[0].zw; if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ vec4 l=texture2D(carMap[0],u); float h=p.y-carRect[1].x; c+=${WHITE}*length(l.rg)*.55*smoothstep(2.6,.6,h)+${RED}*l.a*.32*smoothstep(1.7,.2,h); } }
  for(int i=0;i<2;i++){ if(float(i)>=beamN[0].x) break; vec4 A=airBeam[i*2],B=airBeam[i*2+1]; vec3 D=p-A.xyz; float z=dot(D,B.xyz); if(z<.3||z>90.) continue; vec3 r=(D-B.xyz*z)/z; c+=${WHITE}*B.w*.05*exp(-dot(r,r)*26.)/(1.+z*.06+z*z*.004); }
  c*=.318; return c/(1.+.7*max(c.r,max(c.g,c.b))); }`; // however many lamps meet: never a white wall

export class CarLight {
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private at: THREE.InstancedBufferAttribute; private to: THREE.InstancedBufferAttribute; private mat: THREE.ShaderMaterial; private g = new THREE.InstancedBufferGeometry(); private rect = new THREE.Vector4();
  constructor(n: number, private wet = false) {
    const q = new THREE.PlaneGeometry(1, 1); this.g.setIndex(q.index); this.g.setAttribute('position', q.attributes.position); this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.to = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.g.setAttribute('at', this.at); this.g.setAttribute('to', this.to); this.g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { rect: { value: this.rect } },
      vertexShader: 'attribute vec4 at,to; uniform vec4 rect; varying vec2 q; varying vec4 k; varying vec2 f; void main(){ q=vec2(position.x*44.,mix(-14.,86.,position.y+.5)); f=to.xy; k=vec4(at.z,at.w,to.z,to.w); vec2 l=vec2(f.y,-f.x),w=at.xy+f*q.y+l*q.x; gl_Position=vec4(((w-rect.xy)*rect.zw)*2.-1.,0.,1.); }',
      // k = half the distance between lamps, half length of the car, beam strength, tail lamp strength
      fragmentShader: `varying vec2 q,f; varying vec4 k; void main(){ vec4 o=vec4(0.); vec2 l=vec2(f.y,-f.x);
        for(int s=-1;s<2;s+=2){ vec2 p=vec2(q.x-float(s)*k.x,q.y-k.y);
          if(k.z!=0.&&p.y>0.){ float d=length(p),a=atan(p.x,p.y)+.02*float(s); float spot=exp(-a*a/.018)+.42*exp(-a*a/.16)+.05*exp(-a*a/.7);
            float road=(spot-.3*exp(-a*a/.16))*smoothstep(.6,5.5,d)*(exp(-d/11.)*.34+.1*exp(-d/42.)); /* the pool of a low beam: a bright heart, soon lost to the sides */ float level=(spot+.04)*.7/(1.+d*d*.004)*smoothstep(.1,1.2,d); vec2 w=normalize(p); o.rg+=(f*w.y+l*w.x)*level*max(k.z,0.); if(k.z<0.) road+=(.55*exp(-a*a/.3)+.34*exp(-a*a/1.4))*smoothstep(.2,3.5,d)*(exp(-d/9.)+.35*exp(-d/30.))*.45; /* below zero, the driver's own: only the pool on the road, with the wide low spread beside the bonnet */ o.b+=road*abs(k.z); }
          p.y=-q.y-k.y; if(k.w>0.&&p.y>0.){ float d=dot(p,p); o.a+=pow(k.w,1.3)*smoothstep(0.,.7,p.y-.25*abs(p.x))*(.55/pow(1.+d*1.5,1.5)+.006*exp(-d*.03)); /* a lamp less than a metre up lights a patch of road behind its own bumper and is lost after two or three metres; what reaches the car behind is a hint */ } }
        float e=smoothstep(14.,11.,-q.y)*smoothstep(86.,66.,q.y)*smoothstep(22.,17.,abs(q.x)); gl_FragColor=o*e; }` });
    const m = new THREE.Mesh(this.g, this.mat); m.frustumCulled = false; this.scene.add(m);
  }
  /** Place one car's lamps. half = lamps from the middle, len = lamps from the car's centre. */
  car(i: number, x: number, z: number, fx: number, fz: number, half: number, len: number, head: number, tail: number) { const l = Math.hypot(fx, fz) || 1; this.at.setXYZW(i, x, z, half, len); this.to.setXYZW(i, fx / l, fz / l, head, tail); this.at.needsUpdate = this.to.needsUpdate = true; }
  /** Redraw the map around this camera. Call before the scene is drawn. */
  draw(r: THREE.WebGLRenderer, cam: THREE.Camera, roadY: number) {
    const e = cam.matrixWorld.elements, h = Math.hypot(e[8], e[10]) || 1, px = SPAN / SIZE, x = Math.round((e[12] - (e[8] / h) * AHEAD) / px) * px, z = Math.round((e[14] - (e[10] / h) * AHEAD) / px) * px; // whole texels, so the picture does not crawl
    this.rect.set(x - SPAN / 2, z - SPAN / 2, 1 / SPAN, 1 / SPAN); const old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = true; r.getClearColor(OLD); const a = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(picture); r.render(this.scene, this.cam); r.setClearColor(OLD, a); r.setRenderTarget(old); r.autoClear = auto;
    rect.set([this.rect.x, this.rect.y, this.rect.z, this.rect.w, roadY, this.wet ? 5 : 1]);
  }
  dispose() { rect.fill(0); this.g.dispose(); free(this.mat); }
}
const OLD = new THREE.Color();

/** The beams themselves, seen from the side as they light up mist and rain: a faint cone per lamp, summed exactly along the line of sight. Hardly there from behind and close by, brightest towards the lamps. */
export class BeamAir {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private a: THREE.InstancedBufferAttribute[]; private n = 0;
  constructor(cars: number, mist: number) {
    const b = new THREE.BoxGeometry(1, 1, 1); this.g.setIndex(b.index); this.g.setAttribute('position', b.attributes.position); this.a = ['o', 'f', 'e'].map((k) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(cars * 4), 4).setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, q); return q; }); this.g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide /* also there when the eye is inside, as it is in front of a car close behind */, blending: THREE.CustomBlending, blendEquationAlpha: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { mist: { value: mist }, haze: airLight.haze, deep: airLight.deep, deepAt: airLight.deepAt },
      // o: middle between the lamps, half their distance. f: way of the beam, strength. e: up
      vertexShader: `attribute vec4 o,f,e; varying vec3 lc,lp; varying vec4 k; const float FAR=18.;
        void main(){ vec3 l=normalize(cross(e.xyz,f.xyz)),v=cameraPosition-o.xyz; lc=vec3(dot(v,l),dot(v,e.xyz),dot(v,f.xyz)); float d=length(v),s=f.w*smoothstep(3.,9.,d); if(s<=.01){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float z=(position.z+.5)*FAR,w=o.w+.3+z*.3; vec3 q=vec3(position.x*2.*w,position.y<0.?-.62:.25+z*.07,z); lp=q; gl_Position=projectionMatrix*viewMatrix*vec4(o.xyz+l*q.x+e.xyz*q.y+f.xyz*q.z,1.); k=vec4(o.w,s,d,gl_Position.w); }`,
      fragmentShader: `varying vec3 lc,lp; varying vec4 k; uniform float mist; uniform vec4 haze; ${DEEP}
        void main(){ vec3 d=lp-lc; float len=length(d); vec3 r=d/len; float a=max(dot(r.xy,r.xy),.02),t=-dot(lc.xy,r.xy)/a,s=0.; if(t<1.2) discard; t=min(t,solid(gl_FragCoord.xy)*len/k.w); vec3 p=lc+r*t; float z=p.z; // where the line passes the axis of the lamps
          // Everything fades to nothing before the sides of the box and close to the eye, or the box itself would show as an edge
          float in_=smoothstep(1.,.72,abs(p.x)/(k.x+.3+z*.3))*smoothstep(-.62,-.35,p.y)*smoothstep(0.,.18+z*.03,.25+z*.07-p.y)*smoothstep(1.2,4.5,t)*smoothstep(18.,5.,z)*smoothstep(0.,.3,z); if(in_<=0.) discard;
          vec2 w=vec2(.1+z*.2,.09+z*.055); for(int i=-1;i<2;i+=2){ vec2 q=vec2(p.x-float(i)*k.x,p.y+z*.03)/w; s+=exp(-dot(q,q)); }
          s*=in_*(.12+.88*smoothstep(-.2,.9,-r.z))*min(w.x,w.y/max(abs(r.y),.1))/sqrt(a)/(.6+z*.5+z*z*.2)*k.y*mist*exp(-haze.w*k.z); /* drops throw most light onwards: bright towards the lamps, faint along the beam */ if(s<.0004) discard; gl_FragColor=vec4(vec3(1.,.94,.84)*s/(1.+s*2.),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.a=0.; }` });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 17;
  }
  start() { this.n = 0; }
  add(at: THREE.Vector3, half: number, f: THREE.Vector3, up: THREE.Vector3, power: number) { const [o, d, e] = this.a, i = this.n++; o.setXYZW(i, at.x, at.y, at.z, half); d.setXYZW(i, f.x, f.y, f.z, power); e.setXYZW(i, up.x, up.y, up.z, 0); }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const q of this.a) q.needsUpdate = true; }
  dispose() { this.g.dispose(); free(this.mesh.material); }
}
