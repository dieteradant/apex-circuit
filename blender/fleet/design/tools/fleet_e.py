"""Second look at the faces and tails (after FACES.png): what did not follow the language or came too near to a real car is drawn again here."""
from math import *; from draw import bars; import fleet_d; D = fleet_d.D
def moon(w, h, r, m='red', k=1.): return (m, [(w-r*k, h)]+[(w-r*k*cos(pi*i/14), h-r*k*sin(pi*i/14)) for i in range(1, 14)]+[(w+r*k, h)], .0)
def arc(w, h, r, m='glow', t=.012): return (m, [(w-r*cos(pi*i/16), h-r*sin(pi*i/16)) for i in range(17)], -t)
RED = ('red', 'dred', 'glow', 'amber', 'rev', 'gloss')
def lamps(id, new, drop, side='rear'): D[id][side] = [q for q in D[id][side] if not drop(q)]+new
def lampy(q, w=.40):
    p = [q[1][0]] if not isinstance(q[1], list) else [a[0] for a in q[1]]; return q[0] in RED+('chrome',) and min(p) > w
# Torvani: a half moon hanging from the deck edge
for i in ('torvani-falchetto', 'torvani-falchetto-gtc'): lamps(i, [moon(.72, .862, .100), moon(.72, .862, .100, 'gloss', .52), arc(.72, .855, .076)], lampy)
lamps('torvani-imperatrice', [moon(.74, .912, .104), moon(.74, .912, .104, 'gloss', .52), arc(.74, .905, .079)], lampy)
lamps('torvani-aurora', [arc(.70, .845, .110, t=.018), arc(.70, .845, .066, 'red', .012)], lambda q: q[0] == 'glow')
lamps('torvani-velina-1600', [moon(.53, .622, .082, 'chrome'), moon(.53, .614, .068), ('amber', (.53, .590, .018))], lampy)
# Daon: no grille, a lying bar, the peak
for i in ('daon-taeyang-3-3t', 'daon-geum-n'): lamps(i, [], lambda q: q[0] == 'grille', 'front')
lamps('daon-hwasal-2-0', [('lamp', [(.40, .580), (.60, .560), (.80, .585), (.835, .640), (.74, .680), (.42, .650)], .022), ('bowl', [(.44, .590), (.565, .582), (.565, .645), (.44, .638)], .012), ('bowl', [(.60, .578), (.74, .585), (.74, .658), (.60, .650)], .012)], lambda q: q[0] in ('lamp', 'bowl'), 'front')
lamps('daon-hwasal-2-0', [('red', [(.40, .755), (.80, .760), (.83, .825), (.78, .850), (.40, .835)], .014), ('amber', [(.63, .768), (.785, .770), (.795, .802), (.63, .800)], .006), ('rev', [(.42, .767), (.52, .768), (.52, .798), (.42, .797)], .006)], lampy)
D['daon-bitgoe-e']['front'] = [('gloss', [(0, .655), (.955, .655), (.955, .785), (0, .785)], .008), ('drl', [(-.94, .725), (-.14, .725), (0, .768), (.14, .725), (.94, .725)], -.014), ('unit', [(.60, .672), (.735, .672), (.735, .698), (.60, .698)], .004), ('unit', [(.765, .672), (.90, .672), (.90, .698), (.765, .698)], .004)]+[q for q in D['daon-bitgoe-e']['front'] if q[0] in ('air', 'body', 'plate')]
D['daon-bitgoe-e']['rear'] = [('gloss', [(0, .905), (.95, .905), (.95, 1.035), (0, 1.035)], .008), ('glow', [(-.93, .980), (-.14, .980), (0, 1.020), (.14, .980), (.93, .980)], -.016), ('red', [(.60, .922), (.91, .922), (.91, .950), (.60, .950)], .004)]+[q for q in D['daon-bitgoe-e']['rear'] if q[0] in ('plate', 'black')]
D['daon-nabi-e']['front'] = [('gloss', [(.40, .690), (.745, .690), (.755, .790), (.40, .770)], .030), ('drl', [(-.735, .772), (-.12, .752), (0, .785), (.12, .752), (.735, .772)], -.010), ('unit', [(.45, .705), (.565, .705), (.565, .738), (.45, .738)], .010), ('unit', [(.60, .705), (.715, .705), (.715, .742), (.60, .742)], .010)]+[q for q in D['daon-nabi-e']['front'] if q[0] in ('air', 'plate')]
D['daon-nabi-e']['rear'] = [('gloss', [(.42, .850), (.745, .850), (.750, .950), (.42, .935)], .030), ('glow', [(-.735, .930), (-.12, .912), (0, .945), (.12, .912), (.735, .930)], -.012), ('red', [(.46, .865), (.71, .865), (.71, .892), (.46, .892)], .010)]+[q for q in D['daon-nabi-e']['rear'] if q[0] in ('plate', 'black')]
# Wrenfield: two round lamps, one above the other
for i in ('wrenfield-peregrine', 'wrenfield-peregrine-gte'): lamps(i, [('gloss', [(.655, .715), (.770, .715), (.800, .925), (.685, .925)], .045), ('red', (.735, .868, .044)), ('red', (.719, .772, .044)), ('rev', (.719, .772, .020)), ('amber', (.735, .868, .020))], lampy)
# Zelenka: triangles that point down
D['zelenka-drak']['rear'] = [('gloss', [(0, .60), (.90, .60), (.90, .765), (0, .765)], .010)]+bars(-.54, .54, .60, .765, 4, 'slat', .010)+[('red', [(.58, .750), (.885, .750), (.79, .618)], .004), ('amber', [(.68, .738), (.86, .738), (.845, .715), (.70, .715)], .0)]+[q for q in D['zelenka-drak']['rear'] if q[0] in ('plate', 'black', 'pipe')]
