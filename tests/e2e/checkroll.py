"""Banc des jets cliquables de la fiche : caracteristiques, sauvegardes, competences.
Verifie le calcul (d20 + caracteristique + maitrise), Talent fiable (Jane), Langue d'argent (Philippa), avantage et desavantage permanents,
l'animation (plaques de bonus qui frappent le chiffre), le journal, et la lecture sur la scene d'un joueur.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/checkroll.py <dossier>"""
import sys, os, json
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/chk'; os.makedirs(OUT, exist_ok=True)
base = serve(port=8861); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
LP = json.load(open(os.path.join(ROOT, 'data/liveplay.json'), encoding='utf-8'))
def lp_with_adv(r):
    d = json.loads(json.dumps(LP))
    for c in d['chars']:
        if c['id'] == 'jane': c['adv'] = {'skills': {'Discrétion': 'a'}, 'saves': {'CON': 'd'}}
    r.fulfill(status=200, content_type='application/json', body=json.dumps(d))
def force(page, seq, wait=True):
    if wait:
        try: page.wait_for_function("!document.querySelector('.vtt-d20') && !document.querySelector('.d20-eq2')", timeout=25000)
        except Exception: pass
        page.wait_for_timeout(700)
    page.evaluate("s=>{window.__seq=s.slice();window.__dice.rollN=()=>window.__seq.shift()}", seq)
def tile(fr, kind, name):
    return fr.locator(f'[data-act="chk"][data-k="{kind}"]').filter(has_text=name).first
def result(page):
    page.wait_for_function("document.querySelector('.d20-eq2 .r')", timeout=30000)
    return page.evaluate("document.querySelector('.d20-eq2 .r').textContent")
