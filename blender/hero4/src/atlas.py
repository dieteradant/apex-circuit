"""One sheet for the painted skin, shared by all levels of detail: straight projections of the car (top, both sides, nose, tail), so a place on the car has the same place in the picture whatever the mesh."""
import numpy as np
from params import WB, SPEC, P; C_ = P['kind'] == 'coupe'
S = 5.66   # metres across the sheet
L0, H0 = -1.12, .09; WL, WH = SPEC['wing'][0]-.065, SPEC['wing'][1]-.165   # corner of the wing plates
# chart: origin in the sheet, then u and v as (axis, sign, offset) of car space (x, l, h)
CH = dict(top=((.02, .02), (1, 1, -L0), (0, 1, 1.06)), left=((.02, 2.17), (1, 1, -L0), (2, 1, -H0)), right=((.02, 3.32), (1, 1, -L0), (2, 1, -H0)), nose=((.02, 4.47), (0, 1, 1.06), (2, 1, -H0)), tail=((2.17, 4.47), (0, 1, 1.06), (2, 1, -H0)), infront=((4.32, 4.47), (3, 1, -.77), (2, 1, -H0)), inrear=((4.63, 4.47), (3, 1, -.77), (2, 1, -H0)),
  plate0=((.02, 5.36), (1, 1, -WL), (2, 1, -WH)), plate1=((.53, 5.36), (1, 1, -WL), (2, 1, -WH)), plate2=((1.04, 5.36), (1, 1, -WL), (2, 1, -WH)), plate3=((1.55, 5.36), (1, 1, -WL), (2, 1, -WH)), mir0=((2.06, 5.36), (0, 1, -.83), (2, 1, -.85)), mir1=((2.33, 5.36), (0, 1, 1.09), (2, 1, -.85)), pane=((4.82, .02), (1, 1, -.90 if C_ else -.24), (0, 1, 1.06)), pane0=((4.82, 2.19), (2, 1, -.74), (1, 1, -1.12 if C_ else -.70)), pane1=((5.24, 2.19), (2, 1, -.74), (1, 1, -1.12 if C_ else -.70)), swatch=((2.62, 5.38), None, None), wheelf=((2.80, 5.36), None, None), wheelr=((3.08, 5.36), None, None))
NAMES = list(CH); ID = {k: i for i, k in enumerate(NAMES)}
PLATE = None
def place(ch, V, shift=None):
    """sheet position (metres) of points in the charts ch"""
    q = np.stack([V[:, 0], V[:, 1]+WB/2, V[:, 2], np.abs(V[:, 0])], 1); uv = np.zeros((len(V), 2))
    for k, (o, a, b) in CH.items():
        m = ch == ID[k]
        if not m.any(): continue
        uv[m] = np.array(o)+(.05 if a is None else np.stack([a[1]*q[m, a[0]]+a[2], b[1]*q[m, b[0]]+b[2]], 1))
    return uv
def charts(name, V, N, T, src, plate=PLATE):
    """chart of every triangle and the vertex whose place it takes"""
    n = len(V); src = np.arange(n) if src is None else src; ns = int(np.flatnonzero(src != np.arange(n))[0]) if (src != np.arange(n)).any() else n; m = N[T].sum(1); c = V[T].mean(1); l = c[:, 1]+WB/2; a = np.abs(m); ch = np.zeros(len(T), int)
    if name == 'wing_plate': ch = np.where(a[:, 0] > a[:, 1]+a[:, 2], np.where(c[:, 0] > 0, np.where(m[:, 0] > 0, ID['plate0'], ID['plate1']), np.where(m[:, 0] < 0, ID['plate2'], ID['plate3'])), ID['swatch']); return ch, src
    if name == 'screen_border': return np.full(len(T), ID['pane']), src   # the print of the panes lies 2 mm under the skin and would share texels with it: own places
    if name == 'side_border': return np.where(c[:, 0] > 0, ID['pane0'], ID['pane1']), src
    if name.startswith('mirror'): return np.where(c[:, 0] > 0, ID['mir0'], ID['mir1']), src
    k = a.argmax(1); ch = np.where(k == 0, np.where(c[:, 0] > 0, ID['left'], ID['right']), ID['top']); y = k == 1; ch[y] = np.where(m[y, 1] < 0, np.where(l[y] < .3, ID['nose'], ID['infront']), np.where(l[y] > 2.75, ID['tail'], ID['inrear'])); ch[(k == 2) & (m[:, 2] < 0)] = ID['swatch']
    fold = (T >= ns).any(1)
    if fold.any(): vc = np.full(n, -1); vc[T[~fold].ravel()] = np.repeat(ch[~fold], 3); f = np.flatnonzero(fold); own = vc[src[T[f]]]; ch[f] = np.where((own >= 0).any(1), own.max(1), ch[f])
    return ch, src
def unwrap(V, N, T, src, ch):
    """vertices split where charts meet; sheet coordinates 0..1"""
    key = T*32+ch[:, None]; u, inv = np.unique(key, return_inverse=True); v, c = u//32, u % 32; uv = place(c, V[src[v]])/S; return v, inv.reshape(-1, 3), uv
