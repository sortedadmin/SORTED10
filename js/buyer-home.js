/* SORTED · buyer: home, categories (products + services), category -> businesses, location */
(function () {
  const esc = S.esc;

  /* ---------- shared fragments ---------- */
  S.logoSq = (b) => '<div class="logo-sq">' + (b.logo_url ? S.img(b.logo_url, b.name) : esc(S.initials(b.name))) + '</div>';
  S.distOf = (b) => (S.state.geo && b.latitude != null ? S.distKm(S.state.geo, { lat: b.latitude, lng: b.longitude }) : null);
  S.sortNearby = (list) => list.slice().sort((a, b) => {
    const da = S.distOf(a), db = S.distOf(b);
    if (da != null && db != null) return da - db;
    if (da != null) return -1; if (db != null) return 1;
    return (b.avg_rating - a.avg_rating) || (new Date(b.created_at) - new Date(a.created_at));
  });
  const openBadge = (b) => { const st = S.openStatus(b.opening_hours); return st ? '<span class="badge ' + (st.open ? 'b-open' : 'b-closed') + '">' + (st.open ? 'Open' : 'Closed') + '</span>' : ''; };
  S.bizRow = (b) => { const d = S.distOf(b);
    return '<button class="biz-row" data-go="/store/' + b.id + (b._cat ? '?cat=' + b._cat : '') + '">' + S.logoSq(b) + '<div class="grow"><div class="bold truncate">' + esc(b.name) + '</div><div class="xs muted truncate">' + esc(b.locality || b.address || '') + (d != null ? ' · ' + S.fmtDist(d) : '') + '</div>' +
      '<div class="row gap-8 mt-4">' + S.stars(b.avg_rating, b.rating_count) + openBadge(b) + '</div></div>' + S.icon('chevR', 'chev') + '</button>'; };
  S.bizCard = (b) => { const d = S.distOf(b);
    return '<button class="biz-card" data-go="/store/' + b.id + '"><div class="cov">' + (b.cover_url ? S.img(b.cover_url, '') : S.icon('store', 'lg')) + '</div><div class="body"><div class="bold truncate">' + esc(b.name) + '</div>' +
      '<div class="xs muted truncate">' + esc(b.locality || b.address || '') + (d != null ? ' · ' + S.fmtDist(d) : '') + '</div><div class="row between mt-4">' + S.stars(b.avg_rating, b.rating_count) + openBadge(b) + '</div></div></button>'; };
  S.svcAvatar = (s) => '<div class="avatar">' + (s.photo_url ? S.img(s.photo_url, s.provider_name) : esc(S.initials(s.provider_name))) + '</div>';
  S.svcCard = (s, catName) =>
    '<button class="svc-card" data-go="/service/' + s.id + '"><div class="row gap-8">' + S.svcAvatar(s) + '<div class="grow"><div class="bold truncate">' + esc(s.provider_name) + '</div><div class="xs muted truncate">' + esc(catName || '') + '</div></div></div>' +
    '<div class="semi clamp2" style="min-height:2.6em">' + esc(s.title) + '</div><div class="row between">' + S.stars(s.avg_rating, s.rating_count) + '<span class="price small">' + esc(S.svcPrice(s)) + '</span></div></button>';
  S.svcRow = (s, catName) =>
    '<button class="biz-row" data-go="/service/' + s.id + '">' + S.svcAvatar(s) + '<div class="grow"><div class="bold truncate">' + esc(s.provider_name) + '</div><div class="small clamp2">' + esc(s.title) + '</div>' +
    '<div class="row gap-8 mt-4 wrap">' + S.stars(s.avg_rating, s.rating_count) + '<span class="xs muted">' + esc(catName || '') + '</span>' + (s.is_available ? '' : '<span class="badge b-closed">Unavailable</span>') + '</div></div>' +
    '<div style="text-align:right"><div class="price small">' + esc(S.svcPrice(s)) + '</div>' + S.icon('chevR', 'chev') + '</div></button>';
  S.sec = (title, body, more) => '<section class="section"><div class="sec-head"><h2>' + esc(title) + '</h2>' + (more ? '<button data-go="' + more[1] + '">' + esc(more[0]) + '</button>' : '') + '</div>' + body + '</section>';

  /* ---------- location ---------- */
  S.locate = () => new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('Location is not supported on this device.'));
    navigator.geolocation.getCurrentPosition((p) => { S.state.geo = { lat: p.coords.latitude, lng: p.coords.longitude }; S.ls.set('geo', S.state.geo); res(S.state.geo); },
      () => rej(new Error('We could not get your location. Please allow location access.')), { enableHighAccuracy: false, timeout: 9000, maximumAge: 600000 });
  });
  S.act('loc', () => {
    const cur = S.state.city && S.state.city.id;
    S.openSheet('<h2>Choose your area</h2><p class="muted small">Businesses and services are shown for the selected city.</p><div class="stack mt-12">' +
      S.state.cities.map((c) => '<button class="item" style="border:1px solid var(--line);border-radius:14px" data-act="pick-city" data-id="' + c.id + '"><div class="lead">' + S.icon('pin') + '</div><div class="grow"><div class="bold">' + esc(c.name) + '</div><div class="xs muted">' + esc(c.state) + '</div></div>' + (c.id === cur ? S.icon('check', 'green') : '') + '</button>').join('') + '</div>' +
      '<button class="btn btn-soft btn-block mt-16" data-act="use-gps">' + S.icon('locate') + (S.state.geo ? 'Update my location' : 'Use my current location') + '</button>' +
      '<p class="xs muted center mt-8">' + (S.state.geo ? 'Distances are measured from your location.' : 'Optional: lets us show how far each business is.') + '</p>');
  });
  S.act('pick-city', (el) => {
    const c = S.state.cities.find((x) => x.id === el.dataset.id); if (!c) return;
    S.state.city = c; S.ls.set('city', c.id);
    S.update('users', { city_id: c.id }, { id: S.state.user.id }).catch(() => {});
    S.closeSheet(S.sheets[S.sheets.length - 1], () => S.render({ force: true }));
  });
  S.act('use-gps', async (el) => {
    await S.busy(el, async () => { try { await S.locate(); S.ok('Location updated', { icon: 'locate' }); S.closeSheet(S.sheets[S.sheets.length - 1], () => S.render({ force: true })); } catch (e) { S.bad(e.message); } });
  });

  /* ---------- home ---------- */
  const homeSkel = () => '<div class="home-head"><div class="sk" style="width:38px;height:38px"></div><div class="sk" style="width:130px;height:34px"></div></div><div class="section"><div class="sk" style="height:50px;border-radius:16px"></div><div class="sk mt-16" style="height:148px;border-radius:22px"></div></div><div class="section"><div class="cat-grid">' +
    Array.from({ length: 8 }, () => '<div class="sk" style="height:84px"></div>').join('') + '</div></div>';
  S.homeHead = () => '<div class="home-head">' + S.logo('logo') + '<button class="loc-btn" data-act="loc" aria-label="Change location">' + S.icon('pin') + '<span><small>Browsing in</small><b>' + esc(S.state.city ? S.state.city.name : 'Select city') + ' ' + S.icon('chevD', 'sm') + '</b></span></button><span class="grow"></span>' + S.cartBtn() + S.bellBtn() + '</div>';

  S.route('/home', { mode: 'buyer', tab: 'home', title: 'Home', async render(c) {
    c.skeleton(homeSkel());
    const city = S.cityId(), cityEq = city ? { city_id: city } : {};
    const [cats, svcCats, banners, bizs, popular, svcs] = await Promise.all([
      S.loadCats(), S.loadSvcCats(), S.select('banners', { order: ['sort_order'] }),
      S.select('businesses', { eq: Object.assign({ is_active: true }, cityEq), order: ['created_at', false], limit: 60 }),
      S.rpc('popular_products', { p_city: city, p_limit: 8 }),
      S.select('services', { eq: Object.assign({ is_active: true, is_available: true }, cityEq), order: [['avg_rating', false], ['created_at', false]], limit: 8 })
    ]);
    if (!c.alive()) return;
    S.regProducts(popular);
    const bn = banners.find((b) => !b.city_id || b.city_id === city);
    const promo = bn
      ? '<div class="promo' + (bn.image_url ? ' img' : '') + '"' + (bn.image_url ? ' style="background-image:linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)),url(\'' + esc(bn.image_url) + '\')"' : '') + '><h3>' + esc(bn.title) + '</h3>' + (bn.subtitle ? '<p>' + esc(bn.subtitle) + '</p>' : '') +
        (bn.cta_label ? '<button class="btn btn-sm cta" ' + (bn.link && bn.link[0] === '/' ? 'data-go="' + esc(bn.link) + '"' : 'data-act="noop"') + '>' + esc(bn.cta_label) + '</button>' : '') + '</div>'
      : '<div class="promo"><h3>Everything around you, in one place.</h3><p>Order from nearby shops for pickup and book local services.</p><button class="btn btn-sm cta" data-go="/categories">Explore categories</button><div class="deco">' + S.logoBig + '</div></div>';
    const nearby = S.sortNearby(bizs).slice(0, 10), recent = bizs.slice(0, 5), catName = Object.fromEntries(svcCats.map((x) => [x.id, x.name]));
    const none = !bizs.length && !popular.length && !svcs.length;
    c.paint(S.homeHead() + '<div class="section" style="margin-top:6px"><button class="searchbar" data-go="/search">' + S.icon('search') + '<span>Search products, shops and services</span></button></div>' +
      '<div class="section" style="margin-top:16px">' + promo + '</div>' +
      S.sec('Shop by category', '<div class="cat-grid">' + cats.tops.map((k) => '<button class="cat-tile" data-go="/category/' + k.id + '"><div class="bubble">' + S.icon(k.icon) + '</div><span>' + esc(k.name) + '</span></button>').join('') + '</div>', ['See all', '/categories']) +
      (none ? '<section class="section"><div class="card flat center" style="padding:28px 18px">' + S.icon('store', 'lg green') + '<h3 class="h3 mt-8">SORTED is just getting started in ' + esc(S.state.city ? S.state.city.name : 'your city') + '</h3><p class="muted small mt-4">Local businesses and service providers are joining. Check back soon — or open your own storefront and be the first.</p>' +
        '<button class="btn btn-sm mt-12" data-act="open-storefront">Open your storefront</button></div></section>' : '') +
      (nearby.length ? S.sec('Nearby businesses', '<div class="hscroll">' + nearby.map(S.bizCard).join('') + '</div>') : '') +
      (popular.length ? S.sec('Popular products', '<div class="pgrid">' + popular.slice(0, 6).map((p) => S.productCard(p, { shop: true })).join('') + '</div>') : '') +
      (recent.length ? S.sec('Recently added', '<div class="stack">' + recent.map(S.bizRow).join('') + '</div>') : '') +
      (svcs.length ? S.sec('Recommended services', '<div class="hscroll">' + svcs.map((s) => S.svcCard(s, catName[s.category_id])).join('') + '</div>', ['All services', '/categories?t=services']) : '') + '<div style="height:8px"></div>');
  } });
  S.act('noop', () => {});
  S.act('open-storefront', async () => {
    if (S.isSeller()) { S.setMode('seller'); return S.go('/s/businesses'); }
    if (await S.confirm({ title: 'Become a seller?', text: 'Your account will be upgraded so you can create a business and list products or services. You can still shop as a buyer.', ok: 'Yes, upgrade' })) {
      await S.rpc('become_seller'); await S.loadProfile(); S.setMode('seller'); S.ok('You are now a seller'); S.go('/s/businesses', { replace: true });
    }
  });

  /* ---------- categories ---------- */
  S.route('/categories', { mode: 'buyer', tab: 'categories', title: 'Categories', async render(c) {
    const tab = c.q.t || S.ls.get('cattab', 'products');
    c.skeleton(S.topbar({ title: 'Categories', back: false }) + S.skelList(6, 72));
    const head = S.topbar({ title: 'Categories', back: false, actions: S.cartBtn() }) + '<div class="pad" style="padding-bottom:4px"><div class="seg"><button class="' + (tab === 'products' ? 'on' : '') + '" data-act="cat-tab" data-t="products">' + S.icon('bag', 'sm') + ' Products</button><button class="' + (tab === 'services' ? 'on' : '') + '" data-act="cat-tab" data-t="services">' + S.icon('tool', 'sm') + ' Services</button></div></div>';
    if (tab === 'services') {
      const cats = await S.loadSvcCats();
      return c.paint(head + '<div class="pad"><div class="pgrid">' + cats.map((k) => '<button class="card" style="text-align:left;display:grid;gap:8px" data-go="/services/' + k.id + '"><div class="cat-tile" style="align-items:flex-start"><div class="bubble">' + S.icon(k.icon) + '</div></div><div class="bold">' + esc(k.name) + '</div><div class="xs muted clamp2">' + esc(k.description || '') + '</div></button>').join('') + '</div></div>');
    }
    const cats = await S.loadCats();
    c.paint(head + '<div class="pad stack">' + cats.tops.map((k) => { const subs = cats.subs[k.id] || [];
      return '<div class="card" style="padding:0;overflow:hidden"><div class="item" style="border:0"><button class="row grow" style="text-align:left" data-go="/category/' + k.id + '"><div class="lead">' + S.icon(k.icon) + '</div><div class="grow"><div class="bold">' + esc(k.name) + '</div><div class="xs muted">' + (subs.length ? S.plural(subs.length, 'subcategory', 'subcategories') : 'All products') + '</div></div></button>' +
        (subs.length ? '<button class="ibtn plain" data-act="cat-toggle" aria-expanded="false" aria-label="Show subcategories of ' + esc(k.name) + '">' + S.icon('chevD') + '</button>' : '') + '</div>' +
        (subs.length ? '<div class="hide" style="padding:0 14px 14px"><div class="row wrap gap-8">' + subs.map((s) => '<button class="chip" data-go="/category/' + k.id + '?sub=' + s.id + '">' + esc(s.name) + '</button>').join('') + '</div></div>' : '') + '</div>'; }).join('') + '</div>');
  } });
  S.act('cat-tab', (el) => { S.ls.set('cattab', el.dataset.t); S.go('/categories?t=' + el.dataset.t, { replace: true }); });
  S.act('cat-toggle', (el) => {
    const card = el.closest('.card'), body = card.children[1], open = body.classList.toggle('hide') === false;
    el.setAttribute('aria-expanded', open); el.style.transform = open ? 'rotate(180deg)' : '';
  });

  /* ---------- category -> businesses ---------- */
  S.route('/category/:id', { mode: 'buyer', tab: 'categories', title: 'Category', async render(c) {
    c.skeleton(S.topbar({ title: '' }) + S.skelList(5, 92));
    const cats = await S.loadCats(), cat = cats.byId[c.params.id];
    if (!cat) return c.paint(S.topbar({ title: 'Category' }) + S.empty('tag', 'Category not found', 'It may have been removed.', '<button class="btn mt-8" data-go="/categories">Browse categories</button>'));
    const parent = cat.parent_id ? cats.byId[cat.parent_id] : cat, subs = cats.subs[parent.id] || [], sel = c.q.sub || (cat.parent_id ? cat.id : '');
    const list = S.sortNearby(await S.rpc('businesses_in_category', { p_category: sel || parent.id, p_city: S.cityId() }));
    if (!c.alive()) return;
    const selName = sel && cats.byId[sel] ? cats.byId[sel].name : parent.name;
    c.paint(S.topbar({ title: parent.name, actions: S.cartBtn() }) +
      (subs.length ? '<div class="pad" style="padding-bottom:0"><div class="chips"><button class="chip ' + (sel ? '' : 'on') + '" data-go="/category/' + parent.id + '">All</button>' +
        subs.map((s) => '<button class="chip ' + (sel === s.id ? 'on' : '') + '" data-go="/category/' + parent.id + '?sub=' + s.id + '">' + esc(s.name) + '</button>').join('') + '</div></div>' : '') +
      '<div class="pad"><div class="sec-head"><h2 class="h3">' + esc(selName) + '</h2><span class="small muted">' + S.plural(list.length, 'business', 'businesses') + '</span></div>' +
      (list.length ? '<div class="stack">' + list.map((b) => S.bizRow(Object.assign({}, b, { _cat: sel || parent.id }))).join('') + '</div>'
        : S.empty('store', 'No businesses here yet', 'Nobody in ' + (S.state.city ? S.state.city.name : 'your city') + ' sells ' + selName + ' on SORTED yet. Check another category or come back soon.', '<button class="btn btn-soft mt-8" data-go="/categories">Browse categories</button>')) + '</div>');
  } });
})();
