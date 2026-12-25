/** Shaders that compute the sky of a race once, when it starts: air (after Hillaire 2020) and clouds marched through 3D noise. Lengths are km. */
export const QUAD = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const AIR = /* glsl */ `
const float RG=6360.,RT=6460.; const vec3 RAY=vec3(5.802e-3,13.558e-3,33.1e-3),OZO=vec3(.65e-3,1.881e-3,.085e-3); uniform float haze;
vec3 mixAt(float r){ float h=r-RG; return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.)); }
vec3 fade(vec3 d){ return RAY*d.x+vec3(4.4e-3*haze)*d.y+OZO*d.z; }
float toTop(float r,float m){ return max(0.,-r*m+sqrt(max(r*r*(m*m-1.)+RT*RT,0.))); }
float toGround(float r,float m){ float q=r*r*(m*m-1.)+RG*RG; return m<0.&&q>0.?-r*m-sqrt(q):-1.; }
const float HH=1132.2; // sqrt(RT*RT-RG*RG)
vec2 lutUv(float r,float m){ float p=sqrt(max(r*r-RG*RG,0.)),d=toTop(r,m),a=RT-r,b=p+HH; return vec2((d-a)/(b-a),p/HH); }`;
/** How much sunlight is left after crossing the air: across = angle, up = height. */
export const LUT_T = /* glsl */ `varying vec2 vUv; ${AIR}
void main(){ float p=HH*vUv.y,r=sqrt(p*p+RG*RG),a=RT-r,b=p+HH,d=a+vUv.x*(b-a),m=d<=0.?1.:clamp((HH*HH-p*p-d*d)/(2.*r*d),-1.,1.),L=toTop(r,m)/48.; vec3 s=vec3(0.); for(int i=0;i<48;i++){ float t=(float(i)+.5)*L; s+=fade(mixAt(sqrt(r*r+t*t+2.*r*m*t)))*L; } gl_FragColor=vec4(exp(-s),1.); }`;
const SUNT = `uniform sampler2D lutT; vec3 sunT(float r,float m){ return toGround(r,m)>0.?vec3(0.):texture2D(lutT,lutUv(r,m)).rgb*smoothstep(-.012,.004,m+sqrt(max(1.-RG*RG/(r*r),0.))); }`;
/** Light that has been scattered many times. */
export const LUT_M = /* glsl */ `varying vec2 vUv; ${AIR} ${SUNT}
void main(){ float ms=vUv.x*2.-1.,r=RG+.01+vUv.y*(RT-RG-.02); vec3 sun=vec3(sqrt(1.-ms*ms),ms,0.),L=vec3(0.),F=vec3(0.);
  for(int i=0;i<64;i++){ float c=1.-2.*(float(i)+.5)/64.,a=float(i)*2.39996,q=sqrt(1.-c*c); vec3 v=vec3(cos(a)*q,c,sin(a)*q); float g=toGround(r,v.y),D=g>0.?g:toTop(r,v.y),dt=D/20.; vec3 T=vec3(1.);
    for(int k=0;k<20;k++){ float t=(float(k)+.5)*dt; vec3 p=vec3(0.,r,0.)+v*t; float h=length(p); vec3 d=mixAt(h),e=fade(d),s=RAY*d.x+3.996e-3*haze*d.y,E=exp(-e*dt),I=(s-s*E)/max(e,1e-7); L+=T*I*sunT(h,dot(p,sun)/h)*.0796; F+=T*I; T*=E; }
    if(g>0.){ vec3 p=vec3(0.,r,0.)+v*g; float m=dot(p,sun)/RG; L+=T*sunT(RG+.01,m)*max(m,0.)*.25/3.1416; } }
  gl_FragColor=vec4(L/64./(1.-F/64.),1.); }`;
