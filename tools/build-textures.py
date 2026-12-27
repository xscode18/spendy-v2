# Turns the CC0 Poly Haven scans into the small, palette-matched textures in public/tex.
# usage: python3 tools/build-textures.py <folder of downloaded scans> <sky .hdr>
import sys, os, subprocess
import numpy as np
from PIL import Image, ImageFilter
SRC, SKY = sys.argv[1], sys.argv[2]; OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'tex')
def load(n, k, s=1024): return np.asarray(Image.open(f'{SRC}/{n}_{k}.jpg').convert('RGB').resize((s, s), Image.LANCZOS), np.float32) / 255
def save(a, name, q=80):
    a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); Image.fromarray(a, 'RGBA' if a.shape[-1] == 4 else 'RGB').save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=80)
def lum(a): return a @ np.array([.2126, .7152, .0722], np.float32)
def hexc(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def blur(l, r): return np.asarray(Image.fromarray((np.clip(l, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
def aux(src, name, ns=1024, rs=512, q=82): save(load(src, 'nor', ns), name + '_n', q); save(load(src, 'arm', rs), name + '_r', 74)
def grade(a, gain=1, gamma=1, sat=1, tint=(1, 1, 1)):
    a = np.power(np.clip(a * gain, 0, 1), gamma); l = lum(a)[..., None]; return (l + (a - l) * sat) * np.array(tint, np.float32)

save(grade(load('wood_table', 'diff'), 1.25, .92, .92), 'table'); aux('wood_table', 'table')
save(grade(load('oak_wood_planks', 'diff'), 1.18, .95, 1.02, (1.03, 1, .93)), 'oak'); aux('oak_wood_planks', 'oak', 512)
save(grade(load('dark_wood', 'diff', 512), 1.05, 1, .95), 'mahogany'); aux('dark_wood', 'mahogany', 512, 256)
# Flaking paint: rgb is neutral paint or bare timber, alpha says how much is paint, so one texture serves every colour.
p = load('wood_peeling_paint_weathered', 'diff'); l = lum(p); w = np.clip((p[..., 0] - p[..., 2]) * 2.2 + .5, 0, 1); w = blur(w, 5) * .75 + (l - blur(l, 14)) * 1.1; m = np.clip((.70 - w) / .10, 0, 1); d = l / np.maximum(blur(l, 24), .02)
paint = np.clip(.86 * np.power(np.clip(d, .3, 1.6), .45), 0, 1)[..., None] * np.array([1, .99, .97], np.float32); wood = np.clip(p * 1.55, 0, 1)
save(np.concatenate([paint * m[..., None] + wood * (1 - m[..., None]), m[..., None]], -1), 'paint', 82); aux('wood_peeling_paint_weathered', 'paint', 1024, 512)
f = load('denim_fabric_04', 'diff', 512); l = lum(f); save(np.repeat(np.clip(.72 * l / blur(l, 40), 0, 1)[..., None], 3, -1), 'felt'); save(load('denim_fabric_04', 'nor', 512), 'felt_n', 82)
# Pool mosaic: grout stays pale, tiles go turquoise with a little drift from tile to tile.
t = load('rounded_square_tiled_wall', 'diff'); l = lum(t); lo, hi = np.percentile(l, 6), np.percentile(l, 90); k = np.clip((l - lo) / (hi - lo), 0, 1); rg = lum(load('rounded_square_tiled_wall', 'arm') * np.array([0, 1, 0], np.float32)); rl, rh = np.percentile(rg, 8), np.percentile(rg, 97); g = np.clip((.62 - (rg - rl) / (rh - rl)) / .22, 0, 1)[..., None]; tone = blur(k, 6); tone = np.clip((tone - np.percentile(tone, 5)) / (np.percentile(tone, 95) - np.percentile(tone, 5)), 0, 1)[..., None]
tile = hexc('#1f7f9c') * (1 - tone) + hexc('#6cc3cf') * tone
save((hexc('#b7c2b8') * .8) * (1 - g) + tile * (.86 + .2 * k[..., None]) * g, 'mosaic', 84); aux('rounded_square_tiled_wall', 'mosaic')
save(grade(load('blue_plaster_weathered', 'diff'), 1.08, 1, 1.12, (.92, 1, 1.06)), 'plaster', 84); aux('blue_plaster_weathered', 'plaster', 512, 256)
save(grade(load('large_grey_tiles', 'diff'), 1.15, .95, .9, (1.04, 1, .95)), 'coping'); aux('large_grey_tiles', 'coping', 512, 256)
save(grade(load('patio_tiles', 'diff'), .95, 1.05, .95), 'patio'); aux('patio_tiles', 'patio', 512, 256)
c = load('peeling_painted_wall', 'diff'); l = lum(c); save(np.repeat(np.clip(l / blur(l, 30) * .8, 0, 1)[..., None], 3, -1), 'cracks', 74); save(load('peeling_painted_wall', 'nor', 512), 'cracks_n', 80)
# Sky: the upper half of the panorama, tone mapped. 2048 x 640, a few degrees below the horizon kept.
w, h = 4096, 2048; raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', SKY, '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True).stdout; a = np.frombuffer(raw, np.float32).reshape(3, h, w); a = np.stack([a[2], a[0], a[1]], -1)
a = a[:h // 2 + 40]; e = .9 / np.percentile(lum(a), 72); x = np.maximum(a * e * .62, 0); x = x * (1 + x / 9) / (1 + x); x = np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-6), 1 / 2.4) - .055)
im = Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).resize((2048, 532), Image.LANCZOS); im.save(f'{OUT}/sky.webp', quality=86, method=6)
print(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) // 1024, 'KB')
