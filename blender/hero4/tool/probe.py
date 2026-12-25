"""probe.py kind level view... : names the parts seen from behind in a picture of look.py (ex:ey:ez:ax:ay:az:f), and what is seen through at a point (px,py of 900x506 after @)"""
import sys,os,pickle,re; D=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,D+'/../src'); import numpy as np,ray
from collections import Counter
src=open(D+'/look.py').read(); CAM=eval('dict('+re.search(r'^CAM=dict\((.*?)\)\n',src,re.S|re.M).group(1)+')')
d=pickle.load(open(f'{D}/../out/car_{sys.argv[1]}_{sys.argv[2]}.pkl','rb')); V,N,T,K,nm=ray.soup(d,skip=()); ray.build(V,T); nm=np.array(nm)
for s in sys.argv[3:]:
    s,_,at=s.partition('@'); e=[float(x) for x in s.split(':')] if ':' in s else [*CAM[s][0],*CAM[s][1],CAM[s][2]]; E,A,f=np.array(e[:3]),np.array(e[3:6]),e[6]; z=A-E; z/=np.linalg.norm(z); x=np.cross(z,[0,0,1]); x/=np.linalg.norm(x); y=np.cross(x,z); W,H=900,506
    if at: u,v=[np.array([float(q)]) for q in at.split(',')]
    else: u,v=[a.ravel() for a in np.meshgrid(np.arange(W)+.5,np.arange(H)+.5)]
    r=z+((u-W/2)/W*36/f)[:,None]*x-((v-H/2)/W*36/f)[:,None]*y; r/=np.linalg.norm(r,axis=1,keepdims=True); o=np.tile(E,(len(r),1)); t,i=ray.cast(o,r)
    if at:
        t0=0
        for _ in range(8):
            t,i=ray.cast(o,r,t0+1e-4)
            if i[0]<0: break
            t0=t[0]; X=E+r[0]*t0; g=np.cross(V[T[i[0]]][1]-V[T[i[0]]][0],V[T[i[0]]][2]-V[T[i[0]]][0]); print('  ',nm[K[i[0]]],X.round(3),'back' if g@r[0]>0 else 'front')
        continue
    ok=i>=0; G=np.cross(V[T[i[ok],1]]-V[T[i[ok],0]],V[T[i[ok],2]]-V[T[i[ok],0]]); b=(G*r[ok]).sum(1)>0; c=Counter(nm[K[i[ok][b]]]); print(s,c.most_common(12))
