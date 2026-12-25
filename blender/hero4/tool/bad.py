import sys,pickle,numpy as np
from collections import Counter
d=pickle.load(open(sys.argv[1],'rb'))
for p in d['parts']:
    V,N,T=p['V'],p['N'],p['T']; g=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); b=(g*N[T].sum(1)).sum(1)<0; a=np.linalg.norm(g,axis=1)/2
    if b.any(): c=V[T[b]].mean(1); print(p['name'],p['mat'],b.sum(),'of',len(T),'area cm2',round(a[b].sum()*1e4,2),'max',round(a[b].max()*1e4,2),'at l,w,h',(c[np.argmax(a[b])]*[1,1,1]+[0,1.35,0]).round(3)[[1,0,2]])
    if np.abs(V[:,0]).max()>1.1: print('WIDE',p['name'],V.min(0).round(2),V.max(0).round(2))
