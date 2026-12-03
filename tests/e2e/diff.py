"""Compare deux dossiers de captures. Usage : python3 diff.py avant apres [seuil_pour_cent_en_fraction, defaut 0.002]"""
import sys, os
from PIL import Image, ImageChops
a, b = sys.argv[1], sys.argv[2]; thr = float(sys.argv[3]) if len(sys.argv) > 3 else 0.002
bad = []
for f in sorted(os.listdir(a)):
    if not os.path.exists(f'{b}/{f}'): bad.append((f, 'absent')); continue
    x = Image.open(f'{a}/{f}').convert('RGB'); y = Image.open(f'{b}/{f}').convert('RGB')
    if x.size != y.size: bad.append((f, 'taille', x.size, y.size)); continue
    d = ImageChops.difference(x, y).convert('L').point(lambda v: 255 if v > 24 else 0)
    r = d.histogram()[255] / (x.size[0] * x.size[1])
    if r > thr: bad.append((f, round(r * 100, 2)))
print(len(bad), 'ecarts >', thr * 100, '%')
for t in bad: print(' ', t)
sys.exit(1 if bad else 0)
