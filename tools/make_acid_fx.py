"""Genere img/fx/Acide - Carre / Cercle / Mur .webp en rejouant le shader d'acide de assets/fxzone.js (FXZ.create, k:'acid', under:0).
Meme rendu que la zone libre Acide. Boucle parfaite : 60 images de 100 ms = 6 s (periode du shader). Le cone se genere ensuite avec
`python3 tools/make_cone_fx.py Acide`.
Usage : python3 tools/make_acid_fx.py [Carre|Cercle|Mur ...]    (Chrome + playwright + pillow, comme tests/e2e)"""
import os, sys, io, base64, math
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tests', 'e2e'))
from common import serve, browser, sync_playwright
N, FRAMES, DUR = 300, 60, 100
M = 40   # marge hors cadre pour les formes rectangulaires : le polygone arrondit ses coins, on ne garde que le centre
SHAPES = {   # nom : (largeur monde, hauteur monde, forme, taille de sortie)
    'Carre': (N, N, 'q', (320, 320)),
    'Cercle': (N, N, 'c', (320, 320)),
    'Mur': (900, 150, 'q', (720, 120)),
}
JS = """([w,h,shape,n])=>{const hd=document.createElement('div');document.body.appendChild(hd);
 const m=shape==='c'?0:40;const pts=shape==='c'?Array.from({length:72},(_,i)=>[w/2+w/2*Math.cos(i/72*6.2832),h/2+h/2*Math.sin(i/72*6.2832)]):[[-m,-m],[w+m,-m],[w+m,h+m],[-m,h+m]];
 const it=FXZ.create({k:'acid',pts,a:100,under:0});hd.appendChild(it.el);window.__it=it;
 const cv=it.el;return {w:cv.width,h:cv.height}}"""
base = serve(port=8851)
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=False, data={}, size=(900, 600), dsf=1)
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1200)
    for name, (w, h, sh, out) in SHAPES.items():
        if len(sys.argv) > 1 and name not in sys.argv[1:]: continue
        sz = page.evaluate(JS, [w, h, sh, 0]); S = sz['w'] / (w + 28 + (2 * M if sh == 'q' else 0))
        inset = round((14 + (M if sh == 'q' else 0)) * S)
        frames = []
        for i in range(FRAMES):
            url = page.evaluate("(t)=>{__it.draw(t);return __it.el.toDataURL('image/png')}", i * DUR)
            im = Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('RGBA')
            im = im.crop((inset, inset, sz['w'] - inset, sz['h'] - inset))
            frames.append(im.resize(out, Image.LANCZOS))
        path = os.path.join(ROOT, 'img', 'fx', f'Acide - {name}.webp')
        frames[0].save(path, save_all=True, append_images=frames[1:], duration=DUR, loop=0, quality=72, method=6, minimize_size=False, allow_mixed=False)
        print(name, out, len(frames), 'images', round(os.path.getsize(path) / 1024), 'Ko')
    b.close()
