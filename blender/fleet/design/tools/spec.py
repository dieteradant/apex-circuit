"""python spec.py [id ...]: writes cars/<id>.py for the modeller's kit (same form as src/cars/<id>.py): shape numbers fitted to the drawing, windows, doors, lids, lamps,
grilles, bumpers, trim, wheels, cabin. What the kit cannot build yet is listed in every file as MISSING. The result is a full starting point, not a finished car."""
import os, sys, math, json, pprint; H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, H+'/../../src']
import numpy as np, presets; from draw import *; import fleet; import shapefit; from shapefit import G, D, fit
OUT = H+'/../cars'; BIG = [(-3, -3), (3, -3), (3, 3), (-3, 3)]; q3 = lambda v: round(float(v), 3)
rnd = lambda o: q3(o) if isinstance(o, (float, np.floating)) else int(o) if isinstance(o, np.integer) else {k: rnd(v) for k, v in o.items()} if isinstance(o, dict) else [rnd(v) for v in o] if isinstance(o, list) else tuple(rnd(v) for v in o) if isinstance(o, tuple) else rnd(list(o)) if isinstance(o, np.ndarray) else o
CIRC = lambda q: not isinstance(q[1], list)
FIT = [None]
def bend(q):
    """points near the corner: the kit's corner is not drawn exactly alike, so the outline keeps its place along the car, not its width"""
    if FIT[0] is None or CIRC(q): return q
    s, F, rear = FIT; o = []; W_ = np.arange(.3, 1.1, .004)
    for p in q[1]:
        w, h = p[0], p[1]
        if w > .70*s.hw: l = float(s.on(w, h, rear)); f = F.body(np.full(len(W_), l), W_, np.full(len(W_), float(h))); k = np.flatnonzero(f < 0); wf = W_[k[-1]]-.003 if len(k) else w; w = min(w, max(wf, w-.09))
        o.append((w, h, *p[2:]))
    return (q[0], o, q[2])
def pts(q, r=None):
    """outline for the kit: every corner with its rounding"""
    q = bend(q)
    if CIRC(q):
        w, h, a, *b = q[1]; b = b[0] if b and b[0] else a
        return ('circle', w, h, a) if abs(a-b) < 1e-6 else [(w+a*math.cos(i*math.pi/10), h+b*math.sin(i*math.pi/10)) for i in range(20)]
    p = [(x[0], x[1], (x[2] if len(x) > 2 and x[2] else q[2] if q[2] > 0 else 0)) for x in q[1]]
    if min(x[0] for x in p) < 1e-6 and max(x[0] for x in p) > 0: k = [x for x in p if x[0] > 1e-6]; p = k+[(-a, b, c) for a, b, c in k[::-1]]   # across the middle: the whole outline, right half first
    return p
def box_(q):
    if CIRC(q): w, h, a, *b = q[1]; b = b[0] if b and b[0] else a; return w-a, w+a, h-b, h+b
    x, y = [p[0] for p in q[1]], [p[1] for p in q[1]]; return min(x), max(x), min(y), max(y)
def inside(a, b, t=.012): A, B = box_(a), box_(b); return A[0] > B[0]-t and A[1] < B[1]+t and A[2] > B[2]-t and A[3] < B[3]+t and (A[1]-A[0])*(A[3]-A[2]) <= (B[1]-B[0])*(B[3]-B[2])*1.001
mid = lambda q: ((box_(q)[0]+box_(q)[1])/2, (box_(q)[2]+box_(q)[3])/2)
line = lambda q: not CIRC(q) and q[2] < 0
def unit(q, old):
    m = q[0]
    if line(q): p = [(x[0], x[1]) for x in bend(q)[1]]; p = [x for x in p if x[0] >= -1e-6]; return dict(kind='guide', path=p, r=max(abs(q[2])*.45, .0035), **({'mat': 'tail'} if m in ('glow', 'red', 'dred') else {'mat': 'amber'} if m == 'amber' else {'mat': 'chrome'} if m == 'chrome' else {}))
    a, b, c, d = box_(q); w, h = (a+b)/2, (c+d)/2
    if m == 'amber': return dict(kind='block', mat='amber', box=(a, b, c, d))
    if m in ('rev', 'white'): return dict(kind='block', mat='whitelens', box=(a, b, c, d))
    if m in ('red', 'glow', 'dred'): return dict(kind='block', mat='redlens', box=(a, b, c, d))
    if m == 'bowl' or m == 'chrome': return dict(kind='bowl', at=(w, h), r=(b-a)/2 if CIRC(q) else ((b-a)/2, (d-c)/2), **({} if CIRC(q) else {'square': True}))
    return dict(kind='projector', at=(w, h), r=max(min((b-a)/2, (d-c)/2)*.86, .010), back=.034)
