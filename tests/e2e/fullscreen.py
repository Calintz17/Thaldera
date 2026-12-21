"""Banc du plein ecran de la scene : bouton hextech bas droite, vrai plein ecran, image + effets sans menu,
scene arretee puis relancee sans quitter le plein ecran, timer visible, sortie.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/fullscreen.py <dossier>"""
import sys, os, json
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/fs'; os.makedirs(OUT, exist_ok=True)
base = serve(port=8841); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
def scene(rev, imgs, k='land', t='Port Doelan', fx=None):
    d = {'k': k, 't': t, 'n': 0, 's': [{'i': i, 'c': 'Légende ' + str(j)} for j, i in enumerate(imgs)]}
    if fx: d['fx'] = fx
    return {'id': 'main', 'rev': rev, 'data': d}
IMG = 'img/cartes/agran.webp'; IMG2 = 'img/cartes/azuren-kai.webp'
def emit(page, row): page.evaluate("r=>window.__SBS.emit({new:r})", row); page.wait_for_timeout(350)
def fsid(page): return page.evaluate("document.fullscreenElement ? document.fullscreenElement.id : ''")
def vis(page, sel): return page.evaluate("s=>{const e=document.querySelector(s);if(!e)return false;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return c.display!=='none'&&c.visibility!=='hidden'&&r.width>0&&r.height>0}", sel)
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=False, data={'live_scene': [scene(5, [IMG, IMG2])]}, size=(1440, 900), dsf=1); errs = []
    page.add_init_script("localStorage.setItem('lp-me','philippa')")
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(2000)
    check('la scene est affichee', vis(page, '#sc-ov'))
    check('bouton dans la legende', vis(page, '.sc-cap .sc-fs'))
    check('bouton flottant cache hors carte', not vis(page, '.sc-fs.fl'))
    g = page.evaluate("(()=>{const b=document.querySelector('.sc-cap .sc-fs').getBoundingClientRect(),f=document.querySelector('.sc-frame').getBoundingClientRect();return {br:b.right,fr:f.right,bb:b.bottom,fb:f.bottom,w:b.width,col:getComputedStyle(document.querySelector('.sc-cap .sc-fs')).borderTopColor}})()")
    check('bouton aligne en bas a droite de l\'image', abs(g['br'] - g['fr']) < 2 and g['bb'] > g['fb'], str(g))
    check('bordure hextech', g['col'] == 'rgb(153, 117, 72)', g['col'])
    page.screenshot(path=f'{OUT}/1_normal.png')
    # entree en plein ecran
    page.click('.sc-cap .sc-fs'); page.wait_for_timeout(700)
    check('vrai plein ecran sur la scene', fsid(page) == 'sc-ov', fsid(page))
    check('classe fs posee', page.evaluate("document.getElementById('sc-ov').classList.contains('fs')"))
    for sel, nom in [('.sc-side', 'fiche'), ('.sc-xs', 'boutons Fermer'), ('.sc-cap', 'legende')]:
        check(f'{nom} cache', not vis(page, sel))
    fr = page.evaluate("(()=>{const r=document.querySelector('.sc-frame').getBoundingClientRect();return [r.left,r.top,r.width,r.height,innerWidth,innerHeight]})()")
    check('l\'image occupe tout l\'ecran', fr[0] == 0 and fr[1] == 0 and abs(fr[2] - fr[4]) < 2 and abs(fr[3] - fr[5]) < 2, str(fr))
    check('l\'en-tete du Codex n\'est pas visible', page.evaluate("document.elementFromPoint(20,20).closest('#sc-ov')!==null"))
    page.mouse.move(300, 300); page.wait_for_timeout(300)
    check('bouton de sortie visible quand la souris bouge', page.evaluate("+getComputedStyle(document.querySelector('.sc-fs.fl')).opacity")==1)
    page.screenshot(path=f'{OUT}/2_plein_ecran.png')
    page.wait_for_timeout(3000)
    check('bouton et curseur disparaissent au repos', page.evaluate("+getComputedStyle(document.querySelector('.sc-fs.fl')).opacity")==0 and page.evaluate("getComputedStyle(document.getElementById('sc-ov')).cursor")=='none')
    # changement d'image et de scene en direct
    emit(page, scene(6, [IMG2, IMG]))
    check('la scene change en direct, toujours en plein ecran', fsid(page) == 'sc-ov' and page.evaluate("document.querySelector('.sc-bgs img.on') && document.querySelector('.sc-bgs img.on').src.includes('azuren-kai')"))
    # timer
    emit(page, {'id': 'timer', 'rev': 3, 'data': {'on': True, 'run': True, 'base': 0, 'at': 0}})
    check('timer dans la couche plein ecran', page.evaluate("(()=>{const t=document.querySelector('.sc-timer');return !!t && document.getElementById('sc-ov').contains(t)})()") and vis(page, '.sc-timer'))
    # scene arretee : on reste en plein ecran
    emit(page, {'id': 'main', 'rev': 7, 'data': {}})
    check('scene arretee : plein ecran conserve (ecran noir)', fsid(page) == 'sc-ov' and vis(page, '#sc-ov'))
    emit(page, scene(8, [IMG]))
    check('nouvelle scene : affichee sans re-cliquer', fsid(page) == 'sc-ov' and page.evaluate("!!document.querySelector('.sc-bgs img.on')"))
    # sortie par le bouton
    page.mouse.move(310, 310); page.wait_for_timeout(200)
    page.click('.sc-fs.fl'); page.wait_for_timeout(600)
    check('sortie par le bouton', fsid(page) == '' and not page.evaluate("document.getElementById('sc-ov').classList.contains('fs')"))
    check('legende et fiche reviennent', vis(page, '.sc-cap') and vis(page, '.sc-side'))
    check('timer revenu dans la page', page.evaluate("(()=>{const t=document.querySelector('.sc-timer');return !!t && t.parentNode===document.body})()"))
    # sortie par scene arretee pendant le plein ecran
    page.click('.sc-cap .sc-fs'); page.wait_for_timeout(600)
    emit(page, {'id': 'main', 'rev': 9, 'data': {}})
    page.evaluate("document.exitFullscreen()"); page.wait_for_timeout(600)
    check('quitter le plein ecran sans scene ferme l\'overlay', not page.evaluate("!!document.getElementById('sc-ov')"))
    check('timer toujours dans la page apres fermeture', page.evaluate("(()=>{const t=document.querySelector('.sc-timer');return !!t && t.isConnected})()"))
    check('aucune exception', not errs, str(errs)); b.close()
    # carte (VTT) : outils caches en plein ecran
    b, ctx, page = browser(p, gm=False, data={'live_scene': [scene(5, [IMG], k='map')]}, size=(1440, 900), dsf=1); errs = []
    page.add_init_script("localStorage.setItem('lp-me','jane')")
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(2500)
    check('carte : bouton flottant visible', vis(page, '.sc-fs.fl') and not vis(page, '.sc-cap .sc-fs'))
    g = page.evaluate("(()=>{const b=document.querySelector('.sc-fs.fl').getBoundingClientRect(),m=document.querySelector('.sc-main').getBoundingClientRect();return [b.right,m.right,b.bottom,m.bottom]})()")
    check('carte : bouton en bas a droite de la zone', abs(g[0] - g[1]) < 20 and abs(g[2] - g[3]) < 20, str(g))
    page.screenshot(path=f'{OUT}/3_carte.png')
    page.click('.sc-fs.fl'); page.wait_for_timeout(900)
    check('carte : plein ecran', fsid(page) == 'sc-ov')
    check('carte : outils et fiche caches', not vis(page, '.vtt-tools') and not vis(page, '.sc-side'))
    vr = page.evaluate("(()=>{const r=document.querySelector('.sc-vtt').getBoundingClientRect();return [r.width,r.height,innerWidth,innerHeight]})()")
    check('carte : zone sur tout l\'ecran', abs(vr[0] - vr[2]) < 2 and abs(vr[1] - vr[3]) < 2, str(vr))
    page.screenshot(path=f'{OUT}/4_carte_plein.png')
    check('carte : aucune exception', not errs, str(errs)); b.close()
    # mobile : le bouton ne casse pas la mise en page
    b, ctx, page = browser(p, mobile=True, gm=False, data={'live_scene': [scene(5, [IMG, IMG2])]}, size=(390, 844)); errs = []
    page.add_init_script("localStorage.setItem('lp-me','harfang')")
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(2000)
    ov = page.evaluate("(()=>{const e=document.querySelector('.sc-cap'),b=document.querySelector('.sc-cap .sc-fs');if(!e||!b)return null;const r=e.getBoundingClientRect(),x=b.getBoundingClientRect();return [r.right,x.right,x.width,innerWidth]})()")
    check('mobile : bouton dans la largeur de l\'ecran', ov and ov[1] <= ov[3] and ov[1] <= ov[0] + 1, str(ov))
    page.screenshot(path=f'{OUT}/5_mobile.png')
    check('mobile : aucune exception', not errs, str(errs)); b.close()
print('\nECHECS :', fails) if fails else print('\nTout OK')
sys.exit(1 if fails else 0)
