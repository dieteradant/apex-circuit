import * as THREE from 'three';
import type { Scenery } from '../../track/track';
import { NO_METAL } from '../atmosphere';
import { alphaHint } from '../post';
import { picture, SLOPE, WALL } from './groundTextures';
import type { Stage } from './stage';

type RGB = [number, number, number];
/** What the land is made of. Colours are linear reflectance, as measured in the real world. */
export interface Land {
  lush: RGB; turf: RGB; straw: RGB; soil: RGB; stone: RGB; gravel: RGB; sand: RGB; kerb: [RGB, RGB];
  /** 0 = green after rain .. 1 = burnt */ dry: number; /** mowing stripes on the verge */ mown: number; /** farmland in the distance */ farm: number; /** woods in the distance */ wood: number; /** bare ground showing through */ bare: number; /** snow above this height, m */ snow: number;
  /** road: 0 = fresh and dark, 1 = old and grey */ age: number; /** share of old road with sealed cracks */ crack: number; /** 0 none, 1 white, 2 yellow line along the middle */ centre: number;
  /** mountains on the horizon: height, m, and how far apart they stand, m */ far: number; farSize: number; /** they are table mountains of banded rock */ mesa?: boolean;
}
const RED: [RGB, RGB] = [[0.36, 0.028, 0.022], [0.6, 0.59, 0.555]], BLUE: [RGB, RGB] = [[0.025, 0.09, 0.32], [0.62, 0.61, 0.58]];
const GREEN: Land = { lush: [0.052, 0.086, 0.028], turf: [0.087, 0.113, 0.042], straw: [0.225, 0.195, 0.105], soil: [0.112, 0.086, 0.06], stone: [0.21, 0.195, 0.175], gravel: [0.33, 0.285, 0.22], sand: [0.46, 0.38, 0.26], kerb: RED, dry: 0.27, mown: 1, farm: 1, wood: 1, bare: 0.12, snow: 1e5, age: 0.66, crack: 0, centre: 0, far: 70, farSize: 1300 };
export const LAND: Record<Scenery, Land> = {
  park: GREEN,
  technical: { ...GREEN, turf: [0.092, 0.118, 0.041], gravel: [0.35, 0.28, 0.2], dry: 0.36, far: 190, farSize: 1500, age: 0.4 },
  endurance: { ...GREEN, dry: 0.32, kerb: BLUE, far: 50, age: 0.7, crack: 0.6 },
  forest: { ...GREEN, lush: [0.041, 0.071, 0.022], turf: [0.068, 0.093, 0.031], straw: [0.19, 0.158, 0.088], soil: [0.075, 0.052, 0.034], gravel: [0.3, 0.27, 0.23], dry: 0.34, mown: 0, farm: 0.12, wood: 1.5, bare: 0.3, far: 170, farSize: 1500, age: 0.6, crack: 1 },
  alpine: { ...GREEN, lush: [0.05, 0.084, 0.026], turf: [0.082, 0.105, 0.038], stone: [0.235, 0.225, 0.21], gravel: [0.33, 0.32, 0.3], dry: 0.42, mown: 0, farm: 0, wood: 0.75, bare: 0.3, snow: 430, age: 0.8, crack: 1, centre: 1, far: 980, farSize: 1700 },
  coast: { ...GREEN, turf: [0.12, 0.122, 0.055], straw: [0.27, 0.215, 0.122], soil: [0.2, 0.125, 0.075], stone: [0.31, 0.25, 0.18], gravel: [0.45, 0.37, 0.27], dry: 0.72, mown: 0, farm: 0.25, wood: 0.5, bare: 0.4, kerb: BLUE, age: 0.75, crack: 0.8, centre: 1, far: 260, farSize: 1500 },
  speedway: { ...GREEN, turf: [0.12, 0.115, 0.045], straw: [0.27, 0.205, 0.115], soil: [0.235, 0.125, 0.07], stone: [0.3, 0.165, 0.1], gravel: [0.4, 0.28, 0.19], dry: 0.78, mown: 0.6, farm: 0, wood: 0, bare: 0.52, age: 0.45, far: 330, farSize: 1500, mesa: true },
  city: { ...GREEN, dry: 0.4, mown: 0, farm: 0, wood: 0.8, age: 0.5, centre: 2, far: 170, farSize: 1400 },
};