def front(d, y, miss):
    S = [q for q in d.get('front', [])]; old = y < 1998; lamps, ops = [], []; used = set(); LIT = ('unit', 'bowl', 'drl', 'amber', 'chrome')
    ord_ = sorted(range(len(S)), key=lambda i: -(box_(S[i])[1]-box_(S[i])[0])*(box_(S[i])[3]-box_(S[i])[2]))
    for i in ord_:   # housings that hold something lit
        q = S[i]
        if q[0] not in ('lamp', 'gloss') or line(q) or i in used: continue
        kids = [j for j in range(len(S)) if j != i and j not in used and S[j][0] in LIT+('lamp',) and inside(S[j], q)]
        if box_(q)[0] < .02:   # a band across the whole nose: a sunk black panel, the lamps are holes of their own
            ops.append(dict(name='band', end='nose', outline=pts(q), fill='panel', mat='gloss', depth=.010)); used.add(i); miss.add('lamps that sit inside a sunk black band (the band is an opening, the lamps are cut again on top of it: order of cutting)'); continue
        if not kids: continue
        used.update([i]+kids); lamps.append(dict(outline=pts(q), cover='ribbed' if old else 'clear', depth=.080 if old else .075, floor='gloss', units=[unit(S[j], old) for j in kids if S[j][0] != 'lamp']))
    for i, q in enumerate(S):   # lamps without a housing
        if i in used or q[0] not in ('bowl', 'unit', 'amber', 'drl'): continue
        used.add(i); ring = [j for j in range(len(S)) if j not in used and S[j][0] in ('chrome', 'gloss') and not line(S[j]) and np.hypot(*np.subtract(mid(S[j]), mid(q))) < .012 and inside(q, S[j])]; used.update(ring)
        if q[0] == 'drl': lamps.append(dict(outline=slot(q), cover='clear', depth=.035, floor='gloss', units=[unit(q, old)])); continue
        if q[0] == 'amber': lamps.append(dict(outline=pts(q), sections=[('amber', None)], units=[]) if not line(q) else dict(outline=slot(q), sections=[('amber', None)], units=[])); continue
        o = pts(q); lamps.append(dict(outline=o, cover='ribbed' if old and q[0] == 'bowl' else 'clear', dome=.010 if old and CIRC(q) else .0, depth=.085 if q[0] == 'bowl' else .05, floor='trim' if old else 'gloss', units=[unit(('bowl' if old else 'unit',)+tuple(q[1:]), old)], **(dict(ring='chrome' if S[ring[0]][0] == 'chrome' else 'gloss', ringw=.012) if ring else {})))
    n = 0
    for i, q in enumerate(S):
        if i in used or line(q) or q[0] not in ('grille', 'air', 'gloss', 'black'): continue
        used.add(i); n += 1; b = [j for j in range(len(S)) if S[j][0] in ('slat', 'chrome', 'body') and j not in used and inside(S[j], q, .05) and line(S[j])]; up = [j for j in b if abs(S[j][1][0][0]-S[j][1][-1][0]) < .02]; used.update(b); fr = [j for j in range(len(S)) if S[j][0] == 'chrome' and not line(S[j]) and j not in used and inside(q, S[j], .03)]; used.update(fr); side = box_(q)[0] > .10
        if q[0] == 'gloss' or q[0] == 'black': o = dict(fill='panel', mat='gloss', depth=.008)
        elif b: m = S[b[0]][0]; k = len(up) if up else len(b); full = up and max(abs(p[0]) for j in up for p in S[j][1]) > 0 and min(p[0] for j in up for p in S[j][1]) > -.01; o = dict(fill='bars', n=(2*k if full and not side else k), upright=bool(up), mat={'slat': 'gloss', 'chrome': 'chrome', 'body': 'paint'}[m], thick=max(abs(S[b[0]][2]), .006), depth=.022)
        elif side: o = dict(fill='duct', depth=.05)
        else: o = dict(fill='mesh', depth=.035, tile=.056)
        if fr: o['frame'] = ('chrome', .014)
        ops.append(dict(name=f'front{n}', end='nose', outline=pts(q), **o))
    for i, q in enumerate(S):
        if i in used: continue
        if q[0] == 'body': miss.add('painted post or bar in front of a grille opening (front view '+str([q3(v) for v in box_(q)])+')')
        elif q[0] == 'chrome': miss.add('bright line on the nose (front view '+str([q3(v) for v in box_(q)])+')')
        elif q[0] == 'bodyline': miss.add('crease on the nose: endcreases, line in the front view '+str([(q3(p[0]), q3(p[1])) for p in q[1]]))
    return lamps, ops
