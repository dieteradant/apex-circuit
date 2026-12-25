import * as THREE from 'three';
import { air, hazeByCorner, NO_METAL } from '../atmosphere';
import { keep } from '../texgen';
import { photos, type Photo } from './loadPhotos';
import { cellsOf, grow, SUNS, type Grown, type Species } from './natureGrow';
import { bark, leaves } from './natureTex';
import { bleed, darkroom, studio } from './natureTwig';
import { clamp, TAU } from '../../core/math';
import type { Stage } from './stage';

/**
 * Draws many plants cheaply. Each plant is shown in one of three ways by distance: near (every leaf card), mid (about a third of
 * the cards) and a flat picture taken of the near model from eight sides, with the light of the sun as it falls between its leaves. One step fades in over the next, piece by piece.
 * Lists are rebuilt for every camera, so split screen and replays work, and only plants in view are drawn.
 */
export interface Kind { species: Species; variant: number; /** end of the near and mid models, m; a kind without `far` simply ends there */ near: number; mid: number; far: boolean; shadow: boolean; /** strength of light shining through leaves */ thru: number }
export interface Plant { kind: number; x: number; y: number; z: number; yaw: number; s: number; /** height stretch */ sy: number; /** colour multiplier */ r: number; g: number; b: number; /** 0 free standing .. 0.9 deep in a wood: darker towards the foot; 1 = on a slope that the sun does not reach */ shade: number }

/** Places along the track, m, and whether a plant can be seen from one of them. */
export interface Outlook { eyes: [number, number, number][]; sees(eye: number, p: Plant): boolean }

const FADE = 0.14; // share of the distance over which one version gives way to the next: first the new one appears over the old, then the old one goes, so nothing turns see-through
const WIND = /* glsl */ `
uniform vec4 airMix[1];
float gust(vec3 ip){ return .5+.5*sin(airMix[0].z*.43+dot(ip.xz,vec2(.023,.017))+sin(airMix[0].z*.17)*2.); }
vec2 sway(float y,vec3 ip){ float t=airMix[0].z; return vec2(1.,.55)*(sin(t*1.25+ip.x*.13+ip.z*.11)+.4*sin(t*2.9+ip.x*.3))*(.35+.9*gust(ip))*min(y*y,300.)*.00032; }`;
const FLUTTER = /* glsl */ `
attribute vec4 leaf; vec3 windy(vec3 p,vec3 n,vec3 ip){ float t=airMix[0].z,g=gust(ip); p.xz+=sway(p.y,ip);
  return p+n*sin(t*(4.+leaf.y*4.)+leaf.y*50.+dot(p,vec3(.9)))*leaf.z*(.3+g); }`;
const VIEW = /* glsl */ `float lodD(vec3 p){ return distance(cameraPosition,p)*clamp(1.732/projectionMatrix[1][1],.4,1.2); }`;
/** Zoomed-in cameras see further detail; this is the same figure as lodD in the shader. */
const zoom = (c: THREE.Camera) => THREE.MathUtils.clamp(1.732 / c.projectionMatrix.elements[5], 0.4, 1.2);
/**
 * Leaf edges, and how much of this version of a plant shows. With temporal smoothing a pixel is drawn or not by a noise that changes every frame, so that over a few frames it takes on
 * exactly the share that leaves fill: soft edges, sky between the leaves, and one version melting into the next. Drawn straight to the screen, the pixel's samples have to do.
 */
const CUT = /* glsl */ `
uniform float tick;
float grain(float own){ return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+tick+own); }
#ifdef SOFT
// As long as single leaves can be made out only their edges are soft; noise all over them would turn fine needles into speckle
float leafCut(float a,vec2 px,float own){ vec2 dx=dFdx(px),dy=dFdy(px); float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))),al=mix(clamp((a*(1.+mip*.2)-.42)/max(fwidth(a),.06)+.5,0.,1.),min(a*1.2,1.),smoothstep(1.2,3.4,mip)); if(al<=grain(own)*.97+.015) discard; return 1.; }
#else
float leafCut(float a,vec2 px,float own){ vec2 dx=dFdx(px),dy=dFdy(px); float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))),al=mix(clamp((a*(1.+mip*.23)-.45)/max(fwidth(a),.004)+.5,0.,1.),min(a*1.5,1.),smoothstep(.8,2.6,mip)); if(al<.04) discard; return al; }
#endif`;
/** One version of a plant takes over from another piece by piece, each of them solid: single cards of the models come and go (vertex shader), and the flat picture appears in ragged patches, 0..1 in their order. */
const PATCHY = /* glsl */ `
float dice(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float patchy(vec2 p){ vec2 i=floor(p),f=fract(p); f*=f*(3.-2.*f); return clamp((mix(mix(dice(i),dice(i+vec2(1.,0.)),f.x),mix(dice(i+vec2(0.,1.)),dice(i+1.),f.x),f.y)-.15)*1.2+.12*dice(floor(p*9.)),0.,.999); }`;
/** Moves that noise on by the golden ratio with every picture. */
const tick = { value: 0 };
/**
 * How much sun reaches a plant: one lookup, from a point moved towards the sun until it is clear of the plant's own shadow picture.
 * The shade of its own crown was worked out when it was grown, so the models and the flat pictures get the same light. Where no shadows are
 * drawn, trees inside a wood count as shaded up to near their tops.
 */
