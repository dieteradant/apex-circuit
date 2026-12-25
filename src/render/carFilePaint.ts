import * as THREE from 'three';
import { carAtlas } from './carAtlas';
import { FILE_TEX as T } from './carFile';
import { COAT, flakes, GRIME, LACQUER, LAMP_LIGHT, paintMaterial, put, quiet, RED_LENS, ROAD, ROAD_FN, SUN_BELOW, TURN, type Livery } from './carPaint';
import { DROPS } from './effects';
import { alphaHint } from './post';

/** Codes are stored as twentieths, see scripts/packCars.ts. */
const is = (...k: number[]) => k.map((v) => `tx==${v}`).join('||');
/**
 * The whole body of a car that comes from a file, in one material: lacquer, carbon, plastic, grilles, lamps, prints. What a corner is made of is stored
 * with it (aCol, aMat). `turn` holds how each wheel has moved, as eight matrices: four that turn with the wheel and four that only steer (calipers),
 * for the versions that carry their wheels in the same mesh.
 */
export function fileMaterial(color: string, year: number, coat: boolean, l: Livery, letters: THREE.Texture, sheet: THREE.Texture, turn: THREE.Matrix4[], /** 1 for each wheel that is so fast that its spokes run into one another; left front, right front, left rear, right rear */ blur: { value: THREE.Vector4 }) {
  // The colour is mixed as for every other body
  const like = paintMaterial(color, year, coat, l), solid = !like.metalness, m = coat ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.02 }) : new THREE.MeshStandardMaterial(); m.color.copy(like.color); m.roughness = coat ? like.roughness : 0.1; m.metalness = like.metalness; like.dispose(); m.side = THREE.DoubleSide; m.shadowSide = THREE.FrontSide;
  const hsl = m.color.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace), pearl = !solid && hsl.h > 0.4 && hsl.h < 0.85 && hsl.s >= 0.14 ? 1 : 0, glow = { value: [0, 0, 0, 0, 0, 0, 0] };
  const u = { tAtlas: { value: carAtlas() }, tOwn: { value: letters }, tSheet: { value: sheet }, tFlake: { value: flakes() }, uGlow: glow, uStripe: { value: l.stripe }, uBands: { value: l.bands }, uDirt: { value: l.dirt }, uTail: l.tail, uKind: { value: new THREE.Vector2(solid ? 0 : 1, pearl) }, uTurn: { value: turn }, uBlur: blur };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = put(put(put(s.vertexShader, 'common', 'attribute vec2 chart; attribute vec4 aCol,aMat; attribute float aWheel; uniform mat4 uTurn[8]; uniform vec4 uBlur; varying vec2 vChart; varying vec4 vCol,vMat; varying vec3 vBody; varying float vRim;'), 'beginnormal_vertex', 'int wh=int(aWheel+.5); if(wh>0) objectNormal=mat3(uTurn[wh-1])*objectNormal;'), 'begin_vertex', `if(wh>0) transformed=(uTurn[wh-1]*vec4(position,1.)).xyz; int tw=int(aMat.w*12.75+.5); vRim=wh>0&&(wh<5||tw==${T.spun})?1.:0.; if(tw==${T.spoke}||tw==${T.spun}){ bool quick=uBlur[(wh-1)&3]>.5; if(quick==(tw==${T.spoke})) transformed=vec3(0.); } vChart=chart; vCol=aCol; vMat=aMat; vBody=transformed;`);
    s.fragmentShader = put(quiet(s.fragmentShader), 'common', `varying vec2 vChart; varying vec4 vCol,vMat; varying vec3 vBody; varying float vRim; uniform sampler2D tAtlas,tOwn,tSheet,tFlake; uniform float uGlow[7]; uniform vec3 uStripe,uDirt; uniform vec4 uBands,uTail; uniform vec2 uKind;
      ${DROPS}
      #define HEIGHT vBody.y
      #define BODY vBody
      ${COAT}
      // Woven carbon, 2/2 twill, eight strands to one unit of the chart: x which way the strand runs, y its height, zw the slope across it
      vec4 weave(vec2 c){ vec2 p=c*8.,i=floor(p),f=p-i; float a=step(mod(i.x+i.y,4.),1.5),x=a>.5?f.x:f.y,s=cos(x*3.1416); return vec4(a,sin(x*3.1416),a>.5?vec2(s,0.):vec2(0.,s)); }
      // Hexagons of wire, four to one unit of the chart: how far the nearest wire is, and which way it leans
      vec3 wires(vec2 c){ vec2 p=c*4.,b0=vec2(9.),b1=vec2(9.); float d0=9.,d1=9.,r=floor(p.y); for(int j=0;j<2;j++){ float y=r+float(j),o=mod(y,2.)*.5,x=floor(p.x-o)+o; for(int i=0;i<2;i++){ vec2 q=p-vec2(x+float(i),y); q.y*=.92; float d=dot(q,q); if(d<d0){ d1=d0; b1=b0; d0=d; b0=q; } else if(d<d1){ d1=d; b1=q; } } } return vec3((sqrt(d1)-sqrt(d0))*.5,normalize(b0-b1+1e-5)); }`)
      .replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + ROAD_FN).replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('float roughness = max( material.clearcoatRoughness, 0.045 );', 'float roughness=max(material.clearcoatRoughness,.062);')).replace(/vec3 Fcc = [^;]*;/, 'vec3 Fcc=vec3(coatF(dotNVcc));')
      .replace('#include <color_fragment>', `
        bool outside=gl_FrontFacing||dot(vNormal,vViewPosition)>0.; int tx=int(vMat.w*12.75+.5),gl=int(vMat.z*12.75+.5); bool paint=tx==${T.paint}; float px=max(length(fwidth(vBody)),1e-5);
        vec3 base=paint?diffuseColor.rgb:vCol.rgb*vCol.rgb; float ro=paint?roughness:vMat.x,me=paint?metalness:vMat.y,coatK=${is(T.paint, T.carbon)}?1.:tx==${T.gloss}?.6:0.,ao=vCol.a,plain=0.,trim=paint?0.:1.; vec2 lean=vec2(0.);
        if(tx==${T.atlas}){ vec4 q=texture2D(tAtlas,vChart); base*=q.rgb; ro=mix(1.,ro,q.a); }
        else if(tx==${T.own}){ vec4 q=texture2D(tOwn,vChart,-.7); if(q.a<.42) discard; base=q.rgb; coatK=.5; }
        else if(tx==${T.sheet}){ vec4 q=texture2D(tSheet,vChart,-.6); if(q.a<.45) discard; base=q.rgb*.86; coatK=.6; }
        else if(tx==${T.carbon}){ vec2 fw=fwidth(vChart)*8.; float w=max(fw.x,fw.y),k=smoothstep(.9,.25,w); vec4 q=weave(vChart); base=mix(vec3(.0155),vec3(mix(.0085,.021,q.x)*(.6+.55*q.y)),k); ro=mix(.44,mix(.50,.37,q.x),k); lean=q.zw*.34*k; }
        else if(tx==${T.mesh}){ vec2 fw=fwidth(vChart)*4.; float w=max(fw.x,fw.y); vec3 q=wires(vChart); float k=smoothstep(.5,1.1,w); if(q.x>.105+w*.3&&k<.5) discard; float in_=clamp(1.-q.x/.115,0.,1.); lean=q.yz*(1.-in_)*.9*(1.-k); base*=mix(1.,.45,k); ao*=mix(1.,.55,k); }
        else if(tx==${T.slats}){ float w=fwidth(vChart.y*4.),h=abs(fract(vChart.y*4.)-.5),k=mix(smoothstep(.16+w,.16-w,h),.32,clamp(w*2.-.3,0.,1.)); base=mix(vec3(.012),vec3(.06),k); ao*=mix(.4,1.,k); }
        else if(tx==${T.grain}&&px<.0016){ vec2 g=texture2D(tFlake,vChart*.8).ba-.5; lean=g*.28*smoothstep(.0016,.0005,px); }
        if(gl==3||gl==4) base*=.3; // red glass swallows nearly all daylight that falls in
        #ifdef LIVERY
          if(paint&&uBands.y>0.) base=mix(base,uStripe,clamp((uBands.y-abs(abs(vBody.x)-uBands.x))/px+.5,0.,1.)*step(.5,vBody.y));
        #endif
        float grime=0.; if(vRim<.5&&gl==0&&ao>.25){${GRIME.replace('float grime=', 'grime=')} }
        base=mix(base,vec3(.082,.074,.064),grime*.85); coatK*=1.-grime; ro=mix(ro,.85,grime); me*=1.-grime; bool shell=paint||tx==${T.carbon}; if(!outside&&shell){ base=vec3(.006); coatK=0.; ro=.9; me=0.; }
        diffuseColor.rgb=base; diffuseColor.a=1.;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=ro;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=me;').replace('#include <normal_fragment_begin>', TURN)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined(USE_CLEARCOAT)&&defined(USE_ENVMAP)\n if(paint&&uKind.x<.5) radiance=vec3(0.); /* the gloss of a solid colour comes from the lacquer alone */\n#endif\n' + ROAD)
      .replace('#include <normal_fragment_maps>', `vec2 led=vec2(0.); float ledFar=1.; bool redLamp=gl==3||gl==4;
        if(lean!=vec2(0.)){ vec3 a=dFdx(vViewPosition),b=dFdy(vViewPosition); vec2 c=dFdx(vChart),d=dFdy(vChart); float q=c.x*d.y-c.y*d.x; if(abs(q)>1e-14){ vec3 U=(a*d.y-b*c.y)*sign(q),V=(b*c.x-a*d.x)*sign(q); normal=normalize(normal-(normalize(U+1e-9)*lean.x+normalize(V+1e-9)*lean.y)); } }
${RED_LENS}
        #ifndef LITE
        if(coatK>.05){
${LACQUER}
        }
        #endif`)
      .replace('#include <emissivemap_fragment>', `${LAMP_LIGHT}\n#ifndef LITE\n if(paint&&uTail.w>0.){ vec3 d=vec3(abs(vBody.x),vBody.yz)-uTail.xyz; totalEmissiveRadiance+=vec3(1.,.02,.01)*uTail.w*(diffuseColor.r*.07+.008)*exp(-dot(d,d)*22.); }\n#endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        if(paint){ float nv=clamp(dot(normal,normalize(vViewPosition)),0.,1.),flop=mix(1.,mix(.5,1.12,nv*nv),uKind.x); material.diffuseContribution*=flop; material.specularColorBlended*=mix(1.,flop,.7);
          #ifndef USE_FOG
            material.diffuseContribution*=.76; // the lamps of the studio burn close to the car and would bleach it
          #endif
          #ifdef USE_CLEARCOAT
            material.specularColor=vec3(0.); material.specularColorBlended=diffuseColor.rgb*metalnessFactor*mix(1.,flop,.7); material.specularF90=metalnessFactor; // the gloss comes from the lacquer alone
          #endif
          if(uKind.y>0.){ float fr=pow(1.-nv,2.); material.specularColorBlended=mix(material.specularColorBlended,material.specularColorBlended.brg*1.15,fr*.45); }
        }
        #ifdef USE_CLEARCOAT
          material.clearcoat*=coatK; material.clearcoatF0=vec3(.043);
        #endif`)
      .replace('#include <aomap_fragment>', `{ float un=(mix(smoothstep(.02,.44,vBody.y),1.,clamp(inverseTransformDirection(normal,viewMatrix).y*.5+.5,0.,1.))*.8+.2); if(!outside&&shell) un*=.3; if(!shell) un=1.; reflectedLight.indirectDiffuse*=un*ao; reflectedLight.indirectSpecular*=un*ao*ao; reflectedLight.directSpecular*=smoothstep(0.,.5,ao);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect=clearcoatRadiance*coatF(saturate(dot(geometryClearcoatNormal,geometryViewDir)))*mix(1.,un*.35,smoothstep(-.15,-.7,inverseTransformDirection(normal,viewMatrix).y)*smoothstep(.55,.3,vBody.y))*mix(.25,1.,smoothstep(.1,.7,ao));
        #endif
        }${SUN_BELOW(false)}`);
  };
  m.defines = { ...m.defines, ...(coat ? {} : { LITE: 1 }), ...(l.bands.y > 0 ? { LIVERY: 1 } : {}) }; m.customProgramCacheKey = () => 'car-file'; const out = alphaHint(m, '2.0') as typeof m & { glow: number[] }; out.glow = glow.value; return out;
}
