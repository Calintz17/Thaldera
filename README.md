# Thaldera

Codex de la campagne Thalderra (D&D 5e) : site statique sans build, hebergé sur GitHub Pages.

## Vue d'ensemble
1. `/` : Codex des joueurs (`assets/app.js`, donnees dans `data/`). Routes par hash : `#/<id>` fiche, `#/live/<id>` Liveplay, `#/mj` poste MJ.
2. Liveplay (`assets/liveplay.js`, `liveplay.css`) : fiches de jeu des personnages (PV, ressources, sorts, objets, formes).
3. Poste MJ (`assets/scene.js`, `scene.css`) : diffusion de scene, musique, minuteur, initiative, tableau de controle.
4. VTT maison (`assets/vtt.js`, `vtt.css`) : cartes, tokens, murs, auras, effets, synchronises en temps reel.
5. Marchands (`assets/shop.js`) : stock et achats relies a Liveplay.
6. Theme Porcelain (`assets/porcelain-ui.js`), regles mobiles dans `assets/ios-mobile.css` (largeur max 860 px).
7. `/factions/` : page historique des factions et blasons (conservee telle quelle).

## Lancer en local
`python3 -m http.server 8000` a la racine, puis ouvrir `http://localhost:8000/`. Aucune etape de build.

## Temps reel
Supabase (7 tables, 12 fonctions RPC, canaux `lp-live`, `lp-scene`, `lp-vtt`, `shop-live`, interrogation de secours toutes les 20 s). Aucun secret MJ dans le depot : le verrou MJ est un hachage compare cote navigateur.

## Versions et cache
A chaque livraison : incrementer `const VER` dans `assets/app.js` et les `?v=NNN` de `index.html`, lancer les tests, pousser sur `main`. Historique dans `CHANGELOG.md`. Rapport d'audit courant dans `audit/AUDIT_V400.md`. Anciens rapports dans `docs/archive/`, audits courants dans `audit/`.

## Données
Chaque fiche est un objet JSON (voir `data/roshen-buru.json`). Deux voix :
- bloc `portee: "groupe"` : « vous » (ce que le groupe sait)
- bloc `portee: "harfang"` : « tu » (ce que sait Harfang seul)

Une fiche n'apparaît que si elle a un bloc visible pour la vue choisie.
Les secrets du MJ ne vont jamais ici (dépôt public). Vérification : `python3 tools/check_data.py`.

## Images
`python3 tools/optimize_images.py <source> <cible> --type pnj|paysage`, puis placer dans
`img/<region>/<ville>/pnj/<id-de-la-fiche>.webp`.

## Audit technique
L'explorateur donne accès aux régions, villes, lieux et personnages sans devoir parcourir les cartes.
Sur les cartes de continents, les contours conservent désormais les sommets exacts des polygones
définis dans les données. Les fichiers haute résolution restent inchangés et se chargent au zoom.

Contrôles supplémentaires : `python3 tools/audit_assets.py`.
Ce rapport liste les références manquantes, les images PNJ non utilisées et les coordonnées hors
carte. Un portrait non utilisé ne prouve pas qu'un personnage doit être publié : vérifier la
fiche et les éventuelles formes avant tout rattachement.

Les coordonnées cartographiques sont relatives à chaque carte (0–1). Pour relever des points,
ouvrir le site avec `?edit` et utiliser Alt + clic (point) ou Shift + deux clics (zone).
Les retouches géographiques précises nécessitent une comparaison visuelle avec la carte source.

## Configuration légère du temps réel
`data/live-light.json` (config Supabase et champs légers des personnages) est lu par la scène et le VTT à la place de `data/liveplay.json`. Après toute modification de `data/liveplay.json` : `python3 tools/build_live_light.py` (la CI vérifie avec `--check`).

## Tests
- `node tests/navigation.test.cjs` et `node tests/documents.test.cjs` : inventaire, navigation, documents.
- `python3 tools/check_data.py` : intégrité des fiches et relations.
- `tests/e2e/` : banc d'essai navigateur (Playwright, Supabase simulé), voir `tests/e2e/README.md` : captures de non-régression, course Liveplay, session VTT longue, mesures de chargement.

## Contrôles continus
Le workflow GitHub Actions `Codex integrity` exécute les contrôles à chaque push.
Diagnostic et limites dans `docs/archive/AUDIT_UX_TECHNIQUE.md`.

## Atlas Nocturne v57
L'interface de jeu est définie dans `assets/arcane-theme.css`.
Les noms et marqueurs d'atlas sont positionnés à l'écran, indépendamment
de l'agrandissement de la carte, pour éviter les textes flous.
Les villes des factions sont de nouveau affichées sur la carte du continent,
y compris Port Doëlan. Test de régression : `node tests/navigation.test.cjs`.

Rapport de relecture sans modification de lore : `docs/archive/AUDIT_REPETITIONS.md`.


## Résumés de parties
La page `resumes/` affiche les séances jouées depuis `data/parties.json` (28 résumés à ce jour), au format liste cliquable et panneau de lecture. Ne jamais déduire les séances jouées des scénarios écrits.

Exemple d'entrée dans le tableau `parties` :
```json
{"titre":"Partie 1 : titre validé","date":"À renseigner","resume":"Résumé destiné aux joueurs, sans secrets MJ.","liens":[{"id":"port-doelan","label":"Port Doëlan"}]}
```
Conserver l'ordre chronologique. Réserver les notes MJ, révélations secrètes et scénarios non joués aux documents privés.
