import * as THREE from 'three';
import type { TimeOfDay, Weather } from '../data/types';
import type { Scenery, Track } from '../track/track';
import { air } from './atmosphere';
import { airLight, FLEETING, footing, KEEP_ALPHA, OUT, quads, readLight, sunMap } from './effects';

/** Leaves in the air at one time around the camera, by landscape. */
const LEAVES: Record<Scenery, number> = { park: 110, forest: 100, endurance: 100, technical: 80, alpine: 60, coast: 30, speedway: 24, city: 26 };
/** All of it moves by the race clock alone, so nothing has to be told where it is from frame to frame. */
const CLOCK = 'uniform vec4 airMix[1];', IN_SUN = `uniform mediump sampler2DShadow sunShade; uniform mat4 sunTo[2]; uniform vec2 sunEnd;
  float inSun(vec3 p,float d){ if(d>=sunEnd.y) return 1.; vec3 u=((d<sunEnd.x?sunTo[0]:sunTo[1])*vec4(p,1.)).xyz; return u.x<0.||u.x>1.||u.y<0.||u.y>1.?1.:textureLod(sunShade,vec3(u.xy,u.z-.0006),0.); }`;

/** Life in the air on a dry day: leaves that tumble across the road, motes and midges in low sun, a few birds, a distant airliner and its trail. Four draw calls, no work per frame. */
export class AirLife {
  readonly group = new THREE.Group(); private made: { dispose(): void }[] = [];
  constructor(track: Track, time: TimeOfDay, weather: Weather, level: number) {
    if (weather === 'wet') return; const scenery = track.def.scenery, night = time === 'night', low = time === 'dawn' || time === 'sunset';
    if (level) this.leaves(Math.round(LEAVES[scenery] * (level > 1 ? 1 : 0.6)), scenery); if (level && low) this.motes(level > 1 ? 700 : 400);
    if (!night) { this.birds(scenery === 'coast' ? 26 : 18, scenery === 'coast'); this.trail(track.def.id.length * 0.7); }
  }
  private put(g: THREE.BufferGeometry, n: number, seed: number, order: number, m: THREE.ShaderMaterialParameters, before?: (scene: THREE.Scene, eye: THREE.Vector3) => void) {
    if (n) { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) { const x = Math.sin((i + 1) * 12.9898 + seed) * 43758.5453; a[i] = x - Math.floor(x); } g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); (g as THREE.InstancedBufferGeometry).instanceCount = n; }
    const mat = new THREE.ShaderMaterial({ ...m, uniforms: { airMix: air.airMix, ...airLight, ...sunMap, ...(m.uniforms ?? {}) } }), q = new THREE.Mesh(g, mat); q.frustumCulled = false; q.renderOrder = order; q.onBeforeRender = (r, s, c) => { readLight(r as THREE.WebGLRenderer, s as THREE.Scene); before?.(s as THREE.Scene, EYE.setFromMatrixPosition(c.matrixWorld)); }; this.group.add(q); this.made.push(g, mat);
  }
  private leaves(n: number, scenery: Scenery) {
    // A bent leaf: two halves folded along the middle rib
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0.42, 0.22, -0.1, 0, 0, 1, -0.42, 0.22, -0.1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const foot = { value: new THREE.Vector3() }, up = { value: new THREE.Vector3(0, 1, 0) }, dry = scenery === 'park' || scenery === 'forest' ? 0.55 : 0.75;
    this.put(g, n, 3, 0, { side: THREE.DoubleSide, uniforms: { foot, up, dry: { value: dry } },
      vertexShader: `attribute vec4 a; uniform vec3 foot,up,sky,sun,sunDir; uniform vec4 haze; uniform float dry; varying vec3 c; ${CLOCK} ${IN_SUN}
        void main(){ float t=airMix[0].z,low=step(.62,a.w),spin=t*(2.+a.x*5.)*(1.-.4*low)+a.z*40.; vec3 b=vec3(46.,7.,46.);
          vec3 w=a.xyz*b+vec3(1.7+low*1.3,0.,.9+low*.8)*t+vec3(sin(t*.9+a.x*9.),0.,cos(t*.7+a.y*9.))*(.5+low*.4); vec2 d=mod(w.xz-cameraPosition.xz+23.,46.)-23.; vec3 p=vec3(cameraPosition.x+d.x,0.,cameraPosition.z+d.y);
          float road=foot.y-(up.x*(p.x-foot.x)+up.z*(p.z-foot.z))/max(up.y,.3),h=mod(a.y*b.y-t*(.55+.4*a.z),b.y); p.y=road+mix(h,.03+.3*pow(abs(sin(t*(1.+a.x)+a.y*20.)),6.),low);
          float r=length(d),size=(.024+.022*a.y)*smoothstep(23.,17.,r)*smoothstep(1.5,2.6,r); float s1=sin(spin),c1=cos(spin),s2=sin(spin*.63+a.x*6.),c2=cos(spin*.63+a.x*6.); mat3 R=mat3(c1,s1*s2,-s1*c2,0.,c2,s2,s1,-c1*s2,c1*c2); vec3 q=R*position,nn=normalize(R*vec3(position.x*-.5,1.,0.));
          vec4 v=viewMatrix*vec4(p+q*size,1.); vec3 col=mix(vec3(.1,.16,.03),mix(vec3(.34,.17,.04),vec3(.42,.3,.07),fract(a.z*7.)),step(1.-dry,a.x)); float f=dot(nn,sunDir); c=col*(sky*(.75+.25*abs(nn.y))+sun*abs(f)*inSun(p,-v.z)*1.1); c=mix(c,haze.rgb,1.-exp(-haze.w*r)); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec3 c; void main(){ gl_FragColor=vec4(c,2.); ${OUT} }` }, (_s, eye) => { let best = footing[0], d = 1e9; for (const q of footing) { const e = q.p.distanceToSquared(eye); if (e < d) { d = e; best = q; } } if (best) { foot.value.copy(best.p); up.value.copy(best.up); } });
  }
  private motes(n: number) {
    const vel = { value: new THREE.Vector3() }, was = new THREE.Vector3(); let clock = 0;
    this.put(quads(new THREE.InstancedBufferGeometry()), n, 9, 17, { transparent: true, depthWrite: false, ...FLEETING, blendDst: THREE.OneFactor, uniforms: { vel },
      vertexShader: `attribute vec4 a; uniform vec3 vel,sun,sunDir; uniform vec2 view; varying vec2 q; varying vec3 c; ${CLOCK} ${IN_SUN}
        void main(){ float t=airMix[0].z,fly=step(.9,a.w); vec3 b=vec3(16.,5.,16.),w=a.xyz*b+vec3(.5,-.05,.3)*t+(vec3(sin(t*2.3+a.x*60.),cos(t*3.1+a.y*50.),sin(t*2.7+a.z*70.))*(.1+.35*fly)); vec3 o=mod(w-cameraPosition+b*.5,b)-b*.5,p=cameraPosition+o; float r=length(o.xz);
          vec4 h=viewMatrix*vec4(p,1.),e=viewMatrix*vec4(p+vel*.008,1.); q=position.xy*2.; float px=1.2*max(-h.z,.2)/(projectionMatrix[1][1]*view.y*.5),W=max(.0014+.002*fly,px); vec2 dir=e.xy/min(e.z,-.1)-h.xy/min(h.z,-.1); float l=length(dir); vec2 nn=l>1e-5?normalize(vec2(-dir.y,dir.x)):vec2(1.,0.),al=vec2(nn.y,-nn.x); vec4 v=mix(h,e,position.y+.5); v.xy+=(nn*position.x+al*position.y)*W*2.;
          float phase=pow(max(dot(normalize(o),sunDir),0.),6.)*2.6+.05; c=sun*phase*(.0016/W)*(1.+fly)*smoothstep(8.,5.,r)*smoothstep(.5,1.2,-h.z)*min(1.,W/max(length(vel)*.008,1e-4))*2.; if(max(c.r,c.g)>.01) c*=inSun(p,-h.z); gl_Position=max(c.r,c.g)>.01?projectionMatrix*v:vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec2 q; varying vec3 c; void main(){ float e=max(1.-dot(q,q),0.); if(e<.05) discard; gl_FragColor=vec4(c*e,2.); ${OUT} }` },
      (_s, eye) => { const t = air.airMix.value[0].z, dt = t - clock; if (dt > 0) { vel.value.copy(eye).sub(was).divideScalar(dt).clampLength(0, 90); was.copy(eye); clock = t; } });
  }
  private birds(n: number, gulls: boolean) {
    // Body and two wings of two joints; x tells the shader how far out along the wing a corner is
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.42, 0.05, 0, 0, 0, 0, -0.42, -0.05, 0, 0, 0.45, 0, 0.12, 0.42, 0, -0.1, 1, 0, -0.12, -0.45, 0, 0.12, -0.42, 0, -0.1, -1, 0, -0.12], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 4, 2, 4, 5, 2, 4, 6, 5, 0, 2, 7, 7, 2, 8, 7, 8, 9]);
    this.put(g, n, 5, 0, { side: THREE.DoubleSide, uniforms: { gull: { value: gulls ? 1 : 0 } },
      vertexShader: `attribute vec4 a; uniform vec3 sky; uniform vec4 haze; uniform float gull; varying vec3 c; ${CLOCK}
        void main(){ float t=airMix[0].z,id=floor(a.w*3.),k=t*(.1+.03*id)*(mod(id,2.)*2.-1.)+id*2.1; float R=(30.+14.*id); vec2 mid=vec2(id*120.+40.,id*165.+90.)+vec2(2.2,1.4)*t; mid=mod(mid-cameraPosition.xz+170.,340.)-170.; vec3 o=(a.xyz-.5)*vec3(26.,9.,26.)*(.7+.6*gull)+vec3(sin(t*.31+a.x*20.),sin(t*.4+a.y*20.),cos(t*.27+a.z*20.))*2.5;
          float s=mod(id,2.)*2.-1.; vec2 f=vec2(-sin(k),cos(k))*s; vec3 p=vec3(cameraPosition.x+mid.x+cos(k)*R+o.x,cameraPosition.y+19.+11.*id+o.y,cameraPosition.z+mid.y+sin(k)*R+o.z); float glide=smoothstep(.1,.6,sin(t*.5+a.x*6.+id)+gull*.55),beat=sin(t*(gull>.5?9.:17.)*(.9+.2*a.y)+a.z*30.)*(1.-.92*glide),out_=abs(position.x);
          vec3 q=position*(.7+.3*gull); q.y=out_*(beat*.55+.12)*(.7+.3*gull)-smoothstep(.45,1.,out_)*beat*.1; float bank=-.35*s; vec3 side=normalize(vec3(f.y,bank,-f.x)),up=vec3(0.,1.,0.); p+=side*q.x+up*q.y+vec3(f.x,0.,f.y)*q.z;
          float d=length(p-cameraPosition); c=mix(mix(vec3(.02),sky*.5,gull*.8),haze.rgb,1.-exp(-haze.w*d*1.2)); gl_Position=length(mid)<165.?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec3 c; void main(){ gl_FragColor=vec4(c,2.); ${OUT} }` });
  }
  private trail(seed: number) {
    // A ribbon far out in the sky: sharp behind the plane, wide and torn at its old end, and hidden where the sky picture has a cloud
    const g = new THREE.PlaneGeometry(1, 1, 48, 1), sky = { value: null as THREE.CubeTexture | null };
    this.put(g, 0, 0, 11, { transparent: true, depthWrite: false, ...KEEP_ALPHA, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map: sky, seed: { value: seed } },
      vertexShader: `uniform float seed; varying vec2 u; varying vec3 dir; varying float head; ${CLOCK}
        void main(){ u=uv; float t=mod(airMix[0].z+seed*40.,420.); vec3 f=normalize(vec3(cos(seed),0.,sin(seed))),l=vec3(-f.z,0.,f.x),at=l*(8.+2.*sin(seed*3.))+vec3(0.,6.2,0.); head=(t-150.)*.11; float age=1.-uv.x,x=head-age*age*17.; vec3 p=at+f*x+l*((uv.y-.5)*(.05+.5*age)+sin(age*5.+seed)*.25*age); dir=p; vec4 v=projectionMatrix*viewMatrix*vec4(cameraPosition+normalize(p)*3900.,1.); gl_Position=v; }`,
      fragmentShader: `uniform samplerCube map; uniform vec3 sky,sun; varying vec2 u; varying vec3 dir; varying float head; float h(float x){ return fract(sin(x*91.7)*4373.5); } float n(float x){ float i=floor(x),f=fract(x); return mix(h(i),h(i+1.),f*f*(3.-2.*f)); }
        void main(){ float age=1.-u.x,y=u.y*2.-1.; y+=(n(age*70.)-.5)*.7*age+(n(age*190.+7.)-.5)*.5*age; vec3 b=texture(map,normalize(dir)*vec3(-1.,1.,1.)).rgb; float blue=smoothstep(.15,.4,(b.b-b.r)/max(b.b,1e-4)); float gap=smoothstep(.0,.02,age),a=gap*smoothstep(1.,.2,abs(y))*mix(.75,.16,sqrt(age))*smoothstep(1.,.75,age)*blue*smoothstep(.02,.12,normalize(dir).y)*(.7+.5*n(age*33.));
          float plane=smoothstep(.0035,.0,age)*smoothstep(.55,.1,abs(u.y*2.-1.)); vec3 c=b+sky*.25+sun*.16; gl_FragColor=vec4(c,clamp(max(a,plane*.8),0.,1.)); ${OUT} }` },
      (s) => { if (!sky.value) s.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (o.renderOrder === 10 && (m?.uniforms?.map?.value as THREE.CubeTexture | undefined)?.isCubeTexture) sky.value = m!.uniforms.map.value; }); });
  }
  dispose() { this.group.removeFromParent(); this.made.forEach((m) => m.dispose()); }
}
const EYE = new THREE.Vector3();