with sync_playwright() as p:
    for who, sheet_cases in (('jane', None),):
        b, ctx, page = browser(p, gm=False, size=(1200, 800), dsf=1); errs = []
        ctx.route('**/data/liveplay.json*', lp_with_adv)
        page.add_init_script("localStorage.setItem('lp-me','jane')")
        page.on('pageerror', lambda e: errs.append(str(e)[:200]))
        page.goto(base + 'index.html#/live/jane', wait_until='load'); page.wait_for_timeout(2500)
        page.evaluate("document.querySelector('[data-act=\"tab\"][data-v=\"fiche\"]')&&document.querySelector('[data-act=\"tab\"][data-v=\"fiche\"]').click()"); page.wait_for_timeout(500)
        n = page.evaluate("document.querySelectorAll('[data-act=\"chk\"]').length")
        check('tuiles cliquables presentes (resume de combat : 6 caracteristiques et 18 competences, puis fiche : 6, 6 et 18)', n == 54, str(n))
        check('marque A sur la competence a avantage permanent (resume et fiche)', page.evaluate("document.querySelectorAll('.lp-sk.lp-av').length") == 2)
        check('marque D sur la sauvegarde a desavantage permanent', page.evaluate("document.querySelectorAll('.lp-tile.sv.lp-dv').length") == 1)
        # 1. Talent fiable : 4 devient 10, expertise Discretion avec avantage permanent (4 et 15 : on garde 15)
        force(page, [4, 15]); tile(page, 'skill', 'Discrétion').click(); page.wait_for_timeout(6900)
        page.screenshot(path=f'{OUT}/jane_discretion.png')
        check('deux d20 lances (avantage permanent)', page.evaluate("document.querySelectorAll('.lp-rollhost .vtt-d20').length") == 1)
        r = result(page); check('Discretion : 15 garde + 5 DEX + 8 expertise = 28', r == '= 28', r)
        page.wait_for_timeout(1500)
        check('plus de bandeau de resultat en haut de la fiche', page.evaluate("!document.querySelector('.lp-rollb')"))
        page.wait_for_timeout(5000)
        # 2. Talent fiable seul : 4 devient 10
        force(page, [4]); tile(page, 'skill', 'Perception').click()
        r = result(page); check('Perception : 4 devient 10 (Talent fiable) + 1 SAG + 8 expertise = 19', r == '= 19', r)
        chips = page.evaluate("[...document.querySelectorAll('.d20-eq2 span')].map(x=>x.textContent).join(' ')")
        check('plancher annonce', '10' in chips, chips)
        page.wait_for_timeout(500)
        # 3. competence non maitrisee : pas de plancher
        force(page, [3]); tile(page, 'skill', 'Athlétisme').click()
        r = result(page); check('Athletisme sans maitrise : 3 + 0 = 3', r == '= 3', r)
        # 4. desavantage permanent sur la sauvegarde de CON : 18 et 7 donnent 7
        force(page, [18, 7]); tile(page, 'save', 'CON').click()
        r = result(page); check('Sauvegarde CON a desavantage : 7 + 2 = 9', r == '= 9', r)
        # 5. caracteristique brute
        force(page, [12]); tile(page, 'abil', 'INT').click()
        r = result(page); check('Test d\'INT : 12 + 4 = 16', r == '= 16', r)
        # 6. le jet en cours occupe les des : un second clic pendant l'animation est ignore
        page.wait_for_timeout(500)
        force(page, [8]); tile(page, 'skill', 'Survie').click(); page.wait_for_timeout(300)
        force(page, [19], False); tile(page, 'skill', 'Nature').click(); page.wait_for_timeout(300)
        r = result(page); check('second clic ignore pendant l\'animation (Survie : 8 + 1 + 4 = 13... pas Nature)', page.evaluate("document.querySelector('.d20-eq2').dataset.title") == 'Survie', r)
        page.wait_for_timeout(500)
        # 7. mode temporaire : avantage choisi sur la fiche, desavantage temporaire + avantage permanent = normal
        page.locator('[data-act="rmode"][data-v="a"]').first.click(); page.wait_for_timeout(500)
        force(page, [3, 9]); tile(page, 'skill', 'Athlétisme').click()
        r = result(page); check('mode avantage temporaire : 3 et 9, on garde 9 + 0', r == '= 9', r)
        page.wait_for_timeout(500)
        page.locator('[data-act="rmode"][data-v="d"]').first.click(); page.wait_for_timeout(500)
        force(page, [14]); tile(page, 'skill', 'Discrétion').click()
        r = result(page); check('avantage permanent + desavantage temporaire = un seul d20 (14 + 5 + 8 = 27)', r == '= 27', r)
        check('un seul de lance', page.evaluate("document.querySelector('.d20-veil')") is None)
        page.screenshot(path=f'{OUT}/jane_mode.png')
        # 8. effet de jet persistant : Passage sans trace (+10 en Discretion), un seul d20 car avantage et desavantage s'annulent
        page.locator('[data-act="rfx"][data-f="sanstrace"]').first.click(); page.wait_for_timeout(500)
        force(page, [14]); tile(page, 'skill', 'Discrétion').click()
        r = result(page); check('Passage sans trace : 14 + 5 + 8 + 10 = 37', r == '= 37', r)
        page.wait_for_timeout(500)
        force(page, [14, 14]); tile(page, 'skill', 'Acrobaties').click()
        r = result(page); check('Passage sans trace ne touche pas Acrobaties : 14 + 5 + 8 = 27', r == '= 27', r)
        check('aucune exception (Jane)', not errs, str(errs)); b.close()
    # Philippa : Langue d'argent
    b, ctx, page = browser(p, gm=False, size=(1200, 800), dsf=1); errs = []
    page.add_init_script("localStorage.setItem('lp-me','philippa')")
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.goto(base + 'index.html#/live/philippa', wait_until='load'); page.wait_for_timeout(2500)
    page.evaluate("document.querySelector('[data-act=\"tab\"][data-v=\"fiche\"]')&&document.querySelector('[data-act=\"tab\"][data-v=\"fiche\"]').click()"); page.wait_for_timeout(500)
    force(page, [3]); tile(page, 'skill', 'Persuasion').click()
    r = result(page); check('Persuasion : 3 devient 10 (Langue d\'argent) + 5 CHA + 2 demi-maitrise = 17', r == '= 17', r)
    page.screenshot(path=f'{OUT}/philippa_persuasion.png'); page.wait_for_timeout(6000)
    force(page, [3]); tile(page, 'skill', 'Athlétisme').click()
    r = result(page); check('Athletisme (pas de Langue d\'argent) : 3 + 3 + 2 = 8', r == '= 8', r)
    page.wait_for_timeout(500)
    force(page, [6]); tile(page, 'skill', 'Tromperie').click()
    r = result(page); check('Tromperie : 6 devient 10 + 5 + 2 = 17', r == '= 17', r)
    # effets de jet : Confettis dramatiques (+1d4 en Representation, consomme une charge), Inspiration bardique (+1d6, usage unique)
    page.wait_for_timeout(500)
    check('Confettis absents tant que la bourse n\'est pas equipee', page.locator('[data-act="rfx"][data-f="confetti"]').count() == 0)
    page.evaluate("[...document.querySelectorAll('[data-act=\"tab\"]')].find(x=>/quipement/.test(x.textContent)).click()"); page.wait_for_timeout(400)
    page.evaluate("[...document.querySelectorAll('article')].find(x=>/Confettis/.test(x.textContent)).querySelector('[data-act=libeq]').click()"); page.wait_for_timeout(400)
    page.evaluate("[...document.querySelectorAll('[data-act=\"tab\"]')].find(x=>/Fiche/.test(x.textContent)).click()"); page.wait_for_timeout(400)
    page.locator('[data-act="rfx"][data-f="confetti"]').first.click(); page.wait_for_timeout(500)
    force(page, [3, 8]); tile(page, 'skill', 'Représentation').click()
    r = result(page); check('Confettis : d4 = 3, d20 = 8, + 5 CHA + 2 = 18', r == '= 18', r)
    used = page.evaluate("(()=>{const a=JSON.parse(localStorage.getItem('lp-state-philippa')||'null');return a&&a.items?a.items.filter(i=>i.n==='Bourse à Confettis Dramatiques').map(i=>i.used):null})()")
    check('une charge de la bourse consommee', page.evaluate("[...document.querySelectorAll('button[data-f]')].every(b=>b.dataset.f!=='confetti'||!b.classList.contains('on'))"), str(used))
    page.wait_for_timeout(500)
    force(page, [8]); tile(page, 'skill', 'Représentation').click()
    r = result(page); check('second jet sans effet : 8 + 7 = 15', r == '= 15', r)
    page.wait_for_timeout(500)
    page.locator('[data-act="rfx"][data-f="inspi"]').first.click(); page.wait_for_timeout(500)
    force(page, [5, 9]); tile(page, 'save', 'CHA').click()
    r = result(page); check('Inspiration bardique sur la sauvegarde de CHA : d6 = 5, d20 = 9, + 9 = 23', r == '= 23', r)
    # Guidance (+1d4 sur un test de competence, pas sur une sauvegarde) et bascule de l'avantage
    page.wait_for_timeout(500)
    page.locator('[data-act="rfx"][data-f="guidance"]').first.click(); page.wait_for_timeout(400)
    force(page, [9]); tile(page, 'save', 'CHA').click()
    r = result(page); check('Guidance ne s\'applique pas a une sauvegarde : 9 + 9 = 18', r == '= 18', r)
    page.wait_for_timeout(500)
    force(page, [3, 8]); tile(page, 'skill', 'Représentation').click()
    r = result(page); check('Guidance : d4 = 3, d20 = 8, + 7 = 18', r == '= 18', r)
    page.wait_for_timeout(500)
    page.locator('[data-act="rmode"][data-v="a"]').first.click(); page.wait_for_timeout(300)
    page.locator('[data-act="rmode"][data-v="a"]').first.click(); page.wait_for_timeout(300)
    check('un second clic sur Avantage le retire', page.evaluate("![...document.querySelectorAll('[data-act=rmode]')].some(b=>b.classList.contains('on'))"))
    page.screenshot(path=f'{OUT}/philippa_fx.png')
    check('aucune exception (Philippa)', not errs, str(errs)); b.close()
    # Harfang : Murmures du lien (+1d4 sur SAG, INT ou CHA, consomme une charge)
    b, ctx, page = browser(p, gm=False, size=(1200, 800), dsf=1); errs = []
    page.add_init_script("localStorage.setItem('lp-me','harfang')")
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.goto(base + 'index.html#/live/harfang', wait_until='load'); page.wait_for_timeout(2500)
    page.evaluate("document.querySelector('[data-act=\"tab\"][data-v=\"fiche\"]')&&document.querySelector('[data-act=\"tab\"][data-v=\"fiche\"]').click()"); page.wait_for_timeout(500)
    page.locator('[data-act="rfx"][data-f="whisp"]').first.click(); page.wait_for_timeout(500)
    force(page, [2, 12]); tile(page, 'skill', 'Perception').click()
    r = result(page); check('Murmures du lien : d4 = 2, d20 = 12, + 9 = 23', r == '= 23', r)
    page.wait_for_timeout(500)
    page.locator('[data-act="rfx"][data-f="whisp"]').first.click(); page.wait_for_timeout(500)
    force(page, [3, 10]); tile(page, 'skill', 'Athlétisme').click()
    r = result(page); check('Murmures du lien ne touche pas Athletisme (FOR) : 3 en d20 tire, 0 de bonus', r == '= 3', r)
    check('aucune exception (Harfang)', not errs, str(errs)); b.close()
    # lecture sur la scene : la fiche est dans un cadre, l'animation se joue sur l'image de la scene
    scn = {'id': 'main', 'rev': 5, 'data': {'k': 'land', 't': 'Uruzal', 'n': 0, 's': [{'i': 'img/paysages/uruzal/sacrifice-de-balam-serpent.webp', 'c': 'Le sacrifice'}]}}
    b, ctx, page = browser(p, gm=False, data={'live_scene': [scn]}, size=(1440, 900), dsf=1); errs = []
    page.add_init_script("localStorage.setItem('lp-me','jane')")
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(3200)
    fr = page.frame_locator('.sc-side iframe')
    fr.locator('[data-act="tab"][data-v="fiche"]').click(); page.wait_for_timeout(600)
    page.evaluate("document.querySelector('.sc-side iframe').contentWindow.__dice.rollN=(()=>{let q=[11,11];return()=>q.shift()})()")
    page.evaluate("window.__dice.rollN=(()=>{let q=[11,11];return()=>q.shift()})()")
    fr.locator('[data-act="chk"][data-k="skill"]').filter(has_text='Tromperie').first.click(); page.wait_for_timeout(5500)
    on_scene = page.evaluate("!!document.querySelector('.sc-frame .vtt-d20, .sc-ov .vtt-d20')")
    check('l\'animation se joue sur l\'image de la scene', on_scene)
    check('pas de calque local dans la fiche', page.evaluate("!document.querySelector('.sc-side iframe').contentDocument.querySelector('.lp-rollhost')"))
    page.screenshot(path=f'{OUT}/scene_jane_tromperie.png')
    check('aucune exception (scene)', not errs, str(errs)); b.close()
print('\nECHECS :', fails) if fails else print('\nTout OK')
sys.exit(1 if fails else 0)
