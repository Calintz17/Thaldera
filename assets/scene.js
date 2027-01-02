/* Scene en direct : le MJ pousse un paquet (PNJ + paysage + texte) ou un paysage seul en plein ecran chez tous les joueurs.
   Etat partage via Supabase (table live_scene, ecriture par la fonction scene_set), acces libre comme le reste de Liveplay.
   Mode MJ : s'active en ouvrant "Tour de controle" (#/live/dm) une fois sur l'appareil. */
(function () {
  'use strict';
  const VER = ((document.currentScript && /[?&]v=(\d+)/.exec(document.currentScript.src)) || [])[1] || '';
  const inFrame = window.top !== window.self;
  const miniOn = () => /[?&]mini=1/.test(location.hash);
  const embedOn = () => /[?&]embed=1/.test(location.hash);
  const syncMini = () => { document.documentElement.classList.toggle('lp-mini', inFrame && miniOn()); document.documentElement.classList.toggle('lp-embed', inFrame && embedOn()); document.documentElement.classList.toggle('lp-solo', inFrame && /[?&]solo=1/.test(location.hash)); };
  // Dans le cadre de la mini-fiche : seulement le mode compact, aucun overlay.
  if (inFrame) {
    syncMini(); window.addEventListener('hashchange', syncMini);
    window.addEventListener('message', ev => {
      const d = ev.data; if (!d || typeof d.lpTurn === 'undefined') return;
      const h = document.documentElement; h.classList.toggle('lp-turn', !!(d.lpTurn && d.lpTurn.on));
      h.style.setProperty('--turn', JSON.stringify(((d.lpTurn && d.lpTurn.name) || '') + "'s turn"));
    });
    return;
  }

  /* fiche ouverte en grand par le MJ : iframe plein ecran sans l'en-tete du Codex, bouton de retour a la scene */
  function closeFiche() { const o = document.getElementById('mj-fiche'); if (o) o.remove(); }
  function openFiche(id) {
    closeFiche();
    const base = location.pathname.replace(/[^/]*$/, '') + 'index.html', o = document.createElement('div'); o.id = 'mj-fiche'; o.className = 'mj-fiche';
    o.innerHTML = '<iframe title="Fiche du personnage" src="' + esc(base + '#/live/' + encodeURIComponent(id) + '?solo=1') + '"></iframe><button type="button" class="mj-fback">Revenir sur la scène</button>';
    document.body.appendChild(o);
    $('.mj-fback', o).addEventListener('click', closeFiche);
    const fr = $('iframe', o); fr.style.visibility = 'hidden'; let n = 0;
    const tm = setInterval(() => { n++; let ok = false; try { ok = !!fr.contentDocument.querySelector('.lp-top'); } catch (e) { ok = n > 2; } if (ok || n > 80) { clearInterval(tm); fr.style.visibility = ''; } }, 60);
  }
  window.addEventListener('message', ev => { const d = ev.data; if (d && d.lpOpen && ev.origin === location.origin) openFiche(String(d.lpOpen)); });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeFiche(); });

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }, del: k => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
  let gm = false; // toujours Joueur au chargement
  const isGM = () => gm;
  // Verrou MJ : le code se tape dans la barre de recherche (Entree). Seule l'empreinte est stockee ici.
  const GMH = 'b74db64bad94453fc4a908286edbb50b93818ac847ef5daccf521e2b0db1e6f8';
  const unlocked = () => LS.get('thal-gmk') === GMH;
  const sha = async v => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('thal:' + v)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const applyLock = () => { document.documentElement.classList.toggle('gm-ok', unlocked()); if (!unlocked() && gm) setGM(false); };
  applyLock();
  document.addEventListener('keydown', async ev => {
    const q = ev.target; if (ev.key !== 'Enter' || !q || q.id !== 'q') return;
    const v = (q.value || '').trim(); if (v.length < 6 || !(window.crypto && crypto.subtle)) return;
    let h = ''; try { h = await sha(v); } catch (e) { return; }
    if (h !== GMH) return;
    const on = !unlocked(); LS.set('thal-gmk', on ? GMH : '');
    q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); q.blur();
    applyLock(); toast(on ? 'Mode MJ déverrouillé sur cet appareil' : 'Mode MJ verrouillé');
  }, true);
  const me = () => LS.get('lp-me');
  const $ = (s, r) => (r || document).querySelector(s);

  let pickEl = null, musEl = null, msgEl = null, iniEl = null, mode = LS.get('lp-gm-mode') === 'map' ? 'map' : 'assets', lastKind = '', LIB = [], CFG = null, sb = null, scene = {}, rev = -1, closed = false, ovEl = null, gmEl = null, boardEl = null, reBtn = null, full = false;

  /* ---------- identite : joueur ou MJ ---------- */
  function trackWho() {
    const m = /^#\/live\/([^/?]+)/.exec(location.hash);
    if (!m) return;
    if (m[1] === 'dm') { setGM(true); return; }
    if (!isGM()) { LS.set('lp-me', m[1]); if (ovEl) renderSide(); window.dispatchEvent(new CustomEvent('codex:who')); }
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
  /* partage aux joueurs : le MJ peut masquer l'ecran partage sans perdre son propre affichage (v450).
     shareOn : null = pas encore connu, false = les joueurs ne voient rien, true = les joueurs voient la scene du MJ */
  let shareOn = null, lrev = 0;
  const hasScene = d => !!(d && ((d.s && d.s.length) || d.k || d.t));
  const derive = () => { if (shareOn === null) shareOn = hasScene(scene); };
  function apply(r) {
    if (!r || r.rev === rev) return;
    if (isGM()) { if (shareOn === null) shareOn = hasScene(r.data); else if (!shareOn) return; }
    rev = r.rev; scene = r.data || {}; closed = false; show();
  }
  async function refetch() {
    if (!sb) return;
    try {
      const { data } = await sb.from('live_scene').select('id,data,rev').in('id', ['main', 'music', 'init', 'timer', 'msg']);
      (data || []).forEach(r => r.id === 'msg' ? applyMsg(r) : r.id === 'music' ? applyMusic(r) : r.id === 'init' ? applyInit(r) : r.id === 'timer' ? applyTimer(r) : apply(r));
    } catch (e) { /* ignore */ }
  }
  async function connect() {
    try {
      CFG = await fetch('data/live-light.json?v=' + VER).then(r => r.json());
      try { PHASES = await fetch('data/map-phases.json?v=' + VER).then(r => r.json()); } catch (e) { PHASES = []; }
      await loadLib();
      sb = window.supabase.createClient(CFG.supabase.url, CFG.supabase.key, { auth: { persistSession: false } });
      if (window.__vtt) { window.__vtt.attach({ sb, isGM, toast, cfg: CFG }); window.__vtt.hooks.statusInit = paintPlayerInit; window.__vtt.hooks.hp = () => paintInit(); window.__vtt.hooks.phases = () => (isMap() && scene.ph && scene.ph.l) ? { l: scene.ph.l, i: scene.ph.i | 0 } : null; window.__vtt.hooks.phaseSet = i => { const g = PHASES.find(x => scene.ph && x.id === scene.ph.g), s = g && phaseScene(g, i); if (!s) return toast('Phase introuvable'); if (i === (scene.ph.i | 0)) return; push(Object.assign({}, scene, { s: s.s, t: s.t, ph: s.ph })); }; window.__vtt.hooks.liteFx = fx => { if (isGM()) push(Object.assign({}, scene, { fx })); }; window.__vtt.hooks.initToggle = () => { init.on = !init.on; saveInit(); }; window.__vtt.setInitOn(init.on); window.__vtt.hooks.timer = { get: () => timer, fmt: () => tFmt(tElapsed()), act: tAct }; window.__vtt.hooks.addInit = list => { let n = 0; list.forEach(t => { if (init.l.some(x => x.tk === t.tk)) return; const ex = t.pj && init.l.find(x => x.pj === t.pj && !x.tk); if (ex) { ex.tk = t.tk; n++; return; } init.l.push({ id: newId(), n: t.n || 'Token', v: 0, pj: t.pj || '', tk: t.tk }); n++; }); if (!n) return toast('Déjà dans l\'initiative'); init.on = true; saveInit(); toast(n + ' ajouté' + (n > 1 ? 's' : '') + ' à l\'initiative'); }; }
      loadTracks();
      await refetch(); paintMsg();
      sb.channel('lp-scene').on('postgres_changes', { event: '*', schema: 'public', table: 'live_scene' }, p => p.new && (p.new.id === 'waiting' ? window.dispatchEvent(new CustomEvent('codex:waiting', { detail: p.new })) : p.new.id === 'msg' ? applyMsg(p.new) : p.new.id === 'music' ? applyMusic(p.new) : p.new.id === 'init' ? applyInit(p.new) : p.new.id === 'timer' ? applyTimer(p.new) : apply(p.new))).subscribe();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) refetch(); });
      setInterval(() => { if (!document.hidden) refetch(); }, 20000);
      if (ovEl) renderSide();
    } catch (e) { /* hors ligne : pas de scene */ }
  }
  /* asset precedent : le MJ bascule d'un affichage a l'autre (map, document, landscape) sans repasser par la liste */
  let prevScene = null; try { prevScene = JSON.parse(LS.get('lp-prev-scene') || 'null'); } catch (e) { prevScene = null; }
  const sceneKey = x => x && (x.k || x.t || (x.s && x.s.length)) ? (x.k || '') + '|' + (x.id || '') + '|' + (x.n || 0) : '';
  const keepPrev = d => { if (sceneKey(scene) && sceneKey(scene) !== sceneKey(d)) { prevScene = scene; try { LS.set('lp-prev-scene', JSON.stringify(prevScene)); } catch (e) { /* ignore */ } } };
  async function setShare(on) {
    if (!sb) return toast('Hors ligne');
    on = !!on; const was = shareOn; derive();
    if (!on) shareOn = false;
    const { data, error } = await sb.rpc('scene_set', { p_data: on ? (scene || {}) : {} });
    if (error) { shareOn = was; paintGMState(); return toast('Envoi impossible : ' + error.message); }
    if (on) { shareOn = true; rev = data; }
    toast(on ? 'Les joueurs voient ton écran' : 'Écran masqué aux joueurs');
    paintGMState();
  }
  const shareNow = () => shareOn === null ? hasScene(scene) : shareOn;
  const stopAct = () => (isGM() && shareOn) ? setShare(false) : push({});
  async function push(d) {
    if (!sb) return toast('Hors ligne');
    if (isGM()) derive();
    if (isGM() && !shareOn) { keepPrev(d); rev = 'L' + (++lrev); scene = d || {}; closed = false; show(); paintGMState(); return; }
    const { data, error } = await sb.rpc('scene_set', { p_data: d || {} });
    if (error) return toast('Envoi impossible : ' + error.message);
    keepPrev(d);
    apply({ rev: data, data: d || {} });
    paintGMState();
  }
  const goBack = () => { if (!prevScene || !sceneKey(prevScene)) return toast('Aucun asset précédent'); return push(prevScene); };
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
    if (isGM() && slides().length) { closeOv(); if (reBtn) reBtn.hidden = false; return; }
    if (!slides().length) { if (ovEl && fsOn() && !isGM()) { paint(); return; } closeOv(); if (reBtn) reBtn.hidden = true; return; }
    if (closed) { closeOv(); if (reBtn) reBtn.hidden = false; return; }
    if (reBtn) reBtn.hidden = true;
    if (!ovEl) buildOv();
    paint();
  }
  function closeOv() { const V = window.__vtt; if (V && V.unmountLite && ovEl) V.unmountLite(ovEl); if (V && ovEl && V.host() && ovEl.contains(V.host())) V.unmount(); if (ovEl) { if (tEl && ovEl.contains(tEl)) document.body.appendChild(tEl); ovEl.remove(); ovEl = null; } document.body.classList.remove('sc-open'); }
  /* ---------- plein ecran de la scene (v418) : image, effets, tokens, sans aucun menu ---------- */
  const FS_IN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';
  const FS_OUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7"/></svg>';
  const FS_OK = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  const FSBTN = '<button type="button" class="sc-fs" data-sc="fs" aria-label="Plein écran" aria-pressed="false" title="Plein écran (Échap pour quitter)"' + (FS_OK ? '' : ' hidden') + '>' + FS_IN + '</button>';
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  const fsOn = () => !!(ovEl && fsEl() === ovEl);
  function fsToggle() {
    if (!ovEl) return;
    if (fsOn()) { const x = document.exitFullscreen || document.webkitExitFullscreen; if (x) { const p = x.call(document); if (p && p.catch) p.catch(() => {}); } return; }
    const r = ovEl.requestFullscreen || ovEl.webkitRequestFullscreen;
    if (!r) return toast('Plein écran indisponible sur ce navigateur');
    const p = r.call(ovEl, { navigationUI: 'hide' });
    if (p && p.catch) p.catch(() => toast('Plein écran refusé par le navigateur'));
  }
  function onFsChange() {
    const on = fsOn();
    if (ovEl) {
      ovEl.classList.toggle('fs', on);
      ovEl.querySelectorAll('.sc-fs').forEach(b => { b.innerHTML = on ? FS_OUT : FS_IN; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Quitter le plein écran' : 'Plein écran'); b.title = on ? 'Quitter le plein écran (Échap)' : 'Plein écran (Échap pour quitter)'; });
      if (on && ovEl._wake) ovEl._wake();
    }
    if (tEl) (on ? ovEl : document.body).appendChild(tEl);
    sizeFrame(); window.dispatchEvent(new Event('resize'));
    if (ovEl && isMap()) setTimeout(() => { const f = ovEl && $('.vtt-tools [data-t="fit"]', ovEl); if (f) f.click(); }, 150);
    if (ovEl && !on) show();
  }
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);
  function buildOv() {
    ovEl = document.createElement('div');
    ovEl.id = 'sc-ov';
    ovEl.className = 'sc-ov' + (full ? ' full' : '') + (isGM() ? ' gm' : '');
    ovEl.innerHTML = '<div class="sc-main"><div class="sc-vtt"></div><div class="sc-frame"><div class="sc-bgs"></div><div class="sc-ovls"></div></div><div class="sc-cap"><span class="sc-t"></span><div class="sc-dots"></div>' + FSBTN + '</div>' + FSBTN.replace('class="sc-fs"', 'class="sc-fs fl"') + '</div><aside class="sc-side"></aside><div class="sc-xs"><button type="button" class="sc-x" aria-label="Fermer la scène">Fermer</button><button type="button" class="sc-stop" data-sc="stop">Arrêter le partage de la scène</button><button type="button" class="gmsw sc-gmsw" data-sc="gmsw" role="switch" aria-checked="' + gm + '" aria-label="Mode MJ"><span class="gl j">Joueur</span><i class="trk" aria-hidden="true"><b></b></i><span class="gl m">MJ</span></button></div>';
    document.body.appendChild(ovEl);
    document.body.classList.add('sc-open');
    ovEl.addEventListener('click', ev => {
      const b = ev.target.closest('[data-sc]'); if (!b) return;
      const a = b.dataset.sc;
      if (a === 'who') { LS.set('lp-me', b.dataset.id); renderSide(); window.dispatchEvent(new CustomEvent('codex:who')); }
      if (a === 'close') { closed = true; show(); return; }
      if (a === 'full') { full = !full; ovEl.classList.toggle('full', full); renderSide(); sizeFrame(); }
      if (a === 'go') nav(+b.dataset.d);
      if (a === 'stop') stopAct();
      if (a === 'gmsw') setGM(!gm);
      if (a === 'dot') goTo(+b.dataset.i);
      if (a === 'fs') fsToggle();
    });
    { const el = ovEl; let it = 0; const wake = () => { el.classList.add('act'); clearTimeout(it); it = setTimeout(() => el.classList.remove('act'), 2500); }; el.addEventListener('mousemove', wake); el._wake = wake; }
    $('.sc-x', ovEl).addEventListener('click', () => { closed = true; show(); });
    window.addEventListener('resize', sizeFrame);
    renderSide(); sizeFrame();
  }
  function sizeFrame() {
    if (ovEl) { const h = $('header.top'); ovEl.style.setProperty('--sc-top', (h ? Math.max(0, Math.round(h.getBoundingClientRect().bottom)) : 0) + 'px'); }
    const m = ovEl && $('.sc-main', ovEl); if (!m) return;
    const w = Math.max(1, Math.floor(Math.min(m.clientWidth * .95, (m.clientHeight - 70) * (ovEl.classList.contains('doc') ? 3 / 4 : 4 / 3))));
    ovEl.style.setProperty('--sc-w', w + 'px');
  }
  const isMap = () => scene.k === 'map' && slides().length > 0;
  function mapIn(host) { const V = window.__vtt; if (!V) return; const id = String(scene.id), pi = (scene.ph && scene.ph.i) | 0; V.setMap({ id, wid: pi ? id + '~p' + (pi + 1) : id, src: slides()[0].i, title: scene.t }); V.mount(host); if (V.phaseUi) V.phaseUi(); }
  function paint() {
    ovEl.classList.toggle('map', isMap());
    { const dc = scene.k === 'doc'; if (ovEl.classList.contains('doc') !== dc) { ovEl.classList.toggle('doc', dc); sizeFrame(); } }
    if (isMap()) { if (window.__vtt && window.__vtt.unmountLite) window.__vtt.unmountLite(ovEl); mapIn($('.sc-vtt', ovEl)); paintPlayerInit(); if (gmEl) paintGMState(); return; }
    if (!isGM() && window.__vtt && window.__vtt.mountLite) window.__vtt.mountLite($('.sc-frame', ovEl));
    if (!isGM() && window.__vtt && window.__vtt.liteFx) window.__vtt.liteFx(scene.fx);
    if (window.__vtt && window.__vtt.host() === $('.sc-vtt', ovEl)) window.__vtt.unmount();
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
    sizeFrame(); paintPlayerInit();
    if (gmEl) paintGMState();
    if (window.__shop) window.__shop.paint();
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
    const src = `${base}#/live/${encodeURIComponent(id)}${full ? '?solo=1' : '?mini=1'}`;
    let fr = $('iframe', side);
    const head = `<div class="sc-sh"><span>Ma fiche</span><button type="button" data-sc="full" title="${full ? 'Réduire' : 'Déplier la fiche'}">${full ? 'Réduire' : 'Déplier'}</button>${full ? FSBTN : ''}<button type="button" class="ch" data-sc="who" data-id="" title="Changer de personnage">Changer</button>${full ? '<button type="button" class="cl" data-sc="close">Fermer la scène</button>' : ''}</div>`;
    if (!fr || fr.dataset.id !== id) {
      side.innerHTML = head + `<iframe title="Fiche de personnage" data-id="${esc(id)}" src="${esc(src)}"></iframe>`;
    } else {
      $('.sc-sh', side).outerHTML = head;
      if (fr.dataset.full !== String(full)) fr.contentWindow.location.hash = src.slice(src.indexOf('#'));
    }
    const ifr = $('iframe', side); ifr.dataset.full = String(full);
    if (!ifr.dataset.tl) { ifr.dataset.tl = '1'; ifr.addEventListener('load', sendTurn); }
    sendTurn();
  }

  /* ---------- bouton de reouverture ---------- */
  function mountReopen() {
    reBtn = document.createElement('button');
    reBtn.type = 'button'; reBtn.className = 'sc-reopen'; reBtn.hidden = true; reBtn.textContent = 'Scène en cours';
    reBtn.addEventListener('click', () => { if (isGM()) { location.hash = '#/mj'; return; } closed = false; show(); });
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
    prev: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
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

  /* ---------- message du MJ a un joueur ---------- */
  /* Le MJ ecrit un texte et choisit un joueur (ou tous) : il s'affiche au milieu de l'ecran du joueur jusqu'a ce qu'il ferme la croix rouge.
     Etat dans live_scene (id 'msg', fonction msg_set). Un message deja ferme ne revient pas, un message vieux de plus de 15 minutes n'apparait pas a la reconnexion. */
  let msgRev = -1, msgPop = null;
  const MSG_SEEN = 'lp-msg-seen', MSG_OPEN = 'lp-gm-msg', MSG_TO = 'lp-gm-mto';
  const MSG_HTML = '<header class="bh"><button type="button" class="mj-msgt" data-g="mmtoggle" aria-expanded="false"><span>Message à un joueur</span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></header>'
    + '<div class="mj-qb mj-msgb" hidden><textarea id="mj-mt" rows="4" maxlength="1500" placeholder="Écris ton message. Il s\'affichera au milieu de l\'écran du joueur."></textarea><div class="mj-msgr"><select id="mj-mto" aria-label="Destinataire"></select><button type="button" class="mj-msend" data-g="msend">Envoyer</button></div></div>';
  function closeMsg() { if (msgPop) { LS.set(MSG_SEEN, msgPop.dataset.id); msgPop.remove(); msgPop = null; } }
  function showMsg(d) {
    if (msgPop) msgPop.remove();
    const o = document.createElement('div'); o.className = 'sc-msg'; o.dataset.id = String(d.id || d.at || '');
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Message du MJ');
    o.innerHTML = '<div class="sc-msg-card"><button type="button" class="sc-msg-x" aria-label="Fermer le message"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h3>Message du MJ</h3><p></p></div>';
    $('p', o).textContent = String(d.text || '');
    $('.sc-msg-x', o).addEventListener('click', closeMsg);
    document.body.appendChild(o); msgPop = o; $('.sc-msg-x', o).focus();
  }
  function applyMsg(r) {
    if (!r || r.rev === msgRev) return;
    msgRev = r.rev;
    const d = r.data || {};
    if (isGM() || !d.text) return;
    if (d.to !== 'all' && d.to !== me()) return;
    if (d.at && Date.now() - d.at > 900000) return;
    if (LS.get(MSG_SEEN) === String(d.id || d.at || '')) return;
    showMsg(d);
  }
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && msgPop) closeMsg(); });
  function paintMsg() {
    if (!msgEl) return;
    const open = LS.get(MSG_OPEN) === '1', chars = (CFG && CFG.chars) || [], cur = LS.get(MSG_TO) || (chars[0] && chars[0].id) || 'all';
    $('.mj-msgt', msgEl).setAttribute('aria-expanded', String(open));
    msgEl.classList.toggle('open', open); $('.mj-msgb', msgEl).hidden = !open;
    $('#mj-mto', msgEl).innerHTML = chars.map(c => `<option value="${esc(c.id)}"${cur === c.id ? ' selected' : ''}>${esc(c.court || c.n || c.id)}</option>`).join('') + `<option value="all"${cur === 'all' ? ' selected' : ''}>Tous les joueurs</option>`;
  }
  async function sendMsg() {
    if (!sb) return toast('Hors ligne');
    const ta = $('#mj-mt', msgEl), to = $('#mj-mto', msgEl).value || 'all', text = (ta.value || '').trim();
    if (!text) return toast('Écris un message d\'abord');
    const { data, error } = await sb.rpc('msg_set', { p_data: { to, text, id: Date.now() } });
    if (error) return toast('Envoi impossible : ' + error.message);
    msgRev = data; ta.value = '';
    const c = ((CFG && CFG.chars) || []).find(x => x.id === to);
    toast('Message envoyé à ' + (to === 'all' ? 'tous les joueurs' : (c ? (c.court || c.n) : to)));
  }

  /* ---------- mode MJ : bascule et tableau de bord ---------- */
  const SEL_KEY = 'lp-gm-sel';
  const sel = () => { try { return JSON.parse(LS.get(SEL_KEY) || '{}'); } catch (e) { return {}; } };
  const setSel = o => LS.set(SEL_KEY, JSON.stringify(Object.assign(sel(), o)));
  const CX = () => window.__codex;
  /* le poste MJ voit aussi les fiches verrouillees (spoilers caches aux joueurs) */
  let GK = null, GKn = -1;
  const gAll = () => { const D = CX().DB; if (!GK || GKn !== D.length) { GK = { kids: {}, npc: {} }; GKn = D.length; D.forEach(e => { if (e.parent && !e.redirige) (GK.kids[e.parent] ||= []).push(e); if (e.type === 'pnj' && !e.redirige) [...new Set([e.lieu, ...(e.lieux || [])])].filter(Boolean).forEach(id => (GK.npc[id] ||= []).push(e)); }); Object.values(GK.kids).forEach(a => a.sort((x, y) => (x.ordre ?? 99) - (y.ordre ?? 99))); } return GK; };
  const kidsOf = (id, types) => ((gAll().kids[id] || []).filter(k => !types || types.includes(k.type)));
  const pnjsAtAll = pl => { const g = gAll(), seen = new Set(); return (g.kids[pl.id] || []).filter(k => k.type === 'pnj').concat(g.npc[pl.id] || []).filter(p => !seen.has(p.id) && seen.add(p.id)).sort((a, b) => (a.ordre ?? 99) - (b.ordre ?? 99)); };
  let resumeBoard = false;
  function setGM(on) {
    gm = !!on && unlocked();
    if (!gm) shareOn = null;
    LS.set('thal-gm', gm ? '1' : '0');
    document.documentElement.classList.toggle('gm', gm);
    document.querySelectorAll('.gmsw').forEach(el => el.setAttribute('aria-checked', String(gm)));
    const t = $('#mjbtn'); if (t) t.hidden = !gm;
    if (!gm) { if (onBoard()) { resumeBoard = true; location.hash = '#/'; } closeBoard(); }
    else if (resumeBoard) { resumeBoard = false; if (!onBoard()) location.hash = '#/mj'; }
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
  function closeBoard() { if (boardEl) { const V = window.__vtt; if (V && V.unmountLite) V.unmountLite(boardEl); if (V && V.host() && boardEl.contains(V.host())) V.unmount(); boardEl.remove(); boardEl = null; gmEl = pickEl = musEl = iniEl = msgEl = null; document.body.classList.remove('mj-open'); } }
  /* l'en-tete change de hauteur avec l'orientation : le poste MJ suit */
  window.addEventListener('resize', () => { if (!boardEl) return; const t = $('header.top'); if (t) boardEl.style.setProperty('--mj-top', t.getBoundingClientRect().bottom + 'px'); });
  function openBoard() {
    if (boardEl) return;
    if (!CX() || !CX().DB.length) { setTimeout(() => { if (isGM() && onBoard()) openBoard(); }, 400); return; }
    document.body.classList.add('mj-open');
    const top = $('header.top');
    boardEl = document.createElement('div');
    boardEl.id = 'mj-board'; boardEl.className = 'mj-board' + (LS.get('lp-gm-side') === '0' ? ' side-off' : '');
    boardEl.style.setProperty('--mj-top', (top ? top.getBoundingClientRect().bottom : 60) + 'px');
    const base = location.pathname.replace(/[^/]*$/, '') + 'index.html';
    
    boardEl.innerHTML = `
      <section class="mj-stage"><div class="mj-stbar"><b class="mj-st"></b><button type="button" class="stop back" data-g="back" title="Revenir à l'asset précédent">Revenir à l'asset précédent</button><button type="button" class="stop" data-g="stop">Arrêter le partage</button></div>
        <div class="mj-prev"><div class="mj-frame"><img class="bg" alt=""><img class="ov" alt=""></div><p class="mj-cap"></p><div class="mj-nav"></div></div>
        <div class="mj-vtt"></div><p class="mj-novtt">Aucune map diffusée. Choisis une map dans le sélecteur.</p></section>
      <div class="mj-mid mj-pane ctl"></div>
      <button type="button" class="mj-seam" data-g="seam" aria-label="Replier ou ouvrir la tour de contrôle"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
      <aside class="mj-side"><div class="mj-pane tour"><div class="bh"><span>Personnages</span></div><iframe title="Tour de contrôle des personnages" src="${esc(base)}#/live/dm?embed=1"></iframe></div></aside>`;
    pickEl = document.createElement('section'); pickEl.className = 'mj-pick'; pickEl.innerHTML = '<header class="bh">Présentation</header><div class="mj-qb sc-gb"></div>';
    musEl = document.createElement('section'); musEl.className = 'mj-music'; musEl.innerHTML = '<header class="bh">Musique</header><div class="mj-qb"></div>';
    msgEl = document.createElement('section'); msgEl.className = 'mj-msg'; msgEl.innerHTML = MSG_HTML; paintMsg();
    iniEl = document.createElement('section'); iniEl.className = 'mj-init'; iniEl.innerHTML = '<header class="bh" tabindex="0" aria-label="Déplacer l’initiative avec les flèches"><span>Initiative</span><button type="button" class="ib sm in-ed" data-g="iedit" aria-label="Gérer la liste" title="Gérer la liste">+</button><button type="button" class="ib sm in-x" data-g="iclose" aria-label="Clore le combat" title="Clore l\'initiative">×</button></header><div class="mj-qb"></div>';
    iniEl.classList.toggle('edit', LS.get('lp-ini-edit') === '1'); iniDrag();
    document.body.appendChild(boardEl);
    document.body.classList.add('mj-open');
    gmEl = pickEl; layout();
    boardEl.addEventListener('click', onGMClick);
    boardEl.addEventListener('input', ev => { if (ev.target.id === 'sc-q') { setSel({ q: ev.target.value }); paintList(); } if (ev.target.id === 'mj-mq') { mq = ev.target.value; paintMusic(true); } });
    boardEl.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.i === 'nm') addManual(); if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && ev.target.id === 'mj-mt') { ev.preventDefault(); sendMsg(); } });
    boardEl.addEventListener('change', ev => {
      const t = ev.target;
      if (t.id === 'sc-file') { doUpload([...t.files]); t.value = ''; return; }
      if (t.dataset.i === 'v') { setInitVal(t.dataset.id, t.value); return; }
      if (t.id === 'mj-mto') { LS.set(MSG_TO, t.value); return; }
    });
    boardEl.addEventListener('dragstart', ev => {
      const b = ev.target.closest && ev.target.closest('.sc-tok,.sc-tk'); if (!b) return;
      const d = tokOf(b); if (!d) return;
      ev.dataTransfer.setData('application/x-vtt-token', JSON.stringify(d)); ev.dataTransfer.effectAllowed = 'copy';
    });
    boardEl.addEventListener('dragover', ev => { if (ev.target.closest && ev.target.closest('.sc-drop') && ev.dataTransfer && [...ev.dataTransfer.types].includes('Files')) { ev.preventDefault(); ev.target.closest('.sc-drop').classList.add('over'); } });
    boardEl.addEventListener('dragleave', ev => { const d = ev.target.closest && ev.target.closest('.sc-drop'); if (d) d.classList.remove('over'); });
    boardEl.addEventListener('drop', ev => { const d = ev.target.closest && ev.target.closest('.sc-drop'); if (!d) return; ev.preventDefault(); d.classList.remove('over'); doUpload([...ev.dataTransfer.files]); });
    layout(); paintGM(); paintBoard(); paintMusic(); paintInit();
    loadAssets();
  }
  /* mode d'affichage du poste MJ : "assets" = 4 carres (diffusion, selecteur, musique, initiative), "map" = map plein cadre + colonne de droite */
  function layout() {
    if (!boardEl || !pickEl) return;
    const map = mode === 'map', mid = $('.mj-mid', boardEl), stage = $('.mj-stage', boardEl);
    if (pickEl.parentNode !== mid) mid.appendChild(pickEl);
    if (musEl.parentNode !== mid) mid.appendChild(musEl);
    if (msgEl && msgEl.parentNode !== mid) mid.appendChild(msgEl);
    if (iniEl.parentNode !== stage) stage.appendChild(iniEl);
    iniEl.classList.add('float'); iniPlace();
    boardEl.classList.toggle('m-map', map); boardEl.classList.toggle('m-assets', !map);
  }
  function paintBoard() {
    if (!boardEl) return;
    const sl = slides(), n = Math.max(0, Math.min(sl.length - 1, scene.n | 0)), cur = sl[n], map = isMap();
    const kind = sl.length ? (map ? 'map' : 'assets') : '';
    if (kind && kind !== lastKind) { mode = kind; LS.set('lp-gm-mode', mode); layout(); }
    if (kind) lastKind = kind;
    const showMap = mode === 'map' && map, prev = $('.mj-prev', boardEl);
    $('.mj-st', boardEl).textContent = sl.length ? (map ? 'Map : ' : (shareOn === null ? hasScene(scene) : shareOn) ? 'En diffusion : ' : 'Ton écran : ') + (scene.t || '') : 'Aucune scène affichée';
    boardEl.classList.toggle('has-map', showMap);
    const V = window.__vtt;
    if (showMap) { mapIn($('.mj-vtt', boardEl)); }
    else if (V && V.host() && boardEl.contains(V.host())) V.unmount();
    if (V && V.mountLite) { if (cur && !map) V.mountLite($('.mj-frame', prev)); else V.unmountLite(boardEl); }
    if (V && V.liteFx && cur && !map) V.liteFx(scene.fx, cur.i + (cur.o ? '|' + cur.o : ''));
    prev.classList.toggle('empty', !sl.length || map);
    const bg = $('.bg', prev), ov = $('.ov', prev);
    if (cur && !map) { if (bg.getAttribute('src') !== cur.i) bg.src = cur.i; if (cur.o) { if (ov.getAttribute('src') !== cur.o) ov.src = cur.o; ov.style.display = ''; } else ov.style.display = 'none'; bg.style.display = ''; } else { bg.removeAttribute('src'); ov.removeAttribute('src'); bg.style.display = ov.style.display = 'none'; }
    $('.mj-cap', prev).textContent = cur && !map ? (cur.c || '') : (map ? 'Une map est diffusée. Passe en mode Map pour la voir.' : 'Choisis une scène, une map ou un paysage.');
    $('.mj-nav', prev).innerHTML = sl.length && !map && sl.length > 1 ? '<button type="button" data-g="go" data-d="-1" aria-label="Précédente">‹</button><span>' + (n + 1) + ' / ' + sl.length + '</span><button type="button" data-g="go" data-d="1" aria-label="Suivante">›</button>' : '';
    paintGMState();
    if (window.__shop) window.__shop.paint();
  }
  let mq = '';
  const ALBUMS = ['Balamor', 'Minauros', 'Dis', 'Roshen Buru', 'Havre Noir', 'Port Doëlan', 'Individuelle'];
  const ALK = 'lp-gm-album';
  const albumOf = n => /^(\d+[.\s]+)?(?:Balamor|Uruzal)\b/i.test(n) ? 'Balamor' : /Minauros/i.test(n) ? 'Minauros' : /^Dis\b/.test(n) ? 'Dis' : /Roshen Buru/i.test(n) ? 'Roshen Buru' : /^Havre Noir/i.test(n) ? 'Havre Noir' : /^Port Do[eë]lan/i.test(n) ? 'Port Doëlan' : 'Individuelle';
  const titleOf = n => {
    let t = n.replace(/\.[a-z0-9]+$/i, '').replace(/\s*\((?:\d+(?:\.\d+)?x|\d)\)/g, '').replace(/^\d+[.\s]+\s*/, '').replace(/\s+/g, ' ').trim();
    const al = albumOf(n);
    if (al !== 'Individuelle') { t = t.replace(/^(?:Hell\s*-\s*)?(?:Balamor|Uruzal|Dis|Minauros|Roshen Buru|Havre Noir|Port Do[eë]lan)\s*(?:-\s*)?/i, '').trim(); const m = /^\((.*)\)(.*)$/.exec(t); if (m) t = (m[1] + m[2]).trim(); }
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
    const b = boardEl && musEl && $('.mj-qb', musEl); if (!b) return;
    const q = mq.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const al = curAlbum();
    const list = tracks().filter(t => (al === 'Tous' || t.album === al) && (!q || (t.t + ' ' + t.album).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q)));
    const rows = list.map(t => { const on = music.src === t.src && music.on; return `<button type="button" class="mj-trk${on ? ' on' : ''}" data-g="mplay" data-src="${esc(t.src)}" data-t="${esc(t.t)}" title="Lancer ${esc(t.t)}"><span class="pl">${on ? IC.vol : IC.play}</span><span class="n">${esc(t.t)}${al === 'Tous' ? '<small>, ' + esc(t.album) + '</small>' : ''}</span></button>`; }).join('') || '<p class="mj-note">Aucune piste dans ce filtre.</p>';
    if (listOnly && $('.mj-tl', b)) { $('.mj-tl', b).innerHTML = rows; return; }
    const cnt = a => a === 'Tous' ? LIB.length : LIB.filter(t => t.album === a).length;
    const chips = ['Tous'].concat(ALBUMS.filter(a => cnt(a))).map(a => `<button type="button" class="mj-al${a === al ? ' act' : ''}" data-g="malb" data-a="${esc(a)}">${esc(a)}</button>`).join('');
    const status = music.src ? (music.on ? '' : 'Pause : ') + (music.t || '') : 'Aucune musique';
    b.innerHTML = `<div class="mj-mh"><div class="mj-ctl"><button type="button" class="ib" data-g="mpause" ${music.src ? '' : 'disabled'} aria-label="${music.on ? 'Pause' : 'Reprendre'}" title="${music.on ? 'Pause' : 'Reprendre'}">${music.on ? IC.pause : IC.play}</button><button type="button" class="ib stop" data-g="mstop" ${music.src ? '' : 'disabled'} aria-label="Arrêter la musique" title="Arrêter la musique">${IC.stop}</button><button type="button" class="ib${loopPref() ? ' act' : ''}" data-g="mloop" aria-pressed="${loopPref()}" aria-label="Boucle" title="Boucle">${IC.loop}</button></div><span class="mj-mst${music.on ? ' live' : ''}" title="${esc(status)}">${esc(status)}</span></div>
      <div class="mj-als">${chips}</div><input id="mj-mq" type="search" placeholder="Filtrer" value="${esc(mq)}" autocomplete="off"><div class="mj-tl">${rows}</div>`;
  }

  /* ---------- timer rouge partage ---------- */
  let timer = {}, trev = -1, tEl = null, tInt = 0;
  const tElapsed = () => timer.on ? (timer.base || 0) + (timer.run ? Math.max(0, Date.now() - (timer.at || Date.now())) : 0) : 0;
  const tFmt = ms => { const t = Math.floor(ms / 1000); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
  function applyTimer(r) { if (!r || r.rev === trev) return; trev = r.rev; timer = r.data || {}; paintTimer(); paintGMState(); }
  async function pushTimer(d) {
    if (!sb) return toast('Hors ligne');
    const { data, error } = await sb.rpc('timer_set', { p_data: d });
    if (error) return toast('Envoi impossible : ' + error.message);
    trev = data; timer = d; paintTimer(); paintGMState();
  }
  function tAct(a) {
    const now = Date.now();
    if (a === 'start') return pushTimer(timer.on && !timer.run ? { on: true, run: true, base: timer.base || 0, at: now } : { on: true, run: true, base: 0, at: now });
    if (a === 'pause') return pushTimer({ on: true, run: false, base: tElapsed(), at: now });
    if (a === 'stop') return pushTimer({});
  }
  function placeTimer() {
    if (!tEl) return;
    /* ancre : coin haut droit, a l'interieur de la zone d'affichage (map ou asset), cote MJ comme cote joueur */
    const sel = ovEl ? ['.sc-vtt', '.sc-frame'] : boardEl ? ['.mj-vtt', '.mj-prev .mj-frame'] : [], root = ovEl || boardEl;
    let r = null;
    for (const q of sel) { const e = root && $(q, root); if (e && e.offsetWidth > 40 && e.offsetHeight > 40) { r = e.getBoundingClientRect(); break; } }
    if (!r) { tEl.style.right = '14px'; tEl.style.top = '78px'; return; }
    tEl.style.right = Math.max(8, innerWidth - r.right + 12) + 'px'; tEl.style.top = Math.max(8, r.top + 12) + 'px';
  }
  function tickTimer() { if (!tEl) return; tEl.textContent = tFmt(tElapsed()); placeTimer(); }
  function paintTimer() {
    if (!timer.on) { if (tEl) { tEl.remove(); tEl = null; } clearInterval(tInt); tInt = 0; return; }
    if (!tEl) { tEl = document.createElement('div'); tEl.className = 'sc-timer'; tEl.setAttribute('role', 'timer'); (fsOn() ? ovEl : document.body).appendChild(tEl); }
    tEl.classList.toggle('paused', !timer.run); tickTimer();
    if (!tInt) tInt = setInterval(tickTimer, 250);
  }

  /* ---------- initiative ---------- */
  /* le bloc flotte au-dessus de la map (poste MJ), deplacable par son titre ; position memorisee */
  function placeInitiative(panel, position) {
    if (!panel?.parentElement || !position) return;
    const host = panel.parentElement;
    if (!host.clientWidth || !panel.offsetWidth) return;
    panel.classList.add('initiative-positioned');
    const z = panel.getBoundingClientRect().width / panel.offsetWidth || 1;
    const x = Math.max(0, Math.min(host.clientWidth - panel.offsetWidth * z, position.x));
    const y = Math.max(0, Math.min(host.clientHeight - panel.offsetHeight * z, position.y));
    Object.assign(panel.style, { left: x / z + 'px', top: y / z + 'px', right: 'auto', bottom: 'auto' });
    panel.style.setProperty('--initiative-x', x + 'px');
    panel.style.setProperty('--initiative-y', y + 'px');
    return { x, y };
  }
  function restoreInitiative(panel, key) {
    try { placeInitiative(panel, JSON.parse(LS.get(key) || 'null')); } catch { /* ancienne position invalide */ }
  }
  function iniPlace() { restoreInitiative(iniEl, 'lp-ini-pos'); }
  function bindInitiativeDrag(panel, selector, key, movable) {
    let drag;
    panel.addEventListener('pointerdown', event => {
      if (!movable() || event.button !== 0 || !event.target.closest(selector) || event.target.closest('button')) return;
      const rect = panel.getBoundingClientRect();
      drag = { id: event.pointerId, x: event.clientX - rect.left, y: event.clientY - rect.top };
      panel.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    panel.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      const host = panel.parentElement, rect = host.getBoundingClientRect();
      drag.position = placeInitiative(panel, { x: event.clientX - rect.left - host.clientLeft - drag.x, y: event.clientY - rect.top - host.clientTop - drag.y });
    });
    const finish = event => {
      if (!drag || drag.id !== event.pointerId) return;
      if (drag.position) LS.set(key, JSON.stringify(drag.position));
      drag = null;
    };
    panel.addEventListener('pointerup', finish);
    panel.addEventListener('lostpointercapture', finish);
    panel.addEventListener('pointercancel', finish);
    panel.addEventListener('keydown', event => {
      const shifts = { ArrowLeft: [-12,0], ArrowRight: [12,0], ArrowUp: [0,-12], ArrowDown: [0,12] };
      const d = shifts[event.key];
      if (!d || !movable() || !event.target.matches(selector)) return;
      event.preventDefault();
      const p = placeInitiative(panel, { x: panel.offsetLeft * (panel.getBoundingClientRect().width / panel.offsetWidth || 1) + d[0], y: panel.offsetTop * (panel.getBoundingClientRect().width / panel.offsetWidth || 1) + d[1] });
      if (p) LS.set(key, JSON.stringify(p));
    });
  }
  function iniDrag() {
    bindInitiativeDrag(iniEl, 'header.bh', 'lp-ini-pos', () => iniEl.classList.contains('float'));
  }
  const iDown = x => { const V = window.__vtt; return !!(V && V.isDown && V.isDown(x.tk, x.pj)); };
  let init = { r: 1, cur: '', l: [], on: false }, irev = -1;
  const iSorted = () => init.l.slice().sort((a, b) => (+b.v || 0) - (+a.v || 0));
  function applyInit(r) {
    if (!r || r.rev === irev) return;
    irev = r.rev; const d = r.data || {}; init = { r: d.r || 1, cur: d.cur || '', l: Array.isArray(d.l) ? d.l : [], on: !!d.on };
    paintInit(); sendTurn();
  }
  async function pushInit(d) {
    if (!sb) return toast('Hors ligne');
    const { data, error } = await sb.rpc('init_set', { p_data: d });
    if (error) return toast('Envoi impossible : ' + error.message);
    irev = data; init = { r: d.r || 1, cur: d.cur || '', l: d.l || [], on: !!d.on }; paintInit(); sendTurn();
  }
  const saveInit = () => { if (!init.l.some(x => x.id === init.cur)) init.cur = (iSorted()[0] || {}).id || ''; return pushInit({ r: init.r, cur: init.cur, l: init.l, on: !!init.on }); };
  function initStep(dir) {
    const l = iSorted(); if (!l.length) return;
    let i = l.findIndex(x => x.id === init.cur);
    if (i < 0) { init.cur = l[0].id; return saveInit(); }
    i += dir;
    if (i >= l.length) { i = 0; init.r++; } else if (i < 0) { i = l.length - 1; init.r = Math.max(1, init.r - 1); }
    init.cur = l[i].id; saveInit();
  }
  function setInitVal(id, v) { const x = init.l.find(e => e.id === id); if (!x) return; x.v = parseInt(v, 10) || 0; saveInit(); }
  const newId = () => Math.random().toString(36).slice(2, 9);
  function addManual() {
    const nm = $('[data-i="nm"]', boardEl), vl = $('[data-i="nv"]', boardEl); if (!nm || !nm.value.trim()) return;
    init.l.push({ id: newId(), n: nm.value.trim().slice(0, 40), v: parseInt(vl && vl.value, 10) || 0, pj: '' }); if (!init.cur) init.cur = init.l[0].id; saveInit();
  }
  function addPJ() {
    const chars = (CFG && CFG.chars) || [];
    chars.forEach(c => { if (!init.l.some(x => x.pj === c.id)) init.l.push({ id: newId(), n: c.court, v: 0, pj: c.id }); });
    if (!init.cur && init.l.length) init.cur = init.l[0].id; saveInit();
  }
  function addMapTokens() {
    const V = window.__vtt; if (!V || !V.mounted()) return toast('Lance d\'abord une map');
    V.tokenList().forEach(t => { if (init.l.some(x => x.tk === t.id)) return; const ex = t.pj && init.l.find(x => x.pj === t.pj && !x.tk); if (ex) { ex.tk = t.id; return; } init.l.push({ id: newId(), n: t.n || 'Token', v: 0, pj: t.pj || '', tk: t.id }); });
    if (!init.cur && init.l.length) init.cur = init.l[0].id; saveInit();
  }
  /* liste compacte cote joueur : ordre d'initiative, tour en cours encadre de vert, creatures hors combat en rouge */
  function paintPlayerInit() {
    if (!ovEl) return;
    let el = $('.sc-ini', ovEl);
    if (!(isMap() && init.on && init.l.length)) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.className = 'sc-ini'; $('.sc-main', ovEl).appendChild(el); bindInitiativeDrag(el, '.si-r', 'lp-ini-player-pos', () => true); }
    el.innerHTML = `<div class="si-r" tabindex="0" aria-label="Déplacer l’initiative avec les flèches">Round ${init.r}</div>` + iSorted().filter(x=>!window.__vtt?.statusHidden?.(x.tk)).map(x => `<div class="si-row${x.id === init.cur ? ' cur' : ''}${iDown(x) ? ' down' : ''}"><i></i><span>${esc(x.n)}</span></div>`).join('');
    restoreInitiative(el, 'lp-ini-player-pos');
  }
  function paintInit() {
    paintPlayerInit();
    { const V = window.__vtt; if (V && V.setTurn) { const cu = init.on && init.l.find(x => x.id === init.cur); V.setTurn(cu ? cu.tk : '', cu && !cu.tk ? cu.pj : ''); } if (V && V.setInitOn) V.setInitOn(init.on); if (V && V.setRound) V.setRound(init.r); if (iniEl) iniEl.classList.toggle('closed', !init.on); }
    const b = boardEl && iniEl && $('.mj-qb', iniEl); if (!b) return;
    const l = iSorted(), keep = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.i === 'nm' ? document.activeElement.value : null;
    b.innerHTML = `<div class="in-h"><span class="in-r">Round ${init.r}</span><div class="in-nav"><button type="button" class="ib" data-g="iprev" aria-label="Précédent" title="Précédent">${IC.prev}</button><button type="button" class="ib act" data-g="inext" aria-label="Suivant" title="Suivant">${IC.next}</button></div></div>
      <div class="in-l">${l.map(x => `<div class="in-row${x.id === init.cur ? ' cur' : ''}${iDown(x) ? ' down' : ''}"><span class="in-dot"></span><span class="in-n" title="${esc(x.n)}">${esc(x.n)}</span><input class="in-v" type="text" inputmode="numeric" value="${x.v || 0}" data-i="v" data-id="${esc(x.id)}" aria-label="Initiative de ${esc(x.n)}" autocomplete="off"><button type="button" class="ib sm" data-g="idel" data-id="${esc(x.id)}" aria-label="Retirer ${esc(x.n)}" title="Retirer">${IC.x}</button></div>`).join('') || '<p class="mj-note">Ajoute les joueurs et les créatures du combat.</p>'}</div>
      <div class="in-f"><input type="text" data-i="nm" placeholder="Nom" autocomplete="off"><input type="text" data-i="nv" inputmode="numeric" placeholder="Init" autocomplete="off"><button type="button" class="ib txt" data-g="iadd">Ajouter</button></div>
      <div class="in-b"><button type="button" class="ib txt" data-g="ipj">Joueurs</button><button type="button" class="ib txt" data-g="imap">Tokens de la map</button><button type="button" class="ib txt" data-g="iclr">Vider</button></div>`;
    if (keep != null) { const e = $('[data-i="nm"]', b); if (e) { e.value = keep; } }
    const c = $('.in-row.cur', b); if (c && c.scrollIntoView) { const lst = $('.in-l', b); if (lst) lst.scrollTop = Math.max(0, c.offsetTop - lst.clientHeight / 2); }
  }
  /* cloche "<Prenom>'s turn" dans la mini-fiche du joueur dont c'est le tour */
  function sendTurn() {
    const fr = ovEl && $('.sc-side iframe', ovEl); if (!fr || !fr.contentWindow) return;
    const cur = init.l.find(x => x.id === init.cur), id = me(), chars = (CFG && CFG.chars) || [], ch = chars.find(c => c.id === id);
    const on = !!(cur && ch && cur.pj === id);
    try { fr.contentWindow.postMessage({ lpTurn: { on, name: ch ? ch.court : '' } }, '*'); } catch (e) { /* ignore */ }
  }
  function paintGMState() {
    { const stop = boardEl && $('.mj-stbar [data-g="stop"]', boardEl); if (stop) { const on = shareNow(); stop.disabled = false; stop.textContent = on ? 'Arrêter le partage' : 'Go live'; stop.classList.toggle('go', !on); stop.title = on ? 'Les joueurs ne voient plus ton écran' : 'Les joueurs voient ton écran'; } }
    { const bk = boardEl && $('.mj-stbar [data-g="back"]', boardEl); if (bk) bk.disabled = !(prevScene && sceneKey(prevScene)); }
    const tg = boardEl && $('.mj-stbar [data-g="tgo"]', boardEl), ts = boardEl && $('.mj-stbar [data-g="tstop"]', boardEl);
    if (tg) { tg.textContent = !timer.on ? 'Lancer le timer' : timer.run ? 'Pause timer' : 'Reprendre timer'; tg.classList.toggle('live', !!timer.on && !!timer.run); }
    if (ts) ts.hidden = !timer.on;
  }
  const nrm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^(la|le|les|l|de|du)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const lev = (a, b) => { const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; };
  const entCache = {};
  function entOfCity(city) {
    const k = nrm(city); if (k in entCache) return entCache[k];
    const cx = CX(), pri = { ville: 0, region: 1, continent: 2, lieu: 3 };
    const cands = cx.DB.filter(e => pri[e.type] != null && !e.redirige).sort((x, y) => pri[x.type] - pri[y.type]);
    let r = cands.find(e => nrm(e.nom) === k) || (k.length >= 6 ? cands.find(e => lev(nrm(e.nom), k) <= 2) : null);
    return (entCache[k] = r ? r.id : '');
  }
  const ancIds = id => { const out = new Set(), BY = CX().BY; let e = BY[id], g = 0; while (e && g++ < 12) { out.add(e.id); e = BY[e.parent]; } return out; };
  const parseAsset = (n, kind) => { const sl = n.indexOf('/'); if (sl > 0) { const dir = n.slice(0, sl); let lab = n.slice(sl + 1).replace(/\.[^.]+$/, ''); if (lab.toLowerCase().startsWith(dir.toLowerCase() + ' - ')) lab = lab.slice(dir.length + 3); return { city: dir.replace(/-/g, ' '), label: lab }; } const base = n.replace(/\.[^.]+$/, ''), i = base.indexOf(' - '); const city = i > 0 ? base.slice(0, i) : base; let label = i > 0 ? base.slice(i + 3) : ''; if (!label) label = kind === 'map' ? 'Plan général' : base; return { city: city.replace(/-/g, ' '), label }; };
  /* bibliotheque d'effets integree (img/fx) : cercles et carres animes par element */
  /* tokens livres avec le depot (hors stockage) : [fichier, nom affiche] */
  const TOKB = [['balamor-mere-de-la-toile.webp', 'Balamor - La Mère de la Toile.webp'], ['uruzal-garde-de-la-raffinerie.webp', 'Uruzal - Garde de la raffinerie.webp'], ['uruzal-garde-de-la-ville.webp', 'Uruzal - Garde de la ville.webp'], ['uruzal-garde-serpent.webp', 'Uruzal - Garde Serpent.webp']];
  const FXB = ['Feu - Carre.webp','Feu - Cercle.webp','Feu - Mur.webp','Foudre - Carre.webp','Foudre - Cercle.webp','Foudre - Mur.webp','Glace - Carre.webp','Glace - Cercle.webp','Glace - Mur.webp','Magie - Carre.webp','Magie - Cercle.webp','Magie - Mur.webp','Poison - Carre.webp','Poison - Cercle.webp','Poison - Mur.webp','Rose - Carre.webp','Rose - Cercle.webp','Rose - Mur.webp','Tenebres - Carre.webp','Tenebres - Cercle.webp','Tenebres - Mur.webp','Terre - Carre.webp','Terre - Cercle.webp','Terre - Mur.webp','Eau - Carre.webp','Eau - Cercle.webp','Eau - Mur.webp','Necro - Carre.webp','Necro - Cercle.webp','Necro - Mur.webp','Radiant - Carre.webp','Radiant - Cercle.webp','Radiant - Mur.webp','Vent - Carre.webp','Vent - Cercle.webp','Vent - Mur.webp','Acide - Carre.webp','Acide - Cercle.webp','Acide - Mur.webp','Tonnerre - Carre.webp','Tonnerre - Cercle.webp','Tonnerre - Mur.webp','Acide - Cone.webp','Eau - Cone.webp','Feu - Cone.webp','Foudre - Cone.webp','Glace - Cone.webp','Magie - Cone.webp','Necro - Cone.webp','Poison - Cone.webp','Radiant - Cone.webp','Rose - Cone.webp','Tenebres - Cone.webp','Terre - Cone.webp','Tonnerre - Cone.webp','Vent - Cone.webp'];
  const FXV = ((document.querySelector('script[src*="scene.js"]') || { src: '' }).src.split('v=')[1] || '').replace(/\W.*/, '');
  /* cartes de villes du Savoir, pre-chargees (img/cartes), sans epingles */
  const CMAPS = [['agran','Agran'],['azuren-kai','Azuren Kai'],['brakka','Brakka'],['camont','Camont'],['cap-cornes','Cap Cornes'],['corvalis','Corvalis'],['havre-noir','Havre Noir'],['keras-tauroc','Keras Tauroc'],['leyenmil','Leyenmill'],['lunsk','Lunsk'],['obaline','Obaline'],['outreterre','Outreterre'],['port-blanc','Port Blanc'],['port-doelan','Port Doëlan'],['pyrrah','Pyrrah'],['roshen-buru-ville','Roshen Buru','Ville'],['roshen-buru-palais','Roshen Buru','Palais'],['seiran-vale','Seiran Vale'],['uruzal','Uruzal'],['uruzal-rituel-serpent','Uruzal','Rituel du serpent'],['uruzal-temple-yaxune','Uruzal','Temple de Yaxune'],['uruzal-auberge-onaya','Uruzal',"Auberge d'Onaya"],['roshen-buru-egouts-p1','Roshen Buru','Boss des égouts, P1'],['roshen-buru-egouts-p2','Roshen Buru','Boss des égouts, P2'],['dis-allee-squelette','Dis','Allée des squelettes'],['dis-bridge-of-finality','Dis','Bridge of Finality'],['dis-ville','Dis','Plan de la ville'],['dis-ville-annotee','Dis','Ville annotée'],['dis-thanatorium','Dis','Thanatorium'],['dis-mentiri-p1','Dis','Prison de Mentiri, P1'],['dis-mentiri-p2','Dis','Prison de Mentiri, P2'],['minauros-plan','Minauros','Marais Maudit'],['minauros-viltyre','Minauros','Viltyre, Plan de la ville'],['minauros-argonath','Minauros','Repaire d\'Argonath'],['minauros-carriere-esclaves','Minauros','Carrière des Esclaves'],['enfers-9-plans','Enfers','Les neuf plans'],['minauros-train-heist-toit','Minauros','Train Heist, Toit'],['minauros-train-heist-interieur','Minauros','Train Heist, Intérieur'],['minauros-viltyre-gare','Minauros','Viltyre, Gare'],['minauros-banque','Minauros','Viltyre, Banque des derniers jours'],['minauros-visiteurs-toit','Minauros','Viltyre Quartier des Visiteurs, Toit'],['minauros-visiteurs-interieur','Minauros','Viltyre Quartier des Visiteurs, Intérieur'],['minauros-camp-refugies','Minauros','Camp de Réfugiés'],['balamor-bulak','Balamor','Plateau du Bulak'],['tzakar','Tzakar'],['tzakar-temple-jaguar','Tzakar','Temple du Jaguar'],['voros','Voros'],['istra','Istra','Carte du continent'],['thaldera','Thaldera','Carte du continent'],['thaldera-factions','Thaldera','Carte des factions'],['banlieue-leyenmil-camp-altera','Banlieue de Leyenmil',"Camp d'Altéra"],['ordre-d-altera','Banlieue de Leyenmil',"Ordre d'Altéra"]];
  const cmapItems = () => CMAPS.map(([f, city, lab]) => ({ n: city + ' - ' + (lab || 'Plan de la ville') + '.webp', url: new URL('img/cartes/' + f + '.webp', location.href).href, size: 0, th: '' }));
  let ASSETS = { map: [], tok: [], fx: [] };
  /* phases d'une meme map (data/map-phases.json) : la scene garde l'id de la 1re phase, seule l'image change */
  const MAP_HIDE = ['Tzakar - City Map.jpg'];
  let PHASES = [];
  const phaseOf = n => { for (const g of PHASES) { const i = g.phases.findIndex(p => p.n === n); if (i >= 0) return { g, i }; } return null; };
  const phaseScene = (g, i) => { const it = ASSETS.map.find(x => x.n === g.phases[i].n); return it ? { k: 'map', id: g.phases[0].n, t: it.label + ', ' + it.city, s: [{ i: it.url, o: '', c: it.label }], n: 0, ph: { g: g.id, i, l: g.phases.map(p => p.l) } } : null; };
  async function loadAssets() {
    const V = window.__vtt; if (!V || !sb) { setTimeout(loadAssets, 800); return; }
    const [m0, t, f] = await Promise.all([V.list('maps'), V.list('tokens'), V.list('effets')]);
    const m = m0.filter(x => !MAP_HIDE.includes(x.n)); /* doublons retires du selecteur (le fichier reste dans le stockage) */
    /* regroupement d'affichage (sans toucher au stockage) : tokens rattaches a un autre lieu que leur dossier */
    const REGROUP = [[/landsknecht/i, 'Banlieue de Leyenmil']];
    const fix = (x, kind) => { Object.assign(x, parseAsset(x.n, kind), { kind }); if (kind === 'tok') { const g = REGROUP.find(([re]) => re.test(x.n)); if (g) x.city = g[1]; } const id = entOfCity(x.city), e = id && CX().BY[id]; if (e) x.city = e.nom; return x; };
    ASSETS = { map: m.concat(cmapItems().filter(x => !m.some(y => y.n === x.n))).map(x => fix(x, 'map')), tok: t.filter(x => !/^Player /i.test(x.n)).concat(TOKB.filter(([f, n]) => !t.some(y => y.n === n)).map(([f, n]) => ({ n, url: new URL('img/tokens/' + f, location.href).href, size: 0, th: '' }))).map(x => fix(x, 'tok')), fx: f.filter(x => !/^meteo/i.test(x.n)).concat(FXB.filter(n => !f.some(x => x.n === n)).map(n => ({ n, url: new URL('img/fx/' + encodeURIComponent(n), location.href).href + '?v=' + FXV, size: 0, th: new URL('img/fx/th/' + encodeURIComponent(n.replace(/\.webp$/, '.png')), location.href).href }))).map(x => Object.assign(x, parseAsset(x.n, 'fx'), { kind: 'fx' })) };
    if (boardEl) paintList();
  }
  const tokOf = el => {
    if (el.dataset.fx) { const it = ASSETS.fx[+el.dataset.i]; if (!it) return null; const mm = / - (Cercle|Carre|Mur|Cone)\.[a-z0-9]+$/i.exec(it.n), k = mm ? mm[1].toLowerCase() : ''; return Object.assign({ src: it.url, n: '', fx: 1 }, k === 'mur' ? { mur: 1 } : {}, it.th && k ? { fr: k === 'mur' || k === 'cone' ? .92 : .76, shp: k === 'cercle' ? 'c' : k === 'cone' ? 'k' : k[0] === 'm' ? 'm' : 's' } : {}); }
    if (el.dataset.pj) return { src: el.dataset.src, n: el.dataset.n, pj: el.dataset.pj };
    if (el.dataset.xn) return Object.assign({ src: el.dataset.src, n: el.dataset.xn, al: 'a', xs: 1 }, el.dataset.tr ? { tr: 1 } : {});
    const it = ASSETS.tok[+el.dataset.i]; return it ? Object.assign({ src: it.url, n: it.label.replace(/\s*\(\d+\)\s*$/, '') }, /tentacule|\(libre\)|forme libre/i.test(it.n) ? { ff: 1 } : {}) : null;
  };
  async function doUpload(files) {
    const V = window.__vtt, s = sel(), tab = s.tab === 'tok' ? 'tokens' : s.tab === 'map' ? 'maps' : s.tab === 'fx' ? 'effets' : '';
    files = files.filter(f => /^image\//.test(f.type) || (tab !== 'tokens' && /^video\/(webm|mp4)$/.test(f.type)));
    if (!V || !tab || !files.length) return toast(tab ? 'Aucune image à importer' : 'Ouvre l\'onglet Map, Token ou Effet pour importer');
    const st = $('.sc-upst', boardEl), prefix = ($('#sc-upf', boardEl) || {}).value || '';
    const res = await V.upload(files, tab, prefix.trim(), (i, n, r) => { if (st) st.textContent = `Import ${i} / ${n}${r && !r.ok ? ' : erreur sur ' + r.name : ''}`; });
    const ok = res.filter(r => r.ok).length;
    if (st) st.textContent = `${ok} fichier${ok > 1 ? 's' : ''} importé${ok > 1 ? 's' : ''}` + (ok < res.length ? `, ${res.length - ok} en erreur (${res.find(r => !r.ok).err})` : '');
    await loadAssets();
  }
  function paintGM() {
    const b = $('.sc-gb', gmEl), s = sel(), cx = CX();
    const TOP = ['istra', 'thaldera'], conts = cx.DB.filter(e => e.type === 'continent').sort((a, b) => { const ra = TOP.indexOf(a.id), rb = TOP.indexOf(b.id); return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb) || (a.ordre ?? 99) - (b.ordre ?? 99); });
    const regs = s.c ? kidsOf(s.c, ['region']) : [];
    const parent = s.r || s.c;
    const places = parent ? kidsOf(parent, ['ville', 'evenement', 'lieu', 'organisation', 'clan']) : [];
    const tab = ['pnj', 'land', 'doc', 'map', 'tok', 'fx'].includes(s.tab) ? s.tab : 'pnj';
    const csel = (lvl, list, v, ph) => { const cur = list.find(e => e.id === v); return `<div class="cs" data-lvl="${lvl}"><button type="button" class="cs-b${cur ? ' set' : ''}" data-g="cs" aria-haspopup="listbox" aria-label="${ph}"><span>${esc(cur ? cur.nom : ph)}</span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="cs-m" role="listbox" hidden><button type="button" data-g="csopt" data-lvl="${lvl}" data-v="" class="${v ? '' : 'on'}">${ph}</button>${list.map(e => `<button type="button" data-g="csopt" data-lvl="${lvl}" data-v="${esc(e.id)}" class="${e.id === v ? 'on' : ''}">${esc(e.nom)}</button>`).join('')}</div></div>`; };
    const up = '';
    const tb = (v, n) => `<button type="button" data-g="tab" data-v="${v}" class="${tab === v ? 'on' : ''}">${n}</button>`;
    b.innerHTML = `<div class="sc-sel">${csel('c', conts, s.c, 'Continent')}${regs.length ? csel('r', regs, s.r, 'Région') : ''}${places.length ? csel('l', places, s.l, 'Ville ou lieu') : ''}</div>
      <div class="sc-tabs">${tb('pnj', 'PNJ')}${tb('land', 'Landscape')}${tb('doc', 'Doc')}${tb('map', 'Map')}${tb('tok', 'Token')}${tb('fx', 'Effet')}</div>
      <input id="sc-q" type="search" placeholder="Filtrer" value="${esc(s.q || '')}" autocomplete="off">${up}
      <div class="sc-list"></div>`;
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
    if (s.tab === 'map' || s.tab === 'tok' || s.tab === 'fx') { paintAssets(list, s, node); return; }
    if (s.tab === 'doc') {
      const q2 = nrm(s.q || ''), docs = (cx.DOCS || []).filter(d => {
        if (q2 && !nrm(d.titre + ' ' + d.type + ' ' + d.region).includes(q2)) return false;
        if (!node) return true; const e = entOfCity(d.region); return !!e && ancIds(e).has(node.id);
      }), g = {}; docs.forEach(d => (g[d.region] = g[d.region] || []).push(d));
      list.innerHTML = Object.keys(g).map(r => `<section><h4>${esc(r)}</h4>${g[r].map(d => `<button type="button" class="sc-pnj sc-doc${scene.k === 'doc' && scene.id === d.id ? ' live' : ''}" data-g="doc" data-id="${esc(d.id)}"><img loading="lazy" decoding="async" src="${esc(d.pages[0])}" alt=""><span class="t"><b>${esc(d.titre)}</b><small>, ${esc(d.type)}${d.pages.length > 1 ? ' (' + d.pages.length + ' pages)' : ''}</small></span></button>`).join('')}</section>`).join('') || '<p class="sc-empty">Aucun document ici.</p>';
      return;
    }
    /* sans continent choisi, un nom tape dans Filtrer cherche dans tout le monde */
    if (!node && !(s.q || '').trim()) { list.innerHTML = '<p class="sc-empty">Choisis un continent, une région, puis une ville, ou tape un nom dans Filtrer.</p>'; return; }
    const q = (s.q || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const fit = t => !q || String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q);
    const places = node ? descendants(node) : [...new Map(cx.DB.filter(e => e.type === 'continent').flatMap(descendants).map(e => [e.id, e])).values()];
    if (s.tab === 'land') {
      /* une seule grille carree (3 par ligne), rangee par lieu, titre dans la vignette */
      const cells = places.filter(p => p.galerie && p.galerie.some(g => !/jeu-bulak/.test(g.img)) && fit(p.nom)).flatMap(p => p.galerie.map((g, i) => /jeu-bulak/.test(g.img) ? '' : `<button type="button" data-g="land" data-id="${esc(p.id)}" data-i="${i}" title="${esc(p.nom + (g.legende ? ' : ' + g.legende : ''))}">${timg(g.img)}<span>${esc(g.legende || p.nom)}</span></button>`));
      const groups = cells.length ? [`<div class="sc-grid sc-landgrid">${cells.join('')}</div>`] : [];
      list.innerHTML = groups.join('') || '<p class="sc-empty">Aucun landscape ici.</p>';
      return;
    }
    const seen = new Set(), pn = [];
    places.forEach(pl => pnjsAtAll(pl).forEach(p => { if (!seen.has(p.id) && p.type === 'pnj' && !p.redirige && (p.ovl || (p.formes || []).some(f => f.ovl) || (p.etapes || []).some(f => f.ovl)) && fit(p.nom + ' ' + (p.titre || ''))) { seen.add(p.id); pn.push(p); } }));
    pn.sort((a, b) => (a.ordre ?? 99) - (b.ordre ?? 99) || a.nom.localeCompare(b.nom, 'fr'));
    list.innerHTML = pn.map(p => `<button type="button" class="sc-pnj" data-g="pnj" data-id="${esc(p.id)}">${timg(p.img)}<span class="t"><b>${esc(p.nom)}</b>${p.titre ? '<small>, ' + esc(p.titre) + '</small>' : ''}</span></button>`).join('') || '<p class="sc-empty">Aucun paquet PNJ ici.</p>';
  }
  const thumbOf = u => 'img/t/' + String(u || '').split('?')[0].replace(/^img\//, '').replace(/\//g, '__');
  const timg = (u, extra) => `<img ${extra || ''}loading="lazy" decoding="async" src="${esc(thumbOf(u))}" onerror="this.onerror=null;this.src='${esc(u || '')}'" alt="">`;
  function paintAssets(list, s, node) {
    const q = nrm(s.q || ''), kind = s.tab;
    let items = ASSETS[kind].filter(it => !q || nrm(it.label + ' ' + it.city).includes(q));
    if (node && kind !== 'fx') { const ok = ancIds; items = items.filter(it => { const e = entOfCity(it.city); return e && ok(e).has(node.id); }); }
    const idx = it => ASSETS[kind].indexOf(it);
    if (kind === 'map') {
      const TOPC = ['istra', 'thaldera'], rk = it => { const i = TOPC.indexOf(nrm(it.city)); return i < 0 ? 99 : i; };
      const rows = items.sort((a, b) => rk(a) - rk(b) || a.city.localeCompare(b.city, 'fr') || a.label.localeCompare(b.label, 'fr', { numeric: true }))
        .map(it => `<button type="button" class="sc-pnj sc-map${scene.k === 'map' && (scene.ph ? (phaseOf(it.n) && PHASES.find(g => g.id === scene.ph.g).phases[scene.ph.i].n === it.n) : scene.id === it.n) ? ' live' : ''}" data-g="map" data-i="${idx(it)}"><span class="t"><b>${esc(it.label)}</b><small>, ${esc(it.city)}</small></span></button>`).join('');
      list.innerHTML = rows || '<p class="sc-empty">Aucune map ici. Aucun fichier.</p>'; return;
    }
    if (kind === 'fx') {
      const g = {}; items.forEach(it => (g[it.city] = g[it.city] || []).push(it));
      list.innerHTML = Object.keys(g).sort((a, b) => a.localeCompare(b, 'fr')).map(c => `<section><h4>${esc(c)}</h4><div class="sc-grid sc-fxg">${g[c].sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true })).map(it => `<button type="button" class="sc-tk sc-fx" draggable="true" data-g="tok" data-fx="1" data-i="${idx(it)}" title="${esc(it.label)}"><img src="${esc(it.th || it.url)}" alt="" draggable="false" loading="lazy" decoding="async"><span>${esc(it.label)}</span></button>`).join('')}</div></section>`).join('') || '<p class="sc-empty">Aucun effet. Aucun fichier.</p>';
      return;
    }
    const chars = (CFG && CFG.chars) || [];
    /* personnages joues par le MJ, sans fiche Liveplay : token libre, deplace par le MJ */
    const XPJ = [['Ink', 'Player Ink token.png'], ['Olyssane', 'Player Olyssane Token.png']], XSM = [['Chouette', 'img/tokens/chouette-r.webp'], ['Main du mage', 'img/tokens/main-du-mage-r.webp'], ['Rejeton de l\'ombre', 'img/tokens/rejeton-r.webp']];
    const row = (attrs, img, name) => `<button type="button" class="sc-pnj sc-tk" draggable="true" data-g="tok" ${attrs}><img src="${esc(img)}" alt="" draggable="false" loading="lazy" decoding="async"><span class="t"><b>${esc(name)}</b></span></button>`;
    let h = chars.length && !q ? `<section><h4>Joueurs</h4>${chars.map(c => row(`data-pj="${esc(c.id)}" data-src="${esc((window.__vtt && window.__vtt.tokUrl(c)) || c.chibi)}" data-n="${esc(c.court)}"`, (window.__vtt && window.__vtt.tokUrl(c)) || c.chibi, c.court)).join('')}${XPJ.map(([n, f]) => { const u = (window.__vtt && window.__vtt.tokUrl({ tok: f })) || ''; return row(`data-xn="${esc(n)}" data-src="${esc(u)}"`, u, n); }).join('')}${XSM.map(([n, u]) => row(`data-xn="${esc(n)}" data-src="${esc(u)}" data-tr="1"`, u, n)).join('')}</section>` : '';
    const groups = {}; items.forEach(it => (groups[it.city] = groups[it.city] || []).push(it));
    Object.keys(groups).sort((a, b) => a.localeCompare(b, 'fr')).forEach(c => {
      h += `<section><h4>${esc(c)}</h4>${groups[c].sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true })).map(it => row(`data-i="${idx(it)}"`, it.url, it.label)).join('')}</section>`;
    });
    list.innerHTML = h || '<p class="sc-empty">Aucun token ici. Aucun fichier.</p>';
  }
  const closeCs = () => boardEl && boardEl.querySelectorAll('.cs-m').forEach(m => { m.hidden = true; });
  document.addEventListener('pointerdown', ev => { if (boardEl && !(ev.target.closest && ev.target.closest('.cs'))) closeCs(); });
  function onGMClick(ev) {
    const b = ev.target.closest('[data-g]'); if (!b) return;
    const a = b.dataset.g, cx = CX();
    if (a === 'cs') { const m = b.parentNode.querySelector('.cs-m'), was = !m.hidden; closeCs(); if (!was) { const r = b.getBoundingClientRect(); m.hidden = false; m.style.left = r.left + 'px'; m.style.top = r.bottom + 4 + 'px'; m.style.minWidth = r.width + 'px'; m.style.maxHeight = Math.max(160, innerHeight - r.bottom - 16) + 'px'; } return; }
    if (a === 'csopt') { closeCs(); const l = b.dataset.lvl, v = b.dataset.v; if (l === 'c') setSel({ c: v, r: '', l: '' }); if (l === 'r') setSel({ r: v, l: '' }); if (l === 'l') setSel({ l: v }); return paintGM(); }
    if (a === 'mode') { mode = b.dataset.v; LS.set('lp-gm-mode', mode); layout(); return paintBoard(); }
    if (a === 'tgo') return tAct(!timer.on || !timer.run ? 'start' : 'pause');
    if (a === 'tstop') return tAct('stop');
    if (a === 'iedit') { const on = iniEl.classList.toggle('edit'); LS.set('lp-ini-edit', on ? '1' : '0'); return; }
    if (a === 'iprev') return initStep(-1);
    if (a === 'inext') return initStep(1);
    if (a === 'idel') { init.l = init.l.filter(x => x.id !== b.dataset.id); if (init.cur === b.dataset.id) init.cur = (iSorted()[0] || {}).id || ''; return saveInit(); }
    if (a === 'iadd') return addManual();
    if (a === 'ipj') return addPJ();
    if (a === 'imap') return addMapTokens();
    if (a === 'iclr') { init = { r: 1, cur: '', l: [], on: false }; return saveInit(); }
    if (a === 'iclose') { init.on = false; return saveInit(); }
    if (a === 'go') return nav(+b.dataset.d);
    if (a === 'seam') { const off = boardEl.classList.toggle('side-off'); LS.set('lp-gm-side', off ? '0' : '1'); return; }
    if (a === 'pane') { LS.set('lp-gm-pane', b.dataset.v); boardEl.querySelectorAll('.mj-tabs button').forEach(x => x.classList.toggle('on', x === b)); return layout(); }
    if (a === 'map') { const m = ASSETS.map[+b.dataset.i]; if (!m) return; const ph = phaseOf(m.n), ps = ph && phaseScene(ph.g, ph.i); if (ps) return push(ps); return push({ k: 'map', id: m.n, t: m.label + ', ' + m.city, s: [{ i: m.url, o: '', c: m.label }], n: 0 }); }
    if (a === 'tok') {
      if (!(window.__vtt && window.__vtt.mounted())) return toast('Lance d\'abord une map'); const d = tokOf(b); if (!d) return;
      /* tactile : pas de glisser-deposer fiable sur iPad, on arme le token puis on touche la map pour le poser */
      if (window.matchMedia && matchMedia('(pointer: coarse)').matches && window.__vtt.armToken) { const on = window.__vtt.armToken(d); boardEl.querySelectorAll('.sc-tk.armed').forEach(x => x.classList.remove('armed')); if (on) b.classList.add('armed'); return; }
      return window.__vtt.addToken(d);
    }
    if (a === 'mmtoggle') { LS.set(MSG_OPEN, LS.get(MSG_OPEN) === '1' ? '0' : '1'); paintMsg(); const t = $('#mj-mt', msgEl); if (t && LS.get(MSG_OPEN) === '1') t.focus(); return; }
    if (a === 'msend') return sendMsg();
    if (a === 'mplay') return pushMusic({ src: b.dataset.src, t: b.dataset.t, on: true, loop: loopPref(), from: 0 });
    if (a === 'mpause') { const on = !music.on, pos = aud && isFinite(aud.currentTime) ? aud.currentTime : 0; return pushMusic({ src: music.src, t: music.t, loop: !!music.loop, on, from: on ? (music.pos || pos) : 0, pos }); }
    if (a === 'mloop') { LS.set('lp-gm-loop', loopPref() ? '0' : '1'); if (!music.src) return paintMusic(); } if (a === 'mloop') return pushMusic({ src: music.src, t: music.t, on: !!music.on, loop: loopPref(), from: aud && music.on ? aud.currentTime : (music.pos || 0) });
    if (a === 'mstop') return pushMusic({});
    if (a === 'malb') { LS.set(ALK, b.dataset.a); return paintMusic(); }
    if (a === 'back') return goBack();
    if (a === 'stop') return setShare(!shareNow());
    if (a === 'tab') { setSel({ tab: b.dataset.v }); paintGM(); return; }
    if (a === 'pnj') {
      const e = cx.BY[b.dataset.id], s = cx.sceneOf(e), gal = (s && s.gallery) || [];
      const sl = gal.map(g => ({ i: g.img, o: g.ovl || (g.cut && g.cut.ovl) || '', c: g.legende || '' })).filter(x => x.i);
      /* scenesMJ : poses reservees au MJ, ajoutees au paquet mais jamais montrees dans la fiche Codex */
      (e.scenesMJ || []).forEach(m => { if (m.fond && m.ovl) sl.push({ i: m.fond, o: m.ovl, c: m.legende || m.label || '' }); });
      if (!sl.some(x => x.o)) return toast('Pas de paquet pour ' + e.nom);
      return push({ k: 'pnj', id: e.id, t: e.nom + (e.titre ? ', ' + e.titre : ''), s: sl, n: 0 });
    }
    if (a === 'doc') { const d = (cx.DOCS || []).find(x => x.id === b.dataset.id); if (!d) return; return push({ k: 'doc', id: d.id, t: d.titre, s: d.pages.map((u, i) => ({ i: u, o: '', c: d.titre + (d.pages.length > 1 ? ' (' + (i + 1) + '/' + d.pages.length + ')' : '') })), n: 0 }); }
    if (a === 'land') {
      const e = cx.BY[b.dataset.id], sl = (e.galerie || []).map(g => ({ i: g.img, o: '', c: g.legende || e.nom }));
      return push({ k: 'land', id: e.id, t: e.nom, s: sl, n: +b.dataset.i || 0 });
    }
  }

  window.__shopHost = { scene: () => scene, sb: () => sb, isGM, toast, me, frame: () => isGM() ? (boardEl && onBoard() ? $('.mj-prev .mj-frame', boardEl) : null) : (ovEl && $('.sc-frame', ovEl)), iframe: () => ovEl && $('.sc-side iframe', ovEl) };

  /* ---------- demarrage ---------- */
  function start() {
    mountReopen(); mountSwitch(); if (unlocked() && LS.get('thal-gm') === '1') setGM(true); trackWho(); document.addEventListener('click', ev => { const t = ev.target.closest && ev.target.closest('header.top a[href]'); if (t && ovEl && !isGM()) { closed = true; show(); } }, true); window.addEventListener('hashchange', () => { trackWho(); route(); });
    route();
    connect();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
