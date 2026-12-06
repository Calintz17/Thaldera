"""Release checks for v333, using an isolated map and initiative."""
from common import browser, enter_mj, serve, sync_playwright

base = serve(port=8833)
data = {"live_scene": [
    {"id":"main","rev":1,"data":{"k":"map","id":"v333-map","t":"Carte de contrôle","s":[{"i":"img/cartes/agran.webp"}]}},
    {"id":"init","rev":2,"data":{"on":True,"r":1,"cur":"p","l":[{"id":"p","n":"Philippa","v":14},{"id":"j","n":"Jane","v":8}]}},
]}

def drag(page, handle, panel, key):
    old = panel.bounding_box()
    box = handle.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"]/2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x - 60, y + 32, steps=8)
    page.mouse.up()
    new = panel.bounding_box()
    assert abs(old["x"]-new["x"])+abs(old["y"]-new["y"]) > 10, (old,new)
    assert page.evaluate("(key)=>Boolean(localStorage.getItem(key))",key)

with sync_playwright() as p:
    b, ctx, page = browser(p, gm=True, data=data)
    page.goto(base, wait_until="load")
    player = page.locator(".sc-ini")
    player.wait_for()
    assert player.evaluate("""e=>{const r=document.createRange();r.selectNodeContents(e.querySelector('.si-r'));return r.getBoundingClientRect().left-e.getBoundingClientRect().left}""") >= 29
    drag(page, player.locator(".si-r"), player, "lp-ini-player-pos")
    assert player.locator(".si-row.cur").evaluate("(e)=>getComputedStyle(e).borderColor") == "rgba(0, 0, 0, 0)"
    enter_mj(page)
    mj = page.locator(".mj-init.float")
    mj.wait_for()
    assert mj.evaluate("""e=>{const r=document.createRange();r.selectNodeContents(e.querySelector('header > span'));return r.getBoundingClientRect().left-e.getBoundingClientRect().left}""") >= 32
    assert 0.8 <= float(mj.evaluate("(e)=>getComputedStyle(e).borderTopWidth")[:-2]) <= 1.2
    assert "reliquaire-coin.svg" in mj.evaluate("(e)=>getComputedStyle(e).backgroundImage")
    drag(page, mj.locator("header"), mj, "lp-ini-pos")
    buttons=mj.locator("header button").evaluate_all("(els)=>els.map(e=>{const r=e.getBoundingClientRect();return [r.y,r.width,r.height]})")
    assert len({tuple(b) for b in buttons})==1, buttons
    right = mj.locator("header .in-x").bounding_box()
    next_button = mj.locator('.in-nav [data-g=inext]').bounding_box()
    assert abs(right["x"]-next_button["x"]) <= 1, (right,next_button)
    page.locator('.sc-tabs button').evaluate_all("(els)=>els.forEach(e=>{if(e.scrollWidth>e.clientWidth+1)throw Error(e.textContent)})")
    page.evaluate("""() => {
      const row=document.createElement('button');row.className='sc-pnj sc-map';row.textContent='Exemple';document.querySelector('.sc-list').appendChild(row);
      const track=document.createElement('button');track.className='mj-trk';track.textContent='Exemple';document.querySelector('.mj-music .mj-qb').appendChild(track);
    }""")
    for selector in ('.sc-list .sc-pnj','.mj-music .mj-trk'):
        assert page.locator(selector).last.evaluate("(e)=>getComputedStyle(e).borderTopWidth")=="0px"
    page.goto(base+"#/live/philippa",wait_until="load")
    page.locator('[data-v="armes"][role=tab]').click()
    assert page.locator(".lp-attrow .lp-attslot").count()==3
    for selector,title in ((".lp-att","h3"),(".lp-combatsummary",".lp-combatleft h3")):
        offset=page.locator(selector).first.evaluate("""(e,selector)=>{const range=document.createRange();range.selectNodeContents(e.querySelector(selector));return range.getBoundingClientRect().left-e.getBoundingClientRect().left}""",title)
        assert offset>=30,(selector,offset)
    assert "reliquaire-coin.svg" in page.locator(".lp-att").first.evaluate("(e)=>getComputedStyle(e).backgroundImage")
    assert page.locator(".lp-attrow .lp-attlk").count()==0
    assert page.locator(".lp-item-emblem").count()==0
    card=page.locator(".lp-itemcard.rarity-veryrare").first
    assert card.evaluate("(e)=>getComputedStyle(e).borderTopColor") != "rgba(0, 0, 0, 0)"
    assert card.evaluate("(e)=>getComputedStyle(e).animationName") == "none"
    assert page.locator('.lp-combatsummary .lp-recharge').first.evaluate("(e)=>getComputedStyle(e).gridColumnStart")=="4"
    for act in ("dmg","heal","tmp"):
        rule=page.locator(f".lp-hpctl .{act}").evaluate("(e)=>[getComputedStyle(e,'::after').backgroundColor,getComputedStyle(e,'::after').maskImage]")
        assert rule[0] != "rgba(0, 0, 0, 0)" and "roue-veve.svg" in rule[1], rule
    b.close()
print("Initiatives Joueur et MJ déplaçables, surbrillance, armurerie, harmonisation, cartes et vévés OK")