/** Seamless noise in a box: r billows (Perlin inside Worley cells), g b a finer and finer cauliflower. */
export const NOISE3 = /* glsl */ `varying vec2 vUv; uniform float z;
uvec3 H(ivec3 p){ uvec3 v=uvec3(p)*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(ivec3 p,int f){ p=((p%f)+f)%f; return vec3(H(p)>>8u)/16777215.; }
float per(vec3 x,int f){ ivec3 i=ivec3(floor(x)); vec3 w=fract(x),u=w*w*w*(w*(w*6.-15.)+10.); float s=0.; for(int k=0;k<8;k++){ ivec3 o=ivec3(k&1,(k>>1)&1,k>>2); vec3 c=vec3(o),m=mix(1.-u,u,c); s+=dot(h3(i+o,f)*2.-1.,w-c)*m.x*m.y*m.z; } return s; }
float wor(vec3 x,int f){ ivec3 i=ivec3(floor(x)); vec3 w=fract(x); float d=9.; for(int a=-1;a<2;a++) for(int b=-1;b<2;b++) for(int c=-1;c<2;c++){ ivec3 o=ivec3(a,b,c); vec3 q=vec3(o)+h3(i+o,f)-w; d=min(d,dot(q,q)); } return 1.-min(sqrt(d),1.); }
void main(){ vec3 p=vec3(vUv,z); float s=0.,a=1.,n=0.; int f=4; for(int i=0;i<6;i++){ s+=per(p*float(f),f)*a; n+=a; a*=.55; f*=2; } float b=clamp(.5+s*.8,0.,1.);
  float w4=wor(p*4.,4),w8=wor(p*8.,8),w16=wor(p*16.,16),w32=wor(p*32.,32); vec3 w=vec3(w4*.625+w8*.25+w16*.125,w8*.625+w16*.25+w32*.125,w16*.65+w32*.35);
  gl_FragColor=vec4(clamp((b-(1.-w.x)*.55)/(1.-(1.-w.x)*.55),0.,1.),w); }`;

const SPAN = 'const float SPAN=52.;';
/** Where the heaps stand, seen from above, on a square of SPAN km that repeats. Each heap is a family of domes on one flat foot; r their joint height squared (falling off outwards like an ellipsoid), g the height of the dome, b how far the heap has dissolved. */
export const HEAPS = /* glsl */ `precision highp sampler3D; varying vec2 vUv; uniform sampler3D N; uniform vec3 seed; uniform float cover,bank,thick; ${SPAN}
const float M=21.; vec4 rnd(vec2 p){ p=mod(p,M)+seed.xy*61.; vec4 q=fract(p.xyxy*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }
void main(){ vec2 g=vUv*M,c=floor(g); float cell=SPAN/M,S=0.,G=0.,B=0.,W=0.;
  for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 k=c+vec2(x,y); vec4 a=rnd(k),e=rnd(k+7.7); vec2 at=k+.5+(a.xy-.5)*.8; float crowd=texture(N,vec3((at/M).x*3.,(at/M).y,.37)+seed).r; /* they line up along the wind */ float big=a.z*a.z*a.z+(crowd-.5)*1.5+(cover-.36)*1.6; if(big<.07) continue;
    float R=mix(.26,1.6,min(big,1.)),age=smoothstep(.45,.0,big)*.8*e.w; float t=mix(e.x*3.14,.6+(e.x-.5)*.7,bank); vec2 u=vec2(cos(t),sin(t)); vec2 o=(g-at)*cell; o=vec2(dot(o,u)/mix(1.25,2.1,bank),dot(o,vec2(-u.y,u.x))/mix(.95,.8,bank));
    for(int j=0;j<9;j++){ vec4 q=rnd(k*3.+vec2(float(j)*5.3,float(j)*2.9)); float l=j==0?0.:sqrt(float(j)/9.)*.66*R,w=q.x*2.+float(j)*2.4,r=j==0?R*.7:R*mix(.3,.5,q.y)*(1.15-.5*l/R),h=min(R*mix(.5,1.05,q.z)*(1.-.75*l/R)*mix(1.,.55,bank)*(1.-age*.5)/thick,.94); if(j==8){ l=0.; r=R; h=R*.36/thick; }
      vec2 z=o-vec2(cos(w),sin(w))*l; float f=h*h*(1.-dot(z,z)/(r*r)); float m=exp(clamp(f*38.,-20.,30.)); S+=f*m; G+=h*m; B+=age*m; W+=m; } }
  gl_FragColor=W>0.?vec4(S/W,G/W,B/W,1.):vec4(-1.,.1,0.,1.); }`;

