/* Effets de sorts du VTT : animation de lancement (vue du dessus) et zones automatiques.
   - SpellFX.play(canvas, {k, e}, done) : joue une animation courte par-dessus un token.
   - SpellFX.kindOf(o) : animation a jouer pour un sort lance (o = {en, heal}), ou null.
   - SpellFX.zoneOf(en) : zone a poser sur la map pour un sort (forme, taille, element), ou null.
   Les tableaux PAL, ZONES et HEAL ci-dessous sont les seuls endroits a modifier pour ajouter un sort. */
(function () {
  'use strict';

  /* palettes par element : [coeur clair, milieu, profond, accent] */
  var PAL = {
    Soin: ['#eaffec', '#5dff8a', '#12a84a', '#9dffea'],
    Feu: ['#fff1c9', '#ff9a3c', '#c2330c', '#ffd36b'],
    Foudre: ['#f2fbff', '#7fd0ff', '#2b6bff', '#fff27a'],
    Glace: ['#f0ffff', '#8fe6ff', '#2a8ad0', '#d6f6ff'],
    Magie: ['#f6eaff', '#b98cff', '#5b2bd0', '#ffd0ff'],
    Necro: ['#f1ffe6', '#8fd05d', '#3a1f66', '#c58cff'],
    Poison: ['#eaf5c0', '#8fb52a', '#3a5210', '#cde86a'],
    Acide: ['#f6ffd6', '#a8ff1a', '#2d8a00', '#e6ff4d'],
    Tonnerre: ['#f2edff', '#8f6bff', '#33198f', '#d2c4ff'],
    Radiant: ['#fffbe0', '#ffe27a', '#d19a1a', '#ffffff'],
    Rose: ['#fff0f6', '#ff8fc0', '#c02a73', '#ffd0e6'],
    Tenebres: ['#e8dcff', '#7a4fd0', '#1b0f33', '#b58cff'],
    Terre: ['#f4f0d8', '#a3b556', '#4d5a1e', '#d8c479'],
    Eau: ['#eafcff', '#5cc8ff', '#1a5fb0', '#b8f0ff'],
    Vent: ['#ffffff', '#c8f2f0', '#5aa8b0', '#e8fffb']
  };

  /* sorts de soin : animation verte avec des "+" (les sorts qui ont un soin chiffre dans la fiche en font aussi partie) */
  var HEAL = { 'Healing Word': 1, 'Mass Healing Word': 1, 'Cure Wounds': 1, 'Mass Cure Wounds': 1, 'Heal': 1 };

  /* zones posees au centre de la map pour les sorts qui laissent une trace au sol, encore pertinente au tour suivant
     (concentration, terrain difficile, mur, nuage). Les sorts instantanes sans residu (Fireball...) n'en ont pas.
     s : c cercle, q carre, m mur ou ligne. d : diametre du cercle ou cote du carre en ft.
     l et t : longueur et epaisseur en ft pour un mur ou une ligne. el : element (voir PAL).
     cc : 1 si le sort demande de la concentration (la zone disparait avec elle), sinon elle expire seule apres m minutes (5 par defaut).
     r : duree en rounds (prioritaire sur m quand le combat est lance, m sert sinon). */
  var ZONES = {
    /* magie : lumieres */
    'Dancing Lights': { s: 'q', d: 20, el: 'Magie', cc: 1 },
    /* feu */
    'Mandate of the Blazing Dunes': { s: 'c', d: 20, el: 'Feu', r: 10, m: 10 },
    'Flaming Sphere': { s: 'c', d: 5, el: 'Feu', cc: 1 },
    'Create Bonfire': { s: 'q', d: 5, el: 'Feu', cc: 1 },
    'Wall of Fire': { s: 'm', l: 60, t: 5, el: 'Feu', cc: 1 },
    /* foudre */
    'Call Lightning': { s: 'c', d: 10, el: 'Foudre', cc: 1 },
    /* glace */
    'Sleet Storm': { s: 'c', d: 40, el: 'Glace', cc: 1 },
    'Ice Storm': { s: 'c', d: 40, el: 'Glace', r: 2, m: 3 },
    /* radiant */
    'Moonbeam': { s: 'c', d: 10, el: 'Radiant', cc: 1 },
    'Sunbeam': { s: 'm', l: 60, t: 5, el: 'Radiant', cc: 1 },
    'Daylight': { s: 'c', d: 120, el: 'Radiant', m: 60 },
    /* tenebres */
    'Darkness': { s: 'c', d: 30, el: 'Tenebres', cc: 1 },
    /* eau */
    'Wall of Water': { s: 'm', l: 30, t: 5, el: 'Eau', cc: 1 },
    'Maelstrom': { s: 'c', d: 60, el: 'Eau', cc: 1 },
    'Watery Sphere': { s: 'c', d: 10, el: 'Eau', cc: 1 },
    'Control Water': { s: 'q', d: 100, el: 'Eau', cc: 1 },
    /* vent */
    'Fog Cloud': { s: 'c', d: 40, el: 'Vent', cc: 1 },
    'Wind Wall': { s: 'm', l: 50, t: 5, el: 'Vent', cc: 1 },
    'Control Winds': { s: 'q', d: 100, el: 'Vent', cc: 1 },
    /* terre et nature */
    'Dust Devil': { s: 'c', d: 5, el: 'Terre', cc: 1 },
    'Erupting Earth': { s: 'q', d: 20, el: 'Terre', m: 30 },
    "Maximilian's Earthen Grasp": { s: 'q', d: 5, el: 'Terre', cc: 1 },
    'Wall of Stone': { s: 'm', l: 60, t: 5, el: 'Terre', cc: 1 },
    'Entangle': { s: 'q', d: 20, el: 'Terre', cc: 1 },
    'Spike Growth': { s: 'c', d: 40, el: 'Terre', cc: 1 },
    'Wall of Thorns': { s: 'm', l: 60, t: 5, el: 'Terre', cc: 1 },
    'Grease': { s: 'q', d: 10, el: 'Terre' },
    'Transmute Rock': { s: 'q', d: 40, el: 'Terre', m: 60 },
    'Move Earth': { s: 'q', d: 40, el: 'Terre', cc: 1 },
    /* poison */
    'Insect Plague': { s: 'c', d: 40, el: 'Poison', cc: 1 },
    /* magie, controle et illusions */
    'Silence': { s: 'c', d: 40, el: 'Vent', cc: 1 },
    'Calm Emotions': { s: 'c', d: 40, el: 'Magie', cc: 1 },
    'Zone of Truth': { s: 'c', d: 30, el: 'Magie', m: 10 },
    'Confusion': { s: 'c', d: 20, el: 'Magie', cc: 1 },
    'Hypnotic Pattern': { s: 'q', d: 30, el: 'Magie', cc: 1 },
    'Faerie Fire': { s: 'q', d: 20, el: 'Magie', cc: 1 },
    'Magic Circle': { s: 'c', d: 20, el: 'Magie', m: 60 },
    'Web': { s: 'q', d: 20, el: 'Magie', cc: 1 },
    'Silent Image': { s: 'q', d: 15, el: 'Magie', cc: 1 },
    'Major Image': { s: 'q', d: 20, el: 'Magie', cc: 1 },
    'Phantasmal Force': { s: 'q', d: 10, el: 'Magie', cc: 1 }
  };

  function elemOf(o) {
    if (!o) return 'Magie';
    if (o.heal || HEAL[o.en]) return 'Soin';
    return EL[o.en] || EL[o.n] || 'Magie';
  }
  /* animation de lancement : un anneau de la couleur de l'element, pour tous les sorts */
  function kindOf(o) { return o ? { k: 'cast', e: elemOf(o) } : null; }
  function zoneOf(en) { return ZONES[en] || null; }

  /* ---------- moteur de particules ---------- */
  var TAU = Math.PI * 2;
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var easeOut = function (x) { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); };
  /* enveloppe : monte pendant fi, descend pendant fo (parts de la vie, de 0 a 1) */
  var env = function (u, fi, fo) { return u < 0 || u > 1 ? 0 : u < fi ? u / fi : u > 1 - fo ? (1 - u) / fo : 1; };
  var rgba = function (hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + clamp(a, 0, 1).toFixed(3) + ')'; };

  function glow(c, x, y, r, col, a) {
    if (a <= 0.004 || r <= 0) return;
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(0.45, rgba(col, a * 0.35)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  /* etoile a quatre branches, comme les etincelles des animations de reference */
  function star(c, x, y, s, rot, col, hot, a) {
    if (a <= 0.004) return;
    glow(c, x, y, s * 1.7, col, a * 0.55);
    c.save(); c.translate(x, y); c.rotate(rot);
    var k = 0.13;
    c.beginPath(); c.moveTo(0, -s); c.lineTo(s * k, -s * k); c.lineTo(s, 0); c.lineTo(s * k, s * k); c.lineTo(0, s); c.lineTo(-s * k, s * k); c.lineTo(-s, 0); c.lineTo(-s * k, -s * k); c.closePath();
    c.fillStyle = rgba(col, a); c.fill();
    c.beginPath(); c.arc(0, 0, s * 0.2, 0, TAU); c.fillStyle = rgba(hot, a); c.fill();
    c.restore();
  }
  /* "+" arrondi avec contour lumineux, comme la croix du second exemple */
  function plus(c, x, y, s, rot, edge, hot, a) {
    if (a <= 0.004) return;
    glow(c, x, y, s * 1.5, edge, a * 0.4);
    c.save(); c.translate(x, y); c.rotate(rot); c.lineCap = 'round';
    var w = s * 0.38;
    c.strokeStyle = rgba(edge, a); c.lineWidth = w + s * 0.2;
    c.beginPath(); c.moveTo(-s * 0.5, 0); c.lineTo(s * 0.5, 0); c.moveTo(0, -s * 0.5); c.lineTo(0, s * 0.5); c.stroke();
    c.strokeStyle = rgba(hot, a); c.lineWidth = w * 0.62;
    c.beginPath(); c.moveTo(-s * 0.5, 0); c.lineTo(s * 0.5, 0); c.moveTo(0, -s * 0.5); c.lineTo(0, s * 0.5); c.stroke();
    c.restore();
  }

  /* animation de soin vue du dessus : anneau qui s'ouvre, halo, etincelles en spirale, "+" qui montent vers la camera */
  function healScene(pal, N, seed) {
    var R = N / 2, r = rng(seed), T = 2.3, i;
    var core = pal[0], mid = pal[1], deep = pal[2], acc = pal[3];
    var sparks = [], pluses = [], rays = [];
    for (i = 0; i < 64; i++) {
      var a = r() * TAU, rho = (0.05 + r() * 0.32) * R;
      sparks.push({ tb: 0.04 + r() * 0.95, life: 0.8 + r() * 0.8, a: a, rho: rho, v: (0.18 + r() * 0.34) * R, sw: (r() - 0.5) * 0.9, s: (0.022 + r() * 0.04) * N, ph: r() * TAU, hot: r() < 0.35 });
    }
    for (i = 0; i < 9; i++) {
      var b = i / 9 * TAU + (r() - 0.5) * 0.4, rr = (0.24 + r() * 0.2) * R;
      pluses.push({ tb: 0.1 + i / 9 * 0.95, life: 1.2 + r() * 0.3, a: b, rho: rr, v: (0.08 + r() * 0.1) * R, s0: (0.036 + r() * 0.014) * N, rot: (r() - 0.5) * 0.4, alt: r() < 0.4 });
    }
    for (i = 0; i < 8; i++) rays.push({ tb: 0.05 + r() * 0.6, life: 0.4 + r() * 0.25, a: r() * TAU, rho: (0.12 + r() * 0.18) * R, len: (0.06 + r() * 0.08) * R, v: (0.25 + r() * 0.25) * R });

    return {
      T: T,
      draw: function (c, t) {
        var k, p, u, x, y, e;
        c.clearRect(0, 0, N, N);
        c.globalCompositeOperation = 'lighter';
        /* halo au sol qui enveloppe le token */
        var g = env(t / T, 0.12, 0.55);
        glow(c, R, R, R * (0.52 + 0.06 * Math.sin(t * 5)), deep, 0.55 * g);
        glow(c, R, R, R * 0.34, mid, 0.5 * env((t - 0.05) / 1.3, 0.2, 0.7));
        /* flash central */
        glow(c, R, R, R * (0.2 + 0.2 * easeOut(t / 0.5)), core, 0.85 * env((t - 0.08) / 0.9, 0.18, 0.82));
        /* cercle runique fin qui tourne lentement */
        var ru = env(t / 1.6, 0.18, 0.6);
        if (ru > 0.01) {
          c.save(); c.translate(R, R); c.rotate(t * 0.9);
          c.strokeStyle = rgba(acc, 0.55 * ru); c.lineWidth = N * 0.004;
          c.beginPath(); c.arc(0, 0, R * 0.46, 0, TAU); c.stroke();
          c.lineWidth = N * 0.008; c.strokeStyle = rgba(mid, 0.7 * ru);
          for (k = 0; k < 24; k++) { var q = k / 24 * TAU; c.beginPath(); c.moveTo(Math.cos(q) * R * 0.46, Math.sin(q) * R * 0.46); c.lineTo(Math.cos(q) * R * 0.5, Math.sin(q) * R * 0.5); c.stroke(); }
          c.restore();
        }
        /* deux anneaux d'onde qui s'ouvrent depuis le token */
        [0, 0.28].forEach(function (d0, n) {
          u = (t - d0) / 0.8; if (u < 0 || u > 1) return;
          e = easeOut(u); var rad = R * (0.16 + 0.4 * e), al = Math.pow(1 - u, 1.6) * (n ? 0.55 : 0.9);
          c.strokeStyle = rgba(n ? acc : mid, al); c.lineWidth = N * (0.016 * (1 - u) + 0.004);
          c.beginPath(); c.arc(R, R, rad, 0, TAU); c.stroke();
          c.strokeStyle = rgba(core, al * 0.8); c.lineWidth = N * 0.004; c.beginPath(); c.arc(R, R, rad, 0, TAU); c.stroke();
        });
        /* traits de lumiere qui partent du centre */
        for (k = 0; k < rays.length; k++) {
          p = rays[k]; u = (t - p.tb) / p.life; if (u < 0 || u > 1) continue;
          var d1 = p.rho + p.v * easeOut(u) * 0.6, d2 = d1 + p.len * (1 - u * 0.6), al2 = env(u, 0.1, 0.7) * 0.7;
          c.strokeStyle = rgba(acc, al2 * 0.8); c.lineWidth = N * 0.0035; c.lineCap = 'round';
          c.beginPath(); c.moveTo(R + Math.cos(p.a) * d1, R + Math.sin(p.a) * d1); c.lineTo(R + Math.cos(p.a) * d2, R + Math.sin(p.a) * d2); c.stroke();
        }
        /* etincelles en etoile : jaillissent, tournent doucement et scintillent */
        for (k = 0; k < sparks.length; k++) {
          p = sparks[k]; u = (t - p.tb) / p.life; if (u < 0 || u > 1) continue;
          var dist = p.rho + p.v * easeOut(u) * 0.85, ang = p.a + p.sw * u;
          x = R + Math.cos(ang) * dist; y = R + Math.sin(ang) * dist;
          var tw = 0.65 + 0.35 * Math.sin(t * 14 + p.ph), sz = p.s * (0.55 + 0.6 * Math.sin(Math.min(1, u * 1.3) * Math.PI)) * (0.8 + 0.2 * tw);
          star(c, x, y, sz, p.ph * 0.2 + t * 0.5, p.hot ? core : mid, core, env(u, 0.12, 0.5) * tw);
        }
        /* croix de soin : grossissent comme si elles montaient vers la camera (dessinees nettes, sans addition qui les delave) */
        c.globalCompositeOperation = 'source-over';
        for (k = 0; k < pluses.length; k++) {
          p = pluses[k]; u = (t - p.tb) / p.life; if (u < 0 || u > 1) continue;
          var d3 = p.rho + p.v * easeOut(u), sc = 0.45 + 1.15 * easeOut(u);
          plus(c, R + Math.cos(p.a) * d3, R + Math.sin(p.a) * d3, p.s0 * sc, p.rot, p.alt ? acc : mid, core, env(u, 0.18, 0.5));
        }
      }
    };
  }

  /* ---------- table sort -> element (animation de lancement). Tout ce qui n'est pas liste est Magie. ---------- */
  var EL = {};
  [
    ['Soin', ['Healing Word', 'Mass Healing Word', 'Cure Wounds', 'Mass Cure Wounds', 'Heal', 'Aid', 'Aura of Vitality', 'Goodberry', 'Revivify', 'Greater Restoration', 'Lesser Restoration', 'Spare the Dying', "Heroes' Feast"]],
    ['Feu', ['Heat Metal', 'Pyrotechnics', 'Control Flames', 'Fire Bolt', 'Burning Hands', "Aganazzar's Scorcher", 'Continual Flame', "Dragon's Breath", 'Flaming Sphere', 'Scorching Ray', 'Flame Blade', 'Fireball', 'Fire Shield', 'Wall of Fire', 'Flame Strike', 'Produce Flame', 'Flame Arrows', 'Investiture of Flame', 'Create Bonfire', 'Mandate of the Blazing Dunes', 'Conjure Minor Elementals', 'Summon Elemental', 'Conjure Elemental']],
    ['Glace', ['Armor of Agathys', 'Frostbite', 'Ray of Frost', 'Ice Knife', "Snilloc's Snowball Swarm", 'Ice Storm', 'Cone of Cold', 'Sleet Storm', 'Investiture of Ice']],
    ['Foudre', ['Shocking Grasp', 'Call Lightning', 'Lightning Bolt', 'Omen, Forme 1 : ruée', 'Omen, Forme 2 : ligne', 'Omen, Forme 3 : combo']],
    ['Tonnerre', ['Thunderwave', 'Shatter', 'Thunderclap', 'Booming Blade', 'Ichi No Kata, Raimei Senkoku : Sentence', 'Ni No Kata, Raimei Kirameki : Fallen Star', 'San No Kata, Arashi Soten Ryodan Tachi : Splitting Heaven']],
    ['Acide', ['Acid Splash', "Melf's Acid Arrow"]],
    ['Poison', ['Poison Spray', 'Ray of Sickness', 'Contagion', 'Insect Plague', 'Giant Insect']],
    ['Necro', ['Hellish Rebuke', 'Toll the Dead', 'Hex', 'Bestow Curse', 'Vampiric Touch', 'Blight', 'Chill Touch', 'Gentle Repose', 'Feign Death', 'False Life', 'Couronnement du Repos Noir', 'Procession de la Tombe', 'Orbite Brisée', 'Gravité Funèbre', 'Effondrement du Monde', 'Memory of the Flesh', 'Veil Shield, Quiet Passing', 'Déni par la Garde', 'Acceptance', "Threshold's Mercy", 'Weight of Eternity', 'Forced Balance']],
    ['Radiant', ['Branding Smite', 'Moonbeam', 'Sunbeam', 'Daylight', 'Fount of Moonlight', 'Protection from Evil and Good']],
    ['Rose', ['Vicious Mockery', 'Mind Sliver', 'Dissonant Whispers', 'Mind Spike', 'Phantasmal Force', 'Phantasmal Killer', 'Staggering Smite', 'Detect Thoughts', 'Charm Person', 'Charm Monster', 'Suggestion', 'Enthrall', 'Command', 'Dominate Beast', 'Geas', "Tasha's Hideous Laughter", 'Animal Friendship', 'Calm Emotions', 'Fear', 'Hypnotic Pattern', 'Confusion', 'Heroism', 'Bane', 'Sleep', 'Hold Person']],
    ['Terre', ['Earth Tremor', 'Mold Earth', 'Grease', "Maximilian's Earthen Grasp", 'Entangle', 'Spike Growth', 'Meld into Stone', 'Plant Growth', 'Stone Shape', 'Move Earth', 'Wall of Thorns', 'Shillelagh', 'Transmute Rock', 'Bones of the Earth', 'Investiture of Stone', 'Wall of Stone', 'Dust Devil', 'Erupting Earth', 'Earthbind', 'Magic Stone', 'Stoneskin', 'Barkskin', 'Druidcraft', 'Speak with Plants', 'Transport via Plants', 'Tree Stride', 'Grasping Vine', 'Awaken', 'Beast Bond', 'Commune with Nature', 'Conjure Animals', 'Conjure Woodland Beings', 'Summon Fey', 'Summon Beast', 'Animal Messenger', 'Speak with Animals', 'Locate Animals or Plants', 'Pass without Trace', 'Reincarnate', 'Conjure Fey', 'Beast Sense', 'Flesh to Stone']],
    ['Vent', ['Silence', 'Gust', 'Gust of Wind', 'Fog Cloud', 'Wind Wall', 'Control Winds', 'Freedom of the Winds', 'Investiture of Wind', 'Warding Wind', 'Wind Walk', 'Gaseous Form', 'Fly', 'Feather Fall', 'Levitate']],
    ['Eau', ['Create or Destroy Water', 'Shape Water', 'Tidal Wave', 'Wall of Water', 'Water Breathing', 'Water Walk', 'Control Water', 'Watery Sphere', 'Maelstrom']],
    ['Tenebres', ['Darkness', 'Summon Shadowspawn', 'Shadow Double', 'Shadow of Moil', 'Blindness/Deafness', 'Darkvision']]
  ].forEach(function (g) { g[1].forEach(function (n) { EL[n] = g[0]; }); });

  /* symboles flottants et effet d'accompagnement par element
     fx : rays, embers, arcs, shock, frost, ripples, streaks, dust, mist, smoke, orbit */
  var CFG = {
    Soin: { sym: ['plus'], fx: 'rays' },
    Radiant: { sym: ['cross'], fx: 'rays' },
    Feu: { sym: ['flame'], fx: 'embers' },
    Foudre: { sym: [], fx: 'arcs' },
    Tonnerre: { sym: [], fx: 'blast' },
    Glace: { sym: ['flake', 'flake', 'icicle'], fx: 'frost' },
    Eau: { sym: ['bubble'], fx: 'ripples' },
    Vent: { sym: ['gust'], fx: 'airband' },
    Terre: { sym: ['leaf', 'frag'], fx: 'dust' },
    Poison: { sym: ['fly'], fx: 'mist', buzz: 1 },
    Acide: { sym: ['bubble', 'drop'], fx: 'mist' },
    Necro: { sym: ['wisp', 'shard'], fx: 'smoke' },
    Tenebres: { sym: ['moon'], fx: 'smoke' },
    Magie: { sym: ['star', 'rune'], fx: 'orbit' },
    Rose: { sym: ['diamond', 'petal'], fx: 'orbit' }
  };

  /* le canvas couvre le token plus CAST_SPAN fois l'ecart de depart de l'anneau (14 px a l'ecran) */
  var CAST_SPAN = 6;
  var curT = 0; /* temps courant de l'animation (battements d'ailes) */
  function withT(c, x, y, rot, fn) { c.save(); c.translate(x, y); c.rotate(rot); fn(); c.restore(); }
  function poly(c, pts, k) { c.beginPath(); for (var i = 0; i < pts.length; i++) { var x = pts[i][0] * k, y = pts[i][1] * k; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); }
  function drop(c, s, k) { c.beginPath(); c.moveTo(0, -s * k); c.bezierCurveTo(s * 0.25 * k, -s * 0.4 * k, s * 0.62 * k, s * 0.02 * k, s * 0.62 * k, s * 0.34 * k); c.bezierCurveTo(s * 0.62 * k, s * 0.78 * k, -s * 0.62 * k, s * 0.78 * k, -s * 0.62 * k, s * 0.34 * k); c.bezierCurveTo(-s * 0.62 * k, s * 0.02 * k, -s * 0.25 * k, -s * 0.4 * k, 0, -s * k); c.closePath(); }
  var SYM = {
    /* rafale : bandes d'air translucides tres floutees, comme les effets de vent */
    gust: function (c, x, y, s, rot, P, a) {
      c.save(); c.translate(x, y); c.rotate(rot); c.lineCap = 'round';
      [[0, 1, 0.5], [0.55, 0.75, 0.32], [-0.55, 0.7, 0.28]].forEach(function (b) {
        c.shadowColor = rgba(P[1], a * 0.5); c.shadowBlur = s * 0.9; c.strokeStyle = rgba(P[0], a * 0.32 * b[2] / 0.5); c.lineWidth = s * 0.34;
        c.beginPath(); c.arc(-s * 0.9 * b[1], b[0] * s, s * 1.9 * b[1], -0.55, 0.55); c.stroke();
      });
      c.restore();
    },
    /* bulle d'eau : disque translucide flou avec un reflet, sans contour dessine */
    bubble: function (c, x, y, s, rot, P, a) {
      var g = c.createRadialGradient(x - s * 0.25, y - s * 0.3, s * 0.05, x, y, s * 0.9);
      g.addColorStop(0, rgba(P[0], a * 0.7)); g.addColorStop(0.6, rgba(P[1], a * 0.22)); g.addColorStop(1, rgba(P[1], 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, s * 0.9, 0, TAU); c.fill();
      c.fillStyle = rgba(P[0], a * 0.6); c.beginPath(); c.arc(x - s * 0.28, y - s * 0.3, s * 0.12, 0, TAU); c.fill();
    },
    plus: function (c, x, y, s, rot, P, a) { plus(c, x, y, s * 1.5, rot, P[1], P[0], a); },
    star: function (c, x, y, s, rot, P, a) { star(c, x, y, s * 1.1, rot, P[1], P[0], a); },
    cross: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.5, P[1], a * 0.4);
      withT(c, x, y, rot, function () {
        var bars = function (g) { c.fillRect(-s * 0.13 - g, -s * 0.8 - g, s * 0.26 + 2 * g, s * 1.6 + 2 * g); c.fillRect(-s * 0.46 - g, -s * 0.34 - g, s * 0.92 + 2 * g, s * 0.26 + 2 * g); };
        c.fillStyle = rgba(P[1], a); bars(s * 0.08); c.fillStyle = rgba(P[0], a); bars(0);
      });
    },
    flame: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.5, P[1], a * 0.45);
      withT(c, x, y, rot, function () {
        var f = function (k) { c.beginPath(); c.moveTo(0, -s * k); c.bezierCurveTo(s * 0.2 * k, -s * 0.55 * k, s * 0.75 * k, -s * 0.3 * k, s * 0.62 * k, s * 0.25 * k); c.bezierCurveTo(s * 0.5 * k, s * 0.72 * k, -s * 0.5 * k, s * 0.72 * k, -s * 0.62 * k, s * 0.25 * k); c.bezierCurveTo(-s * 0.7 * k, -s * 0.05 * k, -s * 0.35 * k, -s * 0.2 * k, -s * 0.3 * k, -s * 0.55 * k); c.bezierCurveTo(-s * 0.15 * k, -s * 0.35 * k, -s * 0.05 * k, -s * 0.5 * k, 0, -s * k); c.closePath(); c.fill(); };
        c.fillStyle = rgba(P[2], a); f(1.12); c.fillStyle = rgba(P[1], a); f(1); c.save(); c.translate(0, s * 0.2); c.fillStyle = rgba(P[0], a); f(0.5); c.restore();
      });
    },
    bolt: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.5, P[1], a * 0.45);
      withT(c, x, y, rot, function () {
        var pts = [[0.2, -1], [-0.5, 0.1], [-0.05, 0.1], [-0.25, 1], [0.5, -0.2], [0.08, -0.2]];
        poly(c, pts, s * 1.05); c.fillStyle = rgba(P[1], a); c.fill(); c.lineWidth = s * 0.14; c.lineJoin = 'round'; c.strokeStyle = rgba(P[0], a); c.stroke();
      });
    },
    wave: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.3, P[1], a * 0.3);
      withT(c, x, y, rot, function () {
        c.lineCap = 'round';
        [0.4, 0.75, 1.1].forEach(function (k, i) { c.strokeStyle = rgba(i ? P[1] : P[0], a * (1 - i * 0.2)); c.lineWidth = s * 0.17; c.beginPath(); c.arc(-s * 0.5, 0, s * k, -0.75, 0.75); c.stroke(); });
        c.fillStyle = rgba(P[0], a); c.beginPath(); c.arc(-s * 0.5, 0, s * 0.14, 0, TAU); c.fill();
      });
    },
    flake: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.4, P[1], a * 0.4);
      withT(c, x, y, rot, function () {
        c.lineCap = 'round';
        [P[1], P[0]].forEach(function (col, n) {
          c.strokeStyle = rgba(col, a); c.lineWidth = n ? s * 0.07 : s * 0.17;
          for (var k = 0; k < 6; k++) { c.save(); c.rotate(k * Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -s); c.moveTo(0, -s * 0.55); c.lineTo(s * 0.3, -s * 0.8); c.moveTo(0, -s * 0.55); c.lineTo(-s * 0.3, -s * 0.8); c.stroke(); c.restore(); }
        });
      });
    },
    drop: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.3, P[1], a * 0.35);
      withT(c, x, y, rot, function () {
        drop(c, s, 1.05); c.fillStyle = rgba(P[1], a); c.fill(); c.lineWidth = s * 0.12; c.strokeStyle = rgba(P[0], a * 0.9); c.stroke();
        c.fillStyle = rgba(P[0], a * 0.9); c.beginPath(); c.ellipse(-s * 0.2, s * 0.3, s * 0.1, s * 0.2, 0.4, 0, TAU); c.fill();
      });
    },
    swirl: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.3, P[1], a * 0.25);
      withT(c, x, y, rot, function () {
        c.lineCap = 'round';
        [P[1], P[0]].forEach(function (col, n) {
          c.strokeStyle = rgba(col, a); c.lineWidth = n ? s * 0.07 : s * 0.17; c.beginPath();
          for (var i = 0; i < 34; i++) { var an = i * 0.38, rr = s * (0.08 + i * 0.027); var px = Math.cos(an) * rr, py = Math.sin(an) * rr; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
          c.stroke();
        });
      });
    },
    leaf: function (c, x, y, s, rot, P, a) {
      withT(c, x, y, rot, function () {
        c.shadowColor = rgba(P[1], a * 0.9); c.shadowBlur = s * 0.9;
        var g = c.createLinearGradient(0, -s, 0, s); g.addColorStop(0, rgba(P[3], a * 0.8)); g.addColorStop(1, rgba(P[1], a * 0.55));
        c.beginPath(); c.moveTo(0, -s); c.bezierCurveTo(s * 0.8, -s * 0.4, s * 0.75, s * 0.55, 0, s); c.bezierCurveTo(-s * 0.75, s * 0.55, -s * 0.8, -s * 0.4, 0, -s); c.closePath();
        c.fillStyle = g; c.fill(); c.shadowBlur = 0;
        c.beginPath(); c.moveTo(0, -s * 0.75); c.lineTo(0, s * 0.8); c.strokeStyle = rgba(P[0], a * 0.45); c.lineWidth = s * 0.06; c.stroke();
      });
    },
    frag: function (c, x, y, s, rot, P, a) {
      withT(c, x, y, rot, function () {
        c.shadowColor = rgba(P[2], a); c.shadowBlur = s * 0.7;
        var pts = [[-0.8, 0.25], [-0.45, -0.6], [0.15, -0.8], [0.8, -0.15], [0.55, 0.65], [-0.25, 0.7]];
        poly(c, pts, s); c.fillStyle = rgba(P[1], a * 0.62); c.fill(); c.shadowBlur = 0;
        poly(c, [[-0.45, -0.6], [0.15, -0.8], [0.2, -0.05], [-0.35, 0.05]], s * 0.9); c.fillStyle = rgba(P[0], a * 0.3); c.fill();
      });
    },
    fly: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.6, P[1], a * 0.22);
      var fl = Math.sin(curT * 70 + x * 0.37) * 0.5;
      withT(c, x, y, rot, function () {
        c.shadowColor = rgba(P[3], a * 0.8); c.shadowBlur = s * 0.5;
        c.fillStyle = rgba(P[0], a * 0.5);
        [-1, 1].forEach(function (sg) { c.save(); c.rotate(sg * (0.75 + fl * 0.5)); c.beginPath(); c.ellipse(sg * s * 0.18, -s * 0.55, s * 0.2, s * 0.62, 0, 0, TAU); c.fill(); c.restore(); });
        c.shadowBlur = 0;
        c.fillStyle = rgba('#10140a', a); c.beginPath(); c.ellipse(0, s * 0.18, s * 0.27, s * 0.5, 0, 0, TAU); c.fill();
        c.fillStyle = rgba(P[2], a); c.beginPath(); c.ellipse(0, -s * 0.2, s * 0.24, s * 0.26, 0, 0, TAU); c.fill();
        c.fillStyle = rgba('#10140a', a); c.beginPath(); c.arc(0, -s * 0.5, s * 0.2, 0, TAU); c.fill();
        c.fillStyle = rgba('#ff5a3a', a * 0.9); c.beginPath(); c.arc(-s * 0.11, -s * 0.54, s * 0.07, 0, TAU); c.arc(s * 0.11, -s * 0.54, s * 0.07, 0, TAU); c.fill();
      });
    },
    bubble: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.3, P[1], a * 0.35);
      c.fillStyle = rgba(P[1], a * 0.28); c.beginPath(); c.arc(x, y, s * 0.8, 0, TAU); c.fill();
      c.strokeStyle = rgba(P[3], a); c.lineWidth = s * 0.16; c.beginPath(); c.arc(x, y, s * 0.8, 0, TAU); c.stroke();
      c.strokeStyle = rgba(P[0], a); c.lineWidth = s * 0.12; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, s * 0.5, 3.6, 4.5); c.stroke();
    },
    wisp: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.8, P[1], a * 0.35);
      withT(c, x, y, rot, function () {
        c.shadowColor = rgba(P[1], a); c.shadowBlur = s * 0.9;
        var f = function (k) { c.beginPath(); c.moveTo(0, s * 0.85 * k); c.bezierCurveTo(-s * 0.7 * k, s * 0.35 * k, -s * 0.35 * k, -s * 0.35 * k, s * 0.12 * k, -s * k); c.bezierCurveTo(s * 0.0, -s * 0.4 * k, s * 0.6 * k, -s * 0.1 * k, s * 0.42 * k, s * 0.4 * k); c.bezierCurveTo(s * 0.32 * k, s * 0.7 * k, s * 0.1 * k, s * 0.85 * k, 0, s * 0.85 * k); c.closePath(); c.fill(); };
        c.fillStyle = rgba(P[1], a * 0.6); f(1); c.shadowBlur = 0; c.fillStyle = rgba(P[0], a * 0.75); c.save(); c.translate(0, s * 0.1); f(0.5); c.restore();
      });
    },
    shard: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.5, P[3], a * 0.3);
      withT(c, x, y, rot, function () {
        c.shadowColor = rgba(P[3], a * 0.8); c.shadowBlur = s * 0.6;
        poly(c, [[0, -1.35], [0.3, -0.1], [0, 1.1], [-0.3, -0.1]], s); c.fillStyle = rgba(P[0], a * 0.78); c.fill(); c.shadowBlur = 0;
        poly(c, [[0, -1.2], [0.1, -0.1], [0, 0.9], [-0.1, -0.1]], s); c.fillStyle = rgba(P[3], a * 0.5); c.fill();
      });
    },
    icicle: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.6, P[1], a * 0.35);
      withT(c, x, y, rot, function () {
        c.shadowColor = rgba(P[1], a); c.shadowBlur = s * 0.7;
        poly(c, [[0, -1.4], [0.36, -0.3], [0.25, 0.9], [0, 1.25], [-0.25, 0.9], [-0.36, -0.3]], s); c.fillStyle = rgba(P[0], a * 0.75); c.fill(); c.shadowBlur = 0;
        poly(c, [[0, -1.3], [0.34, -0.3], [0.05, 0.1], [0, 1.1]], s); c.fillStyle = rgba(P[1], a * 0.45); c.fill();
      });
    },
    moon: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.5, P[1], a * 0.45);
      withT(c, x, y, rot, function () {
        c.save(); c.beginPath(); c.arc(0, 0, s, 0, TAU); c.clip();
        c.beginPath(); c.arc(0, 0, s, 0, TAU); c.arc(s * 0.42, -s * 0.12, s * 0.8, 0, TAU); c.fillStyle = rgba(P[3], a); c.fill('evenodd'); c.restore();
        c.strokeStyle = rgba(P[1], a); c.lineWidth = s * 0.1; c.beginPath(); c.arc(0, 0, s, 0.7, 5.6); c.stroke();
      });
    },
    petal: function (c, x, y, s, rot, P, a) {
      s *= 0.62;
      glow(c, x, y, s * 1.5, P[1], a * 0.28);
      withT(c, x, y, rot, function () {
        c.beginPath(); c.moveTo(0, -s); c.bezierCurveTo(s * 0.42, -s * 0.45, s * 0.32, s * 0.55, 0, s); c.bezierCurveTo(-s * 0.32, s * 0.55, -s * 0.42, -s * 0.45, 0, -s); c.closePath();
        c.fillStyle = rgba(P[1], a * 0.85); c.fill(); c.lineWidth = s * 0.07; c.strokeStyle = rgba(P[0], a * 0.9); c.stroke();
      });
    },
    diamond: function (c, x, y, s, rot, P, a) {
      s *= 0.7;
      glow(c, x, y, s * 1.8, P[1], a * 0.4);
      withT(c, x, y, rot, function () {
        poly(c, [[0, -1.25], [0.5, 0], [0, 1.25], [-0.5, 0]], s); c.fillStyle = rgba(P[1], a); c.fill();
        poly(c, [[0, -0.7], [0.22, 0], [0, 0.7], [-0.22, 0]], s); c.fillStyle = rgba(P[0], a); c.fill();
      });
    },
    rune: function (c, x, y, s, rot, P, a) {
      glow(c, x, y, s * 1.3, P[1], a * 0.4);
      withT(c, x, y, rot, function () {
        c.lineCap = 'round'; c.lineWidth = s * 0.14; c.strokeStyle = rgba(P[1], a); c.beginPath(); c.arc(0, 0, s * 0.8, 0, TAU); c.stroke();
        c.strokeStyle = rgba(P[0], a); c.lineWidth = s * 0.1; c.beginPath(); c.moveTo(0, -s * 0.5); c.lineTo(0, s * 0.5); c.moveTo(-s * 0.35, -s * 0.15); c.lineTo(s * 0.35, s * 0.2); c.stroke();
      });
    }
  };

  function zig(c, x1, y1, x2, y2, rg, w, col, hot, a) {
    var n = 7, dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / L, ny = dx / L, i, pts = [[x1, y1]];
    for (i = 1; i < n; i++) { var j = (rg() - 0.5) * L * 0.28; pts.push([x1 + dx * i / n + nx * j, y1 + dy * i / n + ny * j]); }
    pts.push([x2, y2]);
    [[w * 4, col, 0.25], [w * 1.8, col, 0.7], [w * 0.8, hot, 1]].forEach(function (l) {
      c.strokeStyle = rgba(l[1], a * l[2]); c.lineWidth = l[0]; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
      for (i = 0; i < pts.length; i++) { if (i) c.lineTo(pts[i][0], pts[i][1]); else c.moveTo(pts[i][0], pts[i][1]); } c.stroke();
    });
  }

  /* polygone irregulier flou (translucide), brique de base des debris, cristaux et poussieres */
  function softPoly(c, x, y, s, rot, col, a, blur, sd) {
    if (a <= 0.004) return;
    var g = rng(sd), m = 6, k, pts = [];
    for (k = 0; k < m; k++) { var an = k / m * TAU; pts.push([Math.cos(an) * s * (0.55 + 0.45 * g()), Math.sin(an) * s * (0.55 + 0.45 * g())]); }
    c.save(); c.translate(x, y); c.rotate(rot); c.shadowColor = rgba(col, a); c.shadowBlur = blur;
    c.beginPath(); for (k = 0; k < m; k++) { if (k) c.lineTo(pts[k][0], pts[k][1]); else c.moveTo(pts[k][0], pts[k][1]); } c.closePath();
    c.fillStyle = rgba(col, a * 0.6); c.fill(); c.restore();
  }

  /* anneau de lancement vue du dessus : l'anneau (bord exterieur a la distance de l'anneau d'initiative) se resserre
     comme une corde d'arc qu'on tend (il resiste, vibre, est force), claque sur le bord du token, s'ecarte brievement
     (explosion contenue) et se desintegre vite. o.rtf et o.gf : rayon du token et ecart de depart, en fractions de la
     demi-largeur du canvas. */
  function castScene(pal, N, seed, o) {
    var R = N / 2, r = rng(seed), cfg = CFG[o.el] || CFG.Magie, fx = cfg.fx;
    var rt = R * (o.rtf || 0.3), gap = R * (o.gf || 0.12), lw0 = Math.max(N * 0.012, rt * 0.13), lw1 = lw0 * 0.38;
    /* ecart final : 3 fois l'ecart de depart, sans depasser environ 0,6 rayon de token */
    var ext = Math.min(3 * gap, Math.max(1.6 * gap, 0.6 * rt));
    var rS = rt + gap - lw0 / 2, rC = rt + lw0 / 2, rE = rt + ext - lw1 / 2;
    var TH = 1.25, T = 2.1, EXP = 0.2, i;
    var core = pal[0], mid = pal[1], deep = pal[2], acc = pal[3];
    var ps = [], sy = [], cut = [], NS = 16, NSEG = 72;
    for (i = 0; i < 72; i++) ps.push({ a: r() * TAU, tb: TH - 0.65 + r() * 0.85, life: 0.4 + r() * 0.5, v: (0.3 + 1.5 * r()) * gap, sz: rt * (0.05 + 0.1 * r()), ph: r() * TAU, sg: r() < 0.5 ? -1 : 1 });
    for (i = 0; i < (cfg.sym.length ? NS : 0); i++) sy.push({ a: i / NS * TAU + (r() - 0.5) * 0.2, k: i % Math.max(1, cfg.sym.length), tb: TH - 0.18 + (i % 4) * 0.03, life: 0.62, ph: r() * TAU, sz: rt * ((cfg.buzz ? 0.12 : 0.15) + (cfg.buzz ? 0.06 : 0.2) * r()), ro: (r() - 0.35) * 1.5, sp: (r() - 0.5) * 1.6 });
    for (i = 0; i < NSEG; i++) cut.push(r());

    function lwAt(t) { return t < TH ? lw0 * (0.95 + 0.15 * t / TH) : lw0 + (lw1 - lw0) * clamp((t - TH) / 0.3, 0, 1); }
    /* tension : 0 au depart, 1 quand l'anneau est comprime contre le token */
    function tens(t) { return Math.pow(clamp(t / TH, 0, 1), 1.4); }
    function ringR(t) {
      if (t >= TH) { var u = clamp((t - TH) / EXP, 0, 1); return rC + (rE - rC) * (1 - Math.pow(1 - u, 4)); }
      var P = t / TH, prog = Math.min(1, Math.pow(P, 1.4) * 1.18), tn = tens(t), span = rS - rC;
      /* il lutte : a-coups vers l'exterieur, puis vibration rapide qui monte avec la tension */
      var fight = Math.max(0, Math.sin(t * 13 + Math.sin(t * 5) * 1.2)) * Math.min(1, t / 0.25);
      var push = span * 0.24 * fight * (1 - prog * 0.75);
      var vib = span * (0.09 * Math.sin(t * 240) + 0.06 * Math.sin(t * 173 + 1)) * tn;
      return Math.max(rC * 0.985, rS - span * prog + push + vib);
    }
    function ringPath(c, rad, amp, ph, jx, jy) {
      var n = 96, k, ang, rr;
      c.beginPath();
      for (k = 0; k <= n; k++) { ang = k / n * TAU; rr = rad * (1 + amp * Math.sin(3 * ang + ph) + amp * 0.6 * Math.sin(5 * ang - ph * 1.3) + amp * 0.35 * Math.sin(7 * ang + ph * 2.1)); if (k) c.lineTo(R + jx + Math.cos(ang) * rr, R + jy + Math.sin(ang) * rr); else c.moveTo(R + jx + Math.cos(ang) * rr, R + jy + Math.sin(ang) * rr); }
    }
    var LAY = [[3.4, deep, 0.16], [2, mid, 0.3], [1, mid, 1], [0.34, core, 0.85]];
    function ringStroke(c, rad, amp, ph, lw, al, a0, a1, jx, jy) {
      LAY.forEach(function (l) {
        c.strokeStyle = rgba(l[1], al * l[2]); c.lineWidth = lw * l[0]; c.lineCap = 'round';
        if (a0 == null) { ringPath(c, rad, amp, ph, jx || 0, jy || 0); c.closePath(); c.stroke(); } else { c.beginPath(); c.arc(R, R, rad, a0, a1); c.stroke(); }
      });
    }
    function pp(p, t) {
      var u = (t - p.tb) / p.life; if (u < 0 || u > 1) return null;
      var d = ringR(p.tb) + p.v * easeOut(u); return { u: u, x: R + Math.cos(p.a) * d, y: R + Math.sin(p.a) * d, d: d, al: env(u, 0.12, 0.55) };
    }
    function colAt(u) { return u < 0.35 ? core : u < 0.7 ? mid : deep; }

    return {
      T: T,
      draw: function (c, t) {
        curT = t;
        var P = clamp(t / TH, 0, 1), tn = tens(t), hit = t >= TH, th = hit ? t - TH : 0, rad = ringR(t), lw = lwAt(t), k, p, q, u, e;
        c.clearRect(0, 0, N, N);
        /* fond : fumees sombres (necro, tenebres) */
        c.globalCompositeOperation = 'source-over';
        if (fx === 'smoke') for (k = 0; k < ps.length; k++) { q = pp(ps[k], t); if (!q) continue; glow(c, q.x, q.y, ps[k].sz * (3 + 5 * q.u), deep, q.al * 0.42); }
        c.globalCompositeOperation = 'lighter';
        /* energie comprimee dans le token, flash au contact */
        glow(c, R, R, rt * 1.2, mid, 0.5 * tn * (hit ? env(th / 0.25, 0, 1) : 1));
        if (hit && th < 0.25) {
          glow(c, R, R, rt * (1.15 + 0.9 * easeOut(th / 0.25)), core, 0.85 * (1 - th / 0.25));
          c.strokeStyle = rgba(core, 0.9 * (1 - th / 0.18)); c.lineWidth = lw * 0.9; if (th < 0.18) { c.beginPath(); c.arc(R, R, rC + (rE - rC) * easeOut(th / 0.18) * 0.9, 0, TAU); c.stroke(); }
        }
        /* anneau : tremblement croissant (forme qui se deforme, centre qui bouge, epaisseur qui pulse) */
        var ain = clamp(t / 0.15, 0, 1), fr = Math.floor(t * 60), rg2 = rng(seed + fr * 13);
        var amp = hit ? 0.03 * Math.max(0, 1 - th / 0.1) : 0.012 + 0.055 * tn * (0.6 + 0.4 * Math.sin(t * 61)), ph = t * 37;
        var jx = hit ? 0 : (rg2() - 0.5) * rt * 0.05 * tn, jy = hit ? 0 : (rg2() - 0.5) * rt * 0.05 * tn;
        var lwv = hit ? lw : lw * (1 + 0.22 * tn * Math.sin(t * 53)), al = ain * (hit ? 1 : (0.7 + 0.3 * tn) * (1 - 0.12 * tn * rg2()));
        var dd = (t - (TH + 0.06)) / 0.5, fade = hit ? 1 - clamp((t - TH) / 0.5, 0, 1) * 0.6 : 1;
        if (dd <= 0) ringStroke(c, rad, amp, ph, lwv, al, null, null, jx, jy);
        else if (dd < 1.4) {
          var seg = TAU / NSEG;
          for (k = 0; k < NSEG; k++) {
            var sa = clamp(1 - (dd * 1.9 - cut[k]) * 5, 0, 1); if (sa <= 0.01) continue;
            var a0 = k * seg, rr2 = rad + dd * cut[k] * gap * 0.7;
            ringStroke(c, rr2, 0, 0, lw * (0.6 + 0.4 * sa), al * sa * fade, a0, a0 + seg * 1.05);
            if (sa < 0.9) glow(c, R + Math.cos(a0 + seg / 2) * (rr2 + dd * gap * 0.5), R + Math.sin(a0 + seg / 2) * (rr2 + dd * gap * 0.5), rt * 0.09, mid, (1 - sa) * 0.7);
          }
        }
        /* effet d'accompagnement */
        var ch = tn * (hit ? 0 : 1);
        if (fx === 'embers') {
          for (k = 0; k < ps.length; k++) { q = pp(ps[k], t); if (!q) continue; var fl = 0.7 + 0.3 * Math.sin(t * 25 + ps[k].ph); glow(c, q.x, q.y, ps[k].sz * (1.8 - 1.1 * q.u), colAt(q.u), q.al * 0.95 * fl); glow(c, q.x, q.y, ps[k].sz * 0.5, core, q.al * 0.8 * fl); }
          if (hit) glow(c, R, R, rad * 0.95, deep, 0.2 * env(th / 0.8, 0.1, 0.9));
        } else if (fx === 'orbit') {
          for (k = 0; k < ps.length; k++) { p = ps[k]; q = pp(p, t); if (!q) continue; var a2 = p.a + p.sg * q.u * 1.3; star(c, R + Math.cos(a2) * q.d, R + Math.sin(a2) * q.d, p.sz * 1.2 * (0.8 + 0.5 * Math.sin(q.u * Math.PI)), p.ph + t * 1.5, p.ph > 3 ? acc : mid, core, q.al * (0.7 + 0.3 * Math.sin(t * 12 + p.ph))); }
        } else if (fx === 'rays') {
          if (hit && th < 0.7) {
            for (k = 0; k < 20; k++) { var ra = k / 20 * TAU + 0.1, d1 = rad + lw * 0.6, d2 = d1 + gap * (0.5 + 0.9 * ((k * 7) % 5) / 5) * easeOut(th / 0.3); c.strokeStyle = rgba(k % 2 ? acc : core, 0.75 * env(th / 0.7, 0.05, 0.9)); c.lineWidth = Math.max(1, rt * 0.045); c.lineCap = 'round'; c.beginPath(); c.moveTo(R + Math.cos(ra) * d1, R + Math.sin(ra) * d1); c.lineTo(R + Math.cos(ra) * d2, R + Math.sin(ra) * d2); c.stroke(); }
          }
          for (k = 0; k < ps.length; k += 2) { p = ps[k]; q = pp(p, t); if (!q) continue; star(c, q.x, q.y, p.sz * 1.2 * (0.8 + 0.5 * Math.sin(q.u * Math.PI)), p.ph + t, p.ph > 3 ? acc : mid, core, q.al * (0.7 + 0.3 * Math.sin(t * 14 + p.ph))); }
        } else if (fx === 'arcs') {
          var frame = Math.floor(t * 22), nb = hit ? (th < 0.5 ? 13 : 0) : Math.round(2 + 6 * ch);
          for (k = 0; k < nb; k++) {
            var rg = rng(seed + frame * 31 + k * 977), on = hit || rg() < 0.6 * ch + 0.15; if (!on) continue;
            var A = (k / Math.max(1, nb) + rg() * 0.1) * TAU, L = (hit ? 1.5 : 0.6) * gap + rg() * (hit ? 1.4 : 0.6) * gap, dir = rg() < 0.5 ? 1 : -1, al3 = hit ? env(th / 0.5, 0.05, 0.6) : 0.9;
            if (rg() < 0.5) zig(c, R + Math.cos(A) * rad, R + Math.sin(A) * rad, R + Math.cos(A) * (rad + L), R + Math.sin(A) * (rad + L), rg, Math.max(1, rt * 0.04), mid, core, al3);
            else zig(c, R + Math.cos(A) * rad, R + Math.sin(A) * rad, R + Math.cos(A + dir * 0.32) * rad, R + Math.sin(A + dir * 0.32) * rad, rg, Math.max(1, rt * 0.04), mid, core, al3);
          }
        } else if (fx === 'blast') {
          /* souffle explosif : onde pleine, pointes de choc, etincelles projetees */
          if (hit && th < 0.45) {
            var bu = th / 0.45, be = easeOut(Math.min(1, th / 0.22)), bo = 1 - bu;
            var gr = c.createRadialGradient(R, R, rC * 0.5, R, R, rC + (rE + gap * 1.4 - rC) * be);
            gr.addColorStop(0, rgba(core, 0.85 * bo)); gr.addColorStop(0.45, rgba(mid, 0.5 * bo)); gr.addColorStop(1, rgba(deep, 0));
            c.fillStyle = gr; c.beginPath(); c.arc(R, R, rC + (rE + gap * 1.4 - rC) * be, 0, TAU); c.fill();
            var nsp = 14;
            for (k = 0; k < nsp; k++) {
              var sa2 = k / nsp * TAU + 0.2, sr = rng(seed + k * 53), w2 = 0.09 + sr() * 0.07, l2 = (1.1 + sr() * 1.4) * gap * be, d0 = rad - lw;
              c.fillStyle = rgba(k % 2 ? core : acc, 0.85 * bo); c.beginPath();
              c.moveTo(R + Math.cos(sa2 - w2) * d0, R + Math.sin(sa2 - w2) * d0); c.lineTo(R + Math.cos(sa2) * (d0 + l2), R + Math.sin(sa2) * (d0 + l2)); c.lineTo(R + Math.cos(sa2 + w2) * d0, R + Math.sin(sa2 + w2) * d0); c.closePath(); c.fill();
            }
            c.strokeStyle = rgba(core, 0.9 * bo); c.lineWidth = lw * 1.4 * bo + 1; c.beginPath(); c.arc(R, R, rC + (rE + gap * 0.9 - rC) * be, 0, TAU); c.stroke();
          }
          for (k = 0; k < ps.length; k++) { p = ps[k]; var bq = (th - 0.02 - (k % 6) * 0.01) / 0.5; if (!hit || bq < 0 || bq > 1) continue; var bd = rC + p.v * 1.6 * easeOut(bq) + gap * 0.3, bl = gap * 0.5 * (1 - bq); c.strokeStyle = rgba(k % 3 ? mid : core, 0.9 * (1 - bq)); c.lineWidth = Math.max(1, p.sz * 0.35); c.lineCap = 'round'; c.beginPath(); c.moveTo(R + Math.cos(p.a) * bd, R + Math.sin(p.a) * bd); c.lineTo(R + Math.cos(p.a) * (bd + bl), R + Math.sin(p.a) * (bd + bl)); c.stroke(); }
          if (!hit) { glow(c, R, R, rt * (1.1 + 0.15 * Math.sin(t * 60)), mid, 0.35 * tn); }
        } else if (fx === 'airband') {
          /* bandes d'air translucides tres floutees qui tournent autour de l'anneau */
          var fv = hit ? 1 - clamp(th / 0.45, 0, 1) : 1;
          for (k = 0; k < 11; k++) {
            var ba = k / 11 * TAU + t * (0.9 + 0.3 * (k % 3)) * (k % 2 ? 1 : -1), bd2 = rad + gap * (0.35 + 0.5 * ((k * 5) % 4) / 4) * (hit ? 1 + th * 2 : 1), sp2 = 0.45 + 0.25 * (k % 3);
            c.save(); c.shadowColor = rgba(mid, 0.5 * fv); c.shadowBlur = rt * 0.22; c.strokeStyle = rgba(k % 2 ? core : mid, 0.26 * fv * ain); c.lineWidth = rt * (0.1 + 0.05 * (k % 3)); c.lineCap = 'round'; c.beginPath(); c.arc(R, R, bd2, ba, ba + sp2); c.stroke(); c.restore();
          }
          for (k = 0; k < ps.length; k += 2) { q = pp(ps[k], t); if (!q) continue; glow(c, q.x, q.y, ps[k].sz * 0.5, core, q.al * 0.55); }
        } else if (fx === 'shock') {
          for (k = 0; k < 5; k++) { u = (t - 0.2 - k * 0.2) / 0.4; if (hit || u < 0 || u > 1) continue; c.strokeStyle = rgba(mid, 0.4 * (1 - u) * ain * (0.4 + 0.6 * tn)); c.lineWidth = Math.max(1, lw * 0.35); c.beginPath(); c.arc(R, R, rad + gap * 1.3 * easeOut(u), 0, TAU); c.stroke(); }
          for (k = 0; k < 4; k++) { u = (th - k * 0.06) / 0.4; if (!hit || u < 0 || u > 1) continue; e = easeOut(u); c.strokeStyle = rgba(k ? mid : core, 0.8 * (1 - u)); c.lineWidth = lw * 0.7 * (1 - u) + 1; c.beginPath(); c.arc(R, R, rC + (rE + gap * 1.2 - rC) * e, 0, TAU); c.stroke(); }
        } else if (fx === 'ripples') {
          [0.1, 0.2].forEach(function (lag, n) { var tt = t - lag; if (tt < 0) return; var rr3 = ringR(tt) + (n + 1) * gap * 0.12 * (tt >= TH ? 1 : 0.4); c.strokeStyle = rgba(n ? acc : mid, 0.45 * (hit ? env(th / 0.55, 0.05, 0.9) : 0.6)); c.lineWidth = Math.max(1, lw * 0.3); c.beginPath(); c.arc(R, R, rr3, 0, TAU); c.stroke(); });
          for (k = 0; k < ps.length; k += 2) { q = pp(ps[k], t); if (!q) continue; c.strokeStyle = rgba(acc, q.al * 0.8); c.lineWidth = Math.max(1, rt * 0.025); c.beginPath(); c.arc(q.x, q.y, ps[k].sz * (0.5 + 1.4 * q.u), 0, TAU); c.stroke(); glow(c, q.x, q.y, ps[k].sz * 0.6, core, q.al * 0.7); }
        } else if (fx === 'streaks') {
          for (k = 0; k < ps.length; k++) { p = ps[k]; q = pp(p, t); if (!q) continue; var sl = 0.2 + 0.35 * (1 - q.u); c.strokeStyle = rgba(k % 3 ? core : acc, q.al * 0.7); c.lineWidth = Math.max(1, p.sz * 0.3); c.lineCap = 'round'; c.beginPath(); c.arc(R, R, q.d, p.a, p.a + p.sg * sl); c.stroke(); }
        } else if (fx === 'mist') {
          for (k = 0; k < ps.length; k++) { p = ps[k]; q = pp(p, t); if (!q) continue; glow(c, q.x, q.y, p.sz * (3 + 5 * q.u), k % 3 ? mid : deep, q.al * 0.3); if (o.el === 'Acide' && k % 4 === 0) { c.strokeStyle = rgba(acc, q.al * 0.8); c.lineWidth = Math.max(1, rt * 0.03); c.beginPath(); c.arc(q.x, q.y, p.sz * (0.5 + 0.9 * q.u), 0, TAU); c.stroke(); } }
        } else if (fx === 'frost') {
          /* givre : brume froide et cristaux flous qui scintillent */
          for (k = 0; k < ps.length; k++) { p = ps[k]; q = pp(p, t); if (!q) continue; glow(c, q.x, q.y, p.sz * (2.5 + 4 * q.u), mid, q.al * 0.22); if (k % 3 === 0) star(c, q.x, q.y, p.sz * 0.9 * (0.6 + 0.6 * Math.sin(q.u * Math.PI)), p.ph, core, core, q.al * (0.5 + 0.5 * Math.sin(t * 16 + p.ph))); }
        }
        /* dessus : debris flous et translucides */
        c.globalCompositeOperation = 'source-over';
        if (fx === 'dust') {
          for (k = 0; k < ps.length; k++) { p = ps[k]; q = pp(p, t); if (!q) continue; glow(c, q.x, q.y, p.sz * (2.5 + 3 * q.u), k % 2 ? mid : deep, q.al * 0.2); if (k % 2 === 0) softPoly(c, q.x, q.y, p.sz * (1 - 0.3 * q.u), p.ph + q.u * 2.5 * p.sg, k % 4 ? mid : acc, q.al * 0.75, p.sz * 0.9, k + 7); else { c.fillStyle = rgba(deep, q.al * 0.7); c.beginPath(); c.arc(q.x, q.y, Math.max(0.8, p.sz * 0.16), 0, TAU); c.fill(); } }
        } else if (fx === 'frost') {
          for (k = 0; k < ps.length; k += 2) { p = ps[k]; q = pp(p, t); if (!q) continue; softPoly(c, q.x, q.y, p.sz * 0.9 * (1 - 0.3 * q.u), p.ph + q.u * 1.5 * p.sg, k % 4 ? core : mid, q.al * 0.7, p.sz * 1.1, k + 3); }
        }
        /* symboles : flottent tout autour de l'anneau, grossissent en s'ecartant avec lui */
        for (k = 0; k < sy.length; k++) {
          p = sy[k]; u = (t - p.tb) / p.life; if (u < 0 || u > 1) continue;
          var rs = ringR(Math.max(0, t - 0.06)) + p.ro * gap * easeOut(u) + gap * 0.25 * Math.sin(p.ph + t * 3), an = p.a + 0.25 * Math.sin(t * 1.3 + p.ph) + p.sp * 0.15 * (t - p.tb);
          if (cfg.buzz) { rs += gap * 0.5 * Math.sin(t * 23 + p.ph * 2) + gap * 0.2 * Math.sin(t * 61 + p.ph); an += 0.12 * Math.sin(t * 17 + p.ph) + 0.05 * Math.sin(t * 47 + p.ph * 3); }
          SYM[cfg.sym[p.k]](c, R + Math.cos(an) * rs, R + Math.sin(an) * rs, p.sz * (0.45 + 0.55 * easeOut(u * 2.4)) * (1 - 0.35 * u), (cfg.sym[p.k] === 'plus' ? 0 : an + Math.PI / 2 + p.sp * 0.2 * (t - p.tb) + (cfg.buzz ? 0.5 * Math.sin(t * 19 + p.ph) : 0)), pal, env(u, 0.18, 0.55));
        }
      }
    };
  }

  var live = 0, raf = 0, jobs = [];
  function tick(ts) {
    raf = 0;
    for (var i = jobs.length - 1; i >= 0; i--) {
      var j = jobs[i]; if (j.t0 == null) j.t0 = ts;
      var t = (ts - j.t0) / 1000;
      if (t >= j.sc.T || !j.cv.isConnected) { jobs.splice(i, 1); try { j.done && j.done(); } catch (e) { /* ignore */ } continue; }
      j.sc.draw(j.cx, t);
    }
    if (jobs.length) raf = requestAnimationFrame(tick);
  }

  /* balance de Philippa : construite en polygones tres floues (halo large, coeur, contour fin, veines de marbre).
     Deseequilibree pendant la contraction de l'anneau, elle revient d'un coup a l'horizontale au claquage. */
  function balanceScene(N, seed) {
    var R = N / 2, W = N * 0.46, T = 2.1, TH = 1.25, TH0 = -0.21, r = rng(seed + 5);
    var C0 = '#d6ffee', C1 = '#22e08f', C2 = '#06613c', dpr = Math.min(2, window.devicePixelRatio || 1), BIG = 30000;
    var CH = 0.62 * W, L = 0.74 * W;
    function sprite(w, h, ox, oy, shapes, veins) {
      var cv = document.createElement('canvas'); cv.width = Math.ceil(w); cv.height = Math.ceil(h);
      var c = cv.getContext('2d'); c.translate(ox, oy);
      var path = function () { c.beginPath(); shapes.forEach(function (s) { if (s.circ) { c.moveTo(s.circ[0] + s.circ[2], s.circ[1]); c.arc(s.circ[0], s.circ[1], s.circ[2], 0, TAU); } else { s.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath(); } }); };
      /* flou du polygone lui-meme : on ne dessine que son ombre (decalee hors du canvas) */
      var blurFill = function (col, a, blur) { c.save(); c.translate(-BIG, 0); c.shadowOffsetX = BIG; c.shadowColor = rgba(col, a); c.shadowBlur = blur * dpr; c.fillStyle = '#000'; path(); c.fill(); c.restore(); };
      c.globalCompositeOperation = 'lighter';
      blurFill(C2, 0.9, W * 0.16); blurFill(C1, 0.55, W * 0.07); blurFill(C1, 0.5, W * 0.025);
      c.save(); path(); c.clip(); c.fillStyle = rgba(C1, 0.13); c.fillRect(-w, -h, 2 * w, 2 * h);
      var g = rng(seed + 11), k, j, x, y; c.lineCap = 'round'; c.shadowColor = rgba(C1, 0.6); c.shadowBlur = W * 0.01 * dpr;
      for (k = 0; k < (veins || 12); k++) { c.strokeStyle = rgba(k % 3 ? C1 : C0, 0.16 + 0.12 * g()); c.lineWidth = W * (0.004 + 0.006 * g()); x = (g() - 0.5) * w; y = (g() - 0.5) * h; c.beginPath(); c.moveTo(x, y); for (j = 0; j < 4; j++) { x += (g() - 0.5) * W * 0.22; y += (g() - 0.5) * W * 0.22; c.lineTo(x, y); } c.stroke(); }
      c.restore();
      c.shadowColor = rgba(C1, 0.9); c.shadowBlur = W * 0.018 * dpr; c.strokeStyle = rgba(C0, 0.75); c.lineWidth = Math.max(1, W * 0.007); c.lineJoin = 'round'; path(); c.stroke();
      return cv;
    }
    var tp = function (a, dy) { return a.map(function (p) { return [p[0], p[1] + dy]; }); };
    /* pied, colonne, bloc d'axe et fleuron (origine = axe de la balance) */
    var BASEY = 0.66 * W, TOPY = -0.04 * W;
    var stat = sprite(W * 1.2, W * 1.5, W * 0.6, W * 0.7, [
      [[-0.34 * W, BASEY], [0.34 * W, BASEY], [0.3 * W, BASEY - 0.05 * W], [-0.3 * W, BASEY - 0.05 * W]],
      [[-0.24 * W, BASEY - 0.05 * W], [0.24 * W, BASEY - 0.05 * W], [0.2 * W, BASEY - 0.1 * W], [-0.2 * W, BASEY - 0.1 * W]],
      [[-0.15 * W, BASEY - 0.1 * W], [-0.07 * W, BASEY - 0.3 * W], [-0.055 * W, 0.12 * W], [0.055 * W, 0.12 * W], [0.07 * W, BASEY - 0.3 * W], [0.15 * W, BASEY - 0.1 * W]],
      [[-0.085 * W, 0.2 * W], [0.085 * W, 0.2 * W], [0.075 * W, 0.17 * W], [-0.075 * W, 0.17 * W]],
      [[-0.09 * W, TOPY - 0.16 * W], [0.09 * W, TOPY - 0.16 * W], [0.09 * W, 0.1 * W], [-0.09 * W, 0.1 * W]],
      [[0, TOPY - 0.42 * W], [0.07 * W, TOPY - 0.3 * W], [0.03 * W, TOPY - 0.2 * W], [-0.03 * W, TOPY - 0.2 * W], [-0.07 * W, TOPY - 0.3 * W]],
      [[-0.1 * W, TOPY - 0.3 * W], [-0.03 * W, TOPY - 0.27 * W], [-0.03 * W, TOPY - 0.21 * W], [-0.09 * W, TOPY - 0.22 * W]],
      [[0.1 * W, TOPY - 0.3 * W], [0.03 * W, TOPY - 0.27 * W], [0.03 * W, TOPY - 0.21 * W], [0.09 * W, TOPY - 0.22 * W]]
    ], 16);
    /* fleau : courbe vers le haut aux extremites, volutes aux bouts */
    var bm = [], bt = []; var i2;
    for (i2 = 0; i2 <= 12; i2++) { var u = i2 / 12 * 2 - 1, th2 = 0.075 * W * (1 - 0.55 * Math.abs(u)); bm.push([u * L, -0.07 * W * u * u - th2 / 2]); bt.push([u * L, -0.07 * W * u * u + th2 / 2]); }
    var beamShape = bm.concat(bt.reverse());
    var beam = sprite(L * 2 + W * 0.3, W * 0.5, L + W * 0.15, W * 0.25, [beamShape, { circ: [-L, -0.1 * W, 0.045 * W] }, { circ: [L, -0.1 * W, 0.045 * W] }, [[-0.07 * W, -0.06 * W], [0, -0.1 * W], [0.07 * W, -0.06 * W], [0, 0.07 * W]]], 8);
    var bw = 0.2 * W, bh = 0.1 * W, bp = []; for (i2 = 0; i2 <= 10; i2++) { var a2 = i2 / 10 * Math.PI; bp.push([-Math.cos(a2) * bw, Math.sin(a2) * bh]); }
    var bowl = sprite(bw * 2 + W * 0.2, bh * 2 + W * 0.2, bw + W * 0.1, W * 0.1, [bp.concat([[bw * 0.9, -0.012 * W], [-bw * 0.9, -0.012 * W]])], 7);

    function theta(t) { if (t < TH) return TH0 * (1 + 0.035 * Math.sin(t * 8.5) + 0.02 * Math.sin(t * 21)) * (0.94 + 0.06 * Math.min(1, t / 0.4)); var th = t - TH; return TH0 * Math.exp(-9 * th) * Math.cos(26 * th); }
    function alpha(t) { var a = clamp(t / 0.45, 0, 1) * 0.7; if (t >= TH) { var th = t - TH; a = 0.7 + 0.3 * Math.exp(-th * 7); a *= 1 - clamp((th - 0.2) / 0.62, 0, 1); } return a; }
    return {
      T: T,
      draw: function (c, t) {
        c.clearRect(0, 0, N, N); var a = alpha(t); if (a <= 0.004) return;
        var px = R, py = R - 0.02 * W, th = theta(t), cs = Math.cos(th), sn = Math.sin(th), k, s;
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = a;
        c.drawImage(stat, px - W * 0.6, py - W * 0.7);
        c.save(); c.translate(px, py); c.rotate(th); c.drawImage(beam, -L - W * 0.15, -W * 0.25); c.restore();
        [-1, 1].forEach(function (sd) {
          var ex = px + sd * L * cs, ey = py + sd * L * sn - 0.1 * W * cs, bx = ex, by = ey + CH;
          /* chaines : trois brins vers le bord et le centre du plateau, maillons en pointilles */
          c.save(); c.setLineDash([W * 0.012, W * 0.012]); c.lineCap = 'round'; c.shadowColor = rgba(C1, 0.9); c.shadowBlur = W * 0.015 * dpr;
          [[-bw * 0.95, 0.7], [0, 0.55], [bw * 0.95, 0.7]].forEach(function (q) { c.strokeStyle = rgba(C1, 0.7 * q[1]); c.lineWidth = Math.max(1, W * 0.007); c.beginPath(); c.moveTo(ex, ey + W * 0.03); c.lineTo(bx + q[0], by); c.stroke(); });
          c.restore();
          c.drawImage(bowl, bx - bw - W * 0.1, by - W * 0.1);
        });
        c.globalAlpha = 1;
        /* eclat a l'axe, plus fort quand la balance se redresse */
        var fl = t >= TH ? Math.exp(-(t - TH) * 9) : 0.2 * Math.min(1, t / 0.6);
        glow(c, px, py, W * (0.14 + 0.2 * fl), C0, (0.25 + 0.65 * fl) * a);
        glow(c, px, py + BASEY - 0.02 * W, W * 0.3, C1, 0.3 * a);
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
    };
  }

  /* joue une animation dans un canvas (la taille a l'ecran est geree par la feuille de style) */
  function play(cv, o, done) {
    o = o || {};
    var pal = PAL[o.e] || PAL.Magie, N = o.N || 384, dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = Math.round(N * dpr);
    var cx = cv.getContext('2d'); cx.scale(dpr, dpr);
    var seed = (Date.now() & 0xffff) + (++live);
    var sc = o.k === 'bal' ? balanceScene(N, seed) : o.k === 'cast' ? castScene(pal, N, seed, { el: o.e, rtf: o.rtf, gf: o.gf }) : healScene(pal, N, seed);
    jobs.push({ cv: cv, cx: cx, sc: sc, done: done, t0: null });
    if (!raf) raf = requestAnimationFrame(tick);
  }

  /* scene(o, N, seed) : scene brute (T et draw(ctx, t)) pour l'apercu et les tests */
  function scene(o, N, seed) { var pal = PAL[o.e] || PAL.Magie; if (o.k === 'bal') return balanceScene(N, seed || 1); return o.k === 'cast' ? castScene(pal, N, seed || 1, { el: o.e, rtf: o.rtf, gf: o.gf }) : healScene(pal, N, seed || 1); }

  window.SpellFX = { play: play, scene: scene, kindOf: kindOf, elemOf: elemOf, zoneOf: zoneOf, PAL: PAL, ZONES: ZONES, HEAL: HEAL, EL: EL, CFG: CFG, CAST_SPAN: CAST_SPAN };
})();
