"""The race dress as masks, a function of the place on the car: where the second and the third colour lie, white film, black film and print. No colour is named here;
teams bring theirs in the shader. One drawing serves all levels, because a place on the car has the same place in the sheet on every level. Firms are invented."""
import numpy as np, form, decal
from params import *
SECOND, THIRD, WHITE, BLACK = range(4)   # print is white and black at once
WORDS = {}; RAMP = 4.   # every edge is a ramp four texels wide, half way at the edge: the shader makes it sharp again at any distance
def words():
    for k, s, w, h, sh in (('ORBANE', 'ORBANE', 1400, 240, .20), ('TESSARO', 'TESSARO', 1800, 240, .0), ('CORSA', 'ORBANE RACING', 1900, 200, .20), ('NYVEL', 'NYVEL', 900, 200, .15), ('GT', 'GT', 400, 300, .10), ('VELDT', 'VELDT', 600, 160, 0), ('OMRI', 'OMRI-9', 600, 160, .2), ('KAYSSA', 'KAYSSA', 700, 160, 0), ('REST', 'HALDEN TYRES' if P['kind'] == 'coupe' else 'KAYSSA', 1500, 200, .2)):
        m = decal.word(s, w, h, .92, sh, 1.04, 2); y, x = np.where(m > .4); WORDS[k] = m[y.min():y.max()+1, x.min():x.max()+1].astype(np.float32)
def away(m, R):
    """signed distance to the outline in picture points, up to R; outside positive; the picture grows by R on all sides"""
    m = np.pad(m > .5, R)
    def d2(a):   # squared distance to the nearest set point: first along the rows, then down
        g = np.full(a.shape, 1e6, np.float32)
        for s in range(-R, R+1): b = np.roll(a, s, 1); g[b] = np.minimum(g[b], s*s)
        r = g.copy()
        for s in range(-R, R+1): r = np.minimum(r, np.roll(g, s, 0)+s*s)
        return np.sqrt(np.minimum(r, R*R))
    return np.where(m, -(d2(~m)-.5), d2(m)-.5).astype(np.float32)
G_ = np.random.default_rng(11).random((64, 64, 64)).astype(np.float32)
def noise(p):
    i = np.floor(p).astype(int); f = p-i; f = f*f*(3-2*f); i &= 63; j = (i+1) & 63; g = G_; a, b, c = f.T; q = lambda x, y, z: g[x[:, 0], y[:, 1], z[:, 2]]
    return ((q(i, i, i)*(1-a)+q(j, i, i)*a)*(1-b)+(q(i, j, i)*(1-a)+q(j, j, i)*a)*b)*(1-c)+((q(i, i, j)*(1-a)+q(j, i, j)*a)*(1-b)+(q(i, j, j)*(1-a)+q(j, j, j)*a)*b)*c
AWAY = {}
def ink_(k, a, b, wid, hgt, px):
    """coverage ramp of a word at places a, b (metres from its middle)"""
    m = WORDS[k]; h, w = m.shape; R = int(np.ceil(RAMP/2*px*w/wid))+1
    if (k, R) not in AWAY: AWAY[k, R] = away(m, R)
    d = AWAY[k, R]; H, W = d.shape; X, Y_ = (a/wid+.5)*w+R-.5, (b/hgt+.5)*h+R-.5; ok = (X >= 0) & (X < W-1) & (Y_ >= 0) & (Y_ < H-1); r = np.zeros(len(a)); X, Y_ = X[ok], Y_[ok]; i, j = X.astype(int), Y_.astype(int); u, v = X-i, Y_-j
    q = (d[j, i]*(1-u)+d[j, i+1]*u)*(1-v)+(d[j+1, i]*(1-u)+d[j+1, i+1]*u)*v; r[ok] = np.clip(.5-q*wid/w/px/RAMP, 0, 1); return r
def numbers():
    """places for the start number, a square each: chart, middle in car space (x, l, h) and half its side. The game lays its own picture there"""
    T = SPEC.get('livery', {}); l, h = T.get('door', (1.12, .450)); return [('left', (0, l, h), .150), ('right', (0, l, h), .150), ('top', (0, T.get('bonnetno', -.60), 0), .115), ('top', (0, T.get('roof', 1.40), 0), .165)]
