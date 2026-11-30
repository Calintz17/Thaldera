#!/usr/bin/env python3
"""Genere data/wildshape.json : catalogue des formes de Forme sauvage de Harfang.

Chiffres (CA, PV, vitesses, caracteristiques, competences, sens) lus dans le SRD 5.1
(5e-bits/5e-database, src/2014/en/5e-SRD-Monsters.json, licence CC BY 4.0).
Textes en francais : ecrits ici.

Usage (depuis la racine du depot) : python3 tools/build_wildshape.py <chemin 5e-SRD-Monsters.json> [sortie]
"""
import json, os, re, sys

SRC = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else 'data/wildshape.json'
M = {m['index']: m for m in json.load(open(SRC, encoding='utf-8'))}

SIZE = {'Tiny': 'Minuscule', 'Small': 'Petite', 'Medium': 'Moyenne', 'Large': 'Grande', 'Huge': 'Très grande'}
SKILL = {'Skill: Perception': 'Perception', 'Skill: Stealth': 'Discrétion', 'Skill: Athletics': 'Athlétisme'}
CRT = {0: '0', 0.125: '1/8', 0.25: '1/4', 0.5: '1/2'}

# ---------------------------------------------------------------- textes FR
T_ODORAT = ('Odorat aiguisé', 'Keen Smell', "Avantage aux tests de Sagesse (Perception) qui reposent sur l'odorat.")
T_OUIE_ODORAT = ('Ouïe et odorat aiguisés', 'Keen Hearing and Smell', "Avantage aux tests de Sagesse (Perception) qui reposent sur l'ouïe ou l'odorat.")
T_OUIE_VUE = ('Ouïe et vue aiguisées', 'Keen Hearing and Sight', "Avantage aux tests de Sagesse (Perception) qui reposent sur l'ouïe ou la vue.")
T_MEUTE = ('Tactique de meute', 'Pack Tactics', "Avantage au jet d'attaque contre une créature si au moins un allié de la bête se trouve à 5 ft de cette créature et n'est pas neutralisé.")
T_BOND = ('Bond', 'Pounce', "Si la bête se déplace d'au moins 20 ft en ligne droite vers une créature puis la touche d'une griffe pendant le même tour, la cible doit réussir un jet de sauvegarde de FOR (DD {dc}) ou tomber à terre. Si la cible est à terre, la bête peut porter une attaque de morsure contre elle en action bonus.")
T_SOUFFLE = ('Respiration aquatique', 'Water Breathing', "Respire uniquement sous l'eau.")
T_VOLRASANT = ('Vol rasant', 'Flyby', "Ne provoque pas d'attaque d'opportunité quand elle quitte en volant la portée d'un ennemi.")

