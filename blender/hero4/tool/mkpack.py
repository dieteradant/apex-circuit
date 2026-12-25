"""derives scripts/packHero.ts from scripts/packCars.ts: the reader and the sorting go by names, the rest (writer, wheels, blur, shadow) stays as it is"""
import re; G=__import__('os').environ['APEX_WORK']+'/hero4/game/'; s=open(G+'scripts/packCars.ts').read()
def cut(a,b,new):
    global s
    i=s.index(a); j=s.index(b,i); s=s[:i]+new+s[j:]
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a); s=s.replace(a,b)
i=s.index('import {'); s='''// Packs the race cars of the hero kit (hero4/src/pack.py) into the files the game loads. Parts are known by name: <group>/<part>, materials by name, places (lamps, pipe, driver) by the file's extras.
// Usage: node_modules/.bin/tsx scripts/packHero.ts <folder with <kind>_near.glb, _mid.glb, _far.glb and the three sheets> [kind …]
'''+s[i:]
rep("import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';","import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';")
rep("import { gzipSync, inflateSync } from 'node:zlib';","import { gzipSync } from 'node:zlib';")
rep("{ plate: number; louvres?: number }> = { ostra: { plate: 0.43, louvres: 7 }, coupe: { plate: 0.42 } }","{ plate: number }> = { ostra: { plate: 0.43 }, coupe: { plate: 0.42 } }")
rep("if (t.mat === 'rim') { const m","if (RIM.has(t.mat)) { const m"); rep("const TREAD = 0.262;","const RIM = new Set(['rim', 'rimlight', 'cut', 'machined']);\nconst TREAD = 0.262;")
cut("interface Pic {","/** Corners of triangles, not shared;","")
cut("interface Source {","// ---------------------------------------------------------------- sorting out the parts",'''interface Extras { facts: Record<'hands' | 'skull' | 'pipe' | 'head' | 'tail', V3 | null>; sheets: Sheets }
interface Source { tris: Tri[]; wheels: Record<'front' | 'rear', { at: V3; tris: Tri[] }>; extras: Extras }
function read(file: string): Source {
  const b = readFileSync(file), nj = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + nj)), bin = b.subarray(28 + nj), out: Source = { tris: [], wheels: { front: { at: [0, 0, 0], tris: [] }, rear: { at: [0, 0, 0], tris: [] } }, extras: j.extras };
  const acc = (i: number) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = ({ SCALAR: 1, VEC2: 2, VEC3: 3 } as Record<string, number>)[a.type], s = bin.subarray(v.byteOffset, v.byteOffset + a.count * n * 4), q = s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength) as ArrayBuffer; return a.componentType === 5126 ? new Float32Array(q) : new Uint32Array(q); };
  const mesh = (i: number, group: string, part: string, to: Tri[]) => { for (const pr of j.meshes[i].primitives) {
    const m = j.materials[pr.material], name = m.name as string, f = m.pbrMetallicRoughness, P = acc(pr.attributes.POSITION), N = acc(pr.attributes.NORMAL), U = acc(pr.attributes.TEXCOORD_0), A = acc(pr.attributes.TEXCOORD_1), ix = acc(pr.indices);
    const c = (v: number): Corner => ({ p: [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], n: [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]], uv: [U[v * 2], U[v * 2 + 1]], ao: A[v * 2], c: [f.baseColorFactor[0], f.baseColorFactor[1], f.baseColorFactor[2]], r: f.roughnessFactor, m: f.metallicFactor, glow: 0, tex: 0 });
    for (let t = 0; t < ix.length; t += 3) to.push({ c: [c(ix[t]), c(ix[t + 1]), c(ix[t + 2])], mat: name, key: part, group, part: 0 }); } };
  for (const g of j.nodes[j.scenes[0].nodes[0]].children) { const o = j.nodes[g], w = /^wheel_(front|rear)_(left|right)$/.exec(o.name); if (w) { if (w[2] === 'left') { const q = out.wheels[w[1] as 'front']; q.at = o.translation; for (const c of o.children) mesh(j.nodes[c].mesh, 'wheel', j.nodes[c].name, q.tris); } } else for (const c of o.children ?? []) mesh(j.nodes[c].mesh, o.name, j.nodes[c].name, out.tris); }
  return out;
}

''')
cut("interface Part {","interface Sorted {",'''/** What the game puts in place of a material: its own patterns, and the lamp circuits. */
const LOOK: Record<string, Partial<Corner>> = { paint: { tex: TEX.paint, r: 0.4, m: 0, c: [1, 1, 1], ao: 1 }, carbon: { tex: TEX.carbon }, trim: { tex: TEX.grain }, satin: { tex: TEX.grain }, mesh: { tex: TEX.mesh }, slats: { tex: TEX.slats }, radiator: { tex: TEX.slats }, gloss: { tex: TEX.gloss }, lamp: { glow: Glow.day }, lamp_dim: { glow: Glow.day }, tail: { glow: Glow.tail, c: [0.35, 0.004, 0.004] }, tail_dim: { glow: Glow.brake, c: [0.2, 0.004, 0.004] }, amber: { glow: Glow.turn }, redlens: { glow: Glow.tail } };
''')
cut("function sort(","// ---------------------------------------------------------------- writing",'''function sort(s: Source, level: 'near' | 'mid' | 'far'): Sorted {
  const o: Sorted = { main: [], badge: [], aero: [], dress: [], glass: [], brake: { front: [], rear: [] }, facts: s.extras.facts }, by = new Map<string, Tri[]>();
  for (const t of s.tris) { const k = `${t.group}/${t.key}`; (by.get(k) ?? by.set(k, []).get(k)!).push(t); }
  for (const [k, tris] of by) {
    const [group, part] = k.split('/'), mat = tris[0].mat, look = LOOK[mat] ?? {}, print = part.endsWith('_border'); let lo = 9, hi = -9; for (const t of tris) for (const c of t.c) { lo = Math.min(lo, c.p[1]); hi = Math.max(hi, c.p[1]); }
    for (const t of tris) for (const c of t.c) {
      Object.assign(c, look); if (mat === 'paint') { c.m = level === 'near' ? 1 : 0; /* the sheet of normals belongs to the near mesh */ c.c = print ? [0, 0, 0] : [1, 1, 1]; }
      if (part === 'unit_core') c.glow = Glow.head;
      if (mat === 'glass') { const pane = /^(screen|side|rear)_glass$|^engine_far$/.test(part); if (pane) { c.uv = [1 + (part[0] === 's' && part[1] === 'c' ? 0.1 : part[0] === 's' ? 1 : 2.2), (c.p[1] - lo) / Math.max(hi - lo, 1e-3)]; c.c = [0.0035, 0.0046, 0.005]; c.ao = 0.4; } else { c.uv = [0, 0]; c.c = part === 'tail_lens' ? [0.03, 0.012, 0.012] : [0.9, 0.92, 0.94]; c.ao = part === 'tail_lens' ? 0.10 : 0.05; } }
    }
    if (mat === 'glass') { o.glass.push(...tris); continue; }
    if (group === 'brake') { for (const t of tris) if (t.c[0].p[0] > 0) { const a = t.c[0].p[2] > 0 ? 'front' : 'rear', at = s.wheels[a].at; o.brake[a].push({ ...t, c: t.c.map((c) => ({ ...c, p: [c.p[0] - at[0], c.p[1] - at[1], c.p[2] - at[2]] as V3 })) as Tri['c'] }); } continue; }
    (group === 'badge' ? o.badge : group === 'race' ? o.aero : o.main).push(...tris);
  }
  return o;
}

''')
rep("const l = LOOK[t.mat]; if (l) for (const k of c) Object.assign(k, l, { tex: t.mat === 'carbon' || t.mat === 'trim' ? 0 : 0 }); out.push(q); continue;","for (const k of c) k.uv = [0, 0]; out.push(q); continue;")
rep("const solid = (t: Tri) => ['paint', 'carbon', 'gloss', 'trim', 'interior']","const solid = (t: Tri) => ['paint', 'carbon', 'gloss', 'trim', 'satin', 'interior', 'soot']")
a=s.index("  const load = (l: string)"); b=s.index("  // ---- sizes,",a); s=s[:a]+'''  const load = (l: string) => read(join(dir, `${kind}_${l}.glb`)), near = load('near'), midS = load('mid'), farS = load('far'), W = new Writer(), N = sort(near, 'near'), F = N.facts, levels: LevelMeta[] = [], M = sort(midS, 'mid'), G = sort(farS, 'far');
'''+s[b:]
rep("t.key === 'detail:1' /* cap of the valve */","t.mat === 'red' /* cap of the valve */"); rep("(t.mat === 'rim' ? 0.965 : 0.9)","(RIM.has(t.mat) ? 0.965 : 0.9)")
rep("c: t.mat === 'lens' ? [0.03, 0.032, 0.035] : [0.006, 0.0075, 0.008]","c: [0.006, 0.0075, 0.008]")
rep("shadow(M.main, M.aero, M, midS ?? near)","shadow(M.main, M.aero, M, midS)")
s=re.sub(r"/\*\* Fewer corners for a kind that came without.*?\n}\n","",s,flags=re.S)
rep("const from = src ?? near, two = [wf, wr] as const;","const two = [wf, wr] as const;"); rep("const tris = src ? from.wheels[k].tris : thinner(from.wheels[k].tris, far ? 0.05 : 0.2, far ? 0.02 : 0.006), { spoke }","const tris = src.wheels[k].tris, { spoke }")
rep("levels };\n","levels, sheets: near.extras.sheets };\n")
i=s.index("  return near.sheet;"); s=s[:i]+'''  let all = out.length; for (const q of ['normal', 'surface', 'mask']) { const f = `${kind}_${q}.webp`; copyFileSync(join(dir, f), join(to, f)); all += statSync(join(to, f)).size; } console.log(`  with its three sheets ${(all / 1024 / 1024).toFixed(2)} MB`);
}
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; const [dir, ...want] = process.argv.slice(2), to = join(import.meta.dirname, '../public/cars'); if (!dir) throw new Error('which folder?');
for (const k of want.length ? want : [...new Set(readdirSync(dir).map((f) => /^(\\w+)_near\\.glb$/.exec(f)?.[1]).filter((k): k is string => !!k))]) { console.log(k); await pack(dir, k, to); }
'''
rep("type CarMeta, type LevelMeta }","type CarMeta, type LevelMeta, type Sheets }"); rep("existsSync, ","")
# the place in the sheet needs all 16 bits, whatever the largest number among the other charts
rep("let top = 1e-6; for (const v of b.uv) top = Math.max(top, Math.abs(v));","let top = 1e-6; const inSheet = (i: number) => b.mat[(i >> 1) * 4 + 3] === TEX.paint * 20; b.uv.forEach((v, i) => { if (!inSheet(i)) top = Math.max(top, Math.abs(v)); });")
rep("U[i * 2 + q] = Math.round((b.uv[i * 2 + q] / top) * 32767);","U[i * 2 + q] = Math.round((inSheet(i * 2) ? b.uv[i * 2 + q] * 2 - 1 : b.uv[i * 2 + q] / top) * 32767);")
rep("u = c.uv.map((v) => Math.round(v * 4000))","u = c.uv.map((v) => Math.round(v * (c.tex === TEX.paint ? 60000 : 4000)))")
open(G+'scripts/packHero.ts','w').write(s)
