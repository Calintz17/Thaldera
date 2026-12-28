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
  let note = '', LIB = null, byV = null, rows = {}, chan = null, open = false, vendor = null, btnEl = null, popEl = null, pend = null, lastSig = '';

  async function lib() {
    if (LIB) return LIB;
    try {
      const j = await (window.__itemsLib = window.__itemsLib || fetch('data/items-library.json?v=' + (window.__VER || '')).then(r => r.json()));
      LIB = j.items || []; byV = {};
      LIB.forEach(it => (it.vendors || []).forEach(v => { (byV[v.n] = byV[v.n] || []).push({ it, v }); }));
    } catch (e) { LIB = []; byV = {}; }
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
    const sb = H() && H().sb(); if (!sb || !vendor) return;
    const { data } = await sb.from('shop_stock').select('*').eq('vendor', vendor);
    rows = {}; (data || []).forEach(r => { rows[r.item] = r; });
    if (open) paintPop();
  }
  function listen() {
    const sb = H().sb(); if (chan || !sb) return;
    chan = sb.channel('shop-live').on('postgres_changes', { event: '*', schema: 'public', table: 'shop_stock' }, p => {
      const r = p.new; if (!r || r.vendor !== vendor) return; rows[r.item] = r; if (open) paintPop();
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
    const v = vendorOf(h.scene());
    if (v !== vendor) { vendor = v; rows = {}; open = false; if (popEl) { popEl.remove(); popEl = null; } if (v) { fetchRows(); listen(); } }
    if (!vendor) { if (btnEl) { btnEl.remove(); btnEl = null; } return; }
    ensureBtn(frame); if (open) paintPop();
  }

  /* position par defaut : centre de l'ecran cote MJ, sur l'asset cote joueur */
  function place(frame, gm0) {
    const vw = innerWidth, vh = innerHeight;
    if (gm0) { const w = Math.min(900, vw * .94); popEl.style.width = w + 'px'; popEl.style.left = Math.max(0, (vw - w) / 2) + 'px'; popEl.style.top = Math.max(8, vh * .5 - Math.min(vh * .76, 520) / 2) + 'px'; return; }
    const r = frame.getBoundingClientRect(), w = Math.min(900, Math.max(320, r.width - 20));
    popEl.style.width = w + 'px'; popEl.style.left = Math.max(0, Math.min(vw - w, r.left + 10)) + 'px'; popEl.style.top = Math.max(8, r.top + 54) + 'px';
  }
  let drag = null;
  function dragStart(ev) {
    const hd = ev.target.closest('.sc-shh'); if (!hd || ev.target.closest('button')) return;
    const r = popEl.getBoundingClientRect(); drag = { dx: ev.clientX - r.left, dy: ev.clientY - r.top }; ev.preventDefault(); document.body.style.userSelect = 'none';
    const mv = e => { if (!drag) return; popEl.style.left = Math.max(0, Math.min(innerWidth - 80, e.clientX - drag.dx)) + 'px'; popEl.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - drag.dy)) + 'px'; };
    const up = () => { drag = null; document.body.style.userSelect = ''; window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  function paintPop() {
    const h = H(), frame = h && h.frame(); if (!frame || !vendor) return;
    const gm0 = h.isGM();
    if (popEl && (popEl.dataset.gm === '1') !== gm0) { popEl.remove(); popEl = null; }
    if (!open) { if (popEl) popEl.hidden = true; return; }
    if (!popEl || !popEl.isConnected) { popEl = document.createElement('div'); popEl.className = 'sc-shop fixed'; popEl.dataset.gm = gm0 ? '1' : ''; document.body.appendChild(popEl); place(frame, gm0); popEl.addEventListener('click', onClick); popEl.addEventListener('pointerdown', dragStart); popEl.addEventListener('change', onChange); }
    popEl.hidden = false;
    const gm = h.isGM(), list = (byV[vendor] || []).slice();
    const body = list.map(({ it, v }) => {
      const q = qtyOf(it, v), p = priceOf(it, v), out = q <= 0;
      const priceCell = gm
        ? `<span class="sc-pe"><input type="text" inputmode="numeric" data-act="price" data-id="${esc(it.id)}" value="${p ? p.v : ''}" aria-label="Prix"><select data-act="cur" data-id="${esc(it.id)}">${['pp', 'gp', 'ist', 'sp', 'cp'].map(k => `<option value="${k}"${p && p.k === k ? ' selected' : ''}>${abOf(k)}</option>`).join('')}</select></span>`
        : (p ? `<button type="button" class="sc-buy" data-act="buy" data-id="${esc(it.id)}"${out ? ' disabled' : ''}><svg class="codex-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 5h6l-1 4c3 2 5 4 5 7 0 3-3 4-7 4s-7-1-7-4c0-3 2-5 5-7z M9 13h6m-3-3v6"/></svg>Acheter <b>${p.v} ${p.ab}</b></button>` : '<span>-</span>');
      const qtyCell = gm ? `<input type="text" inputmode="numeric" data-act="qty" data-id="${esc(it.id)}" value="${q}" aria-label="Quantité">` : String(q);
      return `<tr class="rarity-${esc(it.rarity || 'common')}${out ? ' out' : ''}"><td class="n"><b>${esc(it.n)}</b><small>${esc(it.type || '')}</small></td><td>${esc(it.flavor || '')}</td><td>${esc(it.d || '')}</td><td class="q">${qtyCell}</td><td class="p">${priceCell}</td></tr>`;
    }).join('');
    popEl.innerHTML = `<div class="sc-shh"><b>${esc(vendor.split(',')[0])}</b><small>${esc(vendor.split(',').slice(1).join(',').trim())}</small><button type="button" data-act="x" aria-label="Fermer">×</button></div><div class="sc-shs"><table><thead><tr><th>Objet</th><th>Description</th><th>Utilité</th><th>Qté</th><th>Prix</th></tr></thead><tbody>${body}</tbody></table></div>${note ? `<div class="sc-shc" role="alertdialog"><div><p class="broke">${esc(note)}</p><button type="button" data-act="nok">OK</button></div></div>` : ''}${pend ? `<div class="sc-shc" role="dialog"><div><p>Confirmer l'achat de <b>${esc(pend.n)}</b> pour <b>${pend.p.v} ${pend.p.ab}</b> ?</p><button type="button" data-act="ok">Confirmer</button><button type="button" data-act="no">Annuler</button></div></div>` : ''}`;
  }
  const find = id => { const e = (byV[vendor] || []).find(x => x.it.id === id); return e || null; };
  async function gmSet(id, qty, price, cur, reset) {
    const sb = H().sb(), e = find(id); if (!sb || !e) return;
    const { error } = await sb.rpc('shop_set', { p_vendor: vendor, p_item: id, p_qty: qty, p_price: price, p_cur: cur, p_reset_price: !!reset });
    if (error) H().toast('Échec : ' + error.message);
  }
  function onChange(ev) {
    const t = ev.target, a = t.dataset && t.dataset.act, id = t.dataset && t.dataset.id; if (!a || !H().isGM()) return;
    const e = find(id); if (!e) return;
    if (a === 'qty') return gmSet(id, Math.max(0, Math.floor(+t.value || 0)), null, null);
    const row = t.closest('tr'), pv = row.querySelector('[data-act="price"]'), cv = row.querySelector('[data-act="cur"]');
    if (a === 'price' || a === 'cur') { const v = Math.max(0, Math.floor(+pv.value || 0)); return gmSet(id, null, v, cv.value); }
  }
  function onClick(ev) {
    const b = ev.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
    const a = b.dataset.act, id = b.dataset.id, h = H();
    if (a === 'x') { open = false; pend = null; return paintPop(); }
    if (a === 'dec') { const e = find(id); if (e) gmSet(id, Math.max(0, qtyOf(e.it, e.v) - 1), null, null); return; }
    if (a === 'buy') {
      const e = find(id), p = e && priceOf(e.it, e.v); if (!e || !p) return;
      if (qtyOf(e.it, e.v) <= 0) return h.toast('Rupture de stock');
      if (!h.me()) return h.toast('Choisis ton personnage pour acheter');
      pend = { id, n: e.it.n, p, base: e.v.stock == null ? 1 : e.v.stock }; return paintPop();
    }
    if (a === 'no') { pend = null; return paintPop(); }
    if (a === 'nok') { note = ''; return paintPop(); }
    if (a === 'ok' && pend) {
      const fr = h.iframe(); if (!fr || !fr.contentWindow) { pend = null; paintPop(); return h.toast('Ta fiche n\'est pas chargée'); }
      const req = Object.assign({ op: 'buy', vendor, item: pend.id, base: pend.base, price: pend.p.v, cur: pend.p.k, who: h.me() }, { rid: Date.now() + '' });
      fr.contentWindow.postMessage({ lpShop: req }, location.origin); pend = null; paintPop();
    }
  }
  window.addEventListener('message', ev => {
    if (ev.origin !== location.origin) return; const d = ev.data; if (!d || !d.lpShopRes) return;
    if (d.lpShopRes.broke) { note = 'Oh no, you are broke, honey !'; return paintPop(); }
    H() && H().toast(d.lpShopRes.msg); if (d.lpShopRes.ok) fetchRows();
  });
  window.__shop = { paint };
})();
