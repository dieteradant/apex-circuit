import * as THREE from 'three';
import { rooms } from './cityRooms';
import { fin, grime, unlit, WORLD_V } from './structuresKit';

/** How a building's outside is laid out. Metres; win = share of a bay that is window. */
export interface Facade { wall: THREE.ColorRepresentation; bay: number; floor: number; win: [number, number]; /** height of a shop floor at street level, 0 for none */ shop: number; /** share of rooms with a light on */ lit: number; /** 0 holes in a wall with curtains, 1 glass curtain wall, 2 bands of office windows, 3 no windows, 4 a lounge that is always lit, 5 homes behind decks: win = how deep the deck is (0 = built, or none), 1 for a walkway with doors and lamps */ kind: 0 | 1 | 2 | 3 | 4 | 5; seed: number; /** 0 plain, 1 deep grid of piers, 2 a second tone in every fourth bay, 3 windows shifted from floor to floor, 5 upright fins, 6 windows in one bay of three */ look?: number; /** at night: light thrown up the wall from its foot (above 0) or round its top (below 0) */ wash?: number }

/** Upright walls whose windows, reveals and rooms are worked out per pixel, so a tower costs four faces. */
export class Walls {
  private p: number[] = []; private n: number[] = []; private a: number[] = []; private b: number[] = []; private c: number[] = []; private d: number[] = []; private i: number[] = [];
  get empty() { return !this.i.length; }
  /** Wall from (x0, z0) to (x1, z1) as seen left to right from outside. u0 lets bays run on from the wall before; y2: height at its right end, if that differs. */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, f: Facade, u0 = 0, v0 = 0, y2 = y1) {
    const l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l, nz = (x1 - x0) / l, bays = Math.max(1, Math.round(l / f.bay)), s = this.p.length / 3, w = fin(f.wall).c;
    for (const [x, z, u, h] of [[x0, z0, 0, y1 - y0], [x1, z1, l, y2 - y0]]) for (const v of [0, h]) { this.p.push(x, y0 + v, z); this.n.push(nx, 0, nz); this.a.push(u0 + u, v0 + v, v0 + h, f.seed); this.b.push(l / bays, f.floor, f.win[0], f.win[1]); this.c.push(w[0], w[1], w[2], f.lit); this.d.push(f.kind, f.shop, f.look ?? 0, f.wash ?? 0); }
    this.i.push(s, s + 2, s + 1, s + 1, s + 2, s + 3);
  }
  /** Walls round an outline and a flat or leaning roof on top. Corners run left to right as seen from outside; faces: another front for single walls, tops: height of each corner if not all are y1. */
  ring(q: [number, number][], y0: number, y1: number, f: Facade, v0 = 0, faces: (Facade | undefined)[] = [], tops?: number[]) {
    q.forEach((a, k) => { const e = (k + 1) % q.length, b = q[e]; this.wall(a[0], a[1], b[0], b[1], y0, tops?.[k] ?? y1, { ...(faces[k] ?? f), seed: f.seed + k * 7 }, 0, v0, tops?.[e] ?? y1); });
    const n = this.p.length / 3, L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) || 1, ex = (q[1][0] - q[0][0]) / L, ez = (q[1][1] - q[0][1]) / L; q.forEach(([a, b], k) => { this.p.push(a, tops?.[k] ?? y1, b); this.n.push(0, 1, 0); this.a.push(a * ex + b * ez, b * ex - a * ez, 0, f.seed); /* sheets of roofing run with the walls */ this.b.push(1, 1, 0, 0); this.c.push(0.17, 0.17, 0.165, 0); this.d.push(3, 0, 0, 0); });
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(q.map(([x, z]) => new THREE.Vector2(x, z)), [])) { const up = (q[b][1] - q[a][1]) * (q[c][0] - q[a][0]) - (q[b][0] - q[a][0]) * (q[c][1] - q[a][1]) > 0; this.i.push(n + a, n + (up ? b : c), n + (up ? c : b)); }
  }
  /** Four walls and a flat roof round a box centred on x, z. Faces: front, right, back, left. */
  box(x: number, z: number, yaw: number, w: number, l: number, y0: number, y1: number, f: Facade, v0 = 0, faces: (Facade | undefined)[] = []) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (a: number, b: number): [number, number] => [x + a * c + b * s, z - a * s + b * c]; this.ring([P(-w / 2, l / 2), P(w / 2, l / 2), P(w / 2, -l / 2), P(-w / 2, -l / 2)], y0, y1, f, v0, faces);
  }
  geometry() { const g = new THREE.BufferGeometry(), F = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); F('position', this.p, 3); F('normal', this.n, 3); F('fa', this.a, 4); F('fb', this.b, 4); F('fc', this.c, 4); F('fd', this.d, 4); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