# Chaque entree : id SRD -> surcharges FR
B = [
 dict(id='scorpion', srd='scorpion', n='Scorpion', en='Scorpion', file='scorpion', tags=['desert', 'montagne'],
      traits=[],
      actions=[dict(n='Dard', en='Sting', t='Action', type='melee', ab='DEX', reach='5 ft', fixed=1, dtype='perforants', dcab='CON',
                    extra="La cible doit réussir un jet de sauvegarde de CON (DD {dc}) ou subir 1d8 dégâts de poison (moitié si réussi).")]),
 dict(id='rat', srd='rat', n='Rat', en='Rat', file='rat', tags=['marais', 'montagne'],
      traits=[T_ODORAT],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='DEX', reach='5 ft', fixed=1, dtype='perforants')]),
 dict(id='owl', srd='owl', n='Chouette', en='Owl', file='chouette', tags=['foret', 'neige'],
      traits=[T_VOLRASANT, T_OUIE_VUE],
      actions=[dict(n='Serres', en='Talons', t='Action', type='melee', ab='DEX', reach='5 ft', fixed=1, dtype='tranchants')]),
 dict(id='riding-horse', srd='riding-horse', n='Cheval de selle', en='Riding Horse', file='cheval', tags=['plaine'],
      traits=[],
      actions=[dict(n='Sabots', en='Hooves', t='Action', type='melee', ab='FOR', reach='5 ft', dice='2d4', dtype='contondants')]),
 dict(id='wolf', srd='wolf', n='Loup', en='Wolf', file='loup', tags=['foret', 'neige', 'plaine'],
      traits=[T_OUIE_ODORAT, T_MEUTE],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='DEX', reach='5 ft', dice='2d4', dtype='perforants', dcab='FOR',
                    extra="La cible doit réussir un jet de sauvegarde de FOR (DD {dc}) ou tomber à terre.")]),
 dict(id='giant-owl', srd='giant-owl', n='Chouette géante', en='Giant Owl', file='chouette-geante', tags=['foret', 'neige'],
      traits=[T_VOLRASANT, T_OUIE_VUE],
      actions=[dict(n='Serres', en='Talons', t='Action', type='melee', ab='FOR', reach='5 ft', dice='2d6', dtype='tranchants')]),
 dict(id='panther', srd='panther', n='Panthère', en='Panther', file='panthere', tags=['jungle', 'foret'],
      traits=[T_ODORAT, T_BOND],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d6', dtype='perforants'),
               dict(n='Griffe', en='Claw', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d4', dtype='tranchants'),
               dict(n='Morsure après Bond', en='Pounce bite', t='Action bonus', type='melee', ab='FOR', reach='5 ft', dice='1d6', dtype='perforants',
                    extra="Seulement après un Bond réussi : la cible est à terre.")]),
 dict(id='giant-poisonous-snake', srd='giant-poisonous-snake', n='Serpent venimeux géant', en='Giant Poisonous Snake', file='serpent', tags=['jungle', 'marais'],
      traits=[],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='DEX', reach='10 ft', dice='1d4', dtype='perforants', dcab='CON',
                    extra="La cible doit réussir un jet de sauvegarde de CON (DD {dc}) ou subir 3d6 dégâts de poison (moitié si réussi).")]),
 dict(id='pike', srd='reef-shark', n='Brochet', en='Pike', file='brochet', tags=['ocean', 'marais'], homebrew=True,
      note="Forme sur mesure, bâtie sur le requin de récif du SRD (sans Tactique de meute).",
      traits=[T_SOUFFLE],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d8', dtype='perforants')]),
 dict(id='giant-wasp', srd='giant-wasp', n='Guêpe géante', en='Giant Wasp', file='guepe-geante', tags=['jungle', 'foret'],
      drop_speeds=['swim'],
      traits=[],
      actions=[dict(n='Dard', en='Sting', t='Action', type='melee', ab='DEX', reach='5 ft', dice='1d6', dtype='perforants', dcab='CON',
                    extra="La cible doit réussir un jet de sauvegarde de CON (DD {dc}) ou subir 3d6 dégâts de poison (moitié si réussi). Si ces dégâts de poison la réduisent à 0 PV, elle est stable mais empoisonnée 1 heure, même après avoir regagné des PV, et paralysée tant qu'elle est empoisonnée ainsi.")]),
 dict(id='ape', srd='ape', n='Singe', en='Ape', file='singe', tags=['jungle', 'foret'],
      traits=[],
      actions=[dict(n='Attaques multiples', en='Multiattack', t='Action', type='text', extra="Le singe porte deux attaques de poing."),
               dict(n='Poing', en='Fist', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d6', dtype='contondants'),
               dict(n='Rocher', en='Rock', t='Action', type='ranged', ab='FOR', rng='25/50 ft', dice='1d6', dtype='contondants')]),
 dict(id='giant-octopus', srd='giant-octopus', n='Pieuvre géante', en='Giant Octopus', file='pieuvre-geante', tags=['ocean'],
      traits=[('Retenir son souffle', 'Hold Breath', "Hors de l'eau, peut retenir son souffle 1 heure."),
              ('Camouflage aquatique', 'Underwater Camouflage', "Avantage aux tests de Dextérité (Discrétion) sous l'eau."),
              ('Respiration aquatique', 'Water Breathing', "Respire uniquement sous l'eau.")],
      actions=[dict(n='Tentacules', en='Tentacles', t='Action', type='melee', ab='FOR', reach='15 ft', dice='2d6', dtype='contondants', dcab='FOR',
                    extra="Si la cible est une créature, elle est agrippée (évasion DD {dc}). Tant que l'agrippement dure, la cible est entravée et la pieuvre ne peut pas utiliser ses tentacules contre une autre cible."),
               dict(n="Nuage d'encre", en='Ink Cloud', t='Action', type='text', once=1,
                    extra="Sous l'eau, un nuage d'encre de 20 ft de rayon s'étend autour de la pieuvre. La zone est très obscurcie pendant 1 minute, sauf fort courant. Ensuite, la pieuvre peut Foncer en action bonus. Une fois par repos court.")]),
 dict(id='giant-hyena', srd='giant-hyena', n='Hyène géante', en='Giant Hyena', file='hyene-geante', tags=['desert', 'plaine'],
      traits=[],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='FOR', reach='5 ft', dice='2d6', dtype='perforants'),
               dict(n='Ravage', en='Rampage', t='Action bonus', type='text',
                    extra="Quand la hyène réduit une créature à 0 PV avec une attaque au corps à corps pendant son tour, elle peut se déplacer de la moitié de sa vitesse et porter une attaque de morsure.")]),
 dict(id='dire-wolf', srd='dire-wolf', n='Loup sanguinaire', en='Dire Wolf', file='loup', tags=['foret', 'neige', 'plaine'],
      traits=[T_OUIE_ODORAT, T_MEUTE],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='FOR', reach='5 ft', dice='2d6', dtype='perforants', dcab='FOR',
                    extra="Si la cible est une créature, elle doit réussir un jet de sauvegarde de FOR (DD {dc}) ou tomber à terre.")]),
 dict(id='lion', srd='lion', n='Lion', en='Lion', file='lion', tags=['plaine', 'desert'],
      traits=[T_ODORAT, T_MEUTE, T_BOND, ('Saut avec élan', 'Running Leap', "Avec 10 ft d'élan, peut faire un saut en longueur de 25 ft.")],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d8', dtype='perforants'),
               dict(n='Griffe', en='Claw', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d6', dtype='tranchants'),
               dict(n='Morsure après Bond', en='Pounce bite', t='Action bonus', type='melee', ab='FOR', reach='5 ft', dice='1d8', dtype='perforants',
                    extra="Seulement après un Bond réussi : la cible est à terre.")]),
 dict(id='tiger', srd='tiger', n='Tigre', en='Tiger', file='tigre', tags=['jungle', 'foret', 'plaine'],
      traits=[T_ODORAT, T_BOND],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d10', dtype='perforants'),
               dict(n='Griffe', en='Claw', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d8', dtype='tranchants'),
               dict(n='Morsure après Bond', en='Pounce bite', t='Action bonus', type='melee', ab='FOR', reach='5 ft', dice='1d10', dtype='perforants',
                    extra="Seulement après un Bond réussi : la cible est à terre.")]),
 dict(id='rakh', srd='saber-toothed-tiger', n='Rakh', en='Rakh', file='rakh', tags=['jungle', 'foret', 'montagne'], special=True, homebrew=True,
      note="Forme spéciale hors plafond de FP. Stats provisoires bâties sur le tigre à dents de sabre, à remplacer par celles du MJ.",
      traits=[T_ODORAT, T_BOND],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d10', dtype='perforants'),
               dict(n='Griffe', en='Claw', t='Action', type='melee', ab='FOR', reach='5 ft', dice='2d4', dtype='tranchants'),
               dict(n='Morsure après Bond', en='Pounce bite', t='Action bonus', type='melee', ab='FOR', reach='5 ft', dice='1d10', dtype='perforants',
                    extra="Seulement après un Bond réussi : la cible est à terre.")]),
 dict(id='brown-bear', srd='brown-bear', n='Ours brun', en='Brown Bear', file='ours', tags=['foret', 'montagne', 'neige'],
      traits=[T_ODORAT],
      actions=[dict(n='Attaques multiples', en='Multiattack', t='Action', type='text', extra="L'ours porte deux attaques : une de morsure et une de griffes."),
               dict(n='Morsure', en='Bite', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d8', dtype='perforants'),
               dict(n='Griffes', en='Claws', t='Action', type='melee', ab='FOR', reach='5 ft', dice='2d6', dtype='tranchants')]),
 dict(id='crocodile', srd='crocodile', n='Crocodile', en='Crocodile', file='crocodile', tags=['marais', 'jungle', 'ocean'],
      traits=[('Retenir son souffle', 'Hold Breath', "Peut retenir son souffle 15 minutes.")],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d10', dtype='perforants', dcab='FOR',
                    extra="Si la cible est une créature de taille Moyenne ou inférieure, elle est agrippée (évasion DD {dc}). Tant que l'agrippement dure, la cible est entravée et le crocodile ne peut pas mordre une autre cible.")]),
 dict(id='eagle', srd='eagle', n='Aigle', en='Eagle', file='aigle', tags=['montagne', 'plaine', 'neige'],
      traits=[('Vue aiguisée', 'Keen Sight', "Avantage aux tests de Sagesse (Perception) qui reposent sur la vue.")],
      actions=[dict(n='Serres', en='Talons', t='Action', type='melee', ab='DEX', reach='5 ft', dice='1d4', dtype='tranchants')]),
 dict(id='cat', srd='cat', n='Chat', en='Cat', file='chat', tags=['plaine', 'foret', 'montagne'],
      traits=[T_ODORAT],
      actions=[dict(n='Griffes', en='Claws', t='Action', type='melee', ab='DEX', reach='5 ft', fixed=1, dtype='tranchants')]),
 dict(id='quipper', srd='quipper', n='Poisson carnassier', en='Quipper', file='poisson', tags=['ocean', 'marais'],
      traits=[('Frénésie sanguinaire', 'Blood Frenzy', "Avantage aux jets d'attaque au corps à corps contre une créature qui n'a pas tous ses PV."), T_SOUFFLE],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='DEX', reach='5 ft', dice='1d4', dtype='perforants')]),
 dict(id='reef-shark', srd='reef-shark', n='Requin de récif', en='Reef Shark', file='requin', tags=['ocean'],
      traits=[('Tactique de meute', 'Pack Tactics', "Avantage au jet d'attaque contre une créature si au moins un allié du requin se trouve à 5 ft de cette créature et n'est pas neutralisé."), T_SOUFFLE],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='FOR', reach='5 ft', dice='1d8', dtype='perforants')]),
 dict(id='giant-spider', srd='giant-spider', n='Araignée géante', en='Giant Spider', file='araignee', tags=['foret', 'jungle', 'montagne'],
      traits=[('Escalade arachnéenne', 'Spider Climb', "Escalade les surfaces difficiles, plafonds compris, sans test."),
              ('Perception de la toile', 'Web Sense', "Connaît l'emplacement exact de toute créature en contact avec la même toile."),
              ('Marche sur toile', 'Web Walker', "Ignore les restrictions de déplacement imposées par les toiles.")],
      actions=[dict(n='Morsure', en='Bite', t='Action', type='melee', ab='DEX', reach='5 ft', dice='1d8', dtype='perforants', dcab='CON',
                    extra="La cible doit réussir un jet de sauvegarde de CON (DD {dc}) ou subir 2d8 dégâts de poison (moitié si réussi). Si ces dégâts réduisent la cible à 0 PV, elle est stable mais empoisonnée 1 heure et paralysée tant qu'elle est empoisonnée ainsi."),
               dict(n='Toile', en='Web', t='Action', type='text', dcab='DEX', once=1,
                    extra="Attaque à distance, portée 30/60 ft, créature visible. La cible est entravée par la toile. Elle s'en libère par un test de FOR DD {dc} ou en détruisant la toile (CA 10, 5 PV, vulnérable au feu). Réutilisable après un repos court.")]),
 dict(id='armored', srd='giant-boar', n='Cuirassé', en='Armored Boar', file='cuirasse', tags=['plaine', 'desert', 'jungle'], homebrew=True,
      cr=1, ac=13, hp=34, hd='4d10+12', abil=[17, 8, 16, 2, 7, 5],
      note="Forme sur mesure FP 1, bâtie sur le sanglier géant du SRD, ramenée à FP 1 avec une CA de 13 pour la carapace.",
      traits=[('Charge', 'Charge', "Si la bête se déplace d'au moins 20 ft en ligne droite vers une cible puis la touche d'un coup de corne pendant le même tour, la cible subit 1d6 dégâts contondants supplémentaires. Si c'est une créature, elle doit réussir un jet de sauvegarde de FOR (DD {dc}) ou tomber à terre.")],
      actions=[dict(n='Coup de corne', en='Gore', t='Action', type='melee', ab='FOR', reach='5 ft', dice='2d6', dtype='contondants')]),
]

