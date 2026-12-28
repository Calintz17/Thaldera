#!/usr/bin/env python3 -I
"""Fabrique les visuels de presentation (paysage + PNJ + bandeau blanc + titre).

Depuis la racine du depot :
  python3 -I tools/build_presentation.py            -> tous les PNJ avec image et paysage
  python3 -I tools/build_presentation.py id1 id2    -> seulement ces PNJ
  python3 -I tools/build_presentation.py --wire     -> ecrit le champ "pres" dans les donnees

Sortie : img/presentations/<id>.webp (1600 x 1200).
Le paysage suit la regle du Codex : galerie du PNJ, sinon celle de son lieu, sinon la plus proche.
Le sous-titre vient du titre du PNJ (tools/presentation/sous-titres.json pour les titres trop longs),
complete par le lieu quand le titre est court. Surcharges par id : tools/presentation/overrides.json.
"tailleAsset": "mini" (petit), "groupe" (asset multiple, quasi pleine page) ou "grand" (hauteur pleine, rogne sur le contenu) dans la fiche.
Polices : tools/presentation/fonts (fichiers locaux non publies, repli sur des polices libres).
"""
import asyncio, colorsys, glob, json, os, re, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'img/presentations'
OVL = OUT / 'ovl'
SCALE = 1600 / 1125
FILES = ['data/thaldera.json', 'data/keras-tauroc.json', 'data/roshen-buru.json', 'data/monde.json']
PH = 'placeholder'

def load():
    by, where, raw = {}, {}, {}
    for f in FILES:
        txt = (ROOT / f).read_text(encoding='utf-8')
        raw[f] = txt
        for e in json.loads(txt):
            if isinstance(e, dict) and 'id' in e:
                by[e['id']] = e; where[e['id']] = f
    return by, where, raw

def chain_up(by, e):
    out, seen = [], set()
    while e and e['id'] not in seen:
        out.append(e); seen.add(e['id']); e = by.get(e.get('parent'))
    return out

def landscape(by, e):
    if e.get('galerie'):
        return e['galerie'][0]['img']
    lieu = by.get(e.get('lieu'))
    if lieu and lieu.get('galerie'):
        return lieu['galerie'][0]['img']
    up = []
    if lieu: up += chain_up(by, lieu)
    up += chain_up(by, e)[1:]
    for x in up:
        if x['type'] == 'lieu' and x.get('galerie'):
            return x['galerie'][0]['img']
    for x in up:
        if x.get('galerie') and (x['type'] != 'ville' or x['id'] == (e.get('lieu') or e.get('parent'))):
            return x['galerie'][0]['img']
    return None

def hash_side(i):
    h = 0
    for ch in i:
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return h % 2

def clean(s):
    return re.sub(r'\s*\([^)]*\)\s*$', '', s).strip()

def subtitle(by, e, short):
    nom = clean(e['nom'])
    if nom in short:
        return short[nom]
    t = (e.get('titre') or '').strip()
    lieu = by.get(e.get('lieu'))
    ln = clean(lieu['nom']) if lieu else ''
    if t and len(t) <= 20 and ln:
        m = re.match(r"^(Les|Le|La|L')\s*(.+)$", ln)
        words = [w for w in re.findall(r"\w+", t.lower()) if len(w) > 3]
        if m and not any(w in ln.lower() for w in words) and ln.lower() not in nom.lower():
            art, rest = m.groups()
            lieu_txt = {'Le': 'au ', 'La': 'à la ', 'Les': 'aux ', "L'": "à l'"}[art] + rest
            if len(t) + 1 + len(lieu_txt) <= 40:
                return f'{t} {lieu_txt}'
    return t or ln

def dominant(path):
    im = Image.open(path).convert('RGBA'); im.thumbnail((120, 120))
    bins = {}
    for r, g, b, a in im.getdata():
        if a < 200: continue
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if s < .22 or v < .18 or v > .92: continue
        bins.setdefault((int(h * 24), int(s * 3)), []).append((h, s, v))
    if not bins: return '#3B3B3B'
    pts = max(bins.values(), key=len)
    h = sum(p[0] for p in pts) / len(pts); s = min(.55, sum(p[1] for p in pts) / len(pts))
    r, g, b = colorsys.hsv_to_rgb(h, s, .32)
    return '#%02X%02X%02X' % (round(r * 255), round(g * 255), round(b * 255))

