"""All 74 side silhouettes at one scale on one sheet: python lineup.py. One colour, only the wheels cut out."""
import sys, os, subprocess; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draw import *; from views import *; import fleet, make
G = game(); D = fleet.D; B = fleet.BODIES; K = 100; cols = 8; cw = 5.25*K; ch = 2.05*K
def sheet(name, items, title, cols=cols, label=lambda b, i: (G[i]['name'], f'{G[i]["year"]}  {G[i]["cls"]}  body {b}')):
    o = []; n = len(items); W = cols*cw+60; H = 90+-(-n//cols)*ch
    for k, (b, i) in enumerate(items):
        s = Car(G[i], D[i]); x, y = 45+(k % cols)*cw, 90+(k//cols)*ch; P = Pic(x+(1.2)*K, y+1.45*K, K, '#23272b'); side(P, s, True); P.line([(s.x0-.1, 0), (s.x1+.1, 0)], '#a6abaf', 1.2); o += P.o; a, c = label(b, i)
        o.append(f'<text x="{x+.0}" y="{y+1.45*K+22:.0f}" font-family="Helvetica" font-size="15" font-weight="bold" fill="#16181b">{make.esc(a)}</text><text x="{x}" y="{y+1.45*K+39:.0f}" font-family="Helvetica" font-size="12" fill="#666c72">{make.esc(c)}</text>')
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" height="{H:.0f}" viewBox="0 0 {W:.0f} {H:.0f}"><rect width="{W:.0f}" height="{H:.0f}" fill="#f6f5f1"/><text x="45" y="45" font-family="Helvetica" font-size="24" font-weight="bold" fill="#16181b">{title}</text>'+''.join(o)+'</svg>'
    open(f'{make.OUT}/../{name}.svg', 'w').write(svg); subprocess.run(['sips', '-s', 'format', 'png', f'{make.OUT}/../{name}.svg', '--out', f'{make.OUT}/../{name}.png'], capture_output=True)
if __name__ == '__main__':
    every = sorted([(b, i) for b in B for i in B[b]['cars']], key=lambda q: G[q[1]]['year']); sheet('SILHOUETTES-74-cars', every, '74 cars, side view, one scale, in order of year')
    sheet('SILHOUETTES-bodies', sorted([(b, B[b]['cars'][0]) for b in B], key=lambda q: G[q[1]]['year']), f'{len(B)} Blender bodies, one car of each, one scale, in order of year', label=lambda b, i: (b, ', '.join(G[c]['name'] for c in B[b]['cars'])[:64]))
