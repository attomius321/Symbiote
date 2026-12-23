"""The picture behind the glass: hills in fog, at dusk (dark) and in the morning (light).

Drawn here, so it is ours to ship. Writes src/wall-<theme>.webp, and src/wall-<theme>-soft.webp: the
same picture blurred by 30 px (at 2560) and a little richer in colour, 480 px wide. Glass that stands
still uses the soft one as its ground, so nothing is blurred while the app runs.
Needs numpy and ffmpeg: python3 wall.py
"""
import os
import subprocess
import numpy as np

W, H = 2560, 1440
HERE = os.path.dirname(os.path.abspath(__file__))
hexa = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
mix = lambda a, b, t: a * (1 - t) + b * t
smooth = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))


def noise(rng, waves, x):
    """One octave: random heights at whole numbers, a cosine between them."""
    p = rng.uniform(-1, 1, int(waves) + 3)
    f = x * waves
    i = f.astype(int)
    return mix(p[i], p[i + 1], (1 - np.cos((f - i) * np.pi)) / 2)


def ridge(rng, waves, rough):
    x = np.arange(W) / W
    return sum(noise(rng, waves * 2 ** k, x) * rough ** k for k in range(7)) / sum(rough ** k for k in range(7))


THEMES = {
    'dark': dict(
        sky=[(0, '#07111f'), (.20, '#10283d'), (.36, '#2b5166'), (.47, '#7d9090'), (.54, '#d6a77f'), (.62, '#c38d6f')],
        near='#050c13', far='#6f8587', fog='#8fa09c', glow=('#ffc996', .62, .52, .17, .55), haze=(.62, .05)),
    'light': dict(
        sky=[(0, '#86aeca'), (.20, '#adcadb'), (.36, '#d3e2e6'), (.47, '#f2ebdf'), (.54, '#fbe3c8'), (.62, '#f6dcc4')],
        near='#46707a', far='#c9d6d8', fog='#f1f4f1', glow=('#fff4dc', .62, .50, .20, .60), haze=(.80, .30)),
}
# Where each hill's crest lies, how high it swings, how many waves, how rough.
HILLS = [(.515, .035, 5, .42), (.560, .050, 4, .45), (.615, .060, 4, .47), (.680, .070, 3, .48), (.765, .080, 3, .50), (.875, .085, 2, .52)]


def draw(theme):
    t = THEMES[theme]
    y = np.arange(H)[:, None] / H
    x = np.arange(W)[None, :] / W
    at = [s for s, _ in t['sky']]
    img = np.stack([np.interp(y[:, 0], at, [hexa(c)[k] for _, c in t['sky']]) for k in range(3)], -1)[:, None, :].repeat(W, 1)
    c, gx, gy, r, power = t['glow']
    glow = np.exp(-(((x - gx) / (r * 1.9)) ** 2 + ((y - gy) / r) ** 2))[..., None] * power
    img = mix(img, hexa(c), glow)
    rng = np.random.default_rng(11)
    for n, (base, swing, waves, rough) in enumerate(HILLS):
        d = n / (len(HILLS) - 1)
        crest = base - swing * ridge(rng, waves, rough)[None, :]
        body = mix(hexa(t['far']), hexa(t['near']), smooth(np.array(d) * .98 + .02))
        # Fog lies at the foot of a hill, before the next one; the last light catches the far crests.
        deep = np.clip((y - crest) / (.17 - .05 * d), 0, 1)[..., None]
        hill = mix(body, hexa(t['fog']), smooth(deep) * mix(t['haze'][0], t['haze'][1], d) * .62)
        hill = mix(hill, hexa(c), glow * (1 - d) * .55)
        edge = np.clip((y - crest) * H / (2.6 - 1.5 * d), 0, 1)[..., None]
        img = mix(img, hill, edge)
    img = img + np.random.default_rng(3).normal(0, 1.1 / 255, (H, W, 1))  # Grain, so the sky does not band.
    return (np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)


def write(raw, name, *filters, quality='84'):
    args = ['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-i', '-']
    if filters:
        args += ['-vf', ','.join(filters)]
    subprocess.run([*args, '-frames:v', '1', '-c:v', 'libwebp', '-quality', quality, os.path.join(HERE, 'src', name)], input=raw.tobytes(), check=True)


for theme in THEMES:
    raw = draw(theme)
    write(raw, f'wall-{theme}.webp')
    write(raw, f'wall-{theme}-soft.webp', 'gblur=sigma=30:steps=3', 'eq=saturation=1.35', 'scale=480:-1:flags=area', quality='97')
