import sys,os,time; sys.path[:0]=[os.path.dirname(__file__), os.path.dirname(__file__)+'/../src']; t=time.time()
import skin, trim, panels, numpy as np; from params import SPEC
U,O=skin.Skin(),skin.Skin({**SPEC,'recess':[]}); k=panels.Kit(tol=.0010, ang=4.5, minl=.028); p=k.base(U); c=panels.Lines(U,O)
for n in ('screen','dlo','door','bonnet','bumper','clam','mouth','gill','vent','lamp','rearbumper','sill','lower','tunnel'):
    f=getattr(c,n); g=trim.Off(f,.0036); q=trim.refine(p,g,.001,None,.006,6); v=q.V[len(p.V):]; F=g(q.V,q.N)[len(p.V):]; h,e=np.histogramdd(np.c_[v[:,1]+1.35,v[:,0],v[:,2]],bins=(np.arange(-1.1,3.8,.35),np.arange(0,1.2,.3),np.arange(0,1.3,.2))); i=np.argsort(-h.ravel())[:5]; ix=np.array(np.unravel_index(i,h.shape)).T
    print(n,len(p.T),'->',len(q.T),[(round(e[0][a],2),round(e[1][b],1),round(e[2][d],1),int(h[a,b,d])) for a,b,d in ix],flush=True)
