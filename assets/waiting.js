/* Waiting : mini-jeu de course (saut a la barre d'espace) pour patienter. Charge les images seulement a l'ouverture. */
(() => {
  'use strict';
  const VQ = (document.currentScript && document.currentScript.src.split('?')[1]) || '';
  const IMG = n => 'img/waiting/' + n + (VQ ? '?' + VQ : '');
  const WHO = { philippa: 'Philippa', jane: 'Jane', harfang: 'Harfang', mj: 'MJ' };
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } } };
  const $ = (s, r) => (r || document).querySelector(s);

  /* ---------- constantes de jeu (pixels logiques 400 x 150, sol a y = 128) ---------- */
  const VW = 400, VH = 150, GY = 128, PX = 52;
  const GRAV = 1164, JV = 320;                       // apex 44 px, 0,55 s en l'air
  const V0 = 140, ACC = 7.8;                        // vitesse du sol en px/s, sans plafond
  const OBS = ['barrel', 'double_barrel', 'crate', 'stacked_crates', 'small_cannonballs', 'large_cannonballs', 'crate_barrel', 'powder_keg'];
  const FR = { run: [[0, 0], [40, 0], [80, 0], [120, 0], [160, 0], [0, 44]], jump: [40, 44], hit: [80, 44], idle: [[120, 44], [160, 44]] };

  /* ---------- police de pixels : chiffres et R U N ---------- */
  const GL = {
    0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00010 00100 01000 11111',
    3: '11110 00001 00001 01110 00001 00001 11110', 4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
    6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000', 8: '01110 10001 10001 01110 10001 10001 01110',
    9: '01110 10001 10001 01111 00001 00010 01100', R: '11110 10001 10001 11110 10100 10010 10001', U: '10001 10001 10001 10001 10001 10001 01110',
    N: '10001 11001 10101 10101 10011 10001 10001'
  };
  const RING = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  function glyphs(ctx, str, cx, y, s, col) {
    const w = str.length * 6 * s - s, x0 = Math.round(cx - w / 2);
    const paint = (ox, oy, c) => {
      ctx.fillStyle = c;
      [...str].forEach((ch, i) => (GL[ch] || '').split(' ').forEach((row, r) => { for (let k = 0; k < 5; k++) if (row[k] === '1') ctx.fillRect(x0 + i * 6 * s + k * s + ox, y + r * s + oy, s, s); }));
    };
    const o = Math.max(1, Math.round(s / 3));
    RING.forEach(([dx, dy]) => paint(dx * o, dy * o, '#0a0f18'));     // contour sombre : lisible sur tous les decors
    paint(0, 0, col);
  }

  /* ---------- etat ---------- */
  let root = null, cv = null, ctx = null, imgs = null, loading = null, raf = 0, last = 0, open = false;
  let state = 'idle', travel = 0, speed = V0, t = 0, score = 0, py = 0, vy = 0, jbuf = 0, cdT = 0, runBanner = 0, overT = 0;
  let obs = [], nextAt = 0, seq = [], scores = {}, fetched = false;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const who = () => { const H = window.__shopHost; if (!H) return ''; try { if (H.isGM()) return 'mj'; const m = H.me(); return WHO[m] && m !== 'mj' ? m : ''; } catch (e) { return ''; } };

  /* ---------- bouton dans la barre d'onglets ---------- */
  function refreshBtn() { const b = $('#wgbtn'); if (!b) return; const ok = !!who(); b.hidden = !ok; if (!ok && open) close(); }

  /* ---------- scores (Supabase, repli local) ---------- */
  const sb = () => { const H = window.__shopHost; try { return H && H.sb ? H.sb() : null; } catch (e) { return null; } };
  // les scores ne font que monter : on fusionne en gardant le maximum de chacun, ce qui rend l'ordre d'arrivee des messages sans importance
  const merge = d => { Object.keys(WHO).forEach(k => { const v = parseInt(d && d[k], 10) || 0; if (v > (scores[k] || 0)) scores[k] = v; }); };
  const localBest = () => parseInt(LS.get('wg-best-' + who()) || '0', 10) || 0;
  async function loadScores() {
    const c = sb();
    if (c) { try { const { data } = await c.from('live_scene').select('data').eq('id', 'waiting').maybeSingle(); if (data && data.data) { merge(data.data); fetched = true; } } catch (e) { /* hors ligne */ } }
    paintScores();
  }
  async function submit(n) {
    const me = who(); if (!me || n <= 0) return;
    if (n > localBest()) LS.set('wg-best-' + me, String(n));
    const c = sb();
    if (c) { try { const { data } = await c.rpc('waiting_submit', { p_who: me, p_score: n }); if (data && typeof data === 'object') { merge(data); fetched = true; } } catch (e) { /* hors ligne */ } }
    if (!fetched) scores = Object.assign({}, scores, { [me]: Math.max(scores[me] || 0, n) });
    paintScores();
  }
  const best = () => Math.max(scores[who()] || 0, localBest());
  function paintScores() {
    if (!root) return;
    const me = who(), rows = Object.keys(WHO).map(k => [k, Math.max(parseInt(scores[k], 10) || 0, k === me ? localBest() : 0)]).filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    $('.wg-hs ol', root).innerHTML = [0, 1, 2].map(i => rows[i] ? `<li${rows[i][0] === me ? ' class="me"' : ''}><b>${i + 1}</b><span>${WHO[rows[i][0]]}</span><em>${rows[i][1]}</em></li>` : `<li class="nil"><b>${i + 1}</b><span>-</span><em></em></li>`).join('');
    const f = $('.wg-rec', root); if (f) f.textContent = String(best());
  }

  /* ---------- images ---------- */
  function load() {
    if (imgs) return Promise.resolve();
    if (loading) return loading;
    const names = { sky: 'sky.png', far: 'far.png', ground: 'ground.png', oly: 'olyssane.png' };
    for (let i = 1; i <= 6; i++) names['c' + i] = 'city' + i + '.png';
    OBS.forEach(o => { names['o_' + o] = 'ob_' + o + '.png'; });
    const out = {};
    loading = Promise.all(Object.entries(names).map(([k, f]) => new Promise((res, rej) => { const im = new Image(); im.onload = () => { out[k] = im; res(); }; im.onerror = () => rej(new Error(f)); im.src = IMG(f); }))).then(() => { imgs = out; }).catch(e => { loading = null; throw e; });
    return loading;
  }

  /* ---------- fenetre ---------- */
  const X_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="square"/></svg>';
  function build() {
    root = document.createElement('div');
    root.className = 'wg'; root.id = 'wg'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Waiting, mini-jeu');
    root.innerHTML = `<div class="wg-win"><div class="wg-h"><span>Waiting</span><button type="button" class="wg-x" aria-label="Fermer le jeu" title="Fermer (Échap)">${X_SVG}</button></div>
      <div class="wg-stage"><canvas width="${VW}" height="${VH}" aria-label="Aire de jeu"></canvas>
        <div class="wg-hs" aria-label="Meilleurs scores"><h4>Meilleurs scores</h4><ol></ol></div>
        <div class="wg-ov"><p class="wg-t"></p><button type="button" class="wg-go">Jouer</button></div></div>
      <p class="wg-foot"><span>Espace : sauter</span><span>Un point par obstacle franchi</span><span>Ton record : <b class="wg-rec">0</b></span></p></div>`;
    document.body.appendChild(root);
    cv = $('canvas', root); ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    $('.wg-x', root).addEventListener('click', close);
    root.addEventListener('mousedown', ev => { if (ev.target === root) close(); });
    $('.wg-go', root).addEventListener('click', start);
    cv.addEventListener('pointerdown', ev => { ev.preventDefault(); jump(); });
    window.addEventListener('resize', fit);
  }
  function fit() {
    if (!root || !cv) return;
    const w = Math.max(240, Math.min(window.innerWidth - 36, 1280, (window.innerHeight - 190) * VW / VH));
    const s = w >= VW * 2 ? Math.floor(w / VW) : w / VW;
    cv.style.width = Math.round(VW * s) + 'px'; cv.style.height = Math.round(VH * s) + 'px';
    $('.wg-win', root).style.setProperty('--wg-w', Math.round(VW * s) + 'px');
  }
  function overlay(text, btn) {
    const o = $('.wg-ov', root); o.hidden = !text && !btn;
    $('.wg-t', root).textContent = text || ''; const b = $('.wg-go', root); b.hidden = !btn; b.textContent = btn || ''; b.disabled = false;
  }
  async function openGame() {
    if (!who() || open) return;
    if (!root) build();
    open = true; root.hidden = false; root.classList.add('on'); fit(); paintScores();
    const b = $('#wgbtn'); if (b) b.setAttribute('aria-expanded', 'true');
    reset(); overlay('Chargement...', '');
    try { await load(); } catch (e) { overlay('Images introuvables', ''); return; }
    if (!open) return;
    overlay('', 'Jouer'); if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) $('.wg-go', root).focus();
    loadScores(); last = performance.now(); loop(last);
  }
  function close() {
    if (!open) return;
    if (state === 'run' && score > 0) submit(score);
    open = false; cancelAnimationFrame(raf); raf = 0; state = 'idle';
    if (root) { root.classList.remove('on'); root.hidden = true; }
    const b = $('#wgbtn'); if (b) { b.setAttribute('aria-expanded', 'false'); if (!b.hidden) b.focus(); }
  }

  /* ---------- partie ---------- */
  function reset() { state = 'idle'; travel = 0; speed = V0; t = 0; score = 0; py = 0; vy = 0; jbuf = 0; obs = []; nextAt = 0; runBanner = 0; seq = []; }
  function start() {
    if (!imgs || state === 'count' || state === 'run') return;
    reset(); state = 'count'; cdT = 0; overlay('', ''); const b = $('.wg-go', root); b.blur(); cv.focus && cv.focus({ preventScroll: true });
  }
  function jump() { if (state !== 'run') return; if (py <= 0) { vy = JV; jbuf = 0; } else jbuf = .11; }
  const tAbove = h => { const d = JV * JV - 2 * GRAV * h; return d <= 0 ? 0 : 2 * Math.sqrt(d) / GRAV; };
  function spawn() {
    const hOf = n => imgs['o_' + n].naturalHeight;
    const first = pick(OBS);
    // largeur de groupe franchissable en un saut (obstacle le plus haut = 26 px), marge de securite comprise
    const room = speed * tAbove(26 + 4) - 18;
    let n = 1; const pc = .25 + Math.random() * .55;
    for (let k = 2; k <= 3; k++) { if (k * 20 + (k - 1) * 3 <= room && Math.random() < pc) n = k; else break; }
    for (let i = 0; i < n; i++) { const name = i ? pick(OBS) : first; obs.push({ name, x: VW + 12 + i * 23, w: 20, h: hOf(name), done: false }); }
    // distance jusqu'au groupe suivant : largeur du groupe + temps de saut + temps de reaction
    nextAt = n * 20 + (n - 1) * 3 + 20 + speed * (.7 + Math.random() * 1.3);
  }
  function lose() {
    state = 'over'; overT = 0; vy = 0;
    const n = score; submit(n);
    overlay(n + (n > 1 ? ' obstacles franchis' : ' obstacle franchi'), 'Rejouer');
    const b = $('.wg-go', root); b.disabled = true; setTimeout(() => { if (b) b.disabled = false; }, 800);
  }

  function update(dt) {
    if (state === 'count') { cdT += dt; if (cdT >= 3 * .72) { state = 'run'; runBanner = .6; last = performance.now(); } travel += 28 * dt; return; }
    if (state === 'idle') { travel += 26 * dt; t += dt; return; }
    if (state === 'over') { overT += dt; return; }
    const n = Math.max(1, Math.ceil(speed * dt / 8));          // pas de 8 px au plus : pas de traversee d'obstacle a grande vitesse
    for (let i = 0; i < n && state === 'run'; i++) step(dt / n);
  }
  function step(dt) {
    t += dt; speed = V0 + ACC * t; const d = speed * dt; travel += d;
    if (runBanner > 0) runBanner -= dt;
    // physique du saut
    if (py > 0 || vy > 0) { py += vy * dt; vy -= GRAV * dt; if (py <= 0) { py = 0; vy = 0; if (jbuf > 0) { vy = JV; jbuf = 0; } } }
    if (jbuf > 0) jbuf -= dt;
    // obstacles
    nextAt -= d; if (nextAt <= 0) spawn();
    for (const o of obs) o.x -= d;
    obs = obs.filter(o => o.x > -30);
    // collision : corps d'Olyssane 12 x 30, obstacle rogne de 2 px de chaque cote
    const bx0 = PX - 6, bx1 = PX + 6, by1 = GY - py, by0 = by1 - 30;
    for (const o of obs) {
      if (!o.done && o.x + o.w < bx0) { o.done = true; score++; }
      const ox0 = o.x + 2, ox1 = o.x + o.w - 2, oy0 = GY - o.h + 1;
      if (bx1 > ox0 && bx0 < ox1 && by1 > oy0 && by0 < GY) { lose(); return; }
    }
  }

  /* ---------- rendu ---------- */
  function tile(im, off, y = 0) { const w = im.width; let x = -(((off % w) + w) % w); for (; x < VW; x += w) ctx.drawImage(im, x, y); }
  function city() {
    const off = Math.floor(travel * .245), i0 = Math.floor(off / 800);
    while (seq.length < i0 + 3) { const b = [1, 2, 3, 4, 5, 6].sort(() => Math.random() - .5); if (seq.length && b[0] === seq[seq.length - 1]) b.push(b.shift()); seq.push(...b); }
    for (let i = i0, x = -(off % 800); x < VW; i++, x += 800) ctx.drawImage(imgs['c' + seq[i]], x, 0);
  }
  function draw() {
    ctx.clearRect(0, 0, VW, VH);
    tile(imgs.sky, Math.floor(travel * .028)); tile(imgs.far, Math.floor(travel * .105)); city();
    tile(imgs.ground, Math.floor(travel));
    for (const o of obs) ctx.drawImage(imgs['o_' + o.name], Math.round(o.x), GY - o.h);
    let f;
    if (state === 'over') f = FR.hit; else if (py > 0 || vy > 0) f = FR.jump;
    else if (state === 'run') f = FR.run[Math.floor(t * (9 + speed / 70)) % 6]; else f = FR.idle[Math.floor(t * 2) % 2];
    ctx.drawImage(imgs.oly, f[0], f[1], 40, 44, PX - 20, Math.round(GY - py) - 42, 40, 44);
    if (state === 'run' || state === 'over') glyphs(ctx, String(score), 40, 8, 2, '#f0d7a3');
    if (state === 'count') { const k = Math.min(2, Math.floor(cdT / .72)); glyphs(ctx, String(3 - k), VW / 2, 36, 7, '#f0d7a3'); }
    else if (state === 'run' && runBanner > 0) glyphs(ctx, 'RUN', VW / 2, 36, 7, '#ffd27a');
  }
  function loop(now) {
    if (!open) return;
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    if (imgs) { update(dt); draw(); }
    raf = requestAnimationFrame(loop);
  }

  /* ---------- clavier ---------- */
  document.addEventListener('keydown', ev => {
    if (!open) return;
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(); return; }
    if (ev.code === 'Space' || ev.key === ' ') {
      const g = $('.wg-go', root), onBtn = document.activeElement === g && !g.hidden;
      if (onBtn) { ev.preventDefault(); return; }       // la barre d'espace ne relance pas : il faut cliquer
      ev.preventDefault(); if (!ev.repeat) jump(); return;
    }
    if (ev.key === 'Tab') {
      const f = [...root.querySelectorAll('button')].filter(b => !b.hidden && !b.disabled); if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); } else if (!ev.shiftKey && (i === -1 || i === f.length - 1)) { ev.preventDefault(); f[0].focus(); }
    }
  }, true);
  document.addEventListener('keyup', ev => { if (open && (ev.code === 'Space' || ev.key === ' ')) ev.preventDefault(); }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) last = performance.now(); });

  /* ---------- montage ---------- */
  function mount() {
    const b = $('#wgbtn'); if (!b || b.dataset.on) return; b.dataset.on = '1';
    b.addEventListener('click', () => { if (open) close(); else openGame(); });
    refreshBtn();
  }
  window.addEventListener('codex:waiting', ev => { const d = ev.detail && ev.detail.data; if (d && typeof d === 'object') { merge(d); fetched = true; paintScores(); } });
  ['codex:gm', 'codex:who', 'hashchange', 'storage', 'focus'].forEach(e => window.addEventListener(e, refreshBtn));
  document.addEventListener('DOMContentLoaded', mount);
  mount(); [400, 1200, 3000].forEach(ms => setTimeout(() => { mount(); refreshBtn(); }, ms));
  window.__waiting = { open: openGame, close, state: () => ({ open, state, score, speed, obs: obs.slice(), py }), refresh: refreshBtn };
})();
