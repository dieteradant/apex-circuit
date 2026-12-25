import sys,os,time; sys.path[:0]=[os.path.dirname(__file__), os.path.dirname(__file__)+'/../src']; t=time.time()
import skin, trim, numpy as np
S=skin.Skin(); d=np.load(os.path.dirname(__file__)+'/../out/bev.npz')
def rep(p,n):
    c=p.V[p.T].mean(1); l,w,h=c[:,1]+1.35,c[:,0],c[:,2]; e=np.linalg.norm(p.V[p.T]-p.V[np.roll(p.T,-1,1)],axis=2); D,K=S.taps(c); a=np.abs(D)<K*1.0; act=a&(K<.034); big=a&(K>=.034)
    cab=S.F.cabin(l,w,h)<S.F.body(l,w,h); print(n,len(p.T),'in small blends',act.any(1).sum(),'per tap',{i:int(act[:,i].sum()) for i in range(D.shape[1]) if act[:,i].sum()>300},'only big',(big.any(1)&~act.any(1)).sum(),{i:int((big[:,i]&~act.any(1)).sum()) for i in range(D.shape[1]) if big[:,i].sum()>300},'none',(~a.any(1)).sum(),'floor',(h<.13).sum(),'cabin',cab.sum(),'nose',(l<-.4).sum(),'tail',(l>3.1).sum(),'long edge median',np.median(e.max(1)).round(3))
for tol,ang,minl,r in ((.0006,2.2,.014,7),(.0008,3.,.022,5),(.0012,5.,.03,4)):
    p=trim.Patch(S,d['V'],d['N'],d['T']); p.role=d['role']; rep(p,'bev') if tol==.0006 else 0; rep(trim.polish(p,tol,ang,minl,r),(tol,ang,minl))
