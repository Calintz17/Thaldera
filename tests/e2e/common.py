"""Utilitaires communs du banc d'essai navigateur (Playwright + Chrome, Supabase simule).
Prerequis : pip install playwright pillow ; un Chrome installe (variable CHROME, defaut /usr/bin/google-chrome)."""
import os, re, json, threading, gzip, mimetypes, http.server, socketserver
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
STUB = open(os.path.join(HERE, 'sbstub.js'), encoding='utf-8').read()
GMH = re.search(r"GMH = '([0-9a-f]+)'", open(os.path.join(ROOT, 'assets/scene.js'), encoding='utf-8').read()).group(1)
FREEZE = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}"
SEED = "Math.random=(()=>{let s=7;return()=>{s=(s*16807)%2147483647;return(s-1)/2147483646}})();"

def serve(root=ROOT, port=8801):
    """Serveur statique gzip, cache 600 s (comme GitHub Pages). Renvoie l'URL de base."""
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(s, *a, **k): super().__init__(*a, directory=root, **k)
        def log_message(s, *a): pass
        def end_headers(s): s.send_header('Cache-Control', 'public, max-age=600'); super().end_headers()
        def do_GET(s):
            p = s.translate_path(s.path.split('?')[0])
            if os.path.isdir(p): p = os.path.join(p, 'index.html')
            if not os.path.exists(p): return super().do_GET()
            data = open(p, 'rb').read(); enc = False
            if os.path.splitext(p)[1].lower() in ('.js', '.css', '.json', '.html', '.svg', '.txt') and 'gzip' in s.headers.get('Accept-Encoding', ''):
                data = gzip.compress(data, 6); enc = True
            s.send_response(200); s.send_header('Content-Type', mimetypes.guess_type(p)[0] or 'application/octet-stream'); s.send_header('Content-Length', str(len(data)))
            if enc: s.send_header('Content-Encoding', 'gzip')
            s.end_headers(); s.wfile.write(data)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', port), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{port}/'

def route(r):
    u = r.request.url
    if 'cdn.jsdelivr.net' in u and 'supabase' in u: return r.fulfill(status=200, content_type='application/javascript', body=STUB)
    if 'fonts.g' in u: return r.fulfill(status=200, content_type='text/css', body='')
    if 'supabase.co' in u: return r.fulfill(status=200, content_type='application/json', body='[]')
    r.continue_()

def browser(p, mobile=False, gm=False, theme='dark', data=None, seed=False, freeze=False, size=(390, 844), dsf=2):
    b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--enable-precise-memory-info'])
    kw = dict(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=dsf, is_mobile=True, has_touch=True) if mobile else dict(viewport={'width': 1440, 'height': 900})
    ctx = b.new_context(**kw); ctx.route('**/*', route)
    init = f"localStorage.setItem('td-theme','{theme}');"
    if gm: init += f"localStorage.setItem('thal-gmk','{GMH}');"
    if data: init += f"window.__SBS_DATA={json.dumps(data)};"
    if seed: init += SEED
    ctx.add_init_script(init)
    page = ctx.new_page()
    if freeze: page.add_init_script("document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=`%s`;document.head.appendChild(s)})" % FREEZE)
    return b, ctx, page

def enter_mj(page):
    """Active le mode MJ depuis les reglages puis ouvre le poste Scene."""
    page.evaluate("document.querySelectorAll('.sc-ov').forEach(e=>e.remove())")
    page.click('#settingsbtn'); page.click('#gmsw'); page.keyboard.press('Escape'); page.wait_for_timeout(400)
    page.click('#mjbtn'); page.wait_for_timeout(2500)
