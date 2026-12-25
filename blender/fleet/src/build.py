"""build.py near,mid,far : builds the car named by CAR into out/car_<id>_<level>.pkl. Plain Python with numpy, one thread, no Blender."""
import sys, os, time, pickle, json, numpy as np; from fnmatch import fnmatch; t0 = time.time(); D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import skin, car, panels, trim; from collections import Counter; from params import ID, SPEC
KIT = dict(near=dict(level=2, tol=.0009, ang=2.6, minl=.008), mid=dict(level=1, tol=.0025, ang=9., minl=.040), far=dict(level=0, tol=.006, ang=15., minl=.07))
DROP = dict(near=(), mid=('*_cell_frame', 'steering_spoke', 'steering_trim', 'air_vent', '*_shutter', 'kit_*'), far=('handle*', 'seat_*', 'headrest', 'rear_headrest', 'steering_wheel', 'caliper_*', 'mirror_rim', 'exhaust_bore', 'glove'))   # what a distance can do without
def main(levels):
    U = skin.Skin(); print('start surface', U.okay, round(time.time()-t0), flush=True)
    for lv in levels:
        kit = panels.Kit(**KIT[lv]); add = kit.add
        def check(name, mat, V, N, T, *a, **k):
            add(name, mat, V, N, T, *a, **k)
            if len(T) and not (np.isfinite(np.asarray(V, float)).all() and np.isfinite(np.asarray(N, float)).all()): print('NAN', name, 'left out'); kit.parts.pop()
        kit.add = check; car.build(kit, U); kit.parts = [p for p in kit.parts if not any(fnmatch(p['name'], q) for q in DROP[lv])]; n, m = Counter(), Counter()
        for p in kit.parts: q = len(p['T'])*(2 if p['mirror'] else 1); n[p['name']] += q; m[p['mat']] += q
        w = [sum(len(g[2]) for g in o.values())+len(t[2]) for _, o, t, _ in kit.wheels]; print(lv, 'TRIANGLES', sum(n.values())+2*sum(w), 'body', sum(n.values()), 'wheels', w, dict(m), '\n', ', '.join(f'{k} {v}' for k, v in n.most_common(60)), '\n', 'seconds', round(time.time()-t0), flush=True)
        pickle.dump(dict(parts=kit.parts, wheels=kit.wheels, facts=kit.facts), open(f'{D}/../out/car_{ID}_{lv}.pkl', 'wb'))
if __name__ == '__main__': main([a for a in sys.argv[1:] if a in KIT] or list(KIT))
