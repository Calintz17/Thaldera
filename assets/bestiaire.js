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

  /* entree du menu contextuel : ouvre la fenetre Attaques et sorts, deployee sur ce token */
  B.menu = (d, id) => {
    const c = B.of(d); if (!c || !c.menu) return [];
    return [['Attaques et sorts', () => dock(id)]];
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
  /* ---------- fenetre Attaques et sorts : tous les tokens ennemis de la carte, detail a droite ----------
     Aide-memoire seulement : aucun jet, aucun PV retire. Les des restent ceux de la table. */
  const RU = () => window.__bstRules || null;
  const lab = d => { if (d.n) return d.n; const cr = B.of(d); if (cr) return cr.nom; const n = norm(d.src); return n ? n.replace(/\b\w/, m => m.toUpperCase()) : 'Token'; };
  const pluralDes = des => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(String(des).replace(/\s/g, '')); return m ? (m[1] * 2) + 'd' + m[2] + (m[3] || '') : des; };
  const speedTxt = (c, sp) => {
    if (!c.vit) return '';
    const m = /^(\d+(?:[.,]\d+)?)\s*(m|pi|ft)/i.exec(String(c.vit)); const base = 'Vitesse ' + esc(c.vit);
    if (!sp) return base;
    if (!m || !sp.mult) return base + ' : <b>' + (sp.mult ? '' : '0') + '</b>';
    const v = Math.round(parseFloat(m[1].replace(',', '.')) * sp.mult * 10) / 10;
    return base + ' : <b>' + String(v).replace('.', ',') + ' ' + m[2] + '</b>';
  };
  let D = null;

  function roster() {
    const out = api.all().filter(t => !t.d.pj).map(t => ({ id: t.id, d: t.d, hp: t.hp, c: B.of(t.d) })).filter(o => o.c && o.c.menu && o.c.menu.length);
    const cnt = {}, idx = {}; out.forEach(o => { o.n = lab(o.d); cnt[o.n] = (cnt[o.n] || 0) + 1; });
    out.forEach(o => { if (cnt[o.n] > 1) o.n += ' ' + (idx[o.n] = (idx[o.n] || 0) + 1); });
    return out;
  }

  /* lignes de rappel selon les etats des tokens de la carte : avantage, desavantage, des, echec automatique */
  function modLines(o, a) {
    const R = RU(), lines = []; if (!R) return lines;
    const att = api.states(o.id), strip = x => x.replace(/ \((cible|attaquant)\)$/, '');
    const others = api.all().filter(t => t.id !== o.id).sort((x, y) => (y.d.pj ? 1 : 0) - (x.d.pj ? 1 : 0));
    if (a.genre === 'attaque') {
      const own = R.attack(att, [], null);
      if (own.dis.length) lines.push(['dis', 'Désavantage pour ' + esc(o.n) + ' : ' + esc(own.dis.map(strip).join(', '))]);
      if (own.adv.length) lines.push(['adv', 'Avantage pour ' + esc(o.n) + ' : ' + esc(own.adv.map(strip).join(', '))]);
      if (own.dice.length) lines.push(['dice', esc(o.n) + ' : ' + esc(own.dice.join(', '))]);
      others.forEach(t => {
        const tg = api.states(t.id), near = api.near(o.id, t.id);
        if (!(R.attack([], tg, near).adv.length + R.attack([], tg, near).dis.length + R.attack([], tg, near).crit.length)) return;
        const r = R.attack(att, tg, near), nm = esc(lab(t.d)), why = (r.net === 'norm' ? r.adv.concat(r.dis) : r.net === 'adv' ? r.adv : r.net === 'dis' ? r.dis : r.adv.concat(r.dis)).map(r.net === 'norm' ? x => x : strip).join(', ');
        const head = r.net === 'adv' ? ['adv', 'Avantage sur ' + nm] : r.net === 'dis' ? ['dis', 'Désavantage sur ' + nm] : r.net === 'norm' ? ['norm', 'Jet normal sur ' + nm + ' (avantage et désavantage se compensent)'] : ['norm', nm];
        lines.push([head[0], head[1] + ' : ' + esc(why) + (r.crit.length ? '. ' + esc(r.crit.join(', ')) : '')]);
      });
    } else {
      others.forEach(t => {
        const r = R.save(api.states(t.id), a.carac), bits = [];
        if (r.auto.length) bits.push(r.auto.join(', '));
        if (r.dis.length) bits.push('désavantage : ' + r.dis.join(', '));
        if (r.dice.length) bits.push(r.dice.join(', '));
        if (bits.length) lines.push([r.auto.length ? 'auto' : r.dis.length ? 'dis' : 'dice', esc(lab(t.d)) + ' : ' + esc(bits.join(' · '))]);
      });
    }
    return lines;
  }

  function dock(srcId) {
    close();
    const el = document.createElement('div'); el.className = 'vtt-menu bst-menu bst-dock'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Attaques et sorts');
    api.root.appendChild(el);
    if (el.showPopover) { el.popover = 'manual'; el.showPopover(); }
    let drag = null;
    el.addEventListener('pointerdown', ev => { const h = ev.target.closest('.bst-h'); if (!h || ev.target.closest('button')) return; drag = { x: ev.clientX, y: ev.clientY, l: el.offsetLeft, t: el.offsetTop }; ev.preventDefault(); });
    const dmove = ev => { if (!drag) return; el.style.left = (drag.l + ev.clientX - drag.x) + 'px'; el.style.top = (drag.t + ev.clientY - drag.y) + 'px'; };
    const dup = () => { drag = null; };
    document.addEventListener('pointermove', dmove); document.addEventListener('pointerup', dup);
    P = { el, key: ev => { if (ev.key === 'Escape') close(); }, tm: 0, hi: null, off: () => { document.removeEventListener('pointermove', dmove); document.removeEventListener('pointerup', dup); clearInterval(D && D.iv); D = null; } };
    document.addEventListener('keydown', P.key);
    el.addEventListener('pointerdown', ev => ev.stopPropagation());
    el.addEventListener('contextmenu', ev => { ev.stopPropagation(); ev.preventDefault(); });
    D = { open: new Set([srcId]), sel: null, key: '', iv: 0 };

    const place = () => {
      const r = api.tokRect(srcId), w = el.offsetWidth || 300, h = el.offsetHeight || 300, vw = window.innerWidth, vh = window.innerHeight;
      let l = r ? r.right + 14 : 120; if (r && l + w > vw - 8) l = r.left - w - 14;
      el.style.left = Math.max(8, Math.min(vw - w - 8, l)) + 'px';
      el.style.top = Math.max(8, Math.min(vh - Math.min(h, vh - 16) - 8, r ? r.top - 20 : 120)) + 'px';
    };
    const fit = () => { const vw = window.innerWidth, w = el.offsetWidth; if (el.offsetLeft + w > vw - 8) el.style.left = Math.max(8, vw - w - 8) + 'px'; };

    const stamp = () => { const R = roster(); return JSON.stringify([R.map(o => [o.id, api.states(o.id), o.hp && o.hp.cur, o.d.cu]), api.all().map(t => [t.id, api.states(t.id)])]); };
    const find = () => { if (!D.sel) return null; const o = roster().find(x => x.id === D.sel.tid); const a = o && o.c.menu.find(x => x.id === D.sel.aid); return a ? { o, a } : null; };

    function draw() {
      const R = RU(), rs = roster(); let h = '<div class="bst-hd bst-h"><div><b>Attaques et sorts</b><span>' + rs.length + ' créature' + (rs.length > 1 ? 's' : '') + ' sur la carte</span></div><button type="button" class="lp-px bst-x" data-x aria-label="Fermer">&times;</button></div>';
      const f = find(); if (!f) D.sel = null;
      h += '<div class="bst-dk' + (f ? ' two' : '') + '"><div class="bst-cl">';
      if (!rs.length) h += '<p class="bst-note">Aucune créature avec fiche sur la carte.</p>';
      rs.forEach(o => {
        const op = D.open.has(o.id), sts = api.states(o.id), sp = R && R.speed(sts), usedAny = o.c.menu.some(a => a.max && usesLeft(o.d, a) < a.max);
        h += '<div class="bst-cr' + (op ? ' open' : '') + '"><button type="button" class="bst-ch" data-c="' + esc(o.id) + '" aria-expanded="' + op + '"><span>' + esc(o.n) + '</span><small>' + (o.hp && !o.hp.unset ? o.hp.cur + '/' + o.hp.max : '') + '</small></button>';
        if (op) {
          if (sts.length || sp) h += '<p class="bst-stl">' + (sts.length ? sts.map(k => esc(R ? R.name(k) : k)).join(', ') : '') + (sp ? (sts.length ? ' · ' : '') + esc(sp.short) : '') + '</p>';
          o.c.menu.forEach(a => {
            const left = usesLeft(o.d, a), on = D.sel && D.sel.tid === o.id && D.sel.aid === a.id;
            h += '<button type="button" class="bst-ar' + (on ? ' on' : '') + (left === 0 ? ' out' : '') + '" data-a="' + esc(o.id) + '|' + esc(a.id) + '"><span>' + esc(a.nom) + '</span><small>' + (a.genre === 'attaque' ? '+' + a.bonus : 'DD ' + a.dd + ' ' + esc(a.carac)) + (left != null ? ' · ' + left + '/' + a.max : '') + '</small></button>';
          });
          if (usedAny) h += '<button type="button" class="bst-ru" data-ru="' + esc(o.id) + '">Réinitialiser les usages</button>';
        }
        h += '</div>';
      });
      h += '</div>';
      if (f) {
        const { o, a } = f, att = a.genre === 'attaque', sts = api.states(o.id), sp = R && R.speed(sts), left = usesLeft(o.d, a), lines = modLines(o, a);
        h += '<div class="bst-dt"><h4>' + esc(a.nom) + '</h4><p class="bst-sb">' + esc(o.n) + (a.usage ? ' · ' + esc(a.usage) : '') + '</p>';
        h += '<div class="bst-fig">' + (att ? '<b>+' + a.bonus + '</b><span>pour toucher' + (a.portee ? ', ' + esc(a.portee) : '') + '</span>' : '<b>DD ' + a.dd + '</b><span>jet de ' + esc(a.carac) + (a.cibles > 1 ? ', ' + a.cibles + ' cibles' : '') + '</span>') + '</div>';
        if (a.degats && a.degats.length) {
          h += '<div class="bst-dd"><div class="bst-dl"><span>Dégâts</span>' + a.degats.map(x => '<b>' + esc(x.des) + ' <i>' + esc(x.type) + '</i></b>').join('') + '</div>';
          if (att) h += '<div class="bst-dl crit"><span>Critique (dés doublés)</span>' + a.degats.map(x => '<b>' + esc(pluralDes(x.des)) + ' <i>' + esc(x.type) + '</i></b>').join('') + '</div>';
          h += '</div>';
        }
        if (a.note) h += '<p class="bst-rap">' + esc(a.note) + '</p>';
        if (sts.length) h += '<p class="bst-rap">États de ' + esc(o.n) + ' : ' + sts.map(k => esc(R ? R.name(k) : k)).join(', ') + (speedTxt(o.c, sp) ? ' · ' + speedTxt(o.c, sp) : (sp ? ' · ' + esc(sp.why) : '')) + '</p>';
        else if (speedTxt(o.c, null)) h += '<p class="bst-rap">' + speedTxt(o.c, null) + '</p>';
        if (lines.length) h += '<div class="bst-md"><span>Sur la carte</span>' + lines.map(l => '<p class="' + l[0] + '">' + l[1] + '</p>').join('') + '</div>';
        if (left != null) h += '<div class="bst-us"><span>Usages : ' + left + '/' + a.max + '</span><button type="button" data-u="1"' + (left <= 0 ? ' disabled' : '') + '>Utilisé</button></div>';
        h += '<button type="button" class="bst-go alt" data-roll>Lancer les dés ici</button></div>';
      }
      h += '</div>';
      const keep = [...el.querySelectorAll('.bst-cl,.bst-dt')].map(x => x.scrollTop);
      el.innerHTML = h;
      [...el.querySelectorAll('.bst-cl,.bst-dt')].forEach((x, i) => { if (keep[i]) x.scrollTop = keep[i]; });
      if (!el.dataset.placed) { el.dataset.placed = '1'; place(); } else fit();
      bind();
    }
    function bind() {
      const q = (s, fn) => el.querySelectorAll(s).forEach(fn);
      q('[data-x]', b => { b.onclick = close; });
      q('[data-c]', b => {
        b.onclick = () => { const id = b.dataset.c; if (D.open.has(id)) D.open.delete(id); else D.open.add(id); D.key = ''; draw(); };
        b.onmouseenter = () => { if (P.hi) api.hi(P.hi, false); P.hi = b.dataset.c; api.hi(P.hi, true); };
        b.onmouseleave = () => { api.hi(b.dataset.c, false); P.hi = null; };
      });
      q('[data-a]', b => { b.onclick = () => { const [t, a] = b.dataset.a.split('|'); D.sel = D.sel && D.sel.tid === t && D.sel.aid === a ? null : { tid: t, aid: a }; draw(); }; });
      q('[data-ru]', b => { b.onclick = () => { api.patch(b.dataset.ru, x => { x.cu = {}; }); draw(); }; });
      q('[data-u]', b => { b.onclick = () => { const f = find(); if (!f || usesLeft(f.o.d, f.a) <= 0) return; api.patch(f.o.id, x => { x.cu = Object.assign({}, x.cu); x.cu[f.a.id] = (x.cu[f.a.id] || 0) + 1; }); draw(); }; });
      q('[data-roll]', b => { b.onclick = () => { const f = find(); if (f) { const id = f.o.id, c = f.o.c, a = f.a; close(); open(id, c, a); } }; });
    }
    draw();
    D.key = stamp();
    D.iv = setInterval(() => { if (!P || P.el !== el) return; const k = stamp(); if (k !== D.key) { D.key = k; draw(); } }, 1000);
  }
})();
