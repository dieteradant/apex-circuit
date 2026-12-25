import faulthandler; faulthandler.dump_traceback_later(800,repeat=False)
import sys, os, time, numpy as np, traceback; sys.path[:0]=[os.path.dirname(__file__), os.path.dirname(__file__)+'/../src']; t0=time.time()
import lib
C=np.array([[x,y,z] for x in(-.5,.5) for y in(-.5,.5) for z in(-.5,.5)]); CF=[[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[0,2,6],[0,6,4],[1,5,7],[1,7,3]]
lib.box=lambda size,r=.004,seg=2,angle=50: lib.harden(C*size,np.array(CF)); lib.text=lambda *a,**k: lib.harden(np.array([[0,0,0],[.01,0,0],[0,.01,0.]]),np.array([[0,1,2]])); lib.prism=lambda poly,d,r=0,angle=40: lib.harden(np.c_[np.asarray(poly),np.zeros(len(poly))],np.array([[0,i,i+1] for i in range(1,len(poly)-1)])); lib.subd=lambda V,F,level=2,crease=None: lib.harden(np.asarray(V),lib.tri([list(map(int,f)) for f in F]),60)
import skin, car, panels; from params import SPEC; from collections import Counter
lv=sys.argv[1] if len(sys.argv)>1 else 'near'
K={}; exec([l for l in open(os.path.dirname(__file__)+'/../src/build.py').read().split('\n') if l.startswith('KIT')][0], K); K=K['KIT']; K['near'].update(eval(os.environ.get('KN','{}')))
U,O=skin.Skin(),skin.Skin({**SPEC,'recess':[]}); print('skins',U.okay,O.okay,round(time.time()-t0),flush=True)
import trim; trim.VERBOSE=1
kit=panels.Kit(**K[lv]); add=kit.add
def chk(name,mat,V,N,T,*a,**k):
    add(name,mat,V,N,T,*a,**k); p=kit.parts[-1]
    if not np.isfinite(p['V']).all() or not np.isfinite(p['N']).all(): print('NAN',name,np.isnan(p['V']).any(1).sum(),len(p['V']))
kit.add=chk
def rest():
    import body, details, interior, wheels; from params import P, WB; from details import Y; c=panels.Lines(U,O); X=dict(full=kit.base(U),outer=kit.base(O))
    for f in (lambda: details.decals(kit,c,X), lambda: interior.build(kit,U,X,c)):
        try: f()
        except Exception: traceback.print_exc()
    for tag, spec, fc, y in (('front', P['tyre_f'], P['face_f'], Y(0)), ('rear', P['tyre_r'], P['face_r'], Y(WB))):
        try: o,T,cal,at=wheels.build(kit,tag,spec,fc,y,{2:1,1:.42,0:.3}[kit.level]); print(tag,{k:len(g[2]) for k,g in o.items()},'tyre',len(T[2]),'cal',sum(len(g[2]) for m,g in cal))
        except Exception: traceback.print_exc()
try: rest() if 'rest' in sys.argv else car.build(kit,U,O)
except Exception: traceback.print_exc()
src=open(os.path.dirname(__file__)+'/../src/build.py').read(); ns={}; [exec(l,ns) for l in src.split('\n') if l.startswith(('MID_DROP','FAR_DROP'))]; BUILD_DROP=dict(near=set(),mid=ns['MID_DROP'],far=ns['FAR_DROP'])[lv]; kit.parts=[p for p in kit.parts if p['name'] not in BUILD_DROP]
n=Counter(); m=Counter()
for p in kit.parts: q=len(p['T'])*(2 if p['mirror'] else 1); n[p['name']]+=q; m[p['mat']]+=q
print(sum(n.values()), dict(m)); print(', '.join(f'{k} {v}' for k,v in n.most_common(99)), round(time.time()-t0))
w=[sum(len(g[2]) for g in o.values())+len(t[2]) for _,o,t,_ in getattr(kit,'wheels',[])]; print('wheels',w,'total with wheels',sum(n.values())+2*sum(w),'wheels total'); import pickle; pickle.dump(dict(parts=kit.parts, wheels=getattr(kit,'wheels',[])), open(os.path.dirname(__file__)+f"/../out/dry_{os.environ.get('DRY','')}{lv}.pkl",'wb'))
