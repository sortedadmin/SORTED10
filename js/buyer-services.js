/* SORTED · buyer: services marketplace (list, provider profile, booking flow) */
(function () {
  const esc = S.esc, WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  S.daysText = (arr) => {
    const a = [...new Set(arr)].sort((x, y) => x - y); if (a.length === 7) return 'Every day';
    const runs = []; a.forEach((d) => { const r = runs[runs.length - 1]; if (r && d === r[1] + 1) r[1] = d; else runs.push([d, d]); });
    return runs.map(([s, e]) => (e - s >= 2 ? WD[s] + '–' + WD[e] : s === e ? WD[s] : WD[s] + ', ' + WD[e])).join(', ');
  };
  const hhmm = (t) => String(t).slice(0, 5);
  S.availText = (s) => S.daysText(s.available_days) + ' · ' + S.t12(hhmm(s.available_from)) + ' – ' + S.t12(hhmm(s.available_to));

  /* ---------- list by category ---------- */
  S.route('/services/:cat', { mode: 'buyer', tab: 'categories', title: 'Services', async render(c) {
    c.skeleton(S.topbar({ title: 'Services' }) + S.skelList(4, 92));
    const cats = await S.loadSvcCats(), cat = cats.find((k) => k.id === c.params.cat);
    if (!cat) return c.paint(S.topbar({ title: 'Services' }) + S.empty('tool', 'Service not found', '', '<button class="btn mt-8" data-go="/categories?t=services">All services</button>'));
    const city = S.cityId(), list = await S.select('services', { eq: Object.assign({ category_id: cat.id, is_active: true }, city ? { city_id: city } : {}), order: [['is_available', false], ['avg_rating', false], ['created_at', false]] });
    if (!c.alive()) return;
    c.paint(S.topbar({ title: cat.name, actions: S.cartBtn() }) + '<div class="pad"><div class="row gap-12" style="margin-bottom:16px"><div class="item" style="padding:0;width:auto;border:0"><div class="lead" style="width:48px;height:48px;border-radius:16px">' + S.icon(cat.icon) + '</div></div><div class="grow small muted">' + esc(cat.description || '') + '</div></div>' +
      (list.length ? '<div class="stack">' + list.map((s) => S.svcRow(s, cat.name)).join('') + '</div>' : S.empty(cat.icon, 'No ' + cat.name.toLowerCase() + ' listed yet', 'No providers in ' + (S.state.city ? S.state.city.name : 'your city') + ' have joined this category. Check back soon.', '<button class="btn btn-soft mt-8" data-go="/categories?t=services">All services</button>')) + '</div>');
  } });

  /* ---------- provider profile ---------- */
  S.route('/service/:id', { mode: 'buyer', tab: 'categories', title: 'Service', async render(c) {
    c.skeleton(S.topbar({ title: '' }) + S.skelList(3, 120));
    const id = c.params.id, s = await S.select('services', { eq: { id }, one: true });
    if (!s) return c.paint(S.topbar({ title: 'Service' }) + S.empty('tool', 'Service not found', 'It may have been removed.', '<button class="btn mt-8" data-go="/categories?t=services">All services</button>'));
    const [reviews, cats] = await Promise.all([S.select('reviews', { eq: { service_id: id }, order: ['created_at', false], limit: 20 }), S.loadSvcCats()]);
    if (!c.alive()) return;
    const cat = cats.find((k) => k.id === s.category_id), own = s.provider_id === S.state.user.id, can = s.is_active && s.is_available && !own;
    c.paint(S.topbar({ title: 'Service', actions: '<button class="ibtn" data-act="share" data-title="' + esc(s.title) + '" data-path="/service/' + s.id + '" aria-label="Share">' + S.icon('share') + '</button>' }) +
      '<div class="pad"><div class="row" style="gap:14px"><div class="avatar" style="width:72px;height:72px;font-size:24px;border-radius:22px">' + (s.photo_url ? S.img(s.photo_url, s.provider_name) : esc(S.initials(s.provider_name))) + '</div><div class="grow"><h1 class="h2">' + esc(s.provider_name) + '</h1><div class="small muted">' + esc(cat ? cat.name : '') + '</div><div class="mt-4">' + S.stars(s.avg_rating, s.rating_count) + '</div></div></div>' +
      '<h2 class="h3 mt-16">' + esc(s.title) + '</h2><p class="small mt-4" style="color:var(--ink-2);white-space:pre-line">' + esc(s.description) + '</p>' +
      '<div class="card mt-16"><div class="fact">' + S.icon('tag') + '<span><b>' + esc(S.svcPrice(s)) + '</b></span></div><div class="fact mt-8">' + S.icon('pin') + '<span>Service area: ' + esc(s.service_area) + '</span></div><div class="fact mt-8">' + S.icon('clock') + '<span>' + esc(S.availText(s)) + '</span></div><div class="fact mt-8">' + S.icon('phone') + '<span>+91 ' + esc(s.contact_phone) + '</span></div></div>' +
      '<div class="row gap-8 mt-12 wrap">' + S.callBtn(s.contact_phone) + S.waBtn(s.contact_phone, 'Hi ' + s.provider_name + ', I found your service on SORTED.') + '</div>' +
      (!s.is_available ? '<div class="notice bad mt-12">' + S.icon('alert') + '<span>This provider is not taking bookings right now.</span></div>' : '') +
      (own ? '<div class="notice info mt-12">' + S.icon('info') + '<span>This is your own listing.</span></div>' : '') +
      '<div class="sec-head mt-24"><h2 class="h3">Customer reviews</h2>' + S.stars(s.avg_rating, s.rating_count) + '</div>' +
      (reviews.length ? reviews.map((r) => '<div class="review"><div class="row between"><b class="small">' + esc(r.reviewer_name) + '</b><span class="xs muted">' + S.timeAgo(r.created_at) + '</span></div><span class="stars">' + S.icon('star') + r.rating + '</span>' + (r.comment ? '<p class="small mt-4">' + esc(r.comment) + '</p>' : '') + '</div>').join('') : '<p class="small muted">No reviews yet. Reviews appear after a booking is completed.</p>') + '</div>' +
      '<div style="height:84px"></div><div class="sticky-bar"><div class="grow"><div class="price" style="font-size:17px">' + esc(S.svcPrice(s)) + '</div><div class="xs muted">' + esc(S.daysText(s.available_days)) + '</div></div><button class="btn ' + (can ? '' : 'disabled') + '" data-go="/book/' + s.id + '">Book now</button></div>');
  } });

  /* ---------- booking flow ---------- */
  let BK = null;
  const ymdIST = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
  const slotsFor = (s) => {
    const [fh, fm] = hhmm(s.available_from).split(':').map(Number), [th, tm] = hhmm(s.available_to).split(':').map(Number), out = [];
    for (let m = fh * 60 + fm; m + 60 <= th * 60 + tm; m += 60) out.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
    return out;
  };
  const daysList = (s) => Array.from({ length: 14 }, (_, i) => {
    const base = new Date(ymdIST(new Date()) + 'T00:00:00+05:30'), d = new Date(base.getTime() + i * 86400000), dow = WD.indexOf(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(d));
    return { ymd: ymdIST(d), dow, ok: s.available_days.includes(dow), label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : WD[dow], date: d };
  });
  // a slot is off when it starts within 30 minutes (or has passed) or overlaps a confirmed booking
  const slotOff = (day, t) => {
    const start = new Date(day + 'T' + t + ':00+05:30').getTime(), end = start + 3600000;
    return start < Date.now() + 30 * 60000 || BK.taken.some((x) => { const a = new Date(x.start).getTime(); return start < a + x.minutes * 60000 && end > a; });
  };
  const slotsHtml = () => {
    const day = BK.day; if (!day) return '<p class="small muted">Pick a day first.</p>';
    const all = slotsFor(BK.s);
    return '<div class="slots">' + all.map((t) => '<button type="button" data-act="bk-slot" data-t="' + t + '" class="' + (BK.slot === t ? 'on' : '') + '" ' + (slotOff(day, t) ? 'disabled' : '') + '>' + S.t12(t) + '</button>').join('') + '</div>' +
      (all.every((t) => slotOff(day, t)) ? '<p class="small semi mt-8" style="color:var(--ink-2)">No free times left on this day. Please pick another day.</p>' : '');
  };
  S.route('/book/:id', { mode: 'buyer', tab: 'categories', title: 'Book service', async render(c) {
    c.skeleton(S.topbar({ title: 'Book service' }) + S.skelList(3, 120));
    const s = await S.select('services', { eq: { id: c.params.id }, one: true });
    if (!s || !s.is_active || !s.is_available || s.provider_id === S.state.user.id) return c.paint(S.topbar({ title: 'Book service' }) + S.empty('tool', 'Not available for booking', 'This service cannot be booked right now.', '<button class="btn mt-8" data-go="/categories?t=services">Browse services</button>'));
    const days = daysList(s);
    const [taken, addr] = await Promise.all([S.rpc('service_taken_slots', { p_service_id: s.id, p_from: new Date().toISOString(), p_to: new Date(Date.now() + 15 * 86400000).toISOString() }), S.select('addresses', { eq: { is_default: true }, one: true })]);
    if (!c.alive()) return;
    BK = { s, days, taken, day: '', slot: '' };
    const open = days.find((d) => d.ok && slotsFor(s).some((t) => !slotOff(d.ymd, t))) || days.find((d) => d.ok); // first day that still has a free time
    BK.day = open ? open.ymd : '';
    c.paint(S.topbar({ title: 'Book service' }) + '<div class="pad"><div class="row">' + S.svcAvatar(s) + '<div class="grow"><div class="bold truncate">' + esc(s.provider_name) + '</div><div class="small muted clamp2">' + esc(s.title) + '</div></div><div class="price small">' + esc(S.svcPrice(s)) + '</div></div>' +
      '<form data-form="book" novalidate class="mt-16"><h3 class="h3">1. Choose a day</h3><div class="days mt-8" id="days">' + days.map((d) => '<button type="button" class="day ' + (d.ymd === BK.day ? 'on' : '') + '" data-act="bk-day" data-ymd="' + d.ymd + '" ' + (d.ok ? '' : 'disabled') + '><small>' + d.label + '</small><b>' + Number(d.ymd.slice(8)) + '</b><small>' + new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' }).format(d.date) + '</small></button>').join('') + '</div>' +
      '<h3 class="h3 mt-16">2. Choose a time</h3><div class="mt-8" id="slots">' + slotsHtml() + '</div><p class="xs muted mt-8">Each visit is booked for about 1 hour. Greyed-out times are taken or too soon.</p>' +
      '<h3 class="h3 mt-24">3. What do you need?</h3><div class="field mt-8"><textarea class="textarea" name="requirements" maxlength="1000" placeholder="Describe the work, e.g. kitchen tap is leaking, need it replaced"></textarea></div>' +
      '<div class="field"><label>Address for the visit (optional)</label><textarea class="textarea" style="min-height:72px" name="address" maxlength="400" placeholder="House no., street, landmark">' + esc(addr ? [addr.line1, addr.landmark, addr.locality, addr.pincode].filter(Boolean).join(', ') : '') + '</textarea></div>' +
      '<div class="notice info">' + S.icon('info') + '<span>This sends a request. The provider confirms or declines, and you will be notified.</span></div><button class="btn btn-block mt-16" type="submit">Send booking request</button></form></div>');
  } });
  S.act('bk-day', (el) => { BK.day = el.dataset.ymd; BK.slot = ''; S.$$('#days .day').forEach((b) => b.classList.toggle('on', b === el)); S.$('#slots').innerHTML = slotsHtml(); });
  S.act('bk-slot', (el) => { BK.slot = el.dataset.t; S.$$('#slots button').forEach((b) => b.classList.toggle('on', b === el)); });
  S.sub('book', async (f) => {
    const d = S.validate(f, { requirements: [S.V.min(5, 'Requirements'), S.V.max(1000, 'Requirements')] });
    if (!d) return;
    if (!BK.day || !BK.slot) return S.bad('Please choose a day and time');
    if (!S.state.profile.phone && !(await S.askPhone())) return;
    await S.busy(S.submitBtn(f), async () => {
      try {
        const b = await S.rpc('create_booking', { p_service_id: BK.s.id, p_scheduled_at: new Date(BK.day + 'T' + BK.slot + ':00+05:30').toISOString(), p_requirements: d.requirements, p_address: d.address || null });
        S.ok('Booking request sent'); S.refreshBadgesSoon(); S.go('/booking/' + b.id, { replace: true });
      } catch (e) { S.fail(e); if (/slot_taken|time_in_past|duplicate/.test(e.message)) S.render({ force: true }); }
    });
  });
})();