def slot(q):
    """a light line of its own needs a narrow opening round it"""
    p = [x for x in bend(q)[1] if x[0] >= -1e-6]; t = max(abs(q[2])*1.2, .010); return [(a[0], a[1]-t, .004) for a in p]+[(a[0], a[1]+t, .004) for a in p[::-1]]
def rear(d, y, miss):
    S = d.get('rear', []); tails, ops, clad, pipes = [], [], [], []; used = set(); RED = ('red', 'dred'); n = 0; area = lambda q: (box_(q)[1]-box_(q)[0])*(box_(q)[3]-box_(q)[2]); modern = y >= 2008
    for i, q in enumerate(S):
        if q[0] == 'pipe': pipes.append(q); used.add(i)
        elif q[0] == 'plate': used.add(i)
        elif q[0] in ('gloss', 'black', 'grille', 'air', 'carbon') and not line(q) and not CIRC(q):
            b = box_(q); low = b[3] < .52 and b[0] < .02 and b[2] < .36
            if low: clad.append(('diffuser', 'gloss' if q[0] == 'carbon' else 'trim', ('rear', pts(q)))); used.add(i); continue
            if any(inside(q, S[j]) and S[j][0] in RED for j in range(len(S)) if j != i): continue
            n += 1; used.add(i); b = [j for j in range(len(S)) if S[j][0] == 'slat' and inside(S[j], q, .05)]; used.update(b); ops.append(dict(name=f'rear{n}', end='tail', outline=pts(q), **(dict(fill='bars', n=max(len(b), 2), mat='trim', thick=.008, depth=.02) if q[0] in ('grille', 'air') else dict(fill='panel', mat='gloss', depth=.006))))
    for i in sorted([i for i, q in enumerate(S) if q[0] in RED+('lamp', 'chrome') and not line(q) and i not in used], key=lambda i: -area(S[i])):
        if i in used: continue
        q = S[i]; kids = [j for j in range(len(S)) if j != i and j not in used and S[j][0] in ('amber', 'rev', 'gloss', 'glow', 'red', 'dred', 'black') and not line(S[j]) and inside(S[j], q)]; glow = [j for j in range(len(S)) if j not in used and line(S[j]) and S[j][0] in ('glow', 'red', 'drl') and inside(S[j], q, .02)]; ribs = [j for j in range(len(S)) if line(S[j]) and S[j][0] == 'black' and j not in used and inside(S[j], q, .02)]; used.update([i]+kids+glow+ribs)
        if ribs: miss.add(f'{len(ribs)} dark ribs across the tail lamp (block lamp with ribs)')
        if modern and (glow or not kids): tails.append(dict(outline=pts(q), cover='red', depth=.05, floor='gloss', units=[unit(S[j], 0) for j in glow] or [inner(q)])); tails[-1]['units'] += [unit(S[j], 0) for j in kids if S[j][0] in ('amber', 'rev')]; continue
        M = dict(amber='amber', rev='whitelens', gloss='gloss', glow='redlens', red='redlens', dred='redlens', black='gloss'); sec = [(M[S[j][0]], pts(S[j]) if CIRC(S[j]) else [(a, b) for a, b, *_ in S[j][1]]) for j in sorted(kids, key=lambda j: area(S[j]))]
        tails.append(dict(outline=pts(q), sections=sec+[('redlens', BIG)] if sec else [('redlens', None)], units=[], **({'ring': 'chrome', 'ringw': .007} if q[0] == 'chrome' or y < 1975 and CIRC(q) else {}), **({'dome': .008} if CIRC(q) else {})))
    for i, q in enumerate(S):
        if i in used: continue
        if q[0] in ('amber', 'rev'): tails.append(dict(outline=slot(q) if line(q) else pts(q), sections=[('amber' if q[0] == 'amber' else 'whitelens', None)], units=[]))
        elif q[0] in ('glow', 'red', 'dred') and line(q): tails.append(dict(outline=slot(q), cover='red', depth=.035, floor='gloss', units=[unit(q, 0)]))
        elif q[0] in ('glow',): tails.append(dict(outline=pts(q), sections=[('redlens', None)], units=[]))
        elif q[0] == 'bodyline': miss.add('crease on the tail: endcreases, line in the rear view '+str([(q3(p[0]), q3(p[1])) for p in q[1]]))
    return tails, ops, clad, pipes
def inner(q):
    """light line that follows the outline inside a modern tail lamp"""
    if CIRC(q): w, h, a, *_ = q[1]; return dict(kind='guide', mat='tail', path=[(w+a*.7*math.cos(i*math.pi/10), h+a*.7*math.sin(i*math.pi/10)) for i in range(21)], r=.005)
    p = np.array([x[:2] for x in q[1]], float); c = p.mean(0); p = c+(p-c)*[.86, .68]; p = p[p[:, 0] >= -1e-6]; return dict(kind='guide', mat='tail', path=[tuple(x) for x in p]+[tuple(p[0])], r=.0045)
