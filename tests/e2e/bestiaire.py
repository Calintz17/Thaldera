"""Banc bestiaire du MJ : liaison token -> fiche, sous-menu Attaques et sorts (survol), rappels avantage / desavantage selon les etats, pastilles de statut en arc.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/bestiaire.py <dossier>"""
import sys, os, json
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/bst'; os.makedirs(OUT, exist_ok=True)
HELL = {'id': 'hellspawn', 'nom': 'Hellspawn', 'alias': ['hellspawn'], 'ca': 15, 'menu': [
    {'id': 'griffe', 'nom': 'Griffe', 'genre': 'attaque', 'bonus': 5, 'portee': '5 pi', 'degats': [{'des': '2d4+2', 'type': 'tranchant'}, {'des': '1d6', 'type': 'poison'}], 'note': '', 'texte': 'Touché : 7 (2d4 + 2) tranchants, plus 3 (1d6) poison.'},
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
        page.keyboard.press('Escape'); page.mouse.click(1200, 100); page.wait_for_timeout(200)
        x, y = page.evaluate(ctr, tid); page.mouse.click(x, y, button='right'); page.wait_for_timeout(300)
        return page.evaluate("[...document.querySelectorAll('.vtt-menu:not([hidden]) > button, .vtt-menu:not([hidden]) > .mg > .mgh')].map(b=>b.textContent.trim())")
    m1 = menu_of('h1'); check('Attaques et sorts dans le menu (nom)', any(x.startswith('Attaques et sorts') for x in m1), str(m1))
    i = [k for k, x in enumerate(m1) if x.startswith('Attaques et sorts')][0] if any(x.startswith('Attaques et sorts') for x in m1) else -1
    check('place entre Renommer et Ajouter a l initiative', i > 0 and m1[i - 1] == 'Renommer' and m1[i + 1].startswith('Ajouter'), str(m1))
    check('aucun bouton Attaques et sorts a cliquer : c est un sous-menu', page.evaluate("!![...document.querySelectorAll('.vtt-menu:not([hidden]) .mg > .mgh')].find(b=>b.textContent.includes('Attaques et sorts'))"))
    check('plus d entree Affichage / Forme libre sur un ennemi', not any(x.startswith(('Affichage', 'Forme libre', 'Cacher')) for x in m1), str(m1))
    m2 = menu_of('h2'); check('Attaques et sorts (image du token)', any(x.startswith('Attaques et sorts') for x in m2), str(m2))
    m3 = menu_of('x1'); check('pas de sous-menu sans fiche', not any(x.startswith('Attaques') for x in m3), str(m3))
    mp = menu_of('th'); check('pas de sous-menu sur un PJ', not any(x.startswith('Attaques') for x in mp), str(mp))
    check('PJ : plus d entree Affichage / Forme libre / Cacher', not any(x.startswith(('Affichage', 'Forme libre', 'Cacher', 'Montrer')) for x in mp), str(mp))
    menu_of('h1')
    grp = page.locator('.vtt-menu:not([hidden]) .mg', has_text='Attaques et sorts').first
    grp.hover(); page.wait_for_timeout(300)
    rows = page.evaluate("[...document.querySelectorAll('.bstm > .mg > .mgh')].map(b=>b.textContent.trim())")
    check('le survol ouvre la liste (4 entrees avec bonus ou DD)', len(rows) == 4 and rows[0] == 'Griffe+5' and rows[1] == 'Acid SplashDD 13' and rows[3] == 'Ray of Sickness+5', str(rows))
    page.locator('.bstm > .mg', has_text='Griffe').first.hover(); page.wait_for_timeout(300)
    dt = page.evaluate("document.querySelector('.bstm > .mg:first-child .bst-fd').innerText")
    check('detail a droite : bonus, des, texte du stat block', '+5 pour toucher' in dt and '5 pi' in dt and 'Touché : 7 (2d4 + 2) tranchants, plus 3 (1d6) poison' in dt, dt)
    check('pas de critique, pas de bouton Lancer, pas de titre de creature', 'ritique' not in dt and 'Lancer' not in dt and 'sur la carte' not in dt.lower())
    page.screenshot(path=f'{OUT}/menu-attaques.png')
    page.locator('.bstm > .mg', has_text='Acid').first.hover(); page.wait_for_timeout(300)
    dt = page.evaluate("document.querySelectorAll('.bstm > .mg')[1].querySelector('.bst-fd').innerText")
    check('sort a sauvegarde : DD, carac, texte', 'DD 13' in dt and '1d6 acide' in dt, dt)
    # etats : rappels avantage / desavantage
    tokst = lambda t, l: page.evaluate("(a)=>window.__vtt.bstApi.patch(a[0], d=>{d.st=a[1]})", [t, l])
    def lines(tid='h1', label='Griffe'):
        menu_of(tid); page.locator('.vtt-menu:not([hidden]) .mg', has_text='Attaques et sorts').first.hover(); page.wait_for_timeout(200)
        page.locator('.bstm > .mg', has_text=label).first.hover(); page.wait_for_timeout(250)
        return page.evaluate("[...document.querySelectorAll('.bstm > .mg')].find(m=>m.textContent.includes('%s')).querySelectorAll('.bst-md p')" % label + ".length?[...[...document.querySelectorAll('.bstm > .mg')].find(m=>m.textContent.includes('%s')).querySelectorAll('.bst-md p')].map(p=>p.textContent):[]" % label)
    tokst('x1', ['prone']); md = lines()
    check('a terre a distance : desavantage sur la cible', any(l.startswith('Désavantage sur Garde') and 'plus de 1,5 m' in l for l in md), str(md))
    tokst('x1', ['blinded', 'prone']); md = lines()
    check('avantage et desavantage se compensent', any(l.startswith('Jet normal sur Garde') for l in md), str(md))
    tokst('x1', ['paralyzed']); md = lines(); nr = page.evaluate("window.__vtt.bstApi.near('h1','x1')")
    check('paralyse : avantage, critique seulement au corps a corps', any(l.startswith('Avantage sur Garde') and (('critique' in l) == bool(nr)) for l in md), str(md) + ' near=' + str(nr))
    tokst('h1', ['poisoned']); tokst('x1', []); md = lines()
    check('attaquant empoisonne : desavantage pour lui', any(l.startswith('Désavantage pour') and 'empoisonné' in l for l in md), str(md))
    tokst('h1', ['bane']); md = lines()
    check('Bane : -1d4', any('-1d4' in l for l in md), str(md))
    tokst('h1', []); tokst('x1', ['restrained']); md = lines('h1', 'Acid')
    check('entrave : desavantage au jet de DEX', any('entravé' in l and 'DEX' in l for l in md), str(md))
    tokst('x1', ['poisoned']); md = lines('h1', 'Poison')
    check('empoisonne : aucun effet sur une sauvegarde de CON', not any('Garde' in l for l in md), str(md))
    tokst('x1', ['paralyzed']); md = lines('h1', 'Acid')
    check('paralyse : echec automatique en DEX', any('échec automatique' in l for l in md), str(md))
    # pastilles de statut : icones seules, en arc, de haut en bas a partir de la droite
    tokst('h1', ['bane', 'cursed', 'confused', 'prone', 'hex']); page.mouse.click(1200, 100); page.wait_for_timeout(500)
    pins = page.evaluate("(()=>{const t=document.querySelector('.vtt-tk[data-id=h1]').getBoundingClientRect();const cx=t.x+t.width/2,cy=t.y+t.height/2;return [...document.querySelectorAll('.vtt-tk[data-id=h1] .vtt-st i')].map(i=>{const r=i.getBoundingClientRect();return {k:i.className,txt:i.textContent,dx:Math.round(r.x+r.width/2-cx),dy:Math.round(r.y+r.height/2-cy),w:Math.round(r.width)}})})()")
    print('pins', pins)
    page.screenshot(path=f'{OUT}/pastilles.png', clip={'x': 200, 'y': 130, 'width': 260, 'height': 260})
    check('5 pastilles rondes, sans texte, sans puce de vitesse', len(pins) == 5 and all(p['txt'] == '' and 'sp' not in p['k'] for p in pins), str(pins))
    check('la premiere pastille est en haut a droite', pins[0]['dx'] > 0 and pins[0]['dy'] < 0, str(pins[0]))
    check('les suivantes descendent le long du token', all(pins[k]['dy'] > pins[k - 1]['dy'] for k in range(1, 5)), str([q['dy'] for q in pins]))
    check('aucune erreur JS', not errs, str(errs))
    b.close()
print('ECHECS :', fails or 'aucun')
