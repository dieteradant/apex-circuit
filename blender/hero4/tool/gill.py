import os,sys,json; os.environ['HERO_PARAMS']=json.dumps(dict(kind=sys.argv[1])); sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+'/../src')
import numpy as np,skin,panels
from params import *
U,O=skin.Skin(),skin.Skin({**SPEC,'recess':[]}); c=panels.Lines(U,O); q=O.quads; V=O.base; F=U.F
Q=V[q]; a=np.linspace(0,1,9); P=np.concatenate([(Q[:,0]*(1-s)+Q[:,1]*s)*(1-t)+(Q[:,3]*(1-s)+Q[:,2]*s)*t for s in a for t in a]); l=P[:,1]+WB/2; k=(l>.3)&(l<1.1)&(P[:,0]>.5); P=P[k]; l=l[k]; g=c.gill(P,np.zeros_like(P))
for h in np.arange(.2,.66,.03):
    s=np.abs(P[:,2]-h)<.012; i=s&(g<0)
    if i.any(): print(round(h,2),'l',l[i].min().round(3),l[i].max().round(3),'w',P[i,0].min().round(3),P[i,0].max().round(3),'core',F.core(l[i],P[i,0],P[i,2]).min().round(3),F.core(l[i],P[i,0],P[i,2]).max().round(3), 'at lmax', F.core(l[i],P[i,0],P[i,2])[l[i].argmax()].round(3), F.boxf(l[i],P[i,0],P[i,2])[l[i].argmax()].round(3))
