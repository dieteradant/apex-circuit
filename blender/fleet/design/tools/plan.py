"""python plan.py: PLAN.txt (which body each car wears, build order, what sharing cars change), PARTS-MISSING.txt (from the MISSING lists of cars/*.py), CHECKS.txt (proportions against ranges)."""
import json, os, sys, math, collections; H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
from draw import *; from views import measures; import fleet; G = game(); D = fleet.D; B = fleet.BODIES; O = H+'/..'
CH = {  # what an artist must hit, in one line
'rh-saloon88': 'Upright and square, thin pillars, tall glass; square flares set on, not blended; four round lamps in a black band; tray wing on a short boot.',
'saloon04': 'Long wheelbase, short front overhang, wheels set wide; roof arc falls into a short high boot; flank line through the handles.',
'saloon83': 'A brick: nearly level bonnet and boot, upright back window, big bumpers, six side windows.',
'saloon01': 'Cab further forward, longer nose overhang, high short tail; shoulder shelf under the glass.',
'zl-rear83': 'Closed slatted nose, short bonnet, long tail with air slots, engine behind the rear axle; narrow, tall, chrome bumpers.',
'nv-ev21': 'Cab forward, long wheelbase, flat floor, closed upright face, almost no gaps; long roof with a sharp cut-off tail.',
'tsubame87': 'Small, low, crisp; two-tone lower flank, thin pillars, hatch glass that runs to a small lip.',
'soft93': 'No straight line on it: low nose, rounded cabin set back, short high tail.',
'gt07': 'Front wheel far forward, very long bonnet, small cabin over the rear axle, strong rear wing.',
'ev-cross22': 'Tall sill and dark lower body, big wheels, coupe roof on a high flank, light line across the car.',
'skagen72': 'Upright chrome face, long level bonnet, fastback with a thick pillar and a ribbed round-lamp tail.',
'taeyang18': 'Very low long roof, short deck, wide hips, four doors that read as two.',
'hatch87': 'Box on wheels: upright tail, thick C pillar, thin black arches, two or four plain lamps.',
'hatch02': 'Round loaf, wheels at the corners, big lamps, high tail lamps.',
'hatch19': 'Wide and tucked, rising belt, thick C pillar, roof spoiler; the modeller owns the Trophee.',
'glace18': 'The 2019 hatch widened by set-on arches, roof scoop, big plate wing, lamp pod possible.',
'city95': 'Tiny bonnet, tall cabin, one-box line or honest little hatch, small wheels.',
'finch65': 'Ten-inch wheels at the corners, outside seams, upright round grille, enormous glass for its size.',
'kei98': 'A cube: vertical back, bonnet as short as a shoe box, slab sides, small wheels.',
'ev-small22': 'Cab forward and tall, clean closed nose, two-tone roof, wheels at the corners.',
'estate95': 'Long level roof, thin pillars, upright tailgate, long side glass to the end.',
'n1-95': 'The 1995 estate lowered onto big race wheels, box arches, front splitter; roof stays full length.',
'estate17': 'Low long roof with a fast tailgate, sharp folded flank, black roof rail and spoiler.',
'coupe99': 'Square shoulders, long front, short deck, big wing; bulging arches with an edge.',
'raiden11': 'Blocky, high-waisted, slab bumper corners, stepped pillar, big wing.',
'gt-front17': 'Extreme long bonnet, cabin far back, air channels in the flank.',
'cigale71': 'Very low, tiny, faired lamps, cabin in the middle, long sloping tail. The modeller draws his own.',
'elf73': 'Upright round lamps in black pods on front wings that stand above the lid; roof runs in one arc to the tail; tray spoiler.',
'elf12': 'The same arc, wider and smoother; the front wing crests stay above the lid; light strip at the back.',
'merlin63': 'Bonnet is half the car; small upright cabin; oval mouth; tail tapers in plan and side view; wire wheels.',
'velina67': 'Boat tail, low round nose, thin chrome bumpers, upright little screen.',
'kaze94': 'Soap bar with a waist, pop-up lamps, small oval mouth, short overhangs.',
'linnet96': 'Short, mid-engined, wing crests over low bonnet, side intake, round lamps.',
'linnet12': 'Linnet with deeper mouths, black screen surround, roll hoop and clip-on wing.',
'midget16': 'Toy-sized mid-engined wedge with an upright cabin, short tail, large wheels for its size.',
'rattler96': 'Endless bonnet, cockpit on the rear axle, side pipes, low cut-down screen, no roof.',
'saetta78': 'Wedge in one line from bumper to roof, buttresses, slats, pop-up lamps.',
'wedge90': 'As wide as a truck and knee high: screen in line with the bonnet, big side boxes, square wheel openings.',
'falchetto10': 'Low nose between wing crests, cabin forward, hips over the rear wheel, glass engine lid.',
'mid19': 'Cab pushed forward, teardrop glass, hollow door that feeds the side intake, thin tail lamps.',
'vidar16': 'One-piece visor screen to the doors, bubble roof, huge hips, floating tail with one ring lamp.',
'muscle70': 'Long bonnet, short deck, coke-bottle flank, recessed full-width face, thick pillar.',
'muscle17': 'The 1970 idea with slab sides, high belt, small glass, big wheels.',
'elf-pokal19': 'Elf S widened by box arches, louvres over the front wheels, wing on two feet from above.',
'gtr-front17': 'Road coupe on the ground: wide arches, splitter to the ground, louvres, plate wing at roof height.',
'ostra16': 'Falchetto dressed for endurance: big side boxes, flat splitter, wing, tall diffuser.',
'thousand18': 'Saloon silhouette kept, wheels pushed out, deep splitter, tall end-plate wing.',
'p5-71': 'Four wing crests with a bubble between, chopped tail, very low nose, large rear wheels.',
'wr9-88': 'Ground-hugging tongue nose, bubble canopy far forward, long flat tail with full-width low wing.',
'lmp03': 'Open pod between four free crests, roll hoop, engine spine, plate wing with big end plates.',
'volta24': 'Closed pod, fin from roof to wing, light line across a slim nose, smooth covered flanks.'}
DF = {
'saloon04': 'R35: twin round-ended lamps, split slots, L-shaped block tails, shortest. R50: +.21 m, wider arches, four pipes, side vent, V10 bonnet bulge. Larrikin SS: another nose and tail outline, lower wide mouth with wave bar, wrap lamps, step tails, boot spoiler.',
'saloon83': '24 Turbo: upright bars grille, single square lamps, rubber bumpers, steel-look wheels, tall stacked tails. Larrikin V8: slanted nose without upright grille, wrap lamps, mouth low in the bumper, bonnet scoop, box flares, tall boot wing, longer dash to axle.',
'saloon01': 'Fjell RX: upright bars grille, square lamps, bonnet scoop, big wing, wide flares, L tails. Oktan: slat grille with drop-shaped nose, faceted round lamps, down-pointing tails, plain boot.',
'soft93': 'Hibari R: pop-up lamps, black band, one ring tail each side, wing, rear drive with long dash to axle. Hwasal: fixed bar lamps with a peak, front drive so cab .26 m forward, longer front overhang, ducktail.',
'gt07': 'Peregrine: almond mouth, round lamps, stacked round tails, soft crest line. Meridian C: full-width low mouth, hidden-lamp look, slat tails in steps, hip kick-up, pointed nose.',
'ev-cross22': 'Dynamo: false full-width black panel, slat tails, muscular hips. Bitgoe: slim dark band with one peaked light line from side to side, front and rear, flat lower bumper shield, shorter roof spoiler.',
'hatch87': 'Kompakt i: four round lamps in a black slot band, red line, upright tail. Mistral 16S: three-cornered lamps, body-colour bumpers, softer corners, sloping tail glass.',
'hatch02': 'Lutin RS: big corner lamps, wide hips, roof spoiler. Skink: sloping mouth, wrap lamps, lower roof. Nabi: .3 m shorter, taller, small wheels, plain steel covers.',
'hatch19': 'Geum N: bar lamps, low-set trapezoid mouth, peaked door crease, red lip. Mistral Trophee: the modeller\'s own numbers in src/cars.',
'city95': 'Piaf: one-box line, round friendly face, short tail. Mravenec: longer bonnet, slat grille, honest two-box with upright tail.',
'ev-small22': 'Nabi E: short, tall, two lying lamps joined by a thin peaked line, dark roof. Eclat: wider, longer bonnet, chevron light line, larger wheels.',
'estate95': 'R27: split slots, twin lamps, soft shoulder, low nose. 85 R: upright bars, square lamps, tails all the way up the D pillar, straight shoulder.',
'coupe99': 'Tsubame Spec-S: smaller, thinner pillars, triple small lamps, low wing. Raiden GT: box lamps, deep mouth, ring tails in pairs, tall wing, wider rear arch.',
'wedge90': 'Tempesta: periscope roof ducts, side boxes, end-to-end tail bar with half moons, .345 rear wheels, wing. Drak: narrower, slatted tail, triangular tail lamps, no wing, smoother flank.',
'mid19': 'Osprey: round lamps in deep teardrops, plain tail with thin round pair, no roof duct. Aurora: eyebrow lamps, roof duct with spine, half-moon tails, longer tail.',
'muscle70': 'Drover 302: sunk single lamps, slat tails, stripes, lip and chin spoiler. 428: four lamps, scoop, tall wing, longer nose. Goanna: another nose line, wave grille, longer wheelbase, shaker, softer hip, shorter bonnet.',
'muscle17': 'Drover GT: single bonnet vents, small lip. Hellion: longer wheelbase, set-on arches, box scoop, ribbed bumper, wider wheels.',
'gtr-front17': 'Three different road noses, roofs and tails on one race kit (splitter, louvres, wing, diffuser). Raiden LM keeps the notch and rings, Peregrine GTE the round lamps and shield, Meridian C-R the point and the slats.',
'lmp03': 'RL-2: four lamps in two pods, split nose, two hoops. ZP-1: round lamps, drop nose, shorter, one hoop, smaller wheels.'}
MERGE = ['elf-pokal19 into elf12', 'thousand18 into saloon04', 'n1-95 into estate95', 'glace18 into hatch19', 'ostra16 into falchetto10', 'linnet12 into linnet96', 'raiden11 into coupe99 (era differs by 12 years, weaker)', 'gtr-front17 split over raiden11, gt07 (no body of its own)', 'kaze94 into velina67 layout (weak, era differs)', 'ev-small22 into ev-cross22 (weak, size differs)', 'estate17 into taeyang18 with another roof (weak)', 'elf12 into elf73 (weak, era differs)', 'wr9-88 and volta24 into one closed prototype (weak, era differs)', 'nv-ev21 into saloon01 (weak, era differs)', 'saetta78 into wedge90 (weak, size differs)']
DER = {'elf-pokal19': 'elf12', 'thousand18': 'saloon04', 'n1-95': 'estate95', 'glace18': 'hatch19', 'ostra16': 'falchetto10', 'linnet12': 'linnet96', 'gtr-front17': 'raiden11, gt07', 'elf12': 'elf73', 'gt-front17': 'gt07 layout', 'raiden11': 'coupe99 layout'}
ORDER = [('wave 1, most of the grid: saloons, fastbacks, hatches', ['saloon04', 'saloon01', 'saloon83', 'rh-saloon88', 'hatch19', 'hatch87', 'hatch02', 'gt07', 'soft93', 'taeyang18', 'ev-cross22', 'tsubame87', 'skagen72', 'zl-rear83', 'nv-ev21']),
 ('wave 2, coupes, muscle, small cars and estates', ['coupe99', 'muscle70', 'muscle17', 'estate95', 'estate17', 'city95', 'ev-small22', 'finch65', 'kei98', 'raiden11', 'elf73', 'elf12', 'cigale71', 'merlin63']),
 ('wave 3, mid-engined and open cars (need kit work first: open cockpit, engine lid, low bonnet)', ['falchetto10', 'mid19', 'wedge90', 'saetta78', 'vidar16', 'gt-front17', 'kaze94', 'linnet96', 'linnet12', 'velina67', 'midget16', 'rattler96']),
 ('wave 4, race cars (after their road car; race parts from src/race)', ['glace18', 'n1-95', 'thousand18', 'elf-pokal19', 'gtr-front17', 'ostra16', 'p5-71', 'wr9-88', 'lmp03', 'volta24'])]
