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
    page.evaluate("[...document.querySelectorAll('.vtt-menu .mgs button')].find(b=>b.textContent.startsWith('Griffe')).click()"); page.wait_for_timeout(300)
    check('panneau ouvert', page.evaluate("!!document.querySelector('.bst-panel')"))
    check('lancer desactive sans cible', page.evaluate("document.querySelector('.bst-panel [data-go]').disabled"))
    x, y = page.evaluate(ctr, 'th'); page.mouse.move(x, y); page.mouse.down(); page.mouse.up(); page.wait_for_timeout(200)
    check('cible choisie au clic', 'Harfang' in page.evaluate("document.querySelector('.bst-panel').textContent"))
    pos0 = page.evaluate(ctr, 'th'); check('le token cible n a pas bouge', abs(pos0[0] - x) < 2 and abs(pos0[1] - y) < 2)
    page.click('.bst-panel [data-go]'); page.wait_for_timeout(300)
    txt = page.evaluate("document.querySelector('.bst-panel').textContent"); print(txt)
    check('jet d20 + 5 affiche', 'd20' in txt and '+ 5' in txt)
    check('CA du PJ calculee par Liveplay', __import__('re').search(r'vs CA \d+', txt) is not None, txt[:120])
    check('boutons Touche et Rate', page.evaluate("!!document.querySelector('.bst-panel [data-h]')&&!!document.querySelector('.bst-panel [data-m]')"))
    page.screenshot(path=f'{OUT}/griffe.png')
    page.click('.bst-panel [data-h]'); page.wait_for_timeout(200)
    check('degats affiches apres Touche', 'tranchant' in page.evaluate("document.querySelector('.bst-panel').textContent") and 'poison' in page.evaluate("document.querySelector('.bst-panel').textContent"))
    page.click('.bst-panel [data-x]'); page.wait_for_timeout(200)
    check('panneau ferme', page.evaluate("!document.querySelector('.bst-panel')"))
    # Ray of Sickness : compteur 3/jour
    for i in range(3):
        menu_of('h1'); page.evaluate("[...document.querySelectorAll('.vtt-menu .mgh')].find(b=>b.textContent==='Attaques').click()"); page.wait_for_timeout(150)
        page.evaluate("[...document.querySelectorAll('.vtt-menu .mgs button')].find(b=>b.textContent.startsWith('Ray')).click()"); page.wait_for_timeout(200)
        x, y = page.evaluate(ctr, 'tp'); page.mouse.move(x, y); page.mouse.down(); page.mouse.up(); page.wait_for_timeout(150)
        page.click('.bst-panel [data-go]'); page.wait_for_timeout(200); page.click('.bst-panel [data-x]'); page.wait_for_timeout(150)
    menu_of('h1'); page.evaluate("[...document.querySelectorAll('.vtt-menu .mgh')].find(b=>b.textContent==='Attaques').click()"); page.wait_for_timeout(150)
    labs = page.evaluate("[...document.querySelectorAll('.vtt-menu .mgs button')].map(b=>b.textContent)")
    check('Ray of Sickness epuise (0/3)', any('Ray of Sickness (+5) 0/3' in l for l in labs), str(labs))
    check('reinitialisation proposee', any('Réinitialiser' in l for l in labs))
    # l'autre Hellspawn a son propre compteur
    page.mouse.click(1200, 100); page.wait_for_timeout(150); menu_of('h2'); page.evaluate("[...document.querySelectorAll('.vtt-menu .mgh')].find(b=>b.textContent==='Attaques').click()"); page.wait_for_timeout(150)
    labs2 = page.evaluate("[...document.querySelectorAll('.vtt-menu .mgs button')].map(b=>b.textContent)")
    check('compteur propre a chaque token', any('Ray of Sickness (+5) 3/3' in l for l in labs2), str(labs2))
    # sauvegarde : Acid Splash, 2 cibles
    page.evaluate("[...document.querySelectorAll('.vtt-menu .mgs button')].find(b=>b.textContent.startsWith('Acid')).click()"); page.wait_for_timeout(200)
    for t in ('th', 'tp'):
        x, y = page.evaluate(ctr, t); page.mouse.move(x, y); page.mouse.down(); page.mouse.up(); page.wait_for_timeout(120)
    page.click('.bst-panel [data-go]'); page.wait_for_timeout(250)
    txt = page.evaluate("document.querySelector('.bst-panel').textContent"); print(txt)
    check('Acid Splash : DD et degats, 2 cibles', 'acide' in txt and 'Harfang' in txt and 'Ami' in txt)
    page.screenshot(path=f'{OUT}/acid.png')
    check('aucune erreur JS', not errs, str(errs)); b.close()
print('ECHEC' if fails else 'OK', fails)
