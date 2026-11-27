/* SORTED · seller: dashboard, businesses (create / edit / activate / delete), seller profile */
(function () {
  const esc = S.esc, DK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  S.myBiz = () => S.select('businesses', { eq: { owner_id: S.state.user.id }, order: ['created_at'] });
  S.bizPicker = (list, cur, act) => list.length > 1 ? '<select class="select" data-chg="' + act + '" aria-label="Business"><option value="">All businesses</option>' + list.map((b) => '<option value="' + b.id + '" ' + (b.id === cur ? 'selected' : '') + '>' + esc(b.name) + '</option>').join('') + '</select>' : '';
  const noBiz = (why) => S.empty('store', 'Create your first business', why || 'Set up your storefront so customers nearby can find you and order for pickup.', '<button class="btn mt-8" data-go="/s/business/new">' + S.icon('plus') + ' Add business</button>');
  S.noBiz = noBiz;

  /* ---------- dashboard ---------- */
  S.route('/s/dashboard', { mode: 'seller', tab: 'dashboard', title: 'Dashboard', live: ['orders', 'bookings'], async render(c) {
    c.skeleton(S.topbar({ title: 'Dashboard', back: false }) + '<div class="pad"><div class="stat-grid">' + Array.from({ length: 6 }, () => '<div class="sk" style="height:80px;border-radius:16px"></div>').join('') + '</div></div>');
    const biz = await S.myBiz(), cur = biz.some((b) => b.id === S.ls.get('sbiz')) ? S.ls.get('sbiz') : '';
    const [st, recent] = await Promise.all([S.rpc('seller_stats', { p_business_id: cur || null }), S.select('orders', { eq: Object.assign({ seller_id: S.state.user.id }, cur ? { business_id: cur } : {}), order: ['created_at', false], limit: 5 })]);
    if (!c.alive()) return;
    const o = st.orders, bk = st.bookings, first = (S.state.profile.full_name || '').split(' ')[0];
    c.paint('<div class="home-head">' + S.logo('logo') + '<div class="grow"><div class="xs muted">Welcome back</div><div class="bold">' + esc(first || 'Seller') + '</div></div>' + S.bellBtn() + '</div><div class="pad" style="padding-top:8px">' +
      (!biz.length ? noBiz() : S.bizPicker(biz, cur, 'dash-biz') + '<div class="stat-grid mt-12"><div class="stat hl"><div class="v">' + S.money(o.total_sales) + '</div><div class="l">Total sales (completed orders)</div></div>' +
        '<button class="stat" data-go="/s/orders"><div class="v">' + o.total_orders + '</div><div class="l">Total orders</div></button>' +
        '<button class="stat" data-go="/s/orders" style="' + (o.pending ? 'background:var(--amber-50)' : '') + '"><div class="v">' + o.pending + '</div><div class="l">Pending orders</div></button>' +
        '<button class="stat" data-go="/s/orders?t=accepted"><div class="v">' + (o.accepted + o.preparing + o.ready) + '</div><div class="l">Accepted (in progress)</div></button>' +
        '<button class="stat" data-go="/s/orders?t=completed"><div class="v">' + o.completed + '</div><div class="l">Completed orders</div></button>' +
        '<button class="stat" data-go="/s/products"><div class="v">' + st.products + '</div><div class="l">Products</div></button>' +
        '<button class="stat" data-go="/s/bookings"><div class="v">' + bk.total + '</div><div class="l">Service bookings' + (bk.pending ? ' · ' + bk.pending + ' new' : '') + '</div></button></div>' +
        '<div class="act-row"><button class="btn btn-soft" data-go="/s/product/new' + (cur ? '?b=' + cur : '') + '">' + S.icon('plus', 'sm') + ' Add product</button><button class="btn btn-soft" data-go="/s/services">' + S.icon('tool', 'sm') + ' My services</button></div>' +
        '<div class="sec-head mt-24"><h2 class="h3">Recent orders</h2><button data-go="/s/orders">View all</button></div>' +
        (recent.length ? '<div class="stack">' + recent.map((r) => '<button class="ocard" data-go="/s/order/' + r.id + '"><div class="row between"><div class="bold truncate">' + esc(r.buyer_name) + '</div>' + S.badge(r.status) + '</div><div class="xs muted">' + esc(r.order_number) + ' · ' + S.timeAgo(r.created_at) + '</div><div class="bold mt-4">' + S.money(r.total_amount) + '</div></button>').join('') + '</div>' : '<p class="small muted">No orders yet. They appear here the moment a customer places one.</p>')) + '</div>');
  } });
  S.chg('dash-biz', (el) => { S.ls.set('sbiz', el.value); S.render({ silent: true }); });

  /* ---------- businesses list ---------- */
  S.route('/s/businesses', { mode: 'seller', tab: 'businesses', title: 'Businesses', async render(c) {
    c.skeleton(S.topbar({ title: 'My businesses', back: false }) + S.skelList(3, 130));
    const list = await S.myBiz(), ids = list.map((b) => b.id);
    const bc = ids.length ? await S.select('business_categories', { in: { business_id: ids } }) : [], cats = await S.loadCats();
    if (!c.alive()) return;
    c.paint(S.topbar({ title: 'My businesses', back: false, actions: list.length ? '<button class="btn btn-sm" data-go="/s/business/new">' + S.icon('plus', 'sm') + ' Add</button>' : '' }) + '<div class="pad">' + (list.length ? '<div class="stack" style="gap:14px">' + list.map((b) => {
      const names = bc.filter((x) => x.business_id === b.id).map((x) => (cats.byId[x.category_id] || {}).name).filter(Boolean);
      return '<div class="card" style="padding:0;overflow:hidden"><div style="height:88px;background:var(--green-50);position:relative;display:grid;place-items:center;color:var(--green-ink)">' + (b.cover_url ? S.img(b.cover_url, '') + '<style>.cv img{}</style>' : S.icon('store', 'lg')) + '</div>' +
        '<div style="padding:12px 14px"><div class="row">' + S.logoSq(b) + '<div class="grow"><div class="bold truncate">' + esc(b.name) + '</div><div class="xs muted truncate">' + esc(b.locality || b.address) + '</div>' + S.stars(b.avg_rating, b.rating_count) + '</div></div>' +
        (names.length ? '<div class="row wrap gap-4 mt-8">' + names.map((n) => '<span class="badge">' + esc(n) + '</span>').join('') + '</div>' : '') +
        '<div class="row between mt-12"><label class="row gap-8 semi small"><span class="switch"><input type="checkbox" data-chg="biz-active" data-id="' + b.id + '" ' + (b.is_active ? 'checked' : '') + '><i></i></span>' + (b.is_active ? 'Open for orders' : 'Hidden') + '</label></div>' +
        '<div class="act-row"><button class="btn btn-soft btn-sm" data-go="/store/' + b.id + '">' + S.icon('eye', 'sm') + ' Storefront</button><button class="btn btn-soft btn-sm" data-go="/s/products?b=' + b.id + '">' + S.icon('box', 'sm') + ' Products</button><button class="btn btn-sm" data-go="/s/business/' + b.id + '/edit">' + S.icon('edit', 'sm') + ' Edit</button></div></div></div>'; }).join('') + '</div>' : noBiz()) + '</div>');
  } });
  S.chg('biz-active', async (el) => {
    const on = el.checked; el.disabled = true;
    try { await S.update('businesses', { is_active: on }, { id: el.dataset.id }); S.ok(on ? 'Business is now visible to customers' : 'Business hidden from customers'); S.render({ silent: true }); } catch (e) { el.checked = !on; S.fail(e); } finally { el.disabled = false; }
  });

  /* ---------- business form ---------- */
  const hoursRows = (h) => DK.map((k) => { const d = (h && h[k]) || { open: '09:00', close: '21:00', closed: false };
    return '<div class="r"><b class="small">' + S.DAY_LABEL[k] + '</b><input class="input" type="time" name="h_' + k + '_o" value="' + esc(d.open) + '"><input class="input" type="time" name="h_' + k + '_c" value="' + esc(d.close) + '"><label class="closed-sw"><span class="switch"><input type="checkbox" name="h_' + k + '_x" ' + (d.closed ? 'checked' : '') + ' aria-label="Closed on ' + S.DAY_LABEL[k] + '"><i></i></span>Closed</label></div>'; }).join('');
  const picker = (kind, url) => '<button type="button" class="' + (kind === 'cover' ? 'cover-pick' : 'logo-sq') + '" id="pick-' + kind + '" data-act="pick-img" data-kind="' + kind + '" style="' + (kind === 'logo' ? 'width:84px;height:84px;margin-top:-34px;margin-left:12px;border:3px solid #fff;box-shadow:var(--shadow-1);position:relative;background:#fff' : '') + '">' +
    (url ? S.img(url, '') : '<span class="col" style="align-items:center;gap:4px">' + S.icon('camera') + '<span class="xs semi">' + (kind === 'cover' ? 'Add cover photo' : 'Logo') + '</span></span>') + '</button>';
  const bizFormHtml = (b, cats, cities, sel) => '<form data-form="biz" novalidate><input type="hidden" name="cover_url" value="' + esc(b.cover_url || '') + '"><input type="hidden" name="logo_url" value="' + esc(b.logo_url || '') + '"><input type="hidden" name="latitude" value="' + (b.latitude == null ? '' : b.latitude) + '"><input type="hidden" name="longitude" value="' + (b.longitude == null ? '' : b.longitude) + '">' +
    picker('cover', b.cover_url) + picker('logo', b.logo_url) + '<div class="field mt-16"><label>Business name</label><input class="input" name="name" maxlength="80" value="' + esc(b.name || '') + '" placeholder="e.g. Raju Kirana Store"></div>' +
    '<div class="label">Categories <span class="muted xs">(pick all that apply)</span></div><div class="row wrap gap-8 mt-8" id="bcats" style="margin-bottom:14px">' + cats.tops.map((k) => '<button type="button" class="chip ' + (sel.has(k.id) ? 'on' : '') + '" data-act="biz-cat" data-id="' + k.id + '">' + esc(k.name) + '</button>').join('') + '</div>' +
    '<div class="field"><label>Description</label><textarea class="textarea" name="description" maxlength="1000" placeholder="Tell customers what makes your business special">' + esc(b.description || '') + '</textarea></div>' +
    '<div class="field"><label>Phone</label><div class="input-group"><span class="pre">+91</span><input class="input" name="phone" type="tel" inputmode="numeric" maxlength="10" value="' + esc(b.phone || S.state.profile.phone || '') + '"></div></div>' +
    '<div class="field"><label>WhatsApp (optional)</label><div class="input-group"><span class="pre">+91</span><input class="input" name="whatsapp" type="tel" inputmode="numeric" maxlength="10" value="' + esc(b.whatsapp || '') + '"></div></div>' +
    '<div class="field"><label>Email (optional)</label><input class="input" name="email" type="email" value="' + esc(b.email || '') + '"></div>' +
    '<div class="field"><label>Address</label><textarea class="textarea" style="min-height:72px" name="address" maxlength="300" placeholder="Shop no., street, landmark">' + esc(b.address || '') + '</textarea></div>' +
    '<div class="field"><label>Area / locality</label><input class="input" name="locality" maxlength="80" value="' + esc(b.locality || '') + '"></div><div class="field"><label>PIN code</label><input class="input" name="pincode" inputmode="numeric" maxlength="6" value="' + esc(b.pincode || '') + '"></div>' +
    '<div class="field"><label>City</label><select class="select" name="city_id">' + cities.map((x) => '<option value="' + x.id + '" ' + (x.id === (b.city_id || S.cityId()) ? 'selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></div>' +
    '<div class="card flat" style="margin-bottom:14px"><div class="row between"><div class="grow"><div class="semi small">Map location</div><div class="xs muted" id="geo-txt">' + (b.latitude != null ? 'Saved. Customers can get directions' : 'Optional — lets customers see distance and directions') + '</div></div><button type="button" class="btn btn-soft btn-sm" data-act="biz-geo">' + S.icon('locate', 'sm') + ' Use my location</button></div></div>' +
    '<div class="label">Opening hours</div><div class="hrs mt-8" style="margin-bottom:6px">' + hoursRows(b.opening_hours) + '</div><button type="button" class="link small" data-act="hrs-copy" style="margin-bottom:14px">Copy Monday’s hours to all days</button>' +
    '<div class="field"><label>Pickup instructions (optional)</label><textarea class="textarea" style="min-height:72px" name="pickup_info" maxlength="500" placeholder="e.g. Collect from the counter near the entrance">' + esc(b.pickup_info || '') + '</textarea></div>' +
    '<div class="field"><label>Pickup points (optional, one per line)</label><textarea class="textarea" style="min-height:72px" name="pickup_locations" placeholder="Main counter&#10;Back gate">' + esc((b.pickup_locations || []).join('\n')) + '</textarea></div>' +
    '<label class="row between" style="margin-bottom:16px"><span><span class="semi">Open for orders</span><span class="xs muted" style="display:block">Hidden businesses do not appear to customers</span></span><span class="switch"><input type="checkbox" name="is_active" ' + (b.is_active === false ? '' : 'checked') + '><i></i></span></label>' +
    '<button class="btn btn-block" type="submit">' + (b.id ? 'Save changes' : 'Create business') + '</button></form>';
  let BF = null;
  const bizScreen = async (c, id) => {
    c.skeleton(S.topbar({ title: id ? 'Edit business' : 'New business' }) + S.skelList(4, 90));
    const [cats, b, bc] = await Promise.all([S.loadCats(), id ? S.select('businesses', { eq: { id, owner_id: S.state.user.id }, one: true }) : Promise.resolve({}), id ? S.select('business_categories', { eq: { business_id: id } }) : Promise.resolve([])]);
    if (!b) return c.paint(S.topbar({ title: 'Business' }) + S.empty('store', 'Business not found', '', '<button class="btn mt-8" data-go="/s/businesses">My businesses</button>'));
    if (!c.alive()) return;
    BF = { id, orig: b, cats: new Set(bc.map((x) => x.category_id)) };
    c.paint(S.topbar({ title: id ? 'Edit business' : 'New business', back: '/s/businesses', actions: id ? '<button class="ibtn" data-act="biz-del" data-id="' + id + '" aria-label="Delete business">' + S.icon('trash') + '</button>' : '' }) + '<div class="pad">' +
      (c.q.new ? '<div class="notice ok" style="margin-bottom:14px">' + S.icon('checkCircle') + '<span>Business created! <button class="link" data-go="/s/product/new?b=' + id + '">Add your first product →</button></span></div>' : '') + bizFormHtml(b, cats, S.state.cities, new Set(bc.map((x) => x.category_id))) + '</div>');
  };
  S.route('/s/business/new', { mode: 'seller', tab: 'businesses', nav: false, title: 'New business', render: (c) => bizScreen(c, null) });
  S.route('/s/business/:id/edit', { mode: 'seller', tab: 'businesses', nav: false, title: 'Edit business', render: (c) => bizScreen(c, c.params.id) });
  S.act('biz-cat', (el) => el.classList.toggle('on'));
  S.act('hrs-copy', (el) => { const f = el.closest('form'); DK.forEach((k) => { f.elements['h_' + k + '_o'].value = f.elements.h_mon_o.value; f.elements['h_' + k + '_c'].value = f.elements.h_mon_c.value; f.elements['h_' + k + '_x'].checked = f.elements.h_mon_x.checked; }); S.ok('Hours copied'); });
  S.act('biz-geo', async (el) => { await S.busy(el, async () => { try { const g = await S.locate(), f = el.closest('form'); f.elements.latitude.value = g.lat; f.elements.longitude.value = g.lng; S.$('#geo-txt').textContent = 'Location captured (tap Save to keep it)'; } catch (e) { S.bad(e.message); } }); });
  S.act('pick-img', async (el) => {
    const [file] = await S.pickImages(false); if (!file) return;
    const kind = el.dataset.kind, f = el.closest('form');
    await S.busy(el, async () => { try { const up = await S.upload(file, kind, kind === 'cover' ? 1400 : 512); f.elements[kind + '_url'].value = up.url; el.innerHTML = S.img(up.url, ''); } catch (e) { S.fail(e); } });
  });
  S.sub('biz', async (f) => {
    const V = S.V, d = S.validate(f, { name: [V.req('Business name'), V.min(2, 'Name'), V.max(80, 'Name')], phone: [V.phone], whatsapp: [V.phoneOpt], email: [V.emailOpt], address: [V.req('Address'), V.min(5, 'Address'), V.max(300, 'Address')], pincode: [V.pinOpt] });
    if (!d) return;
    const catIds = S.$$('#bcats .chip.on').map((b) => b.dataset.id);
    if (!catIds.length) return S.bad('Pick at least one category for your business');
    const hours = {}; for (const k of DK) { const o = d['h_' + k + '_o'], cl = d['h_' + k + '_c'], x = d['h_' + k + '_x']; if (!x && (!o || !cl)) return S.bad('Set opening and closing time for ' + S.DAY_LABEL[k]); hours[k] = { open: o || '09:00', close: cl || '21:00', closed: !!x }; }
    const row = { name: d.name, description: d.description || null, phone: d.phone, whatsapp: d.whatsapp || null, email: d.email || null, address: d.address, locality: d.locality || null, pincode: d.pincode || null, city_id: d.city_id, latitude: d.latitude === '' ? null : Number(d.latitude), longitude: d.longitude === '' ? null : Number(d.longitude),
      cover_url: d.cover_url || null, logo_url: d.logo_url || null, opening_hours: hours, pickup_info: d.pickup_info || null, pickup_locations: (d.pickup_locations || '').split('\n').map((x) => x.trim()).filter(Boolean), is_active: d.is_active };
    await S.busy(S.submitBtn(f), async () => {
      try {
        let id = BF.id;
        if (id) await S.update('businesses', row, { id });
        else id = (await S.insert('businesses', Object.assign({ owner_id: S.state.user.id }, row))).id;
        const had = BF.cats; const add = catIds.filter((x) => !had.has(x)), del = [...had].filter((x) => !catIds.includes(x));
        if (add.length) await S.insert('business_categories', add.map((x) => ({ business_id: id, category_id: x })));
        for (const x of del) await S.remove('business_categories', { business_id: id, category_id: x });
        BF.cats = new Set(catIds);
        ['cover_url', 'logo_url'].forEach((k) => { if (BF.orig[k] && BF.orig[k] !== row[k]) S.removeFiles([S.pathFromUrl(BF.orig[k])]); BF.orig[k] = row[k]; });
        if (BF.id) S.ok('Business saved'); else { S.ok('Business created'); S.go('/s/business/' + id + '/edit?new=1', { replace: true }); }
      } catch (e) { S.fail(e); }
    });
  });
  S.act('biz-del', async (el) => {
    if (!(await S.confirm({ title: 'Delete this business?', text: 'Its products will be removed. Past orders stay in your history.', ok: 'Delete business', danger: true }))) return;
    const prods = await S.select('products', { cols: 'id', eq: { business_id: el.dataset.id } }), imgs = prods.length ? await S.select('product_images', { cols: 'storage_path', in: { product_id: prods.map((p) => p.id) } }) : [];
    await S.remove('businesses', { id: el.dataset.id }); S.removeFiles(imgs.map((i) => i.storage_path).concat([S.pathFromUrl(BF && BF.orig.cover_url), S.pathFromUrl(BF && BF.orig.logo_url)]));
    S.ok('Business deleted'); S.go('/s/businesses', { replace: true });
  });

  /* ---------- seller profile ---------- */
  S.route('/s/profile', { mode: 'seller', tab: 'profile', title: 'Profile', render(c) {
    c.paint(S.topbar({ title: 'Profile', back: false }) + '<div class="pad">' + S.profileCard() + '<div class="list mt-16">' + S.menuItem('tool', 'My services', 'data-go="/s/services"', 'Offer services and take bookings') + S.menuItem('calendar', 'Service bookings', 'data-go="/s/bookings"') + S.menuItem('bell', 'Notifications', 'data-go="/notifications"', S.state.unread ? S.state.unread + ' unread' : '') + '</div>' +
      '<div class="list mt-16">' + S.menuItem('bag', 'Switch to buyer mode', 'data-act="switch-mode" data-m="buyer"', 'Shop and book services as a customer') + S.menuItem('help', 'Help and support', 'data-go="/help"') + S.installItem() + '</div><button class="btn btn-danger btn-block mt-16" data-act="logout">' + S.icon('logout') + ' Log out</button><p class="xs muted center mt-16">SORTED · Everything Around You</p></div>');
  } });
})();
