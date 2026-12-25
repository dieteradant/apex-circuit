"""Parts that stand on the skin: handles, mirrors, wipers, badges, exhausts, spoilers, bumpers, strips, gutters, plates, aerials, lips."""
import os, traceback, numpy as np, math, lib, skin
from params import *
from trim import *
from panels import *
from paths import *
def build(kit):
    p = kit.c.p; L = kit.level
    for f in (handles, mirrors, wipers, badges, exhausts, spoiler, bumpers, strips, gutter, rack, plates, aerial, lips, sensors, scoops):
        try: f(kit, p)
        except Exception:   # LOOSE=1: one part that fails does not stop the others
            if not os.environ.get('LOOSE'): raise
            print('FAILED', f.__name__); traceback.print_exc()
def T(pr, n, a=40, ax='z'): return lib.turned(pr, n, ax, a)
def frame_at(kit, view, a, b, up=(0, 0, 1)): p, n = at(kit.U, view, a, b); return p, n, basis(n, up)
# ---------------------------------------------------------------- handles
def handles(kit, p):
    q = p['handles']; L = kit.level; hi = L > 1
    for i, (l, h) in enumerate(q['at']):
        k = q['kind']; o, n, M = frame_at(kit, 'side', l, h); W_ = q.get('len', .205)/2; m = q['mat']   # M: right (towards the front on the left side), up, out
        if M[1, 0] > 0: M = M*[-1, 1, 1]; flip = True
        put = lambda nm, mat, g: kit.put(nm, mat, g, True, 'body', M, o)
        if k == 'pull':    # body-coloured bar over a dark cup
            if hi:
                a = oval(W_*.62, .021, 28, 2.6); rings = np.array([np.c_[a*s, np.full(28, z)] for s, z in ((1., .0006), (.93, .0004), (.70, -.0105), (.30, -.0135), (.01, -.0140))]); c_ = lib.move(lib.grid(rings, False, True, 60), None, (.004, 0, .0018)); put('handle_cup', 'gloss', facing(c_, (0, 0, 1)))
            u = np.linspace(-1, 1, 15 if hi else 5); lift = .0215-.0165*np.abs(u)**6; hh = .0125*(1-.18*np.abs(u)**4); path = np.c_[u*W_, 0*u, lift]; sec = oval(1, 1, 10 if hi else 6, 2.8, .3); G = np.array([[(x, y*hw, z+w*.0065) for y, w in sec] for (x, _, z), hw in zip(path, hh)]); put('handle', m, solid(G, True, 60))
            if hi: [put('handle_foot', m, lib.move(lib.box((.030, .022, .022), .004, 1), None, (s*(W_-.017), 0, .008))) for s in (1, -1)]; put('handle_lock', 'metal', lib.move(T([(.001, 0), (.0008, .0045), (-.002, .0050)], 12), None, (W_-.018, 0, .0205)))
        elif k == 'flap':  # flat lift handle in a frame, seventies and eighties
            put('handle_frame', 'trim', lib.move(lib.box((2*W_*.85, .046, .012), .003, 1), None, (0, 0, .002))); put('handle', m, lib.move(lib.box((2*W_*.72, .024, .012), .003, 1), None, (0, .005, .006)))
        elif k == 'chrome': # bar with push button
            u = np.linspace(-1, 1, 13 if hi else 5); path = np.c_[u*W_*.9, 0*u, .008+.024*(1-np.abs(u)**5)]; put('handle', 'chrome', lib.tube(path, .0072, 8 if hi else 5, ry=.75)); put('handle_foot', 'chrome', lib.move(T([(.012, 0), (.010, .011), (0, .014)], 14 if hi else 8), None, (W_*.9, 0, 0))); put('handle_foot', 'chrome', lib.move(T([(.010, 0), (.008, .010), (0, .012)], 14 if hi else 8), None, (-W_*.9, 0, 0)))
            if hi: put('handle_button', 'chrome', lib.move(T([(.018, 0), (.0175, .0075), (.012, .0085), (.010, .0085)], 14), None, (W_*.9, 0, 0)))
        elif k == 'flush': put('handle', m, lib.prism(oval(W_*.8, .012, 24 if hi else 10, 5), .004, .001) if False else lib.move(lib.box((W_*1.7, .026, .004), .0012, 1), None, (0, 0, .0010)))
