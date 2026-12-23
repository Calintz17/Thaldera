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


  /* ---------- jet de competence, sauvegarde ou caracteristique (v423) ----------
     spec.chk = { title, sub, parts:[{l, v}], keep, adv:'a'|'d'|'', floor:{l, to}|null }
     Un ou deux d20 (avantage, desavantage). Le de garde pose son chiffre, chaque modificateur arrive en plaque doree et frappe le chiffre,
     qui monte avec un rebond jusqu'au total. Tout est dessine en DOM avec textContent (les libelles viennent du reseau). */
  const chkKeep = (c, set) => Math.max(0, Math.min(set.length - 1, c.keep | 0));
  const chkParts = c => (Array.isArray(c.parts) ? c.parts : []).slice(0, 8).map(p => ({ l: String(p && p.l || '').slice(0, 28), v: (p && p.v | 0) || 0, ic: /^[a-z]+\/[a-z-]+$/.test(String(p && p.ic || '')) ? String(p.ic) : '' })).filter(p => p.v);
  const chkFloor = c => c.floor && typeof c.floor === 'object' ? { l: String(c.floor.l || '').slice(0, 28), to: c.floor.to | 0 } : null;
  function chkTotal(c, set) {
    const nat = set[chkKeep(c, set)].v, fl = chkFloor(c), base = fl && nat < fl.to ? fl.to : nat;
    return base + chkParts(c).reduce((a, p) => a + p.v, 0);
  }
  const CHK_BASE = 900, CHK_STEP = 800, CHK_FLY = 300, CHK_HOLD = 2600;
  const chkRevealMs = (c, tot) => Math.round(tot * 1000 + CHK_BASE + (chkParts(c).length + (chkFloor(c) ? 1 : 0)) * CHK_STEP + 150);
  function chkMs(c, tot) {
    const n = chkParts(c).length + (chkFloor(c) ? 1 : 0);
    return Math.round(tot * 1000 + CHK_BASE + n * CHK_STEP + 150 + CHK_HOLD + 700);
  }
  const dom = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const hexRing = size => {
    const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg'); sv.setAttribute('viewBox', '-50 -50 100 100'); sv.setAttribute('class', 'd20-hex');
    sv.style.width = sv.style.height = Math.round(size) + 'px';
    [['#e8c180', 2.4, 1], ['#7fd6e6', 1, .8]].forEach(([c, w, sc]) => { const pg = document.createElementNS(NS, 'polygon'); pg.setAttribute('points', '0,-46 40,-23 40,23 0,46 -40,23 -40,-23'); pg.setAttribute('fill', 'none'); pg.setAttribute('stroke', c); pg.setAttribute('stroke-width', w); pg.setAttribute('transform', 'scale(' + sc + ')'); sv.appendChild(pg); });
    return sv;
  };
  /* mise en page du jet : titre, des, plaques de modificateurs sous les des, puis le score global.
     Les plaques restent sous les des. Chacune envoie un rayon vers le score, qui monte a l'arrivee. */
  function chkLayout(W, H, n) {
    const U = Math.max(.75, Math.min(1.9, Math.min(W, H) / 620)), R = Math.max(36, Math.min(100, Math.min(W, H) * .125)), fs0 = R * 1.05, titleH = 78 * U, ph = 96 * U, gap = 16 * U;
    const ty0 = titleH + R * 1.05, plate0 = ty0 + R * 1.24 + gap + ph / 2, nb0 = plate0 + ph / 2 + gap + fs0 * .52, bottom = nb0 + fs0 * .62;
    const oy = Math.max(0, (H - bottom) * .42);
    return { U, R, fs0, ph, ty: ty0 + oy, plateY: plate0 + oy, nbY: nb0 + oy, oy };
  }
  function chkStage(o, c, set, targets, LY, nb, W, H) {
    const box = o.box, { U, R, fs0, ph, plateY, nbY } = LY, keep = chkKeep(c, set), nat = set[keep].v, fl = chkFloor(c), parts = chkParts(c), cx = W / 2;
    box.classList.add('done', 'chk'); if (nat === 20) box.classList.add('crit'); if (nat === 1) box.classList.add('fail');
    nb.textContent = String(nat);
    const at = (ms, fn) => o.tm.push(setTimeout(() => { if (!o.dead) fn(); }, ms));
    /* titre et mode */
    const ti = dom('div', 'd20-ti'); ti.style.top = (LY.oy + 6 * U) + 'px'; ti.style.fontSize = Math.round(24 * U) + 'px';
    ti.appendChild(dom('b', '', String(c.title || 'Jet').slice(0, 40))); if (c.sub) ti.appendChild(dom('small', '', String(c.sub).slice(0, 40)));
    if (c.adv === 'a' || c.adv === 'd') ti.appendChild(dom('em', 'adv ' + c.adv, c.adv === 'a' ? 'Avantage' : 'Désavantage'));
    if (nat === 20 || nat === 1) ti.appendChild(dom('em', 'nat ' + (nat === 20 ? 'c' : 'f'), nat === 20 ? '20 naturel' : '1 naturel'));
    box.appendChild(ti);
    /* de garde : halo, de ecarte : voile */
    targets.forEach((t, i) => {
      if (set.length < 2) return;
      const d = dom('div', i === keep ? 'd20-keep' : 'd20-veil'); const r = R * 1.12;
      d.style.cssText = 'left:' + (t[0] - r) + 'px;top:' + (t[1] - r) + 'px;width:' + (2 * r) + 'px;height:' + (2 * r) + 'px'; box.appendChild(d);
    });
    const cv = box.querySelector('canvas'), dieY = LY.ty, kx = targets[keep][0];
    const dust = (x, y, n, sp, up) => { for (let k = 0; k < n; k++) { const d = dom('i', 'd20-dust' + (k % 3 === 0 ? ' c' : '')), a = Math.random() * 6.283, r0 = Math.random() * sp, sz = 3 + Math.random() * 5; d.style.cssText = 'left:' + (x + Math.cos(a) * r0) + 'px;top:' + (y + Math.sin(a) * r0) + 'px;width:' + sz + 'px;height:' + sz + 'px'; box.appendChild(d); const dx = (Math.random() - .5) * sp * .8, dy = (up ? -1 : (Math.random() - .5) * 2) * (20 + Math.random() * sp * .9); d.animate([{ transform: 'translate(-50%,-50%) rotate(45deg) scale(.4)', opacity: 0 }, { transform: 'translate(calc(-50% + ' + dx * .4 + 'px), calc(-50% + ' + dy * .4 + 'px)) rotate(135deg) scale(1)', opacity: 1, offset: .25 }, { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) rotate(270deg) scale(.1)', opacity: 0 }], { duration: 900 + Math.random() * 900, easing: 'ease-out' }).onfinish = () => d.remove(); } };
    const pulse = (k) => { if (!cv) return; cv.style.transformOrigin = kx + 'px ' + dieY + 'px'; cv.animate([{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(' + (1.06 + k * .02) + ')', filter: 'brightness(1.45) drop-shadow(0 0 22px rgba(255,220,140,.95))', offset: .3 }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 760, easing: 'ease-out' }); const rg = hexRing(R * 2.6); rg.style.left = kx + 'px'; rg.style.top = dieY + 'px'; box.appendChild(rg); rg.animate([{ transform: 'translate(-50%,-50%) scale(.7) rotate(0deg)', opacity: .95 }, { transform: 'translate(-50%,-50%) scale(1.25) rotate(25deg)', opacity: 0 }], { duration: 800, easing: 'ease-out' }).onfinish = () => rg.remove(); dust(kx, dieY, 16, R * 1.3, false); };
    /* foudre en couches : halo flou colore, trait colore, noyau blanc anguleux, branches ; 0,8 s par plaque, arrive en 0,3 s puis crepite */
    const PAL = { phil: ['#2fe06b', '#a6ffc4'], harf: ['#ff4fae', '#ffd25e'], jane: ['#ff3030', '#ff9c88'], gm: ['#f0c45a', '#fff0b8'] }, pal = PAL[o.sty] || PAL.gm;
    const bolt = (x1, y1, x2, y2, st) => {
      const bc = document.createElement('canvas'), dpr = o.dpr; bc.width = Math.round(W * dpr); bc.height = Math.round(H * dpr); bc.className = 'd20-bolt'; box.appendChild(bc);
      const g = bc.getContext('2d'), t0 = performance.now(), dur = CHK_STEP, fly = CHK_FLY, len = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
      const mk = (n, amp) => { const pts = [[x1, y1]]; for (let k = 1; k < n; k++) { const f = k / n, e = Math.sin(f * Math.PI), j = (Math.random() - .5) * 2 * amp * e; pts.push([x1 + (x2 - x1) * f + nx * j, y1 + (y2 - y1) * f + ny * j]); } pts.push([x2, y2]); return pts; };
      let main = mk(9, 26 * U), low = mk(5, 20 * U), br = [], lastJ = 0;
      const mkBr = () => { br = []; for (let k = 0; k < 2; k++) { const i = 2 + Math.floor(Math.random() * (main.length - 4)), q = main[i], sg = k ? 1 : -1, l = (40 + Math.random() * 50) * U; br.push([q, [q[0] + nx * sg * l * .6 + (x2 - x1) / len * l * .5, q[1] + ny * sg * l * .6 + (y2 - y1) / len * l * .5], [q[0] + nx * sg * l * 1.1 + (x2 - x1) / len * l, q[1] + ny * sg * l * 1.1 + (y2 - y1) / len * l]]); } }; mkBr();
      const trace = (pts, f) => { const m = Math.max(2, Math.ceil((pts.length - 1) * f) + 1); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < m; k++) { const last = k === m - 1 && f < 1, fr = last ? ((pts.length - 1) * f) - (k - 1) : 1, a = pts[k - 1], b = pts[k]; g.lineTo(a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, fr)), a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, fr))); } };
      const frame = now => {
        if (o.dead) return bc.remove();
        const t = now - t0; if (t >= dur) return bc.remove();
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        if (t - lastJ > 55) { lastJ = t; main = mk(9, (t < fly ? 26 : 18) * U); low = mk(5, 20 * U); mkBr(); }
        const f = Math.min(1, t / fly), fade = t < fly ? 1 : Math.max(0, 1 - (t - fly) / (dur - fly)), fl = (t > fly ? .55 + .45 * Math.random() : 1) * fade;
        g.lineCap = 'round'; g.lineJoin = 'round';
        g.globalAlpha = .5 * fl; g.strokeStyle = pal[0]; g.shadowColor = pal[0]; g.shadowBlur = 34 * U; g.lineWidth = 16 * U; trace(main, f); g.stroke();
        g.globalAlpha = .9 * fl; g.strokeStyle = pal[0]; g.shadowBlur = 14 * U; g.lineWidth = 6.5 * U; trace(main, f); g.stroke();
        g.globalAlpha = .85 * fl; g.strokeStyle = pal[1]; g.shadowColor = pal[1]; g.shadowBlur = 8 * U; g.lineWidth = 3 * U; br.forEach(q => { g.beginPath(); g.moveTo(q[0][0], q[0][1]); g.lineTo(q[1][0], q[1][1]); g.lineTo(q[2][0], q[2][1]); if (f > .5) g.stroke(); });
        g.globalAlpha = fl; g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineJoin = 'miter'; g.lineCap = 'butt'; g.lineWidth = 2.4 * U; trace(low, f); g.stroke();
        g.globalAlpha = .75 * fl; g.filter = 'blur(' + Math.max(1, 2 * U) + 'px)'; g.lineWidth = 5 * U; g.strokeStyle = '#fff'; trace(main, f); g.stroke(); g.filter = 'none';
        if (f >= 1) { /* reception : arcs electriques autour du chiffre */
          g.globalAlpha = .9 * fade; g.shadowColor = pal[0]; g.shadowBlur = 12 * U; g.strokeStyle = pal[1]; g.lineWidth = 2 * U; g.lineJoin = 'round';
          for (let k = 0; k < 5; k++) { const a0 = Math.random() * 6.283, r0 = fs0 * (.55 + Math.random() * .25); g.beginPath(); let a = a0; g.moveTo(x2 + Math.cos(a) * r0, nbY + Math.sin(a) * r0); for (let j = 0; j < 4; j++) { a += .22 + Math.random() * .12; const rr = r0 + (Math.random() - .5) * fs0 * .3; g.lineTo(x2 + Math.cos(a) * rr, nbY + Math.sin(a) * rr); } g.stroke(); }
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    };
    const steps = []; if (fl && nat < fl.to) steps.push({ l: fl.l, t: 'min ' + fl.to, set: fl.to, ic: 'ui/magic' });
    parts.forEach(p => steps.push({ l: p.l, t: (p.v > 0 ? '+' : '\u2212') + Math.abs(p.v), add: p.v, ic: p.ic }));
    /* ligne de calcul : lue par les lecteurs d'ecran seulement, l'image montre les plaques */
    const eq = dom('div', 'd20-eq2'); box.appendChild(eq);
    let acc = nat; eq.appendChild(dom('span', 'n', String(nat)));
    /* plaques : elles montent du bas et se posent sous les des */
    const n = steps.length, pw = Math.min(150 * U, (W * .92) / Math.max(1, n) - 8 * U), pitch = pw + 10 * U, x0 = cx - pitch * (n - 1) / 2, plates = [];
    steps.forEach((st, i) => {
      const x = x0 + i * pitch, ch = dom('div', 'd20-plate' + (st.set != null ? ' fl' : (st.add < 0 ? ' neg' : '')));
      ch.style.cssText = 'left:' + x + 'px;top:' + plateY + 'px;width:' + pw + 'px;height:' + ph + 'px;font-size:' + Math.round(24 * U) + 'px;opacity:0';
      if (st.ic) { const im = dom('img', 'd20-pic'); im.alt = ''; im.src = 'img/icones/bg3/' + st.ic + '.webp'; ch.appendChild(im); } ch.appendChild(dom('b', '', st.t)); ch.appendChild(dom('small', '', st.l)); box.appendChild(ch); plates.push({ el: ch, x });
      at(60 + i * 90, () => ch.animate([{ transform: 'translate(-50%, calc(-50% + ' + Math.round(150 * U) + 'px)) scale(.8)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.04)', opacity: 1, offset: .75 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }], { duration: 440, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }));
    });
    steps.forEach((st, i) => {
      const s0 = CHK_BASE + i * CHK_STEP, pl = plates[i], x1 = pl.x, y1 = plateY + ph / 2 - 2, x2 = cx, y2 = nbY - fs0 * .42, dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), th = Math.atan2(-dx, dy) * 180 / Math.PI;
      /* la plaque s'allume et envoie un rayon vers le score */
      at(s0, () => {
        pl.el.classList.add('on'); pulse(i); dust(x1, plateY, 10, pw * .45, true);
        bolt(x1, y1, x2, y2, st);
      });
      /* impact sur le score : onde hexagonale, etincelles, le chiffre monte */
      at(s0 + CHK_FLY, () => {
        pl.el.classList.remove('on'); pl.el.classList.add('spent');
        const from = acc; acc = st.set != null ? st.set : acc + st.add;
        const flash = dom('div', 'd20-flash'); flash.style.left = cx + 'px'; flash.style.top = nbY + 'px'; flash.style.width = flash.style.height = Math.round(fs0 * 3.2) + 'px'; box.appendChild(flash);
        flash.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.4)', opacity: 0 }], { duration: 520, easing: 'ease-out' }).onfinish = () => flash.remove();
        const hx = hexRing(fs0 * 4.4); hx.style.left = cx + 'px'; hx.style.top = nbY + 'px'; box.appendChild(hx);
        hx.animate([{ transform: 'translate(-50%,-50%) scale(.25) rotate(0deg)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1) rotate(30deg)', opacity: 0 }], { duration: 700, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => hx.remove();
        for (let k = 0; k < 10; k++) {
          const sp = dom('i', 'd20-spark'), a = (k / 10) * 6.283 + (k % 2) * .26, dist = fs0 * (.95 + (k % 3) * .35);
          sp.style.left = cx + 'px'; sp.style.top = nbY + 'px'; if (k % 3 === 0) sp.classList.add('c'); box.appendChild(sp);
          sp.animate([{ transform: 'translate(-50%,-50%) rotate(45deg) scale(1)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + Math.cos(a) * dist + 'px), calc(-50% + ' + Math.sin(a) * dist + 'px)) rotate(225deg) scale(.2)', opacity: 0 }], { duration: 520 + (k % 4) * 50, easing: 'cubic-bezier(.1,.8,.3,1)' }).onfinish = () => sp.remove();
        }
        nb.animate([{ textShadow: '0 0 6px rgba(8,14,36,.9)' }, { textShadow: '0 0 26px ' + pal[0] + ', 0 0 10px ' + pal[1], offset: .25 }, { textShadow: '0 0 6px rgba(8,14,36,.9)' }], { duration: 640, easing: 'ease-out' });
        nb.animate([{ transform: 'translate(-50%,-46%) scale(1)' }, { transform: 'translate(-50%,-46%) scale(1.45)', offset: .22 }, { transform: 'translate(-50%,-46%) scale(.95)', offset: .6 }, { transform: 'translate(-50%,-46%) scale(1)' }], { duration: 520, easing: 'ease-out' });
        const m = 7; for (let k = 1; k <= m; k++) o.tm.push(setTimeout(() => { if (!o.dead) nb.textContent = String(Math.round(from + (acc - from) * (k / m))); }, 32 * k));
        if (st.set != null) {
          /* plancher : l'ancien chiffre se detache du score, barre, puis s'efface */
          const old = dom('div', 'd20-old', String(from)); old.style.left = (cx - fs0 * 1.15) + 'px'; old.style.top = nbY + 'px'; old.style.fontSize = Math.round(fs0 * .5) + 'px'; box.appendChild(old);
          old.animate([{ transform: 'translate(-50%,-50%) scale(1.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .2 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .65 }, { transform: 'translate(-50%, calc(-50% - 18px)) scale(.9)', opacity: 0 }], { duration: 1100, easing: 'ease-out' }).onfinish = () => old.remove();
          eq.firstChild.classList.add('x'); eq.appendChild(dom('span', 'f', '\u2192 ' + st.set));
        } else eq.appendChild(dom('span', st.add < 0 ? 'm neg' : 'm', st.t));
      });
    });
    const end = CHK_BASE + steps.length * CHK_STEP + 150;
    /* total : le chiffre se pose en or */
    at(end, () => { box.classList.add('final');
      const fr = dom('div', 'd20-hexfin'); fr.style.cssText = 'left:' + kx + 'px;top:' + dieY + 'px;width:' + (R * 2.9) + 'px;height:' + (R * 2.9) + 'px'; fr.appendChild(hexRing(R * 2.9)); const h2 = hexRing(R * 2.45); h2.classList.add('rev'); fr.appendChild(h2); box.appendChild(fr);
      fr.animate([{ transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.08)', opacity: 1, offset: .55 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
      dust(kx, dieY, 34, R * 1.9, false); dust(cx, nbY, 22, fs0 * 1.4, false); for (let k = 1; k <= 12; k++) at(end + k * 180, () => dust(kx, dieY, 5, R * 2, false));
      /* DD fixe par le MJ : DD en rouge et verdict sous le de ; si c'est rate, Relancer / Continuer */
      let dcv = null; for (const w of [window, window.parent, window.top]) { try { if (w && w.__lpDC > 0) { dcv = w.__lpDC; break; } } catch (e) { /* ignore */ } }
      if (dcv) {
        const ok = acc >= dcv, vd = dom('div', 'd20-verdict ' + (ok ? 'ok' : 'ko')); vd.style.left = (cx + fs0 * 1.9) + 'px'; vd.style.top = nbY + 'px'; vd.style.fontSize = Math.round(17 * U) + 'px';
        vd.appendChild(dom('span', 'dd', 'DD ' + dcv)); vd.appendChild(dom('b', '', ok ? 'Réussite' : 'Échec')); box.appendChild(vd);
        vd.animate([{ transform: 'translate(-50%,-30%) scale(.7)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.08)', opacity: 1, offset: .6 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
        eq.appendChild(dom('span', 'r', ok ? 'Réussite' : 'Échec'));
        if (!ok && typeof c.again === 'function' && !c.re) {
          o.keep = 1; const bar = dom('div', 'd20-rr'); bar.style.top = Math.min(H - 34 * U, nbY + fs0 * 1.25) + 'px';
          const mkb = (t, cls, fn) => { const b = dom('button', cls, t); b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); fn(); }); bar.appendChild(b); return b; };
          mkb('Relancer', 'again', () => { const f = c.again; o.stop(); setTimeout(f, 60); }); mkb('Continuer', 'go', () => { box.classList.add('out'); setTimeout(() => o.stop(), 600); });
          box.appendChild(bar); at(300, () => { bar.classList.add('on'); const b0 = bar.firstChild; if (b0 && b0.focus) b0.focus({ preventScroll: true }); });
        }
      }
      eq.appendChild(dom('span', 'r', '= ' + acc)); nb.animate([{ transform: 'translate(-50%,-46%) scale(1)' }, { transform: 'translate(-50%,-46%) scale(1.2)', offset: .4 }, { transform: 'translate(-50%,-46%) scale(1)' }], { duration: 600, easing: 'ease-in-out' }); });
    const hold = end + CHK_HOLD;
    const hold2 = end + 12000;
    o.tm.push(setTimeout(() => { if (!o.keep) box.classList.add('out'); }, hold), setTimeout(() => { if (!o.keep) o.stop(); }, hold + 700), setTimeout(() => { box.classList.add('out'); }, hold2), setTimeout(() => o.stop(), hold2 + 700));
  }

  /* ---------- lancer de des ---------- */
  function play(host, spec) {
    const set = (spec.set || []).slice(0, 40).filter(d => TYPES.includes(d.f)), mod = spec.mod | 0, N = set.length; if (!N) return null;
    const chk = spec.chk && typeof spec.chk === 'object' && N <= 2 && set.every(d => d.f === 20) ? spec.chk : null;
    const o = mkBox(host), W = o.W, H = o.H, g = o.g, dpr = o.dpr, rand = rng(spec.t || Date.now()), box = o.box;
    if (chk) o.box.classList.add('veil');
    let R = Math.max(26, Math.min(70, Math.min(W, H) * .095));
    if (N > 1) R = Math.max(15, Math.min(R, Math.sqrt(.5 * W * H / (13.9 * N))));
    const LY = chk ? chkLayout(W, H, 0) : null; if (chk) R = LY.R;
    const mg = R * 1.05, cx = W / 2, cy = H / 2, excl = N > 1 ? Math.max(70, Math.min(W, H) * .17) + R : 0;
    /* positions finales : dispersees, hors de la zone centrale ou s'affichera le total */
    const targets = []; let dmin = R * 2.2;
    if (chk) { const ty = LY.ty; (N === 2 ? [[cx - R * 1.3, ty], [cx + R * 1.3, ty]] : [[cx, ty]]).forEach(t => targets.push(t)); }
    else for (let i = 0; i < N; i++) {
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
    const total = chk ? chkTotal(chk, set) : set.reduce((s, d) => s + d.v, 0) + mod, fin = N === 1 ? 1.2 : 1, T = chk ? 3.1 : 2.9, TB = chk ? 2.0 : 1.75, GR = 1150, t0 = performance.now();
    const nb = document.createElement('b'); nb.className = 'd20-n';
    const fs0 = chk ? LY.fs0 : N === 1 ? Math.max(20, R * .31) : Math.max(24, Math.min(75, Math.min(W, H) * .1)), lb = chk ? chk.title : label(set, mod), raw = chk ? set[chkKeep(chk, set)].v : set.reduce((q, d) => q + d.v, 0);
    const chips = (Array.isArray(spec.mods) ? spec.mods.map(x => x | 0) : mod ? [mod] : []).filter(Boolean);
    const nat = !chk && N === 1 && set[0].f === 20 && (set[0].v === 1 || set[0].v === 20) ? set[0].v : 0;
    nb.style.fontSize = (nat ? fs0 * .8 : fs0) + 'px'; nb.textContent = nat ? 'NAT ' + nat : raw;
    if (chk) nb.style.top = LY.nbY + 'px'; else if (N === 1) nb.style.top = (cy + R * 1.2 + fs0 * .55) + 'px';
    if (!chk && N === 1 && !nat && !chips.length) nb.style.display = 'none';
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
      else if (chk) { if (!o.chkDone) { o.chkDone = 1; o.sty = spec.sty; box.classList.add('veil'); chkStage(o, chk, set, targets, LY, nb, W, H); } }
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
    return { total, label: lb, stop: o.stop, ms: chk ? chkMs(chk, tot) : 0 };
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