def side_top(d, miss):
    ops, lids = [], []; n = 0
    for q in d.get('side', []):
        if line(q): miss.add(f'line on the flank ({q[0]}), side view '+str([(q3(p[0]), q3(p[1])) for p in q[1]])); continue
        n += 1
        if q[0] == 'pipe': miss.add('exhaust pipe along the sill'); continue
        if q[0] == 'seam': miss.add('removable wheel cover over the rear wheel'); continue
        X, Y = [p[0] for p in q[1]], [p[1] for p in q[1]]
        if max(X)-min(X) > .8 and q[0] in ('black', 'white'): miss.add('stripe on the flank (paint, belongs to the livery), side view '+str([(q3(a), q3(b)) for a, b in zip(X, Y)])); continue
        glassy = min(p[1] for p in q[1]) > d['sec'].get('hb', .8)-.02; ops.append(dict(name=f'side{n}', end='side', outline=pts(q), **(dict(fill='panel', mat='gloss', depth=.004) if glassy else dict(fill='duct', depth=.06))))
    S = [q for q in d.get('top', []) if q[0] == 'slat']; hb = d['G'][-2][0]
    for q in d.get('top', []):
        if line(q): continue
        p = q[1] if not CIRC(q) else None
        if q[0] == 'seam': lids.append(dict(lid=[(a[0], a[1], .014) for a in p], units=[]))
        elif q[0] in ('air', 'gloss'): ops.append(dict(name=f'top{len(ops)}', end='top', outline=[(a[0], a[1], q[2]) for a in p]+([(a[0], -a[1], q[2]) for a in p[::-1]] if min(a[1] for a in p) < .01 else []), fill='duct', depth=.04))
        elif q[0] in ('white', 'black'): miss.add('stripes on the bonnet (paint, belongs to the livery), plan '+str([(q3(a[0]), q3(a[1])) for a in p]))
        elif q[0] == 'glass': miss.add('glass cover over the engine')
    if S: ls = [q[1][0][0] for q in S]; ws = [max(p[1] for p in q[1]) for q in S]; k = '  on the back window or engine lid' if min(ls) > d['G'][1][0] else ' on the bonnet'; miss.add(f'{len(S)} louvres{k}, l {min(ls):.2f} to {max(ls):.2f}, half width {max(ws):.2f}')
    return ops, lids
W = presets.wheelset
def wheels(g, d, s):
    st = d.get('wh', 0); y = g['year']; mk = {0: W.spokes(5, wide=.040, foot=1.7, dish=.030), 1: W.spokes(8, wide=.026, foot=1.4, dish=.026), 2: W.spokes(6, twin=True, wide=.022, dish=.030), 3: W.spokes(16, twin=False, wide=.012, foot=1.3, dish=.045, twist=.30), 4: W.spokes(7, wide=.030, foot=1.4, dish=.030), 5: W.spokes(5, twin=True, wide=.026, dish=.030), 6: W.steel(10, cap='dome' if y < 1985 else 'cap'), 7: W.disc(5), 8: W.spokes(10, wide=.020, foot=1.3, face=.30, mat='gunmetal', cut=None, dish=.055, bolts=0)}[st]
    if g['id'] == 'wrenfield-merlin-e': mk = W.wire()
    rim = d.get('rd', 16)*.0127; f = lambda w, face: dict(width=w, rim=rim, face=face); a = s.face; disc = min(rim-.045, .195 if y > 2000 else .150); return dict(front=f(s.tw, a), rear=f(d.get('twr', s.tw), a), style=mk, brake=dict(disc=disc, kind='vented' if y > 1975 else 'solid', caliper='caliper' if g['power'] > 250 and y > 1990 else 'cast', rear='disc' if g['power'] > 130 or y > 1990 else 'drum'))
