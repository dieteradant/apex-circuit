"""From the drawn numbers of a car to the shape numbers of src/form.py: the curves are sampled, then corrected until the real form (form.Form) lies on the drawing.
fit(id) returns (shape block, report). The report gives the distance between form and drawing in millimetres for side, plan and cross-section."""
import os, sys; H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, H+'/../../src']
import numpy as np, math, presets; from form import Form, K; from draw import *; import fleet
G = game(); D = fleet.D; r3 = lambda v: round(float(v), 3)
MEMO = {}
def smoothkeys(x, g, s, n=8):
    """keys whose smoothed curve goes through g at x"""
    x = np.asarray(x, float); g = np.asarray(g, float); k = np.r_[True, np.diff(x) > 1e-3]; x, g = x[k], g[k]; keep = [0]
    for i in range(1, len(x)):   # keys closer than a third of the kernel only make ripples
        if x[i]-x[keep[-1]] >= .55*s or i == len(x)-1: keep.append(i)
    if len(keep) > 3 and x[keep[-1]]-x[keep[-2]] < .3*s: keep.pop(-2)
    X, Y = x[keep], g[keep]; m = len(X); q = np.linspace(x[0], x[-1], 160); t = np.interp(q, x, g); key = (X.round(5).tobytes(), s); A = MEMO[key] if key in MEMO else MEMO.setdefault(key, np.stack([K(list(zip(X, np.eye(m)[i])), s)(q) for i in range(m)], 1)); D1 = np.diff(np.eye(m), axis=0)/np.diff(X)[:, None]; D2 = np.diff(D1, axis=0)*(s/2)
    M = np.vstack([A, .9*np.eye(m), .55*D2]); r = np.r_[t, .9*Y, 0*D2[:, 0]]; y = np.linalg.lstsq(M, r, rcond=None)[0]; return [(r3(a), r3(b)) for a, b in zip(X, y)]
def steep(p):
    """nose or tail polyline from the lowest point upwards: index where it lies down flatter than 40 degrees for good"""
    q = np.vstack([p[0], p[1:][np.hypot(*np.diff(p, axis=0).T) > 1e-5]]); L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; u = np.arange(0, L[-1], .01); q = np.stack([np.interp(u, L, q[:, k]) for k in (0, 1)], 1); d = np.diff(q, axis=0); flat = np.abs(d[:, 1]) < .84*np.abs(d[:, 0])
    top = q[:, 1].max(); ok = np.flatnonzero(~flat & (q[:-1, 1] < top-.004)); i = int(ok.max())+1 if len(ok) else 1; return q, i
def upward(q):
    """end surface as a function of the height"""
    h = np.maximum.accumulate(q[:, 1]); k = np.r_[True, np.diff(h) > 1e-4]; return h[k], q[k, 0]
def topline(F, ls, w=0., hs=np.arange(.10, 1.95, .006)):
    l, h = np.meshgrid(ls, hs, indexing='ij'); f = F(l, np.full(l.shape, float(w)), h); out = np.full(len(ls), np.nan)
    for i in range(len(ls)):
        k = np.flatnonzero(f[i] < 0)
        if len(k) and k[-1] < len(hs)-1: a = k[-1]; out[i] = hs[a]+.006*f[i, a]/(f[i, a]-f[i, a+1])
    return out
def sideline(F, ls, h, ws=np.arange(.0, 1.10, .006)):
    l, w = np.meshgrid(ls, ws, indexing='ij'); f = F(l, w, np.full(l.shape, float(h))); out = np.zeros(len(ls))
    for i in range(len(ls)):
        k = np.flatnonzero(f[i] < 0)
        if len(k) and k[-1] < len(ws)-1: a = k[-1]; out[i] = ws[a]+.006*f[i, a]/(f[i, a]-f[i, a+1])
    return out
