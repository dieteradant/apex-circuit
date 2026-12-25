"""Makes packFleet.ts out of the game's own scripts/packCars.ts: the same program with the few additions the road cars need. Run again when the game's packer changes.
python3 pack/make.py [folder of the game]"""
import sys, os; D = os.path.dirname(os.path.abspath(__file__)); G = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else D+'/../../w9'); s = open(G+'/scripts/packCars.ts').read()
def sub(a, b, n=1):
    global s; assert s.count(a) >= 1, 'not found: '+a[:70]; s = s.replace(a, b)
sub("'../src/render/carFile'", f"'{G}/src/render/carFile'"); sub("'../src/render/carMesh'", f"'{G}/src/render/carMesh'")
exec(open(D+'/../src/mats.py').read().split('JOIN = {')[0].split('def paint')[0].split("PAL = dict(")[0].split('import os')[0] or '')
ns = {}; src = open(D+'/../src/mats.py').read(); exec('PAL'+src.split('\nPAL')[1].split('\nJOIN')[0], ns); P = ns['PAL']
a = s.index("const PAL: Record"); b = s.index("\n", a); s = s[:a]+"const PAL: Record<string, string[]> = { "+', '.join(f"{k}: [{', '.join(repr(n) for n in v)}]" for k, v in P.items())+" };"+s[b:]
# plates: place and lean of both plates come with the file (node car, extras.facts); marks of the driver are their own group; red and smoked covers
sub("const KIND: Record<string, { plate: number }>", "type Facts = { plates?: Record<string, { at: number[]; normal: number[]; size: number[] }> };\nconst KIND: Record<string, { plate: number }>")
sub("for (const i of j.scenes[j.scene ?? 0].nodes) walk(i, same, same); return out;", "for (const i of j.scenes[j.scene ?? 0].nodes) walk(i, same, same); const car = j.nodes.find((n: { extras?: { facts?: string } }) => n.extras?.facts); (out as Source & { car?: Facts }).car = car ? JSON.parse(car.extras.facts) : {}; for (const t of out.tris) { if (t.group === 'driver') t.group = 'interior'; } out.tris = out.tris.filter((t) => t.group !== 'plate'); return out;")
sub("if (p.mat === 'glass' || p.mat === 'lens') {", "if (p.group === 'badge') { o.badge.push(...p.tris); continue; }\n    if (['glass', 'lens', 'redglass', 'smoke'].includes(p.mat)) {")
sub("red = p.mat === 'lens' && p.mid[2] < 0;", "red = p.mat === 'redglass', smoke = p.mat === 'smoke';")
sub("red ? [0.3, 0.3, 0.3] : [0.9, 0.92, 0.94]", "red ? [0.3, 0.02, 0.016] : smoke ? [0.12, 0.12, 0.125] : [0.9, 0.92, 0.94]")
sub("what === 'soot' && p.mid[2] < -1.5 && side", "what === 'soot' && p.group === 'body' && p.mid[2] < -1.5 && p.mid[1] < 0.5 && side")
sub("if (t.mat === 'rim')", "if (t.mat === 'rim' || t.key === 'metal:9' || t.key === 'metal:10' || t.key === 'metal:11' || t.key === 'metal:3')")
a = s.index("  const plate = (tris: Tri[]): Tri[] => {"); b = s.index("\n", a); s = s[:a]+"""  const facts = (near as Source & { car?: Facts }).car ?? {}, plate = (tris: Tri[]): Tri[] => { void tris; void KIND; const o: Tri[] = []; for (const f of Object.values(facts.plates ?? {})) { const [x0, y0, z0] = f.at, n: V3 = [f.normal[0], f.normal[2], -f.normal[1]], s = Math.sign(n[2]) || 1, w = f.size[0] / 2, h = f.size[1] / 2, r: V3 = [s, 0, 0], u: V3 = [n[1] * r[2] - n[2] * r[1], n[2] * r[0] - n[0] * r[2], n[0] * r[1] - n[1] * r[0]], [a, b, c, d] = OWN.plate, C = (i: number, k: number, U: number, V: number): Corner => ({ p: [0, 1, 2].map((q) => [x0, z0, -y0][q] + r[q] * w * i + u[q] * h * k + n[q] * 0.0025) as V3, n, uv: [U, V], ao: 0.9, c: [1, 1, 1], r: 0.45, m: 0, glow: Glow.plate, tex: TEX.own }), q = [C(-1, -1, a, d), C(1, -1, c, d), C(1, 1, c, b), C(-1, 1, a, b)]; for (const k of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) o.push({ c: k as Tri['c'], mat: 'plate', key: 'plate', group: 'body', part: 0 }); } return o; };"""+s[b:]
sub("t.mat === 'lens' ? [0.03, 0.032, 0.035]", "t.mat === 'lens' ? [0.03, 0.032, 0.035] : t.mat === 'redglass' ? [0.12, 0.004, 0.004]")
a = s.index("await MeshoptEncoder.ready;"); s = s[:a]+"""await MeshoptEncoder.ready; await MeshoptSimplifier.ready; const [dir, to, ...want] = process.argv.slice(2);
for (const k of want) { console.log(k); await pack(dir, k, to); }
"""
s = s.replace('// Usage: node_modules/.bin/tsx scripts/packCars.ts <folder with', '// Made by make.py out of the file of that name in the game; do not edit.\n// Usage: node_modules/.bin/tsx pack/packFleet.ts <folder> <target folder> <car id> …   <folder with'); open(D+'/packFleet.ts', 'w').write(s); print('packFleet.ts', len(s))