const COMMON = /* glsl */ `
uniform sampler2D tTar,tMac,tGrit,tLine; uniform float uWet,uShade,uLive;
varying vec3 vW;
struct Gr { vec3 c; float r; vec2 n; float h; float s; }; // colour, roughness, slope of the relief, height, strength of shine (below .32: leaves)
const mat2 R1=mat2(.8,.6,-.6,.8), R2=mat2(.28,-.96,.96,.28);
#define SLOPE2 ${(2 * SLOPE).toFixed(1)}
vec2 gSlope=vec2(0.); vec3 gBump=vec3(0.),gFlat=vec3(0.); float gSun=1.,gRough=1., gShine=1., gHint=1., gLeaf=0., gGlare=1., gEnv=1.; flat varying vec2 vScr;
// One packed picture, turned by R so that its repeats do not line up with the road or with a second copy
vec4 look(sampler2D t,vec2 p,float m,mat2 R){ vec4 q=texture2D(t,R*p/m); q.xy=((q.xy-.5)*${(2 * SLOPE).toFixed(1)})*R; return q; }
// The same on a bank: seen from the side the slope faces, or grass and stones would be drawn out down the hill. gSide: 0 from above, 1 along x, 2 along z
int gSide=0; vec3 gX,gY;
vec4 bank(sampler2D t,float m,mat2 R){ if(gSide<1) return look(t,vW.xz,m,R); bool X=gSide<2; vec2 a=X?gX.zy:gX.xy,b=X?gY.zy:gY.xy; vec4 q=textureGrad(t,R*(X?vW.zy+7.:vW.xy+31.)/m,R*a/m*.7,R*b/m*.7); q.xy=((q.xy-.5)*SLOPE2)*R; q.xy=X?vec2(0.,q.x):vec2(q.x,0.); return q; }
void lay(inout Gr a,Gr b,float w){ a.c=mix(a.c,b.c,w); a.r=mix(a.r,b.r,w); a.n=mix(a.n,b.n,w); a.h=mix(a.h,b.h,w); a.s=mix(a.s,b.s,w); }
float band(float x,float a,float b){ float f=max(fwidth(x),1e-4); return clamp((x-a)/f+.5,0.,1.)*clamp((b-x)/f+.5,0.,1.); }
// Asphalt: stones in worn binder.
Gr tarmac(vec2 p,vec4 mA,vec4 mB,float age){
  Gr g; vec4 a=look(tTar,p,1.1,R1); float t=1.+(a.b-.4)*mix(2.3,1.7,age)+(mA.r-.5)*.26+(mB.g-.5)*.12;
  g.c=mix(vec3(.046,.0475,.051),vec3(.13,.13,.129),age)*max(t,.1); g.c*=mix(vec3(1.03,1.,.96),vec3(.98,1.,1.02),mB.b); g.n=a.xy*.8; g.h=a.a; g.r=.9-.12*a.b-.08*(1.-age); g.s=.62; return g; }
#ifdef LOW
  #define gritty(p) .5
  #define shred(p,share) 0.
#else
  float gritty(vec2 p){ return texture2D(tGrit,p/2.7).a; }
  // Torn bits of tyre lying about; share: how much of the ground they cover
  float shred(vec2 p,float share){ return share<.015?0.:(1.-smoothstep(share-.03,share+.02,texture2D(tGrit,p/.8).r))*smoothstep(.06,.02,fwidth(p.x)+fwidth(p.y)); }
#endif
#ifdef LOW
  #define POOLS .34,.86 /* a soft shore, for the same reason */
#else
  #define POOLS .45,.67
#endif
float hash1(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
// Rings left by drops on standing water
vec2 rings(vec2 p,float t){ vec2 c=floor(p),f=p-c-.5; float h=hash1(c),k=fract(t*1.25+h); f+=(vec2(hash1(c+7.),hash1(c+13.))-.5)*.5; float d=length(f),e=d-k*.42; return f/max(d,.01)*sin(e*52.)*exp(-e*e*420.)*(1.-k)*step(d,.48); }
// Water on a hard surface. film: how wet the stones are, 0 = swept by the cars .. 1; pud: how deep water stands between and over them. across: how much we look to the side.
// What it mirrors is drawn by the wet mirrors of post.ts wherever that lies inside the picture; only the rest comes from the sky here, or every reflection would count twice and the road would go grey
void soak(inout Gr g,vec2 p,vec3 N,float film,float pud,float across){
  if(uWet<.01) return; pud*=smoothstep(.984,.996,N.y); /* water runs off a banked road */ float fine=1.-smoothstep(.01,.05,fwidth(p.x)+fwidth(p.y)); vec3 V=normalize(cameraPosition-vW); float high=smoothstep(6.,16.,cameraPosition.y-vW.y); pud=mix(smoothstep(0.,1.,pud*(1.+.7*fine)-.7*g.h*fine),pud*pud*.45,high); // it fills the low places first, and the tallest stones stand out of it longest; from high up its edge is a slow fade
  vec3 r=reflect(-V,N); film=max(film,smoothstep(0.,.35,pud));
  #ifdef LOW
    pud*=.75; // it mirrors nothing here: as dark as deep water it would be a hole in the road
  #endif
  g.c*=mix(mix(.4,.3,film),.22,pud)*(uLive<.5?1.4:1.); /* by night the eye has opened up for the dark stone */ g.r=mix(mix(.52,.3,film),.05,pud); g.n*=mix(.45,.0,pud); vec2 ring=vec2(0.);
  // Close to the horizon water shows the trees and walls beside the road, not the sky, with a ragged top. Along the road there is a gap in them
  float top=mix(.09,.4,across)+(texture2D(tMac,(vW.xz+normalize(r.xz+1e-4)*22.)/67.).b-.5)*mix(.1,.34,across),soft=mix(.16,.02,pud); g.s=mix(uShade,1.,smoothstep(top-soft,top+soft,r.y))*mix(.75,1.,pud)*(1.-.45*high);
  #ifdef LOW // without the wet mirrors nothing breaks up the sky in the water
    g.s*=(1.-.5*pud)*(uLive<.5?2.4:1.); g.r=max(g.r*.7,.16); g.n*=.5; // a closed film: smoother than the stones, so lamps and sky lie on it as a gloss
  #else
    float near=smoothstep(.5,.12,fwidth(p.x*4.)+fwidth(p.y*4.)); if(near>0.) ring=(rings(p*4.,airMix[0].z)+rings(p*5.3+3.7,airMix[0].z*1.1+.4))*near*mix(.3,1.,pud); g.n+=ring*.17;
    if(vScr.y>1.01){ vec3 q=mat3(viewMatrix)*r; vec2 u=q.xy*vScr/max(-q.z,1e-3)*.5+.5,e=smoothstep(vec2(0.),vec2(.12,.02),u)*smoothstep(vec2(1.),vec2(.88,.8),u); gEnv=1.-uLive*e.x*e.y*step(.02,-q.z); } // the live picture for car paint has no wet mirrors: its sides are seen at exactly 90 degrees
    float tilt=dot(ring,V.xz); gEnv+=max(tilt,0.)*1.6; film*=1.-clamp(-tilt*.9,0.,.6);
  #endif
  gHint=1.-uWet*(.5*film+.46*pud); }
// Under a low sun every bump would be black on one side. In nature its neighbours and the sky light that side, so relief grows softer as the sun sinks, and where one pixel covers many stones
void show(Gr g){ float soft=1.-.65*smoothstep(.02,.22,fwidth(vW.x)+fwidth(vW.z));
  #ifdef USE_FOG
    float low=smoothstep(.05,.4,airSun[0].y); soft*=mix(.36,1.,smoothstep(.1,.6,airSun[0].y)); gGlare=mix(mix(.4,1.,low),1.,uWet); /* the stones of a dry road stand in each other's light, or a low sun would burn it out */
  #endif
  gSlope=g.n*soft; gRough=clamp(g.r,.04,1.); gShine=g.s; }
`;

/** Blades stand up, catch a low sun and let some of it through: flat ground alone would go black at dawn. */
export const LEAF = `#include <lights_fragment_end>
  #if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
    { float through=pow(clamp(dot(-geometryViewDir,directLight.direction),0.,1.),3.); reflectedLight.directDiffuse+=directLight.color*RECIPROCAL_PI*diffuseColor.rgb*gLeaf*(.2+.5*through)*(1.-.5*clamp(dot(normal,directLight.direction),0.,1.)); }
  #endif`;