const SUNLIT = /* glsl */ `
vec4 sunlit(vec3 p,float t,float h,float r,float deep){ vec3 S=airSun[0]; return vec4(p+S*(S.y>.3?max(r*1.15,(.66-t)*h/S.y):r*1.15),deep>.95?-1.:1.-min(deep*1.25,.94)*(1.-smoothstep(.35,.8,t))); }`;
/** The one look into the shadow map. It must stay in the fragment shader: read by the vertex shader, the whole picture has to wait until the shadow map is finished. */
const SHADE = /* glsl */ `
float fSun;
/** Birch bark is five times as bright as all that stands about it. By night the eye takes in the wood as a whole, and trunks that caught so much more of the little light would hang there as loose white pieces. */
vec3 atNight(vec3 c,float leaf){ return airFill[0].z>airFill[0].x*1.1?c*mix(1.,mix(.24,.6,leaf),smoothstep(.1,.32,dot(c,vec3(.3,.6,.1)))):c; }
/** Far off a point holds many leaves, and their mean hides the holes between the boughs and the glint on the rim. This gives the contrast back, to models and flat pictures alike. */
void deepen(){ float k=smoothstep(35.,110.,vViewPosition.z); fOcc*=mix(1.,.3+.8*fOcc,k); fSun=mix(fSun,fSun*fSun*(1.95-.9*fSun),k); }
#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
float sunTap(sampler2DShadow map){ float est=max(vSunlit.w,0.),d=vViewPosition.z,end=sunShadowCascade[2].y,k=est; if(d>=end||vSunlit.w<0.) return est*fSun;
  for(int i=0;i<3;i++) if(d<sunShadowCascade[i].y){ vec3 u=(sunShadowMatrix[i]*vec4(vSunlit.xyz,1.)).xyz; k=u.z>=1.?1.:texture(map,u); break; }
  return mix(mix(k,min(k,est),smoothstep(.2,.5,airSun[0].y)),est,smoothstep(end*.75,end,d))*fSun; } // trees deep in a wood cast no shadow of their own, so under a high sun the estimate counts as well
#define getSunShadow(a,b,c) sunTap(a)
#elif NUM_SUN_LIGHTS > 0
void sunInfo(const in SunLight s,out IncidentLight l){ getSunLightInfo(s,l); l.color*=max(vSunlit.w,0.)*fSun; }
#define getSunLightInfo(a,b) sunInfo(a,b)
#endif
`;
/** Sunlight falls into a crown in flecks: a leaf has the sun or it has not. `p` = how much of it arrives on average; which leaves have it is decided by a noise the size of a few leaves. */
const FLECKS = /* glsl */ `
float flecks(vec3 p,float s){ vec3 i=floor(p),f=p-i; f*=f*(3.-2.*f); vec4 h=vec4(dot(i,vec3(127.1,311.7,74.7)))+vec4(0.,127.1,311.7,438.8),a=fract(sin(h)*43758.5453),b=fract(sin(h+74.7)*43758.5453),c=mix(a,b,f.z);
  float n=clamp((mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y)-.5)*1.7+.5,0.,1.); return smoothstep(-.17,.17,s-n*.92+.02); }`;
/** Light on leaves: thrown back from the lit side, let through to the other, and a waxy gloss that catches sun and sky. */
const LIGHT = /* glsl */ `
float fOcc,fLeaf; vec3 fThru; // open sky, leaf rather than wood, light let through
vec3 glow(vec3 c){ return c*mix(vec3(.82,.86,.4),vec3(1.2,1.4,.42),smoothstep(.12,.5,airSun[0].y))/(1.+3.*c.g); } // what a leaf lets through is yellower
void RE_Direct_Leaf(const in IncidentLight dl,const in vec3 gp,const in vec3 gn,const in vec3 gv,const in vec3 gc,const in PhysicalMaterial material,inout ReflectedLight rl){
  vec3 c=dl.color*vec3(.335,.36,.31); float nl=dot(gn,dl.direction),b=clamp(.25-nl*.9,0.,1.),v=clamp(dot(-gv,dl.direction),0.,1.),h=max(dot(gn,normalize(dl.direction+gv)),0.); nl=clamp(nl*.85+.15,0.,1.);
  rl.directDiffuse+=c*(material.diffuseColor*nl+fThru*b*(1.2+.7*v*v*v)); h*=h; h*=h; h*=h; h*=h; rl.directSpecular+=c*nl*fLeaf*(.05*h*h+airMix[0].w*.8*h*h*h*mix(1.,.04,smoothstep(.55,.95,dot(gv,dl.direction)))); } // a film of water shines at a flat angle; a lamp beside the eye would strike every leaf head-on
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
// Leaves show no clear picture of the sky, only its brightness
void RE_Indirect_Leaf(const in vec3 irr,const in vec3 gp,const in vec3 gn,const in vec3 gv,const in vec3 gc,const in PhysicalMaterial material,inout ReflectedLight rl){ float f=1.-abs(dot(gn,gv)); f*=f; rl.indirectDiffuse+=irr*(material.diffuseColor+fThru*.35+fLeaf*(.004+.016*f*f*(1.+3.*airMix[0].w)))*.3183; }
#undef RE_IndirectDiffuse
#undef RE_IndirectSpecular
#define RE_IndirectDiffuse RE_Indirect_Leaf`;
const AMBIENT = /* glsl */ `
#if defined(USE_ENVMAP)
  vec3 skyI=getIBLIrradiance(geometryNormal); irradiance+=skyI;
#endif
#if NUM_SUN_LIGHTS > 0
  irradiance+=sunLights[0].color*.07; // sunlight that has bounced from leaf to leaf
#endif
  irradiance*=mix(.42-.36*fLeaf,1.,fOcc); // bark is lit by the ground and the open side of the wood as well
#if defined(USE_ENVMAP)
  if(airFill[0].z>airFill[0].x){ irradiance*=mix(vec3(1.),vec3(1.,.74,1.),fLeaf)*(1.35-.65*fOcc); // by night the eye sees leaves grey, and a free-standing bush must not outshine the wood behind it
    // Under a clear sky a wood is not one black wall: stray light finds its trunks and the upper side of its boughs, and what stands further back is paler
    irradiance+=skyI*(1.-airMix[0].w)*2.1*(1.-.9*fOcc)*(1.-.9*fOcc)*mix(vec3(.8,.92,1.05),vec3(1.05,.92,1.25)*(.5+1.1*smoothstep(-.2,.9,dot(geometryNormal,viewMatrix[1].xyz))),fLeaf)*(1.+.8*smoothstep(12.,60.,vViewPosition.z)); }
#endif`;
/** A lamp stands among the leaves and finds few of them face on: less of its light comes back, and less green. */
const lampOnLeaves = (glsl: string) => '#define POOL .3\n#define BEAM(z) mix(vec3(.46),vec3(.8,.59,1.02),fLeaf)*mix(.8,1.,smoothstep(8.,30.,z))*mix(1.,.3,smoothstep(70.,190.,z))\n' + glsl.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('irradiance+=lamp*(', 'irradiance+=lamp*vec3(.58,.46,.6)*('));
type Lod = { value: THREE.Vector4 };

