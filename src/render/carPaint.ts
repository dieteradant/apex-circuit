import { DROPS } from './effects';
import * as THREE from 'three';
import { air, NEAR_LAMPS } from './atmosphere';
import { alphaHint } from './post';
import { keep, tileNoise } from './texgen';
import { CELL, carAtlas } from './carAtlas';

/**
 * How much smooth lacquer mirrors at an angle (c: its cosine). Photographers of cars turn a filter in front of the lens that takes out most of the light
 * polarised by the reflection: head-on nothing changes, at 60 degrees half of the sky's veil over the colour goes, and along the surface it is a mirror as before.
 */
export const COAT = 'float coatF(float c){ float g=sqrt(1.25+c*c),s=(c-g)/(c+g),p=(2.25*c-g)/(2.25*c+g); return .3*s*s+.7*p*p; }';
/** Car paint, glass and "everything else": three shaders shared by every car. Values that differ per car are uniforms. */
const REACH = 0.06;
/** Tiny random tilts for metal flakes (rg) and the soft unevenness of sprayed lacquer (ba). One repeat is 0.25 m. */
export const flakes = () => keep('car-flakes', () => {
  const N = 256, d = new Uint8Array(N * N * 4), h = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = tileNoise((x / N) * 28, (y / N) * 28, 28, 28, 3) + 0.4 * tileNoise((x / N) * 61, (y / N) * 61, 61, 61, 5); let s = 77; const r = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0) / 4294967296;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, k = i * 4; d[k] = r() * 255; d[k + 1] = r() * 255; d[k + 2] = 127.5 + (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * 420; d[k + 3] = 127.5 + (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * 420; }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
});
/** Slivers along an arch can turn away from the eye although the panel faces it: only call it a back when the normal agrees. */
export const TURN = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', 'outside ? 1.0 : - 1.0');
/**
 * What the ground adds to a reflection. BODY is the place on the car in its own space, HEIGHT how far above the road. Without the live
 * picture (see Around) the environment knows only open land, so the grey road is put in here. Either way the car stands in its own way:
 * where a mirrored ray meets the road in the car's shadow or right beside the car, it is dark. That is the dark band along the sills.
 */
export const ROAD_FN = `uniform highp mat4 modelMatrix; float nook=1.;
  float boxAway(vec2 p,vec2 h){ vec2 q=abs(p)-h; return length(max(q,0.))+min(max(q.x,q.y),0.); }
  vec3 onRoad(vec3 c,vec3 rd){ float down=smoothstep(.02,-.05,rd.y); if(down<=0.) return c; float far=max(HEIGHT,.03)/max(-rd.y,.02);
    #ifdef AROUND
      float have=solid;
    #else
      float have=0.;
    #endif
    c=mix(c,mix(vec3(dot(c,vec3(.3,.6,.1)))*vec3(.92,.94,.97),c,max(have,smoothstep(6.,26.,far))),down);
    #ifdef BODY
      mat3 M=mat3(modelMatrix); vec2 h=BODY.xz+(rd*M).xz*far,H=vec2(.88,2.15); float s=smoothstep(.55,-.1,boxAway(h,H))*.5;
      #if defined(USE_FOG)&&NUM_SUN_LIGHTS>0
        vec3 u=airSun[0]*M; vec2 o=-u.xz/max(u.y,.12)*.8; s=max(s,.74*smoothstep(.22,-.12,boxAway(h-o*.5,H-.05+abs(o)*.42)));
      #endif
      c*=1.-s*down;
    #else
      c*=mix(1.,mix(.25,1.,smoothstep(.12,1.1,far*length(rd.xz))),down);
    #endif
    return c; }
  // Street lamps and signs one by one, as a body mirrors them: a hard spot, drawn out into a line wherever the panel is bent, with a soft veil round it. k: how sharp. On a wet road each stands a second time, smeared upright
  uniform vec4 airLamp[${NEAR_LAMPS * 2}]; vec3 side=vec3(0.);
  #ifndef USE_FOG
    uniform vec4 airMix[1];
  #endif
  vec3 lampSpots(vec3 p,vec3 n,vec3 r,float k){ vec3 s=vec3(0.); side=vec3(0.); for(int i=0;i<${NEAR_LAMPS};i++){ vec4 a=airLamp[i*2]; vec3 d=a.xyz-p; float l2=dot(d,d),w=max(1.-l2/(a.w*a.w*1.7),0.); if(w<=0.) continue; vec3 l=d*inversesqrt(l2),e=airLamp[i*2+1].rgb*w*w/(l2+4.);
      side+=e*max(dot(n,l),0.); float c=1.-dot(r,l); s+=e*(min(k*.16,56.)*exp(-k*c)+.9*exp(-50.*c)+.3*exp(-9.*c)); if(airMix[0].w>.5&&r.y<0.){ vec2 q=normalize(r.xz)-normalize(l.xz+1e-4); s+=e*1.1*exp(-dot(q,q)*22.)*smoothstep(0.,-.12,r.y); } }
    return s; }`;
