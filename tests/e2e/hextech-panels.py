"""Geometry and theme regressions reported on the compact sheets and MJ VTT."""
from common import browser, enter_mj, serve, sync_playwright

base = serve(port=8825)
with sync_playwright() as p:
    b, ctx, page = browser(p, gm=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base, wait_until="load")
    page.evaluate("""() => {
      const f=document.createElement('iframe');
      f.title='Fiche pliée';f.style.cssText='position:fixed;inset:0;width:500px;height:750px;z-index:2147483640';
      f.src='#/live/philippa?mini=1';document.body.appendChild(f);
    }""")
    mini=page.frame_locator('iframe[title="Fiche pliée"]')
    mini.locator('.lp-mini-sheet').wait_for()
    actions=mini.locator('.lp-hpctl button')
    sizes=actions.evaluate_all("(els)=>els.map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.width),r.height,r.y]})")
    assert len(set(map(tuple,sizes)))==1, sizes
    assert actions.locator('.codex-glyph').count()==3
    starts=mini.locator('.lp-mb.res .lp-slotgems').evaluate_all("(els)=>els.map(e=>Math.round(e.getBoundingClientRect().x))")
    assert len(starts)>1 and max(starts)-min(starts)<=1, starts
    compact=mini.locator('.lp-mb.res .lp-combatrow').evaluate_all("""rows=>rows.filter(r=>r.querySelector('.lp-recharge').textContent==='Long rest').map(r=>{
      const row=r.getBoundingClientRect(), rest=r.querySelector('.lp-recharge').getBoundingClientRect();
      return [row.height,Math.abs(row.top+row.height/2-rest.top-rest.height/2),row.right-rest.right];
    })""")
    assert compact and all(h<=28 and center<=1 and room>=4 for h,center,room in compact), compact
    pact=mini.locator('.lp-gem.pact').first
    assert pact.evaluate("(e)=>getComputedStyle(e).borderTopColor")=="rgb(213, 81, 211)"
    assert pact.evaluate("(e)=>getComputedStyle(e,'::before').animationName")=="hx-pact"
    page.evaluate("document.querySelector('iframe[title=\"Fiche pliée\"]').remove()")
    enter_mj(page)
    page.evaluate("""() => {const h=document.createElement('div');h.style.cssText='position:fixed;inset:0;z-index:2147483640';
      document.body.appendChild(h);__vtt.mount(h);__vtt.setMap({id:'hextech-probe',src:'img/cartes/agran.webp',title:'Test'});}""")
    page.locator('.vtt-tools [data-t=pen]').click(timeout=5000)
    tools=page.locator('.vtt-pop [data-k=pk]')
    tools.first.wait_for()
    assert tools.count()==5
    assert set(tools.evaluate_all("(els)=>els.map(e=>e.getBoundingClientRect().height)"))=={34}
    page.locator('.vtt-tools [data-t=ping]').click()
    page.locator('.vtt-img').click(position={"x":320,"y":240}, force=True)
    ping = page.locator('.vtt-ping').first
    ping.wait_for(state='attached',timeout=3000)
    assert ping.evaluate("(e)=>getComputedStyle(e,'::before').borderTopColor") == "rgb(237, 184, 106)"
    page.locator('.vtt-tools [data-t=d20]').click()
    page.locator('.vtt-d20 canvas').wait_for()
    assert not errors, errors
    b.close()
print('Fiche pliée, alignements, pacte, Vision et D20 OK')