const VERT = 'varying vec3 vW; flat varying vec2 vScr;\n';
/** A standard material whose colour, relief and roughness come from `body`, a piece of shader that ends by calling show(). */
function surfaceMaterial(key: string, o: { defines?: Record<string, number>; pars: string; body: string; vpars: string; vbody: string; uniforms: Record<string, THREE.IUniform>; wet: boolean; hedge: number; /** at night the faint sky is all that shows an unlit road, so it stays */ night: boolean; /** sets `objectNormal` and the point `at` in the vertex shader */ place?: string }, p: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, ...p }), defs = Object.keys(o.defines ?? {}).map((d) => `#define ${d}\n`).join('') + `#define POOL ${key === 'land' ? 'mix(1.,carRect[1].y,.25)' : 'carRect[1].y'}\n${o.defines && 'LOW' in o.defines ? '#define TAIL mix(1.,carRect[1].y,.4)\n' : ''}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tTar: { value: picture('tarmac') }, tLine: { value: picture('line') }, tMac: { value: picture('macro') }, tGrit: { value: picture('grit') }, uWet: { value: o.wet ? 1 : 0 }, uShade: { value: o.hedge }, uLive: { value: o.night ? 0 : 0.94 } }, o.uniforms);
    s.vertexShader = defs + VERT + o.vpars + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz; vScr=abs(vec2(projectionMatrix[0][0],projectionMatrix[1][1]));\n${o.vbody}`); if (o.place) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', o.place).replace('#include <begin_vertex>', 'vec3 transformed=at;');
    s.fragmentShader = defs + s.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${COMMON}\n${o.pars}`).replace('#include <map_fragment>', o.body).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;').replace('#include <lights_fragment_maps>', 'reflectedLight.directSpecular*=gGlare*(1.-.85*beamN[0].w);\n#include <lights_fragment_maps>\nradiance*=gEnv;').replace('#include <metalnessmap_fragment>', NO_METAL)
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal-mat3(viewMatrix)*vec3(gSlope.x,0.,gSlope.y)-mat3(viewMatrix)*(gBump+gFlat));')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor*=gShine; material.specularColorBlended*=gShine; material.specularF90*=gShine;').replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getSunLightInfo( sunLight, directLight );', 'getSunLightInfo( sunLight, directLight ); directLight.color*=gSun;')).replace('#include <lights_fragment_end>', LEAF);
  };
  m.customProgramCacheKey = () => `ground:${key}|${defs}`; return (o.wet || key === 'road') && !p.transparent ? alphaHint(m, 'gHint') : m;
}
export const v3 = (c: RGB) => ({ value: new THREE.Vector3(...c) });
const damp = (S: Stage) => ({ wet: S.weather === 'wet', hedge: HEDGE[S.t.def.scenery] ?? 0.75, night: S.time === 'night' });
const low = (S: Stage): Record<string, number> => ({ ...(S.q.level < 2 ? { LEAN: 1 } : {}), ...(S.q.level === 0 ? { LOW: 1 } : {}) });

/** The racing surface. Everything on it is worked out per pixel from the distance to the edges and to the racing line, so lines and rubber stay sharp at any range. */
export function roadMaterial(S: Stage, L: Land) {
  return surfaceMaterial('road', {
    defines: { ...low(S), ...(S.theme.city ? { CITY: 1 } : {}) }, ...damp(S),
    uniforms: { tWear: { value: picture('wear') }, tSoil: { value: picture('soil') }, uAge: { value: L.age }, uCrack: { value: Math.max(L.crack, 0.4) }, uSoil: v3(L.soil), uCentre: { value: L.centre } },
    vpars: 'attribute vec4 aR,aQ,aP; varying vec4 vR,vQ,vP;\n', vbody: 'vR=aR; vQ=aQ; vP=aP;',
    // vR: metres left of centre, metres along the lap, half width, racing line. vQ: rubber 0..1, side where marbles gather, kerb on this side (4/3: paved, no earth near), how low the road lies here and (sign) towards which side it leans. vP: a relaid strip: from, to (across), tone, metres to its nearer end
    pars: 'uniform sampler2D tWear,tSoil; uniform float uAge,uCentre,uCrack; uniform vec3 uSoil; varying vec4 vR,vQ,vP;',
    body: /* glsl */ `
    { vec2 p=vW.xz; float d=vR.x,s=vR.y,e=vR.z-abs(d),x=d-vR.w; vec3 N=normalize((vec4(vNormal,0.)*viewMatrix).xyz);
      vec4 mA=texture2D(tMac,p/137.),mB=texture2D(tMac,p.yx/23.+.31),w=texture2D(tWear,vec2(d,s)/24.+.13),gr=texture2D(tGrit,vec2(d,s)/1.5),ln=texture2D(tLine,vec2(x/12.8+.5,s/96.));
      // Tone over 3 to 30 m: batches, weather and the traffic that draws every blotch out along the road
      float inP=band(d,vP.x,vP.y)*clamp(vP.w/max(fwidth(s),.01)+.5,0.,1.), age=clamp(uAge+(w.r-.5)*.42+(mA.g-.5)*.52+(ln.b-.5)*.2,0.,1.); 
      // It is laid in passes some four metres wide, each of its own batches: tone changes from pass to pass, and where one day's work ended
      float la=(d-vR.z*.04)/4.1,l0=floor(la),lz=s/210.+hash1(vec2(l0,7.)); age=clamp(age+(hash1(vec2(l0,floor(lz)+11.))-.5)*.34,0.,1.); age=mix(age,clamp(vP.z+(ln.b-.5)*.14+(w.r-.5)*.1,0.,1.),inP);
      Gr g=tarmac(p,mA,mB,age); g.c*=1.+(ln.g-.5)*.27+(gr.a-.5)*.08+(ln.b-.5)*.2;
      // Sealed joints: round relaid strips and where two passes of the paver meet. Cracks are lines at a set closeness, so they stay sharp
      float f1=max(fwidth(d),.003),f2=max(max(f1,fwidth(s)),.004),wob=(gr.a-.5)*.018, ps=min(min(abs(d-vP.x),abs(d-vP.y)),vP.w), onP=step(vP.x-.2,d)*step(d,vP.y+.2)*step(-.2,vP.w), seal=onP*(1.-smoothstep(.034,.034+f1,abs(ps+wob*.35)))*step(.01,vP.y-vP.x);
      float jw=abs(min(fract(la),1.-fract(la))*4.1+wob*.3), tar=smoothstep(.56,.58,mA.b), jh=mix(.004,.024,tar)*(.8+.4*gr.a), joint=(1.-smoothstep(jh,jh+f1,jw))*mix(.8,1.,tar)*min(1.,jh*2.2/f1+.1)*(1.-inP), ravel=smoothstep(.25,.0,jw)*(1.-inP);
      float old=smoothstep(.3,.6,age)*(1.-inP), dc=(1.-w.g)*.14+wob*.4, here=step(.66-uCrack*.25,hash1(vec2(floor(s/24.+.13),step(0.,d)*3.+2.))) /* the picture's few sealed cracks are left out in most places, or they would be seen to return */, crack=(1.-smoothstep(.021,.021+f2,dc))*here*(1.-inP)*min(1.,.042/f2+.12), hair=(1.-smoothstep(.0015,.0025+f2,(1.-w.b)*.14+(gr.a-.5)*.012))*old*smoothstep(.4,.6,mB.r)*min(1.,.012/f2);
      g.c*=1.-ravel*.4*gr.b; g.c*=1.-w.a*.42; g.r=mix(g.r,.6,w.a*.5); float black=max(max(crack,seal),joint*tar)*(.55+.45*smoothstep(.25,.6,gr.g*.5+ln.g*.5)); g.c=mix(g.c,vec3(.024,.0242,.026)*(.75+.6*gr.b),max(black*.9,joint*.7)); g.r=mix(g.r,.5+.2*gr.b,black); g.n*=1.-.8*black; g.s=mix(g.s,1.,black); g.c*=1.-hair*.72;
      #ifndef LEAN
        g.n+=look(tSoil,p,13.,R2).xy*.07; // rollers never leave a road quite even: a low sun shows it
      #endif
      // Rubber: the picture holds the tracks of many cars about the racing line. It fills the pores, so the line is dark, smooth and shines
      float wide=exp(-x*x*.15), q=abs(x)-.78, track=exp(-q*q*4.5), rub=clamp((ln.r*step(abs(x),6.3)*(.6+.5*vQ.x)+wide*.24)*vQ.x,0.,1.), stray=ln.a*(1.-rub);
      g.c=mix(g.c,vec3(.0205,.0207,.0218)*(.55+.9*g.h),rub*.82); g.c*=(1.-.45*stray)*(1.-.32*wide*(.35+.65*vQ.x))*(1.+.1*smoothstep(3.,5.,abs(x))); /* thousands of tyres have polished the line; beside it the stone lies bare and pale */ g.r=mix(g.r,.52+.18*(1.-g.h),rub); g.n*=1.-.6*rub; g.s=mix(g.s,.75,rub);
      // Off line: dust, and crumbs of rubber thrown to the outside of corners. Where the line touches the edge, cars bring earth back with them
      float off=smoothstep(2.4,4.8,abs(x)), out1=off*smoothstep(-.1,.6,vQ.y*sign(x))*vQ.x, crumbs=0., drag=smoothstep(2.6,1.2,vR.z-abs(vR.w))*step(0.,d*vR.w)*smoothstep(3.4,.1,e)*(1.-smoothstep(1.,1.3,vQ.z))*smoothstep(.35,.85,ln.g*.55+mB.a*.45);
      #ifndef LOW
        if(out1>.01) crumbs=smoothstep(.0,.06,out1*(.05+.3*gr.b*mB.b)-.05-texture2D(tGrit,R2*p/.31).r)*(1.-smoothstep(.004,.03,f2)*.7);
      #endif
      float dust=off*(.22+.5*mB.g*ln.g)*smoothstep(4.,.6,e)+out1*.14; g.c=mix(g.c,mix(vec3(.2,.195,.185),uSoil*1.6,.35),dust*.5); g.r=mix(g.r,.95,dust); g.c=mix(g.c,vec3(.017),crumbs*.85);
      #ifndef CITY
        g.c=mix(g.c,uSoil*(.9+.5*gr.b),drag*.5); g.r=mix(g.r,1.,drag); g.s*=1.-.5*drag;
      #endif
      // The last half metre collects earth blown and dragged in from the verge
      float creep=smoothstep(.24,-.02,e+(gr.a-.5)*.4+(mB.a-.5)*.3)*(1.-.75*vQ.z);
      // Painted lines: thick paint, straight, gone first from the tops of the stones and where cars run over them
      float gone=.04+.3*rub+.16*smoothstep(.45,.75,mB.r)+.1*(1.-vQ.z), fr=max(fwidth(gr.r),.04), there=smoothstep(gone-fr,gone+fr,gr.r*.8+g.h*.2), edge=band(e+(gr.b-.5)*.004,.12,.29); vec3 pc=vec3(.62,.615,.59);
      #ifndef CITY
        g.c=mix(g.c,uSoil*(.55+.7*gr.b)*(.7+.6*g.h),creep*.85); g.r=mix(g.r,1.,creep); g.s=mix(g.s,.35,creep); edge*=1.-.7*creep;
      #else
        g.c*=1.-creep*.4;
      #endif
      if(uCentre>.5){ float dash=band(mod(s,8.),0.,3.),c1=uCentre>1.5?band(abs(d),.09,.2):band(abs(d),-1.,.06)*dash; if(uCentre>1.5) pc=mix(vec3(.5,.29,.03),pc,step(1.,abs(d))); edge=max(edge,c1*.9); }
      float pa=edge*there; g.c=mix(g.c,pc*(.8+.28*g.h)*(1.-.5*rub)*(1.-.22*smoothstep(.6,.95,gr.b))*(1.-.18*ln.g),pa*.95); g.r=mix(g.r,.55,pa); g.n*=1.-.6*pa;
      // Water stands where the road lies low, drawn out along it, and against its lower edge; cars keep throwing it off the line, most of all where their wheels run
      if(uWet>0.){ float down=step(0.,d*vQ.w)*min(abs(vQ.w)*4.,1.), gut=down*exp(-max(e,0.)*1.5), pool=mB.b*.26+ln.b*.28+mA.a*.25+w.r*.13+(gr.a-.5)*.04+.24*min(abs(vQ.w),1.)+.24*gut-.13*wide*vQ.x, swept=clamp(track*.75+wide*.4,0.,1.)*(.35+.65*vQ.x)*(.7+.6*ln.g), film=clamp(.86+.5*(ln.b-.5)+.3*(w.r-.5)-.44*swept+.4*gut,.2,1.); vec2 X=dFdx(p),Y=dFdy(p),side=vec2(dFdx(d)*Y.y-dFdy(d)*X.y,dFdy(d)*X.x-dFdx(d)*Y.x); side/=max(length(side),1e-7); soak(g,p,N,film,smoothstep(POOLS,pool),smoothstep(.1,.55,abs(dot(side,normalize(p-cameraPosition.xz))))); }
      else gHint=pa>.5||creep>.5?1.:.985; // dry asphalt: the last passes give it its sheen at a flat angle
      show(g); diffuseColor.rgb=g.c; }` });
}

export const TINT = /* glsl */ `
uniform vec3 uLush,uTurf,uStraw; uniform vec4 uLand; // dry, bare, farm, wood
float dryness(vec4 mA,vec4 mB,float wild){ return clamp(uLand.x+((mA.r-.5)*.62+(mB.g-.5)*.42)*(1.2-.75*uLand.x)+wild*.1,0.,1.); }
vec3 turfTint(float dry,vec4 mB){ vec3 c=mix(mix(uLush,uTurf,smoothstep(0.,.5,dry)),uStraw,smoothstep(.45,1.,dry)); return c*(.86+.28*mB.b); }
/* Two ruts behind the kerb, where wheels run wide. e = metres behind it */ float rutAt(float e,float k,vec4 mA,vec4 mB){ if(k<.5||e>4.) return 0.; float c=1.05+(mA.b-.5)*1.4; vec2 u=(vec2(e)-vec2(c,c+1.62))/.3; u*=u; return smoothstep(.4,.7,mB.a*.45+mA.a*.55)*(exp(-u.x)+.8*exp(-u.y)); }
float wornAt(vec4 mB,vec4 mC,float dry){ return (mB.r*.6+mC.g*.4)*(.72+.5*dry)-(.98-uLand.y*.62); } // how far turf has gone: bare earth above 0`;