/** day: how much daylight finds its way into a room (radiance). street: light a lit town throws back up its own walls. deep: look into the rooms, or only see their back walls lit. */
export function facadeMaterial(day: number, street = 0, deep = true) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { grime: { value: grime() }, rooms: { value: rooms() }, dayIn: { value: day }, street: { value: street } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fa,fb,fc,fd; varying vec4 vA; flat varying vec4 vB,vC,vD; varying vec3 vWp,vWn;').replace(...WORLD_V).replace('#include <uv_vertex>', '#include <uv_vertex>\n vA=fa; vB=fb; vC=fc; vD=fd;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vA; flat varying vec4 vB,vC,vD; varying vec3 vWp,vWn; uniform sampler2D grime,rooms; uniform float dayIn,street;
      float hs(vec2 p,float k){ vec3 q=fract(vec3(p.xyx+k*7.13)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      // One picture of the room sheet: o = its corner, z = its size, u = place in it with y up. Never reads its neighbours
      vec4 pic(vec2 o,vec2 z,vec2 u,float lod){ vec2 e=.6*exp2(lod)/(z*2048.); return textureLod(rooms,o+clamp(vec2(u.x,1.-u.y),e,1.-e)*z,lod); }
      float inside(vec2 q,vec2 lo,vec2 hi,vec2 w){ vec2 a=clamp((q-lo)/w+.5,0.,1.)*clamp((hi-q)/w+.5,0.,1.); return a.x*a.y; }
      // The other side of the street in a pane: dark blocks with their windows, signs low down. a = how much of the sky they hide
      vec4 across(vec3 r,vec3 n,float w){ float d=max(dot(r,n),.06),t=17./d; vec2 h=vec2(dot(vWp.xz,vec2(n.z,-n.x))+dot(r.xz,vec2(n.z,-n.x))*t,vWp.y+r.y*t); float b=floor(h.x/19.),up=smoothstep(1.5,-1.5,h.y-14.-34.*hs(vec2(b,3.),1.)); vec2 g=h/vec2(2.6,3.3),i=floor(g),f=g-i; float k=clamp(w*t*.3,0.,1.),on=step(hs(i,b),.3),wn=mix(smoothstep(.12,.24,f.x)*smoothstep(.88,.76,f.x)*smoothstep(.2,.35,f.y)*smoothstep(.85,.7,f.y)*on*(.35+.3*sin(f.x*44.))*hs(i,7.),.07,k); vec3 c=mix(vec3(1.,.72,.42),vec3(.8,.92,1.),hs(i,5.))*wn*.3;
        vec2 sc=vec2(fract(h.x/5.)-.5,fract(h.y/6.)-.5); float sg=hs(vec2(floor(h.x/5.),floor(h.y/6.)),9.); c+=(.55+.45*cos(6.28*(sg*7.+vec3(0.,.33,.67))))*step(sg,.22)*(1.-.75*k)*smoothstep(17.,6.,h.y)*step(0.,h.y)*smoothstep(.2+k*.2,.05,abs(sc.x)-.1*step(.2,sg))*smoothstep(.45,.3,abs(sc.y))*.45; return vec4(c*up,up); }`)
      .replace('#include <map_fragment>', `
      vec3 wN=normalize(vWn),wT=normalize(vec3(wN.z,0.,-wN.x)+vec3(1e-5,0.,0.)); vec3 ray=vWp-cameraPosition; ray=normalize(ray); vec3 dv=vec3(dot(ray,wT),ray.y,max(dot(ray,-wN),.03));
      vec2 m=vA.xy; vec4 gr=texture2D(grime,m*vec2(.09,.05)),gf=texture2D(grime,m*vec2(.8,.8)); vec3 wall=vC.rgb*(.66+.6*gr.r)*(.9+.2*gf.b)*(1.-.34*gr.g*smoothstep(.42,.66,gr.r)*step(vD.x,2.5)); vec3 emit=vec3(0.); float glass=0.,metal=0.; vec2 tilt=vec2(0.); vec2 fw=max(fwidth(m),vec2(1e-4)); float gRough=.85; vec3 town=vec3(1.);
      // Where the sun comes from as this wall sees it: metres sideways and up for each metre out
      float sn=dot(airSun[0],wN),sunny=street>0.?0.:smoothstep(.0,.1,sn); vec2 sw=vec2(dot(airSun[0],wT),airSun[0].y)/max(sn,.12);
      #ifdef USE_FOG
        sunny*=1.-airMix[0].w;
      #endif
      if(street>0.){ vec4 g3=texture2D(grime,vec2(dot(vWp.xz,vec2(.7,.4)),vWp.y)*vec2(.0045,.006)); town=mix(vec3(1.18,.84,.58),mix(vec3(.66,.84,1.2),vec3(1.1,.7,1.),smoothstep(.45,.55,g3.b)),smoothstep(.42,.6,g3.r)); } // which part of the town's light reaches this wall
      if(vD.x<2.5||(vD.x>3.5&&vD.x<4.5)||(vD.x>4.5&&m.y<vD.y)){
        bool shop=m.y<vD.y; float look=shop?0.:vD.z; vec2 cs=shop?vec2(vB.x*(vB.x<2.4?3.:1.),max(vD.y,1.)):vB.xy, g=vec2(m.x,shop?m.y:m.y-vD.y)/cs, id=floor(g); if(look>2.5&&look<3.5){ g.x+=.5*mod(id.y,2.); id=floor(g); } vec2 q=(g-id)*cs, win=shop?vec2(.9,.8):vB.zw, lo=vec2(cs.x*(1.-win.x)*.5,shop?.1:cs.y*(1.-win.y)*(vD.x>.5?.5:.68)), hi=lo+cs*win; float kind=vD.x>4.5?0.:vD.x, S=floor(vA.w+.5); /* as handed over it wavers in its last digits from pixel to pixel, and the dice below would make snow of that */ bool band=kind>1.5&&kind<2.5&&!shop&&look!=1.; if(band){ lo.x=-1.; hi.x=cs.x+1.; }
        float topRow=step(vA.z-.7,m.y), rd=shop?.35:kind>.5&&kind<1.5?.05:kind>3.5?.1:look==1.?.6:.24;
        vec3 tone=vC.rgb; if(look==2.&&mod(id.x+floor(S*.31),4.)<1.){ wall*=mix(vec3(.38,.4,.44),vec3(1.5,1.45,1.35),step(max(tone.r,tone.b),.16)); }
        float open=inside(q,lo,hi,fw)*(1.-topRow)*(look==6.?step(mod(id.x+S,3.),.5):1.); vec2 p=q+dv.xy/dv.z*rd; float pane=inside(p,lo,hi,fw+.004);
        // tiles, floor lines, panel joints and a drip shadow under sills
        if(kind<.5||kind>1.5){ vec2 tl=m/(fract(S*.37)<.5?vec2(.235,.07):vec2(.1,.1)),tf=fract(tl); float far=clamp(1.-max(fw.x*9.,fw.y*18.),0.,1.); if(far>0.){ wall*=1.-(1.-smoothstep(.0,.12,min(tf.x,1.-tf.x))*smoothstep(.0,.16,min(tf.y,1.-tf.y)))*.32*far; wall*=1.+(hs(floor(tl),S)-.5)*.22*far; } }
        float joint=1.-smoothstep(.012,.012+fw.y*1.5,abs(q.y-.02)); wall*=1.-.35*joint*smoothstep(.4,.05,fw.y); if(kind<.5&&!shop) wall*=1.-.4*smoothstep(.5,0.,lo.y-q.y)*step(q.y,lo.y)*inside(vec2(q.x,0.),vec2(lo.x,-1.),vec2(hi.x,1.),fw);
        if((kind<.5||kind>1.5)&&!shop){ float le=cs.y-q.y; float dl=min(.2*sw.y,1.1); wall*=(1.-mix(.42*exp(-le*le*12.),.58*smoothstep(dl+.02+fw.y,dl-.02-fw.y,le),sunny)*smoothstep(.6,.12,fw.y))*(1.+.35*smoothstep(.17,.13,q.y)*smoothstep(.3,.08,fw.y)); } // a ledge at every floor: its edge catches light, the wall below it lies in its shade
        if(look==6.&&open<.5){ vec2 a=vec2(cs.x*.07,.2),e=cs-vec2(cs.x*.07,.26); float in1=inside(q,a,e,fw),near=smoothstep(.5,.1,fw.y); wall*=1.+(hs(id,S+2.)-.5)*.16*near; wall*=1.-in1*(1.-inside(q+sw*.09,a,e,fw+.02))*mix(.22,.55,sunny)*near; wall*=1.+.16*(1.-in1)*sunny*near; } // blank bays: panels set back a little
        // window bars
        float n=shop?4.:kind>.5?1.:2.; float bx=(p.x-lo.x)/(hi.x-lo.x)*n, bar=1.-smoothstep(.0,.03+fw.x,abs(fract(bx+.5)-.5)*(hi.x-lo.x)/n-.022); if(band) bar=1.-smoothstep(.0,.03+fw.x,min(q.x,cs.x-q.x)-.03); if(shop) bar=max(bar,1.-smoothstep(0.,.02+fw.y,abs(p.y-cs.y*.7)-.025)); float edge=1.-inside(p,lo+.045,hi-.045,fw); float frame=clamp(max(bar,edge),0.,1.);
        // the room behind: which picture hangs on its back wall, and in what light
        bool wide=kind>.5&&!shop; vec2 room=vec2(wide?floor(id.x/3.):id.x,id.y); float r0=hs(room,S),r1=hs(room+31.7,S+3.),r2=hs(id+11.3,S+5.),on=step(r0,vC.w); if(kind>.5&&kind<2.5&&!shop) on=max(step(hs(vec2(floor(id.x/9.),id.y),S),vC.w*.7),step(r0,vC.w*.6)); if(shop) on=step(.08,r0); if(kind>3.5) on=1.;
        float shine=shop?mix(.4,1.3,hs(room+3.,S)):kind>.5?.17*exp2(3.*fract(r1*57.3+r0*9.1)):.065*exp2(4.4*fract(r1*57.3+r0*9.1)), st=floor(hs(room,S+17.)*5.999),pw=(shop?1024.:256.)/(wide?cs.x*3.:cs.x); vec3 warm=shop?vec3(1.):kind>.5?(r1<.6?vec3(1.,.9,.74):r1<.9?vec3(.82,.93,1.):vec3(1.,.72,.42)):(r1<.62?vec3(1.,.68,.36):r1<.86?vec3(1.,.84,.6):r1<.95?vec3(.62,.78,1.):vec3(1.,.5,.62));
        vec2 so=shop?vec2(mod(st,2.)*.5,.25+floor(st*.5)*.25):vec2((kind>.5?4.:0.)+floor(hs(room,S+9.)*3.999),0.)*.125,sz=shop?vec2(.5,.25):vec2(.125); float lod=clamp(log2(pw*max(sqrt(fw.x*fw.y),fw.x*.5))-.6,0.,shop?5.:4.),farK=smoothstep(.35,.9,max(fw.x/cs.x,fw.y/cs.y)),see0=open*pane,plain=wide?max(smoothstep(.12,.6,shine),step(.02,dayIn)):1.; vec3 inner=vec3(0.); // in a dim office the white boards must not hang in the dark by themselves
        if(see0>.003&&on+dayIn>.02){
        if(farK<.97){ ${deep ? `float W=wide?cs.x*3.:cs.x, x0=wide?mod(id.x,3.)*cs.x:0.; vec3 R=vec3(W,cs.y,shop?3.4+r1*2.:kind>.5?6.:3.4),P=vec3(p.x+x0,clamp(p.y,.01,cs.y-.01),0.); vec3 tt=(step(vec3(0.),dv)*R-P)/(dv+vec3(1e-5)*sign(dv)); tt=max(tt,vec3(0.)); float tm=min(tt.x,min(tt.y,tt.z)); vec3 h=P+dv*tm; vec2 hu=h.xy/R.xy; float dz=h.z/R.z;
        float back=step(tt.z,tm+1e-4),flo=step(tt.y,tm+1e-4)*(1.-back); vec3 c; if(back>.5) c=pic(so,sz,hu,lod).rgb; else if(flo>.5) c=dv.y<0.?pic(so,sz,vec2(hu.x,.03+.1*(1.-dz)),lod+2.).rgb*.6:vec3(.42)*warm; else c=pic(so,sz,vec2((h.x<.5*W?0.:1.)+(h.x<.5*W?1.:-1.)*(1.-dz)*.4,hu.y),lod+.5).rgb*.7;
        float tube=flo*step(0.,dv.y)*step(abs(fract(h.x/(kind>.5||shop?2.2:9.)+.2)-.5),kind>.5||shop?.34:.06)*step(abs(fract(h.z/2.+.3)-.5),.09); c=mix(vec3(.2),c*mix(1.12,.8,dz),plain); inner=c*(on*warm*shine*(shop?1.5:1.)+dayIn*(1.15-.75*dz)*1.6)*mix(1.,1.9,smoothstep(.62,1.,max(c.r,max(c.g,c.b)))*on)+tube*on*warm*5.*shine;
        if(shop){ float fr=st<.5||st==2.?0.:st==1.?1.:st==3.?2.:st>4.5?3.:-1.,zm=1.+1.1*r2; vec2 w=(P.xy+dv.xy/dv.z*zm)/R.xy; if(fr>=0.&&zm<tm*dv.z&&w==clamp(w,0.,1.)){ vec4 f=pic(vec2(fr*.25,.125),vec2(.25,.125),w,max(lod-1.,0.)); inner=mix(inner,f.rgb/max(f.a,.2)*(on*shine*.62+dayIn*1.5),f.a); } }` : `vec3 c=pic(so,sz,vec2((p.x+(wide?mod(id.x,3.)*cs.x:0.))/(wide?cs.x*3.:cs.x),p.y/cs.y),lod).rgb; c=mix(vec3(.2),c,plain); inner=c*(on*warm*shine*(shop?1.5:1.)+dayIn);`} }
        // blinds and curtains
        float bl=kind<.5&&!shop?step(r2,.5):0.,drop=kind>.5?step(.45,r2)*(r2-.45)*1.2:0.; vec3 cloth=mix(vec3(.78,.72,.6),vec3(.62,.66,.7),r1)*(.78+.22*sin(p.x*38.+r2*20.)); float part=smoothstep(.0,.03,abs(p.x-(lo.x+hi.x)*.5)-.32*step(r1,.35)); inner=mix(inner,cloth*(on*warm*shine*.5+dayIn*.9),bl*part); inner=mix(inner,vec3(.7,.69,.66)*(on*warm*.42*shine+dayIn)*(.85+.15*sin(p.y*70.)),step((hi.y-p.y)/(hi.y-lo.y),drop)*step(kind,2.5)*(shop?0.:1.));
        inner=mix(inner,warm*on*shine*.42+dayIn*.3,farK); }
        // Bills stuck to the inside of a shop's glass
        if(shop){ vec2 pw=vec2((hi.x-lo.x)/4.,0.); float c=floor((p.x-lo.x)/pw.x),a=hs(vec2(c+id.x*4.,S),6.); vec2 b=vec2(p.x-lo.x-(c+.5)*pw.x,p.y-lo.y-mix(.5,1.35,fract(a*17.))); if(a<.3){ vec2 sz=vec2(.26,.36)*(.7+fract(a*31.)*.6),e=abs(b)/sz; float on1=clamp((1.-max(e.x,e.y))/max(fw.x*4.,.01),0.,1.); vec3 ink=mix(vec3(.75,.73,.68),vec3(hs(vec2(c,id.x),1.),hs(vec2(c,id.x),2.),hs(vec2(c,id.x),3.))*.5+.12,.65*step(e.y,.45+.4*fract(a*53.))); inner=mix(inner,ink*(inner*.35+.035+dayIn),on1); } }
        if(!shop&&kind<2.5&&id.y>.5&&fw.y<.12&&mod(id.x,3.)<.5){ vec2 a=vec2(abs(p.x-(kind<.5?lo.x+(hi.x-lo.x)*.25:cs.x*.5)),hi.y-.22-p.y); float tr=clamp((.13-a.x-a.y*.55)/fw.y+.5,0.,1.)*step(0.,a.y); inner=mix(inner,vec3(.5,.02,.015)*(.06+dayIn*3.+dot(inner,vec3(.3))),tr); }
        float shut=sunny*open*(1.-inside(p+sw*rd,lo,hi,fw+.03)); vec3 reveal=wall*(.35+.4*step(p.y,lo.y)); /* shut: the sun does not get past the lintel and the side of the opening */ vec3 fcol=kind>.5?vec3(.11,.115,.12):mix(vec3(.42),vec3(.07),step(.5,hs(vec2(1.),S))); float see=pane*(1.-frame*(1.-farK*.6)); wall=mix(wall,mix(reveal,fcol,pane),open); glass=open*see; wall*=1.-.62*shut; inner*=1.-.4*shut; wall=mix(wall,kind>.5?vec3(.035,.045,.05):vec3(.012),glass); emit=inner*glass*(kind>3.5?.45:.8);
        tilt=(vec2(hs(id,S+8.),hs(id,S+9.))-.5)*.016*glass; gRough=mix(mix(.86,.5,open*pane),.045,glass); metal=glass*(wide?.55:shop?.2:.16);
        // A lit room shines on its own reveal and sill and a little on the wall round it
        if(on>.5&&dayIn<.02){ vec2 e=max(lo-q,q-hi); emit+=vC.rgb*warm*shine*(open*(1.-pane)*.8+(1.-open)*.13*exp(-max(max(e.x,e.y),0.)*4.5))*(1.-farK)*(1.-topRow)*(shop?.6:1.); }
        if(glass>.01){ vec3 rn=normalize(wN+wT*tilt.x*2.+vec3(0.,tilt.y*2.,0.)),rr=reflect(ray,rn); vec4 o=farK<.9?across(rr,wN,max(fw.x,fw.y)):vec4(.035,.03,.025,.8); float fr=.05+.95*pow(1.-dv.z,5.); metal*=1.-o.a*.8; emit+=(o.rgb*(1.-step(.02,dayIn))+vec3(.5,.47,.42)*dayIn*o.a*(1.-.55*step(.0,o.r-.02)))*glass*max(fr,wide?.4:.12); }
        if(kind>.5&&kind<1.5&&!shop) wall=mix(wall,vC.rgb*.7,(1.-open)*.5);
        if(look==5.){ // fins stand out from the glass: seen from the side they close up
          float sp=cs.x*.5,a=m.x/sp,k=.34*abs(dv.x)/(dv.z*sp),f=fract(a),aw=fw.x/sp,far=smoothstep(.3,.8,aw),fs=mix(smoothstep(-aw,aw,k-(dv.x>0.?1.-f:f)),min(k,1.),far),fc=mix(1.-smoothstep(.05,.05+aw,abs(fract(a+.5)-.5)),.1,far),cv=max(fs,fc); vec3 fk=mix(vec3(.5,.52,.53),tone*1.6+.05,.5);
          wall=mix(wall,fk*mix(.55,1.,fc),cv); emit=emit*(1.-cv)+fk*emit*fs*.35; glass*=1.-cv; metal*=1.-cv; gRough=mix(gRough,.45,cv); }
      } else if(vD.x>4.5){ // homes: a deck in front of each, or a walkway with their doors
        float H=vB.y,D=vB.z,lane=vB.w,S=floor(vA.w+.5),wide=vB.x,fl=floor((m.y-vD.y)/H),qy=m.y-vD.y-fl*H,yc=H-.2,topRow=step(vA.z-.9,m.y),st=fract(S*.137),near=1.-smoothstep(.25,.7,fw.x/wide); vec3 d=dv/dv.z,base=wall; vec2 b=vec2(m.x,qy)+d.xy*D;
        float slab=max(1.-smoothstep(.1-fw.y,.1+fw.y,qy),smoothstep(yc-fw.y,yc+fw.y,qy)),rail=(1.-smoothstep(1.12-fw.y,1.12+fw.y,qy))*(st<.5?1.:st<.75?mix(.35,1.-smoothstep(.16,.16+fw.x*9.,abs(fract(m.x*8.)-.5)),clamp(1.-fw.x*12.,0.,1.)):.72); if(D<.01){ slab=0.; rail=0.; }
        // what the eye meets inside: back wall, ceiling, floor or the wall between two homes
        float z=D,hit=0.,two=wide*2.,s0=floor(m.x/two); if(b.y>yc){ z=(yc-qy)/d.y; hit=1.; } else if(b.y<.08){ z=(.08-qy)/d.y; hit=2.; } if(lane<.5&&floor(b.x/two)!=s0){ float zs=((d.x>0.?s0+1.:s0)*two-m.x)/d.x; if(zs<z){ z=zs; hit=3.; } } vec3 c=base; vec2 e=vec2(m.x,qy)+d.xy*z;
        float bi=floor(e.x/wide),bx=e.x-bi*wide,home=lane>.5?bi:floor(e.x/two),r0=hs(vec2(home,fl),S),r1=hs(vec2(home+31.7,fl),S+3.),r2=hs(vec2(bi,fl),S+5.),on=step(r0,vC.w),sh=.07*exp2(4.*fract(r1*57.3+r0*9.1)); vec3 warm=r1<.6?vec3(1.,.7,.38):r1<.85?vec3(1.,.86,.64):r1<.95?vec3(.64,.8,1.):vec3(1.,.5,.6),lamp=st<.5?vec3(.86,1.,.93):vec3(1.,.84,.6),glow=vec3(0.),room=vec3(0.); float g=0.;
        if(hit<.5){ vec2 lo=lane>.5?vec2(1.65,1.15):vec2(.22,.1),hi=lane>.5?vec2(wide-.35,2.):vec2(wide-.22,2.12); g=inside(vec2(bx,e.y),lo,hi,fw); float fr=1.-smoothstep(.025,.025+fw.x,min(abs(bx-(lo.x+hi.x)*.5),min(bx-lo.x,hi.x-bx))); vec3 cloth=mix(mix(vec3(.8,.74,.62),vec3(.5,.56,.62),step(.5,r2)),mix(vec3(.62,.36,.26),vec3(.36,.5,.38),step(.93,r2)),step(.86,r2))*(.8+.2*sin(e.x*36.+r2*20.)*near); float shut=lane>.5?1.:step(.3,fract(r2*17.)); // most have drawn their curtains
          room=mix(vec3(.3,.26,.21)*(.5+.5*smoothstep(0.,2.,e.y)),cloth,shut); room=room*(on*warm*sh*(shut>.5?1.1:1.7)+dayIn*(shut>.5?1.3:.35)); c=mix(c,vec3(.02),g); c=mix(c,vec3(.45),g*fr*near); g*=1.-fr*near;
          if(lane>.5){ float dr=inside(vec2(bx,e.y),vec2(.32,.05),vec2(1.2,2.05),fw); c=mix(c,mix(vec3(.2,.24,.27),vec3(.3,.17,.1),step(.6,fract(S*.21)))*(1.-.5*smoothstep(.03,0.,abs(bx-1.08))*step(abs(e.y-1.),.12)),dr); } else { float ac=inside(vec2(bx,e.y),vec2(wide-1.,.12),vec2(wide-.2,.72),fw)*step(mod(bi,2.),.5); c=mix(c,vec3(.55,.56,.54)*(1.-.6*smoothstep(.25,.2,distance(vec2(bx,e.y),vec2(wide-.68,.42)))),ac); g*=1.-ac; } }
        else c*=hit<1.5?.62:hit<2.5?.5:.8;
        float ln=dot(airSun[0],wN),ay=ln>.02?airSun[0].y/ln*z:0.; c*=mix(1.,.5,z/max(D,.01)*step(.01,D))*(street>0.?1.:1.-.45*step(yc,e.y+ay)*step(.01,D)); // the deck above keeps the sun out
        if(street>0.){ float x=bx-.76; if(lane>.5){ glow=c*lamp*(hit<.5?1.5*exp(-x*x*1.1-(e.y-2.3)*(e.y-2.3)*.9):hit<1.5?1.1*exp(-x*x*1.4):.3); float a=max(.17,fw.x*.7); if(hit>.5&&hit<1.5) glow+=lamp*9.*(.17/a)*step(abs(x),a)*step(abs(z-D*.55),.13); } else if(r2<.16) glow=c*warm*(hit<1.5?.8:.4); glow+=c*warm*on*sh*(hit<.5?.12*(1.-g):.35); }
        // washing hung up behind the rail
        if(lane<.5&&D>.5&&near>0.&&r2<.42&&hit!=3.){ vec2 v=vec2(m.x,qy)+d.xy*min(D*.45,z); float k=floor(v.x/.46),a=hs(vec2(k,fl),S+2.),w=.3+.4*fract(a*13.); if(a<.72&&v.y<2.06&&v.y>2.06-w*1.5&&abs(v.x/.46-k-.5)<.42){ float kf=near; c=mix(c,(a<.3?vec3(.72):a<.45?vec3(.12,.18,.34):a<.55?vec3(.5,.12,.1):vec3(.4,.46,.5))*.75,kf); glow*=1.-kf*.7; g*=1.-kf; } }
        float cover=max(max(slab,rail),topRow); vec3 rc=st<.5?base:st<.75?vec3(.16,.17,.18):mix(vec3(.1,.16,.18),c,.3); rc*=1.-.3*smoothstep(.06,0.,abs(qy-1.12)); wall=mix(c,mix(rc,base*1.1,max(slab,topRow)),cover); emit=(glow+room*g)*(1.-cover); glass=g*(1.-cover); wall=mix(wall,vec3(.012),glass); metal=glass*.16; gRough=mix(.86,.06,glass);
      }
      if(vWn.y>.5){ // roofing felt in sheets: patched, stained where water stands, now and then painted
        float S=floor(vA.w+.5),k=hs(vec2(S,3.),1.),nr=smoothstep(.35,.06,max(fw.x,fw.y)); vec4 a=texture2D(grime,m*.023+S*.13),b=texture2D(grime,m*.17); vec2 u=vec2(m.x/1.05,m.y/7.5+.37*floor(m.x/1.05)),s=abs(fract(u)-.5); vec3 coat=k<.3?vec3(.13,.185,.15):k<.58?vec3(.215,.21,.2):k<.8?vec3(.11,.112,.118):vec3(.2,.135,.11);
        wall=coat*(.55+.8*a.r)*(.86+.28*b.b)*(1.+(hs(floor(u),S)-.5)*.3*nr)*(1.-.45*nr*max(smoothstep(.465-fw.x,.49,s.x),smoothstep(.492-fw.y*.2,.498,s.y))); float w=smoothstep(.5,.6,a.r*.45+b.r*.55); wall*=1.-.38*w; gRough=mix(.92,.6,w); }
      if(street>0.) emit+=vec3(.034,.027,.022)*(1.-exp(-distance(vWp,cameraPosition)*.0013))*exp(-max(vA.y,0.)*.007); // the lit air in between
      if(street>0.&&vD.w!=0.&&vWn.y<.5){ float k=fract(floor(vA.w+.5)*.173); vec3 w=k<.45?vec3(1.,.72,.42):k<.7?vec3(.5,.72,1.):k<.85?vec3(1.,.36,.5):vec3(.42,1.,.86); float y=max(m.y-vD.y,0.),up=vD.w>0.?exp(-y*.055):exp(-max(vA.z-m.y,0.)*.16); emit+=(wall+.02)*(1.-glass)*w*abs(vD.w)*up*(.75+.5*gr.r); } // floodlit
      diffuseColor.rgb=wall; float gPane=glass;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;\n#ifdef USE_FOG\n roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.35),airMix[0].w);\n#endif').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gPane; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.5,.55)*metal*1.1+.03,gPane); /* a pane mirrors and lets through, but has no colour of its own that lamps could light: that made whole fronts one grey */')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(wT*tilt.x+vec3(0.,tilt.y,0.),0.)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=emit+gPane*vec3(.05,.052,.062)*street+diffuseColor.rgb*(1.-gPane)*town*street*(.4+.6*exp(-max(vA.y,0.)*.03));')
      // Street lamps hang low: their light fades up the wall
      .replace('#include <lights_fragment_begin>', unlit().replace(/(vec3 lamp=[^;]*;)/, '$1 lamp*=vWn.y>.5?0.:(.12+.88*exp(-max(vA.y-5.,0.)*.09));'));
  }; m.customProgramCacheKey = () => 'ct-facade' + +deep; return m;
}
