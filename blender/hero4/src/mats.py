"""Small tiles for the Cycles pictures: carbon, grille mesh, radiator, tyre. The game draws its own."""
import os, bpy, numpy as np
def image(name, px, col=True):
    h, w = px.shape[:2]; a = px.shape[2] == 4; im = bpy.data.images.new(name, w, h, alpha=a, float_buffer=False); im.colorspace_settings.name = 'sRGB' if col else 'Non-Color'; q = np.ones((h, w, 4), np.float32); q[..., :px.shape[2]] = px
    if col: q[..., :3] = np.where(q[..., :3] <= .0031308, q[..., :3]*12.92, 1.055*np.maximum(q[..., :3], 1e-9)**(1/2.4)-.055)
    im.pixels.foreach_set(q.ravel()); im.pack(); return im
def bump(z, k): dx = (np.roll(z, -1, 1)-np.roll(z, 1, 1))*k; dy = (np.roll(z, -1, 0)-np.roll(z, 1, 0))*k; n = np.stack([-dx, -dy, np.ones_like(z)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True); return n*.5+.5
def smoothnoise(n, cut, seed, pw=0):
    g = np.random.default_rng(seed); f = np.fft.fft2(g.normal(size=(n, n))); k = np.hypot(*np.meshgrid(np.fft.fftfreq(n)*n, np.fft.fftfreq(n)*n)); f *= np.exp(-(k/cut)**2)*(k > cut*.25); z = np.fft.ifft2(f).real; return z/z.std()
def carbon(n=256, tows=8):
    """2/2 twill: one tile holds 8 x 8 tows"""
    y, x = np.meshgrid(np.arange(n), np.arange(n), indexing='ij'); s = n//tows; i, j = x//s, y//s; warp = ((i+j) % 4) < 2; u, v = (x % s+.5)/s, (y % s+.5)/s; across = np.where(warp, u, v); along = np.where(warp, v, u); z = np.sin(np.pi*across)**.7*.9+.25*np.sin(np.pi*along); fib = np.sin(across*np.pi*14)*.05; col = np.where(warp, .021, .012)*(.6+.55*np.sin(np.pi*across)); return np.repeat(col[..., None], 3, 2), bump((z+fib).astype(np.float32), 1.6), np.where(warp, .36, .48)
def hexmesh(n=256):
    """grille: a tile of 2 x (rounded to sqrt 3) cells; alpha outside the wires is zero"""
    y, x = np.meshgrid((np.arange(n)+.5)/n, (np.arange(n)+.5)/n, indexing='ij'); X, Y = x*4, y*4*np.sqrt(3)/1.7320508*1.0; best = np.full((n, n), 9.); sec = best.copy()
    for i in range(-1, 6):
        for j in range(-1, 6): cx, cy = i+(.5 if j % 2 else 0), j*1.0; d = np.sqrt((X-cx)**2+((Y-cy)*.92)**2); sec = np.minimum(sec, np.maximum(d, best)); best = np.minimum(best, d)
    e = (sec-best)/2; a = np.clip((.105-e)*22+.5, 0, 1); z = np.sqrt(np.clip(1-(e/.115)**2, 0, 1)); return np.concatenate([np.full((n, n, 3), .014), a[..., None]], 2), bump(z.astype(np.float32), 7.)
def radiator(n=128): y, x = np.meshgrid(np.arange(n)/n, np.arange(n)/n, indexing='ij'); t = np.abs((y*4) % 1-.5) < .16; f = .5+.5*np.sin(2*np.pi*(x*24)+np.where((y*4) % 1 > .5, np.pi, 0)); c = np.where(t, .060, .008+.030*f); return np.repeat(c[..., None], 3, 2)
def raster(*a): import decal; return decal.raster(*a)
def tyretex(lib, W=4096, H=512):
    """slick: outer side wall with printed letters and fine moulded rings, scrubbed tread, plain inner side wall"""
    from wheels import VSPLIT; u, v = np.meshgrid((np.arange(W)+.5)/W, (np.arange(H)+.5)/H); a, b = VSPLIT; z = np.zeros((H, W), np.float32); col = np.repeat(np.full((H, W, 1), .0085, np.float32), 3, 2); ro = np.full((H, W), .62, np.float32); g = np.random.default_rng(5)
    for c, w, k in ((.055, .010, 1.), (.105, .004, .7), (.90, .006, .5)): z += k*np.exp(-((v/a-c)/w)**2)*(v < a)
    m = (v > a*.12) & (v < a*.20); z += m*.18*np.sin(v*H*1.5)
    def soft(n, cx, cy): f = np.fft.fft2(g.normal(size=(H, W))); fy, fx = np.meshgrid(np.fft.fftfreq(H)*H, np.fft.fftfreq(W)*W, indexing='ij'); q = np.fft.ifft2(f*np.exp(-(fx/cx)**2-(fy/cy)**2)).real; return (q/q.std()).astype(np.float32)
    t = np.clip((v-a+.025)/.02, 0, 1)*np.clip((b+.01-v)/.02, 0, 1); streak = soft(0, 26, 160); grain = soft(0, 900, 230); pick = np.clip(soft(0, 500, 70)-1.55, 0, 1)*np.exp(-((v-a-.012)/.030)**2)*1.6
    col += (t*(.0090+.0035*streak*.5+.0022*grain))[..., None]*np.array([1, .97, .93]); ro += t*.20; z += t*grain*.10+pick*1.2; col = np.maximum(col, .003); dust = np.clip(.5+soft(0, 9, 12)*.35, 0, 1)*(1-t)*np.exp(-((v/a-.10)/.16)**2); col += (dust*.010)[..., None]*np.array([1, .86, .70])
    ring = np.exp(-(np.maximum(np.abs(v/a-.90)-.004, 0)/.0025)**2)*(v < a); z += ring*.5   # a moulded ring, no paint
    def put(txt, y0, y1, k, off, c, w_m, raised=.5):
        y0, y1 = int(H*a*y0), int(H*a*y1); h = y1-y0; import decal; w = int(W*w_m); M_ = decal.word(txt, w, h, .96, 0, 1.06, 3)[:, ::-1]
        for q in range(k): x0 = int(W*((q+off)/k)-w/2); cx = (np.arange(w)+x0) % W; wear = np.clip(1.12-.22*np.abs(grain[y0:y1][:, cx]), 0, 1); A = (M_*wear)[..., None]; col[y0:y1, cx] = col[y0:y1, cx]*(1-A)+np.array(c)*A; z[y0:y1, cx] += M_*raised
    put('HALDEN', .50, .69, 2, .5, (.150, .150, .147), .150, .9); put('SLICK R4', .53, .66, 2, 1., (.075, .075, .074), .110, .9); put('RACING USE ONLY   NOT FOR HIGHWAY SERVICE   18 INCH', .27, .335, 3, .8, (.022, .022, .022), .18, .8)
    dx = (np.roll(z, -1, 1)-np.roll(z, 1, 1))*.55; dy = np.gradient(z, axis=0)*.55; n = np.stack([-dx, -dy, np.ones_like(z)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True); return n*.5+.5, col, ro
