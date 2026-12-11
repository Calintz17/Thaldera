# Audit du Codex, version 400 (11 décembre 2026)

Remplace tous les audits précédents (v286 à v292), qui restent consultables dans l'historique git.

## 1. Données et cohérence des fiches
- Script permanent : `python3 tools/audit_liveplay.py` (0 erreur, 0 point à vérifier).
- 3 fiches, 383 objets en bibliothèque. Tous les sorts, listes de sorts, armes, objets, ressources, formes et images référencés existent.
- 99 objets de fiche hors bibliothèque : butin et objets de quête, normal.
- Point ouvert : 4 objets à usage limité sans compteur (Scry Totem, Pendentif du petit ronron, Boussole des Écumes, Pickpocket l'Impératrice). Changer `max` dans les données ne se propage pas aux états joueurs déjà sauvegardés.

## 2. Performance (Chrome headless, serveur local)
| Mesure | Valeur |
|---|---|
| Accueil bureau | 49 requêtes, 895 Ko, LCP 396 ms, tas 4,4 Mo |
| Accueil mobile 3G simulée | LCP 2472 ms |
| Fiche Jane bureau | 56 requêtes, 1184 Ko, LCP 612 ms, 3394 noeuds |
| Rechargement avec cache | 0 requête, LCP 452 ms |
| Décalage de mise en page (CLS) | 0 partout |
| Table de jeu, 40 tokens et 8 auras, 20 s | 59,9 images/s (p50), 59,5 (p5), croissance du tas 0,6 Mo |

Corrections de cette version :
- Eau et rivière partagent un seul contexte WebGL (limite navigateur d'environ 16 contextes, fuite de mémoire graphique à chaque mise à jour supprimée). Testé avec 20 zones.
- Les relances automatiques toutes les 20 s (carte, fiches, scène) sont suspendues quand l'onglet est caché, puis relancées au retour. C'est strictement local : rien n'est envoyé aux autres joueurs, les animations des autres ne s'arrêtent pas.
- Animations de zones et météo : déjà en pause locale quand l'onglet est caché, avec un pas de temps plafonné à la reprise.

## 3. Tablette (iPad portrait 820x1180 et paysage 1180x820, tactile)
Bancs : `tests/e2e/tablet.py` (pages et fiches) et `tests/e2e/tablet_vtt.py` (table de jeu).
- Aucun débordement horizontal sur l'accueil, les fiches des trois personnages et leurs onglets.
- Bouton Lancer : 78 x 44 px. Le toucher sur un sort ouvre son détail.
- Table de jeu côté joueur : token déplaçable au doigt, carte déplaçable au doigt, effet de sort visible, météo présente, boutons d'outils d'au moins 36 px, aucune erreur JS.
- Observation : un joueur sans identité peut aussi déplacer le token d'un autre. À confirmer si c'est voulu.
- Téléphone : pas de débordement mesuré, non prioritaire.

## 4. Code mort
- CSS : 131 règles supprimées (ancien arsenal en grille, classes sans usage).
- JavaScript : 21 déclarations et exports supprimés (anciennes icônes, compteurs, tables de slots, `V.canUndo`, `V.stormBolt`, `S.navBusy`).
- Fichiers : plus de dossier de cache Python, aucun script d'outil orphelin, tous les fichiers CSS et JS sont chargés (`liveplay.js` à la demande).

## 5. Limites connues
- Tests sur Chrome headless local. Pas de test sur un vrai iPad ni en multi-clients réels.
- Poids du dépôt : `.git` environ 590 Mo, site environ 466 Mo, limite de publication GitHub Pages environ 1 Go. En attente sur décision du MJ.
- Mobile 3G : LCP 2,5 s sur l'accueil.
