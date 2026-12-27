"""Bakes the small lit surfaces the interface is made of (worn edges, wood frame, tape, brass, screws)
from the scans in public/tex, and writes them to game/ui/skins.data.js.
Run: python3 game/ui/build-skins.py [preview.png]      Everything is drawn at twice its size on screen."""
import base64, io, os, sys
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
R = np.random.default_rng(7)
LIGHT = np.array([-.42, -.72, .56]); LIGHT /= np.linalg.norm(LIGHT)

def scan(name, size, crop=None):
    im = Image.open(f'{ROOT}/public/tex/{name}.webp').convert('RGB')
    if crop: im = im.crop(crop)
    return np.asarray(im.resize((size, size), Image.LANCZOS), float) / 255
def blur(a, r):  # wraps round, so tiles stay seamless
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.fftfreq(a.shape[1])[None]; return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (fx ** 2 + fy ** 2))).real
    p = int(r * 3) + 1; w = np.pad(a, p, mode='wrap'); im = Image.fromarray(w.astype('f'), 'F').filter(ImageFilter.GaussianBlur(r)); return np.asarray(im)[p:-p, p:-p].astype(float)
def noise(n, r, sx=1, sy=1):  # seamless noise with mean 0 and unit spread
    f = np.fft.fft2(R.standard_normal((n, n))); fx = np.fft.fftfreq(n)[None] * sx; fy = np.fft.fftfreq(n)[:, None] * sy
    a = np.fft.ifft2(f * np.exp(-(fx ** 2 + fy ** 2) * (np.pi * r) ** 2 * 2)).real; return (a - a.mean()) / a.std()
smooth = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
def lit(h, k=1.0):  # 1 = flat, above is facing the light
    gy, gx = np.gradient(h * k); n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return (n @ LIGHT) / LIGHT[2]
def rrect(n, r, inset=0):  # distance inside a rounded square
    y, x = np.mgrid[0:n, 0:n] + .5; q = np.stack([np.abs(x - n / 2), np.abs(y - n / 2)]) - (n / 2 - inset - r)
    return r - (np.hypot(*np.maximum(q, 0)) + np.minimum(q.max(0), 0))
def spread(tile, n, c):  # lays a seamless tile so it lines up with a frame whose middle is one tile wide
    e = tile.shape[0]; i = (np.arange(n) - c) % e; return tile[np.ix_(i, i)]
def rgba(rgb, a): return np.dstack([np.clip(rgb, 0, 1), np.clip(a, 0, 1)])
OUT = {}
def put(name, a, q=82):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).round().astype('uint8'), 'RGBA' if a.shape[2] == 4 else 'RGB'); b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, alpha_quality=80); OUT[name] = (b.getvalue(), im)

# A shade layer (dark or light with alpha) laid over whatever colour is behind it.
def shade(l, k=1.0): d = (l - 1) * k; return np.where(d[..., None] > 0, 1.0, .02) * np.array([1, .95, .86]), np.abs(d)
def over(top, ta, bot, ba): a = ta + ba * (1 - ta); return (top * ta[..., None] + bot * (ba * (1 - ta))[..., None]) / np.maximum(a, 1e-4)[..., None], a

# `side` holds more or less wear for the top, right, bottom and left edge.
def worn(name, C, E, radius, under, amount, bevel, reach, bite=1.0, lip=.9, side=(0, 0, 0, 0), q=82):
    n = C * 2 + E; d = rrect(n, radius); big, mid, fine = (spread(noise(E, r), n, C) for r in (15, 5, 1.6))
    edge = smooth(d, -.5, 1); field = big * .6 + mid * .55 + fine * .22
    if any(side): y, x = np.mgrid[0:n, 0:n] + .5; w = [np.exp(-t / 14.) for t in (y, n - x, n - y, x)]; amount = amount + sum(k * v for k, v in zip(side, w)) / np.maximum(sum(w), .3)
    chip = smooth(field * reach + amount - d, -.6, .6) * edge                       # paint gone, base showing
    face = smooth(d, 0, bevel) * bevel * .85 - blur(chip, .7) * bite; l = lit(face, .9)
    rgb, a = shade(np.clip(l, .25, 1.75), .62)
    u = spread(under, n, C) * np.clip(l, .5, 1.5)[..., None] * (.8 + .2 * smooth(d, 0, 7))[..., None]
    rim = smooth(blur(chip, 1.6), .06, .4) * (1 - chip) * lip                        # lighter primer round each chip
    rgb, a = over(np.ones(3) * np.array([.96, .9, .79]) * np.ones_like(u), rim * .45, rgb, a)
    rgb, a = over(u, chip, rgb, a); put(name, rgba(rgb, a * edge), q)

