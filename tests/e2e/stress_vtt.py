"""Session VTT longue : 40 tokens, 20 murs, 8 auras, meteo, D20 et deplacements periodiques.
Mesure FPS (p50, p5), temps de frame p95, croissance du tas JS, noeuds DOM.
Seuils proposes : p5 FPS >= 30 (local headless), croissance tas < 20 Mo, noeuds stables.
Usage : python3 tests/e2e/stress_vtt.py [duree_secondes]   (600 pour la session complete)"""
import sys, json, time
from common import *
DUR = int(sys.argv[1]) if len(sys.argv) > 1 else 60
EL = ['Feu', 'Foudre', 'Glace', 'Magie', 'Poison', 'Rose', 'Terre', 'Tenebres', 'Eau', 'Necro', 'Radiant']
data = {'vtt_map': [{'id': 'tm', 'rev': 1, 'data': {'grid': {'size': 70, 'x': 0, 'y': 0}, 'opt': {'hp': True, 'wp': {'t': 'rain', 'i': 70, 'w': 30}}}}],
        'vtt_token': [{'id': f't{i}', 'rev': 1, 'data': dict({'x': 150 + (i % 10) * 110, 'y': 150 + (i // 10) * 110, 'w': 70, 'n': f'T{i}', 'src': 'img/tokens/chouette-r.webp', 'hc': 20, 'hm': 30, 'al': 'anen'[i % 3]}, **({'aura': {'on': True, 'e': EL[i % 11], 'r': 20}} if i < 8 else {}))} for i in range(40)],
        'vtt_wall': [{'id': f'w{i}', 'rev': 1, 'data': {'x1': 100 + i * 40, 'y1': 100, 'x2': 100 + i * 40, 'y2': 700, 'k': 'wall'}} for i in range(20)]}
base = serve(port=8812)
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=True, data=data); cdp = ctx.new_cdp_session(page); cdp.send('Performance.enable')
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)[:90]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500); enter_mj(page)
    page.evaluate("(()=>{const h=document.querySelector('.mj-vtt');__vtt.mount(h);__vtt.setMap({id:'tm',src:'img/cartes/agran.webp',title:'t'})})()"); page.wait_for_timeout(3000)
    page.evaluate("window.__ft=[];(()=>{let l=performance.now();const f=t=>{__ft.push(t-l);l=t;requestAnimationFrame(f)};requestAnimationFrame(f)})()")
    heap = lambda: {x['name']: x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}['JSHeapUsedSize'] / 1048576
    cdp.send('HeapProfiler.collectGarbage'); h0 = heap(); n0 = page.evaluate("document.querySelectorAll('*').length"); t0 = time.time(); k = 0
    while time.time() - t0 < DUR:
        k += 1
        tk = page.query_selector_all('.vtt-tk')[k % 40]
        bb = tk.bounding_box() if tk else None
        if bb:  # glisser-deposer reel d'un token
            x, y = bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2
            page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + 60, y + 40, steps=6); page.mouse.up()
        if k % 6 == 0: page.evaluate("(()=>{const b=document.querySelector('.vtt-tools [data-t=d20]');b&&!b.disabled&&b.click()})()")
        if k % 20 == 0: page.mouse.wheel(0, -200 if (k // 20) % 2 else 200)
        page.wait_for_timeout(500)
    ft = sorted(page.evaluate("__ft.slice(30)")); cdp.send('HeapProfiler.collectGarbage'); h1 = heap(); n1 = page.evaluate("document.querySelectorAll('*').length")
    q = lambda f: ft[min(len(ft) - 1, int(len(ft) * f))]
    fps = lambda ms: round(1000 / ms, 1)
    res = dict(duree_s=DUR, frames=len(ft), fps_p50=fps(q(.5)), fps_p5=fps(q(.95)), frame_p95_ms=round(q(.95), 1), tas_debut_Mo=round(h0, 1), tas_fin_Mo=round(h1, 1), croissance_Mo=round(h1 - h0, 1), noeuds_debut=n0, noeuds_fin=n1, tokens=page.evaluate("__vtt.count()"), auras=page.evaluate("document.querySelectorAll('.vtt-aura').length"), erreurs=len(errs))
    ok = res['fps_p5'] >= 30 and res['croissance_Mo'] < 20 and abs(n1 - n0) < 200 and not errs
    print('OK' if ok else 'ECHEC', json.dumps(res, ensure_ascii=False)); b.close(); sys.exit(0 if ok else 1)
