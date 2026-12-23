#!/usr/bin/env python3
"""Symbiote's background pictures (V119, decision 1259), drawn here, so they are ours to ship.

    python3 scripts/viewer/backgrounds.py [name…] [--full <folder>]

Writes packages/viewer/public/backgrounds/<name>-<theme>.webp, the soft copy behind the glass (480 px
wide, blurred, its light in the band `packages/viewer/src/shell/background-picture.ts` keeps), and
<name>-<theme>-tile.webp, the picture itself, small, for Settings' tiles. `--full` also writes each at
2560 x 1440. Needs numpy and ffmpeg.
"""
import os
import subprocess
import sys

import numpy as np

W, H = 2560, 1440
SOFT = (480, 270)
TILE = (320, 180)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../packages/viewer/public/backgrounds')

X = np.arange(W)[None, :] / W
Y = np.arange(H)[:, None] / H


def rgb(text):
    return np.array([int(text[i : i + 2], 16) for i in (1, 3, 5)], float) / 255


def mix(a, b, t):
    return a * (1 - t) + b * t


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def noise(rng, waves, x):
    """One octave over x: random heights at whole numbers, a cosine between them."""
    p = rng.uniform(-1, 1, int(waves) + 3)
    f = x * waves
    i = f.astype(int)
    return mix(p[i], p[i + 1], (1 - np.cos((f - i) * np.pi)) / 2)


def ridge(rng, waves, rough, octaves=7):
    x = np.arange(W) / W
    total = sum(noise(rng, waves * 2**k, x) * rough**k for k in range(octaves))
    return total / sum(rough**k for k in range(octaves))


def field(rng, across, down):
    """Smooth noise over the picture: random heights on a grid, a cosine between them."""
    p = rng.uniform(-1, 1, (down + 2, across + 2))
    fx, fy = X[0] * across, Y[:, 0] * down
    ix, iy = fx.astype(int), fy.astype(int)
    tx = ((1 - np.cos((fx - ix) * np.pi)) / 2)[None, :]
    ty = ((1 - np.cos((fy - iy) * np.pi)) / 2)[:, None]
    top = mix(p[iy][:, ix], p[iy][:, ix + 1], tx)
    low = mix(p[iy + 1][:, ix], p[iy + 1][:, ix + 1], tx)
    return mix(top, low, ty)


def sky(stops):
    at = [s for s, _ in stops]
    column = np.stack([np.interp(Y[:, 0], at, [rgb(c)[k] for _, c in stops]) for k in range(3)], -1)
    return column[:, None, :].repeat(W, 1)


def glow(x, y, wide, high, power):
    return np.exp(-(((X - x) / wide) ** 2 + ((Y - y) / high) ** 2))[..., None] * power


def hills(theme):
    """Hills in fog, at dusk and in the morning."""
    t = {
        'dark': dict(
            sky=[(0, '#07111f'), (0.20, '#10283d'), (0.36, '#2b5166'), (0.47, '#7d9090'), (0.54, '#d6a77f'), (0.62, '#c38d6f')],
            near='#050c13', far='#6f8587', fog='#8fa09c', sun='#ffc996', power=0.55, at=(0.62, 0.52, 0.17), haze=(0.62, 0.05)),
        'light': dict(
            sky=[(0, '#86aeca'), (0.20, '#adcadb'), (0.36, '#d3e2e6'), (0.47, '#f2ebdf'), (0.54, '#fbe3c8'), (0.62, '#f6dcc4')],
            near='#46707a', far='#c9d6d8', fog='#f1f4f1', sun='#fff4dc', power=0.60, at=(0.62, 0.50, 0.20), haze=(0.80, 0.30)),
    }[theme]
    gx, gy, r = t['at']
    light = glow(gx, gy, r * 1.9, r, t['power'])
    img = mix(sky(t['sky']), rgb(t['sun']), light)
    rng = np.random.default_rng(11)
    # Where each hill's crest lies, how high it swings, how many waves, how rough.
    rows = [(0.515, 0.035, 5, 0.42), (0.560, 0.050, 4, 0.45), (0.615, 0.060, 4, 0.47), (0.680, 0.070, 3, 0.48), (0.765, 0.080, 3, 0.50), (0.875, 0.085, 2, 0.52)]
    for n, (base, swing, waves, rough) in enumerate(rows):
        d = n / (len(rows) - 1)
        crest = base - swing * ridge(rng, waves, rough)[None, :]
        body = mix(rgb(t['far']), rgb(t['near']), smooth(np.array(d) * 0.98 + 0.02))
        # Fog lies at the foot of a hill, before the next one; the last light catches the far crests.
        deep = np.clip((Y - crest) / (0.17 - 0.05 * d), 0, 1)[..., None]
        hill = mix(body, rgb(t['fog']), smooth(deep) * mix(t['haze'][0], t['haze'][1], d) * 0.62)
        hill = mix(hill, rgb(t['sun']), light * (1 - d) * 0.55)
        img = mix(img, hill, np.clip((Y - crest) * H / (2.6 - 1.5 * d), 0, 1)[..., None])
    return img


