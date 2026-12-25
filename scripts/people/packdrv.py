"""packdrv.py : the driver for the game. arm: right arm seen from the driver's seat, with its own pictures; body and body_far: the driver seen from outside, coloured by corner. Writes work/driver.json, work/driver.bin, work/arm-colour.webp, work/arm-surface.webp"""
import sys; sys.path.insert(0, __import__('os').path.expanduser('~/apex-render/people/src'))
from paint import *
import json
def load(n, k): i = bpy.data.images.load(HERE + f'/work/{n}-{k}.png'); i.colorspace_settings.name = 'Non-Color'; w, h = i.size; a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); return a.reshape(h, w, 4)[..., :3]
def save(name, a, q): h, w = a.shape[:2]; i = bpy.data.images.new(name, w, h, alpha=False); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1), np.float32)], -1).astype(np.float32).ravel()); i.filepath_raw = HERE + f'/work/{name}.webp'; i.file_format = 'WEBP'; i.save(quality=q); print(name, w, h, os.path.getsize(i.filepath_raw) // 1024, 'kB')
def pick(a, uv): h, w = a.shape[:2]; x = np.clip((uv[:, 0] * w).astype(int), 0, w - 1); y = np.clip((uv[:, 1] * h).astype(int), 0, h - 1); return sum(a[np.clip(y + dy, 0, h - 1), np.clip(x + dx, 0, w - 1)] for dx in (-2, 0, 2) for dy in (-2, 0, 2)) / 9
blob = bytearray()
def put(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return [o, a.size]
bpy.ops.wm.open_mainfile(filepath=HERE + '/work/arm.blend'); s = bpy.context.scene; out = {'joints': json.loads(s['joints']), 'eye': [s['eye'][0], s['eye'][2], -s['eye'][1]], 'wheel': [s['wheel'][0], s['wheel'][2], -s['wheel'][1]], 'meshes': {}}
z = np.load(HERE + '/work/arm.npz'); out['tint'] = z['tint'].tolist(); out['meshes']['arm'] = {'pos': put(z['near_pos']), 'nor': put(z['near_nor']), 'uv': put(z['near_uv'].astype(np.float32)), 'kind': put(z['near_kind']), 'w': put(z['near_w']), 'tri': put(z['near_tri'])}
save('arm-colour', load('arm', 'colour'), 88); n = load('arm', 'normal'); n[..., 2] = load('arm', 'shade')[..., 0]; save('arm-surface', n, 88)
z = np.load(HERE + '/work/driver.npz'); col, sh = load('driver', 'colour'), load('driver', 'shade')
for lv, name in (('near', 'body'), ('mid', 'body_far')):
    uv = z[lv + '_uv']; c = pick(col, uv); a = pick(sh, uv)[:, :1]; out['meshes'][name] = {'pos': put(z[lv + '_pos']), 'nor': put(z[lv + '_nor']), 'col': put(np.concatenate([np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4), a], 1).astype(np.float32)), 'kind': put(z[lv + '_kind']), 'tri': put(z[lv + '_tri'])}
out['tint_body'] = z['tint'].tolist(); json.dump(out, open(HERE + '/work/driver.json', 'w')); open(HERE + '/work/driver.bin', 'wb').write(blob); print('ok driver pack', len(blob) // 1024, 'kB')
