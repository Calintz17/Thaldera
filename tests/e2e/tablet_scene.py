"""Banc tablette de la scene joueur (iPad portrait et paysage) : le bouton plein ecran ne chevauche jamais la pastille musique,
reste accessible quand la fiche est depliee et fonctionne depuis la fiche.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/tablet_scene.py <dossier>"""
import sys, os
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/tabsc'; os.makedirs(OUT, exist_ok=True)
base = serve(port=8852); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
def sc(rev, k): return {'id': 'main', 'rev': rev, 'data': {'k': k, 't': 'Uruzal', 'n': 0, 's': [{'i': 'img/cartes/agran.webp', 'c': 'Legende'}]}}
mus = {'id': 'music', 'rev': 3, 'data': {'src': 'x.mp3', 't': 'Balamor - Chant de sacrifice', 'on': True}}
RECT = "s=>{const e=[...document.querySelectorAll(s)].find(x=>{const r=x.getBoundingClientRect();return r.width>0&&getComputedStyle(x).display!=='none'});if(!e)return null;const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}"
def inter(a, b): return not (a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1])
with sync_playwright() as p:
    for k in ('land', 'map'):
        for tag, size in (('portrait', (820, 1180)), ('paysage', (1180, 820))):
            b, ctx, page = browser(p, mobile=True, gm=False, data={'live_scene': [sc(5, k), mus]}, size=size, dsf=1); errs = []
            page.on('pageerror', lambda e: errs.append(str(e)[:150]))
            page.add_init_script("localStorage.setItem('lp-me','philippa')")
            page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(2200)
            fs = page.evaluate(RECT, '.sc-fs'); chip = page.evaluate(RECT, '.sc-music')
            check(f'{k} {tag} : bouton plein ecran et pastille presents', fs and chip, f'{fs} {chip}')
            if fs and chip:
                check(f'{k} {tag} : pas de chevauchement', not inter(fs, chip), f'{fs} {chip}')
                check(f'{k} {tag} : bouton dans l\'ecran', fs[2] <= size[0] and fs[3] <= size[1])
            page.screenshot(path=f'{OUT}/{k}_{tag}.png')
            if k == 'land':
                page.tap('[data-sc="full"]'); page.wait_for_timeout(1500)
                f2 = page.evaluate(RECT, '.sc-sh .sc-fs')
                check(f'{tag} : fiche depliee, bouton plein ecran visible', f2 and f2[0] >= 0 and f2[2] <= size[0], str(f2))
                page.screenshot(path=f'{OUT}/{k}_{tag}_fiche.png')
                page.tap('.sc-sh .sc-fs'); page.wait_for_timeout(900)
                check(f'{tag} : plein ecran depuis la fiche', page.evaluate("document.getElementById('sc-ov').classList.contains('fs')"))
                vis = page.evaluate("(()=>{const r=document.querySelector('.sc-frame').getBoundingClientRect();return r.width>200&&r.height>100})()")
                check(f'{tag} : l\'image est affichee en plein ecran', vis)
            check(f'{k} {tag} : aucune exception', not errs, str(errs)); b.close()
print('\nECHECS :', fails) if fails else print('\nTout OK')
sys.exit(1 if fails else 0)