def forest(theme):
    """Pines in mist."""
    t = {
        'dark': dict(sky=[(0, '#0b1f21'), (0.35, '#24494a'), (0.62, '#6f9186')], far='#6b9186', near='#040f0f', mist='#93b0a1', haze=(0.78, 0.10), sun='#dfe3bd', power=0.38),
        'light': dict(sky=[(0, '#a3c8c3'), (0.35, '#d0e3dc'), (0.62, '#f3f4e8')], far='#cbddd4', near='#41705f', mist='#f4f7f0', haze=(0.9, 0.42), sun='#fffbe6', power=0.55),
    }[theme]
    light = glow(0.36, 0.34, 0.36, 0.26, t['power'])
    img = mix(sky(t['sky']), rgb(t['sun']), light)
    rng = np.random.default_rng(23)
    x = np.arange(W, dtype=float)
    # Each row: its ground, how many pines, how tall, and how far the ground rises and falls.
    rows = [(0.47, 210, 0.055, 0.050), (0.545, 170, 0.075, 0.060), (0.64, 120, 0.110, 0.065), (0.765, 84, 0.160, 0.070), (0.95, 52, 0.250, 0.060)]
    for n, (base, count, tall, roll) in enumerate(rows):
        d = n / (len(rows) - 1)
        ground = base - roll * ridge(rng, 2, 0.45, 5)
        top = ground.copy()
        for at in np.linspace(-40, W + 40, count) + rng.uniform(-0.8, 0.8, count) * W / count:
            size = tall * rng.uniform(0.45, 1.0) ** 0.8
            half = size * H * rng.uniform(0.17, 0.23)
            from_, to = int(max(0, at - half * 1.3)), int(min(W, at + half * 1.3))
            if to <= from_:
                continue
            across = np.abs(x[from_:to] - at) / half
            # A pine: a narrow cone, its edge stepping out at each whorl, no two sides alike.
            whorls = 6 + int(size * 26)
            wild = 0.10 * np.sin(across * whorls * 6.3 + rng.uniform(0, 6)) * across + rng.normal(0, 0.012, to - from_)
            cone = np.clip(1 - across**0.86 + wild, 0, 1) * size
            foot = ground[int(np.clip(at, 0, W - 1))] + 0.012
            top[from_:to] = np.minimum(top[from_:to], foot - cone)
        top = top[None, :]
        body = mix(rgb(t['far']), rgb(t['near']), smooth(np.array(d) * 0.96 + 0.02))
        deep = np.clip((Y - ground[None, :] + tall * 0.9) / (tall * 1.9 + 0.05), 0, 1)[..., None]
        trees = mix(body, rgb(t['mist']), smooth(deep) * mix(t['haze'][0], t['haze'][1], d) * 0.86)
        trees = mix(trees, rgb(t['sun']), light * (1 - d) * 0.42)
        img = mix(img, trees, np.clip((Y - top) * H / (2.2 - 1.0 * d), 0, 1)[..., None])
    return img


