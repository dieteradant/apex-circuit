"""The one parameter file of a car: cars/<id>.py defines CAR = dict(...), laid over the base of its body type in presets.py. Which car: environment variable CAR."""
import os, presets
ID = os.environ.get('CAR', 'auvrel-mistral-trophee'); HERE = os.path.dirname(os.path.abspath(__file__)); _n = dict(presets=presets)
for k in ('lampset', 'tailset', 'grilleset', 'wheelset'): _n[k] = getattr(presets, k)
exec(compile(open(f'{HERE}/cars/{ID}.py').read(), ID+'.py', 'exec'), _n)
SPEC = presets.merge(presets.BASE[_n['CAR'].get('base', 'hatch')], _n['CAR']); WB = SPEC['wheelbase']
P = dict(wheelbase=WB, name=SPEC['name'], maker=SPEC['maker'])
SW = 1.0
def warp_l(l): return l
def warp_h(l, h, cabin=False): return h
