import sys,os,time; sys.path[:0]=[os.path.dirname(__file__), os.path.dirname(__file__)+'/../src']; t=time.time()
import skin, trim, numpy as np
trim.VERBOSE=1; from params import SPEC; S=skin.Skin({**SPEC,'recess':[]}); F=S.quads; p=trim.weld_flips(trim.Patch(S,S.base,S.N0,np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]))); g=np.cross(p.V[p.T[:,1]]-p.V[p.T[:,0]],p.V[p.T[:,2]]-p.V[p.T[:,0]]); print('start wrong',((g*p.N[p.T].sum(1)).sum(1)<0).sum(),len(p.T))
p=trim.bevels(p); print(len(p.T), round(time.time()-t)); d_=S.taps(p.V)[0][:,11]; m=(p.V[:,1]>2.0)&(p.V[:,2]>.8)&(np.abs(d_)<.06)&(p.V[:,0]<.6); print('tail crest',np.c_[p.V[m],d_[m],p.role[m]].round(3)[np.argsort(p.V[m,0])].tolist()); np.savez(os.path.dirname(__file__)+'/../out/bev.npz',V=p.V,N=p.N,T=p.T,role=p.role)
q=trim.quality(p.V,p.N,p.T); b=np.flatnonzero(q<0); c=p.V[p.T[b]].mean(1); r=p.role[p.T[b]]//4
from collections import Counter
print('wrong by taps', Counter(tuple(sorted(set(x)-{0})) for x in r.tolist()).most_common(25)); print(np.c_[c[:,1]+1.35,c[:,0],c[:,2]][::max(len(b)//30,1)].round(2).tolist())
