"""Effets de sorts du VTT : animation de soin (vue du dessus) et zones automatiques.
Verifie : l'animation joue puis se retire, les zones sont posees au centre avec la bonne forme, taille et element,
le remplacement d'une zone, la fin de concentration, et qu'un joueur peut deplacer sa zone mais pas la redimensionner.
Usage : python3 tests/e2e/spellfx.py [dossier_captures]"""
import sys, os, json
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/spellfx'
os.makedirs(OUT, exist_ok=True)
data = {'vtt_map': [{'id': 'tm', 'rev': 1, 'data': {'grid': {'size': 70, 'x': 0, 'y': 0}, 'opt': {}}}],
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

    # 1. animation de soin
    check('SpellFX charge', page.evaluate("typeof SpellFX==='object' && !!SpellFX.zoneOf('Dust Devil') && !SpellFX.zoneOf('Fireball')"))
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Healing Word',heal:true})")
    box = page.evaluate("(()=>{const e=document.querySelector('.vtt-tk.pj');if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}})()")
    check('token PJ visible', box is not None and box['width'] > 10, str(box))
    n_on = []; first = None
    for i, ms in enumerate([150, 400, 700, 1000, 1400, 1900]):
        page.wait_for_timeout(ms - ([0, 150, 400, 700, 1000, 1400][i]))
        n_on.append(page.evaluate("document.querySelectorAll('.vtt-spfx').length"))
        r = page.evaluate("(()=>{const e=document.querySelector('.vtt-spfx');if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}})()")
        if first is None and r: first = r
        if r and r['width'] > 0: page.screenshot(path=f'{OUT}/heal_{ms}.png', clip=r)
    zi = page.evaluate("(()=>{const a=document.querySelector('.vtt-spfx');const t=[...document.querySelectorAll('.vtt-tk')].reduce((m,e)=>Math.max(m,+getComputedStyle(e).zIndex||0),0);return a?[+getComputedStyle(a).zIndex,t]:null})()")
    check('animation au-dessus des tokens', zi is not None and zi[0] > zi[1], str(zi))
    check('animation visible pendant le lancement', n_on[:4] == [1, 1, 1, 1], str(n_on))
    check('animation centree sur le token', first is not None and abs((first['x'] + first['width'] / 2) - (box['x'] + box['width'] / 2)) < 2 and abs((first['y'] + first['height'] / 2) - (box['y'] + box['height'] / 2)) < 2, str(first))
    page.wait_for_timeout(1200)
    check('animation retiree a la fin', page.evaluate("document.querySelectorAll('.vtt-spfx').length") == 0)

    # 2. zones
    def zones(): return page.evaluate("__vtt.fxList()")
    cases = [('Call Lightning', 'Foudre - Cercle', 10, 'c'), ('Dust Devil', 'Terre - Cercle', 5, 'c'), ('Grease', 'Terre - Carre', 10, 'q'), ('Entangle', 'Terre - Carre', 20, 'q'), ('Fog Cloud', 'Vent - Cercle', 40, 'c'), ('Wind Wall', 'Vent - Mur', 50, 'm'), ('Wall of Fire', 'Feu - Mur', 60, 'm')]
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
    zs = zones(); cw, ch = page.evaluate("[document.querySelector('.vtt-img').naturalWidth/2, document.querySelector('.vtt-img').naturalHeight/2]")
    check('zones au centre de la map', all(abs(z['x'] - cw) < 40 and abs(z['y'] - ch) < 40 for z in zs), str([(z.get('sp'), round(z['x']), round(z['y'])) for z in zs]))
    # remplacement
    page.evaluate("__vtt.castFx({pj:'harfang',en:'Dust Devil'})"); page.wait_for_timeout(300)
    check('relancer remplace la zone', len([t for t in zones() if t.get('sp') == 'Dust Devil']) == 1)
    # fin de concentration
    page.evaluate("__vtt.syncFx({pj:'harfang',concEn:'Dust Devil',tmp:0})"); page.wait_for_timeout(300)
    sp = {t.get('sp') for t in zones()}
    check('fin de concentration retire les zones concentration', 'Dust Devil' in sp and 'Call Lightning' not in sp and 'Wall of Fire' not in sp and 'Fog Cloud' not in sp and 'Grease' in sp, str(sp))
    page.screenshot(path=f'{OUT}/zones.png')
    # sorts instantanes sans residu : aucune zone
    n0 = len(zones())
    for en in ['Fireball', 'Thunderwave', 'Gust of Wind', 'Shatter', 'Acid Splash', 'Earth Tremor', 'Flame Strike']:
        page.evaluate(f"__vtt.castFx({{pj:'harfang',en:{json.dumps(en)}}})")
    page.wait_for_timeout(300)
    check('sorts sans residu : pas de zone', len(zones()) == n0)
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
    check('joueur : aucune erreur JS', not errs, str(errs[:3]))
    b.close()
print('ECHEC : ' + ', '.join(fails) if fails else 'TOUT OK'); sys.exit(1 if fails else 0)