/** Metres that the wall's picture covers where it stands for the great faces. */
export const BIG = 107;
/** Breaks a smooth slope into rock: beds and blocks from the picture of the wall push it outwards, and steps of some metres make faces and ledges of it. */
const CRAG = (cell: number) => /* glsl */ `
  vec2 bl=position.xz; vec4 bw=vec4((1.-bl.x)*(1.-bl.y),bl.x*(1.-bl.y),(1.-bl.x)*bl.y,bl.x*bl.y); vec3 P=vec3(aO.x+bl.x*${cell.toFixed(4)},dot(bw,aY),aO.y+bl.y*${cell.toFixed(4)}),N=vec3(dot(bw,aU),0.,dot(bw,aV)); N.y=sqrt(max(1.-dot(N.xz,N.xz),.05));
  vec3 h=normalize(vec3(N.x+1e-4,0.,N.z)),objectNormal=N; vec4 lie=textureLod(tMac,P.xz/137.,0.); vec2 a=N.xz*N.xz; a*=a; a*=a; a=max(a/(a.x+a.y+1e-6)-.03,0.); a/=a.x+a.y; float w=dot(bw,aW)*mix(.3,1.,smoothstep(.22,.52,1.-N.y)),up=(P.x-P.z)*.13+(lie.r-.5)*9.,o=4.8-.8*log2(position.y*.5); most=max(dot(bw,aN)-3.,0.)*.55;
  vec3 q=P+vec3(0.,up,0.),g=normalize(mix(N,h,smoothstep(.25,.48,1.-N.y))),at=P+g*heave(q,a,o)*w; vLit=dot(N,airSun[0]); /* the shade of its relief is worked out per pixel, from the same pictures, so that edges are sharp however coarse the mesh is */ vP=vec4(P,1.-N.y);`;
const HEAVE = /* glsl */ `attribute vec4 aY,aW,aU,aV,aN; attribute vec2 aO; varying float vB,vLit; varying vec4 vP; uniform vec3 airSun[1]; uniform sampler2D tMac,tCliff;
  float wallAt(vec3 q,vec2 a,float m,float l){ float s=0.; if(a.x>0.) s+=textureLod(tCliff,q.zy/m,l).a*a.x; if(a.y>0.) s+=textureLod(tCliff,q.xy/m+.37,l).a*a.y; return s; }
  // The same wall twice: once as it is, and once so large that its beds and joints make the towers and terraces of the mountain. most = room up to the road
  float most; float heave(vec3 q,vec2 a,float o){ return min(max(wallAt(q,a,${WALL}.,o)*3.2+wallAt(q+61.,a,${BIG}.,o-1.4)*${(3.2 * BIG / WALL).toFixed(1)}-3.6,0.),most); }\n`;