done = [b for _, l in ORDER for b in l]; assert sorted(done) == sorted(B) and set(CH) == set(B), (set(B)^set(done), set(B)^set(CH)); assert all((len(v['cars']) > 1) == (b in DF) for b, v in B.items()), [b for b, v in B.items() if (len(v['cars']) > 1) != (b in DF)]
# ranges from general knowledge of real cars, not looked up in a source: (test on car, name, front overhang/L, wheel/height, screen from the vertical, height/length as L/H, wheelbase/L)
def group(i, b):
    g = G[i]; y, c, t = g['year'], g['cls'], b
    if t in ('p5-71', 'wr9-88', 'lmp03', 'volta24'): return 'sports prototype', (.18, .26), (.58, .74), (52, 72), (3.9, 5.0), (.54, .62)
    if t in ('saetta78', 'wedge90', 'falchetto10', 'mid19', 'vidar16', 'ostra16'): return 'mid-engined berlinetta', (.19, .26), (.54, .65), (62, 73), (3.5, 4.1), (.54, .62)
    if t in ('kei98', 'finch65'): return 'tiny box', (.12, .20), (.33, .42), (38, 52), (2.1, 2.5), (.64, .74)
    if t in ('city95',) or i == 'daon-nabi' or i == 'daon-nabi-e': return 'city car', (.14, .21), (.36, .43), (50, 66), (2.2, 2.8), (.62, .73)
    if t in ('hatch87', 'hatch02', 'hatch19', 'glace18', 'ev-small22'): return 'hatch', (.18, .23), (.39, .49), (52, 68), (2.5, 3.3), (.60, .66)
    if t in ('estate95', 'n1-95', 'estate17'): return 'estate', (.17, .21), (.42, .49), (53, 68), (3.0, 3.6), (.56, .62)
    if t == 'ev-cross22': return 'electric crossover', (.16, .20), (.43, .50), (58, 68), (2.8, 3.2), (.61, .65)
    if t in ('muscle70', 'muscle17', 'gt07', 'gt-front17', 'merlin63', 'skagen72') : return 'long-bonnet coupe', (.16, .23), (.47, .57), (50, 67), (3.3, 3.85), (.54, .62)
    if t in ('gtr-front17', 'elf-pokal19', 'thousand18'): return 'GT and touring racer', (.18, .24), (.51, .60), (58, 68), (3.5, 3.95), (.53, .61)
    if D[i].get('open'): return 'open two-seater', (.16, .23), (.45, .61), (36, 58), (2.8, 4.0), (.54, .68)
    if t in ('elf73', 'elf12', 'cigale71'): return 'rear-engined coupe', (.19, .24), (.46, .55), (52, 65), (3.1, 3.55), (.53, .57)
    if t in ('coupe99', 'raiden11', 'soft93', 'tsubame87'): return 'coupe', (.17, .23), (.42, .53), (54, 67), (3.1, 3.6), (.55, .61)
    return ('saloon to 1995', (.15, .20), (.41, .48), (48, 60), (3.0, 3.5), (.55, .61)) if y < 1996 else ('saloon from 1996', (.16, .21), (.43, .50), (57, 70), (3.0, 3.55), (.55, .62))
