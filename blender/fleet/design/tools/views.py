"""The four views of a car, drawn from its numbers."""
import math, numpy as np
from draw import *
ERA = lambda y: 0 if y < 1980 else 1 if y < 1995 else 2 if y < 2010 else 3
def shades(P): return (mix(P.paint, '#000000', .30), mix(P.paint, '#ffffff', .22), P.ink)
def sidemap(s, shape, rear):
    m, pts, r = shape; line = r < 0; p, mid = (dense([q[:2] for q in pts], .015), False) if line else poly(pts, r); p = p if line else dense(p, .015, True)
    if mid: p = p[p[:, 0] >= -1e-6]
    return m, np.stack([[s.on(w, h, rear) for w, h in p], p[:, 1]], 1), r
def shape(P, m, p, r, mirror=False, thin=1.):
    c = MAT.get(m) or P.paint
    if r < 0:
        t = max(-r*P.k*thin, .9); P.line(p, '#0c0d0e' if m in ('drl', 'chrome') and P.lum > 150 else P.ink, t+1.4, .55) if m in ('drl', 'red', 'amber', 'glow') else None; P.line(p, c if m not in ('seam', 'bodyline') else P.ink, t if m not in ('seam', 'bodyline') else 1.1, 1, '', 'butt' if m == 'chrome' else 'round')
    else: P.fill(p, c, '#0b0c0d' if m not in ('seam',) else P.ink, .9)
def bumper(s, rear):
    b = s.d.get('br' if rear else 'bf')
    if not b or b[2] == 'none': return []
    h0, h1, kind, w = b[:4]
    if kind == 'body' and s.y >= 1995 and len(b) < 5: return [('seam', [(-w, h1), (w, h1)], -.004)]   # a bumper skin: only its upper joint shows
    c = dict(chrome='chrome', rubber='rubber', body='body', black='rubber')[kind]; out = [(c, [(0, h0), (w, h0), (w, h1), (0, h1)], .012)]
    if kind in ('rubber', 'body') and len(b) > 4: out += [('chrome' if b[4] == 'c' else 'rubber', [(-w, (h0+h1)/2+.01), (w, (h0+h1)/2+.01)], -.018)]
    return out
def wing(s):
    """wing line in side view; where it begins above a low nose it runs down to the nose instead of ending in the air"""
    c = fil(s.d['crest'])
    for e in (0, -1):
        x, h = c[e]; k = -1 if e == 0 else 1
        if s.top(x) < h-.03:
            x1 = min(max(x+k*max(.22, 1.6*(h-s.top(x))), s.x0+.03), s.x1-.03); u = np.linspace(0, 1, 9)[1:]; y1 = s.top(x1)-.005; add = np.stack([x+(x1-x)*u, h+(y1-h)*u**1.7], 1); c = np.vstack([add[::-1], c]) if e == 0 else np.vstack([c, add])
    return c