/** Everything beside the road. With VERGE it knows its distance from the road and the barrier; without, it is open country. */
export function landMaterial(S: Stage, L: Land, verge: boolean, crag = 0) {
  return surfaceMaterial('land', {
    defines: { ...low(S), ...(S.theme.city ? { CITY: 1 } : {}), ...(verge ? { VERGE: 1 } : {}), ...(crag ? { CRAG: 1 } : {}), ...(S.theme.sea !== undefined ? { SEA: 1 } : {}), ...(L.mesa ? { MESA: 1 } : {}) }, ...damp(S),
    uniforms: { tTurf: { value: picture('turf') }, tSward: { value: picture('sward') }, tSoil: { value: picture('soil') }, tGrav: { value: picture('gravel') }, tRock: { value: picture('rock') }, tCliff: { value: picture('cliff') }, tField: { value: picture('fields') }, uLush: v3(L.lush), uTurf: v3(L.turf), uStraw: v3(L.straw), uSoil: v3(L.soil), uStone: v3(L.stone), uGrav: v3(L.gravel), uSand: v3(L.sand), uLand: { value: new THREE.Vector4(L.dry, L.bare, L.farm, L.wood) }, uMore: { value: new THREE.Vector4(L.mown, L.snow, S.theme.sea ?? -1e5, L.age) }, uBlades: { value: S.q.level && !S.theme.city ? bladeReach(S) : 0 } },
    // aB: metres outside the barrier; on the verge also metres along the lap and the direction away from the road. aV: metres from the road edge, gravel, paved, kerb
    place: crag ? CRAG(crag) : undefined, vpars: `${crag ? HEAVE : verge ? 'attribute vec4 aB,aV; varying vec4 vB,vV;' : 'attribute float aB; varying float vB;'} varying vec3 vN0;\n`, vbody: `vB=${crag ? 'dot(bw,aN)' : 'aB'}; vN0=${crag ? 'objectNormal' : 'normal'};${verge ? ' vV=aV;' : ''}`,
    pars: `uniform sampler2D tTurf,tSward,tSoil,tGrav,tRock,tCliff,tField; uniform vec3 uSoil,uStone,uGrav,uSand; uniform vec4 uMore; varying vec3 vN0; ${verge ? 'varying vec4 vB,vV; uniform float uBlades;' : 'varying float vB;'}\n${crag ? 'varying float vLit; varying vec4 vP; // vP: place on the slope before it was broken, and how steep it was' : ''}\n${TINT}
    // Rock seen from two sides and above, so steep faces are not smeared. m = repeats per metre, n = its relief as a slope in the world
    vec4 face(sampler2D t,vec3 q,vec3 dx,vec3 dy,vec3 a,float m,out vec3 n){ vec4 s=vec4(0.); n=vec3(0.); dx*=m; dy*=m; q*=m;
      if(a.x>.0){ vec4 k=textureGrad(t,q.zy,dx.zy,dy.zy); s+=k*a.x; n+=vec3(0.,k.y-.5,k.x-.5)*a.x; } if(a.z>.0){ vec4 k=textureGrad(t,q.xy+.37,dx.xy,dy.xy); s+=k*a.z; n+=vec3(k.x-.5,k.y-.5,0.)*a.z; } if(a.y>.0){ vec4 k=textureGrad(t,q.xz,dx.xz,dy.xz); s+=k*a.y; n+=vec3(k.x-.5,0.,k.y-.5)*a.y; }
      n*=${(2 * SLOPE).toFixed(1)}; return s; }
    // A wall: beds and blocks some metres across, larger ones for the distance, and broken stone close by
    Gr rockFace(vec3 N,vec4 mA,vec4 mB,out vec3 bump,out float lit){
      vec3 W=vW,dx=gX,dy=gY; lit=1.; bool own=false;
      #ifdef CRAG
        { vec3 u=dFdx(vP.xyz),v=dFdy(vP.xyz),c=cross(gX,gY); float l=length(c); if(length(cross(u,v))>l*(.42+.2*mB.g)){ W=vP.xyz; dx=u; dy=v; own=true; } else N=c/max(l,1e-9); } // blocks carry their own piece of the picture with them; the sides of a step, along which that piece would be smeared, are looked at where they are
      #endif
      vec3 a=N*N; a*=a; a*=a; a=vec3(a.x,(a.x+a.z+.001)*3.*smoothstep(.72,.93,N.y),a.z); a/=a.x+a.y+a.z; a=max(a-.2,0.); a/=a.x+a.y+a.z; float d=distance(vW,cameraPosition),far=smoothstep(160.,700.,d); Gr g; vec3 q=W,n1,n2; q.y+=(q.x-q.z)*.13+(mA.r-.5)*mix(9.,120.,smoothstep(500.,1500.,d));
      float soft=1.+3.*smoothstep(110.,30.,d); vec4 c1,c2=face(tCliff,q+61.,dx*soft,dy*soft,a,1./${BIG}.,n2); /* close by the great faces only bend the light, their joints are too coarse to be looked at */ if(far<1.) c1=face(tCliff,q,dx,dy,a,1./${WALL}.,n1); else c1=face(tCliff,q.zyx*vec3(1.,1.6,1.),dx.zyx,dy.zyx,a.zyx,1./790.,n1);
      float k1=far<1.?1.-far:smoothstep(700.,1100.,d); float t=(1.+(c1.b-.5)*mix(2.5,1.7,far)*k1)*(1.+(c2.b-.5)*mix(3.2,2.6,k1*far)*smoothstep(10.,110.,d)); bump=n1*k1*.95+n2*2.2; t*=.86*(1.-.85*smoothstep(.5,.15,c2.a)*smoothstep(20.,90.,d))*(1.-.35*smoothstep(.3,.08,c1.a)*k1); // little light finds its way into the joints
      #if defined( USE_FOG ) && !defined( LOW )
        if(own){ // ledges throw shade: is the wall, a few metres on towards the sun, higher than the ray that comes down from there?
          vec3 S=airSun[0]; bool X=a.x>a.z; vec2 sp=X?S.zy:S.xy; float l=length(sp)+1e-3,up=(X?S.x*sign(N.x):S.z*sign(N.z))/l,L=3.5+.012*min(d,900.); vec2 uv=((X?q.zy:q.xy)+61.+sp/l*L)/${BIG}.+(X?0.:.37);
          float h1=textureGrad(tCliff,uv,(X?dx.zy:dx.xy)/${BIG}.,(X?dy.zy:dy.xy)/${BIG}.).a; lit=1.-.9*smoothstep(.2,2.4,(h1-c2.a)*${(3.2 * BIG / WALL).toFixed(1)}-L*max(up,0.)*.55)*(1.-a.y); }
      #endif
      #ifndef LEAN
        float near=smoothstep(.2,.05,length(dx)+length(dy)); if(near>0.){ vec3 n3; vec4 c3=face(tRock,vW,dFdx(vW),dFdy(vW),a,1./7.,n3); t*=1.+(c3.b-.5)*1.2*near; bump+=n3*.5*near; }
      #endif
      // Rain runs down it in dark streaks; iron colours some beds
      float run=texture2D(tMac,vec2((abs(N.x)>abs(N.z)?q.z:q.x)/31.,q.y/190.)).b; t*=1.-.24*smoothstep(.62,.85,run)*(1.-a.y);
      g.c=uStone*max(t,.1)*mix(vec3(.88,.92,1.),vec3(1.1,1.02,.9),smoothstep(.3,.7,mB.b*.6+c2.a*.4)); g.c=mix(g.c,uStone*vec3(1.02,.78,.54)*t,.55*smoothstep(.6,.8,mB.g*.55+c1.b*.25+(1.-run)*.2)); g.n=vec2(0.); g.r=1.; g.h=c1.a; g.s=.4; return g; }`,
    body: /* glsl */ `
    { vec2 p=vW.xz; vec3 N=normalize(vN0);

      #ifdef VERGE
        float b=vB.x;
      #else
        float b=vB;
      #endif
      vec4 mA=texture2D(tMac,p/137.),mB=texture2D(tMac,p.yx/29.+.31),mC=texture2D(tMac,p/6.7+.17),mF=vec4(.5); if(b>40.) mF=texture2D(tMac,p/910.);
      float afar=smoothstep(350.,1300.,distance(vW,cameraPosition)); if(afar>0.){ vec4 mW=texture2D(tMac,R1*p/730.); mA=mix(mA,mW,afar); mB=mix(mB,mW.yzxw,afar); } // small patterns would show their repeats on far hills
      float bed=0.; float wild=smoothstep(-.8,6.,b), dry=dryness(mA,mB,wild), steep=1.-N.y; Gr g; g.s=.3; gX=dFdx(vW); gY=dFdy(vW);
      #if !defined( LOW ) && !defined( CITY )
        if(steep>.12){ vec3 c=abs(cross(gX,gY)); float r=1.+(mC.b-.5)*.5; if(max(c.x,c.z)*r>c.y*.8) gSide=c.x*(1.+(mC.a-.5)*.6)>c.z?1:2; }
      #endif
      #ifdef CITY
        float bare=0.; // Paving: slabs a stride wide, dirt in the joints, each laid a little differently
        { vec4 a=look(tSoil,p,2.1,R1); vec2 q=p/vec2(1.2,.8); q.x+=.5*mod(floor(q.y),2.); vec2 c=floor(q),f=(q-c-.5)*vec2(1.2,.8),jn=vec2(.6,.4)-abs(f); float fw=max(fwidth(p.x)+fwidth(p.y),.004),jt=1.-smoothstep(.004,.012+fw,min(jn.x,jn.y)); jt*=min(1.,.03/fw); float id=mix(.5,hash1(c),clamp(1.4-fw*2.5,0.,1.));
          g.c=vec3(.235,.228,.215)*(.82+.3*id)*(1.+(a.b-.45)*.5+(mB.r-.5)*.3+(mA.g-.5)*.25); g.c=mix(g.c,vec3(.05,.047,.04),jt*.8); g.n=a.xy*.25+(vec2(hash1(c+3.),hash1(c+9.))-.5)*.02; g.r=.82; g.h=.6-.5*jt; g.s=.7;
          // Behind the walls some plots are asphalt
          float lot=smoothstep(.45,.47,texture2D(tField,p/390.+.2).r)*smoothstep(3.,3.3,b); if(lot>0.) lay(g,tarmac(p,mA,mB,clamp(.55+mB.r*.4,0.,1.)),lot);
          g.c=mix(g.c,vec3(.03,.043,.02)*(.5+mC.b),smoothstep(380.,620.,b+90.*mA.r)); } // wooded hills round the bay
      #else
        // Grass as a cover: tufts with dark gaps between them. From above one looks into the gaps, at a flat angle at the tips and at the shaded foot of every tuft that faces the eye
        vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; bool blades=b<260.&&steep<.6; vec4 s1=vec4(0.,0.,.5,.6),s2=s1,t1=vec4(0.,0.,.435,.5); if(blades) s1=bank(tSward,8.,R1);
        #ifndef LOW
          if(steep<.6) s2=bank(tSward,43.,R2);
          #ifndef VERGE
            if(dist<26.) t1=bank(tTurf,2.4,R2);
          #endif
        #endif
        vec3 tint=turfTint(clamp(dry+(s1.b-.5)*.36+(s2.b-.5)*.3,0.,1.),mB); float stripe=0.;
        #ifdef VERGE
          stripe=uMore.x*sin(vV.x*2.6+mB.a*.3)*(1.-wild); stripe=clamp(stripe*4.,-1.,1.)*(1.-smoothstep(.1,.9,fwidth(vV.x)))*dot(V.xz,vec2(-vB.w,vB.z)); // the mower laid the blades towards us or away
        #endif
        g.c=tint*(1.+(s1.b-.5)*1.5+(t1.b-.435)*1.3)*(1.+(s2.b-.5)*.7)*(1.+stripe*.3+(mC.b-.5)*.24)*mix(1.,.5+.72*s1.a,.35+.65*clamp(V.y*1.6,0.,1.))*(1.+clamp(dot(s1.xy*.6+s2.xy*.3,V.xz),-.6,.5)*.7*(1.-V.y)); g.c=max(g.c,tint*.12);
        #ifdef VERGE
          if(uBlades>0.) g.c*=mix(mix(.42,.85,smoothstep(.0,.2,vV.y)),1.,smoothstep(uBlades*.1,uBlades*.85,dist)); // in the shade of the blades that stand on it; hardly any do beside gravel
        #endif
        g.n=s1.xy*.5+s2.xy*.3+t1.xy*.3+(mC.xy-.5)*.16*wild; g.r=.92; g.h=s1.b;
        float worn=wornAt(mB,mC,dry); // where turf hides the soil for certain, it is not looked up
        #ifdef VERGE
          float rut=rutAt(vV.x-1.74,vV.w,mA,mB)*(1.-smoothstep(-1.4,-.9,b)); blades=blades&&(worn>-.27||rut>.1||vV.x<1.4+1.3*vV.w||vV.y>.01);
        #else
          blades=blades&&worn>-.27;
        #endif
        vec4 e1=vec4(0.,0.,.45,.5); if(blades){
          e1=bank(tSoil,2.2,R2);
        }
        Gr so; so.c=uSoil*(1.+(e1.b-.45)*2.1+(mC.g-.5)*.4+(gritty(p)-.5)*.35); so.n=e1.xy; so.r=.97; so.h=e1.b; so.s=.335;
        float bare=smoothstep(-.08,.3,worn+(so.h-g.h)*.18);
        #ifdef MESA // desert floor: stones lie scattered on the sand, and trucks have left their ruts in it
          { vec4 v1=look(tGrav,p,3.1,R2); float st=smoothstep(.56,.7,v1.b+(mB.g-.5)*.34)*bare*smoothstep(90.,25.,dist); so.c=mix(so.c,uStone*(.55+1.3*v1.b)*mix(vec3(1.),vec3(1.25,1.2,1.1),step(.6,mC.r)),st); so.n+=v1.xy*.9*st;
            vec2 q=mat2(.94,-.34,.34,.94)*p; float cy=floor(q.x/38.),x=q.x-cy*38.-19.+9.*sin(q.y/61.+cy*2.4)+3.*sin(q.y/23.+cy),u=abs(abs(x)-.85),fw=fwidth(x),tr=smoothstep(.24+fw,.1,u)*step(.35,hash1(vec2(cy,3.)))*smoothstep(.36,.5,mA.g*.6+mB.a*.4)*min(1.,.5/max(fw,.01)); so.c*=1.-.38*tr; bare=max(bare,tr*.8); }
        #endif 
      #endif
      #ifdef VERGE
        float k=vV.w, e=vV.x-1.3*k, rag=(mC.b-.5)*.62+(mC.a-.5)*.34; 
        #ifndef CITY
          vec4 gr=texture2D(tGrit,vec2(vV.x,vB.y)/1.5+.2); bare=max(max(bare,smoothstep(.35,.75,rut+(gr.a-.5)*.7+(.5-g.h)*.5)),1.-smoothstep(-.08,.16,e-.44*k+rag*.42+(gr.a-.5)*.3+(g.h-.42)*.4)); lay(g,so,bare);
          // Gravel bed: raked along the road, spread thin at its edges
          float gw=smoothstep(.22,.78,vV.y+(mB.a-.5)*.3+(mB.b-.5)*.25+(mC.a-.5)*.16)*smoothstep(.3,.75,e+rag*.4)*(1.-smoothstep(-.95,-.35,b+rag*.7)); lay(g,so,smoothstep(.12,.5,gw)*.8);
          if(vV.y>.01){ vec4 v1=look(tGrav,p,2.,R1),v2=look(tGrav,p,6.3,R2); float fx=fwidth(vV.x),ph=vV.x*12.6+mB.a*4.+mC.g*2.6, raked=smoothstep(.66,.5,mB.g)*(1.-smoothstep(.1,.36,fx)); vec2 rl=vB.zw*(-cos(ph))*.5*raked;
            // Now and then a car has ploughed through: two trenches with a wall thrown up beside them
            float cy=floor(vB.y/43.),h=hash1(vec2(cy,sign(vB.z+vB.w*.37))),u=abs(vV.x-1.-(vB.y-cy*43.-9.*h)*(.14+.34*h))-.77,au=abs(u),dug=step(.4,h)*smoothstep(.0,.06,fract(vB.y/43.))*(1.-smoothstep(.62,.8,fract(vB.y/43.))),tr=smoothstep(.2,.1,au)*dug,wall=smoothstep(.12,.2,au)*smoothstep(.46,.24,au)*dug; rl=mix(rl,vec2(0.),max(tr,wall))+vB.zw*sign(u)*(tr*.35*step(.05,au)-wall*.5*sign(.27-au));
            Gr v; v.c=uGrav*mix(vec3(.9,.96,1.06),vec3(1.1,1.,.86),v1.a)*(1.+(v1.b-.445)*1.35+(v2.b-.445)*.8)*(1.+(mB.b-.5)*.36+(mA.g-.5)*.3+(mC.b-.5)*.3)*(1.+.2*sin(ph)*raked)*(1.-.42*tr+.16*wall); v.n=v1.xy*.9+v2.xy*.5+rl+(mC.xy-.5)*.5*(1.-raked); v.r=.95; v.h=v1.b; v.s=.4;
            bed=smoothstep(.0,.24,gw*1.3-1.+v.h*1.1); lay(g,v,bed); }
        #endif
        // Paved run-off, older and paler than the road
        float hard=0.; if(vV.z>.01){ float pw=smoothstep(.45,.55,vV.z+(mC.a-.5)*.12);
          #ifndef CITY
            pw*=1.-smoothstep(.5,.9,b+rag*.6);
            Gr a=tarmac(p,mA,mB,clamp(uMore.w+.22,0.,1.)); a.c=mix(a.c,uSoil,.12+.3*smoothstep(-1.6,-.1,b+rag)); a.c*=1.-.85*shred(p,.05*smoothstep(4.,1.,e)*mC.r);
            // Laid in lanes with sealed joints, mended here and there; wheels that ran wide have left their marks, and the wind lays sand over it in long tongues
            { vec4 ln=texture2D(tLine,vec2(vV.x/12.8+.31,vB.y/96.+.43)); float u=vV.x/3.7,fu=fwidth(u),lane=floor(u),x1=vB.y/23.+hash1(vec2(lane,4.)),h=hash1(vec2(lane,floor(x1))),jt=max(1.-smoothstep(.007,.007+fu,min(fract(u),1.-fract(u))),(1.-smoothstep(.0012,.0012+fwidth(x1),min(fract(x1),1.-fract(x1))))*step(.45,h))*min(1.,.02/max(fu,1e-4)+.25);
              a.c*=(.84+.32*h)*(1.+(ln.g-.5)*.3); a.c=mix(a.c,vec3(.02),clamp(ln.a*.55+ln.r*.3*smoothstep(9.,1.,vV.x),0.,.7)); a.c*=1.-.7*jt;
              float drift=smoothstep(.4,.92,ln.g*.1+mA.b*.3+mB.a*.3+mC.b*.24+.34*smoothstep(-5.,0.,b)); a.c=mix(a.c,mix(uSoil,vec3(dot(uSoil,vec3(.3,.6,.1)))*vec3(1.12,1.,.8),.6)*(1.35+.5*mC.g),drift*.5); /* blown sand is paler than the earth it comes from, and lies in flat patches */ a.r=mix(a.r,1.,drift); }
            lay(g,a,pw); hard=pw;
          #else
            float cw=smoothstep(.02,.0,vV.x-.42); Gr a=tarmac(p,mA,mB,.5); lay(g,a,cw*pw); hard=1.;
          #endif
        }
        // Concrete haunch behind the kerb, and the broken edge of the asphalt where there is none
        float jn=1.-smoothstep(.006,.02+fwidth(vB.y),abs(mod(vB.y,3.)-1.5)), cw=k*(1.-smoothstep(.40,.44,e+(mC.a-.5)*.05)); if(cw>.01){ Gr c; float s1=texture2D(tSoil,p/1.3).b; c.c=vec3(.27,.26,.235)*(.7+.62*s1)*(1.-.3*mC.g)*(1.-.6*jn); c.c=mix(c.c,uSoil,.35*smoothstep(.45,.75,mC.b+.6*(e-.2))); c.c*=1.-.8*shred(p,.02*mC.r); c.n=vec2(0.); c.r=.88; c.h=.5; c.s=.6;
          float dz=mod(vB.y+9.,38.)-19., drain=band(dz,-.31,.31)*band(e,.05,.37); if(drain>.0){ float bars=smoothstep(.35,.65,abs(fract(dz*13.)-.5)*2.); c.c=mix(c.c,mix(vec3(.075,.07,.064),vec3(.008),bars*band(dz,-.27,.27)*band(e,.09,.33)),drain); } // iron grating over a gully
          lay(g,c,cw); hard=max(hard,cw); }
        float tw=(1.-k)*(1.-vV.z)*(1.-smoothstep(.02,.07,vV.x+rag*.3-.04)); if(tw>.01){ Gr a=tarmac(p,mA,mB,uMore.w); a.c=mix(a.c,uSoil,.5*mC.g); lay(g,a,tw); }
        // Little light falls at the foot of rails and walls
        g.c*=mix(${S.theme.barrier === 'armco' ? '.72' : '.5'},1.,smoothstep(.0,.42,abs(b-.12)+(mC.a-.5)*.12));
      #else
        #ifndef CITY
          lay(g,so,bare);
        #endif
        float hard=0.;
      #endif
      #ifndef CITY
        // Far off the eye sees crops, hedges and woods, not blades
        float away=smoothstep(35.,150.,b+(mB.r-.5)*30.)*(1.-smoothstep(.1,.3,steep)); if(away>.01){ vec4 f=texture2D(tField,p/1500.); vec3 fc=mix(g.c,f.rgb*f.rgb*.36*(.8+.4*mB.g),uLand.z); float wd=clamp(max(f.a*uLand.w,smoothstep(.62,.7,mF.g*.8+mA.b*.2)*uLand.w),0.,1.); wd=smoothstep(.35,.65,wd+(mC.a-.5)*.5); fc=mix(fc,vec3(.017,.029,.011)*(.55+1.1*mC.b),wd); g.c=mix(g.c,fc,away); g.n=mix(g.n,(mC.xy-.5)*(.5+1.6*wd),away*.8); }
        // Bare country is carved by water: gullies and ridges take the place of crops
        #ifndef LOW
          float wear=smoothstep(140.,420.,b)*(1.-smoothstep(.0,.3,uLand.z+uLand.w)); if(wear>.01){ vec4 r1=look(tCliff,p,610.,R1),r2=look(tCliff,p,143.,R2); float k=.6*r1.b+.4*r2.b; g.c=mix(g.c,uStone*mix(vec3(1.,.95,.88),vec3(1.05,.8,.62),mB.r),wear*(.25+.5*smoothstep(.55,.35,k))); g.c*=1.+(k-.5)*1.9*wear; g.n+=(r1.xy*.75+r2.xy*.55)*wear; }
        #endif
        // A face turned away from the sun stays dark, whatever its relief says
        #ifdef USE_FOG
          gSun=smoothstep(-.03,.12,dot(N,airSun[0]));${S.theme.cliff && verge ? ' gSun*=mix(1.,smoothstep(.2,.75,dot(N,airSun[0])),smoothstep(.08,.22,steep)); // at the foot of the wall the sun comes between the spruces in long slits: where it only grazes the slope they would stand there as bright ribs' : ''}
          #ifdef CRAG
            gSun*=smoothstep(.0,.38,vLit); // behind the mountain's own back no ledge sees the sun, and where it only grazes the wall there are no bright ribs down the shade
          #endif
        #endif
        // Broken stone lies where a slope is too steep for turf and not yet a wall
        #ifndef LOW
          float scree=step(steep,.6)*smoothstep(.09,.16,steep+(mC.g-.5)*.07)*smoothstep(.44,.6,mA.b*.5+mB.r*.5)*(1.-uLand.z); if(scree>.01){ vec4 q=bank(tGrav,11.,R2),q2=bank(tGrav,3.7,R1); float h=q.b*.65+q2.b*.35; lay(g,Gr(uStone*.8*(1.+(q.b-.445)*1.7)*(1.+(q2.b-.445)*.9)*(.75+.5*mC.b),.95,q.xy*.9+q2.xy*.5,h,.4),smoothstep(.2,.8,scree*1.15+(h-.47)*1.9+(g.c.g>g.c.r?(.5-g.h)*.5:0.)+(mC.a-.5)*.5)*.94); } /* stones lie singly at its rim, with grass between them */
        #endif
        float rw=steep+(mB.r-.5)*.16+(mC.g-.5)*.12, up=N.y;
        #ifdef CRAG
          rw+=.26*smoothstep(.22,.5,vP.w); // on a sheer wall turf holds only on true ledges
        #endif
        if(rw>.14){ vec3 bump; float lit; Gr r=rockFace(N,mA,mB,bump,lit); up=normalize(N-bump).y; rw=smoothstep(.28,.36,rw+(r.h-.5)*.34-(g.h-.5)*.1+smoothstep(.8,.5,up)*.1); r.c*=mix(.55,1.,smoothstep(.0,.5,rw)); 
          #ifdef MESA // layers laid down one over the other, some pale, some rusty: the same ones at the same height in every mountain
            { float y=vW.y+(mA.r-.5)*16.,l1=texture2D(tMac,vec2(y/210.,.37)).r,l2=texture2D(tMac,vec2(y/57.,.71)).b; r.c*=mix(vec3(1.),mix(vec3(.58,.27,.2),vec3(1.5,1.3,1.02),smoothstep(.4,.6,l1*.6+l2*.4)),smoothstep(60.,300.,b)); }
          #endif
          lay(g,r,rw); gBump=bump*rw; gSun*=mix(1.,lit,rw); } else rw=0.;
        #ifdef SEA
          float sh=vW.y-uMore.z+(mB.r-.5)*3.; float sw=smoothstep(5.5,3.,sh)*(1.-smoothstep(.12,.3,steep)); vec4 sn=look(tSoil,p,2.2,R1); g.c=mix(g.c,uSand*(1.+(sn.b-.45)*.3)*mix(.45,1.,smoothstep(.4,1.8,sh)),sw); g.n=mix(g.n,sn.xy*.25,sw);
        #endif
        float snow=smoothstep(uMore.y,uMore.y+130.,vW.y+(mB.g-.5)*90.+(mF.r-.5)*160.)*smoothstep(.5,.72,mix(N.y,up,.7)+(mC.g-.5)*.1); g.c=mix(g.c,vec3(.78,.8,.84),snow); g.n*=1.-.7*snow; gBump*=1.-.6*snow;
      #endif
      if(uWet>0.){ float pud=smoothstep(.52,.8,mB.b*.7+mC.g*.3),loose=max(bed,bare); if(hard>.5) soak(g,p,N,.8,pud,.7); else { float l=dot(g.c,vec3(.3,.6,.1)); g.c=max(mix(vec3(l),g.c,1.+.35*loose),0.)*mix(.54,.34,loose); g.r*=mix(.72,.62,loose); g.s=max(g.s,.55)*(1.-.35*bare); if(bed>.5) soak(g,p,N,0.,pud*bed*.7,.7); } }
      gLeaf=smoothstep(.36,.3,g.s); show(g); diffuseColor.rgb=g.c; }` });
}

