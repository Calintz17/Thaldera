#!/usr/bin/env python3
"""Audit croise Liveplay : sorts, fiches, armes, inventaires, objets et dependances.
Verifie data/liveplay.json (fiches) contre data/items-library.json et data/item-tags.json.
Usage: python3 tools/audit_liveplay.py [--verbose]   (code de sortie 1 s'il reste des anomalies)
"""
import json, re, sys, unicodedata
from pathlib import Path
D = Path(__file__).resolve().parent.parent / 'data'
lp = json.loads((D / 'liveplay.json').read_text(encoding='utf-8'))
lib = json.loads((D / 'items-library.json').read_text(encoding='utf-8'))['items']
tags = json.loads((D / 'item-tags.json').read_text(encoding='utf-8'))['tags']
norm = lambda s: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', str(s).lower()).encode('ascii', 'ignore').decode()).strip()
known = {}
for x in lib:
    for k in [x['n'], x['id']] + list(x.get('alias') or []): known[norm(k)] = x
err, warn = [], []
def E(m): err.append(m)
def W(m): warn.append(m)
# bibliotheque
ids = [x['id'] for x in lib]
if len(ids) != len(set(ids)): E('bibliotheque: ids en double')
for x in lib:
    for t in x.get('tags', []):
        if t not in tags: E(f"bibliotheque {x['id']}: tag inconnu {t}")
    for v in x.get('vendors', []) or []:
        if not v.get('n') or 'prix' not in v: E(f"bibliotheque {x['id']}: vendeur incomplet {v}")
    if x.get('img') and not (D.parent / x['img']).exists(): E(f"bibliotheque {x['id']}: image absente {x['img']}")
for c in lp['chars']:
    cid = c['id']; spells = {}; names = {}
    for s in c['spells']:
        k = (norm(s['n']), s['lv'])
        if k in spells: E(f"{cid}: sort en double {s['n']} niv {s['lv']}")
        spells[k] = s
        if s.get('en'): spells.setdefault((norm(s['en']), s['lv']), s)
    byname = {norm(s['n']): s for s in c['spells']}
    byname.update({norm(s['en']): s for s in c['spells'] if s.get('en')})
    inv = {}
    for part in ('items', 'gear', 'weapons'):
        for x in c[part]:
            inv[norm(x['n'])] = (part, x)
            if norm(x['n']) not in known and part != 'weapons': W(f"{cid}.{part}: absent de la bibliotheque: {x['n']}")
            if part == 'weapons' and norm(x['n']) not in known: W(f"{cid}.weapons: absente de la bibliotheque: {x['n']}")
            for t in x.get('tags', []):
                if t not in tags: E(f"{cid}.{part} {x['n']}: tag inconnu {t}")
            if x.get('img') and not (D.parent / x['img']).exists(): E(f"{cid}.{part} {x['n']}: image absente {x['img']}")
    for p in ('portrait', 'chibi'):
        if c.get(p) and not (D.parent / c[p]).exists(): E(f"{cid}: {p} absent {c[p]}")
    # references par nom
    def need(label, name):
        if norm(name) not in inv: E(f"{cid}.{label}: objet inconnu dans l'inventaire: {name}")
    for n in c.get('eqDefault', []): need('eqDefault', n)
    for n in c.get('attDefault', []): need('attDefault', n)
    for key in ('base', 'add', 'bloody', 'form'):
        for row in (c.get('acfx') or {}).get(key, []): need('acfx.' + key, row[0])
    for row in (c.get('spd') or {}).get('add', []): need('spd.add', row[0])
    for n in (c.get('eqbon') or {}): need('eqbon', n)
    # ressources
    rid = {r['id'] for r in c['resources']}
    for r in c['resources']:
        if r.get('src') and norm(r['src']) not in inv and norm(r['src']) not in byname: W(f"{cid}.resources {r['id']}: src inconnue {r['src']}")
    for f in c['feats']:
        for r in ([f['res']] if isinstance(f.get('res'), str) else (f.get('res') or [])):
            if r not in rid: E(f"{cid}.feats {f['n']}: ressource inconnue {r}")
    for s in c['spells']:
        for r in ([s['res']] if isinstance(s.get('res'), str) else (s.get('res') or [])) + ([s['cost']['res']] if s.get('cost') else []):
            if r not in rid: E(f"{cid}.spells {s['n']}: ressource inconnue {r}")
        if s.get('src') and norm(s['src']) not in inv and norm(s['src']) not in {norm(f['n']) for f in c['feats']}: W(f"{cid}.spells {s['n']}: source inconnue {s['src']}")
    # listes de sorts
    cantrips = 0
    for l in c['lists']:
        seen = set()
        for n, lv in l['items']:
            if (norm(n), lv) in seen: E(f"{cid}.lists {l['id']}: doublon {n}")
            seen.add((norm(n), lv))
            s = spells.get((norm(n), lv))
            if not s:
                other = byname.get(norm(n))
                E(f"{cid}.lists {l['id']}: sort {n} niv {lv} absent des sorts" + (f" (present niv {other['lv']})" if other else ''))
        if l.get('cant') is not None:
            nc = len([1 for n, lv in l['items'] if lv == 0])
            if nc < l['cant']: W(f"{cid}.lists {l['id']}: {nc} cantrips listes pour cant={l['cant']}")
    # emplacements
    for k in c.get('slots', {}):
        if not (1 <= int(k) <= 9): E(f"{cid}: emplacement niveau {k}")
# armurerie (assets/liveplay.js) : surcharges et images
js = (D.parent / 'assets' / 'liveplay.js').read_text(encoding='utf-8')
allinv = {norm(x['n']) for c in lp['chars'] for p in ('items', 'gear', 'weapons') for x in c[p]} | set(known)
m = re.search(r'const ARMORY_OVERRIDES = \{(.*?)\};', js, re.S)
for k in re.findall(r'"([^"]+)"\s*:', m.group(1)):
    if norm(k) not in allinv: E(f"ARMORY_OVERRIDES: objet inconnu {k}")
m = re.search(r'const ARMORY_IMAGES = new Set\(\[(.*?)\]\)', js, re.S)
for slug in re.findall(r'"([^"]+)"', m.group(1)):
    if not (D.parent / 'img' / 'items' / (slug + '.webp')).exists(): E(f"ARMORY_IMAGES: image absente img/items/{slug}.webp")
used = set(re.findall(r'"([^"]+)"', m.group(1)))
for f in (D.parent / 'img' / 'items').glob('*.webp'):
    if f.stem not in used: W(f"img/items/{f.name}: non reference par ARMORY_IMAGES")
print(f"{len(lp['chars'])} fiches, {len(lib)} objets en bibliotheque")
for m in err: print('ERREUR', m)
hors = [m for m in warn if 'bibliotheque:' in m and 'absent' in m]
for m in warn:
    if m not in hors or '--verbose' in sys.argv: print('A VERIFIER', m)
print(len(hors), "objets de fiche hors catalogue (butin, quetes : normal, liste avec --verbose)")
print(len(err), 'erreurs,', len(warn) - len(hors), 'a verifier')
sys.exit(1 if err else 0)