def side(P, s, plain=False):
    d = s.d; g = s.g; e = ERA(s.y); dk, lt, ink = shades(P); sil = s.silhouette()
    if plain:   # one black shape
        P.fill(sil, P.paint)
        if d.get('crest'): c = wing(s); P.fill(np.vstack([c, [(c[-1][0]-.35, s.gs+.2), (c[0][0]+.35, s.gs+.2)]]), P.paint)
        for a in d.get('parts', []): P.fill(fil(a[1], True), P.paint)
        if d.get('open') and s.G[1][1] > s.G[0][1]+.05: a, b = s.G[0], s.G[1]; P.line([(a[0]+.02, a[1]-.03), (b[0], b[1])], P.paint, 3.2)
        for x, r in ((0, s.R), (s.WB, s.Rr)): t = np.linspace(0, 6.283, 50); P.fill([(x+(r+.018)*math.cos(q), r+(r+.018)*math.sin(q)) for q in t if 1], '#f6f5f1' if P.paint != '#f6f5f1' else '#000'); P.fill([(x+r*math.cos(q), r+r*math.sin(q)) for q in t], P.paint); P.fill([(x+r*.52*math.cos(q), r+r*.52*math.sin(q)) for q in t], '#f6f5f1'); P.fill([(x+r*.40*math.cos(q), r+r*.40*math.sin(q)) for q in t], P.paint)
        return
    P.line([(s.x0-.25, 0), (s.x1+.25, 0)], '#7b8187', 1.5)
    for a in d.get('parts', []):
        if a[0].startswith('-'): P.fill(fil(a[1], True), MAT.get(a[0][1:]) or P.paint, ink, 1.1)
    P.fill([(-.0, s.gs), (s.WB, s.gs), (s.WB, .12), (0, .12)], '#17181a'); P.fill(sil, P.paint, ink, 1.8)
    if d.get('crest'):
        c = wing(s); P.fill(np.vstack([c, [(c[-1][0]-.35, s.d['sec']['line']), (c[0][0]+.35, s.d['sec']['line'])]]), P.paint); P.line(c, ink, 1.6)
    P.clip(sil); ls = np.linspace(s.x0, s.x1, 60); hl = d['sec']['line']; P.fill([(l, hl-.02) for l in ls]+[(s.x1, 0), (s.x0, 0)], dk, None, 0, .55); P.fill([(l, d['sec']['line']+.03) for l in ls]+[(l, max(s.beltat(l)-.05, hl+.04)) for l in ls[::-1]], lt, None, 0, .35); P.end()
    # glass: the curved ends of the panes that show beside the pillars, then the side windows with their pillars
    G = d['G']; m = '#2a323a'
    if not d.get('open'):
        a, b = G[0], G[1]; pr = s.prof; q = pr[(pr[:, 0] >= a[0]-.001) & (pr[:, 0] <= b[0]+.02) & (pr[:, 1] >= a[1]-.02)]
        if len(q) > 2: P.fill(np.vstack([q, (q+[.045, -.004])[::-1]]), m, ink, .8)
        a, b = G[-2], G[-1]; k = d.get('bg', 1)
        if k: lo, hi = sorted((a[0], b[0])); q = pr[(pr[:, 0] >= lo+.03) & (pr[:, 0] <= hi+.001) & (pr[:, 1] >= min(a[1], b[1])-.005) & (pr[:, 1] > s.beltat(min(b[0], s.x1))-.02)]; P.fill(np.vstack([q, (q+[-.035, -.006])[::-1]]), m, ink, .8) if len(q) > 2 else 0
    else:
        a, b = G[0], G[1]; P.fill([(a[0], a[1]-.02), (b[0], b[1]), (b[0]+.035, b[1]), (a[0]+.10, a[1]-.03)], '#1b2127', '#0c0d0e', 1.5)
        if d.get('vent'): P.line([(b[0]+.02, b[1]-.02), (a[0]+.42, a[1]-.02)], '#cdd2d6', 2)
    D = d.get('dlo')
    if D:
        z = s.dlo(); tr = {'chrome': '#d3d8dc', 'black': '#131417', 'body': ink}[D.get('trim', 'black')]; P.fill(z, '#1b2127', tr, 3.4 if tr != ink else 1.4); P.clip(z); x0, x1 = z[:, 0].min(), z[:, 0].max(); y0, y1 = z[:, 1].min(), z[:, 1].max(); P.fill([(x0, y1), (x1, y1), (x1, y0+.55*(y1-y0)), (x0, y0+.35*(y1-y0))], '#55626d', None, 0, .55)
        for b in D.get('b', []): l0, l1, t = b[:3]; P.fill([(l0-t/2, y0-.02), (l0+t/2, y0-.02), (l1+t*.42, y1+.03), (l1-t*.42, y1+.03)], {'b': '#0e0f11', 'p': P.paint, 'c': '#cdd2d6'}[b[3] if len(b) > 3 else 'b'], ink if len(b) > 3 and b[3] == 'p' else None, 1)
        P.end()
    P.clip(sil)
    for q in d.get('lines', []): P.line(fil(q[0]), ink, 1.5 if len(q) < 2 else q[1], .75)
    # doors
    for i, (l0, l1, *k) in enumerate(d.get('doors', [])):
        o = k[0] if k else {}; b = o.get('b', s.gs+.055); t0, t1 = o.get('t0', l0+.0), o.get('t1', l1+.02); h0, h1 = s.beltat(t0), s.beltat(t1); q = [(t0, h0), (l0, h0-.22, .1), (l0, b, .05)]; Rk = s.Ra+.045
        def arch(l): return s.Rr+math.sqrt(max(Rk**2-(l-s.WB)**2, 0)) if abs(l-s.WB) < Rk else 0
        if arch(l1) > b or l1 > s.WB-Rk:   # the rear edge follows the wheel arch
            a1 = math.acos(np.clip((s.WB-l1)/Rk, -1, 1)); lo = math.asin(np.clip((b-s.Rr)/Rk, -1, 1)); q = fil(q+[(s.WB-Rk*math.cos(lo), b, .02)]); arc = [(s.WB-Rk*math.cos(a), s.Rr+Rk*math.sin(a)) for a in np.linspace(lo, a1, 14)]; q = np.vstack([q, arc, [(t1, h1)]])
        else: q = fil(q+[(l1, b, .05), (l1, h1-.22, .1), (t1, h1)])
        P.line(q, ink, 1.5)
        if o.get('frame', len(d['doors']) > 1): P.line([(t1, h1), (o.get('w1', t1+.05), s.rail(o.get('w1', t1+.05))+.02)], ink, 1.2, .9)
        hh = o.get('hh', s.beltat(l1)-.085); hk = o.get('hk', 'pull' if e > 1 else 'chrome' if e == 0 else 'flap'); lh = l1-o.get('hd', .10)
        if hk != 'none': P.fill(fil([(lh-.15, hh-.013, .01), (lh, hh-.013, .01), (lh, hh+.013, .01), (lh-.15, hh+.013, .01)], True), {'chrome': '#d5dade', 'flap': '#17181a', 'pull': P.paint, 'flush': P.paint}[hk], ink, 1.1)
    if d.get('sillh'): P.line([(s.Ra, d['sillh']), (s.WB-s.Ra, d['sillh'])], ink, 1.2, .8)
    if d.get('flap'): l, h = d['flap'][:2]; P.line(fil([(l-.07, h-.07, .03), (l+.07, h-.07, .03), (l+.07, h+.07, .03), (l-.07, h+.07, .03), (l-.07, h-.03, 0)]), ink, 1.1, .8)
    # nose and tail as seen from the side
    for rear, key in ((0, 'front'), (1, 'rear')):
        for q in bumper(s, rear)+list(d.get(key, [])):
            if q[0] in ('plate', 'pipe', 'badge'): continue
            mm, p, r = sidemap(s, q, rear); shape(P, mm, p, r)
        b = d.get('br' if rear else 'bf')
        if b and b[2] == 'body' and s.y >= 1995: e0 = s.on(b[3], b[1], rear); P.line([(e0, b[1]), ((s.WB+s.Ra+.02) if rear else -s.Ra-.02, b[1]-.01)], ink, 1.2)
        elif b and b[2] != 'none':   # the blade runs on along the flank
            h0, h1, kind, w = b[:4]; e0 = s.on(w, (h0+h1)/2, rear); to = b[5] if len(b) > 5 else (s.WB+s.Ra+.03 if rear else -s.Ra-.03)
            if (to > e0) if not rear else (to < e0): P.fill([(e0, h0), (to, h0+.01), (to, h1-.005), (e0, h1)], dict(chrome='#cdd2d6', rubber='#2b2d30', black='#2b2d30', body=P.paint)[kind], ink, 1.)
    P.end()
    for q in d.get('side', []): m_, pts, r = q; p = fil(pts) if r < 0 else poly(pts, r)[0]; P.clip(sil) if m_ != 'pipe' else P.o.append('<g>'); shape(P, m_, p, r); P.end()
    # arches and wheels
    A = d.get('arch', {}); fl = A.get('w', .0); kind = A.get('kind', 'round')
    for x, R0, rear in ((0, s.R, 0), (s.WB, s.Rr, 1)):
        Ra = R0+d.get('gap', .032); lo = math.asin(np.clip((s.gs-R0)/Ra, -1, 1)); an = np.linspace(lo, math.pi-lo, 40); arc = np.array([(x+Ra*math.cos(a), R0+Ra*math.sin(a)) for a in an]); cut = A.get('cut')
        if cut and rear: arc[:, 1] = np.minimum(arc[:, 1], cut)
        if kind == 'flat': arc[:, 1] = np.minimum(arc[:, 1], R0+Ra*.93)
        if fl:
            o = np.array([(x+(Ra+fl*(1.5 if kind == 'box' else 1))*math.cos(a), R0+(Ra+fl)*math.sin(a)) for a in an]); 
            if kind == 'box': c = np.cos(an); sn = np.sin(an); q = (np.abs(c)**3.2+np.abs(sn)**3.2)**(-1/3.2); o = np.array([(x+(Ra+fl)*c_*k, R0+(Ra+fl)*s_*k) for c_, s_, k in zip(c, sn, np.minimum(q, 1.10))])
            P.fill(np.vstack([o, arc[::-1]]), {'black': '#26282b'}.get(A.get('mat'), P.paint), ink, 1.2)
        P.clip(np.vstack([arc, [(arc[-1][0], s.gs), (arc[0][0], s.gs)]])); P.fill([(x-1, 0), (x+1, 0), (x+1, 1.2), (x-1, 1.2)], '#0b0c0d'); wheel(P, (x, R0), R0, s.rd, d.get('wh', 0)); P.end(); P.line(arc, ink, 1.6); t = np.linspace(math.pi+.0, 2*math.pi, 30); P.clip([(x-1, -.01), (x+1, -.01), (x+1, s.gs+.004), (x-1, s.gs+.004)]); wheel(P, (x, R0), R0, s.rd, d.get('wh', 0)); P.end()
    for a in d.get('parts', []):
        if not a[0].startswith('-'): P.fill(fil(a[1], True), MAT.get(a[0]) or P.paint, ink, 1.1)
    if d.get('rack'): a, b = d['rack']; q = [(l, s.top(l)-.045) for l in np.linspace(a, b, 20)]; P.line([(x, y+.055) for x, y in q], '#15171a', 4.5); [P.line([(x, s.top(x)-.045), (x, s.top(x)+.01)], '#15171a', 4) for x in (a, (a+b)/2, b)]
    if d.get('mir', 1):
        l, h, sz, st = d['mirror']; q = fil([(l-sz*.55, h-.055, .03), (l+sz*.45, h-.05, .02), (l+sz*.5, h+.055, .03), (l-sz*.45, h+.05, .05)], True) if st != 'round' else np.array([(l+.05*math.cos(t), h+.055*math.sin(t)) for t in np.linspace(0, 6.28, 24)]); P.fill([(l-.01, h-.13), (l+.05, h-.13), (l+.03, h-.03), (l, h-.03)], '#17181a' if st != 'round' else '#cdd2d6'); P.fill(q, {'round': '#d5dade', 'black': '#202225'}.get(st, P.paint), ink, 1.2)
