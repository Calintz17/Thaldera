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

  let MODE = '0'; /* dernier choix prive (0) / public (1), garde d'une attaque a l'autre */

  function close() {
    if (P) { clearTimeout(P.tm); if (P.hi) api.hi(P.hi, false); document.removeEventListener('keydown', P.key); if (P.off) P.off(); if (P.el.matches && P.el.matches(':popover-open')) P.el.hidePopover(); P.el.remove(); P = null; }
  }

  /* une seule fenetre, posee a cote du token attaquant et qui ne bouge plus :
     1) mode prive / public + choix de la cible dans la liste des tokens de la carte, 2) Lancer, 3) resultat, PV retires automatiquement (annulables) */
  function open(srcId, c, a) {
    close();
    const el = document.createElement('div'); el.className = 'vtt-menu bst-menu'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', c.nom + ' : ' + a.nom);
    api.root.appendChild(el);
    if (el.showPopover) { el.popover = 'manual'; el.showPopover(); }
    const place = () => {
      const r = api.tokRect(srcId), w = el.offsetWidth || 320, h = el.offsetHeight || 300, vw = window.innerWidth, vh = window.innerHeight;
      let l = r ? r.right + 14 : 120; if (r && l + w > vw - 8) l = r.left - w - 14;
      el.style.left = Math.max(8, Math.min(vw - w - 8, l)) + 'px';
      el.style.top = Math.max(8, Math.min(vh - Math.min(h, vh - 16) - 8, r ? r.top - 20 : 120)) + 'px';
    };
    let drag = null;
    el.addEventListener('pointerdown', ev => { const h = ev.target.closest('.bst-h'); if (!h || ev.target.closest('button')) return; drag = { x: ev.clientX, y: ev.clientY, l: el.offsetLeft, t: el.offsetTop }; ev.preventDefault(); });
    const dmove = ev => { if (!drag) return; el.style.left = (drag.l + ev.clientX - drag.x) + 'px'; el.style.top = (drag.t + ev.clientY - drag.y) + 'px'; };
    const dup = () => { drag = null; };
    document.addEventListener('pointermove', dmove); document.addEventListener('pointerup', dup);
    P = { el, key: ev => { if (ev.key === 'Escape') close(); }, tm: 0, hi: null, off: () => { document.removeEventListener('pointermove', dmove); document.removeEventListener('pointerup', dup); } };
    document.addEventListener('keydown', P.key);
    el.addEventListener('pointerdown', ev => ev.stopPropagation());
    el.addEventListener('contextmenu', ev => { ev.stopPropagation(); ev.preventDefault(); });

    const multi = (a.cibles || 1) > 1, att = a.genre === 'attaque';
    const st = { tg: [], phase: 'pick', atk: null, dmg: null, wait: false, used: false, applied: new Map(), errs: [], half: {} };

    /* tokens de la carte, les plus proches de l'attaquant en premier */
    const list = () => {
      const s0 = api.tok(srcId) || {}, dist = d => Math.hypot((d.x || 0) - (s0.x || 0), (d.y || 0) - (s0.y || 0));
      return api.all().filter(t => t.id !== srcId).map(t => ({ id: t.id, d: t.d, hp: t.hp, n: label(t.d) })).sort((x, y) => (y.d.pj ? 1 : 0) - (x.d.pj ? 1 : 0) || dist(x.d) - dist(y.d));
    };
    const label = d => { if (d.n) return d.n; const cr = B.of(d); if (cr) return cr.nom; const n = norm(d.src); return n ? n.replace(/\b\w/, m => m.toUpperCase()) : 'Token'; };
    const nm = id => { const x = api.tok(id); return esc(x ? label(x) : id); };
    const hpTxt = hp => hp && !hp.unset ? hp.cur + '/' + hp.max : '';

    const consume = () => {
      if (!a.max || st.used) return true;
      const d = api.tok(srcId); if (!d || usesLeft(d, a) <= 0) { api.toast('Plus d\'utilisation pour ' + a.nom); return false; }
      api.patch(srcId, x => { x.cu = Object.assign({}, x.cu); x.cu[a.id] = (x.cu[a.id] || 0) + 1; }); st.used = true; return true;
    };
    const later = fn => { st.wait = true; draw(); P.tm = setTimeout(() => { st.wait = false; fn(); draw(); }, REVEAL); };
    const total = () => (st.dmg || []).reduce((s, x) => s + x.v, 0);

    /* PV : retire, note, annulable */
    const hurt = (id, amt) => {
      if (st.applied.has(id)) return;
      const r = api.damage(id, amt, att && st.atk && st.atk.crit, c.nom + ' : ' + a.nom);
      if (r.err) st.errs.push(r.err); else st.applied.set(id, r);
    };
    const revert = () => { st.applied.forEach(r => { if (!r.undo()) api.toast('Les PV de ' + r.name + ' ont changé depuis : corrige à la main'); }); st.applied.clear(); st.errs = []; };

    const rollDamage = (done) => {
      const pub = MODE === '1', r = dmgParts(a, att && st.atk && st.atk.crit, pub);
      const apply = () => { st.dmg = r.parts; done && done(); };
      r.shown ? later(apply) : apply();
    };
    const run = async () => {
      if (!st.tg.length) return;
      if (st.tg.some(id => (api.tok(id) || {}).pj)) await needLP();
      if (!consume()) return;
      st.phase = 'res'; st.errs = [];
      if (att) {
        const id = st.tg[0], ac = acOfTarget(id), r = rollRows([{ f: 20, q: 1, m: a.bonus }], MODE === '1'), d = r.out[0].ds[0];
        const res = { id, ac, d, tot: d + a.bonus, crit: d === 20, ovr: null, hit: d === 20 ? true : d === 1 ? false : (ac == null ? null : d + a.bonus >= ac) };
        const after = () => { st.atk = res; if (verdict() === true) rollDamage(() => hurt(id, total())); draw(); };
        r.shown ? later(() => { st.atk = res; if (verdict() === true) rollDamage(() => hurt(id, total())); }) : after();
      } else rollDamage(() => { draw(); });
    };
    const verdict = () => st.atk ? (st.atk.ovr != null ? st.atk.ovr : st.atk.hit) : null;
    const setHit = v => {
      st.atk.ovr = v;
      if (!v) { revert(); st.dmg = null; draw(); return; }
      if (!st.dmg) rollDamage(() => hurt(st.atk.id, total())); else { hurt(st.atk.id, total()); draw(); }
      draw();
    };
    const again = () => { revert(); st.atk = null; st.dmg = null; st.phase = 'pick'; draw(); };

    const seg = (on, act, a1, a2) => '<div class="sg bst-sg"><button type="button" ' + act + '="0"' + (on === '0' ? ' class="on"' : '') + '>' + a1 + '</button><button type="button" ' + act + '="1"' + (on === '1' ? ' class="on"' : '') + '>' + a2 + '</button></div>';
    const head = () => '<div class="bst-hd bst-h"><div><b>' + esc(a.nom) + '</b><span>' + esc(c.nom) + ' · ' + (att ? 'Attaque +' + a.bonus + (a.portee ? ', ' + esc(a.portee) : '') : 'DD ' + a.dd + ' ' + esc(a.carac)) + (usesLeft(api.tok(srcId) || {}, a) != null ? ' · ' + usesLeft(api.tok(srcId) || {}, a) + '/' + a.max : '') + '</span></div><button type="button" class="lp-px bst-x" data-x aria-label="Fermer">&times;</button></div>';

    function draw() {
      let h = head();
      if (st.wait) h += '<div class="bst-body"><p class="bst-note">Dés en cours…</p></div>';
      else if (st.phase === 'pick') {
        h += '<div class="bst-body"><div class="ms"><b>Jet</b>' + seg(MODE, 'data-m', 'Privé', 'Public, dés à l\'écran') + '</div>';
        h += '<div class="ms"><b>' + (multi ? 'Cibles (' + a.cibles + ' max)' : 'Cible') + '</b><div class="bst-tl">' + (list().map(t => '<button type="button" class="bst-t' + (st.tg.includes(t.id) ? ' on' : '') + '" data-t="' + esc(t.id) + '"><span>' + esc(t.n) + '</span><small>' + (t.d.pj ? 'PJ' : '') + ' ' + esc(hpTxt(t.hp)) + '</small></button>').join('') || '<p class="bst-note">Aucun autre token sur la carte.</p>') + '</div></div>';
        h += '<button type="button" class="bst-go" data-go' + (st.tg.length ? '' : ' disabled') + '>' + (st.tg.length ? 'Lancer' : 'Choisis une cible') + '</button></div>';
      } else {
        h += '<div class="bst-body">';
        if (att && st.atk) {
          const r = st.atk, v = verdict();
          h += '<div class="bst-big ' + (v === true ? 'hit' : v === false ? 'miss' : '') + '">' + (v === true ? (r.crit ? 'Critique' : 'Touché') : v === false ? 'Raté' : 'À toi de trancher') + '</div>';
          h += '<p class="bst-sub">' + nm(r.id) + ' · d20 <b>' + r.d + '</b> + ' + a.bonus + ' = <b>' + r.tot + '</b> contre CA ' + (r.ac == null ? '<input type="number" data-ac placeholder="?">' : '<b>' + r.ac + '</b>') + '</p>';
          h += '<div class="sg bst-sg"><button type="button" data-h="1"' + (v === true ? ' class="on"' : '') + '>Touché</button><button type="button" data-h="0"' + (v === false ? ' class="on"' : '') + '>Raté</button></div>';
        }
        if (st.dmg) {
          h += '<div class="bst-dm">' + st.dmg.map(x => '<div><span>' + esc(x.txt) + '</span><b>' + x.v + ' ' + esc(x.type) + '</b></div>').join('') + '<div class="bst-tot"><span>Total</span><b>' + total() + '</b></div></div>';
          if (att) st.applied.forEach(r => { h += '<p class="bst-pv"><b>' + esc(r.name) + '</b> PV ' + r.before + ' → <b>' + r.after + '</b> / ' + r.max + (r.note ? ' (' + esc(r.note) + ')' : '') + '</p>'; });
          if (!att) h += st.tg.map(id => {
            const ap = st.applied.get(id), n0 = nm(id);
            return '<div class="bst-sv"><span>' + n0 + (ap ? ' <em>PV ' + ap.before + ' → ' + ap.after + '</em>' : '') + '</span><div class="sg bst-sg"><button type="button" data-s="' + esc(id) + '"' + (ap ? ' class="on"' : '') + '>Raté</button><button type="button" data-r="' + esc(id) + '"' + (!ap ? ' class="on"' : '') + '>Réussi</button></div></div>';
          }).join('');
          if (a.note && (att ? verdict() : true)) h += '<p class="bst-rap">' + esc(a.note) + '</p>';
        }
        st.errs.forEach(e => { h += '<p class="bst-err">' + esc(e) + ' : à retirer à la main.</p>'; });
        h += '<button type="button" class="bst-go alt" data-re>Annuler et relancer</button></div>';
      }
      el.innerHTML = h;
      if (!el.dataset.placed) { el.dataset.placed = '1'; place(); }
      bind();
    }
    function bind() {
      const q = (s, f) => el.querySelectorAll(s).forEach(f);
      q('[data-x]', b => { b.onclick = close; });
      q('[data-m]', b => { b.onclick = () => { MODE = b.dataset.m; draw(); }; });
      q('[data-t]', b => {
        b.onclick = () => { const id = b.dataset.t, i = st.tg.indexOf(id); if (i >= 0) st.tg.splice(i, 1); else { if (st.tg.length >= (a.cibles || 1)) st.tg.shift(); st.tg.push(id); if ((api.tok(id) || {}).pj) needLP(); } draw(); };
        b.onmouseenter = () => { if (P.hi) api.hi(P.hi, false); P.hi = b.dataset.t; api.hi(P.hi, true); };
        b.onmouseleave = () => { api.hi(b.dataset.t, false); P.hi = null; };
      });
      q('[data-go]', b => { b.onclick = run; });
      q('[data-re]', b => { b.onclick = again; });
      q('[data-h]', b => { b.onclick = () => { const v = b.dataset.h === '1'; if (verdict() !== v) setHit(v); }; });
      q('[data-s]', b => { b.onclick = () => { if (!st.applied.has(b.dataset.s)) { hurt(b.dataset.s, total()); draw(); } }; });
      q('[data-r]', b => { b.onclick = () => { const r = st.applied.get(b.dataset.r); if (r) { if (!r.undo()) api.toast('Les PV ont changé depuis : corrige à la main'); st.applied.delete(b.dataset.r); draw(); } }; });
      q('[data-ac]', i => { i.onchange = () => { const r = st.atk; r.ac = +i.value || null; if (r.ac != null && r.d !== 1 && r.d !== 20) { r.hit = r.tot >= r.ac; r.ovr = null; const v = verdict(); if (v && !st.dmg) rollDamage(() => hurt(r.id, total())); else if (!v) { revert(); st.dmg = null; } } draw(); }; });
    }
    draw();
  }
})();