/** Leaves (and small wood that shares their picture), or trunks with their own repeating bark. One material serves all species: switching costs more than drawing. */
function plantMaterial(wood: THREE.MeshStandardMaterialParameters | null, wet: boolean, soft: boolean) {
  const L = leaves(), m = new THREE.MeshStandardMaterial({ roughness: 0.95, ...(wood ?? { map: L.map, side: THREE.DoubleSide, alphaToCoverage: !soft }) }); if (!wood && wet && !soft) keepAlpha(m); if (soft) m.defines!.SOFT = '';
  m.onBeforeCompile = (s) => {
    s.uniforms.airMix = air.airMix; s.uniforms.airSun = air.airSun; s.uniforms.auxMap = { value: L.aux }; s.uniforms.tick = tick; hazeByCorner(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WIND}\n${FLUTTER}\n${VIEW}\nattribute vec4 tint,lod,lie,sunA,sunB; attribute vec3 kin; uniform vec3 airSun[1]; varying vec4 vLeaf,vTint,vLie; varying vec2 vDay; varying vec3 vAt; varying vec4 vSunlit;\n${SUNLIT}`)
      .replace('#include <begin_vertex>', `vec3 ip=instanceMatrix[3].xyz; vec3 transformed=windy(position,normal,ip); float ld=lodD(ip), turn=leaf.w>.5?leaf.y*.96:0.; if((lod.x>0.&&smoothstep(lod.x,lod.y,ld)<=turn)||smoothstep(lod.z,lod.w,ld)>=(leaf.w>.5?turn+.02:.99)) transformed=vec3(0.); vec3 sd=airSun[0]*mat3(instanceMatrix); int sk=int(floor(atan(sd.z,sd.x)*1.2732395+8.5))&7; vDay=vec2(sk<4?sunA[sk]:sunB[sk-4],kin.y); vAt=position*3.4+fract(ip)*40.; vLeaf=vec4(leaf.x,position.y/kin.x,leaf.y,leaf.w); vTint=vec4(tint.rgb*2.,tint.a); vLie=vec4(normalMatrix*(mat3(instanceMatrix)*lie.xyz),lie.w); vSunlit=sunlit((modelMatrix*instanceMatrix*vec4(position,1.)).xyz,vLeaf.y,kin.x*length(instanceMatrix[1].xyz),kin.z*length(instanceMatrix[0].xyz),tint.a);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vLeaf,vTint,vLie; varying vec2 vDay; varying vec3 vAt; varying vec4 vSunlit; uniform sampler2D auxMap;\n${CUT}\n${FLECKS}`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SHADE}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LIGHT}`)
      .replace('#include <map_fragment>', `${wood ? 'vec4 tx=texture2D(map,vMapUv);' : `vec4 tx=texture2D(map,vMapUv,${soft ? '-1.2' : '-.3'}); vec3 fN=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); diffuseColor.a=leafCut(tx.a*(vLeaf.w<.5?1.:smoothstep(.1,.34,abs(dot(fN,normalize(vViewPosition))))),vMapUv*2048.,vLeaf.z*7.31);`}
        vec4 ax=${wood ? 'vec4(.5,.5,1.,0.)' : 'vLeaf.w<.5?vec4(.5,.5,1.,0.):texture2D(auxMap,vMapUv)'}; if(vLeaf.w<.5) tx.rgb=mix(tx.rgb,vec3(dot(tx.rgb,vec3(.3,.6,.1))),vLeaf.z)*(1.-vLeaf.z); diffuseColor.rgb*=tx.rgb*mix(vec3(1.),vTint.rgb,smoothstep(0.,.4,ax.a))*(1.-.28*airMix[0].w); fLeaf=ax.a; diffuseColor.rgb=atNight(diffuseColor.rgb,fLeaf);
        fOcc=vLeaf.x*(1.-vTint.a*(1.-smoothstep(.12,.85,vLeaf.y)))*ax.b; fSun=max(vLeaf.w<.5?vDay.x:flecks(vAt,vDay.x)*mix(1.,ax.b*ax.b,.7),.06*fOcc); deepen(); fThru=glow(diffuseColor.rgb)*fLeaf*vDay.y;`)
      .replace('#include <metalnessmap_fragment>', NO_METAL).replace('#include <lights_fragment_maps>', AMBIENT);
    if (wood) s.fragmentShader = '#define POOL .4\n#define BEAM(z) .46*mix(1.,.3,smoothstep(60.,190.,z))\n' + s.fragmentShader; // bark is rough and stands between other trunks: chalk only in a flashlight picture
    // Each leaf has its own lie on the card; the whole card in turn shares the roundness of the crown
    if (!wood) s.fragmentShader = lampOnLeaves(s.fragmentShader).replace('#include <normal_fragment_begin>', `float faceDirection=1.; vec3 normal=normalize(vNormal); if(vLeaf.w>.5){ vec2 tt=ax.rg*2.-1.; vec3 U=normalize(vLie.xyz),W=cross(fN,U)*vLie.w; normal=normalize(normal*.8+U*tt.x*(gl_FrontFacing?1.:-1.)+W*tt.y+fN*sqrt(max(0.,1.-dot(tt,tt)))*.22); } vec3 nonPerturbedNormal=normal;`);
  };
  m.customProgramCacheKey = () => `plant${wood ? 'W' : 'L'}${soft}`; return m;
}
/** In the wet the picture's alpha says how much a pixel mirrors, and without post-processing it is the page's own, so leaf edges must not write their coverage into it. */
function keepAlpha(m: THREE.Material) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendEquationAlpha = THREE.MaxEquation; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor; }

const VIEWS = 8, CW = 384, CH = 512, STEPS = 3;
/** How the pictures that the suns take of a tree are laid out: so many side by side, so many points wide. */
const TILES = 4, DARK = 512;
/**
 * One kind photographed from eight sides with a private renderer. `map`: which way the surface faces (red, green), square root of its brightness (blue), coverage. At half the size `aux`: hue (red, blue),
 * open sky (green), and leaf, needle or wood (alpha); `high`, `low`: whether each of the eight suns at that height reaches this spot, four to a picture, two rows of pictures.
 */
