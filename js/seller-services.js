/* SORTED · seller: service listings (CRUD) and incoming bookings */
(function () {
  const esc = S.esc, V = S.V, hhmm = (t) => String(t || '').slice(0, 5);
  const PT = [['fixed', 'Fixed price'], ['per_hour', 'Per hour'], ['per_day', 'Per day'], ['per_visit', 'Per visit'], ['starting_at', 'Starting at'], ['consultation', 'Consultation fee']];
  const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
  let SF = null;

  /* ---------- my services ---------- */
  S.route('/s/services', { mode: 'seller', tab: 'profile', title: 'My services', live: ['bookings'], async render(c) {
    c.skeleton(S.topbar({ title: 'My services', back: '/s/profile' }) + S.skelList(3, 120));
    const uid = S.state.user.id;
    const [list, cats, pend] = await Promise.all([S.select('services', { eq: { provider_id: uid }, order: ['created_at', false] }), S.loadSvcCats(), S.select('service_bookings', { cols: 'id', eq: { provider_id: uid, status: 'pending' }, limit: 99 })]);
    if (!c.alive()) return;
    c.paint(S.topbar({ title: 'My services', back: '/s/profile', actions: '<button class="btn btn-sm" data-go="/s/service/new">' + S.icon('plus', 'sm') + ' Add</button>' }) + '<div class="pad">' +
      '<button class="card row" style="width:100%;text-align:left" data-go="/s/bookings"><div class="lead" style="width:44px;height:44px;border-radius:14px;background:var(--green-50);color:var(--green-ink);display:grid;place-items:center">' + S.icon('calendar') + '</div><div class="grow"><div class="semi">Service bookings</div><div class="xs muted">' + (pend.length ? pend.length + ' waiting for your reply' : 'See requests and upcoming jobs') + '</div></div>' + S.icon('chevR', 'chev') + '</button>' +
      (list.length ? '<div class="stack mt-16" style="gap:12px">' + list.map((s) => { const cat = cats.find((k) => k.id === s.category_id);
        return '<div class="card"><div class="row"><div class="avatar" style="width:52px;height:52px;border-radius:16px">' + (s.photo_url ? S.img(s.photo_url, s.provider_name) : esc(S.initials(s.provider_name))) + '</div><div class="grow"><div class="bold truncate">' + esc(s.title) + '</div><div class="xs muted truncate">' + esc(cat ? cat.name : '') + ' · ' + esc(S.svcPrice(s)) + '</div>' + S.stars(s.avg_rating, s.rating_count) + '</div></div>' +
          '<div class="fact mt-8">' + S.icon('clock') + '<span class="small">' + esc(S.availText(s)) + '</span></div>' +
          '<div class="row between mt-12"><label class="row gap-8 semi small"><span class="switch"><input type="checkbox" data-chg="svc-avail" data-id="' + s.id + '" ' + (s.is_available ? 'checked' : '') + '><i></i></span>' + (s.is_available ? 'Taking bookings' : 'Not taking bookings') + '</label>' + (s.is_active ? '' : '<span class="badge">Hidden</span>') + '</div>' +
          '<div class="act-row"><button class="btn btn-sm" data-go="/s/service/' + s.id + '/edit">' + S.icon('edit', 'sm') + ' Edit listing</button></div></div>'; }).join('') + '</div>'
        : S.empty('tool', 'Offer your skills nearby', 'List a service such as plumbing, tutoring or repairs. Customers book a time slot and you confirm.', '<button class="btn mt-8" data-go="/s/service/new">' + S.icon('plus') + ' Add a service</button>')) + '</div>');
  } });
  S.chg('svc-avail', async (el) => {
    const on = el.checked; el.disabled = true;
    try { await S.update('services', { is_available: on }, { id: el.dataset.id }); S.ok(on ? 'You are now taking bookings' : 'Bookings paused for this service'); S.render({ silent: true }); }
    catch (e) { el.checked = !on; S.fail(e); } finally { el.disabled = false; }
  });

  /* ---------- service form ---------- */
  const formHtml = (s, cats, cities) => {
    const days = new Set(s.available_days || [1, 2, 3, 4, 5, 6]), prof = S.state.profile;
    return '<form class="pad" data-form="service" novalidate><input type="hidden" name="photo_url" value="' + esc(s.photo_url || '') + '">' +
      '<div class="row" style="margin-bottom:16px;gap:16px"><button type="button" class="avatar" id="svc-photo" data-act="svc-photo" aria-label="Add photo" style="width:84px;height:84px;font-size:26px;border-radius:24px;border:1.5px dashed #B4BAC1;color:var(--ink-3)">' + (s.photo_url ? S.img(s.photo_url, '') : S.icon('camera')) + '</button><div class="grow small muted">Add a clear photo of you or your work. It shows on your listing.</div></div>' +
      '<div class="field"><label>Service category</label><select class="select" name="category_id"><option value="">Choose a category</option>' + cats.map((k) => '<option value="' + k.id + '" ' + (k.id === s.category_id ? 'selected' : '') + '>' + esc(k.name) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Listing title</label><input class="input" name="title" maxlength="100" value="' + esc(s.title || '') + '" placeholder="e.g. Home plumbing and repairs"></div>' +
      '<div class="field"><label>Your name or business name</label><input class="input" name="provider_name" maxlength="80" value="' + esc(s.provider_name || (prof && prof.full_name) || '') + '"></div>' +
      '<div class="field"><label>Describe your service</label><textarea class="textarea" name="description" maxlength="1500" placeholder="What you do, your experience, what customers can expect">' + esc(s.description || '') + '</textarea></div>' +
      '<div class="field"><label>Service area</label><input class="input" name="service_area" maxlength="200" value="' + esc(s.service_area || '') + '" placeholder="e.g. Kendujhar town and nearby villages"></div>' +
      '<div class="row2"><div class="field"><label>Price (₹)</label><input class="input" name="price" type="number" inputmode="decimal" min="0" step="0.01" value="' + (s.price == null ? '' : s.price) + '"></div><div class="field"><label>Charged</label><select class="select" name="price_type">' + PT.map((x) => '<option value="' + x[0] + '" ' + (x[0] === (s.price_type || 'fixed') ? 'selected' : '') + '>' + x[1] + '</option>').join('') + '</select></div></div>' +
      '<div class="label">Days you work</div><div class="days-pick mt-8" id="svc-days" style="margin-bottom:14px">' + DAYS.map((d) => '<button type="button" class="' + (days.has(d[0]) ? 'on' : '') + '" data-act="svc-day" data-d="' + d[0] + '" aria-pressed="' + days.has(d[0]) + '">' + d[1] + '</button>').join('') + '</div>' +
      '<div class="row2"><div class="field"><label>Available from</label><input class="input" type="time" name="available_from" value="' + esc(hhmm(s.available_from) || '09:00') + '"></div><div class="field"><label>Available until</label><input class="input" type="time" name="available_to" value="' + esc(hhmm(s.available_to) || '18:00') + '"></div></div>' +
      '<div class="field"><label>Contact phone</label><div class="input-group"><span class="pre">+91</span><input class="input" name="contact_phone" type="tel" inputmode="numeric" maxlength="10" value="' + esc(s.contact_phone || (prof && prof.phone) || '') + '"></div></div>' +
      '<div class="field"><label>City</label><select class="select" name="city_id">' + cities.map((x) => '<option value="' + x.id + '" ' + (x.id === (s.city_id || S.cityId()) ? 'selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></div>' +
      '<label class="row between" style="margin-bottom:12px"><span><span class="semi">Taking bookings</span><span class="xs muted" style="display:block">Turn off when you are fully booked</span></span><span class="switch"><input type="checkbox" name="is_available" ' + (s.is_available === false ? '' : 'checked') + '><i></i></span></label>' +
      '<label class="row between" style="margin-bottom:18px"><span><span class="semi">Show in listings</span><span class="xs muted" style="display:block">Hide the listing without deleting it</span></span><span class="switch"><input type="checkbox" name="is_active" ' + (s.is_active === false ? '' : 'checked') + '><i></i></span></label>' +
      '<button class="btn btn-block" type="submit">' + (s.id ? 'Save changes' : 'Publish listing') + '</button></form>';
  };
  const serviceScreen = async (c, id) => {
    c.skeleton(S.topbar({ title: id ? 'Edit service' : 'Add service' }) + S.skelList(4, 90));
    const [cats, s] = await Promise.all([S.loadSvcCats(), id ? S.select('services', { eq: { id, provider_id: S.state.user.id }, one: true }) : Promise.resolve({})]);
    if (!c.alive()) return;
    if (!s) return c.paint(S.topbar({ title: 'Service', back: '/s/services' }) + S.empty('tool', 'Service not found', '', '<button class="btn mt-8" data-go="/s/services">My services</button>'));
    SF = { id, orig: s };
    c.paint(S.topbar({ title: id ? 'Edit service' : 'Add service', back: '/s/services', actions: id ? '<button class="ibtn" data-act="svc-del" aria-label="Delete service">' + S.icon('trash') + '</button>' : '' }) + formHtml(s, cats, S.state.cities));
  };
  S.route('/s/service/new', { mode: 'seller', tab: 'profile', nav: false, title: 'Add service', render: (c) => serviceScreen(c, null) });
  S.route('/s/service/:id/edit', { mode: 'seller', tab: 'profile', nav: false, title: 'Edit service', render: (c) => serviceScreen(c, c.params.id) });
  S.act('svc-day', (el) => { const on = !el.classList.contains('on'); el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); });
  S.act('svc-photo', async (el) => {
    const [file] = await S.pickImages(false); if (!file) return;
    await S.busy(el, async () => { try { const up = await S.upload(file, 'service', 800); el.closest('form').elements.photo_url.value = up.url; el.innerHTML = S.img(up.url, ''); } catch (e) { S.fail(e); } });
  });
  S.sub('service', async (f) => {
    const d = S.validate(f, {
      category_id: [V.req('Category')], title: [V.req('Title'), V.min(3, 'Title'), V.max(100, 'Title')], provider_name: [V.req('Name'), V.min(2, 'Name'), V.max(80, 'Name')],
      description: [V.req('Description'), V.min(10, 'Description'), V.max(1500, 'Description')], service_area: [V.req('Service area'), V.min(2, 'Service area'), V.max(200, 'Service area')],
      price: [V.num('a price', 0, 10000000)], available_from: [V.req('Start time')], available_to: [V.req('End time'), (v, all) => (v > all.available_from ? null : 'End time must be after the start time')], contact_phone: [V.phone]
    });
    if (!d) return;
    const days = S.$$('#svc-days button.on', f).map((b) => Number(b.dataset.d)).sort();
    if (!days.length) return S.bad('Pick at least one working day');
    const row = { category_id: d.category_id, city_id: d.city_id, provider_name: d.provider_name, title: d.title, description: d.description, photo_url: d.photo_url || null, service_area: d.service_area, price: Math.round(Number(d.price) * 100) / 100, price_type: d.price_type, available_days: days, available_from: d.available_from, available_to: d.available_to, is_available: d.is_available, is_active: d.is_active, contact_phone: d.contact_phone };
    await S.busy(S.submitBtn(f), async () => {
      try {
        if (SF.id) await S.update('services', row, { id: SF.id }); else await S.insert('services', Object.assign({ provider_id: S.state.user.id }, row));
        if (SF.orig.photo_url && SF.orig.photo_url !== row.photo_url) S.removeFiles([S.pathFromUrl(SF.orig.photo_url)]);
        S.ok(SF.id ? 'Listing saved' : 'Listing published'); S.back('/s/services');
      } catch (e) { S.fail(e); }
    });
  });
  S.act('svc-del', async () => {
    if (!(await S.confirm({ title: 'Delete this listing?', text: 'Customers will no longer find it. Past bookings stay in your history.', ok: 'Delete listing', danger: true }))) return;
    await S.remove('services', { id: SF.id }); S.removeFiles([S.pathFromUrl(SF.orig.photo_url)]);
    S.ok('Listing deleted'); S.back('/s/services');
  });

  /* ---------- bookings ---------- */
  const BT = [['new', 'New requests', ['pending']], ['upcoming', 'Confirmed', ['accepted']], ['past', 'Past', ['completed', 'rejected', 'cancelled']]];
  const DONE = { accepted: 'Booking confirmed', rejected: 'Booking declined', completed: 'Marked as completed', cancelled: 'Booking cancelled' };
  const setStatus = async (btn, id, status, reason) => {
    await S.busy(btn, async () => {
      try { await S.rpc('set_booking_status', { p_booking_id: id, p_status: status, p_reason: reason || null }); S.ok(DONE[status]); } catch (e) { S.fail(e); }
      S.refreshBadgesSoon(); S.render({ silent: true });
    });
  };
  S.act('b-accept', (el) => setStatus(el, el.dataset.id, 'accepted'));
  S.act('b-done', async (el) => { if (await S.confirm({ title: 'Mark as completed?', text: 'The customer will be asked to rate your service.', ok: 'Mark completed' })) await setStatus(el, el.dataset.id, 'completed'); });
  S.act('b-reject', async (el) => { const r = await S.askText({ title: 'Decline this booking?', text: 'The customer will be told.', label: 'Reason (optional)', placeholder: 'e.g. I am not available at that time', ok: 'Decline', danger: true }); if (r !== null) await setStatus(el, el.dataset.id, 'rejected', r); });
  S.act('b-cancel', async (el) => { const r = await S.askText({ title: 'Cancel this booking?', text: 'The customer will be told.', label: 'Reason (optional)', placeholder: 'e.g. Emergency, please rebook', ok: 'Cancel booking', danger: true }); if (r !== null) await setStatus(el, el.dataset.id, 'cancelled', r); });
  const bquick = (b) => b.status === 'pending' ? '<div class="act-row"><button class="btn btn-soft btn-sm" data-act="b-reject" data-id="' + b.id + '">Decline</button><button class="btn btn-sm" data-act="b-accept" data-id="' + b.id + '">Confirm</button></div>'
    : b.status === 'accepted' ? '<div class="act-row"><button class="btn btn-sm" data-act="b-done" data-id="' + b.id + '">Mark completed</button></div>' : '';
  S.route('/s/bookings', { mode: 'seller', tab: 'profile', title: 'Service bookings', live: ['bookings'], async render(c) {
    c.skeleton(S.topbar({ title: 'Service bookings', back: '/s/services' }) + S.skelList(3, 120));
    const all = await S.select('service_bookings', { eq: { provider_id: S.state.user.id }, order: ['scheduled_at', false], limit: 200 });
    if (!c.alive()) return;
    const cnt = (t) => all.filter((b) => t[2].includes(b.status)).length;
    let key = c.q.t; if (!BT.some((t) => t[0] === key)) key = (BT.slice(0, 2).find((t) => cnt(t)) || BT[0])[0];
    const tab = BT.find((t) => t[0] === key), list = all.filter((b) => tab[2].includes(b.status));
    if (key !== 'past') list.reverse(); // soonest first for requests and confirmed jobs
    c.paint(S.topbar({ title: 'Service bookings', back: '/s/services' }) + '<div class="otabs">' + BT.map((t) => '<button class="chip ' + (t[0] === key ? 'on' : '') + '" data-act="b-tabsel" data-t="' + t[0] + '">' + t[1] + (cnt(t) && t[0] !== 'past' ? '<span class="n">' + cnt(t) + '</span>' : '') + '</button>').join('') + '</div><div class="pad">' +
      (list.length ? '<div class="stack">' + list.map((b) => '<div class="ocard"><button style="width:100%;text-align:left" data-go="/s/booking/' + b.id + '"><div class="row between"><div class="bold truncate">' + esc(b.service_title) + '</div>' + S.badge(b.status, 'booking') + '</div><div class="small muted truncate">' + esc(b.buyer_name) + '</div><div class="row gap-8 mt-8">' + S.icon('calendar', 'sm green') + '<span class="small semi">' + S.fmtDay(b.scheduled_at) + ', ' + S.fmtTime(b.scheduled_at) + '</span></div><div class="small clamp2 mt-4" style="color:var(--ink-2)">' + esc(b.requirements) + '</div></button>' + bquick(b) + '</div>').join('') + '</div>'
        : S.empty('calendar', key === 'new' ? 'No new requests' : 'Nothing here', key === 'new' ? 'When a customer books one of your services, the request shows up here.' : 'Bookings in this stage will show up here.')) + '</div>');
  } });
  S.act('b-tabsel', (el) => S.go('/s/bookings?t=' + el.dataset.t, { replace: true }));

  const HINT = { pending: 'A customer wants to book this service. Confirm or decline.', accepted: 'Confirmed. Mark it completed once the job is done.', rejected: 'You declined this booking.', cancelled: 'This booking was cancelled.', completed: 'Completed. The customer can now rate your service.' };
  S.route('/s/booking/:id', { mode: 'seller', tab: 'profile', title: 'Booking', live: ['bookings'], async render(c) {
    c.skeleton(S.topbar({ title: 'Booking', back: '/s/bookings' }) + S.skelList(3, 130));
    const b = await S.select('service_bookings', { eq: { id: c.params.id }, one: true });
    if (!b || b.provider_id !== S.state.user.id) return c.paint(S.topbar({ title: 'Booking', back: '/s/bookings' }) + S.empty('calendar', 'Booking not found', 'It may belong to a different account.', '<button class="btn mt-8" data-go="/s/bookings">All bookings</button>'));
    if (!c.alive()) return;
    const why = b.decline_reason || b.cancel_reason;
    const actions = b.status === 'pending' ? '<div class="act-row"><button class="btn btn-soft" data-act="b-reject" data-id="' + b.id + '">Decline</button><button class="btn" data-act="b-accept" data-id="' + b.id + '">Confirm booking</button></div>'
      : b.status === 'accepted' ? '<button class="btn btn-block mt-12" data-act="b-done" data-id="' + b.id + '">Mark completed</button><button class="btn btn-soft btn-block btn-sm mt-8" data-act="b-cancel" data-id="' + b.id + '">Cancel booking</button>' : '';
    c.paint(S.topbar({ title: b.booking_number, back: '/s/bookings' }) + '<div class="pad"><div class="row between"><div class="grow"><div class="bold">' + esc(b.service_title) + '</div><div class="small muted">Requested ' + S.fmtDT(b.created_at) + '</div></div>' + S.badge(b.status, 'booking') + '</div>' +
      '<p class="small mt-8" style="color:var(--ink-2)">' + esc(HINT[b.status] || '') + (why ? ' Reason: ' + esc(why) : '') + '</p>' +
      '<div class="bk-when mt-12">' + S.icon('calendar') + '<div><div class="bold">' + S.fmtDay(b.scheduled_at) + '</div><div class="small">' + S.fmtTime(b.scheduled_at) + ' · about ' + b.duration_minutes + ' min</div></div></div>' + actions +
      '<h3 class="h3 mt-24">Customer</h3><div class="card mt-8"><div class="semi">' + esc(b.buyer_name) + '</div>' + (b.buyer_phone ? '<div class="small muted">+91 ' + esc(b.buyer_phone) + '</div>' : '') + '<div class="row gap-8 mt-12 wrap">' + S.callBtn(b.buyer_phone) + S.waBtn(b.buyer_phone, 'Hi, about your SORTED booking ' + b.booking_number) + '</div></div>' +
      '<h3 class="h3 mt-24">Job details</h3><div class="card mt-8"><div class="fact">' + S.icon('list') + '<span style="white-space:pre-line">' + esc(b.requirements) + '</span></div>' + (b.address ? '<div class="fact mt-8">' + S.icon('pin') + '<span>' + esc(b.address) + '</span></div>' : '') + (b.price_snapshot != null ? '<div class="fact mt-8">' + S.icon('tag') + '<span>' + esc(S.svcPrice({ price: b.price_snapshot, price_type: b.price_type })) + ' · paid directly to you</span></div>' : '') + '</div>' +
      '<h3 class="h3 mt-24">Progress</h3><div class="card mt-8">' + S.bookingTimeline(b) + '</div></div>');
  } });
})();
