"""Banc du mini-jeu Waiting : bouton reserve aux joueurs connectes et au MJ, fenetre par-dessus tout avec croix, decompte 3-2-1-RUN,
saut a la barre d'espace, collision, score par obstacle franchi, top 3 permanent, envoi du score, fermeture (croix, Echap).
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/waiting.py <dossier>"""
import sys, os, json
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/wg'; os.makedirs(OUT, exist_ok=True)
base = serve(port=8834); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
SC = {'id': 'waiting', 'rev': 3, 'data': {'philippa': 12, 'jane': 7, 'harfang': 3, 'mj': 20}}
def st(page): return page.evaluate('window.__waiting.state()')
BOT = """(()=>{ if(window.__bot) return; window.__bot={stop:false,max:1e9};
  const kd=()=>document.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true}));
  setInterval(()=>{ const s=window.__waiting.state(); if(s.state!=='run'||window.__bot.stop) return; if(s.score>=window.__bot.max) return; if(s.py>0) return;
    const o=s.obs.filter(o=>!o.done&&o.x+20>46).sort((a,b)=>a.x-b.x)[0]; if(!o) return;
    let w=20; const g=s.obs.filter(q=>!q.done&&q.x>=o.x&&q.x<o.x+80); if(g.length){w=g[g.length-1].x+20-o.x}
    if(o.x+w/2-52<=s.speed*0.275) kd(); },8); })()"""

