/* Inventaires marchands : bouton sur la scene PNJ, popup de vente, achat via la fiche Liveplay du joueur. */
(function () {
  'use strict';
  const H = () => window.__shopHost;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nrm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  /* monnaies : suffixe de la bibliotheque -> cle Liveplay. pe lu comme po, sa lu comme pa (a confirmer). */
  const CUR = { mi: ['ist', 'MI'], po: ['gp', 'PO'], pe: ['gp', 'PO'], pp: ['pp', 'PP'], pa: ['sp', 'PA'], sa: ['sp', 'PA'], pc: ['cp', 'PC'], sc: ['sc', 'SC'] };
  const parsePrice = s => { const m = /^\s*([\d\s.,]+?)\s*([A-Za-z]+)\s*$/.exec(String(s || '')); if (!m) return null; const k = m[2].toLowerCase(); if (!CUR[k]) return null; return { v: Math.round(+m[1].replace(/[\s.,]/g, '')), k: CUR[k][0], ab: CUR[k][1] }; };
  const abOf = k => (Object.values(CUR).find(x => x[0] === k) || [0, k.toUpperCase()])[1];
  let note = '', LIB = null, byV = null, rows = {}, chan = null, open = false, vendor = null, vEnt = null, btnEl = null, popEl = null, pend = null;
  let sel = null, query = '', rank = '', reading = false, busy = 0, gen = 0, listKey = '', detKey = '';
  /* icones de boutique : data/shop-icons.json = liste des ids ayant img/items/shop/<id>.webp (voir tools/build_shop_icons.py) */
  let SHOPIMG = new Set();
  const RAR = { common: ['Commun', '#a6b5c5'], uncommon: ['Peu commun', '#53a96d'], rare: ['Rare', '#548de6'], veryrare: ['Très rare', '#a979e4'], legendary: ['Légendaire', '#e3a84b'], artifact: ['Artefact', '#a6987b'] };
  const rarOf = it => RAR[it.rarity] || ['', RAR.common[1]];
  const fmt = x => Number(x).toLocaleString('fr-FR');
  const CURS = ['ist', 'gp', 'pp', 'sp', 'cp'];

  async function lib() {
    if (LIB) return LIB;
    try {
      const j = await (window.__itemsLib = window.__itemsLib || fetch('data/items-library.json?v=' + (window.__VER || '')).then(r => r.json()));
      LIB = j.items || []; byV = {};
      LIB.forEach(it => (it.vendors || []).forEach(v => { (byV[v.n] = byV[v.n] || []).push({ it, v }); }));
    } catch (e) { LIB = []; byV = {}; }
    try { SHOPIMG = new Set(await fetch('data/shop-icons.json?v=' + (window.__VER || '')).then(r => r.json())); } catch (e) { SHOPIMG = new Set(); }
    return LIB;
  }
  /* marchand de la scene : le nom du PNJ (avant la virgule) = debut du nom de marchand */
  function vendorOf(sc) {
    if (!byV || !sc || sc.k !== 'pnj' || !sc.t) return null;
    const e = window.__codex && window.__codex.BY[sc.id], names = new Set([nrm(String(sc.t).split(',')[0])].concat(e ? [nrm(e.nom)].concat((e.alias || []).map(nrm)) : [])); names.delete('');
    if (!names.size) return null;
    return Object.keys(byV).find(k => names.has(nrm(k.split(',')[0]))) || null;
  }
  async function fetchRows() {
    const sb = H() && H().sb(), v0 = vendor; if (!sb || !v0) return;
    const g = ++gen;
    const { data } = await sb.from('shop_stock').select('*').eq('vendor', v0);
    if (g !== gen || v0 !== vendor) return; /* reponse d'un autre marchand ou depassee : ignoree */
    rows = {}; (data || []).forEach(r => { rows[r.item] = r; });
    rowsChanged();
  }
  function listen() {
    const sb = H().sb(); if (chan || !sb) return;
    chan = sb.channel('shop-live').on('postgres_changes', { event: '*', schema: 'public', table: 'shop_stock' }, p => {
      if (p.eventType === 'DELETE' || !p.new || !p.new.item) { if (vendor) fetchRows(); return; }
      const r = p.new; if (r.vendor !== vendor) return; rows[r.item] = r; rowsChanged();
    }).subscribe();
  }
  const qtyOf = (it, v) => { const r = rows[it.id]; return r && r.qty != null ? r.qty : (v.stock == null ? 1 : v.stock); };
  const priceOf = (it, v) => { const r = rows[it.id]; if (r && r.price != null && r.cur) return { v: r.price, k: r.cur, ab: abOf(r.cur) }; return parsePrice(v.prix); };


  function ensureBtn(frame) {
    if (!btnEl || !frame.contains(btnEl)) {
      btnEl = document.createElement('button'); btnEl.type = 'button'; btnEl.className = 'sc-shopbtn'; btnEl.title = 'Marchandises';
      btnEl.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h16l-1.2 10.2a1.5 1.5 0 0 1-1.5 1.3H6.7a1.5 1.5 0 0 1-1.5-1.3L4 9z"/><path d="M8 9V7a4 4 0 0 1 8 0v2"/></svg>';
      btnEl.addEventListener('click', ev => { ev.stopPropagation(); open = !open; if (open) { fetchRows(); } paintPop(); });
      frame.appendChild(btnEl);
    }
  }
  /* appele a chaque peinture de la scene */
  async function paint() {
    const h = H(); if (!h) return;
    const frame = h.frame();
    if (!frame) { if (popEl) popEl.remove(); btnEl = popEl = null; open = false; return; }
    await lib();
    const sc = h.scene(), v = vendorOf(sc);
    if (v !== vendor) {
      vendor = v; rows = {}; open = false; sel = null; query = ''; rank = ''; reading = false; pend = null; listKey = detKey = '';
      vEnt = v && window.__codex ? (window.__codex.BY[sc.id] || null) : null;
      if (popEl) { popEl.remove(); popEl = null; }
      if (v) { fetchRows(); listen(); }
    }
    if (!vendor) { if (btnEl) { btnEl.remove(); btnEl = null; } return; }
    ensureBtn(frame); if (open) paintPop();
  }

  /* position par defaut : centre de l'ecran cote MJ, sur l'asset cote joueur */
  function place(frame, gm0) {
    const vw = innerWidth, vh = innerHeight, cap = 1120, hd = document.querySelector('header.top'), minTop = Math.max(8, hd ? Math.round(hd.getBoundingClientRect().bottom) + 8 : 8);
    popEl.style.maxHeight = '';
    if (gm0) { const w = Math.min(cap, vw * .96); popEl.style.width = w + 'px'; popEl.style.left = Math.max(0, (vw - w) / 2) + 'px'; popEl.style.top = Math.max(minTop, (vh - popEl.offsetHeight) / 2) + 'px'; popEl.style.maxHeight = Math.max(240, vh - parseFloat(popEl.style.top) - 8) + 'px'; return; }
    const r = frame.getBoundingClientRect(), w = Math.min(cap, vw * .96, Math.max(320, r.width - 20));
    popEl.style.width = w + 'px'; popEl.style.left = Math.max(0, Math.min(vw - w, r.left + 10)) + 'px'; popEl.style.top = Math.max(minTop, Math.min(r.top + 54, vh - popEl.offsetHeight - 8)) + 'px'; popEl.style.maxHeight = Math.max(240, vh - parseFloat(popEl.style.top) - 8) + 'px';
  }
  let drag = null;
  function dragStart(ev) {
    const hd = ev.target.closest('.sc-shh'); if (!hd || ev.target.closest('button')) return;
    const r = popEl.getBoundingClientRect(); drag = { dx: ev.clientX - r.left, dy: ev.clientY - r.top }; ev.preventDefault(); document.body.style.userSelect = 'none';
    const mv = e => { if (!drag) return; popEl.style.left = Math.max(0, Math.min(innerWidth - 80, e.clientX - drag.dx)) + 'px'; popEl.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - drag.dy)) + 'px'; };
    const up = () => { drag = null; document.body.style.userSelect = ''; window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); window.removeEventListener('blur', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('blur', up);
  }

  /* ---- rendu (design C "Grand marché") ---- */
  const iconOf = it => (typeof it.img === 'string' && /^img\//.test(it.img)) ? it.img : (SHOPIMG.has(it.id) ? 'img/items/shop/' + it.id + '.webp' : '');
  const picOf = it => { const s = iconOf(it); return s ? `<img class="s4-pic" alt="" loading="lazy" decoding="async" src="${esc(s)}">` : '<span class="s4-pic s4-ph" aria-hidden="true"></span>'; };
  const priceHTML = p => p ? `<span class="s4-price"><i class="s4-coin"></i>${fmt(p.v)} ${esc(p.ab)}</span>` : '<span class="s4-price">-</span>';
  const stockHTML = q => `<span class="s4-stock">${q > 0 ? fmt(q) + ' en stock' : 'Épuisé'}</span>`;
  const visibleList = () => {
    const nq = nrm(query);
    return (byV[vendor] || []).filter(({ it }) => (!rank || it.rarity === rank) && (!nq || nrm([it.n, it.flavor, it.d, it.type].join(' ')).includes(nq)));
  };
  function editHTML(it, v) {
    const q = qtyOf(it, v), p = priceOf(it, v), ks = CURS.slice(); if (p && !ks.includes(p.k)) ks.push(p.k);
    const id = esc(it.id);
    return `<div class="s4-edit"><label>Qté<input type="text" inputmode="numeric" maxlength="7" autocomplete="off" data-act="qty" data-id="${id}" value="${q}"></label><label>Prix<input type="text" inputmode="numeric" maxlength="7" autocomplete="off" data-act="price" data-id="${id}" value="${p ? p.v : ''}"></label><label>Devise<select data-act="cur" data-id="${id}">${ks.map(k => `<option value="${esc(k)}"${p && p.k === k ? ' selected' : ''}>${esc(abOf(k))}</option>`).join('')}</select></label></div>`;
  }
  function rowHTML(e, gm) {
    const { it, v } = e, q = qtyOf(it, v), p = priceOf(it, v), [lab, col] = rarOf(it), id = esc(it.id);
    return `<div class="s4-row${it.id === sel ? ' sel' : ''}${q <= 0 ? ' out' : ''}" data-row="${id}" data-r="${esc(it.rarity || 'common')}" style="--r:${col}"><div class="s4-item" role="button" tabindex="0" data-act="pick" data-id="${id}" aria-pressed="${it.id === sel}">${picOf(it)}<span><b>${esc(it.n.split(' (')[0])}</b>${lab ? `<span class="s4-sub">${esc(lab)}</span>` : ''}</span></div>${gm ? editHTML(it, v) : `<div class="s4-sum">${priceHTML(p)}${stockHTML(q)}</div>`}</div>`;
  }
  function focusInfo() {
    const a = document.activeElement; if (!a || !popEl || !popEl.contains(a) || !a.dataset || !a.dataset.act) return null;
    return { act: a.dataset.act, id: a.dataset.id, s: a.selectionStart, e: a.selectionEnd };
  }
  function refocus(f) {
    if (!f) return; const el = popEl.querySelector(`[data-act="${f.act}"]${f.id ? `[data-id="${CSS.escape(f.id)}"]` : ''}`);
    if (el) { el.focus({ preventScroll: true }); try { if (f.s != null) el.setSelectionRange(f.s, f.e); } catch (e) { /* select : pas de curseur */ } }
  }
  function paintList(force) {
    const gm = H().isGM(), L = visibleList(), box = popEl.querySelector('.s4-list');
    if (!L.some(e => e.it.id === sel)) sel = L.length ? L[0].it.id : null;
    popEl.querySelector('.s4-count').textContent = L.length + ' article' + (L.length === 1 ? '' : 's');
    const key = (gm ? 'm' : 'p') + '|' + L.map(e => e.it.id).join(',');
    if (force || key !== listKey) {
      const f = focusInfo(), y = box.scrollTop; listKey = key;
      box.innerHTML = L.map(e => rowHTML(e, gm)).join('') || '<p class="s4-empty">Aucun objet trouvé</p>';
      box.scrollTop = y; refocus(f); return;
    }
    /* meme liste : mise a jour sur place (ne touche ni au focus, ni au curseur, ni au defilement) */
    L.forEach(({ it, v }) => {
      const row = box.querySelector(`[data-row="${CSS.escape(it.id)}"]`); if (!row) return;
      const q = qtyOf(it, v), p = priceOf(it, v);
      row.classList.toggle('out', q <= 0);
      if (gm) {
        const set = (act, val) => { const i = row.querySelector(`[data-act="${act}"]`); if (i && document.activeElement !== i && i.value !== String(val)) i.value = val; };
        set('qty', q); set('price', p ? p.v : ''); if (p && !row.querySelector(`[data-act="cur"] option[value="${CSS.escape(p.k)}"]`)) row.querySelector('[data-act="cur"]').add(new Option(abOf(p.k), p.k)); if (p) set('cur', p.k);
      } else { const s = row.querySelector('.s4-sum'); const h = priceHTML(p) + stockHTML(q); if (s && s.innerHTML !== h) s.innerHTML = h; }
    });
  }
  function paintDetail() {
    const gm = H().isGM(), box = popEl.querySelector('.s4-detail'), e = sel && find(sel);
    if (!e) { box.innerHTML = ''; detKey = ''; popEl.classList.remove('reading'); return; }
    const { it, v } = e, q = qtyOf(it, v), p = priceOf(it, v), [lab, col] = rarOf(it);
    const key = [it.id, q, p && p.v, p && p.k, gm, busy ? 1 : 0, iconOf(it)].join('|'); if (key === detKey) return; detKey = key;
    box.style.setProperty('--r', col); box.classList.toggle('out', q <= 0); box.classList.toggle('long', String(it.d || '').length > 165);
    box.innerHTML = `<button type="button" class="s4-back" data-act="back">Retour aux articles</button>${lab ? `<div class="s4-label">${esc(lab)}</div>` : ''}<div class="s4-art">${picOf(it)}</div><div><h2>${esc(it.n)}</h2>${it.type ? `<span class="s4-sub2">${esc(it.type)}</span>` : ''}</div>${it.flavor ? `<p class="s4-lore">${esc(it.flavor)}</p>` : ''}<div class="s4-rule"></div>${it.d ? `<p class="s4-effect">${esc(it.d)}</p>` : ''}${stockHTML(q)}${gm ? priceHTML(p) : (p ? `<button type="button" class="sc-buy" data-act="buy" data-id="${esc(it.id)}"${q <= 0 || busy ? ' disabled' : ''}>Acheter ${priceHTML(p)}</button>` : '')}`;
  }
  function paintOverlay() {
    let ov = popEl.querySelector('.sc-shc');
    if (!note && !pend) { if (ov) ov.remove(); return; }
    const html = note ? `<div><p class="broke">${esc(note)}</p><button type="button" data-act="nok">OK</button></div>`
      : `<div><p>${pend.changed ? 'Le prix a changé. ' : ''}Confirmer l'achat de <b>${esc(pend.n)}</b> pour <b>${fmt(pend.p.v)} ${esc(pend.p.ab)}</b> ?</p><button type="button" data-act="ok">Confirmer</button><button type="button" data-act="no">Annuler</button></div>`;
    if (!ov) { ov = document.createElement('div'); ov.className = 'sc-shc'; popEl.appendChild(ov); }
    ov.setAttribute('role', note ? 'alertdialog' : 'dialog');
    if (ov.dataset.k !== html) { ov.dataset.k = html; ov.innerHTML = html; }
  }
  function headHTML() {
    const nm = vendor.split(',')[0].trim(), place = vendor.split(',').slice(1).join(',').trim();
    const shop = vEnt && vEnt.lieu && window.__codex && window.__codex.BY[vEnt.lieu], role = vEnt && vEnt.titre ? String(vEnt.titre).split(',')[0].trim() : '';
    const img = vEnt && typeof vEnt.img === 'string' && /^img\//.test(vEnt.img) ? vEnt.img : '';
    return `${img ? `<div class="s4-crest"><div><img alt="" src="${esc(img)}"></div></div>` : ''}<div class="s4-id">${place ? `<div class="s4-kick">${esc(place)}</div>` : ''}<h1>${esc(shop ? shop.nom : nm)}</h1><p><strong>${esc(nm)}</strong>${role ? ' ' + esc(role) : ''}</p></div><button type="button" data-act="x" aria-label="Fermer">×</button>`;
  }
  function build(gm0) {
    popEl = document.createElement('div'); popEl.className = 'sc-shop shop468 fixed'; popEl.dataset.gm = gm0 ? '1' : ''; popEl.setAttribute('role', 'dialog'); popEl.setAttribute('aria-label', 'Marchandises');
    popEl.innerHTML = `<div class="sc-shh">${headHTML()}</div><div class="s4-tools"><input type="search" data-act="q" placeholder="Rechercher" aria-label="Rechercher un objet" autocomplete="off"><select data-act="rk" aria-label="Rareté"><option value="">Toutes les raretés</option>${['common', 'uncommon', 'rare', 'veryrare', 'legendary'].map(k => `<option value="${k}">${RAR[k][0]}</option>`).join('')}</select><span class="s4-count"></span></div><div class="s4-stage"><div class="s4-rail"><div class="s4-list"></div></div><section class="s4-detail"></section></div>`;
    document.body.appendChild(popEl); listKey = detKey = '';
    popEl.addEventListener('click', onClick); popEl.addEventListener('pointerdown', dragStart); popEl.addEventListener('change', onChange);
    popEl.addEventListener('input', onInput); popEl.addEventListener('focusin', onFocusIn); popEl.addEventListener('focusout', onFocusOut); popEl.addEventListener('keydown', onKey);
  }
  function paintPop() {
    const h = H(), frame = h && h.frame(); if (!h || !vendor) return;
    if (!open) { if (popEl) popEl.hidden = true; return; } /* la fermeture marche meme si la scene n'est pas affichee */
    if (!frame && (!popEl || !popEl.isConnected)) return;
    const gm0 = h.isGM();
    if (popEl && (popEl.dataset.gm === '1') !== gm0) { popEl.remove(); popEl = null; if (!frame) return; }
    const fresh = !popEl || !popEl.isConnected;
    if (fresh) build(gm0);
    popEl.hidden = false;
    paintList(fresh); paintDetail(); paintOverlay();
    if (fresh) place(frame, gm0);
  }
  /* changement de donnees (temps reel, rechargement, saisie du MJ) */
  function rowsChanged() {
    if (pend) {
      const e = find(pend.id), q = e ? qtyOf(e.it, e.v) : 0, p = e && priceOf(e.it, e.v);
      if (!e || q <= 0 || !p) { pend = null; H() && H().toast('Rupture de stock'); }
      else if (p.v !== pend.p.v || p.k !== pend.p.k) { pend.p = p; pend.changed = true; }
    }
    if (open) paintPop();
  }

  const find = id => { const e = (byV[vendor] || []).find(x => x.it.id === id); return e || null; };
  /* ecriture MJ : affichage immediat, puis publication par shop_set ; en cas d'echec on recharge la verite du serveur */
  async function gmSet(id, qty, price, cur, reset) {
    const sb = H().sb(), e = find(id), v0 = vendor; if (!sb || !e) return;
    const r = Object.assign({ vendor: v0, item: id }, rows[id] || {});
    if (qty != null) r.qty = qty; if (price != null) r.price = price; if (cur != null) r.cur = cur;
    rows[id] = r; rowsChanged();
    const { error } = await sb.rpc('shop_set', { p_vendor: v0, p_item: id, p_qty: qty, p_price: price, p_cur: cur, p_reset_price: !!reset });
    if (error) { H().toast('Échec : ' + error.message); if (v0 === vendor) fetchRows(); }
  }
  const digits = s => String(s || '').replace(/\D/g, '');
  function onInput(ev) {
    const t = ev.target, a = t.dataset && t.dataset.act; if (!a) return;
    if (a === 'q') { query = t.value; reading = false; popEl.classList.remove('reading'); paintList(); paintDetail(); popEl.querySelector('.s4-list').scrollTop = 0; return; }
    if (a === 'qty' || a === 'price') { const d = digits(t.value); if (d !== t.value) t.value = d; }
  }
  function onChange(ev) {
    const t = ev.target, a = t.dataset && t.dataset.act, id = t.dataset && t.dataset.id; if (!a) return;
    if (a === 'rk') { rank = t.value; reading = false; popEl.classList.remove('reading'); paintList(); paintDetail(); popEl.querySelector('.s4-list').scrollTop = 0; return; }
    if (!H().isGM() || !['qty', 'price', 'cur'].includes(a)) return;
    const e = find(id); if (!e) return;
    const row = t.closest('.s4-row'), pv = row.querySelector('[data-act="price"]'), cv = row.querySelector('[data-act="cur"]'), p = priceOf(e.it, e.v);
    if (a === 'qty') { if (t.value === '') { t.value = qtyOf(e.it, e.v); return; } return gmSet(id, Math.min(9999999, +t.value), null, null); }
    if (a === 'price') { if (t.value === '') { t.value = p ? p.v : ''; return; } return gmSet(id, null, Math.min(9999999, +t.value), cv.value); }
    const v = pv.value === '' ? (p ? p.v : null) : +pv.value; if (v == null) { cv.value = p ? p.k : cv.value; return; } return gmSet(id, null, v, cv.value);
  }
  /* champ laisse vide : on remet la valeur connue (vide n'est pas zero) */
  function onFocusOut(ev) {
    const t = ev.target, a = t.dataset && t.dataset.act; if (!a || !['qty', 'price'].includes(a) || t.value !== '') return;
    const e = find(t.dataset.id); if (!e) return; const p = priceOf(e.it, e.v); t.value = a === 'qty' ? qtyOf(e.it, e.v) : (p ? p.v : '');
  }
  function choose(id, fromKb) {
    if (!id || id === sel && !fromKb) { if (id && isNarrow()) { reading = true; popEl.classList.add('reading'); } return; }
    sel = id;
    popEl.querySelectorAll('.s4-row').forEach(r => { const on = r.dataset.row === id; r.classList.toggle('sel', on); r.querySelector('.s4-item').setAttribute('aria-pressed', on); });
    paintDetail();
    if (isNarrow()) { reading = true; popEl.classList.add('reading'); }
  }
  const isNarrow = () => popEl && popEl.clientWidth <= 760;
  function onFocusIn(ev) {
    const t = ev.target, a = t.dataset && t.dataset.act;
    if (a && ['qty', 'price', 'cur'].includes(a) && t.dataset.id && t.dataset.id !== sel) { sel = t.dataset.id; popEl.querySelectorAll('.s4-row').forEach(r => { const on = r.dataset.row === sel; r.classList.toggle('sel', on); r.querySelector('.s4-item').setAttribute('aria-pressed', on); }); paintDetail(); }
  }
  function onKey(ev) {
    const it = ev.target.closest && ev.target.closest('.s4-item'); if (!it || (ev.key !== 'Enter' && ev.key !== ' ')) return;
    ev.preventDefault(); choose(it.dataset.id, true);
  }
  function onClick(ev) {
    const b = ev.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
    const a = b.dataset.act, id = b.dataset.id, h = H();
    if (a === 'x') { open = false; pend = null; reading = false; if (popEl) popEl.classList.remove('reading'); return paintPop(); }
    if (a === 'pick') return choose(id);
    if (a === 'back') { reading = false; popEl.classList.remove('reading'); return; }
    if (a === 'dec') { const e = find(id); if (e) gmSet(id, Math.max(0, qtyOf(e.it, e.v) - 1), null, null); return; }
    if (a === 'buy') {
      if (busy) return;
      const e = find(id), p = e && priceOf(e.it, e.v); if (!e || !p) return;
      if (qtyOf(e.it, e.v) <= 0) return h.toast('Rupture de stock');
      if (!h.me()) return h.toast('Choisis ton personnage pour acheter');
      pend = { id, n: e.it.n, p, base: e.v.stock == null ? 1 : e.v.stock }; return paintPop();
    }
    if (a === 'no') { pend = null; return paintPop(); }
    if (a === 'nok') { note = ''; return paintPop(); }
    if (a === 'ok' && pend) {
      if (busy) return;
      const fr = h.iframe(); if (!fr || !fr.contentWindow) { pend = null; paintPop(); return h.toast('Ta fiche n\'est pas chargée'); }
      const req = Object.assign({ op: 'buy', vendor, item: pend.id, base: pend.base, price: pend.p.v, cur: pend.p.k, who: h.me() }, { rid: Date.now() + '' });
      busy = setTimeout(() => { busy = 0; if (open) paintPop(); }, 8000); /* un seul achat a la fois ; liberation a la reponse ou apres 8 s */
      fr.contentWindow.postMessage({ lpShop: req }, location.origin); pend = null; paintPop();
    }
  }
  window.addEventListener('message', ev => {
    if (ev.origin !== location.origin) return; const d = ev.data; if (!d || !d.lpShopRes) return;
    if (busy) { clearTimeout(busy); busy = 0; }
    if (d.lpShopRes.broke) { note = 'Oh no, you are broke, honey !'; return paintPop(); }
    H() && H().toast(d.lpShopRes.msg); if (d.lpShopRes.ok) fetchRows(); else if (open) paintPop();
  });
  /* la fenetre reste dans l'ecran quand celui-ci change de taille */
  window.addEventListener('resize', () => { const h = H(), fr = h && h.frame(); if (open && popEl && fr && !popEl.hidden) place(fr, h.isGM()); });
  window.__shop = { paint };
})();
