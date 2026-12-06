# CODEX | Changelog UX/UI

6 décembre 2026
Branche `ux/codex-hextech`
Base `d22f8ef` (v329). Version des ressources v330.

## Atlas et navigation

- Le nom public devient **CODEX** sur le bandeau, l’accueil, les titres d’onglet et la chronique des parties. Thaldera reste le nom du monde et de la campagne.
- La sélection des continents garde les images, le contenu, l’ordre et les destinations de production. Les cartes actives gagnent une lueur dorée, avec des tracés de vévé recadrés dans la surface.
- L’en-tête conserve la recherche, le mode Joueur/MJ, les menus et toutes leurs destinations. Atlas, Explorer, Savoir, Liveplay et Scène reprennent les pictogrammes de la planche validée.
- Le pin géographique devient un losange. La destination et le nom accessible gardent leurs valeurs existantes. Sur la carte, le libellé est réservé au lieu sélectionné.
- Les styles des factions et du journal utilisent la même famille typographique. Les thèmes des factions se lisent avec des virgules.

## Cadres, typographie et mouvement

- Les couleurs de surface passent au noir bleuté. L’or et les contours d’angle droit structurent les panneaux, les cartes, les menus et les fenêtres. La page des documents adopte un fond parchemin sombre.
- Les titres partagent Source Serif 4, les contrôles et les données de jeu partagent Inter. Les fallbacks locaux restent Georgia et la police système.
- Les boutons animés utilisent un vévé de 832 px en arrière-plan, recadré à la taille du contrôle. La boucle dure 272 s. Le dessin ne rétrécit pas avec le bouton. L’animation de survol est décorative et ignore les événements de souris.
- Les groupes de boutons et les icônes ont des dimensions communes par usage. Les outils de carte gardent leur point d’ancrage. Les boutons d’onglet adaptent leur défilement aux petits écrans.
- Suppression du trait décoratif de l’accueil, normalisation de l’approche des titres et boutons ciblés, remplacement des points médians et pastilles dans les métadonnées d’inventaire et des factions. Les listes, la ponctuation du contenu narratif et les données de campagne restent disponibles.
- `assets/hextech.css` reprend la responsabilité de l’ancienne feuille de palette. `assets/codex-ui.js` conserve le placement, le clavier et la fermeture du menu Savoir. Les feuilles structurelles des écrans restent nécessaires pour la navigation, la carte et les dispositions responsive.

## Liveplay

- Les onglets restent horizontaux. Les portraits de la colonne de gauche, les cadrages des vues personnage et le contenu du résumé de combat conservent leurs dispositions de production.
- Un emplacement de sort bleu a un centre à facettes et un halo animé. Tous les contrôles de ressource du récapitulatif mesurent 18 × 18 px. Les emplacements de pacte gardent le sprite d’origine. La forme sauvage garde la patte verte. Les charges d’arme comme Fukuro Kaen utilisent le cadre doré animé. Les charges d’objet utilisent un carré or avec un petit panneau intérieur, fixe. Les boutons Lancer restent textuels.
- Les PV suivent un dégradé vert à six étapes. Les PV temporaires ont leur propre dégradé bleu. Les champs chiffrés gardent le clavier numérique et la validation native, avec les flèches du navigateur masquées.
- La concentration conserve sa bulle et son bouton de fermeture. Le survol reste dans la famille violette. Les repos ont chacun leur pictogramme. Les marques de résistance existantes gardent leurs données, leurs libellés et leur couleur.
- Le tour actif est signalé en doré sur le token rond, dans l’initiative flottante et sur la mini-fiche. Le panneau MJ et l’initiative préservent leurs mécanismes d’ouverture et leur placement.

## Inventaire

- Un panneau porté affiche treize emplacements et un sac. Les emplacements équipés présentent le nom de l’objet et son illustration lorsqu’elle existe dans le dépôt. Sinon, le pictogramme de l’emplacement identifie la catégorie.
- Pendant un glisser-déposer, toutes les destinations compatibles sont marquées. La case visée grise l’objet en place et annonce Équiper ou Remplacer. Les anneaux peuvent rejoindre les deux cases. Déposer sur le sac ou double-cliquer sur un objet porté le range. Sur écran tactile ou au clavier, sélectionner l’objet puis la case fait le même échange.
- La main secondaire se verrouille pour une arme à deux mains. L’exception prévue pour les bâtons de Harfang est conservée. Les armes permanentes sont protégées. Les objets dépourvus de catégorie certaine restent accessibles par les contrôles existants.
- La chaîne réutilise l’état d’harmonisation du personnage. Les descriptions restent accessibles au survol et au focus. Les cartes d’inventaire et les cases de l’armurerie partagent la boucle de rareté. La table des marchands garde ses colonnes et affiche la teinte de rareté en dégradé. L’anneau lumineux garde une largeur constante pendant la boucle. Sa longueur et la luminosité de la teinte progressent avec la rareté.
- Les commandes existantes d’usage, de charge, d’ajout, de suppression, d’harmonisation et de filtre restent sur les cartes. Les accessoires équipables et les consommables sont séparés. Les consommables ont cinq colonnes, avec des commandes compactes sur mobile.
- L’armurerie résout la destination à partir de `eq` et `libeq`. `armorySlots` enregistre uniquement la préférence de placement des anneaux et des armes. Les cartes de Philippa continuent d’équiper leurs armes par le parcours existant. Une interaction de rangement ou de remplacement produit une sauvegarde et une entrée d’historique.

## VTT

