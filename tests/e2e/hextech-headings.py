"""Browser geometry checks for headings in framed windows."""
import os
from common import browser, enter_mj, serve, sync_playwright

base = os.environ.get("CODEX_FRAME_TEST_URL") or serve(port=8840)

def clearance(panel, title, left):
    geometry = panel.evaluate("""(e,selector)=>{
      const title=e.querySelector(selector);
      const walker=document.createTreeWalker(title,NodeFilter.SHOW_TEXT);
      const text=walker.nextNode();
      const range=document.createRange();range.selectNodeContents(text);
      const r=range.getBoundingClientRect(), box=e.getBoundingClientRect();
      return {text:text.textContent.trim(),left:r.left-box.left,right:box.right-r.right};
    }""",title)
    assert geometry["text"] and geometry["left"] >= left and geometry["right"] >= 3, geometry

with sync_playwright() as p:
    for width in (320,390,820,1440):
        b,ctx,page=browser(p,gm=True,mobile=width<=820,size=(width,900))
        page.set_viewport_size({"width":width,"height":900})
        page.goto(base+"#/live/jane",wait_until="domcontentloaded")
        page.locator('[data-v=armes][role=tab]').click()
        page.locator('[data-act=libopen]').click()
        clearance(page.locator('.lp-libpop'),'h3',24)
        page.locator('.lp-libpop .lp-px').click()
        page.evaluate("""() => {const f=document.createElement('iframe');f.title='Mini fiche';
          f.style.cssText='position:fixed;inset:0;width:100%;max-width:500px;height:80vh;z-index:2147483640';
          f.src='#/live/philippa?mini=1';document.body.appendChild(f);}""")
        mini=page.frame_locator('iframe[title="Mini fiche"]')
        for panel in ('hp','ab','res','sk'):
            clearance(mini.locator('.lp-mb.'+panel),'h3',32)
        page.locator('iframe[title="Mini fiche"]').evaluate('(e)=>e.remove()')
        page.goto(base+'#/',wait_until='domcontentloaded')
        page.locator('#ebtn').click()
        clearance(page.locator('.ewin'),'.ehead h2',24)
        page.locator('.eclose').click()
        for button in ("qbtn","relbtn","sbtn","rbtn","dbtn"):
            page.locator('#knowledgebtn').click()
            page.locator('#'+button).click()
            clearance(page.locator('.qwin:visible').first,'header h2',24)
            page.keyboard.press('Escape')
        enter_mj(page)
        clearance(page.locator('.mj-pick'),'.bh',28)
        clearance(page.locator('.mj-music'),'.bh',28)
        page.evaluate("""() => {const h=document.createElement('div');h.style.cssText='position:fixed;inset:0;z-index:2147483640';
            document.body.appendChild(h);__vtt.mount(h);__vtt.setMap({id:'frames',src:'img/cartes/agran.webp',title:'Test'});}""")
        page.locator('.vtt-tools [data-t=pen]').dispatch_event('click')
        clearance(page.locator('.vtt-pop'),'.pg b',32)
        print(width,"px : mini-fiche, Présentation, Musique, Vision, Explorer, quêtes, relations, résumés, runes, documents et inventaire")
        b.close()