function photograph(g: Grown): Photo {
  const L = leaves(), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), room = [1, 2].map((k) => darkroom(CW / k, CH / k)), mode = { value: 0 }, r = studio(), to = { value: SUNS.map(() => new THREE.Matrix4()) }, night = new THREE.WebGLRenderTarget(DARK * TILES, DARK * TILES, { depthTexture: new THREE.DepthTexture(DARK * TILES, DARK * TILES) });
  const mat = (map: THREE.Texture, wood: boolean) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map }, aux: { value: L.aux }, mode, wood: { value: wood }, dark: { value: null }, to }, vertexShader: 'attribute vec4 leaf,lie; varying vec2 vUv; varying vec3 vN,vP,vW; varying vec4 vL,vI; void main(){ vUv=uv; vL=leaf; vW=position; vN=normalMatrix*normal; vI=vec4(normalMatrix*lie.xyz,lie.w); vec4 p=modelViewMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*p; }',
    fragmentShader: `uniform sampler2D map,aux,dark; uniform int mode; uniform bool wood; uniform mat4 to[16]; varying vec2 vUv; varying vec3 vN,vP,vW; varying vec4 vL,vI;
      float lit(int i){ vec3 u=(to[i]*vec4(vW,1.)).xyz; return step(u.z-.005,texture2D(dark,(u.xy+vec2(i%${TILES},i/${TILES}))/${TILES}.).r); }
      void main(){ bool leafy=vL.w>.5; vec4 t=texture2D(map,vUv,-1.7); if(!leafy) t.rgb=mix(t.rgb,vec3(dot(t.rgb,vec3(.3,.6,.1))),vL.y)*(1.-vL.y); vec3 fN=normalize(cross(dFdx(vP),dFdy(vP))); if(fN.z<0.) fN=-fN;
        if(!wood&&t.a*(leafy?smoothstep(.04,.22,fN.z):1.)<.45) discard; if(mode<0){ gl_FragColor=vec4(1.); return; }
        vec4 a=leafy?texture2D(aux,vUv):vec4(.5,.5,1.,0.); vec3 n=normalize(vN); if(leafy){ vec2 k=a.rg*2.-1.; vec3 U=normalize(vI.xyz),W=cross(fN,U)*vI.w; n=normalize(n*.8+U*k.x*(gl_FrontFacing?1.:-1.)+W*k.y+fN*sqrt(max(0.,1.-dot(k,k)))*.22); }
        float l=max(dot(t.rgb,vec3(.3,.6,.1)),1e-4); if(mode==0){ gl_FragColor=vec4(n.xy*.5+.5,sqrt(min(l*1.4*mix(.35,1.,a.b),1.)),1.); return; }
        if(mode==1){ float s=0.; for(int i=0;i<16;i++) s+=lit(i)*(i<8?.4:.15); gl_FragColor=vec4(t.r/l*.5,s/4.4,t.b/l*.5,1.); return; } if(mode==2){ gl_FragColor=vec4(a.a,0.,0.,1.); return; }
        int q=(mode-3)*4; gl_FragColor=vec4(lit(q),lit(q+1),lit(q+2),lit(q+3)); }` });
  const leafM = mat(L.map, false), wood = g.wood ? mat(bark(g.bark).map, true) : null, all = wood ? [leafM, wood] : [leafM], W = CW * VIEWS, w2 = CW / 2, h2 = CH / 2, W2 = W / 2, sheets = [new THREE.WebGLRenderTarget(W, CH, { depthBuffer: false }), new THREE.WebGLRenderTarget(W2, h2 * 6, { depthBuffer: false })], ball = Math.hypot(g.h / 2, g.r) * 1.05; scene.add(new THREE.Mesh(g.leafs, leafM)); if (wood) scene.add(new THREE.Mesh(g.wood!, wood));
  // First as each sun sees it: what a sun does not see lies in the shade of the crown
  mode.value = -1; cam.left = cam.bottom = -ball; cam.right = cam.top = ball; cam.near = 0; cam.far = ball * 2; cam.updateProjectionMatrix(); night.scissorTest = true;
  SUNS.forEach((d, i) => { cam.position.copy(d).multiplyScalar(ball).setY(d.y * ball + g.h / 2); cam.lookAt(0, g.h / 2, 0); cam.updateMatrixWorld(); night.viewport.set((i % TILES) * DARK, Math.floor(i / TILES) * DARK, DARK, DARK); night.scissor.copy(night.viewport); r.setRenderTarget(night); r.render(scene, cam); to.value[i].makeTranslation(0.5, 0.5, 0.5).multiply(M4.makeScale(0.5, 0.5, 0.5)).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); });
  for (const m of all) m.uniforms.dark.value = night.depthTexture; const e = g.r * 1.12; cam.left = -e; cam.right = e; cam.bottom = 0; cam.top = g.h * 1.04; cam.near = 0.1; cam.far = 80; cam.updateProjectionMatrix();
  for (let i = 0; i < VIEWS; i++) { const a = (i / VIEWS) * Math.PI * 2; cam.position.set(Math.sin(a) * 40, 0, Math.cos(a) * 40); cam.lookAt(0, 0, 0); room[0].take(scene, cam, sheets[0], i * CW, (mode.value = 0), 1.2); for (let m = 1; m < 7; m++) { mode.value = m; room[1].take(scene, cam, sheets[1], i * w2, (m - 1) * h2); } }
  const [A, B] = sheets.map((t) => { const d = new Uint8Array(t.width * t.height * 4); r.readRenderTargetPixels(t, 0, 0, t.width, t.height, d); t.dispose(); return d; }), size = W2 * h2 * 4, aux = B.slice(0, size), leaf = B.subarray(size, size * 2), day = B.slice(size * 2); night.dispose(); night.depthTexture!.dispose(); all.forEach((m) => m.dispose());
  // Averages with an empty background back to what the tree itself has; the empty part takes the mean, so that smaller versions stay clean
  const n = size / 4, sum = new Float64Array(20), curve = Uint8Array.from({ length: 256 }, (_, i) => { const v = clamp((i / 255) * 1.3 - 0.15, 0, 1); return 255 * v * v * (3 - 2 * v); }); let k0 = 0; for (let i = 0; i < n; i++) { const c = aux[i * 4 + 3]; if (!c) continue; k0++; for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) { const o = p * size + i * 4 + q; sum[p * 4 + q] += day[o] = curve[Math.min(255, (day[o] * 255) / c) | 0]; } leaf[i * 4 + 3] = Math.min(255, (leaf[i * 4] * 255) / c); sum[16] += leaf[i * 4 + 3]; }
  const none = Uint8Array.from(sum, (v) => v / Math.max(1, k0)); for (let i = 0; i < n; i++) if (!aux[i * 4 + 3]) { for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) day[p * size + i * 4 + q] = none[p * 4 + q]; leaf[i * 4 + 3] = none[16]; }
  for (let i = 0; i < VIEWS; i++) { bleed(A, CW, CH, i * CW, W); bleed(aux, w2, h2, i * w2, W2); } for (let q = 3; q < size; q += 4) aux[q] = leaf[q];
  const far = Array.from({ length: CH }, (_, y) => { let m = 0; for (let x = 0; x < W; x++) if (A[(y * W + x) * 4 + 3] > 24) m = Math.max(m, Math.abs(((x % CW) + 0.5) / CW * 2 - 1)); return Math.min(1, m + 0.03); }), wide = Array.from({ length: STEPS + 1 }, (_, i) => far[Math.min(CH - 1, Math.round((i / STEPS) * CH))]);
  for (let k = 0; k < 4; k++) far.forEach((m, y) => { const t = (y / CH) * STEPS, i = Math.floor(t), f = t - i, lack = m - (wide[i] * (1 - f) + wide[i + 1] * f); if (lack > 0) { wide[i] = Math.min(1, wide[i] + lack * (k > 2 ? 1 : 1.3 * (1 - f))); wide[i + 1] = Math.min(1, wide[i + 1] + lack * (k > 2 ? 1 : 1.3 * f)); } });
  const T = (d: Uint8Array, w: number) => { const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, w, d.length / w / 4, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t; };
  return { map: T(A, W), aux: T(aux, W2), high: T(day.slice(0, size * 2), W2), low: T(day.slice(size * 2), W2), wide };
}