/** Light from below is weaker than the environment says, since car and road shade each other. Lower panels and undersides darken towards the road. */
export const ROAD = `{ vec3 wn=inverseTransformDirection(normal,viewMatrix); float dn=smoothstep(.55,-.7,wn.y);
  #if defined(USE_ENVMAP)
    radiance=onRoad(radiance,inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix)); irradiance=mix(irradiance*mix(.58,1.05,smoothstep(.0,.9,wn.y)),vec3(dot(irradiance,vec3(.3,.6,.1)))*vec3(.95,.97,1.)*mix(.2,.5,smoothstep(.1,.85,HEIGHT)),dn);
    if(airLamp[1].w>0.){ vec3 p=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition,r=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix); float a=material.roughness*material.roughness; radiance=radiance*1.6+lampSpots(p,wn,r,min(2./(a*a+.002),700.)); irradiance+=side*(1.-max(wn.y,0.));
      #ifdef USE_CLEARCOAT
        clearcoatRadiance=clearcoatRadiance*2.2/* eyes and cameras open up in the dark, and what a body mirrors is then most of what shows its form */+lampSpots(p,wn,inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix),1700.);
      #endif
    }
    #ifdef USE_FOG
    else { // the picture shows the sky brighter and bluer than a meter would find it: on the colour of a car that would be a veil
      radiance=mix(vec3(dot(radiance,vec3(.25,.6,.15))),radiance,.7)*.88;
      #ifdef USE_CLEARCOAT
        clearcoatRadiance=mix(vec3(dot(clearcoatRadiance,vec3(.25,.6,.15))),clearcoatRadiance,.72)*.8;
      #endif
    }
    #endif
    #ifdef USE_CLEARCOAT
      clearcoatRadiance=onRoad(clearcoatRadiance,inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix));
    #endif
  #endif
  }`;
/**
 * Soft shadows and light from sunlit ground are made of a few samples that change with every frame, and the temporal step evens them out.
 * Moving cars get less of that and showed the pattern as grain, so they take more and wider samples with hardly any noise.
 */
