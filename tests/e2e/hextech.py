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
    slots = page.locator("[data-armor-slot]")
    assert slots.count() == 14
    assert page.locator('[data-armor-slot="chest"] .lp-armor-chain.on').count() == 1
    left = page.locator('[data-armor-slot="ring-left"]')
    right = page.locator('[data-armor-slot="ring-right"]')
    assert left.get_attribute("data-armor-item") == "item|ring-0"
    assert right.get_attribute("data-armor-item") == "item|ring-1"
    bag = page.locator('[data-armor-bag] [data-armor-item="item|ring-2"]')
    bag.click()
    assert page.locator(".lp-armor-cell.can-place").count() == 2
    assert left.evaluate("(e) => e.classList.contains('can-place')")
    assert right.evaluate("(e) => e.classList.contains('can-place')")
    page.keyboard.press("Escape")
    assert page.locator(".lp-armor-cell.can-place").count() == 0
    bag.dispatch_event("dragstart", {"dataTransfer": page.evaluate_handle("new DataTransfer()")})
    right.dispatch_event("dragover", {"dataTransfer": page.evaluate_handle("new DataTransfer()")})
    assert right.locator(".lp-armor-hint").is_visible()
    assert right.locator(".lp-armor-face").evaluate("(e) => getComputedStyle(e).opacity") == "0.33"
    bag.dispatch_event("dragend")
    right.scroll_into_view_if_needed()
    bag.drag_to(right)
    assert right.get_attribute("data-armor-item") == "item|ring-2"
    assert page.locator('[data-armor-bag] [data-armor-item="item|ring-1"]').count() == 1
    right.dblclick()
    assert right.get_attribute("data-armor-item") is None
    assert page.locator('[data-armor-bag] [data-armor-item="item|ring-2"]').count() == 1
    assert page.evaluate("JSON.parse(localStorage.getItem('lp_state_jane')).libeq") == ["ring-0"]
    weapon = page.locator('[data-armor-slot="weapon"]')
    offhand = page.locator('[data-armor-slot="offhand"]')
    page.locator('[data-armor-bag] [data-armor-item="gear|Bouclier (Shield)"]').click()
    offhand.click()
    assert offhand.get_attribute("data-armor-item") == "gear|Bouclier (Shield)"
    bow = page.locator('[data-armor-bag] [data-armor-item="gear|Arc des Scories"]')
    if bow.count() == 0:
        weapon.dblclick()
    bow.click()
    weapon.click()
    assert offhand.get_attribute("data-armor-item") is None
    assert offhand.get_attribute("aria-disabled") == "true"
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