def sym(P, f):
    f(1); P.flip = -1; f(-1); P.flip = 1
def tyres(P, s, rear):
    w = s.d.get('twr', s.tw) if rear else s.tw; R = s.Rr if rear else s.R; f = s.face
    def one(_):
        q = fil([(f-w, 0, .02), (f, 0, .02), (f, 2*R, .03), (f-w, 2*R, .03)], True); P.fill(q, '#1c1d1f', '#000'); [P.line([(f-w*k, .0), (f-w*k, .3)], '#000', 1.5) for k in (.3, .5, .7)]
    sym(P, one)
def parts(P, s, view, far=None):
    ink = P.ink
    for a in s.d.get('parts', []):
        if len(a) < 4: continue
        p = fil(a[1], True)
        if far is not None and (p[:, 0].mean() > s.WB*.55) != (far == (view == 'front')): continue
        if view in ('plan', 'low') and (p[:, 1].max() < .22 and a[2] == 0) != (view == 'low'): continue
        w0, w1 = a[2], a[3]; h0, h1, l0, l1 = p[:, 1].min(), p[:, 1].max(), p[:, 0].min(), p[:, 0].max(); c = MAT.get(a[0].strip('-')) or P.paint
        q = (lambda x0, x1: [(x0, h0), (x1, h0), (x1, h1), (x0, h1)]) if view not in ('plan', 'low') else (lambda x0, x1: [(l0, x0), (l1, x0), (l1, x1), (l0, x1)])
        if view == 'low': k = s.pf[0]*.5 if l0 < 0 else 0; P.fill(fil([(l0, -w1, k), (l1, -w1), (l1, w1), (l0, w1, k)] if k else q(-w1, w1), True), c, ink, 1.1); continue
        if w0 <= 0: P.fill(q(-w1, w1), c, ink, 1.1)
        elif view == 'plan': P.fill(q(w0, w1), c, ink, 1.1); P.fill(q(-w1, -w0), c, ink, 1.1)
        else: sym(P, lambda _: P.fill(q(w0, w1), c, ink, 1.1))