const calm = () => THREE.ShaderChunk.shadowmap_pars_fragment.replace(/float frameNoise\(float k\)\{ return ([^;]*); \}/, 'float frameNoise(float k){ return .4+.1*$1; }').replace('t*.8)', 't*1.9)')
  .replace(/float sunBeside\(([^)]*)\)\{([\s\S]*?)float g=frameNoise\(3\.\);/, 'float beside; float sunBesideAt($1){$2float g=beside;').replace(/(texture\(map,u\); \})(\s*#endif)/, '$1\n float sunBeside(sampler2DShadow map,vec3 P,vec3 n,float d){ float s=0.; for(int i=0;i<3;i++){ beside=(float(i)+.5)/3.; s+=sunBesideAt(map,P,n,d); } return s/3.; }$2');
/** Where no shadow map is drawn (low) the sun would shine through the body onto the inside of the tyres and the floor. A wheel gets sun only from its own side of the car; below the bumpers a ray must leave the car's outline lower than the sills. */
export const SUN_BELOW = (wheel: boolean) => `
  #if defined(USE_FOG)&&NUM_SUN_LIGHTS>0&&!defined(USE_SHADOWMAP)
    { mat3 M=mat3(modelMatrix); float open=${wheel ? 'smoothstep(-.08,.18,dot(airSun[0],normalize(M[0])));' : '1.; if(vBody.y<.62){ vec3 u=airSun[0]*M; vec2 w=abs(u.xz)+1e-3,to=(vec2(.88,2.15)-vBody.xz*sign(u.xz))/w; float t=min(to.x,to.y); open=1.-smoothstep(.62,.5,vBody.y)*smoothstep(.2,.55,t)*smoothstep(.12,.26,vBody.y+t*u.y); }'} reflectedLight.directDiffuse*=open; reflectedLight.directSpecular*=open; }
  #endif`;
export const quiet = (s: string) => s.replace('#include <shadowmap_pars_fragment>', calm());
export const put = (s: string, at: string, code: string) => s.replace(`#include <${at}>`, `#include <${at}>\n${code}`);
const VERT = 'attribute vec2 chart; varying vec2 vChart; varying vec3 vBody;';

/** Dust, relief of the lacquer with its rain, and lamps. Also used by the bodies that come from files (carFilePaint.ts). */
export const GRIME = `        // Dust and dried spray: along the sills, thrown up behind each wheel, and all over the tail, where the air swirls
        float rise=clamp((.46-vBody.y)*2.4,0.,1.),zf=uDirt.y-vBody.z,zr=uDirt.z-vBody.z, thrown=(exp(-pow(max(zf-.42,0.)*2.2,2.))*step(.2,zf)+exp(-pow(max(zr-.42,0.)*2.2,2.))*step(.2,zr))*clamp((.72-vBody.y)*2.2,0.,1.), wake=smoothstep(.72,1.1,zr)*clamp((.95-vBody.y)*1.6,0.,1.); float grime=rise*.6+thrown*.35+wake*.22;
        #ifndef LITE
          grime*=.45+1.5*texture2D(tFlake,vBody.zy*vec2(.13,.09)+vBody.x*.11,2.).b*texture2D(tFlake,vBody.zy*vec2(.05,.31)+.3,2.).a*2.;
        #endif
        grime=clamp(grime*uDirt.x,0.,.8);
`;
export const LACQUER = `        vec3 T=dFdx(vViewPosition), B=cross(normal,T); if(px<.008&&dot(B,B)>1e-14){ B=normalize(B); T=cross(B,normal); vec2 q=vBody.zy+vBody.x*vec2(.71,.71); vec4 f=textureLod(tFlake,q*4.,log2(max(px*1024.,1.))); vec2 j=(textureLod(tFlake,q*13.,log2(max(px*4600.,1.))).rg-.5)*uKind.x*(1.-trim)*smoothstep(.0042,.0012,px);
          nonPerturbedNormal=normalize(normal+(T*(f.b-.5)+B*(f.a-.5))*.006*(1.-plain)*smoothstep(.0035,.0012,px)); normal=normalize(normal+(T*j.x+B*j.y)*(.2+px*90.)); }
        // Rain stands on the lacquer in beads and runs down whatever is steep
        if(airMix[0].w>.5&&outside&&px<.008){ mat3 M=mat3(modelMatrix); vec3 nb=inverseTransformDirection(normal,viewMatrix)*M,an=abs(nb); bool lies=an.y>.6; vec3 ex=lies||an.z>an.x?vec3(1.,0.,0.):vec3(0.,0.,1.),ey=lies?vec3(0.,0.,1.):vec3(0.,1.,0.); vec2 a=vec2(dot(vBody,ex),dot(vBody,ey)); float t=airMix[0].z;
          vec3 d=beads(a*24.,t*.6,lies?.62:.3)*smoothstep(.008,.003,px),e=beads(a*57.+7.,t*.8,lies?.75:.5)*smoothstep(.0035,.0012,px); if(e.z>d.z) d=e; if(!lies){ e=runs(a*15.,t*1.6,vec2(.04,-1.),.42)*smoothstep(.008,.003,px); if(e.z>d.z) d=e; }
          nonPerturbedNormal=normalize(nonPerturbedNormal+mat3(viewMatrix)*(M*(ex*d.x+ey*d.y))*d.z*.6*(1.-trim*.5)); }
`;
export const RED_LENS = `        if(redLamp){ float w=(length(dFdx(vBody))+length(dFdy(vBody)))*70.; ledFar=smoothstep(.28,.6,w); led=fract(vBody.xy*85.)-.5; normal=normalize(normal+(viewMatrix*vec4(mat3(modelMatrix)*vec3(led,0.),0.)).xyz*.9*(1.-ledFar)); }
`;
/** Middle and half size of the ribbed glass on the atlas, for the shader. */
const LENS = (([a, b, c, d]) => [`vec2(${((a + c) / 2).toFixed(5)},${((b + d) / 2).toFixed(5)})`, `vec2(${(2.17 / (c - a)).toFixed(3)},${(2.17 / (d - b)).toFixed(3)})`])(CELL.flute);
export const LAMP_LIGHT = `if(gl>0){ float k=uGlow[gl]; vec3 c=gl==1?vec3(1.,.93,.80):gl==2?vec3(.86,.95,1.):gl<5?vec3(1.,.012,.007):gl==5?vec3(1.,.30,.0):base; if(tx==1){ float g=pow(texture2D(tAtlas,vChart).g,3.)*1.5+.12; if(gl==1){ vec2 h=(vChart-${LENS[0]})*${LENS[1]}; float r=dot(h,h); g=(.35+.65*g)*(1.3*exp(-r*11.)+.09*max(1.-r,0.)+.02); } k*=g; } // ribbed glass: the lamp burns in the middle, the bowl round it only glows
        // A projector shines out of its middle; light guides are brightest where they face you
        float nv=abs(dot(normal,normalize(vViewPosition)));
        if(gl==1&&me>.5) k*=.05+1.5*pow(nv,14.)+.35*smoothstep(.45,.5,nv)*smoothstep(.62,.55,nv); else if(redLamp){ float r=dot(led,led),spot=exp(-r*42.); k*=mix(.05+1.9*spot,.13,ledFar); c=mix(c,vec3(1.,.10,.03),spot*(1.-ledFar)); } else if(gl<5&&tx!=1) k*=.25+.95*nv*nv*nv;
        totalEmissiveRadiance+=c*k; }`;
export interface Livery { mask: THREE.Texture; /** stripe colour */ stripe: THREE.Color; /** half gap and width of the stripes, wedge of colour along the sides (0 = none), numbers */ bands: THREE.Vector4; /** middle of the left tail lamp, w: how bright it burns */ tail: { value: THREE.Vector4 }; trim: THREE.Color; /** x roughness, y metal of the window trim */ trimRM: THREE.Vector2; /** fuel flap: z, y, radius */ flap: THREE.Vector3; /** how dirty, and where the axles stand: road film lies behind the wheels */ dirt: THREE.Vector3 }
/** How a colour is mixed: white, black and bright signal colours are solid, the rest carry metal or pearl flakes in a tinted base. */
export function paintKind(c: THREE.Color, year: number) { const h = c.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace), grey = h.s < 0.14, solid = (year < 1985 && !(grey && h.l < 0.85 && h.l > 0.3)) || (grey && (h.l > 0.86 || h.l < 0.09)) || (h.s > 0.6 && (h.h < 0.18 || h.h > 0.95) && h.l > 0.34); return { metal: solid ? 0 : grey ? 0.45 : 0.34, pearl: !solid && h.h > 0.4 && h.h < 0.85 && !grey ? 1 : 0, flake: solid ? 0 : 1 }; }

