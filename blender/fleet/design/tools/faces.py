"""python faces.py: FACES.svg/.png, front and tail of all 74 cars, one row block per maker, in order of year, one scale."""
from lineup import *
MK = ['auvrel', 'shirogane', 'reinhalt', 'torvani', 'wrenfield', 'stallard', 'norrvik', 'barrimal', 'zelenka', 'daon']; K = 95; cw = 2.35*K; o = []; y = 50; most = max(sum(G[i]['maker'] == m for i in D) for m in MK)
for m in MK:
    ids = sorted([i for i in D if G[i]['maker'] == m], key=lambda i: G[i]['year']); o.append(f'<text x="20" y="{y+14}" font-family="Helvetica" font-size="17" font-weight="bold" fill="#16181b">{m.capitalize()}</text>')
    for k, i in enumerate(ids):
        s = Car(G[i], D[i]); x = 20+cw*(k+.5)
        for r in (0, 1): P = Pic(x, y+30+1.72*K*(r+1), K, D[i].get('paint') or G[i]['colors'][0]); end(P, s, bool(r)); o += P.o
        o.append(f'<text x="{x:.0f}" y="{y+30+3.72*K:.0f}" text-anchor="middle" font-family="Helvetica" font-size="11" fill="#3a3f44">{make.esc(G[i]["name"])} {G[i]["year"]}</text>')
    y += 30+4.0*K
W, H = 40+cw*most, y; f = f'{make.OUT}/../FACES'; open(f+'.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" height="{H:.0f}" viewBox="0 0 {W:.0f} {H:.0f}"><rect width="{W:.0f}" height="{H:.0f}" fill="#f6f5f1"/><text x="20" y="32" font-family="Helvetica" font-size="20" font-weight="bold" fill="#16181b">Faces and tails by maker, in order of year, one scale</text>'+''.join(o)+'</svg>'); subprocess.run(['sips', '-s', 'format', 'png', f+'.svg', '--out', f+'.png'], capture_output=True)
