"""Banc tablette, table de jeu (VTT) cote joueur : deplacement tactile d'un token, effet de sort, meteo, zones.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/tablet_vtt.py <dossier>"""
import sys, os, json
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/tabv'; os.makedirs(OUT, exist_ok=True)
data = {'vtt_map': [{'id': 'tm', 'rev': 1, 'data': {'grid': {'size': 70, 'x': 0, 'y': 0}, 'opt': {'hp': True, 'wp': {'t': 'rain', 'i': 60, 'w': 30}}}}],
        'characters': [{'id': 'harfang', 'state': {'hp': 30}}],
        'vtt_token': [{'id': 'th', 'rev': 1, 'data': {'x': 400, 'y': 400, 'w': 70, 'n': 'Harfang', 'pj': 'harfang', 'src': 'img/tokens/chouette-r.webp'}},
                      {'id': 'tp', 'rev': 1, 'data': {'x': 700, 'y': 400, 'w': 70, 'n': 'Ami', 'src': 'img/tokens/chouette-r.webp'}}]}
base = serve(port=8831); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
def tdrag(page, cdp, x, y, dx, dy, hold=0):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]}); page.wait_for_timeout(hold)
    for i in range(1, 11): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + dx * i / 10, 'y': y + dy * i / 10}]}); page.wait_for_timeout(25)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); page.wait_for_timeout(500)
pos = "(id)=>{const e=document.querySelector(`.vtt-tk[data-id=${id}]`);const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]}"
with sync_playwright() as p:
    for tag, size in [('portrait', (820, 1180)), ('paysage', (1180, 820))]:
        b, ctx, page = browser(p, mobile=True, gm=False, data=data, size=size, dsf=1); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)[:120])); cdp = ctx.new_cdp_session(page)
        page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
        page.evaluate("(()=>{const h=document.createElement('div');h.style.cssText='position:fixed;inset:0;z-index:999';document.body.appendChild(h);__vtt.mount(h);__vtt.setMap({id:'tm',src:'img/cartes/agran.webp',title:'t'})})()"); page.wait_for_timeout(2500)
        page.screenshot(path=f'{OUT}/{tag}_vtt.png')
        check(f'{tag} debordement page', page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"))
        check(f'{tag} meteo presente', page.evaluate("[...document.querySelectorAll('canvas')].some(c=>c.offsetWidth>100)"))
        x0, y0 = page.evaluate(pos, 'th')
        # glisser un token au doigt
        tdrag(page, cdp, x0, y0, 120, 90)
        x1, y1 = page.evaluate(pos, 'th'); print(tag, 'token', round(x0), round(y0), '->', round(x1), round(y1))
        check(f'{tag} token PJ deplacable au doigt', abs(x1 - x0) > 40 or abs(y1 - y0) > 40)
        # un token qui n'est pas au joueur ne doit pas bouger
        xa, ya = page.evaluate(pos, 'tp'); tdrag(page, cdp, xa, ya, 100, 0); xb, yb = page.evaluate(pos, 'tp'); print(tag, 'ami', round(xa), '->', round(xb))
        # pincer/glisser le fond = pan de la carte (pas de token)
        cam0 = page.evaluate("document.querySelector('.vtt-world').style.transform")
        tdrag(page, cdp, size[0] // 2, size[1] - 150, -80, -60); cam1 = page.evaluate("document.querySelector('.vtt-world').style.transform")
        check(f'{tag} carte deplacable au doigt', cam0 != cam1, f'{cam0} -> {cam1}')
        # effet de sort
        page.evaluate("__vtt.castFx({pj:'harfang',en:'Fireball'})"); page.wait_for_timeout(500)
        check(f'{tag} effet de sort visible', page.evaluate("document.querySelectorAll('.vtt-spfx').length") >= 1); page.screenshot(path=f'{OUT}/{tag}_fx.png'); page.wait_for_timeout(2500)
        # cibles tactiles de la barre d'outils
        small = page.evaluate("[...document.querySelectorAll('.vtt-tools button')].filter(b=>b.offsetWidth&&(b.offsetWidth<36||b.offsetHeight<36)).map(b=>b.dataset.t+':'+b.offsetWidth+'x'+b.offsetHeight)")
        check(f'{tag} boutons d\'outils >= 36 px', not small, str(small))
        check(f'{tag} aucune erreur JS', not errs, str(errs)); b.close()
print('ECHEC' if fails else 'OK', fails)