/** Painted concrete with raised ribs across it. vK: metres in from the road, metres along, wear 0..1. aT: direction of travel. */
export function kerbMaterial(S: Stage, L: Land) {
  return surfaceMaterial('kerb', {
    defines: low(S), ...damp(S), uniforms: { uA: v3(L.kerb[0]), uBk: v3(L.kerb[1]), uSoil: v3(L.soil) }, vpars: 'attribute vec3 aK; attribute vec2 aT; varying vec3 vK; varying vec2 vT;\n', vbody: 'vK=aK; vT=aT;',
    pars: `uniform vec3 uA,uBk,uSoil; varying vec3 vK; varying vec2 vT; float tri(float x){ x=fract(x); return min(x,.5)*2.-x; } float half1(float x){ float f=max(fwidth(x),1e-4),a=x-f*.5,b=x+f*.5; return clamp(((floor(b)*.5+min(fract(b),.5))-(floor(a)*.5+min(fract(a),.5)))/f,0.,1.); }`,
    body: /* glsl */ `
    { vec2 p=vW.xz; vec4 mA=texture2D(tMac,p/61.),mB=texture2D(tMac,p/3.1),f=look(tTar,p,1.1,R1),gr=texture2D(tGrit,vec2(vK.x,vK.y)/1.5+.4); vec3 N=normalize((vec4(vNormal,0.)*viewMatrix).xyz); float e=vK.x,s=vK.y,rp=(s+(gr.a-.5)*.012)/${RIB.toFixed(2)},far=clamp(1.6-fwidth(rp)*3.,0.,1.);
      vec3 c=mix(uBk,uA,half1(s/${(RIB * 10).toFixed(2)})); float r=fract(rp), st=texture2D(tMac,vec2(e*.55,s/60.)).b*.45+texture2D(tGrit,vec2(e/1.6,s/19.)).g*.55, crest=smoothstep(.74,.92,r)*far, wv=mB.b*.6+mA.g*.4;
      // Several coats of paint: scraped thin along the crests of the ribs, chipped through to the concrete only here and there. Its edge is thick enough to throw a thin shade
      float gone=.012+.07*smoothstep(.5,.8,wv)+.05*vK.z*mB.g+.26*crest*(.4+wv)+.3*smoothstep(1.24,1.3,e), k=gr.r-gone, fk=max(fwidth(gr.r),.012), bare=1.-smoothstep(-fk,fk,k), rim=smoothstep(.03+fk,.0,abs(k+.01));
      Gr g; g.c=mix(c*(.86+.22*f.b)*(.78+.34*mA.r)*(1.-.34*smoothstep(.5,1.,gr.b)),vec3(.2,.192,.176)*(.45+1.1*f.b),bare); g.c*=1.-.3*rim; g.c=mix(g.c,vec3(.12,.112,.1),.2*smoothstep(.35,.8,mB.r)); // greyed by dust
      // Tyres leave long black smears, first where the ribs hit them
      float rub=clamp(vK.z*(.1+1.7*st*st)*smoothstep(1.28,.2,e)*(1.+.5*crest)+.55*vK.z*smoothstep(.66,.9,st)-.04,0.,.9); g.c=mix(g.c,vec3(.021),rub*.88);
      float groove=(1.-smoothstep(.0,.1,r))*far, dirt=smoothstep(.45,.95,mB.b*.4+.3*gr.a+.6*smoothstep(.8,1.3,e)+.6*smoothstep(.26,.0,r)*far); g.c=mix(g.c,uSoil*(.7+.6*gr.b),dirt*.75);
      g.c*=1.-.6*groove; g.n=f.xy*(.1+.6*bare)-vT*(r<.88?.09:-.6)*far*smoothstep(1.3,1.15,e)*smoothstep(0.,.1,e); g.r=mix(mix(.46,.9,bare),.5,rub); g.r=mix(g.r,.95,dirt); g.h=f.a; g.s=mix(.75,.5,max(bare,dirt));
      float lip=1.-smoothstep(.015,.035,e+(gr.a-.5)*.02); g.c*=1.-.8*lip; g.s*=1.-.7*lip; // the edge against the asphalt is always filthy
      if(uWet>0.){ float pd=smoothstep(.3,.0,r)*far; float l=dot(g.c,vec3(.3,.6,.1)); g.c=max(mix(vec3(l),g.c,1.3),0.)*.98; soak(g,p,N,.45+.4*(1.-bare),pd*.5,.7); } // water darkens the concrete and brings out the paint, and lies in the grooves
      show(g); diffuseColor.rgb=g.c; }` });
}
/** One kerb rib, m; colours change every five. */
export const RIB = 0.32;

