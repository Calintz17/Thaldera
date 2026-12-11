"""Genere img/fx/fire-atlas.webp : 24 images de 'Feu - Carre.webp' (une sur deux, bords arrondis retires, bord fondu en rond) en planche 6 x 4.
Sert a la zone libre Feu (assets/fxzone.js) : memes flammes que l'onglet Effet, semees en recouvrement sur la forme tracee.
Usage : python3 tools/make_fire_atlas.py"""
import os
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'img', 'fx', 'Feu - Carre.webp'); OUT = os.path.join(ROOT, 'img', 'fx', 'fire-atlas.webp')
COLS, ROWS, T, M = 6, 4, 288, 30
im = Image.open(SRC); n = im.n_frames; step = max(1, n // (COLS * ROWS))
sheet = Image.new('RGBA', (COLS * T, ROWS * T), (0, 0, 0, 0))
for k in range(COLS * ROWS):
    im.seek(min(n - 1, k * step)); f = im.convert('RGBA'); w, h = f.size
    f = f.crop((M, M, w - M, h - M)).resize((T, T), Image.LANCZOS); a = np.array(f).astype(np.float32)
    yy, xx = np.mgrid[0:T, 0:T]; r = np.hypot(xx - T / 2 + .5, yy - T / 2 + .5) / (T / 2); fe = np.clip((1 - r) / .3, 0, 1); fe = fe * fe * (3 - 2 * fe)   # plein jusqu a 70 % du rayon, nul au bord
    a[..., 3] *= fe; sheet.paste(Image.fromarray(a.astype(np.uint8), 'RGBA'), ((k % COLS) * T, (k // COLS) * T))
sheet.save(OUT, quality=80, method=6); print(OUT, sheet.size, round(os.path.getsize(OUT) / 1024), 'Ko')