oak = scan('oak', 192, (0, 0, 620, 620)); grey = np.ones((192, 192, 3)) * np.array([.2, .17, .17]) + noise(192, 1.2)[..., None] * .03 + np.maximum(0, noise(192, 7))[..., None] * np.array([.17, .06, .0])
worn('wood', 40, 192, 24, oak * 1.12, 1.7, 6, 6.6)
worn('wood2', 40, 192, 24, oak * 1.05, 1.5, 6, 6.4)
worn('enamel', 40, 192, 28, grey, -2.6, 9, 4.2, 1.4, .5); del OUT['enamel']  # not used any more; drawn so that the pieces after it stay the same

# Card stock: soft edge, handled and slightly dirty.
n = 40 * 2 + 192; d = rrect(n, 24); f = spread(noise(192, 4), n, 40) * .5 + spread(noise(192, 1), n, 40) * .5; e = smooth(d, -.5, 1)
a = np.exp(-np.maximum(d, 0) / 9) * (.34 + .16 * f) + np.exp(-np.maximum(d, 0) / 1.8) * .22; fray = smooth(blur(f, .8) * 2.4 - d + .4, -.8, .8)
rgb, a = over(np.ones((n, n, 3)) * np.array([1, .98, .93]), fray * .7, np.ones((n, n, 3)) * np.array([.42, .25, .1]), np.clip(a, 0, 1)); put('card', rgba(rgb, a * e))

# Mahogany rim of the dice tray, mitred at the corners, with its shadow on the felt.
C, E, W = 72, 256, 34; n = C * 2 + E; d = rrect(n, 46); y, x = np.mgrid[0:n, 0:n] + .5
g = scan('mahogany', E); across = spread(g, n, C); down = spread(g.transpose(1, 0, 2), n, C)
dx = np.minimum(x, n - x); dy = np.minimum(y, n - y); m = smooth(dx - dy, -.7, .7)[..., None]; wood = across * m + down * (1 - m)
prof = np.clip(d / W, 0, 1); h = np.sin(np.clip(prof, 0, 1) * np.pi) ** .55 * 11 - 2.4 * np.exp(-((d - W * .5) / 2.2) ** 2); l = lit(blur(h, .8), .62) + spread(noise(E, 2.2), n, C) * .02
gloss = np.clip(l - 1.12, 0, 1) ** 1.5 * 1.25; miter = np.exp(-((dx - dy) / 1.1) ** 2) * (np.maximum(dx, dy) < C * .8) * .4
rgb = wood * 1.12 * np.clip(l, .3, 1.35)[..., None] * (1 - miter)[..., None] + gloss[..., None] * np.array([1, .8, .55]); nick = smooth(spread(noise(E, 1.7), n, C) - 2.5 + np.exp(-((d - 7) / 4) ** 2) * .9, 0, .5); rgb = rgb * (1 - nick[..., None] * .75) + np.array([.78, .52, .3]) * nick[..., None] * .75
frame = smooth(d, -.5, 1) * smooth(W - d, -.6, .6); ds = np.roll(rrect(n, 46), (5, 3), (0, 1)); sh = np.exp(-np.maximum(ds - W + 3, 0) / 9) * .78 * smooth(d, W - 1, W); dark = np.zeros((n, n, 3)) + np.array([.02, .01, .05])
rgb, a = over(rgb, frame, dark, sh); put('frame', rgba(rgb, a), 84)

# Brass: brushed plate, bevelled rim, slotted screw.
b = 1 + noise(192, 1, 26, .5) * .035 + noise(192, 26) * .05; st = np.maximum(0, noise(192, 5) - 1.5) * .09; put('brass', np.array([.86, .63, .28]) * b[..., None] - st[..., None] * np.array([.5, .7, .8]), 78)
n = 40 * 2 + 64; d = rrect(n, 22); l = lit(smooth(d, 0, 7) * 6 - 2.2 * np.exp(-((d - 14) / 1.6) ** 2), .8); rgb, a = shade(np.clip(l, .2, 1.9), .8); put('plate', rgba(rgb, a * smooth(d, -.5, 1)))
def screw(ang):
    n = 176; y, x = np.mgrid[0:n, 0:n] - n / 2 + .5; r = np.hypot(x, y); k = 60; u = x * np.cos(ang) + y * np.sin(ang); v = -x * np.sin(ang) + y * np.cos(ang)
    h = np.sqrt(np.clip(1 - (r / (k * 1.25)) ** 2, 0, 1)) * 34; slot = smooth(9.5 - np.abs(v), -2, 2) * smooth(k * .82 - np.abs(u), -2, 2); h = h - blur(slot, 1.5) * 15; l = lit(blur(h, 1.2), .8)
    br = 1 + noise(n, 1.5) * .025 + np.sin(np.arctan2(y, x) * 2 + .6) * .1; c = np.array([.84, .6, .26]) * (np.clip(l, .12, 1.6) * br)[..., None] + (np.clip(l - 1.18, 0, 1) ** 1.3 * 1.2)[..., None]; c *= (1 - slot * .62)[..., None]
    a = smooth(k - r, -1, 1); sh = smooth(k + 20 - np.hypot(x - 5, y - 9), 0, 26) * .7; c, a = over(c, a, np.zeros((n, n, 3)) + np.array([.03, .01, .03]), sh)
    im = Image.fromarray((np.clip(rgba(c, a), 0, 1) * 255).astype('uint8'), 'RGBA').resize((44, 44), Image.LANCZOS); return np.asarray(im, float) / 255
