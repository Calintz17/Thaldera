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

  const roll = (expr, crit) => {
    const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(String(expr).replace(/\s/g, '')); if (!m) return { v: 0, txt: expr };
    const n = (+m[1]) * (crit ? 2 : 1), f = +m[2], k = +(m[3] || 0), ds = [];
    for (let i = 0; i < n; i++) ds.push(1 + Math.floor(Math.random() * f));
    return { v: ds.reduce((a, b) => a + b, 0) + k, txt: n + 'd' + f + (k ? (k > 0 ? '+' : '') + k : '') + ' [' + ds.join(', ') + ']' + (k ? (k > 0 ? ' +' : ' ') + k : '') };
  };
  const d20 = () => 1 + Math.floor(Math.random() * 20);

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

  function close() {
    if (P) { P.root.removeEventListener('pointerdown', P.pick, true); document.removeEventListener('keydown', P.key); P.el.remove(); P = null; }
  }

  function open(srcId, c, a) {
    close();
    const el = document.createElement('div'); el.className = 'bst-panel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', c.nom + ' : ' + a.nom);
    api.root.appendChild(el);
    const st = { src: srcId, c, a, tg: [], res: null };
    const pick = ev => {
      const t = api.tokAt(ev.target); if (!t) return; ev.preventDefault(); ev.stopPropagation();
      if (t === srcId) return;
      const i = st.tg.findIndex(x => x.id === t);
      if (i >= 0) st.tg.splice(i, 1); else { if (st.tg.length >= (a.cibles || 1)) st.tg.shift(); st.tg.push({ id: t }); }
      st.res = null; draw();
    };
    const key = ev => { if (ev.key === 'Escape') close(); };
    P = { el, root: api.root, pick, key, st };
    api.root.addEventListener('pointerdown', pick, true); document.addEventListener('keydown', key);
    el.addEventListener('pointerdown', ev => ev.stopPropagation());
    el.addEventListener('contextmenu', ev => ev.stopPropagation());
    const dmgOf = crit => a.degats.map(x => { const r = roll(x.des, crit); return { v: r.v, txt: r.txt + ' ' + x.type, type: x.type }; });
    async function go() {
      const d = api.tok(srcId); if (!d || !st.tg.length) return;
      if (a.genre === 'attaque' && st.tg.some(t => (api.tok(t.id) || {}).pj)) await needLP();
      if (a.max) { if (usesLeft(d, a) <= 0) { api.toast('Plus d\'utilisation pour ' + a.nom); return; } api.patch(srcId, x => { x.cu = Object.assign({}, x.cu); x.cu[a.id] = (x.cu[a.id] || 0) + 1; }); }
      st.res = st.tg.map(t => {
        const ac = acOfTarget(t.id), r = { id: t.id, ac: ac, ovr: null };
        if (a.genre === 'attaque') { r.d = d20(); r.tot = r.d + a.bonus; r.hit = r.d === 20 ? true : r.d === 1 ? false : (ac == null ? null : r.tot >= ac); r.crit = r.d === 20; }
        else r.hit = null;
        r.dm = a.genre === 'attaque' ? dmgOf(r.crit) : null;
        return r;
      });
      if (a.genre === 'sauvegarde') st.sv = dmgOf(false);
      draw();
    }
    function draw() {
      const d = api.tok(srcId), left = usesLeft(d || {}, a);
      const name = id => { const x = api.tok(id); return esc((x && x.n) || id); };
      let h = '<div class="bst-h"><b>' + esc(c.nom) + ' : ' + esc(a.nom) + '</b><button type="button" data-x aria-label="Fermer">×</button></div>';
      h += '<p class="bst-s">' + (a.genre === 'attaque' ? 'Attaque +' + a.bonus + ', ' + esc(a.portee) : 'Sauvegarde ' + esc(a.carac) + ' DD ' + a.dd) + (left != null ? ' · ' + left + '/' + a.max + ' restant' + (left > 1 ? 's' : '') : '') + ' · privé MJ</p>';
      if (a.note) h += '<p class="bst-s">' + esc(a.note) + '</p>';
      if (!st.res) {
        h += '<p class="bst-s">Clique sur un token pour choisir ' + ((a.cibles || 1) > 1 ? 'les cibles (' + a.cibles + ' max)' : 'la cible') + '.</p>';
        h += st.tg.map(t => '<div class="bst-r"><span>' + name(t.id) + '</span></div>').join('');
        h += '<button type="button" data-go' + (st.tg.length ? '' : ' disabled') + '>Lancer</button>';
      } else if (a.genre === 'attaque') {
        st.res.forEach((r, i) => {
          const hit = r.ovr != null ? r.ovr : r.hit;
          h += '<div class="bst-r"><div><b>' + name(r.id) + '</b> · d20 ' + r.d + ' + ' + a.bonus + ' = <b>' + r.tot + '</b> vs CA ' + (r.ac == null ? '<input type="number" data-ac="' + i + '" placeholder="?" style="width:52px">' : r.ac) + (r.crit ? ' · critique' : '') + '</div>' +
            '<div class="bst-b"><button type="button" data-h="' + i + '"' + (hit === true ? ' class="on"' : '') + '>Touché</button><button type="button" data-m="' + i + '"' + (hit === false ? ' class="on"' : '') + '>Raté</button></div>' +
            (hit ? '<div class="bst-d">' + r.dm.map(x => esc(x.txt)).join(' + ') + ' = <b>' + r.dm.reduce((s, x) => s + x.v, 0) + '</b></div>' + (a.statut ? '<div class="bst-n">Rappel : ' + esc(a.note) + '</div>' : '') : '') + '</div>';
        });
      } else {
        h += '<div class="bst-d">' + st.sv.map(x => esc(x.txt)).join(' + ') + ' = <b>' + st.sv.reduce((s, x) => s + x.v, 0) + '</b> (à subir sur jet raté)</div>';
        h += st.res.map(r => '<div class="bst-r"><span>' + name(r.id) + '</span></div>').join('');
      }
      if (st.res) h += '<button type="button" data-re>Relancer</button>';
      el.innerHTML = h;
      el.querySelector('[data-x]').onclick = close;
      const g = el.querySelector('[data-go]'); if (g) g.onclick = go;
      const re = el.querySelector('[data-re]'); if (re) re.onclick = () => { st.res = null; draw(); };
      el.querySelectorAll('[data-h]').forEach(b => { b.onclick = () => { st.res[+b.dataset.h].ovr = true; draw(); }; });
      el.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => { st.res[+b.dataset.m].ovr = false; draw(); }; });
      el.querySelectorAll('[data-ac]').forEach(b => { b.onchange = () => { const r = st.res[+b.dataset.ac]; r.ac = +b.value || null; if (r.ac != null && r.ovr == null && r.d !== 1 && r.d !== 20) r.hit = r.tot >= r.ac; draw(); }; });
    }
    draw();
  }
})();
