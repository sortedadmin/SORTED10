/* SORTED · buyer: product cards, business storefront, product detail */
(function () {
  const esc = S.esc;

  S.productCard = (p, o) => {
    o = o || {};
    const out = !p.is_available || p.stock_quantity < 1, low = !out && p.stock_quantity <= 5;
    return '<div class="pcard ' + (out ? 'oos' : '') + '"><button class="pimg" data-go="/product/' + p.id + '" aria-label="' + esc(p.name) + '">' + (p.image_url ? S.img(p.image_url, p.name) : S.icon('image', 'lg')) + (out ? '<span class="oos-tag">Out of stock</span>' : '') + '</button>' +
      S.favBtn('prod', p.id) + '<div class="pbody"><button class="pname" style="text-align:left" data-go="/product/' + p.id + '">' + esc(p.name) + '</button>' +
      '<div class="punit">' + esc(p.unit) + (low ? ' · <span class="low-tag">Only ' + p.stock_quantity + ' left</span>' : '') + '</div>' + (o.shop && p.business_name ? '<div class="pshop truncate">' + esc(p.business_name) + '</div>' : '') +
      '<div class="pfoot"><div class="price">' + S.money(p.price) + (p.mrp && Number(p.mrp) > Number(p.price) ? '<s>' + S.money(p.mrp) + '</s>' : '') + '</div>' + (o.own ? '<span class="xs muted semi">Your item</span>' : S.qtyCtl(p)) + '</div></div></div>';
  };
  S.share = async (title, path) => {
    const url = location.origin + location.pathname + '#' + path;
    try { if (navigator.share) return await navigator.share({ title, url }); } catch (e) { if (e && e.name === 'AbortError') return; }
    S.copy(url);
  };
  S.act('share', (el) => S.share(el.dataset.title, el.dataset.path));

  /* ---------- storefront ---------- */
  let ST = null;
  const topOf = (cats, id) => { const k = cats.byId[id]; return k ? (k.parent_id || k.id) : null; };
  const groupsOf = (prods, cats) => {
    const g = new Map();
    prods.forEach((p) => { const t = topOf(cats, p.category_id) || 'other'; g.set(t, (g.get(t) || 0) + 1); });
    return [...g].map(([id, n]) => ({ id, n, name: id === 'other' ? 'Other' : cats.byId[id].name })).sort((a, b) => a.name.localeCompare(b.name));
  };
  const gridHtml = () => {
    const list = ST.prods.filter((p) => !ST.sel || (topOf(ST.cats, p.category_id) || 'other') === ST.sel);
    return list.length ? list.map((p) => S.productCard(p, { own: ST.own })).join('') : '<div style="grid-column:1/-1">' + S.empty('box', 'Nothing here yet', 'This business has not listed products in this group.') + '</div>';
  };
  S.cartBarHtml = () => {
    if (!ST) return '';
    let n = 0, total = 0;
    ST.prods.forEach((p) => { const it = S.cart.items.get(p.id); if (it && it.business_id === ST.biz.id) { n += it.qty; total += it.qty * Number(p.price); } });
    return n ? '<button class="cartbar" data-go="/cart?b=' + ST.biz.id + '"><div><b>' + S.plural(n, 'item') + '</b> <span style="opacity:.7">· ' + S.money(total) + '</span></div><span class="go">View cart ' + S.icon('arrowR', 'sm') + '</span></button>' : '';
  };
  S.on('cart-ui', () => { const w = S.$('#cartbar-wrap'); if (w) w.innerHTML = S.cartBarHtml(); });

  S.route('/store/:id', { mode: 'buyer', tab: 'categories', title: 'Store', async render(c) {
    c.skeleton('<div class="sk" style="height:176px;border-radius:0"></div><div class="pad"><div class="sk" style="height:28px;width:60%"></div><div class="sk mt-12" style="height:90px"></div></div>' + S.skelGrid(4));
    const id = c.params.id, biz = await S.select('businesses', { eq: { id }, one: true });
    if (!biz) return c.paint(S.topbar({ title: 'Business' }) + S.empty('store', 'Business not found', 'It may have been removed or is not open right now.', '<button class="btn mt-8" data-go="/home">Go home</button>'));
    const [prods, reviews, cats] = await Promise.all([S.select('products', { eq: { business_id: id }, order: ['created_at', false] }), S.select('reviews', { eq: { business_id: id }, order: ['created_at', false], limit: 20 }), S.loadCats()]);
    await S.withImages(prods); S.regProducts(prods);
    if (!c.alive()) return;
    ST = { biz, prods, cats, own: biz.owner_id === S.state.user.id, sel: c.q.cat ? (topOf(cats, c.q.cat) || '') : '' };
    const groups = groupsOf(prods, cats), st = S.openStatus(biz.opening_hours), d = S.distOf(biz), hrs = biz.opening_hours || {}, today = S.istNow().day;
    const hoursHtml = Object.keys(hrs).length ? '<div class="hours hide" id="hours">' + ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((k) => '<div class="' + (k === today ? 'today' : '') + '"><span>' + S.DAY_LABEL[k] + '</span><span>' + (hrs[k] && !hrs[k].closed ? S.t12(hrs[k].open) + ' – ' + S.t12(hrs[k].close) : 'Closed') + '</span></div>').join('') + '</div>' : '';
    c.paint('<div class="store-cover">' + (biz.cover_url ? S.img(biz.cover_url, '') : S.icon('store', 'lg')) + '<div class="topbtns"><button class="ibtn" data-back="/categories" aria-label="Back">' + S.icon('chevL') + '</button><div class="row gap-8">' + S.favBtn('biz', biz.id, 'ibtn') + '<button class="ibtn" data-act="share" data-title="' + esc(biz.name) + '" data-path="/store/' + biz.id + '" aria-label="Share">' + S.icon('share') + '</button>' + S.cartBtn() + '</div></div></div>' +
      '<div class="store-head">' + S.logoSq(biz) + '</div><div class="pad" style="padding-top:10px">' +
      '<div class="row between" style="align-items:flex-start"><h1 class="h2 grow">' + esc(biz.name) + '</h1>' + (biz.is_active ? '' : '<span class="badge b-closed">Hidden</span>') + '</div>' +
      '<div class="row gap-8 wrap mt-4">' + S.stars(biz.avg_rating, biz.rating_count) + (st ? '<span class="badge ' + (st.open ? 'b-open' : 'b-closed') + '">' + esc(st.label) + '</span>' : '') + (d != null ? '<span class="xs muted semi">' + S.fmtDist(d) + ' away</span>' : '') + '</div>' +
      (biz.description ? '<p class="small mt-12" style="color:var(--ink-2)">' + esc(biz.description) + '</p>' : '') +
      '<div class="facts"><div class="fact">' + S.icon('pin') + '<span>' + esc(biz.address) + (biz.pincode ? ' – ' + esc(biz.pincode) : '') + '</span></div>' +
      '<div class="fact">' + S.icon('phone') + '<span>+91 ' + esc(biz.phone) + (biz.email ? '<br>' + esc(biz.email) : '') + '</span></div>' +
      (st ? '<div class="fact">' + S.icon('clock') + '<span class="grow">' + esc(st.label) + ' <button class="link small" data-act="hours-toggle">All hours</button></span></div>' + hoursHtml : '') +
      '<div class="fact">' + S.icon('bag') + '<span><b>Self-pickup only.</b> ' + esc(biz.pickup_info || 'Place your order, then collect it from the shop when it is ready.') + ((biz.pickup_locations || []).length ? '<br><span class="muted">Pickup point: ' + esc(biz.pickup_locations.join(', ')) + '</span>' : '') + '</span></div></div>' +
      '<div class="row gap-8 mt-12">' + S.callBtn(biz.phone) + S.waBtn(biz.whatsapp || biz.phone, 'Hi ' + biz.name + ', I found you on SORTED.') + (biz.latitude != null ? '<a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + biz.latitude + ',' + biz.longitude + '">' + S.icon('locate', 'sm') + ' Directions</a>' : '') + '</div></div>' +
      (ST.own ? '<div class="pad" style="padding-top:0"><div class="notice info">' + S.icon('info') + '<span>This is how customers see your storefront.</span></div></div>' : '') +
      '<div class="pad" style="padding-top:0"><div class="sec-head"><h2 class="h3">Products</h2><span class="small muted">' + prods.length + '</span></div>' +
      (groups.length > 1 ? '<div class="chips" id="gchips" style="margin-bottom:12px"><button class="chip ' + (ST.sel ? '' : 'on') + '" data-act="store-cat" data-id="">All</button>' + groups.map((g) => '<button class="chip ' + (ST.sel === g.id ? 'on' : '') + '" data-act="store-cat" data-id="' + g.id + '">' + esc(g.name) + '</button>').join('') + '</div>' : '') +
      (prods.length ? '<div class="pgrid" id="pgrid">' + gridHtml() + '</div>' : S.empty('box', 'No products listed yet', 'This business has not added any products. Check back soon.')) + '</div>' +
      '<div class="pad" style="padding-top:0"><div class="sec-head"><h2 class="h3">Customer reviews</h2>' + S.stars(biz.avg_rating, biz.rating_count) + '</div>' +
      (reviews.length ? reviews.map((r) => '<div class="review"><div class="row between"><b class="small">' + esc(r.reviewer_name) + '</b><span class="xs muted">' + S.timeAgo(r.created_at) + '</span></div><span class="stars">' + S.icon('star') + r.rating + '</span>' + (r.comment ? '<p class="small mt-4">' + esc(r.comment) + '</p>' : '') + '</div>').join('') : '<p class="small muted">No reviews yet. Reviews appear after customers complete an order.</p>') + '</div>' +
      '<div id="cartbar-wrap">' + S.cartBarHtml() + '</div>');
  } });
  S.act('hours-toggle', () => S.$('#hours').classList.toggle('hide'));
  S.act('store-cat', (el) => {
    ST.sel = el.dataset.id;
    S.$$('#gchips .chip').forEach((b) => b.classList.toggle('on', b === el));
    S.$('#pgrid').innerHTML = gridHtml();
  });

  /* ---------- product detail ---------- */
  S.route('/product/:id', { mode: 'buyer', tab: 'categories', title: 'Product', async render(c) {
    c.skeleton(S.topbar({ title: '' }) + '<div class="sk" style="aspect-ratio:1;border-radius:0"></div>');
    const id = c.params.id, p = await S.select('products', { eq: { id }, one: true });
    if (!p) return c.paint(S.topbar({ title: 'Product' }) + S.empty('box', 'Product not found', 'It may have been removed.', '<button class="btn mt-8" data-go="/home">Go home</button>'));
    const [imgs, biz, cats] = await Promise.all([S.select('product_images', { eq: { product_id: id }, order: [['position'], ['created_at']] }), S.select('businesses', { eq: { id: p.business_id }, one: true }), S.loadCats()]);
    if (!c.alive()) return;
    p.images = imgs; p.image_url = imgs[0] ? imgs[0].url : null; S.regProducts([p]);
    const out = !p.is_available || p.stock_quantity < 1, own = biz && biz.owner_id === S.state.user.id, cat = cats.byId[p.category_id];
    const off = p.mrp && Number(p.mrp) > Number(p.price) ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    const root = c.paint(S.topbar({ title: '', actions: S.favBtn('prod', p.id, 'ibtn') + S.cartBtn() }) +
      '<div class="gallery" id="gal">' + (imgs.length ? imgs.map((i) => '<div>' + S.img(i.url, p.name) + '</div>').join('') : '<div>' + S.icon('image', 'lg') + '</div>') + '</div>' +
      (imgs.length > 1 ? '<div class="dots" id="dots">' + imgs.map((_, i) => '<i class="' + (i ? '' : 'on') + '"></i>').join('') + '</div>' : '') +
      '<div class="pad"><h1 class="h2">' + esc(p.name) + '</h1>' +
      '<div class="row gap-8 mt-8" style="align-items:baseline"><span class="price" style="font-size:24px">' + S.money(p.price) + '</span>' + (off ? '<s class="muted">' + S.money(p.mrp) + '</s><span class="badge b-ready">' + off + '% off</span>' : '') + '<span class="muted small">/ ' + esc(p.unit) + '</span></div>' +
      '<div class="row gap-8 mt-12 wrap"><span class="badge ' + (out ? 'b-rejected' : 'b-completed') + '">' + (out ? 'Out of stock' : p.stock_quantity <= 5 ? 'Only ' + p.stock_quantity + ' left' : 'In stock') + '</span>' + (cat ? '<span class="badge">' + esc(cat.name) + '</span>' : '') + '</div>' +
      (p.description ? '<h3 class="h3 mt-16">About this item</h3><p class="small mt-4" style="color:var(--ink-2);white-space:pre-line">' + esc(p.description) + '</p>' : '') +
      (biz ? '<button class="biz-row mt-16" data-go="/store/' + biz.id + '">' + S.logoSq(biz) + '<div class="grow"><div class="xs muted">Sold by</div><div class="bold truncate">' + esc(biz.name) + '</div><div class="xs muted truncate">' + esc(biz.locality || biz.address) + '</div></div>' + S.icon('chevR', 'chev') + '</button>' : '') +
      '<div class="notice info mt-12">' + S.icon('bag') + '<span>Self-pickup: order now and collect it from the shop when it is ready.</span></div></div>' +
      '<div style="height:84px"></div><div class="sticky-bar"><div class="grow"><div class="price" style="font-size:18px">' + S.money(p.price) + '</div><div class="xs muted">per ' + esc(p.unit) + '</div></div>' + (own ? '<span class="small muted semi">This is your product</span>' : S.qtyCtl(p)) + '</div>');
    const gal = root.querySelector('#gal'), dots = root.querySelectorAll('#dots i');
    if (dots.length) gal.addEventListener('scroll', () => { const i = Math.round(gal.scrollLeft / gal.clientWidth); dots.forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });
  } });
})();