def spd_ft(v):
    return int(re.match(r'(\d+)', v).group(1))

out = []
for b in B:
    m = M[b['srd']]
    spd = {k: spd_ft(v) for k, v in m['speed'].items() if k not in b.get('drop_speeds', [])}
    if b['id'] == 'pike':
        spd = {'swim': 40}
    cr = b.get('cr', m['challenge_rating'])
    if b.get('special'):
        cr = 2
    senses = []
    for k, lab in (('darkvision', 'Vision dans le noir'), ('blindsight', 'Vision aveugle'), ('tremorsense', 'Perception des vibrations'), ('truesight', 'Vision lucide')):
        if m['senses'].get(k):
            senses.append(f"{lab} {spd_ft(m['senses'][k])} ft")
    skills = {SKILL[p['proficiency']['name']]: p['value'] for p in m['proficiencies'] if p['proficiency']['name'] in SKILL}
    traits = [dict(n=t[0], en=t[1], d=t[2]) for t in b['traits']]
    acts = []
    for i, a in enumerate(b['actions']):
        a = dict(a); a['id'] = f"{b['id']}-{i}"; acts.append(a)
    out.append(dict(
        id=b['id'], n=b['n'], en=b['en'], cr=cr, crt=CRT.get(cr, str(cr)), size=SIZE[m['size']],
        file=b['file'], img=os.path.exists(f"img/liveplay/shapeshift/{b['file']}.webp"), ac=b.get('ac', m['armor_class'][0]['value']), hp=b.get('hp', m['hit_points']), hd=b.get('hd', m['hit_points_roll']),
        spd=spd, abil=b.get('abil', [m['strength'], m['dexterity'], m['constitution'], m['intelligence'], m['wisdom'], m['charisma']]),
        skills=skills, senses=senses, tags=b['tags'], special=bool(b.get('special')), homebrew=bool(b.get('homebrew')),
        note=b.get('note', ''), traits=traits, actions=acts))

out.sort(key=lambda x: (-x['cr'], x['n']))
doc = dict(
    version=1,
    source="Chiffres : SRD 5.1 (CC BY 4.0, Wizards of the Coast LLC). Textes en français : Thaldera.",
    note="Ordre des caracteristiques : FOR DEX CON INT SAG CHA. Vitesses en ft. cr = facteur de puissance. tags = terrains.",
    terrains=[['neige', 'Neige'], ['jungle', 'Jungle'], ['ocean', 'Océan'], ['desert', 'Désert'], ['foret', 'Forêt'], ['plaine', 'Plaine'], ['marais', 'Marais'], ['montagne', 'Montagne et souterrain']],
    beasts=out)
json.dump(doc, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out), 'formes ->', OUT)
for x in out:
    print(f"{x['crt']:>4} {x['n']:<24} CA {x['ac']:>2} PV {x['hp']:>2} {x['spd']} {x['abil']} {x['skills']} {x['senses']}")
