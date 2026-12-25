"""look.py pkl out.png mode shots width [hide=a,b] : quick check picture of the built parts without Blender. mode: clay|zebra|mat|face(magenta = seen from behind)|flat"""
import sys,os,pickle,ctypes,math,numpy as np; from PIL import Image
D=os.path.dirname(os.path.abspath(__file__)); lib=ctypes.CDLL(D+'/ras.so'); pk,out,mode,shots,W=sys.argv[1:6]; W=int(W); H=W*9//16; opt=dict(a.split('=') for a in sys.argv[6:]); hide=set(opt.get('hide','').split(',')); only=set(opt['only'].split(',')) if 'only' in opt else None
C=dict(paint=(.45,.03,.03),carbon=(.03,.03,.033),trim=(.035,.035,.035),gloss=(.012,.012,.012),glass=(.10,.13,.14),rubber=(.03,.03,.03),mesh=(.05,.05,.05),radiator=(.08,.08,.085),interior=(.015,.015,.015),liner=(.02,.02,.02),lens=(.5,.55,.6),chrome=(.8,.8,.8),metal=(.5,.5,.5),tail=(.9,.05,.03),redlens=(.5,.02,.02),amber=(.8,.35,.03),lamp=(1,1,1),cage=(.6,.6,.6),suede=(.03,.03,.035),red=(.6,.02,.02),suit=(.1,.12,.4),helmet=(.8,.8,.8),rim=(.10,.10,.105),machined=(.75,.75,.75),disc=(.35,.35,.35),caliper=(.7,.45,.02),decal=(.85,.85,.85),nut=(.6,.1,.05),nutring=(.6,.6,.6))
CAM=dict(front34=((-3.75,-5.35,1.25),(.02,-.25,.66),54),rear34=((3.75,5.25,1.40),(-.02,.15,.68),54),side=((-9.6,.05,.92),(0,.05,.70),66),front=((0,-8.6,.98),(0,0,.60),85),rear=((0,8.6,1.10),(0,0,.60),85),chase=((0,6.3,1.75),(0,-1.,.85),34),high=((-3.4,-4.2,3.2),(0,-.2,.5),48),rhigh=((3.,4.2,3.2),(0,.3,.5),48),
 lamp=((-1.75,-3.7,.98),(-.66,-2.0,.62),70),nose=((-.6,-4.2,.7),(-.15,-2.1,.38),70),wheelf=((-3.2,-1.9,.55),(-.95,-1.35,.35),75),wheelr=((-3.2,1.0,.55),(-.95,1.35,.38),75),intake=((-2.9,-.6,.85),(-.9,.45,.55),60),mirror=((-2.5,-1.9,1.25),(-.95,-.50,.95),70),tail=((1.75,4.2,1.05),(.45,2.05,.80),62),deck=((1.5,3.4,2.1),(0,1.3,.85),50),cabin=((-1.9,-1.4,1.45),(.1,-.1,1.0),45),diff=((1.2,4.2,.45),(.25,2.1,.35),60),door=((-3.4,-.6,1.0),(-.9,.0,.6),50),under=((-1.5,-3.8,.25),(-.3,-1.9,.2),60),top=((0,.01,11),(0,0,0),85))
C.update(redglass=(.45,.02,.02),smoke=(.1,.1,.1),cloth=(.09,.09,.1),belt=(.02,.02,.02),silver=(.6,.6,.62),gunmetal=(.13,.13,.14),plate=(.8,.8,.78),soot=(.01,.01,.01),cast=(.3,.3,.3),screen=(.01,.02,.03),whitelens=(.7,.7,.7),paint=eval(opt.get('paint','(.74,.20,.014)'))); d=pickle.load(open(pk,'rb')); d['parts']=[p for p in d['parts'] if p['group']!='driver']; V,N,T,K,n,names=[],[],[],[],0,[]
def add(v,nn,t,m,nm):
    global n
    if nm in hide or (only and nm not in only): return
    V.append(v);N.append(nn);T.append(t+n);K.append(np.tile(C.get(m,(.3,.3,.3)),(len(t),1)));names.extend([nm]*len(t));n+=len(v)
for p in [p for p in d['parts'] if len(p['T'])]:
    for s in ((1,-1) if p['mirror'] else (1,)): add(p['V']*[s,1,1],p['N']*[s,1,1],p['T'] if s>0 else p['T'][:,::-1],p['mat'],p['name'])
