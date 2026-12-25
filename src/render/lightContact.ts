import * as THREE from 'three';

/** Where a car stands: its wheels, their radius, half the distance between the middles of the front and rear pair, and half their widths. */
export interface Stand { wheels: THREE.Object3D[]; R: number; x: [number, number]; half: [number, number] }
/**
 * How much sky the ground under and beside every car still sees: next to nothing in the wedge between tyre and road, a few percent under the floor, half of
 * it at the sill, and nearly all a metre and a half away. One draw call for the whole field. On low it also stands in for the sun's shadow.
 */
export class ContactShade {
  readonly mesh: THREE.InstancedMesh;
  constructor(private cars: { root: THREE.Object3D; length: number; halfW: number }[], strength: number, cast: THREE.Vector3 | null) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), slip = new THREE.Vector2(), I = (name: string, n: number, f: (c: (typeof cars)[number], s?: Stand) => number[]) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(cars.flatMap((c) => f(c, c.root.userData.stand))), n)); if (cast) slip.set(-cast.x, -cast.z).multiplyScalar(0.75 / Math.max(cast.y, 0.32));
    I('size', 2, (c) => [c.halfW, c.length / 2]); I('axle', 2, (c, s) => (s ? [s.wheels[0].position.z, s.wheels[2].position.z] : [c.length * 0.29, -c.length * 0.29])); I('feet', 4, (c, s) => (s ? [...s.x, ...s.half] : [c.halfW - 0.12, c.halfW - 0.12, 0.1, 0.1]));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { k: { value: strength }, slip: { value: slip }, sunK: { value: cast ? 0.6 : 0 } },
      vertexShader: 'attribute vec2 size,axle; attribute vec4 feet; uniform vec2 slip; varying vec2 p,o; flat varying vec2 s,ax; flat varying vec4 ft; void main(){ s=size; ax=axle; ft=feet; p=position.xz*(size+.95+abs(slip.x)+abs(slip.y)); vec3 w=mat3(instanceMatrix)*vec3(p.x,0.,p.y); o=vec2(dot(instanceMatrix[0].xz,slip),dot(instanceMatrix[2].xz,slip)); gl_Position=projectionMatrix*viewMatrix*vec4(w+instanceMatrix[3].xyz+vec3(0.,.012,0.),1.); }',
      fragmentShader: `varying vec2 p,o; flat varying vec2 s,ax; flat varying vec4 ft; uniform float k,sunK; float box(vec2 q,vec2 b,float r){ vec2 d=abs(q)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
        void main(){ float d=box(p,s-.05,.32),out_=max(d,0.),in_=max(-d,0.);
          // Under the floor the open strip at the sill, seen from further and further in; outside it the flank stands in the way of half the sky
          float see=d<0.?(1.-.68*k)*.012/(.012+in_*in_):1.-.68*k*(1.-out_/sqrt(out_*out_+.16))*smoothstep(.9,.25,out_);
          // Tyres: across them the shade ends within a hand's breadth, along them the round of the tyre keeps the wedge dark for longer
          bool rear=abs(p.y-ax.y)<abs(p.y-ax.x); vec2 t=vec2(max(abs(abs(p.x)-(rear?ft.y:ft.x))-(rear?ft.w:ft.z),0.),max(abs(p.y-(rear?ax.y:ax.x))-.07,0.)); float e=length(t*vec2(1.,.62)); see*=1.-.97*exp(-e*e*150.)-.45*exp(-e*e*22.)*(1.-exp(-e*e*150.));
          float a=max(1.-see,sunK*(1.-smoothstep(-.12,.3,box(p-o,s*vec2(.95,.94),.4)))); if(a<.004) discard; gl_FragColor=vec4(0.,0.,0.,a); }` });
    this.mesh = new THREE.InstancedMesh(g, m, cars.length); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; // after the marks on the road, which lie in the shade too
  }
  update() {
    this.cars.forEach((c, i) => {
      const r = c.root, s = r.userData.stand as Stand | undefined; r.updateMatrix(); r.matrixWorld.copy(r.matrix); if (!s) { this.mesh.setMatrixAt(i, r.matrix); return; }
      // The body rolls and dives, the ground does not: lay the shade through the feet of the four wheels
      s.wheels.forEach((w, k) => P[k].set(w.position.x, w.position.y - s.R, w.position.z).applyMatrix4(r.matrix)); X.subVectors(P[0], P[1]).add(P[2]).sub(P[3]).normalize(); Z.subVectors(P[0], P[2]).add(P[1]).sub(P[3]); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y);
      M.makeBasis(X, Y, Z).setPosition(O.set(0, 0, 0).applyMatrix4(r.matrix)); const h = P[0].add(P[1]).add(P[2]).add(P[3]).multiplyScalar(0.25).sub(O).dot(Y); M.setPosition(O.addScaledVector(Y, h)); this.mesh.setMatrixAt(i, M);
    }); this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
const P = [0, 1, 2, 3].map(() => new THREE.Vector3()), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), O = new THREE.Vector3(), M = new THREE.Matrix4();