def end(P, s, rear):
    """front or rear view"""
    d = s.d; dk, lt, ink = shades(P); G = d['G']; e = ERA(s.y); P.line([(-s.hw-.12, 0), (s.hw+.12, 0)], '#7b8187', 1.5); tyres(P, s, rear); parts(P, s, 'rear' if rear else 'front', True); sec = s.section(); bh = s.val[1] if rear else s.chin[1]; wb0 = d['sec']['wb']; sec[:, 1] = np.where(sec[:, 1] < bh, sec[:, 1], sec[:, 1])
    full = np.vstack([[(0, sec[0][1])], sec, sec[::-1]*[-1, 1]]); P.fill([(-s.face+.1, .14), (s.face-.1, .14), (s.face-.1, .4), (-s.face+.1, .4)], '#0e0f11')
    if d.get('open'):   # screen and frame of an open car stand behind (or before) the body
        lo, hi = G[0][1], G[1][1]; z, _ = poly([(0, lo-.05), (wb0-.05, lo-.07, .05), (d['sec']['wr'], hi-.02, .07), (0, hi)]); P.fill(z, '#1b2127' if d.get('screen', 1) else 'none', '#0c0d0e', 5)
    low = d.get('low', {}).get('r' if rear else 'f', bh); full[:, 1] = np.maximum(full[:, 1], low); P.fill(full, P.paint, ink, 1.8); P.clip(full); hl = d['sec']['line']; P.fill([(-1.2, 0), (1.2, 0), (1.2, hl-.02), (-1.2, hl-.02)], dk, None, 0, .5); P.end()
    a, b = (G[-1], G[-2]) if rear else (G[0], G[1]); hb = d['sec']['hb']; wb, wr = d['sec']['wb'], d['sec']['wr']; hr = d['sec']['hr']
    wat = lambda h: float(np.interp(h, [hb-.2, hb, hr, s.H], [wb+.0, wb, wr, wr*.75])); p0 = d.get('apw', .085); 
    if d.get('open'): pass
    elif not rear or d.get('bg', 1):
        lo, hi = a[1], b[1]; low_ = lo-.035 if not rear else lo-.01; q = [(0, lo), (wat(lo)-p0*1.0, low_, .05), (wat(hi)-p0*.95, hi-.045, .06), (0, hi-.012)]
        if hi-lo > .05: z, _ = poly(q); P.fill(z, '#1b2127', '#0c0d0e', 2.4 if e else 3); P.clip(z); P.fill([(-1, hi+.1), (.35, hi+.1), (-.25, lo-.1), (-1, lo-.1)], '#55626d', None, 0, .55); P.end()
    # bonnet or boot: edges running up to the pane
    if d.get('crest'):
        c = fil(d['crest']); w = d.get('crw', .78*s.hw); v = c[(c[:, 0] > .8) if rear else (c[:, 0] < 1.0)]; hh = v[:, 1].max() if len(v) else 0
        if hh > a[1]-.10: q = fil([(w-.24, hh-.10, .12), (w-.02, hh+.0, .10), (d['sec']['wb']+.05, d['sec']['hb']-.02, .05), (s.hw, d['sec']['line']+.03, .05)]); sym(P, lambda _: P.line(q, ink, 1.6))
    B = d.get('boot') if rear else d.get('bon')
    lid = lidline(s) if rear else None
    if rear and lid and lid[0] == 'rear': q = fil(lid[1]); q = q[q[:, 1] <= a[1]-.005]; q = np.maximum(q, [0, 0]); sym(P, lambda _: P.line(q, ink, 1.3, .85))
    elif B: w0, h0, w1 = B[:3]; sym(P, lambda _: P.line(fil([(0, h0), (w0, h0, .05), (w1, a[1]-.02)]), ink, 1.3, .85))
    P.clip(full) if not d.get('noclip') else P.o.append('<g>')
    for m, pts, r in bumper(s, rear)+list(d.get('rear' if rear else 'front', [])):
        if r < 0: p = fil(pts); shape(P, m, p, r); P.flip = -1; shape(P, m, p, r) if not (p[:, 0].min() < -1e-6) else 0; P.flip = 1
        else:
            p, mid = poly(pts, r); shape(P, m, p, r)
            if not mid and p[:, 0].mean() > .03: P.flip = -1; shape(P, m, p, r); P.flip = 1
    P.end()
    if d.get('mir', 1):
        l, h, sz, st = d['mirror']; w = d.get('mw', s.d['sec']['wb']+.07); q = [(w-.02, h-.055, .03), (w+.15, h-.045, .04), (w+.15, h+.045, .04), (w-.02, h+.055, .03)] if st != 'round' else (w+.05, h, .06); z, _ = poly(q)
        sym(P, lambda _: (P.fill([(w-.12, h-.12), (w+.02, h-.05), (w+.02, h-.01), (w-.13, h-.09)], '#17181a' if st != 'round' else '#cdd2d6'), P.fill(z, {'round': '#d5dade', 'black': '#202225'}.get(st, P.paint) if not rear or 1 else '#889', ink, 1.2)))
    if d.get('rack'): sym(P, lambda _: P.fill([(d['sec']['wr']-.05, hr+.02), (d['sec']['wr']-.02, hr+.02), (d['sec']['wr']-.02, hr+.075), (d['sec']['wr']-.05, hr+.075)], '#15171a'))
    parts(P, s, 'rear' if rear else 'front', False)
