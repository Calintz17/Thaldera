"""Banc des jets de mort : cases au-dessus d'un token a 0 PV, popup, 3 coeurs = retour a 1 PV, 3 crânes = mort.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/deathsaves.py <dossier>"""
import sys, os
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ds'; os.makedirs(OUT, exist_ok=True)
data = {'vtt_map': [{'id': 'tm', 'rev': 1, 'data': {'grid': {'size': 70, 'x': 0, 'y': 0}, 'opt': {'hp': True}}}],
        'characters': [{'id': 'harfang', 'rev': 1, 'state': {'hp': 0}}],
        'vtt_token': [{'id': 'th', 'rev': 1, 'data': {'x': 400, 'y': 400, 'w': 120, 'n': 'Harfang', 'pj': 'harfang', 'src': 'img/tokens/chouette-r.webp'}}]}
base = serve(port=8832); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=False, data=data, size=(1200, 800), dsf=1); errs = []
    page.add_init_script("localStorage.setItem('lp-me','harfang')")
    page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    page.evaluate("(()=>{const h=document.createElement('div');h.style.cssText='position:fixed;inset:0;z-index:999';document.body.appendChild(h);__vtt.mount(h);__vtt.setMap({id:'tm',src:'img/cartes/agran.webp',title:'t'})})()"); page.wait_for_timeout(2500)
    n = lambda sel: page.evaluate(f"document.querySelectorAll('{sel}').length")
    check('cinq losanges au-dessus du token a 0 PV', n('.vtt-tk[data-id=th] .vtt-dk') == 5, str(n('.vtt-tk[data-id=th] .vtt-dk')))
    check('une seule case active', n('.vtt-dk.act') == 1)
    
    page.screenshot(path=f'{OUT}/0_attente.png')
    page.evaluate("document.querySelector('.vtt-dk.act').click()"); page.wait_for_timeout(300)
    check('popup ouvert avec 3 choix', n('.vtt-dsp .dg button') == 3)
    page.screenshot(path=f'{OUT}/1_popup.png')
    def pick(k):
        page.evaluate(f"document.querySelector('.vtt-dsp [data-k={k}]').click()"); page.wait_for_timeout(500)
    pick('h'); check('un coeur pose', n('.vtt-dk.h') == 1, str(n('.vtt-dk.h')))
    page.evaluate("document.querySelector('.vtt-dk.act').click()"); page.wait_for_timeout(200); pick('s')
    check('un crane pose', n('.vtt-dk.s') == 1)
    page.screenshot(path=f'{OUT}/2_deux.png')
    page.evaluate("document.querySelector('.vtt-dk.act').click()"); page.wait_for_timeout(200); pick('h')
    page.evaluate("document.querySelector('.vtt-dk.act').click()"); page.wait_for_timeout(200); pick('h')
    page.wait_for_timeout(600)
    check('troisieme coeur : trois coeurs visibles un instant', n('.vtt-dk.h') == 3, str(n('.vtt-dk.h')))
    check('plus de case active apres retour a 1 PV', n('.vtt-dk.act') == 0)
    page.screenshot(path=f'{OUT}/3_retour.png')
    page.wait_for_timeout(4600)
    check('les cases disparaissent apres 4 s', n('.vtt-tk[data-id=th] .vtt-dk') == 0, str(n('.vtt-dk')))
    check('le token n\'est plus a terre', not page.evaluate("document.querySelector('.vtt-tk[data-id=th]').classList.contains('down')"))
    check('aucune erreur JS', not errs, str(errs)); b.close()
print('ECHEC' if fails else 'OK', fails)
