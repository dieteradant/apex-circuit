"""Sheets: python make.py [body ...]; every body on one sheet with all its cars, four views each at one scale. SVG first, then a PNG made by macOS sips."""
import sys, os, subprocess, importlib, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draw import *; from views import *; import fleet
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sheets'); G = game(); D = fleet.D; B = fleet.BODIES
def esc(t): return t.replace('&', '&amp;').replace('<', '&lt;')
def png(name, w=None): subprocess.run(['sips', '-s', 'format', 'png', f'{OUT}/{name}.svg', '--out', f'{OUT}/{name}.png'], capture_output=True)
def block(o, s, y, K=300, title='', note='', dim=True, ghost=None):
    """four views of one car; returns the height used"""
    col = s.d.get('paint') or s.g['colors'][0]; top = 82; x0 = 130+(-s.x0)*K; yg = y+top+1.62*K+(s.d.get('tallup', 0))*K; xe = 130+4.95*K+1.20*K; pics = []
    P = Pic(x0, yg, K, col); side(P, s); dims(P, s) if dim else 0; ghost and ghost(P, s, 'side'); Q = Pic(xe, yg, K, col); end(Q, s, False); endims(Q, s, False); ghost and ghost(Q, s, 'front'); y2 = yg+.36*K+1.22*K; R = Pic(x0, y2, K, col); plan(R, s); ghost and ghost(R, s, 'plan'); T = Pic(xe, yg+.50*K+1.62*K, K, col); end(T, s, True); endims(T, s, True)
    g = s.g; o.append(f'<text x="40" y="{y+34}" font-family="Helvetica" font-size="25" font-weight="bold" fill="#16181b">{esc(g["name"])}</text><text x="40" y="{y+58}" font-family="Helvetica" font-size="16" fill="#555b61">{g["maker"]}  {g["year"]}  {g["cls"]}  {g["drive"]} {g["engine"]}  {g["id"]}</text>')
    for p in (P, Q, R, T): o += p.o
    m = measures(s); t = [f'overhang front {m["front"]*100:.0f} %, rear {m["rear"]*100:.0f} %', f'wheel / height {m["wheel"]*100:.0f} %', f'screen {m["screen"]:.0f} deg from upright', f'axle to cowl {m["dash"]:.2f} m', f'glass {m["glass"]*100:.0f} % of height', f'body side / wheel {m["body"]:.2f}', f'tyre {int(s.tw*1000)} on {s.d.get("rd", 16)} in, radius {s.R:.3f}']+list(s.d.get('notes', []))
    for i, q in enumerate(t): o.append(f'<text x="{xe+1.28*K}" y="{y+110+i*23}" font-family="Helvetica" font-size="16" fill="#333">{esc(q)}</text>')
    return yg+.36*K+2.40*K-y
def sheet(b, K=300):
    o = []; y = 50; ids = B[b]['cars']
    for i in ids: y += block(o, Car(G[i], D[i]), y, K, ghost=GHOST)
    W = 130+4.95*K+2.48*K+310; h = y+20; svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" height="{h:.0f}" viewBox="0 0 {W:.0f} {h:.0f}"><rect width="{W:.0f}" height="{h:.0f}" fill="#f6f5f1"/><text x="40" y="36" font-family="Helvetica" font-size="20" fill="#8a2f1b">BODY {b}: {esc(B[b]["title"])}</text>'+'\n'.join(o)+'</svg>'; open(f'{OUT}/{b}.svg', 'w').write(svg); png(b)
GHOST = None
if __name__ == '__main__':
    for b in (sys.argv[1:] or [k for k in B if all(i in D for i in B[k]['cars'])]): sheet(b); print(b)
