"""design.py out.jpg shots width [mode]: the shape and its drawn lines, marched straight from the numbers (no mesh, seconds). mode: draw | zebra | clay. Run with CAR=<id>"""
import sys, os, numpy as np; D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D+'/../src')
from PIL import Image
import skin; from params import SPEC, WB; from panels import Lines; from trim import *
out, shots, W = sys.argv[1:4]; W = int(W); mode = sys.argv[4] if len(sys.argv) > 4 else 'draw'; U = skin.Skin(mesh=False); F = U.F; c = Lines(U); p = SPEC
CAM = dict(front34=((-3.75, -5.35, 1.25), (.05, -.30, .62), 50), rear34=((3.75, 5.35, 1.45), (-.05, .20, .66), 50), side=((-9.6, 0., .95), (0, 0., .70), 66), front=((0, -8.6, .98), (0, 0, .70), 80), rear=((0, 8.6, 1.10), (0, 0, .72), 80), chase=((0, 6.3, 1.85), (0, -1., .85), 34), top=((0, .01, 11), (0, 0, 0), 80), high=((-3.4, -4.2, 3.2), (0, -.2, .5), 45))

black, dark, shut = [], [], [c.bonnet, c.front_bumper, c.rear_bumper]+c.doors+[f for f in (c.lid, c.flap) if f]
if p['cabin']: dark += [c.screen, c.dlo]+([c.rear] if c.rear else [])
import openings
ops = [(o, openings.region(c, o)) for o in p['openings']]+[(o, openings.region(c, o, 'nose')) for o in p['lamps'] if 'outline' in o]+[(o, openings.region(c, o, 'tail')) for o in p['tails'] if 'outline' in o]
def shot(n):
    if ':' in n: q = list(map(float, n.split(':'))); E, A, f = np.array(q[:3]), np.array(q[3:6]), q[6]
    else: E, A, f = np.array(CAM[n][0], float), np.array(CAM[n][1], float), CAM[n][2]
    w, h = W, W*9//16; z = A-E; z /= np.linalg.norm(z); x = np.cross(z, [0, 0, 1]); x /= np.linalg.norm(x); y = np.cross(x, z); u, v = np.meshgrid((np.arange(w)+.5-w/2)/(w*f/36), -(np.arange(h)+.5-h/2)/(w*f/36)); R = (z+u[..., None]*x+v[..., None]*y).reshape(-1, 3); R /= np.linalg.norm(R, axis=1, keepdims=True)
    lo, hi = np.array([-1.08, -WB/2-1.1, .08]), np.array([1.08, WB/2+1.1, 1.75]); s = np.where(np.abs(R) < 1e-9, 1e-9, R); t0, t1 = (lo-E)/s, (hi-E)/s; a = np.minimum(t0, t1).max(1); b = np.maximum(t0, t1).min(1); act = np.flatnonzero((a < b) & (b > 0)); t = np.maximum(a, 0); hit = np.zeros(len(R), bool)
    for _ in range(110):
        q = U.f(E+R[act]*t[act, None]); hit[act[q < 4e-4]] = True; t[act] += np.maximum(q*.8, 2e-4); act = act[(q >= 4e-4) & (t[act] < b[act])]
        if not len(act): break
    col = np.full((len(R), 3), .62); col[R[:, 2] < 0] = .28; k = np.flatnonzero(hit); P = E+R[k]*t[k, None]; N = U.grad(P); N /= np.linalg.norm(N, axis=1, keepdims=True); I = R[k]; M = I-2*(I*N).sum(1)[:, None]*N; px = t[k]/(w*f/36)
    if mode == 'zebra': o = np.repeat((np.clip(np.sin(np.arcsin(np.clip(M[:, 2], -1, 1))*24)*4+.5, 0, 1)*.9+.03)[:, None], 3, 1)
    else:
        hexc = lambda s_: np.array([int(s_[i:i+2], 16)/255 for i in (1, 3, 5)])**2.2; base = np.tile(hexc(p['colour']) if mode == 'draw' else np.array([.45]*3), (len(P), 1)); gloss = np.ones(len(P))
        if mode == 'draw':
            def paint(d, col_, g=1.): m = d < 0; base[m] = col_; gloss[m] = g
            for f_ in shut: d = np.abs(f_(P, N)); m = d < np.maximum(.002, px*.55); base[m & (c.valley(P) < 0)] = .004
            if c.lid: d = np.abs(c.lid(P, N)); base[d < np.maximum(.002, px*.55)] = .004
            for n_, mt, f_ in c.clad: paint(f_(P, N), .012, .25)
            for f_ in dark:
                g = f_(P, N); paint(g, .004); paint(g+.03, (.02, .025, .028))
            for pl in c.pillars if p['cabin'] else []: base[(pl(P, N) < 0) & (c.dlo(P, N) < 0)] = .003
            for o_, f_ in ops: paint(f_(P, N), (.35, .37, .4) if o_ in p['lamps'] else (.35, .01, .01) if o_ in p['tails'] else (.008,)*3, 1. if 'fill' not in o_ else .2)
            m = np.maximum(-c.arches(P, N), 0) > 0; base[m] = .004; gloss[m] = 0
        sun = np.array([-.55, -.35, .76]) if E[1] < 0 else np.array([-.45, .45, .76]) if E[0] < 0 else np.array([.55, .35, .76]); sun /= np.linalg.norm(sun); dif = .30+.35*N[:, 2]+.75*np.clip(N@sun, 0, 1); fr = .04+.96*(1-np.clip(-(I*N).sum(1), 0, 1))**5; sky = np.where(M[:, 2:] > 0, np.array([.55, .68, .85])*(1.15-.6*M[:, 2:]), np.array([.13, .13, .14])); o = (base*dif[:, None]+(fr*gloss)[:, None]*sky+(np.clip(M@sun, 0, 1)**200*.8*gloss)[:, None])**(1/2.2)
    col[k] = o
    for cy in (-WB/2, WB/2):   # wheels as flat discs
        xs = -p['wheels']['front']['face'] if E[0] < 0 else p['wheels']['front']['face']
        if abs(E[0]) < 1: continue
        tt = (xs-E[0])/R[:, 0]; Q = E+R*tt[:, None]; d = np.hypot(Q[:, 1]-cy, Q[:, 2]-p['r']); fr_ = np.where(hit, t, 99.); inside = np.zeros(len(R), bool); inside[k] = (c.arches(P, N) < 0); m = (d < p['r']) & (tt > 0) & (inside | ~hit | (tt < fr_)); col[m] = .13; rim = p['wheels']['front']['rim']; m2 = m & (d < rim); col[m2] = .32; ang = np.arctan2(Q[:, 2]-p['r'], Q[:, 1]-cy); m3 = m2 & (np.cos(ang*5) < -.1) & (d > .07) & (d < rim-.015); col[m3] = .10
    return (np.clip(col, 0, 1).reshape(h, w, 3)*255).astype(np.uint8)
S = [shot(n) for n in shots.split(',')]; cols = 2 if len(S) > 1 else 1
while len(S) % cols: S.append(np.zeros_like(S[0]))
Image.fromarray(np.vstack([np.hstack(S[i:i+cols]) for i in range(0, len(S), cols)])).save(out, quality=90)