- Les effets de lancer gardent la durée native et leur centrage sur le token. Le feu reprend sa texture source et ses flammes. Le bord du canvas s’estompe. Le tonnerre utilise la compression de l’anneau et une suite d’ondes de choc. Ténèbres utilise de la fumée noire.
- Magie, Nécrotique, Radiant, Rose et Terre ont une propagation du centre vers le bord. Le Nécrotique privilégie le vert. Les textures d’origine du poison et de l’eau restent en place. Le poison garde son nuage et sa nuée d’insectes.
- L’Acide et le Tonnerre sont disponibles dans le sélecteur MJ pour le cercle, le carré et le mur. L’Acide montre des grappes de petites bulles vertes qui apparaissent sur place. Les zones ont un contour de leur couleur à 40 % d’opacité et un fondu sur le bord de l’illustration. Les dimensions, la rotation et les droits des zones restent gérés par le VTT.
- Au lancement d’un sort de soin, le lanceur joue la compression puis le claquement avec les signes plus. La cible reçoit l’animation originale quand ses PV montent. Les PV temporaires ne déclenchent pas cette animation.
- Armor of Agathys utilise Glace sur Philippa. Shield utilise Ténèbres sur Jane. Les deux couronnes reprennent un écart visuel de 8 px autour du token. Les déclencheurs, l’expiration et le retrait sur consommation des PV temporaires restent ceux du jeu. La Balance native de Philippa reste derrière l’anneau. Aucune animation n’a été ajoutée aux transformations de Harfang.

## Contrôles de livraison

- Tests statiques des routes, du Safari mobile, de la publication des PNJ et des liens et sources des documents.
- Captures Chrome des routes, des menus, des vues Liveplay, du poste MJ et du VTT en bureau et mobile. Les tests fonctionnels navigateur utilisent des données simulées.
- Banc VTT pour les éléments, les timings, les dimensions, le soin reçu, les PV temporaires, la concentration, les permissions et la suppression ou expiration des zones.
- Contrôles armurerie sur le glisser-déposer, les anneaux, le retour au sac et l’alignement des ressources. Les largeurs 320, 390, 820 et 1 440 px sont exercées en Chrome.
- La vérification sur Safari iPhone et iPad physiques, les opérations en temps réel sur un environnement partagé et la validation visuelle de chaque fiche de contenu restent distinctes du banc local.


### Résultats

- 57 captures en Chrome et 16 vues Liveplay contrôlées sans débordement horizontal. Les emplacements de ressources mesurés sont carrés. Hauteurs et largeurs mesurées sur la navigation à 320, 375, 820, 1 024 et 1 440 px et dans la Présentation MJ. La passe à 320 px a conduit à fixer la hauteur des boutons de navigation mobile à 44 px.
- Course Liveplay avec 800 ms de latence simulée. Zéro erreur JavaScript, deux clients et trois canaux actifs.
- Stress VTT sur 60 secondes avec 40 tokens, 20 murs et 8 auras. 59,5 FPS au cinquième centile, 0,8 Mo de croissance du tas et zéro erreur. Les chiffres caractérisent ce scénario local.
- 843 fiches valides, 45 ensembles de documents et 940 références visuelles contrôlées. Aucune source visuelle référencée manquante ou illisible. Les points cartographiques et les portraits basse définition remontés par l’audit de contenu restent des sujets éditoriaux.

## Deuxième passe Hextech | v332

Base du health check et de l’inventaire v331 conservée. La seconde passe ajoute des angles gravés et des bordures métalliques aux panneaux de scène, de Vision, de contrôle MJ et aux fiches. Les fenêtres, l’armurerie, le lecteur et les marchands reprennent la même finition.

| Capture signalée | Correction |
| --- | --- |
| 1 · Poste MJ | Commandes de présentation, recherche, import, liste, musique et ouverture de fiche en géométrie carrée. Cartes MJ compactes, sans espace distribué artificiellement entre les PV et l’équipement. Ressources sur des lignes à départ commun. |
| 2 · Vision | Cadre gravé, cinq commandes équilibrées en deux lignes et compteur aligné. |
| 3 et 4 · VTT | D20 en métal sombre et or chaud. Ping ambre, centre et anneaux accordés. Trajectoires et déclencheurs conservés. |
| 5 · Fiche pliée | Modules encadrés, icônes de santé redessinées, commandes égales et ressources alignées à gauche. |
| 6 et 7 · Fiche pleine | Cases de statistiques homogènes, noms de ressources multilignes et Annuler avec pictogramme et libellé séparé. |
| 8 · Inventaire | Cartes d’objet avec emblème à gauche, coins métalliques, fond de rareté, panneau de commandes et grille de cinq consommables. |

Le banc navigateur couvre les dimensions et pictogrammes de santé, l’alignement des ressources, l’état rose animé de Philippa, le panneau Vision, le ping et le D20. Le test d’armurerie v331 conserve l’emplacement Dague et les opérations existantes. Les tests utilisent des données simulées.

## Finitions demandées | v333

- Présentation sans libellé coupé et listes d’assets et de pistes sans encadrement individuel.
- Cadres gravés conservés sur les cartes des personnages.
- Initiative avec commandes alignées à gauche et tour actif marqué par un fond translucide et un losange. Déplacement à la souris, au toucher ou aux flèches depuis l’en-tête. Les positions Joueur et MJ restent propres à l’appareil.
- Recharge dans une colonne à droite du compteur. Vévé teinté sur les commandes animées rouges, vertes et bleues.
- Cartes d’objet avec titre et rareté à droite de l’emblème, statut espacé et teinte de rareté sur Équipé.
- Équipement porté en silhouette et harmonisation sur un cadre unique avec trois emplacements.
- Mini-fiche avec marge autour des coins gravés et commandes de santé communes à la fiche pleine.