put('screw', screw(.7), 90); put('screw2', screw(-.35), 90)

# Masking tape: crepe ridges, finger-pressed patches. Card: fibres, faint stains. Scuffs: fine scratches for plastic and enamel.
cr = noise(256, 1.1, .6, 9) * .6 + noise(256, 2.4, .7, 5) * .5; l = lit(cr * .13, 1.0); put('tape', np.array([.93, .845, .665]) * (l * (1 + noise(256, 22) * .025))[..., None], 72)
fib = noise(256, .9, 1, 4) + noise(256, .9, 4, 1) + noise(256, .7); st = np.maximum(0, noise(256, 24) - .7); put('paper', np.array([.957, .918, .845]) * (1 + fib * .009)[..., None] - st[..., None] * np.array([.018, .034, .055]), 74)
sc = np.zeros((256, 256))
for _ in range(70):
    x0, y0 = R.uniform(0, 256, 2); an = R.normal(.35, .7); L = R.uniform(8, 60); t = np.linspace(0, 1, 160); bend = R.normal(0, 3); px = (x0 + np.cos(an) * L * t + np.sin(t * 3.1) * bend) % 256; py = (y0 + np.sin(an) * L * t) % 256; sc[py.astype(int), px.astype(int)] = np.maximum(sc[py.astype(int), px.astype(int)], np.sin(t * np.pi) * R.uniform(.25, .9))
sc = blur(sc, .6) * 1.1 + np.maximum(0, noise(256, .8) - 2.3) * .35; put('scuff', rgba(np.ones((256, 256, 3)) * np.array([1, .95, .88]), sc * .3), 70)

# Painted wood, six ways: no two paddles that lie side by side wear the same one. Half of them have a clean top edge, because paint
# that is gone along the top looks like drips. `wood` and `wood2` replace the first two made above.
R = np.random.default_rng(23)
for i, (am, side) in enumerate([(1.0, (-9, 2, 2, 0)), (.8, (1, -5, -2, 3)), (1.0, (-9, -2, 4, 3)), (.6, (2, 3, -6, -3)), (.8, (-9, 4, -1, -3)), (.4, (0, -3, 3, -4))]):
    turned = np.roll(oak[::-1] if i % 2 else oak, 31 * i, 0); worn(f'wood{i + 1 if i else ""}', 40, 192, 24, turned * (1.02 + .03 * (i % 4)), am, 6, 5.6, side=side, q=74)
# Card stock, three pixels to one on screen: cut clean, with a rounded edge that catches the light and is a little darker where thumbs go.
n = 60 * 2 + 192; d = rrect(n, 36); e = smooth(d, -.5, 1); l = lit(smooth(d, 0, 11) * 7.5, .8); rgb, a = shade(np.clip(l, .3, 1.8), .62)
rgb, a = over(rgb, a, np.ones((n, n, 3)) * np.array([.45, .27, .11]), np.exp(-np.maximum(d, 0) / 16) * .15); put('card', rgba(rgb, a * e), 80)
# Its face, also three to one: pulp, short fibres and a few flecks. Nothing large, so nothing repeats.
N = 512; f = noise(N, .8) * .4 + noise(N, 2.2) * .35 + noise(N, 7) * .3; ink = np.zeros((N, N))
for i in range(520):
    x0, y0 = R.uniform(0, N, 2); an = R.uniform(0, 6.28); L = R.uniform(8, 34); t = np.linspace(0, 1, 120); turn = an + t * R.normal(0, 1.1); px = (x0 + np.cumsum(np.cos(turn)) * L / 120) % N; py = (y0 + np.cumsum(np.sin(turn)) * L / 120) % N; ink[py.astype(int), px.astype(int)] += R.uniform(.3, 1) * (1 if i % 5 < 3 else -1)
ink = blur(ink, .7) * 1.5; put('paper', np.array([.957, .918, .845]) * (1 + f * .009)[..., None] - ink[..., None] * np.array([.05, .065, .085]), 62)

body = ',\n'.join(f"  {k}: '{base64.b64encode(v[0]).decode()}'" for k, v in OUT.items())
open(f'{ROOT}/game/ui/skins.data.js', 'w').write(f'// Made by build-skins.py. Do not edit by hand.\nexport const SKINS = {{\n{body},\n}};\n')
for k, v in OUT.items(): print(k, v[1].size, len(v[0]))
if len(sys.argv) > 1:
    W = Image.new('RGB', (1500, 900), (40, 70, 190)); X = Y = 10; H = 0
    for k, (_, im) in OUT.items():
        if X + im.width > 1490: X, Y, H = 10, Y + H + 10, 0
        W.paste(im, (X, Y), im if im.mode == 'RGBA' else None); X += im.width + 10; H = max(H, im.height)
    W.save(sys.argv[1])
