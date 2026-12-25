"""pack.py name ... : one sheet of colour and one of surface for everybody near and in the middle, and all shapes in one plain file. scripts/packPeople.mjs turns that into the .glb of the game."""
import sys; sys.path.insert(0, __import__('os').path.expanduser('~/apex-render/people/src'))
from paint import *
import json
CELL, COLS = 512, 5
def load(p):
    i = bpy.data.images.load(p); i.colorspace_settings.name = 'Non-Color'; w, h = i.size; a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); bpy.data.images.remove(i); a = a.reshape(h, w, 4)[..., :3]; f = w // CELL; return a.reshape(CELL, f, CELL, f, 3).mean((1, 3)) if f > 1 else a
def save(name, a, q, alpha=False):
    h, w = a.shape[:2]; i = bpy.data.images.new(name, w, h, alpha=alpha); i.colorspace_settings.name = 'Non-Color'; i.alpha_mode = 'CHANNEL_PACKED'; b = a if a.shape[2] == 4 else np.concatenate([a, np.ones((h, w, 1), np.float32)], -1); i.pixels.foreach_set(b.astype(np.float32).ravel()); i.filepath_raw = HERE + f'/work/{name}.webp'; i.file_format = 'WEBP'; i.save(quality=q); print(name, w, h, os.path.getsize(i.filepath_raw) // 1024, 'kB')
if __name__ == '__main__':
    names = sys.argv[sys.argv.index('--') + 1:]; R = -(-len(names) // COLS); C = np.zeros((R * CELL, COLS * CELL, 3), np.float32); S = C.copy(); S[...] = (.5, .5, 1); A = np.ones((R * CELL, COLS * CELL, 1), np.float32); blob = bytearray(); who = []
    def put(a): 
        while len(blob) % 4: blob.append(0)
        o = len(blob); blob.extend(a.tobytes()); return [o, a.size]
    for k, n in enumerate(names):
        cx, cy = k % COLS, k // COLS; sl = np.s_[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL]; C[sl] = load(HERE + f'/work/{n}-colour.png'); nm = load(HERE + f'/work/{n}-normal.png'); nm[..., 2] = load(HERE + f'/work/{n}-shade.png')[..., 0]; S[sl] = nm; A[sl] = load(HERE + f'/work/{n}-alpha.png')[..., :1]
        z = np.load(HERE + f'/work/{n}.npz'); w = {'name': n, 'tint': np.round(z['tint'], 4).tolist(), 'levels': {}, 'keys': sorted(q[9:] for q in z.files if q.startswith('near_pos_'))}
        for lv in ('near', 'mid'):
            uv = z[lv + '_uv'] * .999 + .0005; uv = (uv + (cx, cy)) / (COLS, R); d = {'pos': put(z[lv + '_pos'].astype(np.float32)), 'nor': put(z[lv + '_nor'].astype(np.float32)), 'uv': put(uv.astype(np.float32)), 'kind': put(z[lv + '_kind'].astype(np.uint8)), 'tri': put(z[lv + '_tri'].astype(np.uint32))}
            for q in w['keys']: d['pos' + q] = put(z[f'{lv}_pos_{q}'].astype(np.float32)); d['nor' + q] = put(z[f'{lv}_nor_{q}'].astype(np.float32))
            w['levels'][lv] = d
        who.append(w)
    save('people-colour', np.concatenate([C, A], -1), 82, True); save('people-surface', S, 80); open(HERE + '/work/people.bin', 'wb').write(blob); json.dump({'who': who}, open(HERE + '/work/people.json', 'w')); print('ok pack', len(names), len(blob) // 1024, 'kB')
