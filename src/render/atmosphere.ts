import * as THREE from 'three';
import { installSunShadow } from './lightShadow';

/**
 * Shader features shared by every material in a race: haze that takes the colour of the sky behind it, light from trackside
 * lamps and from headlights, smooth sun shadows, and one filmic tone curve. They are patched into three.js's own shader chunks,
 * so ordinary MeshStandardMaterials get them without any set-up. Values live in `air` and may change at any time.
 */
// three.js gives each material its own copy of the vectors and pictures in its uniforms, also of those in arrays. Without their type mark
// they are passed on as they are, so one change reaches every material.
const live = <T extends object>(v: T, mark: keyof T & string) => Object.defineProperty(v, mark, { value: false, configurable: true });
const vec4 = (x = 0, y = 0) => live(new THREE.Vector4(x, y, 0, 0), 'isVector4');
const half = (w: number, h: number) => { const t = new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return live(t, 'isTexture'); };
/** Headlight pairs that light the scene at the same time. */
export const BEAMS = 5;
/** Street lamps and signs looked at one by one. */
export const NEAR_LAMPS = 4;
const SKYLIGHT = half(1, 1), COVER = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: false });
// Each value sits in an array, which is the form three.js passes on untouched.
export const air = {
  /** Direction to the sun (or moon). */ airSun: { value: [live(new THREE.Vector3(0, 1, 0), 'isVector3')] },
  /** Sky colours all round the horizon, see Sky; at night also the light of the lamps (lampMap is the same picture), because one material can read sixteen pictures at most. ringAt: x, y scale and start of the ring across, z, w: up. */ airRing: { value: [SKYLIGHT as THREE.Texture] }, ringAt: { value: [vec4()] },
  /** Colour and strength of the light that open sky throws on things (not what they mirror), w: how much of the sky's own blue is left in it. */ airFill: { value: [live(new THREE.Vector4(1, 1, 1, 1), 'isVector4')] },
  /** What sunlit ground throws back. */ airBounce: { value: [live(new THREE.Vector3(), 'isVector3')] },
  /** x: height above which haze thins out, y: how fast, z: seconds, w: wetness 0..1 */ airMix: { value: [vec4(0, 0.009)] },
  /** Shade of the clouds that drifts over the land. x, z: how far it has drifted, m; strength 0..1; then how far it falls sideways per metre of height. */ airCloud: { value: [vec4(), vec4()] },
  /** Lamp light on the ground seen from above (alpha: height of the lamp heads); rect = x0, z0, 1/width, 1/depth (0 = no lamps). */ lampMap: { value: [SKYLIGHT as THREE.Texture] }, lampRect: { value: [vec4()] },
  /** Seen from above: share of the sky that is open, height of the ground, how high the things that hide the sky reach, see lightCover. Rect as for the lamps (0 = none). */ coverMap: { value: [live(COVER.texture, 'isTexture')] }, coverRect: { value: [vec4()] }, cover: COVER,
  /** The lamps and signs that count most round the camera, two items each: place + reach, colour times strength. For what a smooth car body mirrors, and for light that falls into a cabin (see aimLamps). */ airLamp: { value: Array.from({ length: NEAR_LAMPS * 2 }, () => vec4()) },
  /** Headlights, two items each: middle between the lamps + half their distance, direction + strength. beamN: how many are lit, how many of them shine back from glossy things too, number of the frame (turns the noise of soft shadows). */ airBeam: { value: Array.from({ length: BEAMS * 2 }, () => vec4()) }, beamN: { value: [vec4()] },
};
const PICTURE = '\n#ifndef SKYLIGHT\n#define SKYLIGHT 1\nuniform sampler2D airRing[1]; uniform vec4 ringAt[1];\n#endif\n', DECL = `uniform vec3 airSun[1]; uniform vec4 airMix[1]; ${PICTURE}`;

/**
 * Photographic curve. The middle has the slope of a good camera picture, shadows run into true black along a power, highlights roll off over five stops
 * to white (shape after T. Lottes). It works on slightly mixed colours, so strong lights bleach the way film does instead of turning neon, red ones least. Linear in, linear display out.
 */
