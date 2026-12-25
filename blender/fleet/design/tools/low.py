import sys; sys.path.insert(0,__import__('os').environ['APEX_WORK']+'/fleet/design/tools')
from spec import *; import form, numpy as np
def half(F,l,h): w=np.linspace(0,1.15,461); f=F.body(np.full_like(w,l),w,np.full_like(w,h)); k=np.flatnonzero(f<0); return w[k[-1]] if len(k) else 0
if __name__=='__main__':
  for id in sys.argv[1:]:
    C,rep,m,s=make(id); base=presets.merge(presets.BASE['hatch'],C); F=form.Form(base); print(id,'tw',s.hw,'floor',C['floor'],'liph',C.get('hollow'),C['below'],C['edge'],C.get('nosebow'),C.get('cornerk'),C.get('tailbow'),C.get('tailcorner'),'plan',C['plan'])
    for h in (.22,.28,.34,.45,.6): print('  h',h,' '.join(f'{l:.2f}:{half(F,l,h):.3f}' for l in list(np.linspace(s.x0+.05,0,6))+[s.WB/2]+list(np.linspace(s.WB,s.x1-.05,6))))