# ---------------------------------------------------------------- mirrors
def mirrors(kit, p):
    q = p['mirror']; L = kit.level; U = kit.U
    if not q: return
    l, w, h = q['at']; k = q['kind']; o = np.array([w, Y(l), h]); n = [8, 16, 32][L]; hi = L > 1; W_, H_ = q['size']; m = q.get('mat', 'paint')
    if k == 'round':   # chrome bowl on a stalk
        T_ = lambda pr: lib.turned(pr, [8, 14, 24][L], 'y', 60); R = W_; kit.add('mirror_shell', q.get('mat', 'chrome'), *fix(lib.move(T_([(-.045, .001), (-.040, R*.45), (-.026, R*.78), (-.006, R*.98), (.004, R), (.006, R*.96)]), None, o), o)); g = T_([(.0045, .001), (.004, R*.96)]); kit.add('mirror_glass', 'chrome', *facing(lib.move(g, None, o), (0, 1, 0))); f, nn = at(U, q.get('view', 'side'), *q.get('foot_at', (l+.04, h-.09))); kit.add('mirror_arm', 'chrome', *lib.tube(np.array([f-nn*.004, f+nn*.035, o+[-R*.5, -.02, -R*.6], o+[0, -.03, 0]]), .0055, 8 if hi else 4)); kit.add('mirror_foot', 'chrome', *lib.move(T([(.008, 0), (.007, .012), (0, .020)], 14 if hi else 6), basis(nn), f)); return
    e = 5. if k == 'square' else q.get('round', 3.0); a = np.linspace(0, 2*np.pi, n+1); ca, sa = np.cos(a), np.sin(a); kk = (np.abs(ca)**e+np.abs(sa)**e)**(-1/e); X_, Z_ = kk*ca, kk*sa; Z_ = np.where(Z_ < 0, Z_*(.94+.10*X_), Z_*(1-.10*X_)); dp = q.get('deep', .105)
    prof = [(-1., .10, .12), (-.95, .34, .34), (-.82, .60, .58), (-.60, .80, .79), (-.33, .935, .93), (-.03, .992, .990), (.18, 1.0, 1.0), (.25, .992, .990), (.275, .968, .962)]; prof = [(-1.004, .001, .001)]+(prof if hi else prof[1::2]+prof[-1:])
    if k == 'square': prof = [(y, min(1, x**.55) if x > .01 else x, min(1, z**.55) if z > .01 else z) for y, x, z in prof]
    G = np.array([np.stack([o[0]+W_*kx*X_-.022*(1-kx), o[1]+y*dp+.020*X_*kx, o[2]+H_*kz*Z_-.004*(1-kz)], 1) for y, kx, kz in prof]); put = lambda lo, hi_, mat, nm: kit.add(nm, mat, *fix(lib.grid(G[:, lo:hi_+1], angle=50), o)); base = q.get('base')
    if base and L: r0, r1 = n//2+max(n//16, 1), n-max(n//16, 1); put(0, r0, m, 'mirror_shell'); put(r0, r1, base, 'mirror_base'); put(r1, n, m, 'mirror_shell')
    else: put(0, n, m, 'mirror_shell')
    if hi and q.get('signal'): i = slice(3, 7); kit.add('mirror_signal', 'amber', *fix(lib.grid(((G-o)*[1.006, 1.012, .10]+o+[0, 0, -H_*.16])[i][:, np.r_[n-4:n, 0:5]], angle=60), o))
    rim = G[-1]; ctr = rim.mean(0); rows = np.array([rim, ctr+(rim-ctr)*.93+[0, -.002, 0], ctr+(rim-ctr)*.915+[0, -.012, 0]]); inward = lambda g: facing(g, (0, 1, 0)); kit.add('mirror_rim', 'gloss', *inward(lib.grid(rows, angle=30))); r = rows[-1][:-1]; kit.add('mirror_glass', 'chrome', *inward(lib.harden(np.vstack([r.mean(0), r]), np.array([[0, i+1, (i+1) % n+1] for i in range(n)]), 80)))
    f, nn = at(U, 'side', *q.get('foot_at', (l+.05, h-.085))); j = [3, 5, 9][L]; t = np.linspace(0, 1, j)[:, None]; pa, pb = f-nn*.012, o+[-W_*.62, -.030, -H_*.55]; path = pa+(pb-pa)*t+[0, 0, .010]*np.sin(np.pi*t); ch = np.interp(t[:, 0], [0, .35, 1], [.052, .036, .040]); th = np.interp(t[:, 0], [0, .35, 1], [.016, .011, .015]); s = oval(1, 1, 12 if hi else 6, 2.6); G = np.array([[x+[0, a_*c, b_*d] for a_, b_ in s] for x, c, d in zip(path, ch, th)]); kit.add('mirror_arm', base or 'trim', *solid(G, True, 60))
    if hi: M = basis(nn); kit.put('mirror_gasket', 'rubber', lib.prism(oval(.060, .021, 24), .010, .0015), True, 'body', M, f+nn*.0030)