def plan(P, s):
    d = s.d; dk, lt, ink = shades(P); ls = np.r_[np.linspace(s.x0, s.x0+.12, 25), np.linspace(s.x0+.13, s.x1-.13, 90), np.linspace(s.x1-.12, s.x1, 25)]; up = np.array([(l, s.widthat(l)) for l in ls]); full = np.vstack([up, up[::-1]*[1, -1]])
    parts(P, s, 'low'); P.fill(full, P.paint, ink, 1.8); G = d['G']; wb, wr = d['sec']['wb'], d['sec']['wr']; cb = d.get('sb', .12); u = np.linspace(-1, 1, 21); tp = d.get('taper', .10); L0, L1, L2, L3 = G[0][0], G[1][0], G[-2][0], G[-1][0]; w0 = wb-.06
    P.clip(full)
    if d.get('crest'): w = d.get('crw', .78*s.hw); [P.line([(-s.fo+.3, w*k*.93), (.0, w*k), (L0+.2, w*k*1.0)], ink, 1, .5) for k in (1, -1)]
    if not d.get('open'):
        lw = max(L2, L1+.05); roof = [(L1+cb*.7*q*q, q*wr) for q in u]+[(L2-(.04)*q*q, q*wr*(1-tp*.6)) for q in u[::-1]]; belt = [(L0+cb*1.7*q*q, q*w0) for q in u]+[(L3-.06*q*q, q*w0*(1-tp)) for q in u[::-1]]
        P.fill(belt, '#22292f', '#0c0d0e', 1.6); P.fill(roof, P.paint, ink, 1.3)
        for k in (1, -1): P.fill([(L0+cb*1.7-.02, k*(w0+.01)), (L1+cb*.7, k*wr), (L1+cb*.7+.09, k*wr), (L0+cb*1.7+.09, k*(w0+.01))], P.paint, ink, 1); wq = w0*(1-tp); P.fill([(L3-.20, k*(wq+.02)), (L2-.12, k*wr*(1-tp*.6)), (L2+.02, k*wr*(1-tp*.6)-.02*k), (L3+.0, k*(wq-.07))], P.paint, ink, 1)
    else:
        o0, o1 = d['open']; P.fill(fil([(o0, -w0+.05, .1), (o1, -w0+.09, .1), (o1, w0-.09, .1), (o0, w0-.05, .1)], True), '#1a1b1e', ink, 1.6); P.line([(L0+cb*1.7*q*q, q*w0) for q in u], '#0c0d0e', 5); P.line([(L1+cb*1.4*q*q, q*(wr+.02)) for q in u], '#0c0d0e', 3)
        for k in (1, -1): P.fill(fil([(o0+.42, k*.17, .05), (o1-.06, k*.17, .08), (o1-.06, k*.60*w0/.6, .08), (o0+.42, k*.60*w0/.6, .05)], True), '#4a3a30', '#000', 1)
    B = d.get('bon'); T = d.get('boot')
    if B: l0 = s.endx(B[1]); q = fil([(L0+.06, B[2]), (l0+.22, B[0]+.02, .15), (l0+s.bow(B[0]*.6), B[0]*.6, .15), (l0, 0)]); P.line(q, ink, 1.3); P.line(q*[1, -1], ink, 1.3)
    if T: l0 = s.endx(T[1], True); q = np.array([(L3+.03, T[2]), (l0-s.bow(T[0], True)-.02, T[0])]); P.line(q, ink, 1.3); P.line(q*[1, -1], ink, 1.3)
    for rear, key in ((0, 'front'), (1, 'rear')):
        for m, pts, r in d.get(key, []):
            if m not in ('lamp', 'red', 'unit', 'amber', 'drl', 'chrome', 'glow', 'dred'): continue
            line = r < 0; p, mid = (dense([q[:2] for q in pts], .02), False) if line else poly(pts, r); z = np.stack([[s.on(w, h, rear) for w, h in p], p[:, 0]], 1); shape(P, m, z, r); shape(P, m, z*[1, -1], r) if not mid else 0
    for m, pts, r in d.get('top', []):
        if r < 0: p = fil(pts); shape(P, m, p, r); shape(P, m, p*[1, -1], r)
        else:
            q = [(b, a)+tuple(c) for a, b, *c in pts] if hasattr(pts[0], '__len__') else (pts[1], pts[0])+tuple(pts[2:]); p, mid = poly(q, r); p = p[:, ::-1]; shape(P, m, p, r); shape(P, m, p*[1, -1], r) if not mid else 0
    P.end()
    parts(P, s, 'plan')
    if d.get('mir', 1): l, h, sz, st = d['mirror']; w = d.get('mw', wb+.10); [P.fill(fil([(l-.05, k*(w-.02), .02), (l-.03, k*(w+.15), .04), (l+.06, k*(w+.15), .03), (l+.05, k*(w-.02), .02)], True), {'round': '#d5dade', 'black': '#202225'}.get(st, P.paint), ink, 1.1) for k in (1, -1)]
