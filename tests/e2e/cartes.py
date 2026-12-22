"""Banc des maps integrees : chaque carte de la liste Map du poste MJ existe, la carte Uruzal Rituel du serpent est listee dans Uruzal et se diffuse dans le VTT.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/cartes.py <dossier>"""
import sys, os
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/cartes'; os.makedirs(OUT, exist_ok=True)
base = serve(port=8881); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=True, size=(1440, 900), dsf=1); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1800)
    page.click('#gmsw'); page.wait_for_timeout(400); page.click('#mjbtn'); page.wait_for_timeout(2500)
    page.click('.mj-pick .sc-tabs button:text-is("Map")'); page.wait_for_timeout(600)
    page.fill('#sc-q', 'rituel'); page.wait_for_timeout(600)
    rows = page.evaluate("[...document.querySelectorAll('.mj-pick .sc-list [data-g=map]')].map(e=>e.innerText.replace(/\\s+/g,' ').trim())")
    check('la map Rituel du serpent est dans la liste', len(rows) == 1 and 'Rituel du serpent' in rows[0] and 'Uruzal' in rows[0], str(rows))
    res = page.evaluate("fetch('img/cartes/uruzal-rituel-serpent.webp').then(r=>[r.status,r.headers.get('content-type')])")
    check('le fichier de la carte est servi', res[0] == 200 and 'webp' in res[1], str(res))
    page.fill('#sc-q', ''); page.wait_for_timeout(400)
    allm = page.evaluate("[...document.querySelectorAll('.mj-pick .sc-list [data-g=map]')].length")
    check('liste des maps non vide', allm >= 25, str(allm))
    page.fill('#sc-q', 'rituel'); page.wait_for_timeout(500)
    page.click('.mj-pick .sc-list [data-g=map]'); page.wait_for_timeout(1800)
    page.screenshot(path=f'{OUT}/rituel.png')
    img = page.evaluate("(()=>{const i=[...document.querySelectorAll('img')].find(x=>x.src.includes('uruzal-rituel-serpent'));return i?[i.naturalWidth,i.naturalHeight,i.complete]:null})()")
    check('la carte est chargee dans le VTT', img and img[0] == 2048 and img[1] == 1536 and img[2], str(img))
    check('aucune exception', not errs, str(errs)); b.close()
print('\nECHECS :', fails) if fails else print('\nTout OK')
sys.exit(1 if fails else 0)
