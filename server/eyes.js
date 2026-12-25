// Runs inside the filmed page, before its own code. Tells the operator what can be seen and used, notices when the page
// has settled and what a step changed, and blurs anything that looks like a key before it is ever painted.
(() => {
  if (window.__sc || window.top !== window) return;
  const KEYS = /\b(sk-[\w-]{16,}|sk_(live|test)_\w{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|xox[abprs]-[\w-]{10,}|eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]+|glpat-[\w-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;
  const S = (window.__sc = { refs: [], last: performance.now(), touched: new Set(), hidden: 0 });

  const hide = (n) => {
    const el = n.nodeType === 3 ? n.parentElement : n; if (!el) return;
    if (n.nodeType === 3) { if (KEYS.test(n.data)) { el.style.setProperty('filter', 'blur(7px)', 'important'); S.hidden++; } return; }
    if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && KEYS.test(el.value || '')) { el.style.setProperty('-webkit-text-security', 'disc', 'important'); S.hidden++; }
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.data.length > 15 && KEYS.test(w.currentNode.data)) hide(w.currentNode);
  };
  new MutationObserver((list) => {
    S.last = performance.now();
    for (const m of list) {
      const el = m.type === 'characterData' ? m.target.parentElement : m.target;
      if (m.type === 'childList') { for (const n of m.addedNodes) { if (n.nodeType === 1 || n.nodeType === 3) hide(n); if (n.nodeType === 1) S.touched.add(n); else if (el) S.touched.add(el); } } else { if (m.type === 'characterData') hide(m.target); if (el) S.touched.add(el); }
    }
    if (S.touched.size > 3000) S.touched.clear();
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'open', 'hidden', 'aria-expanded', 'aria-selected', 'aria-checked', 'data-state', 'value', 'src'] });
  addEventListener('input', (e) => { S.last = performance.now(); if (e.target?.nodeType === 1) hide(e.target); }, true);

  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const shown = (el) => { const r = el.getBoundingClientRect(); if (r.width < 3 || r.height < 3) return false; return el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : true; };
  const inView = (r) => r.y + r.h > 4 && r.x + r.w > 4 && r.y < innerHeight - 4 && r.x < innerWidth - 4;
  const squash = (s, n = 90) => { s = String(s || '').replace(new RegExp(KEYS, 'g'), '••••').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
  const up = (n) => n.parentElement || n.getRootNode()?.host || null;
  // Something else may lie on top: a dialog, a menu, a banner.
  const reachable = (el) => {
    const r = el.getBoundingClientRect(), pts = [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.2]];
    return pts.some(([a, b]) => { const x = r.x + r.width * a, y = r.y + r.height * b; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false; let t = document.elementFromPoint(x, y); while (t?.shadowRoot) { const d = t.shadowRoot.elementFromPoint(x, y); if (!d || d === t) break; t = d; } for (; t; t = up(t)) if (t === el) return true; return false; });
  };
  const ROLES = { A: 'link', BUTTON: 'button', SELECT: 'select', TEXTAREA: 'textbox', SUMMARY: 'button' };
  const roleOf = (el) => {
    const r = el.getAttribute('role'); if (r && /^(button|link|tab|menuitem\w*|option|checkbox|radio|switch|textbox|combobox|slider|treeitem|searchbox|spinbutton|gridcell)$/.test(r)) return r;
    if (el.tagName === 'INPUT') { const t = el.type; return t === 'hidden' ? '' : /^(checkbox|radio)$/.test(t) ? t : /^(submit|button|reset|image)$/.test(t) ? 'button' : t === 'range' ? 'slider' : t === 'file' ? 'file' : 'textbox'; }
    if (el.tagName === 'A' && !el.hasAttribute('href') && !el.onclick) return '';
    if (ROLES[el.tagName]) return ROLES[el.tagName];
    if (el.isContentEditable && !el.parentElement?.isContentEditable) return 'textbox';
    if (el.draggable && el.tagName !== 'IMG') return 'draggable';
    if (el.hasAttribute('tabindex') && el.tabIndex >= 0) return 'button';
    if (el.tagName !== 'HTML' && el.tagName !== 'BODY' && getComputedStyle(el).cursor === 'pointer' && (!up(el) || getComputedStyle(up(el)).cursor !== 'pointer')) return 'button';
    return '';
  };
  const nameOf = (el) => {
    const by = el.getAttribute('aria-labelledby')?.split(/\s+/).map((id) => document.getElementById(id)?.textContent).join(' ');
    return squash(by || el.getAttribute('aria-label') || (el.labels?.[0]?.textContent) || el.getAttribute('placeholder') || (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) ? (el.type === 'submit' ? el.value : el.name) : el.innerText) || el.title || el.querySelector?.('img[alt]')?.alt || el.querySelector?.('svg title')?.textContent || '');
  };
  // What a person sees right now, in reading order. Everything that can be used has a number.
  S.look = () => {
    S.refs = []; const lines = []; let size = 0, below = 0;
    const seen = {}; const put = (l) => { const k = l.replace(/^\[\d+\] /, ''); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 4 && k.length < 24) return; if (size < 9000) { lines.push(l); size += l.length + 1; } };
    const visit = (node, inside) => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) { const t = squash(n.data, 160); if (!inside && t.length > 1) { const p = n.parentElement; if (p && shown(p) && inView(rectOf(p)) && reachable(p)) put(`${/^H[1-6]$/.test(p.tagName) ? 'heading' : 'text'} "${t}"`); } continue; }
        if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|OPTION|IFRAME)$/.test(n.tagName) || n.getAttribute('aria-hidden') === 'true') continue;
        const role = roleOf(n); let mine = inside;
        if (role && shown(n) && S.refs.length < 220) {
          const r = rectOf(n), view = inView(r), name = nameOf(n);
          if (!view) { if (r.y >= innerHeight - 4 && ++below <= 25) { S.refs.push(n); put(`[${S.refs.length}] ${role} "${name}" (further down)`); } mine = true; }
          else if (reachable(n)) {
            S.refs.push(n); mine = role !== 'draggable' || !n.querySelector('button,a,input');
            const v = /^(textbox|combobox|searchbox|spinbutton|slider|select)$/.test(role) && 'value' in n && n.type !== 'password' ? ` value="${squash(n.tagName === 'SELECT' ? n.selectedOptions[0]?.text : n.value, 60)}"` : '';
            const on = n.checked || n.getAttribute('aria-checked') === 'true' ? ' (on)' : n.getAttribute('aria-selected') === 'true' || n.getAttribute('aria-current') ? ' (current)' : '';
            put(`[${S.refs.length}] ${role} "${name}"${v}${on}${n.disabled || n.getAttribute('aria-disabled') === 'true' ? ' (disabled)' : ''}${n.tagName === 'SELECT' ? ` options: ${[...n.options].slice(0, 12).map((o) => squash(o.text, 30)).join(' | ')}` : ''}`);
          }
        } else if (n.tagName === 'IMG' && n.alt && shown(n) && inView(rectOf(n))) put(`image "${squash(n.alt)}"`);
        else if (n.tagName === 'CANVAS' && shown(n) && inView(rectOf(n))) put('drawing area');
        if (n.shadowRoot) visit(n.shadowRoot, mine);
        if (!/^(SELECT|TEXTAREA|svg)$/.test(n.tagName)) visit(n, mine);
      }
    };
    if (document.body) visit(document.body, false);
    const d = document.scrollingElement || document.documentElement;
    return { url: location.pathname + location.search + location.hash, title: document.title, lines, more: d.scrollHeight - innerHeight - d.scrollTop > 40, size: [innerWidth, innerHeight] };
  };
  S.words = () => { const out = []; for (const l of S.look().lines) { const m = l.match(/^(?:heading|text|\[\d+\] [\w-]+) "(.+?)"/); if (m) out.push(m[1]); } return out; };
  S.at = (ref) => { const el = S.refs[ref - 1]; if (!el || !el.isConnected) return null; return { ...rectOf(el), name: nameOf(el), role: roleOf(el), type: el.type || '', disabled: !!el.disabled }; };
  S.bring = (ref) => { const el = S.refs[ref - 1]; if (!el) return; const r = rectOf(el); if (r.y < 60 || r.y + Math.min(r.h, innerHeight * 0.6) > innerHeight - 40) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  S.empty = (ref) => { const el = S.refs[ref - 1]; if (!el) return; el.focus(); if (el.select) el.select(); else if (el.isContentEditable) getSelection().selectAllChildren(el); };
  S.choose = (ref, text) => { const el = S.refs[ref - 1], o = el?.options && [...el.options].find((x) => x.text.trim().toLowerCase() === String(text).trim().toLowerCase() || x.value === text); if (!o) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, o.value); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; };
  S.fresh = () => { S.touched.clear(); };
  // Where the page changed, when that is one place and not everywhere.
  S.changed = () => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity, n = 0;
    for (const el of S.touched) { if (!el.isConnected || !shown(el)) continue; const r = rectOf(el); if (!inView(r) || r.w * r.h > innerWidth * innerHeight * 0.6) continue; n++; a = Math.min(a, Math.max(0, r.x)); b = Math.min(b, Math.max(0, r.y)); c = Math.max(c, Math.min(innerWidth, r.x + r.w)); d = Math.max(d, Math.min(innerHeight, r.y + r.h)); }
    return n && c > a && d > b ? { x: a, y: b, w: c - a, h: d - b } : null;
  };
  S.quiet = () => performance.now() - S.last;
  // The app's own colours, for the backdrop: what its biggest and its most colourful surfaces are painted with.
  S.colors = () => {
    const big = {}, bold = {}, parse = (s) => { const m = s.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/); return m && (m[4] ?? 1) > 0.5 ? [+m[1], +m[2], +m[3]] : null; };
    for (const el of [...document.querySelectorAll('body, body *')].slice(0, 2500)) { const r = rectOf(el); if (!inView(r) || !shown(el)) continue; const c = parse(getComputedStyle(el).backgroundColor); if (!c) continue; const k = c.join(), sat = Math.max(...c) - Math.min(...c), area = Math.min(r.w, innerWidth) * Math.min(r.h, innerHeight); big[k] = (big[k] || 0) + area; if (sat > 60) bold[k] = (bold[k] || 0) + Math.sqrt(area) * sat; }
    const top = (o) => Object.entries(o).sort((x, y) => y[1] - x[1])[0]?.[0].split(',').map(Number) || null;
    return { ground: top(big), accent: top(bold) };
  };
})();
