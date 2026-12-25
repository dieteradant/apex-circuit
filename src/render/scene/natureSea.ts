import * as THREE from 'three';
import { clamp } from '../../core/math';
import { air, NO_METAL } from '../atmosphere';
import { waves } from './natureTex';
import type { Stage } from './stage';

/**
 * Open water: five sizes of moving wave relief, sky mirrored by Fresnel, a glitter path under the sun, colour from the depth
 * of the bed (taken from the land grid), surf along the shore, and a horizon that melts into the haze.
 */
export function openSea(S: Stage, level: number) {
  const G = S.grid, w = G.n + 1, d = new Uint8Array(w * w * 4), span = G.n * G.cell; for (let i = 0; i < w * w; i++) { d[i * 4] = clamp((level - G.y[i]) / 14, 0, 1) * 255; d[i * 4 + 1] = clamp((G.y[i] - level) / 4 + 0.5, 0, 1) * 255; d[i * 4 + 3] = 255; }
  const bed = new THREE.DataTexture(d, w, w, THREE.RGBAFormat); bed.magFilter = bed.minFilter = THREE.LinearFilter; bed.needsUpdate = true; S.disposables.push(bed);
  const g = new THREE.PlaneGeometry(9000, 9000); g.rotateX(-Math.PI / 2); g.translate(G.x0 + span / 2, level, G.z0 + span / 2);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.bed = { value: bed }; s.uniforms.wav = { value: waves() }; s.uniforms.area = { value: new THREE.Vector3(G.x0 - G.cell / 2, G.z0 - G.cell / 2, 1 / (span + G.cell)) }; s.uniforms.airMix = air.airMix;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform sampler2D bed,wav; uniform vec3 area;')
      .replace('#include <map_fragment>', `float t=airMix[0].z, far=distance(cameraPosition,vWp); vec2 P=vWp.xz, sl=vec2(0.); float px=max(length(dFdx(P)),length(dFdy(P))), lost=0., h=0.;
        // Five sizes of wave, each run at its own speed and turned a little from the wind; sizes and turns share no measure, so no rows of repeats form.
        // Slope that is too fine for a pixel is not dropped but handed to the roughness, which spreads the sun into a road of light
        float gust=.55+.55*texture2D(wav,P*mat2(.96,-.28,.28,.96)/1130.+.3).b+.45*texture2D(wav,P*mat2(.5,.87,-.87,.5)/431.+vec2(t*.004,0.)).b; vec4 f0,f1;
        ${[[211, 0.31, 0.034, 0.55], [83, -0.52, 0.055, 0.6], [37, 0.93, 0.08, 0.7], [16.3, -0.17, 0.12, 0.75], [5.9, 1.37, 0.2, 0.6]].map(([tile, turn, run, amp], i) => { const c = Math.cos(turn).toFixed(4), n = Math.sin(turn).toFixed(4); return `{ mat2 R=mat2(${c},${n},-${n},${c}); vec4 w=texture2D(wav,P*R/${tile.toFixed(1)}-vec2(t*${run},${(i * 0.37).toFixed(2)})); float see=1.-smoothstep(${(tile * 0.03).toFixed(3)},${(tile * 0.3).toFixed(3)},px); sl+=R*(w.xy-.5)*${amp}*see; lost+=${(amp * amp * 0.03).toFixed(4)}*(1.-see); h+=(w.b-.42)*${(tile * 0.004 + 0.1).toFixed(3)}*see; ${i > 2 ? `f${i - 3}=w;` : ''} }`.replaceAll('--', '+').replaceAll('-vec2', '-vec2'); }).join('\n        ')}
        sl*=gust; vec2 bu=(P-area.xy)*area.z; vec4 bd=texture2D(bed,bu); float dep=bd.r*14.;
        // light that comes back out of the water: greener and paler over a shallow, sandy bed and through the top of a wave
        vec3 deep=vec3(.004,.022,.034),mid=vec3(.018,.1,.105),sand=vec3(.3,.26,.17); vec3 body=mix(mid,deep,1.-exp(-dep*.26))+vec3(.0,.03,.026)*max(h,0.); body=mix(body,sand,exp(-dep*.95)*.85);
        // foam: lines of surf that run up the shore and leave a torn net behind, and white tops where the gusts are strongest
        float net=1.-min(abs(f0.b-.42)*5.,1.)*min(abs(f1.b-.42)*4.,1.), run=fract(dep*.42+t*.07+f0.b*.5+gust*.8), shore=1.-smoothstep(.2,3.4,dep);
        float foam=shore*(smoothstep(.72,.97,run)+.55*smoothstep(0.,.72,run)*run)*smoothstep(.55,.95,net)*1.2+smoothstep(.55,.05,dep)*smoothstep(.45,.8,net);
        foam+=smoothstep(.34,.5,h*gust)*smoothstep(.6,.9,net)*.8*smoothstep(1600.,250.,far); foam=clamp(foam,0.,1.); diffuseColor.rgb=mix(body,vec3(.72,.75,.76),foam);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(clamp(sqrt(.075*.075+lost*gust*gust*1.6),.075,.34),.9,foam);')
      .replace('#include <metalnessmap_fragment>', NO_METAL).replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 wN=normalize(vec3(-sl.x,1.,-sl.y)); vec3 normal=normalize((viewMatrix*vec4(wN,0.)).xyz); vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_maps>', `#if defined(USE_ENVMAP)
        irradiance+=getIBLIrradiance(geometryNormal); vec3 wr=reflect(normalize(vWp-cameraPosition),wN); wr.y=abs(wr.y)+.1; // near the horizon the visible wave faces lean towards us and mirror higher sky
        radiance+=textureLod(envMap,envMapRotation*normalize(wr),roughnessToMip(material.roughness)).rgb*envMapIntensity;
      #endif`)
      .replace('#include <fog_fragment>', '#ifdef USE_FOG\n { vec4 hz=airHaze(vAirPos); gl_FragColor.rgb=mix(gl_FragColor.rgb,hz.rgb,max(hz.a,smoothstep(900.,4000.,far))); }\n#endif');
  };
  m.customProgramCacheKey = () => 'natureSea'; const q = S.mesh(g, m, { receive: false }); q.renderOrder = 3; // most of it is behind the land
}
