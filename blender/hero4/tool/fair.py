import sys,pickle,numpy as np; sys.path.insert(0,'src'); import form,params
F=form.Form({**params.SPEC,'recess':[]})
for f in sys.argv[1:]:
    d=pickle.load(open(f,'rb')); E=[];A=[];R=[]
    for p in d['parts']:
        if p['mat']!='paint' or not p['soft']: continue
        V,N,T=p['V'],p['N'],p['T']; ar=np.linalg.norm(np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]),axis=1)/2; e=np.zeros(len(T)); tot=np.zeros(len(T))
        for b in ((.33,.33,.34),(.5,.5,0),(0,.5,.5),(.5,0,.5)):
            X=sum(V[T[:,k]]*b[k] for k in range(3)); M=sum(N[T[:,k]]*b[k] for k in range(3)); M/=np.linalg.norm(M,axis=1,keepdims=True); g=F.grad(X[:,1]+params.WB/2,X[:,0],X[:,2]); G=np.stack([g[:,1],g[:,0],g[:,2]],1); G/=np.linalg.norm(G,axis=1,keepdims=True); e=np.maximum(e,np.degrees(np.arccos(np.clip((G*M).sum(1),-1,1))))
        ok=(e<25)&(ar>2e-6); w=ar[ok]; o=np.argsort(e[ok]); c=np.cumsum(w[o])/w.sum(); R.append((p['name'],len(T),*[round(float(e[ok][o][np.searchsorted(c,q)]),2) for q in (.5,.9,.98)])); E.append(e[ok]);A.append(w)
    e=np.concatenate(E);w=np.concatenate(A);o=np.argsort(e);c=np.cumsum(w[o])/w.sum(); print(f,sum(r[1] for r in R),'normal error in degrees at 50/90/98 % of the area',[round(float(e[o][np.searchsorted(c,q)]),2) for q in (.5,.9,.98)]); print(R)