/** At most this many kinds on one track. Written into the shaders, unlike the number there are, so that every track can use the same programs. */
const ROWS = 12;
/** Turns a flat picture to the camera (or to the sun, for shadows) and picks the two nearest of its eight views. */
const CARD = /* glsl */ `
attribute vec4 iA,iB; uniform float wide[${ROWS * (STEPS + 1)}]; varying vec2 vQ; varying vec3 vSee;
vec3 cardAt(vec3 c,vec2 dir,vec2 q){ q.x*=wide[int(iB.w*${STEPS + 1}.+q.y*${STEPS}.+.5)]; vQ=vec2(q.x*.5+.5,q.y); float a=atan(dir.x,dir.y)-iB.x; vSee=vec3(fract(a/6.2831853)*${VIEWS}.,iB.w,0.); return c+vec3(dir.y,0.,-dir.x)*q.x*iB.y+vec3(0.,q.y*iB.z,0.); }`;
const PICK = /* glsl */ `varying vec2 vQ; varying vec3 vSee; uniform float rows; vec2 cellUv(float v){ return vec2((mod(v,${VIEWS}.)+clamp(vQ.x,.01,.99))/${VIEWS}.,(vSee.y+clamp(vQ.y,.005,.995))/rows); }`;
type Atlas = ReturnType<typeof photos>;
const shape = (at: Atlas) => ({ rows: { value: at.wide.length / (STEPS + 1) }, wide: { value: Array.from({ length: ROWS * (STEPS + 1) }, (_, i) => at.wide[i] ?? 0) } });
function farMaterial(at: Atlas, lod: Lod, wet: boolean, soft: boolean) {
  const m = new THREE.MeshStandardMaterial({ map: at.map, roughness: 0.85, alphaToCoverage: !soft }); if (wet && !soft) keepAlpha(m); if (soft) m.defines!.SOFT = '';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { airMix: air.airMix, airSun: air.airSun, lod, tick, auxMap: { value: at.aux }, sunMap: { value: at.sun }, ...shape(at) }); hazeByCorner(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${CARD}\n${VIEW}\nattribute vec4 tint; uniform vec4 lod,airMix[1]; uniform vec3 airSun[1]; varying vec4 vTint,vR,vSunlit,vTo; varying vec3 vF; varying float vShare;\n${SUNLIT}`)
      .replace('#include <begin_vertex>', `vec3 c0=(modelMatrix*vec4(iA.xyz,1.)).xyz; float ld=lodD(c0); float on=smoothstep(lod.x,lod.y,ld), thin=smoothstep(lod.z,lod.z*3.,ld)*step(.4,tint.a)*.6, rest=smoothstep(thin-.08,thin,fract(iA.x*3.7+iA.z*7.3)+1e-4); vShare=on*rest; /* far off, some trees of a wood stand for all */ vTint=vec4(tint.rgb*2.,tint.a); vec2 dir=normalize(cameraPosition.xz-c0.xz); vR=vec4((viewMatrix*vec4(dir.y,0.,-dir.x,0.)).xyz,iA.w); vF=(viewMatrix*vec4(dir.x,0.,dir.y,0.)).xyz; vTo=vec4(floor(iA.w),fract(iA.w),0.,fract(iA.x*.37+iA.z*.73));
      vec3 at=vShare<=0.?c0:cardAt(c0,dir,position.xy),transformed=at-modelMatrix[3].xyz; vSunlit=vShare<=0.?vec4(1.):sunlit(mix(at,vec3(c0.x,at.y,c0.z),.3),position.y,iB.z,iB.y,tint.a);`);
    s.fragmentShader = lampOnLeaves(s.fragmentShader).replace('#include <common>', `#include <common>\n${PICK} varying vec4 vTint,vR,vSunlit,vTo; varying vec3 vF; varying float vShare; uniform sampler2D auxMap,sunMap;\n${CUT}\n${PATCHY}`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SHADE}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LIGHT}`)
      .replace('#include <map_fragment>', `vec2 px=vQ*vec2(${CW}.,${CH}.),in1=1./vec2(${CW * VIEWS}.,${CH}.*rows),gx=dFdx(px)*in1,gy=dFdy(px)*in1;
        #ifdef SOFT
          px*=6.; gx*=.35; gy*=.35; /* a photograph has soft edges already, and its gaps are smaller than a point */ float turn=smoothstep(.44,.56,fract(vSee.x)),patch_=vShare<1.||(turn>0.&&turn<1.)?patchy(vQ*vec2(9.,13.)+vTo.w*50.):.5; // the next of the eight views takes over in patches as well
        #else
          float turn=fract(vSee.x),patch_=.5; // at once: here nothing would smooth the patches
        #endif
        if(patch_>vShare) discard;
        vec2 uv=cellUv(floor(vSee.x)+step(patch_,turn)); vec4 tx=textureGrad(map,uv,gx,gy); diffuseColor.a=leafCut(tx.a,px,vTo.w); vec4 ax=textureGrad(auxMap,uv,gx,gy); float sk=floor(vTo.x+.5),second=step(3.5,sk); vec4 day=textureGrad(sunMap,vec2(uv.x,uv.y+(second-clamp(vQ.y,.005,.995))*.5/rows),gx*vec2(1.,.5),gy*vec2(1.,.5)); sk-=second*4.; fLeaf=ax.a; diffuseColor.rgb=2.*vec3(ax.r,(.5-.3*ax.r-.1*ax.b)/.6,ax.b)*(tx.b*tx.b*.715)*mix(vec3(1.),vTint.rgb,smoothstep(0.,.4,ax.a))*(1.-.28*airMix[0].w); diffuseColor.rgb=atNight(diffuseColor.rgb,fLeaf);
        fOcc=ax.g*(1.-vTint.a*(1.-smoothstep(.12,.85,vQ.y))); fSun=max(sk<.5?day.r:sk<1.5?day.g:sk<2.5?day.b:day.a,.06*fOcc); deepen(); fThru=glow(diffuseColor.rgb)*fLeaf*vTo.y;`)
      .replace('#include <normal_fragment_begin>', `float faceDirection=1.; vec2 nn=tx.rg*2.-1.; vec3 normal=normalize(vR.xyz*nn.x+viewMatrix[1].xyz*nn.y+vF*sqrt(max(.05,1.-dot(nn,nn)))); vec3 nonPerturbedNormal=normal;`)
      .replace('#include <metalnessmap_fragment>', NO_METAL).replace('#include <lights_fragment_maps>', AMBIENT);
  };
  m.customProgramCacheKey = () => `plantFar${soft}`; return m;
}

