/* SORTED · buyer: smart search (suggestions as you type, recent + popular, grouped results) */
(function () {
  const esc = S.esc;
  const recent = () => S.ls.get('recent', []);
  const addRecent = (t) => { t = t.trim(); if (t.length < 2) return; S.ls.set('recent', [t, ...recent().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 8)); };
  let seq = 0;

  const idle = async () => {
    let pop = [];
    try { pop = await S.rpc('popular_searches', { p_city: S.cityId(), p_limit: 8 }); } catch (e) { /* optional */ }
    const r = recent();
    return (r.length ? '<div class="sec-head mt-16"><h2 class="h3">Recent searches</h2><button data-act="clear-recent">Clear</button></div><div class="stack">' +
      r.map((t) => '<button class="item" style="border-radius:12px;padding:10px 6px;border:0" data-act="do-search" data-q="' + esc(t) + '"><div class="lead" style="background:var(--surface);color:var(--ink-3)">' + S.icon('clock') + '</div><span class="grow">' + esc(t) + '</span>' + S.icon('arrowR', 'chev') + '</button>').join('') + '</div>' : '') +
      (pop.length ? '<div class="sec-head mt-24"><h2 class="h3">Popular searches</h2></div><div class="row wrap gap-8">' + pop.map((t) => '<button class="chip" data-act="do-search" data-q="' + esc(t) + '">' + S.icon('search', 'sm') + esc(t) + '</button>').join('') + '</div>' : '') +
      (!r.length && !pop.length ? S.empty('search', 'Search SORTED', 'Find products, shops, categories and local services.') : '');
  };
  S.route('/search', { mode: 'buyer', tab: 'search', title: 'Search', async render(c) {
    c.paint('<div class="topbar line" style="padding-bottom:10px"><label class="searchbar" style="min-height:46px">' + S.icon('search') + '<input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search products, shops, services" data-in="search" value="' + esc(c.q.q || '') + '" aria-label="Search"></label></div><div id="sres" class="pad" style="padding-top:4px"></div>');
    const box = c.$('#sres'); box.innerHTML = S.skelList(2, 48);
    if (c.q.q) { await runSearch(c.q.q, true); } else { const h = await idle(); if (c.alive()) box.innerHTML = h; }
    if (!c.q.q && c.alive()) setTimeout(() => { const i = S.$('#q'); if (i) i.focus(); }, 60);
  } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'q') { e.preventDefault(); e.target.blur(); runSearch(e.target.value, true); } });
  const suggest = S.debounce(async (q, my) => {
    try {
      const r = await S.rpc('search_suggestions', { p_query: q, p_city: S.cityId() });
      if (my !== seq || !S.$('#sres')) return;
      const ic = { category: 'tag', service_category: 'tool', business: 'store', product: 'box', service: 'user' };
      S.$('#sres').innerHTML = r.length ? '<div class="stack">' + r.map((s) => '<button class="item" style="border-radius:12px;border:0;padding:10px 6px" data-act="pick-sug" data-kind="' + s.kind + '" data-id="' + s.id + '" data-label="' + esc(s.label) + '"><div class="lead">' + S.icon(ic[s.kind] || 'search') + '</div><div class="grow"><div class="semi">' + esc(s.label) + '</div><div class="xs muted">' + esc(s.sub || '') + '</div></div></button>').join('') + '</div><button class="btn btn-soft btn-block mt-12" data-act="do-search" data-q="' + esc(q) + '">See all results for “' + esc(q) + '”</button>' : '<p class="muted center" style="padding:28px 0">No suggestions. Press search to look anyway.</p>';
    } catch (e) { /* ignore */ }
  }, 220);
  S.inp('search', async (el) => {
    const q = el.value.trim(), my = ++seq;
    if (q.length < 1) { const h = await idle(); if (my === seq && S.$('#sres')) S.$('#sres').innerHTML = h; return; }
    suggest(q, my);
  });
  const secHead = (t, n) => '<div class="sec-head mt-16"><h2 class="h3">' + t + ' <span class="muted small semi">' + n + '</span></h2></div>';
  async function runSearch(q, push) {
    q = q.trim(); if (q.length < 2) return S.bad('Type at least 2 letters to search');
    const my = ++seq, box = S.$('#sres'); if (!box) return;
    if (S.$('#q')) S.$('#q').value = q;
    box.innerHTML = S.skelList(4, 72); addRecent(q);
    const [r, svcCats] = await Promise.all([S.rpc('search_all', { p_query: q, p_city: S.cityId() }), S.loadSvcCats()]);
    if (my !== seq || !S.$('#sres')) return;
    S.regProducts(r.products);
    const total = r.products.length + r.businesses.length + r.services.length + r.categories.length, cn = Object.fromEntries(svcCats.map((x) => [x.id, x.name]));
    box.innerHTML = !total ? S.empty('search', 'No results for “' + q + '”', 'Try a different spelling or a more general word, like “rice” or “plumber”.')
      : (r.categories.length ? '<div class="row wrap gap-8 mt-8">' + r.categories.map((k) => '<button class="chip" data-go="' + (k.kind === 'category' ? '/category/' : '/services/') + k.id + '">' + S.icon(k.icon || 'tag', 'sm') + esc(k.name) + '</button>').join('') + '</div>' : '') +
        (r.businesses.length ? secHead('Businesses', r.businesses.length) + '<div class="stack">' + r.businesses.map(S.bizRow).join('') + '</div>' : '') +
        (r.products.length ? secHead('Products', r.products.length) + '<div class="pgrid">' + r.products.map((p) => S.productCard(p, { shop: true })).join('') + '</div>' : '') +
        (r.services.length ? secHead('Services', r.services.length) + '<div class="stack">' + r.services.map((s) => S.svcRow(s, s.category_name || cn[s.category_id])).join('') + '</div>' : '');
  }
  S.act('do-search', (el) => { const q = el.dataset.q; if (S.$('#q')) S.$('#q').value = q; return runSearch(q, true); });
  S.act('clear-recent', async () => { S.ls.del('recent'); const h = await idle(); if (S.$('#sres')) S.$('#sres').innerHTML = h; });
  S.act('pick-sug', (el) => {
    const k = el.dataset.kind, id = el.dataset.id; addRecent(el.dataset.label);
    S.go(k === 'category' ? '/category/' + id : k === 'service_category' ? '/services/' + id : k === 'business' ? '/store/' + id : k === 'product' ? '/product/' + id : '/service/' + id);
  });
})();
