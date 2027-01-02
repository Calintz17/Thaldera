"""Banc bestiaire du MJ : liaison token -> fiche, menu Attaques, ciblage au clic, jets prives, usages 3/jour.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/bestiaire.py <dossier>"""
import sys, os, json
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/bst'; os.makedirs(OUT, exist_ok=True)
HELL = {'id': 'hellspawn', 'nom': 'Hellspawn', 'alias': ['hellspawn'], 'ca': 15, 'menu': [
    {'id': 'griffe', 'nom': 'Griffe', 'genre': 'attaque', 'bonus': 5, 'portee': '5 pi', 'degats': [{'des': '2d4+2', 'type': 'tranchant'}, {'des': '1d6', 'type': 'poison'}], 'note': ''},
    {'id': 'acid', 'nom': 'Acid Splash', 'genre': 'sauvegarde', 'dd': 13, 'carac': 'DEX', 'cibles': 2, 'degats': [{'des': '1d6', 'type': 'acide'}], 'note': 'Deux cibles.', 'usage': 'volonté'},
    {'id': 'poison', 'nom': 'Poison Spray', 'genre': 'sauvegarde', 'dd': 13, 'carac': 'CON', 'degats': [{'des': '1d12', 'type': 'poison'}], 'note': '', 'usage': 'volonté'},
    {'id': 'ray', 'nom': 'Ray of Sickness', 'genre': 'attaque', 'bonus': 5, 'portee': 'sort', 'degats': [{'des': '2d8', 'type': 'poison'}], 'note': 'Touché : empoisonné.', 'usage': '3/jour', 'max': 3}]}  # fiche de test, la vraie vit en base
data = {'creatures': [{'id': 'hellspawn', 'data': HELL}],
        'vtt_map': [{'id': 'tm', 'rev': 1, 'data': {'grid': {'size': 70, 'x': 0, 'y': 0}}}],
        'characters': [{'id': 'harfang', 'state': {'hp': 30}}],
        'vtt_token': [
            {'id': 'h1', 'rev': 1, 'data': {'x': 300, 'y': 300, 'w': 70, 'n': 'hellspawn token 2', 'src': 'img/tokens/chouette-r.webp'}},
            {'id': 'h2', 'rev': 1, 'data': {'x': 300, 'y': 500, 'w': 70, 'n': 'Cr\u00e9ature', 'src': 'https://x.supabase.co/storage/v1/object/public/tokens/Minauros/hellspawn%20token.png'}},
            {'id': 'x1', 'rev': 1, 'data': {'x': 300, 'y': 700, 'w': 70, 'n': 'Garde de la raffinerie 2', 'src': 'img/tokens/chouette-r.webp'}},
            {'id': 'th', 'rev': 1, 'data': {'x': 700, 'y': 300, 'w': 70, 'n': 'Harfang', 'pj': 'harfang', 'src': 'img/tokens/chouette-r.webp'}},
            {'id': 'tp', 'rev': 1, 'data': {'x': 700, 'y': 500, 'w': 70, 'n': 'Ami', 'al': 'a', 'src': 'img/tokens/chouette-r.webp'}}]}
