"""Banc du poste MJ sur telephone (portrait 390x844 et paysage 844x390) : en-tete compact, panneaux Presentation, Musique et Personnages entierement visibles,
listes qui defilent, menus du haut dans l'ecran, aucun debordement horizontal.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/mobile_mj.py <dossier>"""
import sys, os, json
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/mmj'; os.makedirs(OUT, exist_ok=True)
base = serve(port=8861); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
sc = {'id': 'main', 'rev': 5, 'data': {'k': 'land', 't': 'Agran', 'n': 0, 's': [{'i': 'img/cartes/agran.webp', 'c': 'Agran'}]}}
music = [f'Balamor - Chant {i:02d}.mp3' for i in range(1, 16)] + [f'Minauros - Piste {i:02d}.mp3' for i in range(1, 10)]
R = "s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {t:r.top,b:r.bottom,l:r.left,r:r.right,h:r.height,w:r.width}}"
with sync_playwright() as p:
    for tag, size, hmax in [('portrait', (390, 844), 90), ('paysage', (844, 390), 60)]:
        b, ctx, page = browser(p, mobile=True, gm=True, data={'live_scene': [sc]}, size=size, dsf=1); errs = []
        page.add_init_script("window.__SBS_MUSIC=" + json.dumps(music)); page.on('pageerror', lambda e: errs.append(str(e)[:150]))
        page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(2000)
        page.evaluate("document.querySelectorAll('.sc-ov').forEach(e=>e.remove())")
        page.tap('#gmsw'); page.wait_for_timeout(500); page.tap('#mjbtn'); page.wait_for_timeout(2500)
        h = page.evaluate(R, 'header.top'); bd = page.evaluate(R, '.mj-board')
        check(f'{tag} : en-tete compact', h['h'] <= hmax, str(round(h['h'])))
        check(f'{tag} : le poste MJ colle a l\'en-tete', abs(bd['t'] - h['b']) <= 2, f"{round(bd['t'])} / {round(h['b'])}")
        check(f'{tag} : aucun debordement horizontal', page.evaluate("document.documentElement.scrollWidth<=innerWidth+1 && document.querySelector('.mj-board').scrollWidth<=innerWidth+1"))
        pk = page.evaluate(R, '.mj-pick'); mu = page.evaluate(R, '.mj-music'); tr = page.evaluate(R, '.mj-pane.tour'); fr = page.evaluate(R, '.mj-pane.tour iframe')
        check(f'{tag} : Presentation a sa taille complete', pk['h'] >= 380, str(round(pk['h'])))
        check(f'{tag} : Musique a sa taille complete', mu['h'] >= 330, str(round(mu['h'])))
        check(f'{tag} : Personnages ouvert', tr['h'] >= 400 and fr['h'] >= 300, f"{round(tr['h'])} / {round(fr['h'])}")
        ls = page.evaluate("(()=>{const e=document.querySelector('.mj-pick .sc-list');return e?[e.clientHeight,e.scrollHeight]:null})()")
        check(f'{tag} : liste du selecteur assez haute', ls and ls[0] >= 120, str(ls))
        # liste musique : defile vraiment
        page.evaluate("document.querySelector('.mj-music').scrollIntoView({block:'center'})"); page.wait_for_timeout(300)
        tl = page.evaluate("(()=>{const e=document.querySelector('.mj-tl');e.scrollTop=0;const a=[e.clientHeight,e.scrollHeight];e.scrollTop=80;return a.concat([e.scrollTop])})()")
        check(f'{tag} : la liste de musique defile', tl[1] > tl[0] + 40 and tl[2] > 0, str(tl))
        page.screenshot(path=f'{OUT}/{tag}_musique.png')
        # liste du selecteur : un onglet Effet puis defilement
        page.evaluate("document.querySelector('.mj-pick').scrollIntoView({block:'start'})"); page.wait_for_timeout(200)
        try:
            page.tap('.mj-pick .sc-tabs button:text-is("Effet")', timeout=1500); page.wait_for_timeout(500)
            page.screenshot(path=f'{OUT}/{tag}_effet.png')
            check(f'{tag} : onglet Effet cliquable', True)
        except Exception as e: check(f'{tag} : onglet Effet cliquable', False, str(e)[:80])
        # recherche dans Filtrer sans continent choisi, puis diffusion du resultat au doigt
        page.evaluate("document.querySelector('.mj-pick').scrollIntoView({block:'start'})"); page.wait_for_timeout(200)
        page.tap('.mj-pick .sc-tabs button:text-is("PNJ")'); page.wait_for_timeout(300)
        page.tap('#sc-q'); page.keyboard.type('almar', delay=30); page.wait_for_timeout(700)
        n = page.evaluate("document.querySelectorAll('.mj-pick .sc-list [data-g=pnj]').length")
        check(f'{tag} : Filtrer trouve un PNJ sans choisir de continent', n >= 1, str(n))
        before = page.evaluate("(window.__SBS.rpcArgs||[]).length")
        page.tap('.mj-pick .sc-list [data-g=pnj]'); page.wait_for_timeout(900)
        sent = page.evaluate("(window.__SBS.rpcArgs||[]).slice(%d).map(x=>x[0])" % before)
        check(f'{tag} : toucher le resultat diffuse la scene', any('scene' in str(x) for x in sent), str(sent))
        page.fill('#sc-q', '')
        # barre de boutons du haut : defile
        nv = page.evaluate("(()=>{const n=document.querySelector('.top .nav');n.scrollLeft=0;const a=[n.clientWidth,n.scrollWidth];n.scrollLeft=200;return a.concat([n.scrollLeft])})()")
        check(f'{tag} : boutons du haut sur une ligne qui defile', nv[1] > nv[0] and nv[2] > 0 and page.evaluate(R, '.top .nav')['h'] <= 40, str(nv))
        # menus du haut dans l'ecran
        W, H = size
        for btn, menu in [('#knowledgebtn', '#knowledgemenu'), ('#pnbtn', '#pnmenu'), ('#lpbtn', '#lpmenu')]:
            page.evaluate("document.querySelector('.top .nav').scrollLeft=0")
            page.evaluate("document.querySelector('.mj-board').scrollTop=0")
            try:
                page.tap(btn, timeout=1500); page.wait_for_timeout(400)
                m = page.evaluate(R, menu + ':not([hidden])')
                check(f'{tag} : menu {btn} visible dans l\'ecran', bool(m) and m['l'] >= -1 and m['r'] <= W + 1 and m['t'] >= 0 and m['b'] <= H + 1, str(m))
                page.keyboard.press('Escape'); page.evaluate("document.querySelectorAll('.pnmenu').forEach(e=>e.hidden=true)")
            except Exception as e: check(f'{tag} : menu {btn}', False, str(e)[:80])
        check(f'{tag} : aucune exception', not errs, str(errs)); b.close()
print('\nECHECS :', fails) if fails else print('\nTout OK')
sys.exit(1 if fails else 0)
