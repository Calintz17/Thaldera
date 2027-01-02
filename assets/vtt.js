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
  const S = { id: '', wid: '', src: '', title: '', grid: Object.assign({}, DEF_GRID), tokens: new Map(), walls: new Map(), gmShow: true, mapRev: -1, opt: { hp: false, vis: false, vr: 60 }, chars: {}, beasts: {} };
  V.hooks = {};
  let view = null;
  const clamp01 = x => Math.max(0, Math.min(1, x || 0));
  const STATUS = [['bane', 'Bane'], ['cursed', 'Cursed'], ['blinded', 'Blinded'], ['charmed', 'Charmed'], ['paralyzed', 'Paralyzed'], ['poisoned', 'Poisonned'], ['burning', 'Burning'], ['unsettled', 'Unsettled'], ['hex', 'Hex'], ['grappled', 'Grappled'], ['prone', 'Prone'], ['morphed', 'Morphed'], ['confused', 'Confused'], ['fly', 'En vol'], ['invisible','Invisible'], ['restrained','Restrained'], ['stunned','Stunned'], ['frightened','Frightened'], ['unconscious','Unconscious'], ['blessed','Blessed'], ['wounded','Wounded']];
  V.STATUS = STATUS;
  const stName = k => (STATUS.find(x => x[0] === k) || [k, k])[1];
  function hpOf(pj) {
    const c = ((CFG && CFG.chars) || []).find(x => x.id === pj), st = S.chars[pj]; if (!c || !st) return null;
    const f = st.form;
    const tc = Math.max(0, Math.floor(+st.tmp || 0)), tm = Math.max(tc, Math.floor(+st.tmpMax || 0)), tp = tm ? clamp01(tc / tm) : 0;
    if (f && f.max) return { pct: clamp01(f.hp / f.max), lost: 0, tmp: tp, tc, tm, cur: Math.max(0, Math.floor(+f.hp || 0)), max: f.max, hasTmp: tc > 0, fk: 'f' + (f.id || '') };
    const cur = Math.max(0, Math.floor(+st.hp || 0)), max = Math.max(1, c.hp - (+st.hpLoss || 0));
    return { pct: clamp01(cur / c.hp), lost: clamp01((+st.hpLoss || 0) / c.hp), tmp: tp, tc, tm, cur, max, hasTmp: tc > 0, fk: '' };
  }
  /* PV d'un token : PJ = fiche Liveplay ; autre = valeurs posees a la main (1/1 par defaut), visibles du MJ seul */
  function hpView(d, gm) {
    if (d.fx) return null;
    if (d.pj) return hpOf(d.pj);
    if (!gm) return null;
    if (d.hc == null) return { pct: 0, lost: 0, tmp: 0, cur: '', max: '', hasTmp: false, unset: true };
    const cur = Math.max(0, Math.floor(+d.hc) || 0), max = Math.max(1, cur, Math.floor(+d.hm) || 1);
    return { pct: cur / max, lost: 0, tmp: 0, cur, max, hasTmp: false };
  }
  /* PV reels d'un token (hors PV temporaires), quel que soit le droit de les voir : sert a detecter un soin. fk change quand la forme change. */
  const hpRaw = d => { if (d.fx) return null; if (d.pj) { const h = hpOf(d.pj); return h ? { cur: h.cur, fk: 'p' + h.fk } : null; } if (d.hc == null || d.hc === '') return null; return { cur: Math.max(0, Math.floor(+d.hc) || 0), fk: 'h' }; };
  /* jets de mort : un PJ a 0 PV avec trois crânes est mort */
  /* concerne : PJ, ou token ennemi avec PV (pas d'invocation, de clone, de familier sans PV ni d'effet) */
  const dsOk = d => !d.fx && (!!d.pj || (d.hc != null && d.hc !== '' && !d.sm && !d.nh && !d.cl && !d.xs));
  const dsOf = d => { if (d.pj) { const st = S.chars[d.pj]; return st && !st.form ? st.ds : null; } return d.ds; };
  /* une serie terminee en reussite porte t > 0 : si le token retombe a 0 PV, c'est une nouvelle serie, on repart de zero */
  const dsQ = d => { const o = dsOf(d); return o && Array.isArray(o.q) && !(o.t && isDownRaw(d)) ? o.q : []; };
  const isDead = d => { if (!dsOk(d) || !isDownRaw(d)) return false; return dsQ(d).filter(x => x === 's').length >= 3; };
  const DS_HT = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 27C7 20 4 15 4 10.5A6 6 0 0 1 16 8a6 6 0 0 1 12 2.5C28 15 25 20 16 27z" fill="#a8eeb2" stroke="#e8fff0" stroke-width="1.2"/></svg>';
  const DS_SK = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3C9 3 5 8 5 14c0 4 2 6 4 7v5h3v-2.5h2V26h4v-2.5h2V26h3v-5c2-1 4-3 4-7 0-6-4-11-11-11z" fill="#e7d9be" stroke="#6b5a3a" stroke-width="1"/><circle cx="11.5" cy="14.5" r="3.2" fill="#2a0d0d"/><circle cx="20.5" cy="14.5" r="3.2" fill="#2a0d0d"/><path d="M16 17.5l-2 3.5h4z" fill="#2a0d0d"/></svg>';
  const isDownRaw = d => d.pj ? ((hpOf(d.pj) || {}).cur === 0) : (d.hc != null && d.hc !== '' && (+d.hc || 0) <= 0);
  const isDown = isDownRaw;
  /* vol : statut manuel 'fly' (liste des status, affiche seulement ombre et ailes) ou automatique si le PJ se concentre sur Vol ou l'Invocation de Miren */
  const FLYC = ['Invocation de Miren', 'Vol', 'Fly'];
  const isFly = d => { if (statusOf(d).includes('fly')) return true; const st = d.pj && S.chars[d.pj]; return !!(st && st.conc && FLYC.includes(st.conc)); };
  const statusOf = d => { const a = d.pj ? (S.chars[d.pj] || {}).status : d.st; return Array.isArray(a) ? a.filter(k => STATUS.some(x => x[0] === k)) : []; };
  const actorState=d=>d.pj?(S.chars[d.pj]||{}):d
  const hasStatus=(d,k)=>!!d&&statusOf(d).includes(k)
  const playerSide=d=>!!d.pj||/^(?:olyssane|ink)(?:\s|$)/i.test((d.n||'').trim())||/player(?:%20|[ _-])(?:ink|olyssane)\b/i.test(d.src||'')
  function invisible(d){
    if(hasStatus(d,'invisible'))return true
    if(!d.ow)return false
    return hasStatus(S.tokens.get(d.ow)?.d,'invisible')||!!S.chars[d.ow]?.status?.includes('invisible')
  }
  V.statusHidden=id=>{
    const d=S.tokens.get(id)?.d
    return !!d&&!isGM()&&invisible(d)&&!playerSide(d)
  }
  V.initOn = false;
  S.turn = null;
  V.shadowClone = pj => (view && view.cloneOf ? view.cloneOf(pj) : false);
  V.round = 0;
  V.setRound = r => { const o = V.round; V.round = Math.max(0, +r || 0); if (view && view.roundEnd && o > 0 && V.round > o) view.roundEnd(V.round); if (V.round !== o && V.hooks.round) { try { V.hooks.round(V.round); } catch (e) { /* ignore */ } } };
  /* sorts -> map : n'agit que si la map est affichee et que le token du PJ y est present */
  V.castFx = o => (view && view.castFx ? view.castFx(o) : false);
  V.syncFx = o => (view && view.syncFx ? view.syncFx(o) : false);
  V.setTurn = (tk, pj) => { const n = tk || pj ? { tk: tk || '', pj: pj || '' } : null, o = S.turn; if (JSON.stringify(o) === JSON.stringify(n)) return; S.turn = n; if (view) { if (view.endTurnFx && o) view.endTurnFx(o.tk || o.pj || ''); view.paintAll(); if (n && view.nudgeTurn) view.nudgeTurn(); } };
  const isTurn = t => !!S.turn && !t.d.fx && (S.turn.tk ? S.turn.tk === t.id : !!S.turn.pj && t.d.pj === S.turn.pj);
  V.setInitOn = on => { V.initOn = !!on; const b = document.querySelector('.vtt-tools [data-t="init"]'); if (b) b.classList.toggle('on', !!on); };
  V.isDown = (tk, pj) => { const t = tk && S.tokens.get(tk); if (t) return isDown(t.d); return pj ? isDown({ pj }) : false; };
  let hpTimer = 0; const hpNotify = () => { clearTimeout(hpTimer); hpTimer = setTimeout(() => { if (V.hooks.hp) V.hooks.hp(); }, 40); };
  /* etat d'un personnage recu d'ailleurs (realtime) : repeint, un soin declenche l'animation */
  const charEpoch=new Map();
  V.setChar = (id, st) => { charEpoch.set(id,(charEpoch.get(id)||0)+1); S.chars[id] = st || {}; if (view) view.paintAll(); };
  const tokenBase = () => CFG.supabase.url.replace(/\/$/, '') + '/storage/v1/object/public/tokens/';
  const tokenPath = path => path.split('/').map(encodeURIComponent).join('/');
  V.tokUrl = c => c && c.tok && CFG && CFG.supabase ? tokenBase() + tokenPath(c.tok.includes('/') ? c.tok : 'Players/' + c.tok) : (c && c.chibi) || '';
  // Anciennes URL conservées sur les cartes. Ne pas modifier les données enregistrées.
  const movedFiles = new Map([
    ["Azuren Kai - le passeur token.png", "Azuren Kai"],
    ["Leyenmill - Landsknecht (3).png", "Leyenmill"],
    ["Player Harfang Token.png", "Players"],
    ["Player Ink token.png", "Players"],
    ["Player Jane Token.png", "Players"],
    ["Player Olyssane Token.png", "Players"],
    ["Player Philippa Token.png", "Players"],
    ["Uruzal - Chaxum Raffinerie.png", "Uruzal"],
    ["Uruzal - Durmel Raffinerie.png", "Uruzal"],
    ["Uruzal - Ismara - Raffinerie.png", "Uruzal"],
    ["Uruzal - Mr Mallow.png", "Uruzal"],
    ["Uruzal - Tiberan Raffinerie.png", "Uruzal"],
    ["Uruzal - Zuyen Raffinerie.png", "Uruzal"]
  ]);
  function movedToken(url) {
    if (!url || !CFG?.supabase) return url;
    const base = tokenBase();
    if (!url.startsWith(base)) return url;
    const file = url.slice(base.length).split(/[?#]/)[0];
    if (file.includes('/')) return url;
    let name;
    try { name = decodeURIComponent(file); } catch { return url; }
    const dir = movedFiles.get(name);
    return dir ? base + tokenPath(dir) + '/' + url.slice(base.length) : url;
  }
  const ASV = ((document.querySelector('script[src*="vtt.js"]') || { src: '' }).src.split('v=')[1] || '').replace(/\W.*/, '');
  const bust = u => ASV && /\/img\/fx\//.test(u || '') ? u.split('?')[0] + '?v=' + ASV : u;
  const TKN = { 'main-du-mage': 'main-du-mage-r', 'rejeton-de-l-ombre': 'rejeton-r', 'chouette-geante': 'chouette-geante-r', 'chouette': 'chouette-r' };
  const fixSrc = u => String(u || '').replace(/img\/(?:tokens|liveplay\/shapeshift)\/(main-du-mage|rejeton-de-l-ombre|chouette-geante|chouette)\.webp/, (m, k) => 'img/tokens/' + TKN[k] + '.webp');
  function srcOf(d) {
    const pc = d.pj && CFG && CFG.chars && CFG.chars.find(c => c.id === d.pj), tu = pc && pc.tok ? V.tokUrl(pc) : '';
    const st = d.pj && S.chars[d.pj], f = st && st.form;
    return f && S.beasts[f.id] ? 'img/liveplay/shapeshift/' + S.beasts[f.id] + '.webp' : (tu || bust(movedToken(fixSrc(d.src))));
  }
  const rid = () => Math.random().toString(36).slice(2, 12);
  const me = () => LS.get('lp-me') || '';

  /* ---------- connexion et temps reel ---------- */
  // Peers replay the same ordered set after reconnects and late joins.
  const table=()=>window.__dice?.checks
  let probe='',sentAt=0
  function askChecks(){
    if(!chan||!table())return
    sentAt=Date.now();probe=table().identify({}).rollId
    send('checkQuery',{probe,rows:table().snapshot()})
  }
  function answerChecks(m){
    const t=table(),key=m.payload?.probe
    if(t&&typeof key==='string'&&key.length===32){
      t.sync(m.payload.rows)
      send('checkState',{probe:key,clock:t.now(),rows:t.snapshot()})
    }
  }
  function acceptChecks(m){
    const p=m.payload,t=table()
    if(t&&probe&&p?.probe===probe&&Date.now()-sentAt<5000){
      t.sync(p.rows,Number(p.clock)+(Date.now()-sentAt)/2)
    }
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)askChecks()})
  V.attach = o => {
    sb = o.sb; isGM = o.isGM; toast = o.toast; CFG = o.cfg;
    if (chan) return;
    chan = sb.channel('lp-vtt', { config: { broadcast: { self: false } } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vtt_token' }, p => {
        if (p.eventType === 'DELETE') { const id = p.old && p.old.id; if (id && S.tokens.delete(id) && view) view.drop(id); return; }
        const r = p.new; if (!r || r.map !== S.id) return;
        const cur = S.tokens.get(r.id); if (cur && (cur.rev >= r.rev || cur.dirty)) return; saved.add(r.id);
        S.tokens.set(r.id, { id: r.id, rev: r.rev, d: r.data || {} }); hSnap(r.id); if (view) { view.paint(r.id); if(!isGM()&&hasStatus(cur?.d,'invisible')!==hasStatus(r.data,'invisible')) view.paintAll(); }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vtt_wall' }, p => {
        if (p.eventType === 'DELETE') { const id = p.old && p.old.id; if (id && S.walls.delete(id) && view) view.paintWalls(); return; }
        const r = p.new; if (!r || r.map !== S.wid) return;
        const cur = S.walls.get(r.id); if (cur && cur.rev >= r.rev) return;
        S.walls.set(r.id, { id: r.id, rev: r.rev, d: r.data || {} }); if (view) view.paintWalls();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vtt_map' }, p => {
        const r = p.new; if (!r || r.id !== S.id || r.rev <= S.mapRev) return;
        if (isGM() && (S.pend || Date.now() - (S.localT || 0) < 3000)) { S.mapRev = r.rev; return; }
        S.mapRev = r.rev; S.grid = Object.assign({}, DEF_GRID, (r.data || {}).grid || {}); S.opt = Object.assign({ hp: false, vis: false, vr: 60 }, (r.data || {}).opt || {}); if (view) { view.paintGrid(); view.paintAll(); view.paintFog && view.paintFog(); }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'characters' }, p => { const r = p.new; if (!r) return; V.setChar(r.id,r.state); })
      .on('broadcast', { event: 'drag' }, m => { if (view) view.ghost(m.payload); })
      .on('broadcast', { event: 'meas' }, m => { if (view) view.meas(m.payload); })
      .on('broadcast', { event: 'ping' }, m => { const p = m.payload || {}; if (p.lite) { if (lite) lite.ping(p); } else if (view) view.ping(p); })
      .on('broadcast', { event: 'd20' }, m => { const p = m.payload || {}, fx = view ? view.fx : lite && lite.host; if (fx && window.__dice) window.__dice.play(fx, { set: [{ f: 20, v: Math.max(1, Math.min(20, p.v | 0)) }], mod: 0, t: p.t }); })
      .on('broadcast', { event: 'cast' }, m => { if (view && isGM() && view.castFx && m.payload && m.payload.pj) view.castFx(m.payload); })
      .on('broadcast', { event: 'checkRetry' },m=>table()?.receive(m.payload))
      .on('broadcast', { event: 'checkQuery' },answerChecks)
      .on('broadcast', { event: 'checkState' },acceptChecks)
      .on('broadcast', { event: 'roll' }, m => { const p = m.payload || {}, fx = view ? view.fx : lite && lite.host; if(p.chk&&p.rollId&&table()){table().receive(p);return} if (fx && window.__dice) { if (p.coin != null) window.__dice.coin(fx, { v: p.coin, t: p.t }); else window.__dice.play(fx, p); } })
      .on('broadcast', { event: 'sfx' }, m => { if (view && view.sfx) view.sfx(m.payload); })
      .on('broadcast', { event: 'focus' }, m => { if (view) view.focus(m.payload); })
      .subscribe(status=>{if(status==='SUBSCRIBED')setTimeout(askChecks,0)});
    loadChars();
    fetch('data/wildshape.json').then(r => r.json()).then(j => { (j.beasts || []).forEach(b => { if (b.img) S.beasts[b.id] = b.file || b.id; }); if (view) view.paintAll(); }).catch(() => {});
    // Un retour au premier plan relance immédiatement la lecture et décale le prochain rappel.
    let timer;
    function schedule(){
      clearTimeout(timer);
      if(!document.hidden)timer=setTimeout(refresh,20000);
    }
    function refresh(){
      if(!document.hidden){load();loadChars();}
      schedule();
    }
    document.addEventListener('visibilitychange',refresh);
    schedule();
  };
  const send = (event, payload) => { if (chan) try { chan.send({ type: 'broadcast', event, payload }); } catch (e) { /* ignore */ } };

  /* ---------- des, pile ou face, barre latérale légère ---------- */
  let lite = null, diceCool = 0;
  const DI = {
    4: '<path d="M12 3 21.5 19.5H2.5z"/><path d="M12 3v11M2.5 19.5 12 14l9.500 5.500"/>',
    6: '<path d="M12 2.800 20 7.400v9.200l-8 4.600-8-4.600V7.400z"/><path d="M4 7.400l8 4.600 8-4.600M12 12v9.200"/>',
    8: '<path d="M12 2.500 21 12l-9 9.500L3 12z"/><path d="M3 12h18M12 2.500 8.500 12l3.500 9.500M12 2.500 15.500 12 12 21.500"/>',
    10: '<path d="M12 2.500 20 10l-8 11.500L4 10z"/><path d="M4 10l8 3 8-3M12 13v8.500"/>',
    12: '<path d="M12 2.500 21 9l-3.400 11H6.400L3 9z"/><path d="M12 8l4.600 3.400-1.800 5.400H9.200l-1.800-5.400zM12 2.500V8M21 9l-4.400 2.400M3 9l4.400 2.400M17.600 20l-2.800-3.200M6.400 20l2.800-3.200"/>',
    20: '<path d="M12 2.500 20.500 7.500v9L12 21.500 3.500 16.500v-9z"/><path d="M12 2.500 7.500 14h9zM3.500 7.500 7.500 14l-4 2.500M20.500 7.500 16.500 14l4 2.500M7.500 14 12 21.500 16.500 14"/>',
    coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.800"/><path d="M12 8.500v7M9.500 11l2.500-2.500 2.500 2.500"/>'
  };
  const diceIcon = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round" stroke-linecap="round">' + DI[k] + '</svg>';
  const parseMod = x => { const n = parseInt(String(x == null ? '' : x).replace(/\s/g, '').replace('−', '-'), 10); return isFinite(n) ? Math.max(-999, Math.min(999, n)) : 0; };
  /* styles de des par lanceur : interrupteur general, a passer a true apres validation de la planche */
  const PSTY = true, styOf = () => (PSTY && !isGM() && ['phil', 'harf', 'jane'][['philippa', 'harfang', 'jane'].indexOf(me())]) || 'gm';
  /* lancer local puis diffusion : le tirage se fait ici (crypto), tout le monde rejoue la meme animation.
     rows = [{f, q, m}] : plusieurs types de des dans un seul lancer, un modificateur par ligne */
  function throwDice(fx, rows) {
    const d = window.__dice; if (!d || !fx) return false;
    const now = Date.now(); if (now < diceCool) return false; diceCool = now + 350;
    const set = [], mods = [];
    rows.forEach(r => { for (let i = 0; i < r.q && set.length < 40; i++) set.push({ f: r.f, v: d.rollN(r.f) }); if (r.m) mods.push(r.m | 0); });
    if (!set.length) return false;
    const p = { set, mod: mods.reduce((a, b) => a + b, 0), mods, t: now, sty: styOf() };
    send('roll', p); d.play(fx, p); return true;
  }
  /* jet public du bestiaire : memes des a l'ecran pour tout le monde (diffuses comme les des de la barre), renvoie les valeurs tirees dans l'ordre des lignes */
  V.rollPub = rows => {
    const d = window.__dice, fx = view && view.fx; if (!d || !fx) return null;
    const set = [], mods = [], need = rows.reduce((n, r) => n + r.q, 0);
    rows.forEach(r => { for (let i = 0; i < r.q && set.length < 40; i++) set.push({ f: r.f, v: d.rollN(r.f) }); if (r.m) mods.push(r.m | 0); });
    if (!set.length || set.length < need) return null;
    const p = { set, mod: mods.reduce((x, y) => x + y, 0), mods, t: Date.now(), sty: styOf() };
    send('roll', p); d.play(fx, p); return set.map(x => x.v);
  };
  function tossCoin(fx) {
    const d = window.__dice; if (!d || !fx) return false;
    const now = Date.now(); if (now < diceCool) return false; diceCool = now + 350;
    const a = new Uint8Array(1); crypto.getRandomValues(a); const v = a[0] & 1;
    send('roll', { coin: v, t: now }); d.coin(fx, { v, t: now }); return true;
  }
  /* panneau : lignes "type (logo) / quantite / modificateur", un + pour en ajouter, un seul bouton Lancer (joueurs et MJ) */
  function dicePanel(getFx, btn) {
    const el = document.createElement('div'); el.className = 'vtt-dice'; el.hidden = true;
    const TY = [4, 6, 8, 10, 12, 20], okF = f => TY.includes(f);
    let sv = {}; try { sv = JSON.parse(LS.get('lp-dice') || '{}') || {}; } catch (e) { sv = {}; }
    let rows = (Array.isArray(sv.rows) ? sv.rows : []).filter(r => r && okF(r.f)).slice(0, 6).map(r => ({ f: r.f, q: Math.max(1, Math.min(40, r.q | 0 || 1)), m: parseMod(r.m) }));
    if (!rows.length) rows = [{ f: 20, q: 1, m: 0 }];
    const mtxt = m => m ? (m > 0 ? '+' : '') + m : '';
    const rowHtml = (r, i) => `<div class="dc-line" data-i="${i}"><div class="dc-types">${TY.map(f => `<button type="button" data-f="${f}" title="d${f}"${f === r.f ? ' class="sel"' : ''}>${diceIcon(f)}<span>d${f}</span></button>`).join('')}</div><input data-q type="number" min="1" max="40" value="${r.q}" aria-label="Quantité"><input data-m type="text" inputmode="text" placeholder="+0" value="${mtxt(r.m)}" aria-label="Modificateur">${rows.length > 1 ? `<button type="button" class="dc-x" data-x title="Retirer la ligne">${PXS(14, 'M6 6l12 12M18 6L6 18')}</button>` : '<span class="dc-x"></span>'}</div>`;
    const draw = () => {
      el.innerHTML = `<div class="pg dc-head"><b>Dé / Qté / Mod</b><span class="dc-hr"><button type="button" data-coin title="Pile ou face : vévé de Gran Brijit = OUI, sceau de Vassago = NON">${diceIcon('coin')}<span>Pièce</span></button><button type="button" class="vtt-px dc-px" data-px aria-label="Fermer" title="Fermer">${PX}</button></span></div><div class="dc-rows">${rows.map(rowHtml).join('')}</div>`
        + `<div class="dc-foot">${rows.length < 6 ? `<button type="button" class="dc-add" data-add title="Ajouter un autre type de dé">${PXS(18, 'M12 5v14M5 12h14')}</button>` : ''}<button type="button" class="dc-go" data-go>Lancer</button></div>`;
    };
    const read = () => { el.querySelectorAll('.dc-line').forEach(ln => { const r = rows[+ln.dataset.i]; if (!r) return; r.q = Math.max(1, Math.min(40, parseInt(ln.querySelector('[data-q]').value, 10) || 1)); r.m = parseMod(ln.querySelector('[data-m]').value); }); };
    const done = () => setTimeout(() => { el.hidden = true; if (btn) btn.classList.remove('on'); }, 220);
    const go = () => { read(); LS.set('lp-dice', JSON.stringify({ rows })); if (throwDice(getFx(), rows)) done(); };
    draw();
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      const b = ev.target.closest('button'); if (!b) return;
      b.classList.remove('lp-pressed'); void b.offsetWidth; b.classList.add('lp-pressed');
      if (b.dataset.px !== undefined) { el.hidden = true; if (btn) btn.classList.remove('on'); return; }
      if (b.dataset.coin !== undefined) { if (tossCoin(getFx())) done(); return; }
      if (b.dataset.go !== undefined) { go(); return; }
      read();
      if (b.dataset.add !== undefined) { rows.push({ f: 6, q: 1, m: 0 }); draw(); }
      else if (b.dataset.x !== undefined) { rows.splice(+b.closest('.dc-line').dataset.i, 1); draw(); }
      else if (b.dataset.f) { const ln = b.closest('.dc-line'); rows[+ln.dataset.i].f = +b.dataset.f; ln.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('sel', x === b)); }
    });
    el.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('input')) { ev.preventDefault(); go(); } });
    return el;
  }
  function toggleDice(tools, b, getFx) {
    let p = tools.querySelector('.vtt-dice');
    if (!p) { p = dicePanel(getFx, b); tools.appendChild(p); }
    const open = p.hidden; p.hidden = !open; b.classList.toggle('on', open);
    if (open) p.style.top = b.offsetTop + 'px';
  }
  /* lancement depuis une fiche ouverte sans map (autre onglet, tablette) : le MJ pose les effets sur sa map */
  V.relayCast = o => { if (o && o.pj) send('cast', o); };
  /* d20 du codex lance a l'ecran (dés du joueur qui a cliqué) ; renvoie le resultat, ou null si aucun dé n'est affichable ici */
  /* jets de mort : l'etat (ds = { q: ['h'|'s'], t }) vit dans la fiche du PJ ; 3 coeurs = retour a 1 PV, 3 crânes = mort */
  /* cible d'un jet de mort : un PJ (fiche liveplay) ou un token ennemi ('tok:<id>', PV et jets stockes dans le token) */
  function dsRef(ref) {
    if (String(ref).slice(0, 4) === 'tok:') {
      const t = S.tokens.get(String(ref).slice(4)); if (!t || !dsOk(t.d) || t.d.pj) return null;
      return { st: t.d, name: t.d.n || '', hp: () => +t.d.hc || 0, save: (ns, label) => { t.d.hc = ns.hc; t.d.ds = ns.ds; if (view) view.paint(t.id); saveTok(t.id); } };
    }
    const st = S.chars[ref]; if (!st || st.form) return null;
    const c = ((CFG && CFG.chars) || []).find(x => x.id === ref);
    return { st, name: (c && c.nom) || '', hp: () => +st.hp || 0, save: (ns, label) => { V.setChar(ref, ns); call('lp_save', { p_char: ref, p_state: ns, p_event: { kind: 'hp', label }, p_actor: isGM() ? 'dm' : 'player' }, 'jet de mort'); } };
  }
  function dsMark(ref, k) {
    const r = dsRef(ref); if (!r || r.hp() > 0) return;
    const q = ((r.st.ds && !r.st.ds.t && r.st.ds.q) || []).slice(), cnt = x => q.filter(y => y === x).length;
    if (q.length >= 5 || cnt('s') >= 3) return;
    q.push(k === 'h' ? 'h' : 's');
    const ns = Object.assign({}, r.st), h = cnt('h'), sk = cnt('s'), tok = String(ref).slice(0, 4) === 'tok:';
    let label;
    if (h >= 3) { if (tok) ns.hc = 1; else ns.hp = 1; ns.ds = { q, t: Date.now() }; label = 'Jet de mort : trois réussites, revient à 1 PV'; }
    else { ns.ds = { q, t: 0 }; label = sk >= 3 ? `Jet de mort : trois échecs, ${r.name} est mort` : `Jet de mort : ${k === 'h' ? 'réussite' : 'échec'} (${h} cœur${h > 1 ? 's' : ''}, ${sk} crâne${sk > 1 ? 's' : ''})`; }
    r.save(ns, label);
  }
  /* jet automatique : d20 du codex a l'ecran (dés de celui qui clique), puis les cases se remplissent a 0,5 s d'intervalle ; 20 = trois coeurs, 1 = deux crânes */
  function dsAuto(ref) {
    const r = dsRef(ref); if (!r || r.hp() > 0) return;
    let v = V.rollD20(); const shown = v != null; if (!shown) { const a = new Uint8Array(1); crypto.getRandomValues(a); v = 1 + (a[0] % 20); }
    setTimeout(() => {
      const r2 = dsRef(ref); if (!r2 || r2.hp() > 0) return;
      const hs = ((r2.st.ds && !r2.st.ds.t && r2.st.ds.q) || []).filter(x => x === 'h').length;
      const marks = v === 20 ? Array(Math.max(1, 3 - hs)).fill('h') : v === 1 ? ['s', 's'] : [v >= 11 ? 'h' : 's'];
      marks.forEach((k, i) => setTimeout(() => dsMark(ref, k), i * 500));
    }, shown ? 2300 : 150);
  }
  /* jet de competence venu d'une fiche : diffuse a tous, joue ici si l'image de la scene est visible (renvoie false sinon, la fiche joue alors chez elle) */
  V.rollHost = () => { const h = view ? view.fx : lite && lite.host; if (!h || !h.isConnected) return null; const r = h.getBoundingClientRect(); return r.width > 200 && r.height > 160 ? h : null; };
  V.rollCheck = (spec,host,done) => {
    const t=table()
    if(!t)return null
    t.identify(spec)
    const result=t.submit(spec,host,done)
    send('roll',spec)
    // Retry once with the same id. Duplicates never start a second throw.
    setTimeout(()=>{if(result.busy())send('checkRetry',spec)},900)
    setTimeout(askChecks,1250)
    return result
  }
  V.rollSpec = (spec, sendOnly) => { send('roll', spec); const d = window.__dice, fx = V.rollHost(); if (sendOnly || !d || !fx) return false; d.play(fx, spec); return true; };
  V.rollD20 = () => {
    const d = window.__dice, fx = view ? view.fx : lite && lite.host; if (!d || !fx) return null;
    const v = d.rollN(20), p = { set: [{ f: 20, v }], mod: 0, mods: [], t: Date.now(), sty: styOf() };
    send('roll', p); d.play(fx, p); return v;
  };
  /* cle d'un asset (paysage, PNJ) pour memoriser ses animations d'une session a l'autre */
  const fxKeyOf = src => { let h = 5381; const t = String(src || '').split('?')[0]; for (let k = 0; k < t.length; k++) h = ((h * 33) ^ t.charCodeAt(k)) >>> 0; return h.toString(36); };
