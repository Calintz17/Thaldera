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


  /* ---------- jet de competence, sauvegarde ou caracteristique (v434) ----------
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
  const CHECK_LEAD=500, ROLL=3350, DOCK=3850, READY=4760, FIRE=READY+590, STEP=1170, HOLD=5000
  function chkRevealMs(c){
    const count=chkParts(c).length+(chkFloor(c)?1:0)
    return count ? FIRE+(count-1)*STEP+1070 : READY+650
  }
  const chkMs=c=>chkRevealMs(c)+HOLD+320

  // Each peer folds the same immutable roll requests into two time slots.
  // Arrival order, animation frame rate and screen size never decide priority.
  function sharedChecks(){
    const log=new Map(), seen=new Map()
    let schedule=[], stage=null, timer=0, frame=0, offset=0
    const now=()=>Date.now()+offset
    const uuid=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('')
    const identify=p=>{if(!p.rollId){p.rollId=uuid();p.at=now()}return p}
    function valid(p){
      return p && typeof p.rollId==='string' && /^[a-f0-9]{32}$/.test(p.rollId) &&
        Number.isSafeInteger(p.at) && p.at<=now()+15000 && p.at>now()-600000 &&
        p.chk && typeof p.chk==='object' && Array.isArray(p.set) && [1,2].includes(p.set.length) &&
        p.set.every(d=>d&&d.f===20&&Number.isInteger(d.v)&&d.v>=1&&d.v<=20)
    }
    function plan(){
      const slots=[0,0]
      schedule=[...log.values()].sort((a,b)=>a.p.at-b.p.at||a.p.rollId.localeCompare(b.p.rollId))
      for(const row of schedule){
        const {p}=row
        row.slot=slots[0]<=slots[1]?0:1
        row.start=Math.max(p.at+CHECK_LEAD,slots[row.slot])
        row.end=slots[row.slot]=row.start+chkMs(p.chk)
        row.reveal=row.start+chkRevealMs(p.chk)
        /* animation coupee par un clic : on saute a l'image finale (le panneau disparait aussitot, le resultat est annonce) */
        if(row.cutAt){row.start=row.cutAt-chkRevealMs(p.chk);row.reveal=row.cutAt;row.end=slots[row.slot]=row.cutAt+40}
        if(row.job){row.job.slot=row.slot;row.job.start=row.start}
      }
    }
    /* resultat lu par les lecteurs d'ecran (et par les tests) : de garde, plancher, bonus, total */
    function announce(row){
      const host=window.__vtt?.rollHost?.()||row.host; if(!host||!host.isConnected)return
      const p=row.p,c=p.chk,set=p.set,keep=chkKeep(c,set),nat=set[keep].v,fl=chkFloor(c)
      const eq=document.createElement('div'),add=(t,cls)=>{const x=document.createElement('span');x.textContent=t;if(cls)x.className=cls;eq.appendChild(x)}
      eq.className='d20-eq2';eq.setAttribute('role','status');eq.dataset.title=String(c.title||'')
      add(String(nat));if(fl&&nat<fl.to)add('\u2192 '+fl.to)
      chkParts(c).forEach(q=>add((q.v>0?'+':'\u2212')+Math.abs(q.v)))
      add('= '+chkTotal(c,set),'r')
      host.querySelectorAll('.d20-eq2').forEach(x=>x.remove());host.appendChild(eq)
    }
    function update(){
      clearTimeout(timer)
      const t=now()
      for(const row of schedule)if(!row.said && t>=row.reveal){row.said=1;announce(row)}
      for(const row of schedule)if(row.done && t>=row.reveal){
        const f=row.done;row.done=null;try{f()}catch(e){console.error(e)}
      }
      if(!schedule.some(row=>row.end>t)){
        log.clear();schedule=[]
        if(stage){stage.remove();stage=null}
        document.querySelectorAll('.d20-eq2').forEach(x=>x.remove())
        cancelAnimationFrame(frame);frame=0
        return
      }
      const next=Math.min(...schedule.flatMap(r=>[r.start,r.reveal,r.end]).filter(x=>x>t))
      timer=setTimeout(update,Math.max(1,next-t))
      if(!frame)frame=requestAnimationFrame(draw)
    }
    function draw(){
      frame=0
      const t=now(),pending=schedule.filter(r=>r.end>t)
      if(!pending.length){update();return}
      const visible=pending.filter(r=>r.start<=t)
      const host=window.__vtt?.rollHost?.() || pending.find(r=>r.host?.isConnected)?.host
      if(host && visible.length){
        if(!stage)stage=makeStage()
        stage.paint(host,visible,pending.filter(r=>r.start>t&&r.start>r.p.at+CHECK_LEAD),t)
      }else if(stage){stage.hide()}
      frame=requestAnimationFrame(draw)
    }
    function merge(list,host,done){
      for(const [id,until] of seen)if(until<now())seen.delete(id)
      for(const p of list.slice(0,128)){
        if(!valid(p))continue
        let r=log.get(p.rollId)
        if(!r){
          if(seen.has(p.rollId)||log.size>=128)continue
          r={p};log.set(p.rollId,r);seen.set(p.rollId,now()+600000)
        }
        if(host)r.host=host
        if(done)r.done=done
      }
      plan();update()
    }
    function submit(p,host,done){
      identify(p);merge([p],host,done)
      const r=log.get(p.rollId)
      return {total:chkTotal(p.chk,p.set),label:p.chk.title,ms:r?r.end-now():0,
        busy:()=>log.has(p.rollId)&&!r.cutAt&&r.end>now(),stop:()=>{if(r)r.host=null}}
    }
    /* un clic n'importe ou coupe l'animation en cours chez ce joueur : le resultat est annonce tout de suite */
    function skip(){
      const t=now(),live=schedule.filter(r=>r.start<=t&&r.end>t); if(!live.length)return
      live.forEach(r=>{r.cutAt=t})
      plan();if(stage)stage.hide();update()
    }
    document.addEventListener('pointerdown',()=>{if(schedule.length)skip()},true)
    return {identify,submit,now,receive:p=>merge([p]),skip,snapshot:()=>schedule.map(r=>r.p),
      sync:(rows,clock)=>{if(!log.size&&Number.isFinite(clock)&&Math.abs(clock-Date.now())<600000)offset=Math.round(clock-Date.now())
        if(Array.isArray(rows)&&rows.length)merge(rows)},
      clear:host=>{for(const r of schedule)if(r.host===host)r.host=null;if(stage)stage.hide()}}
  }
  const checks=sharedChecks()
  function makeStage(){
    const box=document.createElement('div'),scene=document.createElement('canvas'),status=document.createElement('div')
    box.className='vtt-d20 veil'
    box.style.overflow='hidden'
    status.style.cssText='position:absolute;bottom:2px;left:50%;transform:translateX(-50%);background:#07101ced;color:#ffe5af;padding:4px 12px;font:14px Georgia;max-width:95%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
    status.setAttribute('role','status')
    box.append(scene,status)


    const g=scene.getContext('2d'),tau=2*Math.PI,S=Math.sin,C=Math.cos,cl=x=>Math.min(1,Math.max(0,x)),ease=x=>sm(cl(x))
    const themes={phil:['Philippa','#2bff9a','#abffdd'],gm:['MJ','#ffa921','#fff395'],jane:['Jane','#ff102e','#ff8065'],harf:['Harfang','#ff61bc','#ffd05e']}

    const sin=S,cos=C,pi=Math.PI
    let seed=8821
    function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    const palettes=[['#ff901c','#ffcc57','#fff1b1'],['#08ab65','#28f89c','#aeffdb'],['#ba031c','#ff2031','#ff9682'],['#fa268c','#ff86ca','#ffd071']]
    function sprite(c,blur){
     const a=document.createElement('canvas');a.width=a.height=64
     const b=a.getContext('2d'),f=b.createRadialGradient(32,32,0,32,32,32)
     for(const [x,v] of (blur?[[0,'ee'],[.25,'88'],[.6,'28'],[1,'00']]:[[0,'ff'],[.13,'ee'],[.22,'55'],[.52,'11'],[1,'00']]))f.addColorStop(x,c+v)
     b.fillStyle=f;b.fillRect(0,0,64,64);return a
    }
    const inks=palettes.map(p=>[...p.map(c=>sprite(c,false)),...p.map(c=>sprite(c,true))])
    const grains=Array.from({length:8400},(_,i)=>({
     delay:rand()**1.65*.51,v:.975+rand()*.025,u:cos(pi*rand()),layer:i<4300?0:i%3,
     phase:rand()*6.28,spread:(rand()+rand()+rand()-1.5)*(i<7510?1.8:52),
     radius:rand()**5,alpha:.18+rand()*.8,angle:rand()*6.28,dist:rand()**1.8
    }))
    function cloud(i,t){
     const sprites=inks[i],p=palettes[i],sign=i%2?1:-1
     const dot=(k,x,y,r,a)=>{if(a<=0)return;g.globalAlpha=Math.min(1,a);g.drawImage(sprites[k],x-r,y-r,2*r,2*r)}
     const power=cl(t*24)*cl((.46-t)*4)
     dot(3,0,0,52,power*.6);dot(5,0,0,14,power)
     for(let j=0;j<grains.length;j++){
      const m=grains[j],s=(t-m.delay)*m.v
      if(s<0||s>1)continue
      const a=s*(.93+.07*s),env=.62*sin(pi*a),y=410*a
      const q=a*10.4-t*2.35+i*.34,twist=q*1.52+m.layer*1.93
      const w=env*(16+5*cos(5*a+t*3)),z=sin(twist)*m.u
      const x=sign*(env*(19*sin(q)+5*sin(1.7*q)) +w*(cos(twist)*m.u+.44*sin(2.5*m.u+twist)+.35*sin(twist))+m.spread*(env+.15)*cos(a*5+m.phase))
      const yy=y+w*.47*z+env*m.spread*sin(4*a+m.phase)
      const light=(.35+.65*cl((z+1)*.5))*(.75+.25*cos(12*t+m.phase))*m.alpha*cl(s*18)*cl((1-s)*14)
      const hue=i===3&&m.layer===2?2:m.radius>.68?2:m.layer===0?1:0
      if(j<7240){
       g.globalAlpha=Math.min(1,light*1.16);g.fillStyle=p[hue]
       const r=.56+.72*m.radius+.24*z
       g.fillRect(x,yy,r,r*(1+2.7*m.radius))
      }else if(j<7510)dot(3+m.layer,x,yy,7+12*m.radius,light*.081)
      else dot(hue+(m.radius>.9?3:0),x,yy,1.3+4*m.radius,light*(m.radius>.9?.52:1.95))
     }
      if(t<1){
     const a=t*(.93+.07*t),q=a*10.4-t*2.35+i*.34
     const x=sign*.62*sin(pi*a)*(19*sin(q)+5*sin(1.7*q))
     dot(3,x,410*a,45,.85);dot(4,x,410*a,21,.93);dot(5,x,410*a,10,1)
     }
     const hit=t-1
     if(hit>0){
     const f=cl(hit*24)*cl((.84-hit)*1.5)
     dot(3,0,410,84,f*.7);dot(4,0,410,42,f);dot(5,0,410,17,f)
     for(let j=0;j<720;j++){
     const m=grains[j],age=hit-m.delay*.65
     if(age<=0||age>1.15)continue
     const r=(1-Math.exp(-4*age))*(10+100*m.dist)
     dot(j%3,r*cos(m.angle),410+r*(.65*sin(m.angle)-.45)+47*age*age,1.2+4*m.radius,cl(1-age/1.15)**2*m.alpha*1.65)
     }
     }
    }

    function projectile(x,elapsed,skin){
     if(elapsed<0||elapsed>1250)return
     const dx=270-x,dy=66,L=Math.hypot(dx,dy)
     g.save();g.translate(x,477);g.rotate(-Math.atan2(dx,dy));g.scale(.31+.09*L/160,L/410)
     g.globalCompositeOperation='lighter'
     cloud(['gm','phil','jane','harf'].indexOf(skin),elapsed/500)
     g.restore()
    }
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

    const rot=(axis,a)=>[C(a/2),...nrm(axis).map(q=>q*S(a/2))]
    const addV=(a,b)=>a.map((v,i)=>v+b[i]),mulV=(a,k)=>a.map(v=>v*k)
    const turn=(a,b,k)=>qNorm(a.map((x,i)=>x*(1-k)+b[i]*k*(a.reduce((r,y,j)=>r+y*b[j],0)<0?-1:1)))

    let active=[],w,h,dpr,radius,split=0,simTime=0
    const G=geo(20)
    function resize(width,height){
     let oldW=w||1,oldH=h||1
     w=width;h=height
     dpr=Math.min(2,Math.max(1.4,devicePixelRatio||1),3200/w)
     scene.width=Math.round(w*dpr);scene.height=Math.round(h*dpr)
     for(const a of active)for(const b of a.bodies){b.x*=w/oldW;b.y*=h/oldH}
     radius=Math.min(74,w*.09,h*.092)
    }
    function slot(a){
     const wide=w>=h,side=a.slot?1:-1
     const solo=Math.min(1.09,w/570,h/790),dual=Math.min(solo*.84,w/(wide?1080:550),h/(wide?710:1380))
     return {x:w/2+(wide?side*w/4:0)*split,y:h/2+(wide?0:side*h/4)*split,z:solo+(dual-solo)*split}
    }
    function startJob(row){
     const {p,slot,start:now}=row,chk=p.chk,values=p.set.map(d=>d.v),keep=chkKeep(chk,p.set)
     const skin=Object.prototype.hasOwnProperty.call(themes,p.sty)?p.sty:'gm',random=rng(parseInt(p.rollId.slice(0,8),16))
     const parts=chkParts(chk),floor=chkFloor(chk)
     if(floor)parts.unshift({l:floor.l,v:Math.max(0,floor.to-values[keep]),ic:'ui/magic'})
     const formulas=parts.map(p=>p.l.match(/ d([1-9][0-9]?)$/i)?.[1])
     const labels=parts.map(p=>p.l.replace(/ d[1-9][0-9]?$/i,''))
     const icons=parts.map(p=>{const im=new Image();if(p.ic)im.src='img/icones/bg3/'+p.ic+'.webp';return im})
     const mode=chk.adv==='a'?'Avantage':chk.adv==='d'?'Désavantage':'Normal'
     const srcIcon=chk.srcK?new Image():null;if(srcIcon)srcIcon.src='img/icones/bg3/cond/'+chk.srcK+'.webp'
     const a=row.job={srcIcon,skin,mode,keep,slot,result:values[keep],mods:parts.map(p=>p.v),start:now,bodies:[],
       formulas,labels,icons,chk,END:chkMs(chk),FINAL:chkRevealMs(chk)}
     const sign=slot?-1:1,landscape=w>=h
     for(const [index,n] of values.entries()){
     const face=G.faces.find(f=>f.num===n),goal=matQ([face.right,face.up,face.n])
     const lane=values.length===1?.36+.28*random():.25+index*.5
     const speed=sign*(26+random()*9),curve=(.5-lane)*18+random()*8-4
     const [vx,vy]=landscape?[speed,curve]:[curve,speed]
     const start=slot?.89:.11
     a.bodies.push({a,index,goal,x:w*(landscape?start:lane),y:h*(landscape?lane:start),z:2.6+random(),v:[vx,vy,-6-random()*4],omega:[-vy*.89,vx*.89,random()*16-8],q:rot([random(),random(),random()],6*random())})
     }
     active.push(a)
     prepareRoll(a,now)
    }
    function impulse(b,r,J){
     b.v=addV(b.v,J);b.omega=addV(b.omega,mulV(cross(r,J),3.45))
    }
    function move(b,ms,dt,r){
     if(ms>=ROLL)return
     const u=cl(ms/ROLL),step=dt*(.76+.57*(1-u)**5)
     b.v[2]-=60*step
     b.x+=b.v[0]*r*step;b.y-=b.v[1]*r*step;b.z+=b.v[2]*step
     b.q=qNorm(qMul(rot(b.omega,len(b.omega)*step),b.q))
     const M=qMat(b.q),corners=G.V.map(v=>M.map(row=>dot(v,row))).sort((a,b)=>a[2]-b[2])
     if(b.z<-corners[0][2]){
     b.z=-corners[0][2]
     for(const p of corners){
     if(b.z+p[2]>.004)break
     const speed=addV(b.v,cross(b.omega,p))
     if(speed[2]>=0)continue
     const J=-speed[2]*(speed[2]<-2.6?1.57:1)/(1+3.45*(1-p[2]*p[2]))
     impulse(b,p,[0,0,J])
     const slip=addV(b.v,cross(b.omega,p));slip[2]=0
     impulse(b,p,mulV(slip,-Math.min(.22,.37*J/(len(slip)||1))))
     }
     const drag=Math.exp(-step*(.34+5.6*ease((u-.59)/.32)))
     b.v=mulV(b.v,drag);b.omega=mulV(b.omega,drag)
     }
    }
    function physics(now,dt){
     split=cl(split+(active.length>1?1:-1)*dt*2.7)
     const r=radius*(1-.23*split),bodies=[]
     for(const a of active){
     const ms=now-a.start;if(ms<0)continue
     const pos=slot(a),dock=ease((ms-DOCK)/(READY-DOCK))
     for(const b of a.bodies){
     const keep=b.index===a.keep
     if(!keep&&ms>DOCK+225)continue
     move(b,ms,dt,r)
     const height=Math.max(0,b.z-.795)*r*.58*(1-ease((ms-2700)/650))
     b.r=r*(1+height/r*.085)
     b.lift=height;b.dock=dock;b.keep=keep
     if(ms>=DOCK&&keep){
     b.from??=[b.x/w,b.y/h]
     b.x=b.from[0]*w*(1-dock)+pos.x*dock
     b.y=b.from[1]*h*(1-dock)+(pos.y-105*pos.z)*dock-28*S(pi*dock)
     b.r=b.r*(1-dock)+79*pos.z*dock
     }
     b.fixed=ms>=ROLL
     bodies.push(b)
     }
     }
     // Solve contacts in projected table space, including across player boundaries.
     for(let it=0;it<10;it++){
     for(const b of bodies){
     if(b.dock&&b.keep)continue
     let x1=b.r+2,x2=w-x1,y1=b.r+2,y2=h-y1
     const other=active.find(a=>a!==b.a&&now-a.start>=DOCK)
     if(other){
     const border=ease((now-other.start-DOCK)/650)
     if(w>=h){if(other.slot)x2-=border*(w/2-2);else x1+=border*(w/2-2)}
     else{if(other.slot)y2-=border*(h/2-2);else y1+=border*(h/2-2)}
     }
     if(b.x<x1||b.x>x2){b.v[0]=(b.x<x1?1:-1)*Math.abs(b.v[0])*.61;b.x=Math.max(x1,Math.min(x2,b.x))}
     if(b.y<y1||b.y>y2){b.v[1]=(b.y<y1?-1:1)*Math.abs(b.v[1])*.61;b.y=Math.max(y1,Math.min(y2,b.y))}
     }
     for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
     const a=bodies[i],b=bodies[j],dx=b.x-a.x,dy=b.y-a.y,D=Math.hypot(dx,dy),gap=a.r+b.r+3-D
     if(gap<=0)continue
     const nx=D?dx/D:1,ny=D?dy/D:0
     let k=a.dock&&a.keep&&b.dock&&b.keep?.5:a.dock&&a.keep?0:b.dock&&b.keep?1:a.fixed&&!b.fixed?0:b.fixed&&!a.fixed?1:.5
     a.x-=nx*gap*k;a.y-=ny*gap*k;b.x+=nx*gap*(1-k);b.y+=ny*gap*(1-k)
     const rel=(b.v[0]-a.v[0])*nx-(b.v[1]-a.v[1])*ny
     if(rel<0){
     const J=-1.63*rel
     a.v[0]-=nx*J*k;a.v[1]+=ny*J*k;b.v[0]+=nx*J*(1-k);b.v[1]-=ny*J*(1-k)
     a.omega[2]+=.08*J;b.omega[2]-=.08*J
     }
     }
     }
     return bodies
    }
    // Preview the shared simulation on copies, including wall and die contacts.
    // Set the markings once, before the first frame, by an icosahedral symmetry.
    const STEPS=402
    function prepareRoll(job,now){
     const live=active,oldSplit=split
     const samples=job.bodies.map(b=>[b.q])
     try{
      active=live.map(a=>({...a,bodies:[]}))
      active.forEach((clone,i)=>{
       clone.bodies=live[i].bodies.map(b=>({...b,a:clone,v:b.v.slice(),omega:b.omega.slice()}))
      })
      const copy=active[live.indexOf(job)]
      for(let j=1;j<=STEPS;j++){
       physics(now+j*ROLL/STEPS,ROLL/STEPS/1000)
       copy.bodies.forEach((b,i)=>samples[i].push(b.q))
      }
     }finally{active=live;split=oldSplit}
     job.bodies.forEach((b,i)=>{
      const raw=samples[i],end=raw[STEPS],up=qMat(end)[2]
      const top=G.faces.reduce((best,f)=>dot(up,f.n)>dot(up,best.n)?f:best)
      const basis=matQ([top.right,top.up,top.n])
      const base=qMul(end,qConj(basis))
      const twist=[0,1,2].map(n=>rot([0,0,1],n*tau/3))
        .sort((a,b)=>Math.abs(qMul(base,b)[0])-Math.abs(qMul(base,a)[0]))[0]
      const symmetry=qMul(qConj(basis),qMul(twist,b.goal))
      // Constant camera alignment throughout the throw. No final pose interpolation.
      const align=qConj(qMul(base,twist))
      b.frames=raw.map(q=>qNorm(qMul(align,qMul(q,symmetry))))
      b.rest=b.frames[STEPS]
     })
    }
    function orientation(b,ms){
     if(ms>=ROLL)return b.rest
     const p=cl(ms/ROLL)*STEPS,j=Math.min(STEPS-1,Math.floor(p))
     return turn(b.frames[j],b.frames[j+1],p-j)
    }
    function die(b,now){
     const {skin,start,END}=b.a,ms=now-start,grey=ease((ms-ROLL)/215)
     let material=lookOf(skin,20)
     if(!b.keep&&grey){
     const mix=(a,b)=>a.map((n,j)=>Math.round(n+(b[j]-n)*grey))
     material={...material,c0:mix(material.c0,[18,22,28]),c1:mix(material.c1,[104,110,117]),edge:'#92969b',num:'#dddddd',ink:'#171920',glow:'#aaaaaa',inlay:null}
     }
     g.save();g.globalAlpha=ease(ms/42)*(b.keep?1:1-ease((ms-DOCK)/225))*cl((END-ms)/320)
     glow(b.x+5,b.y+12+b.lift*.42,b.r*1.35,'#000000',.9/(1+b.lift*.012))
     if(b.keep)glow(b.x,b.y,b.r*1.6,themes[skin][1],.35*grey)
     paintDie(g,G,qMat(orientation(b,ms)),b.x,b.y,b.r,material,{fx:ms>2550})
     g.restore()
    }
    function render(job,ms){
     const {skin,result,mods,formulas,labels,icons,mode,chk,END,FINAL}=job,{x:cx,y:cy,z}=slot(job)
     const t=ms-READY+1440
     g.save();g.translate(cx,cy);g.scale(z,z);g.translate(-270,-330)
     let [name,c,d]=themes[skin],gold='#dfbb78',brass='#866840',ivory='#fff1cc'
     const reveal=ease((ms-DOCK)/740)
     if(reveal>0){
     g.save();g.globalAlpha=cl((END-ms)/320)*reveal
     g.translate(270,225);g.scale(.86+.14*reveal,.86+.14*reveal);g.translate(-270,-225)
     plaque(270,330,506,644,49,brass,'#07101bf2')
     plaque(270,330,494,632,46,'#403831','#091522')
     glow(270,220,239,c,.115)

     lettering(String(chk.who||name).slice(0,36).toUpperCase(),270,34,16,d)
     lettering(String(chk.title||'Test').slice(0,55),270,69,29,ivory,'Georgia',171)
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

     if(ms<READY){g.restore();return}
     burst(270,324,(t-1370)/495,c)
     {const lt=mode==='Normal'?'D20':mode.toUpperCase()+(chk.src?' : '+chk.src.toUpperCase():'');lettering(lt,270,375,14,d);const si=job.srcIcon;if(si&&si.complete&&si.naturalWidth){const w=Math.min(460,g.measureText(lt).width);g.drawImage(si,270-w/2-30,375-13,26,26)}}
     const signed=n=>n<0?'−'+Math.abs(n):'+'+n
     const first=Math.max(0,Math.min(mods.length-3,Math.floor((ms-FIRE+170)/STEP)-1))
     let total=result,hit=0,previous=result,progress=1,added=0
     mods.forEach((m,i)=>{
     let x=270+(i-first-(Math.min(3,mods.length)-1)/2)*143,a=ms-FIRE+170-i*STEP,p=ease(a/170)*(1-ease((a-630)/240)),done=a>=670
     if(done){previous=total;total+=m;added=m;progress=cl((a-670)/410);hit=S(Math.PI*progress)**2}
     if(i<first||i>=first+3)return
     g.save();g.globalAlpha=cl((END-ms)/320)*ease((t-1060-i*80)/280)*(done?.83:1)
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
     projectile(x,a-170,skin)
     })
     let fin=ease((ms-FINAL+260)/260)
     g.save();g.globalAlpha=cl((END-ms)/320)*ease((t-1320)/230)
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
     g.save();g.globalAlpha=cl((END-ms)/320)*(1-progress)
     ring(270,596,58+progress*36,6,d,2,'transparent',tau/12)
     g.shadowColor=c;g.shadowBlur=14
     lettering(signed(added),355+progress*20,590-progress*42,29,d)
     g.restore()
     }
     g.save();g.beginPath();g.rect(224,557,92,78);g.clip()
     g.shadowColor=c;g.shadowBlur=hit*27+fin*10
     let s=ease(progress*1.6),alpha=g.globalAlpha
     if(s<1){g.globalAlpha=cl((END-ms)/320)*alpha*(1-s);score(previous,596-39*s,46,ivory)}
     g.globalAlpha=cl((END-ms)/320)*alpha*s;score(total,596+39*(1-s),46+hit*13+fin*3,hit>.35?'#ffffff':ivory)
     g.restore();g.restore()
     if(fin>0 && mods.length){
     g.save();g.globalAlpha=cl((END-ms)/320)*fin
     lettering(result+mods.map(n=>n<0?'  −  '+Math.abs(n):'  +  '+n).join('')+'  =  '+total,270,506,22,ivory)
     g.restore()
     }

     g.restore()
    }
    function paint(host,rows,waiting,now){
     if(box.parentNode!==host)host.append(box)
     const width=box.clientWidth,height=box.clientHeight
     if(!width||!height)return
     if(w!==width||h!==height)resize(width,height)
     active=rows.filter(r=>r.job).map(r=>r.job)
     for(const row of rows)if(!row.job)startJob(row)
     const msg=waiting.length?'En attente  '+waiting.map(r=>String(r.p.chk.who||'Joueur').slice(0,28)).join(' puis ')+'   |   '+Math.ceil((waiting[0].start-now)/1000)+' s':''
     if(status.textContent!==msg)status.textContent=msg
     status.hidden=!msg
     let bodies=[]
     simTime=Math.max(simTime||now-16,now-300)
     do{const dt=Math.min(1000/180,Math.max(0,now-simTime));simTime+=dt;bodies=physics(simTime,dt/1000)}while(simTime<now-.001)
     g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h)
     for(const a of active)if(now-a.start>DOCK)render(a,now-a.start)
     for(const b of bodies)die(b,now)
    }
    return {paint,hide:()=>box.remove(),remove:()=>box.remove()}
  }

  /* ---------- lancer de des ---------- */
  function play(host, spec) {
    const set = (spec.set || []).slice(0, 40).filter(d => TYPES.includes(d.f)), mod = spec.mod | 0, N = set.length; if (!N) return null;
    const chk = spec.chk && typeof spec.chk === 'object' && N <= 2 && set.every(d => d.f === 20) ? spec.chk : null;
    if (chk) return checks.submit(spec,host);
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

  window.__dice = { checks, sheet, STY, TYPES, rollN, play, coin, label, geo, chkTotal, chkMs, chkKeep, chkRevealMs, clear: host => { checks.clear(host); if (host && host._dice) host._dice(); } };
})();
