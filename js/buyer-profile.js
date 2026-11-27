/* SORTED · account: profile, addresses, favourites, notifications, help, sign out (shared with seller) */
(function () {
  const esc = S.esc;
  const chev = S.icon('chevR', 'chev');
  S.menuItem = (icon, label, attrs, sub) => '<button class="item" ' + attrs + '><div class="lead">' + S.icon(icon) + '</div><div class="grow"><div class="semi">' + label + '</div>' + (sub ? '<div class="xs muted">' + sub + '</div>' : '') + '</div>' + chev + '</button>';
  S.profileCard = () => {
    const p = S.state.profile, u = S.state.user;
    return '<div class="row" style="gap:14px"><div class="avatar" style="width:68px;height:68px;font-size:23px">' + (p.avatar_url ? S.img(p.avatar_url, p.full_name) : esc(S.initials(p.full_name))) + '</div><div class="grow"><div class="h3 truncate">' + esc(p.full_name || 'Your name') + '</div>' +
      (p.phone ? '<div class="small muted truncate">+91 ' + esc(p.phone) + '</div>' : '<div class="small red semi">Add your mobile number</div>') + (p.email || u.email ? '<div class="small muted truncate">' + esc(p.email || u.email) + '</div>' : '') +
      '<span class="badge mt-4 ' + (p.role === 'seller' ? 'b-ready' : '') + '">' + (p.role === 'seller' ? 'Seller account' : 'Buyer account') + '</span></div><button class="ibtn" data-act="edit-profile" aria-label="Edit profile">' + S.icon('edit') + '</button></div>';
  };
  S.route('/profile', { mode: 'buyer', tab: 'profile', title: 'Profile', render(c) {
    const seller = S.isSeller();
    c.paint(S.topbar({ title: 'Profile', back: false }) + '<div class="pad">' + S.profileCard() +
      '<div class="list mt-16">' + S.menuItem('receipt', 'My orders', 'data-go="/orders"') + S.menuItem('calendar', 'My service bookings', 'data-go="/orders?t=bookings"') + S.menuItem('pin', 'Saved addresses', 'data-go="/addresses"') + S.menuItem('store', 'Favourite businesses', 'data-go="/favourites?t=biz"') + S.menuItem('heart', 'Favourite products', 'data-go="/favourites?t=prod"') + S.menuItem('bell', 'Notifications', 'data-go="/notifications"', S.state.unread ? S.state.unread + ' unread' : '') + '</div>' +
      '<div class="list mt-16">' + (seller ? S.menuItem('briefcase', 'Switch to seller mode', 'data-act="switch-mode" data-m="seller"', 'Manage your businesses, products and orders') : S.menuItem('briefcase', 'Become a seller', 'data-act="open-storefront"', 'Sell products or offer services on SORTED')) + S.menuItem('help', 'Help and support', 'data-go="/help"') + S.installItem() + '</div>' +
      '<button class="btn btn-danger btn-block mt-16" data-act="logout">' + S.icon('logout') + ' Log out</button><p class="xs muted center mt-16">SORTED · Everything Around You</p></div>');
  } });
  S.act('switch-mode', (el) => { S.setMode(el.dataset.m); S.go(S.home(), { replace: true }); });
  S.act('logout', async () => {
    if (!(await S.confirm({ title: 'Log out of SORTED?', text: 'You can sign back in any time.', ok: 'Log out', danger: true }))) return;
    await S.sb.auth.signOut();
  });

  /* ---------- edit profile ---------- */
  S.act('edit-profile', () => {
    const p = S.state.profile;
    S.openSheet('<h2>Personal information</h2><form novalidate class="mt-12"><div class="row" style="margin-bottom:14px"><div class="avatar" id="av" style="width:64px;height:64px;font-size:22px">' + (p.avatar_url ? S.img(p.avatar_url, '') : esc(S.initials(p.full_name))) + '</div><button type="button" class="btn btn-soft btn-sm" data-act="pick-avatar">' + S.icon('camera', 'sm') + ' Change photo</button></div>' +
      '<input type="hidden" name="avatar_url" value="' + esc(p.avatar_url || '') + '"><div class="field"><label>Full name</label><input class="input" name="full_name" maxlength="80" value="' + esc(p.full_name) + '" autocomplete="name"></div>' +
      '<div class="field"><label>Mobile number</label><div class="input-group"><span class="pre">+91</span><input class="input" name="mobile" type="tel" inputmode="numeric" maxlength="10" value="' + esc(p.phone || '') + '"></div></div>' +
      '<div class="field"><label>Email</label><input class="input" value="' + esc(p.email || S.state.user.email || '') + '" disabled></div>' +
      '<div class="actions"><button type="button" class="btn btn-soft" data-s="no">Cancel</button><button class="btn" type="submit">Save</button></div></form>', {
      onMount: (el, sh) => {
        const f = el.querySelector('form'); el.querySelector('[data-s=no]').onclick = () => S.closeSheet(sh);
        f.addEventListener('submit', async (e) => {
          e.preventDefault(); const d = S.validate(f, { full_name: [S.V.req('Name'), S.V.min(2, 'Name')], mobile: [S.V.phone] }); if (!d) return;
          try {
            await S.busy(S.submitBtn(f), async () => { S.state.profile = await S.update('users', { full_name: d.full_name, phone: d.mobile, avatar_url: d.avatar_url || null }, { id: S.state.user.id }); });
            S.closeSheet(sh, () => { S.ok('Profile updated'); S.render({ silent: true }); });
          } catch (err) { S.fail(err); }
        });
      }
    });
  });
  S.act('pick-avatar', async (el) => {
    const [file] = await S.pickImages(false); if (!file) return;
    await S.busy(el, async () => {
      const up = await S.upload(file, 'avatar', 512), f = el.closest('form'); f.elements.avatar_url.value = up.url;
      S.$('#av').innerHTML = S.img(up.url, '');
    });
  });

  /* ---------- addresses ---------- */
  S.route('/addresses', { mode: 'any', tab: 'profile', title: 'Addresses', async render(c) {
    c.skeleton(S.topbar({ title: 'Saved addresses' }) + S.skelList(2, 100));
    const list = await S.select('addresses', { order: [['is_default', false], ['created_at', false]] });
    if (!c.alive()) return;
    c.paint(S.topbar({ title: 'Saved addresses', actions: '<button class="btn btn-sm" data-act="addr-edit" data-id="">' + S.icon('plus', 'sm') + ' Add</button>' }) + '<div class="pad">' + (list.length ? '<div class="stack">' + list.map((a) =>
      '<div class="card"><div class="row between"><div class="row gap-8"><span class="badge b-ready">' + esc(a.label) + '</span>' + (a.is_default ? '<span class="badge">Default</span>' : '') + '</div><div class="row gap-8"><button class="ibtn" data-act="addr-edit" data-id="' + a.id + '" aria-label="Edit">' + S.icon('edit') + '</button><button class="ibtn" data-act="addr-del" data-id="' + a.id + '" aria-label="Delete">' + S.icon('trash') + '</button></div></div>' +
      '<div class="small mt-8">' + esc([a.line1, a.landmark, a.locality, a.city, a.pincode].filter(Boolean).join(', ')) + '</div>' + (a.contact_name || a.phone ? '<div class="xs muted mt-4">' + esc([a.contact_name, a.phone && '+91 ' + a.phone].filter(Boolean).join(' · ')) + '</div>' : '') + (a.is_default ? '' : '<button class="link small mt-8" data-act="addr-default" data-id="' + a.id + '">Make default</button>') + '</div>').join('') + '</div>' : S.empty('pin', 'No saved addresses', 'Save an address to fill it in quickly when booking services.', '<button class="btn mt-8" data-act="addr-edit" data-id="">Add an address</button>')) + '</div>');
  } });
  S.act('addr-edit', async (el) => {
    const id = el.dataset.id, a = id ? await S.select('addresses', { eq: { id }, one: true }) : null;
    S.openSheet('<h2>' + (a ? 'Edit address' : 'New address') + '</h2><form novalidate class="mt-12"><div class="field"><label>Label</label><select class="select" name="label">' + ['Home', 'Work', 'Other'].map((l) => '<option ' + (a && a.label === l ? 'selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>House no. / street</label><input class="input" name="line1" maxlength="200" value="' + esc(a ? a.line1 : '') + '"></div><div class="field"><label>Landmark (optional)</label><input class="input" name="landmark" maxlength="120" value="' + esc(a ? a.landmark || '' : '') + '"></div>' +
      '<div class="field"><label>Locality / area</label><input class="input" name="locality" maxlength="80" value="' + esc(a ? a.locality || '' : '') + '"></div><div class="field"><label>PIN code</label><input class="input" name="pincode" inputmode="numeric" maxlength="6" value="' + esc(a ? a.pincode : '') + '"></div>' +
      '<div class="field"><label>Contact name (optional)</label><input class="input" name="contact_name" maxlength="80" value="' + esc(a ? a.contact_name || '' : S.state.profile.full_name) + '"></div><div class="field"><label>Contact mobile (optional)</label><div class="input-group"><span class="pre">+91</span><input class="input" name="phone" type="tel" inputmode="numeric" maxlength="10" value="' + esc(a ? a.phone || '' : S.state.profile.phone || '') + '"></div></div>' +
      '<label class="row between" style="margin-bottom:6px"><span class="semi">Make this my default address</span><span class="switch"><input type="checkbox" name="is_default" ' + (a && a.is_default ? 'checked' : '') + '><i></i></span></label>' +
      '<div class="actions"><button type="button" class="btn btn-soft" data-s="no">Cancel</button><button class="btn" type="submit">Save address</button></div></form>', {
      onMount: (sheet, sh) => {
        const f = sheet.querySelector('form'); sheet.querySelector('[data-s=no]').onclick = () => S.closeSheet(sh);
        f.addEventListener('submit', async (e) => {
          e.preventDefault(); const d = S.validate(f, { line1: [S.V.req('Address'), S.V.min(5, 'Address')], pincode: [S.V.pin], phone: [S.V.phoneOpt] }); if (!d) return;
          const row = { label: d.label, line1: d.line1, landmark: d.landmark || null, locality: d.locality || null, pincode: d.pincode, contact_name: d.contact_name || null, phone: d.phone || null, is_default: d.is_default, city: S.state.city ? S.state.city.name : 'Kendujhar', state: S.state.city ? S.state.city.state : 'Odisha' };
          try {
            await S.busy(S.submitBtn(f), async () => { if (a) await S.update('addresses', row, { id: a.id }); else { const n = await S.select('addresses', { cols: 'id', limit: 1 }); if (!n.length) row.is_default = true; await S.insert('addresses', Object.assign({ user_id: S.state.user.id }, row)); } });
            S.closeSheet(sh, () => { S.ok('Address saved'); S.render({ silent: true }); });
          } catch (err) { S.fail(err); }
        });
      }
    });
  });
  S.act('addr-default', async (el) => { await S.update('addresses', { is_default: true }, { id: el.dataset.id }); S.ok('Default address updated'); S.render({ silent: true }); });
  S.act('addr-del', async (el) => {
    if (!(await S.confirm({ title: 'Delete this address?', ok: 'Delete', danger: true }))) return;
    await S.remove('addresses', { id: el.dataset.id }); S.ok('Address deleted'); S.render({ silent: true });
  });

  /* ---------- favourites ---------- */
  S.route('/favourites', { mode: 'buyer', tab: 'profile', title: 'Favourites', async render(c) {
    const t = c.q.t === 'prod' ? 'prod' : 'biz';
    c.skeleton(S.topbar({ title: 'Favourites' }) + S.skelList(3, 90));
    const rows = await S.select('favourites', { order: ['created_at', false] });
    let body = '';
    if (t === 'biz') {
      const ids = rows.filter((r) => r.business_id).map((r) => r.business_id), list = ids.length ? await S.select('businesses', { in: { id: ids } }) : [];
      body = list.length ? '<div class="stack">' + list.map(S.bizRow).join('') + '</div>' : S.empty('store', 'No favourite businesses', 'Tap the heart on a business to save it here.', '<button class="btn mt-8" data-go="/categories">Explore</button>');
    } else {
      const ids = rows.filter((r) => r.product_id).map((r) => r.product_id), list = ids.length ? await S.select('products', { in: { id: ids } }) : [];
      await S.withImages(list); S.regProducts(list);
      const m = await S.bizMap(list.map((p) => p.business_id)); list.forEach((p) => { p.business_name = (m[p.business_id] || {}).name; });
      body = list.length ? '<div class="pgrid">' + list.map((p) => S.productCard(p, { shop: true })).join('') + '</div>' : S.empty('heart', 'No favourite products', 'Tap the heart on a product to save it here.', '<button class="btn mt-8" data-go="/categories">Explore</button>');
    }
    if (!c.alive()) return;
    c.paint(S.topbar({ title: 'Favourites' }) + '<div class="pad"><div class="seg"><button class="' + (t === 'biz' ? 'on' : '') + '" data-go="/favourites?t=biz">Businesses</button><button class="' + (t === 'prod' ? 'on' : '') + '" data-go="/favourites?t=prod">Products</button></div><div class="mt-16">' + body + '</div></div>');
  } });

  /* ---------- notifications ---------- */
  const NIC = { order_new: 'receipt', order_accepted: 'checkCircle', order_rejected: 'xCircle', order_preparing: 'clock', order_ready: 'bag', order_completed: 'check', order_cancelled: 'xCircle', booking_request: 'calendar', booking_accepted: 'checkCircle', booking_rejected: 'xCircle', booking_cancelled: 'xCircle', booking_completed: 'check', booking_reminder: 'bell' };
  S.route('/notifications', { mode: 'any', tab: 'profile', title: 'Notifications', live: ['notifications'], async render(c) {
    c.skeleton(S.topbar({ title: 'Notifications' }) + S.skelList(5, 72));
    const list = await S.select('notifications', { order: ['created_at', false], limit: 60 });
    if (!c.alive()) return;
    c.paint(S.topbar({ title: 'Notifications', actions: list.some((n) => !n.is_read) ? '<button class="btn btn-ghost btn-sm" data-act="read-all">Mark all read</button>' : '' }) + '<div class="pad">' + (list.length ? '<div class="stack">' + list.map((n) =>
      '<button class="item" style="border:1px solid var(--line);border-radius:14px;' + (n.is_read ? '' : 'background:var(--green-50);border-color:var(--green-100)') + '" data-act="open-notif" data-id="' + n.id + '" data-link="' + esc((n.data && n.data.link) || '') + '"><div class="lead" style="background:#fff">' + S.icon(NIC[n.type] || 'bell') + '</div><div class="grow"><div class="semi small">' + esc(n.title) + '</div><div class="xs muted clamp2">' + esc(n.body || '') + '</div><div class="xs muted mt-4">' + S.timeAgo(n.created_at) + '</div></div>' + (n.is_read ? '' : '<i style="width:9px;height:9px;border-radius:50%;background:var(--green-ink);flex:none"></i>') + '</button>').join('') + '</div>'
      : S.empty('bell', 'You’re all caught up', 'Order updates, booking requests and reminders will appear here.')) + '</div>');
  } });
  S.act('open-notif', async (el) => {
    S.update('notifications', { is_read: true }, { id: el.dataset.id }).then(() => S.refreshBadgesSoon()).catch(() => {});
    if (el.dataset.link) S.openLink(el.dataset.link); else el.style.background = '';
  });
  S.act('read-all', async () => { await S.q(S.sb.from('notifications').update({ is_read: true }).eq('user_id', S.state.user.id).eq('is_read', false)); S.refreshBadgesSoon(); S.render({ silent: true }); });

  /* ---------- help ---------- */
  const FAQ = [
    ['How do I place an order?', 'Open a business, add products with the + button, then open your cart and tap Place order. The shop is notified straight away.'],
    ['How does pickup work?', 'SORTED orders are self-pickup. When your order is ready you get a notification. Go to the shop, tell them your 4-digit pickup code (shown on your order), and they confirm it to complete the order. Payment is made to the shop.'],
    ['Can I cancel an order?', 'Yes — within 2 minutes of placing it, as long as the shop has not started preparing it. After that, please call the shop.'],
    ['How do service bookings work?', 'Pick a provider, choose a day and time, describe what you need and send the request. The provider accepts or declines, and you are notified. You can track and cancel bookings from the Orders tab.'],
    ['I run a business. How do I sell here?', 'Create a Seller account (or use “Become a seller” in your profile), add your business, then list your products. Incoming orders appear in your Orders tab in real time.']
  ];
  S.route('/help', { mode: 'any', tab: 'profile', title: 'Help', render(c) {
    const ph = S.cfg.SUPPORT_PHONE, em = S.cfg.SUPPORT_EMAIL;
    c.paint(S.topbar({ title: 'Help and support' }) + '<div class="pad"><div class="stack">' + FAQ.map((f) => '<details class="faq"><summary>' + esc(f[0]) + S.icon('chevD', 'sm') + '</summary><p class="small mt-8" style="color:var(--ink-2)">' + esc(f[1]) + '</p></details>').join('') + '</div>' +
      '<div class="card flat mt-16"><div class="bold">Still need help?</div>' + (ph || em ? '<div class="row gap-8 mt-12 wrap">' + (ph ? '<a class="btn btn-sm" href="tel:+91' + esc(ph) + '">' + S.icon('phone', 'sm') + ' Call us</a><a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href="https://wa.me/91' + esc(ph) + '">' + S.icon('chat', 'sm') + ' WhatsApp</a>' : '') + (em ? '<a class="btn btn-soft btn-sm" href="mailto:' + esc(em) + '">' + S.icon('mail', 'sm') + ' Email</a>' : '') + '</div>' : '<p class="small muted mt-4">For order problems, call the shop directly from your order page.</p>') + '</div></div>');
  } });
})();
