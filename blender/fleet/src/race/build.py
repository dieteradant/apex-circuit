import sys, os, time, pickle;  sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); t0 = time.time()
import bpy, numpy as np; bpy.ops.wm.read_factory_settings(use_empty=True)
import skin, car, lib
from params import SPEC, P
TAG = '' if P['kind'] == 'ostra' else P['kind']+'_'
from panels import Kit
from collections import Counter
KIT = dict(near=dict(tol=.0010, ang=2.5, minl=.008, steps=1), mid=dict(tol=.0025, ang=9, steps=1, level=1, minl=.04), far=dict(tol=.010, ang=22, steps=1, level=0, minl=.10))
RATIO = dict(near={}, mid=dict(), far=dict())
MID_DROP = {'lamp_floor', 'seat_pad', 'runner', 'column', 'belt', 'jack_point', 'screen_seal', 'side_seal', 'tail_bed', 'wing_foot', 'mirror_gasket', 'wiper_hub', 'helmet_band', 'switch', 'wheel_button', 'wheel_display', 'air_vent', 'display_frame', 'switch_panel', 'glove', 'tunnel_box', 'engine_tray', 'guard_roof', 'wheel_well', 'bolt', 'sensor', 'rear_view_mirror', 'handle_floor', 'cabin_floor'}
FAR_DROP = {'mirror_rim', 'mirror_glass', 'floor', 'caliper', 'mirror_foot', 'mirror_signal', 'wing_neck_', 'engine_tray', 'guard_roof', 'guard_wall', 'wheel_well'}
which = sys.argv[-1].split(',') if '--' in sys.argv[:-1] else ['near']; out = os.path.expanduser(os.environ.get('HERO_OUT', '~/apex-render/hero/r3/out')); os.makedirs(out, exist_ok=True)
U, O = skin.Skin(), skin.Skin({**SPEC, 'recess': []}); print('skins', round(time.time()-t0))
for w in which:
    kit = Kit(**KIT[w]); car.build(kit, U, O); n = Counter(); drop = dict(near=set(), mid=MID_DROP, far=FAR_DROP)[w]; kit.parts = [p for p in kit.parts if p['name'] not in drop and not (w == 'far' and p['mat'] in ('heat1', 'heat2')) and len(p['T'])]
    for p in kit.parts:
        r = RATIO[w].get(p['name'], RATIO[w].get(p['mat'], RATIO[w].get('soft', 1)) if p['soft'] else 1)
        if r < 1 and len(p['T']) > 40 and p.get('uv') is None: p['V'], p['N'], p['T'] = lib.decimate((p['V'], p['N'], p['T']), r)
    for p in kit.parts: n[p['name']] += len(p['T'])*(2 if p['mirror'] else 1)
    b = sum(n.values()); wh = [sum(len(g[2]) for g in o.values())+len(T[2]) for _, o, T, _ in kit.wheels]; print(w, 'body', b, 'wheels', wh, 'all', b+2*sum(wh), [{k: len(g[2]) for k, g in o.items()} | {'tyre': len(T[2])} for _, o, T, _ in kit.wheels]); print(', '.join(f'{k} {v}' for k, v in n.most_common(200)), 'time', round(time.time()-t0)); pickle.dump(dict(parts=kit.parts, wheels=kit.wheels), open(f'{out}/car_{TAG}{w}.pkl', 'wb'))