# ---------------------------------------------------------------- measures
def dims(P, s):
    d = s.d; c = '#4a6b8a'; G = d['G']
    def h(l0, l1, y, t): P.line([(l0, y), (l1, y)], c, 1); [P.line([(l, y-.02), (l, y+.02)], c, 1) for l in (l0, l1)]; P.text(((l0+l1)/2, y), t, 14, c, dy=-4)
    h(s.x0, 0, -.13, f'{s.fo:.2f}'); h(0, s.WB, -.13, f'{s.WB:.2f}'); h(s.WB, s.x1, -.13, f'{s.ro:.2f}'); h(s.x0, s.x1, -.27, f'{s.L:.2f}')
    def tick(l, y, t, a='start', dx=.03): P.line([(l, y), (l, 0)], c, .8, .6, '3 3'); 
    top = s.H+.16
    for l, y, t in ((G[0][0], G[0][1], f'cowl {G[0][0]:.2f} / {G[0][1]:.2f}'), (G[1][0], G[1][1], f'header {G[1][0]:.2f} / {G[1][1]:.2f}')): P.line([(l, y+.02), (l-.0, top if l != G[0][0] else top-.10)], c, .8, .7, '3 3'); P.text((l-.02, top if l != G[0][0] else top-.10), t, 13, c, 'end', -2)
    b = G[-1]; P.line([(b[0], b[1]+.02), (b[0], top-.10)], c, .8, .7, '3 3'); P.text((b[0]+.02, top-.10), f'screen foot {b[0]:.2f} / {b[1]:.2f}', 13, c, 'start', -2); b = G[-2]; P.line([(b[0], b[1]+.02), (b[0], top)], c, .8, .7, '3 3'); P.text((b[0]+.02, top), f'roof end {b[0]:.2f} / {b[1]:.2f}', 13, c, 'start', -2)
    x = s.x0-.10; P.line([(x, 0), (x, s.H)], c, 1); P.text((x-.03, s.H/2), f'{s.H:.2f}', 14, c, 'end')
def endims(P, s, rear):
    c = '#4a6b8a'; w = s.hw; P.line([(-w, -.10), (w, -.10)], c, 1); [P.line([(q, -.12), (q, -.08)], c, 1) for q in (-w, w)]; P.text((0, -.10), f'{s.W:.2f}', 14, c, dy=15)
def measures(s):
    """what an eye judges a car by"""
    G = s.d['G']; a, b = G[0], G[1]; hb = s.beltat(1.2); return dict(front=s.fo/s.L, rear=s.ro/s.L, wheel=2*s.R/s.H, screen=math.degrees(math.atan2(b[0]-a[0], b[1]-a[1])), dash=a[0], belt=hb/s.H, glass=(s.H-hb)/s.H, base=s.WB/s.L, long=s.L/s.H, body=(hb-s.gs)/(2*s.R))
