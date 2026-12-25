import sys,os,time; sys.path[:0]=[os.path.dirname(__file__), os.path.dirname(__file__)+'/../src']; t=time.time()
import skin, panels
S=skin.Skin(); k=panels.Kit(**dict(near=dict(tol=.0006, ang=2.2, minl=.014),mid=dict(tol=.0025, ang=9, steps=1, level=1, minl=.04))[sys.argv[1]]); p=k.base(S); print(len(p.T), round(time.time()-t))
