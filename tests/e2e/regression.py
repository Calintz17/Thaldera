"""Captures de non-regression. Usage : python3 regression.py <dossier_sortie>   (puis diff.py avant apres)"""
import sys, os, json
from common import *
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
data = {'vtt_map': [{'id': 'tm', 'rev': 1, 'data': {'grid': {'size': 70, 'x': 0, 'y': 0}, 'opt': {'hp': True, 'vis': False, 'vr': 60}}}],
        'vtt_token': [{'id': f't{i}', 'rev': 1, 'data': {'x': 300 + (i % 6) * 90, 'y': 300 + (i // 6) * 90, 'w': 70, 'n': f'Mob {i}', 'src': 'img/tokens/chouette-r.webp', 'hc': 20, 'hm': 30, 'al': 'aen'[i % 3]}} for i in range(12)],
        'vtt_wall': [{'id': f'w{i}', 'rev': 1, 'data': {'x1': 200 + i * 30, 'y1': 200, 'x2': 200 + i * 30, 'y2': 500, 'k': 'wall'}} for i in range(10)],
        'live_scene': [{'id': 'main', 'rev': 3, 'data': {'k': 'land', 'n': 1, 't': 'Test', 's': [{'img': 'img/paysages/port-doelan/arrivee-de-nuit.webp', 'src': 'img/paysages/port-doelan/arrivee-de-nuit.webp', 't': 'Arrivee', 'n': 'Arrivee'}]}}]}
base = serve(port=8813)
def go(page, h, wait=1100): page.evaluate(f"location.hash='{h}'"); page.wait_for_timeout(wait)
def shot(page, name): page.evaluate("window.scrollTo(0,0)"); page.wait_for_timeout(150); page.screenshot(path=f'{OUT}/{name}.png')
def safe(fn, name):
    try: fn()
    except Exception as e: print('ERR', name, str(e)[:90])
with sync_playwright() as p:
    for vw, mob in [(1440, False), (375, True)]:
        for th in ('dark', 'light'):
            tag = f'{vw}_{th}'
            b, ctx, page = browser(p, mobile=mob, gm=True, theme=th, data=data, seed=True, freeze=True, size=(375, 812), dsf=1)
            page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1800)
            shot(page, f'{tag}_scene_joueur'); page.evaluate("document.querySelectorAll('.sc-ov').forEach(e=>e.remove())")
            for nm, h in [('atlas', '#/'), ('region', '#/istra'), ('ville', '#/port-doelan'), ('pnj', '#/eryndel'), ('pj', '#/harfang-tsuren'), ('lieu', '#/l-abattoir'), ('documents', '#/documents'), ('live_jane', '#/live/jane'), ('live_harfang', '#/live/harfang'), ('live_philippa', '#/live/philippa')]:
                safe(lambda: (go(page, h), shot(page, f'{tag}_{nm}')), nm)
            for t in ['actions', 'sorts', 'capa', 'armes', 'shape', 'arsenal']:
                safe(lambda: (go(page, '#/live/harfang' if t != 'arsenal' else '#/live/philippa'), page.click(f'[data-act="tab"][data-v="{t}"]', timeout=1500), page.wait_for_timeout(500), shot(page, f'{tag}_live_tab_{t}')), t)
            go(page, '#/')
            for nm, pre, bid in [('explorer', None, '#ebtn'), ('quetes', '#knowledgebtn', '#qbtn'), ('relations', '#knowledgebtn', '#relbtn'), ('docs', '#knowledgebtn', '#dbtn'), ('resumes', '#knowledgebtn', '#sbtn'), ('runes', '#knowledgebtn', '#rbtn')]:
                def f():
                    if pre: page.click(pre, timeout=1500); page.wait_for_timeout(150)
                    page.click(bid, timeout=1500); page.wait_for_timeout(900); shot(page, f'{tag}_ov_{nm}'); page.keyboard.press('Escape'); page.wait_for_timeout(250); page.evaluate("location.hash='#/'")
                safe(f, nm)
            for nm, bid in [('patch', '#pnbtn'), ('liveplay_menu', '#lpbtn'), ('settings', '#settingsbtn'), ('savoir_menu', '#knowledgebtn')]:
                def f(): page.click(bid, timeout=1500); page.wait_for_timeout(400); shot(page, f'{tag}_menu_{nm}'); page.keyboard.press('Escape'); page.wait_for_timeout(200)
                safe(f, nm)
            safe(lambda: (go(page, '#/patchnote'), shot(page, f'{tag}_patchnote')), 'patchnote')
            def mj():
                enter_mj(page); shot(page, f'{tag}_mj_board')
                for t in ['Landscape', 'Doc', 'Map', 'Token', 'Effet']:
                    try: page.click(f'#mj-board .tab:has-text("{t}")', timeout=800); page.wait_for_timeout(500); shot(page, f'{tag}_mj_tab_{t}')
                    except Exception: pass
                if not mob:
                    page.evaluate("(()=>{const h=document.querySelector('.mj-vtt');__vtt.mount(h);__vtt.setMap({id:'tm',src:'img/cartes/agran.webp',title:'t'})})()"); page.wait_for_timeout(2500); shot(page, f'{tag}_mj_vtt')
            safe(mj, 'mj')
            b.close()
print('fait', len(os.listdir(OUT)))