const CURVE = { slope: 1.62, end: 0.95, white: 10, mid: 0.18, out: 0.178 };
const [filmB, filmC] = ((q) => { const a = q.slope, k = a * q.end, W = q.white ** k, M = q.mid ** k, w = q.white ** a, m = q.mid ** a, n = (W - M) * q.out; return [(w * q.out - m) / n, (W * m - w * M * q.out) / n]; })(CURVE), F = (x: number) => x.toFixed(6);
export const FILM = /* glsl */ `
vec3 filmCurve(vec3 c){
  const mat3 A=mat3(.8824,.0312,.03,.0882,.9375,.1,.0294,.0312,.87), B=mat3(1.1382,-.0368,-.035,-.1034,1.0741,-.1199,-.0348,-.0373,1.1549);
  c=pow(max(A*max(c,0.),1e-6),vec3(${F(CURVE.slope)})); c/=pow(c,vec3(${F(CURVE.end)}))*${F(filmB)}+${F(filmC)};
  return clamp(B*min(c,1.),0.,1.);
}`;

const HAZE = /* glsl */ `
  uniform vec3 fogColor;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
  float airTurn(vec2 d){ vec2 a=abs(d); float t=min(a.x,a.y)/max(max(a.x,a.y),1e-6),s=t*t,r=((-.0464964749*s+.15931422)*s-.327622764)*s*t+t; r=a.y>a.x?1.5707963-r:r; r=d.x<0.?3.1415927-r:r; return d.y<0.?-r:r; } // atan, close enough for haze and far cheaper
  vec4 airHaze(vec3 vp){
    #ifdef FOG_EXP2
      // Thickness of the haze between eye and point, thinner with height; the last stretch before the end of the world always closes
      vec3 w=(vec4(vp,0.)*viewMatrix).xyz; float d=length(w),y0=max(cameraPosition.y-airMix[0].x,0.)*airMix[0].y,dy=w.y*airMix[0].y,a=exp(-y0)*(abs(dy)>.001?(1.-exp(-clamp(dy,-8.,30.)))/dy:1.);
      float f=1.-exp(-fogDensity*d*a),end=smoothstep(3500.,4050.,d); f=max(f,end); w/=max(d,1e-3);
      // Thin haze close by is partly in shade itself, so it does not glow like the sky round the sun
      return vec4(mix(fogColor,texture2D(airRing[0],vec2(fract(airTurn(w.xz)*.1591549)*ringAt[0].x+ringAt[0].y,ringAt[0].w+ringAt[0].z*max(sqrt(clamp(w.y*2.,0.,mix(.05,1.,end))),.021))).rgb,.25+.75*f),f);
    #else
      return vec4(fogColor,smoothstep(fogNear,fogFar,-vp.z));
    #endif
  }`;
/** Haze worked out at the corners only: for small things in great number, across which it hardly changes. */
export function hazeByCorner(s: { vertexShader: string; fragmentShader: string }) {
  s.vertexShader = s.vertexShader.replace('#include <fog_pars_vertex>', `#ifdef USE_FOG\n ${PICTURE} varying vec4 vAir;\n${HAZE}\n#endif`).replace('#include <fog_vertex>', '#ifdef USE_FOG\n vAir=airHaze(mvPosition.xyz);\n#endif');
  s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', `#ifdef USE_FOG\n varying vec4 vAir; ${DECL}\n#endif`).replace('#include <fog_fragment>', '#ifdef USE_FOG\n gl_FragColor.rgb=mix(gl_FragColor.rgb,vAir.rgb,vAir.a);\n#endif');
}
/** For things without any metal in them. Said as a constant, the compiler leaves out half of the reflection sums. */
export const NO_METAL = 'float metalnessFactor=0.;';

