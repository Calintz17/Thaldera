"""Regenere data/shop-icons.json (ids des objets ayant une icone de boutique) depuis img/items/shop/*.webp.
Usage : python3 tools/build_shop_icons.py   (puis commit). Verifie aussi que chaque fichier correspond a un objet de la bibliotheque."""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ids = sorted(f[:-5] for f in os.listdir(os.path.join(ROOT, 'img/items/shop')) if f.endswith('.webp'))
lib = {i['id'] for i in json.load(open(os.path.join(ROOT, 'data/items-library.json'), encoding='utf-8'))['items']}
orph = [i for i in ids if i not in lib]
if orph: print('ATTENTION, icones sans objet dans la bibliotheque :', orph)
json.dump(ids, open(os.path.join(ROOT, 'data/shop-icons.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(ids), 'icones,', len(lib), 'objets,', len(lib) - len(set(ids) & lib), 'sans icone')
