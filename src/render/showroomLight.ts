import * as THREE from 'three';

/**
 * What the car sees, worked out for each direction: concrete walls, a floor with the sun on it round the car, the opening in the roof
 * with its frame, one bright strip of light over the car from end to end, and a long cloth lamp along each side. Between them it is dark, which is what makes a curved surface readable. All have clean edges, so every reflection is a shape that follows the body.
 */
export function studioLight(r: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(30, 96, 64), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 w; void main(){ w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 w; void main(){ vec3 d=normalize(w); float up=max(d.y,1e-3);
    float flat_=length(d.xz),h=d.y/flat_,side=abs(d.x)/flat_; vec2 w=d.xz/max(abs(d.x),abs(d.z)); // the walls of a square room
    vec3 c; if(d.y<0.){ vec2 p=d.xz/-d.y*.75; float lit=smoothstep(.25,-.25,max(abs(p.x)-3.5,abs(p.y)-4.1)); c=mix(vec3(.030,.031,.032),vec3(.11,.102,.09),lit)*mix(1.,.5,smoothstep(2.2,.9,length(p*vec2(1.,.45)))); c=mix(c,vec3(.05),smoothstep(-.09,-.05,h)); }
    else { c=vec3(.085,.087,.09)*mix(.62,1.05,smoothstep(.0,.35,h))*(1.-.35*smoothstep(.01,.004,abs(fract(h*max(abs(w.x),abs(w.y))*7.)-.5)));
      vec2 q=d.xz/up*4.9; if(h>.36) c=vec3(.022,.023,.025);
      vec2 o=q-vec2(3.6,2.4),g=abs(o)-vec2(3.5,4.1); float in_=smoothstep(.12,-.12,max(g.x,g.y))*smoothstep(.05,.11,abs(abs(o.y)-1.4))*smoothstep(.05,.11,abs(o.x)); c=mix(c,vec3(.9,.96,1.04),in_);
      vec2 k=abs(d.xz/up*4.)-vec2(.62,13.); c+=vec3(10.4,10.7,11.)*smoothstep(.06,-.06,max(k.x,k.y));
      // Lamps: a strip high on both long sides, softly shaded towards its ends
      float strip=smoothstep(.13,.145,h)*smoothstep(.30,.28,h)*smoothstep(.45,.62,side); c+=mix(vec3(1.,.96,.88)*2.6,vec3(.92,.97,1.)*1.9,step(0.,d.x))*strip*mix(.45,1.,smoothstep(.13,.3,h)); }
    gl_FragColor=vec4(c,1.); }` }); s.add(new THREE.Mesh(g, m));
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(s, 0.004, 0.1, 100, { size: 512 }).texture; p.dispose(); g.dispose(); m.dispose(); return t;
}

/**
 * How much light reaches each point of the floor. The car is drawn from below and from above as two height pictures; from every
 * point of the floor, rays go up in all directions and those that pass between the two heights are blocked by the car. Red: light
 * from all round, green: the sun.
 */
export function groundShade(r: THREE.WebGLRenderer, car: THREE.Object3D, width: number, length: number, sun: THREE.Vector3): THREE.WebGLRenderTarget {
  const s = new THREE.Scene(), old = car.parent, N = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const, low = new THREE.WebGLRenderTarget(256, 384, N), high = new THREE.WebGLRenderTarget(256, 384, N), a = new THREE.WebGLRenderTarget(256, 384, N), b = new THREE.WebGLRenderTarget(256, 384, N), keep = r.getRenderTarget(), auto = r.autoClear, alpha = r.getClearAlpha(); r.getClearColor(C); r.autoClear = true;
  const height = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { up: { value: 1 } }, vertexShader: 'varying float d; void main(){ vec3 transformed=position; \n#include <project_vertex>\n d=-mvPosition.z; }', fragmentShader: 'varying float d; uniform float up; void main(){ gl_FragColor=vec4(up>0.?d-1.:4.-d,0.,0.,1.); }' });
  s.add(car); s.overrideMaterial = height; const cam = new THREE.OrthographicCamera(-width / 2, width / 2, length / 2, -length / 2, 0, 5);
  // z runs up both pictures; x runs to the right seen from below and to the left seen from above
  cam.position.set(0, -1, 0); cam.up.set(0, 0, 1); cam.lookAt(0, 0, 0); r.setClearColor(0x000000, 0); r.setRenderTarget(low); r.render(s, cam); cam.position.set(0, 4, 0); cam.up.set(0, 0, 1); cam.lookAt(0, 0, 0); height.uniforms.up.value = 0; r.setRenderTarget(high); r.render(s, cam);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Camera(), pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, to: THREE.WebGLRenderTarget) => { const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 u;\n' + fragmentShader, uniforms, depthTest: false }); quad.material = m; quad.frustumCulled = false; r.setRenderTarget(to); r.render(quad, flat); m.dispose(); };
  const size = { value: new THREE.Vector2(width, length) }, rays = `uniform sampler2D lo,hi; uniform vec2 size; uniform vec3 sun; bool hit(vec2 q,float y){ vec4 A=texture2D(lo,q),B=texture2D(hi,vec2(1.-q.x,q.y)); return A.a>.5&&y>A.r-.01&&y<B.r+.01; }
    void main(){ vec2 p=(u-.5)*size; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))),open=0.,all=0.;
    for(int i=0;i<28;i++){ float a=(float(i)+j)*.2244; vec2 d=vec2(cos(a),sin(a)); for(int k=0;k<7;k++){ float s2=(float(k)+.5)/7.,c=sqrt(1.-s2),t=c/sqrt(s2),w=1.+c*.8,free=1.; float l=.02+.03*j; for(int n=0;n<16;n++){ vec2 q=(p+d*l)/size+.5; float y=l*t; if(y>1.9||q.x<0.||q.y<0.||q.x>1.||q.y>1.) break; if(hit(q,y)){ free=0.; break; } l*=1.32; l+=.015; } open+=free*w; all+=w; } }
    float s=0.; for(int i=0;i<14;i++){ float a=(float(i)+j)*2.39996,b=sqrt((float(i)+.5)/14.)*.045; vec3 d=sun+vec3(cos(a),0.,sin(a))*b; float free=1.; for(int n=0;n<44;n++){ float y=(float(n)+j)*.036; vec2 q=(p+d.xz/d.y*y)/size+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) break; if(hit(q,y)){ free=0.; break; } } s+=free; }
    gl_FragColor=vec4(pow(open/all,1.9),s/14.,0.,1.); }`;
  pass(rays, { lo: { value: low.texture }, hi: { value: high.texture }, size, sun: { value: sun } }, a);
  const blur = 'uniform sampler2D t; uniform vec2 d; void main(){ vec2 s=vec2(0.); float w=0.; for(int i=-3;i<=3;i++){ float k=exp(-float(i*i)*.18); s+=texture2D(t,u+d*float(i)).rg*k; w+=k; } gl_FragColor=vec4(s/w,0.,1.); }'; pass(blur, { t: { value: a.texture }, d: { value: new THREE.Vector2(1 / 256, 0) } }, b); pass(blur, { t: { value: b.texture }, d: { value: new THREE.Vector2(0, 1 / 384) } }, a);
  if (old) old.add(car); height.dispose(); quad.geometry.dispose(); low.dispose(); high.dispose(); b.dispose(); r.setRenderTarget(keep); r.setClearColor(C, alpha); r.autoClear = auto; return a;
}
const C = new THREE.Color();
