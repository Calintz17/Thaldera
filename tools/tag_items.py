#!/usr/bin/env python3
"""Pose des tags sur tous les objets (bibliotheque + inventaires des personnages).

Tags = type (arme, armure, potion...) + attributs (lourde, finesse, soin...).
Vocabulaire: data/item-tags.json. Les tags vivent dans le champ `tags` de chaque
objet de data/items-library.json et de chaque arme, equipement et objet de
data/liveplay.json.

Usage:
  python3 tools/tag_items.py            # affiche le bilan sans ecrire
  python3 tools/tag_items.py --write    # ecrit les tags
  python3 tools/tag_items.py --check    # verifie vocabulaire et couverture
  python3 tools/tag_items.py --prof     # maitrise d'arme de chaque personnage
Un nouvel objet sans entree connue recoit des tags par regles de mots-cles ;
pour forcer des tags, ajouter son nom dans OVERRIDES ci-dessous.
"""
import json, re, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "data"
LIB = ROOT / "items-library.json"
LIVE = ROOT / "liveplay.json"
VOC = ROOT / "item-tags.json"


def norm(s):
    s = unicodedata.normalize("NFD", str(s).lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


TYPE_SLUG = {
    "Potion": "potion", "Arme": "arme", "Matériel": "materiel", "Parchemin": "parchemin",
    "Objet merveilleux": "objet-merveilleux", "Armure": "armure", "Fourniture": "fourniture",
    "Vêtement": "vetement", "Instrument": "instrument", "Os gravé": "os-grave",
    "Matériau": "materiau", "Charme": "charme", "Bijou": "bijou", "Plante": "plante",
    "Consommable": "consommable", "Nourriture": "nourriture", "Anneau": "anneau",
    "Munition": "munition", "Huile": "huile", "Outil": "outil", "Bottes": "bottes",
    "Poison": "poison", "Drogue": "drogue",
}
CONSUMABLE_TYPES = {"Potion", "Parchemin", "Nourriture", "Huile", "Poison", "Drogue", "Munition", "Consommable"}
ARMOR_CAT = {"light": "legere", "medium": "intermediaire", "heavy": "lourde"}
DMG_SLUG = {"tranchants": "tranchant", "perforants": "perforant", "contondants": "contondant"}
# proprietes SRD par arme de base
BASE_PROPS = {
    "battleaxe": ["polyvalente"], "blowgun": ["distance", "munitions"], "caestus": ["legere"],
    "dagger": ["finesse", "legere", "lancer"], "greataxe": ["lourde", "deux-mains"],
    "handaxe": ["legere", "lancer"], "javelin": ["lancer"], "light-hammer": ["legere", "lancer"],
    "longsword": ["polyvalente"], "mace": [], "maul": ["lourde", "deux-mains"],
    "quarterstaff": ["polyvalente"], "shortbow": ["distance", "munitions", "deux-mains"],
    "shortsword": ["finesse", "legere"], "spear": ["lancer", "polyvalente"], "warhammer": ["polyvalente"],
}
# objets de bibliotheque a classer a la main (pas de bloc arme/ac exploitable)
LIB_OVERRIDES = {
    "filet leste du chasseur": "arme distance lancer net martiale",
    "vinculum": "arme corps-a-corps contondant magique weighted-chain martiale",
    "malleator": "arme corps-a-corps contondant perforant magique warhammer martiale",
    "tranchoir": "arme corps-a-corps tranchant polyvalente magique glaive martiale",
    "uncus": "arme corps-a-corps perforant magique spear simple",
    "la machoire": "arme corps-a-corps perforant martiale finesse legere magique shortsword",
    "caput tauri": "arme corps-a-corps contondant lourde deux-mains magique maul martiale",
    "chaines de navire": "arme corps-a-corps contondant weighted-chain martiale",
    "scutum du legionnaire": "bouclier magique a-charges",
    "plaques de pyrrah forge": "armure intermediaire magique",
    "cuirasse auree": "armure intermediaire magique",
}
# Types d'arme (D&D 5e SRD + armes maison de la table) : slug anglais, libelle, categorie
WEAPON_TYPES = {
    "club": ("Massue", "simple"), "dagger": ("Dague", "simple"), "greatclub": ("Massue à deux mains", "simple"),
    "handaxe": ("Hachette", "simple"), "javelin": ("Javeline", "simple"), "light-hammer": ("Marteau léger", "simple"),
    "mace": ("Masse d'armes", "simple"), "quarterstaff": ("Bâton", "simple"), "sickle": ("Serpe", "simple"),
    "spear": ("Lance", "simple"), "light-crossbow": ("Arbalète légère", "simple"), "dart": ("Fléchette", "simple"),
    "shortbow": ("Arc court", "simple"), "sling": ("Fronde", "simple"),
    "battleaxe": ("Hache d'armes", "martiale"), "flail": ("Fléau", "martiale"), "glaive": ("Coutille", "martiale"),
    "greataxe": ("Grande hache", "martiale"), "greatsword": ("Épée à deux mains", "martiale"),
    "halberd": ("Hallebarde", "martiale"), "lance": ("Lance d'arçon", "martiale"), "longsword": ("Épée longue", "martiale"),
    "maul": ("Maillet d'armes", "martiale"), "morningstar": ("Morgenstern", "martiale"), "pike": ("Pique", "martiale"),
    "rapier": ("Rapière", "martiale"), "scimitar": ("Cimeterre", "martiale"), "shortsword": ("Épée courte", "martiale"),
    "trident": ("Trident", "martiale"), "war-pick": ("Pic de guerre", "martiale"), "warhammer": ("Marteau de guerre", "martiale"),
    "whip": ("Fouet", "martiale"), "blowgun": ("Sarbacane", "martiale"), "hand-crossbow": ("Arbalète de poing", "martiale"),
    "heavy-crossbow": ("Arbalète lourde", "martiale"), "longbow": ("Arc long", "martiale"), "net": ("Filet", "martiale"),
    "caestus": ("Ceste", "simple"), "bola": ("Bola", "martiale"), "weighted-chain": ("Chaîne lestée", "martiale"),
}


def wslug(s):
    return re.sub(r"[\s_]+", "-", str(s or "").strip().lower())


SCROLL_FIX = {"parchemin de restauration mineure": 2}

# Ordre canonique des tags dans le champ `tags`
ORDER = [
    "arme", "armure", "bouclier", "potion", "parchemin", "objet-merveilleux", "bijou", "anneau",
    "vetement", "bottes", "instrument", "materiel", "fourniture", "outil", "munition", "consommable",
    "charme", "os-grave", "materiau", "plante", "nourriture", "huile", "poison", "drogue", "aptitude",
    "legere", "intermediaire", "lourde", "protection",
    "corps-a-corps", "distance", "simple", "martiale", "finesse", "polyvalente", "deux-mains",
    "lancer", "munitions", "tranchant", "perforant", "contondant",
] + list(WEAPON_TYPES) + [
    "sort", "niv-0", "niv-1", "niv-2", "niv-3", "niv-4", "niv-5", "niv-6", "niv-7", "niv-8", "niv-9",
    "soin", "resistance", "mobilite", "amelioration", "furtivite", "toxique",
    "masque", "rangement", "communication", "lumiere", "lore",
    "magique", "harmonisation", "a-charges",
]
RANK = {t: i for i, t in enumerate(ORDER)}


def ordered(tags):
    return sorted(set(tags), key=lambda t: RANK[t])


def effects(text, tags, name=""):
    """Tags d'effet par mots-cles (potions, parchemins, consommables)."""
    t = norm(text)
    if re.search(r"\b(soin|soins|guerison|restaur\w*|regener\w*|sante|dictame|vie)\b", t): tags.append("soin")
    if re.search(r"resistance|resistant", t): tags.append("resistance")
    if re.search(r"\b(vitesse|escalade|vol|voler|levitation|gazeuse|respiration|reptation|nage|souliers|marche|teleportation|porte dimensionnelle|pas brumeux)\b", t): tags.append("mobilite")
    if re.search(r"\b(force|heroisme|endurance|croissance|invulnerab\w*|armure|vision|espoir)\b", t): tags.append("amelioration")
    if re.search(r"invisibil|dissimul|discretion|passage sans trace", t): tags.append("furtivite")
    if re.search(r"poison|curare|venin|veneneu|vesine|toxi", norm(name)) and not re.search(r"antitoxine|antidote|antipoison", norm(name)): tags.append("toxique")


def lib_tags(i):
    if norm(i.get("n", "")) in LIB_OVERRIDES:
        return ordered(LIB_OVERRIDES[norm(i["n"])].split())
    tags = []
    typ = i.get("type", "")
    tags.append(TYPE_SLUG.get(typ, "materiel"))
    text = " ".join(str(i.get(k, "")) for k in ("n", "d", "flavor"))
    ac = i.get("ac")
    if isinstance(ac, dict):
        cat = ac.get("cat")
        if cat == "shield":
            tags = [t for t in tags if t != "armure"] + ["bouclier"]
        elif cat in ARMOR_CAT:
            tags += ["armure"] if "armure" not in tags else []
            tags.append(ARMOR_CAT[cat])
        else:
            tags.append("protection")
    w = i.get("weapon")
    nd = norm(text)
    if typ == "Arme" or isinstance(w, dict):
        tags.append("arme") if "arme" not in tags else None
        ranged = False
        if isinstance(w, dict):
            if w.get("cat") == "martial": tags.append("martiale")
            if w.get("cat") == "simple": tags.append("simple")
            if w.get("finesse"): tags.append("finesse")
            if DMG_SLUG.get(w.get("type")): tags.append(DMG_SLUG[w["type"]])
            if wslug(w.get("base")) in WEAPON_TYPES: tags.append(wslug(w["base"]))
            for p in BASE_PROPS.get(w.get("base") or "", []):
                if p == "distance": ranged = True
                tags.append(p)
        else:
            for k, s in (("tranchant", "tranchant"), ("perforant", "perforant"), ("contondant", "contondant")):
                if k in nd: tags.append(s)
        if re.search(r"\b(arc|arbalete|sarbacane|fronde)\b", nd): ranged = True
        if re.search(r"\blancer\b|\bjet\b", nd): tags.append("lancer")
        if re.search(r"deux mains", nd): tags.append("deux-mains")
        tags.append("distance" if ranged else "corps-a-corps")
    if i.get("consumable") or typ in CONSUMABLE_TYPES:
        tags.append("consommable")
    elif (i.get("max") or 0) > 0:
        tags.append("a-charges")
    if re.search(r"attunement|harmonis|syntonis", nd): tags.append("harmonisation")
    if i.get("rarity") not in (None, "common", "unknown") or typ in ("Parchemin", "Objet merveilleux", "Anneau") or (typ == "Potion" and norm(i.get("n", "")).startswith("potion")):
        tags.append("magique")
    if typ == "Parchemin":
        tags.append("sort")
        m = re.search(r"niveau (\d)", text, re.I)
        lvl = SCROLL_FIX.get(norm(i.get("n", "")), int(m.group(1)) if m else (0 if re.search(r"tour de magie", text, re.I) else None))
        if lvl is not None: tags.append(f"niv-{lvl}")
    if typ in ("Potion", "Parchemin", "Consommable", "Huile", "Poison", "Drogue", "Plante", "Nourriture"):
        effects(text, tags, i.get("n", ""))
    if typ in ("Poison", "Drogue"): tags.append("toxique")
    return ordered(tags)


# ---- objets des personnages absents de la bibliotheque (classes a la main) ----
def T(s): return s.split()


OVERRIDES = {k: T(v) for k, v in {
    # armes de pacte et armes magiques
    "requiem de la reine morte": "arme corps-a-corps tranchant lourde deux-mains magique greataxe martiale",
    "la main du reliquaire": "arme corps-a-corps magique harmonisation caestus simple",
    "omen broken sky": "arme corps-a-corps tranchant polyvalente magique a-charges longsword martiale",
    "horizon brulee": "arme distance perforant lourde deux-mains munitions magique heavy-crossbow martiale",
    "caput tauri": "arme corps-a-corps contondant lourde deux-mains magique maul martiale",
    "balance et entropie": "arme corps-a-corps perforant finesse legere lancer magique dagger simple",
    "scythe de la lithurgie des cendres": "arme corps-a-corps tranchant deux-mains magique greatsword martiale lourde",
    "satellite du monde enseveli": "arme corps-a-corps tranchant finesse legere magique scimitar martiale",
    "rapier of the drowned corsair": "arme corps-a-corps perforant finesse magique harmonisation rapier martiale",
    "croc du gentleman": "arme corps-a-corps perforant martiale finesse legere harmonisation shortsword",
    "ruin hollow reign": "arme corps-a-corps perforant finesse legere magique harmonisation a-charges shortsword martiale",
    "flame tongue dagger": "arme corps-a-corps perforant finesse legere lancer magique harmonisation dagger simple",
    "la machoire": "arme corps-a-corps perforant martiale finesse legere shortsword",
    "dagger of venom": "arme corps-a-corps perforant finesse legere lancer magique harmonisation toxique dagger simple",
    "dagger of absorption": "arme corps-a-corps perforant finesse legere lancer magique harmonisation dagger simple",
    "attaque a mains nues": "aptitude corps-a-corps contondant",
    "attaque sournoise": "aptitude",
    "fukuro kaen": "arme corps-a-corps contondant polyvalente magique harmonisation a-charges quarterstaff simple",
    "dague d honnetete": "arme corps-a-corps perforant finesse lancer magique harmonisation dagger simple",
    "baton de l assistant": "arme corps-a-corps contondant polyvalente magique harmonisation a-charges quarterstaff simple",
    "l etreinte de la veuve": "arme distance lancer net martiale harmonisation",
    # equipement
    "cuirasse aureee": "armure intermediaire magique",
    "cuirasse auree": "armure intermediaire magique",
    "hat of refuge": "objet-merveilleux vetement magique harmonisation",
    "pyrrite bracers": "objet-merveilleux magique harmonisation",
    "collier anti magie": "objet-merveilleux magique",
    "shadow cat armor": "armure legere magique harmonisation",
    "lathander s relic": "objet-merveilleux magique harmonisation",
    "pickpocket l imperatrice": "anneau magique",
    "delegate s plumage": "armure legere magique harmonisation",
    "shield 1": "bouclier magique",
    "pierres de communication": "objet-merveilleux magique communication a-charges",
    "sending stones": "objet-merveilleux magique communication a-charges",
    # objets divers
    "soft skin potion": "potion consommable magique",
    "poudre de corail anesthesiante": "consommable soin",
    "interdimensional chalk": "objet-merveilleux magique mobilite",
    "bandle scout mushroom": "objet-merveilleux magique furtivite",
    "glove of appreciation": "objet-merveilleux vetement magique a-charges",
    "water breathing orb": "objet-merveilleux magique a-charges mobilite",
    "echo de guede nibo": "objet-merveilleux magique harmonisation",
    "scry totem": "objet-merveilleux magique harmonisation",
    "magic mustache": "objet-merveilleux magique harmonisation furtivite",
    "masque voile peste": "objet-merveilleux vetement masque magique harmonisation",
    "pendentif du petit ronron": "bijou magique harmonisation",
    "fragment of avarice s true name flesh": "objet-merveilleux magique",
    "fragment of avarice s true name blasphemy": "objet-merveilleux magique",
    "sovereign glue": "objet-merveilleux consommable magique",
    "botte d aller faire un tour": "bottes magique mobilite",
    "cuvee lathandre": "nourriture lore",
    "bocaux hermetiques de rations": "nourriture consommable lore",
    "carte annotee de la mer d emeraude": "fourniture",
    "chevaliere d or de keras tauroc": "bijou lore",
    "medaille de guerre de la veyra": "bijou lore",
    "masque en papier mache de jane": "vetement masque lore",
    "masque d oni gris du tribunal": "vetement masque lore",
    "masque d apparat noir or": "vetement masque lore",
    "bracelet de cuivre": "bijou lore",
    "miroir en acier poli": "fourniture lore",
    "thieves tools": "outil",
    "rope hempen 50 feet": "materiel",
    "tent": "materiel", "bedroll": "materiel", "mess kit": "materiel", "waterskin": "materiel",
    "soap": "fourniture", "perfume vial": "fourniture",
    "potion of flying": "potion consommable magique mobilite",
    "grimoire de glyphe de garde": "objet-merveilleux magique a-charges",
    "sceau de silence portatif": "objet-merveilleux magique a-charges",
    "arrows": "munition consommable",
    "charge de breche alchimique": "consommable",
    "huile d anguille electrique": "huile consommable",
    "bag of holding": "objet-merveilleux magique rangement",
    "herbe de faille sechee": "plante consommable",
    "potion jaune etrange": "potion consommable magique",
    "deuil de mai": "plante toxique",
    "jeu de 54 cartes use": "fourniture lore",
    "gemme rouge grenat": "materiau lore",
    "statuette en jade": "fourniture lore",
    "plume de roc": "materiau lore",
    "broche en or clan anadori": "bijou lore",
    "veste peau de soleil": "vetement lore",
    "masque coupe sable": "vetement masque lore",
    "masque pourri de philippa": "vetement masque lore",
    "uniforme de ceremonie ordre de la racine": "vetement lore",
    "armure legere de ceremonie a motifs d ecorce": "vetement lore",
    "symbole de culte en pierre gravee": "fourniture lore",
    "grappling hook": "materiel",
    "torch": "materiel lumiere", "tente 2 places": "materiel",
    "potion of poison": "potion consommable magique toxique",
    "carte des chemins de contrebandiers": "fourniture",
    "hooded lantern": "materiel lumiere", "rations": "nourriture consommable",
    "disguise kit": "outil", "fine clothes": "vetement", "spyglass": "materiel",
}.items()}
# noms de personnage qui designent un objet de la bibliotheque sous un autre nom
LIB_ALIAS = {"chaine du serpent de fer": "chaines du serpent de fer", "fleches brasier": "fleches brasier lot de 5"}


def load():
    lib = json.loads(LIB.read_text(encoding="utf-8"))
    live = json.loads(LIVE.read_text(encoding="utf-8"))
    return lib, live


def build_index(items):
    idx = {}
    for i in items:
        for n in [i["n"]] + i.get("alias", []):
            idx[norm(n)] = i
    return idx


def tag_all(lib, live):
    unknown = []
    for i in lib["items"]:
        i["tags"] = lib_tags(i)
    idx = build_index(lib["items"])
    for c in live["chars"]:
        for kind in ("weapons", "gear", "items"):
            for x in c.get(kind, []):
                k = norm(x["n"])
                if k in OVERRIDES:
                    x["tags"] = ordered(OVERRIDES[k])
                elif LIB_ALIAS.get(k) and LIB_ALIAS[k] in idx:
                    x["tags"] = list(idx[LIB_ALIAS[k]]["tags"])
                elif k in idx:
                    x["tags"] = list(idx[k]["tags"])
                else:
                    unknown.append((c["id"], kind, x["n"]))
                    x["tags"] = ["materiel"]
    return unknown


def check():
    voc = json.loads(VOC.read_text(encoding="utf-8"))["tags"]
    lib, live = load()
    err = []
    missing_vocab = [t for t in ORDER if t not in voc]
    if missing_vocab: err.append(f"tags absents du vocabulaire: {missing_vocab}")
    extra_vocab = [t for t in voc if t not in RANK]
    if extra_vocab: err.append(f"tags du vocabulaire inconnus du script: {extra_vocab}")
    def chk(where, o):
        t = o.get("tags")
        if not t: err.append(f"{where}: pas de tags")
        else:
            bad = [x for x in t if x not in voc]
            if bad: err.append(f"{where}: tags inconnus {bad}")
    for i in lib["items"]: chk(f"bibliotheque/{i['id']}", i)
    for c in live["chars"]:
        for kind in ("weapons", "gear", "items"):
            for x in c.get(kind, []): chk(f"{c['id']}/{kind}/{x['n']}", x)
    print("Tags OK" if not err else "\n".join(err))
    return 0 if not err else 1


def proficient(wprof, tags):
    """True si la liste de maitrises couvre l'arme (tout, categorie ou type d'arme)."""
    wp = {wslug(x) for x in wprof}
    if "all" in wp: return True
    if "simple" in tags and "simple" in wp: return True
    if "martiale" in tags and ({"martial", "martiale"} & wp): return True
    return any(t in WEAPON_TYPES and t in wp for t in tags)


def prof_report():
    _, live = load()
    for c in live["chars"]:
        print(f"## {c['id']}  maitrises: {c.get('wprof')}")
        for w in c.get("weapons", []):
            tg = w.get("tags", [])
            if "arme" not in tg: continue
            typ = [t for t in tg if t in WEAPON_TYPES]
            cat = "simple" if "simple" in tg else "martiale" if "martiale" in tg else "?"
            print(f"  {'OUI' if proficient(c.get('wprof', []), tg) else 'NON'}  {w['n']}  [{', '.join(typ) or 'sans type'} / {cat}]")


def main():
    if "--check" in sys.argv: sys.exit(check())
    if "--prof" in sys.argv: return prof_report()
    lib, live = load()
    unknown = tag_all(lib, live)
    n_lib = len(lib["items"])
    n_char = sum(len(c.get(k, [])) for c in live["chars"] for k in ("weapons", "gear", "items"))
    print(f"{n_lib} objets de bibliotheque, {n_char} objets de personnages taggues")
    if unknown:
        print("Sans entree connue (tag par defaut materiel), a ajouter dans OVERRIDES:")
        for u in unknown: print("  ", u)
    if "--write" in sys.argv:
        LIB.write_text(json.dumps(lib, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        LIVE.write_text(json.dumps(live, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print("Ecrit.")


if __name__ == "__main__":
    main()
