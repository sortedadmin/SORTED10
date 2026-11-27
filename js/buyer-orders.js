/* SORTED · buyer: orders + bookings lists, order detail (pickup code, cancel, review), booking detail */
(function () {
  const esc = S.esc;
  const ACTIVE = ['pending', 'accepted', 'preparing', 'ready'];
  const HINT = { pending: (o) => 'Waiting for ' + o.business_name + ' to accept your order.', accepted: (o) => o.business_name + ' accepted your order. We will tell you when it is ready.', preparing: () => 'Your order is being prepared.', ready: () => 'Your order is ready! Show the pickup code at the shop.', completed: () => 'Order completed. Thanks for shopping local!', rejected: (o) => 'The shop could not accept this order.' + (o.rejection_reason ? ' Reason: ' + o.rejection_reason : ''), cancelled: (o) => 'This order was cancelled' + (o.cancelled_by === 'buyer' ? ' by you.' : ' by the shop.') + (o.cancel_reason ? ' Reason: ' + o.cancel_reason : '') };

  const leftText = (until) => { const left = Math.max(0, Math.round((until - Date.now()) / 1000)); return Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); };

  S.orderTimeline = (o) => {
    const rows = [['Order placed', o.created_at], ['Accepted', o.accepted_at], ['Preparing', o.preparing_at], ['Ready for pickup', o.ready_at], ['Completed', o.completed_at]];
    const closed = o.status === 'rejected' || o.status === 'cancelled', shown = closed ? rows.filter((r) => r[1]) : rows, last = shown.reduce((a, r, i) => (r[1] ? i : a), -1);
    return '<div class="timeline">' + shown.map((r, i) => '<div class="st ' + (r[1] ? 'done' : '') + ' ' + (!closed && i === last && o.status !== 'completed' ? 'now' : '') + '"><div class="pt">' + (r[1] ? S.icon('check') : '') + '</div><div><div class="semi small">' + r[0] + '</div><small class="xs">' + (r[1] ? S.fmtDT(r[1]) : '') + '</small></div></div>').join('') +
      (closed ? '<div class="st bad"><div class="pt">' + S.icon('x') + '</div><div><div class="semi small">' + (o.status === 'rejected' ? 'Rejected by shop' : 'Cancelled by ' + (o.cancelled_by === 'buyer' ? 'customer' : 'shop')) + '</div><small class="xs">' + S.fmtDT(o.rejected_at || o.cancelled_at) + '</small></div></div>' : '') + '</div>';
  };
  S.itemsHtml = (items) => '<div>' + items.map((i) => '<div class="cart-line"><div class="thumb">' + (i.image_url ? S.img(i.image_url, i.product_name) : S.icon('image')) + '</div><div class="grow"><div class="semi small clamp2">' + esc(i.product_name) + '</div><div class="xs muted">' + S.money(i.unit_price) + ' / ' + esc(i.unit) + ' × ' + i.quantity + '</div></div><div class="semi small">' + S.money(i.line_total) + '</div></div>').join('') + '</div>';

  /* ---------- Orders tab ---------- */
  S.route('/orders', { mode: 'buyer', tab: 'orders', title: 'Orders', live: ['orders', 'bookings'], async render(c) {
    const tab = c.q.t || S.ls.get('otab', 'orders'), sub = c.q.s || 'active';
    c.skeleton(S.topbar({ title: 'My orders', back: false }) + S.skelList(4, 110));
    const head = S.topbar({ title: 'My orders', back: false, actions: S.cartBtn() }) + '<div class="pad" style="padding-bottom:0"><div class="seg"><button class="' + (tab === 'orders' ? 'on' : '') + '" data-act="o-tab" data-t="orders">' + S.icon('receipt', 'sm') + ' Orders</button><button class="' + (tab === 'bookings' ? 'on' : '') + '" data-act="o-tab" data-t="bookings">' + S.icon('calendar', 'sm') + ' Bookings</button></div></div>';
    const uid = S.state.user.id;
    if (tab === 'bookings') {
      const all = await S.select('service_bookings', { eq: { buyer_id: uid }, order: ['scheduled_at', false], limit: 100 });
      const live = all.filter((b) => b.status === 'pending' || b.status === 'accepted'), past = all.filter((b) => !(b.status === 'pending' || b.status === 'accepted')), list = sub === 'active' ? live : past;
      return c.paint(head + chips(sub, live.length, past.length, 'bookings') + '<div class="pad">' + (list.length ? '<div class="stack">' + list.map((b) => '<button class="ocard" data-go="/booking/' + b.id + '"><div class="row between"><div class="bold truncate">' + esc(b.service_title) + '</div>' + S.badge(b.status, 'booking') + '</div><div class="small muted truncate">' + esc(b.provider_name) + '</div><div class="row gap-8 mt-8">' + S.icon('calendar', 'sm green') + '<span class="small semi">' + S.fmtDay(b.scheduled_at) + ', ' + S.fmtTime(b.scheduled_at) + '</span></div><div class="xs muted mt-4">' + esc(b.booking_number) + '</div></button>').join('') + '</div>'
        : S.empty('calendar', sub === 'active' ? 'No upcoming bookings' : 'No past bookings', 'Book a plumber, tutor, electrician and more from local providers.', '<button class="btn mt-8" data-go="/categories?t=services">Browse services</button>')) + '</div>');
    }
    const all = await S.select('orders', { eq: { buyer_id: uid }, order: ['created_at', false], limit: 60 });
    const live = all.filter((o) => ACTIVE.includes(o.status)), past = all.filter((o) => !ACTIVE.includes(o.status)), list = sub === 'active' ? live : past;
    const items = list.length ? await S.select('order_items', { cols: 'order_id,product_name,quantity', in: { order_id: list.map((o) => o.id) } }) : [];
    if (!c.alive()) return;
    c.paint(head + chips(sub, live.length, past.length, 'orders') + '<div class="pad">' + (list.length ? '<div class="stack">' + list.map((o) => '<button class="ocard" data-go="/order/' + o.id + '"><div class="row between"><div class="bold truncate">' + esc(o.business_name) + '</div>' + S.badge(o.status) + '</div><div class="xs muted">' + esc(o.order_number) + ' · ' + S.fmtDT(o.created_at) + '</div>' +
      '<div class="small clamp2 mt-8" style="color:var(--ink-2)">' + esc(items.filter((i) => i.order_id === o.id).map((i) => i.product_name + ' × ' + i.quantity).join(', ')) + '</div><div class="row between mt-8"><b>' + S.money(o.total_amount) + '</b>' + (o.status === 'ready' ? '<span class="small green semi">Ready to collect</span>' : '') + '</div></button>').join('') + '</div>'
      : S.empty('receipt', sub === 'active' ? 'No active orders' : 'No past orders', 'Orders you place for pickup will show up here.', '<button class="btn mt-8" data-go="/categories">Start shopping</button>')) + '</div>');
  } });
  const chips = (sub, a, p, t) => '<div class="pad" style="padding-bottom:0"><div class="chips"><button class="chip ' + (sub === 'active' ? 'on' : '') + '" data-act="o-sub" data-s="active" data-t="' + t + '">Active <span class="n">' + a + '</span></button><button class="chip ' + (sub === 'past' ? 'on' : '') + '" data-act="o-sub" data-s="past" data-t="' + t + '">Past</button></div></div>';
  S.act('o-tab', (el) => { S.ls.set('otab', el.dataset.t); S.go('/orders?t=' + el.dataset.t, { replace: true }); });
  S.act('o-sub', (el) => S.go('/orders?t=' + el.dataset.t + '&s=' + el.dataset.s, { replace: true }));

  /* ---------- order detail ---------- */
  S.route('/order/:id', { mode: 'buyer', tab: 'orders', title: 'Order', live: ['orders'], async render(c) {
    c.skeleton(S.topbar({ title: 'Order' }) + S.skelList(3, 130));
    const id = c.params.id, o = await S.select('orders', { eq: { id }, one: true });
    if (!o) return c.paint(S.topbar({ title: 'Order' }) + S.empty('receipt', 'Order not found', 'It may belong to a different account.', '<button class="btn mt-8" data-go="/orders">My orders</button>'));
    const [items, sec, rev] = await Promise.all([S.select('order_items', { eq: { order_id: id } }), S.select('order_secrets', { eq: { order_id: id }, one: true }), o.status === 'completed' ? S.select('reviews', { eq: { order_id: id }, one: true }) : Promise.resolve(null)]);
    if (!c.alive()) return;
    const canCancel = ['pending', 'accepted'].includes(o.status) && Date.now() - new Date(o.created_at).getTime() < 120000, until = new Date(o.created_at).getTime() + 120000;
    c.paint(S.topbar({ title: o.order_number, back: true }) + '<div class="pad">' +
      (c.q.new ? '<div class="card flat center" style="background:var(--green-50)"><div class="empty" style="padding:6px 0"><div class="art" style="background:var(--green);color:var(--ink)">' + S.icon('check') + '</div><h2 class="h2">Order placed!</h2><p>' + esc(o.business_name) + ' has been notified. We will tell you as soon as they accept it.</p></div></div><div style="height:12px"></div>' : '') +
      '<div class="row between"><div class="grow"><div class="bold">' + esc(o.business_name) + '</div><div class="xs muted">Placed ' + S.fmtDT(o.created_at) + '</div></div>' + S.badge(o.status) + '</div>' +
      '<p class="small mt-8" style="color:var(--ink-2)">' + esc((HINT[o.status] || (() => ''))(o)) + '</p>' +
      (ACTIVE.includes(o.status) && sec ? '<div class="code-box mt-16"><div class="xs semi muted">YOUR PICKUP CODE</div><div class="code" aria-label="Pickup code ' + esc(sec.pickup_code.split('').join(' ')) + '">' + esc(sec.pickup_code) + '</div><div class="xs muted">Tell this code to the shop only when you collect your order.</div></div>' : '') +
      (canCancel ? '<button class="btn btn-danger btn-block mt-12" data-act="cancel-order" data-id="' + o.id + '">Cancel order · <span class="countdown" data-until="' + until + '">' + leftText(until) + '</span></button><p class="xs muted center mt-4">Orders can be cancelled within 2 minutes of placing them.</p>' : '') +
      '<h3 class="h3 mt-24">Progress</h3><div class="card mt-8">' + S.orderTimeline(o) + '</div>' +
      '<h3 class="h3 mt-24">Items</h3><div class="card mt-8" style="padding-top:4px">' + S.itemsHtml(items) + '<div class="sum-row total"><span>Total</span><span>' + S.money(o.total_amount) + '</span></div></div>' +
      (o.note ? '<div class="card flat mt-12 small"><b>Your note:</b> ' + esc(o.note) + '</div>' : '') +
      '<h3 class="h3 mt-24">Pickup from</h3><div class="card mt-8"><div class="bold">' + esc(o.business_name) + '</div><div class="small muted mt-4">' + esc(o.business_address || '') + '</div><div class="row gap-8 mt-12 wrap">' + S.callBtn(o.business_phone) + S.waBtn(o.business_phone, 'Hi, about my SORTED order ' + o.order_number) + (o.business_id ? '<button class="btn btn-soft btn-sm" data-go="/store/' + o.business_id + '">' + S.icon('store', 'sm') + ' View shop</button>' : '') + '</div><p class="xs muted mt-8">Payment is made to the shop when you collect.</p></div>' +
      (o.status === 'completed' ? '<div class="card mt-12">' + (rev ? '<div class="row between"><b>Your review</b><span class="stars">' + S.icon('star') + rev.rating + '</span></div>' + (rev.comment ? '<p class="small mt-4">' + esc(rev.comment) + '</p>' : '') : '<div class="row between"><div><b>How was your experience?</b><div class="xs muted">Rate ' + esc(o.business_name) + '</div></div><button class="btn btn-sm" data-act="review" data-kind="biz" data-target="' + (o.business_id || '') + '" data-ref="' + o.id + '" data-name="' + esc(o.business_name) + '">Rate</button></div>') + '</div>' : '') + '</div>');
  } });
  S.act('cancel-order', async (el) => {
    const reason = await S.askText({ title: 'Cancel this order?', text: 'The shop will be told. Items go back into stock.', label: 'Reason (optional)', ok: 'Cancel order', danger: true });
    if (reason === null) return;
    await S.busy(el, async () => { await S.rpc('cancel_order', { p_order_id: el.dataset.id, p_reason: reason || null }); S.ok('Order cancelled'); S.refreshBadgesSoon(); S.render({ silent: true }); });
  });
  setInterval(() => {
    S.$$('.countdown[data-until]').forEach((el) => {
      const until = Number(el.dataset.until);
      el.textContent = leftText(until);
      if (until - Date.now() < 500) { el.removeAttribute('data-until'); S.refresh(); }
    });
  }, 1000);

  /* ---------- reviews ---------- */
  S.act('review', (el) => {
    const d = el.dataset;
    S.openSheet('<h2>Rate ' + esc(d.name) + '</h2><p class="muted small">Your honest review helps neighbours choose.</p><form novalidate class="mt-12"><input type="hidden" name="rating" value="0"><div class="rate" role="radiogroup" aria-label="Rating">' + [1, 2, 3, 4, 5].map((n) => '<button type="button" data-act="rate" data-n="' + n + '" aria-label="' + n + ' star">' + S.icon('star') + '</button>').join('') + '</div><div class="field mt-12"><label>Comment (optional)</label><textarea class="textarea" name="comment" maxlength="500" placeholder="What did you like?"></textarea></div><div class="actions"><button class="btn" type="submit">Submit review</button></div></form>', {
      onMount: (sheet, sh) => {
        const f = sheet.querySelector('form');
        f.addEventListener('submit', async (e) => {
          e.preventDefault(); const rating = Number(f.elements.rating.value);
          if (!rating) { S.clearErrs(f); S.bad('Please pick a star rating'); return; }
          try {
            await S.busy(S.submitBtn(f), () => S.insert('reviews', Object.assign({ user_id: S.state.user.id, rating, comment: f.elements.comment.value.trim() || null }, d.kind === 'biz' ? { business_id: d.target, order_id: d.ref } : { service_id: d.target, booking_id: d.ref })));
            S.closeSheet(sh, () => { S.ok('Thanks for your review!'); S.render({ silent: true }); });
          } catch (err) { S.fail(err); }
        });
      }
    });
  });
  S.act('rate', (el) => {
    const f = el.closest('form'), n = Number(el.dataset.n); f.elements.rating.value = n;
    S.$$('.rate button', f).forEach((b, i) => b.classList.toggle('on', i < n));
  });

  /* ---------- booking detail ---------- */
  const BHINT = { pending: 'Waiting for the provider to confirm your request.', accepted: 'Confirmed! The provider will see you at the time below.', rejected: 'The provider could not take this booking.', cancelled: 'This booking was cancelled.', completed: 'This service is complete.' };
  S.bookingTimeline = (b) => {
    const rows = [['Requested', b.created_at], ['Confirmed', b.accepted_at], ['Completed', b.completed_at]], closed = b.status === 'rejected' || b.status === 'cancelled', shown = closed ? rows.filter((r) => r[1]) : rows, last = shown.reduce((a, r, i) => (r[1] ? i : a), -1);
    return '<div class="timeline">' + shown.map((r, i) => '<div class="st ' + (r[1] ? 'done' : '') + ' ' + (!closed && i === last && b.status !== 'completed' ? 'now' : '') + '"><div class="pt">' + (r[1] ? S.icon('check') : '') + '</div><div><div class="semi small">' + r[0] + '</div><small class="xs">' + (r[1] ? S.fmtDT(r[1]) : '') + '</small></div></div>').join('') +
      (closed ? '<div class="st bad"><div class="pt">' + S.icon('x') + '</div><div><div class="semi small">' + (b.status === 'rejected' ? 'Declined by provider' : 'Cancelled') + '</div><small class="xs">' + S.fmtDT(b.rejected_at || b.cancelled_at) + '</small></div></div>' : '') + '</div>';
  };
  S.route('/booking/:id', { mode: 'buyer', tab: 'orders', title: 'Booking', live: ['bookings'], async render(c) {
    c.skeleton(S.topbar({ title: 'Booking' }) + S.skelList(3, 130));
    const id = c.params.id, b = await S.select('service_bookings', { eq: { id }, one: true });
    if (!b) return c.paint(S.topbar({ title: 'Booking' }) + S.empty('calendar', 'Booking not found', 'It may belong to a different account.', '<button class="btn mt-8" data-go="/orders?t=bookings">My bookings</button>'));
    const rev = b.status === 'completed' && b.service_id ? await S.select('reviews', { eq: { booking_id: id }, one: true }) : null;
    if (!c.alive()) return;
    const canCancel = ['pending', 'accepted'].includes(b.status) && new Date(b.scheduled_at) > new Date();
    c.paint(S.topbar({ title: b.booking_number }) + '<div class="pad"><div class="row between"><div class="grow"><div class="bold">' + esc(b.service_title) + '</div><div class="small muted">' + esc(b.provider_name) + '</div></div>' + S.badge(b.status, 'booking') + '</div>' +
      '<p class="small mt-8" style="color:var(--ink-2)">' + esc(BHINT[b.status] || '') + (b.decline_reason ? ' Reason: ' + esc(b.decline_reason) : '') + (b.cancel_reason ? ' Reason: ' + esc(b.cancel_reason) : '') + '</p>' +
      '<div class="card mt-16"><div class="fact">' + S.icon('calendar') + '<span><b>' + S.fmtDay(b.scheduled_at) + '</b> at <b>' + S.fmtTime(b.scheduled_at) + '</b></span></div>' + (b.address ? '<div class="fact mt-8">' + S.icon('pin') + '<span>' + esc(b.address) + '</span></div>' : '') + '<div class="fact mt-8">' + S.icon('list') + '<span>' + esc(b.requirements) + '</span></div>' + (b.price_snapshot != null ? '<div class="fact mt-8">' + S.icon('tag') + '<span>' + esc(S.svcPrice({ price: b.price_snapshot, price_type: b.price_type })) + '</span></div>' : '') + '</div>' +
      '<div class="row gap-8 mt-12 wrap">' + S.callBtn(b.provider_phone) + S.waBtn(b.provider_phone, 'Hi, about my SORTED booking ' + b.booking_number) + (b.service_id ? '<button class="btn btn-soft btn-sm" data-go="/service/' + b.service_id + '">View service</button>' : '') + '</div>' +
      '<h3 class="h3 mt-24">Progress</h3><div class="card mt-8">' + S.bookingTimeline(b) + '</div>' +
      (canCancel ? '<button class="btn btn-danger btn-block mt-16" data-act="cancel-booking" data-id="' + b.id + '">Cancel booking</button>' : '') +
      (b.status === 'completed' && b.service_id ? '<div class="card mt-16">' + (rev ? '<div class="row between"><b>Your review</b><span class="stars">' + S.icon('star') + rev.rating + '</span></div>' + (rev.comment ? '<p class="small mt-4">' + esc(rev.comment) + '</p>' : '') : '<div class="row between"><div><b>How did it go?</b><div class="xs muted">Rate ' + esc(b.provider_name) + '</div></div><button class="btn btn-sm" data-act="review" data-kind="svc" data-target="' + b.service_id + '" data-ref="' + b.id + '" data-name="' + esc(b.provider_name) + '">Rate</button></div>') + '</div>' : '') + '</div>');
  } });
  S.act('cancel-booking', async (el) => {
    const reason = await S.askText({ title: 'Cancel this booking?', text: 'The provider will be told.', label: 'Reason (optional)', ok: 'Cancel booking', danger: true });
    if (reason === null) return;
    await S.busy(el, async () => { await S.rpc('set_booking_status', { p_booking_id: el.dataset.id, p_status: 'cancelled', p_reason: reason || null }); S.ok('Booking cancelled'); S.render({ silent: true }); });
  });
})();