def fit(id):
    g = G[id]; d = D[id]; s = Car(g, d); sec = d['sec']; P = s.prof; GG = d['G']; op = bool(d.get('open')); proto = 'pts' in sec; hw = s.hw-.004; cr = d.get('crest'); y = g['year']; old = y < 1990
    A = d.get('arch', {}); fl = A.get('w', .02); o = dict(wheelbase=g['WB'], r=g['R'], arch=round(d.get('gap', .032)-.004, 3), floor=r3(max(s.gs-.012, .06)), floork=.03, cabin=not op, middle=r3((GG[1][0]+GG[-2][0])/2+.25) if not op else r3(1.6))
    o['liph'], o['lipw'], o['lipk'] = (.007, r3(max(fl, .018)), .007) if A.get('kind') != 'flat' else (.004, .012, .004)
    if A.get('kind') == 'flat': o['archshape'] = dict(flat=.07)
    # nose, bonnet
    cowl = (GG[0][0], GG[0][1]); q, i = steep(s.nose); nh, nl = upward(q[:i+1]); x_, h_ = q[i]; front = q[i:]; T = s.tailp[::-1]; t, j = steep(T); th, tl = upward(t[:j+1]); xt, ht = t[j]; rear = t[j:][::-1]
    hs = np.unique(np.r_[np.arange(max(nh[0], .05), nh[-1], .055), nh[-1]]); nose = [(hs[0]-.06, np.interp(hs[0], nh, nl)+.05)]+[(h, np.interp(h, nh, nl)) for h in hs]+[(hs[-1]+.07, x_+.09), (hs[-1]+.16, x_+.24)]
    hs = np.unique(np.r_[np.arange(max(th[0], .05), th[-1], .06), th[-1]]); tail = [(hs[0]-.06, np.interp(hs[0], th, tl)-.05)]+[(h, np.interp(h, th, tl)) for h in hs]+[(hs[-1]+.07, xt-.07), (hs[-1]+.16, xt-.20)]
    fx, fh = front[:, 0], np.maximum.accumulate(front[:, 1]) if not cr else front[:, 1]; sl = np.clip((np.interp(x_+.06, fx, fh)-h_)/.06, 0, 1.); rfoot = (GG[-1][0], GG[-1][1]) if not op else (GG[-1][0], GG[-1][1])
    dk = lambda l: np.where(l < x_, h_+sl*(l-x_), np.where(l <= cowl[0]-.02, np.interp(l, fx, fh), 0)); la = np.r_[x_-.30, x_-.12, np.arange(x_, x_+.35, .10), np.arange(x_+.45, cowl[0]-.10, .20), cowl[0]-.04]; la = la[la < cowl[0]-.02]; deck = [(l, float(dk(np.array(l)))) for l in la]
    rh = rear[:, 1]; rx = rear[:, 0]; k = rx > rfoot[0]+.02
    if op: ls = np.arange(max(cowl[0]+.2, 0), xt-.12, .22); deck += [(l, s.top(l)) for l in ls]
    else:
        n0 = cowl[1]-.0 if GG[0][1] > .5 else .9; mid = [(cowl[0]+.25, cowl[1]+.012), (GG[1][0]+.3, min(cowl[1]+.012, sec['hb']+.03)), (GG[-2][0], min(rfoot[1]-.01, sec['hb']+.05))]; ls = np.arange(rfoot[0]+.02, xt-.10, .16); deck += [q for q in mid if q[0] > deck[-1][0]+.1 and q[0] < rfoot[0]-.1]+[(l, s.top(l)) for l in ls]
    slr = np.clip((s.top(xt-.06)-ht)/.06, -.6, 1.) if len(rx) > 3 else .2; deck = [q for q in deck if q[0] < xt-.05]+[(xt, ht), (xt+.12, ht-slr*.12), (xt+.32, ht-slr*.30)]; deck = sorted({r3(a): b for a, b in deck}.items())
    # flanks
    L = sec['line']; bl = lambda l: s.beltat(l); mb = s.beltat(1.3); xs = [-1.0, -.4, 0, .6, 1.3, 2.0, s.WB, s.WB+.5, s.WB+1.0]; o['line'] = [(x, r3(L+np.clip((bl(x)-mb)*.5, -.06, .06))) for x in xs]
    if proto: pt = sec['pts']; hf = max(q[1] for q in pt if q[0] > s.hw-.25); dd = max(hf-.03-L, .1); drop = .035; sill = s.hw-pt[0][0]
    else: dd = max(sec['hb']-L, .06); drop = max(s.hw-sec['wb'], .01); sill = sec['sill']
    dw = min(drop, .045); ka = lambda q: [(-1.0, r3(q(drop*.6+dw*.4))), (-.38, r3(q(dw))), (.38, r3(q(dw))), (.95, r3(q(drop))), (r3(s.WB-.95), r3(q(drop))), (r3(s.WB-.38), r3(q(dw))), (r3(s.WB+.38), r3(q(dw))), (r3(s.WB+1.0), r3(q(drop*.6+dw*.4)))]
    o['above'], o['crown'] = ka(lambda z: .3*z/dd), ka(lambda z: min(.7*z/dd**2, 3.)); dn = max(L-s.gs, .15); o['below'], o['hollow'] = r3(.19*sill/dn), r3(.81*sill/dn**2); o['edge'] = r3(np.clip(sec.get('rl', .05)*1.1, .03, .14))
    wa = d.get('waist', 0); amp = max((.014+wa*.25 if y >= 1990 else .005)+(.4*fl if A.get('kind') == 'box' else 0), .006); wa = max(wa-amp, 0); hi = L+dd*.7; o['haunch'] = [dict(at=0, amp=r3(amp), reach=.62, fore=1.5, h=(r3(hi), r3(hi+.30))), dict(at=g['WB'], amp=r3(amp), reach=1.5, fore=.72, h=(r3(hi+.02), r3(hi+.34)))]
    # shoulder
    crw = d.get('crw', s.hw-.10); wm = min(sec['wb']-.005, s.hw-.06) if not proto else sec['wb']+.04
    if cr:
        c = fil(cr); ci = lambda l: float(np.interp(l, c[:, 0], c[:, 1])); xc = [l for l in np.r_[c[0][0], np.arange(c[0][0]+.15, c[-1][0], .2), c[-1][0]]]; a0 = min(ci(xc[0]), float(np.interp(xc[0], [q[0] for q in deck], [q[1] for q in deck])) if not proto else 9); crest = [(xc[0]-.25, a0-.16)]+[(l, ci(l)) for l in xc]+[(xc[-1]+.25, ci(xc[-1])-.05)]; ce = max(crw, s.hw-.17); cw = [(-1, ce-.08), (-.3, ce), (.3, ce), (1.4, max(min(crw-.04, s.hw-.12), wm)), (s.WB-.3, ce), (s.WB+.3, ce), (s.WB+1, ce-.07)]; o['inner'] = .30 if proto else .14; o['outer'] = .30; o['crestk'] = .06; o['valley'] = .12 if not proto else .10
    else:
        dk2 = lambda l: float(np.interp(l, [q[0] for q in deck], [q[1] for q in deck])); xc = [x_-.2, x_, x_+.25, 0, .4, 1.2, 2.0, s.WB, s.WB+.4, xt]; crest = [(l, min(bl(l) if -.35 < l < s.WB+.3 else 9, dk2(l)-(.030 if y < 2000 else .042))) for l in sorted({r3(v) for v in xc})]; cw = [(-1, s.hw-.16), (0, s.hw-.10), (1.3, wm), (s.WB, s.hw-.11), (s.WB+1, s.hw-.16)]; o['inner'] = .05; o['outer'] = .42; o['crestk'] = .05 if y >= 1990 else .035; o['valley'] = .10
    o['crest'] = [(r3(a), r3(b)) for a, b in crest]; o['crestw'] = [(r3(a), r3(b)) for a, b in cw]; d0 = float(np.interp(-.1, [q[0] for q in deck], [q[1] for q in deck])); c0 = float(np.interp(-.1, [q[0] for q in crest], [q[1] for q in crest])); o['deckc'] = r3(np.clip((d0-c0+.012)/crw**2, .02, .14)) if not cr else .03
    fr = np.clip(s.d['F'][-1][2]*.4, .025, .08); rr = np.clip(s.d['T'][0][2]*.5, .02, .07); o['topk'] = [(r3(x_-.1), r3(fr)), (-.2, r3(max(fr*.9, .03))), (.6, .03 if y >= 1980 else .045), (s.WB-.2, .03), (s.WB+.4, r3(rr)), (r3(s.x1), r3(rr))]
    o['noses'], o['tail_s'] = (.05, .045) if old else (.07, .055)
    # glasshouse
    if not op:
        B = sec['hb']; o['belt'] = r3(B); H1 = GG[1]; p = P[(P[:, 0] >= cowl[0]-.005) & (P[:, 0] <= H1[0]+.3)]; hh, ll = upward(p); a, b = cowl[1]+.03, H1[1]-.03; sc = [(h, np.interp(h, hh, ll)) for h in np.linspace(a, b, 5)]; m0 = (sc[1][1]-sc[0][1])/(sc[1][0]-sc[0][0]); m1 = (sc[-1][1]-sc[-2][1])/(sc[-1][0]-sc[-2][0]); m1 = np.clip(m1, .3, 2.6); m1_ = m1
        scr = [(sc[0][0]-.15, sc[0][1]-.15*m0)]+sc+[(sc[-1][0]+.10, sc[-1][1]+.10*m1), (sc[-1][0]+.22, sc[-1][1]+.22*m1)]; o['screens'] = .10
        rl = np.unique(np.r_[np.linspace(H1[0]+.10, GG[-2][0]-.10, 5)]); rf = [(l, s.top(l)) for l in rl]; s0 = np.clip((rf[1][1]-rf[0][1])/(rf[1][0]-rf[0][0]), -.1, .3); s1 = np.clip((rf[-1][1]-rf[-2][1])/(rf[-1][0]-rf[-2][0]), -.3, .1); roof = [(rf[0][0]-.35, rf[0][1]-.35*s0-.02), (rf[0][0]-.15, rf[0][1]-.15*s0-.004)]+rf+[(rf[-1][0]+.20, rf[-1][1]+.20*s1-.006), (rf[-1][0]+.55, rf[-1][1]+.55*s1-.03)]; o['roofs'] = .22
        E, F_ = GG[-2], GG[-1]; p = P[(P[:, 0] >= E[0]-.05) & (P[:, 0] <= F_[0]+.005)][::-1]; hh, ll = upward(p); a, b = F_[1]+.03, E[1]-.03
        if b-a > .06: bk = [(h, np.interp(h, hh, ll)) for h in np.linspace(a, b, 5)]
        else: bk = [(h, F_[0]+(E[0]-F_[0])*(h-F_[1])/max(E[1]-F_[1], .02)) for h in np.linspace(F_[1], E[1], 3)]
        m0 = (bk[1][1]-bk[0][1])/(bk[1][0]-bk[0][0]); m1 = (bk[-1][1]-bk[-2][1])/(bk[-1][0]-bk[-2][0]); bk = [(F_[1]-.22, F_[0]-.12), (F_[1]-.10, F_[0]-.01), (F_[1]-.01, F_[0]+.01)]+bk+[(bk[-1][0]+.10, bk[-1][1]+.10*m1), (bk[-1][0]+.22, bk[-1][1]+.22*m1)]; o['backs'] = .10
        o['wrap'] = .16 if old else .20; o['backbow'] = .10 if old else .15; at = math.atan; o['screenk'] = r3(np.clip(1.5*H1[2]*abs(at(1/max(m1_, .05))-at(s0)), .03, .20)); o['backk'] = r3(np.clip(1.5*E[2]*abs(at(1/min(m1, -.05))-at(s1)), .03, .24)); wb, wr, hr = sec['wb'], sec['wr'], sec['hr']; dh = max(hr-B, .1); c2 = .22 if y >= 1980 else .30; o['tumble'] = r3(max((wb-wr)/dh-c2*dh, .05)); o['sidec'] = c2
        o['roofc'] = r3(np.clip((s.H-hr-.02)/wr**2, .05, .22)); o['rail'] = [(0, .06), (1., r3(np.clip(sec.get('rr', .1)*.75, .04, .10))), (3., r3(np.clip(sec.get('rr', .1)*.9, .05, .12)))]
        c0, c1 = cowl[0], F_[0]; span = c1-c0; tp = d.get('taper', .10); o['side'] = [(r3(c0+span*u), r3(wb*v)) for u, v in ((-.15, .89), (.05, .962), (.25, .993), (.48, 1.), (.70, .985), (.88, 1-tp*.75), (1.05, 1-tp*1.5), (1.25, 1-tp*2.4))]
        o['join'] = [(-.5, .010), (.6, .006), (r3(E[0]-.1), .006), (r3(F_[0]-.05), .03 if (F_[0]-E[0]) < .75 else .06), (r3(F_[0]+.4), .04)] if not proto else [(-.5, .05), (3.5, .05)]
    else: o.update(belt=.9)
    l0, l1 = -.32, g['WB']+.24; tops = [s.top(l) for l in np.linspace(l0, l1, 20)]; o['axis'] = r3(min(.58, s.gs+.62*(min(tops)-s.gs)))
    # corners in plan
    pf, pr = s.pf, s.pr; W0 = hw-amp-o['liph']*.6+o['edge']/6; plan0 = lambda f, r: [(r3(s.x0-.1), r3(W0-f*1.15)), (r3(s.x0+.40), r3(W0-f*.35)), (r3(max(s.x0+.8, -.10)), r3(W0)), (.45, r3(W0-.30*wa)), (r3(s.WB*.5), r3(W0-wa*1.12)), (r3(s.WB-.5), r3(W0-.30*wa)), (s.WB, r3(W0)), (r3(s.x1-.45), r3(W0-r*.3)), (r3(s.x1+.1), r3(W0-r*1.15))]
    base = presets.merge(presets.HATCH, o); hp = r3(np.clip(L-.08, .30, .55)); lf = np.linspace(s.x0+.02, s.x0+.62, 26); lr = np.linspace(s.x1-.62, s.x1-.02, 26); wt = np.array([s.widthat(l) for l in np.r_[lf, lr]])
    y0 = float(np.interp(hp, nh, nl))-s.x0; y1 = s.x1-float(np.interp(hp, th, tl)); wt = np.array([s.widthat(l-y0) for l in lf]+[s.widthat(l+y1) for l in lr])
    st = dict(nose=[(r3(a), r3(b)) for a, b in nose], tail=[(r3(a), r3(b)) for a, b in tail], deck=[(r3(a), r3(b)) for a, b in deck])
    if not op: st.update(screen=[(r3(a), r3(b)) for a, b in scr], roof=[(r3(a), r3(b)) for a, b in roof], back=[(r3(a), r3(b)) for a, b in bk])
    sm = dict(nose=o['noses'], tail=o['tail_s'], deck=.30, screen=.10, roof=.22, back=.10); base.update({k: smoothkeys(*np.array(v).T, sm[k]) for k, v in st.items()}); base['crest'] = smoothkeys(*np.array(o['crest']).T, .30)
    hm = np.full(1, hp)
    def corner(end, best=None):
        ls, w_ = (lf, wt[:26]) if end == 'f' else (lr, wt[26:]); keep = None
        for bow in ((.03, .07, .12, .18, .26, .34, .44, .56) if end == 'f' else (.02, .05, .10, .15, .21, .28, .38)):
            for ck in (.05, .09, .14, .20, .30, .42):
                for f in (0, .06, .12):
                    q = dict(base, **({'nosebow': bow, 'cornerk': ck} if end == 'f' else {'tailbow': bow, 'tailcorner': ck}), plan=plan0(f if end == 'f' else base.get('_f', 0), f if end == 'r' else 0)); e = float(np.sqrt(np.mean(away(ls, sideline(Form(q), ls, hp, WS))**2)))
                    if keep is None or e < keep[0]: keep = (e, bow, ck, f)
        return keep
    WS = np.arange(.0, 1.10, .02); full = np.r_[s.x0+np.linspace(0, 1, 90)**2*.9, np.linspace(s.x0+.95, s.x1-.95, 30), s.x1-np.linspace(1, 0, 90)**2*.9]; edge_ = np.stack([np.where(full < 1, full+y0, full-y1), [s.widthat(l) for l in full]], 1)
    def away(l, w): return np.hypot(l[:, None]-edge_[None, :, 0], w[:, None]-edge_[None, :, 1]).min(1)
    def sideline2(F, ls, h):
        l, w = np.meshgrid(ls, WS, indexing='ij'); f = F.body(l, w, np.full(l.shape, float(h))); k = np.where(f < 0, np.arange(len(WS)), -1).max(1); k_ = np.clip(k, 0, len(WS)-2); a, b = f[np.arange(len(ls)), k_], f[np.arange(len(ls)), k_+1]; return np.where(k < 0, 0, WS[k_]+.02*a/np.where(np.abs(a-b) < 1e-9, 1, a-b))
    globals()['sideline'] = lambda F, ls, h, ws=None: sideline2(F, ls, h)
    e, b, c, f = corner('f'); base.update(nosebow=b, cornerk=c, _f=f); e2, b2, c2_, f2 = corner('r'); base.update(tailbow=b2, tailcorner=c2_); base['plan'] = plan0(f, f2); base.pop('_f'); o.update(nosebow=b, cornerk=c, tailbow=b2, tailcorner=c2_, plan=base['plan'])
    # correct the top line against the form itself
    xx = np.linspace(s.x0+.05, s.x1-.04, 150); want = np.array([s.top(l) for l in xx]); tg = {k: np.array(v, float) for k, v in st.items()}
    for _ in range(3):
        F = Form(base); e = want-topline(F, xx); e = np.where(np.isfinite(e), np.clip(e, -.05, .05), 0)
        def onto(k, lo, hi, axis): v = tg[k]; m = (v[:, axis] > lo) & (v[:, axis] < hi); return v, m
        v, m = onto('deck', x_+.04, (cowl[0]-.03 if not op else xt-.05), 0); v[m, 1] += .8*np.interp(v[m, 0], xx, e)
        v, m = onto('deck', rfoot[0]+.04, xt-.04, 0); v[m, 1] += .8*np.interp(v[m, 0], xx, e)
        if not op:
            v, m = onto('roof', GG[1][0]+.02, GG[-2][0]-.02, 0); v[m, 1] += .8*np.interp(v[m, 0], xx, e); v[~m & (v[:, 0] < GG[1][0]+.02), 1] += .5*e[np.argmin(np.abs(xx-GG[1][0]-.1))]
            for k in ('screen', 'back'): v = tg[k]; ll = v[:, 1]; sl_ = np.gradient(v[:, 0], v[:, 1]); m = (v[:, 1] > min(cowl[0], 9)+.03) & (v[:, 1] < rfoot[0]-.03) & (v[:, 0] > (cowl if k == 'screen' else rfoot)[1]+.005); v[m, 1] -= .7*np.interp(v[m, 1], xx, e)/np.where(np.abs(sl_[m]) < .25, 9, sl_[m])
        base.update({k: smoothkeys(*v.T, sm[k]) for k, v in tg.items()})
    F = Form(base); e = (want-topline(F, xx))*1000; ok = np.isfinite(e); L_ = np.r_[0, np.cumsum(np.hypot(*np.diff(s.prof, axis=0).T))]; u_ = np.arange(0, L_[-1], .004); tl_ = np.stack([np.interp(u_, L_, s.prof[:, k]) for k in (0, 1)], 1); ea = 1000*np.hypot(xx[ok][:, None]-tl_[None, :, 0], (want*1000-e)[ok][:, None]/1000-tl_[None, :, 1]).min(1); lp = np.r_[lf, np.linspace(-.2, s.WB+.2, 12), lr]; wn = np.r_[wt[:26], [s.widthat(l) for l in np.linspace(-.2, s.WB+.2, 12)], wt[26:]]; ep = away(lp, sideline2(F, lp, hp))*1000
    lm = np.linspace(1.0, s.WB-1.0, 9); S = s.section(); hq = np.arange(s.gs+.10, S[:, 1].max()-.05, .05); wide = np.max([Fw(F, lm, h) for h in hq], 1); H_ = np.maximum.accumulate(S[:, 1]); drawn = np.interp(hq, S[:, 1] if not proto else H_, S[:, 0]); es = np.abs(wide-drawn)*1000
    for _ in range(3):   # at least 5 cm of wing over the wheel openings, also where the drawing is lower
        for cx, R_ in ((0., s.R), (s.WB, s.Rr)):
            sh = .050-float(topline(F, np.array([cx]), s.hw-.12)[0]-2*R_-o['arch'])
            if sh > .002 and cx == 0 and proto and len(base['nose']) and base['nose'][-1][0] < .55: a, b = base['nose'][-1]; base['nose'] = list(base['nose'])+[(r3(a+.12), r3(b+.07)), (r3(a+.40), r3(b+.12))]
            if sh > .002: base['crest'] = [(a, r3(b+1.1*sh*math.exp(-((a-cx)/.36)**2))) for a, b in base['crest']]; F = Form(base)
    o.update({k: base[k] for k in list(st)+['crest']}); wing = topline(F, np.array([0., s.WB]), crw) if cr else None
    rep = dict(side_mean=ea.mean(), side_p95=np.percentile(ea, 95), side_max=ea.max(), side_at=xx[ok][ea.argmax()], plan_mean=ep.mean(), plan_max=ep.max(), sect_mean=es.mean(), sect_max=es.max(), sect_at=hq[es.argmax()], length=(s.L), wide=2*float(np.max(sideline2(F, np.array([0., s.WB]), L))), W=s.W, height=float(np.nanmax(topline(F, xx))), H=s.H, over_front=float(topline(F, np.array([0.]), s.hw-.12)[0]-2*s.R-o['arch']), over_rear=float(topline(F, np.array([s.WB]), s.hw-.12)[0]-2*s.Rr-o['arch'])); return {k: v for k, v in o.items()}, rep, s, base
def Fw(F, ls, h, ws=np.arange(0, 1.1, .01)):
    l, w = np.meshgrid(ls, ws, indexing='ij'); f = F(l, w, np.full(l.shape, float(h))); k = np.where(f < 0, np.arange(len(ws)), -1).max(1); return np.where(k < 0, 0, ws[np.clip(k, 0, len(ws)-1)]+.005)
if __name__ == '__main__':
    for i in sys.argv[1:] or D:
        try: o, r, *_ = fit(i); print(f"{i:30s} side {r['side_mean']:5.1f} p95 {r['side_p95']:5.1f} max {r['side_max']:5.0f} at {r['side_at']:5.2f} | plan {r['plan_mean']:5.1f} max {r['plan_max']:4.0f} | section {r['sect_mean']:5.1f} max {r['sect_max']:4.0f} at {r['sect_at']:.2f} | width {r['wide']:.3f}/{r['W']:.2f} height {r['height']:.3f}/{r['H']:.2f}", flush=True)
        except Exception as e: import traceback; print(i, 'FAILED', repr(e), traceback.format_exc().splitlines()[-3])
