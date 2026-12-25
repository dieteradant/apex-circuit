import sys,os,time,faulthandler; faulthandler.dump_traceback_later(25,exit=True); sys.path[:0]=[os.path.dirname(__file__), os.path.dirname(__file__)+'/../src']; t=time.time()
import skin; from params import SPEC
U=skin.Skin(); print('U',time.time()-t,flush=True); O=skin.Skin({**SPEC,'recess':[]}); print('O',time.time()-t)
