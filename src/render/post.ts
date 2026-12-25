import * as THREE from 'three';
import { air, FILM, letGo } from './atmosphere';
import type { RaceSun } from './lightShadow';
import { LAMP_CAP, type Streaks } from './lightStreaks';
import type { Quality } from './quality';
import { Temporal, type Mover } from './temporal';

/**
 * The camera: scene in high dynamic range, contact shade from depth, wet-road reflections, motion blur, glare, light shafts and film curve.
 * The scene picture's alpha carries hints from materials: below 1 = mirror (1 - alpha; in the wet up to .5 = how wet a film is, up to .96 = how much water stands on it), about 2 = moves with its own
 * speed (cars), so motion blur leaves it alone. Use `alphaHint` to set it.
 */
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
// tZ holds distance along the view for every second pixel; ray.xy turns a screen position into a view direction
const VIEW = /* glsl */ `uniform sampler2D tZ; uniform vec2 ray,px;
vec3 at(vec2 u){ return vec3((u*2.-1.)*ray,-1.)*texture2D(tZ,u).r; }
uniform float turn; float ign(vec2 p){ return fract(52.9829189*fract(dot(p+5.588238*turn,vec2(.06711056,.00583715)))); }
vec3 facing(vec2 u,vec3 p){ vec3 l=p-at(u-vec2(px.x,0.)),r=at(u+vec2(px.x,0.))-p,b=p-at(u-vec2(0.,px.y)),t=at(u+vec2(0.,px.y))-p; return normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t)); }`;
/** Colour without alpha takes half the memory, and moving it to and fro is a good part of the cost. */
const SLIM = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat };
const DEPTH = 'uniform sampler2D tDepth; uniform vec2 nf; float far(float d){ return 2.*nf.x*nf.y/(nf.y+nf.x-(d*2.-1.)*(nf.y-nf.x)); }';
/** The scene as the passes may use it: whatever a shader without the guard of installAtmosphere (see there, also why it is a clamp and no test) has left behind stays one dark point. */
const SANE = 'vec3 sane(vec3 c){ return min(vec3(1e3),max(vec3(0.),c)); }';
/** The scene picture with contact shade and wet mirrors put in. Shared by the blur pass (high) and the last pass (medium). */
const PICTURE = /* glsl */ `uniform sampler2D t,tAo,tMir; uniform vec2 px,hs; uniform vec3 air; uniform float expo,film; ${DEPTH} ${SANE}
vec3 shade(vec3 o,float q){ return o*mix(q,1.,.12+.38*smoothstep(.35,1.6,dot(o,vec3(.3,.6,.1))*expo)); }
vec3 picture(vec2 u){ vec4 c=texture2D(t,u); vec3 o=c.rgb;
  #ifdef MIRROR
    if(c.a<.99){ // the mirror picture is spread, so it reaches a little beyond what shines: no point takes more than its own share
      #ifdef WATER
        float wet=min((1.-c.a)*2.*film,1.),far1=7.*(1.-clamp((.5-c.a)/.46,0.,1.));
      #else
        float far1=7.;
      #endif
      vec4 s=texture2D(tMir,u)*.3; for(int i=1;i<3;i++){ float y=float(i)*px.y*far1; s+=(texture2D(tMir,u+vec2(0.,y))+texture2D(tMir,u-vec2(0.,y)))*(.25-.07*float(i)); }
      #ifdef WATER // how wet each stone is, is known for every pixel: the mirror picture is only half as fine
        s*=wet; o=o*(1.-s.a*.7)+s.rgb;
      #else
        s*=min(1.,((1.-c.a)*1.7+SHEEN)/max(s.a,1e-3)); o=o*(1.-s.a*.85)+s.rgb;
      #endif
    }
  #endif
  #ifdef AO
    float z=far(texture2D(tDepth,u).r),w=0.; vec2 s=vec2(0.),h=u*hs-.5,b=floor(h),f=h-b; for(int i=0;i<4;i++){ vec2 k=vec2(i&1,i>>1); vec3 q=texelFetch(tAo,ivec2(clamp(b+k,vec2(0.),hs-1.)),0).rgb; vec2 m=mix(1.-f,f,k); float g=m.x*m.y/(.02+abs(q.g-z)/z)+1e-5; s+=q.rb*g; w+=g; } s/=w; o=shade(o,s.x)+air*s.y;
  #endif
  return o; }`;