/** The whole sky for one direction. Alpha is what is left of the sun, moon and stars behind the clouds. */
export const SKY = /* glsl */ `precision highp sampler3D; varying vec3 d; uniform vec3 sun,town; uniform float cover,base,top,dense,E,night,cirrus,gain; uniform vec3 seed; uniform sampler2D lutM,heaps; uniform sampler3D N; uniform int steps; ${AIR} ${SUNT} ${SPAN}
vec3 many(float r,float m){ return texture2D(lutM,vec2(m*.5+.5,clamp((r-RG)/(RT-RG),0.,1.))).rgb; }
float hg(float m,float g){ return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5); }
vec3 airLight(vec3 v,float len){ float r0=RG+.08,g=toGround(r0,v.y),D=min(g>0.?g:toTop(r0,v.y),len),m=dot(v,sun),t0=0.; vec3 L=vec3(0.),T=vec3(1.); float pr=.0597*(1.+m*m),pm=hg(m,.72)*.76+hg(m,.91)*.18+hg(m,-.3)*.06;
  for(int i=0;i<30;i++){ float t1=D*pow((float(i)+1.)/30.,2.3),dt=t1-t0,t=(t0+t1)*.5; t0=t1; vec3 p=vec3(0.,r0,0.)+v*t; float h=length(p),c=dot(p,sun)/h; vec3 q=mixAt(h),e=fade(q),sr=RAY*q.x,sm=vec3(3.996e-3*haze*q.y),X=exp(-e*dt); L+=T*((sr*pr+sm*pm)*sunT(h,c)+(sr+sm)*many(h,c))*(1.-X)/max(e,1e-7); T*=X; }
  // A low sun leaves a greenish seam between orange and blue; dust in real air turns it pink
  float dusk=smoothstep(.3,.08,sun.y),mid=(L.r+L.b)*.5; L.g=mix(L.g,min(L.g,mid*1.03),.6*dusk); L=mix(L,dot(L,vec3(.3,.5,.2))*vec3(1.07,.96,1.02),dusk*.6*exp(-v.y*3.5)*(1.-smoothstep(.2,1.,m)));
  // Round the sun itself it glows a deep orange, as on film exposed for the sky
  float by=dusk*smoothstep(.55,1.,m); L*=mix(vec3(1.),vec3(1.05,.86,.62)/(1.+1.2*dot(L,vec3(.3,.6,.1))*E*.35),by); return L*E; }
float high(vec3 p){ return length(p.xz)*length(p.xz)/12740.+p.y; }
float cloudAt(vec3 p,bool fine){ float T=top-base,h=(high(p)-base)/T; if(h<=0.||h>=1.) return 0.;
  // Distance to the smooth heap in km. Billows are carved out of it: large ones first, then finer and finer cauliflower
  vec4 n=texture(N,p/3.1+seed.yzx),H=texture2D(heaps,(p.xz+(n.gb-.5)*.7)/SPAN); float d=(H.r-h*h)/max(H.g,.05)*T*.5; if(d<=0.) return 0.; float rim=smoothstep(0.,.3,d); if(!fine) return clamp(d*6.-.8,.001,1.)*dense;
  float up=smoothstep(.02,.35,h),big=min(1.,H.g*1.5); d-=((1.-dot(texture(N,p/1.7+seed.yzx).gba,vec3(.58,.3,.12)))*.38-.01)*big*mix(.6,1.,up); if(d<-.05) return 0.;
  float f=d<.34?dot(texture(N,p/.53+seed.zyx).gba,vec3(.55,.3,.15)):.5; d-=mix(f*.12,(1.-f)*.115,up);
  // Crisp where warm air rises into the sun, frayed at the foot and where a cloud is dissolving; a thin breath of mist stays round all of it
  // What the carving leaves over at the rim of a heap is thin: it hangs there as a veil, or it would lie beside the cloud as crumbs. Small heaps are half dissolved all over
  float soft=mix(.12,.045+.12*H.b+.07*(1.-big),up); return (clamp(d/soft,0.,1.)*mix(.1,1.,rim*rim)*(1.-.5*H.b)+.03*smoothstep(-.06,.03,d)*f)*smoothstep(0.,.08,h)*dense; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float shell(float s,float h){ return sqrt(6370.*6370.*s*s+2.*6370.*h+h*h)-6370.*s; }
void main(){ vec3 v=normalize(d),w=v; w.y=max(w.y,.0025); w=normalize(w); float m=dot(w,sun),A=1.; vec3 clear=airLight(w,1e5),col=clear; vec3 zen=airLight(vec3(0.,1.,0.),1e5),side=airLight(normalize(vec3(-sun.z,.35,sun.x)),1e5); float up=max(sun.y,0.);
  vec3 amb=(zen*.45+side*.55); vec3 gnd=(sunT(RG+.1,sun.y)*E*up+amb*3.1416)*.16/3.1416+town*.18;
  if(cover<.95){
    // Thin ice cloud far above
    if(cirrus>0.&&w.y>.01){ float t=shell(w.y,8.5); vec2 q=w.xz*t; vec2 k=vec2(q.x*.82+q.y*.57,q.y*.82-q.x*.57); k+=vec2(6.,3.2)*(texture(N,vec3(q/90.,.2)+seed).xy-.5)+vec2(.8,.35)*(texture(N,vec3(q/19.,.6)+seed).xy-.5);
      float f=texture(N,vec3(k.x/74.,k.y/13.,.5)+seed).r*.44+texture(N,vec3(k.x/40.,k.y/4.1,.9)+seed).r*.33+texture(N,vec3(k.x/17.,k.y/1.5,.1)+seed).r*.23,veil=texture(N,vec3(q/170.,.8)+seed).r*.6+texture(N,vec3(q/61.,.33)+seed).r*.4;
      float a=(smoothstep(.32,.8,f)*.8+.12)*smoothstep(.34,.66,veil)*cirrus; a*=exp(-t*.006*(1.+haze*.25)); vec3 s=sunT(RG+8.5,sun.y+.02)*E*(hg(m,.72)*1.2+.055)+amb*.55; col=mix(col,col*(1.-a*.55)+s*a,1.); A*=1.-a*.6; }
    // Fair-weather heaps. They fade out at the horizon, so there is nothing to look for below it
    float a=shell(w.y,base),b=min(shell(w.y,top),a+max(2.5*(top-base)/max(w.y,.12),9.)); if(a<90.&&v.y>0.){ float big=(b-a)/float(steps),fine=max(big*.2,.012),dt=big,T=1.,t=a+big*.5*ign(gl_FragCoord.xy),mean=0.,mw=0.; int none=0; bool in_=false; vec3 L=vec3(0.),S=sunT(RG+(base+top)*.5,sun.y)*E; S=mix(S,vec3(dot(S,vec3(.35,.45,.2))),.25)*(night>.9?vec3(.30,.36,.46):vec3(1.)); vec3 ld=normalize(vec3(sun.x,max(sun.y,.09),sun.z));
      // Big steps through clear air; on meeting a cloud one step back, then small ones until it has been left behind
      for(int i=0;i<steps*3;i++){ if(t>b) break; vec3 p=w*t; if(!in_){ if(cloudAt(p,false)>0.){ in_=true; none=0; t-=big; dt=fine; } t+=in_?fine*(.5+.5*ign(gl_FragCoord.yx+17.)):big; continue; } float k=cloudAt(p,true); if(k<=.003){ if(++none>7){ in_=false; dt=big; } } else none=0;
        if(k>.003){ float o=0.,st=.035,q=.02; for(int j=0;j<6;j++){ o+=cloudAt(p+ld*q,j<2)*st; q+=st; st*=1.95; } o*=26.; float h=clamp((high(p)-base)/(top-base),0.,1.);
          // Each round of scattering is weaker, less directed and gets deeper
          float s=0.,x=1.,y=1.,z=1.; for(int j=0;j<5;j++){ s+=x*exp(-o*y)*mix(hg(m,.62*z),hg(m,-.25*z),.3); x*=.58; y*=.4; z*=.55; }
          vec3 e=S*s*3.3*(1.-.55*exp(-k*30.*dt-k*9.))+mix(gnd*.7+amb*.2,amb*.95,sqrt(h))*(.62+.38*exp(-k*2.)); float X=exp(-k*26.*dt); L+=T*(1.-X)*e; mean+=t*T*(1.-X); mw+=T*(1.-X); T*=X; if(T<.01){ T=0.; break; } }
        t+=dt; }
      if(mw>.001){ float D=mean/mw,k=exp(-max(D-4.,0.)*(.018+.014*haze)); float c=mw; L/=mw; vec3 far=mix(clear,L,k); col=mix(col,far,c*smoothstep(.0,.03,w.y)); A*=1.-c; } } }
  else {
    // A closed rain deck: thick and thin places, with torn scraps hanging below it
    float t=shell(w.y,1.1); vec2 q=w.xz*t; q+=.9*(texture(N,vec3(q/7.,.3)+seed).rg-.5); float f=texture(N,vec3(q/17.,.45)+seed).r*.6+texture(N,vec3(q/6.2,.15)+seed).r*.28+texture(N,vec3(q/2.1,.6)+seed).g*.12; float th=smoothstep(.22,.78,f);
    vec3 lit=(sunT(RG+3.,sun.y)*E*max(sun.y,.12)*.42+zen*1.2)*.30; float g=dot(lit,vec3(.3,.55,.15)); lit=mix(lit,g*vec3(.95,1.,1.055),.82); float lum=(1.+1.3*max(w.y,0.))/2.1; vec3 deck=lit*lum*mix(1.4,.42,th)*(1.+.35*pow(max(m,0.),5.));
    float t2=shell(w.y,.55); vec2 s=w.xz*t2; s+=.35*(texture(N,vec3(s/3.,.6)+seed).rg-.5); float r=texture(N,vec3(s/6.5,.85)+seed).r*.65+texture(N,vec3(s/1.9,.35)+seed).g*.35; float rag=smoothstep(.56,.80,r)*.72*exp(-t2*.09); deck=mix(deck,lit*.34*lum,rag);
    vec3 low=lit*.46; col=mix(low,deck,exp(-t*.055)); A=0.; col+=town*(1.1-.5*th+.3*rag)*exp(-max(w.y,0.)*1.4)*1.6;
    // By night the moon stands behind the deck: paler round there and where it is thin, and along the horizon, where one looks out from under it
    if(night>.9){ float gap=exp(-max(w.y,0.)*6.); col+=vec3(.0062,.0078,.0105)*(.5+1.5*pow(max(m*.5+.5,0.),3.))*mix(1.35,.45,th)*(1.-.45*rag)*(1.-.4*gap)+vec3(.0105,.0125,.0155)*gap*(.75+.5*f); } }
  // The glow of towns, strongest near the land
  if(cover<.95) col+=town*(exp(-max(v.y,0.)*7.)+.16+smoothstep(.013,.019,town.r)*(vec3(2.5,2.2,2.15)*exp(-max(v.y,0.)*2.3)+1.6*(1.-A)*exp(-max(v.y,0.)*1.2))); // over a large one the whole sky is lit, clouds most of all
  gl_FragColor=vec4(min(mix(vec3(dot(col,vec3(.25,.6,.15))),col,.9)*gain,vec3(60.)),A); }`;

