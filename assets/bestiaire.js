/* Bestiaire du MJ (version light) : fiches de creatures en base (table creatures), liaison token -> fiche,
   sous-menu Attaques et sorts sur un token ennemi. Aide-memoire : rien n'est lance, rien n'est visible des joueurs. */
(function () {
  'use strict';
  const B = window.__bst = {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let api = null, CR = new Map(), loading = false;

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

  /* ---------- sous-menu Attaques et sorts ---------- */
  const RU = () => window.__bstRules || null;
  const lab = d => { if (d.n) return d.n; const cr = B.of(d); if (cr) return cr.nom; const n = norm(d.src); return n ? n.replace(/\b\w/, m => m.toUpperCase()) : 'Token'; };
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

  /* sous-menu "Attaques et sorts" du menu contextuel : liste des actions de la creature, chacune se deplie
     a droite au survol avec le texte du stat block. Aide-memoire seulement : aucun jet, aucun PV retire. */
  const usageTxt = a => a.usage ? String(a.usage) : '';
  const dmgTxt = a => (a.degats || []).map(x => esc(x.des) + ' ' + esc(x.type)).join(' + ');
  B.flyout = id => {
    const t = api.all().find(x => x.id === id); if (!t) return '';
    const c = B.of(t.d); if (!c || !c.menu || !c.menu.length) return '';
    const o = { id, d: t.d, n: lab(t.d) };
    return c.menu.map(a => {
      const top = a.genre === 'attaque' ? (a.bonus >= 0 ? '+' : '') + a.bonus + ' pour toucher' + (a.portee && a.portee !== 'sort' ? ', ' + esc(a.portee) : '') : '';
      const mods = modLines(o, a).map(l => '<p class="' + l[0] + '">' + l[1] + '</p>').join('');
      const txt = a.texte ? '<p class="tx">' + esc(a.texte) + '</p>' : (a.degats && a.degats.length ? '<p class="tx">' + (a.genre === 'sauvegarde' ? 'DD ' + a.dd + ' ' + esc(a.carac || '') + '. ' : '') + dmgTxt(a) + (a.note ? '. ' + esc(a.note) : '') + '</p>' : '');
      const det = '<div class="bst-fd"><b>' + esc(a.nom) + '</b>' + (usageTxt(a) ? '<em>' + esc(usageTxt(a)) + '</em>' : '') + (top ? '<p class="bst-tp">' + top + '</p>' : '') + txt + (mods ? '<div class="bst-md">' + mods + '</div>' : '') + '</div>';
      return '<div class="mg"><button type="button" class="mgh"><span>' + esc(a.nom) + '</span><small>' + (a.genre === 'attaque' ? (a.bonus >= 0 ? '+' : '') + a.bonus : 'DD ' + a.dd) + '</small></button><div class="mgs wide bst-fs">' + det + '</div></div>';
    }).join('');
  };

})();
