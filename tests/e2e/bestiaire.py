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
            {'id': 'x1', 'rev': 1, 'data': {'x': 300, 'y': 700, 'w': 70, 'n': 'Garde de la raffinerie 2', 'hc': 30, 'hm': 30, 'src': 'img/tokens/chouette-r.webp'}},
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
    hc = lambda t: page.evaluate(f"window.__vtt.bstApi.tok('{t}').hc")
    pvpj = lambda: page.evaluate("window.__vtt.bstApi.hp('th').cur")
    rect = lambda: page.evaluate("(()=>{const r=document.querySelector('.bst-menu').getBoundingClientRect();return [Math.round(r.left),Math.round(r.top)]})()")
    mtxt = "document.querySelector('.bst-menu').textContent"
    pick = lambda t: page.click(f'.bst-menu [data-t="{t}"]')
    page.evaluate("window.__dice.rollN = f => f === 20 ? 20 : 3")   # d20 = 20 (critique), autres des = 3
    attack('h1', 'Griffe')
    check('fenetre au style du clic droit', page.evaluate("!!document.querySelector('.vtt-menu.bst-menu')"))
    check('croix en haut a droite (style habituel)', page.evaluate("(()=>{const x=document.querySelector('.bst-menu .lp-px[data-x]');const m=document.querySelector('.bst-menu').getBoundingClientRect();const r=x.getBoundingClientRect();return r.right>m.right-20&&r.top<m.top+30&&!document.querySelector('.bst-menu button[data-x]:not(.lp-px)')})()"))
    check('liste de tous les tokens de la carte (sauf l attaquant)', all(t in page.evaluate(mtxt) for t in ('Harfang', 'Ami', 'Garde de la raffinerie 2')) and page.evaluate("document.querySelectorAll('.bst-menu [data-t]').length") == 4)
    check('Lancer bloque sans cible', page.evaluate("document.querySelector('.bst-menu [data-go]').disabled"))
    check('prive / public dans le meme ecran', page.evaluate("!!document.querySelector('.bst-menu [data-m=\"0\"]')&&!!document.querySelector('.bst-menu [data-m=\"1\"]')"))
    p0 = rect(); pick('x1'); page.wait_for_timeout(150)
    check('la fenetre ne bouge pas apres le choix de la cible', rect() == p0, f'{p0} {rect()}')
    check('Lancer actif', not page.evaluate("document.querySelector('.bst-menu [data-go]').disabled"))
    page.mouse.move(*page.evaluate("(()=>{const r=document.querySelector('.bst-menu [data-t=\"th\"]').getBoundingClientRect();return [r.x+20,r.y+10]})()")); page.wait_for_timeout(100)
    check('survol : le token est repere sur la carte', page.evaluate("!!document.querySelector('.vtt-tk[data-id=th].bst-hi')"))
    page.screenshot(path=f'{OUT}/choix.png')
    # prive : resultat immediat, PV retires tout seuls
    page.click('.bst-menu [data-go]'); page.wait_for_timeout(300)
    txt = page.evaluate(mtxt); print(txt)
    check('jet prive : pas de des a l ecran', 'Dés en cours' not in txt and page.evaluate("!document.querySelector('.d20-n')"))
    check('critique affiche en grand', 'Critique' in txt)
    check('PV retires automatiquement au token', hc('x1') is not None and hc('x1') < 30, str(hc('x1')))
    check('ligne PV avant / apres', 'PV 30 →' in txt)
    check('fenetre toujours au meme endroit apres le jet', rect() == p0)
    page.screenshot(path=f'{OUT}/prive.png')
    # corriger en Rate : les PV reviennent
    page.click('.bst-menu [data-h="0"]'); page.wait_for_timeout(200)
    check('Raté : PV restaures', hc('x1') == 30, str(hc('x1')))
    page.click('.bst-menu [data-h="1"]'); page.wait_for_timeout(250)
    check('Touché de nouveau : degats relances et appliques', hc('x1') < 30)
    page.click('.bst-menu [data-re]'); page.wait_for_timeout(200)
    check('Annuler et relancer : PV restaures, retour au choix', hc('x1') == 30 and page.evaluate("!!document.querySelector('.bst-menu [data-go]')"))
    # croix
    page.click('.bst-menu [data-x]'); page.wait_for_timeout(200)
    check('croix : fenetre fermee', page.evaluate("!document.querySelector('.bst-menu')"))
    # PJ : CA calculee par Liveplay, PV de la fiche retires
    attack('h1', 'Griffe'); pick('th'); page.click('.bst-menu [data-go]'); page.wait_for_timeout(800)
    tj = page.evaluate(mtxt)
    check('CA du PJ calculee par Liveplay', __import__('re').search(r'contre CA \d+', tj) is not None, tj[:120])
    check('PV du PJ retires sur sa fiche', pvpj() < 30, str(pvpj()))
    page.click('.bst-menu [data-re]'); page.wait_for_timeout(300)
    check('annulation : PV du PJ restaures', pvpj() == 30, str(pvpj()))
    page.keyboard.press('Escape'); page.wait_for_timeout(150)
    check('Echap ferme', page.evaluate("!document.querySelector('.bst-menu')"))
    # public : des a l'ecran, attaque puis degats, PV retires a la fin
    attack('h1', 'Griffe'); page.click('.bst-menu [data-m="1"]'); pick('x1'); page.click('.bst-menu [data-go]'); page.wait_for_timeout(500)
    check('jet public : attente affichee', 'Dés en cours' in page.evaluate(mtxt))
    check('jet public : des a l ecran', page.evaluate("!!document.querySelector('.d20-n')||!!document.querySelector('.vtt-d20')||[...document.querySelectorAll('canvas')].some(c=>c.closest('.vtt-fx,.vtt-dfx,.vtt-d20')||c.className.includes('d20'))"))
    page.screenshot(path=f'{OUT}/public_des.png')
    page.wait_for_timeout(7200)
    tp = page.evaluate(mtxt); check('jet public : resultat et PV apres les deux lancers', 'Critique' in tp and 'PV 30 →' in tp and hc('x1') < 30, tp[:100])
    page.click('.bst-menu [data-re]'); page.wait_for_timeout(200)
    check('le choix public est retenu', page.evaluate("document.querySelector('.bst-menu [data-m=\"1\"]').classList.contains('on')"))
    page.click('.bst-menu [data-m="0"]'); page.click('.bst-menu [data-x]'); page.wait_for_timeout(200)
    # Ray of Sickness : compteur 3/jour, consomme une seule fois par ouverture
    attack('h1', 'Ray'); pick('x1'); page.click('.bst-menu [data-go]'); page.wait_for_timeout(300); page.click('.bst-menu [data-re]'); page.click('.bst-menu [data-go]'); page.wait_for_timeout(300)
    page.click('.bst-menu [data-re]'); page.click('.bst-menu [data-x]'); page.wait_for_timeout(200)
    for i in range(2):
        attack('h1', 'Ray'); pick('x1'); page.click('.bst-menu [data-go]'); page.wait_for_timeout(300); page.click('.bst-menu [data-x]'); page.wait_for_timeout(150)
    menu_of('h1'); page.evaluate("[...document.querySelectorAll('.vtt-menu .mgh')].find(b=>b.textContent==='Attaques').click()"); page.wait_for_timeout(150)
    labs = page.evaluate("[...document.querySelectorAll('.vtt-menu .mgs button')].map(b=>b.textContent)")
    check('Ray of Sickness epuise (0/3) : relance sans recompter', any('Ray of Sickness (+5) 0/3' in l for l in labs), str(labs[:6]))
    check('reinitialisation proposee', any('Réinitialiser' in l for l in labs))
    page.mouse.click(1200, 100); page.wait_for_timeout(150)
    menu_of('h2'); page.evaluate("[...document.querySelectorAll('.vtt-menu .mgh')].find(b=>b.textContent==='Attaques').click()"); page.wait_for_timeout(150)
    labs2 = page.evaluate("[...document.querySelectorAll('.vtt-menu .mgs button')].map(b=>b.textContent)")
    check('compteur propre a chaque token', any('Ray of Sickness (+5) 3/3' in l for l in labs2), str(labs2[:6]))
    page.mouse.click(1200, 100); page.wait_for_timeout(150)
    # sauvegarde a 2 cibles : Acid Splash
    attack('h2', 'Acid'); pick('x1'); pick('tp')
    check('2 cibles pour Acid Splash', page.evaluate("document.querySelectorAll('.bst-menu [data-t].on').length") == 2)
    page.click('.bst-menu [data-go]'); page.wait_for_timeout(300)
    ta = page.evaluate(mtxt); print(ta)
    check('Acid Splash : degats acide et une ligne Raté / Réussi par cible', 'acide' in ta and page.evaluate("document.querySelectorAll('.bst-menu .bst-sv').length") == 2)
    before = hc('x1'); page.click('.bst-menu [data-s="x1"]'); page.wait_for_timeout(200)
    check('Raté : degats retires a la cible', hc('x1') < before)
    page.click('.bst-menu [data-s="tp"]'); page.wait_for_timeout(200)
    check('cible sans PV fixes : signalee, rien d invente', 'PV non fixés' in page.evaluate(mtxt))
    page.click('.bst-menu [data-r="x1"]'); page.wait_for_timeout(200)
    check('Réussi : degats annules', hc('x1') == before)
    page.screenshot(path=f'{OUT}/acid.png')
    check('aucune erreur JS', not errs, str(errs)); b.close()
print('ECHEC' if fails else 'OK', fails)