# ---------------------------------------------------------------- wipers
def wiper(kit, name, view, blade, pivot, spoon=True):
    L = kit.level; U = kit.U; u = np.linspace(0, 1, 15 if L > 1 else 5); b = np.array(blade, float); g = b[0]*(1-u[:, None])+b[1]*u[:, None]; k = 1 if view == 'top' else 0; sg = lambda x: np.where(x < 0, -1., 1.); q = np.array(g); q[:, k] = np.abs(q[:, k]); p, n = ats(U, view, q); s = sg(g[:, k]); p[:, 0] *= s; n[:, 0] *= s; p, n = p+n*.0018, n
    G = lambda sec, m, nm: kit.add(nm, m, *strip(p, n, sec, 40), 'body', False)
    if L > 1: G([(-.001, .0005), (.001, .0005), (.0030, .008), (-.0030, .008)], 'rubber', name+'_rubber')
    G([(-.0065, .008), (.0065, .008), (.0040, .0145), (-.0025, .0155)] if L else [(-.006, .001), (.006, .001), (0, .014)], 'trim', name+'_blade'); pv = np.array(pivot, float); s = -1. if pv[k] < 0 else 1.; pv[k] = abs(pv[k]); o, m = at(U, view, *pv); o = o*[s, 1, 1]; m = m*[s, 1, 1]; mid = p[len(p)//2]+n[len(p)//2]*.020; t = np.linspace(0, 1, 9 if L > 1 else 3)[:, None]; path = o+m*.016+(mid-o-m*.016)*t+m*.012*np.sin(np.pi*t); kit.add(name+'_arm', 'trim', *lib.tube(path, np.linspace(.0100, .0055, len(t)), 6 if L > 1 else 4, ry=.5), 'body', False)
    if L > 1: kit.add(name+'_hub', 'trim', *lib.move(T([(.022, 0), (.021, .009), (.016, .013), (-.004, .016)], 14), basis(m, (0, 1, 0) if view == 'top' else (0, 0, 1)), o), 'body', False)
def wipers(kit, p):
    q = p['wipers']
    if not q or not kit.level: return
    arms = q.get('arms', [])
    if q.get('auto', True) and arms and p['cabin']:   # laid out for the hatch of the kit, moved to the foot of this screen and scaled to its width and slope
        F = kit.U.F; b = p['belt']; ws = lambda h: float(F.ws(h)); l0 = ws(b+.03); sl = np.clip((ws(b+.20)-l0)/.30, .25, 1.6); k = min(1.08, float(F.side(l0+.25))/.79); wr = p['wrap']
        fit = lambda a, w: (l0-.012+max(a-.415, -.05)*sl+(wr*k*k-.22)*w*w*.0, w*k); from presets import HATCH; ref = HATCH['wipers']['arms'][:q.get('n', 2)]; arms = [dict(blade=[fit(*x) for x in w['blade']], pivot=fit(*w['pivot'])) for w in ref]
    for w in arms: wiper(kit, 'wiper', 'top', w['blade'], w['pivot'])
    if q.get('rear'): wiper(kit, 'rear_wiper', 'rear', q['rear']['blade'], q['rear']['pivot'])
# ---------------------------------------------------------------- badges (own node, so that the game can change them)
def mark(kit, view, a, b, r, move=.0015):
    """the maker's mark of the kit: an invented roundel; shape by the maker's name"""
    p, n, M = frame_at(kit, view, a, b); hi = kit.level > 1; k = sum(map(ord, MAKER)) % 4; put = lambda m, g, z: kit.put('badge', m, g, False, 'badge', M, p+n*(move+z)); N = 32 if hi else 12; a_ = np.linspace(0, 2*np.pi, N, endpoint=False)
    out = dict(enumerate([oval(r, r, N, 2), np.stack([r*.86*np.cos(a_)*(1-.24*np.clip(-np.sin(a_), 0, 1)), r*1.08*np.sin(a_)], 1), oval(r*1.35, r*.72, N, 2), oval(r*.95, r*.95, N, 4)]))[k]; put('chrome', lib.prism(out, .006, .0014), .0030)
    if hi: put('soot', lib.prism(out*.84, .002, .0003), .0034); w = r*.52; v = [np.array(q)*w for q in ([(-.7, -.8), (.95, -.8), (-.1, 1.05)], [(-.8, .9), (.8, .9), (.22, 0), (.8, -.9), (-.8, -.9), (-.22, 0)], [(-1.2, -.7), (.1, -.7), (1.2, .7), (-.1, .7)], [(-1, .95), (.25, .95), (.25, .15), (1, .15), (1, -.95), (-.25, -.95), (-.25, -.15), (-1, -.15)])][k]; put('chrome', lib.prism(v, .002, .0003), .0042)
MAKER = P['maker'] or 'x'
def badges(kit, p):
    q = p['badge']
    if not kit.level or not q: return
    if q.get('front'): mark(kit, 'front', 0, q['front'], q['size'], q.get('move_f', .0015))
    if q.get('front_top') is not None: mark(kit, 'top', q['front_top'], 0, q['size'])
    if q.get('rear'): mark(kit, 'rear', 0, q['rear'], q['size'])
    if kit.level > 1:
        for s, w, h, size in q.get('letters') or []:   # words on the tail, w of their middle as seen from behind (right is positive)
            p_, n, M = frame_at(kit, 'rear', abs(w), h); sg = -(np.sign(w) or 1); p_, n = p_*[sg, 1, 1], n*[sg, 1, 1]; kit.put('badge_text', q.get('lettermat', 'chrome'), lib.text(s, size, .0016, spacing=q.get('spacing', 1.)), False, 'badge', basis(n), p_+n*.0004)
# ---------------------------------------------------------------- exhaust
def exhausts(kit, p):
    q = p['exhaust']; L = kit.level
    if not q: return
    n = [8, 14, 28][L]; m = q['mat']
    for x, h in q['at']:
        s, _ = at(kit.U, 'rear', x, h); y = s[1]+q.get('out', .004); R = q['size']; e = dict(round=2, oval=2, rect=6, slant=2)[q['shape']]; rx, rz = (R, R) if np.ndim(R) == 0 else R; mir = x > 0 and not q.get('single')
        ring_ = lambda k, d: np.stack([x+rx*0+(rx-d)*oval(1, 1, n, e)[:, 0], np.full(n, y+k), h+(rz-d)*oval(1, 1, n, e)[:, 1]], 1); o = np.array([x, y-.05, h]); inn = lambda g: (g if ((g[1]*(g[0]-o))[:, [0, 2]]).sum() < 0 else (g[0], -g[1], g[2][:, ::-1]))
        kit.add('exhaust', m, *fix(lib.grid(np.array([ring_(-.12, .004), ring_(-.055, .001), ring_(-.002, 0), ring_(.0015, .0012)]), False, True, 40), o), 'body', mir); kit.add('exhaust', m, *facing(lib.grid(np.array([ring_(.0015, .0012), ring_(.0015, .0030), ring_(-.001, .0042)]), False, True, 40), (0, 1, 0)), 'body', mir)
        kit.add('exhaust_bore', 'heat1' if L > 1 else 'soot', *inn(lib.grid(np.array([ring_(-.001, .0042), ring_(-.030, .0050)]), False, True, 40)), 'body', mir); kit.add('exhaust_bore', 'soot', *inn(lib.grid(np.array([ring_(-.030, .0050), ring_(-.12, .007), ring_(-.121, min(rx, rz)*.98)]), False, True, 40)), 'body', mir)
# ---------------------------------------------------------------- spoilers
def spoiler(kit, p):
    q = p['spoiler']; L = kit.level; U = kit.U
    if not q: return
    k = q['kind']; m = q.get('mat', 'paint'); n = [5, 9, 21][L]; W_ = q['width']
    if k == 'roof':    # lengthens the roof over the rear window, ends turned down
        u = np.linspace(0, 1, n); u = 1-(1-u)**1.35; X = W_*u; l0, l1, th = q['from'], q['to'], q.get('thick', .020); rows, low = [], []
        for x, t in zip(X, u):
            end = l1-q.get('bow', .12)*x*x-.05*max(0, (t-.88)/.12)**2; j = np.linspace(0, 1, [3, 4, 8][L]); a, na = at(U, 'top', l0, x); a2, _ = at(U, 'top', l0-.04, x); sl = np.clip((a[2]-a2[2])/.04, -.5, .2); top = [(x, a[1]+(Y(end)-a[1])*s, a[2]+.0012*(s > 0)+sl*(Y(end)-a[1])*s+q.get('kick', .012)*s**2.2) for s in j]; tip = np.array(top[-1])
            und, nu = at(U, 'rear', min(x, W_*.97), q['under']); rows.append(top+[tuple(tip+[0, .004, -.0035]), tuple(tip+[0, .0035, -th*.8]), tuple(tip+[0, -.003, -th])]); low.append([tuple(tip+[0, -.003, -th]), tuple(tip*.55+und*.45+[0, 0, -.004]), tuple(und+nu*.0005)])
        G, H = np.array(rows), np.array(low); full = lambda A: np.concatenate([A[:0:-1]*[-1, 1, 1], A]); kit.add('spoiler', m, *facing(lib.grid(full(G), angle=42), (0, 0, 1)), 'body', False); kit.add('spoiler_under', q.get('under_mat', 'gloss'), *facing(lib.grid(full(H), angle=50), (0, 0, -1)), 'body', False)
        e = np.vstack([G[-1], H[-1][1:]]); c = e.mean(0); g = lib.harden(np.vstack([c, e]), np.array([[0, i+1, (i+1) % len(e)+1] for i in range(len(e))]), 60); kit.add('spoiler_end', m, *facing(g, (1, 0, 0)))
        if L: x = np.linspace(-.15, .15, 9 if L > 1 else 3); y = np.interp(np.abs(x), X, G[:, -2, 1])+.0012; z = np.interp(np.abs(x), X, G[:, -2, 2]); kit.add('brake_light', 'redlens', *facing(lib.grid(np.array([np.c_[x, y, z+.0135], np.c_[x, y+.0012, z+.010], np.c_[x, y+.0012, z+.004], np.c_[x, y, z+.0005]]), angle=30), (0, 1, 0)), 'body', False)
    if k in ('lip', 'duck'):   # a blade along the rear edge of the boot lid; duck: taller and kicked up
        x = np.linspace(-W_, W_, 2*n-1); l0, h1, ln = q['at'], q.get('height', .022 if k == 'lip' else .070), q.get('length', .06 if k == 'lip' else .16); f = np.maximum(1-np.abs(x/W_)**q.get('fade', 6), 0)**.6; G = []
        for w, s in zip(x, f): e = l0-q.get('bow', .10)*w*w; a, na = at(U, 'top', e-ln, abs(w)); b, nb = at(U, 'top', e, abs(w)); a, b = [np.array([w, *v[1:]]) for v in (a, b)]; t = b+[0, .006, h1*s]; G.append([a, a+(t-a)*.35-[0, 0, h1*s*.13], a+(t-a)*.70-[0, 0, h1*s*.10], t, t+[0, .003, -.003], t+[0, .001, -.010*s-.001], b+[0, 0, -.004]])
        kit.add('spoiler', m, *facing(lib.grid(np.array(G), angle=42), (0, .3, 1)), 'body', False)
    if k in ('wing', 'gt'):    # blade on two feet
        x = np.linspace(-W_, W_, 2*n-1); l0, h0, ch = q['at'], q['height'], q.get('chord', .16 if k == 'wing' else .28); th = .11 if k == 'wing' else .09; s = np.linspace(0, 1, [4, 6, 11][L]); yt = lambda s: th*ch*(1.48*np.sqrt(s)-.63*s-1.76*s**2+1.42*s**3-.51*s**4)*1.6; sec = np.r_[np.c_[s*ch, yt(s)], np.c_[s[::-1][:-1]*ch, -yt(s[::-1][:-1])*.55]]; tilt = math.radians(q.get('tilt', 9)); c, sn = math.cos(tilt), math.sin(tilt); G = [[(w, Y(l0)+a*c-b*sn-q.get('bow', .05)*w*w, h0+a*sn+b*c-q.get('drop', .0)*(abs(w)/W_)**4) for a, b in sec] for w in x]; kit.add('spoiler', m, *solid(np.array(G), True, 50), 'body', False)
        fx = q.get('foot', W_*.72); p0, n0 = at(U, 'top', q.get('foot_l', l0+ch*.35), fx); y0 = Y(l0)+ch*.2; g = [[(fx+d*.009, y, z) for d, y, z in ((-1, p0[1]-ch*.32, p0[2]-.012), (1, p0[1]-ch*.32, p0[2]-.012), (1, p0[1]+ch*.30, p0[2]-.012), (-1, p0[1]+ch*.30, p0[2]-.012))], [(fx+d*.007, y, z) for d, y, z in ((-1, y0, h0+.004), (1, y0, h0+.004), (1, y0+ch*.42, h0+.030), (-1, y0+ch*.42, h0+.030))]]; kit.add('spoiler_foot', q.get('foot_mat', m), *solid(np.array(g), True, 30))
        if k == 'gt': kit.add('spoiler_end', q.get('foot_mat', m), *lib.move(lib.box((.008, ch*1.25, .13), .003, 1), None, (W_+.004, Y(l0)+ch*.5, h0+.01)))
# ---------------------------------------------------------------- bumpers, strips, gutters
def bumpers(kit, p):
    """separate bars across nose or tail: end, h, tall, deep, mat, angle (how far round the corner), overriders (w positions), rubber strip"""
    L = kit.level
    for q in p['bumpers']:
        n = [9, 21, 61][L]; e = q['end']; a = q.get('angle', 62); o = q.get('origin', 0.); pts, m = plan(kit.U, q['h'], -a, a, n, (0, o), e); off = q.get('off', .030); H, D = q['tall']/2, q.get('deep', .045); s = np.linspace(-1, 1, n)
        if q.get('flat'): y = pts[:, 1]; k = q['flat']; lim = y[n//2]; pts = pts.copy()
        body = [(-D*.35, -H), (0, -H*.96), (D*.50, -H*.62), (D*.62, 0), (D*.50, H*.62), (0, H*.96), (-D*.35, H)] if q.get('round', True) else [(-D*.35, -H), (D*.45, -H), (D*.60, -H*.72), (D*.60, H*.72), (D*.45, H), (-D*.35, H)]; body = body if L else body[::2]+body[-1:]
        up = np.array([0, 0, 1.]); G = np.array([[c+d*(off+x)+up*z for x, z in body] for c, d in zip(pts, m)]); kit.add('bumper_'+e, q['mat'], *solid(G, True, 50), 'body', False)
        if q.get('strip'): sm, sh = q['strip']; G = np.array([[c+d*(off+x)+up*z for x, z in ((D*.55, -sh/2), (D*.62+.006, -sh/2+.003), (D*.62+.006, sh/2-.003), (D*.55, sh/2))] for c, d in zip(pts[1:-1], m[1:-1])]); kit.add('bumper_strip_'+e, sm, *solid(G, True, 40), 'body', False)
        for w in q.get('overriders', []): i = int(np.argmin(np.abs(pts[:, 0]-w))); c, d = pts[i], m[i]; z = np.linspace(-1, 1, 9 if L > 1 else 4); G = np.array([[c+d*(off+D*.30+(D*.62+.018)*x*math.sqrt(max(1-.75*t*t, 0)))+np.cross(up, d)*y*.021+up*t*H*1.55 for y, x in ((-1, -.2), (-1, .4), (-.55, .9), (0, 1), (.55, .9), (1, .4), (1, -.2))] for t in z]); kit.add('overrider', q['mat'] if q['mat'] != 'paint' else 'trim', *solid(G, True, 50))
def strips(kit, p):
    """bands along the body: line [(l, h)], tall, out, mat; round=True for a half-round bead. view front, rear or top: bright lines on the nose, a post in front of a grille opening"""
    L = kit.level
    for i, q in enumerate(p['strips']):
        n = q.get('n', 40) if L > 1 else 8 if L else 4; view = q.get('view', 'side'); pts, nn = ats(kit.U, view, along(q['line'], n)); k = q['tall']/2; o = q['out']; sec = [(-k, -.001), (-k, o*.45), (-k*.72, o), (k*.72, o), (k, o*.45), (k, -.001)] if not q.get('round') else [(-k, -.001), (-k*.85, o*.55), (-k*.4, o*.93), (0, o), (k*.4, o*.93), (k*.85, o*.55), (k, -.001)]
        if not L: sec = [(-k, 0), (0, o), (k, 0)]
        sc = np.ones(n); taper = q.get('taper'); 
        if taper: s = np.linspace(0, 1, n); sc = np.minimum(1, np.minimum(s, 1-s)/taper+.25)
        kit.add(f'strip{i}', q['mat'], *strip(pts, nn, sec, 40, True, sc), 'body', view == 'side' or min(a[0 if view != 'top' else 1] for a in q['line']) > .001)   # a line across the middle is drawn once
def roofline(kit, ls, frac=.5):
    """points on the roof edge: where roof and side surface weigh the same"""
    F = kit.U.F; out = []
    for l in ls:
        lo, hi = .2, 1.0
        for _ in range(40):
            w = (lo+hi)/2; h = float(F.roof(l)-F.roofc(l)*w*w); d = float(F.sidef(np.array(float(l)), np.array(w), np.array(h-.01)))+.03*(frac-.5)*2
            lo, hi = (w, hi) if d < 0 else (lo, w)
        out.append((w, Y(l), h))
    P_, N_ = kit.U.project(np.array(out)); return P_, N_
def gutter(kit, p):
    q = p['gutter']
    if not q or not kit.level: return
    P_, N_ = roofline(kit, np.linspace(q['from'], q['to'], 40 if kit.level > 1 else 9), q.get('frac', .7)); w = q.get('tall', .010)/2; kit.add('gutter', q.get('mat', 'paint'), *strip(P_, N_, [(-w, -.003), (-w, .006), (-w*.3, .010), (w*.4, .010), (w, .007), (w, -.003)], 40))
def rack(kit, p):
    q = p.get('rack')
    if not q or not kit.level: return
    P_, N_ = roofline(kit, np.linspace(q['from'], q['to'], 30 if kit.level > 1 else 8), .2); n = len(P_); up = q.get('up', .038); s = np.linspace(0, 1, n); lift = up*np.minimum(1, np.minimum(s, 1-s)/.05); path = P_+np.array([-.02, 0, 0])+np.array([0, 0, 1.])*lift[:, None]; kit.add('rack', q.get('mat', 'silver'), *lib.tube(path, .0125, 9 if kit.level > 1 else 5, ry=.8)); [kit.add('rack_foot', 'trim', *lib.move(lib.box((.022, .07, up), .006, 1), None, path[int(k*(n-1))]-[0, 0, up*.5])) for k in (.08, .5, .92)]
# ---------------------------------------------------------------- plates, aerial, lips, sensors, scoops
def plates(kit, p):
    q = p['plates']; L = kit.level; facts = kit.facts['plates'] = {}
    if not q: return
    W_, H_ = q['size']; W_, H_ = q.get('size_f', (W_, H_)), q.get('size_r', (W_, H_))
    for end, h, (w, t) in (('front', q.get('front'), W_), ('rear', q.get('rear'), H_)):
        if not h: continue
        sg = -1 if end == 'front' else 1; g = np.array([(x, z) for x in np.linspace(-w/2, w/2, 5) for z in (h-t/2, h, h+t/2)]); P_, _ = ats(kit.U, end, np.abs(g)); y = (P_[:, 1]*sg).max()*sg; lean = math.atan2((P_[2::3, 1]-P_[::3, 1]).mean(), t) if q.get('lean', True) else 0; mid = (P_[1::3, 1]*sg).max(); lean = np.clip(lean, -.35, .35)
        o = np.array([0, sg*(mid+q.get('out', .007)), h]); M = basis((0, sg*math.cos(lean), -math.sin(lean)*sg*sg) if False else (0, sg, -math.tan(lean)*sg*sg*sg)); facts[end] = dict(at=o.tolist(), normal=M[:, 2].tolist(), size=[w, t])
        put = lambda nm, m, g, z, gr: kit.put(nm, m, g, False, gr, M, o+M[:, 2]*z)
        put('plate_frame', 'trim', lib.box((w+.016, t+.016, .014), .003, 1) if L else lib.box((w+.030, t+.030, .014), 0), -.0085, 'body')
        put('plate', 'plate', lib.move(lib.box((w, t, .002), 0), None, (0, 0, 0)), 0, 'plate')
        if L > 1 and end == 'rear': [kit.put('plate_lamp', 'lens', lib.box((.030, .012, .006), .002, 1), False, 'body', None, o+[x, -.004, t/2+.022]) for x in (-.12, .12)]
def aerial(kit, p):
    q = p['aerial']; L = kit.level
    if not q or not L: return
    if q['kind'] == 'fin':
        o, n = at(kit.U, 'top', q['l'], 0); z = np.linspace(0, 1, 7 if L > 1 else 3); a = oval(1, 1, 14 if L > 1 else 6, 2); G = np.array([[(x*.030*(1-t)**.55*(1-.4*t)+0, o[1]+y*.075*(1-t**1.6)+.045*t**1.2, o[2]-.004+n[1]/n[2]*0+t*.058) for x, y in a] for t in np.minimum(z, .985)]); kit.add('aerial', q.get('mat', 'paint'), *solid(G, True, 70), 'body', False)
    else: o, n = at(kit.U, q.get('view', 'top'), q['l'], q.get('w', 0)); d = np.array(q.get('dir', (0, .5, 1.)), float); d /= np.linalg.norm(d); kit.add('aerial', 'chrome', *lib.tube(np.array([o, o+d*q.get('len', .7)]), [.0022, .0012], 5 if L > 1 else 3), 'body', False); kit.add('aerial', 'chrome', *lib.move(T([(.022, 0), (.020, .006), (.004, .011), (0, .014)], 10), None, o), 'body', False)
def lips(kit, p):
    """blades low on the body: lip round the nose, skirts along the sills, fins under the tail"""
    L = kit.level; q = p['lip']; up = np.array([0, 0, 1.])
    if q:
        n = [7, 15, 41][L]; a = q.get('angle', 57); P_, m = plan(kit.U, q['h'], -a, a, n); s = np.abs(np.linspace(-1, 1, n)); o = q.get('out', .018)*(1-.6*np.clip((s-.9)/.1, 0, 1)); t = q.get('thick', .012); G = np.array([[c+d*x+up*z for x, z in ((-.05, t*.9), (k-.006, t*.65), (k, t*.4), (k, t*.1), (k-.004, 0), (-.05, -.002))] for c, d, k in zip(P_, m, o)]); kit.add('lip', q.get('mat', 'gloss'), *solid(G, True, 35), 'body', False)
    q = p['skirt']
    if q:
        l = np.linspace(q['from'], q['to'], [3, 6, 20][L]); P_, nn = ats(kit.U, 'side', np.c_[l, np.full(len(l), q['h'])]); o = np.interp(l, *np.array(q['out']).T); t = q.get('thick', .014); G = np.array([[(c[0]+x, c[1], c[2]+z) for x, z in ((-.05, t), (k-.006, t*.7), (k, t*.35), (k-.004, 0), (-.05, -.002))] for c, k in zip(P_, o)]); kit.add('skirt', q.get('mat', 'gloss'), *solid(G, True, 35))
    q = p['diffuser']
    if q and L:
        for x in q['fins']: z = np.linspace(q['h0'], q['h1'], 4); P_, _ = ats(kit.U, 'rear', np.c_[np.full(4, abs(x)), z]); G = np.array([[(x+d*.004, y, h) for d, y in ((-1, c-.10), (1, c-.10), (1, c+q.get('out', .012)), (-1, c+q.get('out', .012)))] for c, h in zip(P_[:, 1], z)]); kit.add('diffuser_fin', q.get('mat', 'gloss'), *solid(G, True, 30), 'body', x != 0)
def sensors(kit, p):
    if kit.level < 2: return
    for view, a, b in p['sensors']: o, n, M = frame_at(kit, view, a, b); kit.put('sensor', 'paint', T([(.0008, 0), (.0008, .0085), (.0002, .0092)], 14), True, 'body', M, o); kit.put('sensor_ring', 'soot', T([(.0003, .0090), (.0002, .0106)], 14), True, 'body', M, o)
def scoops(kit, p):
    """raised air scoop on the bonnet: at (l of the mouth, l of the end), half width, height"""
    for q in p.get('scoops', []):
        L = kit.level; n = [4, 7, 15][L]; j = [3, 5, 12][L]; s = np.linspace(0, 1, j); u = np.linspace(-1, 1, 2*n-1); G = []
        for t in s: l = q['at'][0]+(q['at'][1]-q['at'][0])*t; w = q['w']*(1-.25*t)*u+q.get('x', 0); b, _ = ats(kit.U, 'top', np.c_[np.full(len(w), l), np.abs(w)]); h = q['h']*(1-t**1.8)*np.maximum(1-np.abs(u)**6, 0)**.5; G.append(np.c_[w, b[:, 1], b[:, 2]-.002+h])
        G = np.array(G); mir = q.get('x', 0) > 0; kit.add('scoop', q.get('mat', 'paint'), *facing(lib.grid(G, angle=50), (0, 0, 1)), 'body', mir); b = G[0].copy(); k = np.maximum(1-np.abs(u)**6, 0)**.5; lo = b-np.c_[0*u, 0*u, q['h']*k]; kit.add('scoop_mouth', 'soot', *facing(lib.grid(np.array([b, b+[0, .05, -.004], lo+[0, .05, .004], lo]), angle=30), (0, -1, 0)), 'body', mir)