def dunes(theme):
    """Sand under a rose sky: long backs, the light on one side of each."""
    t = {
        'dark': dict(sky=[(0, '#15142e'), (0.25, '#38294f'), (0.42, '#82506b'), (0.52, '#d58d7a')], lit=('#cf9073', '#9c6450'), shade=('#8a5560', '#1d1322'), sun='#ffd3a8', power=0.45),
        'light': dict(sky=[(0, '#a9bfe0'), (0.25, '#d2d3e6'), (0.42, '#f2d9d6'), (0.52, '#fbe4cf')], lit=('#fae6d0', '#f2cfa6'), shade=('#ecccbc', '#bd8a76'), sun='#fff6e2', power=0.6),
    }[theme]
    light = glow(0.30, 0.50, 0.36, 0.15, t['power'])
    img = mix(sky(t['sky']), rgb(t['sun']), light)
    x = X[0]
    # Each dune: its height, and the slow waves its back is made of (how high, how many, from where).
    rows = [
        (0.535, [(0.016, 1.1, 0.3), (0.007, 2.7, 1.9)]),
        (0.585, [(0.030, 0.8, 2.4), (0.010, 2.1, 0.7)]),
        (0.660, [(0.050, 0.7, 5.3), (0.014, 1.7, 2.2)]),
        (0.775, [(0.075, 0.6, 1.7), (0.018, 1.5, 4.0)]),
        (0.930, [(0.090, 0.5, 4.3), (0.020, 1.3, 0.9)]),
    ]
    rng = np.random.default_rng(38)
    for n, (base, waves) in enumerate(rows):
        d = n / (len(rows) - 1)
        crest = base + sum(high * np.sin(2 * np.pi * many * x + start) for high, many, start in waves)
        slope = np.gradient(crest) * W
        # The edge between light and shade leaves the ridge at its top and winds down the dune.
        run = np.clip((Y - crest[None, :]) / 0.26, 0, 1)
        lean = slope[None, :] * 5.2 + (run - 0.15) * 1.6 + field(rng, 3, 3) * 1.1 * run
        side = smooth(0.5 + lean * 1.1)
        body = mix(mix(rgb(t['lit'][0]), rgb(t['lit'][1]), d), mix(rgb(t['shade'][0]), rgb(t['shade'][1]), d), side[..., None])
        ripple = np.sin((Y - crest[None, :]) * H / (3 + 7 * d) + field(rng, 7, 5) * 6) * 0.010 * d
        body = np.clip(body + ripple[..., None], 0, 1)
        body = mix(body, rgb(t['sun']), light * (1 - d) * 0.5)
        img = mix(img, body, np.clip((Y - crest[None, :]) * H / 2.2, 0, 1)[..., None])
    return img


def sea(theme):
    """The sea at first light."""
    t = {
        'dark': dict(sky=[(0, '#081425'), (0.28, '#123c58'), (0.46, '#3f8191'), (0.55, '#a9c3b5')], deep='#04121d', far='#4b8791', sun='#ffe3b8', power=0.6, gleam='#ffe0b0'),
        'light': dict(sky=[(0, '#7fb4d3'), (0.28, '#b1d5e2'), (0.46, '#e0eee9'), (0.55, '#fbf0dc')], deep='#3f88a0', far='#cfe5e6', sun='#fffaea', power=0.75, gleam='#ffffff'),
    }[theme]
    light = glow(0.42, 0.52, 0.34, 0.13, t['power'])
    img = mix(sky(t['sky']), rgb(t['sun']), light)
    rng = np.random.default_rng(5)
    line = 0.555
    # Down the picture is nearer: waves grow, and the sea darkens.
    near = np.clip((Y - line) / (1 - line), 0, 1)
    swell = np.zeros((H, W))
    for k in range(6):
        scale = 2**k
        phase = field(rng, 3 + 2 * k, 14) * 3.2
        swell += np.sin(np.log1p(near * 34) * (7 + 5 * scale) + phase + X * (3 + 4 * k)) / (1 + k * 0.75)
    swell /= 3.2
    water = mix(rgb(t['far']), rgb(t['deep']), smooth(near**0.72)[..., None])
    water = np.clip(water + (swell * (0.025 + 0.06 * near))[..., None], 0, 1)
    path = np.exp(-(((X - 0.42) / (0.035 + 0.16 * near)) ** 2)) * np.clip(swell * 1.5 + 0.35, 0, 1) * (1 - near * 0.72)
    water = mix(water, rgb(t['gleam']), (path * 0.75)[..., None])
    img = mix(img, water, np.clip((Y - line) * H / 2.5, 0, 1)[..., None])
    # A far shore, low on the horizon.
    shore = line - 0.02 * np.clip(ridge(rng, 4, 0.5) + 0.25, 0, 1) * np.clip((np.arange(W) / W - 0.55) * 5, 0, 1)
    land = mix(rgb(t['far']), rgb(t['deep']), 0.45)
    return mix(img, land, (np.clip((Y - shore[None, :]) * H / 1.6, 0, 1) * (Y < line))[..., None] * 0.85)