def jobs(by, only):
    ov = json.load(open(ROOT / 'tools/presentation/overrides.json', encoding='utf-8'))
    short = json.load(open(ROOT / 'tools/presentation/sous-titres.json', encoding='utf-8'))
    out, skipped = [], []
    for i, e in by.items():
        if e.get('type') != 'pnj' or not e.get('img') or e.get('formes') or e.get('etapes'):
            continue
        if only and i not in only: continue
        o = ov.get(i, {})
        land = o.get('paysage') or landscape(by, e)
        if not land or PH in land or not (ROOT / land).exists() or not (ROOT / e['img'].split('?')[0]).exists():
            skipped.append(i); continue
        out.append(dict(id=i, paysage=land, pnj=e['img'].split('?')[0], titre='' if o.get('notexte') else (o.get('titre') or clean(e['nom'])), sous='' if o.get('notexte') else (o.get('sous') or subtitle(by, e, short)),
                        couleur=o.get('couleur'), cote=o.get('cote') or ('gauche' if hash_side(i) else 'droite'), mini=e.get('tailleAsset') == 'mini', groupe=e.get('tailleAsset') == 'groupe', grand=e.get('tailleAsset') == 'grand'))
    return out, skipped

def ovl_jobs(by, only):
    """Calques transparents (bandeau + PNJ + texte) : un par PNJ, un par forme ou etape."""
    ov = json.load(open(ROOT / 'tools/presentation/overrides.json', encoding='utf-8'))
    short = json.load(open(ROOT / 'tools/presentation/sous-titres.json', encoding='utf-8'))
    out = []
    for i, e in by.items():
        if e.get('type') != 'pnj' or (only and i not in only): continue
        o = ov.get(i, {})
        base = dict(titre='' if o.get('notexte') else (o.get('titre') or clean(e['nom'])), couleur=o.get('couleur'),
                    cote=o.get('cote') or ('gauche' if hash_side(i) else 'droite'), mini=e.get('tailleAsset') == 'mini', groupe=e.get('tailleAsset') == 'groupe', grand=e.get('tailleAsset') == 'grand')
        steps = e.get('etapes') or (e.get('formes') if e.get('formes') and len(e['formes']) > 1 else None)
        if steps:
            for k, f in enumerate(steps):
                if f.get('img') and (ROOT / f['img']).exists():
                    out.append(dict(base, id=f'{i}__{k}', pnj=f['img'], sous=f.get('label') or ''))
        elif e.get('img') and (ROOT / e['img'].split('?')[0]).exists():
            out.append(dict(base, id=i, pnj=e['img'].split('?')[0], sous='' if o.get('notexte') else (o.get('sous') or subtitle(by, e, short))))
        # scenesMJ : poses supplementaires, reservees au mode MJ (paquet PNJ de la scene), absentes de la fiche Codex
        for k, m in enumerate(e.get('scenesMJ') or []):
            if m.get('img') and (ROOT / m['img']).exists():
                out.append(dict(base, id=f'{i}__mj{k}', pnj=m['img'], sous=m.get('label') or ''))
    return out