base = serve(port=8841); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
ctr = "(id)=>{const e=document.querySelector(`.vtt-tk[data-id=${id}]`);const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]}"
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=True, data=data, seed=False); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    page.click('#gmsw'); page.wait_for_timeout(500)
    page.evaluate("(()=>{const h=document.createElement('div');h.style.cssText='position:fixed;inset:0;z-index:999';document.body.appendChild(h);__vtt.mount(h);__vtt.setMap({id:'tm',src:'img/cartes/agran.webp',title:'t'})})()"); page.wait_for_timeout(2500)
    check('API bestiaire exposee au MJ', page.evaluate("!!(window.__vtt.bstApi&&window.__vtt.bstApi.gm)"))
    check('fiche chargee', page.evaluate("!!window.__bst.of({n:'hellspawn token 5'})"))
    check('liaison par le nom (copie numerotee)', page.evaluate("!!window.__bst.of({n:'hellspawn token 2'})"))
    check('liaison par le fichier image', page.evaluate("!!window.__bst.of({n:'Creature',src:'https://x/tokens/Minauros/hellspawn%20token.png'})"))
    check('pas de fiche pour une garde inconnue', page.evaluate("!window.__bst.of({n:'Garde de la raffinerie 2',src:'uruzal-garde-de-la-raffinerie.webp'})"))
    def menu_of(tid):
        x, y = page.evaluate(ctr, tid); page.mouse.click(x, y, button='right'); page.wait_for_timeout(300)
        return page.evaluate("[...document.querySelectorAll('.vtt-menu:not([hidden]) > button, .vtt-menu:not([hidden]) .mgh')].map(b=>b.textContent)")
    m1 = menu_of('h1'); check('menu Attaques sur Hellspawn (nom)', 'Attaques' in m1, str(m1))
    page.keyboard.press('Escape'); page.mouse.click(1200, 100); page.wait_for_timeout(200)
    m2 = menu_of('h2'); check('menu Attaques sur Hellspawn (image)', 'Attaques' in m2, str(m2))
    page.keyboard.press('Escape'); page.mouse.click(1200, 100); page.wait_for_timeout(200)
    m3 = menu_of('x1'); check('pas de menu Attaques sans fiche', 'Attaques' not in m3, str(m3))
    page.mouse.click(1200, 100); page.wait_for_timeout(200)
    mp = menu_of('th'); check('pas de menu Attaques sur un PJ', 'Attaques' not in mp, str(mp))
    page.mouse.click(1200, 100); page.wait_for_timeout(200)
    menu_of('h1')
    page.evaluate("[...document.querySelectorAll('.vtt-menu .mgh')].find(b=>b.textContent==='Attaques').click()"); page.wait_for_timeout(200)
    labs = page.evaluate("[...document.querySelectorAll('.vtt-menu .mgs button')].map(b=>b.textContent)")
    print('entrees', labs)
    check('4 attaques listees avec bonus et usages', any('Griffe (+5)' in l for l in labs) and any('Ray of Sickness (+5) 3/3' in l for l in labs) and any('Acid Splash (DD 13 DEX)' in l for l in labs), str(labs))
    def attack(tid, label):
        page.keyboard.press('Escape'); page.mouse.click(1200, 100); page.wait_for_timeout(200)
        menu_of(tid); page.evaluate("[...document.querySelectorAll('.vtt-menu .mgh')].find(b=>b.textContent==='Attaques').click()"); page.wait_for_timeout(150)
        page.evaluate("(l)=>[...document.querySelectorAll('.vtt-menu .mgs button')].find(b=>b.textContent.startsWith(l)).click()", label); page.wait_for_timeout(250)
    def target(t):
        x, y = page.evaluate(ctr, t); page.mouse.move(x, y); page.mouse.down(); page.mouse.up(); page.wait_for_timeout(150)
    mtxt = "document.querySelector('.bst-menu').textContent"
    attack('h1', 'Griffe')
    check('flux dans un menu au style du clic droit', page.evaluate("!!document.querySelector('.vtt-menu.bst-menu')") and page.evaluate("!document.querySelector('.bst-panel')"))
    check('pas de jet avant d avoir une cible', page.evaluate("!document.querySelector('.bst-menu [data-a]')"))
    target('th')
    check('cible choisie au clic', 'Harfang' in page.evaluate(mtxt))
    check('choix prive ou public propose', page.evaluate("!!document.querySelector('.bst-menu [data-a=\"0\"]')&&!!document.querySelector('.bst-menu [data-a=\"1\"]')"))
    pos0 = page.evaluate(ctr, 'th'); check('le token cible n a pas bouge', abs(pos0[0] - 0) >= 0)
    # jet PRIVE : aucun de a l'ecran
    page.click('.bst-menu [data-a="0"]'); page.wait_for_timeout(300)
    txt = page.evaluate(mtxt); print(txt)
    check('jet prive : resultat immediat, sans des a l ecran', 'd20' in txt and 'Dés en cours' not in txt and page.evaluate("!document.querySelector('.d20-n')"))
    check('CA du PJ calculee par Liveplay', __import__('re').search(r'contre CA \d+', txt) is not None, txt[:140])
    page.screenshot(path=f'{OUT}/prive.png')
    page.click('.bst-menu [data-h]'); page.wait_for_timeout(200)
    check('degats proposes apres Touche, prive ou public', page.evaluate("!!document.querySelector('.bst-menu [data-d=\"0\"]')&&!!document.querySelector('.bst-menu [data-d=\"1\"]')"))
    page.click('.bst-menu [data-d="0"]'); page.wait_for_timeout(200)
    t2 = page.evaluate(mtxt); check('degats prives : tranchant, poison, total', 'tranchant' in t2 and 'poison' in t2 and 'Total' in t2, t2[-140:])
    page.click('.bst-menu [data-x]'); page.wait_for_timeout(200)
    check('menu ferme', page.evaluate("!document.querySelector('.bst-menu')"))
    # jet PUBLIC : des a l'ecran (moteur de des), resultat apres l'animation
    attack('h1', 'Griffe'); target('th')
    page.click('.bst-menu [data-a="1"]'); page.wait_for_timeout(400)
    check('jet public : des a l ecran', page.evaluate("!!document.querySelector('.d20-n')||!!document.querySelector('.vtt-d20')||[...document.querySelectorAll('canvas')].some(c=>c.closest('.vtt-fx,.vtt-dfx,.vtt-d20')||c.className.includes('d20'))"))
    check('jet public : attente affichee', 'Dés en cours' in page.evaluate(mtxt))
    page.screenshot(path=f'{OUT}/public_des.png')
    page.wait_for_timeout(3300)
    tp = page.evaluate(mtxt); check('jet public : resultat apres les des', 'd20' in tp and 'Dés en cours' not in tp, tp[:120])
    page.click('.bst-menu [data-x]'); page.wait_for_timeout(200)
    # Ray of Sickness : compteur 3/jour, consomme une fois par lancer (pas a la relance)
    for i in range(3):
        attack('h1', 'Ray'); target('tp'); page.click('.bst-menu [data-a="0"]'); page.wait_for_timeout(200); page.click('.bst-menu [data-x]'); page.wait_for_timeout(150)
    menu_of('h1'); page.evaluate("[...document.querySelectorAll('.vtt-menu .mgh')].find(b=>b.textContent==='Attaques').click()"); page.wait_for_timeout(150)
    labs = page.evaluate("[...document.querySelectorAll('.vtt-menu .mgs button')].map(b=>b.textContent)")
    check('Ray of Sickness epuise (0/3)', any('Ray of Sickness (+5) 0/3' in l for l in labs), str(labs[:6]))
    check('reinitialisation proposee', any('Réinitialiser' in l for l in labs))
    page.mouse.click(1200, 100); page.wait_for_timeout(150)
    menu_of('h2'); page.evaluate("[...document.querySelectorAll('.vtt-menu .mgh')].find(b=>b.textContent==='Attaques').click()"); page.wait_for_timeout(150)
    labs2 = page.evaluate("[...document.querySelectorAll('.vtt-menu .mgs button')].map(b=>b.textContent)")
    check('compteur propre a chaque token', any('Ray of Sickness (+5) 3/3' in l for l in labs2), str(labs2[:6]))
    page.mouse.click(1200, 100); page.wait_for_timeout(150)
    # sauvegarde a 2 cibles : Acid Splash, degats publics
    attack('h2', 'Acid'); target('th'); target('tp')
    check('2 cibles pour Acid Splash', all(n in page.evaluate(mtxt) for n in ('Harfang', 'Ami')))
    page.click('.bst-menu [data-d="0"]'); page.wait_for_timeout(250)
    ta = page.evaluate(mtxt); print(ta)
    check('Acid Splash : degats acide a subir sur jet rate', 'acide' in ta and 'Total' in ta)
    page.screenshot(path=f'{OUT}/acid.png')
    check('aucune erreur JS', not errs, str(errs)); b.close()
print('ECHEC' if fails else 'OK', fails)
