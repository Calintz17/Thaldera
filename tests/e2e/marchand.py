"""Banc : inventaire marchand (design C). Usage : PYTHONPATH=tests/e2e python3 tests/e2e/marchand.py <dossier de captures>"""
import sys, os, json
from common import serve, browser, sync_playwright
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/marchand'; os.makedirs(out, exist_ok=True)
base = serve(port=8833)
V = 'Rokka, Azuren Kai'
STOCK = [{'vendor': V, 'item': 'bouclier-shield', 'qty': 2, 'price': None, 'cur': None},
         {'vendor': V, 'item': 'peau-hide', 'qty': 0, 'price': None, 'cur': None},
         {'vendor': V, 'item': 'cuirasse-breastplate', 'qty': 5, 'price': 1200, 'cur': 'gp'}]
fails = []
def ok(c, m):
    print(('OK   ' if c else 'ECHEC ') + m)
    if not c: fails.append(m)
HOST = """
window.__fr = document.createElement('div'); window.__fr.style.cssText='position:fixed;left:200px;top:120px;width:900px;height:400px;z-index:9000';document.body.appendChild(window.__fr);
window.__log = []; window.__gm = false; window.__res = [];
const cl = window.supabase.createClient();
window.__sbx = cl;
window.__shopHost = { scene: () => ({ k: 'pnj', id: 'rokka', t: 'Rokka' }), sb: () => cl, isGM: () => window.__gm, toast: m => window.__log.push(m), me: () => 'jane', frame: () => window.__fr, iframe: () => ({ contentWindow: { postMessage: (m, o) => window.__res.push(m) } }) };
"""
with sync_playwright() as p:
    b, ctx, page = browser(p, data={'shop_stock': STOCK})
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(base + 'index.html'); page.wait_for_timeout(2500)
    page.evaluate("window.__SBS_RPC = { shop_set: a => { (window.__setlog = window.__setlog || []).push(a); return null; } }")
    page.evaluate(HOST)
    page.evaluate("window.__shop.paint()"); page.wait_for_timeout(600)
    page.click('.sc-shopbtn'); page.wait_for_timeout(800)
    n = page.locator('.shop468 .s4-row').count(); ok(n == 11, f'11 articles de Rokka ({n})')
    ok('Le Cuir' in page.inner_text('.shop468 .s4-id h1'), 'titre = nom de la boutique')
    ok(page.locator('.shop468 .s4-crest img').count() == 1, 'portrait du marchand')
    ok(page.locator('.shop468 .s4-row .s4-pic:not(.s4-ph)').count() == 11, 'icones des 11 articles')
    ok(page.locator('.shop468 .s4-row.out').count() == 1, 'un article epuise grise (peau)')
    ok('Épuisé' in page.inner_text('.shop468 .s4-row.out'), 'Epuise affiche')
    ok(page.locator('.shop468 [data-act="qty"]').count() == 0, 'joueur : aucun champ MJ')
    ok('1 200 PO' in page.inner_text('.shop468 [data-row="cuirasse-breastplate"]').replace('\u202f', ' ').replace('\xa0', ' '), 'prix surcharge (stock) affiche')
    page.screenshot(path=out + '/pj-1430.png')
    page.click('[data-row="cuirasse-breastplate"] .s4-item'); page.wait_for_timeout(200)
    ok('Cuirasse' in page.inner_text('.s4-detail h2'), 'clic ligne : fiche a droite')
    # recherche et rarete
    page.fill('[data-act="q"]', 'bouclier'); page.wait_for_timeout(200)
    ok(page.locator('.shop468 .s4-row').count() == 1, 'recherche filtre')
    page.fill('[data-act="q"]', ''); page.wait_for_timeout(200)
    page.select_option('[data-act="rk"]', 'legendary'); page.wait_for_timeout(200)
    ok('Aucun objet' in page.inner_text('.s4-list'), 'filtre rarete vide -> message')
    page.select_option('[data-act="rk"]', ''); page.wait_for_timeout(200)
    # achat
    page.click('[data-row="bouclier-shield"] .s4-item'); page.click('.s4-detail [data-act="buy"]'); page.wait_for_timeout(200)
    ok('Confirmer' in page.inner_text('.sc-shc'), 'confirmation affichee')
    # prix change pendant la confirmation
    page.evaluate("window.__SBS.emit({eventType:'UPDATE', new:{vendor:'%s', item:'bouclier-shield', qty:2, price:99, cur:'gp'}})" % V); page.wait_for_timeout(200)
    ok('prix a changé' in page.inner_text('.sc-shc') and '99 PO' in page.inner_text('.sc-shc'), 'prix change pendant la confirmation : redemande avec le nouveau prix')
    page.click('.sc-shc [data-act="ok"]'); page.wait_for_timeout(200)
    r = page.evaluate('window.__res'); ok(len(r) == 1 and r[0]['lpShop']['price'] == 99 and r[0]['lpShop']['cur'] == 'gp' and r[0]['lpShop']['item'] == 'bouclier-shield' and r[0]['lpShop']['who'] == 'jane' and r[0]['lpShop']['op'] == 'buy', 'message lpShop complet')
    ok(page.locator('.s4-detail [data-act="buy"]').is_disabled(), 'achat bloque pendant le traitement')
    page.evaluate("window.postMessage({lpShopRes:{ok:false,msg:'Fonds insuffisants'}}, location.origin)"); page.wait_for_timeout(300)
    ok(page.locator('.s4-detail [data-act="buy"]').is_enabled(), 'achat reactive apres la reponse')
    page.evaluate("window.postMessage({lpShopRes:{broke:true}}, location.origin)"); page.wait_for_timeout(300)
    ok('broke' in page.inner_text('.sc-shc'), 'cas fauche')
    page.click('.sc-shc [data-act="nok"]')
    # temps reel : rupture
    page.evaluate("window.__SBS.emit({eventType:'UPDATE', new:{vendor:'%s', item:'bouclier-shield', qty:0, price:99, cur:'gp'}})" % V); page.wait_for_timeout(200)
    ok(page.locator('[data-row="bouclier-shield"].out').count() == 1 and page.locator('.s4-detail [data-act="buy"]').is_disabled(), 'temps reel : rupture grise la ligne et bloque l achat')
    page.evaluate("window.__SBS.emit({eventType:'UPDATE', new:{vendor:'Autre, Ailleurs', item:'bouclier-shield', qty:9, price:1, cur:'gp'}})"); page.wait_for_timeout(100)
    ok(page.locator('[data-row="bouclier-shield"].out').count() == 1, 'evenement d un autre marchand ignore')
    # MJ
    page.click('.s4-detail ~ * , [data-act="x"]') if False else None
    page.evaluate("window.__gm = true; window.__shop.paint()"); page.wait_for_timeout(500)
    ok(page.locator('.shop468 [data-act="qty"]').count() == 11 and page.locator('.shop468 [data-act="buy"]').count() == 0, 'MJ : champs sur chaque ligne, pas d achat')
    ok(page.locator('.shop468 [data-act="x"]').count() == 1 and page.locator('.shop468 [data-remove]').count() == 0, 'pas de bouton retirer')
    page.screenshot(path=out + '/mj-1430.png')
    q = page.locator('[data-row="cuirasse-breastplate"] [data-act="qty"]')
    q.click(); page.keyboard.press('Control+A'); page.keyboard.type('7a8')
    ok(q.input_value() == '78', 'saisie : chiffres seulement')
    ok(page.evaluate('(window.__setlog||[]).length') == 0, 'aucune ecriture pendant la frappe')
    ok('Cuirasse' in page.inner_text('.s4-detail h2'), 'focus champ : ligne selectionnee')
    page.keyboard.press('Tab'); page.wait_for_timeout(300)
    s = page.evaluate('window.__setlog'); ok(len(s) == 1 and s[0]['p_qty'] == 78 and s[0]['p_item'] == 'cuirasse-breastplate' and s[0]['p_vendor'] == 'Rokka, Azuren Kai' and s[0]['p_price'] is None, f'shop_set qty : {s}')
    ok('78 en stock' in page.inner_text('.s4-detail'), 'fiche mise a jour tout de suite')
    # vide = pas zero
    q.click(); page.keyboard.press('Control+A'); page.keyboard.press('Backspace'); page.keyboard.press('Tab'); page.wait_for_timeout(300)
    ok(q.input_value() == '78' and page.evaluate('window.__setlog.length') == 1, 'champ vide : valeur restauree, rien envoye')
    # un evenement temps reel ne remplace pas une saisie en cours
    q.click(); page.keyboard.press('Control+A'); page.keyboard.type('12')
    page.evaluate("window.__SBS.emit({eventType:'UPDATE', new:{vendor:'%s', item:'cuirasse-breastplate', qty:50, price:1200, cur:'gp'}})" % V); page.wait_for_timeout(200)
    ok(q.input_value() == '12', 'saisie en cours non ecrasee par le temps reel')
    ok(page.evaluate("document.activeElement.dataset.act") == 'qty', 'focus conserve')
    page.keyboard.press('Tab'); page.wait_for_timeout(200)
    # prix + devise
    pr = page.locator('[data-row="cuirasse-breastplate"] [data-act="price"]'); pr.click(); page.keyboard.press('Control+A'); page.keyboard.type('1500'); page.keyboard.press('Tab'); page.wait_for_timeout(300)
    s = page.evaluate('window.__setlog[window.__setlog.length-1]'); ok(s['p_price'] == 1500 and s['p_cur'] == 'gp' and s['p_qty'] is None, f'shop_set prix : {s}')
    page.select_option('[data-row="cuirasse-breastplate"] [data-act="cur"]', 'ist'); page.wait_for_timeout(300)
    s = page.evaluate('window.__setlog[window.__setlog.length-1]'); ok(s['p_cur'] == 'ist' and s['p_price'] == 1500, f'shop_set devise : {s}')
    # echec : restauration
    page.evaluate("window.__sbx.rpc = () => Promise.resolve({data:null,error:{message:'refuse'}})")
    q.click(); page.keyboard.press('Control+A'); page.keyboard.type('3'); page.keyboard.press('Tab'); page.wait_for_timeout(500)
    ok(any('Échec' in m for m in page.evaluate('window.__log')), 'echec annonce')
    # reouverture
    page.click('[data-act="x"]'); page.wait_for_timeout(200)
    ok(page.locator('.shop468').is_hidden(), 'fermeture')
    page.click('.sc-shopbtn'); page.wait_for_timeout(500)
    ok(page.locator('.shop468 .s4-row').count() == 11, 'reouverture')
    # scene non affichee (changement de fenetre) : la croix doit quand meme fermer
    page.evaluate("window.__fr0 = window.__shopHost.frame; window.__shopHost.frame = () => null")
    page.evaluate("document.querySelector('.shop468 [data-act=x]').click()"); page.wait_for_timeout(200)
    ok(page.locator('.shop468').is_hidden(), 'croix : ferme meme sans scene affichee')
    page.evaluate("window.__shopHost.frame = window.__fr0"); page.evaluate("window.__shop.paint()"); page.click('.sc-shopbtn'); page.wait_for_timeout(300)
    ok(page.locator('.shop468').is_visible(), 'reouverture apres retour de la scene')
    ok(not errs, f'aucune erreur JS {errs}')
    # responsive
    page.evaluate("window.__gm = false; window.__shop.paint()"); page.wait_for_timeout(300)
    for w, h in [(1280, 720), (1024, 768), (820, 1180), (390, 844), (320, 680)]:
        page.set_viewport_size({'width': w, 'height': h}); page.evaluate("window.__fr.style.left='10px';window.__fr.style.top='130px';window.__fr.style.width=(innerWidth-20)+'px'")
        page.evaluate("(document.querySelector('.shop468:not([hidden]) [data-act=x]')||{click(){}}).click()")
        page.evaluate("window.__shop.paint(); document.querySelector('.sc-shopbtn').click()"); page.wait_for_timeout(500)
        bx = page.evaluate("(()=>{const r=document.querySelector('.shop468').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom,innerWidth,innerHeight]})()")
        ok(bx[0] >= -1 and bx[2] <= bx[4] + 1 and bx[3] <= bx[5] + 1, f'{w}x{h} : fenetre dans l ecran {bx}')
        ov = page.evaluate("(()=>{const s=document.querySelector('.shop468 .s4-stage');return s.scrollWidth-s.clientWidth})()"); ok(ov <= 1, f'{w}x{h} : pas de debordement horizontal')
        page.screenshot(path=out + f'/pj-{w}.png')
        if w <= 820 and False: pass
        if w == 390:
            ok(page.locator('.shop468 .s4-detail').is_hidden(), '390 : liste seule au depart')
            page.click('[data-row="ecaille-scale-mail"] .s4-item'); page.wait_for_timeout(300)
            ok(page.locator('.shop468 .s4-detail').is_visible() and page.locator('.shop468 .s4-rail').is_hidden(), '390 : fiche plein ecran apres le clic')
            page.screenshot(path=out + '/pj-390-fiche.png')
            page.click('[data-act="back"]'); page.wait_for_timeout(200)
            ok(page.locator('.shop468 .s4-rail').is_visible(), '390 : retour a la liste')
    page.evaluate("window.__gm = true; window.__shop.paint()"); page.wait_for_timeout(400)
    for w, h in [(390, 844), (900, 800)]:
        page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(300); page.screenshot(path=out + f'/mj-{w}.png')
        ov = page.evaluate("(()=>{const e=[...document.querySelectorAll('.shop468 .s4-edit')][0];const r=e.getBoundingClientRect();return r.right<=innerWidth})()"); ok(ov, f'MJ {w} : champs dans l ecran')
    b.close()
print('\nECHECS :', fails or 'aucun'); sys.exit(1 if fails else 0)
