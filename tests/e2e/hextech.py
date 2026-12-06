"""CODEX controls, armory and screen geometry against local fixtures."""
from common import browser, enter_mj, serve, sync_playwright

base = serve(port=8818)
names = ["Anneau de Parfum", "Anneau du Cercle Protecteur", "Anneau du Lourd Mensonge"]
items = [{"id": f"ring-{i}", "n": name, "lib": lib, "qty": 1}
         for i, (name, lib) in enumerate(zip(names, ["anneau-de-parfum", "anneau-du-cercle-protecteur", "anneau-du-lourd-mensonge"]))]
items.append({"id": "shield", "n": "Bouclier (Shield)", "lib": "bouclier-shield", "qty": 1})
data = {"characters": [{"id": "jane", "state": {"eq": ["Shadow-Cat Armor"], "att": ["Shadow-Cat Armor"], "attv": 2, "libeq": ["ring-0", "ring-1"], "items": items}}]}

with sync_playwright() as p:
    b, ctx, page = browser(p, data=data)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "#/live/jane", wait_until="load")
    page.locator('[data-act="tab"][data-v="armes"]').click()
    assert page.locator("[data-armor-slot]").count() == 0
    assert page.locator(".lp-armor-bag, [data-armor-bag]").count() == 0
    assert page.locator(".lp-att").count() == 1
    ring = page.locator('[data-act="libeq"][data-id="ring-2"]')
    assert ring.inner_text().strip() == "Équiper"
    ring.click()
    assert page.evaluate("JSON.parse(localStorage.getItem('lp_state_jane')).libeq").count("ring-2") == 1
    assert page.locator('[data-act="libeq"][data-id="ring-2"]').inner_text().strip() == "Ranger"
    page.locator('[data-act="libeq"][data-id="ring-2"]').click()
    assert "ring-2" not in page.evaluate("JSON.parse(localStorage.getItem('lp_state_jane')).libeq")
    for width in (320, 390, 820, 1440):
        page.set_viewport_size({"width":width,"height":920})
        for tab in ("armes","sorts","capa","fiche"):
            page.locator(f'[data-act="tab"][data-v="{tab}"]').click()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, tab)
        measures = page.locator(".lp-combatrow :is(.lp-gem,.lp-gp,.lp-chargepip)").evaluate_all(
            "(items)=>items.map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]})")
        assert measures and all(w == h == 18 for w,h in measures), (width,measures)
    page.goto(base + "#/", wait_until="load")
    page.get_by_role("button", name="Liveplay").click()
    assert page.locator("#lpmenu").is_visible()
    assert not errors, errors
    b.close()

    b, ctx, page = browser(p, gm=True)
    for width in (320, 375, 820, 1024, 1440):
        page.set_viewport_size({"width":width,"height":920})
        page.goto(base + "#/", wait_until="load")
        page.locator(".wcrest").first.wait_for()
        nav = page.locator(".top .nav :is(a,button):visible").evaluate_all(
            "(items)=>items.map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]})")
        assert len(nav) >= 5 and max(w for w,h in nav)-min(w for w,h in nav) <= 1, (width,nav)
        assert len({h for w,h in nav}) == 1, (width,nav)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        page.goto(base + "#/live/harfang", wait_until="load")
        page.locator('[data-act="tab"][data-v="shape"]').click()
        assert page.locator(".lp-wscard").count() > 0
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width,"shapeshift")
    page.goto(base + "#/", wait_until="load")
    enter_mj(page)
    tabs = page.locator(".sc-tabs button:visible").evaluate_all(
        "(items)=>items.map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]})")
    assert len(tabs) == 6 and len({h for w,h in tabs}) == 1 and max(w for w,h in tabs)-min(w for w,h in tabs) <= 1, tabs
    b.close()
print("CODEX: destination des anneaux, remplacement, sac, 16 vues sans débordement, ressources carrées, navigation, Shapeshift et Présentation MJ.")