async def render(items, overlay=False):
    from playwright.async_api import async_playwright
    tpl = (ROOT / 'tools/presentation/template.html').resolve().as_uri()
    (OVL if overlay else OUT).mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(4)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
        async def one(it):
            async with sem:
                pg = await b.new_page(viewport={'width': 1125, 'height': 843}, device_scale_factor=SCALE)
                pnj = ROOT / it['pnj']
                col = it.get('couleur') or dominant(pnj)
                side = 'd' if it['cote'] == 'droite' else 'g'
                await pg.goto(tpl)
                await pg.evaluate("""([bg,pnj,t,s,c,side,pw,ovl])=>new Promise(res=>{
                  document.body.className=side+(ovl?' o':'')+(pw==='grand'?' big':'');
                  const root=document.getElementById('c'); root.style.setProperty('--c',c); if(pw&&pw!=='grand') root.style.setProperty('--pw',pw);
                  const T=document.getElementById('t'),S=document.getElementById('s'); T.textContent=t; S.textContent=s; if(!t&&!s){document.getElementById('band').remove();document.getElementById('txt').remove();}
                  let n=ovl?1:2; const ok=()=>{if(--n===0)document.fonts.ready.then(()=>{
                    const w=T.scrollWidth; if(w>560) T.style.fontSize=(93.5*560/w)+'px'; let fs=62; while(S.offsetHeight>130&&fs>38){fs-=2;S.style.fontSize=fs+'px';S.style.lineHeight=fs+'px';} res();})};
                  const a=document.getElementById('bg'),b=document.getElementById('pnj');
                  b.onload=ok;b.onerror=ok;b.src=pnj;
                  if(!ovl){a.onload=ok;a.onerror=ok;a.src=bg;}})""",
                    [(ROOT / it['paysage']).resolve().as_uri() if not overlay else '', pnj.resolve().as_uri(), it['titre'], it['sous'], col, side, '281px' if it['mini'] else '1100px' if it.get('groupe') else 'grand' if it.get('grand') else None, overlay])
                await pg.wait_for_timeout(150)
                d = OVL if overlay else OUT
                png = d / (it['id'] + '.png')
                await pg.locator('#c').screenshot(path=str(png), omit_background=overlay)
                im = Image.open(png).convert('RGBA' if overlay else 'RGB').resize((1600, 1200), Image.LANCZOS)
                im.save(d / (it['id'] + '.webp'), 'WEBP', quality=86 if overlay else 84, method=4)
                png.unlink(); await pg.close()
                print(it['id'], col, it['sous'], flush=True)
        await asyncio.gather(*(one(i) for i in items))
        await b.close()

def wire(by, where, raw, ids):
    touched = {}
    for i in ids:
        by[i]['pres'] = f'img/presentations/{i}.webp'
        touched[where[i]] = True
    for f in touched:
        txt = raw[f]
        d = json.loads(txt)
        for e in d:
            if isinstance(e, dict) and e.get('id') in ids:
                e['pres'] = f"img/presentations/{e['id']}.webp"
        out = json.dumps(d, ensure_ascii=False, indent=2) + ('\n' if txt.endswith('\n') else '')
        (ROOT / f).write_text(out, encoding='utf-8')

def wire_ovl(by, where, raw):
    touched = {}
    def path(i): return f'img/presentations/ovl/{i}.webp'
    for i, e in by.items():
        if e.get('type') != 'pnj': continue
        steps = e.get('etapes') or (e.get('formes') if e.get('formes') and len(e['formes']) > 1 else None)
        if steps:
            for k, f in enumerate(steps):
                if (OVL / f'{i}__{k}.webp').exists(): f['ovl'] = path(f'{i}__{k}'); touched[where[i]] = True
        elif (OVL / f'{i}.webp').exists():
            e['ovl'] = path(i); touched[where[i]] = True
    for f in touched:
        txt = raw[f]; d = [e for e in by.values() if where[e['id']] == f]
        # reecrire dans l'ordre d'origine du fichier
        orig = json.loads(txt)
        out = [by[e['id']] if isinstance(e, dict) and e.get('id') in by else e for e in orig]
        (ROOT / f).write_text(json.dumps(out, ensure_ascii=False, indent=2) + ('\n' if txt.endswith('\n') else ''), encoding='utf-8')
    return len(touched)

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    by, where, raw = load()
    if '--ovl' in sys.argv:
        oi = ovl_jobs(by, set(args)); print(len(oi), 'calques')
        asyncio.run(render(oi, overlay=True)); sys.exit()
    if '--wire-ovl' in sys.argv:
        print(wire_ovl(by, where, raw), 'fichiers'); sys.exit()
    items, skipped = jobs(by, set(args))
    if '--wire' in sys.argv:
        done = [i['id'] for i in items if (OUT / (i['id'] + '.webp')).exists()]
        wire(by, where, raw, set(done)); print(len(done), 'fiches reliees'); sys.exit()
    print(len(items), 'visuels,', len(skipped), 'sans paysage ou image')
    asyncio.run(render(items))
