/* SORTED · seller: orders list, order detail, status updates, pickup-code verification */
(function () {
  const esc = S.esc;
  const TABS = [['new', 'New', ['pending']], ['accepted', 'Accepted', ['accepted']], ['preparing', 'Preparing', ['preparing']], ['ready', 'Ready for pickup', ['ready']], ['completed', 'Completed', ['completed']], ['closed', 'Rejected / Cancelled', ['rejected', 'cancelled']]];
  const DONE = { accepted: 'Order accepted', rejected: 'Order rejected', preparing: 'Marked as preparing', ready: 'Marked ready for pickup', cancelled: 'Order cancelled' };
  const NEXT = { accepted: ['preparing', 'Start preparing'], preparing: ['ready', 'Mark ready for pickup'] };

  /* one place for every status change; always re-reads the order afterwards so the screen is never stale */
  const setStatus = async (btn, id, status, reason) => {
    await S.busy(btn, async () => {
      try { await S.rpc('set_order_status', { p_order_id: id, p_status: status, p_reason: reason || null }); S.ok(DONE[status]); }
      catch (e) { S.fail(e); }
      S.refreshBadgesSoon(); S.render({ silent: true });
    });
  };
  const ask = (kind) => S.askText(kind === 'rejected'
    ? { title: 'Reject this order?', text: 'The customer will be told and the items go back into stock.', label: 'Reason (optional)', placeholder: 'e.g. Item just went out of stock', ok: 'Reject order', danger: true }
    : { title: 'Cancel this order?', text: 'The customer will be told and the items go back into stock.', label: 'Reason (optional)', placeholder: 'e.g. Shop closed early today', ok: 'Cancel order', danger: true });
  S.act('o-accept', (el) => setStatus(el, el.dataset.id, 'accepted'));
  S.act('o-next', (el) => setStatus(el, el.dataset.id, el.dataset.to));
  S.act('o-reject', async (el) => { const r = await ask('rejected'); if (r !== null) await setStatus(el, el.dataset.id, 'rejected', r); });
  S.act('o-cancel', async (el) => { const r = await ask('cancelled'); if (r !== null) await setStatus(el, el.dataset.id, 'cancelled', r); });

  /* ---------- list ---------- */
  const quick = (o) => o.status === 'pending' ? '<div class="act-row"><button class="btn btn-soft btn-sm" data-act="o-reject" data-id="' + o.id + '">Reject</button><button class="btn btn-sm" data-act="o-accept" data-id="' + o.id + '">Accept order</button></div>'
    : NEXT[o.status] ? '<div class="act-row"><button class="btn btn-sm" data-act="o-next" data-id="' + o.id + '" data-to="' + NEXT[o.status][0] + '">' + NEXT[o.status][1] + '</button></div>'
    : o.status === 'ready' ? '<div class="act-row"><button class="btn btn-sm" data-go="/s/order/' + o.id + '">Customer here? Enter code</button></div>' : '';
  const card = (o, items) => '<div class="ocard"><button style="width:100%;text-align:left" data-go="/s/order/' + o.id + '"><div class="row between"><div class="bold truncate">' + esc(o.buyer_name) + '</div>' + S.badge(o.status) + '</div><div class="xs muted">' + esc(o.order_number) + ' · ' + S.timeAgo(o.created_at) + '</div>' +
    '<div class="small clamp2 mt-8" style="color:var(--ink-2)">' + esc(items.filter((i) => i.order_id === o.id).map((i) => i.product_name + ' × ' + i.quantity).join(', ')) + '</div><div class="row between mt-8"><b>' + S.money(o.total_amount) + '</b><span class="xs muted">' + S.plural(o.item_count, 'item') + '</span></div></button>' + quick(o) + '</div>';

  S.route('/s/orders', { mode: 'seller', tab: 'orders', title: 'Orders', live: ['orders'], async render(c) {
    c.skeleton(S.topbar({ title: 'Orders', back: false }) + S.skelList(4, 120));
    const biz = await S.myBiz(), cur = biz.some((b) => b.id === S.ls.get('sbiz')) ? S.ls.get('sbiz') : '';
    const all = await S.select('orders', { eq: Object.assign({ seller_id: S.state.user.id }, cur ? { business_id: cur } : {}), order: ['created_at', false], limit: 200 });
    const cnt = (t) => all.filter((o) => t[2].includes(o.status)).length;
    let key = c.q.t; if (!TABS.some((t) => t[0] === key)) key = (TABS.slice(0, 4).find((t) => cnt(t)) || TABS[0])[0];
    const tab = TABS.find((t) => t[0] === key), list = all.filter((o) => tab[2].includes(o.status));
    const items = list.length ? await S.select('order_items', { cols: 'order_id,product_name,quantity', in: { order_id: list.map((o) => o.id) } }) : [];
    if (!c.alive()) return;
    c.paint(S.topbar({ title: 'Orders', back: false }) + (biz.length > 1 ? '<div class="pad" style="padding-bottom:0">' + S.bizPicker(biz, cur, 'ord-biz') + '</div>' : '') +
      '<div class="otabs">' + TABS.map((t) => '<button class="chip ' + (t[0] === key ? 'on' : '') + '" data-act="o-tabsel" data-t="' + t[0] + '">' + t[1] + (cnt(t) ? '<span class="n">' + cnt(t) + '</span>' : '') + '</button>').join('') + '</div>' +
      '<div class="pad">' + (list.length ? '<div class="stack">' + list.map((o) => card(o, items)).join('') + '</div>'
        : S.empty('receipt', key === 'new' ? 'No new orders' : 'Nothing here', key === 'new' ? 'New orders appear here the moment a customer places one. Keep the app open to hear about them.' : 'Orders in this stage will show up here.')) + '</div>');
  } });
  S.chg('ord-biz', (el) => { S.ls.set('sbiz', el.value); S.render({ silent: true }); });
  S.act('o-tabsel', (el) => S.go('/s/orders?t=' + el.dataset.t, { replace: true }));

  /* ---------- detail ---------- */
  const HINT = {
    pending: 'A customer is waiting. Accept to confirm you can fill this order.', accepted: 'Accepted. Start preparing when you are ready.', preparing: 'Being prepared. Mark it ready when it can be collected.',
    ready: 'Waiting for the customer. They will show you a 4-digit code when they arrive.', completed: 'Completed. The customer collected this order.',
    rejected: 'You rejected this order.', cancelled: 'This order was cancelled.'
  };
  S.route('/s/order/:id', { mode: 'seller', tab: 'orders', title: 'Order', live: ['orders'], async render(c) {
    c.skeleton(S.topbar({ title: 'Order', back: '/s/orders' }) + S.skelList(3, 130));
    const id = c.params.id, o = await S.select('orders', { eq: { id }, one: true });
    if (!o || o.seller_id !== S.state.user.id) return c.paint(S.topbar({ title: 'Order', back: '/s/orders' }) + S.empty('receipt', 'Order not found', 'It may belong to a different account.', '<button class="btn mt-8" data-go="/s/orders">All orders</button>'));
    const items = await S.select('order_items', { eq: { order_id: id } });
    if (!c.alive()) return;
    const by = o.status === 'cancelled' ? (o.cancelled_by === 'buyer' ? ' by the customer' : ' by you') : '', why = o.rejection_reason || o.cancel_reason;
    const actions = o.status === 'pending' ? '<div class="act-row"><button class="btn btn-soft" data-act="o-reject" data-id="' + o.id + '">Reject</button><button class="btn" data-act="o-accept" data-id="' + o.id + '">Accept order</button></div>'
      : NEXT[o.status] ? '<button class="btn btn-block mt-12" data-act="o-next" data-id="' + o.id + '" data-to="' + NEXT[o.status][0] + '">' + NEXT[o.status][1] + '</button><button class="btn btn-soft btn-block btn-sm mt-8" data-act="o-cancel" data-id="' + o.id + '">Cancel this order</button>' : '';
    const verify = o.status === 'ready' ? '<div class="card mt-16" style="border:1.5px solid var(--green-ink)"><h3 class="h3">Customer here to collect?</h3><p class="small muted mt-4">Ask for their 4-digit pickup code and enter it below to complete the order.</p>' +
      '<form data-form="pickup" novalidate class="mt-12"><input type="hidden" name="id" value="' + o.id + '"><div class="field" style="margin-bottom:12px"><input class="input pin-input" name="code" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="••••" aria-label="4-digit pickup code"></div><button class="btn btn-block" type="submit">Verify and complete</button></form>' +
      '<button class="btn btn-soft btn-block btn-sm mt-8" data-act="o-cancel" data-id="' + o.id + '">Cancel this order</button></div>' : '';
    c.paint(S.topbar({ title: o.order_number, back: '/s/orders' }) + '<div class="pad">' +
      '<div class="row between"><div class="grow"><div class="bold">' + esc(o.buyer_name) + '</div><div class="xs muted">Placed ' + S.fmtDT(o.created_at) + '</div></div>' + S.badge(o.status) + '</div>' +
      '<p class="small mt-8" style="color:var(--ink-2)">' + esc(HINT[o.status] || '') + esc(o.status === 'cancelled' ? ' Cancelled' + by + '.' : '') + (why ? ' Reason: ' + esc(why) : '') + '</p>' + actions + verify +
      '<h3 class="h3 mt-24">Customer</h3><div class="card mt-8"><div class="semi">' + esc(o.buyer_name) + '</div>' + (o.buyer_phone ? '<div class="small muted">+91 ' + esc(o.buyer_phone) + '</div>' : '') + '<div class="row gap-8 mt-12 wrap">' + S.callBtn(o.buyer_phone) + S.waBtn(o.buyer_phone, 'Hi, about your SORTED order ' + o.order_number) + '</div></div>' +
      '<h3 class="h3 mt-24">Items</h3><div class="card mt-8" style="padding-top:4px">' + S.itemsHtml(items) + '<div class="sum-row total"><span>Total to collect</span><span>' + S.money(o.total_amount) + '</span></div></div>' +
      (o.note ? '<div class="card flat mt-12 small"><b>Customer note:</b> ' + esc(o.note) + '</div>' : '') +
      '<h3 class="h3 mt-24">Progress</h3><div class="card mt-8">' + S.orderTimeline(o) + '</div>' +
      '<p class="xs muted mt-16">Self-pickup only. The customer pays you directly when they collect.</p></div>');
  } });

  /* ---------- pickup code ---------- */
  S.sub('pickup', async (f) => {
    const d = S.validate(f, { code: [(v) => (/^\d{4}$/.test(v) ? null : 'Enter the 4-digit pickup code')] }); if (!d) return;
    await S.busy(S.submitBtn(f), async () => {
      try {
        const r = await S.rpc('verify_pickup_code', { p_order_id: d.id, p_code: d.code });
        if (r && r.ok) { S.ok('Order completed. Well done!'); S.refreshBadgesSoon(); S.render({ silent: true }); return; }
        f.elements.code.value = '';
        const left = r && typeof r.attempts_left === 'number' ? r.attempts_left : 0;
        S.setErr(f, 'code', left > 0 ? 'Wrong code. ' + S.plural(left, 'attempt') + ' left.' : 'Too many wrong codes. Try again in 10 minutes.');
      } catch (e) { S.fail(e); S.render({ silent: true }); }
    });
  });
})();
