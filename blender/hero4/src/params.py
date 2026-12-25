"""One block drives the car: SPEC in form.py holds the shape; here are the names, wheels, lamps and dress. HERO_SPEC / HERO_PARAMS (json) override single entries."""
import os, json, numpy as np, form
import types_ as body_types
P = dict(name='Torvani Ostra', kind='ostra', tyre_f=(.355, .300, .240), tyre_r=(.355, .325, .240), face_f=.976, face_r=.990, colour='dark', dress=True, number='27')
P.update(json.loads(os.environ.get('HERO_PARAMS') or '{}'))
SPEC = {**form.SPEC, **body_types.TYPES.get(P['kind'], {}), **json.loads(os.environ.get('HERO_SPEC') or '{}')}
P['wheelbase'] = SPEC['wheelbase']; P['arch'] = SPEC['arch']; WB = SPEC['wheelbase']; SW = 1.0
def warp_l(l): return np.asarray(l, float)
def warp_h(l, h, cabin=False): return np.broadcast_arrays(np.asarray(l, float), np.asarray(h, float))[1]
