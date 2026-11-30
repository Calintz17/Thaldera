#!/usr/bin/env python3 -I
"""Fabrique les visuels de presentation (paysage + PNJ + bandeau blanc + titre).

Usage, depuis la racine du depot :  python3 -I tools/build_presentation.py [id ...]
Lit tools/presentation/presentations.json, ecrit img/presentations/<id>.webp (1800 x 1350).
Champs : id, paysage, pnj, titre, sous, couleur (hex, sinon couleur dominante du PNJ), cote ("gauche" : PNJ a gauche, texte a droite ; "droite" : l'inverse).
"""
import asyncio, colorsys, json, os, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CFG = ROOT / 'tools/presentation/presentations.json'
OUT = ROOT / 'img/presentations'
SCALE = 1.6  # 1125 px -> 1800 px

def dominant(path):
    im = Image.open(path).convert('RGBA')
    im.thumbnail((120, 120))
    bins = {}
    for r, g, b, a in im.getdata():
        if a < 200:
            continue
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if s < .22 or v < .18 or v > .92:
            continue
        k = (int(h * 24), int(s * 3))
        bins.setdefault(k, []).append((h, s, v))
    if not bins:
        return '#3B3B3B'
    pts = max(bins.values(), key=len)
    h = sum(p[0] for p in pts) / len(pts)
    s = min(.55, sum(p[1] for p in pts) / len(pts))
    r, g, b = colorsys.hsv_to_rgb(h, s, .32)
    return '#%02X%02X%02X' % (round(r * 255), round(g * 255), round(b * 255))

async def render(items):
    from playwright.async_api import async_playwright
    tpl = (ROOT / 'tools/presentation/template.html').resolve().as_uri()
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
        for it in items:
            pg = await b.new_page(viewport={'width': 1125, 'height': 843}, device_scale_factor=SCALE)
            await pg.goto(tpl)
            pnj = ROOT / it['pnj']
            col = it.get('couleur') or dominant(pnj)
            side = 'd' if it.get('cote') == 'droite' else 'g'
            await pg.evaluate("""([bg,pnj,t,s,c,side])=>new Promise(res=>{
              document.body.className=side;
              document.getElementById('c').style.setProperty('--c',c);
              document.getElementById('t').textContent=t; document.getElementById('s').textContent=s;
              let n=2; const ok=()=>{if(--n===0)document.fonts.ready.then(()=>res())};
              const a=document.getElementById('bg'),b=document.getElementById('pnj');
              a.onload=ok;b.onload=ok;a.src=bg;b.src=pnj;})""",
              [(ROOT / it['paysage']).resolve().as_uri(), pnj.resolve().as_uri(), it['titre'], it.get('sous', ''), col, side])
            await pg.wait_for_timeout(300)
            png = OUT / (it['id'] + '.png')
            await pg.locator('#c').screenshot(path=str(png))
            im = Image.open(png).convert('RGB').resize((1800, 1350), Image.LANCZOS)
            im.save(OUT / (it['id'] + '.webp'), 'WEBP', quality=90, method=6)
            png.unlink()
            print(it['id'], col, os.path.getsize(OUT / (it['id'] + '.webp')) // 1024, 'Ko')
            await pg.close()
        await b.close()

if __name__ == '__main__':
    items = json.load(open(CFG, encoding='utf-8'))
    if len(sys.argv) > 1:
        items = [i for i in items if i['id'] in sys.argv[1:]]
    asyncio.run(render(items))