type U = Record<string, THREE.IUniform>; type RT = THREE.WebGLRenderTarget;
export class Post {
  private scene!: RT; private z!: RT; private half!: RT; private half2!: RT; private mir: RT | null = null; private mir2: RT | null = null; private full: RT | null = null; private wide: RT | null = null; private near: RT | null = null; private wide2: RT | null = null; private chain: RT[] = [];
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private cam = new THREE.Camera(); private w = 0; private h = 0; private mats: THREE.ShaderMaterial[] = [];
  private flat; private ao; private aoBlur; private ssr; private soft; private meter; private join; private tile; private mix; private lens; private temporal: Temporal; /** Things that move by themselves */ movers: Mover[] = []; /** Lamps on the wet road one by one; Post draws them and lets go of them. */ streaks: Streaks | null = null; private W = 0; private H = 0; private down; private up; private shaft; private out; private prev = new WeakMap<THREE.Camera, THREE.Matrix4>();
  /** Brightness the picture should have on average. */ key = 0.16; private eyes = new Map<THREE.Camera, [RT, RT]>();
  /** Share of glare, exposure and grading; set per scene */ glare = 0.05; exposure = 1; saturation = 1; contrast = 0; readonly tint = new THREE.Vector3(1, 1, 1);
  /** Where the sun is, and the colour of its shafts (black = none). */ readonly sun = new THREE.Vector3(0, 1, 0); readonly rays = new THREE.Color(0, 0, 0); /** Sunlight as the air scatters it. */ readonly air = new THREE.Color(0, 0, 0); /** How readily a thin film of water mirrors: at night, when the eye has opened up, lamps show in the thinnest one. */ readonly film = { value: 1 }; private turn = { value: 0 }; /** 1 while the camera moves fast */ private run = { value: 0 };
  constructor(private r: THREE.WebGLRenderer, private q: Quality, private wet = false, /** Share of the light a dry road mirrors at a flat angle, 0 = none */ private sheen = 0, private light?: RaceSun, private haze = new THREE.Vector4(), night = false, /** the road shimmers */ private hot = false) {
    const sun = light;
    this.temporal = new Temporal(r); this.quad.frustumCulled = false; const v2 = () => ({ value: new THREE.Vector2() }), T = () => ({ value: null as THREE.Texture | null }), view = (): U => ({ tZ: T(), ray: v2(), px: v2(), turn: this.turn });
    const M = (uniforms: U, fragmentShader: string, defines: Record<string, unknown> = {}) => { const m = new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, defines, depthTest: false, depthWrite: false, toneMapped: false }); this.mats.push(m); return m; };
    const lit = sun?.castShadow, has = { ...(q.ao ? { AO: 1 } : {}), ...((wet || sheen) && q.mirror ? { MIRROR: 1 } : {}), SHEEN: sheen.toFixed(2), ...(wet ? { WATER: 1 } : {}) }, pic = (): U => ({ t: T(), tAo: T(), tMir: T(), tDepth: T(), nf: v2(), px: v2(), hs: v2(), expo: { value: 1 }, film: this.film, air: { value: this.air } });
    this.flat = M({ tDepth: T(), nf: v2() }, `${DEPTH} void main(){ gl_FragColor=vec4(far(texelFetch(tDepth,ivec2(gl_FragCoord.xy)*2,0).r)); }`);
    // Contact shade: how much of the space above a point is filled by things within about two metres. On the way there the same ray counts how much sunlit air it crosses, which makes shafts between trees
    this.ao = M({ ...view(), scale: { value: 1 }, asp: { value: 1 }, cw: { value: new THREE.Matrix4() }, SM: { value: light?.shadow.maps ?? [] }, cut: { value: light?.shadow.cuts ?? [] }, tSun: T(), toSun: { value: this.sun }, haze: { value: haze }, lamps: air.lampMap, field: air.lampRect }, `uniform float scale,asp; ${VIEW}
      uniform mat4 cw;
      #ifdef LAMPS
      uniform sampler2D lamps[1]; uniform vec4 field[1],haze;
      // At night the light under the lamps hangs in the air
      float lampAir(vec2 u,float z,float j){ vec3 d=mat3(cw)*vec3((u*2.-1.)*ray,-1.),p=cw[3].xyz; float l=length(d),end=min(z,170.),s=0.;
        for(int i=0;i<LAMPS;i++){ float x=(float(i)+j)/float(LAMPS); vec3 q=p+d*end*x*x; vec4 m=texture2D(lamps[0],(q.xz-field[0].xy)*field[0].zw); s+=dot(m.rgb,vec3(.33))*smoothstep(m.a+.6,m.a*.25,q.y)*x; }
        return s*2.*end*l/float(LAMPS)*haze.w; }
      #endif
      #ifdef AIR
      uniform mat4 SM[3]; uniform vec4 cut[3],haze; uniform vec3 toSun; uniform highp sampler2DShadow tSun;
      float hg(float m,float g){ return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5); }
      float sunAir(vec2 u,float z,float j){ vec3 d=mat3(cw)*vec3((u*2.-1.)*ray,-1.),p=cw[3].xyz; float l=length(d),end=min(z,cut[2].y*.98),s=0.,m=dot(d,toSun)/l;
        for(int i=0;i<AIR;i++){ float x=(float(i)+j)/float(AIR),t=end*x*sqrt(x); vec3 q=p+d*t; vec3 c=(SM[t<cut[0].y?0:t<cut[1].y?1:2]*vec4(q,1.)).xyz; s+=(c.z<1.?texture(tSun,c):1.)*sqrt(x)*exp(-max(q.y-haze.x,0.)*haze.y); }
        return s*1.5*end*l/float(AIR)*haze.z*(hg(m,.76)*.55+hg(m,.3)*.45)*(z>2000.?.6:1.); }
      #endif
      void main(){ vec3 p=at(vUv); float z=-p.z,g=ign(gl_FragCoord.xy),L=0.;
        #ifdef AIR
          L=sunAir(vUv,z,fract(g+.37));
        #endif
        #ifdef LAMPS
          L=lampAir(vUv,z,fract(g+.37));
        #endif
        if(z>120.){ gl_FragColor=vec4(1.,z,L,1.); return; } vec3 n=facing(vUv,p); float R=1.9+z*.02,rad=clamp(R*scale/z,px.x*3.,.25),a=g*6.2832,s=0.,h=fract(g*7.13);
        for(int i=0;i<N;i++){ float k=(float(i)+h)/float(N),t=a+float(i)*2.39996; k=k*k*.94+.06; vec2 u=vUv+vec2(cos(t),sin(t)*asp)*k*rad; vec3 v=at(u)-p; float d2=dot(v,v); s+=max(dot(v,n)-.015-z*.003,0.)/(d2+.03)*smoothstep(R*R*1.5,R*R*.1,d2)*sqrt(d2+.03); }
        float o=clamp(1.-s*1.75/float(N),0.,1.); gl_FragColor=vec4(mix(o,1.,smoothstep(70.,120.,z)),z,L,1.); }`, { N: Math.max(q.ao, 1), ...(lit ? { AIR: q.level > 1 ? 14 : 8 } : haze.w ? { LAMPS: q.level > 1 ? 14 : 8 } : {}) });
    this.aoBlur = M({ t: T(), px: v2() }, `uniform vec2 px; uniform sampler2D t;
      void main(){ float z=texture2D(t,vUv).g,w=0.; vec2 s=vec2(0.); for(int y=-2;y<2;y++) for(int x=-2;x<2;x++){ vec3 c=texture2D(t,vUv+(vec2(x,y)+.5)*px).rgb; float k=max(1.-abs(c.g-z)/(z*.03+.05),.001); s+=c.rb*k; w+=k; } s/=w; gl_FragColor=vec4(s.x,z,s.y,1.); }`);
    // Wet mirrors: one ray per pixel and frame, thrown a little off course by the roughness of the water film (hardly in puddles). Seen at a flat angle that alone draws the long upright streaks of a wet road. Rays that leave between the trees bring back the sky.
    // What the film shows comes from a quarter-size copy of the picture, so a small bright lamp gives a smooth streak instead of a comb. Dry asphalt (alpha 0.985) has only a weak, wide and nearly colourless sheen along the surface
    this.ssr = M({ ...view(), t: T(), tSoft: T(), P: { value: new THREE.Matrix4() }, up: { value: new THREE.Vector3() }, cw: { value: new THREE.Matrix4() }, time: { value: 0 }, run: this.run }, `uniform sampler2D t,tSoft; uniform mat4 P,cw; uniform vec3 up; uniform float time,run; ${VIEW} ${SANE}
      void main(){ float m=1.-texture2D(t,vUv).a; gl_FragColor=vec4(0.); vec3 p=at(vUv); if(m<.012||-p.z>420.) return; vec3 n=facing(vUv,p),v=normalize(p); float j=ign(gl_FragCoord.xy),a=fract(j*7.31+.2)*6.2832,F=.02+.98*pow(1.-clamp(-dot(n,v),0.,1.),5.);
        #ifdef DRY
          if(m>.018||dot(n,up)<.97) return; float pud=0.,e=.42,k=DRY*smoothstep(.13,.02,-dot(n,v)); if(k<.004) return; // rough stone sends light onward as a mirror only along the surface: from a chase camera, beyond some fifteen metres
        #else
          float pud=clamp((m-.5)/.46,0.,1.),e=mix(.06,.004,sqrt(pud)),k=mix(.025+.95*pow(1.-clamp(.045-dot(n,v),0.,1.),5.),min(.98,.02+F),pud); // stones lean every way under the film, so it mirrors less at a flat angle than level water
        #endif
        #ifndef DRY // rain and wind keep the water moving, so what stands in it has a wavering, broken edge. Its waves lie flat to the eye from afar. At speed those near by pass faster than pictures follow each other: there they only soften, or the image of the car ahead would change its shape every frame
          float calm=run*smoothstep(32.,10.,-p.z); vec2 w=(cw*vec4(p,1.)).xz; w+=.3*sin(w.yx*2.3+time*.7); vec2 q0=sin(w*vec2(6.1,5.3)+vec2(time*2.1,-time*1.7))+.6*sin(w.yx*vec2(15.,13.)-time*3.); n=normalize(n+vec3(q0.x,0.,q0.y)*mat3(cw)*mix(.034,.017,pud)*smoothstep(45.,8.,-p.z)*(1.-calm)); e=sqrt(e*e+calm*mix(9e-4,3e-4,pud));
        #endif
        e*=sqrt(-log(1.-.97*fract(j*3.77+.61))); vec3 r=reflect(v,normalize(n+e*vec3(cos(a),0.,sin(a)))); if(r.z>.2) return; r=dot(r,n)<.012?normalize(r+n*(.012-dot(r,n))):r;
        float L=.25+(-p.z)*.012,s=L*(.3+j),pl=0.,far=0.; vec2 hu=vec2(-1.),last=hu;
        for(int i=0;i<N;i++){ vec3 q=p+r*s; vec4 c=P*vec4(q,1.); vec2 u=c.xy/c.w*.5+.5; if(c.w<=0.||u.x<0.||u.x>1.||u.y<0.||u.y>1.) break; last=u; float d=-q.z-texture2D(tZ,u).r; if(d>0.&&d<L*2.2+.25){ float a=pl,b=s; for(int k=0;k<4;k++){ float e=(a+b)*.5; q=p+r*e; c=P*vec4(q,1.); u=c.xy/c.w*.5+.5; if(-q.z>texture2D(tZ,u).r) b=e; else a=e; } hu=u; far=float(i)/float(N); break; } if(d>0.&&-p.z<40.&&texture2D(t,u).a>1.5){ gl_FragColor=vec4(0.,0.,0.,k*.9); return; } /* behind the skin of a car: the water shows its dark underside, not the sky beyond it */ pl=s; L*=GROW; s+=L; }
        if(hu.x<0.){ if(s<60.||last.x<0.||texture2D(tZ,last).r<1500.) return; hu=last; }
        vec3 c=pud<1.?min(sane(texture2D(tSoft,hu).rgb),40.):vec3(0.); if(pud>0.) c=mix(c,min(sane(texture2D(t,hu).rgb),40.),pud); 
        #ifdef CAP
          c*=min(1.,CAP/max(max(c.r,max(c.g,c.b)),1e-3)); // lamps have their own streaks
        #endif
        float low=.8; /* as in groundMaterials.ts, which fills in the sky where this ends */
        #ifdef CAP
          low=mix(.8,.5,smoothstep(.1,.8,max(c.r,max(c.g,c.b))));
        #endif
        vec2 g=smoothstep(vec2(0.),vec2(.12,.02),hu)*smoothstep(vec2(1.),vec2(.88,low),hu); k*=g.x*g.y*smoothstep(1.,.75,far); // what stands above the picture or beyond the last step cannot be mirrored: it thins out before, bright lamps long before, or the grain of the rays draws a comb there
        #ifdef DRY
          c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,.45); // what it throws on comes from all over: brightness, hardly any colour
        #else
          if(texture2D(t,hu).a>1.5){ float b=mix(RAISE,1.,pud); c/=mix(1.,b,smoothstep(1.,3.,max(c.r,max(c.g,c.b)))); k=min(k*b,max(k,.6)); } // a car stands so near that its image falls on the steep part of the film, where water alone hardly mirrors: raised, or a white car would float by day; at night only its lamps and number plate are bright, and those would lie about as patches. Its lamps keep their strength
        #endif
        gl_FragColor=max(vec4(0.),vec4(c*k,k)); }`, { N: sheen ? 11 : q.level > 1 ? 18 : q.mirror, RAISE: night ? '1.2' : '4.', GROW: sheen ? '1.62' : q.level > 1 ? '1.33' : '1.5', ...(sheen ? { DRY: sheen.toFixed(3) } : {}), ...(wet && night ? { CAP: LAMP_CAP.toFixed(1) } : {}) });
    // Forty-eight neighbours in twelve reads: takes the grain of the ray march out of the mirror picture. Single hits on a bright lamp count less, or its streak would look like bristles; every other row reaches further to the side, or the upright spread of the picture would draw a comb
    this.soft = M({ t: T(), tA: T(), px: v2(), expo: { value: 1 } }, 'uniform sampler2D t,tA; uniform vec2 px; uniform float expo; void main(){ vec4 s=vec4(0.); float n=0.; vec2 d=px*vec2(1.,mix(1.,.55,smoothstep(.4,.1,texture2D(tA,vUv).a))); for(int i=0;i<12;i++){ vec4 c=texture2D(t,vUv+d*vec2(mod(float(i)*5.,12.)*.55-3.02,float(i)-5.5)); /* every read in a column of its own: shared columns left upright stripes */ float w=1./(1.+max(c.r,max(c.g,c.b))*expo*1.5); s+=c*w; n+=w; } gl_FragColor=s/n; }');
    this.join = M(pic(), `${PICTURE} void main(){ gl_FragColor=vec4(sane(picture(vUv)),1.); }`, has);
    // The nearest thing in and around each square of 16 pixels, cars left out: whatever is close moves fastest and reaches furthest
    this.tile = M({ tZ: T(), tA: T() }, `uniform sampler2D tZ,tA; void main(){ ivec2 top=textureSize(tZ,0)-1,o=ivec2(gl_FragCoord.xy)*8-7; float z=1e4; for(int y=0;y<8;y++) for(int x=0;x<8;x++){ ivec2 p=clamp(o+ivec2(x,y)*3,ivec2(0),top); if(texelFetch(tA,p*2,0).a<1.5) z=min(z,texelFetch(tZ,p,0).r); } gl_FragColor=vec4(z); }`);
    // Motion blur follows how the camera moved; cars keep pace with it and stay sharp. The line of samples is as long as the way of the nearest thing about. A sample in front counts if its own way reaches this point, one behind if the
    // point's own way reaches it; where neither does, the point itself is seen. So leaves smear over the sky beside them and the sky shines through leaves
    this.mix = M({ t: T(), tA: T(), tZ: T(), tN: T(), tDepth: T(), nf: v2(), px: v2(), ray: v2(), back: { value: new THREE.Matrix4() }, k: { value: 0 }, turn: this.turn }, `uniform sampler2D t,tA,tZ,tN; uniform mat4 back; uniform float k,turn; uniform vec2 ray,px; ${DEPTH}
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p+5.588238*turn,vec2(.06711056,.00583715)))); }
      vec2 way(vec3 d,float z){ vec4 q=back*vec4(d*z,1.); return (vUv-(q.xy/q.w*.5+.5))*k/px; } // in pixels
      void main(){ vec3 c=texture2D(t,vUv).rgb,drop=vec3(0.); float own=texture2D(tA,vUv).a; // the smoothed picture spreads the outline of a car a little beyond the car itself: there blurred road fades in, and samples keep clear of it, or single ones that catch it would stand beside the car as dots
        if(own>1.02&&own<1.4){ float a=texelFetch(tA,ivec2(vUv*vec2(textureSize(tA,0))),0).a; if(a>1.1&&a<1.3){ /* a falling drop: what lies behind it moves on, the drop is put back on top */ own=1.; vec2 q=px*4.; vec3 b=max(min(texture2D(t,vUv+vec2(q.x,0.)).rgb,texture2D(t,vUv-vec2(q.x,0.)).rgb),min(texture2D(t,vUv+vec2(0.,q.y)).rgb,texture2D(t,vUv-vec2(0.,q.y)).rgb)); drop=max(c-b,0.); c-=drop; } }
        if(own<1.5){ vec3 sharp=c; vec2 o1=px*1.4,o2=vec2(o1.x,-o1.y); /* the nearest of eight, up to two points of the depth picture away (leaves come and go in it from frame to frame): the finished picture is smoother than the depth, and a twig or the rim of a trunk that is seen but not in the depth would stand still, as a dotted outline */ float z=far(min(min(texture2D(tDepth,vUv+o1).r,texture2D(tDepth,vUv-o1).r),min(texture2D(tDepth,vUv+o2).r,texture2D(tDepth,vUv-o2).r)));
          o1=vec2(px.x*2.6,0.); o2=vec2(0.,px.y*2.6); z=min(z,far(min(min(texture2D(tDepth,vUv+o1).r,texture2D(tDepth,vUv-o1).r),min(texture2D(tDepth,vUv+o2).r,texture2D(tDepth,vUv-o2).r)))); float zn=min(texture2D(tN,vUv).r,z); vec3 d=vec3((vUv*2.-1.)*ray,-1.); vec2 v=way(d,zn),e=way(d,4e3); float l=length(v);
          if(l>1.2){ float cap=min(1.,.04/(px.x*l)); v*=cap; e*=cap; l*=cap; vec2 f=v-e; float j=ign(gl_FragCoord.xy)-.5,w=1.,h=length(e+f*zn/z)*.5+1.; vec2 o3=px*vec2(1.3,-1.3); vec3 s=c; /* the way at any distance lies between that of the nearest and of the farthest thing */
            for(int i=0;i<8;i++){ float o=(float(i)+.5+j)/8.-.5; vec2 u=vUv+v*o*px; if(max(texture2D(tA,u+o3).a,texture2D(tA,u-o3).a)>1.21) continue; /* cars only: streaks of rain (1.2) lie along the way, and would take every sample of a point */ float zu=texture2D(tZ,u).r,r=abs(o)*l,g=clamp(mix(h,length(e+f*min(zn/zu,1.))*.5+1.,smoothstep(1.,.9,zu/z))-r,0.,1.); s+=mix(c,texture2D(t,u).rgb,g); w+=1.; } c=mix(s/w,sharp,smoothstep(1.25,1.5,own)); } }
        gl_FragColor=vec4(c+drop,1.); }`);
    // A long lens is sharp at one distance only (replay cameras): points off it are spread over a disc, and what is sharp does not bleed into what is not. A lamp is a hundred times brighter than the things about it, and the few samples that hit it would draw it as a hatched ring: bright ones count less.
    // Only what is nearer than a point spreads over it. The second step takes the grain of the first one out, as far as the point itself is blurred
    this.lens = M({ t: T(), tDepth: T(), nf: v2(), px: v2(), f: v2(), turn: this.turn, last: { value: 0 }, expo: { value: 1 } }, `uniform sampler2D t; uniform vec2 px,f; uniform float turn,last,expo; ${DEPTH}
      vec3 tame(vec3 c){ return c/(1.+max(max(c.r,max(c.g,c.b))*expo-.7,0.)*.7); }
      float ring(float z){ return clamp(abs(1.-f.x/z)-.04,0.,1.)*f.y; } float coc(vec2 u){ return ring(far(texture2D(tDepth,u).r)); }
      void main(){ vec3 c=texture2D(t,vUv).rgb; float w=1.,z=far(texture2D(tDepth,vUv).r),r=ring(z); if(last>.5){ float k=min(r*.2,1.7),e; if(k>.1) for(int i=0;i<12;i++){ vec2 q=vec2(i%4,i/4)-vec2(1.5,1.); /* four by three, each between two points */ e=smoothstep(.5,2.,coc(vUv+q*k*px)); c+=texture2D(t,vUv+q*k*px).rgb*e; w+=e; } gl_FragColor=vec4(c/w,1.); return; }
        c=mix(c,tame(c),smoothstep(1.,4.,r)); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*turn,vec2(.06711056,.00583715))))*6.2832;
        for(int i=0;i<22;i++){ float q=sqrt((float(i)+.5)/22.)*f.y,a=float(i)*2.39996+j; vec2 u=vUv+vec2(cos(a),sin(a))*q*px; float zu=far(texture2D(tDepth,u).r),e=ring(zu),g=smoothstep(q-1.,q+1.,zu<z*.97?max(e,min(r,e*4.+.01)):min(r,max(e,e*4.+.01))); c+=tame(texture2D(t,u).rgb)*g; w+=g; } gl_FragColor=vec4(c/w,1.); }`);
    // Glare: smaller and smaller copies, added back up. The first step weighs down single bright pixels so they do not sparkle
    this.down = M({ t: T(), px: v2(), first: { value: 0 } }, `uniform sampler2D t; uniform vec2 px; uniform float first; ${SANE} vec4 S(float x,float y){ vec3 c=min(sane(texture2D(t,vUv+vec2(x,y)*px).rgb),400.); return vec4(c,1.)/(1.+first*max(c.r,max(c.g,c.b))); }
      void main(){ vec4 c=(S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.))*.125+(S(-2.,-2.)+S(2.,-2.)+S(-2.,2.)+S(2.,2.))*.03125+(S(0.,-2.)+S(-2.,0.)+S(2.,0.)+S(0.,2.))*.0625+S(0.,0.)*.125; gl_FragColor=vec4(c.rgb/c.a,1.); }`);
    this.up = M({ t: T(), px: v2(), k: { value: 0.6 } }, `uniform sampler2D t; uniform vec2 px; uniform float k; vec3 S(float x,float y){ return texture2D(t,vUv+vec2(x,y)*px).rgb; }
      void main(){ vec3 c=S(0.,0.)*.25+(S(-1.,0.)+S(1.,0.)+S(0.,1.)+S(0.,-1.))*.125+(S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.))*.0625; gl_FragColor=vec4(c,k); }`); this.up.transparent = true; this.up.blending = THREE.CustomBlending; this.up.blendSrc = THREE.SrcAlphaFactor; this.up.blendDst = THREE.OneMinusSrcAlphaFactor;
    // Light shafts: from each point walk towards the sun and count open sky in the picture
    this.shaft = M({ tZ: T(), c: { value: new THREE.Vector3() }, col: { value: new THREE.Vector3() }, asp: { value: 1 } }, `uniform sampler2D tZ; uniform vec3 c,col; uniform float asp;
      void main(){ vec2 v=c.xy-vUv; float l=length(v*vec2(asp,1.)),s=0.; v*=min(1.,.55/max(l,1e-4))/14.; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); for(int i=0;i<14;i++){ vec2 u=vUv+v*(float(i)+j); if(u==clamp(u,0.,1.)) s+=smoothstep(900.,2500.,texture2D(tZ,u).r)*(1.-float(i)*.04); } gl_FragColor=vec4(col*c.z*s/14.*exp(-l*5.),1.); }`); this.shaft.transparent = true; this.shaft.blending = THREE.CustomBlending; this.shaft.blendSrc = this.shaft.blendDst = THREE.OneFactor;
    // The eye: how bright the picture is on average, mostly in the middle and on the road. Kept as a factor for the exposure that follows slowly
    this.meter = M({ t: T(), old: T(), key: { value: 0.16 }, expo: { value: 1 }, k: { value: 1 } }, `uniform sampler2D t,old; uniform float key,expo,k;
      void main(){ float s=0.,w=0.; for(int y=0;y<5;y++) for(int x=0;x<8;x++){ vec2 u=(vec2(x,y)+.5)/vec2(8.,5.),q=(u-vec2(.5,.38))*vec2(1.,1.3); float g=exp(-dot(q,q)*5.); s+=g*log2(dot(texture2D(t,u).rgb,vec3(.25,.6,.15))*expo+.003); w+=g; }
        float e=clamp((log2(key)-s/w)*.5,-.7,.8); gl_FragColor=vec4(mix(texture2D(old,vec2(.5)).r,exp2(e),k)); }`);
    this.out = M({ ...pic(), b: T(), eye: T(), k: { value: new THREE.Vector4() }, tint: { value: this.tint }, time: { value: 0 }, asp: { value: 1 }, heat: { value: new THREE.Vector3() } }, `uniform sampler2D b,eye; uniform vec4 k; uniform vec3 tint,heat; uniform float time,asp; uniform sampler2D t; uniform vec2 px; ${FILM}
      #ifdef HEAT
        ${DEPTH}
      #endif
      float gr(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453); }
      void main(){ vec2 u=vUv;
        #ifdef HEAT // hot air over the road bends the light: what stands low and far away trembles a little. heat: height of the horizon on the screen, its slope, seconds
          float low=(u.y-heat.x-(u.x-.5)*heat.y)*asp*9./16.; if(abs(low)<.05){ float far_=smoothstep(110.,420.,far(texture2D(tDepth,u).r))*smoothstep(.05,.004,abs(low)); if(far_>0.){ vec2 q=u*vec2(asp,1.)*vec2(38.,95.); u+=px*far_*vec2(1.5,.9)*vec2(sin(q.y+heat.z*7.+2.*sin(q.x-heat.z*2.3))+.5*sin(q.y*2.3-heat.z*11.+q.x),sin(q.x*1.3+heat.z*5.+q.y*.7)); } }
        #endif
        vec3 c=texture2D(t,u).rgb,n0=texture2D(t,u+vec2(0.,px.y)).rgb,n1=texture2D(t,u-vec2(0.,px.y)).rgb,n2=texture2D(t,u+vec2(px.x,0.)).rgb,n3=texture2D(t,u-vec2(px.x,0.)).rgb,lo=min(c,min(min(n0,n1),min(n2,n3))),hi=max(c,max(max(n0,n1),max(n2,n3))); c=clamp(c+(c*4.-n0-n1-n2-n3)*SHARP,lo,hi); c=mix(c,texture2D(b,vUv).rgb,k.x)*k.y*texture2D(eye,vec2(.5)).r*tint; vec2 q=(vUv-.5)*vec2(min(asp,1.8)/1.3,1.); c*=1.-.2*smoothstep(.25,1.05,dot(q,q)*1.9); c=filmCurve(c);
        c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); float l=dot(c,vec3(.25,.65,.1)); c=mix(vec3(l),c,k.z)*mix(vec3(.955,1.,1.075),vec3(1.004,1.,.993),smoothstep(0.,.55,l)); c=mix(c,c*c*(3.-2.*c),k.w); c+=(gr(gl_FragCoord.xy)-.5)*.009; gl_FragColor=vec4(c,1.); }`, { SHARP: q.level > 1 ? '.28' : '.42', ...(hot ? { HEAT: 1 } : {}) });
  }
  private rt(w: number, h: number, o: THREE.RenderTargetOptions = {}) { return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); }
  private size(w: number, h: number, W: number, H: number) {
    if (w === this.w && h === this.h && W === this.W && H === this.H) return; this.free(); this.w = w; this.h = h; this.W = W; this.H = H; const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.scene = this.rt(w, h, { samples: this.q.samples, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.z = this.rt(hw, hh, { type: THREE.FloatType, format: THREE.RedFormat, ...near }); this.half = this.rt(hw, hh, near); this.half2 = this.rt(hw, hh, near);
    this.full = this.rt(w, h, SLIM); if (this.q.blur) { this.wide = this.rt(W, H, SLIM); this.near = this.rt(Math.ceil(hw / 8), Math.ceil(hh / 8), { format: THREE.RedFormat, ...near }); } if ((this.wet || this.sheen) && this.q.mirror) { this.mir = this.rt(hw, hh); this.mir2 = this.rt(hw, hh); }
    for (let i = 0, a = Math.ceil(W / 4), b = Math.ceil(H / 4); i < (this.q.level > 1 ? 6 : 4) && b > 3; i++, a = Math.ceil(a / 2), b = Math.ceil(b / 2)) this.chain.push(this.rt(a, b, SLIM));
  }
  private free() { for (const t of [this.scene, this.z, this.half, this.half2, this.full, this.wide, this.near, this.wide2, this.mir, this.mir2, ...this.chain]) if (t) { t.depthTexture?.dispose(); t.dispose(); } this.chain = []; this.mir = this.mir2 = this.full = this.wide = this.near = this.wide2 = null; }
  private pass(m: THREE.ShaderMaterial, to: RT | null) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.quad, this.cam); }
  /** Draw one view. rect is in CSS pixels; scale < 1 draws fewer pixels and stretches them. */
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, rect: { x: number; y: number; w: number; h: number }, dt: number, scale = 1) {
    const r = this.r, pr = r.getPixelRatio(), w = Math.max(2, Math.round(rect.w * pr * scale)), h = Math.max(2, Math.round(rect.h * pr * scale)), W = Math.round(rect.w * pr), H = Math.round(rect.h * pr), auto = r.autoClear; this.size(w, h, W, H); r.setScissorTest(false);
    r.autoClear = true; this.turn.value = (this.turn.value + 1) % 64; r.setRenderTarget(this.scene); const still = this.temporal.shake(cam, w, h, scale); r.render(scene, cam); still(); r.autoClear = false; const depth = this.scene.depthTexture, tex = this.scene.texture, hw = this.z.width, hh = this.z.height, e = cam.projectionMatrix.elements, rx = 1 / e[0], ry = 1 / e[5];
    const view = (m: THREE.ShaderMaterial) => { const u = m.uniforms; u.tZ.value = this.z.texture; u.ray.value.set(rx, ry); u.px.value.set(1 / hw, 1 / hh); };
    this.flat.uniforms.tDepth.value = depth; this.flat.uniforms.nf.value.set(cam.near, cam.far); this.pass(this.flat, this.z);
    if (this.q.ao) { view(this.ao); this.ao.uniforms.scale.value = e[0] * 0.5; this.ao.uniforms.asp.value = w / h; this.ao.uniforms.cw.value = cam.matrixWorld; this.ao.uniforms.tSun.value = this.light?.shadow.map?.depthTexture ?? null; this.pass(this.ao, this.half); this.aoBlur.uniforms.t.value = this.half.texture; this.aoBlur.uniforms.px.value.set(1 / hw, 1 / hh); this.pass(this.aoBlur, this.half2); }
    const went = cam.position.distanceTo(P0.setFromMatrixPosition(this.at.get(cam) ?? cam.matrixWorld)); if (dt > 0) this.run.value = went < 5 ? THREE.MathUtils.smoothstep(went / dt, 5, 25) : 0;
    if (this.mir) { view(this.ssr); const c0 = this.chain[0], d = this.down.uniforms; d.t.value = tex; d.px.value.set(1 / w, 1 / h); d.first.value = 0.05; this.pass(this.down, c0); this.ssr.uniforms.tSoft.value = c0.texture; this.ssr.uniforms.t.value = tex; this.ssr.uniforms.P.value.copy(cam.projectionMatrix); this.ssr.uniforms.cw.value.copy(cam.matrixWorld); this.ssr.uniforms.time.value = air.airMix.value[0].z % 600; this.ssr.uniforms.up.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse); this.pass(this.ssr, this.mir2); this.soft.uniforms.t.value = this.mir2!.texture; this.soft.uniforms.tA.value = tex; this.soft.uniforms.px.value.set(1 / hw, 1 / hh); this.soft.uniforms.expo.value = this.exposure; this.pass(this.soft, this.mir); }
    const p = this.join.uniforms; p.t.value = tex; p.tAo.value = this.half2.texture; p.tMir.value = this.mir?.texture ?? null; p.tDepth.value = depth; p.nf.value.set(cam.near, cam.far); p.px.value.set(1 / w, 1 / h); p.hs.value.set(hw, hh); p.expo.value = this.exposure; this.pass(this.join, this.full); if (this.mir) this.streaks?.draw(r, this.full!, cam, tex, depth!, this.z.texture, this.movers);
    let done = this.temporal.resolve(cam, this.full!.texture, tex, depth!, w, h, W, H, this.movers, this.exposure);
    if (this.wide) { const m = this.mix.uniforms, now = M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), old = this.prev.get(cam); m.t.value = done.texture; m.tA.value = tex; m.tZ.value = this.z.texture; m.tDepth.value = depth; m.nf.value.set(cam.near, cam.far); m.px.value.set(1 / W, 1 / H); m.ray.value.set(rx, ry); m.k.value = 0; if (old && dt > 0) { m.back.value.multiplyMatrices(old, cam.matrixWorld); if (went < 5) m.k.value = Math.min(0.75 / 60 / dt, 1); /* open for three quarters of a frame: at half of one, striped awnings, tubes and lit windows that sweep past still flicker, however finely they are drawn */ } if (old) old.copy(now); else this.prev.set(cam, now.clone()); if (m.k.value > 0) { const n = this.tile.uniforms; n.tZ.value = this.z.texture; n.tA.value = tex; this.pass(this.tile, this.near); m.tN.value = this.near!.texture; this.pass(this.mix, this.wide); done = this.wide; } }
    this.at.set(cam, (this.at.get(cam) ?? new THREE.Matrix4()).copy(cam.matrixWorld)); const f = cam.userData.focus as { d: number; k: number } | undefined; if (this.wide && f && f.k > 0) { const m = this.lens.uniforms, to = done === this.wide ? (this.wide2 ??= this.rt(W, H, SLIM)) : this.wide; m.t.value = done.texture; m.tDepth.value = depth; m.nf.value.set(cam.near, cam.far); m.px.value.set(1 / W, 1 / H); m.f.value.set(f.d, Math.min(f.k * H * 0.011, 16)); m.expo.value = this.exposure; m.last.value = 0; this.pass(this.lens, to); const end = to === this.wide ? (this.wide2 ??= this.rt(W, H, SLIM)) : this.wide; m.t.value = to.texture; m.last.value = 1; this.pass(this.lens, end); done = end; }
    let src = done; this.chain.forEach((t, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; this.pass(this.down, t); src = t; });
    let eye = this.eyes.get(cam); const m = this.meter.uniforms; m.k.value = eye ? 1 - Math.exp(-dt * 1.4) : 1; if (!eye) this.eyes.set(cam, (eye = [this.rt(1, 1), this.rt(1, 1)])); m.t.value = src.texture; m.old.value = eye[0].texture; m.key.value = this.key; m.expo.value = this.exposure; this.pass(this.meter, eye[1]); eye.reverse();
    for (let i = this.chain.length - 1; i > 0; i--) { const t = this.chain[i], u = this.up.uniforms; u.t.value = t.texture; u.px.value.set(1 / t.width, 1 / t.height); u.k.value = 0.6; this.pass(this.up, this.chain[i - 1]); }
    if (this.q.shafts && this.rays.r > 0) { const s = P0.copy(this.sun).transformDirection(cam.matrixWorldInverse); if (s.z < -0.05) { const x = (-s.x / s.z / rx) * 0.5 + 0.5, y = (-s.y / s.z / ry) * 0.5 + 0.5, off = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) - 0.5, k = THREE.MathUtils.smoothstep(0.35 - off, 0, 0.35); if (k > 0) { const u = this.shaft.uniforms; u.tZ.value = this.z.texture; u.c.value.set(x, y, k); u.col.value.setFromColor(this.rays).multiplyScalar(1 / this.glare); u.asp.value = w / h; this.pass(this.shaft, this.chain[0]); } } }
    const o = this.out.uniforms; o.t.value = done.texture; o.px.value.set(1 / W, 1 / H); o.b.value = this.chain[0].texture; o.eye.value = eye[0].texture; o.k.value.set(this.glare, this.exposure, this.saturation, this.contrast); o.time.value = (o.time.value + 0.37) % 10; o.asp.value = w / h;
    if (this.hot) { // the horizon: where a level direction ahead meets the screen, and how it leans
      const v = cam.matrixWorldInverse.elements, up = P0.set(v[4], v[5], v[6]); o.tDepth.value = depth; o.nf.value.set(cam.near, cam.far); o.heat.value.set(up.y > 0.2 ? 0.5 + (0.5 * up.z) / up.y / ry : 9, up.y > 0.2 ? (-up.x / up.y) * (rx / ry) : 0, air.airMix.value[0].z % 600); }
    r.setRenderTarget(null); r.setViewport(rect.x, rect.y, rect.w, rect.h); r.setScissor(rect.x, rect.y, rect.w, rect.h); r.setScissorTest(true); this.quad.material = this.out; r.render(this.quad, this.cam); r.setScissorTest(false); r.autoClear = auto;
  }
  /** Build the shader programs for the picture this draws into; those for the screen are different ones. */
  prepare(scene: THREE.Scene, cam: THREE.Camera) { const r = this.r, old = r.getRenderTarget(); if (!this.w) this.size(4, 4, 4, 4); r.setRenderTarget(this.scene); r.compile(scene, cam); for (const m of this.mats) if (m !== this.out) { this.quad.material = m; r.compile(this.quad, this.cam); } this.streaks?.prepare(r, cam); r.setRenderTarget(old); }
  private at = new WeakMap<THREE.Camera, THREE.Matrix4>();
  dispose() { this.free(); this.streaks?.dispose(this.r); this.temporal.dispose(); this.eyes.forEach((e) => e.forEach((t) => t.dispose())); this.mats.forEach((m) => letGo(this.r, m)); this.quad.geometry.dispose(); }
}
const M4 = new THREE.Matrix4(), P0 = new THREE.Vector3();

/** Write a hint into the picture's alpha for this material (see Post). `glsl` is an expression that may use the fragment's variables. Skipped when drawing straight to the screen (low), where alpha would let the page shine through. fresh: a value it may use by this name. */
export function alphaHint<T extends THREE.Material>(m: T, glsl: string, fresh?: { value: number }): T {
  const old = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = function (s, r) { old.call(this, s, r); if (fresh) { s.uniforms.fresh = fresh; s.fragmentShader = 'uniform float fresh;\n' + s.fragmentShader; } const said = /gl_FragColor\.a=.*;\/\/ hint/; s.fragmentShader = said.test(s.fragmentShader) ? s.fragmentShader.replace(said, `gl_FragColor.a=${glsl};// hint`) /* the last word counts */ : s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n#ifndef TONE_MAPPING\n gl_FragColor.a=${glsl};// hint\n#endif`); }; m.customProgramCacheKey = () => `${key}|a:${glsl}`; return m;
}
