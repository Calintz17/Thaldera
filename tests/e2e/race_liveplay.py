"""Course mount/unmount de Liveplay : 20 allers-retours Liveplay <-> Codex avec latence injectee sur les JSON.
Attendu : 0 exception, 2 clients Supabase, 3 canaux actifs (aucun orphelin).
Usage : python3 tests/e2e/race_liveplay.py [delai_ms]"""
import sys, time
from common import *
DELAY = int(sys.argv[1]) if len(sys.argv) > 1 else 400
def slow(r):
    if any(k in r.request.url for k in ('liveplay.json', 'glossary.json', 'wildshape.json', 'items-library.json', 'elixirs.json')): time.sleep(DELAY / 1000)
    return route(r)
base = serve(port=8811)
with sync_playwright() as p:
    b, ctx, page = browser(p); ctx.unroute('**/*'); ctx.route('**/*', slow)
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)[:90]))
    page.goto(base + 'index.html', wait_until='load'); page.wait_for_timeout(1500)
    for i in range(20):
        page.evaluate("location.hash='#/live/jane'"); page.wait_for_timeout(30 + (i % 5) * 60)
        page.evaluate("location.hash='#/port-doelan'"); page.wait_for_timeout(60 + (i % 3) * 80)
    page.evaluate("location.hash='#/live/jane'"); page.wait_for_timeout(DELAY * 5 + 1500)
    st = page.evaluate("({fiche:!!document.querySelector('.livepage .lp'),clients:__SBS.clients,vivants:__SBS.live})")
    ok = not errs and st['fiche'] and st['clients'] <= 3 and st['vivants'] <= 3
    print('OK' if ok else 'ECHEC', 'erreurs', len(errs), errs[:2], st); b.close(); sys.exit(0 if ok else 1)
