/* Scene en direct : le MJ pousse un paquet (PNJ + paysage + texte) ou un paysage seul en plein ecran chez tous les joueurs.
   Etat partage via Supabase (table live_scene, ecriture par la fonction scene_set), acces libre comme le reste de Liveplay.
   Mode MJ : s'active en ouvrant "Tour de controle" (#/live/dm) une fois sur l'appareil. */
(function () {
  'use strict';
  const VER = ((document.currentScript && /[?&]v=(\d+)/.exec(document.currentScript.src)) || [])[1] || '';
  const inFrame = window.top !== window.self;
  const miniOn = () => /[?&]mini=1/.test(location.hash);
  const embedOn = () => /[?&]embed=1/.test(location.hash);
  const syncMini = () => { document.documentElement.classList.toggle('lp-mini', inFrame && miniOn()); document.documentElement.classList.toggle('lp-embed', inFrame && embedOn()); };
  // Dans le cadre de la mini-fiche : seulement le mode compact, aucun overlay.
  if (inFrame) { syncMini(); window.addEventListener('hashchange', syncMini); return; }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }, del: k => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
  let gm = false; // toujours Joueur au chargement
  const isGM = () => gm;
  const me = () => LS.get('lp-me');
  const $ = (s, r) => (r || document).querySelector(s);

  let LIB = [], CFG = null, sb = null, scene = {}, rev = -1, closed = false, ovEl = null, gmEl = null, boardEl = null, reBtn = null, full = false;

  /* ---------- identite : joueur ou MJ ---------- */
  function trackWho() {
    const m = /^#\/live\/([^/?]+)/.exec(location.hash);
    if (!m) return;
    if (m[1] === 'dm') { setGM(true); return; }
    if (!isGM()) { LS.set('lp-me', m[1]); if (ovEl) renderSide(); }
  }

  /* ---------- connexion ---------- */
  const loadLib = () => new Promise((res, rej) => {
    if (window.supabase) return res();
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
    s.onload = res; s.onerror = () => rej(new Error('lib'));
    document.head.appendChild(s);
    setTimeout(() => rej(new Error('timeout')), 8000);
  });
  function apply(r) {
    if (!r || r.rev === rev) return;
    rev = r.rev; scene = r.data || {}; closed = false; show();
  }
  async function refetch() {
    if (!sb) return;
    try {
      const { data } = await sb.from('live_scene').select('id,data,rev').in('id', ['main', 'music']);
      (data || []).forEach(r => r.id === 'music' ? applyMusic(r) : apply(r));
    } catch (e) { /* ignore */ }
  }
  async function connect() {
    try {
      CFG = await fetch('data/liveplay.json?v=' + VER).then(r => r.json());
      await loadLib();
      sb = window.supabase.createClient(CFG.supabase.url, CFG.supabase.key, { auth: { persistSession: false } });
      loadTracks();
      await refetch();
      sb.channel('lp-scene').on('postgres_changes', { event: '*', schema: 'public', table: 'live_scene' }, p => p.new && (p.new.id === 'music' ? applyMusic(p.new) : apply(p.new))).subscribe();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) refetch(); });
      setInterval(refetch, 20000);
      if (ovEl) renderSide();
    } catch (e) { /* hors ligne : pas de scene */ }
  }
  async function push(d) {
    if (!sb) return toast('Hors ligne');
    const { data, error } = await sb.rpc('scene_set', { p_data: d || {} });
    if (error) return toast('Envoi impossible : ' + error.message);
    apply({ rev: data, data: d || {} });
  }
  function toast(msg) {
    let t = $('.sc-toast');
    if (!t) { t = document.createElement('div'); t.className = 'sc-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 3200);
  }

  /* ---------- affichage de la scene ---------- */
  const slides = () => Array.isArray(scene.s) ? scene.s : [];
  const onBoard = () => /^#\/mj/.test(location.hash);
  function show() {
    if (boardEl) paintBoard();
    if (isGM() && onBoard()) { closeOv(); if (reBtn) reBtn.hidden = true; return; }
    if (!slides().length) { closeOv(); if (reBtn) reBtn.hidden = true; return; }
    if (closed) { closeOv(); if (reBtn) reBtn.hidden = false; return; }
    if (reBtn) reBtn.hidden = true;
    if (!ovEl) buildOv();
    paint();
  }
  function closeOv() { if (ovEl) { ovEl.remove(); ovEl = null; } document.body.classList.remove('sc-open'); }
  function buildOv() {
    ovEl = document.createElement('div');
    ovEl.id = 'sc-ov';
    ovEl.className = 'sc-ov' + (full ? ' full' : '') + (isGM() ? ' gm' : '');
    ovEl.innerHTML = '<div class="sc-main"><div class="sc-frame"><div class="sc-bgs"></div><div class="sc-ovls"></div></div><div class="sc-cap"><span class="sc-t"></span><div class="sc-dots"></div></div></div><aside class="sc-side"></aside><div class="sc-xs"><button type="button" class="sc-x" aria-label="Fermer la scène">Fermer</button><button type="button" class="sc-stop" data-sc="stop">Arrêter le partage de la scène</button><button type="button" class="gmsw sc-gmsw" data-sc="gmsw" role="switch" aria-checked="' + gm + '" aria-label="Mode MJ"><span class="gl j">Joueur</span><i class="trk" aria-hidden="true"><b></b></i><span class="gl m">MJ</span></button></div>';
    document.body.appendChild(ovEl);
    document.body.classList.add('sc-open');
    ovEl.addEventListener('click', ev => {
      const b = ev.target.closest('[data-sc]'); if (!b) return;
      const a = b.dataset.sc;
      if (a === 'who') { LS.set('lp-me', b.dataset.id); renderSide(); }
      if (a === 'close') { closed = true; show(); return; }
      if (a === 'full') { full = !full; ovEl.classList.toggle('full', full); renderSide(); sizeFrame(); }
      if (a === 'go') nav(+b.dataset.d);
      if (a === 'stop') push({});
      if (a === 'gmsw') setGM(!gm);
      if (a === 'dot') goTo(+b.dataset.i);
    });
    $('.sc-x', ovEl).addEventListener('click', () => { closed = true; show(); });
    window.addEventListener('resize', sizeFrame);
    renderSide();
  }
  function sizeFrame() {
    const m = ovEl && $('.sc-main', ovEl); if (!m) return;
    const w = Math.max(1, Math.floor(Math.min(m.clientWidth * .95, (m.clientHeight - 70) * 4 / 3)));
    ovEl.style.setProperty('--sc-w', w + 'px');
  }
  function paint() {
    const sl = slides(), n = Math.max(0, Math.min(sl.length - 1, scene.n | 0));
    const bgs = $('.sc-bgs', ovEl), ovls = $('.sc-ovls', ovEl);
    if (ovEl.dataset.rev !== String(scene.id) + '|' + sl.map(x => x.i).join(',')) {
      ovEl.dataset.rev = String(scene.id) + '|' + sl.map(x => x.i).join(',');
      bgs.innerHTML = sl.map((x, i) => `<img data-i="${i}" alt="" decoding="async">`).join('');
      const uniq = [...new Set(sl.map(x => x.o).filter(Boolean))];
      ovls.innerHTML = uniq.map(o => `<img data-o="${esc(o)}" src="${esc(o)}" alt="" decoding="async">`).join('');
    }
    bgs.querySelectorAll('img').forEach((im, i) => {
      const near = [n - 1, n, n + 1].map(k => (k + sl.length) % sl.length).includes(i);
      if (near && !im.getAttribute('src')) im.src = sl[i].i;
      im.classList.toggle('on', i === n);
    });
    const cur = sl[n] || {};
    ovls.querySelectorAll('img').forEach(im => im.classList.toggle('on', im.dataset.o === (cur.o || '')));
    $('.sc-t', ovEl).textContent = cur.c || scene.t || '';
    $('.sc-dots', ovEl).innerHTML = sl.length > 1 ? sl.map((_, i) => `<button type="button" data-sc="dot" data-i="${i}" class="${i === n ? 'on' : ''}" aria-label="Image ${i + 1}"></button>`).join('') + (isGM() ? '<button type="button" class="sc-nv" data-sc="go" data-d="-1" aria-label="Précédente">‹</button><button type="button" class="sc-nv" data-sc="go" data-d="1" aria-label="Suivante">›</button>' : '') : '';
    sizeFrame();
    if (gmEl) paintGMState();
  }
  const goTo = i => { if (!isGM()) return; push(Object.assign({}, scene, { n: ((i % slides().length) + slides().length) % slides().length })); };
  const nav = d => goTo((scene.n | 0) + d);

  /* ---------- panneau de droite : mini-fiche ---------- */
  function renderSide() {
    const side = ovEl && $('.sc-side', ovEl); if (!side) return;
    if (isGM()) { side.innerHTML = ''; ovEl.classList.add('gm'); return; }
    ovEl.classList.remove('gm');
    const id = me(), chars = (CFG && CFG.chars) || [];
    if (!id || (chars.length && !chars.some(c => c.id === id))) {
      side.innerHTML = '<div class="sc-who"><h3>Qui es-tu ?</h3><p>Ta fiche s\'affichera ici.</p>' + (chars.length ? chars.map(c => `<button type="button" data-sc="who" data-id="${esc(c.id)}"><img src="${esc(c.chibi)}" alt=""><span>${esc(c.court)}</span></button>`).join('') : '<p>Chargement…</p>') + '</div>';
      return;
    }
    const base = location.pathname.replace(/[^/]*$/, '') + 'index.html';
    const src = `${base}#/live/${encodeURIComponent(id)}${full ? '' : '?mini=1'}`;
    let fr = $('iframe', side);
    const head = `<div class="sc-sh"><span>Ma fiche</span><button type="button" data-sc="full" title="${full ? 'Réduire' : 'Déplier la fiche'}">${full ? 'Réduire' : 'Déplier'}</button><button type="button" class="ch" data-sc="who" data-id="" title="Changer de personnage">Changer</button>${full ? '<button type="button" class="cl" data-sc="close">Fermer la scène</button>' : ''}</div>`;
    if (!fr || fr.dataset.id !== id) {
      side.innerHTML = head + `<iframe title="Fiche de personnage" data-id="${esc(id)}" src="${esc(src)}"></iframe>`;
    } else {
      $('.sc-sh', side).outerHTML = head;
      if (fr.dataset.full !== String(full)) fr.contentWindow.location.hash = src.slice(src.indexOf('#'));
    }
    $('iframe', side).dataset.full = String(full);
  }

  /* ---------- bouton de reouverture ---------- */
  function mountReopen() {
    reBtn = document.createElement('button');
    reBtn.type = 'button'; reBtn.className = 'sc-reopen'; reBtn.hidden = true; reBtn.textContent = 'Scène en cours';
    reBtn.addEventListener('click', () => { closed = false; show(); });
    document.body.appendChild(reBtn);
  }

  /* ---------- musique partagee ---------- */
  let mrev = -1, music = {}, aud = null, chip = null, locked = false;
  const getSlider = () => { const v = parseFloat(LS.get('lp-vol')); return isFinite(v) ? Math.max(0, Math.min(1, v)) : .5; };
  const getVol = () => Math.pow(getSlider(), 3);
  const isMuted = () => LS.get('lp-mute') === '1';
  const audio = () => { if (!aud) { aud = new Audio(); aud.preload = 'auto'; aud.addEventListener('error', () => { if (aud.dataset.src) toast('Piste indisponible : ' + (music.t || '')); }); } return aud; };
  function applyMusic(r) {
    if (!r || r.rev === mrev) return;
    mrev = r.rev; music = r.data || {};
    syncAudio(); paintChip(); paintMusic();
  }
  function syncAudio() {
    const a = audio();
    if (!music.src || !music.on) { a.pause(); locked = false; return; }
    if (a.dataset.src !== music.src) { a.src = music.src; a.dataset.src = music.src; }
    a.loop = !!music.loop; a.volume = getVol(); a.muted = isMuted();
    const go = () => {
      let t = (music.from || 0) + Math.max(0, (Date.now() - (music.at || Date.now())) / 1000);
      if (a.duration && isFinite(a.duration)) t = music.loop ? t % a.duration : Math.min(t, a.duration - .05);
      try { a.currentTime = t; } catch (e) { /* ignore */ }
      a.play().then(() => { locked = false; paintChip(); }).catch(() => { locked = true; paintChip(); });
    };
    if (a.readyState >= 1) go(); else a.addEventListener('loadedmetadata', go, { once: true });
  }
  async function pushMusic(d) {
    if (!sb) return toast('Hors ligne');
    const { data, error } = await sb.rpc('music_set', { p_data: d || {} });
    if (error) return toast('Envoi impossible : ' + error.message);
    applyMusic({ rev: data, data: Object.assign({}, d, { at: Date.now() }) });
  }
  const IC = {
    play: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 4.5h4v15H6zM14 4.5h4v15h-4z" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6h12v12H6z" fill="currentColor"/></svg>',
    loop: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
    vol: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    mute: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4z" fill="currentColor"/><path d="M22 9l-6 6"/><path d="M16 9l6 6"/></svg>'
  };
  function paintChip() {
    const show = !!(music.src && music.on);
    if (!show) { if (chip) { chip.remove(); chip = null; } return; }
    if (!chip) {
      chip = document.createElement('div'); chip.className = 'sc-music';
      chip.addEventListener('click', ev => {
        const b = ev.target.closest('[data-m]'); if (!b) return;
        if (b.dataset.m === 'on') { locked = false; syncAudio(); }
        if (b.dataset.m === 'mute') { LS.set('lp-mute', isMuted() ? '0' : '1'); audio().muted = isMuted(); paintChip(); }
      });
      chip.addEventListener('input', ev => { if (ev.target.dataset.m === 'vol') { LS.set('lp-vol', ev.target.value); audio().volume = getVol(); } });
      document.body.appendChild(chip);
    }
    chip.innerHTML = `<span class="ic">${IC.vol}</span><span class="t">${esc(music.t || 'Musique')}</span>` + (locked ? '<button type="button" data-m="on" class="on">Activer le son</button>' : `<button type="button" data-m="mute" class="ib${isMuted() ? ' act' : ''}" aria-label="${isMuted() ? 'Réactiver le son' : 'Couper le son'}" title="${isMuted() ? 'Réactiver le son' : 'Couper le son'}">${isMuted() ? IC.mute : IC.vol}</button><input type="range" min="0" max="1" step="0.01" value="${getSlider()}" data-m="vol" aria-label="Volume">`);
  }
  // Les navigateurs exigent un geste de l'utilisateur : le premier clic relance la lecture bloquée.
  ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => { if (locked) { locked = false; syncAudio(); } }, { capture: true }));

  /* ---------- mode MJ : bascule et tableau de bord ---------- */
  const SEL_KEY = 'lp-gm-sel';
  const sel = () => { try { return JSON.parse(LS.get(SEL_KEY) || '{}'); } catch (e) { return {}; } };
  const setSel = o => LS.set(SEL_KEY, JSON.stringify(Object.assign(sel(), o)));
  const CX = () => window.__codex;
  const kidsOf = (id, types) => ((CX().KIDS[id] || []).filter(k => !k.redirige && (!types || types.includes(k.type))));
  function setGM(on) {
    gm = !!on;
    document.documentElement.classList.toggle('gm', gm);
    document.querySelectorAll('.gmsw').forEach(el => el.setAttribute('aria-checked', String(gm)));
    const t = $('#mjbtn'); if (t) t.hidden = !gm;
    if (!gm) { closeBoard(); if (onBoard()) location.hash = '#/'; }
    if (ovEl) { ovEl.classList.toggle('gm', gm); renderSide(); }
    route();
    window.dispatchEvent(new CustomEvent('codex:gm', { detail: { on: gm } }));
  }
  function mountSwitch() {
    const sw = $('#gmsw'); if (!sw || sw.dataset.on) return;
    sw.dataset.on = '1';
    sw.addEventListener('click', () => setGM(!gm));
    const t = $('#mjbtn');
    if (t) t.addEventListener('click', ev => { ev.preventDefault(); location.hash = '#/mj'; });
  }
  function route() {
    const t = $('#mjbtn'); if (t) t.classList.toggle('on', isGM() && onBoard());
    if (isGM() && onBoard()) openBoard(); else closeBoard();
    show();
  }
  function closeBoard() { if (boardEl) { boardEl.remove(); boardEl = null; gmEl = null; document.body.classList.remove('mj-open'); } }
  function openBoard() {
    if (boardEl) return;
    if (!CX() || !CX().DB.length) { setTimeout(() => { if (isGM() && onBoard()) openBoard(); }, 400); return; }
    const top = $('header.top');
    boardEl = document.createElement('div');
    boardEl.id = 'mj-board'; boardEl.className = 'mj-board';
    boardEl.style.setProperty('--mj-top', (top ? top.getBoundingClientRect().bottom : 60) + 'px');
    const base = location.pathname.replace(/[^/]*$/, '') + 'index.html';
    boardEl.innerHTML = `
      <div class="mj-left">
        <section class="mj-q mj-live"><header><b>En diffusion</b><span class="mj-st"></span></header><div class="mj-qb"><div class="mj-prev"><div class="mj-frame"><img class="bg" alt=""><img class="ov" alt=""></div><p class="mj-cap"></p><div class="mj-nav"></div></div></div></section>
        <section class="mj-q mj-pick"><header><b>Choisir une scène</b><span class="sc-gs"></span></header><div class="mj-qb sc-gb"></div></section>
        <section class="mj-q mj-music"><header><b>Musique</b><span class="mj-mst"></span></header><div class="mj-qb"></div></section>
        <section class="mj-q mj-free"><header><b>Libre</b></header><div class="mj-qb"><p class="mj-note">Emplacement disponible pour un futur outil.</p></div></section>
      </div>
      <aside class="mj-q mj-chars"><header><b>Tour de contrôle</b></header><div class="mj-qb"><iframe title="Tour de contrôle des personnages" src="${esc(base)}#/live/dm?embed=1"></iframe></div></aside>`;
    document.body.appendChild(boardEl);
    document.body.classList.add('mj-open');
    gmEl = $('.mj-pick', boardEl);
    boardEl.addEventListener('click', onGMClick);
    boardEl.addEventListener('input', ev => { if (ev.target.id === 'sc-q') { setSel({ q: ev.target.value }); paintList(); } if (ev.target.id === 'mj-mq') { mq = ev.target.value; paintMusic(true); } });
    boardEl.addEventListener('change', ev => {
      const t = ev.target; if (!t.dataset.lvl) return;
      if (t.dataset.lvl === 'c') setSel({ c: t.value, r: '', l: '' });
      if (t.dataset.lvl === 'r') setSel({ r: t.value, l: '' });
      if (t.dataset.lvl === 'l') setSel({ l: t.value });
      paintGM();
    });
    paintGM(); paintBoard(); paintMusic();
  }
  function paintBoard() {
    if (!boardEl) return;
    const sl = slides(), n = Math.max(0, Math.min(sl.length - 1, scene.n | 0)), cur = sl[n];
    $('.mj-st', boardEl).textContent = sl.length ? (scene.t || '') : 'Aucune scène partagée';
    const prev = $('.mj-prev', boardEl);
    prev.classList.toggle('empty', !sl.length);
    const bg = $('.bg', prev), ov = $('.ov', prev);
    if (cur) { if (bg.getAttribute('src') !== cur.i) bg.src = cur.i; if (cur.o) { if (ov.getAttribute('src') !== cur.o) ov.src = cur.o; ov.style.display = ''; } else ov.style.display = 'none'; bg.style.display = ''; } else { bg.removeAttribute('src'); ov.removeAttribute('src'); bg.style.display = ov.style.display = 'none'; }
    $('.mj-cap', prev).textContent = cur ? (cur.c || '') : 'Choisis une scène dans le panneau voisin.';
    $('.mj-nav', prev).innerHTML = sl.length ? `${sl.length > 1 ? '<button type="button" data-g="go" data-d="-1" aria-label="Précédente">‹</button><span>' + (n + 1) + ' / ' + sl.length + '</span><button type="button" data-g="go" data-d="1" aria-label="Suivante">›</button>' : ''}<button type="button" class="stop" data-g="stop">Arrêter le partage de la scène</button>` : '';
    paintGMState();
  }
  let mq = '';
  const ALBUMS = ['Balamor', 'Minauros', 'Dis', 'Roshen Buru', 'Havre Noir', 'Port Doëlan', 'Individuelle'];
  const ALK = 'lp-gm-album';
  const albumOf = n => /^(\d+[.\s]+)?Balamor/i.test(n) ? 'Balamor' : /Minauros/i.test(n) ? 'Minauros' : /^Dis\b/.test(n) ? 'Dis' : /Roshen Buru/i.test(n) ? 'Roshen Buru' : /^Havre Noir/i.test(n) ? 'Havre Noir' : /^Port Do[eë]lan/i.test(n) ? 'Port Doëlan' : 'Individuelle';
  const titleOf = n => {
    let t = n.replace(/\.[a-z0-9]+$/i, '').replace(/\s*\((?:\d+(?:\.\d+)?x|\d)\)/g, '').replace(/^\d+[.\s]+\s*/, '').replace(/\s+/g, ' ').trim();
    const al = albumOf(n);
    if (al !== 'Individuelle') { t = t.replace(/^(?:Hell\s*-\s*)?(?:Balamor|Dis|Minauros|Roshen Buru|Havre Noir|Port Do[eë]lan)\s*(?:-\s*)?/i, '').trim(); const m = /^\((.*)\)(.*)$/.exec(t); if (m) t = (m[1] + m[2]).trim(); }
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : n;
  };
  async function loadTracks() {
    try {
      const { data, error } = await sb.storage.from('music').list('', { limit: 1000, sortBy: { column: 'name', order: 'asc' } });
      if (error) throw error;
      LIB = (data || []).filter(f => /\.(mp3|m4a|ogg|wav)$/i.test(f.name)).map(f => ({ n: f.name, t: titleOf(f.name), album: albumOf(f.name), src: sb.storage.from('music').getPublicUrl(f.name).data.publicUrl }))
        .sort((x, y) => x.n.localeCompare(y.n, 'fr', { numeric: true }));
      const seen = new Set(), norm = x => (x.album + '|' + x.t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
      LIB = LIB.filter(x => { const k = norm(x); if (seen.has(k)) return false; seen.add(k); return true; });
    } catch (e) { LIB = []; }
    paintMusic();
  }
  const loopPref = () => LS.get('lp-gm-loop') !== '0';
  const curAlbum = () => LS.get(ALK) || 'Tous';
  const tracks = () => LIB;
  function paintMusic(listOnly) {
    const b = boardEl && $('.mj-music .mj-qb', boardEl); if (!b) return;
    const st = $('.mj-mst', boardEl); if (st) st.textContent = music.src ? (music.on ? 'En lecture : ' : 'En pause : ') + (music.t || '') : 'Silence';
    const q = mq.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const al = curAlbum();
    const list = tracks().filter(t => (al === 'Tous' || t.album === al) && (!q || (t.t + ' ' + t.album).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q)));
    const rows = list.map(t => { const on = music.src === t.src && music.on; return `<div class="mj-trk${on ? ' on' : ''}"><span class="n">${esc(t.t)}${al === 'Tous' ? '<small>, ' + esc(t.album) + '</small>' : ''}</span><button type="button" class="ib" data-g="mplay" data-src="${esc(t.src)}" data-t="${esc(t.t)}" aria-label="Lancer ${esc(t.t)}" title="Lancer">${IC.play}</button></div>`; }).join('') || '<p class="mj-note">Aucune piste dans ce filtre.</p>';
    if (listOnly && $('.mj-tl', b)) { $('.mj-tl', b).innerHTML = rows; return; }
    const cnt = a => a === 'Tous' ? LIB.length : LIB.filter(t => t.album === a).length;
    const present = ALBUMS.filter(a => cnt(a));
    const chips = ['Tous'].concat(present).map(a => `<button type="button" class="mj-al${a === al ? ' act' : ''}" data-g="malb" data-a="${esc(a)}">${esc(a)}<i>${cnt(a)}</i></button>`).join('');
    b.innerHTML = `<div class="mj-ctl"><button type="button" class="ib" data-g="mpause" ${music.src ? '' : 'disabled'} aria-label="${music.on ? 'Pause' : 'Reprendre'}" title="${music.on ? 'Pause' : 'Reprendre'}">${music.on ? IC.pause : IC.play}</button><button type="button" class="ib${loopPref() ? ' act' : ''}" data-g="mloop" aria-pressed="${loopPref()}" aria-label="Boucle" title="Boucle">${IC.loop}</button><button type="button" class="ib stop" data-g="mstop" ${music.src ? '' : 'disabled'} aria-label="Arrêter la musique" title="Arrêter la musique">${IC.stop}</button></div>
      <div class="mj-als">${chips}</div>
      <input id="mj-mq" type="search" placeholder="Filtrer les pistes" value="${esc(mq)}" autocomplete="off">
      <div class="mj-tl">${rows}</div>`;
  }
  function paintGMState() {
    const gs = gmEl && $('.sc-gs', gmEl); if (!gs) return;
    gs.textContent = '';
    const stop = $('[data-g="stop"]', gmEl); if (stop) stop.disabled = !slides().length;
  }
  function paintGM() {
    const b = $('.sc-gb', gmEl), s = sel(), cx = CX();
    const conts = cx.DB.filter(e => e.type === 'continent' && !e.locked);
    const regs = s.c ? kidsOf(s.c, ['region']) : [];
    const parent = s.r || s.c;
    const places = parent ? kidsOf(parent, ['ville', 'evenement', 'lieu', 'organisation', 'clan']) : [];
    const opt = (list, v, ph) => `<option value="">${ph}</option>` + list.map(e => `<option value="${esc(e.id)}"${e.id === v ? ' selected' : ''}>${esc(e.nom)}</option>`).join('');
    b.innerHTML = `<div class="sc-sel"><select data-lvl="c" aria-label="Continent">${opt(conts, s.c, 'Continent')}</select>${regs.length ? `<select data-lvl="r" aria-label="Région">${opt(regs, s.r, 'Région')}</select>` : ''}${places.length ? `<select data-lvl="l" aria-label="Ville ou lieu">${opt(places, s.l, 'Ville ou lieu')}</select>` : ''}</div>
      <div class="sc-tabs"><button type="button" data-g="tab" data-v="pnj" class="${s.tab !== 'land' ? 'on' : ''}">Paquets PNJ</button><button type="button" data-g="tab" data-v="land" class="${s.tab === 'land' ? 'on' : ''}">Landscapes</button></div>
      <input id="sc-q" type="search" placeholder="Filtrer" value="${esc(s.q || '')}" autocomplete="off">
      <div class="sc-list"></div>
      <footer><button type="button" data-g="stop">Arrêter le partage de la scène</button></footer>`;
    paintList(); paintGMState();
  }
  function descendants(root) {
    const out = [root], seen = new Set([root.id]);
    for (let i = 0; i < out.length; i++) kidsOf(out[i].id).forEach(k => { if (k.type !== 'pnj' && k.type !== 'pj' && !seen.has(k.id)) { seen.add(k.id); out.push(k); } });
    return out;
  }
  function paintList() {
    const list = $('.sc-list', gmEl); if (!list) return;
    const s = sel(), cx = CX(), node = cx.BY[s.l || s.r || s.c];
    if (!node) { list.innerHTML = '<p class="sc-empty">Choisis un continent, une région, puis une ville.</p>'; return; }
    const q = (s.q || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const fit = t => !q || String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q);
    const places = descendants(node);
    if (s.tab === 'land') {
      const groups = places.filter(p => p.galerie && p.galerie.length && fit(p.nom)).map(p => `<section><h4>${esc(p.nom)}</h4><div class="sc-grid">${p.galerie.map((g, i) => `<button type="button" data-g="land" data-id="${esc(p.id)}" data-i="${i}" title="${esc(g.legende || p.nom)}"><img loading="lazy" decoding="async" src="${esc(g.img)}" alt=""><span>${esc(g.legende || '')}</span></button>`).join('')}</div></section>`);
      list.innerHTML = groups.join('') || '<p class="sc-empty">Aucun landscape ici.</p>';
      return;
    }
    const seen = new Set(), pn = [];
    places.forEach(pl => cx.pnjsAt(pl).forEach(p => { if (!seen.has(p.id) && p.type === 'pnj' && !p.redirige && (p.ovl || (p.formes || []).some(f => f.ovl) || (p.etapes || []).some(f => f.ovl)) && fit(p.nom + ' ' + (p.titre || ''))) { seen.add(p.id); pn.push(p); } }));
    pn.sort((a, b) => (a.ordre ?? 99) - (b.ordre ?? 99) || a.nom.localeCompare(b.nom, 'fr'));
    list.innerHTML = pn.map(p => `<button type="button" class="sc-pnj" data-g="pnj" data-id="${esc(p.id)}"><img loading="lazy" decoding="async" src="${esc(p.img || '')}" alt=""><span class="t"><b>${esc(p.nom)}</b>${p.titre ? '<small>, ' + esc(p.titre) + '</small>' : ''}</span></button>`).join('') || '<p class="sc-empty">Aucun paquet PNJ ici.</p>';
  }
  function onGMClick(ev) {
    const b = ev.target.closest('[data-g]'); if (!b) return;
    const a = b.dataset.g, cx = CX();
    if (a === 'go') return nav(+b.dataset.d);
    if (a === 'mplay') return pushMusic({ src: b.dataset.src, t: b.dataset.t, on: true, loop: loopPref(), from: 0 });
    if (a === 'mpause') { const on = !music.on, pos = aud && isFinite(aud.currentTime) ? aud.currentTime : 0; return pushMusic({ src: music.src, t: music.t, loop: !!music.loop, on, from: on ? (music.pos || pos) : 0, pos }); }
    if (a === 'mloop') { LS.set('lp-gm-loop', loopPref() ? '0' : '1'); if (!music.src) return paintMusic(); } if (a === 'mloop') return pushMusic({ src: music.src, t: music.t, on: !!music.on, loop: loopPref(), from: aud && music.on ? aud.currentTime : (music.pos || 0) });
    if (a === 'mstop') return pushMusic({});
    if (a === 'malb') { LS.set(ALK, b.dataset.a); return paintMusic(); }
    if (a === 'stop') return push({});
    if (a === 'tab') { setSel({ tab: b.dataset.v }); paintGM(); return; }
    if (a === 'pnj') {
      const e = cx.BY[b.dataset.id], s = cx.sceneOf(e), gal = (s && s.gallery) || [];
      const sl = gal.map(g => ({ i: g.img, o: g.ovl || (g.cut && g.cut.ovl) || '', c: g.legende || '' })).filter(x => x.i);
      if (!sl.some(x => x.o)) return toast('Pas de paquet pour ' + e.nom);
      return push({ k: 'pnj', id: e.id, t: e.nom + (e.titre ? ', ' + e.titre : ''), s: sl, n: 0 });
    }
    if (a === 'land') {
      const e = cx.BY[b.dataset.id], sl = (e.galerie || []).map(g => ({ i: g.img, o: '', c: g.legende || e.nom }));
      return push({ k: 'land', id: e.id, t: e.nom, s: sl, n: +b.dataset.i || 0 });
    }
  }

  /* ---------- demarrage ---------- */
  function start() {
    mountReopen(); mountSwitch(); trackWho(); window.addEventListener('hashchange', () => { trackWho(); route(); });
    route();
    connect();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
