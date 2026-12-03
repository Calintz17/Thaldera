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
    Poison: ['#f7ffd0', '#b6e63a', '#4a7a10', '#e3ff7a'],
    Radiant: ['#fffbe0', '#ffe27a', '#d19a1a', '#ffffff'],
    Rose: ['#fff0f6', '#ff8fc0', '#c02a73', '#ffd0e6'],
    Tenebres: ['#e8dcff', '#7a4fd0', '#1b0f33', '#b58cff'],
    Terre: ['#f3ecd6', '#c2a060', '#6a4a1c', '#a8e06a'],
    Eau: ['#eafcff', '#5cc8ff', '#1a5fb0', '#b8f0ff']
  };

  /* sorts de soin : animation verte avec des "+" (les sorts qui ont un soin chiffre dans la fiche en font aussi partie) */
  var HEAL = { 'Healing Word': 1, 'Mass Healing Word': 1, 'Cure Wounds': 1, 'Mass Cure Wounds': 1, 'Heal': 1 };

  /* zones posees au centre de la map (ou sur le lanceur si self:1), a deplacer ensuite par le joueur.
     s : c cercle, q carre, m mur ou ligne. d : diametre du cercle ou cote du carre en ft.
     l et t : longueur et epaisseur en ft pour un mur ou une ligne. el : element (voir PAL).
     cc : 1 si le sort demande de la concentration (la zone disparait avec elle), sinon elle expire seule. */
  var ZONES = {
    /* feu */
    'Fireball': { s: 'c', d: 40, el: 'Feu' },
    'Flame Strike': { s: 'c', d: 20, el: 'Feu' },
    'Mandate of the Blazing Dunes': { s: 'c', d: 40, el: 'Feu' },
    'Flaming Sphere': { s: 'c', d: 5, el: 'Feu', cc: 1 },
    'Create Bonfire': { s: 'q', d: 5, el: 'Feu', cc: 1 },
    'Wall of Fire': { s: 'm', l: 60, t: 5, el: 'Feu', cc: 1 },
    "Aganazzar's Scorcher": { s: 'm', l: 30, t: 5, el: 'Feu' },
    /* foudre et tonnerre */
    'Call Lightning': { s: 'c', d: 10, el: 'Foudre', cc: 1 },
    'Shatter': { s: 'c', d: 20, el: 'Foudre' },
    'Thunderwave': { s: 'q', d: 15, el: 'Foudre', self: 1 },
    'Thunderclap': { s: 'c', d: 10, el: 'Foudre', self: 1 },
    /* glace */
    'Ice Storm': { s: 'c', d: 40, el: 'Glace' },
    'Sleet Storm': { s: 'c', d: 40, el: 'Glace', cc: 1 },
    "Snilloc's Snowball Swarm": { s: 'c', d: 10, el: 'Glace' },
    /* radiant */
    'Moonbeam': { s: 'c', d: 10, el: 'Radiant', cc: 1 },
    'Sunbeam': { s: 'm', l: 60, t: 5, el: 'Radiant', cc: 1 },
    'Daylight': { s: 'c', d: 120, el: 'Radiant' },
    /* tenebres et necro */
    'Darkness': { s: 'c', d: 30, el: 'Tenebres', cc: 1 },
    'Couronnement du Repos Noir': { s: 'c', d: 20, el: 'Necro' },
    'Procession de la Tombe': { s: 'm', l: 60, t: 5, el: 'Necro' },
    /* eau */
    'Fog Cloud': { s: 'c', d: 40, el: 'Eau', cc: 1 },
    'Grease': { s: 'q', d: 10, el: 'Eau' },
    'Tidal Wave': { s: 'm', l: 30, t: 10, el: 'Eau' },
    'Wall of Water': { s: 'm', l: 30, t: 5, el: 'Eau', cc: 1 },
    'Maelstrom': { s: 'c', d: 60, el: 'Eau', cc: 1 },
    'Watery Sphere': { s: 'c', d: 10, el: 'Eau', cc: 1 },
    /* nature */
    'Entangle': { s: 'q', d: 20, el: 'Rose', cc: 1 },
    'Spike Growth': { s: 'c', d: 40, el: 'Rose', cc: 1 },
    'Wall of Thorns': { s: 'm', l: 60, t: 5, el: 'Rose', cc: 1 },
    /* terre */
    'Dust Devil': { s: 'c', d: 5, el: 'Terre', cc: 1 },
    'Erupting Earth': { s: 'q', d: 20, el: 'Terre' },
    "Maximilian's Earthen Grasp": { s: 'q', d: 5, el: 'Terre', cc: 1 },
    'Wall of Stone': { s: 'm', l: 60, t: 5, el: 'Terre', cc: 1 },
    'Effondrement du Monde': { s: 'c', d: 40, el: 'Terre' },
    'Earth Tremor': { s: 'c', d: 20, el: 'Terre', self: 1 },
    /* poison et acide */
    'Acid Splash': { s: 'c', d: 10, el: 'Poison' },
    'Insect Plague': { s: 'c', d: 40, el: 'Poison', cc: 1 },
    /* air (pas d'element propre, en attendant) */
    'Gust of Wind': { s: 'm', l: 60, t: 10, el: 'Magie', cc: 1 },
    'Wind Wall': { s: 'm', l: 50, t: 5, el: 'Magie', cc: 1 },
    /* magie, controle et illusions */
    'Silence': { s: 'c', d: 40, el: 'Magie', cc: 1 },
    'Calm Emotions': { s: 'c', d: 40, el: 'Magie', cc: 1 },
    'Zone of Truth': { s: 'c', d: 30, el: 'Magie' },
    'Confusion': { s: 'c', d: 20, el: 'Magie', cc: 1 },
    'Sleep': { s: 'c', d: 10, el: 'Magie' },
    'Hypnotic Pattern': { s: 'q', d: 30, el: 'Magie', cc: 1 },
    'Faerie Fire': { s: 'q', d: 20, el: 'Magie', cc: 1 },
    'Magic Circle': { s: 'c', d: 20, el: 'Magie' },
    'Web': { s: 'q', d: 20, el: 'Magie', cc: 1 },
    'Silent Image': { s: 'q', d: 15, el: 'Magie', cc: 1 },
    'Major Image': { s: 'q', d: 20, el: 'Magie', cc: 1 },
    'Phantasmal Force': { s: 'q', d: 10, el: 'Magie', cc: 1 }
  };

  function kindOf(o) {
    if (!o) return null;
    if (o.heal || HEAL[o.en]) return { k: 'heal', e: 'Soin' };
    return null;
  }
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

  /* joue une animation dans un canvas (la taille a l'ecran est geree par la feuille de style) */
  function play(cv, o, done) {
    o = o || {};
    var pal = PAL[o.e] || PAL.Magie, N = 384, dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = Math.round(N * dpr);
    var cx = cv.getContext('2d'); cx.scale(dpr, dpr);
    var sc = healScene(pal, N, (Date.now() & 0xffff) + (++live));
    jobs.push({ cv: cv, cx: cx, sc: sc, done: done, t0: null });
    if (!raf) raf = requestAnimationFrame(tick);
  }

  window.SpellFX = { play: play, kindOf: kindOf, zoneOf: zoneOf, PAL: PAL, ZONES: ZONES, HEAL: HEAL };
})();
