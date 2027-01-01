"""Effets de sorts du VTT : animation de soin (vue du dessus) et zones automatiques.
Verifie : l'animation joue puis se retire, les zones sont posees au centre avec la bonne forme, taille et element,
le remplacement d'une zone, la fin de concentration, et qu'un joueur peut deplacer sa zone mais pas la redimensionner.
Usage : python3 tests/e2e/spellfx.py [dossier_captures]"""
import sys, os, json
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/spellfx'
os.makedirs(OUT, exist_ok=True)
data = {'vtt_map': [{'id': 'tm', 'rev': 1, 'data': {'grid': {'size': 70, 'x': 0, 'y': 0}, 'opt': {}}}],
        'characters': [{'id': 'harfang', 'state': {'hp': 30}}],
        'vtt_token': [{'id': 'th', 'rev': 1, 'data': {'x': 400, 'y': 400, 'w': 70, 'n': 'Harfang', 'pj': 'harfang', 'src': 'img/tokens/chouette-r.webp'}}]}
base = serve(port=8813)
fails = []
def check(name, cond, info=''):
    print(('OK   ' if cond else 'ECHEC'), name, info)
    if not cond: fails.append(name)

with sync_playwright() as p:
    b, ctx, page = browser(p, gm=True, data=data)
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)[:120]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    page.evaluate("(()=>{const h=document.createElement('div');h.style.cssText='position:fixed;inset:0;z-index:999';document.body.appendChild(h);__vtt.mount(h);__vtt.setMap({id:'tm',src:'img/cartes/agran.webp',title:'t'})})()"); page.wait_for_timeout(3000)

    # 1. animation de lancement (anneau) : tous les sorts, couleur selon l'element
    check('SpellFX charge', page.evaluate("typeof SpellFX==='object' && !!SpellFX.zoneOf('Dust Devil') && !SpellFX.zoneOf('Fireball')"))
    el = page.evaluate("Object.fromEntries([['Fireball'],['Healing Word'],['Acid Splash'],['Poison Spray'],['Thunderwave'],['Cone of Cold'],['Fog Cloud'],['Dust Devil'],['Couronnement du Repos Noir'],['Mage Hand']].map(([n])=>[n,SpellFX.elemOf({en:n,n:n})]))")
    check('elements des sorts', el == {'Fireball': 'Feu', 'Healing Word': 'Soin', 'Acid Splash': 'Acide', 'Poison Spray': 'Poison', 'Thunderwave': 'Tonnerre', 'Cone of Cold': 'Glace', 'Fog Cloud': 'Vent', 'Dust Devil': 'Terre', 'Couronnement du Repos Noir': 'Necro', 'Mage Hand': 'Magie'}, str(el))
    check('couleurs distinctes poison et acide', page.evaluate("SpellFX.PAL.Poison[1]!==SpellFX.PAL.Acide[1] && !!SpellFX.PAL.Tonnerre"))
    check('Light, Dancing Lights, Starry Wisp en Magie', page.evaluate("['Light','Dancing Lights','Starry Wisp'].map(n=>SpellFX.elemOf({en:n}))") == ['Magie']*3)
    check('Riposte infernale en necrotique', page.evaluate("SpellFX.elemOf({en:'Hellish Rebuke'})") == 'Necro')
    check('balance de Philippa : scene dessinable', page.evaluate("(()=>{const cv=document.createElement('canvas');cv.width=cv.height=300;const c=cv.getContext('2d');const sc=SpellFX.scene({k:'bal'},300,3);[0.2,1.2,1.3,1.6,2.0].forEach(t=>sc.draw(c,t));sc.draw(c,0.9);const d=c.getImageData(0,0,300,300).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>20)n++;return sc.T>2&&sc.T<2.3&&n>500})()"))
    wp = page.evaluate("['Ichi No Kata, Raimei Senkoku : Sentence','Ni No Kata, Raimei Kirameki : Fallen Star','Omen, Forme 2 : ligne','Fire Bolt','Burning Hands'].map(n=>SpellFX.elemOf({en:n}))")
    check('armes : Ruin tonnerre, Omen foudre, Fukuro feu', wp == ['Tonnerre', 'Tonnerre', 'Foudre', 'Feu', 'Feu'], str(wp))
    check('tonnerre violet, ondes de choc', page.evaluate("SpellFX.PAL.Tonnerre[1]==='#8f6bff' && SpellFX.CFG.Tonnerre.fx==='shock'"))
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Fireball'})")
    box = page.evaluate("(()=>{const e=document.querySelector('.vtt-tk.pj');if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}})()")
    check('token PJ visible', box is not None and box['width'] > 10, str(box))
    n_on = []; first = None; prev = 0
    zi = None
    for ms in [150, 500, 900, 1300, 1500, 1800, 2000]:
        page.wait_for_timeout(ms - prev); prev = ms
        if zi is None: zi = page.evaluate("(()=>{const a=document.querySelector('.vtt-spfx');const t=[...document.querySelectorAll('.vtt-tk')].reduce((m,e)=>Math.max(m,+getComputedStyle(e).zIndex||0),0);return a?[+getComputedStyle(a).zIndex,t]:null})()")
        n_on.append(page.evaluate("document.querySelectorAll('.vtt-spfx').length"))
        r = page.evaluate("(()=>{const e=document.querySelector('.vtt-spfx');if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}})()")
        if first is None and r: first = r
        if r and r['width'] > 0: page.screenshot(path=f'{OUT}/cast_{ms}.png', clip=r)
    check('animation au-dessus des tokens', zi is not None and zi[0] > zi[1], str(zi))
    check('animation visible pendant le lancement', n_on[:4] == [1] * 4, str(n_on))
    check('anneau centre sur le token', first is not None and abs((first['x'] + first['width'] / 2) - (box['x'] + box['width'] / 2)) < 2 and abs((first['y'] + first['height'] / 2) - (box['y'] + box['height'] / 2)) < 2, str(first))
    # diametre = token + 2 x 6 x 14 px (6 fois l'ecart de l'anneau d'initiative de chaque cote)
    exp_d = box['width'] + 2 * 6 * 14
    check('anneau a la taille de l anneau d initiative', first is not None and abs(first['width'] - exp_d) < 2, f"{first['width']:.0f} px pour {exp_d:.0f}")
    page.wait_for_timeout(800)
    check('animation retiree a la fin', page.evaluate("document.querySelectorAll('.vtt-spfx').length") == 0)

    # 1b. soin : declenche par une hausse de PV reels sur le token lui-meme, pas par le sort
    page.evaluate("__vtt.setChar('harfang',{hp:20})"); page.wait_for_timeout(300)
    check('pas d animation sans hausse', page.evaluate("document.querySelectorAll('.vtt-spfx').length") == 0)
    page.evaluate("__vtt.setChar('harfang',{hp:12})"); page.wait_for_timeout(300)
    check('baisse de PV : pas de soin', page.evaluate("document.querySelectorAll('.vtt-spfx').length") == 0)
    page.evaluate("__vtt.setChar('harfang',{hp:30})"); page.wait_for_timeout(500)
    check('hausse de PV : soin sur le token', page.evaluate("document.querySelectorAll('.vtt-spfx').length") == 1)
    page.screenshot(path=f'{OUT}/heal_500.png', clip=page.evaluate("(()=>{const b=document.querySelector('.vtt-spfx').getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}})()"))
    page.wait_for_timeout(2400)
    page.evaluate("__vtt.setChar('harfang',{hp:30,tmp:8,tmpMax:8})"); page.wait_for_timeout(300)
    check('PV temporaires : pas de soin', page.evaluate("document.querySelectorAll('.vtt-spfx').length") == 0)
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Healing Word',heal:true})"); page.wait_for_timeout(400)
    check('sort de soin : anneau de lancement seulement', page.evaluate("document.querySelectorAll('.vtt-spfx').length") == 1)
    page.wait_for_timeout(2500)

    # fiche pleine en overlay : l'iframe doit etre en mode solo (sans en-tete du Codex)
    check('fiche pleine : iframe en mode solo', 'solo=1' in open('assets/scene.js', encoding='utf8').read().split('const src = ')[1].split(';')[0])

    # 2. zones
    def zones(): return page.evaluate("__vtt.fxList()")
    cases = [('Call Lightning', 'Foudre - Cercle', 10, 'c'), ('Dust Devil', 'Terre - Cercle', 5, 'c'), ('Grease', 'Terre - Carre', 10, 'q'), ('Entangle', 'Terre - Carre', 20, 'q'), ('Fog Cloud', 'Vent - Cercle', 40, 'c'), ('Wind Wall', 'Vent - Mur', 50, 'm'), ('Wall of Fire', 'Feu - Mur', 60, 'm'), ('Dancing Lights', 'Magie - Carre', 20, 'q'), ('Silence', 'Vent - Cercle', 40, 'c')]
    for en, srcpart, ft, shape in cases:
        page.evaluate(f"__vtt.castFx({{pj:'harfang',en:{json.dumps(en)}}})"); page.wait_for_timeout(300)
        z = [t for t in zones() if t.get('sp') == en]
        ok = len(z) == 1 and srcpart in json.loads('"%s"' % z[0]['src'].replace('%20', ' ').split('?')[0].split('/')[-1]) if z else False
        if z:
            t = z[0]; fr = t.get('fr') or 1
            dim = round(t['w'] * fr / 70 * 5, 1)
            check(f'{en} : element et forme', srcpart in t['src'].replace('%20', ' '), t['src'].split('/')[-1][:40])
            check(f'{en} : taille {ft} ft', abs(dim - ft) < 0.6, f'{dim} ft')
            check(f'{en} : proprietaire et expiration', t.get('ow') == 'harfang' and (t.get('cc') == en or t.get('exp')), f"cc={t.get('cc')} exp={bool(t.get('exp'))}")
        else: check(f'{en} : zone posee', False)
    zs = [z for z in zones() if z.get('sp') in {case[0] for case in cases}]
    check('une zone persistante par sort testé', len(zs) == len(cases))
    cw, ch = page.evaluate("[document.querySelector('.vtt-img').naturalWidth/2, document.querySelector('.vtt-img').naturalHeight/2]")
    check('zones au centre de la map', all(abs(z['x'] - cw) < 40 and abs(z['y'] - ch) < 40 for z in zs), str([(z.get('sp'), round(z['x']), round(z['y'])) for z in zs]))
    # remplacement
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Dust Devil'})"); page.wait_for_timeout(300)
    check('relancer remplace la zone', len([t for t in zones() if t.get('sp') == 'Dust Devil']) == 1)
    # fin de concentration
    page.evaluate("__vtt.syncFx({pj:'harfang',concEn:'Dust Devil',tmp:0})"); page.wait_for_timeout(300)
    sp = {t.get('sp') for t in zones()}
    check('fin de concentration retire les zones concentration', 'Dust Devil' in sp and 'Call Lightning' not in sp and 'Dancing Lights' not in sp and 'Silence' not in sp and 'Wall of Fire' not in sp and 'Fog Cloud' not in sp and 'Grease' in sp, str(sp))
    page.screenshot(path=f'{OUT}/zones.png')
    # Gust of Wind persiste sous concentration. Les gabarits instantanés sont distincts.
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Gust of Wind'})")
    gust = [z for z in zones() if z.get('sp') == 'Gust of Wind']
    check('Gust of Wind sous concentration', len(gust) == 1 and gust[0].get('cc') == 'Gust of Wind' and not gust[0].get('ins'))
    # fichiers de l'element Vent
    st = page.evaluate("Promise.all(['Cercle','Carre','Mur'].map(n=>fetch('img/fx/Vent - '+n+'.webp').then(r=>r.status)).concat(['Cercle','Carre','Mur'].map(n=>fetch('img/fx/th/Vent - '+n+'.png').then(r=>r.status))))")
    check('assets Vent presents', st == [200] * 6, str(st))
    # sort sans animation ni zone
    n = len(zones()); page.evaluate("__vtt.castFx({pj:'harfang',en:'Mage Hand'})"); page.wait_for_timeout(200)
    check('un sort sans fx ne pose pas de zone', len(zones()) == n)
    check('aucune erreur JS', not errs, str(errs[:3]))
    b.close()

    # 3. joueur : deplacer sa zone, pas la redimensionner
    b, ctx, page = browser(p, gm=False, data=data)
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)[:120]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    page.evaluate("(()=>{const h=document.createElement('div');h.style.cssText='position:fixed;inset:0;z-index:999';document.body.appendChild(h);__vtt.mount(h);__vtt.setMap({id:'tm',src:'img/cartes/agran.webp',title:'t'})})()"); page.wait_for_timeout(3000)
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Dust Devil'})"); page.wait_for_timeout(500)
    z = page.query_selector('.vtt-tk.fx')
    check('joueur : zone presente et saisissable', bool(z) and page.evaluate("getComputedStyle(document.querySelector('.vtt-tk.fx')).pointerEvents") == 'auto')
    if z:
        bb = z.bounding_box(); x0 = page.evaluate("__vtt.fxList()[0].x")
        page.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); page.mouse.down(); page.mouse.move(bb['x'] + bb['width'] / 2 + 140, bb['y'] + bb['height'] / 2 + 20, steps=8); page.mouse.up(); page.wait_for_timeout(400)
        x1 = page.evaluate("__vtt.fxList()[0].x")
        check('joueur : deplace sa zone', abs(x1 - x0) > 20, f'{round(x0)} -> {round(x1)}')
        page.click('.vtt-tk.fx', position={'x': 5, 'y': 5}); page.wait_for_timeout(200)
        check('joueur : poignees de taille masquees', page.evaluate("getComputedStyle(document.querySelector('.vtt-tk.fx .vtt-cn')).display") == 'none')
    # le joueur supprime sa zone : bouton, puis touche Suppr
    check('joueur : plus de bouton de suppression sur la zone', page.query_selector('.vtt-tk.fx .vtt-xz') is None)
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Dust Devil'})"); page.wait_for_timeout(400)
    z = page.query_selector('.vtt-tk.fx'); bb = z.bounding_box()
    page.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); page.wait_for_timeout(200)
    page.keyboard.press('Delete'); page.wait_for_timeout(300)
    check('joueur : supprime sa zone avec Suppr', len(page.evaluate("__vtt.fxList()")) == 0)
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Dust Devil'})"); page.wait_for_timeout(400)
    z = page.query_selector('.vtt-tk.fx'); bb = z.bounding_box()
    page.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2, button='right'); page.wait_for_timeout(300)
    mi = page.query_selector('.vtt-menu button, .vtt-menu .vtt-mi, .vtt-menu div')
    check('joueur : menu contextuel Supprimer la zone', 'Supprimer la zone' in (page.inner_text('.vtt-menu') if page.query_selector('.vtt-menu') else ''))
    # invocation : pas de croix, suppression par clic droit
    page.keyboard.press('Escape'); page.evaluate("__vtt.castFx({pj:'harfang',en:'Mage Hand'})"); page.wait_for_timeout(500)
    nm = lambda: [t['n'] for t in page.evaluate("__vtt.tokenList()")].count('Main du mage')
    check('joueur : invocation sans croix de suppression', nm() == 1 and page.query_selector('.vtt-tk:not(.fx) .vtt-xz') is None)
    hb = page.evaluate("(()=>{const e=[...document.querySelectorAll('.vtt-tk:not(.fx):not(.pj)')][0];const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()")
    page.mouse.click(hb[0], hb[1], button='right'); page.wait_for_timeout(300)
    check('joueur : menu Supprimer sur l invocation', 'Supprimer' in (page.inner_text('.vtt-menu') if page.query_selector('.vtt-menu') else ''))
    page.click('.vtt-menu >> text=Supprimer'); page.wait_for_timeout(300)
    check('joueur : supprime son invocation au clic droit', nm() == 0)
    check('joueur : aucune erreur JS', not errs, str(errs[:3]))
    b.close()

    # 4. MJ : empilement par ordre d'apparition, duree en rounds (le MJ est seul a purger)
    b, ctx, page = browser(p, gm=True, data=data)
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)[:120]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    page.evaluate("(async()=>{const cfg=await (await fetch('data/liveplay.json')).json();__vtt.attach({sb:null,isGM:()=>true,toast:()=>{},cfg});const h=document.createElement('div');h.style.cssText='position:fixed;inset:0;z-index:999';document.body.appendChild(h);__vtt.mount(h);__vtt.setMap({id:'tm',src:'img/cartes/agran.webp',title:'t'})})()"); page.wait_for_timeout(3000)
    page.evaluate("__vtt.addToken({pj:'harfang',n:'Harfang',src:'img/tokens/chouette-r.webp'},{x:400,y:400})"); page.wait_for_timeout(500)
    def zones(): return page.evaluate("__vtt.fxList()")
    page.evaluate("__vtt.setInitOn(true); __vtt.setRound(3)")
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Ice Storm'})"); page.wait_for_timeout(200)
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Mandate of the Blazing Dunes'})"); page.wait_for_timeout(300)
    zz = {t.get('sp'): t for t in zones()}
    m = zz['Mandate of the Blazing Dunes']
    check('Mandat : cercle de feu 20 ft de diametre', 'Feu%20-%20Cercle' in m['src'] and abs(m['w'] * m['fr'] / m['grid']['size'] * 5 - 20) < 0.6)
    check('Mandat : 10 rounds (de 3 a 12), tempete de glace 2 rounds', m.get('rd') == 12 and zz['Ice Storm'].get('rd') == 4, f"{m.get('rd')} {zz['Ice Storm'].get('rd')}")
    zi2 = page.evaluate("(()=>{const f=[...document.querySelectorAll('.vtt-tk.fx')].map(e=>({s:decodeURIComponent(e.querySelector('img').src),z:+e.style.zIndex}));const tk=+document.querySelector('.vtt-tk.pj').style.zIndex;return {f,tk}})()")
    zi_ice = [x['z'] for x in zi2['f'] if 'Glace' in x['s']]; zi_man = [x['z'] for x in zi2['f'] if 'Feu - Cercle' in x['s']]
    check('mandat au-dessus de la tempete de glace', bool(zi_ice and zi_man) and zi_man[0] > zi_ice[0], f'{zi_ice} {zi_man}')
    check('zones sous les tokens', all(x['z'] < zi2['tk'] for x in zi2['f']), str(zi2['tk']))
    page.evaluate("__vtt.setRound(5)"); page.wait_for_timeout(300)
    check('tempete de glace retiree apres 2 rounds', 'Ice Storm' not in [t.get('sp') for t in zones()] and 'Mandate of the Blazing Dunes' in [t.get('sp') for t in zones()])
    page.evaluate("__vtt.setRound(13)"); page.wait_for_timeout(300)
    check('mandat retire apres 10 rounds', 'Mandate of the Blazing Dunes' not in [t.get('sp') for t in zones()])
    # Seul le MJ purge les gabarits instantanés en fin de tour.
    page.evaluate("__vtt.setTurn('tour-test','harfang'); __vtt.castFx({pj:'harfang',en:'Grease'})")
    instant = ['Fireball','Thunderwave','Shatter','Acid Splash','Earth Tremor','Flame Strike']
    page.evaluate("names=>names.forEach(en=>__vtt.castFx({pj:'harfang',en}))",instant)
    shapes = [z for z in zones() if z.get('ins')]
    check('un gabarit par sort instantané', sorted(z['sp'] for z in shapes) == sorted(instant))
    check('gabarits liés au tour du lanceur', all(z.get('ti') == 'tour-test' and z.get('ow') == 'harfang' for z in shapes))
    fire = next((z for z in shapes if z['sp'] == 'Fireball'),None)
    check('Fireball sur le lanceur', fire and (fire['x'],fire['y']) == (400,400), str(fire and (fire['x'],fire['y'])))
    page.evaluate("__vtt.setTurn('suivant','')")
    check('aucun résidu instantané après le tour', not any(z.get('sp') in instant for z in zones()))
    check('la zone persistante reste en place', any(z.get('sp') == 'Grease' for z in zones()))
    check('aucune erreur JS (MJ)', not errs, str(errs[:3]))
    b.close()
print('ECHEC : ' + ', '.join(fails) if fails else 'TOUT OK'); sys.exit(1 if fails else 0)
