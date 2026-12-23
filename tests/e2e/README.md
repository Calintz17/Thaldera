# Banc d'essai navigateur

Prerequis : `pip install playwright pillow`, Chrome installe (variable `CHROME`, defaut `/usr/bin/google-chrome`). Supabase est simule (`sbstub.js`), aucune ecriture en production. Chaque script lance son propre serveur local (gzip, cache 600 s).

| Script | Role | Attendu |
|---|---|---|
| `regression.py <dossier>` | Captures d'ecrans de reference (bureau et mobile, sombre et clair, Codex, Liveplay, overlays, menus, MJ, VTT), animations gelees, hasard fixe | a faire avant et apres un changement |
| `diff.py <avant> <apres> [seuil]` | Compare deux dossiers de captures pixel a pixel | 0 ecart hors changement voulu |
| `race_liveplay.py [delai_ms]` | 20 allers-retours Liveplay et Codex avec latence sur les JSON | 0 exception, 2 clients, 3 canaux actifs |
| `stress_vtt.py [duree_s]` | 40 tokens, 20 murs, 8 auras, pluie, D20, glisser-deposer, zoom ; FPS, tas JS, noeuds DOM | p5 FPS >= 30, croissance du tas < 20 Mo |
| `spellfx.py [dossier]` | Anneau de lancement (element, taille, au-dessus du token), soin declenche par les PV, zones de sorts (forme, taille, element, centre, remplacement, concentration, rounds, empilement), droits du joueur sur sa zone | tout OK |
| `tablet.py [dossier]` | iPad portrait et paysage, tactile : debordements sur l'accueil et les fiches, bouton Lancer, detail d'un sort | 0 debordement, cible >= 36 px |
| `tablet_vtt.py [dossier]` | iPad, table de jeu cote joueur : token et carte deplacables au doigt, effet de sort, meteo, boutons d'outils | tout OK |
| `message.py <dossier>` | Message MJ vers joueur : popup centré avec croix rouge, ciblage par fiche, message fermé non réaffiché, texte brut, envoi depuis le poste MJ | tout OK |
| `waiting.py <dossier>` | Mini-jeu Waiting : bouton réservé aux joueurs connectés et au MJ, fenêtre hextech avec croix, décompte 3-2-1-RUN, saut, collision, score par obstacle, top 3, envoi du score, Échap, mobile, scores d'un autre joueur reçus en direct sans ouvrir de scène | tout OK |
| `fullscreen.py <dossier>` | Scène en plein écran : bouton hextech en bas à droite (légende ou carte), vrai plein écran, fiche et menus masqués, image sur tout l’écran, timer visible, plein écran conservé quand la scène est arrêtée puis relancée, sortie par le bouton, mobile | tout OK |
| `mobile_mj.py <dossier>` | Poste MJ sur téléphone (portrait et paysage) : en-tête compact, panneaux Présentation, Musique et Personnages entiers, listes qui défilent, menus du haut dans l’écran, aucun débordement | tout OK |
| `cartes.py <dossier>` | Maps intégrées : la carte Uruzal, Rituel du serpent, est listée dans Map, le fichier est servi et la carte se charge dans le VTT | tout OK |
| `tablet_scene.py <dossier>` | Scène joueur sur iPad : plein écran sans chevauchement avec la musique, accessible fiche dépliée | tout OK |
| `checkroll.py <dossier>` | Jets cliquables : calcul, Talent fiable, Langue d'argent, avantage et désavantage, animation, lecture sur la scène | tout OK |
| `kpi.py <etiquette> <url>` | Requetes, poids transfere par type, LCP, tas, noeuds (accueil, Liveplay, mobile 3G) | comparer deux versions |

Seuils de `stress_vtt.py` proposes, pas contractuels. Limites : Chrome headless local, pas de test iOS, pas de multi-clients reels (voir `audit/AUDIT_V400.md`).
