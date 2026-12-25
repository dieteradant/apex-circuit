import sys,os,time; sys.path[:0]=[os.path.dirname(__file__), os.path.dirname(__file__)+'/../src']; t=time.time()
import skin, trim, numpy as np
S=skin.Skin(); d=np.load(os.path.dirname(__file__)+'/../out/bev.npz'); p=trim.Patch(S,d['V'],d['N'],d['T']); p.role=d['role']
for r in range(6): p=trim.polish(p,.0006,2.2,.014,1); print(r,len(p.T),round(time.time()-t,1),flush=True)
