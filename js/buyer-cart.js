/* SORTED · buyer: cart (one per business), review, place order */
(function () {
  const esc = S.esc;
  let CT = null; // {prods:{id:product}, biz:{id:business}, notes:{bizId:text}, focus}

  const groupsNow = () => {
    const g = {};
    S.cart.items.forEach((v, pid) => { if (CT.prods[pid]) (g[v.business_id] = g[v.business_id] || []).push({ p: CT.prods[pid], qty: v.qty }); });
    return g;
  };
  const lineHtml = (l) => {
    const p = l.p, bad = !p.is_available || p.stock_quantity < 1, over = !bad && l.qty > p.stock_quantity;
    return '<div class="cart-line"><button class="thumb" data-go="/product/' + p.id + '">' + (p.image_url ? S.img(p.image_url, p.name) : S.icon('image')) + '</button>' +
      '<div class="grow"><div class="semi clamp2 small">' + esc(p.name) + '</div><div class="xs muted">' + S.money(p.price) + ' / ' + esc(p.unit) + '</div>' +
      (bad ? '<div class="xs red semi">No longer available</div>' : over ? '<div class="xs red semi">Only ' + p.stock_quantity + ' left</div>' : '<div class="semi small mt-4">' + S.money(p.price * l.qty) + '</div>') + '</div>' +
      (bad ? '<button class="btn btn-danger btn-sm" data-act="cart-del" data-id="' + p.id + '">Remove</button>' : '<div class="qctl" data-pid="' + p.id + '">' + S.qtyHtml(p.id, l.qty) + '</div>') + '</div>';
  };
  const paintCart = (c) => {
    const g = groupsNow(), ids = Object.keys(g).sort((a, b) => (b === CT.focus) - (a === CT.focus));
    if (!ids.length) return c.paint(S.topbar({ title: 'Your cart' }) + S.empty('cart', 'Your cart is empty', 'Browse nearby businesses and add something you like.', '<button class="btn mt-8" data-go="/categories">Start shopping</button>'));
    c.paint(S.topbar({ title: 'Your cart' }) + '<div class="pad stack" style="gap:16px">' + ids.map((bid) => {
      const b = CT.biz[bid] || { name: 'Business' }, lines = g[bid], total = lines.reduce((s, l) => s + l.p.price * l.qty, 0), n = lines.reduce((s, l) => s + l.qty, 0);
      const blocked = lines.some((l) => !l.p.is_available || l.p.stock_quantity < 1 || l.qty > l.p.stock_quantity) || b.is_active === false;
      return '<section class="card" data-bid="' + bid + '"><button class="row" style="text-align:left;width:100%" data-go="/store/' + bid + '">' + S.logoSq(b) + '<div class="grow"><div class="bold truncate">' + esc(b.name) + '</div><div class="xs muted">' + S.plural(n, 'item') + ' · self-pickup</div></div>' + S.icon('chevR', 'chev') + '</button>' +
        '<div class="mt-8">' + lines.map(lineHtml).join('') + '</div>' +
        (blocked ? '<div class="notice bad mt-8">' + S.icon('alert') + '<span>Some items are unavailable or low on stock. Update your cart to continue.</span></div>' : '') +
        '<div class="field mt-12" style="margin-bottom:8px"><label for="note-' + bid + '">Note for the shop (optional)</label><textarea class="textarea" style="min-height:64px" id="note-' + bid + '" data-bid="' + bid + '" maxlength="300" placeholder="e.g. Please pack separately">' + esc(CT.notes[bid] || '') + '</textarea></div>' +
        '<div class="sum-row"><span class="muted">Subtotal</span><span>' + S.money(total) + '</span></div><div class="sum-row"><span class="muted">Pickup</span><span class="green semi">Free</span></div><div class="sum-row total"><span>Total</span><span>' + S.money(total) + '</span></div>' +
        '<div class="notice info mt-8">' + S.icon('pin') + '<span>Collect from <b>' + esc(b.name) + '</b>' + (b.locality ? ', ' + esc(b.locality) : '') + '. Pay the shop when you pick up.</span></div>' +
        '<button class="btn btn-block mt-12 ' + (blocked ? 'disabled' : '') + '" data-act="checkout" data-biz="' + bid + '">Place order · ' + S.money(total) + '</button></section>';
    }).join('') + '</div>');
  };

  S.route('/cart', { mode: 'buyer', tab: '', title: 'Cart', async render(c) {
    c.skeleton(S.topbar({ title: 'Your cart' }) + S.skelList(3, 140));
    await S.cartLoad();
    const ids = [...S.cart.items.keys()];
    const prods = ids.length ? await S.select('products', { in: { id: ids } }) : [];
    await S.withImages(prods); S.regProducts(prods);
    const biz = await S.bizMap(prods.map((p) => p.business_id));
    if (!c.alive()) return;
    CT = { prods: Object.fromEntries(prods.map((p) => [p.id, p])), biz, notes: {}, focus: c.q.b || '' };
    // drop cart rows whose product no longer exists
    ids.filter((id) => !CT.prods[id]).forEach((id) => S.cart.items.delete(id));
    CT.c = c; paintCart(c);
  } });
  S.on('cart-ui', () => { if (CT && CT.c && S.curPath && S.curPath.indexOf('/cart') === 0 && CT.c.alive()) { S.$$('#view textarea[data-bid]').forEach((t) => { CT.notes[t.dataset.bid] = t.value; }); paintCart(CT.c); } });
  S.act('cart-del', (el) => S.cartSet(CT.prods[el.dataset.id] || S.reg.get(el.dataset.id), 0));

  const askPhone = () => new Promise((resolve) => {
    let done = false;
    const sh = S.openSheet('<h2>Add your mobile number</h2><p class="muted small">The shop uses it to reach you about your order.</p><form novalidate class="mt-12"><div class="field"><label>Mobile number</label><div class="input-group"><span class="pre">+91</span><input class="input" name="mobile" type="tel" inputmode="numeric" maxlength="10" placeholder="98765 43210" autofocus></div></div><div class="actions"><button type="button" class="btn btn-soft" data-s="no">Cancel</button><button class="btn" type="submit">Save and continue</button></div></form>', {
      onClose: () => { if (!done) { done = true; resolve(false); } },
      onMount: (el) => {
        const f = el.querySelector('form');
        el.querySelector('[data-s=no]').onclick = () => { done = true; S.closeSheet(sh, () => resolve(false)); };
        f.addEventListener('submit', async (e) => {
          e.preventDefault(); const d = S.validate(f, { mobile: [S.V.phone] }); if (!d) return;
          try { await S.busy(S.submitBtn(f), async () => { S.state.profile = Object.assign(S.state.profile, await S.update('users', { phone: d.mobile }, { id: S.state.user.id })); }); done = true; S.closeSheet(sh, () => resolve(true)); } catch (err) { S.fail(err); }
        });
      }
    });
  });

  S.askPhone = askPhone;
  S.act('checkout', async (el) => {
    const bid = el.dataset.biz, g = groupsNow()[bid]; if (!g) return;
    const note = ((S.$('#note-' + bid) || {}).value || '').trim(), total = g.reduce((s, l) => s + l.p.price * l.qty, 0), b = CT.biz[bid] || {};
    if (!S.state.profile.phone && !(await askPhone())) return;
    const ok = await S.confirm({ title: 'Place this order?', text: S.money(total) + ' for ' + S.plural(g.reduce((s, l) => s + l.qty, 0), 'item') + ' from ' + (b.name || 'the shop') + '. You collect it from the shop and pay there. You can cancel within 2 minutes.', ok: 'Place order' });
    if (!ok) return;
    const btn = S.$('[data-act=checkout][data-biz="' + bid + '"]');
    await S.busy(btn, async () => {
      try {
        const order = await S.rpc('place_order', { p_business_id: bid, p_items: g.map((l) => ({ product_id: l.p.id, quantity: l.qty })), p_note: note || null });
        g.forEach((l) => S.cart.items.delete(l.p.id)); S.emit('cart'); S.refreshBadgesSoon();
        S.go('/order/' + order.id + '?new=1', { replace: true });
      } catch (e) { S.fail(e); S.render({ force: true }); }
    });
  });
})();
