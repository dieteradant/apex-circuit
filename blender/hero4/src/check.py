"""check.py kind level... : looks for faults that a picture can hide. 1 holes: every ray that meets the drawn skin must meet the car within 30 mm, except in openings that are drawn as such.
2 faces seen from behind. 3 parts that run through one another without being fixed to one another. Prints each fault with its place; the exit code is the number of faults."""
import sys, os, json, pickle; D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D); kind = sys.argv[1]; os.environ['HERO_PARAMS'] = json.dumps(dict(kind=kind))
import numpy as np, ray, skin, panels; from params import *; from trim import Off
U, O = skin.Skin(), skin.Skin({**SPEC, 'recess': []}); c = panels.Lines(U, O); q = O.quads; T0 = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V0 = np.concatenate([O.base, O.base*[-1, 1, 1]]); T0 = np.concatenate([T0, T0[:, ::-1]+len(O.base)])
def views():
    """ray bundles: name, origins, directions; parallel from six sides and as seen by the cameras of the game"""
    g = lambda a, b, s: np.arange(a, b, s); s = .008
    for nm, ax, sg in (('top', 2, -1), ('left', 0, -1), ('right', 0, 1), ('front', 1, 1), ('rear', 1, -1)):
        u, v = np.meshgrid(*((g(-1.02, 1.02, s), g(-2.35, 2.35, s)) if ax == 2 else (g(-2.35, 2.35, s), g(.05, 1.25, s)) if ax == 0 else (g(-1.02, 1.02, s), g(.05, 1.25, s))), indexing='ij'); shp = u.shape; u, v = u.ravel()+1.3e-4, v.ravel()+1.7e-4; o = np.zeros((len(u), 3)); o[:, ax] = -5*sg; rest = [k for k in range(3) if k != ax]; o[:, rest[0]], o[:, rest[1]] = u, v; d = np.zeros_like(o); d[:, ax] = sg; yield nm, o, d, shp
    for nm, e, a in (('chase', (0, 6.3, 1.75), (0, -1, .7)), ('front34', (-3.2, -4.6, 1.3), (0, -.3, .55)), ('rear34', (3.2, 4.6, 1.3), (0, .3, .55)), ('high', (-2.6, -3.6, 3.2), (0, -.2, .5))):
        e, a = np.array(e, float), np.array(a, float); z = a-e; z /= np.linalg.norm(z); x = np.cross(z, [0, 0, 1]); x /= np.linalg.norm(x); y = np.cross(x, z); u, v = np.meshgrid(np.linspace(-.42, .42, 700), np.linspace(-.26, .26, 430), indexing='ij'); d = z+u.reshape(-1, 1)*x+v.reshape(-1, 1)*y; d /= np.linalg.norm(d, axis=1, keepdims=True); yield nm, np.tile(e, (len(d), 1)), d, (700, 430)
def opening(X, N):
    """is this place of the drawn skin inside something that is meant to be open?"""
    X = X.copy(); X[:, 0] = np.abs(X[:, 0]); N = N.copy(); N[:, 0] = np.abs(N[:, 0]); r = np.zeros(len(X), bool); m = .014
    for f in [c.arch_f, c.arch_r, c.lamp, c.handle, c.guard, c.tunnel, c.lower, c.chin, c.engine, c.vents, c.louv, getattr(c, 'mouth', None), getattr(c, 'gill', None), getattr(c, 'vent', None)]+list(c.recess):
        if f is not None: r |= np.nan_to_num(f(X, N), nan=9) < (.022 if f in (getattr(c, 'gill', 0), getattr(c, 'mouth', 0)) else m)
    return r | (X[:, 2] < .16)
