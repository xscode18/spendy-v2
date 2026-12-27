# Textures and skies for the rooftop, beach and cabin settings, from CC0 Poly Haven scans.
# usage: python3 tools/build-theme-textures.py <folder with NAME_diff/_nor/_arm.jpg and NAME.hdr (4k)>
import sys, os, subprocess
import numpy as np
from PIL import Image, ImageFilter
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tex')
def load(n, k, s=1024): return np.asarray(Image.open(f'{SRC}/{n}_{k}.jpg').convert('RGB').resize((s, s), Image.LANCZOS), np.float32) / 255
def save(a, name, q=80): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGB').save(f'{OUT}/{name}.webp', quality=q, method=6)
def lum(a): return a @ np.array([.2126, .7152, .0722], np.float32)
def grade(a, gain=1, gamma=1, sat=1, tint=(1, 1, 1)):
    a = np.power(np.clip(a * gain, 0, 1), gamma); l = lum(a)[..., None]; return (l + (a - l) * sat) * np.array(tint, np.float32)
def aux(src, name, ns=512, rs=256, q=80): save(load(src, 'nor', ns), name + '_n', q); save(load(src, 'arm', rs), name + '_r', 72)
def mean(a, to):  # shift the average colour to a target so the light set can rely on it
    return a * (np.array([int(to[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255 / a.reshape(-1, 3).mean(0))

# Rooftop
save(grade(load('wood_planks_grey', 'diff'), 1.55, .92, .8, (1.06, 1, .95)), 'deck', 80); aux('wood_planks_grey', 'deck', 1024, 256)
save(grade(load('tarred_gravel', 'diff'), 1.5, .95, .9, (1, 1, 1.05)), 'roof', 72); aux('tarred_gravel', 'roof', 512)
save(grade(load('brick_wall_07', 'diff'), .82, 1.12, .82, (1.02, .92, .9)), 'brick', 74); aux('brick_wall_07', 'brick', 512)
save(grade(load('concrete_wall_006', 'diff', 512), 1.35, 1, .8), 'facade', 74); aux('concrete_wall_006', 'facade', 256, 128)
save(grade(load('corrugated_iron_02', 'diff', 512), 1.5, .95, .9), 'iron', 74); aux('corrugated_iron_02', 'iron', 512, 128)
# Beach
save(mean(load('aerial_sand', 'diff'), '#c79f77'), 'sand', 78); aux('aerial_sand', 'sand', 1024)
# Cabin
save(mean(load('snow_02', 'diff'), '#d9dfea'), 'snow', 76); aux('snow_02', 'snow', 1024, 256, 74)
save(mean(load('snow_01', 'diff', 512), '#cdd4e2'), 'trod', 76); save(load('snow_01', 'nor', 1024), 'trod_n', 74)
save(grade(load('dark_wooden_planks', 'diff'), 1.75, .95, 1.25, (1.18, .95, .74)), 'log', 78); aux('dark_wooden_planks', 'log', 512)
# Skies: the upper half plus a few degrees, tone mapped and shrunk to 2048 x 532 like the pool's.
def sky(name, out, gain, pct, sat=1.0, tint=(1, 1, 1), knee=9, q=84):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f'{SRC}/{name}.hdr', '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True).stdout
    a = np.frombuffer(raw, np.float32).reshape(3, 2048, 4096); a = np.stack([a[2], a[0], a[1]], -1)[:1064]
    x = np.maximum(a * gain * .9 / np.percentile(lum(a), pct), 0); x = x * (1 + x / knee) / (1 + x); l = lum(x)[..., None]; x = np.maximum(l + (x - l) * sat, 0) * np.array(tint, np.float32)
    x = np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-6), 1 / 2.4) - .055)
    Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).resize((2048, 532), Image.LANCZOS).save(f'{OUT}/{out}.webp', quality=q, method=6)
sky('rooftop_night', 'sky_roof', .2, 72, 1.35); sky('salt_rock_beach_dusk', 'sky_beach', .2, 72, 1.0, (1.08, .86, 1.12)); sky('qwantani_moonrise_puresky', 'sky_snow', .22, 72, 1.0)
def soft(z, r):  # separable gaussian that keeps float precision
    k = np.exp(-.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2).astype(np.float32); k /= k.sum()
    for ax in (0, 1): z = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), ax, z)
    return z.astype(np.float32)
# Pines: three snowy fir cut-outs photographed by tools/bake-pines.mjs, colour spread under the edges so they never fringe.
if os.path.exists(f'{SRC}/pine_c0.png'):
    C = np.zeros((1024, 1536, 4), np.float32); N = np.zeros((1024, 1536, 3), np.float32)
    for i in range(3):
        c = np.asarray(Image.open(f'{SRC}/pine_c{i}.png').convert('RGBA'), np.float32) / 255; n = np.asarray(Image.open(f'{SRC}/pine_n{i}.png').convert('RGBA'), np.float32) / 255
        def spread(rgb, a):
            f = rgb * a[..., None]; w = a.copy(); acc, wa = f.copy(), w.copy()
            for r in (2, 5, 14, 40):
                g = lambda z, r=r: soft(z, r)
                bw = g(w); bf = np.stack([g(f[..., k]) for k in range(3)], -1); k = 1 - np.clip(wa, 0, 1); acc += bf / np.maximum(bw, 1e-5)[..., None] * (k * (bw > 1e-4))[..., None]; wa = np.maximum(wa, (bw > 1e-4) * 1.0)
            return acc / np.maximum(wa, 1e-4)[..., None]
        C[:, i * 512:(i + 1) * 512, :3] = spread(c[..., :3], c[..., 3]); C[:, i * 512:(i + 1) * 512, 3] = np.clip(c[..., 3] * 1.25, 0, 1); N[:, i * 512:(i + 1) * 512] = spread(n[..., :3], n[..., 3])
    Image.fromarray((np.clip(C, 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/pines.webp', quality=74, method=6, alpha_quality=70)
    Image.fromarray((np.clip(N, 0, 1) * 255).astype(np.uint8), 'RGB').resize((768, 512), Image.LANCZOS).save(f'{OUT}/pines_n.webp', quality=74, method=6)
