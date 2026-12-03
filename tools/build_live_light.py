#!/usr/bin/env python3
"""Genere data/live-light.json (config Supabase + champs legers des personnages)
a partir de data/liveplay.json. Charge sur toutes les pages par scene.js et vtt.js,
alors que liveplay.json (400 Ko) n'est charge que par les fiches Liveplay.
Usage : python3 tools/build_live_light.py [--check]"""
import json, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = ['id', 'nom', 'court', 'classe', 'portrait', 'chibi', 'tok', 'hp']
src = json.load(open(os.path.join(ROOT, 'data/liveplay.json'), encoding='utf-8'))
out = {'supabase': src['supabase'], 'chars': [{k: c[k] for k in KEEP if k in c} for c in src['chars']]}
txt = json.dumps(out, ensure_ascii=False, indent=1) + '\n'
dst = os.path.join(ROOT, 'data/live-light.json')
if '--check' in sys.argv:
    cur = open(dst, encoding='utf-8').read() if os.path.exists(dst) else ''
    if cur != txt:
        print('data/live-light.json est obsolete : lancer python3 tools/build_live_light.py'); sys.exit(1)
    print('live-light.json a jour'); sys.exit(0)
open(dst, 'w', encoding='utf-8').write(txt); print('ecrit', dst, len(txt), 'octets')