# what may stick in the paint or in each other: fixings, parts that stand on the skin
STAND = {'bolt', 'latch', 'mirror_foot', 'mirror_gasket', 'mirror_arm', 'jack_point', 'aerial', 'wing_foot', 'wing_neck', 'wing_pylon', 'badge', 'badge_field', 'badge_mark', 'stay', 'stay_fork', 'stay_plate', 'stay_nut', 'tow_foot', 'canard', 'canard_flange', 'chin', 'splitter', 'wiper_hub', 'wiper_blade', 'liner', 'shelf', 'skirt', 'letter', 'diffuser', 'diffuser_lip', 'return_lip', 'intake_lip', 'handle_floor', 'wheel_well', 'wheel_wall', 'guard_roof', 'guard_wall', 'arch_vane', 'vent_lip', 'door_card', 'headliner', 'floor', 'grille_frame', 'lamp_edge', 'cowl', 'vents_duct', 'louv_duct', 'gill_duct', 'mouth_duct', 'vent_duct', 'engine_wall', 'lamp_wall', 'rain_light', 'tail_tray', 'tail_lens', 'lamp_cover', 'lamp_step', 'engine_louvre', 'rear_border', 'rear_glass', 'bulkhead', 'intake_vane', 'grille_duct', 'plate_louvre', 'wing_flap', 'wing', 'arch_seam', 'wing_bracket', 'mirror_base', 'mirror_signal', 'mirror_rim', 'mirror_glass'}
FREE = {'stay': {'stay_fork', 'stay_plate', 'stay_nut'}, 'tow_eye': {'tow_foot', 'rear_lower'}, 'wheel': {'caliper'}, 'canard': {'canard_flange', 'bolt'}, 'mirror_shell': {'mirror_arm', 'mirror_base', 'mirror_signal', 'mirror_rim'}, 'exhaust': {'grille_duct', 'exhaust_collar', 'exhaust_bore', 'grille_mesh', 'radiator'}, 'wing': {'wing_flap', 'wing_plate', 'wing_neck', 'wing_pylon', 'wing_bracket', 'bolt', 'plate_louvre'}, 'tail_guide': {'tail_bed'}, 'tail_cell': set(), 'letter': {'tail_tray', 'caliper'}, 'steering_wheel': {'column', 'wheel_display', 'wheel_button'}, 'cage': {'cage', 'gusset', 'net_rod', 'headliner', 'cabin_floor', 'bulkhead'}}
def run(level):
    d = pickle.load(open(f'{D}/../out/car_{kind}_{level}.pkl', 'rb')); V, N, T, K, names = ray.soup(d); bad = 0; nm = np.array([x.split(':')[0] for x in names]); mt = np.array([x.split(':')[1] for x in names]); G = lambda pts, w: ', '.join(f'({a:.2f} {b:.2f} {c_:.2f})' for a, b, c_ in pts[:w].round(2))
    limit = dict(near=.030, mid=.034, far=.045)[level]; hole, back = [], {}
    for view, o, r, shp in views():
        ray.build(V0, T0); t0, i0 = ray.cast(o, r); ray.build(V, T); t, i = ray.cast(o, r); ok = i >= 0; m = N[T[i[ok]]].sum(1); m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9); b = (m*r[ok]).sum(1) > .20
        for k in np.flatnonzero(b): back.setdefault(nm[K[i[ok][k]]], []).append(o[ok][k]+r[ok][k]*t[ok][k])
        h = np.flatnonzero((i0 >= 0) & (t > t0+limit)); X = o[h]+r[h]*t0[h, None]; F = np.cross(V0[T0[i0[h], 1]]-V0[T0[i0[h], 0]], V0[T0[i0[h], 2]]-V0[T0[i0[h], 0]]); F /= np.maximum(np.linalg.norm(F, axis=1, keepdims=True), 1e-12); F *= np.sign(-(F*r[h]).sum(1))[:, None]; steep = -(F*r[h]).sum(1) > .25; w = steep & ~opening(X, F) & ~np.array([n_.split('_')[0] in LINING or n_ in PAINTED or n_ == 'gap_back' for n_ in nm[K[np.where(i[h] < 0, 0, i[h])]]], bool); g = np.zeros(len(o), bool); g[h[w]] = True; g = g.reshape(shp); q_ = g[:-1, :-1] & g[1:, :-1] & g[:-1, 1:] & g[1:, 1:]; b2 = np.zeros_like(g); b2[:-1, :-1] |= q_; b2[1:, :-1] |= q_; b2[:-1, 1:] |= q_; b2[1:, 1:] |= q_; w = b2.ravel()[h]   # a shut line is one ray wide, a hole at least two by two
        if w.any(): hole.append((view, X[w], nm[K[np.where(i[h] < 0, 0, i[h])]][w]))
    for view, X, who in hole:
        ce = (X/.10).round().astype(int)
        cell = np.unique((X/.10).round().astype(int), axis=0, return_counts=True); big = cell[1] >= 3; bad += int(big.sum()); [print(f'  HOLE {level} seen from {view} at x l h = {(p[0]*.1):.2f} {(p[1]*.1+WB/2):.2f} {(p[2]*.1):.2f}, {n} rays, seen:', *np.unique(who[(ce == p).all(1)])[:4]) for p, n in zip(cell[0][big], cell[1][big])]
    for k, X in sorted(back.items(), key=lambda a: -len(a[1])):
        if len(X) > (12 if k in PAINTED or k in SOLID else 400) and not (level == 'far' and k.startswith('wheel')): bad += 1; print(f'  BACK FACE {level} {k}: {len(X)} rays, at', G(np.array(X)[::max(1, len(X)//3)], 3))
    P_ = ray.cross(K); a, b = K[P_].T if len(P_) else (np.zeros(0, int), np.zeros(0, int)); pairs = {}
    for x, y, t in zip(a, b, P_[:, 0] if len(P_) else []): pairs.setdefault(tuple(sorted((x, y))), []).append(V[T[t]].mean(0))
    seen = {}
    for (x, y), X in pairs.items():
        A, B_ = nm[x], nm[y]; key = lambda s: 'wheel' if s.startswith('wheel_f') or s.startswith('wheel_r') else s; A, B_ = key(A), key(B_)
        if A == B_: continue
        wrong = False
        for p, q_ in ((A, B_), (B_, A)):
            if p in FREE and q_ not in FREE[p] and not (q_ in STAND and p in ('stay',)) and not (p in ('canard', 'letter', 'exhaust') and (q_.startswith('front') or q_ in ('tail_lens', 'rear_bumper', 'fenders'))): wrong = True
            if mt[x] == 'paint' and mt[y] == 'paint' and level == 'near' and max(U.f(np.abs(np.array(X)*[1, 1, 1])*[1, 0, 0]+np.array(X)*[0, 1, 1])) > -.0025: wrong = True   # folded edges may touch inside, not on the outside
            if (p in PAINTED and q_ not in STAND and q_ not in PAINTED and not q_.endswith(('_gap', '_seam', '_seal')) and level == 'near'): wrong = True
        if 'gap_back' in (A, B_) and max(U.f(np.abs(np.array(X)*[1, 1, 1])*[1, 0, 0]+np.array(X)*[0, 1, 1])) < -.002: wrong = False
        if A in ('cage', 'wheel') and B_ in ('cage', 'wheel'): wrong = A != B_
        if level == 'far' and 'wheel' not in (A, B_): wrong = False   # there parts are set into the closed skin
        if wrong: seen.setdefault(tuple(sorted((A, B_))), []).extend(X)
    for (A, B_), X in sorted(seen.items(), key=lambda a: -len(a[1])):
        if len(X) >= 2: bad += 1; print(f'  CROSSING {level} {A} x {B_}: {len(X)} edges, at', G(np.array(X)[::max(1, len(X)//2)], 2))
    print(kind, level, 'faults', bad, flush=True); return bad
SOLID = {'mirror_base', 'mirror_glass', 'splitter', 'shelf', 'skirt', 'diffuser_fin', 'wing', 'wing_neck', 'wing_pylon', 'canard', 'grille_frame', 'tail_cell', 'tail_guide', 'light_guide', 'unit_frame', 'radiator_frame', 'cowl', 'chin'}   # closed bodies: never seen from inside; plain dark sheets may be
LINING = {'gill', 'mouth', 'vents', 'louv', 'vent', 'lamp', 'grille', 'tail', 'intake', 'radiator', 'brake'}   # what an opening is lined with
PAINTED = {'quarter', 'fenders', 'door', 'rear_clam', 'front_bumper', 'rear_bumper', 'bonnet', 'fuel_flap', 'shell', 'mirror_shell', 'wing_plate'}
if __name__ == '__main__': sys.exit(min(sum(run(l) for l in sys.argv[2:] or ['near', 'mid', 'far']), 99))