if 'nowheels' not in opt:
    for tag,o,t,pos in d['wheels']:
        for s in (1,-1):
            for m,g in [(k,g[:3]) for k,g in o.items()]+[('rubber',t[:3])]: add(g[0]*[s,s,1]+[s*pos[0],pos[1],pos[2]],g[1]*[s,s,1],g[2],m,'wheel_'+m)
g=6; add(np.array([[-g,-g,0],[g,-g,0],[g,g,0],[-g,g,0.]]),np.tile([0,0,1.],(4,1)),np.array([[0,1,2],[0,2,3]]),'gr','ground')
V,N,T,K=np.vstack(V),np.vstack(N),np.concatenate(T).astype(np.int32),np.vstack(K); names=np.array(names)
def shot(c):
    if ':' in c: e=[float(x) for x in c.split(':')]; E,A,f=np.array(e[:3]),np.array(e[3:6]),e[6]
    else: E,A,f=(np.array(CAM[c][0]),np.array(CAM[c][1]),CAM[c][2])
    w,h=W*2,H*2; z=A-E; z/=np.linalg.norm(z); x=np.cross(z,[0,0,1]); x/=np.linalg.norm(x); y=np.cross(x,z); P=(V-E)@np.stack([x,y,z],1); P=np.ascontiguousarray(P); zb=np.zeros(w*h,np.float32); id=np.full(w*h,-1,np.int32); ba=np.zeros((w*h,2),np.float32); q=lambda a:a.ctypes.data_as(ctypes.c_void_p); lib.ras(q(P),q(T),len(T),w,h,ctypes.c_double(f/36*w),q(zb),q(id),q(ba))
    k=np.flatnonzero(id>=0); t=T[id[k]]; b=ba[k]; b=np.c_[b,1-b.sum(1)]; X=(V[t]*b[...,None]).sum(1); M=(N[t]*b[...,None]).sum(1); M/=np.maximum(np.linalg.norm(M,axis=1,keepdims=True),1e-9); G=np.cross(V[t[:,1]]-V[t[:,0]],V[t[:,2]]-V[t[:,0]]); G/=np.maximum(np.linalg.norm(G,axis=1,keepdims=True),1e-15); I=X-E; I/=np.linalg.norm(I,axis=1,keepdims=True); back=(G*I).sum(1)>0
    if mode=='flat': M=np.where(back[:,None],-G,G)
    R=I-2*(I*M).sum(1)[:,None]*M; col=np.full((w*h,3),.62); c=K[id[k]]
    if mode=='zebra': v=np.clip(np.sin(np.arcsin(np.clip(R[:,2],-1,1))*24)*4+.5,0,1); o=np.repeat(v[:,None],3,1)*.9+.03; o[names[id[k]]=='ground']=.3
    elif mode=='edge': o=np.where((b.min(1)<.03)[:,None],0.,.75)
    else:
        sun=np.array([-.55,-.35,.76]) if E[1]<0 else np.array([.55,.35,.76]); sun/=np.linalg.norm(sun); dif=.35+.35*M[:,2]+.75*np.clip(M@sun,0,1); base=c if mode in('mat','face') else np.full_like(c,.45); fr=.04+.96*(1-np.clip(-(I*M).sum(1),0,1))**5; sky=np.where(R[:,2:]>0,np.array([.55,.68,.85])*(1.1-.5*R[:,2:]),np.array([.16,.16,.17])); sp=np.clip(R@sun,0,1)**250*3; gl=np.where((c==np.array(C['paint'])).all(1)|(c.max(1)<.013)|(c==np.array(C['glass'])).all(1)|(c>.5).all(1),1.,.25) if mode!='clay' else np.full(len(c),.6); o=base*dif[:,None]+(fr*gl)[:,None]*sky+(sp*gl*.3)[:,None]; o[names[id[k]]=='ground']=.28
    if mode in('face','clay','mat'): o[back&(names[id[k]]!='ground')]=(1,0,1) if mode!='mat' else (.0,.0,.0)
    col[k]=o; im=np.clip(col,0,1).reshape(h,w,3); im=(im.reshape(H,2,W,2,3).mean((1,3)) if mode=='zebra' else im.reshape(H,2,W,2,3).mean((1,3))**(1/2.2)); return (im*255).astype(np.uint8)
S=[shot(c) for c in shots.split(',')]; cols=2 if len(S)>1 else 1
while len(S)%cols: S.append(np.zeros_like(S[0]))
Image.fromarray(np.vstack([np.hstack(S[i:i+cols]) for i in range(0,len(S),cols)])).save(out)