def drawer(d, s, op):
    """doors, bonnet, lid, bumper joints, flap"""
    c = {}; G_ = d['G']; hb = d['sec'].get('hb', .8); bf, br = d.get('bf') or (.3, .3, 'none', .7), d.get('br') or (.3, .3, 'none', .7); cl = G_[0][0]
    B = d.get('bon')
    if B:
        w0, h0, w1 = B[:3]; x = lambda w, h=h0: s.on(w, h); a = [(x(0)+.03, -.3, 1), (x(0)+.03, 0), (x(w0*.45)+.03, w0*.45), (x(w0*.8)+.035, w0*.8), (x(w0)+.09, w0+.005), (x(w0)+.35, w0+(w1-w0)*.4), (min(-.05, cl-.5), w0+(w1-w0)*.75), (cl-.08, w1), (cl+.05, w1-.015, 1), (cl+.02, w1*.75), (cl-.03, w1*.4), (cl-.05, 0), (cl-.05, -.3, 1)]; k = [a[0]]
        for p in a[1:]:
            if p[1] > w0*.9 and p[0] <= k[-1][0]+.03 and p[0] < cl-.1: continue
            k.append(p)
        c['bonnet'], c['bonnet_low'] = k, q3(h0-.10)
    a = d.get('gap', .032)+s.R; h1 = max(bf[1], .40) if bf[2] != 'none' else .50; c['front_bumper'] = [(-1.6, -.2), (-.2, -.2), (-.2, h1-.02), (-a-.03, h1, .02), (-a-.12, h1+.01, .02), (-1.6, h1+.02)]; h1 = max(br[1], .42) if br[2] != 'none' else .52; W_ = s.WB; c['rear_bumper'] = [(W_+.1, -.2), (W_+1.6, -.2), (W_+1.6, h1+.01), (W_+a+.12, h1, .02), (W_+a+.03, h1-.02, .02), (W_+.1, h1-.04)]
    doors, at = [], []; Ra = s.Ra+.040
    for i, (l0, l1, *o) in enumerate(d.get('doors', [])):
        o = o[0] if o else {}; b = o.get('b', s.gs+.055); t0, t1 = o.get('t0', l0), o.get('t1', l1+.02)
        if i: l0, t0 = max(l0, last[0]+.005), max(t0, last[1]+.005)   # two doors must never overlap: the kit leaves a hole there
        last = (l1, t1); h0, h1 = s.beltat(t0), s.beltat(t1); up = 1.7 if not op else 1.2; lean = .22 if i == 0 else 0
        q = [(l0, b, .06)]; near = abs(l1-W_) < Ra
        if near or l1 > W_-Ra:
            lo = math.asin(np.clip((b-s.Rr)/Ra, -1, 1)); a1 = math.acos(np.clip((W_-l1)/Ra, -1, 1)); q += [(W_-Ra*math.cos(lo), b, .04)]+[(W_-Ra*math.cos(t), s.Rr+Ra*math.sin(t), .04) for t in np.linspace(lo, a1, 5)[1:]]
        else: q += [(l1, b, .05), (l1, h1-.22, .10)]
        q += [(t1, h1, .02), (t1+(.04 if near else 0), up), (t0-lean, up), (t0, h0, .02), (l0, h0-.22, .12)]; doors.append(q); hh = o.get('hh', s.beltat(l1)-.085); at.append((l1-o.get('hd', .10)-.075, hh))
    c['doors'] = doors; T = lidline(s)
    if T: c['lid_view'], c['lid'] = T
    f = d.get('flap'); c['flap'] = [(f[0]-.07, f[1]-.066, .024), (f[0]+.07, f[1]-.060, .024), (f[0]+.07, f[1]+.066, .024), (f[0]-.07, f[1]+.060, .024)] if f and f[0] > 0 else None; return c, at
def glass(d, s, y):
    Q = d.get('dlo') or {}; r0, r1 = Q.get('r', (2.4, 2.1)); G_ = d['G']; e = Q.get('lift', .012); hb = s.beltat(r0); lo = G_[0][0]-.4; o = [(l_, s.beltat(l_)+e) for l_ in np.linspace(lo, r0-.10, 6)]+[(r0, hb+e, .02), (r1, s.rail(r1)), (r1+(r1-r0)*.8, s.rail(r1)+.35), (lo, s.rail(r1)+.35)]
    if Q.get('kick'): k = Q['kick']; o = [(l_, s.beltat(l_)+e) for l_ in np.linspace(lo, k[0][0]-.05, 4)]+[(a, b+e, .05) for a, b in k if a < r0-.02]+[(r0, float(np.interp(r0, [a for a, _ in k], [b for _, b in k]))+e, .02)]+o[3:]
    P = [[(l0-t/2, .5), (l0+t/2, .5), (l1+t*.42, 1.7), (l1-t*.42, 1.7)] for l0, l1, t, *_ in Q.get('b', [])]; tr = Q.get('trim', 'black'); g = dict(screen=dict(side=.045 if y < 1990 else .040, top=.030, low=.014, round=.030 if y < 1990 else .045, border=.012 if y < 1985 else .034, header=.02 if y < 1985 else .075), side=dict(outline=o, front=max(Q.get('ap', .085)*.62, .035), top=max(Q.get('rail', .075)*.60, .030), low=e, round=max(Q.get('round', .035), .015), border=.014 if y < 1985 else .020, pillars=P), trim={'chrome': ('chrome', .010)}.get(tr))
    g['rear'] = dict(side=.075, top=.03, bottom=q3(G_[-1][1]+.025), round=.05, border=.012 if y < 1985 else .030) if d.get('bg', 1) else None; paint = [1 for b in Q.get('b', []) if len(b) > 3 and b[3] != 'b']; return g, bool(paint)
