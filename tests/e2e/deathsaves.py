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
    # ennemi (MJ) : mêmes cases, trois coeurs = 1 PV ; invocation, token sans PV et clone exclus
    # nouvelle serie : retour a 0 PV apres une serie reussie, les cases repartent de zero
    page.evaluate("__vtt.setChar('harfang', Object.assign({}, __vtt.chars ? {} : {}, {hp: 0, ds: {q: ['h','h','h'], t: Date.now() - 60000}}))"); page.wait_for_timeout(500)
    check('nouvelle serie : cases vides apres une serie reussie', n('.vtt-tk[data-id=th] .vtt-dk') == 5 and n('.vtt-dk.h') == 0 and n('.vtt-dk.act') == 1, str([n('.vtt-dk'), n('.vtt-dk.h'), n('.vtt-dk.act')]))
    page.evaluate("document.querySelector('.vtt-dk.act').click()"); page.wait_for_timeout(200); page.evaluate("document.querySelector('.vtt-dsp [data-k=s]').click()"); page.wait_for_timeout(500)
    check('nouvelle serie : un seul crane, aucun ancien coeur', n('.vtt-dk.s') == 1 and n('.vtt-dk.h') == 0, str([n('.vtt-dk.s'), n('.vtt-dk.h')]))
    check('aucune erreur JS', not errs, str(errs)); b.close()
    b, ctx, page = browser(p, gm=True, data=dict(data, vtt_token=[
        {'id': 'te', 'rev': 1, 'data': {'x': 400, 'y': 400, 'w': 120, 'n': 'Gobelin', 'hc': 0, 'hm': 7, 'src': 'img/tokens/chouette-r.webp'}},
        {'id': 'ts', 'rev': 1, 'data': {'x': 700, 'y': 400, 'w': 70, 'n': 'Rejeton', 'hc': 0, 'hm': 35, 'sm': 'rej', 'src': 'img/tokens/chouette-r.webp'}},
        {'id': 'tn', 'rev': 1, 'data': {'x': 900, 'y': 400, 'w': 70, 'n': 'Sans PV', 'src': 'img/tokens/chouette-r.webp'}},
        {'id': 'tc', 'rev': 1, 'data': {'x': 1000, 'y': 400, 'w': 70, 'n': 'Clone', 'hc': 0, 'cl': 'harfang', 'src': 'img/tokens/chouette-r.webp'}}]), size=(1200, 800), dsf=1)
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    enter_mj(page); page.evaluate("document.querySelectorAll('.sc-ov,.mj-ov').forEach(e=>e.style.display='none')")
    page.evaluate("(()=>{const h=document.createElement('div');h.style.cssText='position:fixed;inset:0;z-index:2147483000';document.body.appendChild(h);__vtt.mount(h);__vtt.setMap({id:'tm',src:'img/cartes/agran.webp',title:'t'})})()"); page.wait_for_timeout(2500)
    cnt = lambda i: page.evaluate(f"document.querySelectorAll('.vtt-tk[data-id={i}] .vtt-dk').length")
    check('crane central absent tant que vivant', page.evaluate("!document.querySelector('.vtt-tk[data-id=te] .vtt-dsk svg')"))
    check('ennemi a 0 PV : cinq cases', cnt('te') == 5, str(cnt('te')))
    check('invocation, sans PV, clone : aucune case', cnt('ts') == 0 and cnt('tn') == 0 and cnt('tc') == 0, str([cnt('ts'), cnt('tn'), cnt('tc')]))
    for k in 'hhh':
        page.evaluate("document.querySelector('.vtt-tk[data-id=te] .vtt-dk.act').click()"); page.wait_for_timeout(200)
        page.evaluate(f"document.querySelector('.vtt-dsp [data-k={k}]').click()"); page.wait_for_timeout(400)
    check('ennemi : 3 coeurs = 1 PV', cnt('te') == 5)
    page.wait_for_timeout(4600)
    check('ennemi : cases retirees', cnt('te') == 0, str(cnt('te')))
    page.evaluate("(()=>{const t=document.querySelector('.vtt-tk[data-id=te]');})()")
    check('aucune erreur JS (ennemi)', not errs, str(errs)); b.close()
print('ECHEC' if fails else 'OK', fails)
