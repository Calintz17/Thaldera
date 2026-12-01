/* Porcelain UX v235. Presentation only: original journal/GM handlers remain attached to their original IDs. */
(() => {
  'use strict';
  const KEY = 'thaldera-ui-theme';
  const root = document.documentElement;
  const read = () => { try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch (_) { return 'dark'; } };
  const apply = (mode, persist = false) => {
    mode = mode === 'light' ? 'light' : 'dark';
    root.dataset.uiTheme = mode;
    const sw = document.getElementById('td-theme-switch');
    if (sw) sw.setAttribute('aria-checked', String(mode === 'dark'));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = mode === 'dark' ? '#0b1230' : '#f7f1e6';
    if (persist) { try { localStorage.setItem(KEY, mode); } catch (_) {} }
  };
  apply(read());
  window.addEventListener('storage', ev => { if (ev.key === KEY || ev.key === null) apply(read()); });
  const mount = () => {
    const sw = document.getElementById('td-theme-switch');
    if (sw) sw.addEventListener('click', () => apply(root.dataset.uiTheme === 'dark' ? 'light' : 'dark', true));
    apply(read());
    const pairs = [['knowledgebtn', 'knowledgemenu'], ['settingsbtn', 'settingsmenu']]
      .map(([b, m]) => [document.getElementById(b), document.getElementById(m)])
      .filter(([b,m]) => b && m);
    const close = ([btn, menu], focus = false) => {
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (focus) btn.focus({ preventScroll: true });
    };
    const closeAll = () => pairs.forEach(p => close(p));
    const place = ([btn, menu]) => {
      const r = btn.getBoundingClientRect();
      menu.style.left = Math.max(8, Math.min(Math.round(r.left), innerWidth - menu.offsetWidth - 8)) + 'px';
      menu.style.top = Math.max(8, Math.min(Math.round(r.bottom + 5), innerHeight - menu.offsetHeight - 8)) + 'px';
    };
    pairs.forEach(pair => {
      const [btn, menu] = pair;
      btn.addEventListener('click', ev => {
        const open = menu.hidden;
        closeAll();
        if (!open) return;
        menu.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        place(pair);
        if (ev.detail === 0) menu.querySelector('button')?.focus({ preventScroll: true });
      });
      if (menu.id === 'knowledgemenu') {
        menu.addEventListener('click', ev => {
          if (!ev.target.closest('button')) return;
          // Capture because the original journal handlers stop propagation.
          queueMicrotask(() => { const focus = menu.contains(document.activeElement); close(pair, focus); });
        }, true);
        menu.addEventListener('keydown', ev => {
          const buttons = Array.from(menu.querySelectorAll('button:not([disabled])'));
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key) || !buttons.length) return;
          ev.preventDefault();
          const i = buttons.indexOf(document.activeElement);
          const n = ev.key === 'Home' ? 0 : ev.key === 'End' ? buttons.length - 1 : (i + (ev.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
          buttons[n].focus();
        });
      }
    });
    document.addEventListener('click', ev => pairs.forEach(pair => {
      const [btn, menu] = pair;
      if (!menu.hidden && !btn.contains(ev.target) && !menu.contains(ev.target)) close(pair);
    }), true);
    document.addEventListener('keydown', ev => {
      if (ev.key !== 'Escape') return;
      const pair = pairs.find(([, menu]) => !menu.hidden);
      if (pair) { ev.stopPropagation(); ev.preventDefault(); close(pair, true); }
    }, true);
    window.addEventListener('resize', closeAll);
    window.addEventListener('hashchange', closeAll);
    window.addEventListener('scroll', closeAll, { passive: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