with sync_playwright() as p:
    # 1. visibilite du bouton
    b, ctx, page = browser(p, gm=False, data={'live_scene': [SC]}, size=(1440, 900), dsf=1); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1800)
    check('visiteur anonyme : pas de bouton Waiting', page.evaluate("document.querySelector('#wgbtn').hidden"))
    page.evaluate("location.hash='#/live/jane'"); page.wait_for_timeout(600)
    check('page de joueur (jane) : bouton visible', not page.evaluate("document.querySelector('#wgbtn').hidden"))
    order = page.evaluate("[...document.querySelectorAll('.top .nav > *')].filter(e=>!e.hidden).map(e=>e.id||e.dataset.nav)")
    check('bouton entre Savoir et Patch note', order.index('wgbtn') == order.index('knowledgebtn') + 1 and order[order.index('wgbtn') + 1] == 'pnbtn', str(order))
    b.close()
    b, ctx, page = browser(p, gm=True, data={'live_scene': [SC]}, size=(1440, 900), dsf=1)
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    page.click('#gmsw'); page.wait_for_timeout(500)
    check('mode MJ : bouton visible', not page.evaluate("document.querySelector('#wgbtn').hidden"))
    b.close()

    # 2. fenetre, decompte, saut, collision
    b, ctx, page = browser(p, gm=False, data={'live_scene': [SC]}, size=(1440, 900), dsf=1); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:160])); reqs = []
    page.on('request', lambda r: reqs.append(r.url) if '/img/waiting/' in r.url else None)
    page.add_init_script("localStorage.setItem('lp-me','philippa')")
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1800)
    check('aucune image du jeu chargee avant ouverture', not reqs, str(reqs[:2]))
    page.click('#wgbtn'); page.wait_for_timeout(1200)
    check('la fenetre s\'ouvre', page.evaluate("!!document.querySelector('.wg.on')"))
    check('images chargees a l\'ouverture seulement', len(reqs) == 6 + 3 + 1 + 8 and all('v=' in r for r in reqs), str(len(reqs)))
    top = page.evaluate("(()=>{const r=document.querySelector('.wg-win').getBoundingClientRect();const e=document.elementFromPoint(r.left+r.width/2,r.top+60);return !!(e&&e.closest('.wg'))})()")
    check('fenetre au-dessus de tout (y compris l\'en-tete)', top)
    check('canvas logique 400 x 150', page.evaluate("[document.querySelector('.wg canvas').width,document.querySelector('.wg canvas').height]") == [400, 150])
    sc = page.evaluate("(()=>{const c=document.querySelector('.wg canvas').getBoundingClientRect();return c.width/400})()")
    check('mise a l\'echelle entiere', abs(sc - round(sc)) < .01 and sc >= 2, str(sc))
    hs = page.inner_text('.wg-hs')
    check('top 3 affiche : MJ 20, Philippa 12, Jane 7', hs.index('MJ') < hs.index('Philippa') < hs.index('Jane') and '20' in hs and 'Harfang' not in hs, hs.replace('\n', ' '))
    fr = page.evaluate("(()=>{const s=getComputedStyle(document.querySelector('.wg-win'));return [s.borderTopColor,s.backgroundImage.includes('reliquaire-coin')]})()")
    check('cadre hextech grave sur la fenetre', fr[0] == 'rgb(173, 132, 81)' and fr[1], str(fr))
    fr2 = page.evaluate("(()=>{const s=getComputedStyle(document.querySelector('.wg-hs'));return [s.borderTopColor,s.backgroundImage.includes('reliquaire-coin')]})()")
    check('cadre hextech sur le top 3', fr2[0] == 'rgb(173, 132, 81)' and fr2[1], str(fr2))
    check('le jeu attend un clic (etat idle, bouton Jouer)', st(page)['state'] == 'idle' and page.is_visible('.wg-go'))
    page.screenshot(path=f'{OUT}/1_ouverture.png')
    page.keyboard.press('Space'); page.wait_for_timeout(300)
    check('espace ne demarre pas la partie', st(page)['state'] == 'idle')
    page.click('.wg-go')
    page.wait_for_timeout(250); s1 = st(page)['state']; page.screenshot(path=f'{OUT}/2_decompte3.png')
    page.wait_for_timeout(700); page.screenshot(path=f'{OUT}/3_decompte2.png')
    page.wait_for_timeout(700); page.screenshot(path=f'{OUT}/4_decompte1.png')
    page.wait_for_timeout(600); page.screenshot(path=f'{OUT}/5_run.png'); s2 = st(page)['state']
    check('decompte puis course', s1 == 'count' and s2 == 'run', f'{s1} {s2}')
    page.keyboard.press('Space'); page.wait_for_timeout(120)
    check('espace : Olyssane saute', st(page)['py'] > 5, str(st(page)['py']))
    page.wait_for_timeout(200); page.screenshot(path=f'{OUT}/6_saut.png'); page.wait_for_timeout(500)
    check('elle retombe au sol', st(page)['py'] == 0)
    page.wait_for_timeout(7000)
    s = st(page)
    check('sans saut, elle heurte un obstacle (fin de partie)', s['state'] == 'over', str(s['state']))
    check('ecran de fin : bouton Rejouer', page.is_visible('.wg-go') and 'rejouer' in page.inner_text('.wg-go').lower())
    page.screenshot(path=f'{OUT}/7_fin.png')
    page.keyboard.press('Space'); page.wait_for_timeout(1200)
    check('espace ne relance pas apres la fin', st(page)['state'] == 'over')
    page.click('.wg-go'); page.wait_for_timeout(300)
    check('Rejouer relance le decompte', st(page)['state'] == 'count')
    page.click('.wg-x'); page.wait_for_timeout(200)
    check('la croix ferme la fenetre', page.evaluate("document.querySelector('.wg').hidden") and not st(page)['open'])
    check('aucune exception', not errs, str(errs))
    b.close()

    # 3. partie complete avec un robot : score, vitesse, envoi, Echap
    b, ctx, page = browser(p, gm=False, data={'live_scene': [SC]}, size=(1440, 900), dsf=1); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    page.add_init_script("localStorage.setItem('lp-me','harfang'); window.__SBS_RPC={waiting_submit:a=>({philippa:12,jane:7,harfang:a.p_score,mj:20})}")
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1800)
    page.click('#wgbtn'); page.wait_for_timeout(1200); page.click('.wg-go'); page.wait_for_timeout(2400)
    page.evaluate(BOT); page.evaluate("window.__bot.max=14")
    page.wait_for_function("window.__waiting.state().score>=14", timeout=60000)
    s = st(page)
    check('le robot franchit 14 obstacles sans mourir', s['state'] == 'run' and s['score'] >= 14, f"{s['state']} {s['score']}")
    check('la vitesse augmente avec le temps', s['speed'] > 200, str(round(s['speed'])))
    page.screenshot(path=f'{OUT}/8_course_rapide.png')
    page.evaluate("window.__bot.stop=true"); page.wait_for_function("window.__waiting.state().state==='over'", timeout=20000); page.wait_for_timeout(600)
    s = st(page)
    check('il finit par perdre quand il ne saute plus', s['state'] == 'over', s['state'])
    args = page.evaluate("(window.__SBS.rpcArgs||[]).filter(a=>a[0]==='waiting_submit')")
    check('score envoye (waiting_submit, harfang)', len(args) == 1 and args[0][1]['p_who'] == 'harfang' and args[0][1]['p_score'] == s['score'], json.dumps(args))
    hs = page.inner_text('.wg-hs')
    check('le top 3 se met a jour (Harfang entre dans le top 3)', 'Harfang' in hs and f"{s['score']}" in hs, hs.replace('\n', ' '))
    check('record personnel affiche', page.inner_text('.wg-rec') == str(s['score']))
    page.screenshot(path=f'{OUT}/9_fin_score.png')
    page.click('.wg-go'); page.wait_for_timeout(300)
    page.keyboard.press('Escape'); page.wait_for_timeout(200)
    check('Echap ferme pendant une partie', page.evaluate("document.querySelector('.wg').hidden") and not st(page)['open'])
    check('aucune exception (partie complete)', not errs, str(errs))
    b.close()

    # 3b. plusieurs joueurs en meme temps : un score envoye par un autre arrive en direct, sans toucher a la scene du MJ
    b, ctx, page = browser(p, gm=False, data={'live_scene': [SC]}, size=(1440, 900), dsf=1); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    page.add_init_script("localStorage.setItem('lp-me','jane')")
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1800)
    page.click('#wgbtn'); page.wait_for_timeout(1200)
    hs0 = page.inner_text('.wg-hs').replace('\n', ' ')
    ov0 = page.evaluate("document.querySelectorAll('.sc-ov').length")
    page.evaluate("window.__SBS.emit({new:{id:'waiting',rev:9,data:{philippa:31,jane:7,harfang:25,mj:20}}})"); page.wait_for_timeout(250)
    hs1 = page.inner_text('.wg-hs').replace('\n', ' ')
    check('score d\'un autre joueur recu en direct (fenetre ouverte)', hs0.index('MJ') < hs0.index('Philippa') and hs1.index('Philippa') < hs1.index('Harfang') < hs1.index('MJ') and '31' in hs1 and '25' in hs1, hs1)
    check('la mise a jour des scores n\'ouvre aucune scene', page.evaluate("document.querySelectorAll('.sc-ov').length") == ov0)
    page.evaluate("window.__SBS.emit({new:{id:'waiting',rev:10,data:{philippa:31,jane:7,harfang:25,mj:20}}})"); page.wait_for_timeout(100)
    page.click('.wg-x'); page.wait_for_timeout(200)
    page.evaluate("window.__SBS.emit({new:{id:'waiting',rev:11,data:{philippa:40,jane:7,harfang:25,mj:20}}})"); page.wait_for_timeout(100)
    page.click('#wgbtn'); page.wait_for_timeout(900)
    check('scores recus fenetre fermee, affiches a la reouverture', '40' in page.inner_text('.wg-hs'), page.inner_text('.wg-hs').replace('\n', ' '))
    check('aucune exception (multi-joueurs)', not errs, str(errs))
    b.close()

    # 4. petit ecran
    b, ctx, page = browser(p, mobile=True, gm=False, data={'live_scene': [SC]}, size=(390, 844), dsf=2); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    page.add_init_script("localStorage.setItem('lp-me','jane')")
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1800)
    page.evaluate("document.querySelector('#wgbtn').click()"); page.wait_for_timeout(1200)
    m = page.evaluate("(()=>{const w=document.querySelector('.wg-win').getBoundingClientRect(),c=document.querySelector('.wg canvas').getBoundingClientRect();return {l:w.left,r:w.right,cw:c.width,ch:c.height,iw:innerWidth,ih:innerHeight,b:w.bottom,t:w.top}})()")
    check('mobile : la fenetre tient dans l\'ecran', m['l'] >= 0 and m['r'] <= m['iw'] + 1 and m['b'] <= m['ih'] + 1, json.dumps(m))
    check('mobile : canvas lisible (>= 300 px de large)', m['cw'] >= 300, str(m['cw']))
    page.screenshot(path=f'{OUT}/10_mobile.png')
    page.evaluate("document.querySelector('.wg-go').click()"); page.wait_for_timeout(2600)
    page.touchscreen.tap(m['l'] + 80, 400); page.wait_for_timeout(150)
    check('mobile : un toucher fait sauter', st(page)['py'] > 3, str(st(page)))
    check('mobile : aucune exception', not errs, str(errs))
    b.close()
print('\nECHECS :', fails if fails else 'aucun'); sys.exit(1 if fails else 0)
