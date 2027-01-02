/* Bestiaire du MJ (version light) : fiches de creatures en base (table creatures), liaison token -> fiche,
   menu Attaques sur un token ennemi, jets prives. Rien n'est visible des joueurs et rien n'est applique automatiquement. */
(function () {
  'use strict';
  const B = window.__bst = {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let api = null, CR = new Map(), loading = false, P = null;

  /* nom normalise : sans accent, sans extension, sans "token", sans numero de copie */
  const norm = s => {
    try { s = decodeURIComponent(String(s || '')); } catch (e) { s = String(s || ''); }
    s = s.split('/').pop().replace(/\.(png|webp|jpg|jpeg)$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
    return s.replace(/\b(token|player)\b/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
  };
  B.norm = norm;

  B.init = a => {
    api = a;
    if (loading || !a.sb) return; loading = true;
    Promise.resolve(a.sb.from('creatures').select('id,data')).then(r => { CR = new Map(((r && r.data) || []).map(x => [x.id, x.data])); }, () => {});
  };

  /* fiche liee : choix manuel (d.cr) sinon nom du token, sinon nom du fichier image */
  B.of = d => {
    if (!d || !CR.size) return null;
    if (d.cr && CR.has(d.cr)) return CR.get(d.cr);
    const keys = [norm(d.n), norm(d.src)].filter(Boolean);
    for (const c of CR.values()) { const al = [c.nom].concat(c.alias || []).map(norm); if (keys.some(k => al.includes(k))) return c; }
    return null;
  };

  const usesLeft = (d, a) => a.max ? a.max - ((d.cu || {})[a.id] || 0) : null;

  /* entrees du menu contextuel : [libelle, action, 'atk'] */
  B.menu = (d, id) => {
    const c = B.of(d); if (!c || !c.menu) return [];
    const out = c.menu.map(a => {
      const left = usesLeft(d, a);
      const lab = a.nom + (a.genre === 'attaque' ? ' (+' + a.bonus + ')' : ' (DD ' + a.dd + ' ' + a.carac + ')') + (left != null ? ' ' + left + '/' + a.max : '');
      return [lab, () => open(id, c, a), 'atk'];
    });
    if (c.menu.some(a => a.max && usesLeft(d, a) < a.max)) out.push(['Réinitialiser les usages', () => api.patch(id, x => { x.cu = {}; }), 'atk']);
    return out;
  };

  /* le calcul de CA des PJ vit dans liveplay.js et utilise la config complete (data/liveplay.json) : les deux sont charges au premier besoin */
  let LPL = null, FULL = null;
  const ver = () => (typeof VER !== 'undefined' ? VER : window.__VER || '');
  const needLP = () => LPL = LPL || Promise.all([
    window.__lpAC ? 0 : new Promise(res => { try { window.__VER = ver(); const s = document.createElement('script'); s.src = 'assets/liveplay.js?v=' + ver(); s.onload = res; s.onerror = res; document.head.appendChild(s); } catch (e) { res(); } }),
    fetch('data/liveplay.json?v=' + ver()).then(r => r.json()).then(j => { FULL = j; }, () => {})
  ]);
  const acOfTarget = tid => {
    const d = api.tok(tid); if (!d) return null;
    if (d.pj) { const st = api.chars()[d.pj], c = FULL && (FULL.chars || []).find(x => x.id === d.pj); return st && c && window.__lpAC ? window.__lpAC(d.pj, st, c) : null; }
    const c = B.of(d); return c ? c.ca : null;
  };

  /* lancer des des : prive (silencieux) ou public (animation a l'ecran via le moteur de des, vu des joueurs).
     parts = [{des:'2d4+2', type}], renvoie [{v, txt, type}] par partie ; att = {bonus} pour un d20 */
  const parse = e => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(String(e).replace(/\s/g, '')); return m ? { q: +m[1], f: +m[2], m: +(m[3] || 0) } : null; };
  const rollRows = (rows, pub) => {
    let vals = pub && api.rollPub ? api.rollPub(rows) : null;
    const shown = !!vals;
    if (!vals) { const rn = window.__dice && window.__dice.rollN; vals = []; rows.forEach(r => { for (let i = 0; i < r.q; i++) vals.push(rn ? rn(r.f) : 1 + Math.floor(Math.random() * r.f)); }); }
    let k = 0; const out = rows.map(r => { const ds = vals.slice(k, k + r.q); k += r.q; return { ds, m: r.m, v: ds.reduce((a, b) => a + b, 0) + r.m }; });
    return { out, shown };
  };
  const dmgParts = (a, crit, pub) => {
    const ps = a.degats.map(x => Object.assign({ type: x.type }, parse(x.des)));
    const r = rollRows(ps.map(p => ({ f: p.f, q: p.q * (crit ? 2 : 1), m: p.m })), pub);
    return { parts: r.out.map((o, i) => ({ v: o.v, type: ps[i].type, txt: (ps[i].q * (crit ? 2 : 1)) + 'd' + ps[i].f + (ps[i].m ? (ps[i].m > 0 ? '+' : '') + ps[i].m : '') + ' [' + o.ds.join(', ') + ']' })), shown: r.shown };
  };
  const REVEAL = 3100;

  function close() {
    if (P) { clearTimeout(P.tm); P.root.removeEventListener('pointerdown', P.pick, true); document.removeEventListener('keydown', P.key); if (P.off) P.off(); if (P.el.matches && P.el.matches(':popover-open')) P.el.hidePopover(); P.el.remove(); P = null; }
  }

  /* flux complet dans un menu du meme style que le clic droit : cible au clic, jet prive ou public, Touche/Rate, degats prive ou public */
  function open(srcId, c, a) {
    close();
    const el = document.createElement('div'); el.className = 'vtt-menu bst-menu'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', c.nom + ' : ' + a.nom);
    const pos = api.menuPos();
    api.root.appendChild(el);
    if (el.showPopover) { el.popover = 'manual'; el.showPopover(); }
    el.style.left = pos.left || '120px'; el.style.top = pos.top || '120px';
    /* apres le premier clic sur une cible, le menu se range a cote d'elle ; on peut aussi le deplacer par son titre */
    const place = id => {
      const r = api.tokRect(id); if (!r) return;
      const w = el.offsetWidth || 260, h = el.offsetHeight || 200;
      el.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.right + 12)) + 'px';
      el.style.top = Math.max(6, Math.min(window.innerHeight - h - 6, r.top - 12)) + 'px';
    };
    let drag = null;
    el.addEventListener('pointerdown', ev => { const h = ev.target.closest('.bst-h'); if (!h) return; drag = { x: ev.clientX, y: ev.clientY, l: el.offsetLeft, t: el.offsetTop }; ev.preventDefault(); });
    const dmove = ev => { if (!drag) return; el.style.left = (drag.l + ev.clientX - drag.x) + 'px'; el.style.top = (drag.t + ev.clientY - drag.y) + 'px'; };
    const dup = () => { drag = null; };
    document.addEventListener('pointermove', dmove); document.addEventListener('pointerup', dup);
    const st = { tg: [], atk: null, dmg: null, wait: false, used: false };
    const pick = ev => {
      const t = api.tokAt(ev.target); if (!t) return; ev.preventDefault(); ev.stopPropagation();
      if (t === srcId || st.wait) return;
      const i = st.tg.findIndex(x => x.id === t);
      if (i >= 0) st.tg.splice(i, 1); else { if (st.tg.length >= (a.cibles || 1)) st.tg.shift(); st.tg.push({ id: t }); }
      if ((api.tok(t) || {}).pj) needLP();
      st.atk = null; st.dmg = null; draw(); if (st.tg.length === 1 && !st.placed) { st.placed = true; place(st.tg[0].id); }
    };
    const key = ev => { if (ev.key === 'Escape') close(); };
    P = { el, root: api.root, pick, key, tm: 0, off: () => { document.removeEventListener('pointermove', dmove); document.removeEventListener('pointerup', dup); } };
    api.root.addEventListener('pointerdown', pick, true); document.addEventListener('keydown', key);
    el.addEventListener('pointerdown', ev => ev.stopPropagation());
    el.addEventListener('contextmenu', ev => { ev.stopPropagation(); ev.preventDefault(); });

    const consume = () => {
      if (!a.max || st.used) return true;
      const d = api.tok(srcId); if (!d || usesLeft(d, a) <= 0) { api.toast('Plus d\'utilisation pour ' + a.nom); return false; }
      api.patch(srcId, x => { x.cu = Object.assign({}, x.cu); x.cu[a.id] = (x.cu[a.id] || 0) + 1; }); st.used = true; return true;
    };
    const later = fn => { st.wait = true; draw(); P.tm = setTimeout(() => { st.wait = false; fn(); draw(); }, REVEAL); };
    const rollAtk = async pub => {
      if (!st.tg.length) return;
      if ((api.tok(st.tg[0].id) || {}).pj) await needLP();
      if (!consume()) return;
      const t = st.tg[0], ac = acOfTarget(t.id), r = rollRows([{ f: 20, q: 1, m: a.bonus }], pub), d = r.out[0].ds[0];
      const res = { id: t.id, ac, d, tot: d + a.bonus, crit: d === 20, ovr: null, hit: d === 20 ? true : d === 1 ? false : (ac == null ? null : d + a.bonus >= ac) };
      const apply = () => { st.atk = res; };
      r.shown ? later(apply) : (apply(), draw());
    };
    const rollDmg = pub => {
      if (a.genre === 'sauvegarde' && !consume()) return;
      const r = dmgParts(a, st.atk && st.atk.crit, pub), apply = () => { st.dmg = r.parts; };
      r.shown ? later(apply) : (apply(), draw());
    };
    const nm = id => { const x = api.tok(id); return esc((x && x.n) || id); };
    const btn = (lab, attr, on) => '<button type="button" ' + attr + (on ? ' class="on"' : '') + '>' + lab + '</button>';
    const pair = (act, what) => '<div class="bst-2">' + btn('Privé', 'data-' + act + '="0"') + btn('Public, dés à l\'écran', 'data-' + act + '="1"') + '</div>';

    function draw() {
      const d = api.tok(srcId), left = usesLeft(d || {}, a);
      el.style.pointerEvents = st.tg.length ? '' : 'none';
      let h = '<div class="bst-l bst-h"><b>' + esc(c.nom) + ' : ' + esc(a.nom) + '</b><br>' + (a.genre === 'attaque' ? 'Attaque +' + a.bonus + ', ' + esc(a.portee) : 'Sauvegarde ' + esc(a.carac) + ' DD ' + a.dd) + (left != null ? ' · ' + left + '/' + a.max : '') + (a.note ? '<br>' + esc(a.note) : '') + '</div>';
      if (st.wait) { h += '<div class="bst-l">Dés en cours…</div>'; el.innerHTML = h; return; }
      if (!st.tg.length) h += '<div class="bst-l">Clique sur un token pour choisir ' + ((a.cibles || 1) > 1 ? 'les cibles (' + a.cibles + ' max)' : 'la cible') + '.</div>';
      else h += '<div class="bst-l">Cible' + (st.tg.length > 1 ? 's' : '') + ' : <b>' + st.tg.map(t => nm(t.id)).join(', ') + '</b></div>';
      if (st.tg.length) {
        if (a.genre === 'attaque') {
          if (!st.atk) h += '<div class="bst-l">Jet d\'attaque</div>' + pair('a');
          else {
            const r = st.atk, hit = r.ovr != null ? r.ovr : r.hit;
            h += '<div class="bst-l">d20 <b>' + r.d + '</b> + ' + a.bonus + ' = <b>' + r.tot + '</b> contre CA ' + (r.ac == null ? '<input type="number" data-ac placeholder="?" style="width:52px">' : '<b>' + r.ac + '</b>') + (r.crit ? ' · critique' : '') + '</div>';
            h += '<div class="bst-2">' + btn('Touché', 'data-h', hit === true) + btn('Raté', 'data-m', hit === false) + '</div>';
            if (hit && !st.dmg) h += '<div class="bst-l">Dégâts</div>' + pair('d');
            if (hit && a.statut && a.note) h += '<div class="bst-l">Rappel : ' + esc(a.note) + '</div>';
          }
        } else if (!st.dmg) h += '<div class="bst-l">Dégâts</div>' + pair('d');
        if (st.dmg) h += '<div class="bst-l">' + st.dmg.map(x => esc(x.txt) + ' ' + esc(x.type) + ' = <b>' + x.v + '</b>').join('<br>') + '<br>Total : <b>' + st.dmg.reduce((s, x) => s + x.v, 0) + '</b>' + (a.genre === 'sauvegarde' ? ' à subir sur jet raté' : '') + '</div>';
      }
      if (st.atk || st.dmg) h += '<button type="button" data-re>Relancer</button>';
      h += '<button type="button" data-x>Fermer</button>';
      el.innerHTML = h;
      el.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => rollAtk(b.dataset.a === '1'); });
      el.querySelectorAll('[data-d]').forEach(b => { b.onclick = () => rollDmg(b.dataset.d === '1'); });
      const X = el.querySelector('[data-x]'); if (X) X.onclick = close;
      const re = el.querySelector('[data-re]'); if (re) re.onclick = () => { st.atk = null; st.dmg = null; draw(); };
      const H = el.querySelector('[data-h]'); if (H) H.onclick = () => { st.atk.ovr = true; draw(); };
      const M = el.querySelector('[data-m]'); if (M) M.onclick = () => { st.atk.ovr = false; draw(); };
      const ac = el.querySelector('[data-ac]'); if (ac) ac.onchange = () => { const r = st.atk; r.ac = +ac.value || null; if (r.ac != null && r.d !== 1 && r.d !== 20) r.hit = r.tot >= r.ac; draw(); };
    }
    draw();
  }
})();