let done = false;
export function installAtmosphere() {
  if (done) return; done = true; const C = THREE.ShaderChunk as Record<string, string>; installSunShadow(C);
  // The temporal step puts each picture together from many slightly shifted ones, which holds more detail than one of them: so pictures on things are read sharper than usual
  C.dithering_pars_fragment = `#ifndef TONE_MAPPING
  #undef texture2D
  #define texture2D crisp2D
  vec4 crisp2D(sampler2D s,vec2 u){ return texture(s,u,-.6); } vec4 crisp2D(sampler2D s,vec2 u,float b){ return texture(s,u,b); }
#endif\n` + C.dithering_pars_fragment;
  // The last word of every material that draws into a picture: nothing below zero, nothing endless, and nothing that is not a number, for one such pixel would be carried on by every blur, mirror and smaller copy.
  // This is not a test for it on purpose: compilers may assume that such values never occur and strike out x!=x or isnan. A clamp they must keep, since x could simply be negative; and with the constant first, both the
  // definition of max (y if x<y, else x) and what graphics cards do (the operand that is a number) turn it into 0
  C.dithering_fragment += `\n#ifndef TONE_MAPPING\n gl_FragColor=min(vec4(6e4),max(vec4(0.),gl_FragColor));\n#endif\n`;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vAirPos;\n#endif\n';
  C.fog_vertex = '#ifdef USE_FOG\n vAirPos = mvPosition.xyz;\n#endif\n';
  C.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vAirPos; ${DECL}\n${HAZE}\n#endif\n`;
  C.fog_fragment = '#ifdef USE_FOG\n { vec4 hz=airHaze(vAirPos); gl_FragColor.rgb=mix(gl_FragColor.rgb,hz.rgb,hz.a); }\n#endif\n';
  // Cameras expose and balance for the shade as well: more light from the sky than measured, and less blue. Clear mirror pictures of the sky stay as they are
  C.envmap_physical_pars_fragment = 'uniform vec4 airFill[1];\n' + C.envmap_physical_pars_fragment.replace('return envMapColor.rgb * envMapIntensity;', 'return envMapIntensity*mix(vec3(dot(envMapColor.rgb,vec3(.25,.6,.15))),envMapColor.rgb,mix(1.,airFill[0].w,min(roughness*roughness*2.,1.)));').replace('return PI * envMapColor.rgb * envMapIntensity;', `vec3 skyC=PI*envMapIntensity*mix(vec3(dot(envMapColor.rgb,vec3(.25,.6,.15))),envMapColor.rgb,airFill[0].w);
    #ifdef INDOORS // a cabin has its own share of the light, and at night, when hardly any comes in, the eye has adapted to it
      return skyC*.7*max(1.,airFill[0].r*airFill[0].r*.35);
    #else
      return skyC*airFill[0].rgb;
    #endif`);
  // Trees, bridges and houses hide part of the sky. What faces a wall is judged a little in front of it
  C.lights_fragment_maps = `float skyOpen=1.;
  #if defined( USE_ENVMAP ) && !defined( TONE_MAPPING )
    if(coverRect[0].z>0.){ vec3 cn=(vec4(geometryNormal,0.)*viewMatrix).xyz,cp=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition; vec4 cv=texture2D(coverMap[0],(cp.xz+cn.xz*2.5-coverRect[0].xy)*coverRect[0].zw); skyOpen=mix(cv.r,1.,smoothstep(0.,1.05,(cp.y-cv.g)/cv.b)); }
  #endif\n` + C.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', 'irradiance += getIBLIrradiance( geometryNormal )*skyOpen;').replace('radiance += iblRadiance;', 'radiance += iblRadiance*mix(1.,skyOpen,smoothstep(.1,.5,material.roughness));');
  C.lights_pars_begin += `\n${PICTURE}uniform vec4 lampRect[1]; uniform sampler2D coverMap[1]; uniform vec4 coverRect[1]; uniform vec4 airBeam[${BEAMS * 2}],airCloud[2];
  // How much sun the clouds leave this place: patches of some hundred metres with soft edges, broken up
  float cloudShade(vec3 p){ if(airCloud[0].z<=0.) return 1.; vec2 q=(p.xz+airCloud[0].xy-airCloud[1].xy*p.y)*.0105; q+=.55*sin(q.yx*.83+vec2(.4,2.1)); float a=sin(q.x+1.2*sin(q.y*.61+.9))*sin(q.y*1.21+.9*sin(q.x*.47+2.1)),b=sin(q.x*2.9+q.y*1.7+a)*sin(q.y*3.3-q.x*1.4+1.); return 1.-airCloud[0].z*smoothstep(.12,.52,a+b*.24); }
  #ifndef FRAME_NOISE
    #define BEAMS_ON 1
    uniform vec4 beamN[1];
  #endif
  #ifndef BEAM // share of a headlight, z metres ahead of it, that a material sends back
    #define BEAM(z) 1.
  #endif
  uniform vec3 airBounce[1];
  // One headlamp: a wide low spread, a hot spot under a soft cut-off that rises to the outside, and some high beam. x, y, z: metres to the left, up and ahead of it
  float headLamp(float x,float y,float z){
    vec2 a=vec2(x,y)/z; float cut=-.006+clamp(abs(a.x)*.06,0.,.02),low=smoothstep(cut+.016,cut-.012,a.y);
    float hot=exp(-a.x*a.x*34.-(a.y+.03)*(a.y+.03)*620.)*1.25,wide=exp(-a.x*a.x*4.2-(a.y+.075)*(a.y+.075)*105.)*.6,far=exp(-a.x*a.x*46.-a.y*a.y*120.)*mix(.3,1.5,smoothstep(18.,75.,z)); // full beam: it is for what stands far ahead, trees and signs
    return ((hot+wide)*low+far+.006*exp(-a.x*a.x*2.-a.y*a.y*3.))/(1.+z*z*.0024+z*.02);
  }\n`;
  // Energy the material needs for direct light: also when there is no sun, because headlights use it
  C.lights_fragment_begin = C.lights_fragment_begin.replace('getSunLightInfo( sunLight, directLight );', 'getSunLightInfo( sunLight, directLight ); directLight.color*=cloudShade((vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition);').replace('#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )', '#if 1') + `
  #if defined( RE_IndirectDiffuse )
    #if defined( USE_SHADOWMAP ) && defined( FRAME_NOISE ) && NUM_SUN_LIGHT_SHADOWS > 0
    { // sunlit ground shines back at walls, car flanks and whatever hangs over it
      vec3 bn=(vec4(geometryNormal,0.)*viewMatrix).xyz; float low=.5-.5*bn.y; if(low>.03) irradiance+=airBounce[0]*low*sunBeside(sunShadowMap[0],vSunShadowWorldPosition.xyz,bn,vSunShadowWorldPosition.w); }
    #endif
    if(lampRect[0].z>0.||beamN[0].x>0.){
      vec3 lp=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition,upV=viewMatrix[1].xyz;
      if(lampRect[0].z>0.){ // lamp light arrives from above and is added to the indirect light, so it needs no real light sources
        vec2 lu=(lp.xz-lampRect[0].xy)*lampRect[0].zw; vec4 lm=texture2D(airRing[0],vec2(lu.x,min(lu.y,ringAt[0].w-ringAt[0].z*.021))); vec3 lamp=lm.rgb*smoothstep(lm.a+3.,lm.a-2.,lp.y); irradiance+=lamp*(.3+.7*clamp(dot(geometryNormal,upV),0.,1.));
        #ifdef STANDARD
          vec3 hv=normalize(upV+geometryViewDir); float g=material.roughness*material.roughness+.02,nh=clamp(dot(geometryNormal,hv),0.,1.),dd=nh*nh*(g*g-1.)+1.; reflectedLight.directSpecular+=lamp*material.specularColorBlended*min(g*g/(3.14*dd*dd)*.25,3.);
        #endif
      }
      #ifdef RE_Direct
      for(int i=0;i<${BEAMS};i++){ if(float(i)>=beamN[0].x) break; vec4 A=airBeam[i*2],B=airBeam[i*2+1]; vec3 D=lp-A.xyz; float z=dot(D,B.xyz); if(z<.15||z>240.) continue;
        vec3 l=normalize(vec3(B.z,0.,-B.x)); float x=dot(D,l),y=dot(D,cross(B.xyz,l)); if(abs(x)>z*1.5+1.||y>z+1.) continue; float e=(headLamp(x-A.w,y,z)+headLamp(x+A.w,y,z))*B.w*mix(.05,1.,smoothstep(0.,15.,z)); if(e<.0005) continue;
        directLight.color=vec3(1.,.93,.82)*(BEAM(z))*(e/(1.+e*.07));
        // Shone from a little higher than real, so the road gets its share. Rivals' lamps are weak: no highlights from them
        directLight.direction=normalize((viewMatrix*vec4(A.xyz+vec3(0.,2.4,0.)-lp,0.)).xyz); directLight.visible=true;
        if(float(i)>=beamN[0].y){ irradiance+=directLight.color*clamp(dot(geometryNormal,directLight.direction),0.,1.); continue; }
        RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }
      #endif
    }
  #endif\n`;
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/, `${FILM}\nvec3 CustomToneMapping( vec3 color ) { return filmCurve(color*toneMappingExposure); }`);
  const { cover: _, ...uniforms } = air, libs = [THREE.UniformsLib.fog, ...Object.values(THREE.ShaderLib).map((s) => s.uniforms)] as Record<string, unknown>[], { airRing, ringAt, lampRect, airBeam, airCloud, beamN, airBounce, coverMap, coverRect } = air;
  for (const u of libs) if (u.fogColor || u.lightProbe) Object.assign(u, uniforms); Object.assign(THREE.UniformsLib.lights, { airRing, ringAt, lampRect, airBeam, airCloud, beamN, airBounce, coverMap, coverRect });
}