const PX = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 1.8 21 7v10l-9 5.2L3 17V7z" fill="#17202a" stroke="#b28a55" stroke-width="1.3"/><path d="M8.6 8.6l6.8 6.8M15.4 8.6l-6.8 6.8" stroke="#e8c180" stroke-width="1.7" stroke-linecap="round"/></svg>';
const PXS = (w, c) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" aria-hidden="true"><path d="${c}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
/* croix hextech en haut a droite d'un panneau : ajoutee a chaque rafraichissement du contenu */
function pxAttach(pop, close) {
  const add = () => { if (pop.querySelector(':scope > .vtt-px')) return; const b = document.createElement('button'); b.type = 'button'; b.className = 'vtt-px'; b.setAttribute('aria-label', 'Fermer le panneau'); b.title = 'Fermer'; b.innerHTML = PX; pop.appendChild(b); };
  new MutationObserver(add).observe(pop, { childList: true });
  pop.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('.vtt-px'); if (!b) return; ev.stopPropagation(); ev.preventDefault(); close(); }, true);
}
const WATC = ['112,204,224', '70,150,150', '110,140,90', '150,110,80', '70,100,170', '200,230,240'], swk = (a, c, on) => `<button type="button" data-${a}="${c}" style="background:rgb(${c});width:26px;height:26px;min-width:26px;flex:none;border-radius:50%;padding:0;${on ? 'box-shadow:0 0 0 2px #14110c,0 0 0 4px #fff;transform:scale(1.15)' : ''}" aria-label="Couleur"></button>`, hxc = v => '#' + v.split(',').map(n => (+n).toString(16).padStart(2, '0')).join('');
  V.mountLite = host => {
    if (!host) return; if (lite && lite.host === host) return; V.unmountLite();
    host.classList.add('vtt-lh');
    const gm = isGM(), tools = document.createElement('div'); tools.className = 'vtt-tools vtt-lite-tools'; tools.setAttribute('role', 'toolbar');
    tools.innerHTML = `<button type="button" data-t="ping" title="Ping : cliquer pour signaler un point">${I.ping}</button><button type="button" data-t="ruler" title="Règle : tracer un trait">${I.ruler}</button><button type="button" data-t="d20" title="Dés et pile ou face">${I.d20}</button>`
      + (gm ? `<hr><button type="button" data-t="timer" title="Timer rouge pour les joueurs">${I.clock}</button><button type="button" data-t="wx" title="Météo : pluie, acide, sang, neige, braises">${I.cloud}</button><button type="button" data-t="fz" title="Animations : eau, rivière, toile, acide, feu, lampes, yeux">${I.fz}</button>` : '');
    const lfx = document.createElement('div'); lfx.className = 'vtt-lfx'; host.appendChild(lfx); host.appendChild(tools);
    const stage = document.createElement('div'); stage.className = 'vtt-lst'; lfx.appendChild(stage);
    const zl = document.createElement('div'); zl.className = 'vtt-lzl'; stage.appendChild(zl);
    const lay = window.FXZ ? FXZ.sceneLayer(stage) : null;
    const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); sv.setAttribute('class', 'vtt-lsv'); sv.setAttribute('preserveAspectRatio', 'none'); stage.appendChild(sv);
    const pop = document.createElement('div'); pop.className = 'vtt-pop vtt-lpop'; pop.hidden = true; pop.style.left = '64px'; pop.style.top = '10px'; host.appendChild(pop); pxAttach(pop, () => openPop('sel'));
    const KS = (window.FXZ && FXZ.KINDS) || {}, ZK = ['water', 'river', 'web', 'acid', 'fire'], ZA = 70, ZW = 36;
    let lastEdit = 0, pendJ = '', tool = 'sel', fx = { w: null, g: [], z: [] }, selG = -1, selZ = '', gColor = '255,170,60', armed = '', tmI = 0, drag = null, draw = null, AR = .75, key = '', loaded = false, lastJ = '', saved = new Map(), zI = new Map(), updT = 0, menuEl = null;
    const rr = () => stage.getBoundingClientRect();
    const clone = o => JSON.parse(JSON.stringify(o));
    const pt = ev => { const r = rr(), k = r.width / 1000 || 1; return [Math.round((ev.clientX - r.left) / k), Math.round((ev.clientY - r.top) / k)]; };
    /* le calque suit exactement l'image affichee (contain), identique chez le MJ et les joueurs */
    function geo() {
      const hr = host.getBoundingClientRect(); let im = null; host.querySelectorAll('img.bg, .sc-bgs img').forEach(e => { if (!im && e.naturalWidth && e.getBoundingClientRect().width > 4) im = e; });
      let x = 0, y = 0, w = hr.width, h = hr.height; if (im) { AR = im.naturalHeight / im.naturalWidth; const sc = Math.min(hr.width / im.naturalWidth, hr.height / im.naturalHeight); w = im.naturalWidth * sc; h = im.naturalHeight * sc; x = (hr.width - w) / 2; y = (hr.height - h) / 2; }
      stage.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px` + (gm ? '' : ';overflow:hidden');
      zl.style.cssText = `width:1000px;height:${1000 * AR}px;transform:scale(${w / 1000})`; sv.setAttribute('viewBox', `0 0 1000 ${1000 * AR}`);
    }
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { geo(); paintH(); }) : null; if (ro) ro.observe(host);
    host.addEventListener('load', geo, true); geo();
    const norm = f => ({ w: f && f.w ? f.w : null, g: f && Array.isArray(f.g) ? f.g.map(q => Object.assign({}, q)) : [], z: f && Array.isArray(f.z) ? f.z.map(q => Object.assign({}, q)) : [] });
    const emit = now => {
      lastEdit = Date.now(); if (lay) lay.set(fx); zSync(); clearTimeout(emit.t);
      const go = () => { const j = JSON.stringify(fx); if (j !== lastJ) { lastJ = j; if (V.hooks.liteFx) V.hooks.liteFx(clone(fx)); } dbSave(); };
      if (now) go(); else emit.t = setTimeout(go, 450);
    };
    /* memoire : une ligne de base (meteo, lueurs) et une ligne par zone, par image */
    const dbSave = () => {
      if (!gm || !key || !loaded || !sb) return; const rows = new Map(), map = 'fxs:' + key;
      if (fx.w || fx.g.length || saved.has('fxb' + key)) rows.set('fxb' + key, { w: fx.w, g: fx.g.slice(0, 12) }); fx.z.forEach(z => rows.set('fxz' + key + z.id, z));
      rows.forEach((d, id) => { const j = JSON.stringify(d); if (saved.get(id) !== j) { saved.set(id, j); call('vtt_wall_set', { p_id: id, p_map: map, p_data: d }, 'animation'); } });
      [...saved.keys()].forEach(id => { if (!rows.has(id)) { saved.delete(id); call('vtt_wall_del', { p_id: id }, 'animation'); } });
    };
    async function dbLoad(k) {
      let rows = []; try { if (sb) { const r = await sb.from('vtt_wall').select('id,data').eq('map', 'fxs:' + k); rows = (r && r.data) || []; } } catch (e) { /* ignore */ }
      if (k !== key) return; saved = new Map(); const nf = { w: null, g: [], z: [] };
      rows.forEach(r => { saved.set(r.id, JSON.stringify(r.data)); if (r.id === 'fxb' + k) { nf.w = r.data.w || null; nf.g = r.data.g || []; } else if (r.data && r.data.pts) nf.z.push(r.data); });
      fx = nf; loaded = true; selG = -1; selZ = ''; lastJ = pendJ; if (lay) lay.set(fx); zSync(); paintH(); if (!pop.hidden) refresh(); emit(true);
    }
    /* zones : un canvas par zone dans le repere 1000 de l'image */
    function zSync() {
      if (!window.FXZ) return; const seen = new Set();
      fx.z.forEach(z => {
        seen.add(z.id); const sig = JSON.stringify([z.z, z.pts, z.w, z.sz, z.pe, z.c]); let o = zI.get(z.id), spec = { k: z.z, pts: z.pts, w: z.w, c: z.c, a: z.a, sp: z.sp, sz: z.sz, pe: z.pe };
        if (!o) { o = { sig, it: FXZ.create(spec) }; zl.appendChild(o.it.el); zI.set(z.id, o); } else if (o.sig !== sig) { o.sig = sig; o.it.update(spec); }
        o.it.alpha(z.a == null ? ZA : z.a); o.it.speed(z.sp);
      });
      zI.forEach((o, id) => { if (!seen.has(id)) { o.it.destroy(); zI.delete(id); } });
    }
    const zUpd = z => { const o = zI.get(z.id), t = Date.now(); if (!o || t - updT < 70) return; updT = t; o.sig = JSON.stringify([z.z, z.pts, z.w, z.sz, z.pe, z.c]); o.it.update({ k: z.z, pts: z.pts, w: z.w, c: z.c, a: z.a, sp: z.sp, sz: z.sz, pe: z.pe }); };
    const pingAt = p => {
      const r = host.getBoundingClientRect(), e = document.createElement('div'); e.className = 'vtt-ping'; e.innerHTML = '<i></i>';
      e.style.cssText = `left:${p.u * r.width}px;top:${p.v * r.height}px;--c:#edb86a;--k:1`; lfx.appendChild(e); setTimeout(() => e.remove(), 2200);
    };
    const WXL = [['', 'Aucune'], ['rain', 'Pluie'], ['acid', 'Pluie d\'acide'], ['blood', 'Pluie de sang'], ['snow', 'Neige'], ['ember', 'Braises (dessus)']], GCOL = ['255,170,60', '255,225,150', '255,225,90', '255,90,60', '130,255,160', '130,190,255'];
        const sw = (c, on) => `<button type="button" data-lc="${c}" style="background:rgb(${c});width:26px;height:26px;min-width:26px;flex:none;border-radius:50%;padding:0;${on ? 'box-shadow:0 0 0 2px #14110c,0 0 0 4px #fff;transform:scale(1.15)' : ''}" aria-label="Couleur"></button>`;
    function popWx() {
      const w = fx.w;
      pop.innerHTML = `<div class="pg"><b>Météo</b></div><div class="wxg">${WXL.map(([k, n]) => `<button type="button" data-lw="${k}" class="${(w && w.t === k) || (!w && !k) ? 'on' : ''}">${n}</button>`).join('')}</div>${w ? `<div class="wxs"><label>Intensité <b class="lwv">${w.i}</b></label><input type="range" min="1" max="100" value="${w.i}" data-lk="wi"></div>` : ''}`;
    }
    function popFx() {
      const q = fx.g[selG], z = fx.z.find(x => x.id === selZ), tb = (k, n, on) => `<button type="button" data-la="${k}" class="${on ? 'on' : ''}">${n}</button>`;
      let h = `<div class="pg"><b>Animations</b></div><div class="pr fzk">${ZK.map(k => tb(k, KS[k], armed === k)).join('')}${tb('lamp', 'Lampe', armed === 'lamp')}</div>`;
      h += `<small class="fzh2">${armed ? (armed === 'lamp' ? 'Clique sur l\'image pour poser une lampe (aussi pour des yeux : réduis la taille)' : armed === 'river' ? 'Trace le cours de la rivière (un trait)' : 'Trace le contour de la zone') : 'Choisis une animation puis trace sur l\'image. Clique une animation pour la régler, glisse-la pour la déplacer, clic droit pour la supprimer. Tout est mémorisé pour cette image.'}</small>`;
      if (q) { const cur = q.c || '255,170,60', hx = '#' + cur.split(',').map(n => (+n).toString(16).padStart(2, '0')).join(''); h += `<div class="pg sep"><b>Lampe</b></div><div class="pr" style="align-items:center">${GCOL.map(c => sw(c, c === cur)).join('')}<input type="color" data-lk="gcc" value="${hx}" style="width:34px;height:28px;padding:0;border:0;background:none;flex:none" aria-label="Couleur libre"></div><label>Transparence : <span class="lav">${Math.min(70, q.a == null ? 70 : q.a)}</span><input type="range" min="0" max="70" value="${Math.min(70, q.a == null ? 70 : q.a)}" data-lk="ga"></label><label>Taille : <span class="lrv">${Math.round((q.r || .1) * 100)}</span><input type="range" min="1" max="40" value="${Math.round((q.r || .1) * 100)}" data-lk="gr"></label><label>Animation : <span class="lfl">${q.fl == null ? 70 : q.fl}</span> (0 fixe, 100 vive)<input type="range" min="0" max="100" value="${q.fl == null ? 70 : q.fl}" data-lk="gf"></label>`; }
      if (z) h += `<div class="pg sep"><b>${KS[z.z]}</b></div><label>Transparence : <span class="lav">${Math.min(70, z.a == null ? 70 : z.a)}</span><input type="range" min="0" max="70" value="${Math.min(70, z.a == null ? 70 : z.a)}" data-lk="za"></label><label>${z.z === 'river' ? 'Vitesse du courant' : 'Vitesse d\'animation'} : <span class="lsv2">${z.sp == null ? 100 : z.sp}</span><input type="range" min="0" max="100" value="${z.sp == null ? 100 : z.sp}" data-lk="zs"></label>${z.z === 'water' ? `<div class="pr" style="align-items:center">${WATC.map(c => swk('wc', c, c === (z.c || WATC[0]))).join('')}<input type="color" data-lk="zcc" value="${hxc(z.c || WATC[0])}" style="width:34px;height:28px;padding:0;border:0;background:none;flex:none" aria-label="Couleur libre"></div><label>Taille des motifs : <span class="lsz">${z.sz == null ? 50 : z.sz}</span><input type="range" min="10" max="100" value="${z.sz == null ? 50 : z.sz}" data-lk="zz"></label><label>Perspective (loin) : <span class="lpe">${z.pe == null ? 0 : z.pe}</span><input type="range" min="0" max="100" value="${z.pe == null ? 0 : z.pe}" data-lk="zp"></label>` : ''}${z.z === 'river' ? `<label>Largeur : <span class="lwd">${z.w || ZW}</span><input type="range" min="10" max="120" value="${z.w || ZW}" data-lk="zw"></label>` : ''}<div class="pr"><button type="button" data-lm="zm">Taille -</button><button type="button" data-lm="zp">Taille +</button></div>`;
      pop.innerHTML = h;
    }
    function popTm() {
      const T = V.hooks.timer; if (!T) { pop.innerHTML = '<div class="pg"><b>Timer</b></div><p class="ph">Indisponible.</p>'; return; }
      const st = T.get();
      pop.innerHTML = `<div class="pg"><b>Timer</b></div><div class="tmv">${T.fmt()}</div><div class="pr">${!st.on ? '<button type="button" data-lt="start">Lancer</button>' : st.run ? '<button type="button" data-lt="pause">Pause</button>' : '<button type="button" data-lt="start">Reprendre</button>'}${st.on ? '<button type="button" data-lt="stop">Arrêter</button>' : ''}</div>`;
      clearInterval(tmI); tmI = setInterval(() => { const e = pop.querySelector('.tmv'); if (e && tool === 'timer' && !pop.hidden) e.textContent = T.fmt(); else clearInterval(tmI); }, 500);
    }
    const refresh = () => { if (tool === 'wx') popWx(); else if (tool === 'fz') popFx(); };
    const openPop = t => {
      tool = t; clearInterval(tmI); if (t !== 'fz') { selG = -1; selZ = ''; armed = ''; } pop.hidden = !['timer', 'wx', 'fz'].includes(t); closeMn();
      tools.querySelectorAll('[data-t]').forEach(b => { if (b.dataset.t !== 'd20') b.classList.toggle('on', b.dataset.t === t); });
      host.classList.toggle('vtt-lping', t === 'ping'); host.classList.toggle('vtt-lrule', t === 'ruler'); host.classList.toggle('vtt-lfxp', t === 'fz');
      if (t === 'timer') popTm(); else if (t === 'wx') popWx(); else if (t === 'fz') popFx(); paintH();
    };
    function paintH() {
      stage.querySelectorAll('.vtt-lg').forEach(e => e.remove()); let h = '';
      if (gm && tool === 'fz') {
        fx.g.forEach((q, i) => { const e = document.createElement('i'); e.className = 'vtt-lg' + (i === selG ? ' on' : ''); e.dataset.i = i; e.style.cssText = `left:${q.x * 100}%;top:${q.y * 100}%`; stage.appendChild(e); });
        const k = 1000 / (rr().width || 1000);
        if (draw && draw.pts.length > 1) h += `<polyline points="${draw.pts.map(q => q.join(',')).join(' ')}" fill="none" stroke="#f2d78d" stroke-width="${3 * k}" stroke-linecap="round" stroke-dasharray="${8 * k} ${6 * k}"/>`;
        fx.z.forEach(z => { const on = z.id === selZ, cl = FXZ.CLOSED[z.z] ? z.pts.concat([z.pts[0]]) : z.pts; h += `<polyline points="${cl.map(q => q.join(',')).join(' ')}" fill="none" stroke="#f2d78d" stroke-opacity="${on ? 1 : .3}" stroke-width="${(on ? 2 : 1.5) * k}" ${on ? '' : `stroke-dasharray="${6 * k} ${5 * k}"`}/>`; if (on) z.pts.forEach((q, i) => { h += `<circle class="fzh" data-i="${i}" cx="${q[0]}" cy="${q[1]}" r="${8 * k}" fill="#0a1220" fill-opacity=".9" stroke="#f2d78d" stroke-width="${2 * k}" style="pointer-events:all;cursor:grab"/>`; }); });
      }
      sv.innerHTML = h;
    }
    function closeMn() { if (menuEl) { menuEl.remove(); menuEl = null; } }
    tools.addEventListener('click', ev => {
      const b = ev.target.closest('[data-t]'); if (!b) return; const t = b.dataset.t;
      if (t === 'd20') { openPop('sel'); return toggleDice(tools, b, () => host); }
      const dp = tools.querySelector('.vtt-dice'); if (dp && !dp.hidden) { dp.hidden = true; const d2 = tools.querySelector('[data-t="d20"]'); if (d2) d2.classList.remove('on'); }
      openPop(tool === t ? 'sel' : t);
    });
    const chg = (now) => { if (lay) lay.set(fx); emit(now); };
    pop.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b || !gm) return; const d = b.dataset;
      if (d.lw !== undefined) { fx.w = d.lw ? { t: d.lw, i: (fx.w && fx.w.i) || 50 } : null; popWx(); chg(true); return; }
      if (d.lt) { V.hooks.timer.act(d.lt); setTimeout(popTm, 120); return; }
      if (d.la) { armed = armed === d.la ? '' : d.la; popFx(); return; }
      if (d.wc) { const z0 = fx.z.find(x => x.id === selZ); if (z0) { z0.c = d.wc; updT = 0; zUpd(z0); popFx(); emit(); } return; }
      if (d.lc) { gColor = d.lc; if (fx.g[selG]) { fx.g[selG].c = d.lc; chg(); } return; }
      const z = fx.z.find(x => x.id === selZ);
      if (d.lm === 'zm' || d.lm === 'zp') { if (z) { const f = d.lm === 'zp' ? 1.1 : 1 / 1.1, c = FXZ.centroid(z.pts); z.pts = z.pts.map(q => [Math.round(c[0] + (q[0] - c[0]) * f), Math.round(c[1] + (q[1] - c[1]) * f)]); if (z.z === 'river') z.w = Math.round((z.w || ZW) * f); updT = 0; zUpd(z); paintH(); emit(); } return; }
      if (d.lm === 'del') { if (selG >= 0) { fx.g.splice(selG, 1); selG = -1; } else if (z) { fx.z = fx.z.filter(x => x !== z); selZ = ''; } popFx(); paintH(); chg(true); }
    });
    pop.addEventListener('input', ev => {
      const r = ev.target, k = r.dataset && r.dataset.lk; if (!k || !gm) return; const q = fx.g[selG], z = fx.z.find(x => x.id === selZ), v = +r.value;
      if (k === 'wi' && fx.w) { fx.w.i = v; const l = pop.querySelector('.lwv'); if (l) l.textContent = r.value; }
      if (k === 'ga' && q) { q.a = v; const l = pop.querySelector('.lav'); if (l) l.textContent = r.value; }
      if (k === 'gr' && q) { q.r = v / 100; const l = pop.querySelector('.lrv'); if (l) l.textContent = r.value; }
      if (k === 'gf' && q) { q.fl = v; const l = pop.querySelector('.lfl'); if (l) l.textContent = r.value; }
      if (k === 'gcc' && q) { q.c = [1, 3, 5].map(x => parseInt(r.value.slice(x, x + 2), 16)).join(','); }
      if (z && (k === 'zz' || k === 'zp')) { z[k === 'zz' ? 'sz' : 'pe'] = v; updT = 0; zUpd(z); const l = pop.querySelector(k === 'zz' ? '.lsz' : '.lpe'); if (l) l.textContent = r.value; }
      if (z && k === 'zcc') { z.c = [1, 3, 5].map(x => parseInt(r.value.slice(x, x + 2), 16)).join(','); updT = 0; zUpd(z); }
      if (z && k === 'za') { z.a = v; const o = zI.get(z.id); if (o) o.it.alpha(v); const l = pop.querySelector('.lav'); if (l) l.textContent = r.value; }
      if (z && k === 'zs') { z.sp = v; const o = zI.get(z.id); if (o) o.it.speed(v); const l = pop.querySelector('.lsv2'); if (l) l.textContent = r.value; }
      if (z && k === 'zw') { z.w = v; updT = 0; zUpd(z); const l = pop.querySelector('.lwd'); if (l) l.textContent = r.value; }
      emit();
    });
    let ruler = null;
    const zHit = (x, y) => { for (let i = fx.z.length - 1; i >= 0; i--) { const z = fx.z[i]; if (FXZ.hit(z.z, z.pts, x, y, z.w || ZW, 0)) return z; } return null; };
    const onDown = ev => {
      if (ev.target.closest('.vtt-tools,.vtt-pop,.vtt-lmn') || ev.button === 2) return; closeMn();
      if (tool === 'ruler' || (gm && tool === 'fz')) ev.preventDefault();
      if (tool === 'ruler') { const r = host.getBoundingClientRect(), ln = document.createElement('div'); ln.className = 'vtt-lrl'; lfx.appendChild(ln); ruler = { ln, x: ev.clientX - r.left, y: ev.clientY - r.top }; try { host.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } return; }
      if (!gm || tool !== 'fz') return;
      const hd = ev.target.closest && ev.target.closest('.fzh'), lg = ev.target.closest && ev.target.closest('.vtt-lg'), p = pt(ev);
      try { host.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      if (hd && selZ) { const z = fx.z.find(x => x.id === selZ); drag = { t: 'h', z, i: +hd.dataset.i, s: p, o: z.pts.map(q => q.slice()) }; return; }
      if (lg) { selG = +lg.dataset.i; selZ = ''; drag = { t: 'g', i: selG }; popFx(); paintH(); return; }
      if (armed === 'lamp' || armed === 'eye') { if (fx.g.length >= 12) return; const r = rr(); fx.g.push({ x: +((ev.clientX - r.left) / r.width).toFixed(4), y: +((ev.clientY - r.top) / r.height).toFixed(4), r: .12, a: 70, c: gColor, fl: 70 }); selG = fx.g.length - 1; selZ = ''; armed = ''; popFx(); paintH(); chg(true); return; }
      if (armed) { draw = { k: armed, pts: [p] }; return; }
      const z = zHit(p[0], p[1]); selG = -1;
      if (z) { selZ = z.id; drag = { t: 'z', z, s: p, o: z.pts.map(q => q.slice()) }; } else selZ = '';
      popFx(); paintH();
    };
    const onMove = ev => {
      if (ruler) { const r = host.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, dx = x - ruler.x, dy = y - ruler.y; ruler.ln.style.cssText = `left:${ruler.x}px;top:${ruler.y}px;width:${Math.hypot(dx, dy)}px;transform:rotate(${Math.atan2(dy, dx)}rad)`; return; }
      if (draw) { const p = pt(ev), l = draw.pts[draw.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 3) { draw.pts.push(p); paintH(); } return; }
      if (!drag) return; const r = rr();
      if (drag.t === 'g') { const q = fx.g[drag.i]; if (q) { q.x = Math.max(0, Math.min(1, +((ev.clientX - r.left) / r.width).toFixed(4))); q.y = Math.max(0, Math.min(1, +((ev.clientY - r.top) / r.height).toFixed(4))); paintH(); if (lay) lay.set(fx); } return; }
      const p = pt(ev), dx = p[0] - drag.s[0], dy = p[1] - drag.s[1], z = drag.z;
      z.pts = drag.o.map((q, i) => (drag.t === 'z' || drag.i === i) ? [q[0] + dx, q[1] + dy] : q.slice()); zUpd(z); paintH();
    };
    const onUp = () => {
      if (ruler) { const ln = ruler.ln; ruler = null; setTimeout(() => ln.remove(), 2500); }
      if (draw) {
        const d = draw; draw = null; const closed = !!FXZ.CLOSED[d.k], bb = FXZ.bbox(d.pts, 0);
        if (d.pts.length >= 3 && (bb.w > 14 || bb.h > 14)) { const pts = FXZ.clean(d.pts, closed, d.k === 'river' ? 22 : 6, d.k === 'river' ? 8 : 0); if (pts.length >= (closed ? 3 : 2)) { const z = { id: Math.random().toString(36).slice(2, 8), z: d.k, pts, a: ZA }; if (d.k === 'river') z.w = ZW; fx.z.push(z); selZ = z.id; armed = ''; popFx(); } }
        paintH(); chg(true); return;
      }
      if (drag) { const z = drag.z; drag = null; if (z) { updT = 0; zUpd(z); } paintH(); chg(true); }
    };
    const onMenu = ev => {
      if (!gm) return; const p = pt(ev), rc = rr(); let gi = -1; fx.g.forEach((q, i) => { if (Math.hypot(ev.clientX - (rc.left + q.x * rc.width), ev.clientY - (rc.top + q.y * rc.height)) < Math.max(16, (q.r || .1) * rc.width * .25)) gi = i; });
      const lg = gi >= 0 ? { dataset: { i: gi } } : null, z = lg ? null : zHit(p[0], p[1]); if (!lg && !z) return;
      ev.preventDefault(); closeMn(); const hr = host.getBoundingClientRect(); menuEl = document.createElement('div'); menuEl.className = 'vtt-menu vtt-lmn'; menuEl.style.cssText = `left:${ev.clientX - hr.left}px;top:${ev.clientY - hr.top}px;position:absolute;z-index:9`;
      menuEl.innerHTML = '<button type="button" class="danger">Supprimer l\'animation</button>'; host.appendChild(menuEl);
      menuEl.firstChild.onclick = () => { if (lg) { fx.g.splice(+lg.dataset.i, 1); selG = -1; } else { fx.z = fx.z.filter(x => x !== z); selZ = ''; } closeMn(); popFx(); paintH(); chg(true); };
    };
    const onClick = ev => {
      if (tool !== 'ping' || ev.target.closest('.vtt-tools,.vtt-pop')) return;
      const r = host.getBoundingClientRect(), p = { lite: 1, u: (ev.clientX - r.left) / r.width, v: (ev.clientY - r.top) / r.height, c: gm ? '#d6b676' : '#56d68a' };
      pingAt(p); send('ping', p);
    };
    host.addEventListener('click', onClick); host.addEventListener('pointerdown', onDown); host.addEventListener('pointermove', onMove); host.addEventListener('pointerup', onUp); host.addEventListener('contextmenu', onMenu);
    const onDrag = ev => { if (tool === 'ruler' || tool === 'fz') ev.preventDefault(); }; host.addEventListener('dragstart', onDrag);
    lite = {
      host, ping: pingAt,
      setFx: (f, k) => {
        geo();
        if (gm && k) { if (k !== key) { key = k; loaded = false; fx = { w: null, g: [], z: [] }; selG = -1; selZ = ''; if (lay) lay.set(fx); zSync(); paintH(); pendJ = JSON.stringify(norm(f)); dbLoad(k); return; } if (!loaded) return; }
        if (gm && (drag || Date.now() - lastEdit < 1500)) return;
        const n = norm(f);
        if (gm && JSON.stringify(n) === JSON.stringify(fx)) return;
        fx = n; lastJ = JSON.stringify(fx); if (selG >= fx.g.length) selG = -1; if (!fx.z.some(x => x.id === selZ)) selZ = ''; if (lay) lay.set(fx); zSync();
        if (gm && !pop.hidden && !pop.querySelector('input:active')) { refresh(); paintH(); }
      },
      destroy: () => { clearInterval(tmI); clearTimeout(emit.t); dbSave(); if (ro) ro.disconnect(); host.removeEventListener('load', geo, true); host.removeEventListener('click', onClick); host.removeEventListener('pointerdown', onDown); host.removeEventListener('pointermove', onMove); host.removeEventListener('pointerup', onUp); host.removeEventListener('contextmenu', onMenu); host.removeEventListener('dragstart', onDrag); window.__dice && window.__dice.clear(host); zI.forEach(o => o.it.destroy()); if (lay) lay.destroy(); closeMn(); pop.remove(); lfx.remove(); tools.remove(); host.classList.remove('vtt-lh', 'vtt-lping', 'vtt-lrule', 'vtt-lfxp'); },
    };
  };
  V.liteFx = (f, k) => { if (lite) lite.setFx(f, k ? fxKeyOf(k) : ''); };
  V.unmountLite = within => { if (lite && (!within || within.contains(lite.host))) { lite.destroy(); lite = null; } };

  async function loadChars() {
    const epoch=new Map(charEpoch);
    try {
      const {data}=await sb.from('characters').select('id,state');
      let changed=false;
      for(const r of data||[]){
        if(epoch.get(r.id)!==charEpoch.get(r.id))continue;
        const next=r.state||{};
        if(JSON.stringify(S.chars[r.id])===JSON.stringify(next))continue;
        S.chars[r.id]=next;
        changed=true;
      }
      if(changed && view)view.paintAll();
    } catch (e) { /* hors ligne */ }
  }
  async function load() {
    if (!sb || !S.id) return;
    try {
      const generation=S.tokens, wallSet=S.walls; const [m, t, w] = await Promise.all([
        sb.from('vtt_map').select('id,data,rev').eq('id', S.id),
        sb.from('vtt_token').select('id,data,rev').eq('map', S.id),
        sb.from('vtt_wall').select('id,data,rev').eq('map', S.wid || S.id)
      ]);
      if(generation!==S.tokens)return;
      let wallsChanged=false, tokensChanged=false;
      if(wallSet===S.walls && w?.data){
        const wi=new Set();
        for(const r of w.data){
          wi.add(r.id);
          const cur=S.walls.get(r.id);
          if(cur && cur.rev>=r.rev)continue;
          S.walls.set(r.id,{id:r.id,rev:r.rev,d:r.data||{}});
          wallsChanged=true;
        }
        for(const id of S.walls.keys())if(!wi.has(id)){S.walls.delete(id);wallsChanged=true;}
      }
      const row = (m.data || [])[0];
      if (row && row.rev > S.mapRev) { S.mapRev = row.rev; S.grid = Object.assign({}, DEF_GRID, (row.data || {}).grid || {}); S.opt = Object.assign({ hp: false, vis: false, vr: 60 }, (row.data || {}).opt || {}); tokensChanged=wallsChanged=true; if(view){view.paintGrid();view.paintFog?.();} }
      if (t.data) {
        const ids = new Set(t.data.map(r => r.id));
        t.data.forEach(r => { const cur = S.tokens.get(r.id); saved.add(r.id); if (!cur || (cur.rev < r.rev && !cur.dirty)) { tokensChanged=true; S.tokens.set(r.id, { id: r.id, rev: r.rev, d: r.data || {} }); hSnap(r.id); } });
        [...S.tokens.keys()].forEach(id => { const c = S.tokens.get(id); if (!ids.has(id) && saved.has(id) && !(c && c.dirty)) { S.tokens.delete(id); saved.delete(id); tokensChanged=true; } });
      }
      if(view && wallsChanged)view.paintWalls();
      if(view && tokensChanged)view.paintAll();
    } catch (e) { /* ignore */ }
  }
  let saveT = 0;
  /* le builder supabase est paresseux : il faut .then() pour que la requete parte */
  const call = (fn, args, what) => { if (!sb) return Promise.resolve(); return Promise.resolve(sb.rpc(fn, args)).then(r => { if (r && r.error) { toast('Sauvegarde impossible (' + what + ') : ' + (r.error.message || '')); } return r; }, e => { toast('Sauvegarde impossible (' + what + ')'); }); };
  V.call = call;
  const saved = new Set();
  const flushMap = () => { S.pend = 0; S.localT = Date.now(); if (S.id) call('vtt_map_set', { p_id: S.id, p_data: { grid: S.grid, opt: S.opt } }, 'grille'); };
  const saveMap = () => { S.pend=1; S.localT=Date.now(); clearTimeout(saveT); saveT=setTimeout(flushMap,250); };
  /* annuler : journal des etats avant chaque sauvegarde de token (par lot de 350 ms) */
  const shadow = new Map(), hist = []; let histT = 0, undoing = false;
  const hSnap = id => { const t = S.tokens.get(id); if (t) shadow.set(id, JSON.stringify(t.d)); };
  const hPush = e => { const now = Date.now(); if (hist.length && now - histT < 350) hist[hist.length - 1].push(e); else { hist.push([e]); if (hist.length > 80) hist.shift(); } histT = now; hUi(); };
  const hUi = () => { const b = document.querySelector('.vtt-tools [data-t="undo"]'); if (b) b.disabled = !hist.length; };
  V.undo = () => {
    const batch = hist.pop(); if (!batch) { toast('Rien à annuler'); return; }
    undoing = true;
    try {
      batch.slice().reverse().forEach(e => {
        if (e.del) { S.tokens.set(e.id, { id: e.id, rev: 0, d: JSON.parse(e.prev) }); saveTok(e.id); }
        else if (e.prev === null) { delTok(e.id); }
        else { const t = S.tokens.get(e.id); if (t) { t.d = JSON.parse(e.prev); saveTok(e.id); } }
      });
    } finally { undoing = false; }
    if (view) view.paintAll(); hUi();
  };
  const saveTok = id => { const t = S.tokens.get(id); if (!t) return; if (!undoing) { const cur = JSON.stringify(t.d), prev = shadow.has(id) ? shadow.get(id) : null; if (prev !== cur) hPush({ id, prev }); } hSnap(id); t.dirty = (t.dirty || 0) + 1; const n = t.dirty; call('vtt_token_set', { p_id: id, p_map: S.id, p_data: t.d }, 'token').then(r => { if (r && !r.error && t.dirty === n && S.tokens.get(id)===t) { t.dirty = 0; saved.add(id); } }); };
  const saveWall = id => { const w = S.walls.get(id); if (w) call('vtt_wall_set', { p_id: id, p_map: S.wid || S.id, p_data: w.d }, 'mur'); };
  const delWall = id => { S.walls.delete(id); if (view) view.paintWalls(); call('vtt_wall_del', { p_id: id }, 'mur'); };
  const delTok = id => { const t0 = S.tokens.get(id); if (!undoing && t0) hPush({ id, del: 1, prev: shadow.get(id) || JSON.stringify(t0.d) }); shadow.delete(id); S.tokens.delete(id); saved.delete(id); if (view) view.drop(id); call('vtt_token_del', { p_id: id }, 'token'); };

  /* phases d'une meme map (P1, P2...) : tokens, PV, grille et exploration partages sous l'id de la map, murs propres a chaque phase (wid).
     Au premier passage sur une phase sans murs, le MJ copie ceux de la phase quittee ; ensuite plus aucun lien. */
  async function loadWalls(prev) {
    if (!sb || !S.wid) return; const wid = S.wid;
    try {
      const w = await sb.from('vtt_wall').select('id,data,rev').eq('map', wid); if (wid !== S.wid) return;
      const rows = (w && w.data) || [];
      if (!rows.length && prev && prev.size && isGM()) {
        const mk = await sb.from('vtt_map').select('id').eq('id', 'ph:' + wid); if (wid !== S.wid) return;
        if (!(mk && mk.data && mk.data.length)) {
          await call('vtt_map_set', { p_id: 'ph:' + wid, p_data: { phase: 1 } }, 'phase');
          prev.forEach(o => { const id = rid(); S.walls.set(id, { id, rev: 0, d: JSON.parse(JSON.stringify(o.d)) }); saveWall(id); });
          if (view) view.paintWalls(); return;
        }
      }
      rows.forEach(r => { const c = S.walls.get(r.id); if (!c || c.rev < r.rev) S.walls.set(r.id, { id: r.id, rev: r.rev, d: r.data || {} }); });
      if (view) view.paintWalls();
    } catch (e) { /* ignore */ }
  }
  V.setMap = m => {
    if (!m || !m.id) return;
    const wid = m.wid || m.id, swap = m.id === S.id && S.src && m.src !== S.src;
    if (m.id !== S.id) {
      if(S.pend){ clearTimeout(saveT); flushMap(); }
      hist.length=0; histT=0; shadow.clear(); saved.clear(); hUi();
      S.localT=0; S.id = m.id; S.wid = wid; S.tokens = new Map(); S.walls = new Map(); S.grid = Object.assign({}, DEF_GRID); S.mapRev = -1; S.opt = { hp: false, vis: false, vr: 60 }; if (view) view.reset(); load(); }
    else if (wid !== S.wid) { const prev = S.walls; S.wid = wid; S.walls = new Map(); if (view) view.paintWalls(); loadWalls(prev); }
    S.src = m.src; S.title = m.title || ''; if (swap) S.swap = 1; if (view) view.setSrc();
  };
  V.phaseUi = () => {
    if (!view || !view.host) return; const b = view.host.querySelector('.vtt-tools [data-t="ph"]'); if (!b) return;
    const on = !!(V.hooks.phases && V.hooks.phases()); b.hidden = !on; if (!on) { b.classList.remove('on'); const pp = view.host.querySelector('.vtt-pop'); if (pp && pp.querySelector('.phg')) pp.hidden = true; }
  };
  V.mounted = () => !!view;
  V.host = () => view && view.host;
  V.unmount = () => { if (view) { window.__dice && window.__dice.clear(view.fx); view.destroy(); view = null; } };
  V.mount = host => {
    if (view && view.host === host) { view.resize(); return; }
    V.unmount(); view = build(host);
  };
  V.addToken = (d, at) => view && view.add(d, at);
  /* pose tactile : le prochain toucher sur la map depose le token arme (un second toucher sur la meme vignette annule) */
  V.armed = null;
  V.armToken = d => {
    if (V.armed && V.armed.src === d.src && V.armed.n === d.n) { V.armed = null; toast('Pose annulée'); return false; }
    V.armed = d; toast('Touche la map pour poser « ' + (d.n || 'token') + ' »'); return true;
  };
  V.count = () => S.tokens.size;
  V.tokenList = () => [...S.tokens.values()].filter(t => !t.d.fx).map(t => ({ id: t.id, n: t.d.n || '', pj: t.d.pj || '', gm: !!t.d.gm }));
  V.fxList = () => [...S.tokens.values()].filter(t => t.d.fx).map(t => Object.assign({ grid: S.grid }, t.d));

  /* ---------- icones ---------- */
  const I = {
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
    sel: '<svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.6L10.5 19z" fill="currentColor"/></svg>',
    ping: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.7 4.7a10.4 10.4 0 0 0 0 14.6M19.3 4.7a10.4 10.4 0 0 1 0 14.6"/></svg>',
    d20: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9z"/><path d="M12 2.5 7.5 14h9zM3.5 7.5 7.5 14l-4 2.5M20.5 7.5 16.5 14l4 2.5M7.5 14 12 21.5 16.5 14"/></svg>',
    ruler: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 16.5L16.5 3 21 7.5 7.5 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2" stroke-linecap="round"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="1"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/></svg>',
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.2-1 10.6-10.6a2.1 2.1 0 0 0-3-3L5.2 16z"/><path d="M14 7l3 3"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.800-8 11-8 11z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2.5h6"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.3" fill="currentColor"/><circle cx="4.5" cy="12" r="1.3" fill="currentColor"/><circle cx="4.5" cy="18" r="1.3" fill="currentColor"/></svg>',
    fz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9c3-3 5 3 9 0s6 3 9 0M3 15c3-3 5 3 9 0s6 3 9 0"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18a4.5 4.5 0 01-.4-9A6 6 0 0118 10.5 3.8 3.8 0 0117.5 18z"/><path d="M9 21l1-2M13 21l1-2"/></svg>',
    crown: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>',
    fit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>'
  };

  /* ---------- vue ---------- */
  // Overlay transparent. Le portrait, les PV et les interactions restent ceux du VTT.
  function statusAnimator(){
    const tau=Math.PI*2,{sin,cos,PI}=Math,clamp=x=>Math.min(1,Math.max(0,x))
    const lite=matchMedia('(pointer:coarse)').matches, reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
    const keys=['','heart','','poisoned','burning','grappled','restrained','stunned','','','','unsettled','','','','confused','fly']
    const running=new Map(), tracked=new WeakMap()
    const visibility=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries){
        const o=tracked.get(target)
        if(!o || o.el._statusCanvas!==target)continue
        if(isIntersecting)running.set(o.el,o)
        else running.delete(o.el)
      }
      if(running.size&&!frame)frame=requestAnimationFrame(tick)
    },{rootMargin:'96px'})
    let frame=0,last=0
    function circle(c,x,y,r){c.beginPath();c.arc(x,y,r,0,tau)}
    function light(c,x,y,r,col,a){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col+'00');c.save();c.globalAlpha*=a;c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.restore()}
    function path(c,points,color,w){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=w;c.stroke()}
    function chain(c,t,angle,front,locked,age){
     c.save();c.rotate(angle);const reach=clamp(age/.48),turn=lite?0:locked?.12*sin(t*1.6):t*.32
     const points=[]
     for(let i=0;i<32;i++){
     const a=tau*i/32+turn,z=sin(a),x=61*cos(a),y=8*z
     if((z>=0)!==front||x>122*reach-61)continue
     points.push({x,y,z,i,a})}
     for(const {x,y,z,i,a} of points){
     c.save();c.translate(x,y);c.rotate(Math.atan2(8*cos(a),-61*sin(a)));c.scale(.48+.52*Math.abs(z),1)
     const b=i%2?2.1:4.7
     const metal=c.createLinearGradient(0,-b-1,0,b+1)
     ;['#1a2e43','#d4f4ff','#66889e','#263448','#91bed7'].forEach((v,j)=>metal.addColorStop(j/4,v))
     c.beginPath();c.roundRect(-8,-b,16,b*2,b)
     c.strokeStyle='#07111d';c.lineWidth=5;c.stroke()
     c.strokeStyle=metal;c.lineWidth=3.1;c.stroke()
     if(locked||cos(a-t*2)>.72){c.globalAlpha*=.52+.42*sin(t*3+i*.4);c.strokeStyle='#63eaff';c.lineWidth=1;c.stroke()}
     c.restore()}
     if(front)for(const d of [-1,1]){if(d>0&&reach<.96)continue;light(c,d*56,3,18,'#2baaff',.75);light(c,d*56,3,6,'#a5ffff',.95)}
     c.restore()
    }
    function sparkle(c,x,y,s,r){c.save();c.translate(x,y);c.rotate(r);c.beginPath();for(let j=0;j<10;j++){let a=j*PI/5-PI/2,b=j%2?s*.46:s;c.lineTo(cos(a)*b,sin(a)*b)}c.closePath();c.strokeStyle='#8c4c08';c.lineWidth=2;c.stroke();c.fillStyle='#ffdc43';c.fill();path(c,[[-s*.52,-s*.2],[-s*.15,-s*.26],[0,-s*.7]],'#fff9ba',1.4);c.restore()}
    function ring(c,x,y,rx,ry,col,l=1,a=0,b=tau){
     c.beginPath();c.ellipse(x,y,rx,ry,0,a,b);c.strokeStyle=col;c.lineWidth=l;c.stroke()
    }
    function heart(c,x,y,s,a){
     c.save();c.translate(x,y);c.rotate(a);c.scale(s,s)
     light(c,0,0,2,'#ff2788',.8)
     c.beginPath();c.moveTo(0,.92);c.bezierCurveTo(-2,-.37,-.64,-1.45,0,-.52);c.bezierCurveTo(.64,-1.45,2,-.37,0,.92)
     const g=c.createLinearGradient(0,-1,0,1);g.addColorStop(0,'#ffd7fa');g.addColorStop(.33,'#ff71b8');g.addColorStop(1,'#e50056');c.fillStyle=g;c.fill();c.strokeStyle='#ffbfdf';c.lineWidth=.075;c.stroke();ring(c,-.52,-.37,.19,.16,'white',.11,PI,PI*1.6);c.restore()
    }
    function details(c,t,fx){
     c.save();c.lineJoin='round';c.lineCap='round'
     if(fx===1){
     for(const [x,y,size,tilt,delay] of [[45,-34,6.6,-.19,0],[56,-43,4.2,.23,1.3],[59,-29,3.9,.35,2.4]]){
     const pulse=sin(3*t-delay);heart(c,x,y-1.6*pulse,size*(1+.085*pulse),tilt+.07*pulse)}
     }
     if(fx===11){

     path(c,[[-25,50],[-9,50],[-5,42],[1,62],[6,37],[10,50],[25,50]],'#4b160b',5)
     path(c,[[-25,50],[-9,50],[-5,42],[1,62],[6,37],[10,50],[25,50]],'#ffac71',2)
     }
     if(fx===15){

     for(let i=0;i<3;i++){let a=t*1.8+i*tau/3;c.save();c.translate(52*cos(a),-54+14*sin(a));c.rotate(.3*sin(a*3));c.font='bold 27px Georgia';c.textAlign='center';c.strokeStyle='#33134f';c.lineWidth=4;c.strokeText('?',0,6);c.fillStyle='#f3cbff';c.fillText('?',0,6);c.restore()}
     }
     c.restore()
    }
    function wings(c,t){
     const p=3.1*t,beat=sin(p),lag=sin(p-.55)
     for(const side of [-1,1]){
     c.save();c.scale(side,1);c.translate(36,-3);c.rotate(-.30*beat)
     function feather(x,y,X,Y,w,k,layer){
     const L=Math.hypot(X-x,Y-y)
     c.save();c.translate(x,y);c.rotate(Math.atan2(Y-y,X-x))
     c.beginPath();c.moveTo(0,-w*.45)
     c.bezierCurveTo(L*.4,-w,L-w*.75,-w*1.04,L,-w*.24)
     c.bezierCurveTo(L+w*.18,w*.66,L*.64,w*1.16,0,w*.58);c.closePath()
     const g=c.createLinearGradient(0,0,L,0)
     g.addColorStop(0,'#1c344b');g.addColorStop(.57,layer?'#58859e':'#8cb0ca');g.addColorStop(.91,layer?'#aacadd':'#e5f4fb');g.addColorStop(1,'#ffefd0')
     c.fillStyle=g;c.fill();c.strokeStyle='#152a40';c.lineWidth=.85;c.stroke();c.clip()
     if(!layer){
     for(let d=5;d<L*.72;d+=8.7){
     const a=L-d+.7*sin(k*2+d)
     c.beginPath();c.moveTo(a-3,-w);c.quadraticCurveTo(a+1,0,a-3,w);c.lineTo(a+.7,w);c.quadraticCurveTo(a+4,0,a+.7,-w);c.fillStyle='#213951bc';c.fill()
     }
     }else{
     c.fillStyle='#21334aae';c.beginPath();c.ellipse(L*.72,0,L*.13,w*.3,0,0,tau);c.fill()
     }
     path(c,[[0,0],[L*.55,0],[L*.97,-w*.16]],'#fff6de80',.55)
     c.restore()
     }
     const fan=[[74,-36],[79,-29],[78,-21],[74,-13],[69,-5],[63,2],[58,9],[51,15],[43,20],[35,24],[27,27],[19,29],[11,30],[3,30]]
     for(let i=fan.length-1;i>=0;i--){
     const [x,y]=fan[i],f=Math.min(1,x/55)
     feather(Math.min(37,x*.72)-6,-8-9*f,x,y-9*f*sin(p-.58-.038*i),i<3?5.4:6.4,i,0)
     }
     for(let j=0;j<2;j++)for(let i=8;i>=0;i--){
     const f=i/8,x=5+f*(55-j*7),y=14-10*j-29*f*f-7*f*lag
     feather(x*.59-6,-11-13*f,x,y,6.6-j*.9,i,1)
     }
     c.beginPath();c.moveTo(-2,-8);c.quadraticCurveTo(22,-30,42,-30-6*lag);c.lineTo(72,-35-9*lag);c.quadraticCurveTo(48,-22-7*lag,36,-19-6*lag);c.lineTo(0,-2);c.closePath()
     const g=c.createLinearGradient(0,0,55,-25);g.addColorStop(0,'#365775');g.addColorStop(.55,'#789eb4');g.addColorStop(1,'#c7e4f3');c.fillStyle=g;c.fill()
     for(let n=0;n<16;n++){const x=17+n*2.35,y=-12-16*(1-((x-52)/39)**2)-lag*x*.13+2*sin(4*n)
     c.beginPath();c.ellipse(x,y+3,1.8,.85,-.35,0,tau);c.fillStyle='#21395192';c.fill()}
     c.beginPath();c.moveTo(0,-9);c.quadraticCurveTo(22,-30,42,-30-6*lag);c.lineTo(72,-35-9*lag);c.strokeStyle='#ffdf9a';c.lineWidth=1.5;c.stroke()
     c.restore()
     }
    }

    function draw(obj,t,age){
     const {c,has}=obj,alpha=1
     c.setTransform(2,0,0,2,240,200);c.clearRect(-120,-100,240,200);c.save();c.translate(0,5)
     c.globalAlpha=alpha
     const chained=has(5)||has(6),burn=has(4),poison=has(3)
     if(chained)for(const a of [PI/4,-PI/4])chain(c,t,a,false,has(6),age)
     if(has(16))wings(c,t)
     c.save();c.globalCompositeOperation='destination-out';circle(c,0,0,53);c.fill();c.restore()
     const color=poison?'#8aef3b':'#ff741c'
     c.save();circle(c,0,0,53);c.clip()
     if(poison||burn){const g=c.createRadialGradient(0,0,4,0,0,54);g.addColorStop(0,color+'1c');g.addColorStop(.72,color+'49');g.addColorStop(1,color+'de');c.fillStyle=g;c.fillRect(-56,-56,112,112)}
     c.restore()
     for(const id of [1,11,15])if(has(id))details(c,t,id)
     if(poison)for(let i=0;i<(lite?9:20);i++){const u=(t*(.33+i%5*.04)+i*.618)%1,x=sin(i*7.9)*52+sin(t*3+i)*3,y=53-119*u,r=(2+i%4)*(.55+u)
     if(Math.abs(x)<32&&Math.abs(y)<35)continue
     c.save();c.globalAlpha*=sin(PI*u);light(c,x,y,r*2.7,'#86ff18',.5);circle(c,x,y,r);c.strokeStyle='#bcff53';c.lineWidth=1;c.stroke();circle(c,x-r*.28,y-r*.4,r*.24);c.fillStyle='#eeff9b';c.fill();c.restore()}
     if(burn){c.save();c.globalCompositeOperation='lighter'
     for(let i=0;i<(lite?21:45);i++){let a=i*2.4,x=(poison?60:52)*cos(a),y=(poison?60:52)*sin(a),u=(i*.618+t*(.8+i%4*.11))%1,h=9+u*23,w=4+3*sin(i+t*5),drift=sin(i+t*6)*7
     if(y>0&&Math.abs(x)<35)h*=.36
     c.globalAlpha=alpha*(1-u)*(poison?.58:.86);light(c,x,y,15,'#f43906',.69)
     c.beginPath();c.moveTo(x-w,y);c.bezierCurveTo(x-w*2,y-h*.4,x+drift+3,y-h*.6,x+drift,y-h);c.quadraticCurveTo(x+2*w,y-h*.25,x+w,y);c.fillStyle=i%3?'#d63005':'#fe880d';c.fill()
     if(i%2===0)light(c,x+drift,y-h*1.4,2.4,'#ffb330',1)}
     c.restore()}
     if(chained)for(const a of [PI/4,-PI/4])chain(c,t,a,true,has(6),age)
     if(has(7)){c.save();c.rotate(-.11);c.beginPath();c.ellipse(0,-59,52,13,0,0,tau);c.lineWidth=1.4;c.strokeStyle='#ffda65a8';c.stroke()
     for(let i=0;i<3;i++){let a=t*(lite?1.5:3.1)+i*tau/3,x=52*cos(a),y=-59+13*sin(a);light(c,x,y,22,'#ffb224',.6);sparkle(c,x,y,10+3*sin(a),t*1.8+i)}
     c.restore()}
     c.restore()
    }

    function tick(now){
      frame=0
      if(now-last>=(lite?63:32)){
        last=now
        const shared=new Map()
        for(const [el,o] of running){
          if(!el.isConnected){running.delete(el);continue}
          if(!el.classList.contains('fogged')&&!el.classList.contains('st-far')){
            const key=o.c.canvas.dataset.key, reusable=key==='3'||key==='4'||key==='3,4', src=reusable&&shared.get(key)
            if(src){
              o.c.resetTransform();o.c.clearRect(0,0,480,400);o.c.drawImage(src,0,0)
            }else{
              draw(o,now/1000,(now-o.start)/1000)
              if(reusable)shared.set(key,o.c.canvas)
            }
          }
        }
      }
      if(running.size)frame=requestAnimationFrame(tick)
    }
    function clear(el){running.delete(el);if(el._statusCanvas){visibility?.unobserve(el._statusCanvas);tracked.delete(el._statusCanvas);el._statusCanvas.remove();el._statusCanvas=null}}
    return {clear,stop(){visibility?.disconnect();cancelAnimationFrame(frame);running.clear()},update(el,sts,heart){
      const ids=keys.map((k,i)=>k&&sts.includes(k)?i:0).filter(Boolean)
      if(heart)ids.push(1)
      if(!ids.length)return clear(el)
      const key=ids.join()
      if(el._statusCanvas?.dataset.key===key)return
      clear(el)
      const canvas=document.createElement('canvas')
      el._statusCanvas=canvas;canvas.dataset.key=key;canvas.className='vtt-status-art'
      canvas.width=480;canvas.height=400;canvas.setAttribute('aria-hidden','true')
      el.insertBefore(canvas,el.querySelector('.vtt-nm'))
      const o={c:canvas.getContext('2d'),has:id=>ids.includes(id),start:performance.now()}
      draw(o,0,reduce?2:0)
      if(!reduce){o.el=el;tracked.set(canvas,o);visibility?.observe(canvas);running.set(el,o);if(!frame)frame=requestAnimationFrame(tick)}
    }}
  }
  function build(host) {
    const gm = isGM();
    host.classList.add('vtt-host'); host.classList.toggle('vtt-gm', gm);
    host.innerHTML = `<div class="vtt"><div class="vtt-world"><img class="vtt-img" alt="" draggable="false"><div class="vtt-fz"></div><svg class="vtt-grid" xmlns="http://www.w3.org/2000/svg"></svg><svg class="vtt-walls" xmlns="http://www.w3.org/2000/svg"></svg><canvas class="vtt-fog"></canvas><div class="vtt-fx"></div></div><div class="vtt-tks"></div><div class="vtt-wx"></div>
      <div class="vtt-tools" role="toolbar" aria-label="Outils de la map">
        <button type="button" class="on" data-t="sel" title="Déplacer (tokens et vue)">${I.sel}</button>
        <button type="button" data-t="ping" title="Ping : cliquer pour signaler un point">${I.ping}</button>
        <button type="button" data-t="ruler" title="Mesure : règle, cercle, cône, cube, rayon">${I.ruler}</button><button type="button" data-t="d20" title="Dés et pile ou face (visibles par tous)">${I.d20}</button>
        ${gm ? `<hr><button type="button" data-t="undo" title="Annuler (Ctrl+Z)" disabled>${I.undo}</button><button type="button" data-t="grid" title="Grille et calibrage">${I.grid}</button><button type="button" data-t="timer" title="Timer rouge pour les joueurs">${I.clock}</button><button type="button" data-t="pen" title="Vision : murs, portes, fenêtres, lumières">${I.eye}</button><button type="button" data-t="layer" class="on" title="Afficher la couche MJ">${I.crown}</button><button type="button" data-t="init" class="${V.initOn ? 'on' : ''}" title="Initiative : ouvrir ou clore le combat">${I.list}</button><button type="button" data-t="wx" title="Météo : pluie, orage, brume sur toute la map">${I.cloud}</button><button type="button" data-t="fz" title="Animations : eau, rivière, toile, acide, feu, lampe">${I.fz}</button><button type="button" data-t="ph" hidden title="Phases de la map : changer l'image sans toucher aux tokens">${I.layers}</button>` : ''}
        <hr><button type="button" data-t="zin" title="Zoom avant">${I.plus}</button><button type="button" data-t="zout" title="Zoom arrière">${I.minus}</button><button type="button" data-t="fit" title="Ajuster à l'écran">${I.fit}</button>
      </div>
      <div class="vtt-drawer" hidden></div><div class="vtt-pop" hidden></div><div class="vtt-menu" hidden></div><div class="vtt-rl" hidden></div><div class="vtt-dl" hidden></div><div class="vtt-msg"></div></div>`;
    const dl = $('.vtt-dl', host), root = $('.vtt', host), world = $('.vtt-world', host), img = $('.vtt-img', host), gridEl = $('.vtt-grid', host), tks = $('.vtt-tks', host), wallsEl = $('.vtt-walls', host), fogC = $('.vtt-fog', host), maskC = document.createElement('canvas'), fx = $('.vtt-fx', host), wxEl = $('.vtt-wx', host), pop = $('.vtt-pop', host), drawer = $('.vtt-drawer', host), menu = $('.vtt-menu', host), rl = $('.vtt-rl', host), msg = $('.vtt-msg', host);
    pxAttach(pop, () => setTool('sel'));
    function $(s, r) { return (r || document).querySelector(s); }
    let cam = { x: 0, y: 0, k: 1 }, tool = 'sel', sel = new Set(), els = new Map(), W = 0, H = 0, fitted = false, ptrs = new Map();

    // Tokens remain in map coordinates in S; only the DOM is projected to screen space.
    // Avoid rasterizing their portraits and text into the zoomed map layer.
    const tokenBoxes = new WeakMap();
    const animator=statusAnimator()
    const veil=document.createElement('div')
    veil.className='vtt-blind-veil'
    root.insertBefore(veil,tks)
    const haze=document.createElement('canvas')
    haze.className='vtt-status-haze'
    img.after(haze)
    function blurMap(pos){
      if(!pos||vid||!img.naturalWidth){haze.hidden=true;return}
      if(haze.dataset.map!==img.src){
        const scale=Math.min(1,768/Math.max(img.naturalWidth,img.naturalHeight))
        haze.width=Math.max(1,Math.round(img.naturalWidth*scale))
        haze.height=Math.max(1,Math.round(img.naturalHeight*scale))
        haze.getContext('2d').drawImage(img,0,0,haze.width,haze.height)
        haze.dataset.map=img.src
      }
      haze.hidden=false
      haze.style.setProperty('--cx',pos.x+'px')
      haze.style.setProperty('--cy',pos.y+'px')
      haze.style.setProperty('--range',cell()+'px')
      haze.style.filter='blur('+Math.min(32,9/cam.k)+'px)'
    }
    let eye=null,disposed=false,queued=false,chooser=null,initKey=''
    const changedPlayer=e=>{if(e.type!=='storage'||e.key==='lp-me')syncSight()}
    window.addEventListener('codex:who',changedPlayer)
    window.addEventListener('storage',changedPlayer)
    function labels(el,size){
      const list=el.querySelector('.vtt-st')
      if(!list||!list.childElementCount)return
      /* pastilles a texte sur le flanc droit, la premiere en haut du token, les suivantes descendent */
      const r=size/2+7,n=list.childElementCount,gap=Math.max(20,Math.min(.61*r,1.52*r/Math.max(1,n-1)))
      Array.from(list.children).forEach((tag,i)=>{
        const dy=-r*.95+i*gap,dx=Math.sqrt(Math.max(0,r*r-Math.min(Math.abs(dy),r*.95)**2))
        tag.style.left='calc(50% + '+dx+'px)';tag.style.top='calc(50% + '+dy+'px)'
      })
    }
    function distanceMask(el,box,origin){
      const near=origin&&Math.hypot(box.x-origin.x,box.y-origin.y)<=cell()*1.01
      el.classList.toggle('st-far',!!eye&&el!==eye&&(!near||el.classList.contains('fx')))
      el.classList.toggle('st-near',!!eye&&el!==eye&&!!near)
    }
    function placeEye(){
      const pos=eye&&tokenBoxes.get(eye)
      blurMap(pos)
      if(pos){
        veil.style.setProperty('--sx',cam.x+pos.x*cam.k+'px')
        veil.style.setProperty('--sy',cam.y+pos.y*cam.k+'px')
        veil.style.setProperty('--step',cell()*cam.k+'px')
      }
      els.forEach(el=>{const box=tokenBoxes.get(el);if(box)distanceMask(el,box,pos)})
    }
    function syncSight(){
      if(gm||queued)return
      queued=true
      queueMicrotask(()=>{
        queued=false;if(disposed)return
        const mine=me(),token=mine&&onMap(mine),d=token?.d
        const blind=hasStatus(d,'blinded'),charmer=hasStatus(d,'charmed')&&actorState(d).charmSource
        eye=blind?els.get(token.id):null
        root.classList.toggle('st-blind',!!eye)
        for(const [id,el] of els){
          const data=S.tokens.get(id)?.d
          if(!data)continue
          const color=charmer===id?(playerSide(data)?'hostile':alOf(data)==='e'?'friendly':''):''
          el.classList.toggle('st-self',el===eye)
          if(el.dataset.charm!==color){
            el.dataset.charm=color
            if(!data.fx)animator.update(el,visualStatuses(data),!!color)
          }
        }
        const nextKey=[...S.tokens.keys()].filter(V.statusHidden).join('|')
        if(nextKey!==initKey){initKey=nextKey;V.hooks.statusInit?.()}
        placeEye()
      })
    }
    function visualStatuses(d){
      const sts=statusOf(d)
      if(!sts.includes('fly')&&isFly(d))sts.push('fly')
      return sts
    }
    function chooseCharm(ids){
      if(!gm)return
      const choices=[...S.tokens.values()].filter(t=>!t.d.fx&&!ids.includes(t.id))
      if(!choices.length){toast('Aucun autre token sur la carte');return}
      closeMenu()
      if(chooser)chooser.remove()
      const box=chooser=document.createElement('dialog')
      box.className='vtt-source-choice'
      const form=document.createElement('form');form.method='dialog'
      form.innerHTML='<label>Choisir le charmeur<select required></select></label><div><button value="cancel" type="button">Annuler</button><button value="ok">Charmer</button></div>'
      const select=form.querySelector('select')
      choices.forEach((t,i)=>select.add(new Option(t.d.n||t.d.pj||'Token '+(i+1),t.id)))
      form.querySelector('button').onclick=()=>box.close('cancel')
      form.onsubmit=e=>{e.preventDefault();box.close('ok')}
      box.onclose=()=>{
        box.remove();chooser=null
        if(!disposed&&box.returnValue==='ok'&&S.tokens.has(select.value)){
          ids.forEach(id=>setStatus(id,'charmed',true,select.value))
          if(!drawer.hidden)paintDrawer()
        }
      }
      box.append(form);document.body.append(box);box.showModal()
    }

    /* Shadow-Cat Armor : le double d'ombre est une copie du token a 40 %, posee sur la case libre la plus proche */
    function onMap(pj) { return [...S.tokens.values()].find(t => t.d.pj === pj && !t.d.fx); }
    function freeSpot(src, w) {
      const c = cell(), cand = [], R = Math.max(4, Math.ceil(w / c) + 3);
      for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) if (dx || dy) cand.push([dx, dy]);
      cand.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) || Math.abs(b[0]) - Math.abs(a[0]));
      const others = [...S.tokens.values()].filter(t => !t.d.fx && t.id !== src.id), gap = Math.max(c * .8, (w + (+src.d.w || c)) / 2 * .9);
      for (const [dx, dy] of cand) {
        const q = snap(src.d.x + dx * c, src.d.y + dy * c, w);
        if (W && (q.x < 0 || q.y < 0 || q.x > W || q.y > H)) continue;
        if (others.some(t => Math.hypot(t.d.x - q.x, t.d.y - q.y) < Math.max(c * .8, ((+t.d.w || c) + w) / 2 * .9))) continue;
        if (Math.hypot(src.d.x - q.x, src.d.y - q.y) < gap) continue;
        try { if (blockedMove(src.d.x, src.d.y, q.x, q.y)) continue; } catch (e) { /* ignore */ }
        return q;
      }
      return snap(src.d.x + c, src.d.y, w);
    }
    function cloneOf(pj) {
      const src = onMap(pj); if (!src) { toast('Le token n\'est pas sur la map'); return false; }
      [...S.tokens.values()].filter(t => t.d.cl === pj && !t.d.sm).forEach(t => delTok(t.id));
      const c = cell(), w = +src.d.w || c, pos = freeSpot(src, w), id = rid();
      S.tokens.set(id, { id, rev: 0, d: { src: src.d.src, n: '', x: pos.x, y: pos.y, w, pj: '', cl: pj, gm: false, z: Date.now() % 100000000 } });
      paint(id); saveTok(id); toast('Double d\'ombre invoqué');
      return true;
    }
    /* invocations : jeton pose a cote du lanceur, deplacable par son joueur (d.cl = proprietaire, d.sm = nature) */
    function summon(pj, o) {
      const src = onMap(pj); if (!src) return false;
      [...S.tokens.values()].filter(t => t.d.cl === pj && t.d.sm === o.kind).forEach(t => delTok(t.id));
      const c = cell(), w = Math.round(c * (o.w || 1)), pos = freeSpot(src, w), id = rid();
      const d = { src: o.src, n: o.n || '', x: pos.x, y: pos.y, w, pj: '', cl: pj, sm: o.kind, gm: false, z: Date.now() % 100000000 };
      if (o.ff) d.ff = 1; if (o.nh) d.nh = 1; if (o.hp) { d.hc = o.hp; d.hm = o.hp; }
      S.tokens.set(id, { id, rev: 0, d }); paint(id); saveTok(id); toast((o.n || 'Invocation') + ' apparaît');
      return true;
    }
    /* bulles automatiques (d.bub) et bouclier (d.ov) poses par les sorts */
    function fxPut(pj, bag, key, val) {
      const t = onMap(pj); if (!t) return false;
      const b = Object.assign({}, t.d[bag] || {});
      if (val) b[key] = val; else if (key in b) delete b[key]; else return false;
      if (Object.keys(b).length) t.d[bag] = b; else delete t.d[bag];
      paint(t.id); saveTok(t.id); return true;
    }
    function fxPrune(pred) {
      S.tokens.forEach(t => { let ch = false; ['bub', 'ov'].forEach(bag => { if (!t.d[bag]) return; const b = Object.assign({}, t.d[bag]); Object.keys(b).forEach(k => { if (pred(b[k], k, t)) { delete b[k]; ch = true; } }); if (ch) { if (Object.keys(b).length) t.d[bag] = b; else delete t.d[bag]; } }); if (ch) { paint(t.id); saveTok(t.id); } });
    }
    const SHIELD_E = { philippa: 'Necro', harfang: 'Rose', jane: 'Tenebres' };
    const AURAS = { 'Pass without Trace': ['Tenebres', 30], 'Aura of Vitality': ['Radiant', 30], 'Conjure Minor Elementals': ['Feu', 15], 'Conjure Woodland Beings': ['Rose', 10], 'Antilife Shell': ['Magie', 10], 'Warding Wind': ['Vent', 10] };
    /* animation de lancement par-dessus le token du lanceur (vue du dessus), vue par toute la table */
    const TEXEL = new Set(['Feu', 'Foudre', 'Glace', 'Magie', 'Necro', 'Poison', 'Radiant', 'Rose', 'Tenebres', 'Terre', 'Eau', 'Vent', 'Acide']);
    function sfxPos(el, box) {
      if (!el._sfx || !box) return;
      const sz = (+box.w || cell()) * cam.k;
      el._sfx.forEach(b => {
        const D = (b._cast ? sz + 2 * SpellFX.CAST_SPAN * 14 : sz * 2.8) * (b._bal ? .75 : 1);
        b.style.left = (cam.x + box.x * cam.k - D / 2) + 'px'; b.style.top = (cam.y + box.y * cam.k - D / 2 - (b._bal ? D * .25 : 0)) + 'px'; b.style.width = b.style.height = D + 'px';
      });
    }
    /* o = { tk | pj, k: 'heal' | 'cast', e: element } : joue l'animation sur le token (par-dessus tout) */
    function sfx(o) {
      const t = o && (o.tk ? S.tokens.get(o.tk) : o.pj && onMap(o.pj)), el = t && els.get(t.id); if (!el || (!gm && (invisible(t.d)||eye)) || !window.SpellFX) return false;
      if (o.k === 'cast' && o.e === 'Necro' && (o.pj || t.d.pj) === 'philippa') {
        /* balance de Philippa derriere l'anneau : plateaux desequilibres qui se remettent d'aplomb au claquage */
        const b2 = document.createElement('div'); b2.className = 'vtt-spfx'; b2.innerHTML = '<canvas></canvas>'; b2._cast = true; b2._bal = true; b2.style.zIndex = 900; tks.appendChild(b2);
        (el._sfx = el._sfx || []).push(b2); sfxPos(el, tokenBoxes.get(el));
        const D2 = ((+(tokenBoxes.get(el) || {}).w || cell()) * cam.k + 2 * SpellFX.CAST_SPAN * 14) * .75;
        SpellFX.play(b2.firstChild, { k: 'bal', N: Math.max(256, Math.min(640, Math.round(D2 * Math.min(2, window.devicePixelRatio || 1) * 0.6))) }, () => { b2.remove(); el._sfx = (el._sfx || []).filter(x => x !== b2); if (!el._sfx.length) el._sfx = null; });
      }
      const b = document.createElement('div'); b.className = 'vtt-spfx'; b.innerHTML = '<canvas></canvas>'; b._cast = o.k === 'cast'; b.dataset.element = o.e || ''; b.classList.toggle('cast', b._cast); tks.appendChild(b);
      (el._sfx = el._sfx || []).push(b); const bx = tokenBoxes.get(el); sfxPos(el, bx);
      const po = { k: o.k, e: o.e };
      if (b._cast) { const sz = (+(bx || {}).w || cell()) * cam.k, half = sz / 2 + SpellFX.CAST_SPAN * 14; po.N = Math.max(256, Math.min(640, Math.round(2 * half * Math.min(2, window.devicePixelRatio || 1) / 2))); po.rtf = (sz / 2) / half; po.gf = 14 / half; }
      if (b._cast && TEXEL.has(o.e)) {
        const sz = (+(bx || {}).w || cell()) * cam.k, ext = Math.min(42, Math.max(22.4, .6 * sz / 2)), img = new Image(), half = sz / 2 + SpellFX.CAST_SPAN * 14;
        img.className = 'vtt-spfx-tex'; img.alt = ''; img.src = new URL('img/fx/' + encodeURIComponent(o.e + ' - Cercle.webp'), location.href).href + '?v=' + ASV;
        img.style.width = img.style.height = (100 * 2 * (sz / 2 + ext) / .76 / (2 * half)) + '%'; b.insertBefore(img, b.firstChild);
      }
      SpellFX.play(b.lastChild, po, () => { b.remove(); el._sfx = (el._sfx || []).filter(x => x !== b); if (!el._sfx.length) el._sfx = null; });
      return true;
    }
    /* zone d'un sort : posee au centre de la map (ou sur le lanceur), deplacable par son proprietaire */
    function zonePut(pj, en, z) {
      const src = onMap(pj); if (z.self && !src) return false;
      const c = cell(), fr = z.s === 'm' ? .92 : .76, nm = z.s === 'c' ? 'Cercle' : z.s === 'q' ? 'Carre' : 'Mur';
      [...S.tokens.values()].filter(t => t.d.fx && t.d.ow === pj && t.d.sp === en).forEach(t => delTok(t.id));
      const r = rect(), ctr = z.self ? { x: src.d.x, y: src.d.y } : (W && H ? { x: W / 2, y: H / 2 } : toWorld(r.left + r.width / 2, r.top + r.height / 2));
      const w = c * (z.s === 'm' ? z.l : z.d) / 5 / fr, id = rid();
      const d = { fx: 1, src: new URL('img/fx/' + encodeURIComponent(z.el + ' - ' + nm + '.webp'), location.href).href + '?v=' + ASV, n: '', x: 0, y: 0, w, pj: '', ow: pj, sp: en, gm: false, rot: 0, fr, shp: z.s === 'c' ? 'c' : z.s === 'm' ? 'm' : 's', z: Date.now() % 100000000 };
      if (z.s === 'm') { d.mur = 1; d.h = c * (z.t || 5) / 5 / .76; }
      if (z.cc) d.cc = en; else if (z.r && V.initOn) d.rd = V.round + z.r - 1; else d.exp = Date.now() + (z.m || 5) * 60000;
      const q = snapD(d, ctr.x, ctr.y); d.x = q.x; d.y = q.y;
      S.tokens.set(id, { id, rev: 0, d }); paint(id); saveTok(id);
      const sx = cam.x + d.x * cam.k, sy = cam.y + d.y * cam.k; if (sx < 0 || sy < 0 || sx > r.width || sy > r.height) centerOn(d.x, d.y);
      toast('Zone posée : déplace-la où tu veux');
      return true;
    }
    /* AOE instantanee : forme posee sur le lanceur, a deplacer et orienter, retiree a la fin du tour pendant lequel elle a ete lancee */
    const turnKey = () => S.turn ? (S.turn.tk || S.turn.pj || '') : '';
    function instPut(pj, en, z) {
      const src = onMap(pj); if (!src) return false;
      const c = cell(), k = z.s, fr = .92, sh = k === 'c' ? .76 : k === 'q' ? .76 : fr, nm = k === 'c' ? 'Cercle' : k === 'q' ? 'Carre' : k === 'k' ? 'Cone' : 'Mur';
      [...S.tokens.values()].filter(t => t.d.fx && t.d.ins && t.d.ow === pj && t.d.sp === en).forEach(t => delTok(t.id));
      const len = c * (k === 'm' ? z.l : z.d) / 5, id = rid(), w = k === 'k' ? 2 * len / fr : len / (k === 'm' ? fr : sh);
      const d = { fx: 1, ins: 1, ti: turnKey(), src: new URL('img/fx/' + encodeURIComponent(z.el + ' - ' + nm + '.webp'), location.href).href + '?v=' + ASV, n: '', x: 0, y: 0, w, pj: '', ow: pj, sp: en, gm: false, rot: 0, fr: k === 'c' || k === 'q' ? sh : fr, shp: k === 'c' ? 'c' : k === 'm' ? 'm' : k === 'k' ? 'k' : 's', z: Date.now() % 100000000 };
      if (k === 'm') { d.mur = 1; d.h = c * (z.t || 5) / 5 / .76; }
      if (!(V.initOn && S.turn)) d.exp = Date.now() + 90000;
      const edge = (+src.d.w || c) / 2, q = snapD(d, src.d.x + (k === 'm' ? len / 2 : k === 'q' ? len / 2 : k === 'k' ? edge : 0), src.d.y); d.x = q.x; d.y = q.y;
      S.tokens.set(id, { id, rev: 0, d }); paint(id); saveTok(id);
      toast('Zone posée sur le lanceur : déplace-la et oriente-la, elle disparaît à la fin du tour');
      return true;
    }
    function endTurnFx(prev) { if (gm && prev) [...S.tokens.values()].filter(t => t.d.fx && t.d.ins && t.d.ti === prev).forEach(t => delTok(t.id)); }
    function castFx(o) {
      if (!o || !o.pj || !onMap(o.pj)) return false;
      const pj = o.pj, en = o.en, until = V.initOn ? { rd: V.round } : { rd: -1, exp: Date.now() + 30000 };
      if (window.SpellFX) {
        const fk = SpellFX.kindOf(o); if (fk) { sfx({ pj, k: fk.k, e: fk.e }); send('sfx', { pj, k: fk.k, e: fk.e }); }
        const zn = SpellFX.zoneOf(en); if (zn && zonePut(pj, en, zn)) return true;
        const ins = SpellFX.instantOf && SpellFX.instantOf(en); if (ins && instPut(pj, en, ins)) return true;
      }
      if (en === 'Shield') { return fxPut(pj, 'bub', 'shield', Object.assign({ e: SHIELD_E[pj] || 'Magie', r: 1, ax: 'Bouclier' }, until)); }
      if (en === 'Armor of Agathys') return fxPut(pj, 'bub', 'agathys', { e: 'Glace', r: 1, tp: 1 });
      if (en === 'Shadow of Moil') return fxPut(pj, 'bub', 'moil', { e: 'Tenebres', r: 10, abs: 1, cc: en });
      if (AURAS[en]) return fxPut(pj, 'bub', 'sp', Object.assign({ e: AURAS[en][0], r: AURAS[en][1], abs: 1, cc: en }, AURAS[en][1] >= 30 ? { op: .5 } : {}));
      if (en === 'Mage Hand') return summon(pj, { kind: 'mh', src: 'img/tokens/main-du-mage-r.webp', n: 'Main du mage', w: .7, nh: 1 });
      if (en === 'Find Familiar' || en === 'Summon Fey') return summon(pj, { kind: 'fam', src: 'img/tokens/chouette-r.webp', n: 'Chouette', w: .7, nh: 1 });
      if (en === 'Conjure Fey') return summon(pj, { kind: 'gow', src: 'img/tokens/chouette-geante-r.webp', n: 'Miren', w: 2, nh: 1 });
      if (en === 'Summon Shadowspawn') return summon(pj, { kind: 'rej', src: 'img/tokens/rejeton-r.webp', n: 'Rejeton de l\'ombre', w: 1, hp: 35 + 15 * Math.max(0, (+o.lv || 3) - 3) });
      return false;
    }
    /* etat de la fiche -> bulles qui dependent des PV temporaires ou de la concentration */
    function syncFx(o) {
      if (o && o.pj) [...S.tokens.values()].filter(z => z.d.fx && z.d.ow === o.pj && z.d.cc && o.concEn !== z.d.cc).forEach(z => delTok(z.id));
      const t = o && onMap(o.pj); if (!t || !t.d.bub) return false;
      const b = t.d.bub; let drop = Object.keys(b).filter(k => (b[k].tp && !(o.tmp > 0)) || (b[k].cc && o.concEn !== b[k].cc) || (b[k].ax && !(o.acx || []).includes(b[k].ax)));
      if (!drop.length) return false;
      const n = Object.assign({}, b); drop.forEach(k => delete n[k]); if (Object.keys(n).length) t.d.bub = n; else delete t.d.bub;
      paint(t.id); saveTok(t.id); return true;
    }
    function roundEnd(r) { if (gm) { fxPrune(e => e && e.rd >= 0 && r > e.rd); S.tokens.forEach(t => { if (t.d.fx && t.d.ow && t.d.rd != null && r > t.d.rd) delTok(t.id); }); } }
    const fxTm = setInterval(() => { fxPrune(e => e && e.exp && e.exp < Date.now()); if (gm) S.tokens.forEach(t => { if (t.d.fx && t.d.ow && t.d.exp && t.d.exp < Date.now()) delTok(t.id); }); }, 2000);
    /* aura : cercle anime attache a un token (d.aura = {on, e, r}), sous les tokens, suit le deplacement */
    const AUE = ['Feu', 'Foudre', 'Glace', 'Magie', 'Poison', 'Rose', 'Terre', 'Tenebres', 'Eau', 'Necro', 'Radiant', 'Vent'];
    const AUO = ['Rose', 'Glace', 'Tenebres', 'Eau', 'Necro', 'Radiant', 'Magie', 'Foudre', 'Terre', 'Poison'];
    function auraRm(el) { if (el && el._aus) { Object.keys(el._aus).forEach(k => el._aus[k].remove()); el._aus = null; } }
    function auraPos(el, box) {
      if (!el._aus || !box) return;
      Object.keys(el._aus).forEach(k => {
        const au = el._aus[k], shield = k === 'bshield' || k === 'bagathys'; const D = shield ? (box.w * cam.k + 16) / .76 : (2 * (au._r || 20) / 5 * cell() / .76) * cam.k;
        au.style.left = (cam.x + box.x * cam.k - D / 2) + 'px'; au.style.top = (cam.y + box.y * cam.k - D / 2) + 'px'; au.style.width = au.style.height = D + 'px';
      });
    }
    /* liste des auras d'un token : l'aura manuelle (d.aura) + les bulles automatiques des sorts (d.bub) */
    function auraList(d) {
      const l = [], a = d.aura, half = (+d.w || cell()) / cell() * 2.5; /* distance mesuree depuis le bord du token (emanation) */
      if (!d.fx && a && a.on && AUE.includes(a.e)) l.push({ k: 'm', e: a.e, r: Math.max(5, Math.min(120, +a.r || 20)) + half });
      if (!d.fx && d.bub) Object.keys(d.bub).forEach(k => {
        const b = d.bub[k]; if (!b || !AUE.includes(b.e)) return;
        l.push({ k: 'b' + k, e: b.e, bub: 1, op: +b.op || 0, r: half + (b.abs ? Math.max(5, +b.r || 10) : (+b.r || 1)) });
      });
      return l;
    }
    function auraSync(el, d) {
      const list = auraList(d); if (!list.length) return auraRm(el);
      if (!el._aus) el._aus = {};
      Object.keys(el._aus).forEach(k => { if (!list.some(x => x.k === k)) { el._aus[k].remove(); delete el._aus[k]; } });
      list.forEach(x => {
        let au = el._aus[x.k];
        if (!au) { au = document.createElement('div'); au.className = 'vtt-aura'; au.innerHTML = '<img alt="" draggable="false">'; tks.insertBefore(au, tks.firstChild); el._aus[x.k] = au; }
        const own = AUO.includes(x.e), src = own ? 'img/fx/aura/' + x.e + '.webp?v=' + ASV : 'img/fx/' + x.e + ' - Cercle.webp?v=' + ASV, im = au.firstChild; au.classList.toggle('own', own); au.classList.toggle('bub', !!x.bub);
        if (im.getAttribute('src') !== src) im.src = src;
        au.dataset.effect = x.k; au.dataset.element = x.e; au._r = x.r; au.style.opacity = x.op ? String(x.op) : ''; au.classList.toggle('fogged', el.classList.contains('fogged'));
      });
      auraPos(el, tokenBoxes.get(el));
    }
    const fxRound = d => { let m = /- (Carre|Cercle|Mur|Cone)\.[a-z0-9]+$/i.exec(decodeURIComponent(String(d.src || '').split('?')[0])); return m ? /^cercle$/i.test(m[1]) : d.shp === 'c'; };
    const fxLabel = (d, rot) => {
      const c = cell(), fr = d.fr || 1, r1 = v => Math.round(v * 10) / 10;
      let t;
      if (d.shp === 'k') t = 'Cône ' + r1(d.w * fr / 2 / c * 5) + ' ft';
      else if (d.mur) t = r1(d.w * fr / c * 5) + ' × ' + r1((+d.h || c) * .76 / c * 5) + ' ft';
      else { const v = r1(d.w * fr / c * 5); t = fxRound(d) ? 'Ø ' + v + ' ft' : v + ' × ' + v + ' ft'; }
      return rot ? t + ' · ' + Math.round(+d.rot || 0) + '°' : t;
    };
    function positionToken(el, box = tokenBoxes.get(el)) {
      if (!box) return;
      tokenBoxes.set(el, box);
      const size = box.w * cam.k;
      el.style.left = (cam.x + box.x * cam.k - size / 2) + 'px';
      const hs = (box.h || box.w) * cam.k;
      el.style.top = (cam.y + box.y * cam.k - hs / 2) + 'px';
      el.style.width = size + 'px';
      el.style.height = hs + 'px';
      labels(el,size)
      if(eye){if(el===eye)placeEye();else distanceMask(el,box,tokenBoxes.get(eye))}
      if (el._aus) auraPos(el, box);
      if (el._sfx) sfxPos(el, box);
    }
    let wallScale=0, wcT = 0; const apply = () => { world.style.transform = wxEl.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.k})`; world.style.willChange = 'transform'; clearTimeout(wcT); wcT = setTimeout(() => { world.style.willChange = 'auto'; }, 220); root.style.setProperty('--k', cam.k); if (!gm) { const r = rect(); tks.style.clipPath = W ? `inset(${cam.y}px ${r.width - cam.x - W * cam.k}px ${r.height - cam.y - H * cam.k}px ${cam.x}px)` : 'inset(100%)'; } els.forEach(el => positionToken(el)); if (wallsEl.firstChild && wallScale!==cam.k) paintWalls(true); else fogQ(); if (meas || remoteM) renderMeas(); };
    const rect = () => root.getBoundingClientRect();
    const toWorld = (cx, cy) => { const r = rect(); return { x: (cx - r.left - cam.x) / cam.k, y: (cy - r.top - cam.y) / cam.k }; };
    /* bestiaire : petite API pour assets/bestiaire.js (menu Attaques des ennemis, MJ seulement) */
    V.bstApi = { gm, root, sb, toast, cfgChars: () => (CFG && CFG.chars) || [], chars: () => S.chars,
      tok: id => { const x = S.tokens.get(id); return x ? x.d : null; },
      tokAt: t => { const tk = t && t.closest && t.closest('.vtt-tk'); return tk ? tk.dataset.id : ''; },
      /* etats d'un token (PJ : fiche Liveplay) et proximite (a 1,5 m ou moins, bord a bord) */
      states: id => { const x = S.tokens.get(id); return x ? statusOf(x.d) : []; },
      near: (a, b) => { const p = root.querySelector('.vtt-tk[data-id="' + a + '"]'), q = root.querySelector('.vtt-tk[data-id="' + b + '"]'); if (!p || !q) return null; const r = p.getBoundingClientRect(), t = q.getBoundingClientRect(), gx = Math.max(0, r.left - t.right, t.left - r.right), gy = Math.max(0, r.top - t.bottom, t.top - r.bottom); return Math.max(gx, gy) <= cell() * cam.k * .6; },
      patch: (id, fn) => { const x = S.tokens.get(id); if (!x) return; fn(x.d); paint(id); saveTok(id); },
      menuPos: () => ({ left: menu.style.left, top: menu.style.top }),
      rollPub: rows => V.rollPub(rows),
      tokRect: id => { const e = root.querySelector('.vtt-tk[data-id="' + id + '"]'); return e ? e.getBoundingClientRect() : null; },
      /* tokens de la carte (hors effets et minuteurs), avec leurs PV visibles du MJ */
      all: () => [...S.tokens.values()].filter(t => !t.d.fx && !t.d.lt).map(t => ({ id: t.id, d: t.d, hp: hpView(t.d, true) })),
      hp: id => { const x = S.tokens.get(id); return x ? hpView(x.d, true) : null; },
      hi: (id, on) => { const e = root.querySelector('.vtt-tk[data-id="' + id + '"]'); if (e) e.classList.toggle('bst-hi', !!on); },
      /* retire des PV : token (PV poses a la main) ou PJ (fiche Liveplay : PV temporaires, forme, jets de mort). Renvoie { name, before, after, max, undo() } ou { err } */
      damage: (id, amt, phys, why) => {
        const x = S.tokens.get(id); if (!x) return { err: 'Token introuvable' };
        amt = Math.max(0, Math.floor(+amt) || 0); const d = x.d, name = d.n || 'Token';
        if (!d.pj) {
          if (d.hc == null || d.hc === '') return { err: 'PV non fixés pour ' + name };
          const b0 = Math.max(0, Math.floor(+d.hc) || 0), hc0 = d.hc, hm0 = d.hm, ds0 = d.ds, a1 = Math.max(0, b0 - amt);
          d.hc = a1; paint(id); saveTok(id);
          return { name, before: b0, after: a1, max: Math.max(1, b0, Math.floor(+d.hm) || 1), undo: () => { const y = S.tokens.get(id); if (!y || y.d.hc !== a1) return false; y.d.hc = hc0; y.d.hm = hm0; if (ds0) y.d.ds = ds0; else delete y.d.ds; paint(id); saveTok(id); return true; } };
        }
        const pj = d.pj, st0 = S.chars[pj], h0 = hpOf(pj); if (!st0 || !h0) return { err: 'Fiche de ' + name + ' non chargée' };
        const ns = JSON.parse(JSON.stringify(st0)); let rest = amt, note = '';
        const tk = () => { const t = Math.min(Math.max(0, +ns.tmp || 0), rest); ns.tmp = (+ns.tmp || 0) - t; rest -= t; };
        if (ns.form && ns.form.max) {
          tk(); const hit = Math.min(ns.form.hp, rest); ns.form.hp -= hit; rest -= hit;
          if (ns.form.hp <= 0) { ns.form = null; note = 'forme perdue'; } else rest = 0;
        }
        const was = +ns.hp || 0;
        if (!ns.form && rest > 0) { tk(); ns.hp = Math.max(0, was - rest); }
        const label = (why || 'Dégâts') + ' : ' + amt + ' dégâts' + (note ? ' (' + note + ')' : '');
        V.setChar(pj, ns); call('lp_save', { p_char: pj, p_state: ns, p_event: { kind: 'hp', label }, p_actor: 'dm' }, 'dégâts');
        if (!ns.form && was === 0 && rest > 0) { dsMark(pj, 's'); if (phys) dsMark(pj, 's'); }
        const h1 = hpOf(pj), after = S.chars[pj];
        return { name, before: h0.cur, after: h1 ? h1.cur : 0, max: h1 ? h1.max : h0.max, note, undo: () => {
          if (JSON.stringify(S.chars[pj]) !== JSON.stringify(after)) return false; /* la fiche a bougé depuis : on ne l'écrase pas */
          V.setChar(pj, st0); call('lp_save', { p_char: pj, p_state: st0, p_event: { kind: 'hp', label: 'Dégâts annulés par le MJ' }, p_actor: 'dm' }, 'annulation'); return true; } };
      },
      alive: () => !disposed };
    if (gm && window.__bst) window.__bst.init(V.bstApi);
    function fit() {
      const r = rect(); if (!W || !r.width) return;
      const k = Math.min(r.width / W, r.height / H) * .98;
      cam = { k, x: (r.width - W * k) / 2, y: (r.height - H * k) / 2 }; apply(); fitted = true;
    }
    function zoomAt(f, cx, cy) {
      const r = rect(), px = cx - r.left, py = cy - r.top, k = Math.max(.04, Math.min(5, cam.k * f)), s = k / cam.k;
      cam.x = px - (px - cam.x) * s; cam.y = py - (py - cam.y) * s; cam.k = k; apply();
    }
    const isVid = u => /\.(mp4|webm)(\?|#|$)/i.test(u || '');
    let vid = null;
    function setSrc() {
      const ready = (w, h) => { if(disposed)return; W = w; H = h; if (!gm) world.style.clipPath = 'inset(0)'; world.style.width = W + 'px'; world.style.height = H + 'px'; wxEl.style.width = W + 'px'; wxEl.style.height = H + 'px'; gridEl.setAttribute('width', W); gridEl.setAttribute('height', H); msg.hidden = true; paintGrid(); fit(); paintAll(); paintWalls(); fogQ(); };
      if (img.dataset.src === S.src) return;
      if (S.swap && W && !isVid(S.src) && !vid && img.dataset.src) {
        S.swap = 0; const u = S.src; if (S.swapU === u) return; S.swapU = u; const pre = new Image();
        pre.onload = () => {
          if (S.src !== u) return; img.dataset.src = u; img.style.transition = 'opacity .25s'; img.style.opacity = '0';
          setTimeout(() => { img.onload = () => { if (img.naturalWidth !== W || img.naturalHeight !== H) ready(img.naturalWidth, img.naturalHeight); img.style.opacity = ''; paintWalls(); fogQ(); }; img.src = u; S.swapU = ''; }, 260);
        };
        pre.onerror = () => { S.swapU = ''; toast('Map introuvable'); };
        pre.src = u; return;
      }
      img.dataset.src = S.src; msg.textContent = 'Chargement de la map…'; msg.hidden = false;
      if (vid) { vid.remove(); vid = null; }
      if (isVid(S.src)) {
        img.style.display = 'none'; img.removeAttribute('src');
        vid = document.createElement('video'); vid.className = 'vtt-img'; vid.muted = true; vid.loop = true; vid.autoplay = true; vid.playsInline = true; vid.setAttribute('playsinline', ''); vid.setAttribute('muted', '');
        vid.onloadedmetadata = () => { ready(vid.videoWidth, vid.videoHeight); const pr = vid.play(); if (pr && pr.catch) pr.catch(() => {}); };
        vid.onerror = () => { msg.textContent = 'Vidéo introuvable'; };
        world.insertBefore(vid, img); vid.src = S.src; return;
      }
      img.style.display = '';
      img.onload = () => ready(img.naturalWidth, img.naturalHeight);
      img.onerror = () => { msg.textContent = 'Map introuvable'; };
      img.src = S.src;
    }
    /* meteo : overlay plein map, intouchable, etat dans S.opt.wx */
    function paintWx() {
      wxSet(S.opt.wp);
      const u = S.opt.wx || '';
      if ((wxEl.dataset.src || '') === u) return;
      wxEl.dataset.src = u; wxEl.innerHTML = '';
      if (!u) return;
      let e;
      if (isVid(u)) { e = document.createElement('video'); e.muted = true; e.loop = true; e.autoplay = true; e.playsInline = true; e.setAttribute('playsinline', ''); e.setAttribute('muted', ''); e.src = u; const pr = e.play(); if (pr && pr.catch) pr.catch(() => {}); }
      else { e = document.createElement('img'); e.alt = ''; e.draggable = false; e.src = u; }
      wxEl.appendChild(e);
    }

    /* meteo procedurale (vue de dessus) : canvas ecran rogne sur la map, parametres {t, i (1-100), w (0-100)} dans S.opt.wp */
    const WX = { rain: 'Pluie', blood: 'Pluie de sang', acid: 'Pluie d\'acide', snow: 'Neige', sand: 'Tempête de sable', fog: 'Brume', sun: 'Soleil', ember: 'Braises' };
    const wxc = document.createElement('canvas'); wxc.className = 'vtt-wxc'; root.insertBefore(wxc, wxEl.nextSibling);
    let wxP = null, wxRaf = 0, wxLast = 0, wxParts = [], wxRings = [], wxFlash = 0, wxNext = 0, wxClouds = [], wxT = 0, wxSun = null, wxBolt = null, wxBoltLast = -99;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const DX = Math.cos(.35), DY = Math.sin(.35);
    function wxSet(p) {
      const ok = p && WX[p.t];
      const np = ok ? { t: p.t, i: Math.max(1, Math.min(100, +p.i || 50)), w: Math.max(0, Math.min(p.t === 'sun' ? 135 : 100, Math.abs(+p.w) || 0)) } : null;
      const chg = (np && wxP && np.t !== wxP.t) || (!!np !== !!wxP);
      wxP = np;
      if (chg) { wxBolt = null; wxParts = []; wxRings = []; wxClouds = []; wxFlash = 0; wxNext = 0; wxSun = null; }
      if (!wxP) { cancelAnimationFrame(wxRaf); wxRaf = 0; wxc.style.display = 'none'; return; }
      wxc.style.display = 'block';
      if (!wxRaf) { wxLast = performance.now(); wxRaf = requestAnimationFrame(wxTick); }
    }
    /* soleil : matin rose, midi jaune, soir orange ; la source suit un arc de gauche a droite. Rayons prerendus flous. */
    const SUNC = [[[255, 178, 196], [196, 128, 214]], [[255, 238, 176], [210, 232, 255]], [[255, 148, 70], [232, 84, 70]]];
    function sunColors(tm) {
      const f = tm < .5 ? tm * 2 : (tm - .5) * 2, A = SUNC[tm < .5 ? 0 : 1], B = SUNC[tm < .5 ? 1 : 2], mix = (x, y) => x.map((v, i) => Math.round(v + (y[i] - v) * f)).join(',');
      return [mix(A[0], B[0]), mix(A[1], B[1])];
    }
    /* nuit : le soir (w = 100) se refroidit en lune jusqu'a w = 135 ; voile bleu nuit troue par les lampes */
    const MOONC = [[176, 202, 255], [96, 128, 224]], NIGHT_MAX = 135;
    const wxNight = w => Math.max(0, Math.min(1, (w - 100) / (NIGHT_MAX - 100)));
    const mixc = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
    let wxNc = null, wxLc = null;
  const LAMPC = { y: ['Jaune', '#ffe27a', [255, 176, 72], [255, 140, 50]], r: ['Rouge', '#ff5a4d', [255, 70, 56], [230, 40, 40]], g: ['Vert', '#6ee08a', [90, 230, 120], [50, 190, 90]], b: ['Bleu', '#6aa8ff', [80, 150, 255], [50, 110, 235]], w: ['Blanc', '#f1f4ff', [236, 240, 255], [214, 222, 245]] };
    const lampOf = d => LAMPC[d && d.c] || LAMPC.y;
    function nightPass(g, cw, ch, x0, y0, bw, bh, nn, I) {
      /* 1. voile bleu nuit, 2. trous doux autour des lampes, 3. halo chaud qui ondule */
      if (!wxNc) wxNc = document.createElement('canvas');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (wxNc.width !== Math.round(cw * dpr) || wxNc.height !== Math.round(ch * dpr)) { wxNc.width = Math.round(cw * dpr); wxNc.height = Math.round(ch * dpr); }
      const n = wxNc.getContext('2d'); n.setTransform(dpr, 0, 0, dpr, 0, 0); n.clearRect(0, 0, cw, ch);
      n.globalCompositeOperation = 'source-over'; n.fillStyle = `rgba(8,16,50,${nn * (.2 + .56 * I)})`; n.fillRect(x0, y0, bw, bh);
      const lamps = []; S.walls.forEach(w => { if (w.d.k === 'light' && w.d.on !== false) lamps.push(w.d); }); const sight = segsSight();
      const blob = (c, cx, cy, r, a) => { const gr = c.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(.4, `rgba(0,0,0,${a * .72})`); gr.addColorStop(.75, `rgba(0,0,0,${a * .28})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(cx - r, cy - r, r * 2, r * 2); };
      const pos = lamps.map((d, i) => {
        const r = (+d.r || 40) / 5 * cell() * cam.k, ph = (d.x1 * .013 + d.y1 * .029 + i) % 6.28, bx = cam.x + d.x1 * cam.k, by = cam.y + d.y1 * cam.k;
        /* la lumiere s'arrete aux murs et portes fermees : meme polygone de vue que le brouillard */
        const rm = (+d.r || 40) / 5 * cell() * 1.2, poly = visPoly(d.x1, d.y1, rm, sight).map(pt => [cam.x + pt[0] * cam.k, cam.y + pt[1] * cam.k]);
        return { r, ph, bx, by, poly, lc: lampOf(d) };
      });
      const clipTo = (c, poly) => { c.beginPath(); poly.forEach((pt, i) => i ? c.lineTo(pt[0], pt[1]) : c.moveTo(pt[0], pt[1])); c.closePath(); c.clip(); };
      /* avec la vision dynamique, la lumiere n'apparait que dans ce que le joueur voit en ce moment (masque du brouillard) */
      const useMask = !!(W && S.opt.vis && !(gm && !prevFog) && maskC.width > 1 && viewers().length);
      if (useMask && !wxLc) wxLc = document.createElement('canvas');
      if (useMask && (wxLc.width !== wxNc.width || wxLc.height !== wxNc.height)) { wxLc.width = wxNc.width; wxLc.height = wxNc.height; }
      const layer = draw => {
        if (!useMask) return null;
        const c = wxLc.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, cw, ch);
        draw(c);
        c.globalCompositeOperation = 'destination-in'; c.drawImage(maskC, cam.x, cam.y, W * cam.k, H * cam.k); c.globalCompositeOperation = 'source-over';
        return wxLc;
      };
      const holes = c => pos.forEach(q => { c.save(); if (q.poly.length > 2) clipTo(c, q.poly); for (let m = 0; m < 3; m++) { const a = wxT * (.45 + m * .17) + q.ph + m * 2.1; blob(c, q.bx + Math.sin(a) * q.r * .07, q.by + Math.cos(a * 1.1) * q.r * .07, q.r * (1.02 + .05 * Math.sin(wxT * .8 + q.ph + m)) * (m ? .88 : 1.08), m ? .5 : .7); } c.restore(); });
      n.globalCompositeOperation = 'destination-out';
      const hl = layer(holes); if (hl) n.drawImage(hl, 0, 0, cw, ch); else holes(n);
      n.globalCompositeOperation = 'source-over';
      g.drawImage(wxNc, 0, 0, cw, ch);
      const halos = (c, add) => pos.forEach(q => {
        c.save(); if (q.poly.length > 2) clipTo(c, q.poly);
        const fl = .86 + .14 * Math.sin(wxT * 2.3 + q.ph) * Math.sin(wxT * 1.1 + q.ph * 2);
        for (let m = 0; m < 3; m++) {
          const a = wxT * (.4 + m * .21) + q.ph * 1.7 + m * 2.4, cx = q.bx + Math.sin(a) * q.r * .09, cy = q.by + Math.cos(a * 1.2) * q.r * .09, r = q.r * (.7 + .1 * m) * (1 + .04 * Math.sin(wxT * .9 + m + q.ph));
          const gr = c.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, `rgba(${q.lc[2]},${.2 * nn * fl})`); gr.addColorStop(.5, `rgba(${q.lc[3]},${.09 * nn * fl})`); gr.addColorStop(1, `rgba(${q.lc[3]},0)`);
          c.fillStyle = gr; c.fillRect(cx - r, cy - r, r * 2, r * 2);
        }
        c.restore();
      });
      g.globalCompositeOperation = 'lighter';
      const hh = layer(c => { c.globalCompositeOperation = 'lighter'; halos(c); }); if (hh) g.drawImage(hh, 0, 0, cw, ch); else halos(g);
      g.globalCompositeOperation = 'source-over';
    }
    function sunLayers(bw, bh, I, tm, cols0, src) {
      let sx = bw * (-.1 + 1.2 * tm), sy = -bh * (.04 + .22 * Math.sin(Math.PI * tm)); if (src) { sx = src[0]; sy = src[1]; }
      const cols = cols0 || sunColors(tm), k = .5, w = Math.max(8, Math.round(bw * k)), h = Math.max(8, Math.round(bh * k));
      const mid = Math.atan2(bh * .55 - sy, bw * .5 - sx), mk = seed => {
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d'), L = Math.hypot(w, h) * 1.2, ox = sx * k, oy = sy * k, n = 8 + Math.round(I * 5);
        g.globalCompositeOperation = 'lighter';
        for (let q = 0; q < n; q++) {
          const ang = mid + (((q + Math.sin(q * 12.9898 + seed) * .35) / (n - 1)) - .5) * 1.3, wd = L * (.04 + ((q * 7 + seed) % 5) * .016), al = (.05 + I * .09) * 4 * (.5 + ((q * 13 + seed) % 7) / 10);
          g.save(); g.translate(ox, oy); g.rotate(ang);
          for (let m = 0; m < 4; m++) {
            const ww = wd * (2.2 - m * .5), gr = g.createLinearGradient(0, -ww, 0, ww), cc = m < 2 ? cols[0] : cols[1];
            gr.addColorStop(0, `rgba(${cc},0)`); gr.addColorStop(.5, `rgba(${cc},${al / (m * .5 + 1.3)})`); gr.addColorStop(1, `rgba(${cc},0)`);
            g.fillStyle = gr; g.fillRect(0, -ww, L, ww * 2);
          }
          g.restore();
        }
        g.globalCompositeOperation = 'destination-in';
        const m = g.createRadialGradient(ox, oy, 0, ox, oy, L); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(.5, 'rgba(0,0,0,.65)'); m.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = m; g.fillRect(0, 0, w, h);
        return cv;
      };
      return { a: mk(1), b: mk(7), c: cols, sx, sy };
    }
    /* foudre : trace en polygones (deplacement du point milieu) + branches, coordonnees relatives a la map, 0,7 s */
    function boltMake() {
      const jag = (a, b, depth, amp) => {
        let pts = [a, b];
        for (let d = 0; d < depth; d++) {
          const n = [pts[0]];
          for (let i = 0; i < pts.length - 1; i++) {
            const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy), o = (Math.random() - .5) * 2 * L * amp;
            n.push([(p[0] + q[0]) / 2 - dy / (L || 1) * o, (p[1] + q[1]) / 2 + dx / (L || 1) * o], q);
          }
          pts = n;
        }
        return pts;
      };
      const side = Math.random() < .5 ? -1 : 1, a = [.5 + side * rnd(.05, .4), -.03], b = [a[0] - side * rnd(.05, .3), rnd(.55, .95)];
      const main = jag(a, b, 6, .2), lines = [{ pts: main, w: 1 }];
      const br = (pts, w, lvl) => {
        for (let i = 6; i < pts.length - 6; i += 1) {
          if (Math.random() > (lvl ? .06 : .11)) continue;
          const p = pts[i], dir = Math.atan2(b[1] - a[1], b[0] - a[0]) + (Math.random() < .5 ? -1 : 1) * rnd(.35, .9), L = rnd(.08, .2) / (lvl + 1), q = [p[0] + Math.cos(dir) * L * .8, p[1] + Math.sin(dir) * L];
          const bp = jag(p, q, 4, .22); lines.push({ pts: bp, w: w * .5 }); if (lvl < 1) br(bp, w * .5, lvl + 1);
        }
      };
      br(main, 1, 0);
      return { t0: wxT, lines };
    }
    function boltDraw(g, x0, y0, bw, bh, sc) {
      const e = wxT - wxBolt.t0; if (e > .7) { wxBolt = null; return; }
      /* eclair rapide : montee, creux, second coup, puis decroissance */
      const a = e < .05 ? e / .05 : e < .11 ? 1 - (e - .05) / .06 * .55 : e < .17 ? .45 + (e - .11) / .06 * .55 : Math.exp(-(e - .17) * 8);
      const al = Math.max(0, a) * (.85 + Math.random() * .15);
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; g.lineCap = 'round';
      g.fillStyle = `rgba(110,160,255,${.07 * al})`; g.fillRect(x0, y0, bw, bh);
      const pass = (lw, col, blur, sh) => { g.lineWidth = lw; g.strokeStyle = col; g.shadowColor = sh; g.shadowBlur = blur; wxBolt.lines.forEach(l => { g.lineWidth = Math.max(.6, lw * l.w); g.beginPath(); l.pts.forEach((p, i) => { const X = x0 + p[0] * bw, Y = y0 + p[1] * bh; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.stroke(); }); };
      pass(12 * sc, `rgba(110,165,255,${.5 * al})`, 34 * sc, `rgba(110,170,255,${.9 * al})`);
      pass(4.5 * sc, `rgba(185,215,255,${.75 * al})`, 12 * sc, `rgba(170,210,255,${al})`);
      pass(1.5 * sc, `rgba(255,255,255,${al})`, 4 * sc, `rgba(255,255,255,${al})`);
      g.restore();
    }
    let wxLow = false, wxCost = 0, rainBudget=1;
    function wxTick(now) {
      wxRaf = 0; if (!wxP || !wxc.isConnected) return;
      wxRaf = requestAnimationFrame(wxTick);
      /* machine lente : si une image de météo coûte plus de 10 ms de script, on passe à ~30 images/s (retour à 60 sous 5 ms) ; le mouvement suit le temps réel, rien ne ralentit */
      const raining=['rain','blood','acid'].includes(wxP.t);
      if ((wxLow || raining) && now - wxLast < 30) return;
      const w0 = performance.now(); queueMicrotask(() => { wxCost = wxCost * .85 + (performance.now() - w0) * .15; if(raining){if(wxCost>7)rainBudget=Math.max(.32,rainBudget-.05);else if(wxCost<3)rainBudget=Math.min(1,rainBudget+.01)} if (wxCost > 10) wxLow = true; else if (wxCost < 5) wxLow = false; });
      const dt = Math.min(.05, (now - wxLast) / 1000); wxLast = now; wxT += dt;
      const dpr = Math.min(window.devicePixelRatio || 1, 2), cw = root.clientWidth, ch = root.clientHeight;
      if (wxc.width !== Math.round(cw * dpr) || wxc.height !== Math.round(ch * dpr)) { wxc.width = Math.round(cw * dpr); wxc.height = Math.round(ch * dpr); }
      const g = wxc.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
      if (!W) return;
      const x0 = Math.max(0, cam.x), y0 = Math.max(0, cam.y), x1 = Math.min(cw, cam.x + W * cam.k), y1 = Math.min(ch, cam.y + H * cam.k), bw = x1 - x0, bh = y1 - y0;
      if (bw <= 4 || bh <= 4) return;
      g.save(); g.beginPath(); g.rect(x0, y0, bw, bh); g.clip();
      const t = wxP.t, I = wxP.i / 100, wl = wxP.w / 100, ws = .3 + wl * 2.4, area = Math.max(.75, bw * bh / 1e6), sc = Math.max(.7, Math.min(1.6, cam.k * 1.2 + .5));
      const wrap = q => { if (q.x > x1 + 40) q.x = x0 - 30; if (q.x < x0 - 40) q.x = x1 + 30; if (q.y > y1 + 40) q.y = y0 - 30; if (q.y < y0 - 40) q.y = y1 + 30; };
      if (t === 'rain' || t === 'blood' || t === 'acid') {
        /* vue de dessus : les gouttes tombent vers la camera, donc partent du centre et grossissent vers les bords */
        const col = t === 'blood' ? '190,14,26' : t === 'acid' ? '104,225,34' : '222,234,250', al = t === 'rain' ? .55 : .75;
        if (I > .55) { g.fillStyle = `rgba(8,14,26,${(I - .55) * .5})`; g.fillRect(x0, y0, bw, bh); }
        const cx = x0 + bw / 2, cy = y0 + bh / 2, R = Math.hypot(bw, bh) / 2 * 1.04, N = Math.round(rainBudget*Math.min(1700,(250+I*1500)*area));
        const mk = init => ({ a: rnd(0, 6.283), r: init ? rnd(0, R) : R * rnd(.96, 1.04), k: rnd(.6, 1.4), sz: rnd(.7, 1.5), al: rnd(.5, 1) });
        while (wxParts.length < N) wxParts.push(mk(true)); if (wxParts.length > N) wxParts.length = N;
        const sp = R * (.55 + wl * 1.3 + I * .35), bk = [];
        wxParts.forEach(q => {
          const u = q.r / R; q.r -= sp * q.k * (.25 + u * 1.5) * dt;
          if (q.r < R * .015) { Object.assign(q, mk(false)); return; }
          const L = (3 + u * 34 * (.6 + wl * .8)) * sc * q.k, hw = (.45 + u * 2.1 * (.7 + I * .6)) * sc * q.sz, ca = Math.cos(q.a), sa = Math.sin(q.a), hr = q.r, tr = q.r + L;
          const hx = cx + ca * hr, hy = cy + sa * hr, tx = cx + ca * tr, ty = cy + sa * tr, nx = -sa, ny = ca;
          /* gouttes regroupées par niveau d'opacité (1/12) : un seul tracé et un seul remplissage par niveau au lieu d'un par goutte */
          const lv = Math.round(al * q.al * Math.min(1, .35 + u * 1.2) * 12); if (lv < 1) return;
          const P = bk[lv] || (bk[lv] = new Path2D()); P.moveTo(tx, ty); P.lineTo(hx + nx * hw, hy + ny * hw); P.arc(hx, hy, hw, q.a + Math.PI / 2, q.a + Math.PI * 1.5, false); P.closePath();
        });
        bk.forEach((P, lv) => { if (P) { g.fillStyle = `rgba(${col},${lv / 12})`; g.fill(P); } });
        if (I >= .8) {
          if (!wxNext) wxNext = wxT + rnd(1.5, 4);
          if (wxT >= wxNext) { wxFlash = 1; if (!wxBolt && wxT - wxBoltLast > 10 && Math.random() < .4) { wxBolt = boltMake(); wxBoltLast = wxT; } wxNext = wxT + rnd(2.5, 7) * (1.3 - I * .6); if (Math.random() < .4) setTimeout(() => { wxFlash = Math.max(wxFlash, .7); }, 160); }
        }
        if (wxFlash > .01) { g.fillStyle = `rgba(255,255,255,${Math.min(.92, wxFlash * .9)})`; g.fillRect(x0, y0, bw, bh); wxFlash *= Math.pow(.0025, dt); }
        if (wxBolt) boltDraw(g, x0, y0, bw, bh, sc);
      } else if (t === 'snow') {
        /* meme principe que la pluie (vue de dessus, chute vers la camera) mais flocons ronds, lents et erratiques */
        const cx = x0 + bw / 2, cy = y0 + bh / 2, R = Math.hypot(bw, bh) / 2 * 1.04, N = Math.min(1500, Math.round((120 + I * 900) * area));
        const mk = init => ({ a: rnd(0, 6.283), r: init ? rnd(0, R) : R * rnd(.96, 1.04), k: rnd(.5, 1.5), sz: rnd(.6, 1.5), al: rnd(.55, 1), ph: rnd(0, 6.283), f: rnd(.6, 2.2), am: rnd(.4, 1.4) });
        while (wxParts.length < N) wxParts.push(mk(true)); if (wxParts.length > N) wxParts.length = N;
        const sp = R * (.14 + wl * .5 + I * .12);
        wxParts.forEach(q => {
          const u = q.r / R; q.r -= sp * q.k * (.2 + u * 1.1) * (.7 + .5 * Math.sin(wxT * q.f + q.ph)) * dt;
          q.a += Math.cos(wxT * q.f * .7 + q.ph) * q.am * .35 * dt / (.25 + u);
          if (q.r < R * .015) { Object.assign(q, mk(false)); return; }
          const ox = Math.sin(wxT * q.f + q.ph) * 9 * u * sc * q.am, oy = Math.cos(wxT * q.f * 1.3 + q.ph) * 9 * u * sc * q.am;
          const x = cx + Math.cos(q.a) * q.r + ox, y = cy + Math.sin(q.a) * q.r + oy, rad = (1 + u * 3.6) * sc * q.sz, al = q.al * Math.min(1, .3 + u * 1.3);
          if (rad > 3.2) { g.fillStyle = `rgba(235,244,255,${al * .22})`; g.beginPath(); g.arc(x, y, rad * 1.9, 0, 6.283); g.fill(); }
          g.fillStyle = `rgba(250,253,255,${al * .92})`; g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
        });
        if (I > .65) { g.fillStyle = `rgba(230,240,255,${(I - .65) * .18})`; g.fillRect(x0, y0, bw, bh); }
      } else if (t === 'sand') {
        /* vent de sable : filaments souples qui filent de droite a gauche, aucun voile uniforme (on voit la map dessous) */
        const spd = 320 + wl * 1700 + I * 200, N = Math.min(80, Math.round((12 + I * 30) * area));
        while (wxParts.length < N) wxParts.push({ x: rnd(x0 - 200, x1 + 200), y: rnd(y0, y1), len: rnd(.18, .6), th: rnd(8, 30), v: rnd(.6, 1.4), a: rnd(.5, 1), ph: rnd(0, 6.28) }); if (wxParts.length > N) wxParts.length = N;
        wxParts.forEach(q => {
          q.x -= spd * q.v * dt; q.y += Math.sin(wxT * .9 + q.ph) * 14 * dt;
          const L = q.len * bw; if (q.x < x0 - L) { q.x = x1 + L * rnd(.2, 1); q.y = rnd(y0, y1); }
          g.save(); g.translate(q.x, q.y); g.rotate(.07 + Math.sin(wxT * .5 + q.ph) * .03); g.scale(L, q.th * sc);
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1), a = (.04 + I * .1) * q.a; gr.addColorStop(0, `rgba(208,190,160,${a})`); gr.addColorStop(.6, `rgba(208,190,160,${a * .5})`); gr.addColorStop(1, 'rgba(208,190,160,0)');
          g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore();
        });
        const M = Math.min(900, Math.round((60 + I * 380) * area)); if (!wxRings.length || wxRings.length !== M) { wxRings = Array.from({ length: M }, () => ({ x: rnd(x0, x1), y: rnd(y0, y1), v: rnd(.7, 1.5), l: rnd(.5, 1), a: rnd(.3, .8) })); }
        g.lineCap = 'round'; g.lineWidth = Math.max(1, sc * .9);
        wxRings.forEach(q => {
          q.x -= spd * 1.6 * q.v * dt; q.y += spd * -.1 * q.v * dt; if (q.x < x0 - 60) { q.x = x1 + rnd(0, 60); q.y = rnd(y0, y1); } if (q.y < y0 - 20) q.y = y1 + 10;
          const ln = (6 + wl * 26) * q.l * sc; g.strokeStyle = `rgba(214,198,168,${q.a * (.25 + I * .35)})`; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x + ln, q.y + ln * .07); g.stroke();
        });
      } else if (t === 'fog') {
        const N = 12 + Math.round(I * 12);
        while (wxClouds.length < N) { const r = rnd(.14, .34); wxClouds.push({ x: rnd(-.2, 1.2), y: rnd(-.1, 1.1), r, v: rnd(.5, 1.5), a: rnd(.5, 1), bl: Array.from({ length: 4 }, () => ({ dx: rnd(-.8, .8), dy: rnd(-.5, .5), r: rnd(.45, .95), ph: rnd(0, 6.28), a: rnd(.5, 1) })) }); }
        if (wxClouds.length > N) wxClouds.length = N;
        g.fillStyle = `rgba(210,218,226,${I * .08})`; g.fillRect(x0, y0, bw, bh);
        const R = Math.max(bw, bh);
        wxClouds.forEach(c => {
          const sp = (.014 + .07 * wl) * c.v;
          c.x += DX * sp * dt; c.y += DY * sp * .6 * dt; if (c.x > 1.45) { c.x = -.45; c.y = rnd(-.1, 1.1); } if (c.y > 1.3) c.y = -.3;
          c.bl.forEach(b => {
            const cx = x0 + (c.x + b.dx * c.r * .9 + Math.sin(wxT * .25 + b.ph) * .035) * bw, cy = y0 + (c.y + b.dy * c.r * .9 + Math.cos(wxT * .2 + b.ph) * .035) * bh, r = c.r * b.r * R;
            const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r), a = .5 * I * c.a * b.a; gr.addColorStop(0, `rgba(228,234,240,${a})`); gr.addColorStop(.55, `rgba(228,234,240,${a * .55})`); gr.addColorStop(1, 'rgba(228,234,240,0)');
            g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
          });
        });
      } else if (t === 'sun') {
        const nn = wxNight(wxP.w), Ir = I + (.2 - I) * nn, rf = .4 * Math.max(0, 1 - I / .4), tm = Math.min(wxP.w, 100) / 100, key = Math.round(bw / 20) + '|' + Math.round(bh / 20) + '|' + Math.round(Ir * 10) + '|' + Math.round(tm * 24) + '|' + Math.round(nn * 24);
        const cols = nn ? [mixc(sunColors(1)[0].split(',').map(Number), MOONC[0], nn).join(','), mixc(sunColors(1)[1].split(',').map(Number), MOONC[1], nn).join(',')] : null;
        if (!wxSun || wxSun.key !== key) wxSun = Object.assign({ key }, sunLayers(bw, bh, Ir, tm, cols, nn ? [bw * (1.1 + (.72 - 1.1) * nn), -bh * (.04 + .06 * nn)] : null));
        if (nn) nightPass(g, cw, ch, x0, y0, bw, bh, nn, I);
        const c = wxSun.c, sx = x0 + wxSun.sx, sy = y0 + wxSun.sy, fa = (1 - .35 * nn) * (1 - nn + nn * rf);
        g.globalCompositeOperation = 'lighter';
        const R2 = Math.max(bw, bh) * .9, gl = g.createRadialGradient(sx, sy, 0, sx, sy, R2);
        gl.addColorStop(0, `rgba(${c[0]},1)`); gl.addColorStop(.35, `rgba(${c[0]},.4)`); gl.addColorStop(.7, `rgba(${c[1]},.14)`); gl.addColorStop(1, `rgba(${c[1]},0)`); g.globalAlpha = (.045 + Ir * .085) * fa;
        g.fillStyle = gl; g.fillRect(x0, y0, bw, bh);
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.globalAlpha = (.6 + .4 * Math.sin(wxT * .35)) * .25 * fa; g.drawImage(wxSun.a, x0, y0, bw, bh);
        g.globalAlpha = (.6 + .4 * Math.sin(wxT * .27 + 2)) * .25 * fa; g.drawImage(wxSun.b, x0, y0, bw, bh);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        g.fillStyle = `rgba(${c[0]},${(.01 + Ir * .018) * fa})`; g.fillRect(x0, y0, bw, bh);
      } else if (t === 'ember') {
        const N = Math.min(1800, Math.round((300 + I * 620) * area)); while (wxParts.length < N) wxParts.push({ x: rnd(x0, x1), y: rnd(y0, y1), t: rnd(0, 4), life: rnd(1.5, 4), r: rnd(1, 2.8), ph: rnd(0, 6.28) }); if (wxParts.length > N) wxParts.length = N;
        g.globalCompositeOperation = 'lighter';
        wxParts.forEach(q => {
          q.t += dt; if (q.t > q.life) { q.t = 0; q.life = rnd(1.5, 4); q.x = rnd(x0, x1); q.y = rnd(y0, y1); }
          const p = q.t / q.life, sp = (18 + 200 * wl) * ws / 1.4;
          q.x += (DX * sp + Math.sin(wxT * 2 + q.ph) * 26) * dt; q.y += (DY * sp + Math.cos(wxT * 1.7 + q.ph) * 26) * dt; wrap(q);
          const f = .5 + .5 * Math.sin(wxT * 6 + q.ph); g.fillStyle = `rgba(255,${120 + Math.round(f * 80)},40,${Math.sin(p * Math.PI) * (.45 + f * .5)})`; g.beginPath(); g.arc(q.x, q.y, q.r * sc * (.6 + (1 - p) * .6), 0, 6.283); g.fill();
        });
        g.globalCompositeOperation = 'source-over';
      }
      g.restore();
    }
    let wxList = null;
    const WXI = ['Légère', 'Modérée', 'Forte', 'Intense', 'Tempête'];
    const wxLab = i => WXI[Math.min(4, Math.floor((i - 1) / 20))];
    const wxWind = w => w < 25 ? 'Calme' : w < 65 ? 'Léger' : 'Fort', wxDay = w => w < 34 ? 'Matin' : w < 67 ? 'Midi' : w < 112 ? 'Soir' : 'Nuit', wxSec = (t, w) => t === 'sun' ? wxDay(w) : wxWind(w);
    function popPh() {
      const p = V.hooks.phases && V.hooks.phases(); if (!p) { pop.hidden = true; return; }
      pop.innerHTML = `<div class="pg"><b>Phases de la map</b></div><div class="wxg phg">${p.l.map((l, i) => `<button type="button" data-ph="${i}" class="${i === p.i ? 'on' : ''}">${esc(l)}</button>`).join('')}</div><small class="fzh2">Change seulement l'image : tokens, PV, effets au sol et exploration restent. Les murs sont propres à chaque phase (copiés de la phase quittée au premier passage).</small>`;
    }
    pop.addEventListener('click', ev => { const b = ev.target.closest('[data-ph]'); if (!b || !gm || !V.hooks.phaseSet) return; V.hooks.phaseSet(+b.dataset.ph); setTimeout(popPh, 350); });
    async function popWx() {
      const wp = S.opt.wp, cur = S.opt.wx || '';
      if (!wxList) { pop.innerHTML = '<div class="pg"><b>Météo</b></div><p class="ph">Chargement…</p>'; wxList = (await V.list('effets')).filter(f => /^meteo/i.test(f.n)); }
      const nm = f => f.n.replace(/\.[^.]+$/, '').replace(/^meteo[\s_-]*/i, '') || f.n;
      pop.innerHTML = `<div class="pg"><b>Météo</b></div><div class="wxg"><button type="button" data-wp="" class="${!wp && !cur ? 'on' : ''}">Aucune</button>${Object.keys(WX).map(k => `<button type="button" data-wp="${k}" class="${wp && wp.t === k ? 'on' : ''}">${esc(WX[k])}</button>`).join('')}</div>
        ${wp ? `<div class="wxs"><label>Intensité <b class="wxv">${esc(wxLab(wp.i))}</b></label><input type="range" min="1" max="100" value="${wp.i}" data-wk="i"><label>${wp.t === 'sun' ? 'Moment de la journée' : 'Vent'} <b class="wxw">${wxSec(wp.t, wp.w)}</b></label><input type="range" min="0" max="${wp.t === 'sun' ? 135 : 100}" value="${wp.w}" data-wk="w"${wp.t === 'sun' ? ' class="wxday"' : ''}></div>` : ''}
        ${wxList.length ? `<div class="pg sep"><b>Fichiers animés</b></div><div class="wxl">${wxList.map((f, i) => `<button type="button" data-wx="${i}" class="${cur === f.url ? 'on' : ''}">${esc(nm(f))}</button>`).join('')}</div>` : ''}`;
    }
    pop.addEventListener('click', ev => {
      const b = ev.target.closest('[data-wp]'); if (!b || !gm) return;
      const k = b.dataset.wp; S.opt.wx = ''; S.opt.wp = k ? { t: k, i: (S.opt.wp && S.opt.wp.i) || 50, w: k === 'sun' ? 50 : (S.opt.wp && S.opt.wp.t !== 'sun' ? Math.abs(S.opt.wp.w) : 30) } : null;
      if (!k) delete S.opt.wp; saveMap(); paintWx(); popWx();
    });
    pop.addEventListener('input', ev => {
      const r = ev.target.closest('[data-wk]'); if (!r || !gm || !S.opt.wp) return;
      S.opt.wp[r.dataset.wk] = +r.value; wxSet(S.opt.wp); saveMap();
      const l = pop.querySelector(r.dataset.wk === 'i' ? '.wxv' : '.wxw'); if (l) l.textContent = r.dataset.wk === 'i' ? wxLab(+r.value) : wxSec(S.opt.wp.t, +r.value);
    });
    pop.addEventListener('click', ev => {
      const b = ev.target.closest('[data-wx]'); if (!b || !gm) return;
      S.opt.wx = (wxList[+b.dataset.wx] || {}).url || ''; delete S.opt.wp; saveMap(); paintWx(); popWx();
    });
    function paintGrid() {
      const g = S.grid; paintWx();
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
    /* effets : l'accroche se fait sur la forme encadree (pas sur la boite de l'image), bords pile sur les lignes de la grille */
    function snapD(d, x, y) {
      if (!S.grid.on || !d.fx) return snap(x, y, +d.w || cell());
      if (d.shp === 'k') return { x, y };
      const c = cell(), ox = +S.grid.ox || 0, oy = +S.grid.oy || 0, fr = d.fr || 1;
      let wi = (+d.w || c) * fr, hi = d.mur ? (+d.h || c) * .76 : wi; const r = (((+d.rot || 0) % 180) + 180) % 180;
      if (r > 44 && r < 136) { const q = wi; wi = hi; hi = q; }
      if (r % 90 !== 0) return { x: Math.round((x - ox) / c) * c + ox, y: Math.round((y - oy) / c) * c + oy };
      return { x: Math.round((x - wi / 2 - ox) / c) * c + ox + wi / 2, y: Math.round((y - hi / 2 - oy) / c) * c + oy + hi / 2 };
    }
    const SHD = '<svg viewBox="0 0 64 76" aria-hidden="true"><defs><linearGradient id="shg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe6ff"/><stop offset=".55" stop-color="#5f8fe0"/><stop offset="1" stop-color="#22397a"/></linearGradient></defs><path d="M32 3 58 12v22c0 17-11 30-26 39C17 64 6 51 6 34V12z" fill="url(#shg)" stroke="#e3c273" stroke-width="3" stroke-linejoin="round"/><path d="M32 12 50 18v16c0 12-8 22-18 29-10-7-18-17-18-29V18z" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.6"/><path d="M32 20v38M20 32h24" stroke="rgba(255,243,207,.75)" stroke-width="2.4" stroke-linecap="round"/></svg>';
    const setAl = k => { [...sel].forEach(i => { const t = S.tokens.get(i); if (t && !t.d.fx) { t.d.al = k; paint(i); saveTok(i); } }); };
    /* zones du joueur : clic droit Supprimer ou touche Suppr ; invocations, clones et secondaires : clic droit */
    const pDel = d => !!d && !!d.fx && !!d.ow;
    const alOf = d => d.al || (d.pj || d.cl ? 'a' : 'e');
    function visible(t) { return (!t.d.gm || (gm && S.gmShow)) && (gm || !invisible(t.d) || playerSide(t.d)); }
    /* les zones s'empilent par ordre d'apparition (la plus recente dessus), toujours sous les tokens */
    function fxStack() {
      const l = [...S.tokens.values()].filter(t => t.d.fx).sort((a, b) => (a.d.z || 0) - (b.d.z || 0) || (a.id < b.id ? -1 : 1));
      l.forEach((t, i) => { const e = els.get(t.id); if (e) e.style.zIndex = 5 + Math.min(i, 900); });
    }
    function releaseStatus(el){
      animator.clear(el)
      if(el._sfx)el._sfx.forEach(node=>node.remove())
      if(el.dataset.id===dl.dataset.owner)dl.hidden=true
      syncSight()
    }
    function paint(id) {
      syncSight()
      const t = S.tokens.get(id); let el = els.get(id);
      if (!t || !visible(t)) { if (el) { releaseStatus(el); auraRm(el); el.remove(); els.delete(id); sel.delete(id); } return; }
      const d = t.d; if (d.mur && d.fr === .96) d.fr = .92;
      if (!el) {
        el = document.createElement('div'); el.className = 'vtt-tk'; el.dataset.id = id;
        el.innerHTML = '<img alt="" draggable="false"><span class="vtt-nm"></span><span class="vtt-hp"><b class="hp"><i></i><s></s><em></em></b><b class="tp"><i></i><em></em></b></span><span class="vtt-st"></span><span class="vtt-ds"></span><span class="vtt-dsk"></span><i class="vtt-rz" title="Redimensionner"></i><i class="vtt-cn" data-c="tl"></i><i class="vtt-cn" data-c="tr"></i><i class="vtt-cn" data-c="bl"></i><i class="vtt-cn" data-c="br"></i><i class="vtt-ro" title="Pivoter"></i><span class="vtt-fl"></span>';
        tks.appendChild(el); els.set(id, el);
      }
      const im = $('img', el), sr = srcOf(d); if (im.getAttribute('src') !== sr) im.src = sr;
      $('.vtt-nm', el).textContent = gm ? (d.n || '') : '';
      const hv = hpView(d, gm);
      { const hr = hpRaw(d); if (hr) { if (el._hk === hr.fk && el._hv != null && hr.cur > el._hv) sfx({ tk: id, k: 'heal', e: 'Soin' }); el._hk = hr.fk; el._hv = hr.cur; } else { el._hk = null; el._hv = null; } }
      el.classList.toggle('hpv', !!hv); el.classList.toggle('hpe', !!hv && gm && !d.pj); el.classList.toggle('down', isDown(d) && !isDead(d)); el.classList.toggle('turn', isTurn(t));
      const ghosted=!gm&&invisible(d)
      el.classList.toggle('st-ghost',ghosted)
      if(ghosted){auraRm(el);releaseStatus(el)}else auraSync(el,d);
      if (hv) {
        const hb = $('.hp', el); hb.classList.toggle('ok', hv.pct > .5); hb.classList.toggle('mid', hv.pct <= .5 && hv.pct > .25); hb.classList.toggle('low', hv.pct <= .25);
        $('.hp i', el).style.width = hv.pct * 100 + '%'; $('.hp s', el).style.width = hv.lost * 100 + '%'; $('.hp em', el).textContent = hv.unset ? 'PV' : hv.cur + (d.pj || d.sm ? '/' + hv.max : '');
        el.classList.toggle('unset', !!hv.unset);
        el.classList.toggle('tmp', !!hv.hasTmp); $('.tp i', el).style.width = hv.tmp * 100 + '%'; $('.tp em', el).textContent = hv.hasTmp ? hv.tc + '/' + hv.tm : '';
      }
      { /* jets de mort : cinq losanges au-dessus du token a 0 PV (et 4 s apres le troisieme coeur) */
        const dsEl = $('.vtt-ds', el), dds = dsOk(d) && dsOf(d), up = !!(dds && dds.t && Date.now() - dds.t < 4000 && !isDown(d));
        const dead = isDead(d), show = dsOk(d) && (isDown(d) || up), q = dsQ(d), act = show && !dead && !up && (d.pj || gm) ? q.length : -1;
        const key = show ? 'S' + (dead ? 'D' : q.join('')) + (up ? 'u' : '') : '';
        el.classList.toggle('dead', dead);
        { const sk = $('.vtt-dsk', el); if (sk && sk.dataset.d !== String(dead)) { sk.dataset.d = String(dead); sk.innerHTML = dead ? DS_SK : ''; } }
        if (el._dk !== key) {
          const prev = el._dq, fresh = prev == null ? 99 : prev;
          dsEl.innerHTML = show ? [0, 1, 2, 3, 4].map(i => { const k = dead ? 's' : (q[i] || ''); return `<i class="vtt-dk${k ? ' ' + k : ''}${i === act ? ' act' : ''}${k && i >= fresh ? ' pu' : ''}" data-i="${i}">${k === 'h' ? DS_HT : k === 's' ? DS_SK : ''}</i>`; }).join('') : '';
          el._dk = key; el._dq = show ? (dead ? 5 : q.length) : null;
          if (up) setTimeout(() => { if (els.get(id) === el) paintAll(); }, 4100);
        }
      }
      const sts = visualStatuses(d), stEl = $('.vtt-st', el), sk = sts.join(',');
      if (stEl.dataset.k !== sk) { stEl.dataset.k = sk; stEl.innerHTML = sts.map(k => `<i class="s-${k}">${esc(stName(k))}</i>`).join(''); labels(el, el.offsetWidth || +d.w || cell()); }
      if(!d.fx&&!ghosted)animator.update(el,sts,!!el.dataset.charm)
      el.classList.toggle('st-shake',!ghosted&&sts.includes('unsettled'))
      { const fl = !d.fx && isFly(d); el.classList.toggle('fly', fl); let sh = $('.vtt-fsh', el);
        if (fl && !sh) { sh = document.createElement('i'); sh.className = 'vtt-fsh'; el.insertBefore(sh, el.firstChild); }
        else if (!fl && sh) sh.remove(); }
      { const dn = String(isDown(d)); if (el.dataset.dn !== dn) { const first = el.dataset.dn == null; el.dataset.dn = dn; if (!first) hpNotify(); } }
      const w = +d.w || cell();
      positionToken(el, { x: d.x || 0, y: d.y || 0, w, h: d.mur ? +d.h || cell() : 0 });
      el.classList.toggle('fxvent', !!d.fx && /Vent - /.test(decodeURIComponent(String(d.src || ''))));
      el.classList.toggle('fx', !!d.fx); el.classList.toggle('fxo', !!d.fx && !!d.ow);
      { const xz = $('.vtt-xz', el); if (xz) xz.remove(); }
      el.classList.toggle('ff', !!d.ff && !d.fx); im.style.transform = d.ff && !d.fx && d.rot ? `rotate(${+d.rot}deg)` : '';
      el.style.transform = d.fx && d.rot ? `rotate(${+d.rot}deg)` : '';
      if (d.fx) { const fl = $('.vtt-fl', el); fl.textContent = fxLabel(d, !!(gesture && gesture.type === 'ro' && gesture.id === id)); fl.style.transform = `translateX(-50%) rotate(${-(+d.rot || 0)}deg)`; }
      { const zone = d.fx && /(?:^|\/)([A-Za-z]+) - (Carre|Cercle|Mur|Cone)\./i.exec(decodeURIComponent(String(d.src || ''))); const fbOn = Boolean(zone); el.dataset.fxElement = zone ? zone[1] : ''; el.dataset.fxShape = zone ? zone[2] : ''; let fb = $('.vtt-fb', el);
        if (fbOn) { if (!fb) { fb = document.createElement('i'); fb.className = 'vtt-fb'; el.insertBefore(fb, el.firstChild); } const f = +d.fr || .76; if (zone[2].toLowerCase() === 'cone') { fb.classList.add('cone'); if (!fb.firstChild) fb.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="50,50 96,27 96,73" vector-effect="non-scaling-stroke"/></svg>'; fb.style.width = fb.style.height = '100%'; fb.style.borderRadius = '0'; } else { fb.style.width = f * 100 + '%'; fb.style.height = (d.mur ? .76 : f) * 100 + '%'; fb.style.borderRadius = fxRound(d) ? '50%' : '2px'; } } else if (fb) fb.remove(); }
      if (d.fx) fxStack(); else el.style.zIndex = 1000 + ((d.z || 0) % 100000);
      el.style.setProperty('--w', w + 'px');
      el.classList.toggle('cl', !!d.cl && !d.sm); el.classList.toggle('nh', !!d.nh); el.style.opacity = d.cl && !d.sm ? '.4' : '';
      { const so = !d.fx && d.ov && d.ov.shield; let sh = $('.vtt-shd', el); if (so && !sh) { sh = document.createElement('i'); sh.className = 'vtt-shd'; sh.innerHTML = SHD; el.appendChild(sh); } else if (!so && sh) sh.remove(); }
      el.classList.toggle('pj', !!d.pj); el.classList.toggle('tr', !!(d.sm || d.tr)); ['a', 'n', 'e'].forEach(k => el.classList.toggle('al-' + k, !d.fx && alOf(d) === k)); el.classList.toggle('mj', !!d.gm); el.classList.toggle('sel', sel.has(id));
      if (d.pj || S.opt.vis) fogQ();
    }
    const paintAll = () => { els.forEach((el, id) => { if (!S.tokens.has(id)) { releaseStatus(el); auraRm(el); el.remove(); els.delete(id); } }); S.tokens.forEach((_, id) => paint(id)); };
    const drop = id => { syncSight(); const el = els.get(id); if (el) { releaseStatus(el); auraRm(el); el.remove(); } els.delete(id); sel.delete(id); };
    function ghost(p) {
      if (!p || !p.id || (gesture && gesture.ids && gesture.ids.includes(p.id))) return;
      const t = S.tokens.get(p.id), el = els.get(p.id); if (!t || !el) return;
      const w = +t.d.w || cell(); positionToken(el, { x: p.x, y: p.y, w, h: t.d.mur ? +t.d.h || cell() : 0 });
    }
    function add(d, at) {
      const r = rect(), c = at || toWorld(r.left + r.width / 2, r.top + r.height / 2), w = d.w || (d.fx ? cell() * (d.shp === 'k' ? 6 : d.mur ? 6 : 4) / (d.fr || 1) : cell());
      if (d.pj) { const ex = [...S.tokens.values()].find(t => t.d.pj === d.pj); if (ex) { toast(d.n + ' est déjà sur la map'); centerOn(ex.d.x, ex.d.y); return; } }
      let n = d.n || '';
      if (!d.pj && !d.fx && n) { const same = [...S.tokens.values()].filter(t => (t.d.n || '').replace(/ \d+$/, '') === n).length; if (same) n = n + ' ' + (same + 1); }
      const p = d.fx ? snapD({ fx: 1, w, fr: d.fr || 1, mur: d.mur, h: d.h || cell() / .76, rot: +d.rot || 0 }, c.x, c.y) : snap(c.x, c.y, w), id = rid();
      S.tokens.set(id, { id, rev: 0, d: Object.assign({ src: d.src, n, x: p.x, y: p.y, w, pj: d.pj || '', gm: !!d.gm, z: Date.now() % 100000000 }, d.al ? { al: d.al } : {}, d.tr ? { tr: 1 } : {}, d.ff && !d.fx ? { ff: 1, rot: +d.rot || 0 } : {}, d.fx ? Object.assign({ fx: 1, rot: +d.rot || 0, fr: d.fr || 0, shp: d.shp || '' }, d.mur ? { mur: 1, h: d.h || cell() / .76 } : {}) : {}) });
      paint(id); saveTok(id); sel = new Set([id]); paintSel();
    }
    function centerOn(x, y) { const r = rect(); cam.x = r.width / 2 - x * cam.k; cam.y = r.height / 2 - y * cam.k; apply(); }
    function paintSel() { els.forEach((el, id) => el.classList.toggle('sel', sel.has(id))); }

    /* gestes */
    let gesture = null, lastDrag = 0, lp = null, lpT = 0, rpan = null, rpanEnd = 0;
    root.addEventListener('wheel', ev => { if (ev.target.closest('.vtt-drawer,.vtt-pop,.vtt-menu')) return; ev.preventDefault(); zoomAt(ev.deltaY < 0 ? 1.15 : 1 / 1.15, ev.clientX, ev.clientY); }, { passive: false });
    root.addEventListener('contextmenu', ev => { ev.preventDefault(); if (rpan && rpan.moved || Date.now() - rpanEnd < 350) return; openMenu(ev); });
    root.addEventListener('pointerup', ev => { if (rpan && ev.pointerId === rpan.id) { rpanEnd = rpan.moved ? Date.now() : 0; rpan = null; } });
    root.addEventListener('pointercancel', ev => { if (rpan && ev.pointerId === rpan.id) rpan = null; });
    root.addEventListener('pointerdown', ev => {
      if (ev.target.closest('.vtt-tools,.vtt-pop,.vtt-menu,.vtt-drawer,.vtt-dk.act')) return;
      closeMenu(); if (!drawer.hidden) closeDrawer();
      if (hpEd && tool === 'sel' && !pop.hidden) { pop.hidden = true; hpEd = ''; }
      if (ev.button === 2) { if (gm && tool === 'pen') { rpan = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, cx: cam.x, cy: cam.y, moved: false }; try { root.setPointerCapture(ev.pointerId); } catch (x) { /* ignore */ } } return; }
      ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      root.setPointerCapture(ev.pointerId);
      /* appui long tactile = clic droit (menu contextuel des tokens, effets, murs) */
      clearTimeout(lpT); lp = null;
      if (ev.pointerType === 'touch' && ptrs.size === 1 && tool === 'sel') { const px = ev.clientX, py = ev.clientY, tg = ev.target; lp = { x: px, y: py }; lpT = setTimeout(() => { if (!lp || ptrs.size !== 1) return; const g = gesture; if (g && g.type !== 'drag' && g.type !== 'pan') return; if (g && g.moved) return; lp = null; gesture = null; ptrs.clear(); if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {} openMenu({ clientX: px, clientY: py, target: tg }); }, 520); }
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; gesture = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; return; }
      if (ev.button === 2) return;
      const w = toWorld(ev.clientX, ev.clientY);
      if (gm && tool === 'fz') { fzDown(ev, w); return; }
      if (gm && tool === 'pen') {
        const wl = ev.target.closest && ev.target.closest('.vtt-wl');
        if (penKind === 'erase') { if (wl) delWall(wl.dataset.id); return; }
        if (penKind === 'light') { addLight(penPt(w.x, w.y, true)); return; }
        const p = penPt(w.x, w.y, ev.shiftKey);
        if (!pen) { pen = p; gesture = { type: 'pen', sx: ev.clientX, sy: ev.clientY, a: p }; paintWalls(); return; }
        addWall(pen, p); pen = p; penPrev = null; gesture = { type: 'pen', sx: ev.clientX, sy: ev.clientY, a: p }; paintWalls(); return;
      }
      if (tool === 'sel') {
        const wl = ev.target.closest && ev.target.closest('.vtt-wi,.vtt-lamp');
        if (wl) { onWallClick(wl.dataset.id); return; }
      }
      if (tool === 'ping') { doPing(w.x, w.y, false); return; }
      if (tool === 'ruler') { meas = null; renderMeas(); gesture = { type: 'ruler', a: w, sx: ev.clientX, sy: ev.clientY }; return; }
      if (tool === 'calib') { gesture = { type: 'calib', a: w }; return; }
      const tk = ev.target.closest('.vtt-tk');
      if (tk) {
        const id = tk.dataset.id, t = S.tokens.get(id); if (!t || (t.d.fx && !gm && !t.d.ow)) return;
        if (t.d.fx && !gm && (ev.target.classList.contains('vtt-cn') || ev.target.classList.contains('vtt-rz'))) return;
        if (!gm && !t.d.pj && !t.d.cl && !t.d.ow) { gesture = { type: 'pan', x: ev.clientX, y: ev.clientY, cx: cam.x, cy: cam.y }; return; }
        if (gm && !t.d.pj && ev.target.closest('.vtt-hp')) { gesture = { type: 'hpc', id, sx: ev.clientX, sy: ev.clientY }; return; }
        if (t.d.fx && ev.target.classList.contains('vtt-cn')) { gesture = { type: 'rz2', id }; return; }
        if ((t.d.fx || t.d.ff) && ev.target.classList.contains('vtt-ro')) { gesture = { type: 'ro', id, a0: Math.atan2(w.y - t.d.y, w.x - t.d.x), r0: +t.d.rot || 0 }; return; }
        if (ev.target.classList.contains('vtt-rz')) { gesture = { type: 'rz', id, ox: t.d.x, oy: t.d.y, w0: +t.d.w || cell(), sx: w.x, sy: w.y }; return; }
        if (!sel.has(id)) { if (!ev.shiftKey) sel = new Set(); sel.add(id); } else if (ev.shiftKey) { sel.delete(id); paintSel(); return; }
        paintSel();
        const ids = [...sel].filter(i => gm || ((S.tokens.get(i) || { d: {} }).d.pj) || ((S.tokens.get(i) || { d: {} }).d.cl) || ((S.tokens.get(i) || { d: {} }).d.ow)); if (!t.d.fx) t.d.z = Date.now() % 100000000;
        gesture = { type: 'drag', ids, start: w, orig: ids.map(i => ({ id: i, x: S.tokens.get(i).d.x, y: S.tokens.get(i).d.y })), sx: ev.clientX, sy: ev.clientY, moved: false };
        return;
      }
      if (!ev.shiftKey) { sel = new Set(); paintSel(); }
      gesture = { type: 'pan', x: ev.clientX, y: ev.clientY, cx: cam.x, cy: cam.y };
    });
    root.addEventListener('pointermove', ev => {
      if (rpan && ev.pointerId === rpan.id) { if (!rpan.moved && Math.hypot(ev.clientX - rpan.x, ev.clientY - rpan.y) < 4) return; if (!rpan.moved) closeMenu(); rpan.moved = true; cam.x = rpan.cx + ev.clientX - rpan.x; cam.y = rpan.cy + ev.clientY - rpan.y; apply(); return; }
      if (lp && Math.hypot(ev.clientX - lp.x, ev.clientY - lp.y) > 10) { lp = null; clearTimeout(lpT); }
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
      if (g.type === 'fzd') { const l = g.pts[g.pts.length - 1]; if (Math.hypot(w.x - l[0], w.y - l[1]) > 3 / cam.k) { g.pts.push([w.x, w.y]); fzDraw = g.pts; paintWalls(); } return; }
      if (g.type === 'fzh') { fzMove(g, w); return; }
      if (g.type === 'pen') { penPrev = pen ? { x1: pen.x, y1: pen.y, x2: penPt(w.x, w.y, ev.shiftKey).x, y2: penPt(w.x, w.y, ev.shiftKey).y } : null; paintWalls(); return; }
      if (g.type === 'drag') {
        if (!g.moved && Math.hypot(ev.clientX - g.sx, ev.clientY - g.sy) < 4) return;
        g.moved = true;
        const dx = w.x - g.start.x, dy = w.y - g.start.y, now = Date.now();
        g.orig.forEach(o => {
          const t = S.tokens.get(o.id); if (!t) return;
          const nx = o.x + dx, ny = o.y + dy;
          if (!gm && S.opt.vis && blockedMove(t.d.x, t.d.y, nx, ny)) return;
          t.d.x = nx; t.d.y = ny; paint(o.id);
          if (now - lastDrag > 50) send('drag', { id: o.id, x: t.d.x, y: t.d.y });
        });
        if (now - lastDrag > 50) lastDrag = now;
        showDrag(g);
      } else if (g.type === 'rz2') {
        const t = S.tokens.get(g.id); if (!t) return;
        const c = cell(), fr = t.d.fr || 1, a = -(+t.d.rot || 0) * Math.PI / 180, dx = w.x - t.d.x, dy = w.y - t.d.y;
        const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
        const sn = ft => Math.max(5, Math.round(ft / 5) * 5);
        if (t.d.mur) { t.d.w = sn(2 * Math.abs(lx) * fr / c * 5) / 5 * c / fr; t.d.h = sn(2 * Math.abs(ly) * .76 / c * 5) / 5 * c / .76; }
        else t.d.w = sn(2 * Math.max(Math.abs(lx), Math.abs(ly)) * fr / c * 5) / 5 * c / fr;
        paint(g.id);
      } else if (g.type === 'ro') {
        const t = S.tokens.get(g.id); if (!t) return;
        let r = g.r0 + (Math.atan2(w.y - t.d.y, w.x - t.d.x) - g.a0) * 180 / Math.PI;
        r = Math.round(r / 5) * 5; t.d.rot = ((r % 360) + 360) % 360; paint(g.id);
      } else if (g.type === 'rz') {
        const t = S.tokens.get(g.id); if (!t) return;
        let nw = g.w0 + 2 * Math.max(w.x - g.sx, w.y - g.sy);
        nw = S.grid.on ? Math.max(cell() / 2, Math.round(nw / cell() * 2) / 2 * cell()) : Math.max(24, nw);
        t.d.w = nw; paint(g.id);
      } else if (g.type === 'ruler') {
        meas = { k: measKind, ax: g.a.x, ay: g.a.y, bx: w.x, by: w.y, wd: measW, c: gm ? '#f2d78d' : '#56d68a' };
        renderMeas(); const now = Date.now(); if (now - lastMs > 60) { lastMs = now; send('meas', meas); }
      } else if (g.type === 'calib') {
        const r = rect(), x1 = g.a.x * cam.k + cam.x, y1 = g.a.y * cam.k + cam.y, x2 = ev.clientX - r.left, y2 = ev.clientY - r.top, s = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
        rl.hidden = false; rl.innerHTML = `<div class="sq" style="left:${Math.min(x1, x1 + (x2 < x1 ? -s : s))}px;top:${Math.min(y1, y1 + (y2 < y1 ? -s : s))}px;width:${s}px;height:${s}px"></div>`;
        g.s = s / cam.k; g.x0 = Math.min(g.a.x, g.a.x + (w.x < g.a.x ? -g.s : g.s)); g.y0 = Math.min(g.a.y, g.a.y + (w.y < g.a.y ? -g.s : g.s));
      }
    });
    const end = ev => {
      dl.hidden = true;
      lp = null; clearTimeout(lpT);
      ptrs.delete(ev.pointerId);
      const g = gesture; if (!g) return;
      if (g.type === 'pinch') { if (ptrs.size < 2) gesture = ptrs.size ? { type: 'pan', x: [...ptrs.values()][0].x, y: [...ptrs.values()][0].y, cx: cam.x, cy: cam.y } : null; return; }
      gesture = null;
      if (g.type === 'fzd') { fzEnd(g); return; }
      if (g.type === 'fzh') { fzSave(g.id, true); fzUpd(g.id, true); paintWalls(); return; }
      if (g.type === 'drag' && g.moved) g.ids.forEach(id => { const t = S.tokens.get(id); if (!t) return; let p = snapD(t.d, t.d.x, t.d.y); if (!gm && S.opt.vis && blockedMove(t.d.x, t.d.y, p.x, p.y)) p = { x: t.d.x, y: t.d.y }; t.d.x = p.x; t.d.y = p.y; paint(id); send('drag', { id, x: p.x, y: p.y }); saveTok(id); });
      if (g.type === 'hpc') { if (Math.hypot(ev.clientX - g.sx, ev.clientY - g.sy) < 6) popHp(g.id); return; }
      if (g.type === 'ro' && (S.tokens.get(g.id) || { d: {} }).d.ff) { saveTok(g.id); paint(g.id); return; }
      if (g.type === 'rz2' || g.type === 'ro') { const t = S.tokens.get(g.id); if (t) { const p = snapD(t.d, t.d.x, t.d.y); t.d.x = p.x; t.d.y = p.y; send('drag', { id: g.id, x: p.x, y: p.y }); } saveTok(g.id); paint(g.id); return; }
      if (g.type === 'rz') { const t = S.tokens.get(g.id); if (t) { const p = snapD(t.d, g.ox, g.oy); t.d.x = p.x; t.d.y = p.y; paint(g.id); saveTok(g.id); } }
      if (g.type === 'pen') { const w = toWorld(ev.clientX, ev.clientY); if (Math.hypot(ev.clientX - g.sx, ev.clientY - g.sy) > 10 && pen) { const p = penPt(w.x, w.y, ev.shiftKey); addWall(pen, p); pen = p; penPrev = null; paintWalls(); } return; }
      if (g.type === 'ruler') { if (meas) send('meas', meas); return; }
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
      const e = document.createElement('div'); e.className = 'vtt-ping'; e.innerHTML = '<i></i>'; e.style.cssText = `left:${p.x}px;top:${p.y}px;--c:#edb86a`;
      fx.appendChild(e); setTimeout(() => e.remove(), 2200);
    }
    function focusTo(p) { centerOn(p.x, p.y); }
    /* recentrage leger : si le token du tour sort du carre central (60 %), on le ramene au bord de ce carre */
    function nudgeTurn() {
      if (!S.turn) return; const t = [...S.tokens.values()].find(isTurn); if (!t || (!gm && (invisible(t.d)||eye))) return;
      const r = rect(), sx = cam.x + t.d.x * cam.k, sy = cam.y + t.d.y * cam.k, mx = r.width * .2, my = r.height * .2;
      let dx = 0, dy = 0;
      if (sx < mx) dx = mx - sx; else if (sx > r.width - mx) dx = r.width - mx - sx;
      if (sy < my) dy = my - sy; else if (sy > r.height - my) dy = r.height - my - sy;
      if (!dx && !dy) return;
      host.classList.add('vtt-glide'); cam.x += dx; cam.y += dy; apply(); clearTimeout(nudgeT); nudgeT = setTimeout(() => host.classList.remove('vtt-glide'), 520);
    }
    let nudgeT = 0;

    /* menus */
    function closeMenu() { if (menu.popover && !menu.hidden) menu.hidePopover(); menu.hidden = true; }
    /* contenus des sous-menus Aura et Status : cellules de meme taille, alignees */
    function auHtml(id) {
      const t = S.tokens.get(id); if (!t) return ''; const a = t.d.aura || {}, e = a.e || 'Feu', rr = +a.r || 20;
      return `<button type="button" class="mc full ${a.on ? 'on' : ''}" data-au="on">${a.on ? 'Aura activée' : 'Aura désactivée'}</button><div class="mcg">${AUE.map(n => `<button type="button" class="mc ${n === e ? 'on' : ''}" data-au="e" data-v="${n}">${n === 'Tenebres' ? 'Ténèbres' : n}</button>`).join('')}</div><div class="mcs"><button type="button" class="mc" data-au="-">-5</button><span class="mc">${rr} ft</span><button type="button" class="mc" data-au="+">+5</button></div>`;
    }
    function stHtml(id) {
      const t = S.tokens.get(id); if (!t) return ''; const have = new Set(statusOf(t.d));
      return `<div class="mcg">${STATUS.map(([k, n]) => `<button type="button" class="mc s-${k}${have.has(k) ? ' on' : ''}" data-st="${k}"><i></i>${esc(n)}</button>`).join('')}</div><button type="button" class="mc full danger" data-st="rm">Retirer tous les status</button>`;
    }
    function menuAct(b) {
      const g = b.closest('.mgs'), id = menuTk; const t = S.tokens.get(id); if (!t || !g) return;
      if (b.dataset.au) { const a = t.d.aura || {}, k = b.dataset.au; auEd = id;
        if (k === 'on') auSet({ on: !a.on }); else if (k === 'e') auSet({ e: b.dataset.v, on: true }); else auSet({ r: Math.max(5, Math.min(120, (+a.r || 20) + (k === '+' ? 5 : -5))) });
        g.innerHTML = auHtml(id); return; }
      const k = b.dataset.st, ids = sel.has(id) ? [...sel] : [id];
      if(k==='charmed'&&!statusOf(t.d).includes(k))return chooseCharm(ids);
      if (k === 'rm') ids.forEach(i => setStatus(i, null, false)); else { const on = !statusOf(t.d).includes(k); ids.forEach(i => setStatus(i, k, on)); }
      g.innerHTML = stHtml(id);
    }
    let menuTk = '';
    function openMenu(ev) {
      const at = document.elementFromPoint(ev.clientX, ev.clientY) || ev.target;
      const tk = at.closest('.vtt-tk'), w = toWorld(ev.clientX, ev.clientY), r = rect();
      const items = [], wl = gm && at.closest && at.closest('.vtt-wl');
      if (wl && !tk) { const x = S.walls.get(wl.dataset.id); if (x) {
        const up = () => { saveWall(x.id); paintWalls(); };
        if (x.d.k === 'pin') { if (gm) { items.push(['Renommer le repère', () => { const n = window.prompt('Nom du repère', x.d.n || ''); if (n != null) { x.d.n = n.trim(); up(); } }]); items.push([x.d.gm ? 'Montrer aux joueurs' : 'Cacher aux joueurs (MJ seul)', () => { x.d.gm = !x.d.gm; up(); }]); items.push(['Supprimer le repère', () => delWall(x.id), 'danger']); } }
        else if (x.d.k === 'light') { items.push([x.d.on === false ? 'Allumer' : 'Éteindre', () => { x.d.on = x.d.on === false; up(); }]); items.push(['Rayon +10 ft', () => { x.d.r = (+x.d.r || 40) + 10; up(); }]); items.push(['Rayon -10 ft', () => { x.d.r = Math.max(5, (+x.d.r || 40) - 10); up(); }]); Object.keys(LAMPC).forEach(k => { if ((x.d.c || 'y') !== k) items.push(['Couleur : ' + LAMPC[k][0], () => { x.d.c = k; up(); }]); }); }
        else if (x.d.k !== 'wall') { items.push([x.d.open ? 'Fermer' : 'Ouvrir', () => { x.d.open = !x.d.open; up(); }]); items.push([x.d.lock ? 'Déverrouiller' : 'Verrouiller', () => { x.d.lock = !x.d.lock; up(); }]); items.push([x.d.sec ? 'Rendre visible aux joueurs' : 'Rendre secrète', () => { x.d.sec = !x.d.sec; up(); }]); }
        if (x.d.k !== 'pin') items.push(['Supprimer', () => delWall(x.id), 'danger']); } }
      if (gm && !tk && !wl) { const zh = fzHit(w.x, w.y, true); if (zh) {
        items.push(['Régler l\'animation', () => { fzSel = zh.id; fzKind = ''; setTool('fz'); fzSel = zh.id; paintWalls(); popFz(); }]);
        if (zh.d.k !== 'light') items.push([zh.d.lock ? 'Déverrouiller' : 'Verrouiller', () => { zh.d.lock = !zh.d.lock; fzSave(zh.id, true); paintWalls(); if (tool === 'fz') popFz(); }]);
        items.push(['Supprimer l\'animation', () => { if (fzSel === zh.id) fzSel = ''; delWall(zh.id); if (tool === 'fz') popFz(); }, 'danger']);
      } }
      if (tk && !gm && (S.tokens.get(tk.dataset.id) || { d: {} }).d.ow) { const zid = tk.dataset.id; items.push(['Supprimer la zone', () => { delTok(zid); sel.delete(zid); paintSel(); }, 'danger']); }
      if (tk && gm && (S.tokens.get(tk.dataset.id) || { d: {} }).d.fx) {
        const id = tk.dataset.id; if (!sel.has(id)) { sel = new Set([id]); paintSel(); }
        const rot = a => () => { sel.forEach(i => { const x = S.tokens.get(i); if (x) { x.d.rot = (((+x.d.rot || 0) + a) % 360 + 360) % 360; paint(i); saveTok(i); } }); };
        { const x0 = (S.tokens.get(id) || { d: {} }).d;
          if (x0.mur) { [10, 15, 20, 30, 40, 60].forEach(ft => items.push(['Longueur ' + ft + ' ft', () => { sel.forEach(i => { const x = S.tokens.get(i); if (x && x.d.mur) { x.d.w = cell() * ft / 5 / (x.d.fr || 1); paint(i); saveTok(i); } }); }])); [5, 10, 15, 20].forEach(ft => items.push(['Épaisseur ' + ft + ' ft', () => { sel.forEach(i => { const x = S.tokens.get(i); if (x && x.d.mur) { x.d.h = cell() * ft / 5 / .76; paint(i); saveTok(i); } }); }])); }
          else [5, 10, 15, 20, 30, 40, 60].forEach(ft => items.push(['Taille ' + ft + ' ft', () => { sel.forEach(i => { const x = S.tokens.get(i); if (x && x.d.fx && !x.d.mur) { x.d.w = cell() * ft / 5 / (x.d.fr || 1); const q = snapD(x.d, x.d.x, x.d.y); x.d.x = q.x; x.d.y = q.y; paint(i); saveTok(i); } }); }])); }
        items.push(['Pivoter de 45°', rot(45)]); items.push(['Pivoter de -45°', rot(-45)]);
        items.push(['Dupliquer', () => { [...sel].forEach(i => { const x = S.tokens.get(i); if (x) { const c = cell(); add(Object.assign({}, x.d), { x: x.d.x + c, y: x.d.y + c }); } }); }]);
        items.push(['Supprimer', () => { [...sel].forEach(delTok); sel = new Set(); }, 'danger']);
      } else if (tk && gm) {
        const id = tk.dataset.id, t = S.tokens.get(id); if (!t) return;
        if (!sel.has(id)) { sel = new Set([id]); paintSel(); }
        if (!t.d.pj) items.push(['Renommer', () => { const n = window.prompt('Nom du token', t.d.n || ''); if (n != null) { sel.forEach(i => { const x = S.tokens.get(i); if (x) { x.d.n = n.trim(); paint(i); saveTok(i); } }); } }]);
        if (window.__bst && !t.d.pj && !t.d.fx && alOf(t.d) === 'e' && window.__bst.flyout(id)) items.push(['Attaques et sorts', () => {}, 'bstA']);
        if (V.hooks.addInit) items.push(['Ajouter à l\'initiative', () => { V.hooks.addInit([...sel].map(i => { const x = S.tokens.get(i); return x && { tk: i, n: x.d.n || '', pj: x.d.pj || '' }; }).filter(Boolean)); }]);
        items.push(['Dupliquer', () => { [...sel].forEach(i => { const x = S.tokens.get(i); if (x) { const c = cell(); add(Object.assign({}, x.d, { gm: x.d.gm, pj: '' }), { x: x.d.x + c, y: x.d.y + c }); } }); }]);
        items.push([t.d.ff ? 'Remettre en rond' : 'Forme libre (sans rond)', () => { const on = !t.d.ff; sel.forEach(i => { const x = S.tokens.get(i); if (x && !x.d.fx) { x.d.ff = on ? 1 : 0; if (!on) x.d.rot = 0; paint(i); saveTok(i); } }); }]);
        items.push([t.d.gm ? 'Montrer aux joueurs' : 'Cacher aux joueurs (couche MJ)', () => { sel.forEach(i => { const x = S.tokens.get(i); if (x) { x.d.gm = !t.d.gm; paint(i); saveTok(i); } }); }]);
        items.push(['Aura...', () => popAura(id)]);
        items.push(['Supprimer', () => { [...sel].forEach(delTok); sel = new Set(); }, 'danger']);
        items.splice(items.length - 1, 0, ['Status', () => openDrawer(id)]);
        if (![...sel].some(i => (S.tokens.get(i) || { d: {} }).d.fx)) items.splice(items.length - 1, 0, ['Allié (vert)', () => setAl('a'), alOf(t.d) === 'a' ? 'cur' : ''], ['Neutre (orange)', () => setAl('n'), alOf(t.d) === 'n' ? 'cur' : ''], ['Ennemi (rouge)', () => setAl('e'), alOf(t.d) === 'e' ? 'cur' : '']);
      } else if (tk && !gm && ((S.tokens.get(tk.dataset.id) || { d: {} }).d.cl || (S.tokens.get(tk.dataset.id) || { d: {} }).d.xs)) {
        const cid = tk.dataset.id; items.push([(S.tokens.get(cid) || { d: {} }).d.sm || (S.tokens.get(cid) || { d: {} }).d.xs ? 'Supprimer' : 'Supprimer le clone', () => { delTok(cid); sel.delete(cid); }, 'danger']);
      } else if (!tk && !wl) {
        items.push(['Ping ici', () => doPing(w.x, w.y, false)]);
        if (gm) items.push(['Focus ping : recentrer tous les joueurs', () => doPing(w.x, w.y, true)]);
        if (gm) items.push(['Poser un repère ici…', () => { const n = window.prompt('Nom du repère (ex : Auberge du Cormoran)', ''); if (n != null && n.trim()) addPin(w, n.trim()); }]);
      }
      if (!items.length) return;
      const mb = (it, i) => `<button type="button" data-i="${i}" class="${it[2] || ''}">${esc(it[0])}</button>`;
      /* sous-menus : survol = ouverture immediate, a droite (ou a gauche si pas de place) */
      const grpOf = it => /^(Allié|Neutre|Ennemi)/.test(it[0]) ? 'Alignement' : /^(Longueur|Épaisseur|Taille) \d/.test(it[0]) ? it[0].split(' ')[0] : /^Pivoter/.test(it[0]) ? 'Rotation' : /^(Forme libre|Remettre en rond|Cacher aux|Montrer aux)/.test(it[0]) ? 'Affichage' : /^Rayon [+-]/.test(it[0]) ? 'Rayon' : /^Couleur :/.test(it[0]) ? 'Couleur' : '';
      const sts = items.map((it, i) => [it, i]).filter(([it]) => /^st/.test(it[2] || '')), seen = {};
      const sub = (g, inner, cls) => `<div class="mg"><button type="button" class="mgh" aria-haspopup="true">${esc(g)}</button><div class="mgs${cls ? ' ' + cls : ''}">${inner}</div></div>`;
      let html = '';
      const tkId = tk && tk.dataset.id;
      const target = tkId && S.tokens.get(tkId)?.d;
      const enemy = gm && target && !target.fx && !target.cl && !playerSide(target) && alOf(target) === 'e';
      items.forEach((it, i) => {
        if (/^st/.test(it[2] || '') || it[2] === 'atk') return;
        if (it[2] === 'bstA') { html += sub('Attaques et sorts', window.__bst.flyout(tkId), 'wide bstm'); return; }
        if (tkId && gm && it[0] === 'Aura...') { html += sub('Aura', auHtml(tkId), 'wide'); return; }
        if (tkId && gm && it[0] === 'Status') { html += sub('Status', stHtml(tkId), 'wide'); return; }
        const g = grpOf(it);
        if (enemy && (it[0] === 'Dupliquer' || g === 'Affichage')) return;
        if (g === 'Affichage' && target && (target.pj || target.fx)) return;
        if (!g) { html += mb(it, i); return; }
        if (seen[g]) return; seen[g] = 1;
        const mem = items.map((x, k) => [x, k]).filter(([x]) => grpOf(x) === g);
        if (mem.length < 2) { html += mb(it, i); return; }
        html += sub(g, mem.map(([x, k]) => mb(x, k)).join(''));
      });
      if (sts.length) html += sub('Status', `<div class="sg">${sts.filter(([it]) => it[2] !== 'strm').map(([it, i]) => mb(it, i)).join('')}</div>${sts.filter(([it]) => it[2] === 'strm').map(([it, i]) => mb(it, i)).join('')}`, 'wide');
      { const ats = items.map((it, i) => [it, i]).filter(([it]) => it[2] === 'atk'); if (ats.length) html = sub('Attaques', ats.map(([it, i]) => mb(it, i)).join('')) + html; }
      menu.innerHTML = html; menuTk = tkId || '';
      menu.hidden = false;
      // Le calque supérieur évite les conflits avec le lecteur audio hors du VTT.
      const topLayer = !!menu.showPopover;
      if (topLayer) {
        menu.popover = 'manual';
        if (!menu.matches(':popover-open')) menu.showPopover();
      }
      const x = Math.max(4, Math.min(ev.clientX - r.left, r.width - menu.offsetWidth - 6));
      const y = Math.max(6, Math.min(ev.clientY - r.top, r.height - menu.offsetHeight - 6));
      menu.style.left = (x + (topLayer ? r.left : 0)) + 'px';
      menu.style.top = (y + (topLayer ? r.top : 0)) + 'px';
      function placeGroup(g) {
        const sm = g.querySelector('.mgs');
        // Sur petit plateau, le clic ouvre le tiroir de statuts.
        sm.style.display = sm.querySelector('[data-st]') && (rect().width < 580 || rect().height < 440) ? 'none' : '';
        if (!sm.offsetWidth) return;
        const R = rect(), anchor = g.getBoundingClientRect();
        sm.style.top = '0px';
        sm.style.left = '';
        sm.classList.remove('lf');
        const m = sm.getBoundingClientRect();
        if (m.right > R.right - 4) {
          if (anchor.left - m.width >= R.left) sm.classList.add('lf');
          else sm.style.left = Math.max(R.left + 4 - anchor.left, R.right - 4 - anchor.left - m.width) + 'px';
        }
        sm.style.top = Math.max(R.top + 4 - m.top, Math.min(0, R.bottom - 4 - m.bottom)) + 'px';
      }
      menu.onmouseover = e => {
        const g = e.target.closest('.mg');
        if (g && !g.contains(e.relatedTarget)) placeGroup(g);
      };
      menu.onclick = e => { const b = e.target.closest('button'); if (!b) return; if(b.classList.contains('mgh')&&b.parentNode.querySelector('[data-st]')&&(rect().width<580||rect().height<440)){closeMenu();openDrawer(menuTk);return} if (b.classList.contains('mgh')) { const g = b.parentNode; g.classList.toggle('open'); placeGroup(g); menu.querySelectorAll('.mg.open').forEach(x => { if (x !== g) x.classList.remove('open'); }); return; } if (b.dataset.au || b.dataset.st) return menuAct(b); if (b.dataset.i == null) return; closeMenu(); items[+b.dataset.i][1](); };
    }

    /* statuts : tokens non PJ = donnees du token ; PJ = etat Liveplay (visible et retirable depuis la fiche) */
    function setStatus(id, key, on, source) {
      const t = S.tokens.get(id); if (!t) return;
      const cur = statusOf(t.d); let nx = key == null ? [] : on ? (cur.includes(key) ? cur : cur.concat(key)) : cur.filter(k => k !== key);
      if (t.d.pj) {
        const pj = t.d.pj, ns = Object.assign({}, S.chars[pj] || {}, { status: nx }); if(key==='charmed'||key==null){if(source)ns.charmSource=source;else delete ns.charmSource}
        S.chars[pj] = ns; paintAll();
        if (sb) call('lp_save', { p_char: pj, p_state: ns, p_event: { kind: 'action', label: key == null ? 'Statuts retirés par le MJ' : (on ? 'Statut : ' : 'Fin du statut : ') + stName(key) }, p_actor: 'dm' }, 'statut');
        return;
      }
      if(key==='charmed'||key==null){if(source)t.d.charmSource=source;else delete t.d.charmSource}
      t.d.st = nx; paint(id); saveTok(id);
    }
    /* volet de statuts : s'ouvre a droite de la map, liste a cocher */
    let drId = '';
    function closeDrawer() { drawer.hidden = true; drId = ''; }
    function paintDrawer() {
      const t = S.tokens.get(drId); if (!t) return closeDrawer();
      const have = new Set(statusOf(t.d));
      drawer.innerHTML = `<div class="dh"><b>Status</b><span>${esc(t.d.n || (t.d.pj ? 'Joueur' : 'Token'))}</span><button type="button" data-d="x" aria-label="Fermer">&times;</button></div><div class="dl">${STATUS.map(([k, n]) => `<button type="button" data-d="${k}" class="s-${k}${have.has(k) ? ' on' : ''}"><i></i>${esc(n)}</button>`).join('')}</div><button type="button" class="drm" data-d="rm">Remove</button>`;
    }
    function openDrawer(id) { drId = id; paintDrawer(); drawer.hidden = false; }
    drawer.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return; const k = b.dataset.d;
      if (k === 'x') return closeDrawer();
      const ids = sel.has(drId) ? [...sel] : [drId], t = S.tokens.get(drId); if (!t) return;
      if(k==='charmed'&&!statusOf(t.d).includes(k))return chooseCharm(ids);
      if (k === 'rm') ids.forEach(i => setStatus(i, null, false));
      else { const on = !statusOf(t.d).includes(k); ids.forEach(i => setStatus(i, k, on)); }
      paintDrawer();
    });
    /* points de vie d'un token non PJ */
    let hpEd = '';
    let auEd = '';
    function popAura(id) {
      const t = S.tokens.get(id); if (!t || !gm || t.d.fx) return;
      auEd = id; hpEd = id; if (tool !== 'sel') setTool('sel');
      pop.hidden = false;
      { const el = els.get(id), r = rect(), b = el ? el.getBoundingClientRect() : null;
        if (b) { pop.style.left = Math.max(8, Math.min(r.width - 290, b.right - r.left + 14)) + 'px'; pop.style.top = Math.max(8, Math.min(r.height - 300, b.top - r.top - 20)) + 'px'; } }
      const a = t.d.aura || {}, e = a.e || 'Feu', rr = +a.r || 20;
      pop.innerHTML = `<div class="pg"><b>Aura</b></div><label class="tg"><input type="checkbox" data-au="on" ${a.on ? 'checked' : ''}><span>Activée</span></label>`
        + `<div class="pr pr2">${AUE.map(n => `<button type="button" data-au="e" data-v="${n}" class="${n === e ? 'on' : ''}">${n === 'Tenebres' ? 'Ténèbres' : n}</button>`).join('')}</div>`
        + `<div class="aur"><span>Distance</span><div class="aui"><input type="number" inputmode="numeric" min="5" max="120" step="5" data-au="r" value="${rr}" aria-label="Distance de l'aura en ft"><em>ft</em></div></div>`
        + `<p class="ph">Distance mesurée depuis le bord du token, comme une émanation : 20 ft = 4 cases au-delà du token.</p>`;
    }
    function auSet(patch) {
      const t = S.tokens.get(auEd); if (!t) return;
      t.d.aura = Object.assign({ on: false, e: 'Feu', r: 20 }, t.d.aura || {}, patch); paint(auEd); saveTok(auEd);
    }
    pop.addEventListener('click', ev => {
      const b = ev.target.closest('button[data-au]'); if (!b || !gm || !auEd) return; const k = b.dataset.au, t = S.tokens.get(auEd); if (!t) return;
      if (k === 'e') auSet({ e: b.dataset.v, on: true });
      popAura(auEd);
    });
    pop.addEventListener('change', ev => {
      const r = ev.target.closest('input[data-au="r"]'); if (r && gm && auEd) { const v = Math.max(5, Math.min(120, Math.round(+r.value) || 20)); auSet({ r: v }); r.value = v; return; }
      const c = ev.target.closest('input[data-au="on"]'); if (!c || !gm || !auEd) return; auSet({ on: c.checked });
    });
    function popHp(id) {
      const t = S.tokens.get(id); if (!t || t.d.pj || !gm) return;
      hpEd = id;
      if (tool !== 'sel') setTool('sel');
      pop.hidden = false;
      { const el = els.get(id), r = rect(), b = el ? el.getBoundingClientRect() : null;
        if (b) { pop.style.left = Math.max(8, Math.min(r.width - 270, b.right - r.left + 14)) + 'px'; pop.style.top = Math.max(8, Math.min(r.height - 140, b.top - r.top - 20)) + 'px'; } }
      pop.innerHTML = `<div class="pg"><b>Points de vie</b></div><label>${esc(t.d.n || 'Token')}<input type="text" inputmode="text" data-k="hpc" value="${t.d.hc == null ? '' : t.d.hc}" placeholder="PV" autocomplete="off"></label><p class="hp-prev" aria-live="polite"></p>`;
      const inp = pop.querySelector('input'); if (inp) setTimeout(() => { inp.focus(); inp.select(); }, 30);
    }
    /* saisie de PV : "12" fixe, "-12" retire, "+12" ajoute, "*2" multiplie, "/2" divise (arrondi a l'entier inferieur) */
    function hpEval(txt, cur) {
      const m = /^\s*([+\-*\/x×÷])?\s*(\d+(?:[.,]\d+)?)\s*$/.exec(String(txt || '')); if (!m) return null;
      const n = parseFloat(m[2].replace(',', '.')), op = m[1] || '';
      if (!op) return Math.max(0, Math.floor(n));
      if (cur == null) return null;
      if (op === '+') return Math.max(0, Math.floor(cur + n));
      if (op === '-') return Math.max(0, Math.floor(cur - n));
      if (op === '/' || op === '÷') return n ? Math.max(0, Math.floor(cur / n)) : null;
      return Math.max(0, Math.floor(cur * n));
    }
    V.hpEval = hpEval;
    function hpSet(v) {
      const t = S.tokens.get(hpEd); if (!t) return;
      v = Math.max(0, Math.floor(v) || 0);
      t.d.hm = t.d.hc == null ? Math.max(1, v) : Math.max(v, +t.d.hm || 1); t.d.hc = v; if (v > 0 && t.d.ds) delete t.d.ds; paint(hpEd); saveTok(hpEd);
    }
    /* murs, fenetres, portes, lumieres, brouillard */
    let pen = null, penKind = 'wall', penPrev = null, prevFog = false;
    const penOpts = { lock: false, sec: false, lr: 40, lc: 'y' };
    const WK = { wall: ['Mur', '#ff9a4d'], win: ['Fenêtre', '#6fd3ff'], door: ['Porte', '#f2d78d'], light: ['Lampe', '#ffe27a'], pin: ['Repère', '#e8c46a'] };
    const GLY = {
      door: '<rect x="-5" y="-7" width="10" height="14" rx="1"/><circle cx="2.5" cy=".5" r="1" fill="currentColor" stroke="none"/>',
      doorO: '<path d="M-5 -7L3 -5v14l-8-2z"/><path d="M-5 -7V7"/>',
      win: '<rect x="-6" y="-6" width="12" height="12" rx="1"/><path d="M0 -6V6M-6 0H6"/>',
      winO: '<path d="M-6 -6L2 -4v8l-8 2z"/><path d="M-6 -6V6"/>',
      lock: '<rect x="-3" y="-1" width="6" height="5" rx=".8" fill="currentColor"/><path d="M-2 -1V-3a2 2 0 0 1 4 0V-1"/>'
    };
    const mid = d => [(d.x1 + d.x2) / 2, (d.y1 + d.y2) / 2];
    function icon(w) {
      const d = w.d, c = (WK[d.k] || WK.wall)[1], [mx, my] = mid(d), sk = 1 / cam.k;
      const g = d.k === 'door' ? (d.open ? GLY.doorO : GLY.door) : (d.open ? GLY.winO : GLY.win);
      return `<g class="vtt-wi vtt-wl" data-id="${esc(w.id)}" transform="translate(${mx} ${my}) scale(${sk})"><g class="ic"><circle r="13" fill="#0a1220" fill-opacity=".92" stroke="${c}" stroke-width="2"${d.sec ? ' stroke-dasharray="3 3"' : ''}/><g stroke="${c}" stroke-width="1.7" fill="none" stroke-linejoin="round" stroke-linecap="round" color="${c}" transform="scale(.9)">${g}</g>${d.lock && !d.open ? `<g transform="translate(9 9)" stroke="#ff7a86" color="#ff7a86" stroke-width="1.4" fill="none"><circle r="6.5" fill="#0a1220" stroke="#ff7a86"/><g transform="scale(.75)">${GLY.lock}</g></g>` : ''}</g></g>`;
    }
    /* reperes : epingles posees par le MJ (lieux a retenir). Coordonnees normalisees nx, ny = memes que les pos de l'atlas. */
    function pinLines(n) {
      const ws = n.split(/\s+/).filter(Boolean); if (n.length <= 14 || ws.length < 2) return [n];
      const best = k => { /* coupe en k lignes aux espaces, en equilibrant la longueur */
        if (k === 2) { let b = null; for (let i = 1; i < ws.length; i++) { const a = ws.slice(0, i).join(' '), c = ws.slice(i).join(' '), m = Math.max(a.length, c.length); if (!b || m < b.m) b = { m, l: [a, c] }; } return b; }
        const t = Math.ceil(n.length / k), l = []; let cur = ''; ws.forEach(x => { if (cur && (cur + ' ' + x).length > t && l.length < k - 1) { l.push(cur); cur = x; } else cur = cur ? cur + ' ' + x : x; }); l.push(cur); return { m: Math.max(...l.map(x => x.length)), l };
      };
      const b2 = best(2); return b2.m <= 17 || ws.length < 3 ? b2.l : best(3).l;
    }
    function pinSvg(w) {
      const d = w.d, sk = 1 / cam.k, hid = !!d.gm, c = hid ? '#9aa6b8' : '#e8c46a', ls = d.n ? pinLines(String(d.n)) : [], lh = 12, tw = Math.round(Math.max(0, ...ls.map(x => x.length)) * 5.7 + 12), th = ls.length * lh + 6;
      const lab = ls.length ? `<g transform="translate(${-tw / 2} 12)"><rect width="${tw}" height="${th}" rx="3" fill="#0a1220" fill-opacity=".8"${hid ? ` stroke="${c}" stroke-opacity=".6" stroke-dasharray="3 3"` : ''}/><text font-size="10.5" font-weight="600" fill="#f1e7cc" text-anchor="middle" style="font-family:inherit">${ls.map((x, i) => `<tspan x="${tw / 2}" y="${lh * (i + 1) - 1}">${esc(x)}</tspan>`).join('')}</text></g>` : '';
      return `<g class="vtt-wl vtt-pin${hid ? ' hid' : ''}" data-id="${esc(w.id)}" transform="translate(${d.x1} ${d.y1}) scale(${sk})"${hid ? ' opacity=".75"' : ''}><path d="M0 -9L9 0L0 9L-9 0Z" fill="${hid ? '#0a1220' : c}" stroke="#0a1220" stroke-width="1.6" stroke-linejoin="round"${hid ? ` style="stroke:${c};stroke-dasharray:2.5 2"` : ''}/>${hid ? '<path d="M-6 6L6 -6" stroke="#ff7a86" stroke-width="1.6" stroke-linecap="round"/>' : ''}${lab}</g>`;
    }
    function addPin(w, label) { const id = rid(); S.walls.set(id, { id, rev: 0, d: { k: 'pin', x1: w.x, y1: w.y, x2: w.x, y2: w.y, n: label, gm: false, nx: +(w.x / (W || 1)).toFixed(4), ny: +(w.y / (H || 1)).toFixed(4) } }); saveWall(id); paintWalls(); }
    /* ---- zones d'effet libres (eau, riviere, toile, acide, feu, lampe) : calque sous les tokens, stockees dans S.walls (k:'zone') ---- */
    const fz = $('.vtt-fz', host), fzI = new Map(), FZA = { water: 70, river: 70, web: 70, acid: 70, fire: 70, lamp: 70 }, FZC = ['255,170,60', '255,225,150', '130,190,255', '130,255,160', '255,110,110'];
    let fzKind = '', fzSel = '', fzDraw = null, fzRedo = '', fzT = {}, fzUT = 0;
    const fzList = () => { const o = []; S.walls.forEach(w => { if (w.d.k === 'zone') o.push(w); }); return o; };
    function fzSync() { if(disposed)return;
      if (!window.FXZ) return; const seen = new Set();
      fzList().forEach(w => {
        const d = w.d; seen.add(w.id); const sig = JSON.stringify([d.z, d.pts, d.w, d.r, d.c, d.sz, d.pe]), spec = { k: d.z, pts: d.pts, w: d.w, r: d.r, c: d.c, a: d.a, sp: d.sp, sz: d.sz, pe: d.pe }; let o = fzI.get(w.id);
        if (!o) { o = { sig, it: FXZ.create(spec) }; fz.appendChild(o.it.el); fzI.set(w.id, o); } else if (o.sig !== sig) { o.sig = sig; o.it.update(spec); }
        o.it.alpha(d.a == null ? 70 : d.a); o.it.speed(d.sp);
      });
      const sight = segsSight();
      S.walls.forEach(w => {
        const d = w.d; if (d.k !== 'light' || d.on === false) return; const id = 'L' + w.id, R = (+d.r || 30) / 5 * cell(), rgb = d.cc || LAMPC[d.c || 'y'] && LAMPC[d.c || 'y'][2].join(',') || '255,176,72';
        const clip = visPoly(d.x1, d.y1, R * 1.2, sight).map(q => [Math.round(q[0]), Math.round(q[1])]), sig = JSON.stringify([R, d.x1, d.y1, rgb, clip]), spec = { k: 'lamp', pts: [[d.x1, d.y1]], r: R, c: rgb, a: d.a, fl: d.fl, clip: clip.length > 2 ? clip : null }; seen.add(id);
        let o = fzI.get(id); if (!o) { o = { sig, it: FXZ.create(spec) }; fz.appendChild(o.it.el); fzI.set(id, o); } else if (o.sig !== sig) { o.sig = sig; o.it.update(spec); }
        o.it.alpha(d.a == null ? 70 : d.a);
      });
      fzI.forEach((o, id) => { if (!seen.has(id)) { o.it.destroy(); fzI.delete(id); } });
      if (fzSel && !S.walls.has(fzSel)) fzSel = '';
    }
    function fzUpd(id, now) {
      const w = S.walls.get(id), o = fzI.get(id); if (!w || !o) return; const t = Date.now();
      if (!now && t - fzUT < 70) return; fzUT = t; const d = w.d; o.sig = JSON.stringify([d.z, d.pts, d.w, d.r, d.c, d.sz, d.pe]); o.it.update({ k: d.z, pts: d.pts, w: d.w, r: d.r, c: d.c, a: d.a, sp: d.sp, sz: d.sz, pe: d.pe });
    }
    function fzSave(id, now) { clearTimeout(fzT[id]); const go = () => { const w = S.walls.get(id); if (!w) return; if (w.d.k === 'light') { saveWall(id); return; } const c = FXZ.centroid(w.d.pts || [[0, 0]]); w.d.x1 = w.d.x2 = Math.round(c[0]); w.d.y1 = w.d.y2 = Math.round(c[1]); saveWall(id); }; if (now) go(); else fzT[id] = setTimeout(go, 350); }
    function fzHit(x, y, any) {
      let lh = null; S.walls.forEach(w => { const d = w.d; if (d.k === 'light' && Math.hypot(x - d.x1, y - d.y1) < Math.max(22 / cam.k, (+d.r || 30) / 5 * cell() * .22)) lh = w; }); if (lh) return lh;
      const l = fzList().reverse();
      for (const w of l) {
        const d = w.d; if ((d.lock && !any) || !d.pts || !d.pts.length) continue; const p = d.pts;
        if (d.z === 'lamp') { if (Math.hypot(x - p[0][0], y - p[0][1]) < Math.max(24, (+d.r || 150) * .25)) return w; continue; }
        if (d.z === 'river') { const hw = (+d.w || 80) * .9; for (let i = 0; i < p.length - 1; i++) { const ax = p[i][0], ay = p[i][1], bx = p[i + 1][0], by = p[i + 1][1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)); if (Math.hypot(x - ax - dx * u, y - ay - dy * u) < hw) return w; } continue; }
        let ins = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) ins = !ins; }
        if (ins) return w;
      }
      return null;
    }
    function fzHandles() {
      if (!gm || tool !== 'fz') return '';
      let h = ''; const r = 8 / cam.k;
      if (fzDraw && fzDraw.length > 1) h += `<polyline points="${fzDraw.map(q => q.join(',')).join(' ')}" fill="none" stroke="#f2d78d" stroke-width="${3 / cam.k}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${8 / cam.k} ${6 / cam.k}"/>`;
      { const lw = fzSel && S.walls.get(fzSel); if (lw && lw.d.k === 'light') { const d = lw.d, R = (+d.r || 30) / 5 * cell(); h += `<circle cx="${d.x1}" cy="${d.y1}" r="${R}" fill="none" stroke="#f2d78d" stroke-opacity=".45" stroke-width="${1.5 / cam.k}" stroke-dasharray="${8 / cam.k} ${6 / cam.k}"/><circle class="fzh" data-i="r" cx="${d.x1 + R}" cy="${d.y1}" r="${r}" fill="#f2d78d" stroke="#0a1220" stroke-width="${2 / cam.k}" style="pointer-events:all;cursor:ew-resize"/>`; } }
      fzList().forEach(w => {
        const d = w.d, p = d.pts || []; if (!p.length) return; const on = w.id === fzSel;
        if (d.lock) { h += `<text x="${p[0][0]}" y="${p[0][1]}" font-size="${16 / cam.k}" text-anchor="middle" fill="#ff7a86" opacity=".7">&#128274;</text>`; return; }
        if (!on) { if (d.z === 'lamp') h += `<circle cx="${p[0][0]}" cy="${p[0][1]}" r="${6 / cam.k}" fill="none" stroke="#f2d78d" stroke-opacity=".5" stroke-width="${1.5 / cam.k}"/>`; else h += `<polyline points="${p.concat(FXZ.CLOSED[d.z] ? [p[0]] : []).map(q => q.join(',')).join(' ')}" fill="none" stroke="#f2d78d" stroke-opacity=".3" stroke-width="${1.5 / cam.k}" stroke-dasharray="${6 / cam.k} ${5 / cam.k}"/>`; return; }
        if (d.z !== 'lamp') h += `<polyline points="${p.concat(FXZ.CLOSED[d.z] ? [p[0]] : []).map(q => q.join(',')).join(' ')}" fill="none" stroke="#f2d78d" stroke-width="${2 / cam.k}"/>`;
        else h += `<circle cx="${p[0][0]}" cy="${p[0][1]}" r="${(+d.r || 150)}" fill="none" stroke="#f2d78d" stroke-opacity=".5" stroke-width="${1.5 / cam.k}" stroke-dasharray="${8 / cam.k} ${6 / cam.k}"/>`;
        if (d.z === 'lamp') h += `<circle class="fzh" data-i="r" cx="${p[0][0] + (+d.r || 150)}" cy="${p[0][1]}" r="${r}" fill="#f2d78d" stroke="#0a1220" stroke-width="${2 / cam.k}" style="pointer-events:all;cursor:ew-resize"/>`;
        p.forEach((q, i) => { h += `<circle class="fzh" data-i="${i}" cx="${q[0]}" cy="${q[1]}" r="${d.z === 'lamp' ? r * 1.3 : r}" fill="#0a1220" fill-opacity=".9" stroke="#f2d78d" stroke-width="${2 / cam.k}" style="pointer-events:all;cursor:grab"/>`; });
      });
      return h;
    }
    function fzDown(ev, w) {
      const hd = ev.target.closest && ev.target.closest('.fzh');
      if (hd && fzSel && S.walls.has(fzSel)) { const d = S.walls.get(fzSel).d; gesture = { type: 'fzh', id: fzSel, i: hd.dataset.i === 'r' ? 'r' : +hd.dataset.i, start: w, orig: (d.pts || [[d.x1, d.y1]]).map(q => q.slice()) }; return; }
      if (fzKind === 'lamp') {
        const id = rid(), x = Math.round(w.x), y = Math.round(w.y); S.walls.set(id, { id, rev: 0, d: { k: 'light', x1: x, y1: y, x2: x, y2: y, r: 30, c: 'y', on: true, a: 70, fl: 70 } });
        fzSel = id; fzKind = ''; fzRedo = ''; saveWall(id); paintWalls(); popFz(); return;
      }
      if (fzKind) { gesture = { type: 'fzd', kind: fzKind, pts: [[w.x, w.y]], redo: fzRedo }; fzDraw = gesture.pts; return; }
      const z = fzHit(w.x, w.y);
      if (z) { fzSel = z.id; gesture = { type: 'fzh', id: z.id, i: -1, start: w, orig: (z.d.pts || [[z.d.x1, z.d.y1]]).map(q => q.slice()) }; paintWalls(); popFz(); return; }
      if (fzSel) { fzSel = ''; paintWalls(); popFz(); }
      gesture = { type: 'pan', x: ev.clientX, y: ev.clientY, cx: cam.x, cy: cam.y };
    }
    function fzMove(g, w) {
      const z = S.walls.get(g.id); if (!z) return; const dx = w.x - g.start.x, dy = w.y - g.start.y;
      if (z.d.k === 'light') { if (g.i === 'r') z.d.r = Math.max(5, Math.round(Math.hypot(w.x - g.orig[0][0], w.y - g.orig[0][1]) / cell() * 5)); else { z.d.x1 = z.d.x2 = Math.round(g.orig[0][0] + dx); z.d.y1 = z.d.y2 = Math.round(g.orig[0][1] + dy); } paintWalls(); return; }
      if (g.i === 'r') { z.d.r = Math.max(cell() * .5, Math.round(Math.hypot(w.x - g.orig[0][0], w.y - g.orig[0][1]))); fzUpd(g.id); paintWalls(); return; }
      z.d.pts = g.orig.map((q, i) => (g.i < 0 || g.i === i) ? [Math.round(q[0] + dx), Math.round(q[1] + dy)] : q.slice());
      fzUpd(g.id); paintWalls();
    }
    function fzEnd(g) {
      fzDraw = null; const k = g.kind, closed = !!FXZ.CLOSED[k]; let pts = g.pts; const bb = FXZ.bbox(pts, 0);
      if (pts.length < 3 || (bb.w < 14 && bb.h < 14)) { paintWalls(); return; }
      pts = k === 'river' ? FXZ.clean(pts, closed, Math.max(14, (W || 1400) / 80), 8) : FXZ.clean(pts, closed, Math.max(4, (W || 1400) / 300)); if (pts.length < (closed ? 3 : 2)) { paintWalls(); return; }
      let id = g.redo || rid(), old = g.redo ? S.walls.get(g.redo) : null;
      if (old) old.d.pts = pts; else { const d = { k: 'zone', z: k, pts, a: FZA[k] }; if (k === 'river') d.w = Math.round(cell() * 1.5); S.walls.set(id, { id, rev: 0, d }); }
      fzSel = id; fzKind = ''; fzRedo = ''; fzSave(id, true); paintWalls(); popFz();
    }
    function popFz() {
      if (tool !== 'fz') return; const z = fzSel ? S.walls.get(fzSel) : null, d = z ? z.d : null, kb = (k, n) => `<button type="button" data-k="fzk" data-v="${k}" class="${fzKind === k ? 'on' : ''}">${n}</button>`;
      const st = (k, v, m, p) => `<span class="st"><button type="button" data-k="${m}" aria-label="Moins">-</button><input type="text" inputmode="numeric" data-k="${k}" value="${v}" autocomplete="off" readonly><button type="button" data-k="${p}" aria-label="Plus">+</button></span>`;
      const ks = (window.FXZ && FXZ.KINDS) || {};
      let h = `<div class="pg"><b>Animations</b></div><div class="pr fzk">${Object.keys(ks).map(k => kb(k, ks[k])).join('')}</div>`;
      h += `<small class="fzh2">${fzKind ? (fzKind === 'lamp' ? 'Clique sur la map pour poser la lampe' : (fzKind === 'river' ? 'Trace le cours de la rivière (un trait)' : 'Trace le contour de la zone')) : 'Choisis un effet puis trace sur la map. Clique une zone pour la modifier : poignées pour la déformer, glisse l\'intérieur pour la déplacer.'}</small>`;
      if (d && d.k === 'light') {
        const hx = v => '#' + v.split(',').map(n => (+n).toString(16).padStart(2, '0')).join(''), cur = d.cc || (LAMPC[d.c || 'y'] || LAMPC.y)[2].join(',');
        h += `<div class="pg sep"><b>Lampe</b></div><label>Transparence : <span class="fzav">${Math.min(70, d.a == null ? 70 : d.a)}</span><input type="range" min="0" max="70" step="1" data-k="fza" value="${Math.min(70, d.a == null ? 70 : d.a)}"></label><label>Taille : <span class="fzrv">${(+d.r || 30) / 5}</span> cases<input type="range" min="1" max="30" step="0.5" data-k="fzr" value="${(+d.r || 30) / 5}"></label><label>Animation : <span class="fzflv">${d.fl == null ? 70 : d.fl}</span> (0 fixe, 100 vive)<input type="range" min="0" max="100" step="1" data-k="fzfl" value="${d.fl == null ? 70 : d.fl}"></label><div class="pr" style="align-items:center">${Object.keys(LAMPC).map(c => `<button type="button" data-k="fzck" data-v="${c}" aria-label="${LAMPC[c][0]}" style="background:rgb(${LAMPC[c][2].join(',')});width:26px;height:26px;min-width:26px;flex:none;border-radius:50%;padding:0;${!d.cc && (d.c || 'y') === c ? 'box-shadow:0 0 0 2px #14110c,0 0 0 4px #fff;transform:scale(1.15)' : ''}"></button>`).join('')}<input type="color" data-k="fzcc" value="${hx(cur)}" style="width:34px;height:28px;padding:0;border:0;background:none;flex:none" aria-label="Couleur libre"></div>`;
      } else if (d) {
        h += `<div class="pg sep"><b>${ks[d.z] || 'Zone'} sélectionnée</b></div><label>Transparence : <span class="fzav">${Math.min(70, d.a == null ? 70 : d.a)}</span><input type="range" min="0" max="70" step="1" data-k="fza" value="${Math.min(70, d.a == null ? 70 : d.a)}"></label>`;
        if (d.z !== 'lamp') h += `<label>${d.z === 'river' ? 'Vitesse du courant' : 'Vitesse d\'animation'} : <span class="fzsv">${d.sp == null ? 100 : d.sp}</span><input type="range" min="0" max="100" step="1" data-k="fzsp" value="${d.sp == null ? 100 : d.sp}"></label>`;
        if (d.z === 'water') h += `<div class="pr" style="align-items:center">${WATC.map(c => swk('fzwc', c, c === (d.c || WATC[0]))).join('').replace(/data-fzwc=/g, 'data-k="fzwc" data-v=')}<input type="color" data-k="fzwcc" value="${hxc(d.c || WATC[0])}" style="width:34px;height:28px;padding:0;border:0;background:none;flex:none" aria-label="Couleur libre"></div><label>Taille des motifs : <span class="fzszv">${d.sz == null ? 50 : d.sz}</span><input type="range" min="10" max="100" step="1" data-k="fzsz" value="${d.sz == null ? 50 : d.sz}"></label><label>Perspective (loin) : <span class="fzpev">${d.pe == null ? 0 : d.pe}</span><input type="range" min="0" max="100" step="1" data-k="fzpe" value="${d.pe == null ? 0 : d.pe}"></label>`;
        if (d.z === 'river') h += `<label>Largeur (cases)${st('fzw', Math.round(2 * (+d.w || 80) / cell() * 2) / 2, 'fzwm', 'fzwp')}</label>`;
        if (d.z === 'lamp') h += `<label>Taille : <span class="fzrv">${Math.round((+d.r || 150) / cell() * 2) / 2}</span> cases<input type="range" min="1" max="30" step="0.5" data-k="fzr" value="${Math.round((+d.r || 150) / cell() * 2) / 2}"></label><div class="pr">${FZC.map(c => `<button type="button" data-k="fzc" data-v="${c}" style="background:rgb(${c});width:26px;height:26px;min-width:26px;flex:none;border-radius:50%;padding:0;${d.c === c ? 'box-shadow:0 0 0 2px #14110c,0 0 0 4px #fff;transform:scale(1.15)' : ''}" aria-label="Couleur"></button>`).join('')}</div>`;
        else h += `<label>Taille ${st('fzs', '', 'fzsm', 'fzsp')}</label>`;
        h += `<div class="pr"><button type="button" data-k="fzredo">Retracer</button><button type="button" data-k="fzlock">${d.lock ? 'Déverrouiller' : 'Verrouiller'}</button></div>`;
      }
      pop.innerHTML = h;
    }
    function fzPop(b) {
      const k = b.dataset.k, z = fzSel ? S.walls.get(fzSel) : null, d = z ? z.d : null;
      if (k === 'fzk') { fzKind = fzKind === b.dataset.v ? '' : b.dataset.v; fzRedo = ''; popFz(); return; }
      if (k === 'fzsel') { fzSel = b.dataset.v; fzKind = ''; paintWalls(); popFz(); return; }
      if (!d) return;
      if (k === 'fzdel') { const id = fzSel; fzSel = ''; delWall(id); popFz(); return; }
      if (k === 'fzlock') { d.lock = !d.lock; fzSave(fzSel, true); paintWalls(); popFz(); return; }
      if (k === 'fzredo') { fzKind = d.z; fzRedo = fzSel; popFz(); return; }
      if (k === 'fzck') { d.c = b.dataset.v; delete d.cc; paintWalls(); fzSave(fzSel); popFz(); return; }
      if (k === 'fzwc') { d.c = b.dataset.v; fzUpd(fzSel, true); fzSave(fzSel); popFz(); return; }
      if (k === 'fzc') { d.c = b.dataset.v; fzUpd(fzSel, true); fzSave(fzSel); popFz(); return; }
      if (k === 'fzwm' || k === 'fzwp') d.w = Math.max(cell() * .5, (+d.w || 80) + (k === 'fzwp' ? 1 : -1) * cell() * .25);
      else if (k === 'fzrm' || k === 'fzrp') d.r = Math.max(cell(), (+d.r || 150) + (k === 'fzrp' ? 1 : -1) * cell() * .5);
      else if (k === 'fzsm' || k === 'fzsp') { const f = k === 'fzsp' ? 1.1 : 1 / 1.1, c = FXZ.centroid(d.pts); d.pts = d.pts.map(q => [Math.round(c[0] + (q[0] - c[0]) * f), Math.round(c[1] + (q[1] - c[1]) * f)]); if (d.z === 'river') d.w = Math.round((+d.w || 80) * f); }
      else return;
      fzUpd(fzSel, true); fzSave(fzSel); paintWalls(); popFz();
    }
    pop.addEventListener('input', ev => {
      const r = ev.target, k = r.dataset && r.dataset.k; if (!k || !['fza', 'fzsp', 'fzr', 'fzfl', 'fzcc', 'fzwcc', 'fzsz', 'fzpe'].includes(k) || !fzSel) return; const z = S.walls.get(fzSel); if (!z) return; const lt = z.d.k === 'light', o = fzI.get(lt ? 'L' + fzSel : fzSel), set = (c, v) => { const l = pop.querySelector(c); if (l) l.textContent = v; };
      if (k === 'fza') { z.d.a = +r.value; if (o) o.it.alpha(z.d.a); set('.fzav', r.value); }
      else if (k === 'fzr') { z.d.r = lt ? Math.round(+r.value * 5) : Math.round(+r.value * cell()); fzUpd(fzSel); set('.fzrv', r.value); paintWalls(); }
      else if (k === 'fzfl') { z.d.fl = +r.value; paintWalls(); set('.fzflv', r.value); }
      else if (k === 'fzcc') { const v = r.value, n = [1, 3, 5].map(x => parseInt(v.slice(x, x + 2), 16)); z.d.cc = n.join(','); paintWalls(); }
      else if (k === 'fzwcc') { z.d.c = [1, 3, 5].map(x => parseInt(r.value.slice(x, x + 2), 16)).join(','); fzUpd(fzSel, true); }
      else if (k === 'fzsz' || k === 'fzpe') { z.d[k === 'fzsz' ? 'sz' : 'pe'] = +r.value; fzUpd(fzSel, true); set(k === 'fzsz' ? '.fzszv' : '.fzpev', r.value); }
      else { z.d.sp = +r.value; if (o) o.it.speed(z.d.sp); set('.fzsv', r.value); }
      fzSave(fzSel);
    });
    function paintWalls(cameraOnly=false) {
      wallScale=cam.k;
      wallsEl.setAttribute('width', W || 1); wallsEl.setAttribute('height', H || 1);
      let h = '';
      S.walls.forEach(w => {
        const d = w.d, c = (WK[d.k] || WK.wall)[1];
        if (d.k === 'zone') return;
        if (d.k === 'pin') { if (d.gm && !gm) return; h += pinSvg(w); return; }
        if (d.k === 'light') {
          if (!gm || tool !== 'pen') return;
          const r = (+d.r || 40) / 5 * cell(), lcol = lampOf(d)[1];
          h += `<g class="vtt-wl vtt-lamp" data-id="${esc(w.id)}"><circle cx="${d.x1}" cy="${d.y1}" r="${r}" fill="${d.on === false ? 'none' : lcol + '14'}" stroke="${lcol}" stroke-opacity=".35" stroke-dasharray="${8 / cam.k} ${8 / cam.k}" stroke-width="${1.5 / cam.k}" pointer-events="none"/><circle cx="${d.x1}" cy="${d.y1}" r="${9 / cam.k}" fill="${d.on === false ? '#2a2f3a' : lcol}" stroke="#0a1220" stroke-width="${2 / cam.k}" style="pointer-events:all;cursor:pointer"/></g>`;
          return;
        }
        if (gm) {
          const dash = d.k === 'win' || d.sec ? ` stroke-dasharray="${10 / cam.k} ${6 / cam.k}"` : '', op = (d.k !== 'wall' && d.open) ? ' opacity=".3"' : '', col = d.lock && d.k !== 'wall' ? '#ff7a86' : c;
          h += `<g class="vtt-wl" data-id="${esc(w.id)}"><line x1="${d.x1}" y1="${d.y1}" x2="${d.x2}" y2="${d.y2}" stroke="transparent" stroke-width="${18 / cam.k}" class="hit"/><line x1="${d.x1}" y1="${d.y1}" x2="${d.x2}" y2="${d.y2}" stroke="${col}" stroke-width="${(d.k === 'door' ? 7 : 5) / cam.k}" stroke-linecap="round"${dash}${op} pointer-events="none"/></g>`;
        }
        if (d.k !== 'wall' && (gm || !d.sec)) h += icon(w);
      });
      if (gm) h += (penPrev ? `<line x1="${penPrev.x1}" y1="${penPrev.y1}" x2="${penPrev.x2}" y2="${penPrev.y2}" stroke="${(WK[penKind] || WK.wall)[1]}" stroke-width="${5 / cam.k}" stroke-linecap="round" stroke-dasharray="${8 / cam.k} ${6 / cam.k}" opacity=".85"/>` : '') + (pen ? `<circle cx="${pen.x}" cy="${pen.y}" r="${6 / cam.k}" fill="${(WK[penKind] || WK.wall)[1]}"/>` : '');
      h += fzHandles();
      wallsEl.innerHTML = h;
      if(!cameraOnly)fzSync();
      fogQ();
    }
    const paintPen = () => { penPrev = null; paintWalls(); };
    function penPt(x, y, free) {
      let best = null, bd = 12 / cam.k;
      S.walls.forEach(w => { if (w.d.k === 'light' || w.d.k === 'pin') return; [[w.d.x1, w.d.y1], [w.d.x2, w.d.y2]].forEach(p => { const dd = Math.hypot(p[0] - x, p[1] - y); if (dd < bd) { bd = dd; best = { x: p[0], y: p[1] }; } }); });
      if (best) return best;
      if (S.grid.on && !free) { const c = cell(), ox = +S.grid.ox || 0, oy = +S.grid.oy || 0; return { x: Math.round((x - ox) / c) * c + ox, y: Math.round((y - oy) / c) * c + oy }; }
      return { x: Math.round(x), y: Math.round(y) };
    }
    function addWall(a, b) {
      if (Math.hypot(b.x - a.x, b.y - a.y) < 4) return;
      const id = rid(), d = { k: penKind, x1: a.x, y1: a.y, x2: b.x, y2: b.y, open: false };
      if (penKind !== 'wall') { if (penOpts.lock) d.lock = true; if (penOpts.sec) d.sec = true; }
      S.walls.set(id, { id, rev: 0, d }); saveWall(id); paintWalls();
    }
    function addLight(p) { const id = rid(); S.walls.set(id, { id, rev: 0, d: { k: 'light', x1: p.x, y1: p.y, x2: p.x, y2: p.y, r: penOpts.lr, c: penOpts.lc, on: true } }); saveWall(id); paintWalls(); }
    function popPen() {
      const bt = (k, n) => `<button type="button" data-k="pk" data-v="${k}" class="${penKind === k ? 'on' : ''}">${n}</button>`;
      const ck = (k, label, v) => `<label class="tg"><input type="checkbox" data-k="${k}" ${v ? 'checked' : ''}><span>${label}</span></label>`;
      const st = (k, v, m, p) => `<span class="st"><button type="button" data-k="${m}" aria-label="Moins">-</button><input type="text" inputmode="numeric" data-k="${k}" value="${v}" autocomplete="off"><button type="button" data-k="${p}" aria-label="Plus">+</button></span>`;
      pop.innerHTML = `<div class="pg"><b>Vision</b></div><div class="pr pr2">${bt('wall', 'Mur')}${bt('win', 'Fenêtre')}${bt('door', 'Porte')}</div>`
        + (penKind === 'door' || penKind === 'win' ? ck('lock', 'Verrouillée', penOpts.lock) + ck('sec', 'Secrète (icône cachée aux joueurs)', penOpts.sec) : '')
        + (penKind === 'light' ? `<label>Rayon de la lampe (ft)${st('lr', penOpts.lr, 'lrm', 'lrp')}</label><div class="pg"><b>Couleur</b></div><div class="pr pr2 lampc">${Object.keys(LAMPC).map(k => `<button type="button" data-k="lc" data-v="${k}" class="${penOpts.lc === k ? 'on' : ''}" title="${LAMPC[k][0]}"><i style="background:${LAMPC[k][1]}"></i>${LAMPC[k][0]}</button>`).join('')}</div>` : '')
        + `<p class="ph">${penKind === 'erase' ? 'Clique un segment ou une lampe pour le supprimer.' : penKind === 'light' ? 'Clique pour poser une lampe. Clic sur une lampe : allumer ou éteindre.' : 'Clique pour poser un point, clique de nouveau pour tracer la ligne droite et enchaîner. Échap ou double clic pour terminer. Maj : angle libre.'}</p>
        <div class="pg sep"><b>Brouillard</b></div>${ck('vis', 'Vision dynamique des joueurs', S.opt.vis)}<label>Vision des PJ (ft)${st('vr', S.opt.vr, 'vrm', 'vrp')}</label>${ck('prev', 'Aperçu joueur (moi seul)', prevFog)}<button type="button" data-k="xreset">Réinitialiser l'exploration</button>`;
    }
    /* ---- geometrie : visibilite ---- */
    const segsSight = () => { const o = []; S.walls.forEach(w => { const d = w.d; if (d.k === 'wall' || (d.k === 'door' && !d.open)) o.push([d.x1, d.y1, d.x2, d.y2]); }); return o; };
    const segsMove = () => { const o = []; S.walls.forEach(w => { const d = w.d; if (d.k === 'wall' || ((d.k === 'door' || d.k === 'win') && !d.open)) o.push([d.x1, d.y1, d.x2, d.y2]); }); return o; };
    const cross = (ax, ay, bx, by) => ax * by - ay * bx;
    function segHit(p, q, s) {
      const rx = q[0] - p[0], ry = q[1] - p[1], sx = s[2] - s[0], sy = s[3] - s[1], den = cross(rx, ry, sx, sy);
      if (Math.abs(den) < 1e-9) return false;
      const t = cross(s[0] - p[0], s[1] - p[1], sx, sy) / den, u = cross(s[0] - p[0], s[1] - p[1], rx, ry) / den;
      return t > 0 && t < 1 && u >= 0 && u <= 1;
    }
    const blockedMove = (x0, y0, x1, y1) => { const a = [x0, y0], b = [x1, y1]; return segsMove().some(sg => segHit(a, b, sg)); };
    function visPoly(px, py, R, segs) {
      const bb = [[px - R, py - R, px + R, py - R], [px + R, py - R, px + R, py + R], [px + R, py + R, px - R, py + R], [px - R, py + R, px - R, py - R]];
      const sg = segs.filter(s => Math.max(s[0], s[2]) >= px - R && Math.min(s[0], s[2]) <= px + R && Math.max(s[1], s[3]) >= py - R && Math.min(s[1], s[3]) <= py + R).concat(bb);
      const ang = [];
      sg.forEach(s => { [[s[0], s[1]], [s[2], s[3]]].forEach(e => { const a = Math.atan2(e[1] - py, e[0] - px); ang.push(a - 1e-4, a, a + 1e-4); }); });
      ang.sort((a, b) => a - b);
      const pts = [];
      ang.forEach(a => {
        const dx = Math.cos(a), dy = Math.sin(a); let best = Infinity;
        for (let i = 0; i < sg.length; i++) {
          const s = sg[i], sx = s[2] - s[0], sy = s[3] - s[1], den = cross(dx, dy, sx, sy); if (Math.abs(den) < 1e-9) continue;
          const t = cross(s[0] - px, s[1] - py, sx, sy) / den, u = cross(s[0] - px, s[1] - py, dx, dy) / den;
          if (t >= 0 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t;
        }
        if (isFinite(best)) pts.push([px + dx * best, py + dy * best]);
      });
      return pts;
    }
    let fogQd = 0;
    const fogQ = () => { if (fogQd) return; fogQd = requestAnimationFrame(() => { fogQd = 0; paintFog(); }); };
    const myId = () => LS.get('lp-me') || '';
    function viewers() {
      const all = [...S.tokens.values()].filter(t => t.d.pj && !t.d.gm);
      if (gm) return all;
      const mine = all.filter(t => t.d.pj === myId());
      return mine.length ? mine : all;
    }
    /* memoire d'exploration : sauvegardee par map dans le navigateur (reduite, canal alpha) et rechargee au retour */
    const explKey = () => 'vtt-expl-' + S.id + (gm ? '-gm' : '');
    let explT = 0;
    function explSave() {
      clearTimeout(explT);
      explT = setTimeout(() => {
        try {
          const e = S.expl; if (!e || e.id !== S.id || e.busy) return; const k = Math.min(1, 480 / e.c.width), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(e.c.width * k)); c.height = Math.max(1, Math.round(e.c.height * k));
          c.getContext('2d').drawImage(e.c, 0, 0, c.width, c.height); localStorage.setItem(explKey(), JSON.stringify({ w: e.c.width, h: e.c.height, u: c.toDataURL('image/png') }));
        } catch (x) { /* quota ou stockage indisponible */ }
      }, 2500);
    }
    function explLoad(e) {
      try {
        const raw = localStorage.getItem(explKey()); if (!raw) return; const o = JSON.parse(raw); if (!o || !o.u || o.w !== e.c.width || o.h !== e.c.height) return;
        const im = new Image(); e.busy = true;
        im.onload = () => { e.busy = false; if (S.expl !== e) return; const x = e.c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'lighter'; x.drawImage(im, 0, 0, e.c.width, e.c.height); x.globalCompositeOperation = 'source-over'; fogQ(); };
        im.onerror = () => { e.busy = false; }; im.src = o.u;
      } catch (x) { /* ignore */ }
    }
    const fogOff = () => { fogC.style.display = 'none'; els.forEach(el => { el.classList.remove('fogged'); if (el._aus) Object.keys(el._aus).forEach(k => el._aus[k].classList.remove('fogged')); }); };
    function paintFog() {
      if (!W || !S.opt.vis || (gm && !prevFog)) return fogOff();
      const vs = viewers(); if (!vs.length) return fogOff();
      const sc = Math.min(1, 2400 / Math.max(W, H)), cw = Math.max(1, Math.round(W * sc)), ch = Math.max(1, Math.round(H * sc));
      if (fogC.width !== cw || fogC.height !== ch) { fogC.width = maskC.width = cw; fogC.height = maskC.height = ch; fogC.style.width = W + 'px'; fogC.style.height = H + 'px'; }
      const m = maskC.getContext('2d', { willReadFrequently: true });
      m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, cw, ch); m.setTransform(sc, 0, 0, sc, 0, 0); m.fillStyle = '#fff';
      const sight = segsSight(), px = ft => ft / 5 * cell(), R = Math.hypot(W, H);
      const lamps = []; S.walls.forEach(w => { if (w.d.k === 'light' && w.d.on !== false) { const r = px(+w.d.r || 40); lamps.push({ x: w.d.x1, y: w.d.y1, r, poly: visPoly(w.d.x1, w.d.y1, r, sight) }); } });
      const path = poly => { m.beginPath(); poly.forEach((q, i) => i ? m.lineTo(q[0], q[1]) : m.moveTo(q[0], q[1])); m.closePath(); };
      vs.forEach(t => {
        const poly = visPoly(t.d.x, t.d.y, R, sight); if (poly.length < 3) return;
        m.save(); path(poly); m.clip();
        { const rr = px(+S.opt.vr || 60), g = m.createRadialGradient(t.d.x, t.d.y, rr * .62, t.d.x, t.d.y, rr); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); m.fillStyle = g; m.beginPath(); m.arc(t.d.x, t.d.y, rr, 0, Math.PI * 2); m.fill(); m.fillStyle = '#fff'; }
        lamps.forEach(l => { if (l.poly.length < 3) return; m.save(); path(l.poly); m.clip(); { const g = m.createRadialGradient(l.x, l.y, l.r * .5, l.x, l.y, l.r); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); m.fillStyle = g; } m.beginPath(); m.arc(l.x, l.y, l.r, 0, Math.PI * 2); m.fill(); m.fillStyle = '#fff'; m.restore(); });
        m.restore();
      });
      if (!S.expl || S.expl.id !== S.id || S.expl.c.width !== cw) { const c = document.createElement('canvas'); c.width = cw; c.height = ch; S.expl = { id: S.id, c }; explLoad(S.expl); }
      const ex = S.expl.c.getContext('2d'); ex.setTransform(1, 0, 0, 1, 0, 0); ex.drawImage(maskC, 0, 0); explSave();
      const f = fogC.getContext('2d'); f.setTransform(1, 0, 0, 1, 0, 0); f.globalCompositeOperation = 'source-over'; f.globalAlpha = 1; f.clearRect(0, 0, cw, ch);
      f.fillStyle = gm ? 'rgba(4,6,10,.7)' : '#04060a'; f.fillRect(0, 0, cw, ch);
      f.globalCompositeOperation = 'destination-out'; f.globalAlpha = gm ? .45 : .5; f.drawImage(S.expl.c, 0, 0); f.globalAlpha = 1; f.drawImage(maskC, 0, 0);
      fogC.style.display = 'block';
      els.forEach((el, id) => { const t = S.tokens.get(id); if (!t || t.d.pj || gm) { el.classList.remove('fogged'); if (el._aus) Object.keys(el._aus).forEach(k => el._aus[k].classList.remove('fogged')); return; } el.classList.toggle('fogged', !(m.getImageData(Math.min(cw - 1, Math.max(0, Math.floor(t.d.x * sc))), Math.min(ch - 1, Math.max(0, Math.floor(t.d.y * sc))), 1, 1).data[3] > 24)); if (el._aus) Object.keys(el._aus).forEach(k => el._aus[k].classList.toggle('fogged', el.classList.contains('fogged'))); });
    }
    function onWallClick(id) {
      const w = S.walls.get(id); if (!w) return; const d = w.d;
      if (d.k === 'light') { if (!gm) return; d.on = d.on === false; saveWall(id); paintWalls(); return; }
      if (d.k !== 'door' && d.k !== 'win') return;
      if (d.lock && !d.open && !gm) { const e = wallsEl.querySelector(`.vtt-wi[data-id="${id}"]`); if (e) { e.classList.remove('shake'); void e.getBoundingClientRect(); e.classList.add('shake'); setTimeout(() => e.classList.remove('shake'), 450); } return; }
      d.open = !d.open; saveWall(id); paintWalls();
    }

    /* mesures : regle, cercle, cone 5e, cube, rayon */
    let meas = null, remoteM = null, measKind = 'line', measW = 5, lastMs = 0, tmrI = 0;
    function shapeOf(m) {
      const c = cell(), d = Math.hypot(m.bx - m.ax, m.by - m.ay);
      let ft = d / c * 5; if (m.k !== 'line') ft = Math.round(ft / 5) * 5;
      const L = ft / 5 * c, ang = Math.atan2(m.by - m.ay, m.bx - m.ax), dx = Math.cos(ang), dy = Math.sin(ang), qx = -dy, qy = dx, P = (a, b) => [m.ax + dx * a + qx * b, m.ay + dy * a + qy * b];
      if (m.k === 'circle') return { ft, circle: { x: m.ax, y: m.ay, r: L }, label: 'Rayon ' + ft + ' ft' };
      if (m.k === 'cone') return { ft, poly: [P(0, 0), P(L, L / 2), P(L, -L / 2)], label: 'Cône ' + ft + ' ft' };
      if (m.k === 'cube') return { ft, poly: [P(0, -L / 2), P(L, -L / 2), P(L, L / 2), P(0, L / 2)], label: 'Cube ' + ft + ' ft' };
      if (m.k === 'ray') { const hw = (m.wd || 5) / 5 * c / 2; return { ft, poly: [P(0, -hw), P(L, -hw), P(L, hw), P(0, hw)], label: 'Rayon ' + ft + ' × ' + (m.wd || 5) + ' ft' }; }
      return { ft: Math.round(d / c * 5 * 10) / 10, line: true, label: Math.round(d / c * 5 * 10) / 10 + ' ft' };
    }
    const inPoly = (x, y, poly) => { let o = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) o = !o; } return o; };
    /* distance parcourue pendant le déplacement d'un token : trait depuis le point de départ et pastille au-dessus du token (1 case = 5 ft) */
    function showDrag(g) {
      const o = g.orig[0], t = o && S.tokens.get(o.id), el = t && els.get(o.id);
      if (!t || !el || (!gm && invisible(t.d))) { dl.hidden = true; return; }
      dl.dataset.owner=o.id;
      const r = rect(), er = el.getBoundingClientRect(), X = x => x * cam.k + cam.x, Y = y => y * cam.k + cam.y;
      const c = cell(), cases = Math.hypot(t.d.x - o.x, t.d.y - o.y) / c, ft = Math.round(cases * 5 / 5) * 5;
      const ax = X(o.x), ay = Y(o.y), bx = X(t.d.x), by = Y(t.d.y);
      dl.hidden = false;
      dl.innerHTML = `<svg width="${r.width}" height="${r.height}"><line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"/><circle cx="${ax}" cy="${ay}" r="4"/></svg><b style="left:${er.left - r.left + er.width / 2}px;top:${er.top - r.top - 8}px">${ft} ft</b>`;
    }
    function renderMeas() {
      els.forEach(el => el.classList.remove('mh'));
      const list = [meas, remoteM].filter(Boolean);
      if (!list.length) { rl.hidden = true; rl.innerHTML = ''; return; }
      const r = rect(), X = x => x * cam.k + cam.x, Y = y => y * cam.k + cam.y; let svg = '', lab = '';
      list.forEach(m => {
        const sh = shapeOf(m), col = m.c || '#f2d78d'; let hits = 0;
        if (!sh.line) S.tokens.forEach((t, id) => { const el = els.get(id); if (!el || t.d.fx || (!gm && invisible(t.d))) return; const hit = sh.circle ? Math.hypot(t.d.x - sh.circle.x, t.d.y - sh.circle.y) <= sh.circle.r : inPoly(t.d.x, t.d.y, sh.poly); if (hit) { hits++; el.classList.add('mh'); } });
        if (sh.circle) svg += `<circle cx="${X(sh.circle.x)}" cy="${Y(sh.circle.y)}" r="${sh.circle.r * cam.k}" fill="${col}" fill-opacity=".16" stroke="${col}" stroke-width="2.5"/><circle cx="${X(m.ax)}" cy="${Y(m.ay)}" r="4" fill="${col}"/>`;
        else if (sh.poly) svg += `<polygon points="${sh.poly.map(q => X(q[0]) + ',' + Y(q[1])).join(' ')}" fill="${col}" fill-opacity=".16" stroke="${col}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${X(m.ax)}" cy="${Y(m.ay)}" r="4" fill="${col}"/>`;
        else svg += `<line x1="${X(m.ax)}" y1="${Y(m.ay)}" x2="${X(m.bx)}" y2="${Y(m.by)}" stroke="${col}" stroke-width="3" stroke-linecap="round"/><circle cx="${X(m.ax)}" cy="${Y(m.ay)}" r="4" fill="${col}"/><circle cx="${X(m.bx)}" cy="${Y(m.by)}" r="4" fill="${col}"/>`;
        lab += `<b style="left:${X(m.bx) + 12}px;top:${Y(m.by) + 8}px;border-color:${col};color:${col}">${esc(sh.label)}${sh.line ? '<small>' + Math.round(Math.hypot(m.bx - m.ax, m.by - m.ay) / cell() * 10) / 10 + ' cases</small>' : '<small>' + hits + ' cible' + (hits > 1 ? 's' : '') + '</small>'}</b>`;
      });
      rl.hidden = false; rl.innerHTML = `<svg width="${r.width}" height="${r.height}">${svg}</svg>` + lab;
    }
    function popMeas() {
      const bt = (k, n) => `<button type="button" data-k="mk" data-v="${k}" class="${measKind === k ? 'on' : ''}">${n}</button>`;
      const wb = w => `<button type="button" data-k="mw" data-v="${w}" class="${measW === w ? 'on' : ''}">${w} ft</button>`;
      pop.innerHTML = `<div class="pg"><b>Mesure</b></div><div class="pr pr2">${bt('line', 'Règle')}${bt('circle', 'Cercle')}${bt('cone', 'Cône')}${bt('cube', 'Cube')}${bt('ray', 'Rayon')}</div>`
        + (measKind === 'ray' ? `<label>Largeur du rayon<span class="pr">${wb(5)}${wb(10)}${wb(15)}</span></label>` : '')
        + `<p class="ph">${{ line: 'Glisse pour mesurer une distance en ft.', circle: 'Sphère, cylindre, explosion : le centre est le point de départ, le rayon suit la souris.', cone: 'Cône D&D 5e : la largeur au bout égale la longueur. Le sommet est le point de départ.', cube: 'Cube : le bord le plus proche est au point de départ, la taille suit la souris.', ray: 'Ligne large (éclair, rayon) : longueur suivie à la souris.' }[measKind]} Les tokens touchés sont entourés et comptés. Les autres joueurs voient la forme. Échap pour l'effacer.</p>`;
    }
    function popTimer() {
      const T = V.hooks.timer;
      if (!T) { pop.innerHTML = '<div class="pg"><b>Timer</b></div><p class="ph">Indisponible.</p>'; return; }
      const st = T.get();
      pop.innerHTML = `<div class="pg"><b>Timer</b></div><div class="tmv">${T.fmt()}</div><div class="pr">${!st.on ? '<button type="button" data-k="tgo">Lancer</button>' : st.run ? '<button type="button" data-k="tpause">Pause</button>' : '<button type="button" data-k="tgo">Reprendre</button>'}${st.on ? '<button type="button" data-k="tstop" class="red">Arrêter</button>' : ''}</div><p class="ph">Chronomètre rouge en haut à droite de la map chez tous les joueurs. Arrêter le fait disparaître.</p>`;
      clearInterval(tmrI); tmrI = setInterval(() => { const e = pop.querySelector('.tmv'); if (e && tool === 'timer' && !pop.hidden) e.textContent = T.fmt(); else clearInterval(tmrI); }, 500);
    }

    /* barre d'outils et reglages de grille */
    function setTool(t) {
      tool = t; closeMenu(); pop.style.left = pop.style.top = '';
      root.querySelectorAll('.vtt-tools [data-t]').forEach(b => { if (['sel', 'ping', 'ruler', 'grid', 'pen', 'timer', 'wx', 'fz', 'ph'].includes(b.dataset.t)) b.classList.toggle('on', b.dataset.t === t || (t === 'calib' && b.dataset.t === 'grid')); });
      root.dataset.tool = t;
      if (pen) { pen = null; paintPen(); }
      clearInterval(tmrI); if (t !== 'ruler' && meas) { meas = null; renderMeas(); send('meas', { k: null }); }
      if (t === 'ruler') { pop.hidden = false; popMeas(); } else if (t === 'timer') { pop.hidden = false; popTimer(); } else if (t === 'grid' || t === 'calib') { pop.hidden = false; popGrid(); } else if (t === 'pen') { pop.hidden = false; popPen(); } else if (t === 'fz') { pop.hidden = false; popFz(); } else pop.hidden = true;
      if (t !== 'fz' && (fzKind || fzSel)) { fzKind = ''; fzSel = ''; fzRedo = ''; }
      paintWalls();
    }
    function popGrid() {
      const g = S.grid;
      pop.innerHTML = `<div class="pg"><b>Grille</b><label class="tg"><input type="checkbox" data-k="on" ${g.on ? 'checked' : ''}><span>Afficher</span></label></div>
        <label>Taille d'une case (px)<span class="st"><button type="button" data-k="szm" aria-label="Moins">-</button><input type="text" inputmode="numeric" data-k="size" value="${g.size}" autocomplete="off"><button type="button" data-k="szp" aria-label="Plus">+</button></span></label>
        <label>Opacité<input type="range" min="0.05" max="1" step="0.05" data-k="op" value="${g.op == null ? .35 : g.op}"></label>
        <div class="pr"><button type="button" data-k="col" data-v="#ffffff" class="${g.col !== '#000000' ? 'on' : ''}">Blanche</button><button type="button" data-k="col" data-v="#000000" class="${g.col === '#000000' ? 'on' : ''}">Noire</button></div>
        <button type="button" class="cal ${tool === 'calib' ? 'on' : ''}" data-k="calib">${tool === 'calib' ? 'Trace un carré sur une case' : 'Calibrer sur une case'}</button>`;
    }
    pop.addEventListener('input', ev => {
      const k = ev.target.dataset.k; if (!k || k.indexOf('fz') === 0) return;
      if (k === 'vis') { S.opt.vis = ev.target.checked; saveMap(); paintFog(); return; }
      if (k === 'prev') { prevFog = ev.target.checked; paintFog(); return; }
      if (k === 'lock' || k === 'sec') { penOpts[k] = ev.target.checked; return; }
      if (k === 'vr' || k === 'lr') { const v = parseInt(ev.target.value, 10); if (v >= 5) { if (k === 'vr') { S.opt.vr = Math.min(300, v); saveMap(); fogQ(); } else penOpts.lr = Math.min(300, v); } return; }
      if (k === 'size' && ev.target.type === 'text') { const v = parseInt(ev.target.value, 10); if (v >= 8) { S.grid.size = Math.min(2000, v); paintGrid(); saveMap(); } return; }
      if (k === 'on') S.grid.on = ev.target.checked; else if (k === 'size') S.grid.size = Math.max(8, +ev.target.value || 100); else S.grid[k] = +ev.target.value;
      paintGrid(); saveMap();
    });
    pop.addEventListener('click', ev => {
      const b = ev.target.closest('button[data-hpop]'); if (!b) return; const inp = pop.querySelector('input[data-k="hpc"]'); if (!inp) return;
      inp.value = b.dataset.hpop; inp.focus(); inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    pop.addEventListener('input', ev => {
      if (ev.target.dataset.k !== 'hpc') return; const t = S.tokens.get(hpEd), pv = pop.querySelector('.hp-prev'); if (!t || !pv) return;
      const raw = ev.target.value.trim(), v = hpEval(raw, t.d.hc == null ? null : +t.d.hc);
      pv.textContent = raw && v != null && /^[+\-*\/x×÷]/.test(raw) ? (t.d.hc + ' → ' + v) : '';
    });
    pop.addEventListener('change', ev => {
      if (ev.target.dataset.k !== 'hpc') return; const t = S.tokens.get(hpEd); if (!t) return;
      const raw = ev.target.value.trim(); if (!raw) return;
      const v = hpEval(raw, t.d.hc == null ? null : +t.d.hc);
      if (v == null) { toast('Calcul impossible : fixe d\'abord les PV de départ'); ev.target.value = t.d.hc == null ? '' : t.d.hc; return; }
      hpSet(v); ev.target.value = t.d.hc; const pv = pop.querySelector('.hp-prev'); if (pv) pv.textContent = ''; ev.target.select();
    });
    pop.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.dataset.k === 'hpc') { ev.target.blur(); pop.hidden = true; hpEd = ''; } });
    pop.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if ((b.dataset.k || '').indexOf('fz') === 0) { fzPop(b); return; }
      if (b.dataset.k === 'szm' || b.dataset.k === 'szp') { S.grid.size = Math.max(8, Math.min(2000, Math.round((+S.grid.size || 100) + (b.dataset.k === 'szp' ? 1 : -1) * (ev.shiftKey ? 10 : 1)))); paintGrid(); saveMap(); popGrid(); return; }
      if (b.dataset.k === 'xreset') { try { localStorage.removeItem('vtt-expl-' + S.id); localStorage.removeItem('vtt-expl-' + S.id + '-gm'); } catch (x) { /* ignore */ } S.expl = null; paintFog(); toast('Exploration réinitialisée (cet appareil)'); return; }
      if (b.dataset.k === 'mk') { measKind = b.dataset.v; if (meas) { meas = null; renderMeas(); send('meas', { k: null }); } popMeas(); return; }
      if (b.dataset.k === 'mw') { measW = +b.dataset.v; popMeas(); return; }
      if (['tgo', 'tpause', 'tstop'].includes(b.dataset.k)) { V.hooks.timer.act(b.dataset.k === 'tgo' ? 'start' : b.dataset.k === 'tpause' ? 'pause' : 'stop'); setTimeout(popTimer, 120); return; }
      if (['vrm', 'vrp', 'lrm', 'lrp'].includes(b.dataset.k)) { const d = b.dataset.k.endsWith('p') ? 5 : -5; if (b.dataset.k[0] === 'v') { S.opt.vr = Math.max(5, Math.min(300, (+S.opt.vr || 60) + d)); saveMap(); fogQ(); } else penOpts.lr = Math.max(5, Math.min(300, penOpts.lr + d)); popPen(); return; }
      if (b.dataset.k === 'lc') { penOpts.lc = b.dataset.v; popPen(); return; }
      if (b.dataset.k === 'pk') { penKind = b.dataset.v; pen = null; paintPen(); popPen(); return; }
      if (b.dataset.k === 'col') { S.grid.col = b.dataset.v; paintGrid(); saveMap(); popGrid(); }
      if (b.dataset.k === 'calib') { tool = 'calib'; root.dataset.tool = 'calib'; popGrid(); }
    });
    root.querySelector('.vtt-tools').addEventListener('click', ev => {
      const b = ev.target.closest('[data-t]'); if (!b) return;
      const t = b.dataset.t;
      { const dp = root.querySelector('.vtt-tools .vtt-dice'); if (t !== 'd20' && dp && !dp.hidden) { dp.hidden = true; const d2 = root.querySelector('.vtt-tools [data-t="d20"]'); if (d2) d2.classList.remove('on'); } }
      if (t === 'zin') { const r = rect(); zoomAt(1.3, r.left + r.width / 2, r.top + r.height / 2); }
      else if (t === 'zout') { const r = rect(); zoomAt(1 / 1.3, r.left + r.width / 2, r.top + r.height / 2); }
      else if (t === 'fit') fit();
      else if (t === 'undo') V.undo();
      else if (t === 'd20') { if (!pop.hidden || tool !== 'sel') setTool('sel'); toggleDice(root.querySelector('.vtt-tools'), b, () => root); }
      else if (t === 'init') { if (V.hooks.initToggle) V.hooks.initToggle(); }
      else if (t === 'wx') { if (!pop.hidden && pop.querySelector('.wxg')) { pop.hidden = true; b.classList.remove('on'); } else { setTool('sel'); pop.hidden = false; b.classList.add('on'); popWx(); } }
      else if (t === 'ph') { if (!pop.hidden && pop.querySelector('.phg')) { pop.hidden = true; b.classList.remove('on'); } else { setTool('sel'); pop.hidden = false; b.classList.add('on'); popPh(); } }
      else if (t === 'layer') { S.gmShow = !S.gmShow; b.classList.toggle('on', S.gmShow); paintAll(); }
      else if (t === 'grid') setTool(tool === 'grid' || tool === 'calib' ? 'sel' : 'grid');
      else if (['ruler', 'timer', 'pen', 'fz'].includes(t) && tool === t && !pop.hidden) setTool('sel');
      else setTool(t);
    });

    /* glisser-deposer depuis la bibliotheque */
    root.addEventListener('pointerdown', ev => {
      if (!V.armed || !gm || ev.target.closest('.vtt-tools,.vtt-pop,.vtt-menu,.vtt-drawer,.vtt-dk.act')) return;
      ev.stopPropagation(); ev.preventDefault(); const d = V.armed; V.armed = null;
      document.querySelectorAll('.sc-tk.armed').forEach(x => x.classList.remove('armed'));
      add(d, toWorld(ev.clientX, ev.clientY));
    }, true);
    root.addEventListener('dragover', ev => { if (gm && ev.dataTransfer && [...ev.dataTransfer.types].includes('application/x-vtt-token')) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } });
    root.addEventListener('drop', ev => {
      if (!gm) return;
      const raw = ev.dataTransfer && ev.dataTransfer.getData('application/x-vtt-token'); if (!raw) return;
      ev.preventDefault(); try { add(JSON.parse(raw), toWorld(ev.clientX, ev.clientY)); } catch (e) { /* ignore */ }
    });
    const onKey = ev => {
      if (ev.key === 'Escape' && meas) { meas = null; renderMeas(); send('meas', { k: null }); return; }
      if (!gm && !/input|textarea|select/i.test((ev.target.tagName || '')) && (ev.key === 'Delete' || ev.key === 'Backspace')) { const mine = [...sel].filter(i => { const x = S.tokens.get(i); return x && pDel(x.d); }); if (mine.length) { mine.forEach(delTok); sel = new Set(); paintSel(); return; } }
      if (!gm || /input|textarea|select/i.test((ev.target.tagName || ''))) return;
      if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (ev.key === 'z' || ev.key === 'Z')) { ev.preventDefault(); V.undo(); return; }
      if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel.size) { [...sel].forEach(delTok); sel = new Set(); }
      if (ev.key === 'Escape') { if (tool === 'pen' && pen) { pen = null; paintPen(); return; } sel = new Set(); paintSel(); setTool('sel'); }
    };
    /* jets de mort : clic sur la case active -> popup Reussi / Rate / Jet automatique (le joueur du PJ ou le MJ) */
    let dsPop = null;
    const dsClose = () => { if (dsPop) { dsPop.remove(); dsPop = null; } };
    root.addEventListener('click', ev => {
      const dk = ev.target.closest && ev.target.closest('.vtt-dk.act'); if (!dk) return;
      const tk = dk.closest('.vtt-tk'), t = tk && S.tokens.get(tk.dataset.id), H = { mark: dsMark, auto: dsAuto }; if (!t || !dsOk(t.d)) return;
      const ref = t.d.pj || 'tok:' + t.id;
      if (!(gm || t.d.pj === me())) return;
      ev.stopPropagation(); dsClose();
      const c = t.d.pj ? ((CFG && CFG.chars) || []).find(x => x.id === t.d.pj) : { nom: t.d.n || 'Ennemi' }, r = dk.getBoundingClientRect();
      const p = document.createElement('div'); p.className = 'vtt-dsp'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Jet de mort');
      p.innerHTML = `<div class="dh"><b>Jet de mort</b><span>${esc((c && c.nom) || '')}</span></div><div class="dg"><button type="button" data-k="h" class="ok">${DS_HT}<span>Réussi</span></button><button type="button" data-k="s" class="ko">${DS_SK}<span>Raté</span></button><button type="button" data-k="a" class="au">${diceIcon(20)}<span>Jet automatique</span></button></div>`;
      document.body.appendChild(p); dsPop = p;
      const w = p.offsetWidth, x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), y = r.top - p.offsetHeight - 10;
      p.style.left = x + 'px'; p.style.top = Math.max(8, y) + 'px';
      p.addEventListener('click', e2 => { const b = e2.target.closest('button'); if (!b) return; const k = b.dataset.k; dsClose(); if (k === 'a') H.auto(ref); else H.mark(ref, k); });
      setTimeout(() => document.addEventListener('pointerdown', function off(e3) { if (dsPop && !dsPop.contains(e3.target)) { dsClose(); document.removeEventListener('pointerdown', off, true); } else if (!dsPop) document.removeEventListener('pointerdown', off, true); }, true), 0);
    });
    window.addEventListener('keydown', onKey);
    root.addEventListener('dblclick', () => { if (tool === 'pen' && pen) { pen = null; paintPen(); } });
    const ro = new ResizeObserver(() => { if (!fitted) fit(); });
    ro.observe(root);

    const inst = {
      host, paint, paintAll, paintGrid, paintWalls, paintFog: fogQ, meas: m => { remoteM = m && m.k ? m : null; renderMeas(); }, drop, ghost, add, setSrc,
      ping: pingFx, focus: focusTo, nudgeTurn, endTurnFx, cloneOf, castFx, sfx, syncFx, roundEnd, fx: root, resize: () => { if (!fitted) fit(); },
      reset: () => { sel = new Set(); pen = null; S.expl = null; paintWalls(); els.forEach(e => { releaseStatus(e); auraRm(e); e.remove(); }); els.clear(); paintGrid(); },
      destroy: () => { disposed=true;
        clearInterval(tmrI);
        if(fogQd)cancelAnimationFrame(fogQd);
        fzI.forEach(o=>o.it.destroy()); fzI.clear();
        root.querySelectorAll('video').forEach(e=>{e.onloadedmetadata=e.onerror=null;e.pause();e.removeAttribute('src');e.load()});
        window.removeEventListener("codex:who",changedPlayer);window.removeEventListener("storage",changedPlayer);animator.stop();chooser?.remove();clearInterval(fxTm); cancelAnimationFrame(wxRaf); wxRaf = 0; wxP = null; window.removeEventListener('keydown', onKey); ro.disconnect(); host.classList.remove('vtt-host', 'vtt-gm'); host.innerHTML = ''; }
    };
    setSrc(); paintGrid(); paintAll(); paintWalls();
    return inst;
  }

  /* ---------- bibliotheques et import ---------- */
  const noAcc = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
  V.list = async bucket => {
    if (!sb) return [];
    const opt = { limit: 1000, sortBy: { column: 'name', order: 'asc' } }, ok = /\.(webp|png|jpe?g|gif|webm|mp4)$/i;
    const { data, error } = await sb.storage.from(bucket).list('', opt);
    if (error) return [];
    const root = data || [], out = [];
    const add = (f, dir) => { const path = dir ? dir + '/' + f.name : f.name; out.push({ n: path, dir, url: sb.storage.from(bucket).getPublicUrl(path).data.publicUrl, size: (f.metadata && f.metadata.size) || 0 }); };
    root.filter(f => ok.test(f.name)).forEach(f => add(f, ''));
    /* sous-dossiers du bucket (ex. tokens/Minauros/...) : un niveau */
    const dirs = root.filter(f => !ok.test(f.name) && !f.id && f.name && !f.name.startsWith('.'));
    const subs = await Promise.all(dirs.map(d => sb.storage.from(bucket).list(d.name, opt).then(r => ({ d: d.name, l: r.data || [] })).catch(() => ({ d: d.name, l: [] }))));
    subs.forEach(({ d, l }) => l.filter(f => ok.test(f.name)).forEach(f => add(f, d)));
    return out;
  };
  const safeName = s => noAcc(s).replace(/[^A-Za-z0-9 _().,'\-]/g, '').replace(/\s+/g, ' ').trim();
  async function toWebp(file, maxDim, q) {
    const bm = await createImageBitmap(file), k = Math.min(1, maxDim / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bm, 0, 0, c.width, c.height);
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
          if (bucket === 'tokens') { const r = await toWebp(f, 1024, .95); body = r.blob; ext = 'webp'; type = 'image/webp'; }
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
