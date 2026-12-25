"""build.py near mid far : builds the car named by HERO_PARAMS (kind) into out/car_<kind>_<level>.pkl. Plain Python with numpy, one thread, no Blender."""
import sys, os, time, pickle, json, traceback, numpy as np; t0 = time.time(); D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import skin, car, lib, panels
from params import SPEC, P
from collections import Counter
KIT = dict(near=dict(tol=.0010, ang=2.5, minl=.008, steps=1), mid=dict(tol=.0025, ang=9, steps=1, level=1, minl=.04), far=dict(tol=.004, ang=14, steps=1, level=0, minl=.05))
MID_DROP = {'fin_edge', 'wiper_spine', 'return_lip', 'lamp_floor', 'seat_pad', 'runner', 'column', 'belt', 'jack_point', 'steering_wheel', 'screen_seal', 'side_seal', 'tail_bed', 'wing_foot', 'mirror_gasket', 'wiper_hub', 'helmet_band', 'switch', 'wheel_button', 'wheel_display', 'air_vent', 'display_frame', 'switch_panel', 'glove', 'tunnel_box', 'engine_tray', 'bolt', 'sensor', 'rear_view_mirror', 'handle_floor', 'cabin_floor'}
FAR_DROP = {'mirror_rim', 'floor', 'caliper', 'mirror_foot', 'mirror_signal', 'wing_neck_', 'engine_tray', 'exhaust_bore_'}
def main(levels):
    U, O = skin.Skin(), skin.Skin({**SPEC, 'recess': []}); print('skins', U.okay, O.okay, round(time.time()-t0), flush=True)
    for w in levels:
        kit = panels.Kit(**KIT[w]); add = kit.add
        def check(name, mat, V, N, T, *a, **k):
            k0 = len(kit.parts); add(name, mat, V, N, T, *a, **k)
            if len(kit.parts) > k0 and not (np.isfinite(kit.parts[-1]['V']).all() and np.isfinite(kit.parts[-1]['N']).all()): print('NAN', name, 'left out'); kit.parts.pop()
        kit.add = check; car.build(kit, U, O); n, m = Counter(), Counter(); drop = dict(near=set(), mid=MID_DROP, far=FAR_DROP)[w]; kit.parts = [p for p in kit.parts if p['name'] not in drop and len(p['T'])]
        for p in kit.parts: q = len(p['T'])*(2 if p['mirror'] else 1); n[p['name']] += q; m[p['mat']] += q
        b = sum(n.values()); wh = [sum(len(g[2]) for g in o.values())+len(T[2]) for _, o, T, _ in kit.wheels]; print(w, 'TRIANGLES', b+2*sum(wh), 'body', b, 'wheels', wh, [{k: len(g[2]) for k, g in o.items()} | {'tyre': len(T[2])} for _, o, T, _ in kit.wheels][0], '\n', ', '.join(f'{k} {v}' for k, v in n.most_common(200)), '\n', dict(m), 'seconds', round(time.time()-t0), flush=True)
        pickle.dump(dict(parts=kit.parts, wheels=kit.wheels, facts=kit.facts), open(f"{D}/../out/car_{P['kind']}_{w}.pkl", 'wb'))
if __name__ == '__main__': main([a for a in sys.argv[1:] if a in KIT] or list(KIT))
