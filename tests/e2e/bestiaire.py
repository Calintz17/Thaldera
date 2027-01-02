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
    m1 = menu_of('h1'); check('menu Attaques sur Hellspawn (nom)', 'Attaques et sorts' in m1, str(m1))
    page.keyboard.press('Escape'); page.mouse.click(1200, 100); page.wait_for_timeout(200)
    m2 = menu_of('h2'); check('menu Attaques sur Hellspawn (image)', 'Attaques et sorts' in m2, str(m2))
    page.keyboard.press('Escape'); page.mouse.click(1200, 100); page.wait_for_timeout(200)
    m3 = menu_of('x1'); check('pas de menu Attaques sans fiche', not any(x.startswith('Attaques') for x in m3), str(m3))
    page.mouse.click(1200, 100); page.wait_for_timeout(200)
    mp = menu_of('th'); check('pas de menu Attaques sur un PJ', not any(x.startswith('Attaques') for x in mp), str(mp))
    page.mouse.click(1200, 100); page.wait_for_timeout(200)
    hc = lambda t: page.evaluate(f"window.__vtt.bstApi.tok('{t}').hc")
    def dock(tid):
        page.keyboard.press('Escape'); page.mouse.click(1200, 100); page.wait_for_timeout(200)
        menu_of(tid); page.evaluate("[...document.querySelectorAll('.vtt-menu:not([hidden]) > button')].find(b=>b.textContent==='Attaques et sorts').click()"); page.wait_for_timeout(250)
    dock('h1')
    check('fenetre Attaques et sorts ouverte', page.evaluate("!!document.querySelector('.bst-dock')"))
    check('liste des creatures de la carte, sans PJ ni token sans fiche', page.evaluate("[...document.querySelectorAll('.bst-dock .bst-ch span')].map(x=>x.textContent)") == ['hellspawn token 2', 'Créature'], str(page.evaluate("[...document.querySelectorAll('.bst-dock .bst-ch span')].map(x=>x.textContent)")))
    check('token clique deploye, l autre replie', page.evaluate("[...document.querySelectorAll('.bst-dock .bst-cr')].map(x=>x.classList.contains('open'))") == [True, False])
    labs = page.evaluate("[...document.querySelectorAll('.bst-dock .bst-ar')].map(b=>b.textContent)")
    print('entrees', labs)
    check('4 attaques et sorts avec bonus, DD et usages', any('Griffe+5' in l for l in labs) and any('Ray of Sickness+5 · 3/3' in l for l in labs) and any('Acid SplashDD 13 DEX' in l for l in labs), str(labs))
    check('pas de panneau de detail avant le clic', page.evaluate("!document.querySelector('.bst-dock .bst-dt')"))
    w1 = page.evaluate("document.querySelector('.bst-dock').offsetWidth")
    page.click('.bst-dock [data-a="h1|griffe"]'); page.wait_for_timeout(200)
    dt = page.evaluate("document.querySelector('.bst-dock .bst-dt').textContent")
    check('panneau a droite : bonus pour toucher', '+5' in dt and 'pour toucher' in dt and '5 pi' in dt, dt[:120])
    check('panneau : des de degats avec type', '2d4+2' in dt and 'tranchant' in dt and '1d6' in dt and 'poison' in dt)
    check('panneau : critique = des doubles, bonus fixe inchange', '4d4+2' in dt and '2d6' in dt, dt[:200])
    check('la fenetre s elargit pour le panneau', page.evaluate("document.querySelector('.bst-dock').offsetWidth") > w1)
    page.screenshot(path=f'{OUT}/dock-attaque.png')
    page.click('.bst-dock [data-a="h1|acid"]'); page.wait_for_timeout(200)
    dt = page.evaluate("document.querySelector('.bst-dock .bst-dt').textContent")
    check('sort a sauvegarde : DD et caracteristique', 'DD 13' in dt and 'DEX' in dt and '2 cibles' in dt and 'Critique' not in dt, dt[:120])
    check('aucun jet ni PV retire par la simple consultation', hc('x1') == 30 and not page.evaluate("document.querySelector('.bst-dock .bst-dt').textContent.includes('Touché')"))
    # etats : rappels avantage / desavantage
    tokst = lambda t, l: page.evaluate("(a)=>window.__vtt.bstApi.patch(a[0], d=>{d.st=a[1]})", [t, l])
    page.click('.bst-dock [data-a="h1|griffe"]'); page.wait_for_timeout(150)
    tokst('x1', ['prone']); page.wait_for_timeout(1300)
    md = page.evaluate("[...document.querySelectorAll('.bst-dock .bst-md p')].map(p=>p.textContent)")
    check('a terre a distance : desavantage sur la cible', any(l.startswith('Désavantage sur Garde') and 'plus de 1,5 m' in l for l in md), str(md))
    tokst('x1', ['blinded', 'prone']); page.wait_for_timeout(1300)
    md = page.evaluate("[...document.querySelectorAll('.bst-dock .bst-md p')].map(p=>p.textContent)")
    check('avantage et desavantage se compensent', any(l.startswith('Jet normal sur Garde') for l in md), str(md))
    tokst('x1', ['paralyzed']); page.wait_for_timeout(1300)
    md = page.evaluate("[...document.querySelectorAll('.bst-dock .bst-md p')].map(p=>p.textContent)")
    nr = page.evaluate("window.__vtt.bstApi.near('h1','x1')")
    check('paralyse : avantage, critique seulement au corps a corps', any(l.startswith('Avantage sur Garde') and (('critique' in l) == bool(nr)) for l in md), str(md) + ' near=' + str(nr))
    tokst('h1', ['poisoned']); tokst('x1', []); page.wait_for_timeout(1300)
    md = page.evaluate("[...document.querySelectorAll('.bst-dock .bst-md p')].map(p=>p.textContent)")
    check('empoisonne : desavantage sur ses propres attaques', any(l.startswith('Désavantage pour hellspawn token 2') and 'empoisonné' in l for l in md), str(md))
    tokst('h1', ['bane']); page.wait_for_timeout(1300)
    md = page.evaluate("[...document.querySelectorAll('.bst-dock .bst-md p')].map(p=>p.textContent)")
    check('Bane : -1d4 rappele', any('-1d4' in l for l in md), str(md))
    tokst('h1', [])
    page.click('.bst-dock [data-a="h1|acid"]'); page.wait_for_timeout(150)
    tokst('x1', ['restrained']); page.wait_for_timeout(1300)
    md = page.evaluate("[...document.querySelectorAll('.bst-dock .bst-md p')].map(p=>p.textContent)")
    check('sort de DEX : entrave = desavantage', any(l.startswith('Garde') and 'désavantage' in l for l in md), str(md))
    tokst('x1', ['poisoned']); page.wait_for_timeout(1300)
    check('sort de DEX : empoisonne ne change rien aux sauvegardes', page.evaluate("document.querySelectorAll('.bst-dock .bst-md p').length") == 0)
    tokst('x1', ['paralyzed']); page.wait_for_timeout(1300)
    md = page.evaluate("[...document.querySelectorAll('.bst-dock .bst-md p')].map(p=>p.textContent)")
    check('sort de DEX : paralyse = echec automatique', any('échec automatique en DEX' in l for l in md), str(md))
    # vitesse discrete sur le token
    spd = lambda t: page.evaluate("(t)=>{const e=document.querySelector(`.vtt-tk[data-id=${t}] .vtt-st i.sp`);return e?e.textContent:''}", t)
    tokst('x1', ['prone']); page.wait_for_timeout(300); check('a terre : vitesse ½ sur le token', spd('x1') == 'vit. ½', spd('x1'))
    tokst('x1', ['restrained']); page.wait_for_timeout(300); check('entrave : vitesse 0', spd('x1') == 'vit. 0', spd('x1'))
    tokst('x1', ['poisoned']); page.wait_for_timeout(300); check('empoisonne : pas de puce de vitesse', spd('x1') == '')
    tokst('x1', ['frightened', 'blessed', 'wounded', 'unconscious']); page.wait_for_timeout(300)
    check('nouveaux etats affiches sur le token', page.evaluate("document.querySelectorAll('.vtt-tk[data-id=x1] .vtt-st i').length") >= 4)
    tokst('x1', [])
    # usages dans la fenetre
    page.click('.bst-dock [data-a="h1|ray"]'); page.wait_for_timeout(150)
    page.click('.bst-dock [data-u]'); page.wait_for_timeout(200)
    check('Utilise : compteur 2/3 sans rien lancer', '2/3' in page.evaluate("document.querySelector('.bst-dock .bst-us').textContent"))
    page.click('.bst-dock [data-ru]'); page.wait_for_timeout(200)
    check('reinitialisation des usages', '3/3' in page.evaluate("document.querySelector('.bst-dock .bst-us').textContent"))
    page.click('.bst-dock [data-c="h2"]'); page.wait_for_timeout(150)
    check('second token deployable dans la meme fenetre', page.evaluate("document.querySelectorAll('.bst-dock .bst-cr.open').length") == 2)
    page.click('.bst-dock [data-x]'); page.wait_for_timeout(150)
    check('croix : fenetre fermee', page.evaluate("!document.querySelector('.bst-dock')"))
    def attack(tid, label):
        dock(tid)
        aid = {'Griffe': 'griffe', 'Ray': 'ray', 'Acid': 'acid'}[label]
        page.click(f'.bst-dock [data-a="{tid}|{aid}"]'); page.wait_for_timeout(200)
        page.click('.bst-dock [data-roll]'); page.wait_for_timeout(250)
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
    dock('h1'); labs = page.evaluate("[...document.querySelectorAll('.bst-dock .bst-ar')].map(b=>b.textContent)")
    check('Ray of Sickness epuise (0/3) : relance sans recompter', any('Ray of Sickness+5 · 0/3' in l for l in labs), str(labs[:6]))
    check('reinitialisation proposee', page.evaluate("!!document.querySelector('.bst-dock [data-ru]')"))
    dock('h2'); labs2 = page.evaluate("[...document.querySelectorAll('.bst-dock .bst-ar')].map(b=>b.textContent)")
    check('compteur propre a chaque token', any('Ray of Sickness+5 · 3/3' in l for l in labs2), str(labs2[:6]))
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