export function paintMaterial(color: string, year: number, coat: boolean, l: Livery) {
  const c = new THREE.Color(color), k = paintKind(c, year), m = coat ? new THREE.MeshPhysicalMaterial({ color: c, roughness: k.metal ? 0.42 : 0.6, metalness: k.metal, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 0 /* the gloss comes from the lacquer alone */ }) : new THREE.MeshStandardMaterial({ color: c, roughness: 0.1, metalness: k.metal * 0.6 });
  // No real pigment is pure, none throws back all light, and red or blue less than white: that leaves room for the gloss
  if (k.metal) c.multiplyScalar(1.25); const top = Math.max(c.r, c.g, c.b, 0.01); c.r = Math.max(c.r, top * 0.052); c.g = Math.max(c.g, top * 0.052); c.b = Math.max(c.b, top * 0.052); const mid = c.r + c.g + c.b - top - Math.min(c.r, c.g, c.b); c.multiplyScalar(Math.min(1, (0.55 + 0.27 * mid / top) / top));
  // Under lacquer much of the light is thrown back into the pigment before it gets out, so weak colours are swallowed and the strong one stays
  const deep = (v: number) => (v * 0.62) / (1 - 0.46 * v); m.color.setRGB(deep(c.r), deep(c.g), deep(c.b)); m.side = THREE.DoubleSide; m.shadowSide = THREE.FrontSide;
  const u = { tMask: { value: l.mask }, tFlake: { value: flakes() }, uStripe: { value: l.stripe }, uBands: { value: l.bands }, uTrim: { value: l.trim }, uTrimRM: { value: l.trimRM }, uFlap: { value: l.flap }, uDirt: { value: l.dirt }, uTail: l.tail, uKind: { value: new THREE.Vector2(k.flake, k.pearl) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = put(put(s.vertexShader, 'common', VERT), 'begin_vertex', 'vChart=chart; vBody=position;');
    s.fragmentShader = put(quiet(s.fragmentShader), 'common', `varying vec2 vChart; varying vec3 vBody; uniform sampler2D tMask,tFlake; uniform vec3 uStripe,uTrim,uFlap; uniform vec4 uBands,uTail; uniform vec2 uTrimRM,uKind; uniform vec3 uDirt;\n${DROPS}\n#define HEIGHT vBody.y\n#define BODY vBody\n${COAT}`).replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + ROAD_FN)/* the sun is a disc and lacquer never quite even: a glint a few pixels wide, not a point that slips between them */.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('float roughness = max( material.clearcoatRoughness, 0.045 );', 'float roughness=max(material.clearcoatRoughness,.062);')).replace(/vec3 Fcc = [^;]*;/, 'vec3 Fcc=vec3(coatF(dotNVcc));')
      .replace('#include <color_fragment>', `
        bool outside=gl_FrontFacing||dot(vNormal,vViewPosition)>0.; vec4 mk=(texture2D(tMask,vChart,-.6)-.5)*${(2 * REACH).toFixed(3)}; if(mk.b<0.) discard;
        float px=max(length(fwidth(vBody)),1e-5), plain=step(vChart.x+vChart.y,1e-5);
        float seam=min(abs(mk.g),abs(mk.r)); if(vBody.x<0.) seam=min(seam,abs(length(vBody.zy-uFlap.xy)-uFlap.z)); seam=mix(seam,1.,plain);
        float gap=clamp((.0021-seam)/px+.5,0.,1.)*min(1.,.0065/px), nearGap=exp(-seam*seam*32000.)*(1.-plain)*.55;
        float trim=(1.-plain)*clamp(-mk.a/px+.5,0.,1.),low=step(vBody.y,.5); vec3 tCol=mix(uTrim,vec3(.0035),low); vec2 tRM=mix(uTrimRM,vec2(.5,0.),low); /* chrome frames the windows; valance, sill and the inside of the arches are always black plastic */ vec2 fl=vec2(0.); float coatK=1.;
        float ax=abs(vBody.x), up=clamp(vBody.y*3.-1.2,0.,1.);
        #ifdef LIVERY
          float st=uBands.y>0.?clamp((uBands.y-abs(ax-uBands.x))/px+.5,0.,1.)*step(.5,vBody.y):0.;
          float e=(vBody.y-.30)-(vBody.z*-.20+uBands.w*.35); float sw=uBands.z>0.?clamp((.085-abs(e-.02))/px*.8+.5,0.,1.)*step(uBands.z,ax):0.; float s2=uBands.z>0.?clamp((.014-abs(e+.11))/px*.8+.5,0.,1.)*step(uBands.z,ax):0.;
          diffuseColor.rgb=mix(diffuseColor.rgb,uStripe,max(st,max(sw,s2)*(1.-plain)));
        #endif
${GRIME}        diffuseColor.rgb=mix(diffuseColor.rgb,tCol,trim); diffuseColor.rgb*=1.-nearGap; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0035),gap); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.082,.074,.064),grime*.85);
        coatK=(1.-gap)*(1.-grime)*(1.-trim*step(.3,tRM.x)); if(!outside){ diffuseColor.rgb=vec3(.006); coatK=0.; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(roughness,tRM.x,trim),.85,max(gap,grime)); if(!outside) roughnessFactor=.9;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(metalness,tRM.y,trim)*(1.-max(gap,grime))*(outside?1.:0.);')
      .replace('#include <normal_fragment_begin>', TURN).replace('#include <lights_fragment_maps>', (k.metal ? '#include <lights_fragment_maps>' : THREE.ShaderChunk.lights_fragment_maps.replace(/vec3 iblRadiance = getIBLRadiance[^;]*;/, coat ? 'vec3 iblRadiance=vec3(0.);' : '$&')) + '\n' + ROAD).replace('#include <normal_fragment_maps>', /* flakes show only from close by; further away they are a soft sheen, never grain */ `
        #ifndef LITE
${LACQUER}        #endif`)
      .replace('#include <emissivemap_fragment>', '#ifndef LITE\n if(uTail.w>0.){ vec3 d=vec3(ax,vBody.yz)-uTail.xyz; totalEmissiveRadiance+=vec3(1.,.02,.01)*uTail.w*(diffuseColor.r*.07+.008)*exp(-dot(d,d)*22.); }\n#endif')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        { float nv=clamp(dot(normal,normalize(vViewPosition)),0.,1.),flop=mix(1.,mix(.5,1.12,nv*nv),uKind.x*(1.-trim)); material.diffuseContribution*=flop; material.specularColorBlended*=mix(1.,flop,.7);
          #ifndef USE_FOG
            material.diffuseContribution*=.76; // the lamps of the studio burn close to the car and would bleach it
          #endif
        } // flakes lie flat in the lacquer: bright seen from above, dark along the surface
        #ifdef USE_CLEARCOAT
          material.clearcoat*=coatK; material.clearcoatF0=vec3(.043);
        #endif
        if(uKind.y>0.){ float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.); material.specularColorBlended=mix(material.specularColorBlended,material.specularColorBlended.brg*1.15,fr*.45); }`)
      .replace('#include <aomap_fragment>', '{ float un=mix(smoothstep(.02,.44,vBody.y),1.,clamp(inverseTransformDirection(normal,viewMatrix).y*.5+.5,0.,1.))*.8+.2; if(!outside) un*=.3; reflectedLight.indirectDiffuse*=un; reflectedLight.indirectSpecular*=un*(1.-gap*.9);\n#ifdef USE_CLEARCOAT\n clearcoatSpecularIndirect=clearcoatRadiance*coatF(saturate(dot(geometryClearcoatNormal,geometryViewDir)))*mix(1.,un*.35,smoothstep(-.15,-.7,inverseTransformDirection(normal,viewMatrix).y)*smoothstep(.55,.3,vBody.y));\n#endif\n}' /* the folded lower edge sees nothing but dark road */);
  };
  m.defines = { ...m.defines, ...(coat ? {} : { LITE: 1 }), ...(l.bands.y > 0 || l.bands.z > 0 ? { LIVERY: 1 } : {}) }; const key = k.metal ? 'car-paint' : 'car-paint-solid'; m.customProgramCacheKey = () => key; return alphaHint(m, '2.0');
}


/** One material for plastic, metal, rubber, cloth, lamps and lettering: colour and polish come from the vertices. */
export function partsMaterial(letters: THREE.Texture | null = null, /** its parts turn: height comes from the world, and rubber gives way where it stands on the road */ wheel = false) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 1, side: THREE.DoubleSide }), glow = { value: [0, 0, 0, 0, 0, 0, 0] }; m.shadowSide = THREE.FrontSide; const u = { tAtlas: { value: carAtlas() }, tOwn: { value: letters ?? carAtlas() }, uGlow: glow };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = put(put(s.vertexShader, 'common', 'attribute vec2 chart; attribute vec4 aCol,aMat; varying vec2 vChart; varying vec4 vCol,vMat; varying vec3 vBody;'), 'begin_vertex', 'vChart=chart; vCol=aCol; vMat=aMat; vBody=position;' + (wheel ? ' { float r=length(position.yz),low=-(mat3(modelMatrix)*position).y; vBody=vec3(position.x,.33-low,0.); transformed.x+=sign(position.x)*.011*smoothstep(.84,1.,low/max(r,.01))*smoothstep(.2,.27,r); }' : ''));
    s.fragmentShader = put(quiet(s.fragmentShader), 'common', `varying vec2 vChart; varying vec4 vCol,vMat; varying vec3 vBody; uniform sampler2D tAtlas,tOwn; uniform float uGlow[7];
      #define HEIGHT vBody.y
${wheel ? '' : '      #define BODY vBody'}
      float hexHole(vec2 p){ p.x*=1.1547; p.y+=mod(floor(p.x),2.)*.5; p=abs(fract(p)-.5); return abs(max(p.x*1.5+p.y,p.y*2.)-1.); }`).replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + ROAD_FN)
      .replace('#include <color_fragment>', `
        vec3 base=vCol.rgb*vCol.rgb; float ro=vMat.x, me=vMat.y; int tx=int(vMat.w*255./60.+.5), gl=int(vMat.z*255./20.+.5);
        if(tx==1){ vec4 q=texture2D(tAtlas,vChart); base*=q.rgb; ro=mix(1.,ro,q.a); } else if(tx==2){ vec4 q=texture2D(tOwn,vChart,-.7); if(q.a<.42||(me>.8&&fwidth(vChart.y)*512.>2.6)) discard; base=q.rgb; }
        else if(tx==3){ float w=length(fwidth(vChart))*.9, h=hexHole(vChart), k=mix(smoothstep(.10-w,.10+w,h),.72,clamp(w*2.2-.35,0.,1.)); base*=mix(1.,.04,k); ro=mix(ro,1.,k); me*=1.-k; }
        else if(tx==4){ float w=fwidth(vChart.y), h=abs(fract(vChart.y)-.5), k=mix(smoothstep(.22-w,.22+w,h),.55,clamp(w*2.-.3,0.,1.)); base*=mix(1.,.05,k); ro=mix(ro,1.,k); me*=1.-k; }
        if(gl==3||gl==4) base*=.3; // red glass swallows nearly all daylight that falls in
        diffuseColor.rgb=base;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=ro;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=me;')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + ROAD)
      // Red lamps: a lens of small facets, each with a tiny lamp in its middle. From afar only their mean shows. Tyres: raised lettering and ribs, cut grooves
      .replace('#include <normal_fragment_maps>', `vec2 led=vec2(0.); float ledFar=1.; bool redLamp=gl==3||gl==4;
${RED_LENS}        ${wheel ? `else if(tx==1&&vChart.y<.375){ vec2 a=dFdx(vChart),b=dFdy(vChart); float h=texture2D(tAtlas,vChart).g; vec2 dh=vec2(texture2D(tAtlas,vChart+a).g,texture2D(tAtlas,vChart+b).g)-h; dh*=${(0.0032).toFixed(4)}; vec3 X=dFdx(-vViewPosition),Y=dFdy(-vViewPosition),p=cross(Y,normal),q=cross(normal,X); float d=dot(X,p); normal=normalize(abs(d)*normal-sign(d)*(dh.x*p+dh.y*q)); }` : ''}`)
      .replace('#include <emissivemap_fragment>', `${LAMP_LIGHT}`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vCol.a; reflectedLight.indirectSpecular*=vCol.a*vCol.a; reflectedLight.directSpecular*=vCol.a;' + SUN_BELOW(wheel));
  };
  m.customProgramCacheKey = () => (wheel ? 'car-wheel' : 'car-parts'); const out = alphaHint(m, '2.0') as THREE.MeshStandardMaterial & { glow: number[] }; out.glow = glow.value; return out;
}

