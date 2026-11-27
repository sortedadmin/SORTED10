/* SORTED · core: helpers, state, history-aware router, event delegation */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  Object.assign(S, { $, $$ });

  /* ---------- helpers ---------- */
  S.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  S.money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  S.plural = (n, a, b) => n + ' ' + (n === 1 ? a : (b || a + 's'));
  S.initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  S.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  S.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  S.uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  S.ls = {
    get(k, d) { try { const v = localStorage.getItem('sorted.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('sorted.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem('sorted.' + k); } catch (e) { /* ignore */ } }
  };
  const TZ = { timeZone: 'Asia/Kolkata' };
  S.fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { ...TZ, day: 'numeric', month: 'short' });
  S.fmtDay = (d) => new Date(d).toLocaleDateString('en-IN', { ...TZ, weekday: 'short', day: 'numeric', month: 'short' });
  S.fmtTime = (d) => new Date(d).toLocaleTimeString('en-IN', { ...TZ, hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
  S.fmtDT = (d) => S.fmtDate(d) + ', ' + S.fmtTime(d);
  S.timeAgo = (d) => {
    const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago'; if (s < 604800) return Math.floor(s / 86400) + ' d ago';
    return S.fmtDate(d);
  };
  S.img = (url, alt, cls) => url ? '<img class="' + (cls || '') + '" src="' + S.esc(url) + '" alt="' + S.esc(alt || '') + '" loading="lazy" decoding="async" onerror="this.remove()">' : '';
  S.distKm = (a, b) => {
    if (!a || !b || a.lat == null || b.lat == null || b.lng == null) return null;
    const r = (x) => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  };
  S.fmtDist = (km) => km == null ? '' : km < 0.95 ? Math.max(50, Math.round(km * 10) * 100) + ' m' : km.toFixed(km < 10 ? 1 : 0) + ' km';

  /* opening hours: { mon: {open:'09:00', close:'21:00', closed:false}, ... } */
  S.DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  S.DAY_LABEL = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
  S.istNow = () => {
    const p = new Intl.DateTimeFormat('en-GB', { ...TZ, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const g = (t) => p.find((x) => x.type === t).value;
    return { day: g('weekday').toLowerCase().slice(0, 3), mins: (+g('hour')) * 60 + (+g('minute')) };
  };
  const toMin = (t) => { const [h, m] = String(t || '0:0').split(':'); return (+h) * 60 + (+m); };
  S.openStatus = (hours) => {
    if (!hours || !Object.keys(hours).length) return null;
    const { day, mins } = S.istNow(), d = hours[day];
    if (!d || d.closed) return { open: false, label: 'Closed today' };
    const o = toMin(d.open), c = toMin(d.close);
    const open = c > o ? (mins >= o && mins < c) : (mins >= o || mins < c);
    return { open, label: open ? 'Open · closes ' + S.t12(d.close) : (mins < o ? 'Closed · opens ' + S.t12(d.open) : 'Closed') };
  };
  S.t12 = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return ((h % 12) || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM'); };

  /* ---------- state + tiny event bus ---------- */
  S.state = { user: null, profile: null, mode: 'buyer', city: null, cities: [], geo: S.ls.get('geo', null), cart: new Map(), badges: {} };
  const bus = {};
  S.on = (ev, fn) => { (bus[ev] = bus[ev] || []).push(fn); return () => { bus[ev] = (bus[ev] || []).filter((f) => f !== fn); }; };
  S.emit = (ev, data) => (bus[ev] || []).slice().forEach((f) => { try { f(data); } catch (e) { console.error(e); } });

  /* ---------- actions (event delegation) ---------- */
  const reg = { act: {}, inp: {}, chg: {}, sub: {} };
  S.act = (n, f) => { reg.act[n] = f; }; S.inp = (n, f) => { reg.inp[n] = f; };
  S.chg = (n, f) => { reg.chg[n] = f; }; S.sub = (n, f) => { reg.sub[n] = f; };
  const run = (fn, el, ev) => { try { const r = fn(el, ev); if (r && r.catch) r.catch((e) => S.fail(e)); } catch (e) { S.fail(e); } };
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act],[data-go],[data-back]');
    if (!el || el.disabled || el.classList.contains('disabled')) return;
    if (el.dataset.go !== undefined) { e.preventDefault(); S.go(el.dataset.go, el.dataset.tab !== undefined && S.onTabRoot() ? { replace: true } : undefined); return; } // hopping between bottom tabs does not pile up history
    if (el.dataset.back !== undefined) { e.preventDefault(); S.back(el.dataset.back); return; }
    const f = reg.act[el.dataset.act];
    if (f) { e.preventDefault(); run(f, el, e); }
  });
  document.addEventListener('input', (e) => { const el = e.target.closest('[data-in]'); if (el && reg.inp[el.dataset.in]) run(reg.inp[el.dataset.in], el, e); });
  document.addEventListener('change', (e) => { const el = e.target.closest('[data-chg]'); if (el && reg.chg[el.dataset.chg]) run(reg.chg[el.dataset.chg], el, e); });
  document.addEventListener('submit', (e) => { const f = e.target.closest('[data-form]'); if (f) { e.preventDefault(); if (reg.sub[f.dataset.form]) run(reg.sub[f.dataset.form], f, e); } });

  /* ---------- router (hash paths, pushState so history is under our control) ---------- */
  const routes = [];
  S.route = (pattern, def) => {
    const keys = [], re = new RegExp('^' + pattern.replace(/:[a-z]+/gi, (m) => { keys.push(m.slice(1)); return '([^/?]+)'; }) + '/?$');
    routes.push({ re, keys, def: Object.assign({ mode: 'any', nav: true, tab: '' }, def) });
  };
  S.path = () => { const h = location.hash.replace(/^#/, ''); return h.startsWith('/') ? h : ''; };
  S.home = () => !S.state.user ? '/welcome' : S.state.mode === 'seller' ? '/s/dashboard' : '/home';
  S.depth = () => (history.state && history.state.d) || 0;
  S.tabPaths = () => S.NAV[S.state.mode === 'seller' ? 'seller' : 'buyer'].map((n) => n[1]);
  S.onTabRoot = () => !!(S.cur && S.cur.tab && S.tabPaths().includes(S.path().split('?')[0]));
  S.go = (path, opt) => {
    opt = opt || {};
    if (path === S.path() && !opt.force) { window.scrollTo(0, 0); return; }
    S.scrolls[S.curKey] = window.scrollY;
    if (opt.replace) history.replaceState({ d: S.depth() }, '', '#' + path);
    else history.pushState({ d: S.depth() + 1 }, '', '#' + path);
    S.render();
  };
  S.back = (fallback) => { if (S.depth() > 0) history.back(); else S.go(fallback || S.home(), { replace: true }); };
  /* after signing in or out the sign-in screens must not stay behind the app in the back stack:
     travel back to the first entry, then replace it with the target screen */
  S.resetStack = (path, then) => {
    const k = S.depth();
    const finish = () => { history.replaceState({ d: 0 }, '', '#' + path); S.render(); if (then) then(); };
    if (k <= 0) return finish();
    S.closeSheets(); S.ignorePop++; S.afterPop = finish;
    history.go(-k);
  };
  S.scrolls = {}; S.token = 0; S.curKey = '';

  function match(path) {
    const p = path.split('?')[0];
    for (const r of routes) { const m = p.match(r.re); if (m) { const params = {}; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); return { def: r.def, params }; } }
    return null;
  }
  S.render = async function (opt) {
    opt = opt || {};
    let path = S.path();
    if (!path) path = S.home();
    const hit = match(path);
    const u = S.state.user, def = hit && hit.def;
    // guards
    if (!hit) { return S.go(S.home(), { replace: true }); }
    if (def.mode === 'public' && u && !S.state.recovering) { return S.go(S.home(), { replace: true }); }
    if (def.mode !== 'public' && !u) { try { sessionStorage.setItem('sorted.next', path); } catch (e) { /* ignore */ } return S.go('/welcome', { replace: true }); } // remember where they were going; app.js restores it after sign-in
    if (def.mode === 'seller' && S.state.mode !== 'seller') { return S.go('/home', { replace: true }); }
    if (def.mode === 'buyer' && S.state.mode === 'seller') { return S.go('/s/dashboard', { replace: true }); }
    if (!opt.silent) S.closeSheets();
    const token = ++S.token;
    S.curKey = path + '#' + S.depth(); S.cur = def; S.curPath = path;
    const qs = path.split('?')[1] || '';
    const ctx = {
      params: hit.params, q: Object.fromEntries(new URLSearchParams(qs)), silent: !!opt.silent, route: def,
      alive: () => token === S.token,
      paint(html) { if (!ctx.alive()) return null; S.view.innerHTML = '<div class="screen">' + html + '</div>'; if (S.centerTabs) S.centerTabs(S.view); return S.view.firstChild; },
      skeleton(html) { if (!ctx.silent) ctx.paint(html); },
      $: (s) => $(s, S.view), $$: (s) => $$(s, S.view)
    };
    S.renderNav(def);
    S.view.classList.toggle('no-nav', !def.nav);
    try { await def.render(ctx); }
    catch (e) { console.error(e); if (ctx.alive()) ctx.paint(S.errorView(e)); }
    if (!ctx.alive()) return;
    document.title = (def.title ? def.title + ' · ' : '') + 'SORTED';
    if (!opt.silent) window.scrollTo(0, opt.restore ? (S.scrolls[S.curKey] || 0) : 0);
  };
  S.refresh = () => { if (S.cur && !S.sheets.length) S.render({ silent: true }); };
  S.on('live', (t) => {
    if (!S.cur || !S.cur.live || !S.cur.live.includes(t)) return;
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    // never wipe something the person has typed but not yet sent (e.g. a pickup code typed, keyboard closed, button not yet tapped)
    const v = document.getElementById('view');
    if (v && Array.from(v.querySelectorAll('form input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), form textarea')).some((el) => el.value && el.value !== el.defaultValue)) return;
    S.liveRefresh();
  });
  S.liveRefresh = S.debounce(() => S.refresh(), 350);

  /* ---------- bottom nav ---------- */
  S.NAV = {
    buyer: [['home', '/home', 'Home', 'home'], ['categories', '/categories', 'Categories', 'grid'], ['search', '/search', 'Search', 'search'], ['orders', '/orders', 'Orders', 'receipt'], ['profile', '/profile', 'Profile', 'user']],
    seller: [['dashboard', '/s/dashboard', 'Dashboard', 'dashboard'], ['businesses', '/s/businesses', 'Businesses', 'store'], ['orders', '/s/orders', 'Orders', 'receipt'], ['products', '/s/products', 'Products', 'box'], ['profile', '/s/profile', 'Profile', 'user']]
  };
  S.renderNav = (def) => {
    const nav = $('#nav');
    if (!S.state.user || !def || !def.nav) { nav.classList.add('hide'); return; }
    const items = S.NAV[S.state.mode === 'seller' ? 'seller' : 'buyer'];
    nav.classList.remove('hide');
    nav.innerHTML = items.map(([k, p, l, ic]) => {
      const n = S.state.badges[(S.state.mode === 'seller' ? 's.' : 'b.') + k];
      return '<a href="#' + p + '" data-go="' + p + '" data-tab="' + k + '" class="' + (def.tab === k ? 'active' : '') + '" aria-label="' + l + '"' + (def.tab === k ? ' aria-current="page"' : '') + '>' +
        S.icon(ic) + '<span>' + l + '</span>' + (n ? '<i class="dot">' + (n > 9 ? '9+' : n) + '</i>' : '') + '</a>';
    }).join('');
  };
  S.setBadge = (key, n) => { if (S.state.badges[key] === n) return; S.state.badges[key] = n; if (S.cur) S.renderNav(S.cur); };

  /* ---------- history guard: back never closes the app by accident ---------- */
  S.initHistory = () => {
    const hash = location.hash, base = location.pathname + location.search;
    history.replaceState({ g: 1 }, '', base);
    history.pushState({ d: 0 }, '', base + hash);
    let armed = false;
    window.addEventListener('popstate', (e) => {
      const st = e.state || {};
      if (S.ignorePop > 0) { S.ignorePop--; if (!S.ignorePop && S.afterPop) { const f = S.afterPop; S.afterPop = null; f(); } return; }
      if (S.sheets.length) { S.dropSheet(S.sheets[S.sheets.length - 1]); return; }
      if (st.sheet) { history.back(); return; }
      if (st.g) {
        const homeTab = S.state.mode === 'seller' ? 'dashboard' : 'home';
        if (S.state.user && S.cur && S.cur.tab && S.cur.tab !== homeTab) { // back from another tab goes to the home tab first
          history.pushState({ d: 0 }, '', base + '#' + S.home()); S.render(); return;
        }
        if (S.depth() === 0 && S.cur && S.cur.tab && !armed && !S.cur.exitOk) {
          armed = true; setTimeout(() => { armed = false; }, 2200);
          history.pushState({ d: 0 }, '', base + '#' + (S.curPath || S.home()));
          S.toast('Press back again to exit', { icon: 'info' });
          return;
        }
        history.back(); return;
      }
      if (e.state == null && S.adoptMode) S.adoptMode(S.path()); // an address typed or opened from another app has no state of ours
      S.render({ restore: true });
    });
    // a changed address that did not come from our own navigation (typed, or a link from another app): follow it in the right mode
    window.addEventListener('hashchange', () => { const p = S.path(); if (p && p !== S.curPath) { if (S.adoptMode) S.adoptMode(p); S.render(); } });
  };
})();
