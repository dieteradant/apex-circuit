"""The paint scheme as a function of the place on the car: drawn once, right on every panel and on every level of detail. Firms and names are invented."""
import numpy as np, form
from params import *
W_ = (.80, .80, .79); K_ = (.010, .010, .011)
#        base colour, metal, rough         main graphic            second colour          strip on the screen, its letters
SCHEME = dict(dark=(((.005, .020, .052), .70, .30), (.78, .125, .002), W_, (.78, .125, .002), W_), red=(((.42, .004, .006), .45, .32), W_, K_, K_, W_), white=(((.70, .70, .69), 0., .34), (.006, .030, .130), (.70, .050, .008), (.006, .030, .130), W_))
WORDS = {}
def words():
    """letter masks (made once, with Blender's text)"""
    import decal
    for k, s, w, h, sh in (('num', P['number'], 900, 640, .10), ('ORBANE', 'ORBANE', 1400, 240, .20), ('HALVERK', 'HALVERK', 1400, 240, .20), ('TESSARO', 'TESSARO', 1800, 240, .0), ('CORSA', 'TORVANI CORSA', 1900, 200, .20), ('NYVEL', 'NYVEL', 900, 200, .15), ('TORVANI', 'TORVANI', 1800, 240, .0), ('GT', 'GT', 400, 300, .10), ('VELDT', 'VELDT', 600, 160, 0), ('OMRI', 'OMRI-9', 600, 160, .2), ('KAYSSA', 'KAYSSA', 700, 160, 0), ('D1', 'M. ARDEN', 800, 110, 0), ('D2', 'S. KOVIC', 800, 110, 0), ('E', 'E', 100, 120, 0), ('TOW', 'TOW', 300, 110, 0), ('REST', 'OSTRA GT', 1200, 200, .2)):
        m = decal.word(s, w, h, .92, sh, 1.04, 2); y, x = np.where(m > .4); WORDS[k] = m[max(y.min()-2, 0):y.max()+3, max(x.min()-2, 0):x.max()+3].astype(np.float32)
