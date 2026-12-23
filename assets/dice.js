/* Des 3D (d4 d6 d8 d10 d12 d20) et pile ou face, dessines en canvas 2D.
   Utilise par vtt.js : window.__dice.play(host, {set:[{f,v}], mod, t}) et window.__dice.coin(host, {v, t}). */
(function () {
  'use strict';
  const TYPES = [4, 6, 8, 10, 12, 20];

  /* ---------- tirage uniforme (rejet sur crypto) ---------- */
  const rollN = n => { const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n; do { crypto.getRandomValues(a); } while (a[0] >= lim); return a[0] % n + 1; };
  const rng = seed => { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  /* ---------- vecteurs et quaternions [w,x,y,z] ---------- */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const qMul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  const qNorm = q => { const l = Math.hypot(...q) || 1; return q.map(x => x / l); };
  const qMat = q => { const [w, x, y, z] = q; return [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]]; };
  const matQ = m => {
    const t = m[0][0] + m[1][1] + m[2][2]; let q;
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [s / 4, (m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s]; }
    else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; q = [(m[2][1] - m[1][2]) / s, s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s]; }
    else if (m[1][1] > m[2][2]) { const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; q = [(m[0][2] - m[2][0]) / s, (m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s]; }
    else { const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; q = [(m[1][0] - m[0][1]) / s, (m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4]; }
    return qNorm(q);
  };
  const qConj = q => [q[0], -q[1], -q[2], -q[3]];
  const sm = x => x * x * (3 - 2 * x);

  /* ---------- geometrie : enveloppe convexe a faces planes ---------- */
  function rawVerts(f) {
    const ph = (1 + Math.sqrt(5)) / 2, ip = 1 / ph;
    if (f === 4) return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    if (f === 6) { const o = []; [-1, 1].forEach(x => [-1, 1].forEach(y => [-1, 1].forEach(z => o.push([x, y, z])))); return o; }
    if (f === 8) return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    if (f === 10) {
      const h = (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5)), r = .9, o = [[0, 1, 0], [0, -1, 0]];
      for (let k = 0; k < 5; k++) {
        const a = k * 2 * Math.PI / 5, b = a + Math.PI / 5;
        o.push([r * Math.cos(a), h, r * Math.sin(a)], [r * Math.cos(b), -h, r * Math.sin(b)]);
      }
      return o;
    }
    if (f === 12) {
      const o = []; [-1, 1].forEach(x => [-1, 1].forEach(y => [-1, 1].forEach(z => o.push([x, y, z]))));
      [-1, 1].forEach(a => [-1, 1].forEach(b => { o.push([0, a * ip, b * ph], [a * ip, b * ph, 0], [b * ph, 0, a * ip]); }));
      return o;
    }
    const o = []; [-1, 1].forEach(a => [-1, 1].forEach(b => { o.push([0, a, b * ph], [a, b * ph, 0], [b * ph, 0, a]); }));
    return o;
  }
  const GEO = {};
  function geo(f) {
    if (GEO[f]) return GEO[f];
    const raw = rawVerts(f), n = raw.length, faces = [], seen = new Set(), scale = 1 / Math.max(...raw.map(len)); const P = raw.map(v => v.map(x => x * scale));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      let nn = cross(sub(P[j], P[i]), sub(P[k], P[i])); if (len(nn) < 1e-6) continue; nn = nrm(nn);
      let d = dot(nn, P[i]), pos = 0, neg = 0;
      for (let m = 0; m < n; m++) { const s = dot(nn, P[m]) - d; if (s > 1e-4) pos++; else if (s < -1e-4) neg++; }
      if (pos && neg) continue; if (pos) { nn = nn.map(x => -x); d = -d; }
      const idx = []; for (let m = 0; m < n; m++) if (Math.abs(dot(nn, P[m]) - d) < 1e-4) idx.push(m);
      const key = idx.join(','); if (seen.has(key)) continue; seen.add(key);
      const c = [0, 0, 0]; idx.forEach(m => { c[0] += P[m][0]; c[1] += P[m][1]; c[2] += P[m][2]; }); c[0] /= idx.length; c[1] /= idx.length; c[2] /= idx.length;
      const e1 = nrm(sub(P[idx[0]], c)), e2 = cross(nn, e1);
      idx.sort((a, b) => Math.atan2(dot(sub(P[a], c), e2), dot(sub(P[a], c), e1)) - Math.atan2(dot(sub(P[b], c), e2), dot(sub(P[b], c), e1)));
      /* haut du chiffre : vers le sommet (faces impaires), vers le milieu d'une arete (faces paires), vers le pole pour le d10 */
      let up;
      if (f === 10) { let b = idx[0]; idx.forEach(m => { if (Math.abs(P[m][1]) > Math.abs(P[b][1]) + 1e-6) b = m; }); up = nrm(sub(P[b], c)); }
      else if (idx.length % 2 === 0) { const a = P[idx[0]], b = P[idx[1]]; up = nrm(sub([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], c)); }
      else up = nrm(sub(P[idx[0]], c));
      let ri = 9; for (let q = 0; q < idx.length; q++) { const a = P[idx[q]], b = P[idx[(q + 1) % idx.length]], ab = nrm(sub(b, a)), ac = sub(c, a), pr = dot(ac, ab); ri = Math.min(ri, len(sub(ac, ab.map(x => x * pr)))); }
      faces.push({ v: idx, c, n: nn, up, right: cross(up, nn), ri, num: 0 });
    }
    /* numerotation : faces opposees dont la somme vaut N+1 */
    const half = Math.floor(f / 2), order = []; for (let q = 1; q <= half; q += 2) order.push(q); for (let q = 2; q <= half; q += 2) order.push(q);
    if (f === 4) faces.forEach((fc, i) => { fc.num = i + 1; });
    else { let pi = 0; faces.forEach((fc, i) => { if (fc.num) return; const j = faces.findIndex((g, k) => k !== i && !g.num && dot(g.n, fc.n) < -.99), nbr = order[pi++]; fc.num = nbr; faces[j].num = f + 1 - nbr; }); }
    return (GEO[f] = { V: P, faces, f });
  }

  /* ---------- fond et utilitaires DOM ---------- */
  function mkBox(host) {
    if (host._dice) host._dice();
    const hr = host.getBoundingClientRect(), W = Math.max(240, hr.width), H = Math.max(200, hr.height), dpr = Math.min(2, window.devicePixelRatio || 1);
    const box = document.createElement('div'); box.className = 'vtt-d20';
    const cv = document.createElement('canvas'); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); box.appendChild(cv); host.appendChild(box);
    const tm = []; let raf = 0, dead = false;
    const stop = () => { dead = true; cancelAnimationFrame(raf); tm.forEach(clearTimeout); box.remove(); if (host._dice === stop) host._dice = null; };
    host._dice = stop;
    return { box, cv, g: cv.getContext('2d'), W, H, dpr, tm, setRaf: f => { raf = requestAnimationFrame(f); }, get dead() { return dead; }, stop };
  }
  function finish(o, cls, ms) {
    o.box.classList.add('done'); (cls || []).forEach(c => o.box.classList.add(c));
    o.tm.push(setTimeout(() => o.box.classList.add('out'), ms || 4200), setTimeout(() => o.stop(), (ms || 4200) + 700));
  }
  function label(set, mod) {
    const cnt = {}; set.forEach(d => { cnt[d.f] = (cnt[d.f] || 0) + 1; });
    const parts = Object.keys(cnt).map(Number).sort((a, b) => a - b).map(f => cnt[f] + 'd' + f);
    return parts.join(' + ') + (mod ? (mod > 0 ? ' + ' : ' - ') + Math.abs(mod) : '');
  }


  /* ---------- styles de des : MJ = couleurs par type + incrustations hextech ; joueurs = style propre ---------- */
  const GMC = {
    4: { c0: [34, 6, 10], c1: [206, 56, 54], edge: '#f4bcaa', glow: '#ff9a8a' },
    6: { c0: [8, 16, 42], c1: [64, 120, 218], edge: '#adcff4', glow: '#8fd2ff' },
    8: { c0: [8, 30, 18], c1: [60, 170, 108], edge: '#b8e8c4', glow: '#8affc0' },
    10: { c0: [20, 22, 26], c1: [156, 164, 176], edge: '#e4e8ee', glow: '#dfe9ff' },
    12: { c0: [26, 10, 42], c1: [146, 88, 210], edge: '#d8c0f6', glow: '#d9a8ff' },
    20: { c0: [16, 22, 30], c1: [111, 77, 41], edge: '#e8c180', glow: null }
  };
  const STY = {
    phil: { c0: [3, 12, 8], c1: [36, 104, 66], edge: '#7dffb0', glow: '#46ff9a', num: '#c4ffd8', ink: 'rgba(0,16,6,.92)', inlay: 'phil' },
    harf: { c0: [8, 8, 10], c1: [50, 48, 54], edge: '#c98342', glow: '#e0a060', num: '#e09a56', ink: 'rgba(0,0,0,.55)', inlay: 'harf' },
    jane: { c0: [70, 4, 14], c1: [214, 28, 54], edge: '#ff9fae', glow: '#ff4a66', num: '#fff0f2', ink: 'rgba(64,0,10,.85)', inlay: 'jane', alpha: .74 }
  };
  const lookOf = (sty, f) => Object.prototype.hasOwnProperty.call(STY, sty) ? STY[sty] : Object.assign({ num: '#f4e4b0', ink: 'rgba(8,14,36,.85)', inlay: f === 20 ? null : 'hex' }, GMC[f] || GMC[20]);
  const hash = n => { let a = (n * 2654435761) >>> 0; a ^= a >>> 15; a = Math.imul(a, 2246822519) >>> 0; return (a >>> 0) / 4294967296; };
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; };

  /* motifs dessines dans le repere local de la face (unite = hauteur du chiffre ~ 100, rl = rayon inscrit de la face) */
  function blossom(g, x, y, r, rot) {
    g.save(); g.translate(x, y); g.rotate(rot);
    for (let i = 0; i < 5; i++) {
      g.save(); g.rotate(i * 2 * Math.PI / 5);
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-r * .55, -r * .35, -r * .62, -r * 1.05, -r * .1, -r * 1.02); g.lineTo(0, -r * .86); g.lineTo(r * .1, -r * 1.02); g.bezierCurveTo(r * .62, -r * 1.05, r * .55, -r * .35, 0, 0); g.closePath();
      g.fillStyle = 'rgba(248,200,214,.95)'; g.fill(); g.strokeStyle = 'rgba(196,92,120,.9)'; g.lineWidth = r * .07; g.stroke(); g.restore();
    }
    g.fillStyle = '#b86a2c'; g.beginPath(); g.arc(0, 0, r * .17, 0, 7); g.fill();
    g.strokeStyle = '#b86a2c'; g.lineWidth = r * .06; for (let i = 0; i < 5; i++) { const a = i * 2 * Math.PI / 5 + .3; g.beginPath(); g.moveTo(Math.cos(a) * r * .17, Math.sin(a) * r * .17); g.lineTo(Math.cos(a) * r * .42, Math.sin(a) * r * .42); g.stroke(); }
    g.restore();
  }
  function inlayLocal(g, lk, f, rl, lam) {
    const a = .45 + .4 * lam;
    if (lk.inlay === 'phil') {
      /* vevé : anneau, croix a boucles, losanges, lueur verte */
      g.save(); g.strokeStyle = rgba(lk.glow, a); g.fillStyle = rgba(lk.glow, a); g.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        g.lineWidth = pass ? rl * .05 : rl * .16; g.globalAlpha = pass ? 1 : .18;
        g.beginPath(); g.arc(0, 0, rl * .8, 0, 7); g.stroke();
        for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * Math.PI / 2); g.beginPath(); g.moveTo(0, -rl * .52); g.lineTo(0, -rl * .8); g.moveTo(-rl * .09, -rl * .66); g.lineTo(rl * .09, -rl * .66); g.stroke(); g.beginPath(); g.arc(0, -rl * .93, rl * .07, 0, 7); g.stroke(); g.restore(); }
        for (let k = 0; k < 4; k++) { g.save(); g.rotate(Math.PI / 4 + k * Math.PI / 2); g.beginPath(); g.moveTo(0, -rl * .8); g.lineTo(rl * .07, -rl * .88); g.lineTo(0, -rl * .96); g.lineTo(-rl * .07, -rl * .88); g.closePath(); g.stroke(); g.restore(); }
      }
      g.restore();
    } else if (lk.inlay === 'harf') {
      g.save(); g.lineCap = 'round';
      /* coup de fouet art nouveau cuivre */
      const w = rl * .06; g.strokeStyle = rgba('#d9904a', .55 + .3 * lam); g.lineWidth = w;
      g.beginPath(); g.moveTo(-rl * .78, rl * .5); g.bezierCurveTo(-rl * .4, rl * .95, rl * .25, rl * .75, rl * .5, rl * .35); g.bezierCurveTo(rl * .72, rl * .02, rl * .6, -rl * .3, rl * .38, -rl * .22); g.bezierCurveTo(rl * .22, -rl * .16, rl * .3, rl * .02, rl * .42, -.0); g.stroke();
      g.lineWidth = w * .55; g.beginPath(); g.moveTo(-rl * .74, -rl * .55); g.bezierCurveTo(-rl * .5, -rl * .8, -rl * .1, -rl * .72, rl * .1, -rl * .86); g.stroke();
      g.fillStyle = rgba('#d9904a', .8); g.beginPath(); g.arc(-rl * .78, rl * .5, w * .8, 0, 7); g.fill();
      /* fleurs de cerisier */
      blossom(g, -rl * .56, rl * .5, rl * .25, .4); blossom(g, rl * .62, -rl * .52, rl * .15, 1.3); blossom(g, rl * .68, rl * .62, rl * .1, 2.2);
      g.restore();
    } else if (lk.inlay === 'jane') {
      g.save(); g.strokeStyle = rgba('#ff5a74', a); g.lineCap = 'round';
      g.lineWidth = rl * .04; g.setLineDash([rl * .12, rl * .07]); g.beginPath(); g.arc(0, 0, rl * .82, 0, 7); g.stroke(); g.setLineDash([]);
      g.lineWidth = rl * .035; g.beginPath(); g.arc(0, 0, rl * .64, 0, 7); g.stroke();
      for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3 + .3; g.beginPath(); g.moveTo(Math.cos(an) * rl * .64, Math.sin(an) * rl * .64); g.lineTo(Math.cos(an) * rl * .82, Math.sin(an) * rl * .82); g.stroke(); }
      /* gouttes de sang le long du bord haut */
      g.fillStyle = 'rgba(70,0,10,.62)'; g.strokeStyle = 'rgba(70,0,10,.62)';
      for (let k = 0; k < 3; k++) { const hx = (hash(f.num * 7 + k) - .5) * rl * 1.3, hl = rl * (.25 + hash(f.num * 13 + k) * .45); g.lineWidth = rl * .06; g.beginPath(); g.moveTo(hx, -rl * .98); g.lineTo(hx, -rl * .98 + hl); g.stroke(); g.beginPath(); g.arc(hx, -rl * .98 + hl, rl * .055, 0, 7); g.fill(); }
      g.restore();
    }
  }

  /* un de complet : faces visibles (et faces arriere pour les styles translucides), incrustations, chiffres */
  function paintDie(g, G, M, px, py, Rr, lk, opt) {
    opt = opt || {}; const L = [-.45, .62, .64], ll = Math.hypot(...L), tr = lk.alpha || 0;
    const P = G.V.map(p => [px + (M[0][0] * p[0] + M[0][1] * p[1] + M[0][2] * p[2]) * Rr, py - (M[1][0] * p[0] + M[1][1] * p[1] + M[1][2] * p[2]) * Rr]);
    g.lineJoin = 'round';
    const all = G.faces.map(f => ({ f, n: [0, 1, 2].map(i => M[i][0] * f.n[0] + M[i][1] * f.n[1] + M[i][2] * f.n[2]) })).filter(x => tr ? true : x.n[2] > .02).sort((a, c) => a.n[2] - c.n[2]);
    const poly = f => { g.beginPath(); f.v.forEach((m, i) => { if (i) g.lineTo(P[m][0], P[m][1]); else g.moveTo(P[m][0], P[m][1]); }); g.closePath(); };
    all.forEach(({ f, n }) => {
      const back = n[2] <= .02, lam = back ? .15 : Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / ll), k = Math.pow(lam, 1.15), col = lk.c0.map((x, i) => Math.round(x + (lk.c1[i] - x) * k));
      poly(f);
      g.fillStyle = tr ? 'rgba(' + col.join(',') + ',' + (back ? .26 : tr) + ')' : 'rgb(' + col.join(',') + ')'; g.fill();
      if (lam > .72 && !back) { g.fillStyle = 'rgba(255,248,220,' + ((lam - .72) * (tr ? .75 : .55)) + ')'; g.fill(); }
      g.strokeStyle = back ? rgba(lk.edge, .28) : lk.edge; g.lineWidth = Math.max(1.4, Rr * .028); g.stroke();
      if (back) return;
      let cxp = 0, cyp = 0; f.v.forEach(m => { cxp += P[m][0]; cyp += P[m][1]; }); cxp /= f.v.length; cyp /= f.v.length;
      /* incrustation hextech : facette interieure lumineuse relieHe aux sommets */
      if (lk.inlay === 'hex' && lk.glow) {
        const ip = f.v.map(m => [cxp + (P[m][0] - cxp) * .7, cyp + (P[m][1] - cyp) * .7]);
        g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
        const aa = .35 + .5 * lam;
        for (let pass = 0; pass < 2; pass++) {
          g.strokeStyle = rgba(lk.glow, pass ? aa : aa * .28); g.lineWidth = pass ? Math.max(1, Rr * .018) : Math.max(3, Rr * .06);
          g.beginPath(); ip.forEach((q, i) => { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.stroke();
        }
        g.strokeStyle = rgba(lk.glow, aa * .5); g.lineWidth = Math.max(1, Rr * .012);
        g.beginPath(); f.v.forEach((m, i) => { g.moveTo(P[m][0] + (cxp - P[m][0]) * .1, P[m][1] + (cyp - P[m][1]) * .1); g.lineTo(ip[i][0], ip[i][1]); }); g.stroke();
        g.fillStyle = rgba(lk.glow, aa); ip.forEach(q => { g.beginPath(); g.arc(q[0], q[1], Math.max(1.2, Rr * .02), 0, 7); g.fill(); });
        g.restore();
      }
      if (opt.hideF && f === opt.hideF) return;
      const ur = [0, 1, 2].map(i => M[i][0] * f.up[0] + M[i][1] * f.up[1] + M[i][2] * f.up[2]), rr = [0, 1, 2].map(i => M[i][0] * f.right[0] + M[i][1] * f.right[1] + M[i][2] * f.right[2]);
      const s = String(f.num), kf = Rr * Math.min(.5, 1.45 * f.ri) * (s.length > 1 ? .8 : 1) / 100, rl = f.ri * Rr / kf;
      g.save(); g.transform(rr[0] * kf, -rr[1] * kf, -ur[0] * kf, ur[1] * kf, cxp, cyp);
      if (lk.inlay === 'phil' || lk.inlay === 'harf' || lk.inlay === 'jane') inlayLocal(g, lk, f, rl, lam);
      g.font = "800 100px 'Source Serif 4', Georgia, serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (lk.inlay === 'phil' || lk.glow && lk.inlay === 'jane') { g.shadowColor = lk.glow; g.shadowBlur = opt.fx === false ? 0 : 14; }
      g.lineWidth = 9; g.strokeStyle = lk.ink; g.strokeText(s, 0, 4);
      const al = .55 + .45 * n[2]; g.fillStyle = lk.num.length === 7 ? rgba(lk.num, al) : lk.num; g.fillText(s, 0, 4); g.shadowBlur = 0;
      if (f.num === 6 || f.num === 9) g.fillRect(-34, 52, 68, 7);
      g.restore();
    });
  }
  /* planche : les six des en pose fixe 3/4, pour validation des styles */
  function sheet(cv, sty, R) {
    const g = cv.getContext('2d'), Rr = R || cv.height * .36, ry = .5, rx = -.45, cy = Math.cos(ry), sy = Math.sin(ry), cX = Math.cos(rx), sX = Math.sin(rx);
    const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], Rx = [[1, 0, 0], [0, cX, -sX], [0, sX, cX]];
    const mm = (a, b) => a.map((r, i) => [0, 1, 2].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
    TYPES.forEach((f, i) => {
      const G = geo(f), tf = G.faces.find(fc => fc.num === f) || G.faces[0], M = mm(mm(Rx, Ry), [tf.right, tf.up, tf.n]);
      paintDie(g, G, M, cv.width * (i + .5) / TYPES.length, cv.height / 2, Rr * (f === 6 ? .86 : f === 4 ? 1.08 : 1), lookOf(sty, f), { fx: true });
    });
  }


  /* ---------- jet de competence, sauvegarde ou caracteristique (v433) ----------
     spec.chk = { title, sub, parts:[{l, v}], keep, adv:'a'|'d'|'', floor:{l, to}|null }
     Un ou deux d20 (avantage, desavantage). Le de garde pose son chiffre, chaque modificateur arrive en plaque doree et frappe le chiffre,
     qui monte avec un rebond jusqu'au total. Les libelles reseau sont dessines via fillText. */
  const chkKeep = (c, set) => Math.max(0, Math.min(set.length - 1, c.keep | 0));
  const chkParts = c => (Array.isArray(c.parts) ? c.parts : []).slice(0, 8).map(p => ({ l: String(p && p.l || '').slice(0, 28), v: (p && p.v | 0) || 0, ic: /^[a-z]+\/[a-z-]+$/.test(String(p && p.ic || '')) ? String(p.ic) : '' })).filter(p => p.v);
  const chkFloor = c => c.floor && typeof c.floor === 'object' ? { l: String(c.floor.l || '').slice(0, 28), to: c.floor.to | 0 } : null;
  function chkTotal(c, set) {
    const nat = set[chkKeep(c, set)].v, fl = chkFloor(c), base = fl && nat < fl.to ? fl.to : nat;
    return base + chkParts(c).reduce((a, p) => a + p.v, 0);
  }
  // The host and the game log use this same timeline.
  function chkRevealMs(c) {
    const n=chkParts(c).length+(chkFloor(c)?1:0)
    return Math.ceil(3350+1.29*(1710+820*n+340+1440-1760))
  }
  const chkMs=c=>chkRevealMs(c)+2600+700
  function playCheckV5(host,spec,set,chk){
    const o=mkBox(host),scene=o.cv
    o.box.classList.add('veil')
    scene.style.filter='none'
    o.box.setAttribute('aria-label',String(chk.title||'Test'))
    const g=scene.getContext('2d'),tau=2*Math.PI,S=Math.sin,C=Math.cos,cl=x=>Math.min(1,Math.max(0,x)),ease=x=>sm(cl(x))
    const themes={phil:['Philippa','#2bff9a','#abffdd'],gm:['MJ','#ffa921','#fff395'],jane:['Jane','#ff102e','#ff8065'],harf:['Harfang','#ff61bc','#ffd05e']}

    const skin=Object.hasOwnProperty.call(themes,spec.sty)?spec.sty:'gm',size=20
    let values=set.map(d=>d.v),clock=0,t=0
    const seed=Number(spec.t)||Date.now(),winner=chkKeep(chk,set),result=values[winner]
    const zoom=Math.min(o.W/546,o.H/700,1.35),W=o.W/zoom,H=o.H/zoom
    const parts=chkParts(chk),floor=chkFloor(chk)
    if(floor)parts.unshift({l:floor.l,v:Math.max(0,floor.to-result),ic:'ui/magic'})
    const mods=parts.map(p=>p.v)
    const formulas=parts.map(p=>p.l.match(/ d([1-9][0-9]?)$/i)?.[1])
    const labels=parts.map(p=>p.l.replace(/ d[1-9][0-9]?$/i,''))
    const icons=parts.map(p=>{const im=new Image();if(p.ic)im.src='img/icones/bg3/'+p.ic+'.webp';return im})
    const signed=n=>n<0?'−'+Math.abs(n):'+'+n
    function path(pts,col,w=1,fill){
     g.beginPath();for(let [x,y] of pts)g.lineTo(x,y)
     if(fill){g.closePath();g.fillStyle=fill;g.fill()}
     g.strokeStyle=col;g.lineWidth=w;g.stroke()
    }
    function ring(x,y,r,n,col,w,fill,a=0){
     path(Array.from({length:n+1},(_,i)=>[x+r*S(a+i*tau/n),y-r*C(a+i*tau/n)]),col,w,fill)
    }
    function glow(x,y,r,c,a){
     let z=g.createRadialGradient(x,y,0,x,y,r);z.addColorStop(0,rgba(c,a));z.addColorStop(1,rgba(c,0));g.fillStyle=z;g.fillRect(x-r,y-r,2*r,2*r)
    }
    function lettering(s,x,y,h,c,font='Georgia',max=460){g.font=h+'px '+font;g.fillStyle=c;g.textAlign='center';g.textBaseline='middle';g.fillText(s,x,y,max)}
    function plaque(x,y,w,h,cut,col,bg){
     const a=w/2,b=h/2
     path([[-a+cut,-b],[a-cut,-b],[a,-b+cut],[a,b-cut],[a-cut,b],[-a+cut,b],[-a,b-cut],[-a,-b+cut]].map(([u,v])=>[x+u,y+v]),col,1.3,bg)
    }
    function burst(x,y,p,c){
     if(p<=0||p>=1)return
     g.save();g.globalCompositeOperation='lighter';g.globalAlpha=(1-p)**2
     glow(x,y,90,c,.8)
     for(let j=0;j<26;j++){
     let a=j*2.4,r=(1-(1-p)**3)*(22+hash(j+3)*60)
     path([[x+r*C(a),y+r*S(a)],[x+(r+12)*C(a),y+(r+12)*S(a)]],j%3?c:'#fff8ca',1+hash(j))}
     g.restore()
    }
    // Recursive channel displacement, with a persistent spine and short-lived forks.
    function bolt(x,ms,c,d,i){
     if(ms<0||ms>=530)return
     const head=cl(ms/300),fade=1-ease((ms-312)/218),dx=270-x,dy=66,L=Math.hypot(dx,dy)
     const noise=rng(seed+i*997), jitter=rng(seed+Math.floor(ms/44)*19)
     function split(A,B,h,n){
     if(!n)return [A]
     let r=((noise()-.5)*.81+(jitter()-.5)*.19)*h
     let M=[(A[0]+B[0])/2-dy/L*r,(A[1]+B[1])/2+dx/L*r]
     return split(A,M,h*.56,n-1).concat(split(M,B,h*.56,n-1))
     }
     const pts=split([x,477],[270,543],L*.42,7).concat([[270,543]])
     const tip=Math.floor(128*head),trace=pts.slice(0,tip+1)
     g.save();g.globalCompositeOperation='lighter';g.globalAlpha=fade*(.88+.12*S(ms*.14));g.lineJoin='round'
     for(let j=12;j<tip;j+=13){
     let a=pts[j],sg=noise()>.5?1:-1,l=10+noise()*22
     let b=[a[0]+sg*l*.84,a[1]+l*(noise()-.3)]
     let branch=split(a,b,l*.54,4)
     path(branch,rgba(c,.38),1.85);path(branch,d,.55)
     path(split(branch[7],[b[0]+sg*4,b[1]-10],7,3),c,.42)
     }
     for(let [w,alpha] of [[15,.045],[9,.095],[5,.21],[2.5,.7],[1.05,1]]){
     g.shadowBlur=w>3?12:3;g.shadowColor=c
     path(trace,w===1.05?'#fffef2':rgba(c,alpha),w)
     }
     g.shadowBlur=0
     if(skin==='harf'||skin==='phil')path(trace.map(([a,b],j)=>[a+S(j*.14-ms*.017)*5,b+S(j*.1)*3]),d,.72)
     let [a,b]=pts[tip];glow(a,b,24,c,.72);glow(a,b,6,'#ffffff',1)
     g.restore()
    }
    const rot=(axis,a)=>[C(a/2),...nrm(axis).map(q=>q*S(a/2))]
    const addV=(a,b)=>a.map((v,i)=>v+b[i]),mulV=(a,k)=>a.map(v=>v*k)
    const turn=(a,b,k)=>qNorm(a.map((x,i)=>x*(1-k)+b[i]*k*(a.reduce((r,y,j)=>r+y*b[j],0)<0?-1:1)))
    let tracks
    // World units are circumradii. Store fixed steps for frame-independent playback and scrubbing.
    function simulate(){
     // Select independent throws before playback. No mid-flight steering or mutual impulses.
     const rand=rng(seed),G=geo(20),dt=1/180,invI=3.45,bounds=[W/128-1.22,H/128-1.58]
     const long=W>=H?0:1,dir=rand()<.5?1:-1,flip=rand()<.5?1:-1
     const pair=(a,b)=>long?[b,a]:[a,b]
     function candidate(attempt){
     const bodies=values.map((n,i)=>{
     const sign=(i?-1:1)*flip
     const lane=sign*bounds[1-long]*(.45+rand()*.39)
     const speed=26+rand()*8+Math.min(7,bounds[long]*.48)
     const side=sign*(attempt<5?rand()*14-8:rand()*5-2.5)
     const [vx,vy]=pair(dir*speed,side)
     return {p:[...pair(-dir*bounds[long]*(.81+rand()*.18),lane),2.85+rand()*.82],
     v:[vx,vy,-6-rand()*4],
     w:[-vy*1.1+rand()*5-2.5,vx*(.69+rand()*.3),rand()*22-11],
     q:rot([rand(),rand(),rand()],rand()*6),frames:[]}
     })
     function impulse(b,r,J){
     b.v=addV(b.v,J);b.w=addV(b.w,mulV(cross(r,J),invI))
     }
     for(let step=0;step<=450;step++){
     for(const b of bodies){
     b.frames.push({p:b.p,q:b.q})
     b.v[2]-=60*dt
     b.p=addV(b.p,mulV(b.v,dt))
     b.q=qNorm(qMul(rot(b.w,len(b.w)*dt),b.q))
     const M=qMat(b.q)
     const corners=G.V.map(v=>M.map(row=>dot(v,row))).sort((a,b)=>a[2]-b[2])
     const depth=-corners[0][2]-b.p[2]
     if(depth>=0){
     b.p[2]+=depth
     for(const r of corners){
     if(b.p[2]+r[2]>.003)break
     const speed=addV(b.v,cross(b.w,r))
     if(speed[2]>=0)continue
     const J=-speed[2]*(speed[2]<-2.6?1.48+.21*ease((-speed[2]-3)/10):1)/(1+invI*(1-r[2]*r[2]))
     impulse(b,r,[0,0,J])
     const slip=addV(b.v,cross(b.w,r));slip[2]=0
     impulse(b,r,mulV(slip,-Math.min(.22,.37*J/(len(slip)||1))))
     }
     const drag=Math.exp(-dt*(0.52+3.8*ease((step-270)/140)))
     b.v=mulV(b.v,drag);b.w=mulV(b.w,drag)
     }
     for(let j=0;j<2;j++)if(Math.abs(b.p[j])>bounds[j]){
     const s=Math.sign(b.p[j]);b.p[j]=s*bounds[j]
     if(s*b.v[j]>0){
     const r=[0,0,0],J=[0,0,0];r[j]=s;J[j]=-1.59*b.v[j]
     J[1-j]=-.18*addV(b.v,cross(b.w,r))[1-j]
     impulse(b,r,J)
     }}
     }
     if(bodies.length===2){
     const [a,b]=bodies
     const dx=a.p[0]-b.p[0],dy=a.p[1]-b.p[1]+.172*(a.p[2]-b.p[2])
     const gap=2.14+.078*Math.max(0,a.p[2]+b.p[2]-1.59)
     if(dx*dx+dy*dy<gap*gap)return null
     }
     }
     return bodies
     }
     let bodies
     for(let n=0;n<16&&!bodies;n++)bodies=candidate(n)
     if(!bodies){
     // Narrow viewports: reflect a pair of solo throws into separate halves.
     const solo=values.map((v,i)=>{
     const old=values;values=[v];const b=candidate(0)[0];values=old
     const span=bounds[1-long],lower=1.36
     for(const {p} of b.frames)p[1-long]=(i?-1:1)*(lower+(span-lower)*(.5+.5*p[1-long]/span))
     return b
     })
     bodies=solo
     }
     // Reorient by an icosahedral symmetry so the physical top face carries the requested score.
     return bodies.map(({frames},i)=>{
     const end=frames.at(-1).q,up=qMat(end)[2]
     const top=G.faces.reduce((a,b)=>dot(up,a.n)>dot(up,b.n)?a:b)
     const basis=f=>matQ([f.right,f.up,f.n])
     const target=basis(G.faces.find(f=>f.num===values[i]))
     const base=qMul(end,qConj(basis(top)))
     const twist=[0,1,2].map(j=>rot([0,0,1],j*tau/3)).sort((a,b)=>Math.abs(qMul(base,b)[0])-Math.abs(qMul(base,a)[0]))[0]
     const correction=qMul(qConj(basis(top)),qMul(twist,target))
     let stop=450
     while(stop>190&&len(sub(frames[stop].p,frames[stop-12].p))<.035)stop-=4
     return {frames,target,correction,stop:Math.min(450,stop+18)}
     })
    }
    function flight(index,c){
     const keep=index===winner,side=index?1:-1,roll=cl(clock/1760)
     const grey=ease((clock-1760)/190),dock=ease((clock-2160)/725)
     if(!keep&&dock===1)return
     const G=geo(20),{frames,target,correction,stop}=tracks[index]
     // Front-load the release; preserve time for the last turns on the felt.
     const phase=roll+.69*roll*(1-roll)**4
     const moment=Math.max(...tracks.map(q=>q.stop))*phase,j=Math.min(449,Math.floor(moment)),a=frames[j],b=frames[j+1]
     const p=addV(a.p,mulV(sub(b.p,a.p),moment-j))
     const settle=ease((roll-.85)/.15)
     const pose=turn(qMul(turn(a.q,b.q,moment-j),correction),target,settle)
     let h=Math.max(0,p[2]-.795)*38*(1-settle)
     let x=270+p[0]*64,y=340-p[1]*64-h*.29
     const k=keep?dock:0
     x+=(270-x)*k+side*35*S(Math.PI*k);y+=(225-y)*k-46*S(Math.PI*k)
     let R=(64+15*k)*(1+h*.0013)
     g.save();g.globalAlpha=ease(clock/22)*(keep?1:1-ease(dock*3.2))
     g.save();g.translate(x+5+h*.12,y+10+h*.36);g.scale(1,.82)
     glow(0,0,87+h*.28,'#000000',.96/(1+h*.009));g.restore()
     if(keep)glow(x,y,126,c,.45*grey)
     let material=lookOf(skin,20)
     if(!keep&&grey){
     const mix=(a,b)=>a.map((n,j)=>Math.round(n+(b[j]-n)*grey))
     material={...material,c0:mix(material.c0,[18,22,28]),c1:mix(material.c1,[104,110,117]),edge:'#92969b',num:'#dddddd',ink:'#171920',glow:'#aaaaaa',inlay:null}
     }
     paintDie(g,G,qMat(pose),x,y,R,material,{fx:roll>.78})
     g.restore()
    }
    function render(){
     t=clock-1440
     let scale=scene.width/W
     g.setTransform(scale,0,0,scale,scene.width/2-270*scale,scene.height/2-340*scale)
     g.clearRect(269-W/2,339-H/2,W+2,H+2)
     let [name,c,d]=themes[skin],gold='#dfbb78',brass='#866840',ivory='#fff1cc'
     const reveal=clock<=1760?0:ease((clock-2190)/610)
     if(reveal>0){
     g.save();g.globalAlpha=reveal
     g.translate(270,225);g.scale(.86+.14*reveal,.86+.14*reveal);g.translate(-270,-225)
     plaque(270,330,506,644,49,brass,'#07101bf2')
     plaque(270,330,494,632,46,'#403831','#091522')
     glow(270,220,239,c,.115)

     lettering(String(chk.title||'Test').slice(0,55),270,71,32,ivory,'Georgia',171)
     for(let side of [-1,1]){
     g.save();g.translate(270,0);g.scale(side,1)
     path([[89,72],[184,72],[218,106],[218,297],[186,329],[135,329]],brass)
     path([[117,67],[187,67],[224,104],[224,246]],gold,1.6)
     ring(99,72,5,4,gold,1,c)
     path([[65,597],[164,597],[197,564],[225,564]],brass)
     path([[85,604],[167,604],[196,575]],gold)
     ring(71,597,5,4,gold,1,c);g.restore()}
     let u=cl(t/1510),v=1-u,lock=ease((t-1210)/360)
     g.save();g.translate(270,225)
     ring(0,0,133,6,brass,2,'#060c16')
     ring(0,0,127,6,gold,1)
     ring(0,0,106,96,'#574531',1)
     for(let j=0;j<60;j++){
     let a=j*tau/60+v*v*1.6,r=j%5?100:94
     path([[S(a)*r,C(a)*r],[S(a)*104,C(a)*104]],j%5?brass:gold,j%5?1:2)}
     for(let j=0;j<6;j++){g.rotate(tau/6);ring(0,-129,9,4,gold,1,'#0e2029');ring(0,-129,4,4,c,1,rgba(c,lock))}
     glow(0,0,113,c,.12+.17*lock);g.restore()
     for(let j=1;j<=52;j++){
     let a=hash(j)*tau,r=118+hash(j+17)*104
     g.fillStyle=rgba(d,.35+.32*S(j+t*.004));g.fillRect(270+C(a)*r,220+S(a)*r*.59-12*u,1.6,1.6)}
     g.restore()
     }
     values.forEach((_,i)=>flight(i,c))
     if(clock<2800)return
     burst(270,324,(t-1370)/495,c)
     lettering(String(chk.who||name).slice(0,32).toUpperCase()+'   ·   D'+size,270,375,14,d)

     let total=result,hit=0,previous=result,progress=1,added=0
     // Keep the active modifier in view for long effect lists.
     const first=Math.max(0,Math.min(mods.length-3,Math.floor((t-1700)/820)-1))
     mods.forEach((m,i)=>{
     let x=270+(i-first-(Math.min(3,mods.length)-1)/2)*143,a=t-1700-i*820,p=ease(a/170)*(1-ease((a-430)/240)),done=a>=470
     if(done){previous=total;total+=m;added=m;progress=cl((a-470)/410);hit=S(Math.PI*progress)**2}
     if(i<first||i>=first+3)return
     g.save();g.globalAlpha=ease((t-1060-i*80)/280)*(done?.83:1)
     g.translate(x,435);g.scale(1+p*.075,1+p*.075)
     glow(0,0,84,c,p*.48)
     plaque(0,0,129,85,12,p>.2?c:brass,'#101c29')
     if(p)glow(0,0,62,c,p*.38)
     if(icons[i].naturalWidth)g.drawImage(icons[i],-44,-37,35,35)
     const pending=formulas[i]&&a<170
     const flash=formulas[i]&&a>=170?Math.exp(-(a-170)/155):0
     if(flash)glow(20,-17,42,c,.75*flash)
     lettering(pending?'?':signed(m),icons[i].naturalWidth?22:0,-17,pending?26:28+flash*9,p?d:ivory)
     lettering(labels[i],0,11,15,'#ecd9b2','Georgia',115)
     if(formulas[i])lettering('+1D'+formulas[i],0,28,14,ivory)
     else path([[-20,28],[20,28]],brass,.8)
     ring(0,42,6,4,gold,1,done||p?c:'#142530');g.restore()
     bolt(x,a-170,c,d,i);burst(270,546,(a-470)/430,i===mods.length-1?d:c)
     })
     let fin=ease((t-(1710+820*mods.length))/340)
     g.save();g.globalAlpha=ease((t-1320)/230)
     glow(270,596,90,c,.14+.55*hit+.12*fin)
     ring(270,596,58,6,fin?gold:brass,2,'#08101d',tau/12)
     ring(270,596,52,6,fin?d:brass,1,null,tau/12)
     // Centre the actual glyph bounds, including old-style figures.
     function score(n,y,h,color){
     g.font='bold '+h+'px Georgia';g.textAlign='center';g.textBaseline='alphabetic'
     let m=g.measureText(String(n))
     g.fillStyle=color;g.fillText(n,270+(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)
     }
     if(progress<1){
     g.save();g.globalAlpha=1-progress
     ring(270,596,58+progress*36,6,d,2,'transparent',tau/12)
     g.shadowColor=c;g.shadowBlur=14
     lettering(signed(added),355+progress*20,590-progress*42,29,d)
     g.restore()
     }
     g.save();g.beginPath();g.rect(224,557,92,78);g.clip()
     g.shadowColor=c;g.shadowBlur=hit*27+fin*10
     let s=ease(progress*1.6),alpha=g.globalAlpha
     if(s<1){g.globalAlpha=alpha*(1-s);score(previous,596-39*s,46,ivory)}
     g.globalAlpha=alpha*s;score(total,596+39*(1-s),46+hit*13+fin*3,hit>.35?'#ffffff':ivory)
     g.restore();g.restore()
     if(fin>0 && mods.length){
     g.save();g.globalAlpha=fin
     lettering(result+mods.map(n=>n<0?'  −  '+Math.abs(n):'  +  '+n).join('')+'  =  '+total,270,506,22,ivory)
     g.restore()
     }
    }

    tracks=simulate()
    const start=performance.now(),duration=chkRevealMs(chk)
    function tick(now){
     if(o.dead)return
     const ms=Math.min(duration,Math.max(0,now-start))
     clock=ms<3350?ms*1760/3350:1760+(ms-3350)/1.29
     render()
     if(ms<duration)o.setRaf(tick)
     else finish(o,[],2600)
    }
    o.setRaf(tick)
    return {total:chkTotal(chk,set),label:chk.title,stop:o.stop,ms:chkMs(chk)}
  }

  /* ---------- lancer de des ---------- */
  function play(host, spec) {
    const set = (spec.set || []).slice(0, 40).filter(d => TYPES.includes(d.f)), mod = spec.mod | 0, N = set.length; if (!N) return null;
    const chk = spec.chk && typeof spec.chk === 'object' && N <= 2 && set.every(d => d.f === 20) ? spec.chk : null;
    if (chk) return playCheckV5(host,spec,set,chk);
    const o = mkBox(host), W = o.W, H = o.H, g = o.g, dpr = o.dpr, rand = rng(spec.t || Date.now()), box = o.box;
    let R = Math.max(26, Math.min(70, Math.min(W, H) * .095));
    if (N > 1) R = Math.max(15, Math.min(R, Math.sqrt(.5 * W * H / (13.9 * N))));
    const mg = R * 1.05, cx = W / 2, cy = H / 2, excl = N > 1 ? Math.max(70, Math.min(W, H) * .17) + R : 0;
    /* positions finales : dispersees, hors de la zone centrale ou s'affichera le total */
    const targets = []; let dmin = R * 2.2;
    for (let i = 0; i < N; i++) {
      if (N === 1) { targets.push([cx, cy - R * 1.25]); break; }
      let ok = null, tries = 0;
      while (!ok) {
        const x = mg + rand() * (W - 2 * mg), y = mg + rand() * (H - 2 * mg);
        if (Math.hypot(x - cx, y - cy) > excl + R && targets.every(t => Math.hypot(t[0] - x, t[1] - y) > dmin)) ok = [x, y];
        if (++tries % 120 === 0) dmin *= .93;
        if (tries > 4000) ok = [x, y];
      }
      targets.push(ok);
    }
    const dice = set.map((d, i) => {
      const G = geo(d.f), tf = G.faces.find(fc => fc.num === d.v) || G.faces[0], r = rand;
      /* orientation finale : face tiree vers la camera, chiffre droit, avec une rotation a plat pour les lots */
      const roll = N > 1 ? (r() - .5) * 1.1 : 0, cz = Math.cos(roll), sz = Math.sin(roll);
      const m0 = [tf.right, tf.up, tf.n], m1 = [[cz * m0[0][0] - sz * m0[1][0], cz * m0[0][1] - sz * m0[1][1], cz * m0[0][2] - sz * m0[1][2]], [sz * m0[0][0] + cz * m0[1][0], sz * m0[0][1] + cz * m0[1][1], sz * m0[0][2] + cz * m0[1][2]], m0[2]];
      const qT = matQ(m1), side = Math.floor(r() * 4);
      const st = { x: side === 0 ? mg : side === 1 ? W - mg : mg + r() * (W - 2 * mg), y: side === 2 ? mg : side === 3 ? H - mg : mg + r() * (H - 2 * mg), h: 240 + r() * 60, vh: 0 };
      const ang = Math.atan2(cy + (r() - .5) * H * .5 - st.y, cx + (r() - .5) * W * .3 - st.x), sp = (860 + r() * 280) * Math.max(.7, Math.min(W, 900) / 900);
      st.vx = Math.cos(ang) * sp; st.vy = Math.sin(ang) * sp;
      let om = [0, 1, 2].map(() => (r() - .5) * 2); const ol = len(om) || 1; om = om.map(x => x / ol * (13 + r() * 4));
      return { d, G, tf, qT, st, q: qNorm([r() - .5, r() - .5, r() - .5, r() - .5]), om, tx: targets[i][0], ty: targets[i][1], delay: N > 1 ? i * .06 + r() * .14 : 0, simT: 0, last: 0, rr: R * (d.f === 6 ? .86 : d.f === 4 ? 1.1 : 1), kr: r, lk: lookOf(spec.sty, d.f) };
    });
    const total = set.reduce((s, d) => s + d.v, 0) + mod, fin = N === 1 ? 1.2 : 1, T = 2.9, TB = 1.75, GR = 1150, t0 = performance.now();
    const nb = document.createElement('b'); nb.className = 'd20-n';
    const fs0 = N === 1 ? Math.max(20, R * .31) : Math.max(24, Math.min(75, Math.min(W, H) * .1)), lb = label(set, mod), raw = set.reduce((q, d) => q + d.v, 0);
    const chips = (Array.isArray(spec.mods) ? spec.mods.map(x => x | 0) : mod ? [mod] : []).filter(Boolean);
    const nat = N === 1 && set[0].f === 20 && (set[0].v === 1 || set[0].v === 20) ? set[0].v : 0;
    nb.style.fontSize = (nat ? fs0 * .8 : fs0) + 'px'; nb.textContent = nat ? 'NAT ' + nat : raw;
    if (N === 1) nb.style.top = (cy + R * 1.2 + fs0 * .55) + 'px';
    if (N === 1 && !nat && !chips.length) nb.style.display = 'none';
    box.appendChild(nb);
    const tot = T + Math.max(...dice.map(d => d.delay));
    const L = [-.45, .62, .64], ll = Math.hypot(...L);
    function stepPhys(D, dt) {
      const st = D.st, mgD = D.rr * 1.05; D.simT += dt;
      st.vh -= GR * dt; st.h += st.vh * dt;
      const kick = (a, k) => { D.om[0] += (D.kr() - .5) * 2 * a; D.om[1] += (D.kr() - .5) * 2 * a; D.om[2] += (D.kr() - .5) * 2 * a; st.vx *= k; st.vy *= k; };
      if (st.h <= 0) { st.h = 0; if (st.vh < -80) { st.vh = -st.vh * .52; kick(6.5, .84); } else st.vh = 0; }
      const fr = Math.exp(-(st.h > 0 ? .55 : 1.5) * dt); st.vx *= fr; st.vy *= fr; st.x += st.vx * dt; st.y += st.vy * dt;
      if (st.x < mgD) { st.x = mgD; st.vx = Math.abs(st.vx) * .8; kick(5, .95); } else if (st.x > W - mgD) { st.x = W - mgD; st.vx = -Math.abs(st.vx) * .8; kick(5, .95); }
      if (st.y < mgD) { st.y = mgD; st.vy = Math.abs(st.vy) * .8; kick(5, .95); } else if (st.y > H - mgD) { st.y = H - mgD; st.vy = -Math.abs(st.vy) * .8; kick(5, .95); }
      const dm = Math.exp(-(D.simT > 1.2 ? 1.5 : .45) * dt); D.om = D.om.map(x => x * dm);
      const dq = qMul([0, D.om[0] * dt * .5, D.om[1] * dt * .5, D.om[2] * dt * .5], D.q); D.q = qNorm(D.q.map((x, i) => x + dq[i]));
    }
    function drawDie(D, b, done) {
      const st = D.st; let q = D.q, px = st.x, py = st.y, h = st.h;
      if (b > 0) {
        /* la fin du lancer est un vrai roulé : la rotation restante décélère jusqu'à la face tirée, la position freine, deux petits rebonds */
        const F = D.fz || (D.fz = { q: D.q.slice(), x: st.x, y: st.y, h: st.h });
        let dq = qMul(F.q, qConj(D.qT)); if (dq[0] < 0) dq = dq.map(x => -x);
        const ang = 2 * Math.acos(Math.min(1, dq[0])), sn = Math.sin(ang / 2) || 1, ax = [dq[1] / sn, dq[2] / sn, dq[3] / sn];
        const er = 1 - Math.pow(1 - b, 2.4), ep = 1 - Math.pow(1 - b, 2.8), a2 = ang * (1 - er) / 2;
        q = qNorm(qMul([Math.cos(a2), ax[0] * Math.sin(a2), ax[1] * Math.sin(a2), ax[2] * Math.sin(a2)], D.qT));
        px = F.x + (D.tx - F.x) * ep; py = F.y + (D.ty - F.y) * ep;
        h = F.h * Math.pow(1 - b, 2) + Math.abs(Math.sin(b * Math.PI * 2.6)) * Math.pow(1 - b, 1.6) * D.rr * .42;
      }
      const M = qMat(q), Rr = D.rr * (1 + h / 700) * (1 + (fin - 1) * sm(b));
      { const sx = px + h * .32 + Rr * .12, sy = py + h * .5 + Rr * .26, rr = Rr * (1.05 + h / 380), a = .5 / (1 + h / 130), gr = g.createRadialGradient(sx, sy, rr * .15, sx, sy, rr); gr.addColorStop(0, 'rgba(0,0,0,' + a + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(sx, sy, rr, rr * .78, 0, 0, 7); g.fill(); }
      paintDie(g, D.G, M, px, py - h * .12, Rr, D.lk, { fx: N <= 12 });
    }
    let last = 0;
    const step = now => {
      if (o.dead) return;
      const el = (now - t0) / 1000, dt = Math.min(.05, Math.max(0, el - last)); last = el;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      dice.forEach(D => {
        const e = el - D.delay; if (e <= 0) return;
        const dd = Math.min(dt, e), n = Math.ceil(dd / (1 / 120)); for (let i = 0; i < n && e < TB; i++) stepPhys(D, dd / n);
        const b = Math.max(0, Math.min(1, (e - TB) / (T - TB)));
        drawDie(D, b, e >= T);
      });
      if (el < tot) o.setRaf(step);
      else {
        const cls = []; if (N === 1 && set[0].f === 20) { if (set[0].v === 20) cls.push('crit'); if (set[0].v === 1) cls.push('fail'); }
        /* total a la BG3 : la valeur reste sur le de, la somme s'affiche au milieu, puis chaque modificateur s'annonce clairement : somme +MOD = total */
        const run = chips.filter(() => !nat);
        o.box.classList.add('done'); cls.forEach(c => o.box.classList.add(c));
        let extra = 0;
        if (run.length) {
          const eq = document.createElement('div'); eq.className = 'd20-eq'; eq.style.fontSize = Math.max(11, parseFloat(nb.style.fontSize) * .275) + 'px';
          eq.style.top = (N === 1 ? parseFloat(nb.style.top) + parseFloat(nb.style.fontSize) * .95 : H / 2 + parseFloat(nb.style.fontSize) * .78) + 'px'; box.appendChild(eq);
          let acc = raw; const STEP = 2600;
          run.forEach((v, i) => {
            const t = 900 + i * STEP, from = acc; acc += v; const to = acc;
            o.tm.push(setTimeout(() => { eq.innerHTML = '<span class="a">' + from + '</span><b class="m" data-l="Modificateur">' + (v > 0 ? '+' : '\u2212') + Math.abs(v) + '</b>'; }, t),
              setTimeout(() => { eq.insertAdjacentHTML('beforeend', '<span class="r">= ' + to + '</span>'); nb.textContent = to; nb.classList.remove('bump'); void nb.offsetWidth; nb.classList.add('bump'); }, t + 1500));
          });
          extra = 900 + run.length * STEP;
        }
        const hold = 3600 + extra + (N > 1 ? 1000 : 0);
        o.tm.push(setTimeout(() => o.box.classList.add('out'), hold), setTimeout(() => o.stop(), hold + 700));
      }
    };
    o.setRaf(step);
    return { total, label: lb, stop: o.stop, ms: 0 };
  }

  /* ---------- pile ou face : piece d'acier lourde, gravee du vevé de Gran Brijit (OUI) et du sceau de Vassago (NON) ---------- */
  const SIG = { y: null, n: null, yH: null, nH: null }, SRC = { y: 'img/dice/gran-brijit.webp', n: 'img/dice/vassago.webp' };
  function tint(img, col) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.drawImage(img, 0, 0, 256, 256); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, 256, 256); return c;
  }
  ['y', 'n'].forEach(k => { const im = new Image(); im.onload = () => { SIG[k] = tint(im, 'rgba(20,25,34,.92)'); SIG[k + 'H'] = tint(im, 'rgba(236,243,252,.55)'); }; im.src = SRC[k]; });

  function coin(host, spec) {
    const o = mkBox(host), W = o.W, H = o.H, g = o.g, dpr = o.dpr, box = o.box, rand = rng(spec.t || Date.now()), yes = !!spec.v;
    const R = Math.max(34, Math.min(62, Math.min(W, H) * .075)), TH = R * .2, cx = W / 2, ex = cx, ey = H / 2 + R * 1.1;
    const x0 = cx + (rand() - .5) * W * .5, y0 = H - R * 1.4, peak = Math.min(H * .5, 280);
    const TA = 1.4, turns = 7 + Math.floor(rand() * 3), PHI = yes ? turns * 2 * Math.PI : (turns * 2 + 1) * Math.PI, t0 = performance.now(), tilt0 = (rand() - .5) * .5;
    const word = document.createElement('b'); word.className = 'd20-n'; word.textContent = yes ? 'YES' : 'NO'; word.style.fontSize = Math.round(R * .62) + 'px'; word.style.top = (ey + R * .04) + 'px'; word.style.letterSpacing = '.06em'; word.style.pointerEvents = 'none'; box.appendChild(word);
    let landed = 0, ring = 0;
    const face = (img, imgH, a, rr) => {
      const gr = g.createRadialGradient(-rr * .35, -rr * .4, rr * .1, 0, 0, rr * 1.05);
      gr.addColorStop(0, '#f2f5fa'); gr.addColorStop(.35, '#b6bfcc'); gr.addColorStop(.8, '#7c8696'); gr.addColorStop(1, '#5b6472');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rr, 0, 7); g.fill();
      g.strokeStyle = 'rgba(30,36,46,.75)'; g.lineWidth = rr * .06; g.beginPath(); g.arc(0, 0, rr * .94, 0, 7); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = rr * .025; g.beginPath(); g.arc(0, 0, rr * .88, 0, 7); g.stroke();
      const s = rr * 1.5;
      if (img) { g.drawImage(imgH, -s / 2 + rr * .016, -s / 2 + rr * .016, s, s); g.drawImage(img, -s / 2, -s / 2, s, s); }
      /* reflet qui court sur l'acier selon l'inclinaison */
      const sh = g.createLinearGradient(-rr, -rr, rr, rr); const p = .5 + .5 * Math.sin(a * 1.3); sh.addColorStop(Math.max(0, p - .18), 'rgba(255,255,255,0)'); sh.addColorStop(p, 'rgba(255,255,255,.34)'); sh.addColorStop(Math.min(1, p + .18), 'rgba(255,255,255,0)');
      g.fillStyle = sh; g.beginPath(); g.arc(0, 0, rr * .98, 0, 7); g.fill();
    };
    const step = now => {
      if (o.dead) return;
      const el = (now - t0) / 1000; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      let x, y, h, phi, sc, shake = 0;
      if (el < TA) {
        const u = el / TA; h = peak * 4 * u * (1 - u); x = x0 + (ex - x0) * u; y = y0 + (ey - y0) * u; phi = PHI * (1 - Math.pow(1 - u, 2.2)) ; sc = 1 + h / 380;
      } else {
        const s = el - TA; x = ex; y = ey; sc = 1;
        h = s < .9 ? 34 * Math.exp(-6 * s) * Math.abs(Math.sin(10 * s)) : 0;
        phi = PHI + (yes ? 1 : -1) * 1.05 * Math.exp(-2.8 * s) * Math.sin(15 * s);
        shake = s < .45 ? Math.exp(-9 * s) * 7 : 0;
        if (!landed) { landed = 1; ring = el; }
      }
      const tilt = tilt0 * Math.max(0, 1 - Math.max(0, el - TA) * 3);
      const sx = (shake ? (Math.sin(el * 90)) * shake : 0), sy = (shake ? (Math.cos(el * 70)) * shake * .6 : 0);
      /* ombre portee et onde d'impact */
      { const rr = R * sc * (1 + h / 260), a = .55 / (1 + h / 80), gy = ey + R * .55 + (h > 0 ? h * .5 : 0), gx = x + h * .3; const gr = g.createRadialGradient(gx, gy, rr * .1, gx, gy, rr * 1.1); gr.addColorStop(0, 'rgba(0,0,0,' + a + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(gx, gy, rr * 1.1, rr * .45, 0, 0, 7); g.fill(); }
      if (landed && el - ring < .7) { const q = (el - ring) / .7; g.strokeStyle = 'rgba(214,224,240,' + (.5 * (1 - q)) + ')'; g.lineWidth = 3 * (1 - q) + 1; g.beginPath(); g.ellipse(ex + sx, ey + R * .55, R * (1 + q * 2.6), R * (1 + q * 2.6) * .4, 0, 0, 7); g.stroke(); }
      const c = Math.cos(phi), s = Math.sin(phi), a = Math.max(.02, Math.abs(c)), rr = R * sc, py = y - h + sy;
      g.save(); g.translate(x + sx, py); g.rotate(tilt);
      const th = TH * sc, yf = -s * th / 2, yb = s * th / 2;
      /* tranche */
      g.fillStyle = '#4b5361'; g.beginPath(); g.ellipse(0, c > 0 ? yb : yf, rr, rr * a, 0, 0, 7); g.fill();
      const eg = g.createLinearGradient(-rr, 0, rr, 0); eg.addColorStop(0, '#39404c'); eg.addColorStop(.35, '#a9b3c2'); eg.addColorStop(.6, '#6a7381'); eg.addColorStop(1, '#2f3540');
      g.fillStyle = eg; g.fillRect(-rr, Math.min(yf, yb), rr * 2, Math.abs(yb - yf) || .01);
      /* face visible */
      g.save(); g.translate(0, c > 0 ? yf : yb); g.scale(1, a); face(c > 0 ? SIG.y : SIG.n, c > 0 ? SIG.yH : SIG.nH, phi, rr); g.restore();
      /* liseré lumineux de la tranche quand la piece est de chant */
      if (a < .35) { g.strokeStyle = 'rgba(255,255,255,' + ((.35 - a) * 1.4) + ')'; g.lineWidth = 2; g.beginPath(); g.moveTo(-rr, 0); g.lineTo(rr, 0); g.stroke(); }
      g.restore();
      if (el > TA + 1.0 && !box.classList.contains('done')) { box.classList.add('done', yes ? 'crit' : 'fail'); }
      if (el < TA + 1.8) o.setRaf(step);
      else finish(o, [yes ? 'crit' : 'fail'], 3800);
    };
    o.setRaf(step);
    return { stop: o.stop };
  }

  window.__dice = { sheet, STY, TYPES, rollN, play, coin, label, geo, chkTotal, chkMs, chkKeep, chkRevealMs, clear: host => { if (host && host._dice) host._dice(); } };
})();