/** Tinted panes and lamp covers. Reflections keep their full strength; the tint only dims what lies behind. */
export function glassMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.forceSinglePass = true;
  m.onBeforeCompile = (s) => {
    s.vertexShader = put(put(s.vertexShader, 'common', 'attribute vec2 chart; attribute vec4 aCol; varying vec4 vCol; varying vec2 vPane; varying vec3 vBody;'), 'begin_vertex', 'vCol=aCol; vPane=chart; vBody=position;');
    s.fragmentShader = put(quiet(s.fragmentShader), 'common', 'varying vec4 vCol; varying vec2 vPane; varying vec3 vBody;\n#define HEIGHT vBody.y\n#define BODY vBody').replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + ROAD_FN).replace('#include <color_fragment>', `diffuseColor=vec4(vCol.rgb*vCol.rgb,vCol.a);
      float dust=0.; if(vPane.x>.5&&vCol.a>.02){ float g=vPane.x-1.,t=vPane.y; vec2 w=vec2(fwidth(t),fwidth(vBody.x));
        if(g<.62){ // windscreen: tinted at the top, and road film where the wipers do not reach
          diffuseColor.a=mix(diffuseColor.a,.86,smoothstep(.80,.93,t)*.8); vec2 q=vec2(vBody.x,t*.62); float swept=max(smoothstep(.012,-.012,abs(length(q-vec2(-.06,-.05))-.36)-.21),smoothstep(.012,-.012,abs(length(q-vec2(.62,-.05))-.36)-.21)); dust=(1.-swept)*.11*(1.2-t*.5); }
        else if(g>2.4){ float k=abs(fract(t*13.)-.5)/13.; diffuseColor=mix(diffuseColor,vec4(.02,.012,.008,.8),clamp((.0035-k)/w.x+.5,0.,1.)*min(1.,.007/w.x)*step(.16,t)*step(t,.86)*step(g,3.)*smoothstep(.0,.02,abs(abs(vBody.x)-.02))); } // heating wires
      }`)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#ifdef USE_ENVMAP\n radiance=onRoad(radiance,inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix)); material.specularColorBlended=vec3(.05);\n#endif')
      .replace('#include <opaque_fragment>', 'float fz=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),5.); diffuseColor.a=mix(diffuseColor.a,1.,fz*.9); if(!gl_FrontFacing) totalSpecular*=.15; outgoingLight=totalSpecular+totalDiffuse*diffuseColor.a*(vPane.x<.5?.25:1.)+irradiance*vec3(.30,.28,.25)*.3183*dust; diffuseColor.a=mix(diffuseColor.a,1.,dust);\n#include <opaque_fragment>')
      .replace('#include <fog_fragment>', /* haze only as much as there is glass: what haze adds to black, times what lets light through, comes off again */ '#ifdef USE_FOG\n{ vec3 seen=gl_FragColor.rgb; gl_FragColor.rgb=vec3(0.);\n{\n#include <fog_fragment>\n}\nvec3 hz=gl_FragColor.rgb; gl_FragColor.rgb=seen;\n{\n#include <fog_fragment>\n}\ngl_FragColor.rgb=max(gl_FragColor.rgb-hz*(1.-gl_FragColor.a),0.); }\n#endif').replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => 'car-glass'; return m;
}
export const clockNow = () => air.airMix.value[0].z;
