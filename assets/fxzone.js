/* Effets de map libres (v391) : eau, riviere, toile, acide, feu, lampe.
   Chaque zone = un canvas posé dans le monde de la map (coordonnees monde), sous les tokens.
   API : FXZ.create(z) -> { el, update(z), alpha(a), destroy() } avec z = { k, pts:[[x,y]...], a (0-100), w (largeur riviere), r (rayon lampe), c (couleur lampe) }. */
(function () {
  'use strict';
  const FXZ_CLOSED = { water: 1, web: 1, acid: 1, fire: 1 };
  const items = new Set(); let raf = 0;
  // Un seul observateur pour les deux vues. La marge prépare les effets avant leur entrée.
  const zones = new WeakMap();
  const visibility = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      const it = zones.get(target);
      if (!it) continue;
      if (isIntersecting) {
        if (!items.has(it)) {
          const now = performance.now();
          if (it.last) it.tm += Math.max(0, now - it.last) * it.sp;
          it.last = 0;
          items.add(it);
        }
      } else items.delete(it);
    }
    kick();
  }, {rootMargin:'96px'});
  function loop(t) { raf = 0; if (document.hidden) { if (items.size) raf = requestAnimationFrame(loop); return; } items.forEach(it => { try { const dt = it.last ? Math.min(100, t - it.last) : 0; it.last = t; it.tm += dt * it.sp; it.draw(it.tm); } catch (e) { /* ignore */ } }); if (items.size) raf = requestAnimationFrame(loop); }
  const kick = () => { if (!raf && items.size) raf = requestAnimationFrame(loop); };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mk = (n, f) => Array.from({ length: n }, f);

  /* ---------- geometrie ---------- */
  const bbox = (pts, pad) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }); return { x: x0 - pad, y: y0 - pad, w: Math.max(8, x1 - x0 + pad * 2), h: Math.max(8, y1 - y0 + pad * 2) }; };
  function rdp(p, e) { if (p.length < 3) return p; let md = 0, mi = 0; const a = p[0], b = p[p.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; for (let i = 1; i < p.length - 1; i++) { const d = Math.abs(dy * p[i][0] - dx * p[i][1] + b[0] * a[1] - b[1] * a[0]) / l; if (d > md) { md = d; mi = i; } } if (md > e) { const l1 = rdp(p.slice(0, mi + 1), e), l2 = rdp(p.slice(mi), e); return l1.slice(0, -1).concat(l2); } return [a, b]; }
  function resample(p, n) { const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const tot = L[L.length - 1] || 1, out = []; let j = 1; for (let k = 0; k < n; k++) { const s = tot * k / (n - 1); while (j < p.length - 1 && L[j] < s) j++; const f = (s - L[j - 1]) / ((L[j] - L[j - 1]) || 1); out.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * f, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * f]); } return out; }
  function smooth(p, it) { let q = p; for (let k = 0; k < it; k++) { const o = [q[0]]; for (let i = 0; i < q.length - 1; i++) { const a = q[i], b = q[i + 1]; o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } o.push(q[q.length - 1]); q = o; } return q; }
  const centroid = p => { let x = 0, y = 0; p.forEach(q => { x += q[0]; y += q[1]; }); return [x / p.length, y / p.length]; };
  const polyPath = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
  /* distance du centre au bord du polygone dans la direction a */
  function radial(p, c, a) { const dx = Math.cos(a), dy = Math.sin(a); let best = 0; for (let i = 0; i < p.length; i++) { const A = p[i], B = p[(i + 1) % p.length], ex = B[0] - A[0], ey = B[1] - A[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue; const t = ((A[0] - c[0]) * ey - (A[1] - c[1]) * ex) / den, u = ((A[0] - c[0]) * dy - (A[1] - c[1]) * dx) / den; if (t > 0 && u >= 0 && u <= 1 && t > best) best = t; } return best; }

  /* ---------- WebGL ---------- */
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const NOISE = `float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec2(11.3,7.1);a*=.5;}return s;}
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}`;
  const FS_WATER = `precision highp float;uniform vec2 res;uniform float t;uniform sampler2D mk;uniform float sc,sq;uniform vec3 tint;
${NOISE}
float wo(vec2 p,float tt){vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 o=h2(i+g);o=.5+.5*sin(tt+6.2831*o);vec2 r=g+o-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return sqrt(d2)-sqrt(d1);}
float layer(vec2 uv,float s,float sp,float ph,vec2 dr){float a=.5+.5*sin(t*.5+ph);a=a*a;float v=wo(uv*s+dr*t*.04,t*sp+ph);float w=mix(.03,.2,a);float vein=1.-smoothstep(0.,w,v);float glow=1.-smoothstep(0.,w*3.,v);return a*(vein*.55+glow*.3);}
void main(){vec2 uv=gl_FragCoord.xy/res.y*sc;uv.y*=sq;vec2 q=gl_FragCoord.xy/res;float m=texture2D(mk,vec2(q.x,1.-q.y)).a;
 float v=layer(uv,3.2,.4,0.,vec2(1.,.3))+layer(uv,4.6,.5,2.6,vec2(-.6,.5));
 v=clamp(v*.5,0.,1.)*m;vec3 col=mix(tint,mix(tint,vec3(1.),.55),v);float bd=m*.24;float a=clamp(v*.8+bd,0.,1.);vec3 c=(col*v*.8+tint*.14*bd);gl_FragColor=vec4(c,a);}`;
  const FS_RIVER = `precision highp float;uniform vec2 res;uniform float t,W,nP;uniform vec2 P[48];uniform float Sx[48];
${NOISE}
float rid(vec2 p){return 1.-abs(2.*fbm(p)-1.);}
void main(){vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);float best=1e9,s=0.,side=0.,bi=0.,bu=0.,bL=1.;
 for(int i=0;i<47;i++){if(float(i)>=nP-1.)break;vec2 a=P[i],b=P[i+1],ba=b-a;float L=dot(ba,ba);float u=clamp(dot(p-a,ba)/max(L,1e-6),0.,1.);vec2 c=a+ba*u;float d=length(p-c);if(d<best){best=d;s=Sx[i]+u*sqrt(L);side=(ba.x*(p-a).y-ba.y*(p-a).x)>0.?d:-d;bi=float(i);bu=dot(p-a,ba)/max(L,1e-6);bL=sqrt(L);}}
 float k=2.4/W;float bank=W*(1.+.16*(fbm(vec2(s*.02,3.))-.5));float m=1.-smoothstep(bank*.72,bank,best);
 float beyond=0.;if(bi<.5)beyond=max(beyond,-bu*bL);if(bi>nP-2.5)beyond=max(beyond,(bu-1.)*bL);m*=1.-smoothstep(0.,1.5,beyond);
 float sp=W*.9;vec2 f=vec2((s-t*sp*.35)*k*.55,side*k*1.1);
 vec2 wv=vec2(fbm(f*1.6+vec2(0.,t*.05)),fbm(f*1.6+vec2(5.2,-t*.04)));
 float l1=fbm(f*2.2+wv*1.8);float r1=1.-abs(2.*l1-1.);
 vec2 f2=vec2((s-t*sp*.6)*k*1.1,side*k*2.);float l2=fbm(f2*2.4+wv*1.2+3.7);float r2=1.-abs(2.*l2-1.);
 float lq=pow(r1,4.)*.7+pow(r2,6.)*.7;
 vec3 base=vec3(.05,.15,.2);vec3 hi=vec3(.55,.82,.88);vec3 col=base+hi*lq*.75;float a=m*(.42+.3*l1)+m*lq*.2;
 gl_FragColor=vec4(col*a,a);}`;
  /* acide : liquide epais vert fluo, alveoles sombres separees par des veines lumineuses, grappes de bulles.
     Boucle parfaite sur 6 s (le temps entre en sin/cos d'un multiple entier de 2 pi / 6), memes images que les fichiers img/fx/Acide - *.webp (tools/make_acid_fx.py). */
  const FS_ACID = `precision highp float;uniform vec2 res;uniform float t,cs,under;uniform sampler2D mk;
${NOISE}
vec2 wor(vec2 p,float tt){vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 o=h2(i+g);o=.5+.5*sin(tt+6.2831*o);vec2 r=g+o-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return sqrt(vec2(d1,d2));}
vec3 bubs(vec2 p,float tt,float cl){vec2 i=floor(p),f=fract(p);float rim=0.,fil=0.,spc=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 id=i+g;vec2 o=h2(id);vec2 o2=h2(id+7.7);float on=step(cl,vn(id*.23+3.1))*step(.25,o2.x);float life=fract(tt/6.2831+o2.y);float gr=sin(3.14159*life);gr=pow(gr,.6);vec2 c=g+.5+.28*vec2(sin(tt+6.2831*o.x),cos(tt+6.2831*o.y))+vec2(0.,-.18*life);float r=(.12+.22*o2.x)*gr;vec2 d=c-f;float l=length(d);float ring=1.-smoothstep(.01,.04,abs(l-r));ring*=smoothstep(.0,.04,r);rim=max(rim,ring*on);fil=max(fil,on*(1.-smoothstep(r-.02,r,l))*smoothstep(.0,.04,r));vec2 hd=(d+vec2(.35,-.35)*r);spc=max(spc,on*(1.-smoothstep(0.,r*.3,length(hd)))*smoothstep(.0,.05,r));}return vec3(rim,fil,spc);}
void main(){vec2 q=gl_FragCoord.xy/res;float m=texture2D(mk,vec2(q.x,1.-q.y)).a;vec2 uv=gl_FragCoord.xy/cs;float tt=t*1.0471976;
 vec2 wv=vec2(fbm(uv*.5+vec2(cos(tt),sin(tt))*.7),fbm(uv*.5+vec2(5.2,1.3)+vec2(sin(tt),cos(tt))*.7));
 vec2 p=uv+(wv-.5)*1.5;vec2 w1=wor(p,tt),w2=wor(p*1.85+3.1,tt*2.);
 float e1=w1.y-w1.x,e2=w2.y-w2.x;float v1=1.-smoothstep(0.,.26,e1);float g1=1.-smoothstep(0.,.8,e1);float v2=1.-smoothstep(0.,.14,e2);
 float br=fbm(uv*.8+wv*2.+vec2(cos(tt),sin(tt))*.5);float patch=smoothstep(.35,.8,br);
 float lit=.55+.45*patch;float core=(v1*v1*.8+v2*.3*(.4+g1))*lit;float glow=g1*(.35+.65*patch)+patch*.22;
 vec3 deep=vec3(.015,.16,.03),mid=vec3(.12,.78,.1),hi=vec3(.62,1.,.4),wh=vec3(.9,1.,.82);
 vec3 col=deep*(1.-g1*.6)+mid*glow*.85+hi*core*.8+wh*pow(core,3.)*.5;
 float a=.74+.26*clamp(glow+core,0.,1.);
 vec3 bb=bubs(uv*.9,tt,.58);vec3 bs=bubs(uv*1.9+9.3,tt*2.,.56);
 float rim=max(bb.x,bs.x*.85),fil=max(bb.y,bs.y*.8),spc=max(bb.z,bs.z*.9);
 col=mix(col,col*.5,fil*.45);col+=vec3(.62,1.,.5)*fil*.12;col=mix(col,vec3(.85,1.,.75),rim*.8)+wh*spc*.8;a=max(a,max(rim*.95,fil*.5));
 col+=vec3(.05,.35,.06)*under;a=max(a,under*.5);col=min(col,vec3(1.));gl_FragColor=vec4(col*a*m,a*m);}`;
  /* Un seul contexte WebGL partage pour toutes les zones (eau, riviere) : les navigateurs plafonnent a ~16 contextes,
     chacun coute de la memoire GPU. Chaque zone dessine dans la zone (0,0,w,h) du canvas partage puis la recopie en 2D. */
  /* planche de flammes de la zone Feu (tools/make_fire_atlas.py), chargee une seule fois */
  let FIRE = null;
  function fireAtlas() { if (!FIRE) { FIRE = new Image(); FIRE.decoding = 'async'; FIRE.src = new URL('img/fx/fire-atlas.webp?v=2', document.baseURI).href; } return FIRE.complete && FIRE.naturalWidth ? FIRE : null; }
  let SH = null;
  function shared() {
    if (SH && !SH.g.isContextLost()) return SH;
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16;
    const g = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, stencil: false }); if (!g) return null;
    const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    g.enable(g.SCISSOR_TEST); SH = { cv, g, buf: b, progs: new Map() };
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); SH = null; });
    return SH;
  }
  function mkGL(cv, fs) {
    const S0 = shared(); if (!S0) return null; const g = S0.g;
    let pr = S0.progs.get(fs);
    if (!pr) {
      const sh = (ty, s) => { const o = g.createShader(ty); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) { console.warn(g.getShaderInfoLog(o)); return null; } return o; };
      const v = sh(g.VERTEX_SHADER, VS), f = sh(g.FRAGMENT_SHADER, fs); if (!v || !f) return null;
      pr = g.createProgram(); g.attachShader(pr, v); g.attachShader(pr, f); g.bindAttribLocation(pr, 0, 'p'); g.linkProgram(pr); S0.progs.set(fs, pr);
    }
    const ul = {};
    return { g, pr, set: null, u: n => (n in ul ? ul[n] : (ul[n] = g.getUniformLocation(pr, n))) };
  }
  /* dessine une image de la zone : programme, uniformes propres a la zone, puis recopie dans son canvas 2D */
  function glFrame(GL, cv, c2, t) {
    const S0 = shared(); if (!S0 || S0.g !== GL.g) return false; const g = S0.g, w = cv.width, h = cv.height;
    if (S0.cv.width < w) S0.cv.width = w; if (S0.cv.height < h) S0.cv.height = h;
    g.useProgram(GL.pr); g.bindBuffer(g.ARRAY_BUFFER, S0.buf); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.viewport(0, 0, w, h); g.scissor(0, 0, w, h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
    if (GL.set) GL.set(); g.uniform1f(GL.u('t'), t / 1000); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    c2.clearRect(0, 0, w, h); c2.drawImage(S0.cv, 0, S0.cv.height - h, w, h, 0, 0, w, h); return true;
  }

  /* ---------- fabrique ---------- */
  function create(z0) {
    const cv = document.createElement('canvas'); cv.className = 'vtt-fzc';
    let clipP = null, z = null, B = null, S = 1, ctx = null, GL = null, tex = null, pts = [], c0 = [0, 0], rad = null, B0 = [], fl = [];
    const freeTex = () => { if (tex && SH && !SH.g.isContextLost()) SH.g.deleteTexture(tex); tex = null; };
    /* masque de la zone en texture (blanc dans le polygone, bord adouci) pour les formes dessinees par shader */
    const mkMask = (g, blur) => { const m = document.createElement('canvas'); m.width = cv.width; m.height = cv.height; const mc = m.getContext('2d'); mc.filter = 'blur(' + blur + 'px)'; mc.fillStyle = '#fff'; if (pts.length > 2) { polyPath(mc, pts); mc.fill(); } const tx = g.createTexture(); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tx); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, m); [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([a, b]) => g.texParameteri(g.TEXTURE_2D, a, b)); m.width = m.height = 0; return tx; };
    const it = { el: cv, draw: () => {}, update, alpha, speed, destroy, tm: 0, last: 0, sp: 1 };
    function setup() {
      const k = z.k, big = k === 'water' || k === 'river';
      let raw = (z.pts || []).filter(p => p && isFinite(p[0]) && isFinite(p[1]));
      if (FXZ_CLOSED[k] && raw.length > 2) raw = smooth(raw.concat([raw[0]]), 2).slice(0, -1);
      let pad = 14;
      if (k === 'river') pad = (+z.w || 80) * 1.2; if (k === 'lamp') pad = (+z.r || 150) * 1.7;
      B = raw.length ? bbox(raw, pad) : { x: 0, y: 0, w: 16, h: 16 };
      if (k === 'lamp' && raw.length) B = { x: raw[0][0] - pad, y: raw[0][1] - pad, w: pad * 2, h: pad * 2 };
      S = Math.min(3, (big ? 1000 : 1300) / Math.max(B.w, B.h));
      cv.style.left = B.x + 'px'; cv.style.top = B.y + 'px'; cv.style.width = B.w + 'px'; cv.style.height = B.h + 'px';
      cv.width = Math.max(8, Math.round(B.w * S)); cv.height = Math.max(8, Math.round(B.h * S));
      pts = raw.map(([x, y]) => [(x - B.x) * S, (y - B.y) * S]);
      c0 = centroid(pts.length ? pts : [[cv.width / 2, cv.height / 2]]);
      GL = null; ctx = null; clipP = Array.isArray(z.clip) && z.clip.length > 2 ? z.clip.map(([x, y]) => [(x - B.x) * S, (y - B.y) * S]) : null;
      freeTex();
      if (k === 'water') { GL = mkGL(cv, FS_WATER); if (GL) { const g = GL.g; tex = mkMask(g, Math.max(2, 7 * S));
        const W0 = cv.width, H0 = cv.height, sc = Math.max(.6, Math.min(2.2, 900 / Math.max(B.w, B.h) * .9 + .3)) * Math.pow(50 / Math.max(10, Math.min(100, z.sz == null ? 50 : +z.sz)), 1.2), tc = (z.c || '112,204,224').split(',').map(Number), sq = 1 + Math.max(0, Math.min(100, +z.pe || 0)) / 100 * 2.2, tx = tex;
        GL.set = () => { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tx); g.uniform2f(GL.u('res'), W0, H0); g.uniform1i(GL.u('mk'), 0); g.uniform1f(GL.u('sc'), sc); g.uniform3f(GL.u('tint'), (tc[0] || 0) / 255, (tc[1] || 0) / 255, (tc[2] || 0) / 255); g.uniform1f(GL.u('sq'), sq); }; ctx = cv.getContext('2d'); } }
      else if (k === 'acid') { GL = mkGL(cv, FS_ACID); if (GL) { const g = GL.g; tex = mkMask(g, Math.max(1.5, 3 * S)); const W0 = cv.width, H0 = cv.height, cs = 64 * S * Math.pow(50 / Math.max(10, Math.min(100, z.sz == null ? 50 : +z.sz)), 1), un = z.under == null ? 1 : +z.under, tx = tex;
        GL.set = () => { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tx); g.uniform2f(GL.u('res'), W0, H0); g.uniform1i(GL.u('mk'), 0); g.uniform1f(GL.u('cs'), cs); g.uniform1f(GL.u('under'), un); }; ctx = cv.getContext('2d'); } }
      else if (k === 'river') { GL = mkGL(cv, FS_RIVER); if (GL) { const g = GL.g; let p = pts.length > 1 ? rdp(pts, Math.max(6, (+z.w || 80) * S * .5)) : [[0, 0], [10, 10]]; if (p.length < 2) p = [pts[0], pts[pts.length - 1]]; p = resample(smooth(p, 2), 47); const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const fp = new Float32Array(96), fs = new Float32Array(48); p.forEach((q, i) => { fp[i * 2] = q[0]; fp[i * 2 + 1] = q[1]; fs[i] = L[i]; }); const W0 = cv.width, H0 = cv.height, nP = p.length, Wd = (+z.w || 80) * S;
        GL.set = () => { g.uniform2f(GL.u('res'), W0, H0); g.uniform2fv(GL.u('P'), fp); g.uniform1fv(GL.u('Sx'), fs); g.uniform1f(GL.u('nP'), nP); g.uniform1f(GL.u('W'), Wd); }; ctx = cv.getContext('2d'); } }
      else ctx = cv.getContext('2d');
      cv.style.opacity = String(Math.max(0, Math.min(100, z.a == null ? 100 : +z.a)) / 100);
      /* precalculs 2D */
      if (k === 'web' && pts.length > 2) { rad = mk(180, (_, i) => radial(pts, c0, i / 180 * 6.2832)); const N = 26; fl = mk(N, (_, i) => ({ a: i / N * 6.2832 + (rnd() - .5) * .18, k: .8 + rnd() * .5, ph: rnd() * 6 })); B0 = mk(44, () => ({ a: rnd() * 6.2832, r0: rnd() * .5, r1: .6 + rnd() * .4 })); }
      if (k === 'fire') {
        B0 = []; const bb = bbox(pts, 0), T = Math.max(150, Math.min(320, Math.max(bb.w, bb.h) / S / 2)) * S, st = T * .76; B0.T = T;
        for (let x = bb.x - T * .2; x < bb.x + bb.w + T * .2; x += st) for (let y = bb.y - T * .2; y < bb.y + bb.h + T * .2; y += st) B0.push({ x: x + (rnd() - .5) * st * .5, y: y + (rnd() - .5) * st * .5, r: Math.floor(rnd() * 4) * Math.PI / 2, f: rnd() < .5 ? 1 : -1, ph: rnd() * 24 });
      }
      it.draw = DRAW[k] || (() => {});
    }
    const DRAW = {
      water(t) { if (GL && ctx) glFrame(GL, cv, ctx, t); },
      river(t) { if (GL && ctx) glFrame(GL, cv, ctx, t); },
      web(t) {
        const g = ctx, w = cv.width, h = cv.height; g.clearRect(0, 0, w, h); if (pts.length < 3) return; const gust = .6 + .4 * Math.sin(t / 1700) + .3 * Math.max(0, Math.sin(t / 4300)), R0 = Math.max(...rad) || 1;
        const pt = (a, r, ph) => { const wd = Math.sin(t / 620 + ph + r / (40 * S)) * (r / R0) * 3.2 * S * gust; return [c0[0] + Math.cos(a) * r + Math.sin(a) * wd, c0[1] + Math.sin(a) * r - Math.cos(a) * wd]; };
        const edge = a => rad[((Math.round(((a % 6.2832) + 6.2832) % 6.2832 / 6.2832 * 180)) % 180)] || R0;
        g.save(); polyPath(g, pts); g.fillStyle = 'rgba(235,240,235,.05)'; g.fill(); g.clip();
        g.strokeStyle = 'rgba(245,248,245,.82)'; g.lineWidth = Math.max(.8, 1.2 * S); fl.forEach(q => { const r = edge(q.a) * 1.15; g.beginPath(); g.moveTo(c0[0], c0[1]); for (let k = 1; k <= 8; k++) { const [x, y] = pt(q.a, r * k / 8, q.ph); g.lineTo(x, y); } g.stroke(); });
        g.strokeStyle = 'rgba(245,248,245,.35)'; g.lineWidth = Math.max(.5, .6 * S); B0.forEach(q => { const r = edge(q.a) * 1.1; g.beginPath(); for (let k = 0; k <= 6; k++) { const [x, y] = pt(q.a + Math.sin(k) * .02, r * (q.r0 + (q.r1 - q.r0) * k / 6), 1); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
        const N = fl.length; g.lineWidth = Math.max(.6, .9 * S); for (let ring = 1; ring <= 13; ring++) { const rr = R0 * ring / 11; g.beginPath(); for (let i = 0; i <= N; i++) { const q = fl[i % N], a = q.a + (i === N ? 6.2832 : 0); const lim = edge(q.a) * 1.15, r2 = Math.min(rr * (1 - .07 * Math.sin(i * 2 + ring)), lim); const [x, y] = pt(a, r2, q.ph); if (i) { const pq = fl[(i - 1) % N], ma = (pq.a + a) / 2, mr = Math.min(rr, edge(pq.a) * 1.15) * (.84 + .03 * Math.sin(ring * 3 + i)); const [mx, my] = pt(ma, mr, q.ph); g.quadraticCurveTo(mx, my, x, y); } else g.moveTo(x, y); } g.strokeStyle = 'rgba(245,248,245,' + Math.max(.18, .62 - ring * .03) + ')'; g.stroke(); }
        g.restore();
      },
      acid(t) {
        if (!GL || !ctx || !glFrame(GL, cv, ctx, t) || z.under === 0) return;
        ctx.save(); polyPath(ctx, pts); ctx.strokeStyle = 'rgba(205,255,130,.9)'; ctx.lineWidth = Math.max(1.4, 2.2 * S); ctx.stroke(); ctx.restore();
      },
      fire(t) {
        const g = ctx, w = cv.width, h = cv.height; g.clearRect(0, 0, w, h); if (pts.length < 3) return;
        g.save(); polyPath(g, pts); g.clip(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,85,10,.26)'; g.fillRect(0, 0, w, h);
        const A = fireAtlas();
        if (A && B0.length) { /* memes flammes que l'onglet Effet : planche de 24 images au bord fondu, semees en recouvrement (rotation, miroir, phase propres), fondu entre deux images */
          const T = B0.T, u0 = t / 166; g.globalCompositeOperation = 'screen';
          B0.forEach(q => { const u = (u0 + q.ph) % 24, f0 = Math.floor(u), wb = u - f0;
            for (let pass = 0; pass < 2; pass++) { const fr = (f0 + pass) % 24, al = pass ? wb : 1 - wb; if (al < .02) continue; g.globalAlpha = al * .88;
              g.save(); g.translate(q.x, q.y); g.rotate(q.r); g.scale(q.f, 1); g.drawImage(A, (fr % 6) * 288, Math.floor(fr / 6) * 288, 288, 288, -T / 2, -T / 2, T, T); g.restore(); } });
          g.globalAlpha = 1;
        }
        g.restore();
      },
      lamp(t) {
        const g = ctx, w = cv.width, h = cv.height; g.clearRect(0, 0, w, h); const x = w / 2, y = h / 2, R = (+z.r || 150) * S;
        const kf = (z.fl == null ? 70 : +z.fl) / 100, f = .72 + (.18 * Math.sin(t / 230) + .1 * Math.sin(t / 97 + 1.3) + .05 * Math.sin(t / 41)) * kf, r = R * f; g.globalCompositeOperation = 'lighter';
        if (clipP) { g.save(); polyPath(g, clipP); g.clip(); }
        const c = (z.c || '255,170,60').split(',').map(Number);
        let q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(' + c.join(',') + ',' + .55 * f + ')'); q.addColorStop(.35, 'rgba(' + [c[0], c[1] * .72 | 0, c[2] * .4 | 0].join(',') + ',' + .25 * f + ')'); q.addColorStop(1, 'rgba(' + c[0] + ',90,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
        q = g.createRadialGradient(x, y, 0, x, y, r * .22); q.addColorStop(0, 'rgba(255,235,170,' + .8 * f + ')'); q.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); if (clipP) g.restore(); g.globalCompositeOperation = 'source-over';
      },
    };
    function update(nz) { z = Object.assign({}, nz); it.sp = Math.max(0, Math.min(100, z.sp == null ? 100 : +z.sp)) / 100; setup(); }
    function speed(v) { it.sp = Math.max(0, Math.min(100, v == null ? 100 : +v)) / 100; }
    function alpha(a) { cv.style.opacity = String(Math.max(0, Math.min(100, +a)) / 100); }
    function destroy() { visibility?.unobserve(cv); zones.delete(cv); items.delete(it); if (cv.parentNode) cv.parentNode.removeChild(cv); freeTex(); GL = null; ctx = null; cv.width = cv.height = 0; }
    update(z0); zones.set(cv, it); visibility?.observe(cv); items.add(it); kick();
    return it;
  }

  /* ---------- calque de scene (paysage, PNJ) : meteo POV et lueurs (lampes, yeux) ---------- */
  const WSET = {
    rain: { col: 'rgba(200,215,235,A)', len: 70, sp: 900, n: 340, splash: 1, tint: 'rgba(20,30,50,.18)' },
    acid: { col: 'rgba(150,255,110,A)', len: 64, sp: 780, n: 300, splash: 1, tint: 'rgba(20,50,10,.22)' },
    blood: { col: 'rgba(200,30,40,A)', len: 80, sp: 860, n: 300, splash: 1, tint: 'rgba(50,5,8,.25)' },
  };
  function sceneLayer(host) {
    const cv = document.createElement('canvas'); cv.className = 'vtt-sfx'; host.appendChild(cv);
    const g = cv.getContext('2d'); let fx = {}, w = 0, h = 0, P = [], last = 0, raf2 = 0, kind = '', SP = [], dead = false;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null; if (ro) ro.observe(host);
    function size() { const r = host.getBoundingClientRect(); w = cv.width = Math.max(2, Math.round(r.width)); h = cv.height = Math.max(2, Math.round(r.height)); P = []; kind = ''; }
    function seedP(k) { kind = k; SP = []; const n = k === 'snow' ? 260 : k === 'ember' ? 140 : (WSET[k] || WSET.rain).n; P = mk(n, () => ({ x: rnd() * w, y: rnd() * h, z: .4 + rnd() * .9, ph: rnd() * 6, v: 12 + rnd() * 30, s: .6 + rnd() * 1.8 })); }
    function frame(t) {
      raf2 = 0; if (dead) return; if (document.hidden) { raf2 = requestAnimationFrame(frame); return; }
      const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; g.clearRect(0, 0, w, h);
      const wx = fx.w, I = wx ? Math.max(0, Math.min(100, +wx.i)) / 100 : 0;
      if (wx && wx.t && I > 0) {
        if (kind !== wx.t) seedP(wx.t);
        const k = wx.t, n = Math.floor(P.length * (.08 + .92 * I));
        if (WSET[k]) {
          const c = WSET[k]; g.fillStyle = c.tint.replace(/([\d.]+)\)$/, (m, a) => (a * I).toFixed(3) + ')'); g.fillRect(0, 0, w, h); g.lineCap = 'round';
          const sc = Math.max(.6, h / 540);
          for (let i = 0; i < n; i++) { const p = P[i], v = c.sp * p.z * sc; p.x -= v * dt * .22; p.y += v * dt; if (p.y > h) { if (c.splash && p.z > .9 && SP.length < 80) SP.push({ x: p.x, y: h - rnd() * h * .18, a: 1 }); p.y = -20; p.x = rnd() * w * 1.2; }
            g.strokeStyle = c.col.replace('A', ((.2 + p.z * .35) * (.55 + .45 * I)).toFixed(2)); g.lineWidth = p.z * 1.4 * sc; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + c.len * sc * p.z * .22, p.y - c.len * sc * p.z); g.stroke(); }
          for (let i = SP.length - 1; i >= 0; i--) { const q = SP[i]; q.a -= dt * 3; if (q.a <= 0) { SP.splice(i, 1); continue; } g.strokeStyle = c.col.replace('A', (q.a * .5).toFixed(2)); g.lineWidth = 1; g.beginPath(); g.ellipse(q.x, q.y, (1 - q.a) * 9 * sc, (1 - q.a) * 3 * sc, 0, 0, 7); g.stroke(); }
        } else if (k === 'snow') {
          g.fillStyle = 'rgba(180,200,225,' + (.1 * I).toFixed(3) + ')'; g.fillRect(0, 0, w, h);
          for (let i = 0; i < n; i++) { const p = P[i]; p.y += 40 * p.z * dt * (h / 540); p.x += Math.sin(t / 900 + p.ph) * 18 * dt - 6 * dt; if (p.y > h + 5) { p.y = -5; p.x = rnd() * w; } if (p.x < -5) p.x = w + 5; g.fillStyle = 'rgba(255,255,255,' + (.35 + p.z * .4).toFixed(2) + ')'; g.beginPath(); g.arc(p.x, p.y, p.z * 2.1 * Math.max(.7, h / 540), 0, 7); g.fill(); }
        } else if (k === 'ember') {
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < n; i++) { const p = P[i]; p.y -= p.v * dt * (h / 540); p.x += Math.sin(t / 500 + p.ph) * 10 * dt; if (p.y < -5) { p.y = h + 5; p.x = rnd() * w; } const a = .5 + .5 * Math.sin(t / 200 + p.ph); g.fillStyle = 'rgba(255,' + (120 + a * 90 | 0) + ',40,' + (.35 + a * .5).toFixed(2) + ')'; g.beginPath(); g.arc(p.x, p.y, p.s * Math.max(.8, h / 540), 0, 7); g.fill(); }
          g.globalCompositeOperation = 'source-over';
        }
      }
      const gl = fx.g || [];
      if (gl.length) {
        g.globalCompositeOperation = 'lighter';
        gl.forEach((q, i) => {
          const x = q.x * w, y = q.y * h, a = Math.max(0, Math.min(100, q.a == null ? 70 : +q.a)) / 100, c = (q.c || '255,170,60').split(',').map(Number), eye = q.e;
          const kf = (q.fl == null ? 70 : +q.fl) / 100, f = eye ? .7 + (.3 * Math.sin(t / 620 + i * .5) + .08 * Math.sin(t / 83)) * kf : .72 + (.18 * Math.sin(t / 230 + i) + .1 * Math.sin(t / 97 + 1.3) + .05 * Math.sin(t / 41)) * kf, r = Math.max(4, (+q.r || .1) * w) * f;
          let rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(' + c.join(',') + ',' + (.6 * f * a).toFixed(3) + ')'); rg.addColorStop(eye ? .3 : .35, 'rgba(' + [c[0], c[1] * .7 | 0, c[2] * .4 | 0].join(',') + ',' + ((eye ? .45 : .25) * f * a).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(' + c[0] + ',90,0,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
          rg = g.createRadialGradient(x, y, 0, x, y, r * (eye ? .4 : .22)); rg.addColorStop(0, 'rgba(255,240,190,' + (.85 * f * a).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
        });
        g.globalCompositeOperation = 'source-over';
      }
      resume();
    }
    let inView=true;
    function resume(){
      if(!dead && inView && !raf2 && (fx.g?.length || (fx.w?.t && +fx.w.i>0))) raf2=requestAnimationFrame(frame);
    }
    const io=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
      inView=entries[entries.length-1].isIntersecting;
      if(inView)resume();
      else if(raf2){cancelAnimationFrame(raf2);raf2=0;}
    },{rootMargin:'96px'});
    size(); io?.observe(cv);
    return { set(f) {
      fx=f||{};
      if(!fx.g?.length && !(fx.w?.t && +fx.w.i>0)){
        if(raf2)cancelAnimationFrame(raf2);
        raf2=0;g.clearRect(0,0,w,h);
      }else resume();
    }, destroy() { dead = true; io?.disconnect(); if (raf2) cancelAnimationFrame(raf2); if (ro) ro.disconnect(); cv.remove(); } };
  }
  /* test de clic sur une zone : polygone ferme, trace de riviere (demi-largeur w), disque de lampe (rayon r) */
  function hit(k, p, x, y, w, r) {
    if (!p || !p.length) return false;
    if (k === 'lamp') return Math.hypot(x - p[0][0], y - p[0][1]) < Math.max(24, (+r || 150) * .25);
    if (k === 'river') { const hw = (+w || 80) * .9; for (let i = 0; i < p.length - 1; i++) { const ax = p[i][0], ay = p[i][1], dx = p[i + 1][0] - ax, dy = p[i + 1][1] - ay, L = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)); if (Math.hypot(x - ax - dx * u, y - ay - dy * u) < hw) return true; } return false; }
    let ins = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) ins = !ins; }
    return ins;
  }
  /* trace a main levee : points bruts -> forme propre (zone fermee ou trace ouvert) */
  function clean(raw, closed, tol, maxN) {
    let p = raw.slice(); if (p.length < 3) return p.map(q => [Math.round(q[0]), Math.round(q[1])]);
    if (closed) { let fi = 0, fd = 0; p.forEach((q, i) => { const d = Math.hypot(q[0] - p[0][0], q[1] - p[0][1]); if (d > fd) { fd = d; fi = i; } }); const a = rdp(p.slice(0, fi + 1), tol), b = rdp(p.slice(fi).concat([p[0]]), tol); p = a.slice(0, -1).concat(b.slice(0, -1)); }
    else p = rdp(p, tol);
    const max = maxN || (closed ? 28 : 20); if (p.length > max) p = resample(p, max);
    return p.map(q => [Math.round(q[0]), Math.round(q[1])]);
  }
  window.FXZ = { create, sceneLayer, hit, clean, kick, bbox, centroid, resample, KINDS: { water: 'Eau', river: 'Rivière', web: 'Toile', acid: 'Acide', fire: 'Feu', lamp: 'Lampe' }, CLOSED: { water: 1, web: 1, acid: 1, fire: 1 } };
})();