/** Tyre marks laid over the road. They keep the hint underneath (alpha), so wet reflections still work. */
export function markMaterial(S: Stage) {
  const m = surfaceMaterial('mark', { defines: low(S), ...damp(S), uniforms: {}, vpars: 'attribute vec3 aM; varying vec3 vM;\n', vbody: 'vM=aM;', pars: 'varying vec3 vM;', // across -1..1, along m, strength
    body: /* glsl */ `{ vec2 p=vW.xz; vec4 f=look(tTar,p,1.6,R1); float st=texture2D(tMac,vec2(vM.x*.11+floor(vM.y/300.)*.37,vM.y/70.)).b*.6+texture2D(tGrit,vec2(vM.x*.16+floor(vM.y/300.)*.37,vM.y/9.)).g*.4; float a=smoothstep(1.,.62,abs(vM.x))*(.72+.28*smoothstep(.1,.5,abs(vM.x)))*vM.z*smoothstep(.18,.62,st)*(.3+.8*f.a);
      gRough=uWet>0.?.3:.5; gSlope=f.xy*.4; gShine=uWet>0.?.5:.9; gEnv=1.-.7*uWet; diffuseColor=vec4(vec3(.013),clamp(a,0.,.9)*(1.-.8*uWet)); }` }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return m;
}

/** How bright water is close to the horizon, where it mirrors what lines the road: 1 = open sky, 0 = black. */
const HEDGE: Partial<Record<Scenery, number>> = { park: 0.24, forest: 0.13, technical: 0.3, endurance: 0.26, alpine: 0.25, city: 0.4 };
/** Columns of the verge table on one side of the road. */
export const COLS = 13;
/** How far from the camera grass is made of blades, m. */
export const bladeReach = (S: Stage) => (S.q.level === 2 ? 36 : 26);
