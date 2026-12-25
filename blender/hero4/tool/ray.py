"""ray.py out.png mode shots width [key=value ...]: the design surface itself, marched without a mesh, with exact normals. mode: clay|zebra|paint"""
import sys,os,math,json,numpy as np; D=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,D+'/../src')
from PIL import Image
import form
from params import SPEC
exec(open(D+'/look.py').read().split("CAM=dict(")[1].join(["CAM=dict(",""]).split("\nd=pickle")[0])
CAM.update(quarter=((-3.3,-2.6,1.5),(-.75,.0,.55),50),sidec=((-6,.1,.8),(-.9,.1,.5),62),rq=((-3.0,3.6,1.3),(-.6,1.5,.55),50),front34n=((-2.7,-4.6,.9),(-.3,-1.2,.5),52))
out,mode,shots,W=sys.argv[1:5]; W=int(W); F=form.Form(SPEC); wb=SPEC['wheelbase']; sd=lambda P:F(P[:,1]+wb/2,np.abs(P[:,0]),P[:,2])
def shot(c):
    if ':' in c: q=list(map(float,c.split(':'))); CAM[c]=(q[:3],q[3:6],q[6])
    E,A,f=(np.array(CAM[c][0],float),np.array(CAM[c][1],float),CAM[c][2]); w,h=W,W*9//16; z=A-E; z/=np.linalg.norm(z); x=np.cross(z,[0,0,1]); x/=np.linalg.norm(x); y=np.cross(x,z); u,v=np.meshgrid((np.arange(w)+.5-w/2)/(w*f/36),-(np.arange(h)+.5-h/2)/(w*f/36)); D=z+u[...,None]*x+v[...,None]*y; D=D.reshape(-1,3); D/=np.linalg.norm(D,axis=1,keepdims=True)
    lo,hi=np.array([-1.08,-2.45,.08]),np.array([1.08,2.4,1.2]); with_=np.where(np.abs(D)<1e-9,1e-9,D); t0,t1=(lo-E)/with_,(hi-E)/with_; a=np.minimum(t0,t1).max(1); b=np.maximum(t0,t1).min(1); act=np.flatnonzero((a<b)&(b>0)); t=np.maximum(a,0); hit=np.zeros(len(D),bool)
    wheel=lambda P:np.minimum(np.hypot(P[:,1]+wb/2,P[:,2]-SPEC['rf'])-SPEC['rf']-SPEC['arch'],np.hypot(P[:,1]-wb/2,P[:,2]-SPEC['rr'])-SPEC['rr']-SPEC['arch'])
    for _ in range(90):
        P=E+D[act]*t[act,None]; q=sd(P); hit[act[q<4e-4]]=True; t[act]+=np.maximum(q*.8,2e-4); act=act[(q>=4e-4)&(t[act]<b[act])]
        if not len(act): break
    col=np.full((len(D),3),.62); g=(D[:,2]<0); tg=-E[2]/np.where(g,D[:,2],-1); col[g]=.28; k=np.flatnonzero(hit); P=E+D[k]*t[k,None]; e=4e-4; N=np.stack([sd(P+np.eye(3)[i]*e)-sd(P-np.eye(3)[i]*e) for i in range(3)],1); N/=np.linalg.norm(N,axis=1,keepdims=True); I=D[k]; R=I-2*(I*N).sum(1)[:,None]*N
    if mode=='zebra': o=np.repeat((np.clip(np.sin(np.arcsin(np.clip(R[:,2],-1,1))*24)*4+.5,0,1)*.9+.03)[:,None],3,1)
    else:
        sun=np.array([-.55,-.35,.76]) if E[1]<0 else np.array([-.45,.45,.76]); sun/=np.linalg.norm(sun); base=np.array([.45,.45,.45]) if mode=='clay' else np.array([.40,.02,.02]); dif=.30+.35*N[:,2]+.75*np.clip(N@sun,0,1); fr=.04+.96*(1-np.clip(-(I*N).sum(1),0,1))**5; sky=np.where(R[:,2:]>0,np.array([.55,.68,.85])*(1.15-.6*R[:,2:]),np.array([.13,.13,.14])); o=(base*dif[:,None]+(fr*(.6 if mode=='clay' else 1))[:,None]*sky+(np.clip(R@sun,0,1)**200*.8)[:,None])**(1/2.2)
    wh=(wheel(P)<0)&(np.abs(P[:,0])>.6)&(P[:,2]<.8); o[wh]=.05; col[k]=o; return (np.clip(col,0,1).reshape(h,w,3)*255).astype(np.uint8)
S=[shot(c) for c in shots.split(',')]; cols=2 if len(S)>1 else 1
while len(S)%cols: S.append(np.zeros_like(S[0]))
Image.fromarray(np.vstack([np.hstack(S[i:i+cols]) for i in range(0,len(S),cols)])).save(out,quality=88)
