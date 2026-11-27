/* SORTED · session state: profile, cart, favourites, notifications, realtime */
(function () {
  const esc = S.esc;

  /* ---------- profile & mode ---------- */
  S.loadProfile = async () => {
    const u = S.state.user; let row = null;
    for (let i = 0; i < 4 && !row; i++) { row = await S.select('users', { eq: { id: u.id }, one: true }); if (!row) await S.sleep(600); }
    if (!row) throw new Error('profile_missing');
    S.state.profile = row;
    const saved = S.ls.get('mode');
    S.state.mode = row.role === 'seller' ? (saved === 'buyer' ? 'buyer' : 'seller') : 'buyer';
    return row;
  };
  S.setMode = (m) => { S.state.mode = m; S.ls.set('mode', m); S.refreshBadges(); };
  S.isSeller = () => !!(S.state.profile && S.state.profile.role === 'seller');
  // a link that belongs to the other mode (a notification, a shared link, a typed address) opens in that mode instead of bouncing to the home screen
  S.adoptMode = (p) => {
    if (!S.state.user || !p || /^\/(notifications|help|welcome|login|register|verify|forgot|reset)(\/|\?|$)/.test(p)) return;
    if (p.indexOf('/s/') === 0) { if (S.isSeller() && S.state.mode !== 'seller') S.setMode('seller'); }
    else if (S.state.mode === 'seller') S.setMode('buyer');
  };
  S.openLink = (link) => { if (!link) return; S.adoptMode(link); S.go(link); };

  /* ---------- cart (server side, one cart per business) ---------- */
  S.cart = { items: new Map() };
  S.reg = new Map();
  S.regProducts = (list) => list.forEach((p) => S.reg.set(p.id, p));
  S.cartLoad = async () => {
    S.cart.items = new Map();
    const carts = await S.select('carts', { cols: 'id,business_id' });
    if (carts.length) {
      const items = await S.select('cart_items', { cols: 'cart_id,product_id,quantity', in: { cart_id: carts.map((c) => c.id) } });
      const biz = Object.fromEntries(carts.map((c) => [c.id, c.business_id]));
      items.forEach((i) => S.cart.items.set(i.product_id, { qty: i.quantity, business_id: biz[i.cart_id] }));
    }
    S.emit('cart');
  };
  S.cartQty = (pid) => (S.cart.items.get(pid) || {}).qty || 0;
  S.cartCount = (biz) => { let n = 0; S.cart.items.forEach((v) => { if (!biz || v.business_id === biz) n += v.qty; }); return n; };
  let chain = Promise.resolve();
  S.cartSet = (p, qty) => {
    qty = Math.max(0, Math.min(99, qty));
    if (qty > 0 && p.stock_quantity != null && qty > p.stock_quantity) { S.bad('Only ' + p.stock_quantity + ' left in stock'); return Promise.resolve(false); }
    const prev = S.cart.items.get(p.id);
    if (qty === 0) S.cart.items.delete(p.id); else S.cart.items.set(p.id, { qty, business_id: p.business_id });
    S.emit('cart');
    chain = chain.then(() => S.rpc('set_cart_quantity', { p_product_id: p.id, p_quantity: qty })).catch((e) => {
      if (prev) S.cart.items.set(p.id, prev); else S.cart.items.delete(p.id);
      S.emit('cart'); S.fail(e);
    });
    return chain;
  };
  S.qtyCtl = (p) => {
    if (!p.is_available || p.stock_quantity < 1) return '<span class="xs muted semi">Unavailable</span>';
    const q = S.cartQty(p.id);
    return '<div class="qctl" data-pid="' + p.id + '">' + (q ? S.qtyHtml(p.id, q) : '<button class="add-btn" data-act="cart-add" data-id="' + p.id + '">Add</button>') + '</div>';
  };
  S.qtyHtml = (id, q) => '<div class="qty"><button data-act="cart-dec" data-id="' + id + '" aria-label="Remove one">' + S.icon('minus') + '</button><b>' + q + '</b><button data-act="cart-inc" data-id="' + id + '" aria-label="Add one">' + S.icon('plus') + '</button></div>';
  S.syncCartUI = () => {
    S.$$('.qctl').forEach((el) => { const id = el.dataset.pid, q = S.cartQty(id); el.innerHTML = q ? S.qtyHtml(id, q) : '<button class="add-btn" data-act="cart-add" data-id="' + id + '">Add</button>'; });
    const n = S.cartCount(); S.$$('[data-cartdot]').forEach((el) => { el.textContent = n > 9 ? '9+' : n; el.classList.toggle('hide', !n); });
    S.emit('cart-ui');
  };
  S.on('cart', S.syncCartUI);
  S.act('cart-add', (el) => S.cartSet(S.reg.get(el.dataset.id), 1));
  S.act('cart-inc', (el) => { const p = S.reg.get(el.dataset.id); return S.cartSet(p, S.cartQty(p.id) + 1); });
  S.act('cart-dec', (el) => { const p = S.reg.get(el.dataset.id); return S.cartSet(p, S.cartQty(p.id) - 1); });
  S.cartBtn = () => '<button class="ibtn" data-go="/cart" aria-label="Cart">' + S.icon('cart') + '<i class="dot ' + (S.cartCount() ? '' : 'hide') + '" data-cartdot>' + (S.cartCount() > 9 ? '9+' : S.cartCount()) + '</i></button>';

  /* ---------- favourites ---------- */
  S.favs = { biz: new Set(), prod: new Set() };
  S.favsLoad = async () => {
    const rows = await S.select('favourites', { cols: 'business_id,product_id' });
    S.favs.biz = new Set(rows.filter((r) => r.business_id).map((r) => r.business_id));
    S.favs.prod = new Set(rows.filter((r) => r.product_id).map((r) => r.product_id));
  };
  S.favBtn = (kind, id, cls) => '<button class="fav ' + (S.favs[kind].has(id) ? 'on' : '') + ' ' + (cls || '') + '" data-act="fav" data-kind="' + kind + '" data-id="' + id + '" aria-label="Favourite" aria-pressed="' + S.favs[kind].has(id) + '">' + S.icon('heart') + '</button>';
  S.syncFavUI = () => S.$$('[data-act=fav]').forEach((b) => { const on = S.favs[b.dataset.kind].has(b.dataset.id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  S.act('fav', async (el) => {
    const kind = el.dataset.kind, id = el.dataset.id, col = kind === 'biz' ? 'business_id' : 'product_id', set = S.favs[kind], had = set.has(id);
    if (had) set.delete(id); else set.add(id);
    S.syncFavUI();
    try {
      if (had) await S.remove('favourites', { user_id: S.state.user.id, [col]: id });
      else await S.insert('favourites', { user_id: S.state.user.id, [col]: id });
      S.ok(had ? 'Removed from favourites' : 'Saved to favourites', { icon: 'heart' });
    } catch (e) { if (had) set.add(id); else set.delete(id); S.syncFavUI(); S.fail(e); }
  });

  /* ---------- notifications, badges, realtime ---------- */
  S.state.unread = 0;
  S.bellBtn = () => '<button class="ibtn" data-go="/notifications" aria-label="Notifications">' + S.icon('bell') + '<i class="dot ' + (S.state.unread ? '' : 'hide') + '" data-belldot>' + (S.state.unread > 9 ? '9+' : S.state.unread) + '</i></button>';
  S.syncBell = () => S.$$('[data-belldot]').forEach((el) => { el.textContent = S.state.unread > 9 ? '9+' : S.state.unread; el.classList.toggle('hide', !S.state.unread); });
  S.refreshBadges = async () => {
    const u = S.state.user; if (!u) return;
    const seller = S.state.mode === 'seller';
    const [unread, orders] = await Promise.all([
      S.select('notifications', { cols: 'id', eq: { is_read: false }, limit: 99 }),
      seller ? S.select('orders', { cols: 'id', eq: { seller_id: u.id, status: 'pending' }, limit: 99 }) : S.select('orders', { cols: 'id', eq: { buyer_id: u.id, status: 'ready' }, limit: 99 })
    ]);
    S.state.unread = unread.length; S.syncBell();
    S.state.badges = {}; S.state.badges[(seller ? 's.' : 'b.') + 'orders'] = orders.length;
    if (S.cur) S.renderNav(S.cur);
  };
  S.refreshBadgesSoon = S.debounce(() => S.refreshBadges().catch(() => {}), 400);

  S.onNotification = (n) => {
    if (!n) return;
    S.toast(n.title + (n.body ? ' — ' + n.body : ''), { icon: 'bell', ms: 5000, action: (n.data && n.data.link) ? { label: 'View', fn: () => S.openLink(n.data.link) } : null });
    S.refreshBadgesSoon();
    ['orders', 'bookings', 'notifications'].forEach((t) => S.emit('live', t));
  };
  S.subscribe = () => {
    const uid = S.state.user.id;
    try {
      let ch = S.sb.channel('sorted-' + uid);
      ch = ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + uid }, (p) => S.onNotification(p.new));
      [['orders', 'buyer_id'], ['orders', 'seller_id'], ['service_bookings', 'buyer_id'], ['service_bookings', 'provider_id']].forEach(([t, c]) => {
        ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: c + '=eq.' + uid }, () => { S.emit('live', t === 'orders' ? 'orders' : 'bookings'); S.refreshBadgesSoon(); });
      });
      S.rt = ch.subscribe();
    } catch (e) { console.warn('realtime unavailable, falling back to polling', e); }
  };
  S.startPolling = () => {
    clearInterval(S.pollT); clearInterval(S.remT);
    S.pollT = setInterval(() => { if (document.hidden || !S.state.user) return; S.refreshBadgesSoon(); if (S.cur && S.cur.live) S.liveRefresh(); }, 20000);
    S.remT = setInterval(() => { if (S.state.user) S.rpc('check_my_booking_reminders').catch(() => {}); }, 600000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && S.state.user) { S.refreshBadgesSoon(); if (S.cur && S.cur.live) S.liveRefresh(); } });
  };

  S.startSession = async () => {
    await S.loadProfile();
    await S.loadCities();
    await Promise.all([S.cartLoad(), S.favsLoad(), S.refreshBadges()]);
    S.subscribe(); S.startPolling();
    S.rpc('check_my_booking_reminders').then(() => S.refreshBadgesSoon()).catch(() => {});
  };
  S.endSession = () => {
    clearInterval(S.pollT); clearInterval(S.remT);
    try { if (S.rt) S.sb.removeChannel(S.rt); } catch (e) { /* ignore */ }
    S.rt = null; S.reg.clear(); S.cart.items = new Map(); S.favs = { biz: new Set(), prod: new Set() };
    Object.assign(S.state, { user: null, profile: null, mode: 'buyer', badges: {}, unread: 0 });
    S.cache = {};
  };
})();