def aurora(theme):
    """Northern lights over dark hills; in the morning, their colours in the sky."""
    t = {
        'dark': dict(sky=[(0, '#070b1c'), (0.5, '#0c1f33'), (0.8, '#16384a')], low='#3fe0a0', high='#8a5cf0', hill=('#0c2230', '#03080f'), power=0.95),
        'light': dict(sky=[(0, '#c3c9f0'), (0.5, '#dfe6f6'), (0.8, '#f4f3ee')], low='#8fe3c8', high='#c3a6f2', hill=('#b9cfd6', '#6d929f'), power=0.72),
    }[theme]
    img = sky(t['sky'])
    rng = np.random.default_rng(4)
    if theme == 'dark':
        stars = np.random.default_rng(9)
        for _ in range(420):
            sx, sy, s = int(stars.uniform(0, W - 2)), int(stars.uniform(0, H * 0.6)), stars.uniform(0.15, 0.75) ** 2
            img[sy : sy + 2, sx : sx + 2] += s
    for base, tall, power in [(0.50, 0.42, 0.8), (0.62, 0.36, 1.0), (0.44, 0.30, 0.55)]:
        foot = base + 0.12 * ridge(rng, 2, 0.45, 4)[None, :]
        rays = 0.62 + 0.38 * ridge(rng, 26, 0.7, 4)[None, :]
        reach = tall * (0.75 + 0.5 * ridge(rng, 5, 0.5, 4)[None, :])
        above = (foot - Y) / reach
        body = np.where(above >= 0, np.exp(-above * 2.6), np.exp(above * 26)) * rays * np.clip(0.6 + ridge(rng, 2, 0.4, 3)[None, :], 0.12, 1)
        ink = mix(rgb(t['low']), rgb(t['high']), smooth(np.clip(above * 1.25, 0, 1))[..., None])
        amount = (np.clip(body, 0, 1) * power * t['power'])[..., None]
        img = 1 - (1 - img) * (1 - ink * amount * 0.8) if theme == 'dark' else mix(img, ink, amount * 0.85)
    for n, (base, swing, waves) in enumerate([(0.80, 0.05, 4), (0.90, 0.07, 3)]):
        crest = base - swing * ridge(rng, waves, 0.5)[None, :]
        img = mix(img, rgb(t['hill'][n]), np.clip((Y - crest) * H / 2, 0, 1)[..., None])
    return img


def folded(ground, sheets, seed, lift):
    """Sheets laid over each other, each lit along its upper edge: (height, waves, near ink, far ink)."""
    rng = np.random.default_rng(seed)
    x = X[0]
    img = sky(ground)
    for base, waves, edge, body in sheets:
        crest = base + sum(high * np.sin(2 * np.pi * many * x + start) for high, many, start in waves)
        below = Y - crest[None, :]
        # From its edge down, a sheet turns from its light ink to its dark one, more on one side.
        turn = smooth(np.clip(below / (0.34 + 0.10 * field(rng, 3, 2)), 0, 1))
        across = 0.5 + 0.5 * np.sin(2 * np.pi * (X * 0.8 + base * 1.7))
        ink = mix(rgb(edge), rgb(body), np.clip(turn * 0.85 + across * 0.22, 0, 1)[..., None])
        ink = np.clip(ink + (np.exp(-np.clip(below, 0, 1) * 150) * lift)[..., None], 0, 1)
        # The shadow it casts on the sheet behind.
        shadow = np.exp(np.clip(below, -1, 0) * 26) * 0.34
        img = img * (1 - (shadow * (below < 0))[..., None])
        img = mix(img, ink, np.clip(below * H / 2.2 + 0.5, 0, 1)[..., None])
    return img


def sheets(inks):
    waves = [
        (0.20, [(0.100, 0.7, 0.4), (0.030, 1.6, 2.0)]),
        (0.36, [(0.120, 0.6, 2.2), (0.028, 1.4, 5.1)]),
        (0.53, [(0.110, 0.7, 4.0), (0.030, 1.3, 1.2)]),
        (0.70, [(0.110, 0.6, 5.6), (0.026, 1.5, 3.3)]),
        (0.88, [(0.100, 0.7, 1.2), (0.024, 1.4, 0.2)]),
    ]
    return [(base, wave, *ink) for (base, wave), ink in zip(waves, inks)]


def canyon(theme):
    """Folds of rock, from the sky's blue down to ember."""
    if theme == 'dark':
        inks = [('#4f86a8', '#1f4a69'), ('#c4705a', '#6b3344'), ('#e08a55', '#8a3f35'), ('#a8483f', '#4a1f2c'), ('#5a2a38', '#190d17')]
        return folded([(0, '#0b2036'), (0.4, '#2f6484')], sheets(inks), 7, 0.10)
    inks = [('#dcebf2', '#a9cbdc'), ('#f8d9c8', '#e5a994'), ('#fce3c4', '#f0b98c'), ('#f3c3ac', '#d98f7c'), ('#e3a792', '#b86f66')]
    return folded([(0, '#8fbad4'), (0.4, '#d3e6ee')], sheets(inks), 7, 0.05)