rows = []; out = 0
for b, v in B.items():
    for i in v['cars']:
        s = Car(G[i], D[i]); m = measures(s); n, *R = group(i, b); V = [m['front'], m['wheel'], m['screen'], m['long'], m['base']]; T = []
        for x, (a, c), f in zip(V, R, ('%.3f', '%.3f', '%.0f', '%.2f', '%.3f')): bad = not a-1e-3 <= x <= c+1e-3; out += bad; T.append(((f+'%s') % (x, '*' if bad else '')).ljust(8))
        rows.append((n, i, G[i]['year'], T, m['dash'], m['glass']))
rows.sort(key=lambda r: (r[0], r[2])); t = 'PROPORTIONS of the 74 drawings against ranges for real cars of the class and decade\nThe ranges come from general knowledge of such cars; they were not looked up, and they were written down after the drawings were measured, so "no star" is a plausibility check and not a proof. A star marks a value outside. Length, width, height, wheelbase and wheel size are the game data and were not changed.\nfront = front overhang / length, wheel = tyre diameter / height, screen = angle from the vertical in degrees, L/H = length / height, base = wheelbase / length, dash = windscreen foot behind the front axle in m, glass = glass height / height.\n\n'+'class                   car                           year front   wheel   screen  L/H     base    dash  glass\n'
for r in rows: t += f'{r[0]:<23} {r[1]:<29} {r[2]} {"".join(r[3])}{r[4]:5.2f}  {r[5]:.2f}\n'
open(O+'/CHECKS.txt', 'w').write(t+f'\nvalues outside: {out}\n'); print('outside', out)
t = f'PLAN: 74 cars on {len(B)} bodies\n\nThe aim was 30 to 36. It is {len(B)} because no body may serve two eras or two classes. {len(DER)} of them are derived from another body (marked), so about {len(B)-len(DER)} have to be modelled from the start. In the new kit a body is one parameter file, so a derived one is a day of dressing, not a new model.\nFor every car: sheet sheets/<body>.png and .svg, starting numbers cars/<id>.py (copy to src/cars). Language of the makers: LANGUAGE.txt. Parts the kit lacks: PARTS-MISSING.txt.\nThe modeller owns auvrel-mistral-trophee and auvrel-cigale-1600: the files with these names here are stand-ins, do not copy them.\n'
t = t.replace('a derived one is a day of dressing, not a new model', 'a derived one is mostly dressing')
for n, (w, l) in enumerate(ORDER):
    t += f'\n\n{w.upper()}\n'
    for b in l:
        v = B[b]; t += f"\n{b}  ({v['title']})"+(f'  derived from {DER[b]}' if b in DER else '')+'\n'
        for i in v['cars']: g = G[i]; t += f"  {i:<28} {g['year']}  {g['cls']:<13} {g['L']} x {g['W']} x {g['H']}, wheelbase {g['WB']}\n"
        t += f'  Must hit: {CH[b]}\n'+(f'  Differs: {DF[b]}\n' if b in DF else '')