def parts(g, d, s, o, miss):
    P = d.get('parts', []); k = g['spoiler']; sp = None; up = lambda a: max(p[1] for p in a[1]); hi = [a for a in P if min(p[0] for p in a[1]) > s.WB*.55 and up(a) > .7 and a[2] <= 0 and a[3] > .3 and up(a)-min(p[1] for p in a[1]) < .30]
    foot = [a for a in P if 0 < a[2] and a[3]-a[2] < .06 and up(a) > .8 and min(p[0] for p in a[1]) > s.WB*.55]
    if hi:
        a = max(hi, key=up); x0, x1 = min(p[0] for p in a[1]), max(p[0] for p in a[1]); h1, h0 = up(a), min(p[1] for p in a[1]); below = s.top((x0+x1)/2); m = 'paint' if a[0] == 'body' else 'gloss'; hatch = d['G'][-2][1] > .80*s.H and x0 < d['G'][-1][0]
        if hatch and h0 > below-.02 and g['cls'] != 'GT Race': sp = dict(kind='roof', **{'from': x0+.02, 'to': x1, 'width': a[3], 'under': d['G'][-1][1]+.24, 'mat': m})
        elif h0 > below+.03 or foot: race = g['cls'] in ('GT Race', 'Prototype'); sp = dict(kind='gt' if race else 'wing', at=x0, height=(h0+h1)/2, width=a[3], chord=x1-x0, mat=m, foot=(foot[0][2] if foot else a[3]*.6)); miss.add('wing on swan necks: feet that come from above') if race else 0
        else: sp = dict(kind='duck' if h1-below > .05 else 'lip', at=x1-.01, width=a[3], height=max(h1-s.top(min(x1, s.x1-.03)), .018), length=min(x1-x0, .22), mat=m)
    o['spoiler'] = sp; o['scoops'] = []
    for a in P:
        x0, x1 = min(p[0] for p in a[1]), max(p[0] for p in a[1]); h0, h1 = min(p[1] for p in a[1]), up(a)
        if x1 < d['G'][0][0]+.1 and h1 > .7 and x0 > -.9: o['scoops'].append(dict(at=(x0, x1), w=a[3], h=max(h1-s.top(x0+.05), .03), mat='paint' if a[0] == 'body' else 'gloss'))
        elif h1 < .12 and x0 < 0: o['lip'] = dict(h=max(h0, o['floor']+.004), out=.030, thick=h1-h0, mat='gloss'); miss.add('flat splitter plate under the nose, wider than the lip')
        elif h1 < .30 and x0 > .2 and x1 < s.WB: o['skirt'] = {'from': x0, 'to': x1, 'h': max(o['floor']+.012, h0), 'out': [(x0, .004), (x0+.15, .030), (x1-.15, .030), (x1, .004)], 'mat': 'gloss'}
        elif a in hi or a in foot: pass
        elif d['G'][1][0]-.2 < (x0+x1)/2 < d['G'][-1][0]+1.3 and h1 > .8: miss.add(f"part above the body: {a[0].strip('-')}, side view {[(q3(p[0]), q3(p[1])) for p in a[1]]}, w {a[2]} to {a[3]}")
