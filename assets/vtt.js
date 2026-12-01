/* VTT maison : map plein cadre, grille reglable, tokens deplacables, ping, regle.
   Etat partage via Supabase : vtt_map (grille par map), vtt_token (un token = une ligne), diffusion temps reel
   des deplacements en cours et des pings. Utilise par scene.js (overlay joueur et panneau MJ). */
(function () {
  'use strict';
  const V = window.__vtt = {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } } };
  let sb = null, isGM = () => false, toast = () => {}, CFG = null, chan = null;
  const DEF_GRID = { on: false, size: 100, ox: 0, oy: 0, col: '#ffffff', op: .35 };
  const S = { id: '', src: '', title: '', grid: Object.assign({}, DEF_GRID), tokens: new Map(), walls: new Map(), gmShow: true, mapRev: -1, opt: { hp: false, vis: false, vr: 60 }, chars: {}, beasts: {} };
  V.hooks = {};
  let view = null;
  const clamp01 = x => Math.max(0, Math.min(1, x || 0));
  function hpOf(pj) {
    const c = ((CFG && CFG.chars) || []).find(x => x.id === pj), st = S.chars[pj]; if (!c || !st) return null;
    const f = st.form;
    if (f && f.max) return { pct: clamp01(f.hp / f.max), lost: 0, tmp: clamp01((+st.tmp || 0) / f.max) };
    return { pct: clamp01((+st.hp || 0) / c.hp), lost: clamp01((+st.hpLoss || 0) / c.hp), tmp: clamp01((+st.tmp || 0) / c.hp) };
  }
  function srcOf(d) {
    const st = d.pj && S.chars[d.pj], f = st && st.form;
    return f && S.beasts[f.id] ? 'img/liveplay/shapeshift/' + S.beasts[f.id] + '.webp' : d.src;
  }
  const rid = () => Math.random().toString(36).slice(2, 12);
  const me = () => LS.get('lp-me') || '';

  /* ---------- connexion et temps reel ---------- */
  V.attach = o => {
    sb = o.sb; isGM = o.isGM; toast = o.toast; CFG = o.cfg;
    if (chan) return;
    chan = sb.channel('lp-vtt', { config: { broadcast: { self: false } } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vtt_token' }, p => {
        if (p.eventType === 'DELETE') { const id = p.old && p.old.id; if (id && S.tokens.delete(id) && view) view.drop(id); return; }
        const r = p.new; if (!r || r.map !== S.id) return;
        const cur = S.tokens.get(r.id); if (cur && (cur.rev >= r.rev || cur.dirty)) return; saved.add(r.id);
        S.tokens.set(r.id, { id: r.id, rev: r.rev, d: r.data || {} }); if (view) view.paint(r.id);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vtt_wall' }, p => {
        if (p.eventType === 'DELETE') { const id = p.old && p.old.id; if (id && S.walls.delete(id) && view) view.paintWalls(); return; }
        const r = p.new; if (!r || r.map !== S.id) return;
        const cur = S.walls.get(r.id); if (cur && cur.rev >= r.rev) return;
        S.walls.set(r.id, { id: r.id, rev: r.rev, d: r.data || {} }); if (view) view.paintWalls();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vtt_map' }, p => {
        const r = p.new; if (!r || r.id !== S.id || r.rev <= S.mapRev) return;
        S.mapRev = r.rev; S.grid = Object.assign({}, DEF_GRID, (r.data || {}).grid || {}); S.opt = Object.assign({ hp: false, vis: false, vr: 60 }, (r.data || {}).opt || {}); if (view) { view.paintGrid(); view.paintAll(); view.paintFog && view.paintFog(); }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'characters' }, p => { const r = p.new; if (!r) return; S.chars[r.id] = r.state || {}; if (view) view.paintAll(); })
      .on('broadcast', { event: 'drag' }, m => { if (view) view.ghost(m.payload); })
      .on('broadcast', { event: 'ping' }, m => { if (view) view.ping(m.payload); })
      .on('broadcast', { event: 'focus' }, m => { if (view) view.focus(m.payload); })
      .subscribe();
    loadChars();
    fetch('data/wildshape.json').then(r => r.json()).then(j => { (j.beasts || []).forEach(b => { if (b.img) S.beasts[b.id] = b.file || b.id; }); if (view) view.paintAll(); }).catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); loadChars(); } });
    setInterval(() => { load(); loadChars(); }, 20000);
  };
  const send = (event, payload) => { if (chan) try { chan.send({ type: 'broadcast', event, payload }); } catch (e) { /* ignore */ } };

  async function loadChars() {
    try { const { data } = await sb.from('characters').select('id,state'); (data || []).forEach(r => { S.chars[r.id] = r.state || {}; }); if (view) view.paintAll(); } catch (e) { /* ignore */ }
  }
  async function load() {
    if (!sb || !S.id) return;
    try {
      const [m, t, w] = await Promise.all([
        sb.from('vtt_map').select('id,data,rev').eq('id', S.id),
        sb.from('vtt_token').select('id,data,rev').eq('map', S.id),
        sb.from('vtt_wall').select('id,data,rev').eq('map', S.id)
      ]);
      if (w && w.data) { const wi = new Set(w.data.map(r => r.id)); w.data.forEach(r => { const c = S.walls.get(r.id); if (!c || c.rev < r.rev) S.walls.set(r.id, { id: r.id, rev: r.rev, d: r.data || {} }); }); [...S.walls.keys()].forEach(id => { if (!wi.has(id)) S.walls.delete(id); }); if (view) view.paintWalls(); }
      const row = (m.data || [])[0];
      if (row && row.rev > S.mapRev) { S.mapRev = row.rev; S.grid = Object.assign({}, DEF_GRID, (row.data || {}).grid || {}); S.opt = Object.assign({ hp: false, vis: false, vr: 60 }, (row.data || {}).opt || {}); if (view) { view.paintGrid(); view.paintAll(); view.paintFog && view.paintFog(); } }
      if (t.data) {
        const ids = new Set(t.data.map(r => r.id));
        t.data.forEach(r => { const cur = S.tokens.get(r.id); saved.add(r.id); if (!cur || (cur.rev < r.rev && !cur.dirty)) S.tokens.set(r.id, { id: r.id, rev: r.rev, d: r.data || {} }); });
        [...S.tokens.keys()].forEach(id => { const c = S.tokens.get(id); if (!ids.has(id) && saved.has(id) && !(c && c.dirty)) { S.tokens.delete(id); saved.delete(id); } });
        if (view) view.paintAll();
      }
    } catch (e) { /* ignore */ }
  }
  let saveT = 0;
  /* le builder supabase est paresseux : il faut .then() pour que la requete parte */
  const call = (fn, args, what) => { if (!sb) return Promise.resolve(); return Promise.resolve(sb.rpc(fn, args)).then(r => { if (r && r.error) { toast('Sauvegarde impossible (' + what + ') : ' + (r.error.message || '')); } return r; }, e => { toast('Sauvegarde impossible (' + what + ')'); }); };
  V.call = call;
  const saved = new Set();
  const saveMap = () => { clearTimeout(saveT); saveT = setTimeout(() => { if (S.id) call('vtt_map_set', { p_id: S.id, p_data: { grid: S.grid, opt: S.opt } }, 'grille'); }, 250); };
  const saveTok = id => { const t = S.tokens.get(id); if (!t) return; t.dirty = (t.dirty || 0) + 1; const n = t.dirty; call('vtt_token_set', { p_id: id, p_map: S.id, p_data: t.d }, 'token').then(r => { if (r && !r.error && t.dirty === n) { t.dirty = 0; saved.add(id); } }); };
  const saveWall = id => { const w = S.walls.get(id); if (w) call('vtt_wall_set', { p_id: id, p_map: S.id, p_data: w.d }, 'mur'); };
  const delWall = id => { S.walls.delete(id); if (view) view.paintWalls(); call('vtt_wall_del', { p_id: id }, 'mur'); };
  const delTok = id => { S.tokens.delete(id); saved.delete(id); if (view) view.drop(id); call('vtt_token_del', { p_id: id }, 'token'); };

  V.setMap = m => {
    if (!m || !m.id) return;
    if (m.id !== S.id) { S.id = m.id; S.tokens = new Map(); S.walls = new Map(); S.grid = Object.assign({}, DEF_GRID); S.mapRev = -1; S.opt = { hp: false, vis: false, vr: 60 }; if (view) view.reset(); load(); }
    S.src = m.src; S.title = m.title || ''; if (view) view.setSrc();
  };
  V.mounted = () => !!view;
  V.host = () => view && view.host;
  V.unmount = () => { if (view) { view.destroy(); view = null; } };
  V.mount = host => {
    if (view && view.host === host) { view.resize(); return; }
    V.unmount(); view = build(host);
  };
  V.addToken = (d, at) => view && view.add(d, at);
  V.count = () => S.tokens.size;
  V.tokenList = () => [...S.tokens.values()].map(t => ({ id: t.id, n: t.d.n || '', pj: t.d.pj || '', gm: !!t.d.gm }));

  /* ---------- icones ---------- */
  const I = {
    sel: '<svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.6L10.5 19z" fill="currentColor"/></svg>',
    ping: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.7 4.7a10.4 10.4 0 0 0 0 14.6M19.3 4.7a10.4 10.4 0 0 1 0 14.6"/></svg>',
    ruler: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 16.5L16.5 3 21 7.5 7.5 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2" stroke-linecap="round"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="1"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/></svg>',
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.2-1 10.6-10.6a2.1 2.1 0 0 0-3-3L5.2 16z"/><path d="M14 7l3 3"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.800-8 11-8 11z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    crown: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>',
    fit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>'
  };

  /* ---------- vue ---------- */
  function build(host) {
    const gm = isGM();
    host.classList.add('vtt-host');
    host.innerHTML = `<div class="vtt"><div class="vtt-world"><img class="vtt-img" alt="" draggable="false"><svg class="vtt-grid" xmlns="http://www.w3.org/2000/svg"></svg><svg class="vtt-walls" xmlns="http://www.w3.org/2000/svg"></svg><div class="vtt-tks"></div><div class="vtt-fx"></div></div>
      <div class="vtt-tools" role="toolbar" aria-label="Outils de la map">
        <button type="button" class="on" data-t="sel" title="Déplacer (tokens et vue)">${I.sel}</button>
        <button type="button" data-t="ping" title="Ping : cliquer pour signaler un point">${I.ping}</button>
        <button type="button" data-t="ruler" title="Règle : glisser pour mesurer">${I.ruler}</button>
        ${gm ? `<hr><button type="button" data-t="grid" title="Grille et calibrage">${I.grid}</button><button type="button" data-t="pen" title="Stylo : murs, fenêtres, portes">${I.pen}</button><button type="button" data-t="layer" class="on" title="Afficher la couche MJ">${I.crown}</button><button type="button" data-t="hp" class="${S.opt.hp ? 'on' : ''}" title="Afficher les PV des joueurs sous leurs tokens">${I.heart}</button>` : ''}
        <hr><button type="button" data-t="zin" title="Zoom avant">${I.plus}</button><button type="button" data-t="zout" title="Zoom arrière">${I.minus}</button><button type="button" data-t="fit" title="Ajuster à l'écran">${I.fit}</button>
      </div>
      <div class="vtt-pop" hidden></div><div class="vtt-menu" hidden></div><div class="vtt-rl" hidden></div><div class="vtt-msg"></div></div>`;
    const root = $('.vtt', host), world = $('.vtt-world', host), img = $('.vtt-img', host), gridEl = $('.vtt-grid', host), tks = $('.vtt-tks', host), wallsEl = $('.vtt-walls', host), fx = $('.vtt-fx', host), pop = $('.vtt-pop', host), menu = $('.vtt-menu', host), rl = $('.vtt-rl', host), msg = $('.vtt-msg', host);
    function $(s, r) { return (r || document).querySelector(s); }
    let cam = { x: 0, y: 0, k: 1 }, tool = 'sel', sel = new Set(), els = new Map(), W = 0, H = 0, fitted = false, ptrs = new Map(), gest = null;

    const apply = () => { world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.k})`; root.style.setProperty('--k', cam.k); if (gm && wallsEl.firstChild) paintWalls(); };
    const rect = () => root.getBoundingClientRect();
    const toWorld = (cx, cy) => { const r = rect(); return { x: (cx - r.left - cam.x) / cam.k, y: (cy - r.top - cam.y) / cam.k }; };
    function fit() {
      const r = rect(); if (!W || !r.width) return;
      const k = Math.min(r.width / W, r.height / H) * .98;
      cam = { k, x: (r.width - W * k) / 2, y: (r.height - H * k) / 2 }; apply(); fitted = true;
    }
    function zoomAt(f, cx, cy) {
      const r = rect(), px = cx - r.left, py = cy - r.top, k = Math.max(.04, Math.min(5, cam.k * f)), s = k / cam.k;
      cam.x = px - (px - cam.x) * s; cam.y = py - (py - cam.y) * s; cam.k = k; apply();
    }
    function setSrc() {
      if (img.dataset.src === S.src) return;
      img.dataset.src = S.src; msg.textContent = 'Chargement de la map…'; msg.hidden = false;
      img.onload = () => { W = img.naturalWidth; H = img.naturalHeight; world.style.width = W + 'px'; world.style.height = H + 'px'; gridEl.setAttribute('width', W); gridEl.setAttribute('height', H); msg.hidden = true; paintGrid(); fit(); paintAll(); paintWalls(); };
      img.onerror = () => { msg.textContent = 'Map introuvable'; };
      img.src = S.src;
    }
    function paintGrid() {
      const g = S.grid;
      gridEl.style.display = g.on ? '' : 'none';
      const sz = Math.max(8, +g.size || 100);
      gridEl.innerHTML = `<defs><pattern id="vgp" width="${sz}" height="${sz}" patternUnits="userSpaceOnUse" x="${+g.ox || 0}" y="${+g.oy || 0}"><path d="M${sz} 0H0V${sz}" fill="none" stroke="${esc(g.col || '#fff')}" stroke-opacity="${g.op == null ? .35 : g.op}" stroke-width="1.4" vector-effect="non-scaling-stroke"/></pattern></defs><rect width="100%" height="100%" fill="url(#vgp)"/>`;
      if (!pop.hidden && tool === 'grid') popGrid();
      els.forEach((_, id) => paint(id));
    }

    /* tokens */
    const cell = () => Math.max(8, +S.grid.size || 100);
    function snap(x, y, w) {
      if (!S.grid.on) return { x, y };
      const c = cell(), ox = +S.grid.ox || 0, oy = +S.grid.oy || 0;
      return { x: Math.round((x - w / 2 - ox) / c) * c + ox + w / 2, y: Math.round((y - w / 2 - oy) / c) * c + oy + w / 2 };
    }
    function visible(t) { return !t.d.gm || (gm && S.gmShow); }
    function paint(id) {
      const t = S.tokens.get(id); let el = els.get(id);
      if (!t || !visible(t)) { if (el) { el.remove(); els.delete(id); sel.delete(id); } return; }
      const d = t.d;
      if (!el) {
        el = document.createElement('div'); el.className = 'vtt-tk'; el.dataset.id = id;
        el.innerHTML = '<img alt="" draggable="false"><span class="vtt-nm"></span><span class="vtt-hp"><b class="hp"><i></i><s></s></b><b class="tp"><i></i></b></span><i class="vtt-rz" title="Redimensionner"></i>';
        tks.appendChild(el); els.set(id, el);
      }
      const im = $('img', el), sr = srcOf(d); if (im.getAttribute('src') !== sr) im.src = sr;
      $('.vtt-nm', el).textContent = gm ? (d.n || '') : '';
      const hv = S.opt.hp && d.pj ? hpOf(d.pj) : null;
      el.classList.toggle('hpv', !!hv);
      if (hv) { $('.hp i', el).style.width = hv.pct * 100 + '%'; $('.hp s', el).style.width = hv.lost * 100 + '%'; $('.tp i', el).style.width = hv.tmp * 100 + '%'; }
      const w = +d.w || cell();
      el.style.cssText = `left:${(d.x || 0) - w / 2}px;top:${(d.y || 0) - w / 2}px;width:${w}px;height:${w}px;z-index:${10 + ((d.z || 0) % 100000)}`;
      el.style.setProperty('--w', w + 'px');
      el.classList.toggle('pj', !!d.pj); el.classList.toggle('mj', !!d.gm); el.classList.toggle('sel', sel.has(id));
    }
    const paintAll = () => { els.forEach((el, id) => { if (!S.tokens.has(id)) { el.remove(); els.delete(id); } }); S.tokens.forEach((_, id) => paint(id)); };
    const drop = id => { const el = els.get(id); if (el) el.remove(); els.delete(id); sel.delete(id); };
    function ghost(p) {
      if (!p || !p.id || (gesture && gesture.ids && gesture.ids.includes(p.id))) return;
      const t = S.tokens.get(p.id), el = els.get(p.id); if (!t || !el) return;
      const w = +t.d.w || cell(); el.style.left = p.x - w / 2 + 'px'; el.style.top = p.y - w / 2 + 'px';
    }
    function add(d, at) {
      const r = rect(), c = at || toWorld(r.left + r.width / 2, r.top + r.height / 2), w = d.w || cell();
      if (d.pj) { const ex = [...S.tokens.values()].find(t => t.d.pj === d.pj); if (ex) { toast(d.n + ' est déjà sur la map'); centerOn(ex.d.x, ex.d.y); return; } }
      let n = d.n || '';
      if (!d.pj && n) { const same = [...S.tokens.values()].filter(t => (t.d.n || '').replace(/ \d+$/, '') === n).length; if (same) n = n + ' ' + (same + 1); }
      const p = snap(c.x, c.y, w), id = rid();
      S.tokens.set(id, { id, rev: 0, d: { src: d.src, n, x: p.x, y: p.y, w, pj: d.pj || '', gm: !!d.gm, z: Date.now() % 100000000 } });
      paint(id); saveTok(id); sel = new Set([id]); paintSel();
    }
    function centerOn(x, y) { const r = rect(); cam.x = r.width / 2 - x * cam.k; cam.y = r.height / 2 - y * cam.k; apply(); }
    function paintSel() { els.forEach((el, id) => el.classList.toggle('sel', sel.has(id))); }

    /* gestes */
    let gesture = null, lastDrag = 0;
    root.addEventListener('wheel', ev => { ev.preventDefault(); zoomAt(ev.deltaY < 0 ? 1.15 : 1 / 1.15, ev.clientX, ev.clientY); }, { passive: false });
    root.addEventListener('contextmenu', ev => { ev.preventDefault(); openMenu(ev); });
    root.addEventListener('pointerdown', ev => {
      if (ev.target.closest('.vtt-tools,.vtt-pop,.vtt-menu')) return;
      closeMenu();
      if (ev.button === 2) return;
      ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      root.setPointerCapture(ev.pointerId);
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; gesture = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; return; }
      if (ev.button === 2) return;
      const w = toWorld(ev.clientX, ev.clientY);
      if (gm && tool === 'pen') {
        const wl = ev.target.closest && ev.target.closest('.vtt-wl');
        if (penKind === 'erase') { if (wl) delWall(wl.dataset.id); return; }
        const p = penPt(w.x, w.y, ev.shiftKey);
        if (!pen) { pen = p; gesture = { type: 'pen', sx: ev.clientX, sy: ev.clientY, a: p }; paintWalls(); return; }
        addWall(pen, p); pen = p; penPrev = null; gesture = { type: 'pen', sx: ev.clientX, sy: ev.clientY, a: p }; paintWalls(); return;
      }
      if (gm && tool === 'sel') {
        const wl = ev.target.closest && ev.target.closest('.vtt-wl');
        if (wl) { const x = S.walls.get(wl.dataset.id); if (x && x.d.k === 'door') { x.d.open = !x.d.open; saveWall(x.id); paintWalls(); return; } }
      }
      if (tool === 'ping') { doPing(w.x, w.y, false); return; }
      if (tool === 'ruler') { gesture = { type: 'ruler', a: w, sx: ev.clientX, sy: ev.clientY }; return; }
      if (tool === 'calib') { gesture = { type: 'calib', a: w }; return; }
      const tk = ev.target.closest('.vtt-tk');
      if (tk) {
        const id = tk.dataset.id, t = S.tokens.get(id); if (!t) return;
        if (ev.target.classList.contains('vtt-rz')) { gesture = { type: 'rz', id, ox: t.d.x, oy: t.d.y, w0: +t.d.w || cell(), sx: w.x, sy: w.y }; return; }
        if (!sel.has(id)) { if (!ev.shiftKey) sel = new Set(); sel.add(id); } else if (ev.shiftKey) { sel.delete(id); paintSel(); return; }
        paintSel();
        const ids = [...sel]; t.d.z = Date.now() % 100000000;
        gesture = { type: 'drag', ids, start: w, orig: ids.map(i => ({ id: i, x: S.tokens.get(i).d.x, y: S.tokens.get(i).d.y })), sx: ev.clientX, sy: ev.clientY, moved: false };
        return;
      }
      if (!ev.shiftKey) { sel = new Set(); paintSel(); }
      gesture = { type: 'pan', x: ev.clientX, y: ev.clientY, cx: cam.x, cy: cam.y };
    });
    root.addEventListener('pointermove', ev => {
      if (ptrs.has(ev.pointerId)) ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (!gesture && tool === 'pen' && pen) { const q = penPt(toWorld(ev.clientX, ev.clientY).x, toWorld(ev.clientX, ev.clientY).y, ev.shiftKey); penPrev = { x1: pen.x, y1: pen.y, x2: q.x, y2: q.y }; paintWalls(); return; }
      if (!gesture) return;
      const g = gesture;
      if (g.type === 'pinch' && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        zoomAt(d / g.d, mx, my); cam.x += mx - g.mx; cam.y += my - g.my; apply(); g.d = d; g.mx = mx; g.my = my; return;
      }
      if (g.type === 'pan') { cam.x = g.cx + ev.clientX - g.x; cam.y = g.cy + ev.clientY - g.y; apply(); return; }
      const w = toWorld(ev.clientX, ev.clientY);
      if (g.type === 'pen') { penPrev = pen ? { x1: pen.x, y1: pen.y, x2: penPt(w.x, w.y, ev.shiftKey).x, y2: penPt(w.x, w.y, ev.shiftKey).y } : null; paintWalls(); return; }
      if (g.type === 'drag') {
        if (!g.moved && Math.hypot(ev.clientX - g.sx, ev.clientY - g.sy) < 4) return;
        g.moved = true;
        const dx = w.x - g.start.x, dy = w.y - g.start.y, now = Date.now();
        g.orig.forEach(o => {
          const t = S.tokens.get(o.id); if (!t) return;
          t.d.x = o.x + dx; t.d.y = o.y + dy; paint(o.id);
          if (now - lastDrag > 50) send('drag', { id: o.id, x: t.d.x, y: t.d.y });
        });
        if (now - lastDrag > 50) lastDrag = now;
      } else if (g.type === 'rz') {
        const t = S.tokens.get(g.id); if (!t) return;
        let nw = g.w0 + 2 * Math.max(w.x - g.sx, w.y - g.sy);
        nw = S.grid.on ? Math.max(cell() / 2, Math.round(nw / cell() * 2) / 2 * cell()) : Math.max(24, nw);
        t.d.w = nw; paint(g.id);
      } else if (g.type === 'ruler') {
        const c = cell(), dist = Math.hypot(w.x - g.a.x, w.y - g.a.y), ft = Math.round(dist / c * 5 * 10) / 10;
        rl.hidden = false; const r = rect(), x1 = g.a.x * cam.k + cam.x, y1 = g.a.y * cam.k + cam.y, x2 = ev.clientX - r.left, y2 = ev.clientY - r.top;
        rl.innerHTML = `<svg width="${r.width}" height="${r.height}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><circle cx="${x1}" cy="${y1}" r="4"/><circle cx="${x2}" cy="${y2}" r="4"/></svg><b style="left:${x2 + 12}px;top:${y2 + 8}px">${ft} ft<small>${Math.round(dist / c * 10) / 10} cases</small></b>`;
      } else if (g.type === 'calib') {
        const r = rect(), x1 = g.a.x * cam.k + cam.x, y1 = g.a.y * cam.k + cam.y, x2 = ev.clientX - r.left, y2 = ev.clientY - r.top, s = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
        rl.hidden = false; rl.innerHTML = `<div class="sq" style="left:${Math.min(x1, x1 + (x2 < x1 ? -s : s))}px;top:${Math.min(y1, y1 + (y2 < y1 ? -s : s))}px;width:${s}px;height:${s}px"></div>`;
        g.s = s / cam.k; g.x0 = Math.min(g.a.x, g.a.x + (w.x < g.a.x ? -g.s : g.s)); g.y0 = Math.min(g.a.y, g.a.y + (w.y < g.a.y ? -g.s : g.s));
      }
    });
    const end = ev => {
      ptrs.delete(ev.pointerId);
      const g = gesture; if (!g) return;
      if (g.type === 'pinch') { if (ptrs.size < 2) gesture = ptrs.size ? { type: 'pan', x: [...ptrs.values()][0].x, y: [...ptrs.values()][0].y, cx: cam.x, cy: cam.y } : null; return; }
      gesture = null;
      if (g.type === 'drag' && g.moved) g.ids.forEach(id => { const t = S.tokens.get(id); if (!t) return; const p = snap(t.d.x, t.d.y, +t.d.w || cell()); t.d.x = p.x; t.d.y = p.y; paint(id); send('drag', { id, x: p.x, y: p.y }); saveTok(id); });
      if (g.type === 'rz') { const t = S.tokens.get(g.id); if (t) { const p = snap(g.ox, g.oy, +t.d.w || cell()); t.d.x = p.x; t.d.y = p.y; paint(g.id); saveTok(g.id); } }
      if (g.type === 'pen') { const w = toWorld(ev.clientX, ev.clientY); if (Math.hypot(ev.clientX - g.sx, ev.clientY - g.sy) > 10 && pen) { const p = penPt(w.x, w.y, ev.shiftKey); addWall(pen, p); pen = p; penPrev = null; paintWalls(); } return; }
      if (g.type === 'ruler') rl.hidden = true;
      if (g.type === 'calib') {
        rl.hidden = true;
        if (g.s && g.s > 12) { S.grid.size = Math.round(g.s * 10) / 10; S.grid.ox = ((g.x0 % S.grid.size) + S.grid.size) % S.grid.size; S.grid.oy = ((g.y0 % S.grid.size) + S.grid.size) % S.grid.size; S.grid.on = true; saveMap(); paintGrid(); toast('Grille calibrée : ' + S.grid.size + ' px par case'); }
        setTool('grid');
      }
    };
    root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);

    /* ping et focus */
    function doPing(x, y, focus) {
      const c = gm ? '#d6b676' : '#56d68a', p = { x, y, c };
      pingFx(p); send('ping', p); if (focus) { send('focus', { x, y }); }
    }
    function pingFx(p) {
      const e = document.createElement('div'); e.className = 'vtt-ping'; e.style.cssText = `left:${p.x}px;top:${p.y}px;--c:${p.c || '#d6b676'}`;
      fx.appendChild(e); setTimeout(() => e.remove(), 1800);
    }
    function focusTo(p) { centerOn(p.x, p.y); }

    /* menus */
    function closeMenu() { menu.hidden = true; }
    function openMenu(ev) {
      const at = document.elementFromPoint(ev.clientX, ev.clientY) || ev.target;
      const tk = at.closest('.vtt-tk'), w = toWorld(ev.clientX, ev.clientY), r = rect();
      const items = [], wl = gm && at.closest && at.closest('.vtt-wl');
      if (wl && !tk) { const x = S.walls.get(wl.dataset.id); if (x) { if (x.d.k === 'door') items.push([x.d.open ? 'Fermer la porte' : 'Ouvrir la porte', () => { x.d.open = !x.d.open; saveWall(x.id); paintWalls(); }]); items.push(['Supprimer ce segment', () => delWall(x.id), 'danger']); } }
      if (tk && gm) {
        const id = tk.dataset.id, t = S.tokens.get(id); if (!t) return;
        if (!sel.has(id)) { sel = new Set([id]); paintSel(); }
        items.push(['Renommer', () => { const n = window.prompt('Nom du token', t.d.n || ''); if (n != null) { sel.forEach(i => { const x = S.tokens.get(i); if (x) { x.d.n = n.trim(); paint(i); saveTok(i); } }); } }]);
        if (V.hooks.addInit) items.push(['Ajouter à l\'initiative', () => { V.hooks.addInit([...sel].map(i => { const x = S.tokens.get(i); return x && { tk: i, n: x.d.n || '', pj: x.d.pj || '' }; }).filter(Boolean)); }]);
        items.push(['Dupliquer', () => { [...sel].forEach(i => { const x = S.tokens.get(i); if (x) { const c = cell(); add(Object.assign({}, x.d, { gm: x.d.gm, pj: '' }), { x: x.d.x + c, y: x.d.y + c }); } }); }]);
        items.push([t.d.gm ? 'Montrer aux joueurs' : 'Cacher aux joueurs (couche MJ)', () => { sel.forEach(i => { const x = S.tokens.get(i); if (x) { x.d.gm = !t.d.gm; paint(i); saveTok(i); } }); }]);
        items.push(['Supprimer', () => { [...sel].forEach(delTok); sel = new Set(); }, 'danger']);
      } else if (!tk && !wl) {
        items.push(['Ping ici', () => doPing(w.x, w.y, false)]);
        if (gm) items.push(['Focus ping : recentrer tous les joueurs', () => doPing(w.x, w.y, true)]);
      }
      if (!items.length) return;
      menu.innerHTML = items.map((it, i) => `<button type="button" data-i="${i}" class="${it[2] || ''}">${esc(it[0])}</button>`).join('');
      menu.hidden = false; menu.style.left = Math.min(ev.clientX - r.left, r.width - 260) + 'px'; menu.style.top = Math.min(ev.clientY - r.top, r.height - items.length * 36 - 8) + 'px';
      menu.onclick = e => { const b = e.target.closest('button'); if (!b) return; closeMenu(); items[+b.dataset.i][1](); };
    }

    /* murs, fenetres, portes */
    let pen = null, penKind = 'wall', penPrev = null;
    const WK = { wall: ['Mur', '#ff9a4d'], win: ['Fenêtre', '#6fd3ff'], door: ['Porte', '#f2d78d'] };
    function paintWalls() {
      if (!gm) { wallsEl.innerHTML = ''; return; }
      wallsEl.setAttribute('width', W || 1); wallsEl.setAttribute('height', H || 1);
      const th = 5 / cam.k;
      wallsEl.innerHTML = [...S.walls.values()].map(w => {
        const d = w.d, c = (WK[d.k] || WK.wall)[1], dash = d.k === 'win' ? ` stroke-dasharray="${10 / cam.k} ${6 / cam.k}"` : '', op = d.k === 'door' && d.open ? ' opacity=".35"' : '';
        return `<g class="vtt-wl" data-id="${esc(w.id)}"><line x1="${d.x1}" y1="${d.y1}" x2="${d.x2}" y2="${d.y2}" stroke="transparent" stroke-width="${18 / cam.k}" class="hit"/><line x1="${d.x1}" y1="${d.y1}" x2="${d.x2}" y2="${d.y2}" stroke="${c}" stroke-width="${(d.k === 'door' ? 7 : 5) / cam.k}" stroke-linecap="round"${dash}${op}/>${d.k === 'door' ? `<circle cx="${(d.x1 + d.x2) / 2}" cy="${(d.y1 + d.y2) / 2}" r="${5 / cam.k}" fill="#0a1220" stroke="${c}" stroke-width="${2 / cam.k}"/>` : ''}</g>`;
      }).join('') + (penPrev ? `<line x1="${penPrev.x1}" y1="${penPrev.y1}" x2="${penPrev.x2}" y2="${penPrev.y2}" stroke="${(WK[penKind] || WK.wall)[1]}" stroke-width="${th}" stroke-linecap="round" stroke-dasharray="${8 / cam.k} ${6 / cam.k}" opacity=".85"/>` : '') + (pen ? `<circle cx="${pen.x}" cy="${pen.y}" r="${6 / cam.k}" fill="${(WK[penKind] || WK.wall)[1]}"/>` : '');
    }
    const paintPen = () => { penPrev = null; paintWalls(); };
    function penPt(x, y, free) {
      let best = null, bd = 12 / cam.k;
      S.walls.forEach(w => [[w.d.x1, w.d.y1], [w.d.x2, w.d.y2]].forEach(p => { const dd = Math.hypot(p[0] - x, p[1] - y); if (dd < bd) { bd = dd; best = { x: p[0], y: p[1] }; } }));
      if (best) return best;
      if (S.grid.on && !free) { const c = cell(), ox = +S.grid.ox || 0, oy = +S.grid.oy || 0; return { x: Math.round((x - ox) / c) * c + ox, y: Math.round((y - oy) / c) * c + oy }; }
      return { x: Math.round(x), y: Math.round(y) };
    }
    function addWall(a, b) {
      if (Math.hypot(b.x - a.x, b.y - a.y) < 4) return;
      const id = rid(); S.walls.set(id, { id, rev: 0, d: { k: penKind, x1: a.x, y1: a.y, x2: b.x, y2: b.y, open: false } }); saveWall(id); paintWalls();
    }
    function popPen() {
      const bt = (k, n) => `<button type="button" data-k="pk" data-v="${k}" class="${penKind === k ? 'on' : ''}">${n}</button>`;
      pop.innerHTML = `<div class="pg"><b>Stylo</b></div><div class="pr pr2">${bt('wall', 'Mur')}${bt('win', 'Fenêtre')}${bt('door', 'Porte')}${bt('erase', 'Gomme')}</div><p class="ph">${penKind === 'erase' ? 'Clique un segment pour le supprimer.' : 'Clique pour poser un point, clique de nouveau pour tracer la ligne droite et enchaîner. Échap ou double clic pour terminer. Maj : angle libre sur la grille.'}</p>`;
    }

    /* barre d'outils et reglages de grille */
    function setTool(t) {
      tool = t; closeMenu();
      root.querySelectorAll('.vtt-tools [data-t]').forEach(b => { if (['sel', 'ping', 'ruler', 'grid', 'pen'].includes(b.dataset.t)) b.classList.toggle('on', b.dataset.t === t || (t === 'calib' && b.dataset.t === 'grid')); });
      root.dataset.tool = t;
      if (pen) { pen = null; paintPen(); }
      if (t === 'grid' || t === 'calib') { pop.hidden = false; popGrid(); } else if (t === 'pen') { pop.hidden = false; popPen(); } else pop.hidden = true;
    }
    function popGrid() {
      const g = S.grid, c = cell();
      pop.innerHTML = `<div class="pg"><b>Grille</b><label class="tg"><input type="checkbox" data-k="on" ${g.on ? 'checked' : ''}><span>Afficher</span></label></div>
        <label>Taille d'une case (px)<span class="st"><button type="button" data-k="szm" aria-label="Moins">-</button><input type="text" inputmode="numeric" data-k="size" value="${g.size}" autocomplete="off"><button type="button" data-k="szp" aria-label="Plus">+</button></span></label>
        <label>Décalage horizontal<input type="range" min="0" max="${Math.round(c)}" step="1" data-k="ox" value="${g.ox || 0}"></label>
        <label>Décalage vertical<input type="range" min="0" max="${Math.round(c)}" step="1" data-k="oy" value="${g.oy || 0}"></label>
        <label>Opacité<input type="range" min="0.05" max="1" step="0.05" data-k="op" value="${g.op == null ? .35 : g.op}"></label>
        <div class="pr"><button type="button" data-k="col" data-v="#ffffff" class="${g.col !== '#000000' ? 'on' : ''}">Blanche</button><button type="button" data-k="col" data-v="#000000" class="${g.col === '#000000' ? 'on' : ''}">Noire</button></div>
        <button type="button" class="cal ${tool === 'calib' ? 'on' : ''}" data-k="calib">${tool === 'calib' ? 'Trace un carré sur une case' : 'Calibrer sur une case'}</button>`;
    }
    pop.addEventListener('input', ev => {
      const k = ev.target.dataset.k; if (!k) return;
      if (k === 'size' && ev.target.type === 'text') { const v = parseInt(ev.target.value, 10); if (v >= 8) { S.grid.size = Math.min(2000, v); paintGrid(); saveMap(); } return; }
      if (k === 'on') S.grid.on = ev.target.checked; else if (k === 'size') S.grid.size = Math.max(8, +ev.target.value || 100); else S.grid[k] = +ev.target.value;
      paintGrid(); saveMap();
    });
    pop.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.k === 'szm' || b.dataset.k === 'szp') { S.grid.size = Math.max(8, Math.min(2000, Math.round((+S.grid.size || 100) + (b.dataset.k === 'szp' ? 1 : -1) * (ev.shiftKey ? 10 : 1)))); paintGrid(); saveMap(); popGrid(); return; }
      if (b.dataset.k === 'pk') { penKind = b.dataset.v; pen = null; paintPen(); popPen(); return; }
      if (b.dataset.k === 'col') { S.grid.col = b.dataset.v; paintGrid(); saveMap(); popGrid(); }
      if (b.dataset.k === 'calib') { tool = 'calib'; root.dataset.tool = 'calib'; popGrid(); }
    });
    root.querySelector('.vtt-tools').addEventListener('click', ev => {
      const b = ev.target.closest('[data-t]'); if (!b) return;
      const t = b.dataset.t;
      if (t === 'zin') { const r = rect(); zoomAt(1.3, r.left + r.width / 2, r.top + r.height / 2); }
      else if (t === 'zout') { const r = rect(); zoomAt(1 / 1.3, r.left + r.width / 2, r.top + r.height / 2); }
      else if (t === 'fit') fit();
      else if (t === 'hp') { S.opt.hp = !S.opt.hp; b.classList.toggle('on', S.opt.hp); paintAll(); saveMap(); }
      else if (t === 'layer') { S.gmShow = !S.gmShow; b.classList.toggle('on', S.gmShow); paintAll(); }
      else if (t === 'grid') setTool(tool === 'grid' || tool === 'calib' ? 'sel' : 'grid');
      else setTool(t);
    });

    /* glisser-deposer depuis la bibliotheque */
    root.addEventListener('dragover', ev => { if (gm && ev.dataTransfer && [...ev.dataTransfer.types].includes('application/x-vtt-token')) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } });
    root.addEventListener('drop', ev => {
      if (!gm) return;
      const raw = ev.dataTransfer && ev.dataTransfer.getData('application/x-vtt-token'); if (!raw) return;
      ev.preventDefault(); try { add(JSON.parse(raw), toWorld(ev.clientX, ev.clientY)); } catch (e) { /* ignore */ }
    });
    const onKey = ev => {
      if (!gm || /input|textarea|select/i.test((ev.target.tagName || ''))) return;
      if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel.size) { [...sel].forEach(delTok); sel = new Set(); }
      if (ev.key === 'Escape') { if (tool === 'pen' && pen) { pen = null; paintPen(); return; } sel = new Set(); paintSel(); setTool('sel'); }
    };
    window.addEventListener('keydown', onKey);
    root.addEventListener('dblclick', () => { if (tool === 'pen' && pen) { pen = null; paintPen(); } });
    const ro = new ResizeObserver(() => { if (!fitted) fit(); });
    ro.observe(root);

    const inst = {
      host, paint, paintAll, paintGrid, paintWalls, drop, ghost, add, setSrc,
      ping: pingFx, focus: focusTo, resize: () => { if (!fitted) fit(); },
      reset: () => { sel = new Set(); pen = null; paintWalls(); els.forEach(e => e.remove()); els.clear(); paintGrid(); },
      destroy: () => { window.removeEventListener('keydown', onKey); ro.disconnect(); host.classList.remove('vtt-host'); host.innerHTML = ''; }
    };
    setSrc(); paintGrid(); paintAll(); paintWalls();
    return inst;
  }

  /* ---------- bibliotheques et import ---------- */
  const noAcc = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
  V.list = async bucket => {
    if (!sb) return [];
    const { data, error } = await sb.storage.from(bucket).list('', { limit: 1000, sortBy: { column: 'name', order: 'asc' } });
    if (error) return [];
    return (data || []).filter(f => /\.(webp|png|jpe?g|gif|webm)$/i.test(f.name)).map(f => ({ n: f.name, url: sb.storage.from(bucket).getPublicUrl(f.name).data.publicUrl, size: (f.metadata && f.metadata.size) || 0 }));
  };
  const safeName = s => noAcc(s).replace(/[^A-Za-z0-9 _().,'\-]/g, '').replace(/\s+/g, ' ').trim();
  async function toWebp(file, maxDim, q) {
    const bm = await createImageBitmap(file), k = Math.min(1, maxDim / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', q));
    return { blob, w: bm.width, h: bm.height };
  }
  V.upload = async (files, bucket, prefix, onStep) => {
    const out = [];
    for (const f of files) {
      try {
        let base = safeName(f.name.replace(/\.[^.]+$/, '')), ext = (f.name.match(/\.([^.]+)$/) || [, 'webp'])[1].toLowerCase(), body = f, type = f.type;
        if (prefix && !new RegExp('^' + safeName(prefix).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(base)) base = safeName(prefix) + ' - ' + base;
        if (/^image\/(png|jpeg|webp)$/.test(f.type)) {
          if (bucket === 'tokens') { const r = await toWebp(f, 512, .92); body = r.blob; ext = 'webp'; type = 'image/webp'; }
          else if (bucket === 'maps' && (f.size > 6 * 1048576 || f.type !== 'image/webp')) {
            const bm = await createImageBitmap(f);
            if (f.size > 6 * 1048576 || Math.max(bm.width, bm.height) > 6000) { const r = await toWebp(f, 6000, .88); body = r.blob; ext = 'webp'; type = 'image/webp'; }
          }
        }
        let name = base + '.' + ext, n = 2;
        for (;;) {
          const { error } = await sb.storage.from(bucket).upload(name, body, { contentType: type, upsert: false });
          if (!error) break;
          if (/exists|duplicate/i.test(error.message || '') && n < 20) { name = base + ' (' + n++ + ').' + ext; continue; }
          throw error;
        }
        out.push({ name, ok: true, size: body.size || f.size });
      } catch (e) { out.push({ name: f.name, ok: false, err: (e && e.message) || 'erreur' }); }
      if (onStep) onStep(out.length, files.length, out[out.length - 1]);
    }
    return out;
  };
})();
