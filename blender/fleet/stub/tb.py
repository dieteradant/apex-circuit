import sys,os,time,numpy as np; sys.path[:0]=[os.path.dirname(__file__),os.path.dirname(__file__)+'/../src']
import skin,panels; from params import SPEC
exec([l for l in open(os.path.dirname(__file__)+'/../src/build.py').read().split('\n') if l.startswith('KIT')][0])
O=skin.Skin({**SPEC,'recess':[]}); p=panels.Kit(**KIT[sys.argv[1]]).base(O); print(len(p.T)); np.savez(os.path.dirname(__file__)+'/../out/tb.npz',V=p.V,N=p.N,T=p.T)
