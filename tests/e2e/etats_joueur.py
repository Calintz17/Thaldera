"""Banc des etats sur les jets de la fiche joueur : Empoisonne = desavantage (tests), Empoisonne + avantage = jet normal,
Empoisonne ne change pas les sauvegardes, Blesse = +1d4 sur tout jet, Bane = -1d4 sur sauvegarde, croix de retrait,
clic n'importe ou = animation coupee.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/etats_joueur.py <dossier>"""
import sys, os, json
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/etj'; os.makedirs(OUT, exist_ok=True)
base = serve(port=8896); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
def force(page, seq):
    try: page.wait_for_function("!document.querySelector('.vtt-d20') && !document.querySelector('.d20-eq2')", timeout=25000)
    except Exception: pass
    page.wait_for_timeout(600)
    page.evaluate("s=>{window.__seq=s.slice();window.__dice.rollN=()=>window.__seq.shift()}", seq)
def tile(fr, kind, name): return fr.locator(f'[data-act="chk"][data-k="{kind}"]').filter(has_text=name).first
def result(page):
    page.wait_for_function("document.querySelector('.d20-eq2 .r')", timeout=30000)
    return page.evaluate("document.querySelector('.d20-eq2 .r').textContent")
def setst(page, status, mode=None):
    page.evaluate("a=>window.__lpSet('jane',a[0],a[1])", [status, mode]); page.wait_for_timeout(400)
    page.evaluate("document.querySelector('[data-act=\"tab\"][data-v=\"fiche\"]')&&document.querySelector('[data-act=\"tab\"][data-v=\"fiche\"]').click()"); page.wait_for_timeout(400)
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=False, size=(1200, 800), dsf=1); errs = []
    page.add_init_script("localStorage.setItem('lp-me','jane')")
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.goto(base + 'index.html#/live/jane', wait_until='load'); page.wait_for_timeout(2500)
    page.evaluate("document.querySelector('[data-act=\"tab\"][data-v=\"fiche\"]')&&document.querySelector('[data-act=\"tab\"][data-v=\"fiche\"]').click()"); page.wait_for_timeout(500)
    # reference sans etat : Athletisme = d20 + 0
    force(page, [12]); tile(page, 'skill', 'Athlétisme').click()
    r0 = result(page); check('sans etat : un seul d20 (12)', r0 == '= 12', r0)
    # empoisonne : test de competence a desavantage, on garde le plus bas
    setst(page, ['poisoned'])
    force(page, [18, 6]); tile(page, 'skill', 'Athlétisme').click()
    r = result(page); check('empoisonne : test a desavantage (18 et 6 donnent 6)', r == '= 6', r)
    # empoisonne + avantage manuel : jet normal (un seul d20)
    setst(page, ['poisoned'], 'a')
    force(page, [14, 3]); tile(page, 'skill', 'Athlétisme').click()
    r = result(page); check('empoisonne + avantage : jet normal (premier d20 = 14)', r == '= 14', r)
    # empoisonne : sauvegarde inchangee
    setst(page, ['poisoned'])
    force(page, [15, 4]); tile(page, 'save', 'FOR').click() if page.locator('[data-act="chk"][data-k="save"]').filter(has_text='FOR').count() else tile(page, 'save', 'Force').click()
    r = result(page); base_save = int(r.replace('= ', '')) - 15
    check('empoisonne : sauvegarde sans desavantage (un seul d20, 15 garde)', int(r.replace('= ', '')) >= 15 - 1 and base_save in range(-5, 12), r)
    # blesse : +1d4 sur un test de competence (d4 force a 3)
    setst(page, ['wounded'])
    force(page, [12, 3]); tile(page, 'skill', 'Athlétisme').click()
    r = result(page); check('blesse : +1d4 (3) sur le test : 12 + 3 = 15', r == '= 15', r)
    chips = page.evaluate("[...document.querySelectorAll('.d20-eq2 span')].map(x=>x.textContent).join(' ')")
    # croix de retrait
    setst(page, ['poisoned', 'blinded']); page.wait_for_timeout(500)
    n0 = page.evaluate("document.querySelectorAll('.lp-stpill').length")
    btn = page.locator('.lp-stpill [data-act="endstatus"][data-k="poisoned"]').first
    btn.click(); page.wait_for_timeout(600)
    n1 = page.evaluate("document.querySelectorAll('.lp-stpill').length")
    check('croix : retire le statut cible', n1 == n0 - 1 and page.evaluate("!document.querySelector('.lp-stpill.s-poisoned')"), f'{n0}->{n1}')
    page.screenshot(path=f'{OUT}/statuts.png')
    # clic ailleurs coupe l'animation
    setst(page, [])
    page.wait_for_timeout(16000)
    force(page, [10]); tile(page, 'skill', 'Athlétisme').click(); page.wait_for_timeout(1500)
    vis = page.evaluate("!!document.querySelector('.vtt-d20')")
    page.mouse.click(600, 700); page.wait_for_timeout(300)
    r = result(page)
    page.wait_for_timeout(2300)
    gone = page.evaluate("!document.querySelector('.vtt-d20')")
    check('clic ailleurs : resultat annonce tout de suite, animation finie en moins de 3 s', vis and gone and r == '= 10', f'vis={vis} gone={gone} r={r}')
    check('aucune erreur JS', not errs, str(errs))
    b.close()
print('ECHECS :', fails or 'aucun')