/** Draws the finished sky; sun, moon and stars are drawn here so they stay sharp. */
export const SHOW_V = 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }';
export const SHOW = /* glsl */ `varying vec3 d; uniform samplerCube map; uniform sampler2D fine; uniform vec3 sun,disc; uniform float night,time,rad;
float h2(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec3 v=normalize(d); vec4 c=textureCube(map,v);
  #ifdef FINE
    // The picture of the sky is coarser than the screen: small curls push its edges about, and what stands out from its surroundings stands out more
    vec2 q=v.xz/(max(v.y,0.)+.12); vec4 k=texture2D(fine,q*2.3),j=texture2D(fine,q.yx*7.1); float on=1.-smoothstep(.7,.97,c.a); if(on>0.&&v.y>0.){ vec2 w=((k.rg-.5)*.008+(j.rg-.5)*.0042)*on; vec3 s=normalize(vec3(v.z,0.,-v.x)); c=textureLod(map,v+s*w.x+vec3(0.,1.,0.)*w.y,0.); c.rgb=max(c.rgb+(c.rgb-textureLod(map,v,2.6).rgb)*.3*(1.-c.a),c.rgb*.6); }
  #endif
  vec3 o=c.rgb;
  #ifdef BODIES
  float px=length(fwidth(v)),e=length(v-sun);
  if(c.a>.003&&v.y>-.02){
    if(night>.5){ vec3 a=abs(v); vec2 u=(a.y>a.x&&a.y>a.z?v.xz/a.y:a.x>a.z?v.yz/a.x+7.:v.xy/a.z+19.)*95.,g=floor(u); float k=h2(g),b=pow(h2(g+31.7),7.); vec2 f=fract(u)-.5-.7*(vec2(h2(g+3.1),h2(g+8.3))-.5); float s=max(px*62.,.045),l=dot(f,f)/(s*s);
      if(k>.95) o+=c.a*(.006+b*.8)*exp(-l*2.2)*min(1.,.055/(px*95.)+.25)*smoothstep(0.,.3,v.y)*mix(vec3(1.,.86,.7),vec3(.78,.88,1.),h2(g+5.5))*(.85+.15*sin(time*3.+k*900.));
      vec3 r=normalize(cross(sun,vec3(0.,1.,0.))),t=cross(r,sun); vec2 q=vec2(dot(v-sun,r),dot(v-sun,t))/rad; float sea=smoothstep(.35,.7,h2(floor(q*2.+9.))*.25+.5*sin(q.x*3.1+1.)*sin(q.y*2.7+.6)+.4); o=mix(o,disc*(1.-.35*sea),c.a*smoothstep(rad+px,rad-px,e)); o+=disc*.0022*c.a*exp(-e*22.); }
    else o+=disc*c.a*smoothstep(rad+px,rad-px,e)*(.55+.45*sqrt(max(1.-e*e/(rad*rad),0.))); }
  #endif
  gl_FragColor=vec4(o,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
/** A strip of colours all round the horizon (across) and up to 30 degrees (up), too soft to show single clouds. Haze takes its colour from the lowest part. */
export const RING = 'varying vec2 vUv; uniform samplerCube map; void main(){ vec3 s=vec3(0.); for(int i=0;i<11;i++){ float a=(vUv.x+(float(i)-5.)*.0055)*6.283185,y=vUv.y*vUv.y*.5+.004; vec3 v=normalize(vec3(cos(a),y,sin(a))); s+=textureLod(map,v,4.).rgb; } gl_FragColor=vec4(s/11.,1.); }';

/** Two unlike billow fields side by side, for the fine curls at the edges of clouds. */
export const CURLS = 'precision highp sampler3D; varying vec2 vUv; uniform sampler3D N; void main(){ gl_FragColor=vec4(texture(N,vec3(vUv,.31)).g*.6+texture(N,vec3(vUv*2.,.7)).b*.4,texture(N,vec3(vUv.yx,.83)).g*.6+texture(N,vec3(vUv.yx*2.,.2)).b*.4,0.,1.); }';
