# Paints the landscapes that stand in for a visitor's photos and the desktop wallpaper. No photo of anyone or anywhere.
import sys, numpy as np
from PIL import Image, ImageFilter

def noise(n, rng, octaves=6, base=3):
    x = np.linspace(0, 1, n); y = np.zeros(n)
    for o in range(octaves):
        k = base * 2 ** o; p = rng.random(k + 2)
        t = x * k; i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f)
        y += (p[i] * (1 - f) + p[i + 1] * f) / 2 ** (o * 1.05)
    return (y - y.min()) / (y.max() - y.min())

rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)

def paint(name, size, seed, sky, far, near, sun=None, layers=6, horizon=.42, trees=True, water=False):
    rng = np.random.default_rng(seed); s = 2; w, h = size[0] * s, size[1] * s
    yy, xx = np.mgrid[0:h, 0:w]; t = (yy / h)[..., None]
    stops = [rgb(c) for c in sky]; pos = np.clip(t / .72, 0, 1) * (len(stops) - 1)
    im = np.zeros((h, w, 3))
    for i in range(len(stops) - 1):
        m = np.clip(pos - i, 0, 1); im = stops[0] * 1.0 + im * 0 if i == 0 else im
        im = im * (1 - m) + stops[i + 1] * m
    if sun:
        sx, sy, r, c = sun; d = np.hypot(xx - sx * w, yy - sy * h) / w
        glow = np.exp(-d * 5)[..., None] * .55; im = im * (1 - glow) + rgb(c) * glow
        disc = np.clip((r - d) * w / 3, 0, 1)[..., None]; im = im * (1 - disc) + np.minimum(rgb(c) * 1.06, 255) * disc
    # Long thin clouds.
    for _ in range(7):
        cy, cx, L, T = rng.uniform(.05, horizon), rng.uniform(0, 1), rng.uniform(.12, .4), rng.uniform(.004, .014)
        e = np.exp(-(((xx / w - cx) / L) ** 2 + ((yy / h - cy) / T) ** 2)) * .28; im = im * (1 - e[..., None]) + np.minimum(stops[-1] * 1.08, 255) * e[..., None]
    for i in range(layers):
        k = i / max(1, layers - 1); base = horizon + (1 - horizon) * .82 * k ** 1.15
        line = (base + .05 - noise(w, rng, 7, 2 + i) * (.21 - .1 * k)) * h
        c = rgb(far) * (1 - k) + rgb(near) * k
        if trees and k > .45:  # Spruce tips along the nearer ridges.
            step = int(w / (150 - 95 * k)); xs = np.arange(w)
            cell = xs // step; hh = rng.random(cell.max() + 1)[cell] ** 1.4; f = np.abs((xs % step) / step - .5) * 2
            line = line - np.clip(1 - f, 0, 1) ** 1.25 * hh * h * (.03 + .075 * k)
        m = np.clip(yy - line[None, :], 0, 1)[..., None]
        depth = np.clip((yy - line[None, :]) / (h * .3), 0, 1)[..., None]
        haze = stops[-1] * .55 + c * .45
        im = im * (1 - m) + (c * (1 - depth * .5 * (1 - k)) + haze * depth * .5 * (1 - k)) * m
        if water and i == layers - 3:
            top = int(h * (base + .06)); refl = im[max(0, 2 * top - h):top][::-1]; n = min(h - top, refl.shape[0])
            wob = (np.sin(np.arange(n) * .35) * np.linspace(1, 9, n)).astype(int)
            for r in range(n): im[top + r] = np.roll(refl[r], wob[r], 0) * .82 + rgb(far) * .1
    im += rng.normal(0, 2.2, (h, w, 1))
    img = Image.fromarray(np.clip(im, 0, 255).astype('uint8')).resize(size, Image.LANCZOS)
    img.save(f'{sys.argv[1]}/{name}.webp', quality=84, method=5); return img

S = (900, 675); all_ = []
all_.append(paint('ridge', S, 3, ['#7f99a8', '#c9cfc4', '#f1dcb4'], '#93a7a4', '#1f3327', (.68, .3, .035, '#fff0cc')))
all_.append(paint('lake', S, 11, ['#5f8290', '#a9c0bd', '#e6e2c8'], '#7f9c9b', '#1d3a37', None, 6, .4, True, True))
all_.append(paint('dunes', S, 21, ['#d9a77c', '#eccb9d', '#f7e6c4'], '#d9ae82', '#7c4a2f', (.3, .28, .045, '#fff4d8'), 5, .5, False))
all_.append(paint('harbor', S, 34, ['#33485a', '#8c7f86', '#e2a27c'], '#6f7482', '#17232c', (.5, .42, .04, '#ffd9a8'), 6, .5, False, True))
all_.append(paint('forest', S, 47, ['#a8b9a4', '#cbd3bd', '#e8e6d2'], '#9db09b', '#1a2f20', None, 8, .3))
all_.append(paint('hill', S, 58, ['#8fb0c0', '#c7d6d3', '#f0ecd6'], '#a3b98f', '#3d5c2c', (.8, .2, .03, '#fffbe6'), 5, .5, False))
paint('wallpaper', (2000, 1250), 77, ['#0d1a1c', '#1e3a3a', '#5d6f5c', '#c08a56'], '#4b6058', '#080f0b', (.72, .4, .022, '#ffd49a'), 7, .46)
paint('wallpaper-day', (2000, 1250), 77, ['#86a5ab', '#b9cbbf', '#eadfbe'], '#9db3a6', '#33503a', (.72, .34, .026, '#fff3cf'), 7, .46)
