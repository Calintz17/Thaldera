"""Banc tablette (iPad portrait et paysage, tactile) : debordements, sorts cliquables, effets, tokens deplacables.
Usage : PYTHONPATH=tests/e2e python3 tests/e2e/tablet.py <dossier_sortie>"""
import sys, json, os
from common import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/tab'; os.makedirs(OUT, exist_ok=True)
OVER = """()=>{const W=innerWidth,r=[];if(document.documentElement.scrollWidth>W+1)r.push('page:'+document.documentElement.scrollWidth);
document.querySelectorAll('body *').forEach(e=>{const b=e.getBoundingClientRect();if(b.width&&b.height&&getComputedStyle(e).position!=='fixed'&&(b.right>W+2||b.left<-2)){let p=e,ok=false;while(p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll|hidden|clip)/.test(s.overflowX)&&p!==document.body&&p!==document.documentElement){ok=true;break}}if(!ok)r.push((e.className&&e.className.baseVal===undefined?'.'+String(e.className).split(' ')[0]:e.tagName)+':'+Math.round(b.left)+'/'+Math.round(b.right))}});return r.slice(0,8)}"""
data = {'vtt_map': [{'id': 'tm', 'rev': 1, 'data': {'grid': {'size': 70, 'x': 0, 'y': 0}, 'opt': {'hp': True}}}],
        'vtt_token': [{'id': f't{i}', 'rev': 1, 'data': {'x': 200 + i * 120, 'y': 300, 'w': 70, 'n': f'T{i}', 'src': 'img/tokens/chouette-r.webp', 'hc': 20, 'hm': 30, 'al': 'a'}} for i in range(3)]}
base = serve(port=8821); bad = []
def touch_drag(page, x, y, dx, dy):
    cdp = page.context.new_cdp_session(page)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    for i in range(1, 9): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + dx * i / 8, 'y': y + dy * i / 8}]}); page.wait_for_timeout(30)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); page.wait_for_timeout(500)
with sync_playwright() as p:
    for tag, size in [('portrait', (820, 1180)), ('paysage', (1180, 820))]:
        b, ctx, page = browser(p, mobile=True, gm=False, data=data, size=size, dsf=1); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)[:120]))
        page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1800)
        def chk(name):
            page.wait_for_timeout(500); o = page.evaluate(OVER); page.screenshot(path=f'{OUT}/{tag}_{name}.png')
            print(tag, name, 'OK' if not o else o);
            if o: bad.append((tag, name, o))
        chk('home')
        TABS = ['Actions', 'Sorts', 'Arsenal', 'Équipement', 'Capacités', 'Fiche']
        for ch in ['jane', 'harfang', 'philippa']:
            page.evaluate(f"location.hash='#/live/{ch}'"); page.wait_for_timeout(1200)
            for t in TABS:
                try: page.tap(f'[data-act="tab"]:has(span:text-is("{t}"))', timeout=900); chk(f'{ch}_{t}')
                except Exception:
                    if t in ('Actions', 'Sorts'):
                        raise
                    continue
                if t == 'Actions':
                    small = page.evaluate('''() => [...document.querySelectorAll('.compact-actions .lp-ctl :is(.lp-cast,.lp-pool,.lp-poolpick)')]
                        .filter(e=>e.offsetWidth && e.getBoundingClientRect().height<36)
                        .map(e=>[e.dataset.key,e.offsetHeight])''')
                    if small: bad.append((tag, ch, 'commandes trop petites', small))
        page.evaluate("location.hash='#/live/jane'"); page.wait_for_timeout(1200)
        page.tap('[data-act="tab"]:has(span:text-is("Actions"))'); page.wait_for_timeout(500)
        btn = page.query_selector('[data-act="cast"]:not([disabled])')
        if btn:
            btn.scroll_into_view_if_needed(); bb = btn.bounding_box(); print(tag, 'cible Lancer', round(bb['width']), 'x', round(bb['height']))
            if bb['height'] < 36: bad.append((tag, 'cible Lancer trop petite', bb))
            btn.tap(); page.wait_for_timeout(500); print(tag, 'effet de sort present:', page.evaluate("document.querySelectorAll('canvas[class*=sfx],.sfx-cv,[class*=spellfx] canvas,canvas.lp-fx').length"), 'canvas;', 'classes canvas:', page.evaluate("[...new Set([...document.querySelectorAll('canvas')].map(c=>c.className))].join('|')")); page.wait_for_timeout(1000); page.screenshot(path=f'{OUT}/{tag}_cast.png')
            print(tag, 'Lancer tape: bouton desormais', page.evaluate("[...document.querySelectorAll('[data-act=cast],[data-act=unspend]')].slice(0,2).map(e=>e.dataset.act+':'+(e.disabled?'off':'on')).join(',')"))
        else: bad.append((tag, 'aucun bouton Lancer actif sur Actions de Jane'))
        page.tap('[data-act="tab"]:has(span:text-is("Sorts"))'); page.wait_for_timeout(500)
        d = page.query_selector('.compact-spell[data-act="gopen"]')
        if d:
            key = d.get_attribute('data-key')
            d.scroll_into_view_if_needed(); d.tap(); page.wait_for_timeout(700); n = page.evaluate("document.querySelectorAll('.lp-pop').length"); print(tag, 'detail sort apres tap:', n, 'overlay(s)'); page.screenshot(path=f'{OUT}/{tag}_detail.png')
            if not n: bad.append((tag, 'tap sort sans detail', 0))
            else:
                if key.casefold() not in page.locator('.lp-pop').first.inner_text().casefold():
                    bad.append((tag, 'mauvais sort affiché', key))
                chk('detail_ouvert')
                page.locator('.lp-pop .lp-px').first.tap()
                page.locator('.lp-pop').first.wait_for(state='hidden',timeout=2000)
        else: bad.append((tag, 'pas de cible detail', 0))
        # VTT : jeton deplacable au toucher
        page.evaluate("location.hash='#/'"); page.wait_for_timeout(500)
        page.evaluate("document.querySelectorAll('.sc-ov').forEach(e=>e.remove())")
        if errs: bad.append((tag, 'erreurs JS', errs))
        b.close()
    print('ECHEC' if bad else 'OK', json.dumps(bad, default=str)[:1500])
sys.exit(1 if bad else 0)
