"""Decal sheet: race numbers and lettering of invented firms, one texture with alpha."""
import numpy as np, lib
from params import P
W, H = 1024, 1024
CELLS = {k: (a/W, b/H, c/W, d/H) for k, (a, b, c, d) in dict(number=(0, 640, 384, 1024), orbane=(400, 912, 1024, 1016), halverk=(400, 800, 1024, 900), tessaro=(400, 690, 1024, 790), torvani=(0, 500, 1024, 630), nyvel=(0, 390, 500, 490), class_=(520, 390, 680, 490), wide=(0, 270, 1024, 380), tow=(700, 390, 780, 470), bars=(800, 390, 1010, 490), red=(0, 130, 200, 250), white=(210, 130, 410, 250), dark=(420, 130, 620, 250)).items()}
def raster(g, w, h, box):
    V, N, T = g; T = T[N[T[:, 0], 2] > .5]; M = np.zeros((h, w), np.float32); x = (V[:, 0]-box[0])/(box[2]-box[0])*w; y = (V[:, 1]-box[1])/(box[3]-box[1])*h
    for t in T:
        a, b = x[t], y[t]; x0, x1, y0, y1 = int(max(a.min(), 0)), int(min(a.max()+2, w)), int(max(b.min(), 0)), int(min(b.max()+2, h))
        if x1 <= x0 or y1 <= y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1)+.5, np.arange(y0, y1)+.5); e = [(a[(k+1) % 3]-a[k])*(Y-b[k])-(b[(k+1) % 3]-b[k])*(X-a[k]) for k in range(3)]; M[y0:y1, x0:x1] = np.maximum(M[y0:y1, x0:x1], ((e[0] >= 0) & (e[1] >= 0) & (e[2] >= 0)) | ((e[0] <= 0) & (e[1] <= 0) & (e[2] <= 0)))
    return M
def word(s, w, h, fill=.80, shear=.18, spacing=1., ss=3):
    g = lib.text(s, 1, .001, 14, spacing=spacing, font=True, shear=shear); V = g[0]; lo, hi = V.min(0), V.max(0); k = max((hi[0]-lo[0])/(w*.96), (hi[1]-lo[1])/(h*fill)); c = (lo+hi)/2; M = raster(g, w*ss, h*ss, (c[0]-w*k/2, c[1]-h*k/2, c[0]+w*k/2, c[1]+h*k/2)); return M.reshape(h, ss, w, ss).mean((1, 3))
def sheet(dark=False):
    px = np.zeros((H, W, 4), np.float32); px[..., :3] = .8
    def cell(n): u0, v0, u1, v1 = CELLS[n]; return slice(round(v0*H), round(v1*H)), slice(round(u0*W), round(u1*W))
    def put(n, col, a): r = cell(n); px[r][..., :3] = col; px[r][..., 3] = a
    y, x = np.meshgrid(np.linspace(-1, 1, 384), np.linspace(-1, 1, 384), indexing='ij'); rr = np.maximum(np.abs(x), np.abs(y)); r0 = np.maximum(np.hypot(np.maximum(np.abs(x)-.72, 0), np.maximum(np.abs(y)-.72, 0))-.24, 0); plate = np.clip(1-r0/.012, 0, 1); num = word(P['number'], 384, 384, .66, .12); r = cell('number'); ring = np.clip((np.maximum(np.hypot(np.maximum(np.abs(x)-.72, 0), np.maximum(np.abs(y)-.72, 0))-.19, 0))/.012, 0, 1); px[r][..., :3] = (np.array([.85, .85, .84])*(1-num[..., None])+.012*num[..., None])*(1-ring[..., None])+np.array([.02, .02, .02])*ring[..., None]; px[r][..., 3] = plate
    white, black = (.86, .86, .85), (.012, .012, .013); ink = (.02, .022, .026) if dark else white
    for n, s, col, sp in (('orbane', 'ORBANE', ink, 1.05), ('halverk', 'HALVERK', ink, 1.), ('tessaro', 'TESSARO', (.75, .33, .01), 1.05), ('torvani', 'TORVANI CORSA', white, 1.12), ('nyvel', 'NYVEL', ink, 1.1), ('wide', 'TORVANI  OSTRA GT', white, 1.25)): u0, v0, u1, v1 = CELLS[n]; put(n, col, word(s, round((u1-u0)*W), round((v1-v0)*H), .82, .20, sp))
    r = cell('class_'); t = word('GT', 160, 100, .62, .1); px[r][..., :3] = np.array([.55, .008, .010])*(1-t[..., None])+np.array(white)*t[..., None]; px[r][..., 3] = 1
    yy, xx = np.meshgrid(np.linspace(0, 1, 80), np.linspace(0, 1, 80), indexing='ij'); put('tow', (.6, .01, .01), np.clip((.48-np.abs(xx-.5)-.9*(.75-yy))*40, 0, 1)*(yy < .82)*(yy > .1)); yy, xx = np.meshgrid(np.linspace(0, 1, 100), np.linspace(0, 1, 210), indexing='ij'); put('bars', white, (((xx*3.0+yy*.8) % 1) < .55).astype(float)*np.clip((1-np.abs(xx-.5)*2)*30, 0, 1))
    put('red', (.50, .006, .008), 1); put('white', white, 1); put('dark', black, 1); return px