def small(m, f):
    """mean over f x f: letters stay smooth at the size they get in the sheet"""
    f = int(f)
    if f < 2: return m
    h, w = -(-m.shape[0]//f)*f, -(-m.shape[1]//f)*f; q = np.zeros((h, w), np.float32); q[:m.shape[0], :m.shape[1]] = m; return q.reshape(h//f, f, w//f, f).mean((1, 3))
def look(m, x, y):
    """mask value at x, y in 0..1 (0 outside), soft"""
    h, w = m.shape; X, Y_ = np.clip(x, 0, 1)*(w-1), np.clip(y, 0, 1)*(h-1); i, j = np.minimum(X.astype(int), w-2), np.minimum(Y_.astype(int), h-2); u, v = X-i, Y_-j; r = (m[j, i]*(1-u)+m[j, i+1]*u)*(1-v)+(m[j+1, i]*(1-u)+m[j+1, i+1]*u)*v; return r*((x >= 0) & (x <= 1) & (y >= 0) & (y <= 1))
G_ = np.random.default_rng(11).random((64, 64, 64)).astype(np.float32)
def noise(p):
    i = np.floor(p).astype(int); f = p-i; f = f*f*(3-2*f); i &= 63; j = (i+1) & 63; g = G_; a, b, c = f.T; q = lambda x, y, z: g[x[:, 0], y[:, 1], z[:, 2]]
    return ((q(i, i, i)*(1-a)+q(j, i, i)*a)*(1-b)+(q(i, j, i)*(1-a)+q(j, j, i)*a)*b)*(1-c)+((q(i, i, j)*(1-a)+q(j, i, j)*a)*(1-b)+(q(i, j, j)*(1-a)+q(j, j, j)*a)*b)*c
def paint(V, N, part, chart, scheme, px, extra=None):
    """colour (linear), roughness, metal. part: 0 skin, 1 printed black border of the glass, 2 wing plate, 3 mirror; px = size of a texel in metres"""
    (bc, me, ro), A, B, sc, st = SCHEME[scheme]; x, l, h = V[:, 0], V[:, 1]+WB/2, V[:, 2]; w = np.abs(x); n = len(V); C = np.tile(np.array(bc, float), (n, 1)); M = np.full(n, me); R = np.full(n, ro); so = lambda d: np.clip(.5-d/px/1.2, 0, 1); T = SPEC.get('livery', {})
    def lay(c, a, rough=.30, metal=0.):
        C[:] = C*(1-a[:, None])+np.array(c)*a[:, None]; M[:] = M*(1-a)+metal*a; R[:] = R*(1-a)+rough*a
    skin = (part != 1); s = l-1.02*(h-.2); s2 = l+1.02*(h-.2); c1 = T.get('rear', 1.98)
    # rear block with leading bars, front corner, centre band with thin edge lines
    lay(A, so(c1-s)*skin); lay(B, so(np.abs(s-c1+.012)-.012)*skin)
    for a, b, c in ((c1-.095, .034, A), (c1-.175, .021, B), (c1-.235, .010, A)): lay(c, so(np.abs(s-a)-b)*skin)
    f = T.get('front', -.50); lay(A, so(s2-f)*skin); lay(B, so(np.abs(s2-f-.012)-.012)*skin); lay(A, so(np.abs(s2-f-.070)-.018)*skin)
    up = ((N[:, 2] > .20) & (h > .40) | (l < -.6) & (h > .386)) & (w < .55); hwid = .085+.150*form.step(-1.0, .5, l)+.05*form.step(1.6, 3.4, l); lay(A, so(w-hwid)*up*skin); lay(B, so(np.abs(w-hwid-.014)-.007)*up*skin)
    side = np.abs(N[:, 0]) > .42; left = N[:, 0] > 0
    def word(k, cl, ch_, wid, col, where, view='side', slope=0.):
        m = WORDS[k]; hgt = wid*m.shape[0]/m.shape[1]; m = small(m, m.shape[1]*px/wid); q = np.flatnonzero(where)
        if not len(q): return
        if view == 'side': a = np.where(left[q], l[q]-cl, cl-l[q]); b = h[q]-ch_-slope*(l[q]-cl)
        elif view == 'top': a, b = x[q]-ch_, l[q]-cl      # read from the front of the car: x to the right, up towards the screen
        elif view == 'tail': a, b = -(x[q]-cl), h[q]-ch_
        else: a, b = x[q]-cl, h[q]-ch_
        r = np.zeros(n); r[q] = look(m, a/wid+.5, b/hgt+.5); lay(col, r)
    def plate(cl, ch_, wx, wy, r, col, where, view='side'):
        a, b = (l-cl, h-ch_) if view == 'side' else (x-ch_, l-cl) if view == 'top' else (x-cl, h-ch_); d = np.hypot(np.maximum(np.abs(a)-wx/2+r, 0), np.maximum(np.abs(b)-wy/2+r, 0))-r; lay(col, so(d)*where)
    low = T.get('ink', B); nl, nh = T.get('door', (1.12, .450)); on = side & skin & (part == 0)
    plate(nl, nh, .375, .300, .030, K_, on); plate(nl, nh, .363, .288, .025, W_, on); word('num', nl, nh, .300, K_, on)
    word('CORSA', nl, .262, .500, W_ if scheme != 'white' else A, on); word('ORBANE', T.get('orb', 2.955), T.get('orbh', .800), .36, B if scheme != 'red' else K_, on); word('NYVEL', .27, T.get('nyv', .770), .13, W_ if scheme != 'white' else A, on)
    word('D1', nl+.02, T.get('names', .712)-.075, .150, W_ if scheme != 'white' else K_, on & (l < nl+.12)) if False else None
    for k, (nm, col) in enumerate((('VELDT', W_), ('OMRI', W_), ('KAYSSA', W_))): word(nm, T.get('small', 1.955), T.get('smallh', .660)-.040*k, .100, col, on)
    plate(3.17, T.get('gt', .600), .092, .070, .008, (.50, .008, .010) if scheme != 'red' else K_, on); word('GT', 3.17, T.get('gt', .600), .066, W_, on)
    word('HALVERK', 0, T.get('hal', .412), .34, W_ if scheme != 'red' else K_, (N[:, 1] < -.2) & (l < -.5) & (part == 0), 'front')
    if not T.get('nobonnet'): plate(-.60, 0, .250, .200, .022, K_, up & (part == 0), 'top'); plate(-.60, 0, .240, .190, .018, W_, up & (part == 0), 'top'); word('num', -.60, 0, .195, K_, up & (part == 0), 'top')
    word('num', T.get('roof', 1.40), 0, .36, W_ if scheme != 'red' else K_, up & (part == 0) & (h > .95), 'top')
    word('REST', 0, T.get('duck', .846), .56, W_ if scheme != 'red' else K_, (N[:, 1] > .35) & (h > .80) & (part == 0), 'tail')
    # black print round the glass, sun strip with letters
    b1 = part == 1
    if b1.any():
        C[b1] = (.006, .006, .0065); M[b1] = 0; R[b1] = .16; F = _form(); q = l-SPEC['wrap']*w*w*form.step(1.7, .4, l); hd = SPEC['win']['header']; sp = SPEC['win'].get('strip', .115); z = b1 & (l < hd+.35) & (N[:, 1] < -.1); lay(sc, so(np.maximum(hd-sp+.004-q, q-hd-.05))*z); m = small(WORDS['TESSARO'], WORDS['TESSARO'].shape[1]*px/.62); wd = .62; r = np.zeros(n); k = np.flatnonzero(z); r[k] = look(m, x[k]/wd+.5, (q[k]-hd+sp*.52)/(wd*m.shape[0]/m.shape[1]*.95)+.5); lay(st, r)
    p2 = part == 2
    if p2.any(): C[p2] = A; M[p2] = 0; lay(B, so(np.abs(s-3.30+.9*0)-.0)*0.*p2); lay(bc, so(3.235-(l-.55*(h-1.1)))*p2, ro, me); word('TESSARO', 3.335+SPEC['wing'][0]-3.20-.01, SPEC['wing'][1]-.045, .30, W_ if scheme != 'red' else K_, p2 & (np.abs(N[:, 0]) > .5))
    p3 = part == 3
    if p3.any(): C[p3] = A; M[p3] = 0; R[p3] = .3
    if extra is not None: extra(V, N, C, M, R, px)
    # wear: road film low down and behind the wheels, tyre marks, stone chips on the nose, wiped edges
    if T.get('dirt', 1):
        q = np.stack([x, l, h], 1); n1 = noise(q*9)*.6+noise(q*23)*.4; n2 = noise(q*np.array([90, 14, 90])); film = np.exp(-np.maximum(h-.10, 0)/.085)*(.45+.9*n1); wake = sum(np.exp(-np.maximum(l-a, 0)/.42)*(l > a-.02)*np.exp(-np.maximum(h-.13, 0)/.17) for a in (.40, WB+.40))*(.35+.9*n1)*(np.abs(N[:, 0])+.25); film = np.clip(film*.75+wake*.62, 0, .72)*(part != 1)
        lay((.060, .052, .043), film*.70, .75); mark = np.clip((n2-.70)*5, 0, 1)*wake*(h < .62)*.8*(part == 0); lay((.012, .012, .012), np.clip(mark, 0, .6), .70); R[:] = np.clip(R+film*.30+(n1-.5)*.05, .05, 1)
        if px < .003: front = (N[:, 1] < -.50) & (l < -.35) & (part == 0); chip = noise(q*np.array([420, 420, 420])); lay((.16, .16, .155), np.clip((chip-.905)*30, 0, 1)*front*(noise(q*31) > .55)*.6, .7)
    return C, R, M
_f = None
def _form():
    global _f
    if _f is None: _f = form.Form(SPEC)
    return _f
def farlook(c, O):
    """what the far version only shows as a picture: glass, lamps, grilles, outlets, shut lines"""
    from panels import yl
    def extra(V, N, C, M, R, px):
        V = np.asarray(V, float)*np.where(np.arange(3) == 0, 1, 1); X = V.copy(); X[:, 0] = np.abs(X[:, 0]); Nn = N.copy(); Nn[:, 0] = np.abs(Nn[:, 0]); so = lambda d: np.clip(.5-d/px/1.2, 0, 1)
        def lay(col, a, r=.4): C[:] = C*(1-a[:, None])+np.array(col)*a[:, None]; M[:] = M*(1-a); R[:] = R*(1-a)+r*a
        for f in (c.door, c.bonnet, c.clam, c.bumper, c.rearbumper, c.flap):
            if f is not None: v = f(X, Nn); v = np.maximum(np.abs(v), 0*v); lay((.004, .004, .004), so(np.maximum(v-.0035, c.valley(X, None)-.002))*.85, .8)
        l = yl(X); st = c.sunstrip(X, None); g = c.screen(X, Nn); lay((.004, .004, .004), so(g)); lay((.020, .024, .026), so(np.maximum(g+.040, st)), .03); g = c.dlo(X, Nn); lay((.004, .004, .004), so(g)); lay((.016, .019, .021), so(g+.028), .03); g = c.door_glass(X, Nn); lay((.004, .004, .004), so(np.maximum(g, c.dlo(X, Nn))))
        for i, f in enumerate(c.recess):
            v = f(X, Nn); lamp_ = len(c.p['recess'][i]) > 3; lay((.006, .006, .006), so(v), .15 if lamp_ else .5)
            if not lamp_: cell = .012+.02*((np.sin(X[:, 0]*2*np.pi/.03)*np.sin(X[:, 2]*2*np.pi/.03)) > .2); lay((.014, .014, .014), so(v+.03)*.8, .6)
            else:
                h0, h1, we = c.p['tailbar']; w = X[:, 0]; h = X[:, 2]; lay((.55, .010, .006), so(np.maximum(np.abs(np.maximum(np.abs(h-(h0+h1)/2)-(h1-h0)/2, w-we))-.008, np.maximum(we-.36-w, w-we-.01)))*so(v), .3); lay((.30, .008, .005), so(np.maximum(np.abs(h-(h0+h1)/2)-.010, np.maximum(we-.30-w, w-we+.05))), .3)
        v = c.lamp(X, Nn); lay((.005, .005, .006), so(v), .06)
        from panels import LAMPS
        LP = LAMPS[SPEC['lamp']]; fr = (l < .1) & (v < .0)
        for a, b, r in LP['units']: d = np.hypot(X[:, 0]-a, X[:, 2]-b); lay((.55, .57, .60), so(np.abs(d-r*.75)-r*.22)*fr, .1); lay((.80, .82, .85), so(d-r*.3)*fr, .1)
        from trim import dist
        lay((.95, .97, 1.), so(np.abs(dist(np.array(LP['guide']), X[:, [0, 2]], False)[0])-.0055)*fr, .2)
        for nm in ('mouth', 'gill', 'vents', 'louv'):
            f = getattr(c, nm, None)
            if f is not None: v = f(X, Nn); lay((.006, .006, .006), so(v-.002), .6); k = .5+.5*np.sin(l*2*np.pi/(.05 if nm == 'vents' else .07)); lay((.035, .035, .036), so(v+.006)*(k > .62)*(nm in ('vents', 'louv')), .3)
        if c.engine: v = c.engine(X, Nn); lay((.006, .006, .006), so(v), .5); lay((.035, .035, .036), so(v+.012)*(np.sin(l*2*np.pi/.125) > .15), .3) if not c.p.get('rearglass') else lay((.016, .019, .021), so(v+.03), .03)
        v = np.where(X[:, 1] > WB/2+.3, X[:, 2]-c.p['cut']['lower'], .3); lay((.010, .010, .011), so(v), .5); v = np.where(l < -.3, X[:, 2]-c.p['cut']['chin'], .3); lay((.010, .010, .011), so(v), .5)
        dx, h = np.abs(X[:, 0]-c.p['exhaust'][0]), X[:, 2]-c.p['exhaust'][1]; d = np.hypot(dx, h); t = (l > WB+.4); lay((.35, .34, .33), so(d-.054)*t, .3); lay((.004, .004, .004), so(d-.046)*t, .8)
    return extra