/** Triangles that the models of trees may add to a view, near and middle version, by quality. */
const SPEND = [[0, 0], [0, 85e3], [135e3, 125e3]];
/** Sets how far off trees are still drawn as models: as far as the triangles last at all but a few places of this track, so much further on open land than in a forest. */
function reach(kinds: Kind[], grown: Grown[], plants: Plant[], out: Outlook, level: number) {
  const N = 34, STEP = 4, size = (g: THREE.BufferGeometry | null) => (g ? g.index!.count / 3 : 0), cost = grown.map((g) => [size(g.leafs) + size(g.wood), size(g.mid)]), sums = out.eyes.filter((_, i) => i % 2 === 0).map(([x, , z]) => {
    const s = [new Float64Array(N), new Float64Array(N)]; for (const p of plants) { if (!kinds[p.kind].far) continue; const d = Math.hypot(p.x - x, p.z - z), i = Math.floor((d * 0.82) / STEP); if (i < N) { s[0][i] += cost[p.kind][0]; s[1][i] += cost[p.kind][1]; } } return s; });
  // A view holds three tenths of what stands all round
  const fits = (v: 0 | 1, from: number) => { let i = Math.floor(from / STEP); const run = sums.map(() => 0); for (; i < N; i++) { let over = 0; sums.forEach((s, e) => { run[e] += s[v][i] * 0.3; if (run[e] > SPEND[level][v]) over++; }); if (over > sums.length * 0.08) break; } return i * STEP; };
  const near = level > 1 ? Math.min(44, Math.max(17, fits(0, 0))) : 0, mid = Math.min(110, Math.max(near + 14, 30, fits(1, near))); for (const k of kinds) if (k.far) { k.near = near; k.mid = mid; }
}

