# Journal des versions

Resume par tranche de versions (les commits du depot portent le detail).

- v316 : nuit : le slider d intensite regle desormais la noirceur du filtre bleu (de clair a fonce) ; le rayon de lune garde une intensite fixe, toujours superpose au voile.
- v315 : envoi de monnaie atomique : une seule transaction serveur (debit, credit, journal des deux persos), anti-doublon par identifiant de requete, message envoyes uniquement apres confirmation, refus hors ligne.
- v314 : monnaies : Envoyer et le selecteur de destinataire sur la meme ligne a droite de Ajouter, selecteur reduit, ligne centree dans l encadre.
- v313 : Baton de l Assistant en rarete Rare (bleu) ; note du bloc Attunement : repos long a la table.
- v312 : meteo : lune retiree, voile bleu de la nuit divise par deux ; vision : clic droit maintenu = deplacer la map (le menu des murs et lampes reste au clic droit simple) ; attunement : liste alignee sur les fiches D&D Beyond (Croc du Gentleman, Dague d Honnetete et Baton de l Assistant demandent maintenant un attunement), etat de depart = objets attunes des fiches, chaine plus douce en bas des cartes, bloc Attunement en fin de liste Equipement.
- v311 : Liveplay : attunement (3 objets maximum). Bloc Attunement dans Equipement (personnage relie par une chaine a ses emplacements), chaine en haut a droite des objets a harmonisation, la main de pacte de Philippa toujours attunee (arsenal du Tarot sans attunement). Objet non attune : aucun pouvoir, sorts et ressources masques, arme ramenee a ses degats de base (ex. Fukuro Kaen 1d6, 1d8 a deux mains). Fukuro Kaen et le filet de Jane passent en harmonisation.
- v310 : Liveplay : envoi de monnaie entre joueurs (selecteur du destinataire dans le bloc Monnaies, debit chez l envoyeur, credit chez le destinataire, trace au journal des deux) ; bloc Monnaies compact et centre.
- v309 : meteo soleil : section Nuit au slider (Matin, Midi, Soir, Nuit) ; le soir se refroidit en lune, voile bleu nuit progressif, croissant tres flou qui monte puis reste en haut ; chaque lampe du dessin de la map perce le voile avec un fondu doux et un halo chaud qui ondule lentement.
- v308 : carte de Tzakar (temple du Jaguar de Balam) ajoutee a la fiche Tzakar et a la liste des cartes du VTT.
- v307 : plus de bouton rouge a croix sur les zones posees par un joueur ; suppression par clic droit (ou touche Suppr).
- v306 : balance de Philippa 20 % plus grande.
- v305 : balance de Philippa remontee de 25 % de sa hauteur pour mieux la voir au-dessus du token.
- v304 : balance de Philippa 25 % plus grande (5/8 de l emprise de l anneau).
- v303 : balance de Philippa deux fois plus petite.
- v302 : Silence en effets de vent ; plus de croix de suppression sur les invocations (clic droit, Supprimer) ; balance de Philippa nettement plus petite (dans l emprise de l anneau) et derriere le token.
- v301 : balance de Philippa derriere l anneau des sorts necrotiques (plateaux desequilibres qui reviennent d aplomb au claquage, polygones tres floues, vert de reference) ; Riposte infernale (Hellish Rebuke) passe en necrotique ; le joueur peut supprimer ses invocations, clones et personnages secondaires (bouton, Suppr, menu) ; mode clair et reglages supprimes (le Codex reste en mode sombre), l interrupteur Joueur / MJ est a droite du champ de recherche ; Ahalkun la Preneuse ajoutee a la galerie du Balam Kaal avec une image plus nette.
- v300 : symboles elementaires qui disparaissent plus vite ; Vent en bandes d air translucides floutees (comme les zones de vent) ; Eau en bulles translucides sans gouttes ; Foudre : de vrais eclairs qui partent de l anneau, sans icones ; Tonnerre en souffle explosif (onde pleine, pointes de choc, etincelles) ; zones de vent environ 30 % plus transparentes.
- v299 : anneau de lancement plus nerveux : animation raccourcie d une seconde (2,1 s), contraction a la corde d arc (resistance, vibration et tremblement croissants, claquage), explosion rapide et desintegration plus vite ; texture animee existante en surimpression au claquage ; Lumiere dansante pose une zone carree de 20 ft en Magie (Lumiere et Feu follet stellaire passent en Magie) ; necrotique : esprit et eclat au lieu du crane ; Terre en debris flous aux teintes du reste ; Poison en mouches realistes ; Glace en flocons et quelques glacons sans piques ; correction de la fiche pleine d une carte qui rechargeait tout le Codex dans l overlay.
- v298 : le joueur peut supprimer la zone qu il a posee (bouton, touche Suppr, menu contextuel) en plus de la deplacer ; Tonnerre en violet avec ondes de choc ; petales Rose affines (petale fin et losange) ; pouvoirs d armes a charges : Ruin en tonnerre, Omen en foudre, Fukuro Kaen en feu, avec l anneau de lancement a l utilisation des charges de Ruin.
- v297 : anneau de lancement recale sur la planche de reference : explosion contenue (ecart final 3 fois l ecart de depart, plafonne a 0,6 rayon de token, au lieu de 3 fois le rayon), anneau plus epais, symboles qui grossissent en s ecartant.
- v296 : Mandat des Dunes Ardentes corrige : cylindre de 20 ft de diametre (fiche, glossaire et zone de 20 ft).
- v295 : animation de lancement refaite pour tous les sorts : anneau de la taille de l anneau d initiative, couleur de l element (15 elements dont Acide et Tonnerre), qui se contracte en luttant, claque sur le token, explose a 3 fois son rayon et se desintegre, avec symboles flottants et effet propres a chaque element (table sort vers element dans assets/spellfx.js). L animation de soin se declenche desormais sur tout token dont les PV reels augmentent (sort, repos, saisie manuelle, invocation, allie), pas sur le lanceur. Les zones s empilent par ordre d apparition. Mandat des Dunes Ardentes : zone de feu 40 ft pendant 10 rounds ; Tempete de glace 2 rounds.
- v294 : zones de sorts limitees aux sorts qui laissent une trace au sol d un tour a l autre (concentration ou duree), 39 sorts ; sorts instantanes (Fireball, Thunderwave, Shatter...) sans zone. Nouvel element Vent en trois formes (Cercle, Carre, Mur), ajoute au choix d aura. Animation de soin au-dessus du token. Zones de concentration retirees a la fin de la concentration, zones a duree retirees a l expiration.
- v293 : effets de sorts. Animation de lancement par-dessus le token en vue du dessus (soin vert avec etincelles et croix, vue par toute la table) et zones posees automatiquement au centre de la map (forme, taille et element selon le sort), que le joueur deplace ensuite. Tables dans assets/spellfx.js, test dans tests/e2e/spellfx.py.
- v292 : course mount/unmount de Liveplay corrigee (garde d annulation, client Supabase reutilise, 0 canal orphelin), banc d essai navigateur versionne dans tests/e2e, README mis a jour.
- v289 a v291 : auras Magie, Foudre, Terre, Poison en 640 px, config Supabase legere (data/live-light.json, a regenerer avec tools/build_live_light.py apres toute modification de data/liveplay.json), iframes Liveplay sans chargement de la base du Codex, zones tactiles invisibles.
- v287 et v288 : nettoyage (fonctions et CSS morts, variantes d image legeres, correctif largeur Liveplay mobile).
- v280 a v286 : tokens fournis, alignement vert/orange/rouge, menu token en volets, auras mesurees depuis le bord du token (640 px), anneau du tour a distance constante a l'ecran, tableau de controle MJ compact (concentration entre PV temp et po), audits externe et interne.
- v260 a v279 : mobile MJ, marchands, D20 3D, pont sorts vers map, auras, tokens ronds.
- v240 a v259 : meteo, effets, persistance MJ.
- v220 a v239 : poste MJ, diffusion, VTT, theme, effets.
- v180 a v219 : objets, tarot, mobile, formes.
- v160 a v179 : fiches et audit des sorts.
- v140 a v159 : Liveplay, HUD, ressources, formes.
- v118 a v139 : Codex, resumes de parties, notes de patch joueur.
- Avant v118 : voir l'historique git et `docs/archive/`.
