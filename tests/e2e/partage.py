"""Banc du partage aux joueurs : le MJ peut masquer son ecran sans le perdre.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/partage.py <dossier>"""
import sys, os
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/partage'; os.makedirs(OUT, exist_ok=True)
base = serve(port=8854); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
CNT = "(window.__SBS.rpcArgs||[]).filter(x=>x[0]==='scene_set').length"
LAST = "(()=>{const a=(window.__SBS.rpcArgs||[]).filter(x=>x[0]==='scene_set');return a.length?a[a.length-1][1].p_data:null})()"
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=True, size=(1400, 900), data={'live_scene': []}); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:150]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(2000)
    page.evaluate("document.querySelectorAll('.sc-ov').forEach(e=>e.remove())")
    page.click('#gmsw'); page.wait_for_timeout(400); page.click('#mjbtn'); page.wait_for_timeout(2500)
    sh = lambda: page.evaluate("document.querySelector('.mj-stbar [data-g=stop]').textContent")
    check('depart : bouton Go live (vert)', sh() == 'Go live' and page.evaluate("getComputedStyle(document.querySelector('.mj-stbar [data-g=stop]')).backgroundColor") == 'rgb(47, 143, 91)', sh())
    page.click('.mj-pick [data-g=tab][data-v=land]'); page.fill('#sc-q', 'Uruzal'); page.wait_for_timeout(900)
    n = page.evaluate("document.querySelectorAll('.mj-pick [data-g=land]').length")
    check('des landscapes sont proposes', n > 0, str(n))
    page.click('.mj-pick [data-g=land]'); page.wait_for_timeout(900)
    check('lancer un asset masque : aucun envoi aux joueurs', page.evaluate(CNT) == 0, str(page.evaluate(CNT)))
    check('le MJ voit son asset', page.evaluate("document.querySelector('.mj-st').textContent.includes('Uruzal')"))
    page.click('.mj-stbar [data-g=stop]'); page.wait_for_timeout(600)
    check('visible : un envoi avec la scene', page.evaluate(CNT) == 1 and page.evaluate(LAST + ' && ' + LAST + '.s && ' + LAST + '.s.length>0'), str(page.evaluate(LAST))[:80])
    check('bouton Arreter le partage (rouge)', sh() == 'Arrêter le partage', sh())
    page.click('.mj-stbar [data-g=stop]'); page.wait_for_timeout(600)
    check('arreter : les joueurs recoivent une scene vide', page.evaluate(CNT) == 2 and page.evaluate(LAST + ' && Object.keys(' + LAST + ').length===0'))
    check('arreter : le MJ garde son asset', page.evaluate("document.querySelector('.mj-st').textContent.includes('Uruzal')"))
    check('arreter : le bouton devient Go live', sh() == 'Go live', sh())
    page.evaluate("window.__SBS.emit({new:{id:'main',rev:99,data:{k:'land',s:[{i:'x.webp'}],t:'Autre'}}})"); page.wait_for_timeout(500)
    check('une mise a jour serveur n\'ecrase pas l\'ecran masque du MJ', page.evaluate("document.querySelector('.mj-st').textContent.includes('Uruzal')") and sh() == 'Go live')
    page.screenshot(path=f'{OUT}/mj.png')
    check('aucune exception', not errs, str(errs)); b.close()
print('\nECHECS :', fails) if fails else print('\nTout OK')
sys.exit(1 if fails else 0)