t += '\n\nIF THERE ARE TOO MANY\nMerge in this order, each saves one body (15 merges give 36). The first six cost little, the ones marked weak break the rule of one era and one class per body:\n'+''.join(f'  {k+1}. {m}\n' for k, m in enumerate(MERGE)); open(O+'/PLAN.txt', 'w').write(t)
f = json.load(open(O+'/cars/fit.json')); own = {i: b for b, v in B.items() for i in v['cars']}; import re; K = collections.defaultdict(set)
for i, r in f.items():
    for m in r['miss']: K[re.sub(r"\s*[\(\[]?(?:front|rear|side) view.*|, (?:l|half width) .*|plan \[.*|: foot l.*|\(\d.*|\d+ mm wide ", ' ', re.sub(r'^\d+ ', '', m)).strip(' ,(')].add(i)
t = 'PARTS THE KIT DOES NOT HAVE YET, most needed first. The places and sizes stand in the MISSING list at the top of each cars/<id>.py.\nWritten against fleet/src as it was on 25 December 2026, 15:30.\n\n'
for k, v in sorted(K.items(), key=lambda q: -len(q[1])): t += f'{len(v):>2} cars  {k.replace(": endcreases, line in the", " (endcreases key of the kit, line given but not converted)").replace("arch,  with", "arch with").replace("line on the flank (chrome)", "chrome line on the flank").replace("part above the body:", "part above the body (hoop, headrest, fin, roof duct, lamp pod), material")}\n         bodies: {", ".join(sorted({own[i] for i in v}))}\n'
open(O+'/PARTS-MISSING.txt', 'w').write(t); print(len(K), 'kinds of parts')
json.dump([dict(body=b, title=v['title'], cars=v['cars'], char=CH[b], years=[G[i]['year'] for i in v['cars']]) for b, v in B.items()], open(O+'/look/bodies.json', 'w'), ensure_ascii=False)
