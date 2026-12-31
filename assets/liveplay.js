/* Liveplay : fiches de table en direct (PV, emplacements, ressources, sorts, armes) et tour de controle du MJ.
   Etat partage via Supabase, acces libre en lecture et en ecriture (table de 4). Repli local si hors ligne. */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* v158 : langage visuel HUD, indépendant des mécaniques. */
  const bg3 = k => `<span class="lp-bg3 i-${k}" aria-hidden="true"></span>`;
  const HUD = {
    fire:'<path d="M12 2c1 5-4 6-3 10 2-1 3-3 3-5 4 3 7 6 7 10a7 7 0 0 1-14 0c0-4 3-7 7-15Z"/><path d="M12 15c3 3 2 6 0 7-3-1-3-4 0-7Z"/>',
    cold:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4M20 14l-4 1 1 4M4 14l4 1-1 4M20 10l-4-1 1-4"/>',
    lightning:'<path d="m14 2-9 12h7l-2 8 9-12h-7z"/>',
    necrotic:'<path d="M5 10a7 7 0 1 1 14 0c0 4-2 5-4 6v4H9v-4c-2-1-4-2-4-6Z"/><circle cx="9" cy="10" r="1.6"/><circle cx="15" cy="10" r="1.6"/><path d="M12 14v1m-1 5v-3m2 3v-3"/>',
    poison:'<path d="M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Z"/><path d="m9 13 6 5m0-5-6 5"/>',
    radiant:'<circle cx="12" cy="12" r="4"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M19 5l-3 3m-8 8-3 3"/>',
    thunder:'<path d="M8 7a7 7 0 0 0 0 10m8-10a7 7 0 0 1 0 10M5 4a11 11 0 0 0 0 16M19 4a11 11 0 0 1 0 16"/><circle cx="12" cy="12" r="2"/>',
    acid:'<path d="M12 2c-3 6-7 10-7 14a7 7 0 0 0 14 0c0-4-4-8-7-14Z"/><path d="M8 17h3m2-4h2m-3 6h2"/>',
    force:'<path d="m12 2 2.7 7.3L22 12l-7.3 2.7L12 22l-2.7-7.3L2 12l7.3-2.7Z"/><circle cx="12" cy="12" r="2"/>',
    psychic:'<path d="M4 12a8 8 0 1 1 8 8v-5h4v-3h-4V8H9v4z"/><path d="M2 5l3 2m15-4-2 3m4 5-3 1"/>',
    slashing:'<path d="m5 19 3-7L20 3l-9 12-6 4Zm-2 2 5-5m-3-3 6 6"/>',
    piercing:'<path d="m12 2 4 8-4 4-4-4 4-8Zm0 12v8M8 18h8"/>',
    bludgeoning:'<path d="m4 5 5-3 5 5-3 5-5-1Zm7 7 9 8-2 2-9-9"/>',
    magic:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z"/><path d="M4 4v4m-2-2h4m12 12v4m-2-2h4"/>',
    heal:'<path d="M12 21 3 12C-1 7 6 2 12 8c6-6 13-1 9 4Z"/><path d="M12 10v7m-3-3.5h6"/>',
    shield:'<path d="m12 2 8 3v7c0 5-5 8-8 10-3-2-8-5-8-10V5z"/><path d="M12 6v12M7 11h10"/>',
    nature:'<path d="M4 20C4 5 15 3 21 3c0 8-4 15-12 14m-5 3L17 7"/>',
    move:'<path d="M3 7h13l-4-4m4 4-4 4M2 13h19l-4 4m4-4-4-4M4 19h8"/>',
    target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/>',
    die:'<path d="m12 2 9 6v9l-9 5-9-5V8zM12 2l-5 14h10L12 2ZM3 8l4 8 5 6 5-6 4-8M3 8h18"/>',
    use:'<path d="M8 13V5a2 2 0 0 1 4 0v5-2a2 2 0 0 1 4 0v3a2 2 0 0 1 4 0v5c0 4-3 6-7 6-3 0-5-2-7-5l-3-4c-1-2 1-4 3-2z"/>',
    book:'<path d="M3 4c4-1 7 0 9 3 2-3 5-4 9-3v15c-4-1-7 0-9 3-2-3-5-4-9-3zM12 7v15"/>',
    bag:'<path d="m8 7-2-5h12l-2 5c4 3 5 6 5 10 0 4-4 5-9 5s-9-1-9-5c0-4 1-7 5-10zM8 7h8"/>',
    person:'<circle cx="12" cy="6" r="4"/><path d="M3 22v-3a9 9 0 0 1 18 0v3z"/>',
    concentration:'<circle cx="12" cy="12" r="9"/><path d="M16 7a6 6 0 1 0 0 10"/>',
    ritual:'<circle cx="12" cy="12" r="9"/><path d="m12 5 6 11H6z"/>'
  };
  const hud = k => ['fire','cold','lightning','necrotic','poison','radiant','thunder','acid','force','psychic','slashing','piercing','bludgeoning','heal','move','target','concentration','ritual','bag'].includes(k) ? bg3(k) : k==='shield' ? bg3('save') : k==='book' ? bg3('spells') : k==='magic' ? bg3('spells') : '';
  const DMG = {feu:'fire',fire:'fire',froid:'cold',cold:'cold',foudre:'lightning',lightning:'lightning',necrotique:'necrotic',necrotic:'necrotic',poison:'poison',radiant:'radiant',radiants:'radiant',radiante:'radiant',radiantes:'radiant',tonnerre:'thunder',thunder:'thunder',acide:'acid',acid:'acid',force:'force',psychique:'psychic',psychic:'psychic',tranchant:'slashing',tranchants:'slashing',slashing:'slashing',percant:'piercing',percants:'piercing',perforant:'piercing',perforants:'piercing',piercing:'piercing',contondant:'bludgeoning',contondants:'bludgeoning',bludgeoning:'bludgeoning',arme:'slashing',weapon:'slashing'};
  const damageRx = () => /(\b\d+d\d+(?:\s*[+-]\s*\d+(?![\dd]))?|\b\d+)(\s+(?:(?:points?\s+de\s+)?dégâts?\s+(?:de\s+|d['’])?|damage\s+of\s+)?)(feu|fire|froid|cold|foudre|lightning|nécrotiques?|necrotic|poison|radiants?|radiantes?|tonnerre|thunder|acide|acid|force|psychiques?|psychic|tranchants?|slashing|perçants?|perforants?|piercing|contondants?|bludgeoning|arme|weapon)\b/giu;
  const damageKind = word => DMG[nrm0(word)] || DMG[nrm0(word).replace(/s$/, '')];
  function damageText(t) {
    const s = String(t == null ? '' : t); let h = '', p = 0;
    for (const m of s.matchAll(damageRx())) {
      const k = damageKind(m[3]); if (!k) continue;
      h += esc(s.slice(p,m.index)) + `<span class="lp-damage dmg-${k}">${esc(m[1]+m[2])}${hud(k)}${esc(m[3])}</span>`;
      p = m.index + m[0].length;
    }
    return h + esc(s.slice(p));
  }
  function damagePreview(t) {
    return [...String(t || '').matchAll(damageRx())].slice(0,2).map(m => damageText(m[0])).join(' <span class="lp-sep">/</span> ');
  }
  function iconCommand(html) {
    return String(html || '').replace(/<button\b([^>]*)>(Lancer|Utiliser|Jet|Toucher|Dégâts)<\/button>/g,(_,attrs,label)=>`<button${attrs.replace(/\s+title="[^"]*"/g,'')} title="${label}" aria-label="${label}">${esc(label)}</button>`);
  }
  const REST_LABEL = { court: 'repos court', long: 'repos long', aube: 'aube', ws: 'repos court (1), long (tout)' };
  const ACTS = ['Action', 'Action bonus', 'Réaction'];
  const displayAct=sp=>sp.t==='Hors combat'?'Action':sp.t;
  let CFG = null, root = null, sb = null, online = false, chan = null, tick = null;
  let ST = {}, EV = [];
  const view = { mode: 'pick', char: null, tab: null, q: '', act: 'all', gopen: null, open: null, cast: null, confirm: null, filterChar: 'all', fromDM: false, pool: {}, heal: null };

  let GL = null, GX = null;
  const nrm0 = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /* bibliotheque d'objets pre-faits (data/items-library.json) */
  let LIBS = [], LIBID = {}, LIBN = {};
  function buildLib(j) { LIBS = (j && j.items) || []; LIBID = {}; LIBN = {}; LIBS.forEach(x => { LIBID[x.id] = x; [x.n].concat(x.alias || []).forEach(n => { LIBN[nrm0(n)] = x; }); }); }
  const libOf = it => (it && (LIBID[it.lib] || LIBN[nrm0(it.n || '')])) || null;
  /* statuts de combat : poses par le MJ (clic droit sur le token), retirables a la main depuis la fiche */
  const STATUS_INFO = {
    fly:['En vol','En vol sur la carte.'],
    invisible:['Invisible','Visibilité réduite sur la carte.'],
    stunned:['Stunned','Étourdi.'],
    restrained:['Restrained','Entravé.'],
    bane: ['Bane', 'Malédiction de bénédiction inversée : retire 1d4 à chaque jet d\'attaque et de sauvegarde.'],
    cursed: ['Cursed', 'Maudit : suit les effets décidés par le MJ.'],
    blinded: ['Blinded', 'Aveuglé : échoue aux tests de vue, désavantage à tes attaques, avantage contre toi.'],
    charmed: ['Charmed', 'Charmé : tu ne peux pas attaquer ton charmeur ni le cibler avec un effet nuisible.'],
    paralyzed: ['Paralyzed', 'Paralysé : aucune action ni réaction, jets de Force et Dextérité ratés. Actions bloquées.'],
    poisoned: ['Poisonned', 'Empoisonné : désavantage aux jets d\'attaque et aux tests de caractéristique.'],
    burning: ['Burning', 'En feu : subit des dégâts de feu au début de son tour, action pour éteindre.'],
    unsettled: ['Unsettled', 'Déstabilisé : effet décidé par le MJ.'],
    hex: ['Hex', 'Hexé : dégâts supplémentaires de la cible du Maléfice.'],
    grappled: ['Grappled', 'Agrippé : vitesse à 0 tant que l\'agrippeur te tient. Tu t\'échappes avec une action (Athlétisme ou Acrobaties contre son DD).'],
    prone: ['Prone', 'À terre : tu rampes ou tu dépenses la moitié de ta vitesse pour te relever. Désavantage à tes attaques. Les attaques à 1,5 m contre toi ont l\'avantage, les autres ont le désavantage.'],
    morphed: ['Morphed', 'Métamorphosé : ta forme ou ton apparence est transformée, effets décidés par le MJ.'],
    confused: ['Confused', 'Confus : tu agis de façon imprévisible, effets décidés par le MJ.']
  };
  const BLOCKED_BY = { paralyzed: ['cast', 'bjet', 'bonce', 'jetsp', 'ituse', 'itjet', 'use', 'pwuse', 'rollx', 'rhit', 'rdmg', 'rsk', 'rpw', 'libdrink', 'actf', 'wsf', 'elixpick'] };
  const isBlocked = (st, act) => (st.status || []).some(k => (BLOCKED_BY[k] || []).includes(act));
  const statusPills = (st, ro) => (st.status || []).map(k => `<span class="lp-elixpill lp-stpill s-${k}" title="${esc(STATUS_INFO[k][0] + ' : ' + STATUS_INFO[k][1])}" data-tip="${esc(STATUS_INFO[k][1])}">${esc(STATUS_INFO[k][0])}${ro ? '' : `<button type="button" data-act="endstatus" data-k="${k}" aria-label="Retirer le statut ${esc(STATUS_INFO[k][0])}">×</button>`}</span>`).join('');
  const mhp = (c, st) => Math.max(1, c.hp - ((st && st.hpLoss) || 0));
  const abMod = (c, k) => { const a = (c.abil || []).find(x => x[0] === k); return a ? (parseInt(a[2], 10) || 0) : 0; };
  const profOf = c => parseInt(((c.bonus || []).find(b => /ma[iî]trise/i.test(b[0])) || [0, '+0'])[1], 10) || 0;
  const sgn = n => (n >= 0 ? '+' : '') + n;
  /* armes, armures et bottes de la bibliotheque : injectees dans la fiche tant que l'objet est possede */
  const wSlug = x => String(x || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  const wProf = (c, W) => { const l = (c.wprof || []).map(wSlug), cat = wSlug(W.cat); return l.includes('all') || l.includes(cat) || (cat === 'martial' && l.includes('martiale')) || l.includes(wSlug(W.base)); };
  const aProf = (c, A) => !A.cat || (c.aprof || []).includes(A.cat);
  function libWeapon(c, L, it) {
    const W = L.weapon, pr = wProf(c, W), b = W.bonus || 0, m = W.ability === 'dex' ? abMod(c, 'DEX') : W.finesse ? Math.max(abMod(c, 'FOR'), abMod(c, 'DEX')) : abMod(c, 'FOR');
    const dmg = /^\d+$/.test(W.dmg) ? String(Math.max(1, +W.dmg + m + b)) : W.dmg + (m + b ? sgn(m + b) : '');
    return { n: it.n, hit: sgn((pr ? profOf(c) : 0) + m + b), dmg: dmg + ' ' + W.type, note: (pr ? '' : 'Non maîtrisée : bonus de maîtrise exclu. ') + (L.flavor ? L.flavor + ' ' : '') + L.d, pw: [], _lib: L.id };
  }
  function syncLib(c, st) {
    c.weapons = (c.weapons || []).filter(w => !w._lib); c.gear = (c.gear || []).filter(g => !g._lib);
    const seen = new Set();
    (st.items || []).forEach(it => {
      if (it.qty <= 0 || seen.has(it.n)) return; const L = libOf(it); if (!L) return;
      if (L.weapon) { seen.add(it.n); c.weapons.push(libWeapon(c, L, it)); }
      else if (L.ac || L.spd) { seen.add(it.n); c.gear.push({ n: it.n, note: (L.ac && !aProf(c, L.ac) ? 'Non maîtrisée : désavantage aux jets de FOR/DEX et pas de sorts. ' : '') + L.d, inventory: true, _lib: L.id, ac: L.ac, spd: L.spd }); }
    });
  }
  function buildGlossary(g) {
    GL = {}; const parts = [];
    g.terms.forEach(t => { GL[t.id] = t; parts.push({ id: t.id, rx: t.rx, i: true }); });
    g.spells.forEach(t => { GL[t.id] = t; parts.push({ id: t.id, rx: [t.fr, t.en].filter((x, k, a) => a.indexOf(x) === k).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), i: false }); });
    const ci = parts.filter(x => x.i), cs = parts.filter(x => !x.i);
    const mk = (arr, f) => new RegExp('(?<![\\p{L}\\p{N}])(?:' + arr.map((x, k) => '(?<g' + k + '>' + x.rx + ')').join('|') + ')(?![\\p{L}\\p{N}])', f);
    GX = [{ re: mk(ci, 'giu'), arr: ci }, { re: mk(cs, 'gu'), arr: cs }];
  }
  function rich(text, selfId) {
    text = String(text == null ? '' : text);
    if (!GX) return damageText(text);
    const hits = [];
    GX.forEach(({ re, arr }) => { re.lastIndex = 0; let m; while ((m = re.exec(text))) { const k = arr.findIndex((x, j) => m.groups['g' + j] != null); if (k < 0) continue; hits.push({ a: m.index, b: m.index + m[0].length, id: arr[k].id }); if (m[0].length === 0) re.lastIndex++; } });
    hits.sort((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a));
    let out = '', pos = 0;
    for (const h of hits) {
      if (h.a < pos || h.id === selfId) continue;
      out += damageText(text.slice(pos, h.a)) + `<button type="button" class="lp-kw ${GL[h.id].kind}" data-act="kw" data-id="${esc(h.id)}" data-tip="k|${esc(h.id)}">${esc(text.slice(h.a, h.b))}</button>`;
      pos = h.b;
    }
    return out + damageText(text.slice(pos));
  }
  function popup() {
    const g = view.pop && GL && GL[view.pop]; if (!g) return '';
    const paras = t => String(t).split('\n').map(l => /^[•]/.test(l) ? `<p class="b">${rich(l, g.id)}</p>` : `<p>${rich(l, g.id)}</p>`).join('');
    const meta = g.kind === 'sort' ? `<p class="lp-pm">${g.lvl ? 'Niveau ' + g.lvl : 'Cantrip'}<i class="gap"></i>${esc(g.school)}<i class="gap"></i>${esc(g.cast)}<i class="gap"></i>Portée ${esc(g.range)}<i class="gap"></i>${esc(g.comp)}<i class="gap"></i>${esc(g.dur)}</p>` : '<p class="lp-pm">État</p>';
    return `<div class="lp-ov" data-act="kwx"><div class="lp-pop" role="dialog" aria-modal="true"><button type="button" class="lp-px" data-act="kwx" aria-label="Fermer">×</button>
      <h3>${esc(g.fr)}</h3><span class="lp-en">${esc(g.en)}</span>${meta}${paras(g.text)}${g.hl ? `<p class="lp-hl">${esc(g.hl)}</p>` : ''}<p class="lp-src">${esc(g.src || '')}</p></div></div>`;
  }
  const cfgOf = id => CFG.chars.find(c => c.id === id);
  const localKey = id => 'lp_state_' + id;
  const total = (c, lv) => c.slots[lv] || 0;
  const used = (st, lv) => st.slots[lv] || 0;
  const resOf = (c, id) => c.resources.find(r => r.id === id);
  const left = (c, st, id) => resOf(c, id).max - (st.res[id] || 0);
  const equipables = c => (c.weapons || []).filter(w => !w.fixed).map(w => w.n).concat((c.gear || []).map(g => g.n));
  const permas = c => (c.weapons || []).filter(w => w.perma).map(w => w.n);
  /* v311 attunement : un objet marque "harmonisation" n'a ses pouvoirs que s'il est attuned (3 max, la main de pacte compte et reste attuned) */
  const ATT_MAX = 3;
  const attObj = (c, name) => (c.weapons || []).find(w => w.n === name) || (c.gear || []).find(g => g.n === name) || (c.items || []).find(i => i.n === name);
  const attReq = (c, name) => { if (!name) return false; const o = attObj(c, name), L = LIBN[nrm0(name)]; return !!((o && (o.tags || []).includes('harmonisation')) || (L && (L.tags || []).includes('harmonisation'))); };
  const attPact = c => (c.weapons || []).find(w => w.perma && attReq(c, w.n));
  const attFree = (c, name) => { const w = (c.weapons || []).find(x => x.n === name); return !!(w && w.arc && !w.perma && attPact(c)); };
  const attFixed = (c, name) => !!(attPact(c) && attPact(c).n === name);
  const attNeeds = (c, name) => attReq(c, name) && !attFree(c, name);
  const attOn = (c, st, name) => !attNeeds(c, name) || attFixed(c, name) || (st.att || []).includes(name);
  const attNames = (c, st) => (attPact(c) ? [attPact(c).n] : []).concat((st.att || []).filter(n => !attFixed(c, n)));
  const attOwns = (c, st, n) => ownedGear(c, st, n) && ((c.weapons || []).concat(c.gear || []).some(x => x.n === n) || (st.items || []).some(it => it.n === n && it.qty > 0));
  const isWorn = (c, st, name) => !name || !equipables(c).includes(name) || permas(c).includes(name) || (st.eq || []).includes(name);
  const isEq = (c, st, name) => isWorn(c, st, name) && attOn(c, st, name);
  /* arme non attunee : degats et toucher de base, aucun pouvoir */
  function effW(c, st, w) {
    if (!w || attOn(c, st, w.n)) return w;
    const b = w.base || {};
    return Object.assign({}, w, { hit: b.hit != null ? b.hit : w.hit, dmg: b.dmg != null ? b.dmg : w.dmg, pw: [], _na: 1, note: 'Non attuné : aucun pouvoir actif, ' + (b.note || 'statistiques de base.') });
  }
  const visRes = (c, st) => c.resources.filter(r => isEq(c, st, r.src));
  const inventoryGear=(c,n)=>(c.gear||[]).find(g=>g.n===n&&g.inventory);
  const ownedGear=(c,st,n)=>!inventoryGear(c,n)||(st.items||[]).some(it=>it.n===n&&it.qty>0&&(!isConsumable(c,it)||!it.max||it.used<it.max));
  const isConsumable=(c,it)=>!!(c.items||[]).find(x=>x.n===it.n)?.consumable;
  const eqNames = (c, st) => permas(c).concat((st.eq || []).filter(n => equipables(c).includes(n) && !permas(c).includes(n)));


  /* ---------- v151 : aides (icones, jets, CA, vitesse, infobulles) ---------- */
  const ico = t => ({'Action':bg3('action'),'Action bonus':bg3('bonus'),'Réaction':bg3('reaction')})[t] || '';
  const im = (n, cl) => `<img class="uic ${cl || ''}" src="img/ui/${n}.png" alt="" width="20" height="20" decoding="async">`;
  const RESET_NAME = { court: 'Repos court', long: 'Repos long', aube: 'À l\'aube', ws: 'Forme sauvage' };
  const ctl = (a, b, d, cl) => `<div class="lp-ctl ${cl || ''}"><div class="c1">${a || ''}</div><div class="c2">${iconCommand(b)}</div></div>`;
  const RIC = { bardic: 'bardic', sup: 'superiority', ws: 'wildshape' };
  const typeOfPw = a => a === 'B' ? 'Action bonus' : a === 'R' ? 'Réaction' : 'Action';
  const dcify = (c, t) => String(t == null ? '' : t).replace(/([Jj]et d(?:e |')(?:FOR|DEX|CON|INT|SAG|CHA))(?!\s*\(?DD)/g, `$1 (DD ${c.dc})`);
  const rd = n => 1 + Math.floor(Math.random() * n);
  const UP = { 'hellish rebuke': '1d10', 'thunderwave': '1d8', 'heat metal': '1d8', 'dissonant whispers': '1d6', 'vampiric touch': '1d6', 'flaming sphere': '1d6', 'mind spike': '1d8', 'burning hands': '1d6', 'blight': '1d8', 'staggering smite': '1d6', 'moonbeam': '1d10', 'call lightning': '1d10', 'ice knife': '1d6', 'armor of agathys': '' };
  const coinsDef = [['pp', 'Platine', 'PP'], ['gp', 'Or', 'PO'], ['ist', "Monnaie d'Istra", 'MI'], ['sp', 'Argent', 'PA'], ['cp', 'Cuivre', 'PC']];
  const gpOf = st => ((st.coins || {}).gp) || 0;
  /* Surcharge Elementaire (Invocation de fee de Harfang) : tant que la concentration porte sur un sort marque surch,
     chaque sort lance avec un emplacement compte comme lance de surch niveaux plus haut (max 9). Hors cantrips, pouvoirs d'objets, usages quotidiens, rituels, sorts a concentration. */
  function surchOf(c, st, sp, cur) {
    const cs = st && st.conc && (c.spells || []).find(x => x.n === st.conc);
    if (!cs || !cs.surch || !cur || !/^\d+$/.test(cur.k)) return 0;
    if (!(sp.lv > 0) || sp.surch || sp.c || sp.src || sp.cost || sp.lim || sp.res || sp.alt || sp.ritual) return 0;
    return cs.surch;
  }
  function poolLvl(c, sp, cur, st) {
    if (!cur) return sp.lv;
    if (cur.k === 'pact') return c.pact.lvl;
    if (/^\d+$/.test(cur.k)) return Math.min(9, +cur.k + surchOf(c, st, sp, cur));
    return sp.lv;
  }
  /* texte des effets par niveau qui ne sont pas des des : cibles, PV, rayon, etc. */
  function perLevelNote(sp, lv) {
    const dl = lv - sp.lv; if (!(dl > 0)) return '';
    if (sp.en === 'Dispel Magic') return `met fin automatiquement aux sorts de niveau ${lv} ou moins`;
    const m = /\+\s*(\d+)\s+([^.;]*?)\s*par niveau/.exec(sp.d || ''); if (!m) return '';
    const what = m[2].replace(/\s+d'emplacement.*$/, '').replace(/\s+supérieur.*$/, '').trim();
    return `+${m[1] * dl} ${what}`.replace(/\+(\d+) cible\b/, (x, n) => '+' + n + (n > 1 ? ' cibles' : ' cible'));
  }
  function spellDice(c, sp, lvl) {
    if (sp.heal) { const h = sp.heal, n = h.n + h.pn * Math.max(0, lvl - h.base); return { n, f: h.d, flat: h.b, mult: 1, heal: true }; }
    const m = /(\d+)d(\d+)(?:\s*\+\s*(\d+)(?!\d|d))?/.exec(sp.d || ''); if (!m) return null;
    let n = +m[1], f = +m[2], flat = +(m[3] || 0), mult = 1;
    const ray = /(\d+) rayons/.exec(sp.d), dart = /(\d+) fléchettes/.exec(sp.d);
    if (ray) mult = +ray[1] + (sp.lv > 0 ? Math.max(0, lvl - sp.lv) : 0); if (dart) mult = +dart[1] + Math.max(0, lvl - sp.lv);
    if (sp.lv > 0 && lvl > sp.lv) {
      const u = /\+\s*(\d+)d(\d+)\s*par niveau/.exec(sp.d), t = UP[(sp.en || '').toLowerCase()];
      const x = u ? { n: +u[1], f: +u[2] } : t ? { n: +t.split('d')[0], f: +t.split('d')[1] } : null;
      if (x && x.f === f) n += x.n * (lvl - sp.lv);
    }
    return { n, f, flat, mult, heal: /récup|soin|PV\b/i.test(sp.d) && !/dégât|force|feu|froid|foudre|tonnerre|nécro|psych|radiant|poison|acide|contondant|perçant|tranchant/i.test(sp.d) };
  }
  const diceStr = x => `${x.n * x.mult}d${x.f}${x.flat ? '+' + x.flat * x.mult : ''}`;
  function rollSum(x) { const rs = []; for (let i = 0; i < x.n * x.mult; i++) rs.push(rd(x.f)); return { tot: rs.reduce((a, b) => a + b, 0) + x.flat * x.mult, rs }; }
  function rollStr(str) {
    const rx = /(\d+)d(\d+)(?:\s*\+\s*(\d+)(?!\d|d))?/g; let m, tot = 0; const det = [];
    while ((m = rx.exec(str || ''))) { const r = rollSum({ n: +m[1], f: +m[2], flat: +(m[3] || 0), mult: 1 }); tot += r.tot; det.push(`${m[0].replace(/\s/g, '')} [${r.rs.join(', ')}]`); }
    return det.length ? { tot, det: det.join(' + ') } : null;
  }
  const signed = n => (n >= 0 ? '+' : '') + n;
  function showRoll(id, title, lines, label, big) { view.roll = { char: id, title, lines, big: big == null ? '' : big }; return say(id, label || `${title} : ${lines.join(', ')}`, 'roll'); }
  /* ---------- jets cliquables (v423) : caracteristique, sauvegarde, competence ----------
     Clic sur une tuile : d20 + modificateurs decomposes (caracteristique, maitrise), avantage ou desavantage permanent (c.adv),
     plancher a 10 (Talent fiable de Jane, Langue d'argent de Philippa). L'animation se joue sur la scene si elle est visible, sinon sur la fiche. */
  const ABN = { FOR: 'Force', DEX: 'Dextérité', CON: 'Constitution', INT: 'Intelligence', SAG: 'Sagesse', CHA: 'Charisme' };
  const STYOF = { philippa: 'phil', harfang: 'harf', jane: 'jane' };
  /* effets de jet : bonus de des ou fixes, venant d'un don, d'un objet ou d'un sort d'allie. Ils s'activent depuis la fiche et se consomment au jet. */
  const GFX = [
    { id: 'inspi', n: 'Inspiration', tag: '+d6', ic: 'ux/bardic', die: 6, kinds: ['abil', 'skill', 'save'], once: 1, d: 'Inspiration bardique : un barde allié te donne un d6, à ajouter une fois à un jet' },
    { id: 'guidance', n: 'Guidance', tag: '+d4', ic: 'ux/guidance', die: 4, kinds: ['abil', 'skill'], once: 1, d: 'Guidance : +1d4 à un test de caractéristique ou de compétence, une fois' },
    { id: 'sanstrace', n: 'Passage sans trace', tag: '+10', ic: 'skills/discretion', flat: 10, kinds: ['skill'], skills: ['Discrétion'], d: '+10 aux tests de Discrétion pendant 1 heure' }
  ];
  /* un effet lie a un objet n'apparait que si l'objet est equipe cette partie (libeq) : la bourse de confettis, par exemple, se range et s'equipe */
  const fxEquipped = (st, f) => { const it = fxItem(st, f); return !!it && (st.libeq || []).includes(it.id); };
  const fxList = (c, st) => (c.rollfx || []).filter(f => !f.item || fxEquipped(st || S(c.id), f)).map(f => Object.assign({ tag: f.die ? '+d' + f.die : '+' + f.flat }, f)).concat(GFX);
  const fxItem = (st, f) => (st.items || []).find(it => it.n === f.item && it.qty > 0);
  const fxAvail = (c, st, f) => (!f.res || left(c, st, f.res) > 0) && (!f.item || (fxItem(st, f) && fxItem(st, f).used < (fxItem(st, f).max || 1)));
  const fxHit = (f, st, kind, ab, title) => !!(st.rfx && st.rfx[f.id]) && f.kinds.includes(kind) && (!f.abs || f.abs.includes(ab)) && (!f.skills || f.skills.includes(title)) && (!f.pick || kind === 'skill' && st.rfx[f.id] === title);
  const effAdv = (c, st, grp, key) => { const perm = ((c.adv || {})[grp] || {})[key] || '', tmp = st.rollMode || ''; return perm && tmp ? (perm === tmp ? perm : '') : (perm || tmp); };
  const IC = (kind, key, cls) => `<img class="lp-ic${cls ? ' ' + cls : ''}" src="img/icones/bg3/${kind}/${key}.webp" alt="" loading="lazy" decoding="async">`;
  const slug = n => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-');
  const skIc = n => IC('skills', slug(n)), abIc = a => '';
  const fxIc = f => f.ic ? IC(...f.ic.split('/')) : '';
  const FXG = ['inspi', 'guidance'];
  /* bloc dedie aux modificateurs de jet : avantage, desavantage, Inspiration, Guidance et effets propres au perso, tous en cases a bascule */
  const rollBar = (c, st) => {
    const m = st.rollMode || '', on = id => !!(st.rfx && st.rfx[id]), sk = (c.skills || []).map(k => k[0]);
    const mb = (v, ic, t, d) => `<button type="button" data-act="rmode" data-v="${v}" class="lp-rb ${v}${m === v ? ' on' : ''}" aria-pressed="${m === v}" title="${esc(d)}">${IC('ux', ic)}<span>${t}</span></button>`;
    const L = fxList(c, st);
    const fb = f => { const o = on(f.id), off = !o && !fxAvail(c, st, f); return `<button type="button" data-act="rfx" data-f="${f.id}" class="lp-rb fx${o ? ' on' : ''}" aria-pressed="${o}" title="${esc(f.d || '')}"${off ? ' disabled' : ''}>${fxIc(f)}<span>${esc(f.n)} <b>${esc(f.tag)}</b></span></button>`; };
    const picks = L.filter(f => on(f.id) && f.pick).map(f => `<label class="lp-rpick">${esc(f.n)} <select data-act="rfxsk" data-f="${f.id}" aria-label="Compétence de ${esc(f.n)}">${sk.map(n => `<option${st.rfx[f.id] === n ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`).join('');
    return `<div class="lp-rbar"><h4 class="lp-msub lp-rtitle">Modificateurs de jet</h4><div class="lp-rbtns" style="--n:${Math.min(6, 2 + L.length)}" role="group" aria-label="Modificateurs des prochains jets">${mb('a', 'adv', 'Avantage', 'Les prochains jets de caractéristique et de compétence se font avec avantage')}${mb('d', 'dis', 'Désavantage', 'Les prochains jets de caractéristique et de compétence se font avec désavantage')}${L.filter(f => FXG.includes(f.id)).map(fb).join('')}${L.filter(f => !FXG.includes(f.id)).map(fb).join('')}</div>${picks ? `<div class="lp-rpicks">${picks}</div>` : ''}</div>`;
  };
  const CK = (grp, c, key) => { const m = ((c.adv || {})[grp] || {})[key] || ''; return ' lp-click' + (m === 'a' ? ' lp-av' : m === 'd' ? ' lp-dv' : ''); };
  const CA = (kind, i, label) => ` data-act="chk" data-k="${kind}" data-i="${i}" role="button" tabindex="0" aria-label="Lancer ${esc(label)}"`;
  const modTxt = t => parseInt(String(t == null ? '' : t).replace(/\u2212/g, '-'), 10) || 0;
  function checkSpec(id, kind, i) {
    const c = cfgOf(id), st = S(id), fm = formOf(c, st), cv = fm ? fm.cv : c, pb = pbOf(cv);
    const abOf = ab => { const a = (cv.abil || []).find(x => x[0] === ab); return a ? modTxt(a[2]) : 0; };
    let title = '', sub = '', ab = '', total = 0, flag = '', key = '', grp = 'abil', parts = [];
    if (kind === 'abil') { const a = cv.abil[i]; if (!a) return null; ab = a[0]; title = ABN[ab] || ab; sub = 'Test de caractéristique'; total = modTxt(a[2]); key = ab; }
    else if (kind === 'save') { const a = cv.saves[i]; if (!a) return null; ab = a[0]; title = ABN[ab] || ab; sub = 'Jet de sauvegarde'; total = modTxt(a[1]); flag = a[2] ? 'P' : ''; key = ab; grp = 'saves'; }
    else { const k = cv.skills[i]; if (!k) return null; ab = k[1]; title = k[0]; sub = ABN[ab] || ab; total = +k[2] || 0; flag = k[3] || ''; key = k[0]; grp = 'skills'; }
    const am = abOf(ab); let rem = total;
    if (kind === 'save' || kind === 'abil') { parts.push({ l: ABN[ab] || ab, v: am, ic: 'stats/' + ab.toLowerCase() }); rem = total - am; if (flag === 'P') { parts.push({ l: 'Maîtrise', v: pb, ic: 'ui/experience' }); rem -= pb; } if (rem) parts.push({ l: 'Bonus', v: rem, ic: 'ui/magic' }); }
    else { parts.push({ l: ABN[ab] || ab, v: am, ic: 'stats/' + ab.toLowerCase() }); rem = total - am; if (rem) parts.push({ l: flag === 'E' ? 'Expertise' : flag === 'P' ? 'Maîtrise' : flag === 'H' ? 'Demi-maîtrise' : 'Bonus', v: rem, ic: flag ? 'skills/' + slug(title) : 'ui/magic' }); }
    const adv = effAdv(c, st, grp, key), rn = window.__dice ? window.__dice.rollN : rd, fxu = [];
    fxList(c, st).forEach(f => { if (fxHit(f, st, kind, ab, title) && fxAvail(c, st, f)) { const v = f.die ? rn(f.die) : f.flat; parts.push({ l: f.n + (f.die ? ' d' + f.die : ''), v, ic: f.ic || '' }); fxu.push({ f, v }); } });
    let fl = null;
    if (kind === 'skill') {
      if (c.reliable && /[PE]/.test(flag)) fl = { l: 'Talent fiable', to: 10 };
      (c.minroll || []).forEach(m => { if ((m.skills || []).includes(title) && (!fl || m.min > fl.to)) fl = { l: m.n, to: m.min }; });
    }
    const vals = adv ? [rn(20), rn(20)] : [rn(20)];
    const eff = vals.map(v => fl && v < fl.to ? fl.to : v), keep = adv === 'a' ? (eff[1] > eff[0] ? 1 : 0) : adv === 'd' ? (eff[1] < eff[0] ? 1 : 0) : 0;
    const nat = vals[keep], base = eff[keep], tot = base + parts.reduce((a, p) => a + p.v, 0);
    const chk = { title, sub, parts, keep, adv, floor: fl && nat < fl.to ? fl : null, who: c.court || c.nom };
    const spec = { set: vals.map(v => ({ f: 20, v })), mod: parts.reduce((a, p) => a + p.v, 0), mods: parts.map(p => p.v), t: Date.now(), sty: STYOF[id] || 'gm', chk };
    const txt = `d20 ${vals.join(', ')}${adv ? ` (${adv === 'a' ? 'avantage' : 'désavantage'}, ${nat} gardé)` : ''}${fl && nat < fl.to ? ` → ${fl.to} (${fl.l})` : ''}${parts.map(p => ' ' + signed(p.v) + ' ' + p.l.toLowerCase()).join('')}`;
    return { fxu, spec, tot, nat, title: kind === 'skill' ? `${title} (${sub})` : `${sub} : ${title}`, txt, label: `${title} : ${tot}${nat === 20 ? ' (20 naturel)' : nat === 1 ? ' (1 naturel)' : ''}` };
  }
  let pendingCheck=null
  function playCheck(spec,done){
    const D=window.__dice
    if(!D?.checks){done();return null}
    const vs=[]
    for(const w of [window.parent,window.top,window]){
      try{const v=w.__vtt;if(v?.rollCheck&&!vs.includes(v))vs.push(v)}catch(e){}
    }
    const mounted=vs.find(v=>v.rollHost())
    const v=mounted||vs[0]||window.__vtt
    let host=null
    if(!mounted){
      host=document.querySelector('.lp-rollhost')
      if(!host){host=document.createElement('div');host.className='lp-rollhost';document.body.appendChild(host)}
    }
    const handle=v?.rollCheck?.(spec,host,done)||D.checks.submit(spec,host,done)
    if(host){
      const release=()=>{if(handle.busy()||host.childElementCount)setTimeout(release,500);else host.remove()}
      setTimeout(release,handle.ms+100)
    }
    return handle
  }
  function jetCheck(id, kind, i) {
    if (pendingCheck?.busy()) return; /* le jet en cours occupe les des : meme duree que l'animation */
    const r = checkSpec(id, kind, i); if (!r) return;
    if (r.fxu.length) { /* consomme les effets a usage unique et leurs charges */
      const st = S(id); let saved = false;
      r.fxu.forEach(x => { const f = x.f; if (f.once) delete st.rfx[f.id]; if (f.item) { const it = fxItem(st, f); if (it) it.used++; } });
      r.fxu.forEach(x => { if (x.f.res && x.f.once && !saved) { saved = true; resDelta(id, x.f.res, 1); } });
      if (!saved) say(id, `${r.fxu.map(x => x.f.n).join(', ')} : effet utilisé`, 'effect');
    }
    pendingCheck=playCheck(r.spec,()=>say(id,r.label,'roll'))
  }
  function atkLine(mod) { const r = rd(20); return { txt: `Toucher ${r + mod} (d20 ${r}${signed(mod)})`, nat: r, tot: r + mod }; }
  function jetSpell(id, sp) {
    const c = cfgOf(id), st = S(id), pk = pickPool(c, st, sp), lvl = poolLvl(c, sp, pk.cur, st), L = []; let big = null;
    if (sp.atk || /attaque de sort/i.test(sp.d)) { const a = atkLine(c.atk); L.push(a.txt + (a.nat === 20 ? ' (critique)' : '')); big = a.tot; }
    const x = spellDice(c, sp, lvl); if (x) { const r = rollSum(x); L.push(`${x.heal ? 'Soins' : 'Dégâts'} ${r.tot} (${diceStr(x)} [${r.rs.join(', ')}])`); big = r.tot; }
    if (!L.length) return toast('Pas de jet pour ce sort');
    return showRoll(id, `${sp.n}${lvl ? ' niveau ' + lvl : ''}`, L, null, big);
  }
  function jetWeapon(id, name, kind) {
    const c = cfgOf(id), w = effW(c, S(id), c.weapons.find(x => x.n === name)); if (!w) return;
    if (kind === 'hit') { const mod = parseInt(w.hit, 10) || 0, a = atkLine(mod); return showRoll(id, w.n, [a.txt + (a.nat === 20 ? ' (critique)' : a.nat === 1 ? ' (échec critique)' : '')], null, a.tot); }
    const r = rollStr(w.dmg); if (!r) { const f = parseInt(w.dmg, 10); if (!f) return toast('Pas de dégâts à lancer'); return showRoll(id, w.n, [`Dégâts ${f}`], null, f); }
    return showRoll(id, w.n, [`Dégâts ${r.tot} (${r.det})`], null, r.tot);
  }
  function jetPw(id, wn, i) {
    const c = cfgOf(id), w = c.weapons.find(x => x.n === wn), o = w && w.pw[i]; if (!o || !o.r) return toast('Pas de jet');
    const r = rollStr(o.r); return showRoll(id, `${w.n} : ${o.n}`, [`${r.tot} (${r.det})`], null, r.tot);
  }
  function jetItem(id, iid) {
    const c = cfgOf(id), st = S(id), it = st.items.find(x => x.id === iid), cat = it && (c.items || []).find(x => x.n === it.n); if (!cat || !cat.roll) return toast('Pas de jet');
    const r = rollStr(cat.roll); return showRoll(id, it.n, [`${r.tot} (${r.det})`], null, r.tot);
  }
  /* effets temporaires de CA (sorts, aptitudes) : st.acx, duree en tours (1 tour = 30 s reelles) ou jusqu'au repos */
  const TURN_MS = 30000;
  /* en combat (initiative active), la duree se compte en rounds : l'effet dure N rounds a partir du round courant, quel que soit le temps reel */
  const VR = () => window.__vtt || { initOn: false, round: 0 };
  const acxLive = st => (st.acx || []).filter(x => x.rd != null ? (!VR().initOn || VR().round <= x.rd) : (!x.until || x.until > Date.now()));
  const acxLabel = a => a.turns ? `${a.turns} tour${a.turns > 1 ? 's' : ''}` : a.rest === 'court' ? '1 h' : '8 h';
  function startAcx(st, a, name) {
    st.acx = (st.acx || []).filter(x => x.src !== name);
    const rnd = a.turns && VR().initOn && VR().round > 0;
    st.acx.push({ id: 'a' + Date.now().toString(36) + Math.floor(Math.random() * 99), src: name, n: a.n || name, k: a.k, v: a.v || 0, dex: !!a.dex, until: a.turns && !rnd ? Date.now() + a.turns * TURN_MS : 0, rd: rnd ? VR().round + a.turns - 1 : null, rest: a.rest || 'long', d: acxLabel(a) });
    return `, effet de CA : ${a.n || name} (${acxLabel(a)})`;
  }
  function acxApply(c, st, acv, parts, unarmored, full) {
    let v = acv, minv = 0;
    acxLive(st).forEach(x => {
      if (x.k === 'add') { v += x.v; parts.push(`${x.n} +${x.v}`); }
      else if (!full) return;
      else if (x.k === 'base') { if (unarmored) { const nb = x.v + (x.dex ? abMod(c, 'DEX') : 0); if (nb > acv) { v += nb - acv; parts.push(`${x.n} (base ${nb})`); } else parts.push(`${x.n} sans effet (CA de base supérieure)`); } else parts.push(`${x.n} inactif (armure portée)`); }
      else if (x.k === 'min') minv = Math.max(minv, x.v);
    });
    if (minv) { if (v < minv) { parts.push(`${st.acx.find(x => x.k === 'min').n} (CA portée à ${minv})`); v = minv; } else parts.push(`${st.acx.find(x => x.k === 'min').n} sans effet (CA déjà ≥ ${minv})`); }
    return v;
  }
  function acOf(c, st) {
    const f = c.acfx, elx = (st.elixirs || []).filter(x => x.ac), ex = elx.reduce((a, x) => a + x.ac, 0), exp = elx.map(x => `${x.n} +${x.ac}`);
    if (!f) { const pp = exp.slice(), vv = acxApply(c, st, c.ca + ex, pp, false, true); return { v: vv, parts: pp }; }
    let base = f.un, bn = 'Sans armure'; (f.base || []).forEach(([n, v]) => { if (isWorn(c, st, n) && v > base) { base = v; bn = n; } });
    let add = 0; const extra = [];
    (c.gear || []).filter(g => g._lib && g.ac && isWorn(c, st, g.n)).forEach(g => {
      if (g.ac.base) { const v = g.ac.base + Math.min(abMod(c, 'DEX'), g.ac.max == null ? 99 : g.ac.max); if (v > base) { base = v; bn = g.n; } }
      else if (g.ac.add && attOn(c, st, g.n)) { add += g.ac.add; extra.push(`${g.n} +${g.ac.add}`); }
    });
    const parts = [`${bn} ${base}`].concat(extra);
    const heavyOn = (c.gear || []).some(g => isWorn(c, st, g.n) && (((g._lib && g.ac && (g.ac.cat === 'heavy' || g.ac.cat === 'shield'))) || (g.tags || []).includes('bouclier') || ((g.tags || []).includes('armure') && (g.tags || []).includes('lourde')))) || (f.heavy || []).some(n => isWorn(c, st, n));
    (f.add || []).forEach(([n, v, cond]) => { if (!isEq(c, st, n)) return; if (cond === 'nolourd' && heavyOn) { parts.push(`${n} inactif (armure lourde ou bouclier)`); return; } add += v; parts.push(`${n} +${v}`); });
    if (st.hp <= mhp(c, st) / 2) (f.bloody || []).forEach(([n, v]) => { if (bn === n) { add += v; parts.push(`${n} (blessé) +${v}`); } });
    { const pp = parts.concat(exp), vv = acxApply(c, st, base + add + ex, pp, bn === 'Sans armure', true); return { v: vv, parts: pp }; }
  }
  function spdOf(c, st) {
    const f = c.spd || { base: 30, add: [] }; let v = f.base; const parts = [`base ${f.base}`];
    (f.add || []).forEach(([n, x]) => { if (isEq(c, st, n)) { v += x; parts.push(`${n} +${x}`); } });
    (c.gear || []).filter(g => g._lib && g.spd && isEq(c, st, g.n)).forEach(g => { v += g.spd; parts.push(`${g.n} ${g.spd}`); });
    const cs = st.conc && (c.spells || []).find(x => x.n === st.conc && x.fly);
    if (cs) { parts.push(`Vol ${cs.fly} ft sans vol stationnaire (${cs.flyn || cs.n})`, 'Attaques à distance contre toi : désavantage'); return { v, parts, sub: `Vol ${cs.fly} ft` }; }
    return { v, parts };
  }
  const featType = f => /action bonus/i.test(f.d) ? 'Action bonus' : /réaction/i.test(f.d) ? 'Réaction' : /^action\b|en action\b/i.test(f.d) ? 'Action' : '';

  /* infobulles et fenetres */
  const nl = t => damageText(t).replace(/\n/g, '<br>');
  function richSpell(c,s){
    const rows=[]
    function add(i,label,value){
      if(!value)return
      const icons={range:'6/range.webp',time:'5/time.png',focus:'5/focus.webp',save:'6/save.webp',book:'5/book.webp'}
      if(label==='Incantation')icons.cast=s.t==='Action'?'6/action.png':s.t==='Action bonus'?'6/bonus.png':s.t==='Réaction'?'6/reaction.png':'5/time.png'
      const icon=icons[i]?'<img alt="" src="img/survol'+icons[i]+'">':''
      rows.push('<div>'+icon+'<span>'+label+'</span><b>'+esc(String(value))+'</b></div>')
    }
    const p=s.p||'',d=s.d||'',txt=p+' '+d
    const shape=(s.area||p).match(/^(Cône|Cube|Ligne|Émanation|Sphère|Rayon) (?:de )?(\d+) ft/i)
    const wall=/^Wall of |^Wind Wall$/.test(s.en||'')
    const form=txt.match(/\b(cylindre|sphère|cône|cube|ligne|émanation)\b[^.,;:]{0,32}?(\d+) ft/i)
    const title=x=>x.charAt(0).toUpperCase()+x.slice(1).toLowerCase()
    const zone=wall?'Mur ou anneau':shape?shape[1]:form?title(form[1]):''
    const radial=txt.match(/(\d+) ft de rayon\b|rayon (?:de )?(\d+) ft/i)
    const diameter=txt.match(/(\d+) ft de diamètre/i)
    const height=txt.match(/(\d+) ft de haut/i)
    const r=radial?Number(radial[1]||radial[2]):shape&&['Émanation','Rayon'].includes(zone)?Number(shape[2]):0
    const size=shape?.[2]||form?.[2]
    const special={
      'Booming Blade':[['range','Portée','5 ft'],['area','Cible','1 créature']],
      'Bones of the Earth':[['range','Portée',p],['area','Piliers','6 maximum'],['span','Diamètre','5 ft chacun'],['high','Hauteur','30 ft max']],
      'Pyrotechnics':[['range','Portée',p],['area','Flamme','Cube de 5 ft'],['radius','Artifice','Rayon 10 ft'],['radius','Fumée','Rayon 20 ft'],['span','⌀ fumée','40 ft']],
      'Tidal Wave':[['range','Portée',p],['area','Zone','Vague'],['span','Longueur','30 ft'],['span','Largeur','10 ft'],['high','Hauteur','10 ft']]
    }[s.en]
    if(Array.isArray(special))special.forEach(entry=>add(...entry))
    else{
    add('range','Portée',shape?(s.en==="Heroes' Feast"?'À côté de soi':'Soi'):p.split(' (cylindre')[0])
    if(wall)add('area','Forme',/anneau|cercle/i.test(d)?'Mur ou anneau':'Mur')
    else if(zone||r)add('area','Zone',zone==='Rayon'?'Autour de soi':zone||'Circulaire')
    if(!wall&&r){
      add('radius','Rayon',r+' ft')
      add('span','Diamètre',2*r+' ft')
    }else if(diameter)add('span',wall?'Anneau ⌀':'Diamètre',diameter[1]+' ft')
    else if(size)add('span',zone==='Cube'?'Côté':['Ligne','Cône'].includes(zone)?'Longueur':'Dimension',size+' ft')
    if(height)add('high','Hauteur',height[1]+' ft')
    if(wall){
      const len=d.match(/(\d+) ft de long/),thick=d.match(/(\d+) ft d'épaisseur/)
      if(len)add('span','Longueur',len[1]+' ft')
      if(thick)add('span','Épaisseur',thick[1]+' ft')
      if(s.en==='Wall of Water')add('high','Anneau haut.','20 ft')
    }
    if(zone==='Ligne'){
      const width=txt.match(/(?:ft (?:sur|x) |ligne[^.,]*?)(\d+) ft de large/i)||txt.match(/ft (?:sur|x) (\d+) ft/i)
      if(width)add('span','Largeur',width[1]+' ft')
    }
    }
    add('cast','Incantation',s.castTime||s.t)
    add('time','Durée',s.duration)
    if(s.c)add('focus','Concentration','Requise')
    if(s.ritual)add('book','Rituel','+10 min')
    if(s.save)add('save','Sauvegarde',s.save)
    if(s.atk)add('cast','Jet','Attaque')
    if(s.cost?.n)add('cast','Coût',s.cost.n+' charge'+(s.cost.n>1?'s':''))
    return '<section class="sort-infos">'+rows.join('')+'</section>'
  }
  function spellBody(c, sp, st, rich=false) {
    const g = sp.gid && GL && GL[sp.gid];
    let h = `<h3>${esc(sp.n)}</h3>${sp.en ? `<span class="lp-en">${esc(sp.en)}</span>` : ''}<p class="lp-pm">${sp.lv ? 'Niveau ' + sp.lv : 'Cantrip'}<i class="gap"></i>${esc(sp.t==='Hors combat'?(sp.castTime||'Temps d’incantation variable'):sp.t)}${sp.p ? '<i class="gap"></i>' + esc(sp.p) : ''}${sp.c ? '<i class="gap"></i>Concentration' : ''}</p>`;
    if(rich){
      h=h.split('<p class="lp-pm">')[0]+`<p class="lp-pm">${sp.lv?'Niveau '+sp.lv:'Cantrip'} · ${esc(spellSource(c,sp))}</p>`
      h+=richSpell(c,sp)+`<p>${nl(dcify(c,sp.d))}</p>`
      if(sp.ruleSource)h+=`<p class="lp-pm">${esc(sp.ruleSource)}</p>`
    }else{
    h += `<p class="lp-originline">${esc(spellSource(c,sp))}</p>`;
    h += `<p>${nl(dcify(c, sp.d))}</p>`; if(sp.ruleSource||sp.duration)h+=`<p class="lp-pm">${esc([sp.ruleSource,sp.duration,sp.ritual?'Rituel (+10 min)':''].filter(Boolean).join(' / '))}</p>`;
    }
    if (st && sp.lv >= 0) { const pk = pickPool(c, st, sp), lv = poolLvl(c, sp, pk.cur, st), sb = surchOf(c, st, sp, pk.cur), x = spellDice(c, sp, lv); if (sp.lv > 0 && lv > sp.lv) { const note = perLevelNote(sp, lv), bits = [x ? diceStr(x) : '', note].filter(Boolean); if (bits.length || sb) h += `<p class="lp-hl">Au niveau ${lv}${sb ? ' (Surcharge Élémentaire +' + sb + ')' : ''}${bits.length ? ' : ' + bits.join(', ') : ''}</p>`; } }
    return h;
  }
  function tipHtml(spec,context,rich=false) {
    if(spec.startsWith('dm|')) {const parts=spec.split('|'); return tipHtml(parts.slice(2).join('|'),parts[1],rich);}
    const [k, a, b] = spec.split('|'), c = cfgOf(context||view.char); let h = '';
    if (k === 'k' && GL && GL[a]) { const g = GL[a]; h = `<h3>${esc(g.fr)}</h3>${g.en ? `<span class="lp-en">${esc(g.en)}</span>` : ''}${String(g.text).split('\n').map(l => `<p>${nl(l)}</p>`).join('')}`; }
    else if (c && k === 's') { const sp = c.spells.find(x => x.n === a); if (sp) h = spellBody(c, sp, S(c.id), rich); }
    else if (c && k === 'p') { const w = c.weapons.find(x => x.n === a), o = w && w.pw[+b]; if (o) h = `<h3>${esc(o.n)}</h3><p class="lp-pm">${ico(typeOfPw(o.a))} ${esc(typeOfPw(o.a))}<i class="gap"></i>${esc(w.n)}</p><p>${nl(dcify(c, o.d))}</p>`; }
    else if (c && k === 'r') { const r = resOf(c, a); if (r) { const f = (c.feats || []).find(x => x.res === a), it = r.src && [].concat(c.weapons || [], c.gear || []).find(x => x.n === r.src); h = `<h3>${esc(r.nom)}</h3>${f && f.en ? `<span class="lp-en">${esc(f.en)}</span>` : ''}<p class="lp-pm">${r.a ? ico(typeOfPw(r.a)) + ' ' + esc(typeOfPw(r.a)) + '<i class="gap"></i>' : ''}${r.max} utilisation${r.max > 1 ? 's' : ''}<i class="gap"></i>${esc(REST_LABEL[r.reset] || r.reset)}${r.src ? '<i class="gap"></i>' + esc(r.src) : ''}</p><p>${nl(dcify(c, r.d || (f && f.d) || (it && it.note) || r.sub || ''))}</p>`; } }
    else if (c && k === 'w') { const w0 = [...c.weapons,...(c.gear||[])].find(x => x.n === a), w = c.weapons.includes(w0) ? effW(c, S(c.id), w0) : w0; if (w) h = `<h3>${esc(w.n)}</h3>${w.arc ? `<span class="lp-en">${esc(w.arc)}</span>` : ''}<p class="lp-pm">${w.hit ? 'Toucher '+esc(w.hit) : ''}${w.dmg ? ' / '+damageText(w.dmg) : ''}</p><p>${nl(dcify(c,w.note))}</p>${(w.pw||[]).filter(o=>typeof o==='object'&&/reliquary rend|attaque sournoise|sneak attack/i.test(o.n||'')).map(o=>`<p><b>${esc(o.n)}</b> : ${nl(dcify(c,o.d||''))}</p>`).join('')}`; }
    else if (c && k === 'i') { const st0 = S(c.id), it = (st0.items || []).find(x => x.id === a); if (it) { const L = libOf(it), cat = (c.items || []).find(x => x.n === it.n), rar = rarityOf(cat || it, c); h = `<h3>${esc(it.n)}</h3><span class="lp-en">${rarityLabel(rar)}${L && L.type ? ' · ' + esc(L.type) : ''}</span>${L && L.flavor ? `<p class="lp-pm"><em>${esc(L.flavor)}</em></p>` : ''}<p>${nl(dcify(c, itemDesc(c, it)))}</p>${it.max ? `<p class="lp-pm">${it.max - it.used}/${it.max} charges</p>` : `<p class="lp-pm">Quantité : ${it.qty}</p>`}`; } }
    else if (c && k === 'b') { const bb = WSM[a]; if (bb) h = beastBody(c, S(c.id), bb); }
    else if (c && k === 'ba') { const bb = WSM[a], ba = bb && bb.actions[+b]; if (ba) h = bActBody(c, bb, ba); }
    else if (c && k === 'bt') { const bb = WSM[a], bt = bb && bb.traits[+b]; if (bt) h = `<h3>${esc(bt.n)}</h3>${bt.en ? `<span class="lp-en">${esc(bt.en)}</span>` : ''}<p class="lp-pm">Trait passif<i class="gap"></i>${esc(bb.n)}</p><p>${nl(bTraitText(c, bb, bt))}</p>`; }
    else if (c && k === 'f') { const f = (c.feats || [])[+a]; if (f) h = `<h3>${esc(f.n)}</h3>${f.en ? `<span class="lp-en">${esc(f.en)}</span>` : ''}<p>${nl(dcify(c, f.d))}</p>`; }
    return h;
  }
  const decorateCards = (() => {
    const entries = {
  "Sorts|Décharge occulte": [
    "Eldritch Blast",
    "1e7638109bdb1c3b.webp"
  ],
  "Sorts|Moquerie cruelle": [
    "Vicious Mockery",
    "d989672ef9c75886.webp"
  ],
  "Sorts|Éclat mental": [
    "Mind Sliver",
    "0ff19e64a124483a.webp"
  ],
  "Sorts|Glas des morts": [
    "Toll the Dead",
    "56571cb16abe3d49.webp"
  ],
  "Sorts|Fléau": [
    "Bane",
    "59b21ed2db5174cb.webp"
  ],
  "Sorts|Murmures dissonants": [
    "Dissonant Whispers",
    "590155b596903873.webp"
  ],
  "Sorts|Représailles infernales": [
    "Hellish Rebuke",
    "633f80551f2b0afb.webp"
  ],
  "Sorts|Bouclier": [
    "Shield",
    "e4cd8cf232f065e5.webp"
  ],
  "Sorts|Armure d'Agathys": [
    "Armor of Agathys",
    "402f6486ef8e3174.webp"
  ],
  "Sorts|Maléfice": [
    "Hex",
    "b22d6d43aed6988c.webp"
  ],
  "Sorts|Lueurs féeriques": [
    "Faerie Fire",
    "f6ca0a0e025bd446.webp"
  ],
  "Sorts|Mot de guérison": [
    "Healing Word",
    "f29afe0bd8cac1f8.webp"
  ],
  "Sorts|Chauffer le métal": [
    "Heat Metal",
    "8528765cb598200f.webp"
  ],
  "Sorts|Force fantasmagorique": [
    "Phantasmal Force",
    "c9d8ea94a2edb1bf.webp"
  ],
  "Sorts|Silence": [
    "Silence",
    "753adaba154f47f7.webp"
  ],
  "Sorts|Apaisement des émotions": [
    "Calm Emotions",
    "352d37056dd75935.webp"
  ],
  "Sorts|Pointe mentale": [
    "Mind Spike",
    "c6360ea6b711ea5c.webp"
  ],
  "Sorts|Pas brumeux": [
    "Misty Step",
    "7e48bbe12f513816.webp"
  ],
  "Sorts|Ténèbres": [
    "Darkness",
    "1dfcdaf6bd171674.webp"
  ],
  "Sorts|Localisation d'objet": [
    "Locate Object",
    "55a395ff6fcac21d.webp"
  ],
  "Sorts|Contresort": [
    "Counterspell",
    "330c06b4bf702fcb.webp"
  ],
  "Sorts|Malédiction": [
    "Bestow Curse",
    "4399e14e184795d0.webp"
  ],
  "Sorts|Convocation de rejeton de l'ombre": [
    "Summon Shadowspawn",
    "43659a4ad479fe71.webp"
  ],
  "Sorts|Toucher du vampire": [
    "Vampiric Touch",
    "11ee92ada93031ac.webp"
  ],
  "Sorts|Châtiment étourdissant": [
    "Staggering Smite",
    "d5e7d032f4a04c58.webp"
  ],
  "Sorts|Ombre de Moil": [
    "Shadow of Moil",
    "5180f2a8363f4f20.webp"
  ],
  "Sorts|Acceptation": [
    "Acceptance",
    "2c3482eba0e8daec.webp"
  ],
  "Sorts|Clémence du Seuil": [
    "Threshold's Mercy",
    "a42c6d6fcc3a1a0f.webp"
  ],
  "Sorts|Mémoire de la Chair": [
    "Memory of the Flesh",
    "07f1a7125e6c7ee7.webp"
  ],
  "Sorts|Poids de l'Éternité": [
    "Weight of Eternity",
    "0e11b5b5a03e1eb5.webp"
  ],
  "Sorts|Équilibre Forcé": [
    "Forced Balance",
    "17addf8cafa0a9c4.webp"
  ],
  "Sorts|Mandat des Dunes Ardentes": [
    "Mandate of the Blazing Dunes",
    "340783158f5243e6.webp"
  ],
  "Sorts|Couronnement du Repos Noir": [
    "",
    "4a243185985259fa.webp"
  ],
  "Sorts|Procession de la Tombe": [
    "",
    "9362deebe49ad515.webp"
  ],
  "Sorts|Déni par la Garde": [
    "",
    "180566a75f2ef590.webp"
  ],
  "Sorts|Flétrissement": [
    "Blight",
    "ff56f7ba88ee0b4d.webp"
  ],
  "Sorts|Veil Shield, Quiet Passing": [
    "",
    "3ad562c81a929d6a.webp"
  ],
  "Sorts|Gravité Funèbre": [
    "",
    "9b055c26ab6abed7.webp"
  ],
  "Sorts|Orbite Brisée": [
    "",
    "0573324df70b825b.webp"
  ],
  "Sorts|Effondrement du Monde": [
    "",
    "649194ab351b02f0.webp"
  ],
  "Sorts|Invisibilité": [
    "Invisibility",
    "634b1f9c362cf73d.webp"
  ],
  "Sorts|Détection de l'invisibilité": [
    "See Invisibility",
    "464cc39215dd8a9d.webp"
  ],
  "Sorts|Modification d'apparence": [
    "Alter Self",
    "b1fabd3dc986dd9a.webp"
  ],
  "Sorts|Omen, Forme 1 : ruée": [
    "",
    "14e586000321b690.webp"
  ],
  "Sorts|Omen, Forme 2 : ligne": [
    "",
    "24ab9ecc0f0a366c.webp"
  ],
  "Sorts|Omen, Forme 3 : combo": [
    "",
    "69538b8316a302c8.webp"
  ],
  "Sorts|Ruée du Chariot": [
    "",
    "ad5b8fbc3a4b891d.webp"
  ],
  "Sorts|Prestidigitation": [
    "Prestidigitation",
    "389c7284cc824986.webp"
  ],
  "Sorts|Lumières dansantes": [
    "Dancing Lights",
    "f80ab262da0190b6.webp"
  ],
  "Sorts|Lumière": [
    "Light",
    "7ffb4c0fdef72aa6.webp"
  ],
  "Sorts|Main du mage": [
    "Mage Hand",
    "2daa48417cc8302a.webp"
  ],
  "Sorts|Réparation": [
    "Mending",
    "b57e2210eab48e2f.webp"
  ],
  "Sorts|Message": [
    "Message",
    "28412780bfdedb8a.webp"
  ],
  "Sorts|Illusion mineure": [
    "Minor Illusion",
    "da4fe2f82fa2dc7c.webp"
  ],
  "Sorts|Feu follet stellaire": [
    "Starry Wisp",
    "f80ab262da0190b6.webp"
  ],
  "Sorts|Frappe infaillible": [
    "True Strike",
    "e966614ef286a10b.webp"
  ],
  "Sorts|Amitié avec les animaux": [
    "Animal Friendship",
    "3d807b62fd667541.webp"
  ],
  "Sorts|Charme-personne": [
    "Charm Person",
    "fd81be7b84f23127.webp"
  ],
  "Sorts|Couleurs dansantes": [
    "Color Spray",
    "3bda23a410693965.webp"
  ],
  "Sorts|Injonction": [
    "Command",
    "28c2ab339b1d84ec.webp"
  ],
  "Sorts|Compréhension des langues": [
    "Comprehend Languages",
    "676e3bf18fabbbc9.webp"
  ],
  "Sorts|Soins": [
    "Cure Wounds",
    "62a51193ae1addcf.webp"
  ],
  "Sorts|Détection de la magie": [
    "Detect Magic",
    "c52560ab45d7f86b.webp"
  ],
  "Sorts|Déguisement": [
    "Disguise Self",
    "b1fabd3dc986dd9a.webp"
  ],
  "Sorts|Secousse sismique": [
    "Earth Tremor",
    "0573324df70b825b.webp"
  ],
  "Sorts|Chute amortie": [
    "Feather Fall",
    "b91b48b17ce42436.webp"
  ],
  "Sorts|Héroïsme": [
    "Heroism",
    "3d63234549062b8e.webp"
  ],
  "Sorts|Identification": [
    "Identify",
    "55a395ff6fcac21d.webp"
  ],
  "Sorts|Écriture illusoire": [
    "Illusory Script",
    "615a55a0332e79ca.webp"
  ],
  "Sorts|Grande foulée": [
    "Longstrider",
    "2b4608634cb5d0eb.webp"
  ],
  "Sorts|Image silencieuse": [
    "Silent Image",
    "d0cfea000bcca4bb.webp"
  ],
  "Sorts|Sommeil": [
    "Sleep",
    "1aa50b5454f92edd.webp"
  ],
  "Sorts|Communication avec les animaux": [
    "Speak with Animals",
    "fe8a40caa77a7e96.webp"
  ],
  "Sorts|Fou rire de Tasha": [
    "Tasha's Hideous Laughter",
    "acbf92b08b8ac4b1.webp"
  ],
  "Sorts|Vague tonnante": [
    "Thunderwave",
    "18b747a971e0db4c.webp"
  ],
  "Sorts|Serviteur invisible": [
    "Unseen Servant",
    "2daa48417cc8302a.webp"
  ],
  "Sorts|Aide": [
    "Aid",
    "aef847133c3d3266.webp"
  ],
  "Sorts|Messager animal": [
    "Animal Messenger",
    "bbe75809398d922d.webp"
  ],
  "Sorts|Cécité/Surdité": [
    "Blindness/Deafness",
    "d2f5d322f76169ff.webp"
  ],
  "Sorts|Détection des pensées": [
    "Detect Thoughts",
    "28412780bfdedb8a.webp"
  ],
  "Sorts|Amélioration de caractéristique": [
    "Enhance Ability",
    "a83cdc1196508f07.webp"
  ],
  "Sorts|Agrandir/Rétrécir": [
    "Enlarge/Reduce",
    "731e42525c8ea7ba.webp"
  ],
  "Sorts|Fascination": [
    "Enthrall",
    "67b1d7d22b0d4bbf.webp"
  ],
  "Sorts|Immobilisation de personne": [
    "Hold Person",
    "834fe4880c2774e4.webp"
  ],
  "Sorts|Ouverture": [
    "Knock",
    "c822d7656db484a4.webp"
  ],
  "Sorts|Restauration partielle": [
    "Lesser Restoration",
    "755742dcf66c65f1.webp"
  ],
  "Sorts|Localisation d'animaux ou de plantes": [
    "Locate Animals or Plants",
    "c19a52f7708729de.webp"
  ],
  "Sorts|Bouche magique": [
    "Magic Mouth",
    "acbf92b08b8ac4b1.webp"
  ],
  "Sorts|Image miroir": [
    "Mirror Image",
    "c45654bd9da07ada.webp"
  ],
  "Sorts|Pyrotechnie": [
    "Pyrotechnics",
    "30c8320069a65f7f.webp"
  ],
  "Sorts|Fracassement": [
    "Shatter",
    "0573324df70b825b.webp"
  ],
  "Sorts|Écriture céleste": [
    "Skywrite",
    "a325f35300d0efa1.webp"
  ],
  "Sorts|Suggestion": [
    "Suggestion",
    "67b1d7d22b0d4bbf.webp"
  ],
  "Sorts|Vent protecteur": [
    "Warding Wind",
    "59ecc115d105bc85.webp"
  ],
  "Sorts|Zone de vérité": [
    "Zone of Truth",
    "dcd1e86c9f2c6603.webp"
  ],
  "Sorts|Contact glacial": [
    "Chill Touch",
    "3db959656b8e5f82.webp"
  ],
  "Sorts|Création de feu de camp": [
    "Create Bonfire",
    "e99b4115ac3e88c0.webp"
  ],
  "Sorts|Gelure": [
    "Frostbite",
    "19d04eba854836d9.webp"
  ],
  "Sorts|Pierre magique": [
    "Magic Stone",
    "d21346330e1e4cfc.webp"
  ],
  "Sorts|Aspersion de poison": [
    "Poison Spray",
    "1895442ddf966f69.webp"
  ],
  "Sorts|Coup de tonnerre": [
    "Thunderclap",
    "45b1a7cc591c8530.webp"
  ],
  "Sorts|Retraite expéditive": [
    "Expeditious Retreat",
    "4c5961aeef6529a8.webp"
  ],
  "Sorts|Protection contre le mal et le bien": [
    "Protection from Evil and Good",
    "366c277809cb21b3.webp"
  ],
  "Sorts|Flou": [
    "Blur",
    "38d6b5e75d63b410.webp"
  ],
  "Sorts|Châtiment lumineux": [
    "Branding Smite",
    "c04098c034e8ebad.webp"
  ],
  "Sorts|Entrave terrestre": [
    "Earthbind",
    "99712e6b1fa30d45.webp"
  ],
  "Sorts|Rayon d'affaiblissement": [
    "Ray of Enfeeblement",
    "bb0c137c509c8df2.webp"
  ],
  "Sorts|Pattes d'araignée": [
    "Spider Climb",
    "fdc04b5a8e537c86.webp"
  ],
  "Sorts|Clignotement": [
    "Blink",
    "f235db6b9c3049f4.webp"
  ],
  "Sorts|Dissipation de la magie": [
    "Dispel Magic",
    "e1a690b3a44b32fe.webp"
  ],
  "Sorts|Terreur": [
    "Fear",
    "e094f8cb24b1cdfa.webp"
  ],
  "Sorts|Vol": [
    "Fly",
    "909b559fa9bf3e56.webp"
  ],
  "Sorts|Forme gazeuse": [
    "Gaseous Form",
    "1d76ce00ab00e841.webp"
  ],
  "Sorts|Motif hypnotique": [
    "Hypnotic Pattern",
    "c30fc747306a808f.webp"
  ],
  "Sorts|Cercle magique": [
    "Magic Circle",
    "dcd1e86c9f2c6603.webp"
  ],
  "Sorts|Image majeure": [
    "Major Image",
    "da4fe2f82fa2dc7c.webp"
  ],
  "Sorts|Délivrance des malédictions": [
    "Remove Curse",
    "087395205229bb19.webp"
  ],
  "Sorts|Don des langues": [
    "Tongues",
    "590155b596903873.webp"
  ],
  "Sorts|Bannissement": [
    "Banishment",
    "d51c07a4b4766159.webp"
  ],
  "Sorts|Charme-monstre": [
    "Charm Monster",
    "1293dbeda44baa0b.webp"
  ],
  "Sorts|Porte dimensionnelle": [
    "Dimension Door",
    "6398d1d5dcd8a556.webp"
  ],
  "Sorts|Fléau élémentaire": [
    "Elemental Bane",
    "51a412fe876fe397.webp"
  ],
  "Sorts|Terrain hallucinatoire": [
    "Hallucinatory Terrain",
    "6eda4121b36bb9eb.webp"
  ],
  "Sorts|Tueur fantasmagorique": [
    "Phantasmal Killer",
    "6024977f8239f615.webp"
  ],
  "Sorts|Communication à distance": [
    "Sending",
    "590155b596903873.webp"
  ],
  "Capacités|Sorcier : Pacte de la Lame": [
    "Pact of the Blade",
    "c9220ae054bd6f04.webp"
  ],
  "Capacités|Malédiction du Hexblade": [
    "Hexblade's Curse",
    "b7a656debba37f15.webp"
  ],
  "Capacités|Guerrier maudit": [
    "Hex Warrior",
    "aef21c5c827f284b.webp"
  ],
  "Capacités|Magie de pacte": [
    "Pact Magic",
    "bc5bf102c5b79afb.webp"
  ],
  "Capacités|Vision du diable": [
    "Devil's Sight",
    "57d73deba53a1605.webp"
  ],
  "Capacités|Arme de pacte améliorée": [
    "Improved Pact Weapon",
    "69ef0b9edbd20b43.webp"
  ],
  "Capacités|Signe de mauvais augure": [
    "Sign of Ill Omen",
    "4399e14e184795d0.webp"
  ],
  "Capacités|Lame assoiffée": [
    "Thirsting Blade",
    "e9117770a6689b83.png"
  ],
  "Capacités|Spectre maudit": [
    "Accursed Specter",
    "80bf129bbc38e46c.webp"
  ],
  "Capacités|Inspiration bardique": [
    "Bardic Inspiration",
    "ac5a1dd398256b7a.webp"
  ],
  "Capacités|Touche-à-tout": [
    "Jack of All Trades",
    "154007c93a921b3a.webp"
  ],
  "Capacités|Langue d'argent": [
    "Silver Tongue",
    "ea8d19cf1f79ceac.webp"
  ],
  "Capacités|Paroles déstabilisantes": [
    "Unsettling Words",
    "d989672ef9c75886.webp"
  ],
  "Capacités|Magie drow": [
    "Drow Magic",
    "ca15432089c2fbb0.webp"
  ],
  "Capacités|Vision dans le noir": [
    "Darkvision",
    "1a674147f686befa.webp"
  ],
  "Capacités|Ascendance féerique": [
    "Fey Ancestry",
    "648ebfda462fbe64.webp"
  ],
  "Capacités|Lanceur de sorts aguerri": [
    "War Caster",
    "ff2cfd5852146f07.webp"
  ],
  "Capacités|Télékinésiste": [
    "Telekinetic",
    "21a2741e1cb85d54.webp"
  ],
  "Capacités|Touché par les fées": [
    "Fey Touched",
    "f6ca0a0e025bd446.webp"
  ],
  "Capacités|Musicienne formée au Lumenlid": [
    "Lumenlid-Trained Musician",
    "ac5a1dd398256b7a.webp"
  ],
  "Capacités|Loi de l'Équilibre": [
    "Law of Equilibrium",
    "dcd1e86c9f2c6603.webp"
  ],
  "Capacités|Cartographe (niveau 1)": [
    "Cartographer (level 1)",
    "eeb8a13174cb6b56.webp"
  ],
  "Capacités|Cartographe (niveau 2) : Magie cartographique": [
    "Mapping Magic",
    "55a395ff6fcac21d.webp"
  ],
  "Capacités|Cartographe (niveau 3) : Atlas supérieur": [
    "Superior Atlas",
    "e91b1f7b6ff4ca22.webp"
  ],
  "Armes|Requiem de la Reine-Morte": [
    "",
    "1fbb88f921137cb5.png"
  ],
  "Armes|La main du Reliquaire": [
    "",
    "f71dd839ee352428.png"
  ],
  "Armes|Omen, Broken Sky": [
    "",
    "0ec2023829cacda3.png"
  ],
  "Armes|Horizon Brûlée": [
    "",
    "60158500891bc203.png"
  ],
  "Armes|Caput Tauri": [
    "",
    "e42a2ecd33406239.png"
  ],
  "Armes|Balance et Entropie": [
    "",
    "a11961ccd3536ecb.png"
  ],
  "Armes|Scythe de la Lithurgie des Cendres": [
    "",
    "4f4c2f44b899818b.png"
  ],
  "Armes|Satellite du Monde Enseveli": [
    "",
    "3649b40c1a8454dc.png"
  ],
  "Armes|Rapier of the Drowned Corsair": [
    "",
    "139cff743263a830.png"
  ],
  "Équipement|Cuirasse Aurée": [
    "",
    "b8a01d0ad9290d2c.png"
  ],
  "Équipement|Hat of Refuge": [
    "",
    "3b3010863900f73a.png"
  ],
  "Équipement|Pyrrite Bracers": [
    "",
    "0ad9ca4dc91a9a07.png"
  ],
  "Équipement|Collier Anti-Magie": [
    "",
    "6f5a7b6b0b933376.png"
  ],
  "Objets|Potion of Healing": [
    "",
    "1637bda1963debae.png"
  ],
  "Objets|Potion of Regeneration": [
    "",
    "cbe2b54c7e75bb36.png"
  ],
  "Objets|Potion de l'Avant-Poste": [
    "",
    "dd95e7acf9ae939a.png"
  ],
  "Objets|Potion d'Entrées Dramatiques": [
    "",
    "adcd507712847dee.png"
  ],
  "Objets|Soft-Skin Potion": [
    "",
    "f0874e7e8774359a.png"
  ],
  "Objets|Potion de résistance à la chaleur": [
    "",
    "6a68483ac926f5aa.png"
  ],
  "Objets|Poudre de Corail Anesthésiante": [
    "",
    "7aa5c50afc47c1ca.png"
  ],
  "Objets|Bourse à Confettis Dramatiques": [
    "",
    "beec06dc958094d7.webp"
  ],
  "Objets|Interdimensional Chalk": [
    "",
    "b4d8615ddef1952d.png"
  ],
  "Objets|Bandle Scout Mushroom": [
    "",
    "2a02ae7ceb7d49c3.png"
  ],
  "Objets|Glove of Appreciation": [
    "",
    "2d6beb676c50833e.png"
  ],
  "Objets|Water-Breathing Orb": [
    "",
    "dced9bf36ca2ee6e.png"
  ],
  "Objets|Echo de Guédé Nibo": [
    "",
    "e4c97442a89cc67d.png"
  ],
  "Objets|Scry Totem": [
    "",
    "4c7bcd60a38d6fb8.png"
  ],
  "Objets|Magic Mustache": [
    "",
    "14f64ab944b8d244.png"
  ],
  "Objets|Masque Voile-Peste": [
    "",
    "550cb923f27734d3.png"
  ],
  "Objets|Pendentif du petit ronron": [
    "",
    "a1a7a6d42ae00c1d.png"
  ],
  "Objets|Fragment of Avarice's True Name (Flesh)": [
    "",
    "f722a9e3515072cc.png"
  ],
  "Objets|Sovereign Glue": [
    "",
    "7c886561e27403d7.png"
  ],
  "Objets|Botte d'aller faire un tour": [
    "",
    "4e350ce14effdb09.png"
  ],
  "Objets|Cuvée Lathandre": [
    "",
    "893e65812f4c414c.png"
  ],
  "Objets|Bocaux hermétiques de rations": [
    "",
    "4adbfd50883ff9c0.png"
  ],
  "Objets|Carte annotée de la Mer d'Émeraude": [
    "",
    "6f1808d7ce20a0cf.png"
  ],
  "Objets|Chevalière d'Or de Keras Tauroc": [
    "",
    "eca6ea428f79d7c6.png"
  ],
  "Objets|Médaille de Guerre de la Veyra": [
    "",
    "707a6beaf8c66934.webp"
  ],
  "Objets|Masque en papier mâché de Jane": [
    "",
    "9096b46f8925375c.png"
  ],
  "Objets|Masque d'Oni Gris du Tribunal": [
    "",
    "9096b46f8925375c.png"
  ],
  "Objets|Masque d'apparat Noir & Or": [
    "",
    "9096b46f8925375c.png"
  ],
  "Objets|Harnais de salamandre": [
    "",
    "80c6e70cf53ccdd6.png"
  ],
  "Objets|Boussole": [
    "",
    "48914faa6c4b8f32.png"
  ],
  "Objets|Pinceau du faussaire": [
    "",
    "441fa0ccb4333d77.png"
  ],
  "Objets|Bracelet de Cuivre": [
    "",
    "0ad9ca4dc91a9a07.png"
  ],
  "Objets|Miroir en acier poli": [
    "",
    "ac4d2e20ea403166.png"
  ],
  "Objets|Thieves' Tools": [
    "",
    "508ea31a783238e9.png"
  ],
  "Objets|Rope, Hempen (50 feet)": [
    "",
    "52f6a29f37b8ad45.png"
  ],
  "Objets|Tent": [
    "",
    "d9ea880a8f44694b.png"
  ],
  "Objets|Bedroll": [
    "",
    "c5f2ca2fc2adc3c4.webp"
  ],
  "Objets|Mess Kit": [
    "",
    "fc0c94c5920581bc.png"
  ],
  "Objets|Waterskin": [
    "",
    "646c01ab054167a9.png"
  ],
  "Objets|Soap": [
    "",
    "5973c2c7ba6196d7.png"
  ],
  "Objets|Perfume (vial)": [
    "",
    "cbe2b54c7e75bb36.png"
  ],
  "Sorts|Lame retentissante": [
    "Booming Blade",
    "e063594de3b3d4e8.webp"
  ],
  "Sorts|Rafale": [
    "Gust",
    "7b45672678658669.webp"
  ],
  "Sorts|Projectile magique": [
    "Magic Missile",
    "0fae14326407d190.webp"
  ],
  "Sorts|Shadow Double": [
    "",
    "d0cfea000bcca4bb.webp"
  ],
  "Sorts|Aspersion acide": [
    "Acid Splash",
    "036b621c8536aa88.webp"
  ],
  "Sorts|Contrôle des flammes": [
    "Control Flames",
    "30c8320069a65f7f.webp"
  ],
  "Sorts|Élémentalisme": [
    "Elementalism",
    "8462a162aef11fde.webp"
  ],
  "Sorts|Trait de feu": [
    "Fire Bolt",
    "9a5d562b445e320f.webp"
  ],
  "Sorts|Façonnage de la terre": [
    "Mold Earth",
    "299500ddf153b29f.webp"
  ],
  "Sorts|Rayon de givre": [
    "Ray of Frost",
    "19d04eba854836d9.webp"
  ],
  "Sorts|Façonnage de l'eau": [
    "Shape Water",
    "48dd5c6608420c7b.webp"
  ],
  "Sorts|Poigne électrique": [
    "Shocking Grasp",
    "11aecdb9267aead0.webp"
  ],
  "Sorts|Absorption des éléments": [
    "Absorb Elements",
    "ec6dc775f4e62093.webp"
  ],
  "Sorts|Alarme": [
    "Alarm",
    "daf23498d939ac18.webp"
  ],
  "Sorts|Mains brûlantes": [
    "Burning Hands",
    "30c8320069a65f7f.webp"
  ],
  "Sorts|Catapulte": [
    "Catapult",
    "21a2741e1cb85d54.webp"
  ],
  "Sorts|Orbe chromatique": [
    "Chromatic Orb",
    "8e9f406708428fd6.webp"
  ],
  "Sorts|Simulacre de vie": [
    "False Life",
    "c3dcf0643f5e0e9f.webp"
  ],
  "Sorts|Appel de familier": [
    "Find Familiar",
    "d32a630437f5f567.webp"
  ],
  "Sorts|Nappe de brouillard": [
    "Fog Cloud",
    "e20d8bd37c10c003.webp"
  ],
  "Sorts|Graisse": [
    "Grease",
    "29b6cf03cbdb6739.webp"
  ],
  "Sorts|Couteau de glace": [
    "Ice Knife",
    "ca541a4f8c8c2cc6.webp"
  ],
  "Sorts|Saut": [
    "Jump",
    "10ed2663c6b46c2c.webp"
  ],
  "Sorts|Armure du mage": [
    "Mage Armor",
    "d4424428b7ceb943.webp"
  ],
  "Sorts|Rayon empoisonné": [
    "Ray of Sickness",
    "a08ee20761b46b20.webp"
  ],
  "Sorts|Disque flottant de Tenser": [
    "Tenser's Floating Disk",
    "a95be1ba12f5ffb5.webp"
  ],
  "Sorts|Brûlure d'Aganazzar": [
    "Aganazzar's Scorcher",
    "947baac70405f86c.webp"
  ],
  "Sorts|Verrou magique": [
    "Arcane Lock",
    "b19b3a62f428b1fd.webp"
  ],
  "Sorts|Augure": [
    "Augury",
    "521ae622053e671a.webp"
  ],
  "Sorts|Flamme éternelle": [
    "Continual Flame",
    "9a5d562b445e320f.webp"
  ],
  "Sorts|Vision dans le noir": [
    "Darkvision",
    "125689b09f3075d5.webp"
  ],
  "Sorts|Souffle du dragon": [
    "Dragon's Breath",
    "42f90824af072c0e.webp"
  ],
  "Sorts|Diable de poussière": [
    "Dust Devil",
    "bc43c249bad7e18a.webp"
  ],
  "Sorts|Sphère de feu": [
    "Flaming Sphere",
    "e99b4115ac3e88c0.webp"
  ],
  "Sorts|Repos paisible": [
    "Gentle Repose",
    "2c3482eba0e8daec.webp"
  ],
  "Sorts|Bourrasque": [
    "Gust of Wind",
    "7b45672678658669.webp"
  ],
  "Sorts|Lévitation": [
    "Levitate",
    "a95be1ba12f5ffb5.webp"
  ],
  "Sorts|Arme magique": [
    "Magic Weapon",
    "1a7e480fb3ea555d.webp"
  ],
  "Sorts|Poigne de terre de Maximilien": [
    "Maximilian's Earthen Grasp",
    "08aebf903944162c.webp"
  ],
  "Sorts|Flèche acide de Melf": [
    "Melf's Acid Arrow",
    "cb8ccc5cdfcfecd3.webp"
  ],
  "Sorts|Aura magique de Nystul": [
    "Nystul's Magic Aura",
    "55a395ff6fcac21d.webp"
  ],
  "Sorts|Corde enchantée": [
    "Rope Trick",
    "6398d1d5dcd8a556.webp"
  ],
  "Sorts|Rayon ardent": [
    "Scorching Ray",
    "947baac70405f86c.webp"
  ],
  "Sorts|Nuée de boules de neige de Snilloc": [
    "Snilloc's Snowball Swarm",
    "c085836a7ca8f06b.webp"
  ],
  "Sorts|Toile d'araignée": [
    "Web",
    "fdc04b5a8e537c86.webp"
  ],
  "Capacités|Attaque sournoise": [
    "Sneak Attack",
    "785e9abc88cefc32.webp"
  ],
  "Capacités|Frappe sournoise": [
    "Cunning Strike",
    "46ca98e5bfe5bb6b.webp"
  ],
  "Capacités|Action rusée": [
    "Cunning Action",
    "d2953a63d66666c2.webp"
  ],
  "Capacités|Visée stable": [
    "Steady Aim",
    "e966614ef286a10b.webp"
  ],
  "Capacités|Esquive instinctive": [
    "Uncanny Dodge",
    "dfd631ae2ca33e08.webp"
  ],
  "Capacités|Dérobade": [
    "Evasion",
    "4781162be8711a16.webp"
  ],
  "Capacités|Talent fiable": [
    "Reliable Talent",
    "811714efff365158.webp"
  ],
  "Capacités|Expertise": [
    "Expertise",
    "a83cdc1196508f07.webp"
  ],
  "Capacités|Frappe sournoise améliorée": [
    "Improved Cunning Strike",
    "785e9abc88cefc32.webp"
  ],
  "Capacités|Maîtrise des armes": [
    "Weapon Mastery",
    "ddec1971f8011ce8.webp"
  ],
  "Capacités|Magie de la Main du mage": [
    "Mage Hand Legerdemain",
    "2daa48417cc8302a.webp"
  ],
  "Capacités|Embuscade magique": [
    "Magical Ambush",
    "743ab28128a4f94f.webp"
  ],
  "Capacités|Argot des voleurs": [
    "Thieves' Cant",
    "9a7519879744d338.webp"
  ],
  "Capacités|Touché par l'ombre": [
    "Shadow Touched",
    "1dfcdaf6bd171674.webp"
  ],
  "Capacités|Alerte": [
    "Alert",
    "c19a52f7708729de.webp"
  ],
  "Capacités|Polyvalence": [
    "Skill Versatility",
    "a83cdc1196508f07.webp"
  ],
  "Armes|Arc des Scories": [
    "",
    "3a6aabb46208ff77.png"
  ],
  "Armes|Croc du Gentleman": [
    "",
    "1fbb88f921137cb5.png"
  ],
  "Armes|Ruin, Hollow Reign": [
    "",
    "0ec2023829cacda3.png"
  ],
  "Armes|Flame Tongue Dagger": [
    "",
    "203de6a930fea36c.png"
  ],
  "Armes|Dagger of Venom": [
    "",
    "3666abf6fc22ed83.png"
  ],
  "Armes|Dagger of Absorption": [
    "",
    "dd7c012840f5c041.png"
  ],
  "Armes|Attaque à mains nues": [
    "",
    "950edd45603f1916.webp"
  ],
  "Armes|Attaque sournoise": [
    "",
    "785e9abc88cefc32.webp"
  ],
  "Équipement|Shadow-Cat Armor": [
    "",
    "7eb6e7913125bc02.png"
  ],
  "Équipement|Lathander's Relic": [
    "",
    "f3591781244a929e.png"
  ],
  "Équipement|Chaîne du Serpent de Fer": [
    "",
    "481a885619cc3692.png"
  ],
  "Équipement|Flèches Brasier": [
    "",
    "977eaee963df2368.png"
  ],
  "Équipement|Pickpocket l'Impératrice": [
    "",
    "88d125be25cd8751.png"
  ],
  "Objets|Potion of Flying": [
    "",
    "0a00704f0c52653e.png"
  ],
  "Objets|Potion de Reptation": [
    "",
    "869a5f2fb149e010.png"
  ],
  "Objets|Parchemin d'Invisibilité Supérieure": [
    "",
    "fa0b97e21f731e9d.png"
  ],
  "Objets|Parchemin de dissipation de la magie": [
    "",
    "fd4768d071974dbe.png"
  ],
  "Objets|Parchemin de restauration mineur": [
    "",
    "a82c85dcccbcf7e3.png"
  ],
  "Objets|Grimoire de Glyphe de Garde": [
    "",
    "b25fc354fd3b0554.png"
  ],
  "Objets|Sceau de silence portatif": [
    "",
    "2e6c8ef3d7b7f44c.png"
  ],
  "Objets|Pickpocket l'Impératrice": [
    "",
    "88d125be25cd8751.png"
  ],
  "Objets|Chaîne du Serpent de Fer": [
    "",
    "481a885619cc3692.png"
  ],
  "Objets|L'Étreinte de la Veuve": [
    "",
    "93b0fe06c3cfd3f1.webp"
  ],
  "Objets|Sending Stones": [
    "",
    "31760abfa4a38d8e.png"
  ],
  "Objets|Flèches Brasier": [
    "",
    "977eaee963df2368.png"
  ],
  "Objets|Arrows": [
    "",
    "ece6bd20ef780553.png"
  ],
  "Objets|Charge de Brèche Alchimique": [
    "",
    "4865450116c23094.png"
  ],
  "Objets|Orbe de Vision Distante": [
    "",
    "50123ccd3139698c.png"
  ],
  "Objets|Huile d'anguille électrique": [
    "",
    "7c886561e27403d7.png"
  ],
  "Objets|Huile de Scorpion Noir": [
    "",
    "209165fbdc36029c.png"
  ],
  "Objets|Bag of Holding": [
    "",
    "dc11bd0f3cc3b819.webp"
  ],
  "Objets|Fragment of Avarice's True Name (Blasphemy)": [
    "",
    "f722a9e3515072cc.png"
  ],
  "Objets|Boussole des Écumes": [
    "",
    "6f1808d7ce20a0cf.png"
  ],
  "Objets|Herbe de faille séchée": [
    "",
    "fea044cea6331c5f.png"
  ],
  "Objets|Lanterne des Profondeurs": [
    "",
    "81c8bc0d54b0c6d3.png"
  ],
  "Objets|Poudre de Diamant": [
    "",
    "3124634f80ace62a.png"
  ],
  "Objets|Potion jaune étrange": [
    "",
    "edc74235d43cf6ee.png"
  ],
  "Objets|Deuil-de-Mai": [
    "",
    "fea044cea6331c5f.png"
  ],
  "Objets|Répulsif d'insecte": [
    "",
    "940f9be96336128c.png"
  ],
  "Objets|Dé pipé": [
    "",
    "4df962827ae731c4.png"
  ],
  "Objets|Dé en os de poisson": [
    "",
    "c7a4ee46b8490708.png"
  ],
  "Objets|Jeu de 54 cartes usé": [
    "",
    "5d6730b22f53b14b.png"
  ],
  "Objets|Gemme rouge grenat": [
    "",
    "2b46a16c2bc5a9f5.png"
  ],
  "Objets|Statuette en jade": [
    "",
    "4c7bcd60a38d6fb8.png"
  ],
  "Objets|Plume de Roc": [
    "",
    "c4d5473703ad08b8.png"
  ],
  "Objets|Broche en or clan Anadori": [
    "",
    "99ac7889d4ef7d27.webp"
  ],
  "Objets|Clochette de seuil": [
    "",
    "f104ed01eba651f0.png"
  ],
  "Objets|Cape huilée": [
    "",
    "b12fa3d2339a2b19.png"
  ],
  "Objets|Bandes de cuir de réparation": [
    "",
    "01374d8323352c09.png"
  ],
  "Objets|Hache étrange": [
    "",
    "d99817e37d794e8a.png"
  ],
  "Objets|Veste Peau de Soleil": [
    "",
    "a09c50420da1a81f.png"
  ],
  "Objets|Masque coupe-sable": [
    "",
    "9096b46f8925375c.png"
  ],
  "Objets|Masque pourri de Philippa": [
    "",
    "9096b46f8925375c.png"
  ],
  "Objets|Uniforme de cérémonie Ordre de la Racine": [
    "",
    "01caae4e6c9f7881.png"
  ],
  "Objets|Armure légère de cérémonie à motifs d'écorce": [
    "",
    "9472b00ba6e876c5.png"
  ],
  "Objets|Symbole de culte en pierre gravée": [
    "",
    "6643e5c63bdde78c.png"
  ],
  "Objets|Grappling Hook": [
    "",
    "52f6a29f37b8ad45.png"
  ],
  "Objets|Torch": [
    "",
    "44ed8bb345fccd78.png"
  ],
  "Objets|Tente 2 places": [
    "",
    "4adbfd50883ff9c0.png"
  ],
  "Sorts|Assistance": [
    "Guidance",
    "521ae622053e671a.webp"
  ],
  "Sorts|Druidisme": [
    "Druidcraft",
    "99712e6b1fa30d45.webp"
  ],
  "Sorts|Création ou destruction d'eau": [
    "Create or Destroy Water",
    "48dd5c6608420c7b.webp"
  ],
  "Sorts|Détection du poison et des maladies": [
    "Detect Poison and Disease",
    "a08ee20761b46b20.webp"
  ],
  "Sorts|Enchevêtrement": [
    "Entangle",
    "abd63a2ec926ed64.webp"
  ],
  "Sorts|Baies nourricières": [
    "Goodberry",
    "1433b11ba314d4a8.webp"
  ],
  "Sorts|Purification de nourriture et d'eau": [
    "Purify Food and Drink",
    "1433b11ba314d4a8.webp"
  ],
  "Sorts|Passage sans trace": [
    "Pass without Trace",
    "f76f61f2dd420545.webp"
  ],
  "Sorts|Peau d'écorce": [
    "Barkskin",
    "a06e05ff81e4bb34.webp"
  ],
  "Sorts|Sens animal": [
    "Beast Sense",
    "7dfcc8f059b96771.webp"
  ],
  "Sorts|Détection des pièges": [
    "Find Traps",
    "c52560ab45d7f86b.webp"
  ],
  "Sorts|Lame de feu": [
    "Flame Blade",
    "2a242155c482f839.webp"
  ],
  "Sorts|Rayon de lune": [
    "Moonbeam",
    "bbd9540ecf5ab0b8.webp"
  ],
  "Sorts|Protection contre le poison": [
    "Protection from Poison",
    "7a5e15ee7be6573c.webp"
  ],
  "Sorts|Croissance d'épines": [
    "Spike Growth",
    "720e1a88b373cd74.webp"
  ],
  "Sorts|Convocation de bête": [
    "Summon Beast",
    "4e1a9da4bdcddc2d.webp"
  ],
  "Sorts|Appel de la foudre": [
    "Call Lightning",
    "e4ecc70ceeec3b72.webp"
  ],
  "Sorts|Invocation d'animaux": [
    "Conjure Animals",
    "4e1a9da4bdcddc2d.webp"
  ],
  "Sorts|Retour à la vie": [
    "Revivify",
    "2bdc32c74469c075.webp"
  ],
  "Sorts|Boule de feu": [
    "Fireball",
    "a8c2eee1966489dd.webp"
  ],
  "Sorts|Mot de guérison de groupe": [
    "Mass Healing Word",
    "d560d4f97b11fb45.webp"
  ],
  "Sorts|Aura de vitalité": [
    "Aura of Vitality",
    "24dbe44bf92d5a7d.webp"
  ],
  "Sorts|Lumière du jour": [
    "Daylight",
    "a7c2784e97cb054d.webp"
  ],
  "Sorts|Arme élémentaire": [
    "Elemental Weapon",
    "0cac0bc65f60991c.webp"
  ],
  "Sorts|Mort simulée": [
    "Feign Death",
    "c7e94795b4abc531.webp"
  ],
  "Sorts|Fusion dans la pierre": [
    "Meld into Stone",
    "b6ff7e87120113b1.webp"
  ],
  "Sorts|Croissance végétale": [
    "Plant Growth",
    "99712e6b1fa30d45.webp"
  ],
  "Sorts|Protection contre l'énergie": [
    "Protection from Energy",
    "7cc2155fa2635ac4.webp"
  ],
  "Sorts|Tempête de neige": [
    "Sleet Storm",
    "12ba9084b9a02e1d.webp"
  ],
  "Sorts|Communication avec les plantes": [
    "Speak with Plants",
    "99712e6b1fa30d45.webp"
  ],
  "Sorts|Convocation de fée": [
    "Summon Fey",
    "79f050b17bb1542e.webp"
  ],
  "Sorts|Respiration aquatique": [
    "Water Breathing",
    "0503478ff8604e64.webp"
  ],
  "Sorts|Marche sur l'onde": [
    "Water Walk",
    "0503478ff8604e64.webp"
  ],
  "Sorts|Mur de vent": [
    "Wind Wall",
    "7b45672678658669.webp"
  ],
  "Sorts|Métamorphose": [
    "Polymorph",
    "d3a23d0a81d9f95e.webp"
  ],
  "Sorts|Confusion": [
    "Confusion",
    "13c939ecf0fddfe9.webp"
  ],
  "Sorts|Invocation d'élémentaires mineurs": [
    "Conjure Minor Elementals",
    "bc3064a56e9e18ca.webp"
  ],
  "Sorts|Invocation d'êtres sylvestres": [
    "Conjure Woodland Beings",
    "6597b26fd0ea34e4.webp"
  ],
  "Sorts|Contrôle de l'eau": [
    "Control Water",
    "48dd5c6608420c7b.webp"
  ],
  "Sorts|Divination": [
    "Divination",
    "521ae622053e671a.webp"
  ],
  "Sorts|Domination de bête": [
    "Dominate Beast",
    "7dfcc8f059b96771.webp"
  ],
  "Sorts|Bouclier de feu": [
    "Fire Shield",
    "4ba533fc8f2b25c4.webp"
  ],
  "Sorts|Fontaine de clair de lune": [
    "Fount of Moonlight",
    "bbd9540ecf5ab0b8.webp"
  ],
  "Sorts|Liberté de mouvement": [
    "Freedom of Movement",
    "cb711c59ded8072d.webp"
  ],
  "Sorts|Insecte géant": [
    "Giant Insect",
    "71317c93e5630493.webp"
  ],
  "Sorts|Liane avide": [
    "Grasping Vine",
    "15491d463341935f.webp"
  ],
  "Sorts|Tempête de grêle": [
    "Ice Storm",
    "c085836a7ca8f06b.webp"
  ],
  "Sorts|Localisation de créature": [
    "Locate Creature",
    "55a395ff6fcac21d.webp"
  ],
  "Sorts|Façonnage de la pierre": [
    "Stone Shape",
    "299500ddf153b29f.webp"
  ],
  "Sorts|Peau de pierre": [
    "Stoneskin",
    "b6ff7e87120113b1.webp"
  ],
  "Sorts|Convocation d'élémentaire": [
    "Summon Elemental",
    "cad5da5cec76b655.webp"
  ],
  "Sorts|Mur de feu": [
    "Wall of Fire",
    "b0066db45c4ae3c5.webp"
  ],
  "Sorts|Voyage par les arbres": [
    "Tree Stride",
    "e60b889ccf1e02c3.webp"
  ],
  "Sorts|Colonne de flamme": [
    "Flame Strike",
    "340783158f5243e6.webp"
  ],
  "Sorts|Restauration supérieure": [
    "Greater Restoration",
    "2282e88b97a41a8f.webp"
  ],
  "Sorts|Quête": [
    "Geas",
    "67b1d7d22b0d4bbf.webp"
  ],
  "Sorts|Scrutation": [
    "Scrying",
    "c19a52f7708729de.webp"
  ],
  "Sorts|Barrière antivie": [
    "Antilife Shell",
    "ae5af07cc59b69f2.webp"
  ],
  "Sorts|Éveil": [
    "Awaken",
    "5b51b435e81d1afb.webp"
  ],
  "Sorts|Communion avec la nature": [
    "Commune with Nature",
    "99712e6b1fa30d45.webp"
  ],
  "Sorts|Cône de froid": [
    "Cone of Cold",
    "2e37c9517556b499.webp"
  ],
  "Sorts|Invocation d'élémentaire": [
    "Conjure Elemental",
    "cad5da5cec76b655.webp"
  ],
  "Sorts|Contagion": [
    "Contagion",
    "dbe8dfe98f74a71f.webp"
  ],
  "Sorts|Fléau d'insectes": [
    "Insect Plague",
    "71317c93e5630493.webp"
  ],
  "Sorts|Soins de groupe": [
    "Mass Cure Wounds",
    "24dbe44bf92d5a7d.webp"
  ],
  "Sorts|Contrat planaire": [
    "Planar Binding",
    "4de73e1bdb2a070b.webp"
  ],
  "Sorts|Réincarnation": [
    "Reincarnate",
    "2bdc32c74469c075.webp"
  ],
  "Sorts|Mur de pierre": [
    "Wall of Stone",
    "299500ddf153b29f.webp"
  ],
  "Sorts|Guérison": [
    "Heal",
    "9ab3bfe7768cc600.webp"
  ],
  "Sorts|Invocation de Miren": [
    "Conjure Fey",
    "c776728c082c439f.webp"
  ],
  "Sorts|Orientation": [
    "Find the Path",
    "521ae622053e671a.webp"
  ],
  "Sorts|Pétrification": [
    "Flesh to Stone",
    "f946cd06a0ecfe77.webp"
  ],
  "Sorts|Festin des héros": [
    "Heroes' Feast",
    "031da957837f20bb.webp"
  ],
  "Sorts|Glissement de terrain": [
    "Move Earth",
    "299500ddf153b29f.webp"
  ],
  "Sorts|Rayon de soleil": [
    "Sunbeam",
    "6c0cdc887b06dc47.webp"
  ],
  "Sorts|Voyage par les plantes": [
    "Transport via Plants",
    "e60b889ccf1e02c3.webp"
  ],
  "Sorts|Mur d'épines": [
    "Wall of Thorns",
    "711dc08c29ece2c4.webp"
  ],
  "Sorts|Marche sur le vent": [
    "Wind Walk",
    "0503478ff8604e64.webp"
  ],
  "Sorts|Création de flammes": [
    "Produce Flame",
    "bccd69248c1298ad.webp"
  ],
  "Sorts|Résistance": [
    "Resistance",
    "ff0f77ba3d3e7999.webp"
  ],
  "Sorts|Gourdin magique": [
    "Shillelagh",
    "4d1a79207750c4de.webp"
  ],
  "Sorts|Stabilisation": [
    "Spare the Dying",
    "2c3482eba0e8daec.webp"
  ],
  "Sorts|Lien bestial": [
    "Beast Bond",
    "323d5aa72b0199d5.webp"
  ],
  "Sorts|Cérémonie": [
    "Ceremony",
    "dcd1e86c9f2c6603.webp"
  ],
  "Sorts|Éruption de terre": [
    "Erupting Earth",
    "299500ddf153b29f.webp"
  ],
  "Sorts|Flèches enflammées": [
    "Flame Arrows",
    "2ad5bf673d43662a.webp"
  ],
  "Sorts|Raz-de-marée": [
    "Tidal Wave",
    "28e41ea453b8b9f9.webp"
  ],
  "Sorts|Mur d'eau": [
    "Wall of Water",
    "2cbc307429112182.webp"
  ],
  "Sorts|Sphère aqueuse": [
    "Watery Sphere",
    "efa95cfc82ab7faf.webp"
  ],
  "Sorts|Contrôle des vents": [
    "Control Winds",
    "0503478ff8604e64.webp"
  ],
  "Sorts|Liberté des vents": [
    "Freedom of the Winds",
    "0503478ff8604e64.webp"
  ],
  "Sorts|Maelström": [
    "Maelstrom",
    "5677ef34ea1d075c.webp"
  ],
  "Sorts|Transmutation de la roche": [
    "Transmute Rock",
    "b6ff7e87120113b1.webp"
  ],
  "Sorts|Os de la terre": [
    "Bones of the Earth",
    "1a3a6d848e9cc582.webp"
  ],
  "Sorts|Investiture de flammes": [
    "Investiture of Flame",
    "403d18d060effce5.webp"
  ],
  "Sorts|Investiture de glace": [
    "Investiture of Ice",
    "cfeeae47fb4e87a8.webp"
  ],
  "Sorts|Investiture de pierre": [
    "Investiture of Stone",
    "f1a9d62d39e49b03.webp"
  ],
  "Sorts|Investiture de vent": [
    "Investiture of Wind",
    "3b9a87a5e532a9c2.webp"
  ],
  "Sorts|Protection primordiale": [
    "Primordial Ward",
    "3ad562c81a929d6a.webp"
  ],
  "Capacités|Forme sauvage": [
    "Wild Shape",
    "4280350ed85ca164.webp"
  ],
  "Capacités|Compagnon sauvage": [
    "Wild Companion",
    "bbe75809398d922d.webp"
  ],
  "Capacités|Résurgence sauvage": [
    "Wild Resurgence",
    "2886d8f344f0bad9.webp"
  ],
  "Capacités|Fureur élémentaire": [
    "Elemental Fury",
    "8462a162aef11fde.webp"
  ],
  "Capacités|Ordre primordial : Magicien": [
    "Primal Order: Magician",
    "521ae622053e671a.webp"
  ],
  "Capacités|Druidique": [
    "Druidic",
    "99712e6b1fa30d45.webp"
  ],
  "Capacités|Cercle de la Chouette": [
    "Circle of Owl",
    "e5454aa2c6617e25.webp"
  ],
  "Capacités|Yeux de chouette": [
    "Owl's Eyes",
    "1a674147f686befa.webp"
  ],
  "Capacités|Murmures du lien": [
    "Whispers of the Bond",
    "7dbfdbe4618a4b31.webp"
  ],
  "Capacités|Hikari, l'Esprit éveillé": [
    "Hikari, the Waking Spirit",
    "8922e3959f57af54.webp"
  ],
  "Capacités|Seiran, l'Esprit enveloppant": [
    "Seiran, the Enfolding Spirit",
    "75b5caf685f4aae0.webp"
  ],
  "Capacités|Lignée des elfes des bois": [
    "Wood Elf Lineage",
    "08d4e6261b2f56c7.webp"
  ],
  "Capacités|Sens aiguisés": [
    "Keen Senses",
    "c19a52f7708729de.webp"
  ],
  "Capacités|Transe": [
    "Trance",
    "1aa50b5454f92edd.webp"
  ],
  "Capacités|Observateur": [
    "Observant",
    "c52560ab45d7f86b.webp"
  ],
  "Armes|Fukuro Kaen": [
    "",
    "6751cc510450a4c4.png"
  ],
  "Armes|Dague d'Honnêteté": [
    "",
    "a11961ccd3536ecb.png"
  ],
  "Armes|Bâton de l'Assistant": [
    "",
    "823a2d82d2ca59fa.png"
  ],
  "Équipement|Delegate's Plumage": [
    "",
    "0047910643e6b85f.png"
  ],
  "Équipement|Shield, +1": [
    "",
    "3fbf4cabd9c7621e.png"
  ],
  "Équipement|Pierres de communication": [
    "",
    "31760abfa4a38d8e.png"
  ],
  "Objets|Potion of Healing (Greater)": [
    "",
    "ff8565e384a4dddf.png"
  ],
  "Objets|Potion of Poison": [
    "",
    "f4ab80b304118d6c.png"
  ],
  "Objets|Carte au trésor de Fennick": [
    "",
    "6f1808d7ce20a0cf.png"
  ],
  "Objets|Carte des chemins de contrebandiers": [
    "",
    "137195aac2c1502f.png"
  ],
  "Objets|Fiole de Terre Natale": [
    "",
    "ae795083f3db5ba1.png"
  ],
  "Objets|Sifflet d'Os": [
    "",
    "9317a112495f1a29.png"
  ],
  "Objets|Hooded Lantern": [
    "",
    "81c8bc0d54b0c6d3.png"
  ],
  "Objets|Rations": [
    "",
    "4adbfd50883ff9c0.png"
  ],
  "Objets|Disguise Kit": [
    "",
    "14f64ab944b8d244.png"
  ],
  "Objets|Fine Clothes": [
    "",
    "a09c50420da1a81f.png"
  ],
  "Objets|Spyglass": [
    "",
    "fbc714bfea5fc55a.png"
  ]
}
    const clean = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
    const lookup=new Map(), gear=['Armes','Équipement','Objets'], all=['Sorts','Capacités',...gear]
    const categories={s:['Sorts'],f:['Capacités'],w:gear,i:['Objets','Équipement','Armes']}
    for(const [key,[en]] of Object.entries(entries)){
      const [cat,name]=key.split('|')
      if(en)lookup.set(cat+'|'+clean(en),key)
      lookup.set(cat+'|'+clean(name),key)
    }
    for(const [a,b] of [['Inspiration bardique (d6)','Inspiration bardique'],["Malédiction d'Hexblade",'Malédiction du Hexblade'],["Jauge d'âme (Hikari)","Hikari, l'Esprit éveillé"]])lookup.set('Capacités|'+clean(a),'Capacités|'+b)
    function identify(name,type){
      const n=clean(name)
      for(const cat of categories[type]||all){
        const k=lookup.get(cat+'|'+n)
        if(k)return k
      }
      // New inventory names can reuse an existing family illustration.
      if(type==='i'||type==='w'){
        const family=[[/^(potion|elixir)/,'Potion of Healing'],[/^(dagger|dague)/,"Dague d'Honnêteté"],[/^(staff|baton)/,'Fukuro Kaen'],[/^(scroll|parchemin)/,"Parchemin de dissipation de la magie"],[/^(shield|bouclier)/,'Shield, +1'],[/^(arrows|fleches)/,'Arrows']]
        const match=family.find(([rx])=>rx.test(n))
        if(match)for(const cat of gear){const k=lookup.get(cat+'|'+clean(match[1]));if(k)return k}
      }
    }
    const philippaArt = {
    "Sorts|Acceptation": "philippa-acceptation.png",
    "Sorts|Clémence du Seuil": "philippa-clemenceduseuil.png",
    "Sorts|Déni par la Garde": "philippa-deniparlagarde.png",
    "Sorts|Effondrement du Monde": "philippa-effondrementdumonde.png",
    "Sorts|Équilibre Forcé": "philippa-equilibreforce.png",
    "Sorts|Gravité Funèbre": "philippa-gravitefunebre.png",
    "Sorts|Mémoire de la Chair": "philippa-memoiredelachair.png",
    "Sorts|Poids de l'Éternité": "philippa-poidsdeleternite.png",
    "Sorts|Procession de la Tombe": "philippa-processiondelatombe.png",
    "Sorts|Veil Shield, Quiet Passing": "philippa-veilshieldquietpassing.png",
    "Sorts|Zone de vérité": "philippa-zonedeverite.png"
}
    function art(k){
      if(!k)return
      const img=new Image()
      img.alt='';img.className='lex-art'+(gear.includes(k.split('|')[0])?' gear':'')
      img.dataset.lexKey=k
      img.onerror=()=>img.remove()
      img.src='img/vignettes/'+((view.char==='philippa' && philippaArt[k]) || entries[k][1])
      return img
    }
    return function decorate(container,source){
      for(const select of container.querySelectorAll('.compact-actions select.lp-pool')){
        const label=document.createElement('span')
        label.className='level5'
        label.setAttribute('aria-hidden','true')
        function syncLabel(){label.textContent=select.selectedOptions[0]?.textContent.split(' / ')[0].replace('Ressource','Ress.')||''}
        syncLabel()
        select.addEventListener('change',syncLabel)
        select.after(label)
      }
      const tooltip=container.matches('.lp-tip')
      if(!tooltip)for(const h of container.querySelectorAll('.lp-spellplain .lp-sname, .compact-spell')){
        const name=h.querySelector('.lp-cardtitle b')?.textContent
        const type=(h.dataset.tip||h.closest('[data-tip]')?.dataset.tip||'').split('|')[0]
        const img=art(identify(name,type))
        if(!img)continue
        const tags=[...h.querySelectorAll('.lp-cardtype>span')].filter(el=>el.childElementCount||el.textContent.trim())
        const reserve=h.closest('.lp-itemcard')?25:tags.reduce((a,t)=>a+(t.querySelector('.lp-casttime')?49:19),2)
        h.style.setProperty('--space',reserve+'px');h.prepend(img)
      }
      for(const d of tooltip?[container]:container.querySelectorAll('.lp-pop')){
        const title=d.querySelector('h3')
        if(!title||title.parentElement!==d)continue
        const type=tooltip?source?.dataset.tip?.split('|')[0]:view.popsp?'s':view.popdetail?.split('|')[0]
        const key=source?.querySelector('.lex-art')?.dataset.lexKey
        const img=art(key||identify(title.textContent,type))
        if(img)title.before(img)
      }
    }
  })()

  function showTip(el) {
    const t = document.querySelector('body > .lp-tip') || root.querySelector('.lp-tip'); if (!t) return; const h = tipHtml(el.dataset.tip,null,true); if (!h) return hideTip();
    t.innerHTML = h; decorateCards(t,el); t.classList.add('on'); if(t.parentNode!==document.body)document.body.appendChild(t);
    const r = el.getBoundingClientRect(), tw = t.offsetWidth, th = t.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    let x = Math.min(Math.max(8, r.left), vw - tw - 8), y = r.bottom + 8; if (y + th > vh - 8) y = Math.max(8, r.top - th - 8);
    if(t.querySelector('.sort-infos')&&y<r.bottom&&y+th>r.top){
      if(r.right+tw+16<=vw)x=r.right+8
      else if(r.left>=tw+16)x=r.left-tw-8
      y=Math.max(8,Math.min(vh-th-8,r.top+(r.height-th)/2))
    }
    t.style.left = x + 'px'; t.style.top = y + 'px';
  }
  let tipTimer = null;
  function hideTip() { clearTimeout(tipTimer); const t = document.querySelector('body > .lp-tip') || (root && root.querySelector('.lp-tip')); if (t) t.classList.remove('on'); }
  function popupX() {
    const c = view.char && cfgOf(view.char); if (!c&&!view.popdetail) return '';
    let body = '';
    if (view.popsp&&c) { const sp = c.spells.find(x => x.n === view.popsp); if (sp) body = spellBody(c, sp, S(c.id)); }
    else if (view.popdetail) body = tipHtml(view.popdetail);
    else if (view.poppw) { const w = c.weapons.find(x => x.n === view.poppw[0]), o = w && w.pw[view.poppw[1]]; if (o) body = `<h3>${esc(o.n)}</h3><p class="lp-pm">${ico(typeOfPw(o.a))} ${esc(typeOfPw(o.a))}<i class="gap"></i>${esc(w.n)}</p><p>${nl(dcify(c, o.d))}</p>`; }
    if (!body) return '';
    return `<div class="lp-ov" data-act="kwx"><div class="lp-pop" role="dialog" aria-modal="true"><button type="button" class="lp-px" data-act="kwx" aria-label="Fermer">×</button>${body}</div></div>`;
  }
  const rollBanner = () => view.roll && view.roll.char === view.char ? `<div class="lp-rollb" role="status"><div class="n">${esc(view.roll.big)}</div><div class="t"><b>${esc(view.roll.title)}</b>${view.roll.lines.map(l => `<span>${esc(l)}</span>`).join('')}</div><button type="button" data-act="rollx" aria-label="Fermer">×</button></div>` : '';

  /* ---------- etat ---------- */
  function fresh(c) { return { hp: c.hp, tmp: 0, slots: {}, pact: 0, res: {}, gold: 0, conc: null, prep: null, eq: null, items: [], used: {}, rev: 0, form: null }; }
  function norm(c, s) {
    const o = Object.assign(fresh(c), s || {});
    o.slots = o.slots || {}; o.res = o.res || {}; o.used = o.used || {}; if (!Array.isArray(o.items)) o.items = [];
    if (!Array.isArray(o.eq)) o.eq = (c.eqDefault || []).slice();
    const lsn = c.spells.filter(x => x.lst).map(x => x.n);
    if (!o.gv) { const old = Array.isArray(s && s.prep) ? s.prep : []; o.prep = c.spells.filter(x => x.lst && x.pre).map(x => x.n).concat(old.filter(n => lsn.includes(n))); o.prep = o.prep.filter((n, i, a) => a.indexOf(n) === i); o.gv = 150; }
    if (!Array.isArray(o.prep)) o.prep = [];
    { const REN = { 'Invocation de fée': 'Invocation de Miren' }; /* sorts renommes : l'etat deja sauvegarde suit */
      o.prep = o.prep.map(n => REN[n] || n).filter((n, i, a) => a.indexOf(n) === i);
      if (REN[o.conc]) o.conc = REN[o.conc];
      Object.keys(REN).forEach(k => { if (o.used && k in o.used) { o.used[REN[k]] = o.used[k]; delete o.used[k]; } if (Array.isArray(o.acx)) o.acx.forEach(x => { if (x.src === k) x.src = REN[k]; }); }); }
    if (!o.seeded) { const seed = (c.items || []).map((it, i) => ({ id: 's' + i, n: it.n, qty: it.qty || 1, max: it.max || 0, used: it.used || 0, note: it.note || '' })); o.items = seed.concat(o.items); o.res = Object.assign({}, (c.init || {}).res || {}, o.res); o.seeded = 1; }
    if (typeof o.note !== 'string') o.note = '';
    if (!Array.isArray(o.acx)) o.acx = [];
    if (!o.coins) o.coins = { pp: 0, gp: o.gold || 0, ist: 0, sp: 0, cp: 0 };
    syncLib(c, o);
    permas(c).forEach(n => { if (!o.eq.includes(n)) o.eq.push(n); });
    o.eq=o.eq.filter(n=>ownedGear(c,o,n));
    const attRoom = ATT_MAX - (attPact(c) ? 1 : 0);
    if (!Array.isArray(o.att) || o.attv !== 2) { o.att = (c.attDefault || o.eq).slice(); o.attv = 2; }
    o.att = o.att.filter((n, i, a) => a.indexOf(n) === i && (attNeeds(c, n) || !LIBS.length) && !attFixed(c, n) && attOwns(c, o, n)).slice(0, attRoom);
    pruneDefenses(c,o);
    o.hpLoss = Math.max(0, Math.floor(+o.hpLoss || 0)); o.libeq = Array.isArray(o.libeq) ? o.libeq.filter(i => o.items.some(x => x.id === i)) : [];
    if (o.hp > mhp(c, o)) o.hp = mhp(c, o);
    /* jets de mort : ds = { q: ['h'|'s' ...5 max], t } ; t = instant du 3e coeur (le PJ est deja a 1 PV, les cases restent 4 s pour l'animation) */
    { const d = o.ds && typeof o.ds === 'object' ? o.ds : null, q = d && Array.isArray(d.q) ? d.q.filter(x => x === 'h' || x === 's').slice(0, 5) : [], t = d && +d.t > 0 ? +d.t : 0;
      o.ds = (o.hp <= 0 || (t && Date.now() - t < 4000)) && (q.length || t) ? { q, t } : null; }
    o.elixirs = (Array.isArray(o.elixirs) ? o.elixirs : []).filter(x => x && x.id && x.n).map(x => ({ id: String(x.id), k: x.k || '', n: String(x.n), h: +x.h || 0, d: String(x.d || ''), def: Array.isArray(x.def) ? x.def.filter(y => Array.isArray(y) && y.length === 2) : [], ac: +x.ac || 0, pick: x.pick || '' }));
    o.rollMode = o.rollMode === 'a' || o.rollMode === 'd' ? o.rollMode : ''; if (!o.rollMode) delete o.rollMode; o.rfx = o.rfx && typeof o.rfx === 'object' && !Array.isArray(o.rfx) ? o.rfx : {}; o.tmp = Math.max(0, Math.floor(+o.tmp || 0)); o.tmpMax = o.tmp > 0 ? Math.max(o.tmp, Math.floor(+o.tmpMax || 0)) : 0;
    o.status = (Array.isArray(o.status) ? o.status : []).filter((k, i, a) => STATUS_INFO[k] && a.indexOf(k) === i);
    { const f = o.form; o.form = f && typeof f === 'object' && f.id ? { id: String(f.id), max: Math.max(1, Math.floor(+f.max || 1)), hp: 0, used: (f.used && typeof f.used === 'object') ? f.used : {} } : null; if (o.form) o.form.hp = Math.max(0, Math.min(o.form.max, Math.floor(+f.hp || 0))); }
    return o;
  }
  /* PV temporaires : on garde le maximum gagné pour afficher courant/max (barre de token) */
  const gainTmp = (st, a) => { a = Math.max(0, Math.floor(+a || 0)); if (a > (st.tmp || 0)) { st.tmp = a; st.tmpMax = a; } };
  const PREV = {}, HIST = {};
  const S = id => { ST[id] = norm(cfgOf(id), ST[id]); if (PREV[id] == null) PREV[id] = JSON.stringify(ST[id]); return ST[id]; };

  async function save(id, ev, noHist) {
    const st = S(id);
    setTimeout(() => vttSync(id), 0);
    if (!noHist && !(ev && (ev.kind === 'roll' || ev.kind === 'undo'))) {
      const cur = JSON.stringify(st);
      if (PREV[id] != null && PREV[id] !== cur) { (HIST[id] = HIST[id] || []).push({ snap: PREV[id], label: ev ? ev.label : 'Modification' }); if (HIST[id].length > 40) HIST[id].shift(); }
    }
    PREV[id] = JSON.stringify(st);
    const actor = view.fromDM ? 'dm' : 'player';
    try { localStorage.setItem(localKey(id), JSON.stringify(st)); } catch (e) { /* ignore */ }
    if (ev) { EV.unshift({ at: new Date().toISOString(), char_id: id, actor, kind: ev.kind || 'action', label: ev.label, payload: {} }); EV = EV.slice(0, 80); }
    render();
    if (!online) return;
    try {
      const { data, error } = await sb.rpc('lp_save', { p_char: id, p_state: st, p_event: ev ? { kind: ev.kind || 'action', label: ev.label } : null, p_actor: actor });
      if (error) throw error;
      st.rev = data;
    } catch (e) { toast('Sauvegarde impossible : ' + (e.message || e)); }
  }
  /* pont vers la map (vtt.js) : uniquement si une map est affichee ici ; dans un iframe, c'est l'instance du parent qui est montee */
  const vttOf = () => { for (const w of [window, window.parent, window.top]) { try { const v = w && w.__vtt; if (v && v.mounted && v.mounted()) return v; } catch (e) { /* ignore */ } } return null; };
  function vttSync(id) {
    try { const V = vttOf(); if (!V || !V.syncFx) return; const c = cfgOf(id), st = S(id), sp = st.conc && (c.spells || []).find(x => x.n === st.conc); V.syncFx({ pj: id, tmp: st.tmp || 0, concEn: sp ? sp.en || '' : '', acx: acxLive(st).map(x => x.src) }); } catch (e) { /* ignore */ }
  }
  const say = (id, label, kind) => save(id, { label, kind });
  async function saveQuiet(id) {
    const st = S(id); PREV[id] = JSON.stringify(st);
    try { localStorage.setItem(localKey(id), JSON.stringify(st)); } catch (e) { /* ignore */ }
    if (!online) return;
    try { const { data, error } = await sb.rpc('lp_save', { p_char: id, p_state: st, p_event: null, p_actor: view.fromDM ? 'dm' : 'player' }); if (error) throw error; st.rev = data; } catch (e) { /* silencieux */ }
  }
  function undo(id) {
    const h = HIST[id]; if (!h || !h.length) return toast('Rien à annuler');
    const last = h.pop(), rev = (ST[id] || {}).rev;
    ST[id] = norm(cfgOf(id), Object.assign(JSON.parse(last.snap), { rev }));
    return save(id, { label: 'Annulé : ' + last.label, kind: 'undo' }, true);
  }

  function toast(msg) {
    const t = root && root.querySelector('.lp-toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 3500);
  }

  /* ---------- connexion ---------- */
  function loadLib() {
    return new Promise((res, rej) => {
      if (window.supabase) return res();
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
      s.onload = res; s.onerror = () => rej(new Error('lib'));
      document.head.appendChild(s);
      setTimeout(() => rej(new Error('timeout')), 6000);
    });
  }
  async function connect(stale) {
    try {
      await loadLib();
      if (stale && stale()) return;
      if (!sb) sb = window.supabase.createClient(CFG.supabase.url, CFG.supabase.key, { auth: { persistSession: false } });
      const { data, error } = await sb.from('characters').select('*');
      if (error) throw error;
      data.forEach(r => { if (cfgOf(r.id)) { ST[r.id] = norm(cfgOf(r.id), Object.assign({}, r.state, { rev: r.rev })); delete PREV[r.id]; } });
      const ev = await sb.from('events').select('*').order('at', { ascending: false }).limit(80);
      EV = ev.data || [];
      if (stale && stale()) return;
      chan = sb.channel('lp-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'characters' }, p => {
          const r = p.new; if (!r || !cfgOf(r.id)) return;
          if (ST[r.id] && ST[r.id].rev >= r.rev) return;
          ST[r.id] = norm(cfgOf(r.id), Object.assign({}, r.state, { rev: r.rev })); delete PREV[r.id]; render();
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events' }, p => {
          const e = p.new; if (!e || EV.some(x => x.id && x.id === e.id)) return;
          if (EV.some(x => !x.id && x.label === e.label && x.char_id === e.char_id && Math.abs(new Date(x.at) - new Date(e.at)) < 6000)) return;
          EV.unshift(e); EV = EV.slice(0, 80); render();
        })
        .subscribe();
      online = true;
    } catch (e) { online = false; }
    CFG.chars.forEach(c => {
      if (!online || !ST[c.id]) { try { const l = JSON.parse(localStorage.getItem(localKey(c.id)) || 'null'); if (l && !online) ST[c.id] = norm(c, l); } catch (e) { /* ignore */ } }
      S(c.id);
    });
  }

  /* ---------- actions ---------- */
  function togglePip(id, kind, key, idx) {
    const c = cfgOf(id), st = S(id);
    if (kind === 'slot') {
      const u = used(st, key), spend = idx < total(c, key) - u;
      st.slots[key] = Math.max(0, Math.min(total(c, key), u + (spend ? 1 : -1)));
      if (st.slots[key] === u) return;
      return say(id, `${spend ? 'Dépense' : 'Récupère'} un emplacement de niveau ${key} (reste ${total(c, key) - st.slots[key]}/${total(c, key)})`, 'slot');
    }
    if (kind === 'pact') {
      const n = c.pact.n, spend = idx < n - st.pact, before = st.pact;
      st.pact = Math.max(0, Math.min(n, st.pact + (spend ? 1 : -1)));
      if (st.pact === before) return;
      return say(id, `${spend ? 'Dépense' : 'Récupère'} un emplacement de pacte (reste ${n - st.pact}/${n})`, 'slot');
    }
    return resDelta(id, key, idx >= resOf(c, key).max - (st.res[key] || 0) ? -1 : 1);
  }
  function resDelta(id, key, d) {
    const c = cfgOf(id), st = S(id), r = resOf(c, key), u = st.res[key] || 0;
    st.res[key] = Math.max(0, Math.min(r.max, u + d));
    if (st.res[key] === u) return;
    if (key === 'double' && d > 0) { try { const VV = vttOf(); if (VV && VV.shadowClone) VV.shadowClone(id); } catch (e) { /* ignore */ } }
    const ax = d > 0 && r.acx ? startAcx(st, r.acx, r.acx.n || r.nom) : '';
    return say(id, `${d > 0 ? 'Utilise' : 'Récupère'} ${r.nom} (reste ${r.max - st.res[key]}/${r.max})${ax}`, 'res');
  }
  /* jets de mort : pousse des marques, s'arrete a 3 coeurs (retour a 1 PV) ou 3 crânes (mort) ; renvoie 'go' | 'up' | 'dead' */
  function dsPush(st, marks) {
    const q = ((st.ds && st.ds.q) || []).slice(), cnt = k => q.filter(x => x === k).length;
    for (const k of marks) { if (q.length >= 5 || cnt('s') >= 3 || cnt('h') >= 3) break; q.push(k); }
    if (cnt('h') >= 3) { st.hp = 1; st.ds = { q, t: Date.now() }; return 'up'; }
    st.ds = { q, t: 0 }; return cnt('s') >= 3 ? 'dead' : 'go';
  }
  function hpAct(id, type, amt, pre, phys) {
    const c = cfgOf(id), st = S(id); amt = Math.max(0, Math.floor(+amt || 0)); if (!amt) return;
    pre = pre || '';
    const fm = formOf(c, st);
    if (fm && type === 'dmg') {
      let rest = amt; const t = Math.min(st.tmp, rest); st.tmp -= t; rest -= t;
      const hit = Math.min(st.form.hp, rest); st.form.hp -= hit; rest -= hit;
      if (st.form.hp > 0) return say(id, `${fm.b.n} subit ${amt} dégâts (${st.form.hp}/${st.form.max} PV de forme)`, 'hp');
      st.form = null;
      if (rest <= 0) return say(id, `${fm.b.n} tombe à 0 PV : Harfang reprend sa forme (${st.hp}/${c.hp} PV)`, 'hp');
      return hpAct(id, 'dmg', rest, `${fm.b.n} tombe à 0 PV, ${rest} dégâts passent sur Harfang. `);
    }
    if (fm && type === 'heal') { st.form.hp = Math.min(st.form.max, st.form.hp + amt); return say(id, `${fm.b.n} récupère ${amt} PV (${st.form.hp}/${st.form.max} PV de forme)`, 'hp'); }
    if (type === 'dmg') {
      let rest = amt; const t = Math.min(st.tmp, rest); st.tmp -= t; rest -= t; const was = st.hp; st.hp = Math.max(0, st.hp - rest);
      if (was === 0 && rest > 0) { /* a 0 PV : un echec, deux si l'attaque est physique (critique) */
        const r = dsPush(st, phys ? ['s', 's'] : ['s']), q = st.ds.q, sk = q.filter(x => x === 's').length;
        return say(id, `${pre}Subit ${amt} dégâts à 0 PV : ${phys ? 'attaque physique, deux échecs' : 'un échec'}${r === 'dead' ? `, ${c.nom} est mort` : ` (${sk}/3)`}`, 'hp');
      }
      if (st.hp === 0 && was > 0) {
        const lb = st.items.find(it => (st.libeq || []).includes(it.id) && it.qty > 0 && it.used < it.max && ((libOf(it) || {}).fx || {}).lastbreath);
        if (lb) {
          const loss = roll(libOf(lb).fx.lastbreath.loss); lb.used++; st.hpLoss = (st.hpLoss || 0) + loss; st.hp = 1;
          return say(id, `${pre}Subit ${amt} dégâts et tombe à 0 PV : ${lb.n} le ramène à 1 PV (perd ${loss} PV, total perdu ${st.hpLoss})`, 'hp');
        }
      }
      return say(id, `${pre}Subit ${amt} dégâts (${st.hp}/${c.hp} PV${st.tmp ? ', ' + st.tmp + ' temp' : ''})`, 'hp');
    }
    if (type === 'heal') { st.hp = Math.min(mhp(c, st), st.hp + amt); return say(id, `Récupère ${amt} PV (${st.hp}/${c.hp})`, 'hp'); }
    gainTmp(st, amt); return say(id, `PV temporaires : ${st.tmp}`, 'hp');
  }
  /* bourse : une carte par monnaie (icone, sigle, solde editable), la monnaie choisie sert aux operations */
  const coinIco = k => `<svg class="lp-cico" viewBox="0 0 24 24" aria-hidden="true">${k==='ist'?'<rect x="2" y="2" width="20" height="20" rx="3.2" fill="var(--cc)" stroke="rgba(0,0,0,.45)"/><rect x="5.2" y="5.2" width="13.6" height="13.6" rx="1.6" fill="none" stroke="rgba(0,0,0,.32)" stroke-width="1.3"/>':'<circle cx="12" cy="12" r="10.5" fill="var(--cc)" stroke="rgba(0,0,0,.45)"/><circle cx="12" cy="12" r="7.6" fill="none" stroke="rgba(0,0,0,.32)" stroke-width="1.3"/>'}<path d="${({pp:'M12 6.6l1.7 3.7 4 .5-3 2.7.9 4-3.6-2-3.6 2 .9-4-3-2.7 4-.5z',gp:'M8 15.5V9l2.6 3L12 8.4 13.4 12 16 9v6.5z',ist:'M12 6.5c3 2.4 4.2 4.4 4.2 6.2a4.2 4.2 0 0 1-8.4 0c0-1.8 1.2-3.8 4.2-6.2z',sp:'M12 7v10M8.5 10.5h7M8.5 13.5h7',cp:'M9 9.5h6M9 12h6M9 14.5h6'})[k]}" fill="${k==='sp'||k==='cp'?'none':'rgba(0,0,0,.38)'}" stroke="${k==='sp'||k==='cp'?'rgba(0,0,0,.45)':'none'}" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="8.6" cy="7.4" rx="3.2" ry="1.6" fill="rgba(255,255,255,.32)" transform="rotate(-28 8.6 7.4)"/></svg>`;
  function purse(st, me) {
    const others = CFG.chars.filter(o => o.id !== me);
    const sel = coinsDef.some(x => x[0] === view.coinKey) ? view.coinKey : 'gp', cn = (coinsDef.find(x => x[0] === sel) || [])[1];
    return `<section class="lp-purse" aria-label="Monnaies"><h4 class="lp-lvh">Monnaies<small>${esc(cn)} sélectionnée</small></h4>
      <div class="lp-pcoins">${coinsDef.map(([k, n, ab]) => `<div class="lp-pcoin ${k === sel ? 'on' : ''}" data-k="${k}" data-act="coinsel" data-key="${k}" role="button" tabindex="0" aria-pressed="${k === sel}" title="${esc(n)}">${coinIco(k)}<span class="lp-pab">${ab}</span><input type="number" min="0" inputmode="numeric" id="lp-c-${k}" data-coin="${k}" value="${(st.coins || {})[k] || 0}" aria-label="${esc(n)}"></div>`).join('')}</div>
      <div class="lp-pact" data-k="${sel}"><span class="lp-pcur" title="${esc(cn)}">${coinIco(sel)}<b>${esc((coinsDef.find(x => x[0] === sel) || [])[2] || '')}</b></span><input id="lp-debit-amt" type="number" min="1" step="1" inputmode="numeric" placeholder="Montant" aria-label="Montant"><span class="lp-pgrp"><button type="button" class="lp-pspend" data-act="coindebit">Dépenser</button><button type="button" class="lp-padd" data-act="coinadd">Ajouter</button></span><span class="lp-psend"><select id="lp-send-to" aria-label="Envoyer à">${others.map(o => `<option value="${esc(o.id)}">${esc(o.court || o.id)}</option>`).join('')}</select><button type="button" class="lp-psnd" data-act="coinsend" title="Envoyer le montant à ce personnage">Envoyer</button></span></div></section>`;
  }
  function coinDebit(id,key,val){const st=S(id),amt=Number(val);if(!coinsDef.some(x=>x[0]===key)||!Number.isSafeInteger(amt)||amt<=0)return toast('Montant invalide');if(amt>(st.coins[key]||0))return toast('Solde insuffisant');return coinAct(id,key,st.coins[key]-amt);}
  /* envoi de monnaie : debite l'envoyeur et credite le destinataire (journal des deux cotes) */
  const SENDREQ = {}, SENDING = {};
  async function coinSend(id, key, val, to) {
    const amt = Number(val), co = coinsDef.find(x => x[0] === key);
    if (!co || !cfgOf(to) || to === id) return toast('Choisis un destinataire');
    if (!Number.isSafeInteger(amt) || amt <= 0) return toast('Montant invalide');
    const a = S(id), b = S(to); if (amt > (a.coins[key] || 0)) return toast('Solde insuffisant');
    if (!online) return toast('Envoi impossible hors ligne : aucun solde modifié');
    const sig = [id, to, key, amt].join('|');
    if (SENDING[sig]) return;
    SENDING[sig] = 1;
    const req = SENDREQ[sig] || (SENDREQ[sig] = (crypto.randomUUID ? crypto.randomUUID() : 'r' + Date.now() + Math.random()));
    const nOut = cfgOf(to).court || to, nIn = cfgOf(id).court || id;
    try {
      /* une seule transaction serveur : débit, crédit et les deux lignes du journal, ou rien */
      const { data, error } = await sb.rpc('lp_send_coins', { p_from: id, p_to: to, p_key: key, p_amt: amt, p_request: req, p_label_out: `Envoie ${amt} ${co[2]} à ${nOut}`, p_label_in: `Reçoit ${amt} ${co[2]} de ${nIn}`, p_actor: view.fromDM ? 'dm' : 'player' });
      if (error) { if (error.code === 'P0001') delete SENDREQ[sig]; throw error; }
      delete SENDREQ[sig];
      a.coins[key] = data.from_bal; b.coins[key] = data.to_bal; a.rev = data.from_rev; b.rev = data.to_rev;
      [id, to].forEach(k => { const st = S(k); PREV[k] = JSON.stringify(st); try { localStorage.setItem(localKey(k), JSON.stringify(st)); } catch (e) { /* ignore */ } });
      const at = new Date().toISOString(), actor = view.fromDM ? 'dm' : 'player';
      if (!data.replayed) { EV.unshift({ at, char_id: id, actor, kind: 'gold', label: `Envoie ${amt} ${co[2]} à ${nOut}`, payload: {} }, { at, char_id: to, actor, kind: 'gold', label: `Reçoit ${amt} ${co[2]} de ${nIn}`, payload: {} }); EV = EV.slice(0, 80); }
      setTimeout(() => { vttSync(id); vttSync(to); }, 0);
      render();
      toast(`${amt} ${co[2]} envoyés à ${nOut}`);
    } catch (e) {
      toast('Envoi non confirmé, aucun solde affiché n\'a changé : ' + (e.message || e));
    } finally { delete SENDING[sig]; }
  }
  function coinAct(id, key, val) {
    const st = S(id), v = Math.max(0, Math.floor(+val || 0)), old = st.coins[key] || 0; if (v === old) return;
    st.coins[key] = v; const nm = (coinsDef.find(x => x[0] === key) || [0, key])[1];
    return say(id, `${nm} : ${old} vers ${v}`, 'gold');
  }
  function roll(expr) {
    const m = /^(\d+)d(\d+)(?:\+(\d+))?$/.exec(expr || ''); if (!m) return 0;
    let t = +(m[3] || 0); for (let i = 0; i < +m[1]; i++) t += 1 + Math.floor(Math.random() * +m[2]); return t;
  }
  function rest(id, type) {
    const c = cfgOf(id), st = S(id), notes = [];
    st.rfx = {};
    c.resources.forEach(r => {
      const u = st.res[r.id] || 0;
      if (type === 'court') {
        if (r.reset === 'court') st.res[r.id] = 0;
        else if (r.reset === 'ws') st.res[r.id] = Math.max(0, u - 1);
      } else if (r.regen) {
        const g = roll(r.regen); st.res[r.id] = Math.max(0, u - g); if (u) notes.push(`${r.nom} +${Math.min(g, u)}`);
      } else st.res[r.id] = 0;
    });
    if (c.pact) st.pact = 0;
    st.defenseEffects=[];
    st.items.forEach(it => { if (it.max && type === 'long' && !isConsumable(c,it)) it.used = 0; });
    if (type === 'long') { st.defenseEffects=[]; st.slots = {}; st.hp = mhp(c, st); st.tmp = 0; st.conc = null; st.used = {}; st.form = null; }
    if (st.acx) st.acx = st.acx.filter(x => type === 'court' && x.rest === 'long' && x.until === 0 && x.rd == null);
    { const lim = type === 'long' ? 8 : 1, gone = (st.elixirs || []).filter(x => x.h <= lim); if (gone.length) { st.elixirs = st.elixirs.filter(x => x.h > lim); notes.push('fin : ' + gone.map(x => x.n).join(', ')); } }
    view.confirm = null;
    return say(id, type === 'long' ? 'Repos long' + (notes.length ? ' (' + notes.join(', ') + ')' : '') : 'Repos court', 'rest');
  }

  function poolsFor(c, st, sp) {
    const out = [];
    if(sp.inventorySource&&!st.items.some(it=>it.n===sp.inventorySource&&it.qty>0))return out;
    if (!isEq(c,st,sp.src) || (sp.lim && st.used[sp.n])) return out;
    if (sp.cost) {
      const r = resOf(c, sp.cost.res), l = left(c, st, sp.cost.res);
      if (l >= sp.cost.n) {const day=['stones','echo'].includes(r.id),label=day?'1/day':`${sp.cost.n} charge${sp.cost.n > 1 ? 's' : ''}`;out.push({ k:'cost',s:label,label:`${label} : ${r.nom} (reste ${l})` });}
      return out;
    }
    const rids = sp.pactlimit?[]:[].concat(sp.res || []);
    rids.forEach(id => { const r = resOf(c, id); if (r && left(c, st, id) > 0) out.push({ k: 'free:' + id, s: rids.length > 1 ? 'Gratuit : ' + (r.nom.match(/\(([^)]+)\)/) || [0, r.nom])[1] : 'Usage gratuit', label: 'Usage gratuit : ' + r.nom }); });
    if (sp.alt && left(c, st, sp.alt.res) >= sp.alt.n) out.push({ k: 'alt', s: 'Ressource', label: 'Dépenser : ' + resOf(c, sp.alt.res).nom });
    if (sp.lv === 0) { if (!sp.res) out.push({ k: 'cantrip', s: 'À volonté', label: 'Cantrip à volonté' }); return out; }
    if (!sp.pactonly && !(c.id==='philippa'&&sp.lst==='occultiste')) Object.keys(c.slots).map(Number).sort((a, b) => a - b).forEach(lv => {
      const l = total(c, lv) - used(st, lv);
      if (lv >= sp.lv && l > 0) out.push({ k: String(lv), s: `Niveau ${lv} (${l} restant${l > 1 ? 's' : ''})`, label: `Emplacement niveau ${lv} (${l} restant${l > 1 ? 's' : ''})` });
    });
    if ((!sp.pactlimit||left(c,st,sp.pactlimit)>0)&&c.pact && c.pact.lvl >= sp.lv && c.pact.n - st.pact > 0) { const l = c.pact.n - st.pact; out.push({ k: 'pact', s: `Pacte niveau ${c.pact.lvl} (${l} restant${l > 1 ? 's' : ''})`, label: `Pacte niveau ${c.pact.lvl} (${l} restant${l > 1 ? 's' : ''})` }); }
    if (sp.ritual && !sp.src && !sp.lim && (!sp.lst || (st.prep||[]).includes(sp.n))) out.push({k:'ritual',s:'Rituel',label:'Rituel : +10 minutes, aucun emplacement'});
    return out;
  }
  function pickPool(c, st, sp) {
    const ps = poolsFor(c, st, sp), want = view.pool[sp.n];
    return { ps, cur: ps.find(p => p.k === want) || ps[0] };
  }
  function cast(id, sp, pool) {
    const c = cfgOf(id), st = S(id); let cost = '', lvl = sp.lv;
    if (/^free/.test(pool)) { const id = pool.split(':')[1] || [].concat(sp.res)[0]; st.res[id] = (st.res[id] || 0) + 1; cost = resOf(c, id).nom; }
    else if (pool === 'alt') { st.res[sp.alt.res] = (st.res[sp.alt.res] || 0) + sp.alt.n; cost = resOf(c, sp.alt.res).nom; }
    else if (pool === 'cost') { st.res[sp.cost.res] = (st.res[sp.cost.res] || 0) + sp.cost.n; cost = ['stones','echo'].includes(sp.cost.res)?`1 utilisation quotidienne : ${resOf(c,sp.cost.res).nom}`:`${sp.cost.n} charge${sp.cost.n > 1 ? 's' : ''} ${resOf(c, sp.cost.res).nom}`; }
    else if (pool === 'pact') { if(sp.pactlimit)st.res[sp.pactlimit]=(st.res[sp.pactlimit]||0)+1; st.pact += 1; lvl = c.pact.lvl; cost = `pacte niveau ${lvl}`; }
    else if (pool === 'ritual') cost = 'rituel, sans emplacement';
    else if (pool !== 'cantrip') { st.slots[pool] = used(st, pool) + 1; lvl = +pool; cost = `emplacement niveau ${pool}`; const sb = surchOf(c, st, sp, { k: String(pool) }); if (sb) { lvl = Math.min(9, lvl + sb); cost += `, Surcharge Élémentaire : lancé niveau ${lvl}`; } }
    if (sp.lim) st.used[sp.n] = 1;
    if (/^free:double$/.test(pool) || [].concat(sp.res || []).includes('double')) { try { const V = vttOf(); if (V && V.shadowClone) V.shadowClone(id); } catch (e) { /* ignore */ } }
    let extra = '';
    if(sp.defense){st.defenseEffects=(st.defenseEffects||[]).filter(e=>e.spell!==sp.n);st.defenseEffects.push({...sp.defense,source:sp.src,spell:sp.n});extra+=', '+DEF_LABEL[sp.defense.k]+' '+sp.defense.n;}
    if (sp.acx) extra += startAcx(st, sp.acx, sp.n);
    if (sp.c) { if (st.conc && st.conc !== sp.n) extra = `, abandonne ${st.conc}`; st.conc = sp.n; }
    if (sp.thp) { const a = sp.thp.b + sp.thp.per * Math.max(0, lvl - sp.thp.base); gainTmp(st, a); extra += `, ${a} PV temporaires`; }
    if (sp.heal) {
      const h = sp.heal, n = h.n + h.pn * Math.max(0, lvl - h.base);
      let tot = h.b; for (let i = 0; i < n; i++) tot += 1 + Math.floor(Math.random() * h.d);
      view.heal = { char: id, amt: tot, name: sp.n }; extra += `, soin de ${tot} PV`;
    }
    setTimeout(() => { try { const o = { pj: id, en: sp.en || sp.n, lv: lvl, heal: !!sp.heal }, V = vttOf(); if (V && V.castFx && (sp.en || sp.n)) V.castFx(o); else if (window.__vtt && window.__vtt.relayCast) window.__vtt.relayCast(o); } catch (e) { /* ignore */ } }, 0);
    return say(id, `Lance ${sp.n}${cost ? ' (' + cost + ')' : ''}${extra}${sp.c ? ', concentration' : ''}`, 'spell');
  }
  function toggleAtt(id, name) {
    const st = S(id), c = cfgOf(id);
    if (!attNeeds(c, name)) return toast('Pas d\'attunement requis');
    if (attFixed(c, name)) return toast('Arme de pacte : attunement permanent');
    const on = (st.att || []).includes(name);
    if (!on) {
      if (!attOwns(c, st, name)) return toast('Objet indisponible');
      if (attNames(c, st).length >= ATT_MAX) return toast('3 objets attunés au maximum : rompez un lien d\'abord');
      st.att = (st.att || []).concat(name);
    } else st.att = st.att.filter(x => x !== name);
    pruneDefenses(c, st);
    return say(id, on ? `Rompt son lien avec ${name}` : `S'attune à ${name}`, 'eq');
  }
  const CHAIN = on => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><rect x="2.500" y="8.500" width="12" height="7" rx="3.500" transform="rotate(-40 8.500 12)"/><rect x="${on ? 9.500 : 11}" y="8.500" width="12" height="7" rx="3.500" transform="rotate(-40 ${on ? 15.500 : 17})"${on ? '' : ' opacity=".6"'}/></svg>`;
  function chainBtn(c, st, name) {
    if (!attNeeds(c, name)) return '';
    const fixed = attFixed(c, name), on = attOn(c, st, name), full = !on && attNames(c, st).length >= ATT_MAX;
    const tip = fixed ? 'Attuné en permanence (arme de pacte)' : on ? 'Attuné : cliquer pour rompre le lien' : full ? '3 objets attunés au maximum : rompez un lien d\'abord' : 'Non attuné : cliquer pour s\'attuner (3 maximum)';
    return `<button type="button" class="lp-chain ${on ? 'on' : ''}${fixed ? ' fixed' : ''}${full ? ' full' : ''}" data-act="att" data-key="${esc(name)}" aria-pressed="${on}" title="${esc(tip)}" ${fixed ? 'disabled' : ''}>${CHAIN(on)}</button>`;
  }
  /* bloc attunement : le personnage relie par une chaine a ses 3 objets */
  function attBlock(c, st) {
    const names = attNames(c, st);
    if (!names.length && !(c.weapons || []).concat(c.gear || [], c.items || []).some(o => attNeeds(c, o.n))) return '';
    const gearOrW = n => (c.weapons || []).concat(c.gear || []).some(x => x.n === n);
    const slot = (n, last) => {
      const o = attObj(c, n), it = (st.items || []).find(x => x.n === n && x.qty > 0), fixed = attFixed(c, n), rar = rarityOf(o || it || { n }, c);
      const spec = gearOrW(n) ? 'w|' + n : it ? 'i|' + it.id : '';
      return `<article class="lp-attslot on rarity-${rar}"><button type="button" class="lp-attname" ${spec && gearOrW(n) ? `data-act="detail" data-spec="${esc(spec)}"` : ''} ${spec ? `data-tip="${esc(spec)}"` : ''}><b>${esc(n)}</b><small>${rarityLabel(rar)}${fixed ? ' · Pacte' : ''}</small></button>${fixed ? '<span class="lp-attlock">Permanent</span>' : `<button type="button" class="lp-attbreak" data-act="att" data-key="${esc(n)}" title="Rompre le lien">Rompre</button>`}<span class="lp-attbind" aria-hidden="true" title="Lié">${CHAIN(true)}</span>${last ? '' : `<span class="lp-attlink" aria-hidden="true"><svg viewBox="0 0 44 24"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="2" y="8" width="18" height="8" rx="4"/><rect x="24" y="8" width="18" height="8" rx="4"/><path d="M14 12h16" stroke-width="2.4"/></g></svg></span>`}</article>`;
    };
    const cells = [], total = ATT_MAX;
    for (let i = 0; i < total; i++) cells.push(names[i] ? slot(names[i], !names[i + 1]) : '<article class="lp-attslot free"><b>Emplacement libre</b></article>');
    const cand = [...new Set((c.weapons || []).filter(w => !w.fixed).map(w => w.n).concat((c.gear || []).map(g => g.n), (st.items || []).filter(it => it.qty > 0).map(it => it.n)))].filter(n => attNeeds(c, n) && !attFixed(c, n) && !names.includes(n) && attOwns(c, st, n));
    const full = names.length >= ATT_MAX;
    const avail = cand.length ? `<div class="lp-attavail"><span>À attuner</span>${cand.map(n => `<button type="button" class="lp-attchip" data-act="att" data-key="${esc(n)}" ${full ? 'disabled' : ''} title="${full ? '3 objets attunés au maximum : rompez un lien d\'abord' : 'S\'attuner à cet objet'}">${CHAIN(false)}${esc(n)}</button>`).join('')}</div>` : '';
    return `<section class="lp-block lp-att"><h3>Attunement<small>${names.length}/${ATT_MAX}</small></h3><div class="lp-attrow">${cells.join('')}</div>${avail}</section>`;
  }
  function toggleEq(id, name) {
    const st = S(id), c = cfgOf(id), on = st.eq.includes(name);
    if (permas(c).includes(name)) return toast('Équipée en permanence');
    if(!on&&!ownedGear(c,st,name))return toast('Objet indisponible');
    if (!on && c.eqExcl && (c.weapons || []).some(w => w.n === name)) { const ws = (c.weapons || []).map(w => w.n); st.eq = st.eq.filter(x => !ws.includes(x) || permas(c).includes(x)); }
    const me = (c.gear || []).find(g => g.n === name && g._lib && g.ac && g.ac.base);
    if (!on && me) st.eq = st.eq.filter(x => !(c.gear || []).some(g => g.n === x && g._lib && g.ac && g.ac.base));
    st.eq = on ? st.eq.filter(x => x !== name) : st.eq.concat(name);
    pruneDefenses(c,st);
    return say(id, `${on ? 'Range' : 'Équipe'} ${name}`, 'eq');
  }
  /* elixirs : potions a effet durable, une bulle par effet en cours (data/elixirs.json) */
  let ELX = [];
  const elixirOf = it => { const L = libOf(it), hay = [it.n || '', (L && L.n) || ''].filter(Boolean).map(nrm0); return ELX.find(e => hay.some(h => e.rx.test(h))) || null; };
  function startElixir(st, e, pick) {
    const label = pick ? `${e.l} (${pick})` : e.l, def = (e.def || []).slice();
    if (pick && /^res/.test(e.id)) def.push(['resist', pick]);
    st.elixirs = (st.elixirs || []).filter(x => x.k !== e.id || x.pick !== (pick || ''));
    st.elixirs.push({ id: 'x' + Date.now().toString(36) + Math.floor(Math.random() * 99), k: e.id, n: label, h: e.h, d: e.d, def, ac: e.ac || 0, pick: pick || '' });
    let extra = ''; if (e.thp) { gainTmp(st, e.thp); extra = `, ${e.thp} PV temporaires`; }
    return ` : élixir ${label} actif (${e.d})${extra}`;
  }
  const elixPills = (st, ro) => (st.elixirs || []).map(x => `<span class="lp-elixpill" title="${esc('Élixir : ' + x.n + ' (' + x.d + ')')}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.800 3h10.400a2 2 0 0 0 1.800-3l-5-9V3M7.500 15h9"/></svg>${esc(x.n)}<small>${esc(x.d)}</small>${ro ? '' : `<button type="button" data-act="endelix" data-id="${esc(x.id)}" aria-label="Terminer l'élixir ${esc(x.n)}">×</button>`}</span>`).join('');
  const acxPills = (st, ro) => acxLive(st).map(x => `<span class="lp-elixpill lp-acxpill" title="${esc('Effet de CA : ' + x.n + ' (' + x.d + ')')}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l7 2.600v6c0 4.200-3 7.200-7 9-4-1.800-7-4.800-7-9v-6z"/></svg>${esc(x.n)}${x.k === 'add' ? ' +' + x.v : x.k === 'min' ? ' CA ' + x.v : ''}<small>${esc(x.d)}</small>${ro ? '' : `<button type="button" data-act="endacx" data-id="${esc(x.id)}" aria-label="Terminer ${esc(x.n)}">×</button>`}</span>`).join('');
  let ACXT = null;
  function acxRound() {
    const id = view && view.char; if (!id) return;
    const st = S(id), gone = (st.acx || []).filter(x => x.rd != null && VR().initOn && VR().round > x.rd);
    if (gone.length) { st.acx = st.acx.filter(x => !gone.includes(x)); save(id, { label: 'Fin de ' + gone.map(x => x.n).join(', '), kind: 'effect' }); } else render();
  }
  function acxTick() {
    clearTimeout(ACXT); const id = view.char; if (!id) return;
    { const V = window.__vtt; if (V && V.hooks && V.hooks.round !== acxRound) V.hooks.round = acxRound; }
    const st = S(id), nx = (st.acx || []).filter(x => x.until && x.rd == null).map(x => x.until);
    if (!nx.length) return;
    ACXT = setTimeout(() => {
      const st2 = S(id), gone = (st2.acx || []).filter(x => x.until && x.rd == null && x.until <= Date.now());
      if (!gone.length) return acxTick();
      st2.acx = st2.acx.filter(x => !gone.includes(x));
      save(id, { label: 'Fin de ' + gone.map(x => x.n).join(', '), kind: 'effect' });
    }, Math.max(50, Math.min(...nx) - Date.now() + 40));
  }
  function elixPick() {
    const c = view.char && cfgOf(view.char), it = view.elix && c && S(c.id).items.find(x => x.id === view.elix.id), e = it && elixirOf(it);
    if (!e || !e.pick) return '';
    return `<div class="lp-ov" data-act="kwx"><div class="lp-pop lp-elixpop" role="dialog" aria-modal="true"><button type="button" class="lp-px" data-act="kwx" aria-label="Fermer">×</button><h3>${esc(it.n)}</h3><p class="lp-pm">Choisis le type de dégâts de la résistance (1 h)</p><div class="lp-chips">${e.pick.map(t => `<button type="button" class="lp-chip" data-act="elixpick" data-id="${esc(it.id)}" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div></div></div>`;
  }
  function itemAct(id, a, d) {
    const st = S(id), c=cfgOf(id);
    if (a === 'add') {
      const q = x => (root.querySelector(x) || {}).value || '';
      const n = q('#lp-in-n').trim(); if (!n) return toast('Donne un nom à l\'objet');
      const max = Math.max(0, Math.floor(+q('#lp-in-c') || 0));
      st.items.push({ id: 'i' + Date.now().toString(36), n, qty: Math.max(1, Math.floor(+q('#lp-in-q') || 1)), max, used: 0 });
      ['#lp-in-n', '#lp-in-q', '#lp-in-c'].forEach(x => { const e = root.querySelector(x); if (e) e.value = ''; });
      return say(id, `Ajoute l'objet ${n}${max ? ' (' + max + ' charges)' : ''}`, 'item');
    }
    if (a === 'libadd') {
      const L = LIBID[d.key]; if (!L) return;
      const ex = L.max ? null : st.items.find(x => x.lib === L.id);
      if (ex) { ex.qty++; return say(id, `Ajoute l'objet ${L.n} (x${ex.qty})`, 'item'); }
      st.items.push({ id: 'i' + Date.now().toString(36) + Math.floor(Math.random() * 99), n: L.n, qty: 1, max: L.max || 0, used: 0, lib: L.id });
      return say(id, `Ajoute l'objet ${L.n}${L.max ? ' (' + L.max + ' charge' + (L.max > 1 ? 's' : '') + ')' : ''}`, 'item');
    }
    const it = st.items.find(x => x.id === d.id); if (!it) return;
    if (a === 'libeq' && (() => { const L0 = libOf(it); return L0 && (L0.weapon || L0.ac || L0.spd); })()) return toggleEq(id, it.n);
    if (a === 'libeq') { const on = (st.libeq || []).includes(it.id); st.libeq = on ? st.libeq.filter(x => x !== it.id) : (st.libeq || []).concat(it.id); if (on) (cfgOf(id).rollfx || []).forEach(f => { if (f.item === it.n && st.rfx) delete st.rfx[f.id]; }); return say(id, `${on ? 'Range' : 'Équipe'} ${it.n}`, 'eq'); }
    if (a === 'libdrink') { if (it.qty <= 0) return; it.qty--; const g = st.hpLoss || 0; st.hpLoss = 0; return say(id, `Boit ${it.n} : PV perdus restaurés${g ? ' (+' + g + ' PV)' : ''} (reste ${it.qty})`, 'item'); }
    if (a === 'use') {
      const ex = elixirOf(it);
      if (ex && ex.pick && !d.pick) { if (it.qty <= 0 && !it.max) return; view.elix = { id: it.id }; return render(); }
      view.elix = null;
      let msg;
      if (it.max) { if (it.used >= it.max) return; it.used++; msg = `Utilise ${it.n} (${it.max - it.used}/${it.max})`; }
      else { if (it.qty <= 0) return; it.qty--; msg = `Utilise ${it.n} (reste ${it.qty})`; }
      const eff = ex ? startElixir(st, ex, d.pick) : '';
      return say(id, msg + eff, 'item');
    }
    if (a === 'qty') { it.qty = Math.max(0, it.qty + d.d); return say(id, `${it.n} : ${it.qty}`, 'item'); }
    if (a === 'chg') { if(isConsumable(c,it)&&d.d<0)return; it.used = Math.max(0, Math.min(it.max, it.used + d.d)); return say(id, `${it.n} : ${it.max - it.used}/${it.max} charges`, 'item'); }
    if (a === 'del') { st.items = st.items.filter(x => x.id !== d.id); st.libeq = (st.libeq || []).filter(x => x !== d.id); return say(id, `Retire l'objet ${it.n}`, 'item'); }
  }

  /* ---------- rendu : briques ---------- */
  const GLY = {
    note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="6.2" cy="18" r="3.3" fill="currentColor"/><circle cx="17.2" cy="15" r="3.3" fill="currentColor"/></svg>',
    die: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l9 5.2v10.6l-9 5.2-9-5.2V6.7z" fill="currentColor"/></svg>',
    paw: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><ellipse cx="5.5" cy="11" rx="2.3" ry="3"/><ellipse cx="9.5" cy="5.8" rx="2.3" ry="3"/><ellipse cx="14.5" cy="5.8" rx="2.3" ry="3"/><ellipse cx="18.5" cy="11" rx="2.3" ry="3"/><path d="M12 11c3.5 0 6 3.2 6 6 0 2.3-2 3.2-3.4 3-1.2-.2-1.6-.6-2.6-.6s-1.4.4-2.6.6c-1.4.2-3.4-.7-3.4-3 0-2.8 2.5-6 6-6z"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 1.5L4.5 13.5h6.2l-1.4 9 9.2-12.5h-6.4z" fill="currentColor"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l2.6 7.9 7.9 2.6-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6z" fill="currentColor"/></svg>',
    gem: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l8 10.5-8 10.5L4 12z" fill="currentColor"/></svg>'
  };
  const RGL = { bardic: 'note', sup: 'die', ws: 'paw' };
  const glyphOf = (c, r) => RGL[r.id] || (r.reset === 'aube' ? 'bolt' : (c.spells || []).some(q => [].concat(q.res || []).includes(r.id)) ? 'spark' : 'gem');
  const gpips = (c, r, u, ro) => {
    const g = glyphOf(c, r); let h = ''; const artwork = r.id==='bardic' ? bg3('bardic') : RIC[r.id] ? im(RIC[r.id], 'lp-resource-art') : '<span class="lp-neutralpip" aria-hidden="true"></span>';
    for (let i = 0; i < r.max; i++) { const us = i >= r.max - u; h += ro ? `<span class="lp-gp g-${g} ro ${us ? 'used' : ''}">${artwork}</span>` : `<button type="button" class="lp-gp g-${g} ${us ? 'used' : ''}" data-act="pip" data-kind="res" data-key="${esc(r.id)}" data-idx="${i}" aria-label="${esc(r.nom)} ${us ? 'utilisé' : 'disponible'}">${artwork}</button>`; }
    return h;
  };

  function hpBar(c, st) {
    const p = Math.max(0, Math.min(100, st.hp / c.hp * 100)), q = Math.max(0, Math.min(100 - p, (st.hpLoss || 0) / c.hp * 100));
    return `<div class="lp-hpbar ${p > 50 ? 'ok' : p > 25 ? 'mid' : 'low'}"><i style="width:${p}%"></i>${q ? `<s class="lp-lostseg" style="width:${q}%" title="PV perdus : ${st.hpLoss}"></s>` : ''}</div>`;
  }
  function tmpBar(c, st) {
    const t = Math.max(0, Math.min(100, st.tmp / Math.max(10, mhp(c, st) / 3) * 100));
    return `<div class="lp-tbar ${st.tmp ? 'on' : ''}"><i style="width:${t}%"></i></div>`;
  }
  function resourceSource(c,r) {
    const feat=(c.feats||[]).find(f=>f.res===r.id||f.n===r.nom);
    const sources={bardic:'Barde',curse:'Hexblade',specter:'Hexblade : Spectre maudit',omen:'Signe de Mauvais Augure',misty:'Touché par les fées',feyhex:'Touché par les fées',drowff:'Magie drow',drowdk:'Magie drow',cartff:'Cartographe',carthw:'Cartographe',cartlo:'Cartographe',shsilent:'Touché par les ombres',shinvis:'Touché par les ombres',ws:'Druide',lstride:'Lignée elfique',pwt:'Lignée elfique'};
    return r.src||sources[r.id]||(feat&&feat.grp)||((r.nom.match(/\(([^)]+)\)/)||[])[1])||'Capacité du personnage';
  }
  function spellSource(c,sp) {
    const list=(c.lists||[]).find(l=>l.id===sp.lst);
    return [...new Set([sp.origin,sp.src,list&&list.nom,...[].concat(sp.res||[]).map(id=>resOf(c,id)).filter(Boolean).map(r=>resourceSource(c,r)),sp.cost&&resOf(c,sp.cost.res)&&resourceSource(c,resOf(c,sp.cost.res))].filter(Boolean))].join(' / ')||'Sort connu';
  }
  function resourceTitle(c,r) {
    return [r.nom,resourceSource(c,r),r.max+' utilisation'+(r.max>1?'s':'')+' / '+(REST_LABEL[r.reset]||r.reset||'recharge'),r.d||r.sub||''].filter(Boolean).join(' | ');
  }
  const chargeIcon=`<img class="lp-chargeart" alt="" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAMAAADXqc3KAAAAkFBMVEWlHADtz6+6TQLcZBDboGntzqrFZxzYlV9/KgDHZx/YklmxLwCjaAC8TwS9UwPGZBfkt4r25tEA/wDx17LEOgDjsYSyOACqqgDNf0jOhD3nuJAAAAC1VwH9+va2SgF/fwC9PQHHZA+6SQD//wC9UgTHVgP26NayNgC7RwLITADCWgrBVgqwKQD/AAC4RgC+VAjziAybAAAAMHRSTlMh5Jod26HMYQNXmWkGX8+q1ukBcw2TggMuwmwADvoRAgYSLgE1D/JSdwsvTkkB11CztkaqAAABaklEQVR42nWSZ5PjIAyGMe5xTbK7VyxEM7jG+f//bik3c/flNDDYepAsvxKZ/trj8c8LmaaX5pwDVMJZJYDz6hXAi0tEQLclAAKYFirtgW5hC76ZqBRRyo9N8gDwQyLZ51mVtZpTQqQL8yAFEM/fTdctyW15n3X+UxjhATeSlCyv6cCSr/XGciK3CMDs5JMxmoV9X+YdWx1Tze/mPhaMsbHw6RSgB8KBY6VFwjK3KK0PZSJAUCfNLEuuwjJ7W08FBiaihcQyd2myq7/6xD3kKcrWgw3rT+dIiutycTYpU7O5iKlCVGczJMz2rq6MNqcywGNV+3sd+pEld1YMtDtcVQGgK3e1tr+7+wW7LUcaAd9gJ+7rwy9m6cjsMiuQj/DnQZJupWxsoiQQJWkNPkvSHUteLsd5PFMRgTZoSJC9npXaFQEUQXYtfN/8ck105vvJY2tJcMBmwgEohf4zDLrifh5+APiT6zgM/7FvtLs5rzHpdHgAAAAASUVORK5CYII=">`;
  function resourceIsCharge(r){return ['fukuro','assist','omencharge','ruin'].includes(r.id);}
  const combatPool=r=>!['echo','stones','gard','truth','cartlo','gauge'].includes(r.id)&&['court','long','aube','ws'].includes(r.reset)&&r.max>0;
  const restText=r=>r.reset==='court'?'Short rest':r.reset==='ws'?'Short / long':'Long rest';
  function chargePips(c,st,r,ro){
    let h='';const u=st.res[r.id]||0;
    for(let i=0;i<r.max;i++){const off=i>=r.max-u;const cls='lp-chargepip '+(off?'used':'');h+=ro?`<span class="${cls}" title="${esc(r.nom)}">${chargeIcon}</span>`:`<button type="button" class="${cls}" data-act="pip" data-kind="res" data-key="${esc(r.id)}" data-idx="${i}" aria-label="${esc(r.nom)} : ${off?'récupérer':'dépenser'} une charge">${chargeIcon}</button>`;}
    return h;
  }
  function inventoryCharges(c,st){
    return (st.items||[]).filter(it=>{const desc=((c.items||[]).find(x=>x.n===it.n)?.d||'')+' '+(it.note||'');return it.max>0&&(/\bcharges?\b|\b1 fois par jour\b|\b1 fois par repos\b/i.test(desc)||/lathander's relic/i.test(it.n))&&!/usage unique|lot de |explose|huile/i.test(desc);});
  }
  function itemChargePips(it,ro){
    let h='';for(let i=0;i<it.max;i++){const off=i>=it.max-(it.used||0);const cl='lp-chargepip '+(off?'used':'');h+=ro?`<span class="${cl}">${chargeIcon}</span>`:`<button type="button" class="${cl}" data-act="itchg" data-id="${esc(it.id)}" data-d="${off?-1:1}" aria-label="${esc(it.n)} : ${off?'récupérer':'dépenser'} une charge">${chargeIcon}</button>`;}return h;
  }
  function headerSlots(c,st,l){
    const n=total(c,l)||0,u=used(st,l),p=c.pact&&c.pact.lvl>=l?Math.max(0,c.pact.n-st.pact):0;
    return `<span class="lp-headerpips" aria-label="Emplacements disponibles">${Array.from({length:Math.max(0,n-u)},()=>`<span class="lp-headpip" title="Emplacement niveau ${l}">${bg3('slot')}</span>`).join('')}${Array.from({length:p},()=>`<span class="lp-headpip" title="Pacte niveau ${c.pact.lvl}">${bg3('pact')}</span>`).join('')}</span>`;
  }
  function combatResourceRow(label,n,u,icons,reset='',tip='',cl=''){
    return `<div class="lp-sg lp-combatrow ${cl}" title="${esc(tip||label)}"><span class="lp-slotlevel">${esc(label)}</span><span class="lp-slotgems">${icons}</span><small class="lp-resourcecount">${Math.max(0,n-u)}/${n}</small><span class="lp-recharge">${esc(reset)}</span></div>`;
  }
  function slotRows(c,st,ro){
    const row=combatResourceRow;
    const gems=(n,u,pact,l)=>Array.from({length:n},(_,i)=>{const off=i>=n-u,cl='lp-gem '+(pact?'pact ':'')+(off?'used ':'')+(ro?'ro':'');return ro?`<span class="${cl}">${bg3(pact?'pact':'slot')}</span>`:`<button type="button" class="${cl}" data-act="pip" data-kind="${pact?'pact':'slot'}" data-key="${pact?'pact':l}" data-idx="${i}" aria-label="${off?'Récupérer':'Dépenser'} : ${pact?'Pacte':'Niveau '+l}">${bg3(pact?'pact':'slot')}</button>`;}).join('');
    let h=Object.keys(c.slots).map(Number).filter(l=>total(c,l)>0).sort((a,b)=>a-b).map(l=>row('Niveau '+l,total(c,l),used(st,l),gems(total(c,l),used(st,l),false,l))).join('');
    if(c.pact)h+=row('Pacte '+c.pact.lvl,c.pact.n,st.pact,gems(c.pact.n,st.pact,true,c.pact.lvl),'','Emplacements de pacte','pactgroup');
    for(const id of ['bardic','ws']){const r=resOf(c,id);if(r)h+=row(id==='bardic'?'Bardic':'Forme sauvage',r.max,st.res[id]||0,gpips(c,r,st.res[id]||0,ro),restText(r),resourceTitle(c,r),id==='bardic'?'lp-bardgroup':'lp-wsgroup');}
    for(const r of visRes(c,st).filter(r=>combatPool(r)&&!['bardic','ws'].includes(r.id))){
      const u=st.res[r.id]||0,charge=resourceIsCharge(r);
      h+=row(charge?r.src:r.nom,r.max,u,charge?chargePips(c,st,r,ro):gpips(c,r,u,ro),restText(r),resourceTitle(c,r),charge?'lp-chargegroup':'lp-otherpool');
    }
    for(const g of (c.gear||[]).filter(g=>g.inventory&&g.recharge&&st.eq.includes(g.n)&&ownedGear(c,st,g.n))){
      const it=st.items.find(it=>it.n===g.n&&it.qty>0);if(!it||!it.max)continue;
      const u=it.used||0,icons=Array.from({length:it.max},(_,i)=>{const off=i>=it.max-u,cl='lp-gp '+(off?'used':'');return ro?`<span class="${cl}"><span class="lp-neutralpip"></span></span>`:`<button type="button" class="${cl}" data-act="itchg" data-id="${esc(it.id)}" data-d="${off?-1:1}" aria-label="${esc(it.n)}"><span class="lp-neutralpip"></span></button>`;}).join('');
      h+=row(g.n,it.max,u,icons,'Long rest',g.note,'lp-otherpool lp-itemrow');
    }
    if(ro){const have=new Set((c.gear||[]).filter(g=>g.inventory&&g.recharge).map(g=>g.n));
      for(const it of inventoryCharges(c,st).filter(it=>it.qty>0&&!have.has(it.n)&&st.eq.includes(it.n))){
        h+=row(it.n,it.max,it.used||0,itemChargePips(it,true),'',it.n,'lp-otherpool lp-itemrow');}}
    return h||'<span class="lp-none">Aucune ressource de combat</span>';
  }
  function equippedLinks(c,st,ro){
    return eqNames(c,st).map(n=>{const spec=(ro?'dm|'+c.id+'|':'')+'w|'+n;return `<button type="button" class="lp-eqlink" data-act="detail" data-spec="${esc(spec)}" data-tip="${esc(spec)}">${esc(n)}</button>`;}).join('')||'<span>Aucun objet</span>';
  }
  // Défenses dérivées des règles, jamais éditables directement.
  const DEF_LABEL={immune:'Immunité',resist:'Résistance',vulnerable:'Vulnérabilité'};
  function pruneDefenses(c,st){
    st.defenseEffects=(Array.isArray(st.defenseEffects)?st.defenseEffects:[]).filter(e=>{
      const sp=c.spells.find(s=>s.n===e.spell&&s.defense);
      return !!sp&&e.k===sp.defense.k&&e.n===sp.defense.n&&e.source===sp.src&&isEq(c,st,sp.src);
    });
  }
  function defenseEntries(c,st){
    const base=(c.defenses||[]).map(([k,n])=>[k,n,n==='Sommeil magique'?'Ascendance féerique':n==='Nécrotique'&&c.id==='philippa'?'La main du Reliquaire':'Fiche du personnage']);
    if(isEq(c,st,'Hat of Refuge')&&eqNames(c,st).includes('Hat of Refuge'))base.push(['immune','Bannissement','Hat of Refuge']);
    if(st.conc==='Ombre de Moil')base.push(['resist','Radiant','Ombre de Moil']);
    pruneDefenses(c,st);
    (st.elixirs||[]).forEach(x=>(x.def||[]).forEach(([k,n])=>base.push([k,n,'Élixir : '+x.n])));
    return base.concat(st.defenseEffects.map(e=>[e.k,e.n,e.spell]));
  }
  const DEFIMG = new Set(['acid','bludgeoning','cold','fire','force','lightning','magic','necrotic','piercing','poison','psychic','radiant','slashing','thunder']);
  function defenseIcon(k,n){
    const nm=nrm0(n), ty=(nm==='sommeil magique'||nm==='bannissement') ? '' : (DMG[nm] || (/^magi/.test(nm) ? 'magic' : ''));
    const gen = nm === 'sommeil magique' ? 'sleep' : nm === 'bannissement' ? 'banish' : '';
    if (gen) return `<span class="lp-defenseicon img gen ${k}" aria-hidden="true"><img src="img/icones/bg3/def/${gen}.webp" alt="" loading="lazy" decoding="async"></span>`;
    if (DEFIMG.has(ty)) return `<span class="lp-defenseicon img ${k}" aria-hidden="true"><img src="img/icones/bg3/def/${ty}-${k==='vulnerable'?'vuln':k}.webp" alt="" loading="lazy" decoding="async"></span>`;
    const name=nrm0(n),d=DMG[name],fallback=name==='sommeil magique'?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a9 9 0 1 0 10 13A9 9 0 0 1 12 2Z" fill="#b5a6e3" stroke="#e9ddff" stroke-width=".6"/><path d="M15 3h6l-6 6h6" fill="none" stroke="#eee5ff" stroke-width="1.5" stroke-linejoin="round"/></svg>':name==='bannissement'?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V10a7 7 0 0 1 14 0v11" fill="#47385d" stroke="#cfb7f4" stroke-width="2"/><path d="m9 12 5 0-2-2m2 2-2 2" fill="none" stroke="#f4e3ff" stroke-width="1.7"/></svg>':bg3('magic');
    const outline=k==='immune'?'#9ca3af':'#a58c64';
    const arrow=k==='resist'?'<path d="M5 5.5 9 2 13 5.5" fill="none" stroke="#52d9ed" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>':k==='vulnerable'?'<path d="M5 2 9 5.5 13 2" fill="none" stroke="#f06068" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>':'';
    const shield=`<svg viewBox="0 0 18 20" aria-hidden="true"><path d="M9 1.2 16.3 4v7.1c0 3.8-3.6 6.4-7.3 7.8-3.7-1.4-7.3-4-7.3-7.8V4Z" fill="#121821" stroke="${outline}" stroke-width=".85" stroke-linejoin="round"/></svg>`;
    const mark=`<svg viewBox="0 0 18 20" aria-hidden="true">${arrow}</svg>`;
    return `<span class="lp-defenseicon ${k}" aria-hidden="true"><span class="lp-defshield">${shield}</span><span class="lp-defglyph">${d?bg3(d):fallback}</span><span class="lp-defmark">${mark}</span></span>`;
  }
  function defensePanel(c,st){
    const chip=(k,n,src)=>`<span class="lp-defensechip ${k}" title="${esc(DEF_LABEL[k]+' : '+n+' / '+src)}">${defenseIcon(k,n)}<span class="lp-deftext"><b>${esc(n)}</b><small>${esc(src)}</small></span><span class="lp-sr-only">${esc(DEF_LABEL[k])}</span></span>`;
    return `<div class="lp-defensechips" aria-label="Résistances, immunités et vulnérabilités">${defenseEntries(c,st).map(x=>chip(...x)).join('')}</div>`;
  }
  function combatSummary(c,st){
    const chars=(c.abil||[]).map((a,i)=>`<div class="lp-tile ab${CK('abil',c,a[0])}"${CA('abil',i,ABN[a[0]]||a[0])}><span>${abIc(a[0])}${esc(a[0])}</span><b>${esc(a[1])}</b><em>${esc(a[2])}</em></div>`).join('');
    const skills=(c.skills||[]).map((k,i)=>`<div class="lp-sk ${k[3]||'n'}${CK('skills',c,k[0])}" title="${esc(k[0])} (${k[1]}). Cliquer pour lancer"${CA('skill',i,k[0])}><i class="pm"></i><span>${skIc(k[0])}${esc(k[0])}</span><b>${signed(k[2])}</b></div>`).join('');
    return `<section class="lp-block lp-resb lp-combatsummary"><div class="lp-combatlayout"><div class="lp-combatleft"><h3>Ressources de combat</h3><div class="lp-slots">${slotRows(c,st,false)}</div></div><div class="lp-combatright"><h3>Caractéristiques et compétences</h3>${rollBar(c,st)}<div class="lp-quickabilities">${chars}</div><div class="lp-quickskills">${skills}</div></div></div><div class="lp-summaryfooter"><b>Équipé</b><div class="lp-equippedlinks">${equippedLinks(c,st,false)}</div>${defensePanel(c,st)}</div></section>`;
  }
  /* bandeau des objets equipes : une ligne par objet, bonus en texte, pouvoirs en pastilles */

  function cardTags(t,ritual,conc,active,castTime){
    return `<span class="lp-cardtype" aria-label="${esc(t)}"><span class="lp-tagconc" title="${active?'Concentration active':'Concentration requise'}">${conc?bg3('concentration'):''}</span><span class="lp-tagrit" title="Rituel">${ritual?bg3('ritual'):''}</span><span class="lp-tagact" title="${esc(t)}">${castTime?`<span class="lp-casttime">${esc(castTime)}</span>`:ico(t)}</span></span>`;
  }
  function resetCaption(r){return r?REST_LABEL[r.reset]||r.reset||'Recharge':'Recharge';}
  function spellCard(c,st,sp,inAction) {
    const key=sp.n,conc=st.conc===key,notEquipped=!isEq(c,st,sp.src),unprepared=sp.lst&&!(st.prep||[]).includes(key);
    const active=!!sp.defense&&(st.defenseEffects||[]).some(e=>e.spell===key&&isEq(c,st,e.source));
    const inactive=notEquipped||unprepared,{ps,cur}=pickPool(c,st,sp),spent=inactive||(!ps.length&&!active),limUsed=sp.lim&&st.used[key],origin=spellSource(c,sp);
    const tags=cardTags(displayAct(sp),sp.ritual,sp.c,conc,sp.t==='Hors combat'?(sp.castTime||'Variable'):null);
    const poolLabel=p=>{
      if(p.k==='pact')return 'Pacte '+c.pact.lvl;
      if(/^\d+$/.test(p.k))return 'Niv. '+p.k;
      if(p.k==='cantrip')return 'À volonté';
      if(p.k==='ritual')return 'Rituel';
      if(p.k.startsWith('free:')){const r=resOf(c,p.k.slice(5));return r&&r.max===1&&r.reset==='long'?'1/day':r?`${left(c,st,r.id)}/${r.max}`:p.s;}
      return p.s;
    };
    const reason=notEquipped?'Non équipé':unprepared?'Non préparé':!ps.length?'Épuisé':'';
    const slotPools=ps.filter(p=>p.k==='pact'||/^\d+$/.test(p.k)),special=ps.filter(p=>p.k!=='pact'&&!/^\d+$/.test(p.k));
    let src='',extra='';
    if(active)src='<span class="lp-slotchip lp-effect-active">Actif</span>';
    else if(spent)src=`<span class="lp-slotchip off">${reason}</span>`;
    else if(slotPools.length>1||slotPools.length&&special.length){
      src=`<select data-short="${esc(poolLabel(cur))}" class="lp-pool"  data-sp="${esc(key)}" aria-label="Emplacement ou source" title="${esc(cur.label||cur.s)}">${ps.map(p=>`<option value="${esc(p.k)}" ${p.k===cur.k?'selected':''}>${esc(poolLabel(p))}${p.k.startsWith('free:')?' / '+esc(resourceSource(c,resOf(c,p.k.slice(5)))):''}</option>`).join('')}</select>`;
    }else if(sp.cost){
      const r=resOf(c,sp.cost.res);
      src=`<span class="lp-slotchip" title="${esc(resetCaption(r))}">${['stones','echo'].includes(r.id)?'1/day':sp.cost.n+' ch. / '+left(c,st,r.id)}</span>`;
      extra=resetCaption(r);
    }else if(ps.length>1){
      src=`<div class="lp-poolchoices">${ps.map(p=>`<button type="button" class="lp-poolpick ${p.k===cur.k?'on':''}" data-act="poolpick" data-key="${esc(key)}" data-pool="${esc(p.k)}" title="${esc(p.label||p.s)}" aria-pressed="${p.k===cur.k}">${esc(poolLabel(p))}</button>`).join('')}</div>`;
    }else src=`<span class="lp-slotchip" title="${esc(cur.label||cur.s)}">${esc(poolLabel(cur))}</span>`;
    if(cur?.k?.startsWith('free:'))extra=resetCaption(resOf(c,cur.k.slice(5)));
    if(sp.cost&&!extra)extra=resetCaption(resOf(c,sp.cost.res));
    if(cur?.k==='ritual')extra='+10 min, hors combat';
    let btn=limUsed&&!inactive?`<button type="button" class="lp-cast lp-reset" data-act="unspend" data-key="${esc(key)}" title="Restaurer ce sort">Restaurer</button>`:`<button type="button" class="lp-cast" data-act="cast" data-key="${esc(key)}" ${spent?'disabled':''}>Lancer</button>`;
    if(inAction&&!inactive&&!spent&&!active&&!sp.heal&&(sp.atk||/attaque de sort/i.test(sp.d||'')||spellDice(c,sp,poolLvl(c,sp,cur,st))))btn=`<button type="button" class="lp-cast lp-jet" data-act="jetsp" data-key="${esc(key)}" title="Jet d'attaque et dégâts">Jet</button>`+btn;
    if(active)btn=`<button type="button" class="lp-cast lp-endspell" data-act="endspell" data-key="${esc(key)}" title="Terminer le sort (durée en jeu : ${esc(sp.duration||'')})">Terminer</button>`;
    if(!inAction){
      src=`<span class="lp-slotchip ${inactive?'off':''}">${notEquipped?'Non équipé':unprepared?'Non préparé':sp.lst?'Préparé':sp.src?'Via équipement':'Permanent'}</span>`;
      btn=sp.lst?`<button type="button" class="lp-cast lp-prepbtn ${unprepared?'':'selected'}" data-act="prep" data-key="${esc(key)}" aria-pressed="${!unprepared}">${unprepared?'Équiper':'Retirer'}</button>`:'';
      extra='';
    }
    return `<article class="lp-spell lp-hudcard lp-spellplain ${conc?'conc':''} ${inAction&&spent?'spent':''} ${inactive?'lp-inactive':''}" data-level="${sp.lv}">
      <button type="button" class="lp-sname" data-act="gopen" data-key="${esc(key)}" data-tip="s|${esc(key)}" aria-label="Détails : ${esc(key)}" title="${esc(origin+' | '+sp.d)}"><span class="lp-cardtitle"><b title="${esc(sp.n)}">${esc(sp.n)}</b>${sp.en?`<small class="lp-en">${esc(sp.en)}</small>`:''}</span>${tags}</button>
      <div class="lp-combatmeta"><span class="lp-range" title="${esc(sp.p||'')}">${bg3('target')}${esc(sp.p||'')}</span><span class="lp-dmgpreview">${damagePreview(sp.d)}</span></div>
      <div class="lp-spellorigin" title="${esc(origin+' / '+(sp.ruleSource||''))}">${esc(origin)}${extra?' / '+esc(extra):''}</div>${ctl(src,btn,'')}</article>`;
  }
  const searchBar=(q,ph='Rechercher',cls='')=>`<div class="lp-hudfilters lp-searchbar ${cls}"><input type="search" id="lp-q" value="${esc(q)}" placeholder="${ph}" aria-label="${ph}"></div>`;
  function actionFilters(q, act, includeOut) {
    return `<div class="lp-hudfilters"><input type="search" id="lp-q" value="${esc(q)}" placeholder="Rechercher" aria-label="Rechercher"><div class="lp-chips" aria-label="Filtrer par type d'action">${['all'].concat(includeOut?ACTS:ACTS.slice(0,3)).map(a=>`<button type="button" class="lp-chip ${act===a?'on':''}" data-act="actf" data-v="${esc(a)}" aria-pressed="${act===a}">${ico(a)}${a==='all'?'Tout':esc(a)}</button>`).join('')}</div></div>`;
  }
  function compactSpell(c,st,sp){
    const key=esc(sp.n),editable=!!sp.lst,prepared=editable&&(st.prep||[]).includes(sp.n)
    const inactive=!isEq(c,st,sp.src)||(editable&&!prepared)
    const available=!inactive&&!sp.loadoutHidden&&!(sp.defense&&(st.defenseEffects||[]).some(e=>e.spell===sp.n&&isEq(c,st,e.source)))&&poolsFor(c,st,sp).length>0
    const action=editable?(prepared?'Retirer':'Équiper'):'Détails'
    return `<button type="button" class="compact-spell ${available?'prepared':''} ${inactive?'inactive':''}" data-act="${editable?'prep':'gopen'}" data-key="${key}" data-tip="s|${key}" aria-label="${action} ${key}" ${editable?'aria-pressed="'+prepared+'"':''}>
      <span class="lp-cardtitle"><b>${key}</b>${sp.en?`<small class="lp-en">${esc(sp.en)}</small>`:''}</span>
      <span class="marker" aria-label="${esc(displayAct(sp))}">${ico(displayAct(sp))}</span>
      ${editable?`<span class="toggle-label">${action}</span>`:`<span class="fixed">${sp.loadoutHidden?'Hors liste':sp.src?(inactive?'Non porté':'Objet'):'Permanent'}</span>`}</button>`
  }
  function spellsPanel(c,st){
    const compact=true
    const prepared=c.spells.filter(sp=>sp.lst&&(st.prep||[]).includes(sp.n))
    function heading(lv){
      const parts=[]
      for(const l of c.lists||[]){
        const spells=c.spells.filter(sp=>sp.lst===l.id&&sp.lv===lv)
        if(!spells.length)continue
        const selected=prepared.filter(sp=>sp.lst===l.id)
        const n=selected.filter(sp=>sp.lv===lv).length
        const prefix=c.lists.length>1?l.nom.split(' (')[0]+' ':''
        if(!lv)parts.push(prefix+n+'/'+(l.cant||'∞'))
        else {
          const total=selected.filter(sp=>sp.lv>0).length
          parts.push(prefix+n+' préparé'+(n===1?'':'s')+' ('+total+'/'+(l.max||'∞')+' au total)')
        }
      }
      const title=lv?'Niveau '+lv:'Cantrips'
      if(!parts.length)return title
      if(!lv&&parts.length===1)return title+' - '+esc(parts[0])
      return title+' - '+parts.map(v=>'<span>'+esc(v)+'</span>').join('')
    }

    const nq=nrm0(view.q.trim()),list=c.spells.filter(s=>(view.act==='all'||displayAct(s)===view.act)&&(!nq||nrm0(s.n+' '+(s.en||'')+' '+s.d+' '+spellSource(c,s)).includes(nq)));
    const levels=[...new Set(list.map(s=>s.lv))].sort((a,b)=>a-b);
    const counters=(c.lists||[]).map(l=>{const selected=c.spells.filter(s=>s.lst===l.id&&(st.prep||[]).includes(s.n));return `<span><b>${esc(l.nom)}</b> : ${selected.filter(s=>s.lv===0).length}${l.cant?'/'+l.cant:''} cantrips / ${selected.filter(s=>s.lv>0).length}${l.max?'/'+l.max:''} sorts</span>`;}).join('');
    return `<div class="lp-loadoutsummary">${counters}</div>${actionFilters(view.q,view.act,true)}${levels.map(lv=>{
      const ls=list.filter(s=>s.lv===lv).sort((a,b)=>a.n.localeCompare(b.n,'fr'));
      return `<h4 class="lp-lvh prep7">${heading(lv)}</h4><div class="${compact?'compact-grid':'lp-grid lp-hotgrid lp-spellgrid'}">${ls.map(s=>compact?compactSpell(c,st,s):spellCard(c,st,s,false)).join('')}</div>`;
    }).join('')||'<p class="lp-empty">Aucun résultat.</p>'}`;
  }
  function featsPanel(c,st) {
    const fs=c.feats||[],q=nrm0(view.q.trim()),gs=[...new Set(fs.map(f=>f.grp))];
    const matches=(f)=>!q||nrm0(f.n+' '+(f.en||'')+' '+f.d).includes(q);
    const card=(f,i)=>{
      const r=f.res&&resOf(c,f.res),unlearned=/^Pas acquis\b/i.test(f.d||''),t=f.act!=null?f.act:featType(f);
      const l=r?left(c,st,r.id):null;
      const status=unlearned?'Non acquis':r?`${l}/${r.max}`:t||'Passif';
      const txt=unlearned?'Capacité future':r?REST_LABEL[r.reset]||r.reset:t?'Voir Actions':'Permanent';
      return `<article class="lp-spell lp-hudcard lp-spellplain lp-featcard ${unlearned?'lp-inactive':''}" data-tip="f|${i}">
      <button type="button" class="lp-sname" data-act="detail" data-spec="f|${i}" data-tip="f|${i}"><span class="lp-cardtitle"><b>${esc(f.n)}</b>${f.en?`<small class="lp-en">${esc(f.en)}</small>`:''}</span>${cardTags(t,false,false,false)}</button>
      <p class="lp-featsummary">${esc(f.d)}</p>${ctl(`<span class="lp-slotchip" title="${esc(txt)}">${esc(status)}</span>`,'','')}</article>`;
    };
    return `${searchBar(view.q)}${gs.map(g=>{const rows=fs.map((f,i)=>({f,i})).filter(({f})=>f.grp===g&&matches(f));return rows.length?`<h4 class="lp-lvh">${esc(g)}<small>${rows.length}</small></h4><div class="lp-grid lp-hotgrid lp-spellgrid">${rows.map(({f,i})=>card(f,i)).join('')}</div>`:'';}).join('')||'<p class="lp-empty">Aucune capacité.</p>'}`;
  }
  function pwState(c, st, o) {
    if (o.sp) { const sp = c.spells.find(x => x.n === o.sp); if (sp) { const pk = pickPool(c, st, sp); return { kind: 'sp', sp, pk, spent: pk.ps.length === 0, txt: pk.ps.length ? (sp.lim || sp.res ? '1 / jour' : pk.cur.s) : (sp.lim && st.used[sp.n] ? 'Utilisé' : 'Aucune ressource') }; } }
    if (o.res) { const l = left(c, st, o.res), r = resOf(c, o.res); return { kind: 'res', spent: l < o.cost, txt: r.max > 1 ? `${l}/${r.max} charges` : (l ? 'Disponible' : 'Utilisé') }; }
    return null;
  }
  const RARITIES={"philippa":{"la main du reliquaire":"artifact","fragment of avarice's true name (flesh)":"artifact","sovereign glue":"legendary","interdimensional chalk":"legendary","requiem de la reine-morte":"veryrare","omen, broken sky":"veryrare","horizon brulee":"veryrare","satellite du monde enseveli":"veryrare","scythe de la lithurgie des cendres":"veryrare","balance et entropie":"veryrare","caput tauri":"veryrare","cuirasse auree":"veryrare","potion of regeneration":"veryrare","collier anti-magie":"rare","hat of refuge":"rare","pyrrite bracers":"rare","potion de l'avant-poste":"rare","bandle scout mushroom":"rare","echo de guede nibo":"rare","scry totem":"rare","rapier of the drowned corsair":"uncommon","botte d'aller faire un tour":"uncommon","bourse a confettis dramatiques":"uncommon","glove of appreciation":"uncommon","magic mustache":"uncommon","masque voile-peste":"uncommon","soft-skin potion":"uncommon","water-breathing orb":"uncommon"},"harfang":{"baton de l'assistant":"rare","delegate's plumage":"veryrare","fukuro kaen":"veryrare","dague d'honnetete":"rare","potion de l'avant-poste":"rare","pierres de communication":"uncommon","shield, +1":"uncommon","potion of healing (greater)":"uncommon","potion of poison":"uncommon"},"jane":{"fragment of avarice's true name (blasphemy)":"artifact","pickpocket l'imperatrice":"legendary","chaine du serpent de fer":"veryrare","la machoire":"veryrare","parchemin d'invisibilite superieure":"rare","potion de reptation":"rare","potion of flying":"veryrare","shadow-cat armor":"veryrare","ruin, hollow reign":"veryrare","dagger of absorption":"veryrare","flesh brazier":"veryrare","fleches brasier":"veryrare","empress rune of reign":"veryrare","vial of eternal anger":"rare","arc des scories":"rare","croc du gentleman":"rare","flame tongue dagger":"rare","potion de reputation":"rare","charge de breche alchimique":"rare","dagger of venom":"rare","lathander's relic":"rare","orbe de vision distante":"rare","vial of eternal hunger":"rare","l'etreinte de la veuve":"uncommon","sending stones":"uncommon","boussole des ecumes":"uncommon","grimoire de glyphe de garde":"uncommon","herbe de faille sechee":"uncommon","huile de scorpion noir":"uncommon","huile d'anguille electrique":"uncommon","lanterne des profondeurs":"uncommon","masque voile-peste":"uncommon","sceau de silence portatif":"uncommon","water-breathing orb":"uncommon"}};
  const rarityRank=(o,c)=>['common','uncommon','rare','veryrare','legendary','artifact'].indexOf(rarityOf(o,c));
  function rarityOf(o,c){return RARITIES[c?.id||view.char]?.[nrm0(o?.n||'')]||(libOf(o)||{}).rarity||'common';}
  const rarityLabel = r => ({common:'Commun',uncommon:'Peu commun',rare:'Rare',veryrare:'Très rare',legendary:'Légendaire',artifact:'Artefact',unknown:'Rareté non renseignée'})[r]||'Rareté non renseignée';
  /* ---------- Arsenal (Philippa) : tirage de la Loi d'Equilibre ---------- */
  const ARS_META = {
    'Death': ['XIII', 'DEATH', 'circle', 'Nécrose'],
    'Justice': ['XI', 'JUSTICE', 'diamond', 'Reliquary Rend'],
    'Empress': ['III', 'THE EMPRESS', 'crown', 'Ciel brisé'],
    'Star': ['XVII', 'THE STAR', 'star', 'Arc-Beam'],
    'Chariot': ['VII', 'THE CHARIOT', 'arch', 'Percussion'],
    'Lovers': ['VI', 'THE LOVERS', 'twin', 'Balance'],
    'Sun': ['XIX', 'THE SUN', 'sun', 'Quiet Passing'],
    'World': ['XXI', 'THE WORLD', 'ring', 'Orbite'],
    'Hanged Man': ['XII', 'THE HANGED MAN', 'tri', '']
  };
  const arsKey = a => String(a || '').replace(/^The\s+/i, '').trim();
  function arsPool(c) { return (c.weapons || []).filter(w => w.arc && !w.perma && ARS_META[arsKey(w.arc)]); }
  function arsFixed(c) { return (c.weapons || []).find(w => w.arc && w.perma && ARS_META[arsKey(w.arc)]); }
  // Eight text-free illustrated tarot backgrounds, packed into one opaque WebP atlas.
  const ARS_ART={Death:0,Empress:1,Star:2,Chariot:3,Lovers:4,Sun:5,World:6,'Hanged Man':7};
  /* etat purement visuel (jamais sauvegarde) */
  let arsHold=false,arsStack=false,arsBusy=false,arsLit=false,arsW=0,arsRO=null,arsTm=[];
  const arsLater=(f,ms)=>{arsTm.push(setTimeout(f,ms));};
  const arsClear=()=>{arsTm.forEach(clearTimeout);arsTm=[];};
  /* cadre hextech : or gravé, filets verts incrustés, coins et gemmes. Format 240x390, contour arrondi. */
  const ARS_COR='<path d="M5 46V28a23 23 0 0 1 23-23h18" stroke="#d9af73" stroke-width="3"/><path d="M11 40V30a19 19 0 0 1 19-19h10" stroke="#7ff0b0" stroke-width="1.2" stroke-opacity=".85"/><path d="M22 22l5 5-5 5-5-5z" fill="#1a4a33" stroke="#e0b87a" stroke-width="1.2"/><path d="M22 25l2.200 2.200L22 29.400l-2.200-2.200z" fill="#7ff0b0" stroke="none"/>';
  const ARS_MID='<path d="M120 1.500l12 10-12 10-12-10z" fill="#1a4a33" stroke="#e0b87a" stroke-width="1.600"/><path d="M120 6.500l5.500 5-5.500 5-5.500-5z" fill="#7ff0b0" stroke="none"/><path d="M96 11.500h-14M144 11.500h14" stroke="#7ff0b0" stroke-width="1.200" stroke-opacity=".7"/>';
  function arsFrame(){
    return '<svg class="ax-frame" viewBox="0 0 240 390" fill="none" aria-hidden="true">'
      +'<rect x="1.500" y="1.500" width="237" height="387" rx="17" stroke="#ad8451" stroke-width="3"/>'
      +'<rect x="5.200" y="5.200" width="229.600" height="379.600" rx="13.500" stroke="#855e3b" stroke-width="1.600"/>'
      +'<rect x="9" y="9" width="222" height="372" rx="10" stroke="#e0b87a" stroke-opacity=".5" stroke-width=".9"/>'
      +'<rect x="12.500" y="12.500" width="215" height="365" rx="7.500" stroke="#2f9a63" stroke-width="1.300"/>'
      +ARS_COR+'<g transform="translate(240 0) scale(-1 1)">'+ARS_COR+'</g><g transform="translate(0 390) scale(1 -1)">'+ARS_COR+'</g><g transform="translate(240 390) scale(-1 -1)">'+ARS_COR+'</g>'
      +ARS_MID+'<g transform="translate(0 390) scale(1 -1)">'+ARS_MID+'</g>'
      +'<path d="M6 195l6 6-6 6M234 195l-6 6 6 6" stroke="#e0b87a" stroke-width="1.400"/></svg>';
  }
  /* recap lisible sur la carte : attaque, degats, pouvoirs et sorts (aucun clic) */
  function arsInfo(w){
    const dm=String(w.dmg||'').replace(/\s*\(\s*(\d+)\s*attaques?\s*\)/i,' x$1'),mult=/ x(\d+)$/.exec(dm);
    const dtxt=mult?mult[1]+'x '+dm.replace(/ x\d+$/,''):dm;
    const pw=(w.pw||[]).slice(0,6);
    const pname=x=>{const lb=/^Forme \d+$/.test(x.n)&&/:\s*(.+)$/.exec(x.sp||'');return lb?x.n+' : '+lb[1].charAt(0).toUpperCase()+lb[1].slice(1):x.n;};
    const rows=pw.map(x=>`<li><b class="ax-t ${esc(x.a||'')}">${esc(x.a||'')}</b><span class="ax-pn">${esc(pname(x))}</span>${x.r?`<em>${esc(x.r)}</em>`:''}${x.d?`<small>${esc(x.d)}</small>`:''}</li>`).join('');
    const more=(w.pw||[]).length>6?`<li class="ax-more">+${(w.pw||[]).length-6} autres</li>`:'';
    return `<span class="ax-inf">${w.hit||dtxt?`<span class="ax-atk"><b>${esc(w.hit||'')}</b>${dtxt?`<span>${esc(dtxt)}</span>`:''}</span>`:''}${rows||more?`<ul>${rows}${more}</ul>`:''}</span>`;
  }
  function arsFace(w,m){
    const art=w.img?`<img class="ax-weapon" src="${esc(w.img)}" alt="" decoding="async" draggable="false">`:'';
    return `<span class="ax-face" data-art="${ARS_ART[arsKey(w.arc)]??0}"><img class="ax-fveve" src="img/ui/veve-gran-brijit.webp" alt="" decoding="async" draggable="false"><span class="ax-num">${m[0]}</span><span class="ax-art">${art}</span>${arsInfo(w)}<span class="ax-cap"><span class="ax-arc">${m[1]}</span><strong class="ax-name">${esc(w.n)}</strong></span><i class="ax-flash"></i>${arsFrame()}</span>`;
  }
  function arsBack(){return `<span class="ax-back"><img class="ax-bveve" src="img/ui/veve-gran-brijit.webp" alt="" decoding="async" draggable="false">${arsFrame()}</span>`;}
  function arsCan(i,a){return a.phase==='idle'||(a.phase==='pick'&&!a.rev.includes(i))||(a.phase==='choose'&&a.rev.includes(i));}
  /* geometrie : tout est calcule depuis la largeur de la scene */
  function arsGeo(W){
    const rw=Math.round(Math.max(104,Math.min(W*.4,236))),rh=Math.round(rw*1.625);
    const fw=Math.round(Math.max(58,Math.min(W*.17,150))),fh=Math.round(fw*1.625),arc=Math.round(fh*.16);
    return {W,rw,rh,fw,fh,arc,sc:fw/rw,ds:Math.min(.85,fw/rw*1.4),H:Math.round(rh+fh+arc+90)};
  }
  /* pose d'une carte : x,y depuis le centre de la scene, rotation, echelle, z, retard */
  function arsPose(i,a,g,n){
    const rev=a.rev||[],ri=rev.indexOf(i),settled=a.phase==='done'&&!arsHold;
    const deck=(z)=>({x:(i-n/2)*.55,y:22-i*.7,r:((i*37)%7-3)*.9,s:g.ds,z:z??i,d:0});
    if(arsStack||a.phase==='idle')return deck();
    if(settled){
      if(i===a.pick)return {x:0,y:-8,r:0,s:Math.max(.88,Math.min(1.6,(g.H-70)/g.rh,(g.W-24)/g.rw)),z:300,d:380};
      const o=deck();o.d=(i%n)*40;return o;
    }
    if(ri>=0){
      const two=rev.length>1;
      const sv=two?Math.max(1,Math.min(1.22,(g.W-30)/(2*g.rw))):1.1;return {x:two?(ri?1:-1)*(g.rw*sv/2+8):0,y:-g.H/2+12+g.rh*sv/2,r:0,s:sv,z:100+ri,d:0};
    }
    const fan=[];for(let k=0;k<n;k++)if(!rev.includes(k))fan.push(k);
    const k=fan.indexOf(i),m=fan.length,t=m>1?k/(m-1)*2-1:0;
    const half=Math.min((g.W-g.fw)/2-10,(m-1)*g.fw*.34);
    return {x:t*half,y:g.H/2-14-g.fh/2+t*t*g.arc,r:t*12,s:g.sc,z:k+1,d:k*45};
  }
  function arsCard(w,i){
    return `<button type="button" class="ax-card" data-act="ars-draw" data-i="${i}" aria-label="Carte ${i+1}" aria-disabled="false"><img class="ax-spinveve" src="img/ui/veve-gran-brijit.webp" alt="" aria-hidden="true"><i class="ax-boom"></i><span class="ax-float"><span class="ax-flipper">${arsBack()}${arsFace(w,ARS_META[arsKey(w.arc)])}</span></span></button>`;
  }
  function arsNote(a,st){
    if(a.phase==='idle')return 'Action bonus : touche le paquet pour le mélanger et révéler deux arcanes.';
    if(a.phase==='pick')return `Révèle ${2-a.rev.length} carte${2-a.rev.length>1?'s':''} de ton choix.`;
    if(a.phase==='choose')return "Choisis l'arme à invoquer.";
    return st&&!st.eq.includes(a.name)?`${esc(a.name||'')} a été invoquée, puis rangée.`:`${esc(a.name||'')} est invoquée. Durée : une heure.`;
  }
  /* toutes les cartes de l'arsenal, faces visibles */
  function arsGallery(c){
    const list=arsPool(c).concat(arsFixed(c)?[arsFixed(c)]:[]);
    if(!list.length)return '';
    return `<div class="ax-block ax-gal"><h3>Toutes tes cartes</h3><div class="ax-gal-grid">${list.map(w=>`<div class="ax-gc" title="${esc(w.n)}">${arsFace(w,ARS_META[arsKey(w.arc)])}</div>`).join('')}</div></div>`;
  }
  function arsenalPanel(c,st){
    const pool=arsPool(c);
    let a=st.ars=st.ars||{phase:'idle',deck:[],rev:[],pick:null};
    if(a.phase!=='idle'&&((a.deck||[]).length!==pool.length||new Set(a.deck).size!==pool.length||a.deck.some(n=>!pool.some(w=>w.n===n))))a=st.ars={phase:'idle',deck:[],rev:[],pick:null};
    const order=a.phase==='idle'?pool:a.deck.map(n=>pool.find(w=>w.n===n));
    queueMicrotask(()=>arsSync(true));
    return `<section class="lp-arx" data-phase="${a.phase}" data-revealed="${a.rev.length}"><div class="ax-block ax-main"><header class="ax-head"><span class="ax-kicker">Loi de l'Équilibre</span><h2>Arsenal du Pacte</h2><p class="ax-note" role="status" aria-live="polite">${arsNote(a,st)}</p><span class="ax-progress">${a.rev.length} / 2 arcanes révélés</span></header>
      <div class="ax-stage">${order.map((w,i)=>arsCard(w,i)).join('')}</div>
      <footer class="ax-foot"><button type="button" class="lp-cast heal ax-new" data-act="ars-draw">Nouveau tirage</button></footer></div>${arsGallery(c)}</section>`;
  }
  function arsSync(snap){
    const el=root&&root.querySelector('.lp-arx');if(!el)return;
    const cfg=cfgOf('philippa'),st=S(view.char),a=st&&st.ars;if(!a||!cfg)return;
    const stage=el.querySelector('.ax-stage'),W=stage.clientWidth;if(!W)return;
    const cards=[...stage.querySelectorAll('.ax-card')],n=cards.length,g=arsGeo(W);
    arsW=W;el.style.setProperty('--rw',g.rw+'px');stage.style.height=g.H+'px';
    el.dataset.phase=a.phase;el.dataset.revealed=a.rev.length;
    if(snap)el.classList.add('snap');
    cards.forEach(card=>{
      const i=+card.dataset.i,p=arsPose(i,a,g,n),settled=a.phase==='done'&&!arsHold;
      const flip=!arsStack&&a.phase!=='idle'&&a.rev.includes(i)&&!(settled&&i!==a.pick);
      card.style.width=g.rw+'px';card.style.height=g.rh+'px';
      card.style.transform=`translate(-50%,-50%) translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) rotate(${p.r.toFixed(2)}deg) scale(${p.s.toFixed(4)})`;
      card.style.zIndex=p.z;card.style.transitionDelay=snap?'0ms':p.d+'ms';
      card.classList.toggle('flip',flip);
      card.classList.toggle('choosable',!arsStack&&a.phase==='choose'&&a.rev.includes(i));
      card.classList.toggle('chosen',a.pick===i);
      card.classList.toggle('lit',a.phase==='done'&&a.pick===i&&(!arsHold||arsLit));
      const can=!arsStack&&arsCan(i,a);
      card.dataset.act=a.phase==='idle'?'ars-draw':'ars-card';
      card.setAttribute('aria-label',flip?a.deck[i]:'Carte '+(i+1));card.setAttribute('aria-disabled',String(!can));card.tabIndex=can?0:-1;
    });
    const nt=el.querySelector('.ax-note');if(nt)nt.innerHTML=arsNote(a,st);
    const pg=el.querySelector('.ax-progress');if(pg)pg.textContent=a.rev.length+' / 2 arcanes révélés';
    if(snap){void el.offsetWidth;requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.remove('snap')));}
    if(typeof ResizeObserver==='function'){
      if(!arsRO)arsRO=new ResizeObserver(()=>{const s=root&&root.querySelector('.lp-arx .ax-stage');if(s&&Math.abs(s.clientWidth-arsW)>1)arsSync(true);});
      arsRO.disconnect();arsRO.observe(stage);
    }
  }
  function arsMotion(){return typeof matchMedia==='function'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;}
  function arsBurst(host,x,y,n){
    if(!arsMotion()||!host||!host.isConnected)return;
    for(let k=0;k<n;k++){const p=document.createElement('i');p.className='ax-spark';const ang=Math.random()*Math.PI*2,dist=40+Math.random()*110;p.style.cssText=`left:${x}px;top:${y}px;--dx:${Math.round(Math.cos(ang)*dist)}px;--dy:${Math.round(Math.sin(ang)*dist)}px;--t:${650+Math.round(Math.random()*500)}ms`;host.appendChild(p);setTimeout(()=>p.remove(),1300);}
  }
  function arsPulse(stage,n,count){if(!stage||!n)return;const b=n.getBoundingClientRect(),r=stage.getBoundingClientRect();arsBurst(stage,b.left+b.width/2-r.left,b.top+b.height/2-r.top,count);}
  function arsUnlock(el){arsBusy=false;if(el&&el.isConnected)el.classList.remove('busy');}
  function arsDraw(cfg){
    if(arsBusy)return;arsClear();
    const old=S(cfg.id).ars,el0=root&&root.querySelector('.lp-arx');
    const start=()=>{
      const pool=arsPool(cfg).slice();for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
      arsHold=false;arsLit=false;
      S(cfg.id).ars={phase:'pick',deck:pool.map(w=>w.n),rev:[],pick:null};saveQuiet(cfg.id);
      if(!arsMotion()){arsStack=false;render();return;}
      arsStack=true;arsBusy=true;render();
      const el=root.querySelector('.lp-arx'),stage=el&&el.querySelector('.ax-stage');if(!el||!stage||!el.animate){arsStack=false;arsSync(true);arsBusy=false;return;}
      el.classList.add('busy');
      // melange : deux passes, les moities du paquet s'ecartent et se rejoignent
      requestAnimationFrame(()=>{
        const cards=[...stage.querySelectorAll('.ax-float')],d=Math.round(parseFloat(getComputedStyle(el).getPropertyValue('--rw'))*.62)||80;
        cards.forEach((f,i)=>{const s=i%2?1:-1,o=s*d,r=s*7;
          f.animate([{transform:'none',offset:0},{transform:`translateX(${o}px) rotate(${r}deg)`,offset:.22},{transform:'none',offset:.44},{transform:`translateX(${-o*.8}px) rotate(${-r}deg)`,offset:.66},{transform:'none',offset:.88},{transform:'none',offset:1}],{duration:900,delay:i*28,easing:'cubic-bezier(.4,0,.2,1)'});});
      });
      arsLater(()=>{arsStack=false;arsSync();},1150);
      arsLater(()=>arsUnlock(el),1150+cards2(el)*45+800);
    };
    const cards2=el=>el.querySelectorAll('.ax-card').length;
    if(old&&old.phase!=='idle'&&el0){
      // le paquet se reforme d'abord : carte choisie comprise, tout retourne dans le deck
      arsStack=true;arsBusy=true;el0.classList.add('busy');arsHold=false;arsSync();arsLater(start,950);
    }else start();
  }
  /* finale : la carte choisie tourne sur elle-meme (vévé), detonation, l'arme s'illumine, le reste retourne dans le deck */
  function arsFinale(){
    if(!arsMotion()){arsHold=false;arsSync();return;}
    arsHold=true;arsLit=false;arsBusy=true;arsClear();
    arsLater(()=>{
      const el=root&&root.querySelector('.lp-arx'),card=el&&el.querySelector('.ax-card.chosen'),stage=el&&el.querySelector('.ax-stage');
      if(!card){arsHold=false;arsBusy=false;arsSync();return;}
      el.classList.add('busy');card.classList.add('spin');
      const fl=card.querySelector('.ax-flipper'),ft=card.querySelector('.ax-float');
      fl.animate([{transform:'rotateY(180deg)'},{transform:'rotateY(1260deg)'}],{duration:1500,easing:'cubic-bezier(.5,0,.2,1)'});
      ft.animate([{transform:'scale(1)'},{transform:'scale(1.1)',offset:.55},{transform:'scale(1)'}],{duration:1500,easing:'ease-in-out'});
      arsLater(()=>{
        const c=root&&root.querySelector('.lp-arx .ax-card.chosen');if(!c)return;
        arsLit=true;c.classList.remove('spin');c.classList.add('boom','lit');
        c.querySelector('.ax-float').animate([{transform:'scale(1)'},{transform:'scale(1.14)',offset:.25},{transform:'scale(1)'}],{duration:520,easing:'cubic-bezier(.2,.8,.3,1)'});
        arsPulse(c.closest('.ax-stage'),c,40);
      },1480);
      arsLater(()=>{arsHold=false;arsSync();},2650);
      arsLater(()=>{arsLit=false;arsUnlock(root&&root.querySelector('.lp-arx'));},2650+9*40+1000);
    },40);
  }
  function arsClick(act,b){
    const c=view.char,cfg=cfgOf(c);if(!cfg||c!=='philippa')return;
    const a=S(c).ars=S(c).ars||{phase:'idle',deck:[],rev:[],pick:null};
    if(arsBusy)return;
    if(act==='ars-draw')return arsDraw(cfg);
    if(act!=='ars-card')return;
    const i=+b.dataset.i,el=root.querySelector('.lp-arx');if(!el||!Number.isInteger(i)||i<0||i>=a.deck.length)return;
    if(a.phase==='pick'&&!a.rev.includes(i)&&a.rev.length<2){
      a.rev.push(i);if(a.rev.length===2)a.phase='choose';arsSync();saveQuiet(c);
      const stage=el.querySelector('.ax-stage');
      if(arsMotion())arsLater(()=>{const n=root&&root.querySelector(`.lp-arx .ax-card[data-i="${i}"]`);if(n)arsPulse(stage,n,16);},620);
      return;
    }
    if(a.phase==='choose'&&a.rev.includes(i)){
      a.pick=i;a.phase='done';a.name=a.deck[i];arsHold=arsMotion();arsLit=false;
      if(!S(c).eq.includes(a.name))toggleEq(c,a.name);else{saveQuiet(c);render();}
      arsFinale();
    }
  }

  /* objets dont l'emplacement ne se devine pas au nom : table explicite (nom normalise -> emplacement) */
  const ARMORY_OVERRIDES = {
    "pendentif du petit ronron":'neck',"echo de guede nibo":'neck',"scry totem":'neck',"medaille de guerre de la veyra":'neck',
    "lathander's relic":'neck',"symbole de culte en pierre gravee":'neck',"broche en or clan anadori":'neck',
    "chevaliere d'or de keras tauroc":'ring',"magic mustache":'head',
    "harnais de salamandre":'chest',"veste peau de soleil":'chest',"uniforme de ceremonie ordre de la racine":'chest',"fine clothes":'chest',
    "chaine du serpent de fer":'weapon',"l'etreinte de la veuve":'weapon',"hache etrange":'weapon',
    "arrows":'ammo',"glove of appreciation":'gloves',"bracelet de cuivre":'gloves'
  };
  const ARMORY_IMAGES = new Set(["arc-des-scories","balance-et-entropie","caput-tauri","chaine-du-serpent-de-fer","dague-d-absorption","demi-plaque-de-pyrrah-forge","fleche-brasier","fragment-d-avarice","horizon-brulee","la-main-du-reliquaire","omen-broken-sky","premiere-flamme","pyrrite-bracers","rapiere-of-drowned-corsair","requiem-de-la-reine-morte","satellite-du-monde-enseveli","scythe-de-la-lithurgie-des-cendres"]);
  function armorSlot(item, library) {
    const forced = ARMORY_OVERRIDES[nrm0(item.n || '')];
    if (forced) return forced;
    const label = nrm0([item.n, item.type, library.type].filter(Boolean).join(' '));
    if (/anneau|\bring\b|pickpocket/.test(label)) return 'ring';
    if (/bouclier|\bshield\b|off.hand/.test(label)) return 'offhand';
    if (/munition|fleche|carreau|ammunition|\barrows?\b|\bbolts?\b/.test(label)) return 'ammo';
    if (/collier|amulette|necklace|pendant/.test(label)) return 'neck';
    if (/casque|chapeau|hat of|helmet|masque|capuche|couronne/.test(label)) return 'head';
    if (/cape|cloak|plumage/.test(label)) return 'cloak';
    if (/gant|glove|bracer|bracelet/.test(label)) return 'gloves';
    if (/pantalon|jambiere|leggings|pants/.test(label)) return 'legs';
    if (/botte|\bboots?\b|chaussure/.test(label)) return 'feet';
    if (/^(sac|bag|besace)\b/.test(label)) return 'bag';
    if (item.hit != null || library.weapon) return /dague|dagger|poignard|\bkris\b/.test(nrm0(item.n || '')) ? 'dagger' : 'weapon';
    if (item.ac?.base || library.ac?.base || /armor|armure|cuirasse/.test(label)) return 'chest';
    return '';
  }
  function armoryModel(c, st) {
    const entries = [];
    function add(item, library, kind, key, on, fixed, tip) {
      const slot = armorSlot(item, library);
      if (!slot) return;
      const slug=nrm0(item.n).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
      const image = [item.img, item.image, library.img, library.image].find(src => typeof src === 'string' && /^img\//.test(src)) ||
        (ARMORY_IMAGES.has(slug)?'img/items/'+slug+'.webp':'');
      const weapon = library.weapon || item;
      const staff = /baton|staff|fukuro kaen/.test(nrm0(item.n));
      const traits = nrm0([item.note, weapon.note, weapon.prop, weapon.properties, library.type].filter(Boolean).join(' '));
      /* le gantelet de pacte permanent de Philippa (eqExcl) n'occupe pas une main tenue : ses armes a deux mains passent en main secondaire sans verrouiller le reste */
      const twoHanded = /two.handed|deux mains|\b2m\b|\barbalete lourde\b/.test(traits) && !(c.id==='harfang' && staff) && !(c.eqExcl && slot==='weapon' && !fixed);
      const light = !twoHanded && !staff && /finesse|light|legere?|dague|dagger|epee courte/.test(traits);
      const secondary = slot==='weapon' && !c.eqExcl && light;
      /* emplacements que l'objet peut occuper : la dague a sa gaine mais peut aussi se tenir en main ; avec une arme de pacte permanente (eqExcl), l'arme choisie passe en main secondaire */
      const accept = slot==='ring' ? ['ring-left','ring-right'] :
        slot==='dagger' ? (twoHanded ? ['dagger'] : ['dagger','weapon','offhand']) :
        slot==='weapon' ? (secondary || (c.eqExcl && !twoHanded && !fixed) ? ['weapon','offhand'] : ['weapon']) : [slot];
      entries.push({ id:kind+'|'+key, kind, key, name:item.n, slot, on, fixed, image, twoHanded, secondary, accept, tip, rarity:rarityOf(item,c) });
    }
    const gear = [...c.weapons, ...(c.gear || [])].filter(item => ownedGear(c,st,item.n) && !/attaque à mains nues|attaque sournoise/i.test(item.n) && (!item.fixed || item.perma));
    for (const item of gear) {
      const held = st.items.find(it => it.n === item.n && it.qty > 0);
      add(item, (held && libOf(held)) || {}, 'gear', item.n, st.eq.includes(item.n) || item.perma, item.fixed || item.perma, 'w|'+item.n);
    }
    for (const it of st.items) {
      const library = libOf(it) || {};
      if (it.qty > 0 && !gear.some(item=>item.n===it.n)) add(it,library,'item',it.id,st.libeq.includes(it.id),false,'i|'+it.id);
    }
    const occupied = new Map(), pending = [];
    for (const entry of entries.filter(item=>item.on)) {
      if (MULTI_SLOT.includes(entry.slot)) pending.push(entry);
      else if (!occupied.has(entry.slot)) occupied.set(entry.slot,entry);
    }
    pending.sort((a,b)=>(b.fixed?1:0)-(a.fixed?1:0));
    const twoHandedOn = pending.some(item=>item.twoHanded);
    for (const entry of pending) {
      const choices = entry.accept.filter(key=>!(key==='offhand' && twoHandedOn && !entry.twoHanded));
      const preferred = st.armorySlots?.[entry.id];
      const slot = [preferred,...choices].find(key=>choices.includes(key)&&!occupied.has(key));
      if (slot) occupied.set(slot,entry);
    }
    return { entries, occupied };
  }
  const MULTI_SLOT = ['ring','weapon','dagger'];
  function equipPanel(c, st) {
    const armory=armoryModel(c,st);
    const q=nrm0(view.q.trim()), toks=q?q.split(/\s+/):[], hit=t=>toks.every(k=>t.includes(k));
    const invOf=n=>(st.items||[]).filter(it=>it.n===n&&it.qty>0).map(it=>(libOf(it)||{}).d||'').join(' ');
    const matches=w=>!q||hit(nrm0(w.n+' '+(w.note||'')+' '+(w.arc||'')+' '+invOf(w.n)));
    const itemMatch=it=>{const cat=(c.items||[]).find(x=>x.n===it.n),L=libOf(it);return !q||hit(nrm0([it.n,it.note,cat&&cat.d,cat&&cat.note,L&&L.n,L&&(L.alias||[]).join(' '),L&&L.d,L&&L.flavor,L&&L.type].filter(Boolean).join(' ')));};
    /* carte compacte au format des sorts : titre, resume sur 3 lignes, pied de commande ; le texte complet est dans la bulle (1 s de survol) */
    const mini=o=>`<article class="lp-spell lp-hudcard lp-spellplain lp-itemcard rarity-${o.rar} ${o.cls||''}" ${o.click||''} tabindex="0" data-tip="${esc(o.tip)}"${o.on!=null?` aria-pressed="${o.on}"`:''}>
      <div class="lp-sname"><span class="lp-cardtitle"><b>${esc(o.name)}</b><small class="lp-en lp-rarityname">${rarityLabel(o.rar)}${o.sub?' / '+esc(o.sub):''}</small></span></div>${o.del||''}
      ${o.chain?`<span class="lp-chainpos">${o.chain}</span>`:''}<p class="lp-featsummary">${o.sum}</p><div class="lp-ctl"><div class="c1">${o.left||''}</div><div class="c2">${o.right||''}</div></div></article>`;
    const delB=id=>`<button type="button" class="lp-xdel" data-act="itdel" data-id="${esc(id)}" aria-label="Supprimer l'objet" title="Supprimer">×</button>`;
    const card = w0 => {
      const w = effW(c, st, w0), fx = w.fixed || w.perma, on = fx || st.eq.includes(w.n), inv=w.inventory?st.items.find(it=>it.n===w.n&&it.qty>0):null;
      const libInv=w._lib?st.items.find(it=>it.n===w.n&&it.qty>0):null, it0=inv||libInv;
      const stat=w.hit||w.dmg?`<b class="lp-wstat">${w.hit?esc(w.hit):''}${w.hit&&w.dmg?' | ':''}${w.dmg?esc(w.dmg):''}</b> `:'';
      const qty=it0?(it0.max?` / ${Math.max(0,it0.max-it0.used)}/${it0.max}`:` / ×${it0.qty}`):'';
      const left=`<span class="lp-eqstate ${on?'on':''}">${w.perma?'Permanent':on?'Équipé':''}${qty}</span>`;
      const una=attNeeds(c,w.n)&&!attOn(c,st,w.n);
      const cons=!!(inv&&isConsumable(c,inv));
      const useBtn=inv&&(cons||on&&inv.max)?`<button type="button" class="lp-cast sm" data-act="ituse" data-id="${esc(inv.id)}" ${(inv.max&&inv.used>=inv.max)||una?'disabled':''}>Utiliser</button>`:'';
      const right=useBtn||(fx?'':`<button type="button" class="lp-cast sm" data-act="eq" data-key="${esc(w.n)}">${on?'Ranger':'Équiper'}</button>`);
      return mini({rar:rarityOf(w,c),name:w.n,sub:una?'À attuner':'',chain:chainBtn(c,st,w.n),cls:`${on?'on':'off'} ${fx?'fx':''} ${una?'unatt':''}`,on:cons?null:on,del:libInv?delB(libInv.id):'',sum:stat+esc(dcify(c,w.note)),left:cons?`<span class="lp-eqstate">${qty.replace(/^ \/ /,'')}</span>`:left,right,tip:'w|'+w.n,click:fx||cons?'':`data-act="eq" data-key="${esc(w.n)}"`});
    };
    const wl = c.weapons.filter(w=>!w.fixed&&!/attaque à mains nues|attaque sournoise/i.test(w.n)).filter(matches).sort((a,b)=>rarityRank(b,c)-rarityRank(a,c)), ne = eqNames(c, st).filter(n => c.weapons.some(w => w.n === n)).length;
    const rest=(st.items||[]).filter(it=>{const g=inventoryGear(c,it.n);if(g)return false;const L=libOf(it);return !(L&&(L.weapon||L.ac||L.spd));}).filter(itemMatch).sort((a,b)=>rarityRank(b,c)-rarityRank(a,c));
    const accessories=rest.filter(it=>armory.entries.some(item=>item.kind==='item'&&item.key===it.id) && !isConsumable(c,it));
    const consumables=rest.filter(it=>!accessories.includes(it));
    const itemCard=(it,acc)=>{
      const cat=(c.items||[]).find(x=>x.n===it.n),L=libOf(it),l=it.max-it.used,spent=it.max?l<=0:it.qty<=0,eqd=(st.libeq||[]).includes(it.id),rar=rarityOf(cat||it,c);
      const desc=itemDesc(c,it), una=attNeeds(c,it.n)&&!attOn(c,st,it.n);
      const left=it.max?`<button type="button" class="lp-stp" data-act="itchg" data-id="${esc(it.id)}" data-d="1" aria-label="Dépenser une charge">−</button><b class="lp-cnt">${l}/${it.max}</b><button type="button" class="lp-stp" data-act="itchg" data-id="${esc(it.id)}" data-d="-1" aria-label="Récupérer une charge" ${isConsumable(c,it)?'disabled':''}>+</button>`
        :`<button type="button" class="lp-stp" data-act="itqty" data-id="${esc(it.id)}" data-d="-1" aria-label="Retirer un">−</button><b class="lp-cnt">x${it.qty}</b><button type="button" class="lp-stp" data-act="itqty" data-id="${esc(it.id)}" data-d="1" aria-label="Ajouter un">+</button>`;
            if(acc){
        /* accessoire porte : meme pied que les armes (etat + bouton Equiper / Ranger), Utiliser en plus quand il a des charges */
        const use=eqd&&it.max?`<button type="button" class="lp-cast sm" data-act="ituse" data-id="${esc(it.id)}" ${spent||una?'disabled':''}>Utiliser</button>`:'';
        return mini({rar,name:it.n,sub:una?'À attuner':'',chain:chainBtn(c,st,it.n),cls:`${eqd?'on':'off'} ${spent?'spent':''} ${una?'unatt':''}`,on:eqd,del:delB(it.id),sum:esc(desc),left:`<span class="lp-eqstate ${eqd?'on':''}">${eqd?'Équipé':''}${it.max?` / ${l}/${it.max}`:''}</span>`,right:use+`<button type="button" class="lp-cast sm" data-act="libeq" data-id="${esc(it.id)}">${eqd?'Ranger':'Équiper'}</button>`,tip:'i|'+it.id});
      }
      const right=(L&&L.fx&&L.fx.restoreMax)?`<button type="button" class="lp-cast sm" data-act="libdrink" data-id="${esc(it.id)}" ${it.qty<=0?'disabled':''}>Boire</button>`
        :(L&&L.eq)?(`<button type="button" class="lp-cast sm" data-act="libeq" data-id="${esc(it.id)}">${eqd?'Ranger':'Équiper'}</button>`)
        :`<button type="button" class="lp-cast sm" data-act="ituse" data-id="${esc(it.id)}" ${spent||una?'disabled':''}>Utiliser</button>`;
      return mini({rar,name:it.n,sub:una?'À attuner':'',chain:chainBtn(c,st,it.n),cls:`${eqd?'on':'fx'} ${spent?'spent':''} ${una?'unatt':''}`,del:delB(it.id),sum:esc(desc),left,right,tip:'i|'+it.id});
    };
    const gl=(c.gear||[]).filter(w=>!w.inventory||st.items.some(it=>it.n===w.n&&it.qty>0)).filter(matches).sort((a,b)=>rarityRank(b,c)-rarityRank(a,c));
    return `<div class="lp-eqbar">${searchBar(view.q,'Rechercher dans mon inventaire','lp-narrow')}<button type="button" class="lp-addobj" data-act="libopen"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Ajouter un nouvel objet</button></div>${attBlock(c,st)}<h4 class="lp-lvh">Armes<small>${ne} équipée${ne > 1 ? 's' : ''}</small></h4><div class="lp-grid lp-hotgrid lp-spellgrid">${wl.map(card).join('')}</div>
      ${(c.gear||[]).length?`<h4 class="lp-lvh">Objets équipables</h4><div class="lp-grid lp-hotgrid lp-spellgrid">${gl.map(card).join('')}</div>`:''}
      ${accessories.length?`<h4 class="lp-lvh">Accessoires</h4><div class="lp-grid lp-hotgrid lp-spellgrid">${accessories.map(it=>itemCard(it,true)).join('')}</div>`:''}
      <h4 class="lp-lvh">Consommables<small>${consumables.length}</small></h4><div class="lp-grid lp-hotgrid lp-spellgrid lp-consumables">${consumables.map(it=>itemCard(it)).join('')||'<p class="lp-empty">Aucun objet.</p>'}</div>`;
  }
  /* description affichee pour un objet d'inventaire : fiche du perso, sinon bibliotheque (le texte "objet de lore" generique ne masque jamais un vrai effet) */
  function itemDesc(c, it) {
    const cat=(c.items||[]).find(x=>x.n===it.n),L=libOf(it),lore=cat&&/^Objet de lore, sans effet/.test(cat.d||'');
    return (cat&&cat.d&&!lore&&cat.d)||(L&&L.d)||(cat&&cat.d)||it.note||'';
  }
  /* fenetre "Ajouter un objet" : liste a la D&D Beyond (nom + couleur de rarete), filtre par saisie */
  function libPopup() {
    if (!view.libopen) return ''; const c = view.char && cfgOf(view.char); if (!c) return ''; const st = S(c.id);
    const toks = nrm0(String(view.libq || '').trim()).split(/\s+/).filter(Boolean), RK = ['common', 'uncommon', 'rare', 'veryrare', 'legendary', 'artifact', 'unknown'];
    const hits = !toks.length ? [] : LIBS.filter(x => { const ws = nrm0([x.n].concat(x.alias || []).join(' ')).split(/[^a-z0-9]+/).filter(Boolean); return toks.every(t => ws.some(w => w.startsWith(t))); }).sort((a, b) => RK.indexOf(a.rarity) - RK.indexOf(b.rarity) || a.n.localeCompare(b.n, 'fr'));
    const own = x => (st.items || []).filter(it => it.lib === x.id || (!it.lib && libOf(it) === x)).reduce((n, it) => n + it.qty, 0);
    return `<div class="lp-ov" data-act="kwx"><div class="lp-pop lp-libpop" role="dialog" aria-modal="true" aria-label="Ajouter un objet"><button type="button" class="lp-px" data-act="kwx" aria-label="Fermer">×</button>
      <h3>Ajouter un objet</h3>
      <div class="lp-hudfilters lp-searchbar"><input type="search" id="lp-libq" value="${esc(view.libq || '')}" placeholder="Chercher un objet à ajouter" aria-label="Chercher un objet à ajouter" autocomplete="off"></div>
      <ul class="lp-liblist">${hits.map(x => `<li class="lp-lrow rarity-${esc(x.rarity)}"><button type="button" class="lp-cast sm" data-act="libadd" data-key="${esc(x.id)}">Ajouter</button><span class="lp-lname">${esc(x.n)}</span>${own(x) ? `<small class="lp-lown">x${own(x)}</small>` : ''}</li>`).join('') || `<li class="lp-empty">${toks.length ? 'Aucun objet trouvé.' : 'Tape le début d\'un nom : « p », « par », « parchemin »…'}</li>`}</ul>
      <details class="lp-custom"><summary>Objet personnalisé</summary><div class="lp-add"><input id="lp-in-n" type="text" placeholder="Nom de l'objet" aria-label="Nom"><input id="lp-in-q" type="number" min="1" inputmode="numeric" placeholder="Qté" aria-label="Quantité"><input id="lp-in-c" type="number" min="0" inputmode="numeric" placeholder="Charges" aria-label="Charges"><button type="button" data-act="itadd">Ajouter</button></div></details></div></div>`;
  }

  /* ---------- Forme sauvage (Shapeshift) : catalogue, fiche de la bete, PV de forme ---------- */
  let WSJ = null, WSM = {};
  const WSAB = ['FOR', 'DEX', 'CON', 'INT', 'SAG', 'CHA'];
  const WSSK = { Perception: 'SAG', 'Discrétion': 'DEX', 'Athlétisme': 'FOR' };
  const SPL = { walk: 'sol', fly: 'vol', swim: 'nage', climb: 'escalade', burrow: 'fouissement' };
  const wmod = s => Math.floor((s - 10) / 2);
  const hasWS = c => !!WSJ && !!resOf(c, 'ws');
  const pbOf = c => parseInt(((c.bonus || []).find(b => b[0] === 'Maîtrise') || [0, '+2'])[1], 10) || 2;
  const wsHours = c => Math.max(1, Math.floor((((c.fiche || {}).niveau) || 2) / 2));
  const wsPaths = {
    fly: 'M2.5 8c3.5 0 6 1.6 9.5 6 3.5-4.4 6-6 9.5-6-.8 5.2-4.3 8.6-9.5 9.6C6.800 16.600 3.300 13.200 2.500 8z',
    swim: 'M3 12c3-4.200 8-5 12-2l5.500-3.300v10.600L15 14c-4 3-9 2.200-12-2zM8.500 11.100h.01',
    climb: 'M8 3v18M16 3v18M8 7.500h8M8 12h8M8 16.500h8',
    snow: 'M12 3v18M4.200 7.500l15.600 9M4.200 16.500l15.600-9M9.500 4.800L12 7.300l2.500-2.500M9.500 19.200L12 16.700l2.500 2.500',
    jungle: 'M12 21V9M12 9c-.500-3.500-3-5.500-7.500-5.500.500 3.500 3 5.500 7.500 5.500zM12 9c.500-3.500 3-5.500 7.500-5.500-.500 3.500-3 5.500-7.500 5.500zM12 14c-1.500-2.500-4.500-3-7.500-2 1.800 2.800 4.800 3.500 7.500 2zM12 14c1.500-2.500 4.500-3 7.500-2-1.800 2.800-4.800 3.500-7.500 2z',
    ocean: 'M2.500 9c2.500-3 5-3 7.500 0s5 3 7.500 0c1.500-1.800 2.800-2.200 4-1.800M2.500 15c2.500-3 5-3 7.500 0s5 3 7.500 0c1.500-1.800 2.800-2.200 4-1.800',
    desert: 'M10.500 21V6a2 2 0 0 1 4 0v15M14.500 12.500h2.300a1.700 1.700 0 0 0 1.700-1.700V8.500M10.500 15.500H8.200a1.700 1.700 0 0 1-1.700-1.700V11M4 21h16',
    forest: 'M12 3l5.500 7.500h-3.200L18.500 16H5.500l4.200-5.500H6.500zM12 16v5',
    plain: 'M3 19h18M5.500 19c0-3.200.800-5.500 2-7M10 19c0-4.200 1-7.200 2.800-9.200M14.500 19c0-3.200.800-5.500 2.200-7M18.500 19c0-2.200.600-4 1.500-5.300',
    marsh: 'M7 21V7M7 7c-1.200-.500-1.800-1.800-1.500-3.500 1.500.600 2.300 1.800 1.500 3.500zM13 21V5M13 5c-1.200-.500-1.800-1.800-1.500-3.500 1.500.600 2.300 1.800 1.500 3.500zM18 21V10M3 21h18',
    mountain: 'M2.500 20l7-12.500 4 7 2.800-4L21.500 20z'
  };
  const wsIco = k => `<svg class="lp-hudsvg lp-wsico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${wsPaths[k] || wsPaths.plain}"/></svg>`;
  const WSKEYICO = { vol: 'fly', nage: 'swim', escalade: 'climb', neige: 'snow', jungle: 'jungle', ocean: 'ocean', desert: 'desert', foret: 'forest', plaine: 'plain', marais: 'marsh', montagne: 'mountain' };
  const wsHas = (b, k) => k === 'vol' ? !!b.spd.fly : k === 'nage' ? !!b.spd.swim : k === 'escalade' ? !!b.spd.climb : (b.tags || []).includes(k);
  function spdParts(s) {
    const ks = Object.keys(s), main = ks.reduce((m, k) => s[k] > s[m] ? k : m, s.walk != null ? 'walk' : ks[0]);
    const others = ks.filter(k => k !== main).map(k => `${SPL[k]} ${s[k]} ft`);
    return { v: s[main], main, sub: (main !== 'walk' ? [SPL[main]] : []).concat(others).join(', '), all: ks.map(k => `${SPL[k]} ${s[k]} ft`).join(', ') };
  }
  function formStats(c, st, b) {
    const pb = pbOf(c), AB = { FOR: 0, DEX: 1, CON: 2, INT: 3, SAG: 4, CHA: 5 };
    const ab = (c.abil || []).map((a, i) => i < 3 ? [a[0], b.abil[i], signed(wmod(b.abil[i]))] : a);
    const mod = i => parseInt(ab[i][2], 10) || 0, omod = i => parseInt(c.abil[i][2], 10) || 0;
    const saves = (c.saves || []).map((s, i) => i < 3 ? [s[0], signed(mod(i) + (s[2] ? pb : 0)), s[2]] : s);
    const skills = (c.skills || []).map(k => {
      let t = k[2]; const i = AB[k[1]]; if (i < 3) t += mod(i) - omod(i);
      if (b.skills && b.skills[k[0]] != null) t = Math.max(t, mod(AB[WSSK[k[0]] || k[1]]) + pb);
      return [k[0], k[1], t, k[3]];
    });
    const init0 = parseInt(((c.bonus || []).find(x => x[0] === 'Initiative') || [0, '+0'])[1], 10) || 0, init = init0 - omod(1) + mod(1);
    const perc = skills.find(k => k[0] === 'Perception'), pp = 10 + (perc ? perc[2] : mod(4));
    let acv = b.ac; const acp = [`${b.n} ${b.ac}`];
    ((c.acfx || {}).form || []).forEach(([n, v]) => { if (isEq(c, st, n)) { acv += v; acp.push(`${n} +${v}`); } });
    (c.gear || []).filter(g => g._lib && g.ac && g.ac.add && !g.ac.cat && isEq(c, st, g.n)).forEach(g => { acv += g.ac.add; acp.push(`${g.n} +${g.ac.add}`); });
    (st.elixirs || []).filter(x => x.ac).forEach(x => { acv += x.ac; acp.push(`${x.n} +${x.ac}`); });
    acv = acxApply(c, st, acv, acp, false, false);
    const sp = spdParts(b.spd), sv = {};
    [].concat(((c.fiche || {}).sens) || [], b.senses || []).forEach(t => { const m = /^(.*?)\s+(\d+)\s*ft$/.exec(t); if (m) sv[m[1]] = Math.max(sv[m[1]] || 0, +m[2]); });
    const senses = Object.keys(sv).map(k => `${k} ${sv[k]} ft`);
    return { pb, ab, saves, skills, init, pp, ac: { v: acv, parts: acp }, spd: { v: sp.v, parts: [`Forme : ${sp.all}`], sub: sp.sub }, senses, mod };
  }
  function formOf(c, st) {
    const f = st && st.form; if (!f || !WSM[f.id] || !resOf(c, 'ws')) return null;
    const b = WSM[f.id], fs = formStats(c, st, b);
    const cv = Object.assign({}, c, { abil: fs.ab, saves: fs.saves, skills: fs.skills, bonus: [['Maîtrise', '+' + fs.pb], ['Initiative', signed(fs.init)], ['Perc. passive', String(fs.pp)]] });
    return { b, f, fs, cv };
  }
  function bAct(c, b, a) {
    const pb = pbOf(c), m = x => wmod(b.abil[WSAB.indexOf(x)]), o = { dc: 0, hit: null, dmg: '', dice: '', flat: 0 };
    if (a.type === 'melee' || a.type === 'ranged') {
      o.hit = pb + m(a.ab);
      if (a.fixed != null) { o.flat = a.fixed; o.dmg = `${a.fixed} ${a.dtype}`; }
      else { o.dice = a.dice; o.flat = m(a.ab); o.dmg = `${a.dice}${o.flat ? signed(o.flat) : ''} ${a.dtype}`; }
    }
    if (a.dcab) o.dc = 8 + pb + m(a.dcab);
    o.txt = String(a.extra || '').replace('{dc}', o.dc);
    return o;
  }
  const bTraitText = (c, b, t) => String(t.d || '').replace('{dc}', 8 + pbOf(c) + wmod(b.abil[0]));
  function bActBody(c, b, a) {
    const o = bAct(c, b, a);
    let h = `<h3>${esc(a.n)}</h3>${a.en ? `<span class="lp-en">${esc(a.en)}</span>` : ''}<p class="lp-pm">${ico(a.t)} ${esc(a.t)}<i class="gap"></i>${esc(b.n)}</p>`;
    if (o.hit != null) h += `<p><b>${a.type === 'ranged' ? 'Attaque à distance' : 'Attaque au corps à corps'}</b> : toucher ${signed(o.hit)} (maîtrise ${pbOf(c)} + ${a.ab} ${signed(wmod(b.abil[WSAB.indexOf(a.ab)]))}), ${a.reach ? 'allonge ' + esc(a.reach) : 'portée ' + esc(a.rng)}, une cible. Touché : ${nl(o.dmg)}.</p>`;
    if (o.txt) h += `<p>${nl(o.txt)}</p>`;
    if (o.dc) h += `<p class="lp-pm">DD ${o.dc} = 8 + maîtrise ${pbOf(c)} + ${a.dcab} ${signed(wmod(b.abil[WSAB.indexOf(a.dcab)]))}</p>`;
    return h;
  }
  function beastBody(c, st, b) {
    const fs = formStats(c, st, b), sp = spdParts(b.spd);
    let h = `<h3>${esc(b.n)}</h3>${b.en ? `<span class="lp-en">${esc(b.en)}</span>` : ''}<p class="lp-pm">${esc(b.size)} bête<i class="gap"></i>FP ${esc(b.crt)}<i class="gap"></i>Durée ${wsHours(c)} h</p>`;
    h += `<p class="lp-sbline"><b>CA</b> ${fs.ac.v}<i class="gap"></i><b>PV</b> ${b.hp}<i class="gap"></i><b>Init</b> ${signed(fs.init)}<i class="gap"></i><b>Vitesse</b> ${esc(sp.all)}</p>`;
    h += `<div class="lp-sbab">${fs.ab.map(a => `<span><i>${esc(a[0])}</i><b>${esc(a[1])}</b><em>${esc(a[2])}</em></span>`).join('')}</div>`;
    h += `<p class="lp-pm">${esc(fs.senses.join(', ') || 'Aucun sens particulier')}<i class="gap"></i>Perception passive ${fs.pp}</p>`;
    if (b.note) h += `<p class="lp-hl">${esc(b.note)}</p>`;
    (b.traits || []).forEach(t => { h += `<p><b>${esc(t.n)}</b> : ${nl(bTraitText(c, b, t))}</p>`; });
    b.actions.forEach(a => { const o = bAct(c, b, a); h += `<p><b>${esc(a.n)}</b> (${esc(a.t)}) : ${o.hit != null ? `toucher ${signed(o.hit)}, ${nl(o.dmg)}. ` : ''}${nl(o.txt)}</p>`; });
    return h + '<p class="lp-src">Formes bâties sur le SRD 5.1 (CC BY 4.0, Wizards of the Coast LLC). Maîtrise, DD et attaques recalculés avec la maîtrise de Harfang.</p>';
  }
  function wsMorph(id, bid) {
    const c = cfgOf(id), st = S(id), b = WSM[bid], r = resOf(c, 'ws'); if (!b || !r) return;
    if (left(c, st, 'ws') <= 0) return toast('Plus de Forme sauvage disponible');
    const prev = formOf(c, st);
    st.res.ws = (st.res.ws || 0) + 1; st.form = { id: b.id, hp: b.hp, max: b.hp, used: {} };
    view.wsc = null; view.tab = 'actions'; view.q = ''; view.act = 'all';
    return say(id, `Se transforme en ${b.n} (${b.hp} PV, reste ${left(c, st, 'ws')}/${r.max} Forme sauvage)${prev ? ', quitte ' + prev.b.n : ''}`, 'res');
  }
  function wsEnd(id) {
    const c = cfgOf(id), st = S(id), fm = formOf(c, st); st.form = null; if (view.tab === 'shape') view.q = '';
    return fm ? say(id, `Reprend sa forme (${st.hp}/${c.hp} PV)`, 'res') : save(id, null);
  }
  function jetBeast(id, aid) {
    const c = cfgOf(id), st = S(id), fm = formOf(c, st); if (!fm) return;
    const a = fm.b.actions.find(x => x.id === aid); if (!a) return;
    const o = bAct(c, fm.b, a); if (o.hit == null) return toast('Pas de jet pour cette action');
    const at = atkLine(o.hit), crit = at.nat === 20, L = [at.txt + (crit ? ' (critique)' : at.nat === 1 ? ' (échec critique)' : '')];
    if (a.fixed != null) L.push(`Dégâts ${a.fixed}`);
    else {
      const m = /^(\d+)d(\d+)$/.exec(o.dice), n = (+m[1]) * (crit ? 2 : 1), rs = []; for (let i = 0; i < n; i++) rs.push(rd(+m[2]));
      const tot = Math.max(1, rs.reduce((x, y) => x + y, 0) + o.flat); L.push(`Dégâts ${tot} (${n}d${m[2]} [${rs.join(', ')}]${o.flat ? ' ' + signed(o.flat) : ''})`);
    }
    return showRoll(id, `${a.n} (${fm.b.n})`, L, null, at.tot);
  }
  function wsFilterList() {
    return [['vol', 'Volant'], ['nage', 'Nage'], ['escalade', 'Escalade']].concat(((WSJ && WSJ.terrains) || []).map(t => [t[0], t[1]]));
  }
  function wsCard(c, st, b, fm) {
    const active = fm && fm.b.id === b.id, rem = left(c, st, 'ws'), ask = view.wsc === b.id, sp = spdParts(b.spd), fs = formStats(c, st, b);
    const mv = Object.keys(b.spd).map(k => `<span title="${esc(SPL[k])} ${b.spd[k]} ft">${k === 'walk' ? bg3('move') : wsIco(k === 'fly' ? 'fly' : k === 'swim' ? 'swim' : 'climb')}${b.spd[k]}</span>`).join('');
    const tg = (b.tags || []).map(t => { const d = ((WSJ.terrains || []).find(x => x[0] === t) || [t, t])[1]; return `<span title="${esc(d)}">${wsIco(WSKEYICO[t])}</span>`; }).join('');
    const ctrl = active ? `<span class="lp-slotchip on">Forme active</span>` : ask
      ? `<div class="lp-wsask"><span>Brûle 1 Forme sauvage (reste ${rem - 1}/${resOf(c, 'ws').max})</span><div><button type="button" class="lp-cast go" data-act="ws-go" data-id="${esc(b.id)}">Confirmer</button><button type="button" class="ghost" data-act="ws-ask" data-id="${esc(b.id)}">Annuler</button></div></div>`
      : `<button type="button" class="lp-cast lp-wsmorph" data-act="ws-ask" data-id="${esc(b.id)}" ${rem <= 0 ? 'disabled' : ''}>${fm ? 'Changer de forme' : 'Morph'}</button>`;
    return `<article class="lp-wscard ${active ? 'on' : ''}">
      <button type="button" class="lp-wsimg" data-act="detail" data-spec="b|${esc(b.id)}" aria-label="Détails : ${esc(b.n)}"><span class="ph">${wsIco(WSKEYICO[(b.tags || [])[0]] || 'plain')}</span>${b.img ? `<img src="img/liveplay/shapeshift/${esc(b.file)}.webp" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}<span class="cr">FP ${esc(b.crt)}</span></button>
      <div class="lp-wsbody"><h4>${esc(b.n)}${b.en ? `<small>${esc(b.en)}</small>` : ''}</h4>
        <div class="lp-wsstats"><span title="Classe d'armure"><i>CA</i><b>${fs.ac.v}</b></span><span title="Points de vie de la forme"><i>PV</i><b>${b.hp}</b></span><span title="Initiative"><i>Init</i><b>${signed(fs.init)}</b></span></div>
        <div class="lp-wsmv" title="${esc(sp.all)}">${mv}</div></div>
      <div class="lp-wsact">${ctrl}</div></article>`;
  }
  function shapePanel(c, st) {
    const fm = formOf(c, st), r = resOf(c, 'ws'), sel = view.wsf || [], q = nrm0((view.q || '').trim());
    const terr = {}; ((WSJ && WSJ.terrains) || []).forEach(t => { terr[t[0]] = t[1]; });
    const list = (WSJ ? WSJ.beasts : []).filter(b => sel.every(k => wsHas(b, k)) && (!q || nrm0(b.n + ' ' + b.en + ' ' + (b.tags || []).map(t => terr[t] || t).join(' ')).includes(q)));
    const chips = wsFilterList().map(([k, l]) => `<button type="button" class="lp-chip ${sel.includes(k) ? 'on' : ''}" data-act="wsf" data-v="${esc(k)}" aria-pressed="${sel.includes(k)}" title="${esc(l)}">${wsIco(WSKEYICO[k])}${esc(l)}</button>`).join('');
    const head = `<section class="lp-wshead"><div class="lp-wscount"><b>Forme sauvage</b><span class="lp-wsinline">${gpips(c, r, st.res.ws || 0, false)}</span><small>${left(c, st, 'ws')}/${r.max} restante${r.max > 1 ? 's' : ''}. Durée ${wsHours(c)} h.</small></div>${fm ? `<div class="lp-wscur"><span>Transformé : <b>${esc(fm.b.n)}</b> ${fm.f.hp}/${fm.f.max} PV</span><button type="button" data-act="ws-end">Reprendre sa forme</button></div>` : ''}</section>`;
    return `${head}<div class="lp-hudfilters lp-wsfilters"><input type="search" id="lp-q" value="${esc(view.q)}" placeholder="Rechercher une forme" aria-label="Rechercher une forme"><div class="lp-chips" aria-label="Filtrer les formes">${chips}</div></div>${list.length ? `<div class="lp-wsgrid">${list.map(b => wsCard(c, st, b, fm)).join('')}</div>` : '<p class="lp-empty">Aucune forme ne correspond à ces filtres.</p>'}`;
  }
  function formActions(c, st, fm) {
    const b = fm.b, q = nrm0(view.q.trim()), filter = view.act, cols = { 'Action': [], 'Action bonus': [], 'Réaction': [] };
    b.actions.forEach(a => {
      const o = bAct(c, b, a), spec = `ba|${b.id}|${b.actions.indexOf(a)}`, used = a.once && (st.form.used || {})[a.id];
      const meta = o.hit != null ? `<span class="lp-meta"><span title="Bonus au toucher">${hud('target')} ${signed(o.hit)}</span><span>${damageText(o.dmg)}</span></span>` : `<span class="lp-meta">${o.dc ? 'DD ' + o.dc : esc(a.type === 'text' ? 'Capacité' : '')}</span>`;
      const ctrl = o.hit != null ? ctl('<span class="lp-slotchip lp-status">À volonté</span>', `<button type="button" class="lp-cast" data-act="bjet" data-id="${esc(a.id)}">Jet</button>`, '')
        : a.once ? ctl(`<span class="lp-slotchip ${used ? 'off' : ''}">${used ? 'Utilisé' : 'Disponible'}</span>`, `<button type="button" class="lp-cast" data-act="bonce" data-id="${esc(a.id)}">${used ? 'Récupérer' : 'Utiliser'}</button>`, '')
        : ctl('<span class="lp-slotchip lp-status">À volonté</span>', `<button type="button" class="lp-cast lp-detailbtn" data-act="detail" data-spec="${esc(spec)}">Détails</button>`, '');
      const html = `<article class="lp-spell lp-act lp-hudcard lp-spellplain ${used ? 'spent' : ''}"><button type="button" class="lp-sname" data-act="detail" data-spec="${esc(spec)}" data-tip="${esc(spec)}"><span class="lp-cardtitle"><b title="${esc(a.n)}">${esc(a.n)}</b>${a.en ? `<small class="lp-en">${esc(a.en)}</small>` : ''}</span>${cardTags(a.t, false, false, false)}</button><div class="lp-mrow">${meta}</div><div class="lp-spellorigin" title="${esc(b.n)}">${esc(b.n)}</div>${ctrl}</article>`;
      if (cols[a.t] && (filter === 'all' || filter === a.t) && (!q || nrm0(a.n + ' ' + (a.en || '') + ' ' + (a.extra || '')).includes(q))) cols[a.t].push(html);
    });
    const content = Object.keys(cols).filter(k => cols[k].length).map(k => `<section class="lp-actionband"><h3 class="lp-actionheading">${ico(k)}${esc(k)} <small>${cols[k].length}</small></h3><div class="lp-grid lp-hotgrid lp-spellgrid">${cols[k].join('')}</div></section>`).join('');
    const tr = (b.traits || []).filter(t => !q || nrm0(t.n + ' ' + (t.en || '') + ' ' + t.d).includes(q)).map(t => `<article class="lp-spell lp-hudcard lp-spellplain lp-featcard"><button type="button" class="lp-sname" data-act="detail" data-spec="bt|${esc(b.id)}|${b.traits.indexOf(t)}" data-tip="bt|${esc(b.id)}|${b.traits.indexOf(t)}"><span class="lp-cardtitle"><b>${esc(t.n)}</b>${t.en ? `<small class="lp-en">${esc(t.en)}</small>` : ''}</span></button><p class="lp-featsummary">${esc(bTraitText(c, b, t))}</p>${ctl('<span class="lp-slotchip">Passif</span>', `<button type="button" class="lp-cast lp-detailbtn" data-act="detail" data-spec="bt|${esc(b.id)}|${b.traits.indexOf(t)}">Détails</button>`, '')}</article>`).join('');
    const banner = `<p class="lp-formnote">Sous forme de ${esc(b.n.toLowerCase())}, les sorts, attaques d'armes et pouvoirs d'objets sont inactifs. Les bonus passifs et la concentration en cours sont conservés.</p>`;
    return `${banner}${actionFilters(view.q, view.act, true)}${content || '<p class="lp-empty">Aucune action disponible.</p>'}${tr ? `<h4 class="lp-lvh lp-actionlevel">Traits de la forme</h4><div class="lp-grid lp-hotgrid lp-spellgrid">${tr}</div>` : ''}`;
  }
  function formSummary(c, st, fm) {
    const { b, f, fs, cv } = fm;
    const chars = cv.abil.map((a, i) => `<div class="lp-tile ab${CK('abil', c, a[0])}"${CA('abil', i, ABN[a[0]] || a[0])}><span>${abIc(a[0])}${esc(a[0])}</span><b>${esc(a[1])}</b><em>${esc(a[2])}</em></div>`).join('');
    const skills = cv.skills.map((k, i) => `<div class="lp-sk ${k[3] || 'n'}${CK('skills', c, k[0])}" title="${esc(k[0])} (${k[1]}). Cliquer pour lancer"${CA('skill', i, k[0])}><i class="pm"></i><span>${skIc(k[0])}${esc(k[0])}</span><b>${signed(k[2])}</b></div>`).join('');
    const rows = [['Forme', `${b.n} (${b.size.toLowerCase()}, FP ${b.crt})`], ['PV de forme', `${f.hp}/${f.max}`], ['PV de Harfang', `${st.hp}/${c.hp}`], ['Vitesse', fs.spd.parts[0].replace('Forme : ', '')], ['Sens', fs.senses.join(', ') || 'Aucun'], ['Durée', `${wsHours(c)} h`]];
    return `<section class="lp-block lp-resb lp-combatsummary lp-formsummary"><div class="lp-combatlayout"><div class="lp-combatleft"><h3>Forme sauvage</h3><dl class="lp-formdl">${rows.map(r => `<div><dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd></div>`).join('')}</dl></div><div class="lp-combatright"><h3>Caractéristiques et compétences</h3>${rollBar(c,st)}<div class="lp-quickabilities">${chars}</div><div class="lp-quickskills">${skills}</div></div></div><div class="lp-summaryfooter"><b>Équipé</b><div class="lp-equippedlinks">${equippedLinks(c, st, false)}</div>${defensePanel(c, st)}</div></section>`;
  }
  const BLOCKED_IN_FORM = ['cast', 'jetsp', 'pwuse', 'rpw', 'rhit', 'rdmg', 'itjet', 'ituse', 'libdrink', 'resd', 'elixpick'];
  function actionsPanel(c, st) {
    const cols={'Action':[],'Action bonus':[],'Réaction':[]}, q=nrm0(view.q.trim()), filter=view.act;
    const add=(t,html,search,group=-1,off=false)=>{if(cols[t] && (filter==='all'||filter===t) && (!q||nrm0(search).includes(q))) cols[t].push({html,group,off});};
    const head=(t,name,en,attrs,k)=>`<button type="button" class="lp-sname" ${attrs||''}><span class="lp-cardtitle"><b title="${esc(name)}">${esc(name)}</b>${en?`<small class="lp-en">${esc(en)}</small>`:''}</span>${cardTags(t,false,false,false)}</button>`;
    const card=(t,name,en,attrs,meta,ctrl,cls,k,origin='')=>`<article class="lp-spell lp-act lp-hudcard lp-spellplain ${cls||''}">${head(t,name,en,attrs,k||'magic')}<div class="lp-mrow">${meta}</div><div class="lp-spellorigin" title="${esc(origin)}">${esc(origin)}</div>${ctrl||ctl('<span class="lp-slotchip lp-status">À volonté</span>',`<button type="button" class="lp-cast lp-detailbtn" ${attrs||''}>Détails</button>`,'')}</article>`;
    const eqw=c.weapons.filter(w=>w.fixed||w.perma||st.eq.includes(w.n)).map(w=>effW(c,st,w));
    eqw.filter(w=>(w.hit||w.dmg)&&!/attaque sournoise|sneak attack/i.test(w.n)).forEach(w=>{
      const m=damageRx().exec(w.dmg||''), k=m?damageKind(m[3]):'slashing';
      add('Action',card('Action',w.n,'Attaque',`data-act="detail" data-spec="w|${esc(w.n)}" data-tip="w|${esc(w.n)}"`,`<span class="lp-meta">${w.hit?`<span title="Bonus au toucher">${hud('target')} ${esc(w.hit)}</span>`:''}<span>${damageText(w.dmg)}</span></span>`,'','',k),w.n+' attaque '+w.dmg);
    });
    const linked=new Set();
    eqw.forEach(w=>(w.pw||[]).forEach((o,i)=>{
      if(typeof o==='string'||o.sp||/^(reliquary rend|attaque sournoise|sneak attack)$/i.test(o.n))return;
      if(o.res) linked.add(o.res);
      const ps=pwState(c,st,o),spent=ps&&ps.spent,t=typeOfPw(o.a),m=damageRx().exec(o.d||'');
      const main=ps&&ps.kind==='res'?`<button type="button" class="lp-cast" data-act="pwuse" data-key="${esc(w.n)}" data-i="${i}" ${spent?'disabled':''}>Utiliser</button>`:'';
      const jet='';
      const chip=ps?`<span class="lp-slotchip ${spent?'off':''}">${esc(ps.txt)}</span>`:'';
      add(t,card(t,o.n,'',`data-act="pwx" data-key="${esc(w.n)}" data-i="${i}" data-tip="p|${esc(w.n)}|${i}"`,`<span class="lp-meta">${esc(w.n)} ${damagePreview(o.d)}</span>`,(chip||main||jet)?ctl(chip,main,jet):'',spent?'spent':'',m?damageKind(m[3]):'magic',w.n),o.n+' '+w.n+' '+o.d);
    }));
    c.spells.forEach(s=>{
      if(s.loadoutHidden||!isEq(c,st,s.src)||(s.lst&&!(st.prep||[]).includes(s.n)))return;
      if(cols[displayAct(s)]) {
        if(isEq(c,st,s.src)) [].concat(s.res||[],s.cost?.res||[]).forEach(r=>linked.add(r)); /* Les pools alternatifs restent aussi des actions autonomes (ex. Forme sauvage). */
        add(displayAct(s),spellCard(c,st,s,true),s.n+' '+(s.en||'')+' '+s.d,s.lv,!isEq(c,st,s.src));
      }
    });
    visRes(c,st).filter(r=>r.a&&!linked.has(r.id)).forEach(r=>{
      const l=r.max-(st.res[r.id]||0),t=typeOfPw(r.a),spec='r|'+r.id;
      add(t,card(t,r.nom,'',`data-act="detail" data-spec="${esc(spec)}" data-tip="${esc(spec)}"`,`<span class="lp-meta">${esc(RESET_NAME[r.reset]||'')}</span>`,ctl(['ws','bardic'].includes(r.id)?`<span class="lp-wsinline">${gpips(c,r,st.res[r.id]||0,false)}</span>`:`<span class="lp-slotchip ${l<=0?'off':''}">${l}/${r.max}</span>`,`<button type="button" class="lp-cast" data-act="resd" data-key="${esc(r.id)}" data-d="1" ${l<=0?'disabled':''}>Utiliser</button>`,''),l<=0?'spent':'','magic'),r.nom+' '+(r.sub||''));
    });
    for(const g of (c.gear||[]).filter(g=>g.inventory&&g.act&&st.eq.includes(g.n)&&ownedGear(c,st,g.n))){
      const it=st.items.find(it=>it.n===g.n&&it.qty>0),t=typeOfPw(g.act),spec='w|'+g.n,spent=it.max&&it.used>=it.max;
      const control=it.max||isConsumable(c,it)?ctl(`<span class="lp-slotchip">${it.max?it.max-it.used+'/'+it.max:'Usage unique'}</span>`,`<button type="button" class="lp-cast" data-act="ituse" data-id="${esc(it.id)}" ${spent?'disabled':''}>Utiliser</button>`,''):'';
      add(t,card(t,g.n,'',`data-act="detail" data-spec="${esc(spec)}" data-tip="${esc(spec)}"`,'',control,spent?'spent':'','magic','Équipement'),g.n+' '+g.note);
    }
    (c.feats||[]).forEach((f,i)=>{
      const t=f.res||/pacte de la lame|pact of the blade/i.test(f.n+' '+(f.en||''))?'':(f.act!=null?f.act:featType(f)), spec='f|'+i;
      if(t&&!/^Pas acquis\b/i.test(f.d||'')&&!/attaque sournoise|sneak attack/i.test(f.n)){
        const bard=/paroles déstabilisantes/i.test(f.n)?resOf(c,'bardic'):null;
        const l=bard?left(c,st,bard.id):0;
        const control=bard?ctl(`<span class="lp-wsinline">${gpips(c,bard,st.res.bardic||0,false)}</span>`,`<button type="button" class="lp-cast" data-act="resd" data-key="bardic" data-d="1" ${l<=0?'disabled':''}>Utiliser</button>`,''):'';
        add(t,card(t,f.n,f.en,`data-act="detail" data-spec="${spec}" data-tip="${spec}"`,`<span class="lp-meta">${esc(f.grp||'')}</span>`,control,bard&&l<=0?'spent':'','book',bard?'Inspiration bardique':''),f.n+' '+(f.en||'')+' '+f.d);
      }
    });
    const groups=rows=>[...new Set(rows.map(r=>r.group))].sort((a,b)=>a-b).map(g=>`<h4 class="lp-lvh lp-actionlevel">${g===-1?'Armes et capacités':g===0?'Cantrips':'Niveau '+g}${g>0?headerSlots(c,st,g):''}</h4><div class="lp-grid lp-hotgrid lp-spellgrid ${'compact-actions'}">${rows.filter(r=>r.group===g).map(r=>r.html).join('')}</div>`).join('');
    const selected=Object.keys(cols).filter(k=>filter==='all'||filter===k);
    const content=selected.filter(k=>cols[k].length).map(k=>`<section class="lp-actionband"><h3 class="lp-actionheading">${ico(k)}${esc(k)} <small>${cols[k].length}</small></h3>${groups(cols[k])}</section>`).join('');
    return `${actionFilters(view.q,view.act,true)}${content||'<p class="lp-empty">Aucune action disponible.</p>'}`;
  }

  function hpBlock(c, st, fm, hpNow, hpMax, pct, lostPct) {
    return `<div class="lp-hpc${(st.status || []).length ? ' has-st' : ''}"><div class="lp-hpline"><span class="l">${fm ? 'PV de forme' : 'PV'}</span><b>${hpNow}</b><span>/ ${hpMax}</span>${fm ? `<small class="lp-hploss lp-hbase" title="PV de Harfang, intacts sous la forme">Harfang ${st.hp}/${c.hp}</small>` : ''}${!fm && st.hpLoss ? `<small class="lp-hploss" title="PV perdus : ni soins ni repos ne les rendent">−${st.hpLoss} perdus</small>` : ''}</div>
          <div class="lp-hpbar ${pct > 50 ? 'ok' : pct > 25 ? 'mid' : 'low'}"><i style="width:${pct}%"></i>${lostPct ? `<s class="lp-lostseg" style="width:${lostPct}%" title="PV perdus : ${st.hpLoss}"></s>` : ''}</div>${!fm && st.hpLoss ? `<button type="button" class="lp-restoremax" data-act="restoremax">Restauration supérieure : rendre les ${st.hpLoss} PV perdus</button>` : ''}
          ${(st.status || []).length ? `<div class="lp-stline">${statusPills(st)}</div>` : ''}
          <div class="lp-tline"><span class="l"><svg class="codex-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 3-3 6-8 9-5-3-8-6-8-9V6z M12 7v8m-4-4h8"/></svg>Temp</span><b>${st.tmp}</b>${tmpBar(c, st)}</div>
          <div class="lp-hpctl"><button type="button" class="dmg" data-act="hp" data-type="dmg"><svg class="codex-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l5-5m-2-2 4 4m0-4 7-10h3v3l-9 8 M17 13l1 3 3 1"/></svg>Dégâts</button><input type="number" min="0" inputmode="numeric" id="lp-hp-amt" placeholder="0" aria-label="Montant"><button type="button" class="heal" data-act="hp" data-type="heal"><svg class="codex-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l9 10-9 10-9-10z M12 7v10M7 12h10"/></svg>Soins</button><button type="button" class="tmp" data-act="hp" data-type="tmp"><svg class="codex-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 3-3 6-8 9-5-3-8-6-8-9V6z M12 7v8m-4-4h8"/></svg>Temp</button></div>
          ${!fm && st.hp === 0 ? `<label class="lp-phys" title="A 0 PV, une attaque physique compte comme un critique : deux échecs"><input type="checkbox" id="lp-hp-phys" checked> Attaque physique (deux échecs)</label>` : ''}</div>`;
  }
  /* Mini-fiche (panneau de scene) : bulles titrees, une ligne par action, minimum vital pour jouer et lancer les des. */
  function miniShape(c, st) {
    const fm = formOf(c, st), r = resOf(c, 'ws'), rem = left(c, st, 'ws'), q = nrm0((view.q || '').trim());
    const list = (WSJ ? WSJ.beasts : []).filter(b => !q || nrm0(b.n + ' ' + b.en).includes(q));
    const rows = list.map(b => {
      const active = fm && fm.b.id === b.id, ask = view.wsc === b.id, fs = formStats(c, st, b);
      const ctrl = active ? '<span class="lp-mchip on">Active</span>' : ask
        ? `<button type="button" class="lp-mbtn go" data-act="ws-go" data-id="${esc(b.id)}">Confirmer</button><button type="button" class="lp-mbtn" data-act="ws-ask" data-id="${esc(b.id)}">Annuler</button>`
        : `<button type="button" class="lp-mbtn" data-act="ws-ask" data-id="${esc(b.id)}" ${rem <= 0 ? 'disabled' : ''}>${fm ? 'Changer' : 'Morph'}</button>`;
      return `<div class="lp-mrow2 ${active ? 'on' : ''}"><b class="n" title="${esc(b.en || '')}">${esc(b.n)}</b><span><i>CA</i>${fs.ac.v}</span><span><i>PV</i>${b.hp}</span><span><i>Init</i>${signed(fs.init)}</span><div class="c">${ctrl}</div></div>`;
    }).join('');
    const cur = fm ? `<div class="lp-mrow2 on cur"><b class="n">${esc(fm.b.n)}</b><span><i>PV</i>${fm.f.hp}/${fm.f.max}</span><div class="c"><button type="button" class="lp-mbtn" data-act="ws-end">Reprendre sa forme</button></div></div>` : '';
    return `<section class="lp-mb lp-mb-ws"><h3>Forme sauvage<span>${left(c, st, 'ws')}/${r.max} charges, ${wsHours(c)} h</span></h3>${cur}<input type="search" id="lp-q" class="lp-msearch" value="${esc(view.q)}" placeholder="Rechercher une forme" aria-label="Rechercher une forme"><div class="lp-mlist">${rows || '<p class="lp-empty">Aucune forme.</p>'}</div></section>`;
  }
  function miniSheet(c, st, fm, ws, cv, ac, sp, hpNow, hpMax, pct, lostPct, hb) {
    const tabs = [['fiche', 'Fiche'], ['actions', 'Actions']].concat(fm?[]:[['sorts','Sorts'],['armes','Équipement']]).concat(ws ? [['shape', 'Shapeshift']] : [], c.id === 'philippa' ? [['arsenal', 'Arsenal']] : []);
    const tab = tabs.some(t => t[0] === view.tab) ? view.tab : 'fiche';
    const icOf = { 'Maîtrise': 'mai', 'Initiative': 'ini', 'Perc. passive': 'per' };
    const tile = (v, l, ic) => `<div class="lp-tile"><i class="ti">${({ ca: bg3('save'), vit: bg3('move'), ini: bg3('initiative'), att: bg3('target'), mai: bg3('experience'), dd: bg3('dc') })[ic] || '<svg class="lp-eye" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 110-8 4 4 0 010 8zm0-2a2 2 0 100-4 2 2 0 000 4z"/></svg>'}</i><span>${esc(l)}</span><b>${esc(v)}</b></div>`;
    const abil = (cv.abil || []).map((a, i) => `<div class="lp-tile ab${CK('abil', c, a[0])}"${CA('abil', i, ABN[a[0]] || a[0])}><span>${abIc(a[0])}${esc(a[0])}</span><b>${esc(a[1])}<em>(${esc(a[2])})</em></b></div>`).join('');
    const saves = (cv.saves || []).map((a, i) => `<div class="lp-tile sv ${a[2] ? 'p' : ''}${CK('saves', c, a[0])}"${CA('save', i, 'Sauvegarde de ' + (ABN[a[0]] || a[0]))}><span>${abIc(a[0])}${esc(a[0])}</span><b>${esc(a[1])}</b></div>`).join('');
    const skills = (cv.skills || []).map((k, i) => `<div class="lp-sk ${k[3] || 'n'}${CK('skills', c, k[0])}" title="${esc(k[0])} (${k[1]}). Cliquer pour lancer"${CA('skill', i, k[0])}><i class="pm"></i><span>${skIc(k[0])}${esc(k[0])}</span><b>${signed(k[2])}</b></div>`).join('');
    const bubble = (cls, title, body) => `<section class="${cls==='act'?'lp-main mini5':'lp-mb '+cls}" ><h3>${title}</h3>${body}</section>`;
    const onMap = !!vttOf();
    const abBody = `<div class="lp-r6">${abil}</div><h4 class="lp-msub">Jets de sauvegarde</h4><div class="lp-r6">${saves}</div>`, skBody = `<div class="lp-sk6">${skills}</div>`, unified = rollBar(c, st) + abBody + '<h4 class="lp-msub">Compétences</h4>' + skBody, resBody = `<div class="lp-slots">${slotRows(c, st, false)}</div>`;
    const fiche = `${bubble('hp', 'Santé', hpBlock(c, st, fm, hpNow, hpMax, pct, lostPct) + `<div class="lp-mtiles">${tile(ac.v, 'CA', 'ca')}${tile(sp.v + ' ft', 'Vitesse', 'vit')}${(cv.bonus || []).map(b => tile(b[1], b[0], icOf[b[0]])).join('')}${fm ? '' : tile(c.dc, 'DD sorts', 'dd') + tile('+' + c.atk, 'Att. sort', 'att')}</div>`)}
      ${onMap ? bubble('res', 'Ressources', resBody) + bubble('sk', 'Caractéristiques et compétences', unified) + bubble('gold', 'Monnaies', purse(S(c.id), c.id)) : bubble('sk', 'Caractéristiques et compétences', unified) + bubble('gold', 'Monnaies', purse(S(c.id), c.id)) + bubble('res', 'Ressources', resBody)}`;
    const body = tab === 'sorts' ? bubble('act','Sorts',spellsPanel(c,st)) : tab === 'armes' ? bubble('act','Équipement',equipPanel(c,st)) : tab === 'fiche' ? fiche : tab === 'actions' ? bubble('act', 'Actions disponibles', fm ? formActions(c, st, fm) : actionsPanel(c, st)) : tab === 'shape' ? miniShape(c, st) : arsenalPanel(c, st);
    const pill = fm ? `<span class="lp-formpill" title="Forme sauvage active">${wsIco('jungle')}${esc(fm.b.n)}<button type="button" data-act="ws-end" aria-label="Reprendre sa forme" title="Reprendre sa forme">×</button></span>` : '';
    return `<div class="lp-sheet lp-mini-sheet lp-char-${esc(c.id)}${(st.status || []).includes('paralyzed') ? ' lp-st-paralyzed' : ''}"><div class="lp-body"><header class="lp-mhead"><h1>${esc(c.nom)}</h1><p>${esc(c.classe)}${pill}</p></header>
      ${rollBanner()}${hb}
      <div class="lp-tabs lp-mtabs" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" class="${tab === k ? 'on' : ''}" data-act="tab" data-v="${k}" aria-selected="${tab === k}"><span>${n}</span></button>`).join('')}</div>
      ${body}</div></div>`;
  }
  function playerView() {
    const c = cfgOf(view.char), st = S(c.id), fm = formOf(c, st), ws = hasWS(c), cv = fm ? fm.cv : c;
    let tab = view.tab==='grim'?'sorts':view.tab==='objets'?'armes':view.tab||'actions';
    if (fm && tab === 'sorts') tab = 'actions';
    if (tab === 'shape' && !ws) tab = 'actions';
    const ac = fm ? fm.fs.ac : acOf(c, st), sp = fm ? fm.fs.spd : spdOf(c, st);
    const hb = view.heal && view.heal.char === c.id ? `<div class="lp-healb"><span>${im('heal')}${esc(view.heal.name)} : <b>${view.heal.amt}</b> PV de soin</span><button type="button" data-act="healapply">Me soigner</button><button type="button" class="ghost" data-act="healno">Autre cible</button></div>` : '';
    const tile = (v, l, ic, t, sub) => `<div class="lp-tile" ${t ? `title="${esc(t)}"` : ''}><span>${({ca:bg3('save'),vit:bg3('move'),ini:bg3('initiative'),att:bg3('target'),mai:bg3('experience'),dd:bg3('dc')})[ic] || ''}${esc(l)}</span><b>${esc(v)}</b>${sub ? `<em class="lp-tsub">${esc(sub)}</em>` : ''}</div>`;
    const icOf = { 'Maîtrise': 'mai', 'Initiative': 'ini', 'Perc. passive': 'per' };
    const tabs = (fm ? [['actions', 'Actions']] : [['actions', 'Actions'], ['sorts', 'Sorts']]).concat(ws ? [['shape', 'Shapeshift']] : [], c.id === 'philippa' ? [['arsenal', 'Arsenal']] : [], [['armes', 'Équipement'], ['capa', 'Capacités'], ['fiche', 'Fiche']]);
    const formPill = fm ? `<span class="lp-formtab"><button type="button" data-act="tab" data-v="actions" title="Transformé en ${esc(fm.b.n)} (${fm.f.hp}/${fm.f.max} PV). Durée ${wsHours(c)} h."><span>${wsIco('jungle')}${esc(fm.b.n)}</span></button><button type="button" class="x" data-act="ws-end" aria-label="Reprendre sa forme" title="Reprendre sa forme">×</button></span>` : '';
    const cf = view.confirm;
    const rests = cf ? `<div class="lp-restc cf"><p>${cf === 'long' ? 'Repos long : PV, emplacements, ressources.' : 'Repos court : pacte et ressources de repos court.'}</p><div><button type="button" class="go" data-act="restgo" data-type="${cf}">Confirmer</button><button type="button" class="ghost" data-act="restno">Annuler</button></div></div>` : `<div class="lp-restc"><button type="button" data-act="rest" data-type="court"><svg class="codex-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 19h14 M8 16h8 M12 4v2 M5 10l2 1 M19 10l-2 1 M7 16a5 5 0 0 1 10 0"/></svg>Repos court</button><button type="button" data-act="rest" data-type="long"><svg class="codex-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M17 15A7 7 0 0 1 9 6a8 8 0 1 0 8 9z M17 4v6 M14 7h6"/></svg>Repos long</button></div>`;
    const hl = HIST[c.id] || [], lastH = hl[hl.length - 1];
    const undoBtn = `<button type="button" class="lp-undo" data-act="undo" ${lastH ? '' : 'disabled'} title="${lastH ? 'Annuler : ' + esc(lastH.label) : 'Rien à annuler'}"><span class="u"><svg class="codex-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l-5 5 5 5 M4 10h10a5 5 0 1 1 0 10h-2"/></svg>Annuler</span><small>${lastH ? esc(lastH.label) : 'aucune action'}</small></button>`;
    const hpNow = fm ? fm.f.hp : st.hp, hpMax = fm ? fm.f.max : c.hp;
    const pct = Math.max(0, Math.min(100, hpNow / hpMax * 100)), lostPct = fm ? 0 : Math.max(0, Math.min(100 - pct, (st.hpLoss || 0) / c.hp * 100));
    if (view.mini) return miniSheet(c, st, fm, ws, cv, ac, sp, hpNow, hpMax, pct, lostPct, hb);
    return `<div class="lp-sheet lp-char-${esc(c.id)}${(st.status || []).includes('paralyzed') ? ' lp-st-paralyzed' : ''}"><aside class="lp-artcol">${fm ? `<img class="lp-portrait lp-formportrait" src="${fm.b.img ? 'img/liveplay/shapeshift/' + esc(fm.b.file) + '.webp' : esc(c.portrait)}" alt="${esc(fm.b.n)}" decoding="async" onerror="this.onerror=null;this.src='${esc(c.portrait)}'"><span class="lp-formname">${esc(fm.b.n)}</span>` : `<img class="lp-portrait" src="${esc(c.portrait)}" alt="${esc(c.nom)}" decoding="async">`}</aside>
    <div class="lp-body">
      <header class="lp-top"><div class="lp-ident"><span class="lp-kicker">${view.fromDM ? 'Fiche ouverte par le MJ' : 'Liveplay'}</span><h1>${esc(c.nom)}</h1><p>${esc(c.classe)}${fm ? `<span class="lp-formpill" title="Forme sauvage active">${wsIco('jungle')}${esc(fm.b.n)}<button type="button" data-act="ws-end" aria-label="Reprendre sa forme" title="Reprendre sa forme">×</button></span>` : ''}${st.conc ? `<span class="lp-concpill" title="Concentration"><svg class="codex-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3 21 12 12 21 3 12z M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10z M12 10v4"/></svg>${esc(st.conc)}<button type="button" data-act="endconc" aria-label="Terminer la concentration">×</button></span>` : ''}${elixPills(st, false)}${acxPills(st, false)}</p></div>
        ${hpBlock(c, st, fm, hpNow, hpMax, pct, lostPct)}
        ${rests}${undoBtn}</header>
      ${rollBanner()}${hb}
      <section class="lp-stats lp-primary">
        <div class="lp-srow"><h3>Bonus</h3><div class="lp-r7">${tile(ac.v, 'CA', 'ca', ac.parts.join(', '))}${tile(sp.v + ' ft', 'Vitesse', 'vit', sp.parts.join(', '), sp.sub)}${(cv.bonus || []).map(b => tile(b[1], b[0], icOf[b[0]])).join('')}${fm ? '' : tile(c.dc, 'DD sorts', 'dd') + tile('+' + c.atk, 'Att. sort', 'att')}</div></div>
      </section>
      ${fm ? formSummary(c, st, fm) : combatSummary(c,st)}
      <div class="lp-main"><div class="lp-tabs ${tabs.length+(fm?1:0)>5?'t6':''}" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" class="${tab === k ? 'on' : ''}" data-act="tab" data-v="${k}" aria-selected="${tab === k}"><span>${n}</span></button>${k === 'shape' ? formPill : ''}`).join('')}</div>
      ${tab === 'fiche' ? `      <section class="lp-stats lp-unified">
        <div class="lp-srow lp-urow"><h3>Caractéristiques et compétences</h3>${rollBar(c, st)}</div>
        <div class="lp-srow"><h3>Caractéristiques</h3><div class="lp-r6">${(cv.abil || []).map((a, i) => `<div class="lp-tile ab${CK('abil', c, a[0])}"${CA('abil', i, ABN[a[0]] || a[0])}><span>${abIc(a[0])}${esc(a[0])}</span><b>${esc(a[1])}</b><em>${esc(a[2])}</em></div>`).join('')}</div></div>
        <div class="lp-srow"><h3>Jets de sauvegarde</h3><div class="lp-r6">${(cv.saves || []).map((a, i) => `<div class="lp-tile sv ${a[2] ? 'p' : ''}${CK('saves', c, a[0])}"${CA('save', i, 'Sauvegarde de ' + (ABN[a[0]] || a[0]))}><span>${abIc(a[0])}${esc(a[0])}</span><b>${esc(a[1])}</b></div>`).join('')}</div></div>
              <div class="lp-srow lp-skrow"><h3>Compétences${c.reliable ? '<small class="lp-unote">Talent fiable : 10 minimum sur les compétences maîtrisées</small>' : ''}</h3><div class="lp-sk6">${(cv.skills || []).map((k, i) => `<div class="lp-sk ${k[3] || 'n'}${CK('skills', c, k[0])}" title="${esc(k[0])} (${k[1]})${k[3] === 'E' ? ', expertise' : k[3] === 'P' ? ', maîtrise' : k[3] === 'H' ? ', demi-maîtrise' : ''}. Cliquer pour lancer"${CA('skill', i, k[0])}><i class="pm"></i><span>${skIc(k[0])}${esc(k[0])}<em>${k[1]}</em></span><b>${signed(k[2])}</b></div>`).join('')}</div></div>
      </section>
      
      ${ficheExtra(c, st)}
` : tab === 'arsenal' && c.id === 'philippa' ? arsenalPanel(c, st) : tab === 'armes' ? (fm ? `<p class="lp-formnote">Sous forme de bête, les objets actifs sont inutilisables. Les bonus passifs restent en vigueur.</p>` : '') + equipPanel(c, st) : tab === 'capa' ? featsPanel(c,st) : tab === 'shape' ? shapePanel(c, st) : tab === 'actions' ? (fm ? formActions(c, st, fm) : actionsPanel(c, st)) : spellsPanel(c, st)}</div></div></div>`;
  }
  const ago = iso => { const s = Math.max(0, (Date.now() - new Date(iso)) / 1000); return s < 60 ? 'à l\'instant' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' j'; };

  function ficheExtra(c, st) {
    const f = c.fiche || {}, p = f.passives || {}, m = f.maitrises || {};
    const pt = [['Perception passive', p.perception], ['Investigation passive', p.investigation], ['Intuition passive', p.intuition]].filter(x => x[1] != null);
    const grp = [['Armures', m.armures], ['Armes', m.armes], ['Outils', m.outils], ['Langues', m.langues]].filter(x => x[1] && x[1].length);
    const ed = view.noteEdit === c.id, txt = ed ? (view.noteDraft != null ? view.noteDraft : st.note) : st.note;
    return `${pt.length ? `<section class="lp-block lp-passives"><h3>Sens passifs</h3><div class="lp-pgrid">${pt.map(x => `<div class="lp-tile"><span>${esc(x[0])}</span><b>${esc(x[1])}</b></div>`).join('')}</div></section>` : ''}
      ${grp.length ? `<section class="lp-block lp-prof"><h3>Maîtrises et langues</h3><dl>${grp.map(g => `<div><dt>${g[0]}</dt><dd>${g[1].map(esc).join(', ')}</dd></div>`).join('')}</dl></section>` : ''}
      ${purse(st, c.id)}
      <section class="lp-block lp-note"><div class="lp-noteh"><h3>Notes</h3><button type="button" class="lp-noteb" data-act="noteedit">${ed ? 'Valider' : 'Modifier'}</button></div>${ed ? `<textarea class="lp-notetx" id="lp-note" rows="6" placeholder="Notes du joueur">${esc(txt)}</textarea>` : txt.trim() ? `<p class="lp-notetxt">${esc(txt)}</p>` : '<p class="lp-empty">Aucune note.</p>'}</section>`;
  }
  function dmView() {
    const cards = CFG.chars.map(c => {
      const st = S(c.id), eq = eqNames(c, st);
      return `<article class="lp-dmcard"><div class="lp-dmh"><img src="${esc(c.chibi)}" alt=""><div><h3>${esc(c.court)}</h3></div></div>
        <div class="lp-hp sm"><b class="n">${st.hp}</b><span>/ ${c.hp}</span><span class="tmpv${st.tmp ? ' on' : ''}" title="PV temporaires">${bg3('temp')}<b>${st.tmp}</b> temp</span>${st.conc ? `<button type="button" class="lp-cbadge" data-act="detail" data-spec="dm|${esc(c.id)}|s|${esc(st.conc)}" data-tip="dm|${esc(c.id)}|s|${esc(st.conc)}" title="Concentration">${bg3('concentration')}${esc(st.conc)}</button>` : ''}<span class="gold">${gpOf(st)} po</span></div>${hpBar(c, st)}${(st.elixirs||[]).length ? `<div class="lp-dmelix">${elixPills(st, true)}${acxPills(st, true)}</div>` : ''}${formOf(c, st) ? `<div class="lp-dmform" title="Forme sauvage active">${wsIco('jungle')}<b>${esc(formOf(c, st).b.n)}</b><span>${st.form.hp}/${st.form.max} PV de forme</span></div>` : ''}
        <div class="lp-tmph sm"><span>PV temporaires</span><b>${st.tmp}</b></div>${tmpBar(c, st)}
        <div class="lp-eqline"><span>Équipé</span><div class="lp-equippedlinks">${equippedLinks(c,st,true)}</div></div>
        <div class="lp-dmslots">${slotRows(c, st, true)}</div>
        <a class="lp-open" href="#/live/${esc(c.id)}" data-act="opench" data-char="${esc(c.id)}">Ouvrir la fiche</a></article>`;
    }).join('');
    const evs = EV.filter(e => view.filterChar === 'all' || e.char_id === view.filterChar);
    return `<header class="lp-hero dm"><div class="lp-id"><span class="lp-kicker">Vue MJ</span><h1>Tour de contrôle</h1><p>${online ? 'Synchronisation en direct' : 'Hors ligne : seules les données de cet appareil sont visibles'}</p></div></header>
      <div class="lp-dmwrap"><div class="lp-dmgrid">${cards}</div>
      <section class="lp-block lp-log"><div class="lp-bar"><h3>Journal</h3><select id="lp-fc" aria-label="Filtrer par personnage"><option value="all">Tous</option>${CFG.chars.map(c => `<option value="${c.id}" ${view.filterChar === c.id ? 'selected' : ''}>${esc(c.court)}</option>`).join('')}</select></div>
      <ul>${evs.map(e => `<li class="${esc(e.kind)}"><span class="who">${esc((cfgOf(e.char_id) || {}).court || e.char_id)}${e.actor === 'dm' ? ' (MJ)' : ''}</span> ${esc(e.label)}<time>${ago(e.at)}</time></li>`).join('') || '<li class="lp-empty">Aucune action pour le moment.</li>'}</ul></section></div>`;
  }

  function pickView() {
    return `<header class="lp-hero dm"><div class="lp-id"><span class="lp-kicker">Thaldera Codex</span><h1>Liveplay</h1><p>Choisis une fiche dans le menu Liveplay, ou ici.</p></div></header>
      <div class="lp-gate">${CFG.chars.map(c => `<a class="lp-who" href="#/live/${esc(c.id)}"><img src="${esc(c.chibi)}" alt=""><span><b>${esc(c.court)}</b><small>${esc(c.classe)}</small></span></a>`).join('')}<a class="lp-who" href="#/live/dm"><span class="lp-dmico">MJ</span><span><b>Tour de contrôle</b><small>Vue d'ensemble de la table</small></span></a></div>`;
  }

  function render() {
    hideTip();
    if (!root) return;
    const page = root.closest('.livepage'), top = page ? page.scrollTop : 0;
    const ae = document.activeElement, keep = ae && root.contains(ae) && ae.id ? { id: ae.id, v: ae.value, s: ae.selectionStart } : null;
    const llist = root.querySelector('.lp-liblist'), lscroll = llist ? llist.scrollTop : 0, vals = {}; ['lp-hp-amt', 'lp-in-n', 'lp-in-q', 'lp-in-c', 'lp-debit-amt', 'lp-send-to'].forEach(i => { const e = root.querySelector('#' + i); if (e) vals[i] = e.value; });
    const body = view.mode === 'dm' ? dmView() : view.mode === 'player' ? playerView() : pickView();
    root.classList.add("dense5");root.innerHTML = `<a class="pn-back lp-back" href="#/">‹ Retour au Codex</a><span class="lp-state ${online ? 'on' : ''}">${online ? 'En direct' : 'Hors ligne'}</span>${body}${popup()}${popupX()}${libPopup()}${elixPick()}<div class="lp-tip" role="tooltip"></div><div class="lp-toast" role="status"></div>`;
    decorateCards(root);
    Object.keys(vals).forEach(i => { const e = root.querySelector('#' + i); if (e) e.value = vals[i]; });
    { const nl2 = root.querySelector('.lp-liblist'); if (nl2) nl2.scrollTop = lscroll; }
    if (page) { page.scrollTop = top; root.style.setProperty('--lp-vh', page.clientHeight + 'px'); }
    { const tb = root.querySelector('.lp-tabs'), on = tb && tb.querySelector('button.on'); if (on && tb.scrollWidth > tb.clientWidth) tb.scrollLeft = on.offsetLeft - (tb.clientWidth - on.offsetWidth) / 2; }
    reapplyPress(); acxTick();
    if (keep) { const e = root.querySelector('#' + keep.id); if (e) { e.focus(); if (keep.s != null && e.setSelectionRange && e.type !== 'number') { try { e.setSelectionRange(keep.s, keep.s); } catch (x) { /* ignore */ } } } }
  }

  /* ---------- evenements ---------- */
  function go(sub) {
    if (!CFG || !root) return;
    view.mini = /[?&]mini=1/.test(sub || '');
    sub = (sub || '').split('?')[0];
    const keepDM = view._dmOpen; view._dmOpen = false;
    view.solo = /[?&]solo=1/.test(location.hash);
    view.fromDM = (!!keepDM && sub !== 'dm' && sub !== '') || (view.solo && /[?&]dm=1/.test(location.hash));
    view.pop = null; view.popsp = null; view.poppw = null; view.popdetail = null;
    view.cast = null; view.heal = null; view.confirm = null; view.open = null; view.q = ''; view.act = 'all';
    if (sub === 'dm') view.mode = 'dm';
    else if (cfgOf(sub)) { if (view.char !== sub) { view.tab = null; view.gopen = null; } view.mode = 'player'; view.char = sub; }
    else view.mode = 'pick';
    if (view.mini && !['fiche', 'actions', 'shape', 'arsenal','sorts','armes'].includes(view.tab)) view.tab = 'fiche';
    render();
    const page = root && root.closest('.livepage'); if (page) page.scrollTop = 0;
  }
  /* retour visuel d'un lancer : le bouton s'enfonce brievement. Le rendu remplace le DOM, donc on memorise le sort et on re-applique l'effet apres rendu. */
  function flashBtn(b) { view._press = { key: b.dataset.key, t: Date.now() }; b.classList.add('lp-pressed'); }
  function reapplyPress() {
    const p = view._press; if (!p || Date.now() - p.t > 450 || !root) return;
    const el = [...root.querySelectorAll('[data-act="cast"]')].find(x => x.dataset.key === p.key); if (el) el.classList.add('lp-pressed');
  }
  function onClick(e) {
    const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
    const a = b.dataset.act, c = view.char;
    if (a === 'cast' && !b.disabled) flashBtn(b);
    if (a === 'opench') { if (window.parent !== window && /[?&]embed=1/.test(location.hash)) { e.preventDefault(); try { window.parent.postMessage({ lpOpen: b.dataset.char }, location.origin); } catch (x) { /* ignore */ } return; } view._dmOpen = true; return; }
    if (a.indexOf('ars-') === 0) return arsClick(a, b);
    if (a === 'kw') { view.pop = b.dataset.id; return render(); }
    if (a === 'libopen') { view.libopen = true; view.libq = ''; render(); const i = root.querySelector('#lp-libq'); if (i) i.focus(); return; }
    if (a === 'kwx') { if (e.target.closest('.lp-pop') && !e.target.closest('.lp-px')) return; view.libopen = false; view.elix = null; view.pop = null; view.popsp = null; view.poppw = null; view.popdetail = null; return render(); }
    if (a === 'detail') { hideTip(); view.popsp = null; view.poppw = null; view.popdetail = b.dataset.spec; return render(); }
    if (!c) return;
    if (a === 'endstatus') { const st = S(c), k = b.dataset.k; if (!(st.status || []).includes(k)) return; st.status = st.status.filter(x => x !== k); if(k==='charmed')delete st.charmSource; return say(c, `Fin du statut ${STATUS_INFO[k][0]}`, 'item'); }
    if (isBlocked(S(c), a)) { toast(`${STATUS_INFO.paralyzed[0]} : aucune action possible tant que le statut dure`); return; }
    if (a === 'endacx') { const st = S(c), x = (st.acx || []).find(y => y.id === b.dataset.id); if (!x) return; st.acx = st.acx.filter(y => y.id !== x.id); return say(c, `Fin de ${x.n}`, 'effect'); }
    if (a === 'endelix') { const st = S(c), x = (st.elixirs || []).find(y => y.id === b.dataset.id); if (!x) return; st.elixirs = st.elixirs.filter(y => y.id !== x.id); return say(c, `Fin de l'élixir ${x.n}`, 'item'); }
    if (a === 'elixpick') return itemAct(c, 'use', { id: b.dataset.id, pick: b.dataset.v });
    if (a === 'ws-ask') { view.wsc = view.wsc === b.dataset.id ? null : b.dataset.id; return render(); }
    if (a === 'ws-go') return wsMorph(c, b.dataset.id);
    if (a === 'ws-end') return wsEnd(c);
    if (a === 'wsf') { const l = view.wsf || [], k = b.dataset.v; view.wsf = l.includes(k) ? l.filter(x => x !== k) : l.concat(k); return render(); }
    if (a === 'bjet') return jetBeast(c, b.dataset.id);
    if (a === 'bonce') { const st = S(c); if (!st.form) return; st.form.used = st.form.used || {}; const on = !st.form.used[b.dataset.id]; st.form.used[b.dataset.id] = on; if (!on) delete st.form.used[b.dataset.id]; return say(c, `${on ? 'Utilise' : 'Récupère'} ${(formOf(cfgOf(c), st).b.actions.find(x => x.id === b.dataset.id) || {}).n || 'une capacité'}`, 'res'); }
    if (BLOCKED_IN_FORM.includes(a) && formOf(cfgOf(c), S(c))) return toast('Impossible sous forme de bête');
    if(a==='endspell'){const st=S(c),sp=cfgOf(c).spells.find(s=>s.n===b.dataset.key&&s.defense);if(!sp)return;st.defenseEffects=(st.defenseEffects||[]).filter(e=>e.spell!==sp.n);return say(c,'Termine '+sp.n,'effect');}
    if (a === 'pip') return togglePip(c, b.dataset.kind, b.dataset.key, +b.dataset.idx);
    if (a === 'resd') return resDelta(c, b.dataset.key, +b.dataset.d);
    if(a==='coindebit'||a==='coinadd'){const k={value:coinsDef.some(x=>x[0]===view.coinKey)?view.coinKey:'gp'},v=root.querySelector('#lp-debit-amt');if(v){const amt=v.value;v.value='';if(a==='coinadd'){const n=Number(amt);if(!Number.isSafeInteger(n)||n<=0)return toast('Montant invalide');return coinAct(c,k.value,(S(c).coins[k.value]||0)+n);}return coinDebit(c,k.value,amt);}return;}
    if(a==='coinsend'){const v=root.querySelector('#lp-debit-amt'),t=root.querySelector('#lp-send-to');if(v&&t){const amt=v.value;v.value='';return coinSend(c,coinsDef.some(x=>x[0]===view.coinKey)?view.coinKey:'gp',amt,t.value);}return;}
    if(a==='coinsel'){if(view.coinKey===b.dataset.key)return;view.coinKey=b.dataset.key;return render();}
    if (a === 'hp') { const i = root.querySelector('#lp-hp-amt'); const v = i.value; i.value = ''; const ph = root.querySelector('#lp-hp-phys'); return hpAct(c, b.dataset.type, v, '', !ph || ph.checked); }
    if (a === 'rest') { view.confirm = b.dataset.type; return render(); }
    if (a === 'restno') { view.confirm = null; return render(); }
    if (a === 'restgo') return rest(c, b.dataset.type);
    if (a === 'endconc') { const st = S(c), n = st.conc; st.conc = null; return say(c, `Termine la concentration sur ${n}`, 'spell'); }
    if (a === 'eqfold') { view.eqOpen=!view.eqOpen; return render(); }
    if (a === 'tab') { view.tab = b.dataset.v; view.cast = null; view.q = ''; view.act = 'all'; return render(); }
    if (a === 'poolpick') { view.pool[b.dataset.key]=b.dataset.pool; return render(); }
    if (a === 'actf') { view.act = b.dataset.v; return render(); }
    if (a === 'detail') { hideTip(); view.popsp = null; view.poppw = null; view.popdetail = b.dataset.spec; return render(); }
    if (a === 'gopen') { hideTip(); view.popsp = b.dataset.key; return render(); }
    if (a === 'pwx') { hideTip(); view.poppw = [b.dataset.key, +b.dataset.i]; return render(); }
    if (a === 'rollx') { view.roll = null; return render(); }
    if (a === 'chk') return jetCheck(c, b.dataset.k, +b.dataset.i);
    if (a === 'rfx') { const st = S(c), f = fxList(cfgOf(c), st).find(x => x.id === b.dataset.f); if (!f) return; if (st.rfx[f.id]) delete st.rfx[f.id]; else st.rfx[f.id] = f.pick ? (cfgOf(c).skills[0] || [''])[0] : 1; return say(c, `${f.n} : ${st.rfx[f.id] ? 'actif' : 'terminé'}`, 'effect'); }
    if (a === 'rmode') { const st = S(c); let v = b.dataset.v; if ((st.rollMode || '') === v) v = ''; st.rollMode = v; if (!v) delete st.rollMode; return say(c, v === 'a' ? 'Jets de caractéristique et de compétence en avantage' : v === 'd' ? 'Jets de caractéristique et de compétence en désavantage' : 'Jets en mode normal', 'effect'); }
    if (a === 'jetsp') return jetSpell(c, cfgOf(c).spells.find(x => x.n === b.dataset.key));
    if (a === 'noteedit') { if (view.noteEdit === c) { const t = root.querySelector('#lp-note'), st = S(c); const v = t ? t.value : st.note; view.noteEdit = null; view.noteDraft = null; if (v !== st.note) { st.note = v; return save(c, { label: 'Notes modifiées', kind: 'note' }); } return render(); } view.noteEdit = c; view.noteDraft = null; render(); const t = root.querySelector('#lp-note'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } return; }
    if (a === 'undo') return undo(c);
    if (a === 'rsk') { const cf = cfgOf(c), k = cf.skills[+b.dataset.i], r = rd(20), eff = cf.reliable && /[PE]/.test(k[3]) && r < 10 ? 10 : r, tot = eff + k[2]; return showRoll(c, k[0] + ' (' + k[1] + ')', [`d20 ${r}${eff !== r ? ' → 10 (Talent fiable)' : ''} ${signed(k[2])}`], `${k[0]} : ${tot}`, tot); }
    if (a === 'rhit') return jetWeapon(c, b.dataset.key, 'hit');
    if (a === 'rdmg') return jetWeapon(c, b.dataset.key, 'dmg');
    if (a === 'rpw') return jetPw(c, b.dataset.key, +b.dataset.i);
    if (a === 'pwuse') { const cf = cfgOf(c), w = cf.weapons.find(x => x.n === b.dataset.key), o = w.pw[+b.dataset.i], st = S(c); if (left(cf, st, o.res) < o.cost) return toast('Plus de charges'); st.res[o.res] = (st.res[o.res] || 0) + o.cost; try { const V = vttOf(); if (V && V.castFx) V.castFx({ pj: c, en: o.n }); } catch (e) { /* ignore */ } return say(c, `Utilise ${w.n} : ${o.n} (${o.cost} charge${o.cost > 1 ? 's' : ''}, reste ${left(cf, st, o.res)})`, 'res'); }
    if (a === 'itjet') return jetItem(c, b.dataset.id);
    if (a === 'ituse') return itemAct(c, 'use', { id: b.dataset.id });
    if (a === 'restoremax') { const st = S(c), g = st.hpLoss || 0; if (!g) return; st.hpLoss = 0; return say(c, `Restauration supérieure : ${g} PV perdus rendus (max ${cfgOf(c).hp})`, 'hp'); }
    if (a === 'libadd') return itemAct(c, 'libadd', { key: b.dataset.key });
    if (a === 'libeq' || a === 'libdrink') return itemAct(c, a, { id: b.dataset.id });
    if (a === 'open') { view.open = view.open === b.dataset.key ? null : b.dataset.key; return render(); }
    if (a === 'prep') {
      const st = S(c), k = b.dataset.key, cf = cfgOf(c), sp = cf.spells.find(y => y.n === k);
      if (!sp||!sp.lst) return;
      if (st.prep.includes(k)) st.prep = st.prep.filter(x => x !== k);
      else {
        const L = (cf.lists || []).find(l => l.id === sp.lst), same = cf.spells.filter(y => y.lst === sp.lst && st.prep.includes(y.n) && (y.lv === 0) === (sp.lv === 0)).length, cap = sp.lv === 0 ? L.cant : L.max;
        if (cap && same >= cap) return toast(sp.lv === 0 ? `Maximum de ${cap} cantrips atteint` : `Maximum de ${cap} sorts atteint pour cette liste`);
        st.prep = st.prep.concat(k);
      }
      return save(c, null);
    }
    if (a === 'cast') { const sp = cfgOf(c).spells.find(s => s.n === b.dataset.key); if(!sp||!isEq(cfgOf(c),S(c),sp.src)||(sp.lst&&!(S(c).prep||[]).includes(sp.n))) return toast('Sort indisponible'); const pk = pickPool(cfgOf(c), S(c), sp); if (!pk.cur) return toast('Plus de ressource disponible'); return cast(c, sp, pk.cur.k); }
    if (a === 'unspend') { const st = S(c); delete st.used[b.dataset.key]; return say(c, `Restaure ${b.dataset.key}`, 'spell'); }
    if (a === 'eq') return toggleEq(c, b.dataset.key);
    if (a === 'att') return toggleAtt(c, b.dataset.key);
    if (a === 'healapply') { const h = view.heal; view.heal = null; return hpAct(c, 'heal', h.amt); }
    if (a === 'healno') { view.heal = null; return render(); }
    if (a === 'itadd') return itemAct(c, 'add');
    if (a === 'itqty') return itemAct(c, 'qty', { id: b.dataset.id, d: +b.dataset.d });
    if (a === 'itchg') return itemAct(c, 'chg', { id: b.dataset.id, d: +b.dataset.d });
    if (a === 'itdel') return itemAct(c, 'del', { id: b.dataset.id });
  }
  function onInput(e) {
    if (e.type === 'change' && e.target.dataset && e.target.dataset.coin && view.char) return coinAct(view.char, e.target.dataset.coin, e.target.value);
    if (e.target.id === 'lp-q') { view.q = e.target.value; render(); }
    if (e.target.id === 'lp-libq') { view.libq = e.target.value; render(); }
    if (e.target.classList && e.target.classList.contains('lp-pool')) { view.pool[e.target.dataset.sp] = e.target.value; return render(); }
    if (e.target.id === 'lp-fc') { view.filterChar = e.target.value; render(); }
  }


  /* ---------- achat chez un marchand (demande envoyee par la scene) ---------- */
  let shopBound = false, shopBusy = false;
  function bindShop() {
    if (shopBound) return; shopBound = true;
    window.addEventListener('message', async ev => {
      if (ev.origin !== location.origin) return;
      const d = ev.data && ev.data.lpShop; if (!d || d.op !== 'buy') return;
      const reply = (ok, msg, broke) => { try { window.parent.postMessage({ lpShopRes: { ok, msg, broke: !!broke } }, location.origin); } catch (e) { /* ignore */ } };
      if (shopBusy) return reply(false, 'Achat déjà en cours');
      const id = view.char || d.who, L = LIBID[d.item];
      if (!id || !cfgOf(id) || !L) return reply(false, 'Personnage ou objet inconnu');
      if (!sb || !online) return reply(false, 'Hors ligne : achat impossible');
      const key = d.cur, price = Math.floor(+d.price);
      if (!coinsDef.some(x => x[0] === key)) return reply(false, 'Cette monnaie n\'est pas encore gérée sur la fiche');
      if (!Number.isSafeInteger(price) || price < 0) return reply(false, 'Prix invalide');
      shopBusy = true;
      try {
        const st = S(id);
        if ((st.coins[key] || 0) < price) return reply(false, 'Pas assez de ' + (coinsDef.find(x => x[0] === key) || [0, key])[1].toLowerCase(), true);
        const { data, error } = await sb.rpc('shop_buy', { p_vendor: d.vendor, p_item: d.item, p_base: Math.floor(+d.base) || 0 });
        if (error) return reply(false, 'Achat impossible : ' + error.message);
        if (data < 0) return reply(false, 'Rupture de stock');
        const nm = (coinsDef.find(x => x[0] === key) || [0, key])[1], old = st.coins[key] || 0;
        st.coins[key] = old - price;
        const ex = L.max ? null : st.items.find(x => x.lib === L.id);
        if (ex) ex.qty++; else st.items.push({ id: 'i' + Date.now().toString(36) + Math.floor(Math.random() * 99), n: L.n, qty: 1, max: L.max || 0, used: 0, lib: L.id });
        await save(id, { label: `Achète ${L.n} chez ${String(d.vendor).split(',')[0]} (${price} ${nm.toLowerCase()})`, kind: 'gold' });
        reply(true, `${L.n} acheté : ${price} ${nm.toLowerCase()} dépensé${price > 1 && key !== 'ist' ? 's' : ''}`);
      } finally { shopBusy = false; }
    });
  }

  /* ---------- montage ---------- */
  let mountGen = 0; /* incremente a chaque montage et demontage : annule les montages devenus obsoletes pendant un await */
  async function mount(el, sub) {
    const my = ++mountGen, stale = () => my !== mountGen || root !== el;
    root = el;
    if (!CFG) CFG = await fetch('data/liveplay.json?v=' + (window.__VER || '')).then(r => r.json());
    if (stale()) return;
    if (!GL) { try { buildGlossary(await fetch('data/glossary.json?v=' + (window.__VER || '')).then(r => r.json())); } catch (err) { GL = {}; } }
    if (stale()) return;
    root.addEventListener('change', e => { const t = e.target; if (t && t.dataset && t.dataset.act === 'rfxsk') { const id = view.char, st = S(id); if (st.rfx && st.rfx[t.dataset.f]) { st.rfx[t.dataset.f] = t.value; say(id, `Assistance : ${t.value}`, 'effect'); } } });
    root.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('lp-click')) { e.preventDefault(); e.target.click(); } });
    root.addEventListener('input', e => { if (e.target && e.target.id === 'lp-note') view.noteDraft = e.target.value; });
    root.addEventListener('mouseover', e => { if (window.matchMedia && matchMedia('(hover: none)').matches) return; const t = e.target.closest && e.target.closest('[data-tip]'); if (t) { clearTimeout(tipTimer); const dl = +t.dataset.tipdelay || 0; if (dl) tipTimer = setTimeout(() => { if (t.isConnected) showTip(t); }, dl); else showTip(t); } }); root.addEventListener('mouseout', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && !t.contains(e.relatedTarget)) { clearTimeout(tipTimer); hideTip(); } }); root.addEventListener('focusin', e=>{const t=e.target.closest&&e.target.closest('[data-tip]');if(t)showTip(t);}); root.addEventListener('focusout',hideTip); root.addEventListener('click', onClick); root.addEventListener('input', onInput); root.addEventListener('change', onInput);
    if (!WSJ) { try { WSJ = await fetch('data/wildshape.json?v=' + (window.__VER || '')).then(r => r.json()); WSM = {}; (WSJ.beasts || []).forEach(x => { WSM[x.id] = x; }); } catch (err) { WSJ = null; } }
    if (!ELX.length) { try { ELX = (await fetch('data/elixirs.json?v=' + (window.__VER || '')).then(r => r.json())).elixirs.map(e => Object.assign(e, { rx: new RegExp(e.m) })); } catch (err) { ELX = []; } }
    if (!LIBS.length) { try { buildLib(await (window.__itemsLib = window.__itemsLib || fetch('data/items-library.json?v=' + (window.__VER || '')).then(r => r.json()))); } catch (err) { LIBS = []; } }
    if (stale()) return;
    bindShop();
    go(sub);
    await connect(stale);
    if (stale()) return;
    render();
    tick = setInterval(() => { if (view.mode === 'dm') render(); }, 30000);
  }
  function unmount() {
    const detachedTip=document.querySelector('body > .lp-tip'); if(detachedTip)detachedTip.remove();
    mountGen++;
    clearInterval(tick);
    if (chan && sb) { try { sb.removeChannel(chan); } catch (e) { /* ignore */ } chan = null; }
    root = null;
  }
  window.Liveplay = { mount, unmount, go, armory: id => { const c = cfgOf(id), st = S(id), m = armoryModel(c, st); return { entries: m.entries.map(e => ({ id: e.id, name: e.name, slot: e.slot, on: e.on, fixed: e.fixed })), occupied: [...m.occupied].map(([k, e]) => [k, e.name]) }; }, armorSlotOf: (id, n) => { const c = cfgOf(id), st = S(id), it = st.items.find(x => x.n === n), item = (c.weapons || []).concat(c.gear || [], st.items).find(x => x.n === n) || { n }; return armorSlot(item, (it && libOf(it)) || libOf(item) || {}); } };
})();