interface List { mesh: THREE.InstancedMesh; tint: THREE.InstancedBufferAttribute; n: number }
const CELLM = 48, BOX = 180;
export class Flora extends THREE.Object3D {
  readonly isLOD = true; readonly autoUpdate = true; // three.js calls update(camera) on such objects before it draws them, for each camera
  private mats: Float32Array; private tints: Uint8Array; private cells: { x: number; z: number; y: number; /** of a ball round all of its plants */ r: number; ids: Int32Array }[] = []; private order = new Float64Array(8192); /** what casts shadows, by how close its shadow comes */ private castAt = new Float64Array(4000); private kindAt: Uint8Array; private tallest = 0; private rad: Float32Array; private high: Float32Array; private lists: { near: List | null; wood: List | null; mid: List }[] = []; private each: List[] = []; private cards: { g: THREE.InstancedBufferGeometry; a: THREE.InstancedBufferAttribute; b: THREE.InstancedBufferAttribute } | null = null; private boxes: { mesh: THREE.Mesh; sides: THREE.InstancedBufferGeometry[]; /** can be seen from each eye */ seen: Uint8Array }[] = []; private cardN = 0; private farFrom = new THREE.Vector4(); private cardsFrom = 0; private thinFrom = 0; private last = new THREE.Matrix4().makeScale(0, 0, 0); private shadowFar: number; private reach: number; private A: Float32Array; private B: Float32Array;
  constructor(S: Stage, private kinds: Kind[], plants: Plant[], private sun: THREE.Vector3, private out: Outlook = { eyes: [], sees: () => true }) {
    super(); leaves(kinds.flatMap((k) => cellsOf(k.species))); const grown = kinds.map((k) => keep(`nature:grown:${k.species}${k.variant}`, () => grow(k.species, k.variant))), n = plants.length, wet = S.weather === 'wet' || !S.q.post, farK = kinds.map((k, i) => ({ k, i })).filter(({ k }) => k.far), row = new Map(farK.map(({ i }, r) => [i, r])), own = <T extends { dispose(): void }>(d: T) => { S.disposables.push(d); return d; };
    this.mats = new Float32Array(n * 16); this.tints = new Uint8Array(n * 4); this.kindAt = Uint8Array.from(plants, (p) => p.kind); this.rad = new Float32Array(n); this.high = new Float32Array(n); this.A = new Float32Array(n * 4); this.B = new Float32Array(n * 4);
    const low = sun.y < 0.45, count = kinds.map(() => 0), byCell = new Map<string, number[]>(), byBox = new Map<string, number[]>();
    plants.forEach((p, i) => {
      const g = grown[p.kind], slot = Math.floor((p.yaw / TAU) * 8 + 64) % 8, yaw = (slot / 8) * TAU - Math.atan2(sun.z, sun.x) /* turned so that the sun is one of SUNS to it */, c = Math.cos(yaw) * p.s, s = Math.sin(yaw) * p.s, q = i * 16; this.mats.set([c, 0, -s, 0, 0, p.s * p.sy, 0, 0, s, 0, c, 0, p.x, p.y, p.z, 1], q); this.tints.set([p.r * 127, p.g * 127, p.b * 127, p.shade * 255].map((v) => Math.min(255, Math.max(0, v))), i * 4); this.high[i] = g.h * p.s * p.sy; this.tallest = Math.max(this.tallest, this.high[i]); this.rad[i] = Math.hypot(this.high[i] / 2, g.r * p.s); count[p.kind]++;
      this.A.set([p.x, p.y, p.z, slot + Math.min(kinds[p.kind].thru, 0.99)], q / 4); this.B.set([yaw, g.r * 1.12 * p.s, g.h * 1.04 * p.s * p.sy, row.get(p.kind) ?? 0], q / 4);
      const put = (m: Map<string, number[]>, size: number) => { const k = `${Math.floor(p.x / size)},${Math.floor(p.z / size)}`; (m.get(k) ?? m.set(k, []).get(k)!).push(i); }; put(byCell, CELLM); if (row.has(p.kind)) put(byBox, BOX);
    });
    for (const [k, ids] of byCell) { const [a, b] = k.split(',').map(Number); const x = (a + 0.5) * CELLM, z = (b + 0.5) * CELLM, y = ids.reduce((s, i) => s + plants[i].y + this.high[i] / 2, 0) / ids.length; this.cells.push({ x, z, y, r: Math.max(...ids.map((i) => Math.hypot(plants[i].x - x, plants[i].y + this.high[i] / 2 - y, plants[i].z - z) + this.rad[i])), ids: Int32Array.from(ids) }); }
    const cap = (n2: number) => Math.max(1, n2), list = (g0: THREE.BufferGeometry, m: THREE.Material, size: number, lod: THREE.Vector4, k: [number, number, number]): List => {
      const g = own(new THREE.BufferGeometry()); g.setIndex(g0.index); for (const a of ['position', 'normal', 'uv', 'leaf', 'lie']) g.setAttribute(a, g0.getAttribute(a)); for (const i of [0, 1]) g.setAttribute(i ? 'sunB' : 'sunA', g0.getAttribute((low ? 'low' : 'high') + i)); const tint = new THREE.InstancedBufferAttribute(new Uint8Array(size * 4), 4, true); tint.setUsage(THREE.DynamicDrawUsage); g.setAttribute('tint', tint);
      const same = (a: number[]) => new THREE.InstancedBufferAttribute(new Float32Array(a), a.length, false, 1e6); g.setAttribute('lod', same(lod.toArray())); g.setAttribute('kin', same(k)); // one value for all: height of the plant and light through its leaves
      const mesh = new THREE.InstancedMesh(g, m, size); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 1; mesh.receiveShadow = true; /* drawn after the solid scene, which hides much of it */ this.add(mesh); const l = { mesh, tint, n: 0 }; this.each.push(l); return l;
    };
    if (S.q.level && out.eyes.length) reach(kinds, grown, plants, out, S.q.level); this.reach = Math.max(...kinds.map((k) => k.mid));
    const smooth = S.q.post, leafM = own(plantMaterial(null, wet, smooth)), woods = new Map<string, THREE.Material>();
    kinds.forEach((k, i) => {
      const g = grown[i], total = cap(count[i]), from = (d: number) => d * (1 - FADE), half = (d: number) => d * (1 - FADE / 2), plain = S.q.level === 0 || !k.near;
      const near = new THREE.Vector4(-1, -1, half(k.near), k.near), mid = new THREE.Vector4(plain ? -1 : from(k.near), half(k.near), half(k.mid), k.mid);
      const b = bark(g.bark), kin: [number, number, number] = [g.h, k.thru, g.r], W = plain || !g.wood ? null : list(g.wood, woods.get(g.bark) ?? woods.set(g.bark, own(plantMaterial({ map: b.map, normalMap: b.normalMap }, wet, smooth))).get(g.bark)!, Math.min(total, 400), near, kin), Nn = plain ? null : list(g.leafs, leafM, Math.min(total, 400), near, kin), Mm = list(g.mid, leafM, Math.min(total, 2400), mid, kin);
      this.lists.push({ near: Nn, wood: W, mid: Mm });
    });
    if (farK.length) {
      const at = photos(farK.map(({ k }) => k), low, (k) => photograph(grown[kinds.indexOf(k as Kind)])), quad = own(new THREE.PlaneGeometry(2, 1, 1, STEPS)); quad.translate(0, 0.5, 0); const M = Math.max(...farK.map(({ k }) => k.mid)), m = own(farMaterial(at, { value: this.farFrom }, wet, smooth)); this.cardsFrom = M * (1 - FADE);
      for (const [k, ids] of byBox) {
        const [a, b] = k.split(',').map(Number), cx = (a + 0.5) * BOX, cz = (b + 0.5) * BOX; let y0 = 1e9, y1 = -1e9; for (const i of ids) { y0 = Math.min(y0, plants[i].y); y1 = Math.max(y1, plants[i].y + this.high[i]); }
        // The same trees listed from each of four sides, so that they can always be drawn front to back: most of a wood is hidden behind its edge
        const near = (o: 0 | 2) => Float64Array.from(ids, (i) => Math.round((1e4 - this.A[i * 4 + o]) * 16) * 1048576 + i).sort(), byX = near(0), byZ = near(2), sides = [byZ, byX, byZ.slice().reverse(), byX.slice().reverse()].map((list) => {
          const g = own(new THREE.InstancedBufferGeometry()), A = new Float32Array(ids.length * 4), B = new Float32Array(ids.length * 4), T = new Uint8Array(ids.length * 4); for (let j = 0; j < list.length; j++) { const i = (list[j] % 1048576) * 4, o = j * 4; for (let c = 0; c < 4; c++) { A[o + c] = this.A[i + c]; B[o + c] = this.B[i + c]; T[o + c] = this.tints[i + c]; } A[o] -= cx; A[o + 2] -= cz; }
          g.setIndex(quad.index); g.setAttribute('position', quad.attributes.position); g.setAttribute('normal', quad.attributes.normal); g.setAttribute('uv', quad.attributes.uv); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('tint', new THREE.InstancedBufferAttribute(T, 4, true)); g.instanceCount = ids.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (y0 + y1) / 2, 0), Math.hypot(BOX * 0.72, (y1 - y0) / 2 + 8)); return g;
        });
        const q = new THREE.Mesh(sides[0], m); q.position.set(cx, 0, cz); q.renderOrder = 2; q.receiveShadow = true; this.add(q);
        // From where is anything in this square visible? A few of its trees, the highest among them, answer for all, and each place answers for its neighbours too
        const seen = new Uint8Array(out.eyes.length), top = [...ids].sort((i, j) => plants[j].y + this.high[j] - plants[i].y - this.high[i]), ask = [...top.slice(0, 3), ...top.filter((_, i) => i > 2 && i % Math.ceil(top.length / 4) === 0)], E = seen.length;
        for (let e = 0; e < E; e += 3) if (ask.some((i) => out.sees(e, plants[i]))) for (const d of [-3, -2, -1, 0, 1, 2, 3]) seen[(e + d + E) % E] = 1; this.boxes.push({ mesh: q, sides, seen });
      }
      if (S.q.shadows && sun.y > 0.05) { // a tree casts the shadow of its picture turned to the sun, and of its crown laid flat for when the sun stands high
        const g = own(new THREE.InstancedBufferGeometry()), size = Math.min(n, 4000), a = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); const k = quad.attributes.position.count; g.setIndex([...Array.from(quad.index!.array), ...(sun.y > 0.4 ? [k, k + 2, k + 1, k + 2, k + 3, k + 1] : [])]); g.setAttribute('position', new THREE.Float32BufferAttribute([...quad.attributes.position.array, -1, 1, 1, 1, 1, 1, -1, 0, 1, 1, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([...quad.attributes.uv.array, 0, 1, 1, 1, 0, 0, 1, 0], 2)); g.setAttribute('iA', a); g.setAttribute('iB', b); g.instanceCount = 0;
        const q = new THREE.Mesh(g, own(new THREE.MeshBasicMaterial({ map: at.map, alphaTest: 0.35, side: THREE.DoubleSide, colorWrite: false, depthWrite: false }))), dm = own(new THREE.MeshDepthMaterial()), sd = new THREE.Vector2(sun.x, sun.z).normalize(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); q.castShadow = true; q.customDepthMaterial = dm;
        dm.onBeforeCompile = (s) => { s.uniforms.sd = { value: sd }; Object.assign(s.uniforms, shape(at)); s.uniforms.airMix = air.airMix; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WIND}\n${CARD}\nuniform vec2 sd;`).replace('#include <begin_vertex>', 'vec3 transformed=cardAt(iA.xyz,sd,position.xy); if(position.z>.5){ transformed=iA.xyz+(vec3(sd.y,0.,-sd.x)*position.x+vec3(sd.x,0.,sd.y)*(position.y*2.-1.))*iB.y*.86+vec3(0.,iB.z*.6,0.); vQ.x=position.x*.5+.5; vQ.y=.36+position.y*.62; } transformed.xz+=sway(transformed.y-iA.y,iA.xyz);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PICK}`).replace('#include <map_fragment>', 'diffuseColor.a=texture2D(map,cellUv(floor(vSee.x+.5))).a;'); }; dm.customProgramCacheKey = () => 'plantCardShadow';
        // Only trees whose shade can fall into the part of the view this shadow picture is for
        q.onBeforeShadow = (_r, _o, _c, to) => { const end = ((to as THREE.OrthographicCamera).right * 2.2 + 6) * 1048576; let a = 0, b = this.cardN; while (a < b) { const m = (a + b) >> 1; if (this.castAt[m] < end) a = m + 1; else b = m; } g.instanceCount = a; }; q.onAfterShadow = () => { g.instanceCount = 0; }; this.cards = { g, a, b }; this.add(q);
      }
    }
    this.shadowFar = S.q.shadowFar; this.thinFrom = Math.max(this.reach * 1.2, [70, 100, 400][S.q.level]);
  }
  update(cam: THREE.Camera) {
    const e = cam.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], k = zoom(cam), reach = this.reach / k; FR.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const sun = this.sun, sl = 1 / Math.max(sun.y, 0.12), sf = this.shadowFar, pj = cam.projectionMatrix.elements;
    let eye = -1, best = 55 * 55; this.out.eyes.forEach(([x, y, z], e) => { const d = (x - cx) ** 2 + (z - cz) ** 2; if (d < best && cy < y + 9) { best = d; eye = e; } }); // away from the track, or high above it, everything is drawn
    for (const { mesh: q, sides, seen } of this.boxes) { q.visible = eye < 0 || seen[eye] === 1; const dx = cx - q.position.x, dz = cz - q.position.z; q.geometry = sides[Math.abs(dz) > Math.abs(dx) ? (dz > 0 ? 0 : 2) : dx > 0 ? 1 : 3]; }
    if (pj[5] < 0) { for (const q of this.each) q.mesh.count = 0; this.farFrom.set(-2, -1, 1e5, 0); return; } // one side of the small mirror picture for car paint (such cameras are upside down): flat trees will do
    tick.value = (tick.value + 0.618034) % 1;
    this.farFrom.set(this.cardsFrom, this.cardsFrom * (1 + FADE / 2), this.thinFrom, 0);
    // What casts shadows is listed a little too generously, and only again once the view has moved
    const L = this.last.elements, renew = !!this.cards && (Math.hypot(L[12] - cx, L[13] - cy, L[14] - cz) > 5 || L[8] * e[8] + L[9] * e[9] + L[10] * e[10] < 0.996 || Math.abs(L[3] - pj[5]) > 0.1); if (renew) { this.last.copy(cam.matrixWorld); L[3] = pj[5]; this.cardN = 0; } // (slot 3 of the matrix is free)
    for (const q of this.each) q.n = 0;
    const A = this.A, order = this.order; let m = 0;
    for (const c of this.cells) {
      // Whole cells first: near enough to be drawn as a model, or to throw a shadow into the view?
      const far = Math.hypot(c.x - cx, c.y - cy, c.z - cz) - c.r; SP.center.set(c.x, c.y, c.z); SP.radius = c.r; const view = FR.intersectsSphere(SP), show = view && far < reach; let shade = renew && far < sf + 40; if (shade && !view) { const len = Math.min(this.tallest * sl, 130); SP.center.set(c.x - sun.x * len * 0.5, c.y, c.z - sun.z * len * 0.5); SP.radius = c.r + len * 0.5 + 45; shade = FR.intersectsSphere(SP); } if (!show && !shade) continue;
      for (const i of c.ids) {
        const o = i * 4, x = A[o], y = A[o + 1], z = A[o + 2], h = this.high[i], d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy) + (z - cz) * (z - cz)), p = this.kindAt[i], K = this.kinds[p]; let seen = false;
        if (view) { SP.center.set(x, y + h / 2, z); SP.radius = this.rad[i]; seen = FR.intersectsSphere(SP); if (seen && d * k < K.mid && m < order.length) order[m++] = Math.floor(d * k * 32) * 1048576 + i; }
        if (shade && K.shadow && d < (this.tints[o + 3] > 135 ? 75 : sf + 40)) { // deep inside a wood nobody sees the shadows
          let hit = seen; if (!hit) { const len = Math.min(h * sl, 130); SP.center.set(x - sun.x * len * 0.5, y + h * 0.25, z - sun.z * len * 0.5); SP.radius = len * 0.5 + this.rad[i] * 0.6 + (d < 50 ? 15 : 45); hit = FR.intersectsSphere(SP); } if (hit && this.cardN < this.castAt.length) { const fall = Math.max(h, y + h - cy + 8) * sl /* a tree up a slope throws its shade further */, ex = -sun.x * fall, ez = -sun.z * fall, f = THREE.MathUtils.clamp(((cx - x) * ex + (cz - z) * ez) / (ex * ex + ez * ez + 1e-6), 0, 1); this.castAt[this.cardN++] = Math.floor(Math.max(0, Math.hypot(x + ex * f - cx, z + ez * f - cz) - this.B[o + 1])) * 1048576 + i; } }
      }
    }
    order.subarray(0, m).sort(); // nearest first, so crowns behind others cost little
    for (let q = 0; q < m; q++) { const i = order[q] % 1048576, d = Math.floor(order[q] / 1048576) / 32, K = this.kinds[this.kindAt[i]], l = this.lists[this.kindAt[i]]; if (l.near && d < K.near) { this.put(l.near, i); if (l.wood) this.put(l.wood, i); } if (!l.near || d > K.near * (1 - FADE)) this.put(l.mid, i); }
    for (const q of this.each) { q.mesh.count = q.n; if (q.n) { const m = q.mesh.instanceMatrix; m.clearUpdateRanges(); m.addUpdateRange(0, q.n * 16); m.needsUpdate = true; q.tint.clearUpdateRanges(); q.tint.addUpdateRange(0, q.n * 4); q.tint.needsUpdate = true; } }
    if (this.cards && renew) { const l = this.castAt.subarray(0, this.cardN).sort(), { a, b } = this.cards, X = a.array as Float32Array, Y = b.array as Float32Array; for (let q = 0; q < l.length; q++) { const i = (l[q] % 1048576) * 4, o = q * 4; for (let c = 0; c < 4; c++) { X[o + c] = A[i + c]; Y[o + c] = this.B[i + c]; } } }
    if (this.cards && renew) for (const a of [this.cards.a, this.cards.b]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.cardN * 4); a.needsUpdate = true; }
  }
  private put(l: List, i: number) { const a = l.mesh.instanceMatrix.array as Float32Array; if ((l.n + 1) * 16 > a.length) return; const o = l.n * 16, q = i * 16, m = this.mats; for (let c = 0; c < 16; c++) a[o + c] = m[q + c]; const t = l.tint.array as Uint8Array; for (let c = 0; c < 4; c++) t[l.n * 4 + c] = this.tints[i * 4 + c]; l.n++; }
}
const FR = new THREE.Frustum(), M4 = new THREE.Matrix4(), SP = new THREE.Sphere();
