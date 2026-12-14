"""Banc du message MJ vers joueur : popup au centre avec croix rouge, ciblage par fiche, message deja ferme non reaffiche, envoi depuis le poste MJ.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/message.py <dossier>"""
import sys, os, time
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/msg'; os.makedirs(OUT, exist_ok=True)
base = serve(port=8833); fails = []
def check(n, c, i=''):
    print('OK   ' if c else 'ECHEC', n, i)
    if not c: fails.append(n)
def row(to, at=None, text='Une ombre te suit depuis le quai.\nNe te retourne pas.', mid=1):
    return {'id': 'msg', 'rev': mid, 'data': {'to': to, 'text': text, 'id': mid, 'at': int((at or time.time()) * 1000)}}
def pop(page): return page.evaluate("document.querySelectorAll('.sc-msg').length")
with sync_playwright() as p:
    # 1. joueur cible
    b, ctx, page = browser(p, gm=False, data={'live_scene': [row('philippa')]}, size=(1200, 800), dsf=1); errs = []
    page.add_init_script("localStorage.setItem('lp-me','philippa')")
    page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1800)
    check('philippa voit le message', pop(page) == 1)
    box = page.evaluate("(()=>{const r=document.querySelector('.sc-msg-card').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
    vw = page.evaluate('[innerWidth, innerHeight]')
    check('carte au centre de l\'ecran', abs(box[0] - vw[0] / 2) < 8 and abs(box[1] - vw[1] / 2) < 120, str(box) + str(vw))
    check('le texte est affiche avec ses retours a la ligne', 'Ne te retourne pas.' in page.inner_text('.sc-msg-card p') and '\n' in page.inner_text('.sc-msg-card p'))
    page.evaluate("document.querySelector('.sc-msg-x').blur()"); page.wait_for_timeout(100)
    col = page.evaluate("getComputedStyle(document.querySelector('.sc-msg-x')).color")
    check('croix rouge', col.startswith('rgb(224, 112, 127)'), col)
    page.screenshot(path=f'{OUT}/1_popup.png')
    page.click('.sc-msg-x'); page.wait_for_timeout(200)
    check('la croix ferme le message', pop(page) == 0)
    page.reload(wait_until='load'); page.wait_for_timeout(1500)
    check('un message ferme ne revient pas', pop(page) == 0)
    check('aucune exception', not errs, str(errs))
    b.close()
    # 2. autre joueur, message vieux, message pour tous, echappement
    b, ctx, page = browser(p, gm=False, data={'live_scene': [row('philippa')]}, size=(1200, 800), dsf=1)
    page.add_init_script("localStorage.setItem('lp-me','jane')")
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    check('jane ne voit pas le message de philippa', pop(page) == 0); b.close()
    b, ctx, page = browser(p, gm=False, data={'live_scene': [row('philippa', at=time.time() - 3600)]}, size=(1200, 800), dsf=1)
    page.add_init_script("localStorage.setItem('lp-me','philippa')")
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    check('un message vieux d\'une heure n\'apparait pas', pop(page) == 0); b.close()
    b, ctx, page = browser(p, gm=False, data={'live_scene': [row('all', text='<img src=x onerror=window.__xss=1>Bonjour', mid=7)]}, size=(1200, 800), dsf=1)
    page.add_init_script("localStorage.setItem('lp-me','harfang')")
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    check('message pour tous visible', pop(page) == 1)
    check('le HTML saisi reste du texte', page.evaluate("!window.__xss && document.querySelectorAll('.sc-msg img').length===0"))
    page.keyboard.press('Escape'); page.wait_for_timeout(150)
    check('Echap ferme aussi', pop(page) == 0); b.close()
    # 3. poste MJ
    b, ctx, page = browser(p, gm=True, data={'live_scene': [row('philippa')]}, size=(1440, 900), dsf=1); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:160]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    enter_mj(page)
    check('le MJ ne recoit pas le popup', pop(page) == 0)
    check('bloc message present et replie', page.evaluate("!!document.querySelector('.mj-msg') && document.querySelector('.mj-msgb').hidden"))
    page.click('.mj-msgt'); page.wait_for_timeout(250)
    check('le bloc se deplie', page.evaluate("!document.querySelector('.mj-msgb').hidden"))
    opts = page.evaluate("[...document.querySelectorAll('#mj-mto option')].map(o=>o.value)")
    check('destinataires : trois joueurs + tous', opts == ['philippa', 'jane', 'harfang', 'all'], str(opts))
    page.screenshot(path=f'{OUT}/2_poste_mj.png')
    page.click('.mj-msend'); page.wait_for_timeout(200)
    check('envoi vide refuse', page.evaluate("(window.__SBS.rpcArgs||[]).filter(x=>x[0]==='msg_set').length") == 0)
    page.select_option('#mj-mto', 'jane'); page.fill('#mj-mt', 'Rendez-vous au phare.')
    page.click('.mj-msend'); page.wait_for_timeout(300)
    sent = page.evaluate("(window.__SBS.rpcArgs||[]).filter(x=>x[0]==='msg_set').map(x=>x[1])")
    check('msg_set appele avec le bon destinataire et le bon texte', len(sent) == 1 and sent[0]['p_data']['to'] == 'jane' and sent[0]['p_data']['text'] == 'Rendez-vous au phare.', str(sent))
    check('le champ est vide apres envoi', page.input_value('#mj-mt') == '')
    page.reload(wait_until='load'); page.wait_for_timeout(2500)
    check('le bloc reste deplie et le destinataire est retenu', page.evaluate("!document.querySelector('.mj-msgb').hidden && document.querySelector('#mj-mto').value==='jane'"))
    check('aucune exception cote MJ', not errs, str(errs)); b.close()
print('\nECHECS :', fails) if fails else print('\nTout OK')
sys.exit(1 if fails else 0)