/** Size of the strip of sky colours. */
export const RW = 128, RH = 24;
let strip = new Uint16Array(RW * RH * 4);
/** Lay out the picture in `air.airRing`: lamps on `size` rows (0 = none), above them the sky's strip with one column more at each end, so that it closes round the horizon. Always the same texture object, so materials that outlive a race never hold an old one. */
function skylight(size: number): Uint16Array {
  const w = size || RW + 2, h = size + RH, t = SKYLIGHT, old = t.image; if (old.width !== w || old.height !== h) { t.dispose(); t.image = { data: new Uint16Array(w * h * 4) as unknown as Uint8Array<ArrayBuffer>, width: w, height: h }; }
  const d = t.image.data as unknown as Uint16Array; for (let j = 0; j < RH; j++) for (let i = 0; i < RW + 2; i++) { const k = (j * RW + ((i + RW - 1) % RW)) * 4; d.set(strip.subarray(k, k + 4), ((size + j) * w + i) * 4); }
  t.needsUpdate = true; air.ringAt.value[0].set(RW / w, 1 / w, RH / h, size / h); return d;
}
export function setRing(colours: Uint16Array<ArrayBuffer>) { strip = colours; skylight(0); }
export interface Lamp { x: number; y: number; z: number; /** reach on the ground, m */ r: number; color: THREE.ColorRepresentation; power: number }
let lit: { x: number; y: number; z: number; r: number; c: THREE.Color; k: number }[] = [];
/** Pick the lamps that matter at this place. Each fades in and out against the first one that is left out, so none of them pops. */
export function aimLamps(p: THREE.Vector3) {
  const a = air.airLamp.value; if (!lit.length) { if (a[1].w) for (const v of a) v.set(0, 0, 0, 0); return; }
  for (const l of lit) l.k = (l.c.r + l.c.g + l.c.b) * l.r * l.r / (30 + (l.x - p.x) ** 2 + (l.y - p.y) ** 2 * 0.5 + (l.z - p.z) ** 2); best.length = 0;
  for (const l of lit) { if (best.length > NEAR_LAMPS && l.k <= best[NEAR_LAMPS].k) continue; let i = Math.min(best.length, NEAR_LAMPS); best.length = Math.max(best.length, i + 1); while (i > 0 && best[i - 1].k < l.k) { best[i] = best[i - 1]; i--; } best[i] = l; }
  const rest = best[NEAR_LAMPS]?.k ?? 0; for (let i = 0; i < NEAR_LAMPS; i++) { const l = best[i]; if (!l) { a[i * 2 + 1].set(0, 0, 0, 1); continue; } const f = Math.min(1, (l.k / Math.max(rest, 1e-6) - 1) * 2.5) * 0.3 * l.r * l.r; a[i * 2].set(l.x, l.y, l.z, l.r * 1.9); a[i * 2 + 1].set(l.c.r * f, l.c.g * f, l.c.b * f, 1); }
}
const best: typeof lit = [];
/** Bake trackside lamps into one light map seen from above. An empty list switches lamp light off. */
export function setLamps(lamps: Lamp[], size = 1024) {
  lit = lamps.map((l) => ({ x: l.x, y: l.y, z: l.z, r: l.r, c: new THREE.Color(l.color).multiplyScalar(l.power), k: 0 })); if (!lamps.length) { air.lampRect.value[0].set(0, 0, 0, 0); skylight(0); return; }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const l of lamps) { x0 = Math.min(x0, l.x - l.r); x1 = Math.max(x1, l.x + l.r); z0 = Math.min(z0, l.z - l.r); z1 = Math.max(z1, l.z + l.r); }
  const w = x1 - x0, h = z1 - z0, acc = new Float32Array(size * size * 5), c = new THREE.Color();
  for (const l of lamps) {
    c.set(l.color); const ax = Math.max(0, Math.floor(((l.x - l.r - x0) / w) * size)), bx = Math.min(size - 1, Math.ceil(((l.x + l.r - x0) / w) * size)), az = Math.max(0, Math.floor(((l.z - l.r - z0) / h) * size)), bz = Math.min(size - 1, Math.ceil(((l.z + l.r - z0) / h) * size));
    for (let j = az; j <= bz; j++) for (let i = ax; i <= bx; i++) { const d = Math.hypot(x0 + ((i + 0.5) / size) * w - l.x, z0 + ((j + 0.5) / size) * h - l.z) / l.r; if (d >= 1.05) continue; const s = Math.max(0, 1 - d * d) ** 2, f = (l.power * s * 1.9) / (1 + 18 * d * d), k = (j * size + i) * 5, m = s + 1e-4; acc[k] += c.r * f; acc[k + 1] += c.g * f; acc[k + 2] += c.b * f; acc[k + 3] += l.y * m; acc[k + 4] += m; }
  }
  // What the lit street and its house fronts throw back: a wide soft share of the same light, which reaches into the gaps between two lamps
  const N = 128, q = size / N, low = [new Float32Array(N * N * 3), new Float32Array(N * N * 3)], at = (i: number) => Math.min(Math.max(i, 0), N - 1), reach = Math.max(1, Math.round(16 / (Math.max(w, h) / N)));
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const k = (j * size + i) * 5, o = (Math.floor(j / q) * N + Math.floor(i / q)) * 3; for (let e = 0; e < 3; e++) low[0][o + e] += acc[k + e] * (BOUNCE / (q * q)); }
  for (let pass = 0; pass < 4; pass++) { const a = low[pass & 1], b = low[1 - (pass & 1)], dx = pass & 1 ? 0 : 1; b.fill(0); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let s = -reach; s <= reach; s++) { const o = (at(j + (1 - dx) * s) * N + at(i + dx * s)) * 3, t = (j * N + i) * 3; for (let e = 0; e < 3; e++) b[t + e] += a[o + e] / (2 * reach + 1); } }
  for (let j = 0; j < size; j++) { const y = (j + 0.5) / q - 0.5, y0 = at(Math.floor(y)), y1 = at(y0 + 1), v = Math.max(y - y0, 0); for (let i = 0; i < size; i++) { const x = (i + 0.5) / q - 0.5, x0 = at(Math.floor(x)), x1 = at(x0 + 1), u = Math.max(x - x0, 0), k = (j * size + i) * 5; for (let e = 0; e < 3; e++) { const L = low[0], a = L[(y0 * N + x0) * 3 + e], b = L[(y0 * N + x1) * 3 + e], c0 = L[(y1 * N + x0) * 3 + e], d = L[(y1 * N + x1) * 3 + e]; acc[k + e] += a + (b - a) * u + (c0 - a + (a - b - c0 + d) * u) * v; } } }
  const data = skylight(size), H = THREE.DataUtils.toHalfFloat; for (let i = 0; i < size * size; i++) { const k = i * 5; for (let q = 0; q < 3; q++) data[i * 4 + q] = H(acc[k + q]); data[i * 4 + 3] = H(acc[k + 4] > 0 ? acc[k + 3] / acc[k + 4] : 9999); }
  air.lampRect.value[0].set(x0, z0, 1 / w, size / (size + RH) / h);
}

/** Share of lamp light that comes back from walls and road. */
const BOUNCE = 0.5;
const kinds = new Set<string>();
/** Let go of a material that every race makes anew. three.js forgets a shader with its last material and would build it again at the next load, so the first of each kind stays, stripped of its values. */
export function letGo(r: THREE.WebGLRenderer, m: THREE.Material) {
  const s = m as THREE.ShaderMaterial, k = [m.type, m.side, s.vertexShader, s.fragmentShader, JSON.stringify(m.defines)].join('|'); if (kinds.has(k) || !r.properties.has(m)) { m.dispose(); return; }
  kinds.add(k); r.properties.remove(m); if (s.uniforms) s.uniforms = {};
}