def graphite(theme):
    """The same folds in grey: glass without a colour."""
    if theme == 'dark':
        inks = [('#5c5c62', '#323236'), ('#6c6c73', '#36363b'), ('#5f5f66', '#2a2a2e'), ('#4a4a50', '#1f1f22'), ('#36363b', '#121214')]
        return folded([(0, '#26262a'), (0.4, '#45454a')], sheets(inks), 7, 0.07)
    inks = [('#f3f3f5', '#d2d2d8'), ('#f8f8fa', '#cfcfd6'), ('#f1f1f4', '#c4c4cc'), ('#e6e6ea', '#b8b8c1'), ('#d9d9df', '#a8a8b2')]
    return folded([(0, '#c9c9d0'), (0.4, '#e6e6ea')], sheets(inks), 7, 0.04)


PICTURES = {'hills': hills, 'sea': sea, 'forest': forest, 'dunes': dunes, 'canyon': canyon, 'aurora': aurora, 'graphite': graphite}

# ---- the band: as background-picture.ts, whose tests hold its rules ----

BAND = {'dark': 170, 'light': 110}
PANE = {'dark': ((20, 24, 31), 0.675), 'light': ((247, 249, 251), 0.575)}
MARGIN = 5


def seen(theme, pixels):
    """The luminance of colours (0-255) through the theme's clearest pane."""
    colour, alpha = PANE[theme]
    c = (np.array(colour) * alpha + pixels * (1 - alpha)) / 255
    linear = np.where(c <= 0.03928, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return linear @ np.array([0.2126, 0.7152, 0.0722])


def into_band(theme, pixels, margin=MARGIN):
    to = 0 if theme == 'dark' else 255
    end = BAND['dark'] - margin if theme == 'dark' else BAND['light'] + margin
    limit = seen(theme, np.array([end] * 3, float))
    inside = (lambda p: seen(theme, p) <= limit) if theme == 'dark' else (lambda p: seen(theme, p) >= limit)
    low, high = np.zeros(pixels.shape[:2]), np.ones(pixels.shape[:2])
    for _ in range(12):
        k = (low + high) / 2
        ok = inside(pixels + (to - pixels) * k[..., None])
        low, high = np.where(ok, low, k), np.where(ok, k, high)
    pull = np.where(inside(pixels), 0, high)
    whole = np.quantile(pull, 0.98)
    k = np.maximum(pull, whole)[..., None]
    return pixels + (to - pixels) * k


def ffmpeg(raw, size, name, filters=(), quality='84'):
    run = ['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{size[0]}x{size[1]}', '-i', '-']
    if filters:
        run += ['-vf', ','.join(filters)]
    return subprocess.run([*run, *name], input=raw.tobytes(), check=True, capture_output=True).stdout


def webp(quality, path):
    return ['-frames:v', '1', '-c:v', 'libwebp', '-quality', str(quality), path]


def write(name, theme, full):
    img = PICTURES[name](theme)
    img = img + np.random.default_rng(3).normal(0, 1.1 / 255, (H, W, 1))  # Grain, so a sky does not band.
    raw = (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)
    if full:
        ffmpeg(raw, (W, H), webp(84, os.path.join(full, f'{name}-{theme}.webp')))
    ffmpeg(raw, (W, H), webp(78, os.path.join(OUT, f'{name}-{theme}-tile.webp')), [f'scale={TILE[0]}:{TILE[1]}:flags=area'])
    soft = ffmpeg(raw, (W, H), ['-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], ['gblur=sigma=30:steps=3', 'eq=saturation=1.35', f'scale={SOFT[0]}:{SOFT[1]}:flags=area'])
    pixels = np.frombuffer(soft, np.uint8).reshape(SOFT[1], SOFT[0], 3).astype(float)
    kept = (np.clip(into_band(theme, pixels), 0, 255) + 0.5).astype(np.uint8)
    ffmpeg(kept, SOFT, webp(94, os.path.join(OUT, f'{name}-{theme}.webp')))


def main():
    args = sys.argv[1:]
    full = None
    if '--full' in args:
        at = args.index('--full')
        full = args[at + 1]
        del args[at : at + 2]
        os.makedirs(full, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    for name in args or PICTURES:
        for theme in ('dark', 'light'):
            write(name, theme, full)


if __name__ == '__main__':
    main()