def make(id):
    g, d = G[id], D[id]; y = g['year']; o, rep, s, base = fit(id); d = s.d; op = bool(d.get('open')); miss = set(); race = g['cls'] in ('GT Race', 'Prototype'); proto = 'pts' in d['sec']; C = dict(base='hatch', name=g['name'], maker=g['maker'].capitalize(), year=y, colour=d.get('paint') or g['colors'][0]); C.update(o)
    import form; FIT[:] = [s, form.Form(base), False]; L_, O_ = front(d, y, miss); FIT[2] = True; T_, O2, cl, pipes = rear(d, y, miss); FIT[:] = [None]; O3, lids = side_top(d, miss); C['lamps'] = L_+lids; C['openings'] = O_+O2+O3; C['tails'] = T_; C['clad'] = cl
    if d.get('sillh') and False: pass
    C['cut'], at = drawer(d, s, op); hk = [q[2].get('hk') for q in d.get('doors', []) if len(q) > 2]; e = 'chrome' if y < 1978 else 'flap' if y < 1995 else 'pull' if y < 2016 else 'pull'; hk = next((h for h in hk if h), e)
    C['handles'] = dict(kind=hk if hk != 'none' else 'flush', at=at if hk != 'none' else [], mat='paint' if hk in ('pull', 'flush') else 'chrome' if hk == 'chrome' else 'trim')
    if not op: C['glass'], painted = glass(d, s, y); miss.add('window pillar in body colour or chrome (now all pillars are black)') if painted else 0
    else: miss.update(['open cockpit: opening in the top skin with rolled edge, tub, rear deck behind the seats', f"windscreen with frame standing free: foot l {s.G[0][0]:.2f} h {s.G[0][1]:.2f}, top l {s.G[1][0]:.2f} h {s.G[1][1]:.2f}, half width {d['sec']['wr']:.2f}"]); C['wipers'] = None
    b = []
    for end, q in (('nose', d.get('bf')), ('tail', d.get('br'))):
        if not q or q[2] == 'none' or q[2] == 'body' and y >= 1995: continue
        h0, h1, kind, w = q[:4]; st = q[4] if len(q) > 4 else None; b.append(dict(end=end, h=(h0+h1)/2, tall=h1-h0, deep=.05 if kind == 'chrome' else .06, off=.018, mat={'chrome': 'chrome', 'rubber': 'trim', 'black': 'trim', 'body': 'paint'}[kind], angle=66, round=kind == 'chrome', **({'strip': ('chrome' if st == 'c' else 'rubber', .016)} if st else {})))
    C['bumpers'] = b; st = []; cr = []
    for q in d.get('lines', []):
        p, w = [tuple(x[:2]) for x in q[0]], (q[1] if len(q) > 1 else 1.5)
        if w >= 3:   # rubbing strip: it ends before each wheel opening and before the bumper corners
            Rk = s.Ra+.045; X, Y_ = [a for a, _ in p], [b_ for _, b_ in p]
            for e0, e1 in ((s.x0+.42, -Rk), (Rk, s.WB-Rk), (s.WB+Rk, s.x1-.42)):
                e0, e1 = max(e0, X[0]), min(e1, X[-1])
                if e1-e0 > .12: st.append(dict(line=[(l_, float(np.interp(l_, X, Y_))) for l_ in np.linspace(e0, e1, 4)], tall=.030, out=.010, mat='rubber'))
            continue
        if p[-1][0]-p[0][0] < .3: continue
        l0, l1 = p[0][0], p[-1][0]; low = np.mean([b_ for _, b_ in p]) < .45; f = min(.35, (l1-l0)*.3); cr.append(dict(line=p if len(p) > 2 else p[:1]+[((p[0][0]+p[1][0])/2, (p[0][1]+p[1][1])/2)]+p[1:], depth=.004+.0028*w, width=.15 if low else .19, side=1 if low else -1, r=.005 if y < 1990 else .008, fade=(l0-.02, l0+f, l1-f, l1+.02), smooth=.12 if y < 1990 else .25))
    C['strips'], C['creases'] = st, cr; pl = lambda k: next((mid(q)[1] for q in d.get(k, []) if q[0] == 'plate'), None); rh = d['T'][0][1]; C['plates'] = dict(front=pl('front'), rear=pl('rear')) if not race else None; bh = (d.get('bon') or (0, .6))[1]; C['badge'] = dict(front=min(bh+.02, max(p[1] for p in d['F'])-.03), rear=min(rh-.07, d['G'][-1][1]-.05), size=.030)
    if pipes: C['exhaust'] = dict(at=[(q[1][0], q[1][1]) for q in pipes if q[1][0] >= 0], shape='round', size=pipes[0][1][2], mat='chrome' if y < 2005 else 'metal')
    else: C['exhaust'] = None
    m = d['mirror']; sz = m[2]; w = d.get('mw', d['sec']['wb']+.07); C['mirror'] = None if d.get('mir', 1) == 0 else dict(kind='round' if m[3] == 'round' else 'square' if m[3] == 'black' and y < 1995 else 'modern', at=(m[0]+.02, w+(.05 if m[3] == 'round' else .075), m[1]), size=(.052, .055) if m[3] == 'round' else (sz*.62, .054), mat={'round': 'chrome', 'black': 'trim'}.get(m[3], 'paint')); parts(g, d, s, C, miss)
    if not op: dl = s.G[0][0]-.42; hdr = s.G[1]; C['wipers'] = dict(arms=[dict(blade=[(.50+dl, .50), (.60+dl, -.02)], pivot=(.36+dl, .42)), dict(blade=[(.44+dl, -.06), (.52+dl, -.46)], pivot=(.33+dl, -.10))], rear=None)
    if y < 1992 and not op and not race: C['gutter'] = {'from': s.G[1][0]-.05, 'to': s.G[-2][0]+.1, 'mat': 'chrome' if (d.get('dlo') or {}).get('trim') == 'chrome' else 'paint'}
    if d.get('rack'): C['rack'] = {'from': d['rack'][0], 'to': d['rack'][1]}
    C['aerial'] = None if op or race else dict(l=s.G[-2][0]-.05, kind='fin') if y >= 2005 else None
    H_ = s.H; two = g['type'] in ('roadster', 'supercar', 'prototype') or not (d['G'][-1][0]-d['G'][1][0] > 1.3) or id in ('auvrel-cigale-1600', 'wrenfield-merlin-e'); hd = s.G[1][0]+.28 if not op else s.G[1][0]+.60; be = d['sec'].get('hb', .8); bulk = min(hd+(.42 if two else 1.24), s.WB-.02 if not two else s.WB-.5)
    C['cabin_'] = dict(seat=hd-.12, x=.37 if s.W > 1.7 else .33 if s.W > 1.55 else .30, floor=max(s.gs+.10, .16), dash=s.G[0][0]+.30, dash_h=be+.012, wheel_h=be-.05, head=hd, head_h=min(H_-.22, be+.24), rear_seat=None if two or race else min(hd+.66, d['G'][-2][0]-.10, bulk-.30), bulk=bulk, shelf_to=max(s.G[-1][0]-.06, bulk+.04), shelf_h=min(be-.03, s.G[-1][1]-.03), doors=len(d.get('doors', [])) or 2, style='old' if y < 1980 else 'modern', seats='sport' if g['power'] > 180 or race else 'bench' if y < 1970 else 'plain')
    C['wheels'] = wheels(g, d, s)
    C['arch_in'] = s.face-max(s.tw, d.get('twr', s.tw))-.045
    if s.top(0) < 2*s.R+.09: miss.add('low bonnet between the wheels: panels.Lines cuts the wheel opening on everything beyond w .35, so it would open the bonnet; use arch_in of this file as the limit (one word in panels.py, tried in design/kit2)')
    if (d.get('arch') or {}).get('kind') == 'box': miss.add(f"box flares: a set-out panel round the wheel arch, {d['arch']['w']*1000:.0f} mm wide with its own edge (now only a wider lip and a swelling)")
    if race: miss.update(['race dress: cage, race seat, nets, tow hooks, number panels, centre-lock nuts (hero kit has them in src/race)'])
    if proto and not op: miss.add('narrow canopy between free standing wings: check the join by eye, the kit was made for road cars')
    if s.Rr != s.R: miss.add(f'rear wheel larger than front ({s.R:.3f} / {s.Rr:.3f}): the kit has one radius')
    if (d.get('arch') or {}).get('cut'): miss.add(f"rear wheel partly covered: opening ends at h {d['arch']['cut']}")
    if lids: miss.add('pop-up lamps: only the closed lid exists, no raised lamp')
    if g['lights'] == 'bar' or any(q[0] == 'glow' and line(q) for q in d.get('rear', [])): miss.add('light line across the car in one piece (check that the guide crosses the middle)')
    order = ['base', 'name', 'maker', 'year', 'colour', 'wheelbase', 'r', 'arch']; C = {k: C[k] for k in order+[k for k in C if k not in order]}; return rnd(C), rep, sorted(miss), s