def masks(V, N, part, px, c):
    """V, N in car space; part 0 skin, 1 inside print of the panes, 2 wing plate, 3 mirror; px: size of a texel in metres. Returns (n, 4)"""
    T = SPEC.get('livery', {}); coupe = P['kind'] == 'coupe'; x, l, h = V[:, 0], V[:, 1]+WB/2, V[:, 2]; w = np.abs(x); n = len(V); M = np.zeros((n, 4)); so = lambda d: np.clip(.5-d/px/RAMP, 0, 1); X, A = V.copy(), N.copy(); X[:, 0] = w; A[:, 0] = np.abs(A[:, 0])
    def lay(k, a):   # films lie on top of a colour and leave it in the sheet: words choose white or black by what is under them
        c = slice(2, 4) if k in (WHITE, BLACK) else slice(0, 4); M[:, c] = M[:, c]*(1-a[:, None]); M[:, k] += a
    skin = (part == 0)*1.; side = np.abs(N[:, 0]) > .42; left = N[:, 0] > 0; up = (((N[:, 2] > .20) & (h > .40)) | ((l < -.6) & (h > .386))) & (w < .55)
    if coupe:   # fitted panel by panel: rear quarter with its edge along the shut line of the door, whole front bumper, two bands over bonnet and roof
        d = c.door(X, A); body = c.valley(X, None) < -.004; back = (l > 1.7) & body; lay(SECOND, so(.085-d)*back*skin); lay(THIRD, so(np.abs(d-.055)-.011)*back*skin)
        b = c.bumper(X, A); lay(SECOND, so(b)*(l < -.2)*skin); hw = .19; band = (up & (l < 2.55))*1.; lay(SECOND, so(np.abs(w-.150)-.085)*band*skin*(1-so(b))); lay(THIRD, so(np.abs(w-.262)-.010)*band*skin*(1-so(b)))
    else:
        s, s2 = l-1.02*(h-.2), l+1.02*(h-.2); c1 = T.get('rear', 1.98); lay(SECOND, so(c1-s)*skin); lay(THIRD, so(np.abs(s-c1+.012)-.012)*skin)
        for a, b, k in ((c1-.095, .034, SECOND), (c1-.175, .021, THIRD), (c1-.235, .010, SECOND)): lay(k, so(np.abs(s-a)-b)*skin)
        f = T.get('front', -.50); lay(SECOND, so(s2-f)*skin); lay(THIRD, so(np.abs(s2-f-.012)-.012)*skin); lay(SECOND, so(np.abs(s2-f-.070)-.018)*skin)
        hwid = .085+.150*form.step(-1.0, .5, l)+.05*form.step(1.6, 3.4, l); lay(SECOND, so(w-hwid)*up*skin); lay(THIRD, so(np.abs(w-hwid-.014)-.007)*up*skin)
    def word(k, cl, ch_, wid, ink, where, view='side'):
        m = WORDS[k]; hgt = wid*m.shape[0]/m.shape[1]; q = np.flatnonzero(where)
        if not len(q): return
        a, b = (np.where(left[q], l[q]-cl, cl-l[q]), h[q]-ch_) if view == 'side' else (-(x[q]-cl), h[q]-ch_); r = np.zeros(n); r[q] = ink_(k, a, b, wid, hgt, px); lay(ink, r)
    on = side & (part == 0); nl, nh = T.get('door', (1.12, .450))
    # white and black films under the numbers, so that a car without a number still has its panel
    for ch, (a_, l_, h_), r in numbers():
        k = on if ch != 'top' else up & (part == 0) & ((h > .95) if l_ > .9 else (h < .95)); a, b = (l-l_, h-h_) if ch != 'top' else (x, l-l_); d = np.hypot(np.maximum(np.abs(a)-r+.022, 0), np.maximum(np.abs(b)-r+.022, 0))-.022; k = k & (left if ch == 'left' else ~left if ch == 'right' else True); lay(BLACK, so(d-.006)*k); lay(WHITE, so(d)*k)
    word('CORSA', nl, nh-.190 if not coupe else T.get('corsa', nh+.185), T.get('corsaw', .44), WHITE, on); word('ORBANE', T.get('orb', 2.955), T.get('orbh', .800), T.get('orbw', .34), WHITE, on)
    for k, nm in enumerate(('VELDT', 'OMRI', 'NYVEL')): word(nm, T.get('small', 1.955), T.get('smallh', .660)-.040*k, .100, WHITE, on)
    word('GT', 3.17, T.get('gt', .600), .075, WHITE, on); word('REST', 0, T.get('duck', .846), .56, WHITE, (N[:, 1] > .35) & (h > .80) & (part == 0), 'tail')
    b1 = part == 1
    if b1.any():   # black print round the glass, a strip against the sun in the second colour
        M[b1] = (0, 0, 1, 1); q = l-SPEC['wrap']*w*w*form.step(1.7, .4, l); hd = SPEC['win']['header']; sp = SPEC['win'].get('strip', .115); z = b1 & (l < hd+.35) & (N[:, 1] < -.1); lay(SECOND, so(np.maximum(hd-sp+.004-q, q-hd-.05))*z); m = WORDS['TESSARO']; r = np.zeros(n); k = np.flatnonzero(z); r[k] = ink_('TESSARO', x[k], q[k]-hd+sp*.52, .62, .62*m.shape[0]/m.shape[1]*.95, px); lay(WHITE, r)
    p2 = part == 2; M[p2] = (1, 0, 0, 0); word('TESSARO', SPEC['wing'][0]+(.105 if not coupe else .155), SPEC['wing'][1]+(.012 if not coupe else -.012), .22, WHITE, p2 & (np.abs(N[:, 0]) > .5)); M[part == 3] = (1, 0, 0, 0); return M
def wear(V, N, part):
    """how much the road has left behind, 0..1: a film low down, rubber and grit thrown up behind the wheels in single specks, chips on the nose"""
    l, h = V[:, 1]+WB/2, V[:, 2]; q = np.stack([V[:, 0], l, h], 1); n1 = noise(q*9)*.6+noise(q*23)*.4; film = np.exp(-np.maximum(h-.10, 0)/.080)*(.35+.9*n1)*.8; near = sum(np.exp(-np.maximum(l-a, 0)/.34)*(l > a-.02)*np.exp(-np.maximum(h-.16, 0)/.15) for a in (.40, WB+.40))*(np.abs(N[:, 0])+.2)
    speck = np.clip((noise(q*np.array([150, 95, 150]))-.74+.16*np.clip(near, 0, 1))*9, 0, 1)*np.clip(near*1.7, 0, 1); front = np.clip(-N[:, 1]-.35, 0, 1)*(l < -.35)*(h > .16); chip = np.clip((noise(q*160)-.86)*12, 0, 1)*front*(noise(q*17) > .5); return np.clip(np.maximum(film*.8+near*.16*n1, np.maximum(speck*.85, chip*.8)), 0, 1)*(part != 1)
