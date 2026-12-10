"""Genere img/fx/<Element> - Cone.webp : cone 5e (longueur L, largeur L au bout) anime a partir des frames
de '<Element> - Carre.webp'. Sommet au centre de l'image (rotation autour du sommet), longueur = 0,92 x demi-largeur.
Une onde de luminosite part du sommet vers le bout (boucle parfaite sur le nombre de frames).
Usage : python3 tools/make_cone_fx.py [Element ...]"""
import os, sys, struct, math, glob
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FX = os.path.join(ROOT, 'img', 'fx')
S = 512                     # cote de l'image finale
FR = .92                    # fraction de la demi-largeur occupee par la longueur du cone
L = S / 2 * FR              # longueur du cone en pixels
HW = L / 2                  # demi-largeur au bout : largeur = longueur (regle 5e)

def durations(path):
    d = open(path, 'rb').read(); p = 12; out = []
    while p < len(d):
        tag = d[p:p + 4]; sz = struct.unpack('<I', d[p + 4:p + 8])[0]
        if tag == b'ANMF': out.append(int.from_bytes(d[p + 20:p + 23], 'little') or 80)
        p += 8 + sz + (sz & 1)
    return out

def cone_mask():
    sc = 4; m = Image.new('L', (S * sc, S * sc), 0); dr = ImageDraw.Draw(m)
    c = S * sc / 2
    dr.polygon([(c, c), (c + L * sc, c - HW * sc), (c + L * sc, c + HW * sc)], fill=255)
    m = m.resize((S, S), Image.LANCZOS).filter(ImageFilter.GaussianBlur(2.2))
    return np.asarray(m, dtype=np.float32) / 255

def build(el):
    src = os.path.join(FX, el + ' - Carre.webp'); im = Image.open(src); n = im.n_frames; dur = durations(src)
    mask = cone_mask(); yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); dist = np.clip((xx - S / 2) / L, 0, 1)
    side = int(L * 1.08)    # zone de texture : couvre la boite du cone
    frames = []
    for k in range(n):
        im.seek(k); f = im.convert('RGBA'); w, h = f.size; cw = int(w * .8); ox = (w - cw) // 2
        t = f.crop((ox, ox, ox + cw, ox + cw)).resize((side, side), Image.LANCZOS)
        canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0)); canvas.paste(t, (int(S / 2), int(S / 2 - side / 2)))
        a = np.asarray(canvas, dtype=np.float32)
        wave = 1 + .22 * np.sin(2 * math.pi * (dist * 1.0 - k / n))
        a[..., :3] = np.clip(a[..., :3] * wave[..., None], 0, 255)
        a[..., 3] = a[..., 3] * mask * (.78 + .22 * (1 - dist))   # un peu plus dense pres du sommet
        frames.append(Image.fromarray(a.astype(np.uint8), 'RGBA'))
    out = os.path.join(FX, el + ' - Cone.webp')
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=dur[:n] if len(dur) >= n else 80, loop=0, quality=78, method=4, alpha_quality=90)
    # vignette de la bibliotheque
    k0 = n // 3; box = (int(S / 2 - 8), int(S / 2 - HW - 8), int(S / 2 + L + 8), int(S / 2 + HW + 8))
    t = frames[k0].crop(box); t.thumbnail((128, 128), Image.LANCZOS)
    th = Image.new('RGBA', (128, 128), (0, 0, 0, 0)); th.paste(t, ((128 - t.width) // 2, (128 - t.height) // 2))
    th.save(os.path.join(FX, 'th', el + ' - Cone.png'))
    print(el, n, 'frames', os.path.getsize(out) // 1024, 'KB')

if __name__ == '__main__':
    els = sys.argv[1:] or sorted(os.path.basename(p).split(' - ')[0] for p in glob.glob(os.path.join(FX, '* - Carre.webp')))
    for e in els: build(e)