def write(id, C, rep, miss, s):
    b = next(b for b, v in fleet.BODIES.items() if id in v['cars']); g = G[id]; t = pprint.pformat(C, width=200, compact=True, sort_dicts=False); head = f'''"""{g['name']}, {g['maker']} {g['year']}, {g['cls']}, {g['drive']}, body {b}. {g['L']} x {g['W']} x {g['H']} m. Starting numbers written by design/tools/spec.py from the drawing design/sheets/{b}.png.
Form against drawing in mm: side mean {rep['side_mean']:.0f}, 95 % below {rep['side_p95']:.0f}, plan mean {rep['plan_mean']:.0f}, cross-section mean {rep['sect_mean']:.0f} (largest {rep['sect_max']:.0f} at h {rep['sect_at']:.2f}). Width {rep['wide']:.3f}, height {rep['height']:.3f}{" without screen and hoops" if s.d.get('open') else ""}.
MISSING in the kit:
'''+''.join(f'- {m}\n' for m in miss)+'"""\n'; os.makedirs(OUT, exist_ok=True); open(f'{OUT}/{id}.py', 'w').write(head+'CAR = '+t+'\n')
if __name__ == '__main__':
    R = {}
    for i in sys.argv[1:] or D: C, rep, miss, s = make(i); write(i, C, rep, miss, s); R[i] = dict(rep=rnd({k: float(v) for k, v in rep.items()}), miss=miss); print(i, f"side {rep['side_mean']:.1f}/{rep['side_p95']:.0f} plan {rep['plan_mean']:.0f} section {rep['sect_mean']:.0f}", len(miss), flush=True)
    f = OUT+'/fit.json'; old = json.load(open(f)) if os.path.exists(f) else {}; old.update(R); json.dump(old, open(f, 'w'), indent=1)
