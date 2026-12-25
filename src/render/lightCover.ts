import * as THREE from 'three';
import { air, letGo } from './atmosphere';
import type { Stage } from './scene/stage';

/**
 * How much of the sky each spot of the circuit sees. Under trees, along the edge of a wood, below bridges and between houses most of it is
 * hidden, and that, more than anything else, gives outdoor light its depth. Worked out once per race on the graphics card: everything that
 * stands on the land is drawn from above as heights, and from each spot twelve looks go out to the highest thing on the way.
 */
const SIZE = 512, EDGE = 70, FLAT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const TOP = 'uniform vec4 rect; varying vec3 vP; vec4 above(vec3 p){ return vec4((p.xz-rect.xy)*rect.zw*2.-1.,-clamp(p.y*.0008,-.95,.95),1.); }';
export function coverSky(r: THREE.WebGLRenderer, S: Stage) {
  const t = S.t, G = S.grid, lo = [Math.min(...t.x) - EDGE, Math.min(...t.z) - EDGE], w = Math.max(...t.x) + EDGE - lo[0], h = Math.max(...t.z) + EDGE - lo[1], rect = { value: new THREE.Vector4(lo[0], lo[1], 1 / w, 1 / h) }, made: { dispose(): void }[] = [], own = <T extends { dispose(): void }>(o: T) => { made.push(o); return o; };
  const solid = own(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { rect }, vertexShader: `${TOP} void main(){ vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\n p=instanceMatrix*p;\n#endif\n vP=(modelMatrix*p).xyz; gl_Position=above(vP); }`, fragmentShader: 'varying vec3 vP; void main(){ gl_FragColor=vec4(vP.y,1.,0.,1.); }' }));
  // Trees come as lists of place, half width and height: a dome for each, which lets a little light through
  const crown = own(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { rect }, vertexShader: `${TOP} attribute vec4 iA,iB; varying vec3 vD; void main(){ vD=vec3(position.x,position.y*2.-1.,iB.z); vP=iA.xyz+vec3(vD.x*iB.y,iB.z,vD.y*iB.y)+vec3(modelMatrix[3].x,0.,modelMatrix[3].z); gl_Position=above(vP); }`, fragmentShader: 'varying vec3 vP,vD; void main(){ float d=dot(vD.xy,vD.xy); if(d>1.) discard; gl_FragColor=vec4(vP.y-vD.z*.45*d,.8,0.,1.); }' }));
  const land = own(new THREE.DataTexture(G.y as Float32Array<ArrayBuffer>, G.n + 1, G.n + 1, THREE.RedFormat, THREE.FloatType)); land.needsUpdate = true;
  const scene = new THREE.Scene(), cam = new THREE.Camera(), v = new THREE.Vector3(); S.group.updateMatrixWorld(true);
  S.group.traverse((o) => {
    const m = o as THREE.InstancedMesh, g = m.geometry as THREE.BufferGeometry | undefined, mat = m.material as THREE.Material; if (!m.isMesh || !g || Array.isArray(mat) || mat.transparent || mat instanceof THREE.ShaderMaterial) return; const tree = g.getAttribute('iB') && !m.castShadow; if (!tree && (g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry) return; if (m.isInstancedMesh && !m.count) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); if (g.boundingSphere!.radius < 0.8 || (!m.isInstancedMesh && v.copy(g.boundingSphere!.center).applyMatrix4(m.matrixWorld).setY(0).distanceTo(MID.set(lo[0] + w / 2, 0, lo[1] + h / 2)) - g.boundingSphere!.radius > Math.hypot(w, h) / 2)) return;
    let q = new THREE.Mesh(g, tree ? crown : solid); if (m.isInstancedMesh) { const i = new THREE.InstancedMesh(g, solid, 0); i.instanceMatrix = m.instanceMatrix; i.count = m.count; q = i; } q.matrixAutoUpdate = false; q.matrix.copy(m.matrixWorld); q.frustumCulled = false; scene.add(q);
  });
  const rt = (depth: boolean) => own(new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, depthBuffer: depth })), tops = rt(true), raw = rt(false), quad = new THREE.Mesh(own(new THREE.PlaneGeometry(2, 2))), pass = (f: string, uniforms: Record<string, THREE.IUniform>, to: THREE.WebGLRenderTarget) => { quad.material = own(new THREE.ShaderMaterial({ uniforms, vertexShader: FLAT, fragmentShader: `varying vec2 vUv; ${f}`, depthTest: false, depthWrite: false })); r.setRenderTarget(to); r.render(quad, cam); }; quad.frustumCulled = false;
  const old = r.getRenderTarget(), tm = r.toneMapping, col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), shadows = r.shadowMap.autoUpdate; r.toneMapping = THREE.NoToneMapping; r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); r.setRenderTarget(tops); r.clear(); r.render(scene, cam);
  // Red: share of the sky left at the ground. Green: height of the ground. Blue: how high the things that hide it reach
  pass(`uniform sampler2D tops,land; uniform vec4 rect,grid; float ground(vec2 p){ vec2 g=clamp((p-grid.xy)/grid.z,vec2(0.),vec2(grid.w-.001)),i=floor(g),f=g-i; ivec2 k=ivec2(i); return mix(mix(texelFetch(land,k,0).r,texelFetch(land,k+ivec2(1,0),0).r,f.x),mix(texelFetch(land,k+ivec2(0,1),0).r,texelFetch(land,k+ivec2(1,1),0).r,f.x),f.y); }
    void main(){ vec2 p=rect.xy+vUv/rect.zw; float y=ground(p),hid=0.,tall=0.,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      for(int a=0;a<12;a++){ float w=(float(a)+j)*.5235988,best=0.,top=0.,d=1.2; vec2 e=vec2(cos(w),sin(w)); for(int i=0;i<9;i++){ vec4 q=texture2D(tops,vUv+e*(d+j*d*.5)*rect.zw); float s=max(q.r-y-.6,0.)/d; s=s*s/(1.+s*s)*q.g*q.a; if(s>best){ best=s; top=q.r-y; } d*=1.6; } hid+=best; tall+=best*top; }
      float over=0.; for(int i=0;i<9;i++){ vec4 q=texture2D(tops,vUv+vec2(i%3-1,i/3-1)*2.*rect.zw); over+=q.g*q.a*smoothstep(2.,3.5,q.r-y)/9.; }
      vec2 m=smoothstep(vec2(0.),vec2(.05),vUv)*smoothstep(vec2(0.),vec2(.05),1.-vUv); gl_FragColor=vec4(1.-max(hid/12.,over*.92)*m.x*m.y,y,max(tall/max(hid,.01),3.),1.); }`, { tops: { value: tops.texture }, land: { value: land }, rect, grid: { value: new THREE.Vector4(G.x0, G.z0, G.cell, G.n) } }, raw);
  pass('uniform sampler2D t; void main(){ vec4 s=vec4(0.); for(int i=0;i<9;i++) s+=texture2D(t,vUv+vec2(i%3-1,i/3-1)*1.4/512.); gl_FragColor=s/9.; }', { t: { value: raw.texture } }, air.cover);
  air.coverRect.value[0].copy(rect.value); r.setRenderTarget(old); r.toneMapping = tm; r.shadowMap.autoUpdate = shadows; r.setClearColor(col, al); made.forEach((q) => (q instanceof THREE.Material ? letGo(r, q) : q.dispose()));
}
const MID = new THREE.Vector3();
