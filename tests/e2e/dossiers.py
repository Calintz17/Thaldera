"""Banc des sous-dossiers de bucket : tokens/Minauros/... apparaissent dans le selecteur MJ, groupes sous le bon plan.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/dossiers.py <dossier>"""
import sys, os, json
import common
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/dossiers'; os.makedirs(OUT, exist_ok=True)
base = serve(port=8853); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
old = "list:function(){return Promise.resolve({data:(window.__SBS_MUSIC||[]).map(function(n){return{name:n}}),error:null})}"
assert old in common.STUB
new = ("list:function(p){var T=window.__TREE||{};var d=T[p||''];return Promise.resolve({data:d||(window.__SBS_MUSIC||[]).map(function(n){return{name:n}}),error:null})}")
common.STUB = common.STUB.replace(old, new)
tree = {'': [{'name': 'Hamatula1.png', 'id': 'a', 'metadata': {'size': 10}}, {'name': 'Minauros', 'id': None}, {'name': 'Azuren Kai', 'id': None}],
        'Minauros': [{'name': '.emptyFolderPlaceholder', 'id': 'x'}, {'name': 'Agares.png', 'id': 'b', 'metadata': {'size': 5}}, {'name': 'Kyton1png.png', 'id': 'c', 'metadata': {'size': 5}}, {'name': 'Minauros - Zebub.png', 'id': 'd', 'metadata': {'size': 5}}],
        'Azuren Kai': [{'name': 'Azuren Kai - Wako token.png', 'id': 'e', 'metadata': {'size': 5}}]}
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=True, size=(1400, 900)); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:150]))
    page.add_init_script("window.__TREE=" + json.dumps(tree))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(2000)
    page.evaluate("document.querySelectorAll('.sc-ov').forEach(e=>e.remove())")
    page.click('#gmsw'); page.wait_for_timeout(400); page.click('#mjbtn'); page.wait_for_timeout(2500)
    page.click('.mj-pick [data-g=tab][data-v=tok]'); page.wait_for_timeout(1200)
    txt = page.evaluate("document.querySelector('.mj-pick .sc-list').innerText")
    check('tokens racine visibles', 'Hamatula1' in txt, txt[:200])
    check('tokens du dossier Minauros visibles', 'Agares' in txt and 'Kyton1png' in txt, txt[:300])
    check('prefixe de dossier retire du nom', 'Minauros - Zebub' not in txt and 'Zebub' in txt)
    check('placeholder de dossier ignore', 'emptyFolder' not in txt)
    check('tokens du dossier Azuren Kai visibles', 'Wako' in txt)
    check('aucune exception', not errs, str(errs)); b.close()
print('\nECHECS :', fails) if fails else print('\nTout OK')
sys.exit(1 if fails else 0)
