import sys,os; S=__import__('os').environ['APEX_WORK']+'/fleet/design/'; sys.argv=['x',S+'kit','side','100']
import types, warnings; sys.path[:0]=[S+'kit/src']; import presets, numpy as np
id='wrenfield-finch'; n=dict(presets=presets); exec(open(S+f'cars/{id}.py').read(),n); m=types.ModuleType('params'); m.ID=id; m.SPEC=presets.merge(presets.BASE['hatch'],n['CAR']); m.WB=m.SPEC['wheelbase']; m.P=dict(wheelbase=m.WB,name='',maker=''); m.SW=1.; m.warp_l=lambda l:l; m.warp_h=lambda l,h,cabin=False:h; sys.modules['params']=m
import time; t=time.time(); import skin; U=skin.Skin(); print(time.time()-t); import paths
for e in ('nose','tail'):
    p,q=paths.plan(U,.34,-66,66,9,(0,0.),e); print(e,np.round(p,3).tolist(),'\n',np.round(q,2).tolist())
