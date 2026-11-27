/* SORTED · API layer: the only place that talks to Supabase */
(function () {
  const C = window.SORTED_CONFIG || {};
  S.cfg = C;
  S.cfgMissing = !(C.SUPABASE_URL && C.SUPABASE_ANON_KEY);
  S.libMissing = !window.supabase;
  S.sb = null;
  S.initClient = () => {
    if (S.cfgMissing || S.libMissing) return false;
    S.sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'sorted.auth' }
    });
    return true;
  };

  /* ---------- friendly errors ---------- */
  const MSG = {
    not_authenticated: 'Please sign in again.', profile_missing: 'Your profile is not ready yet. Please try again.',
    phone_required: 'Please add your mobile number in Profile first.', business_unavailable: 'This business is not taking orders right now.',
    own_business: "You can't order from your own business.", empty_cart: 'Your cart is empty.', too_many_items: 'Too many items in one order.',
    invalid_quantity: 'Please check the quantities.',
    product_unavailable: (d) => (d ? d + ' is' : 'An item is') + ' no longer available.',
    insufficient_stock: (d) => 'Not enough stock' + (d ? ' for ' + d : '') + '. Please reduce the quantity.',
    forbidden: "You don't have permission to do that.", order_not_found: 'Order not found.', booking_not_found: 'Booking not found.',
    invalid_transition: 'This was already updated. The latest status is shown now.',
    cancel_not_allowed: 'This can no longer be cancelled.', cancel_window_over: 'The 2-minute cancellation window is over.',
    code_locked: 'Too many wrong codes. Try again in 10 minutes.', code_missing: 'No pickup code found for this order.',
    service_unavailable: 'This service is not available right now.', own_service: "You can't book your own service.",
    requirements_required: 'Please describe what you need (at least 5 characters).', time_in_past: 'Please pick a time at least 30 minutes from now.',
    time_too_far: 'Bookings open up to 60 days ahead.', provider_unavailable_day: 'The provider is not available on that day.',
    provider_unavailable_time: 'The provider is not available at that time.', slot_taken: 'That time slot is already booked. Please pick another.',
    duplicate_booking: 'You already requested this time slot.', too_many_images: 'You can add up to 6 photos per product.',
    subcategory_depth: 'Sub-categories can only go one level deep.', bad_image: 'That file is not a valid image.', image_too_big: 'That image is too large (max 15 MB).'
  };
  S.errMsg = (e) => {
    if (!e) return 'Something went wrong. Please try again.';
    const m = String(e.message || e), d = e.details || '';
    if (MSG[m]) return typeof MSG[m] === 'function' ? MSG[m](d) : MSG[m];
    if (/Failed to fetch|NetworkError|Load failed|network request/i.test(m)) return 'No internet connection. Please check and try again.';
    if (/Invalid login credentials/i.test(m)) return 'Wrong email/mobile or password.';
    if (/already registered|already been registered/i.test(m)) return 'An account with these details already exists. Try signing in.';
    if (/Email not confirmed|Phone not confirmed/i.test(m)) return 'Please verify your account first with the code we sent.';
    if (/rate limit|too many requests|over_email|over_sms/i.test(m)) return 'Too many attempts. Please wait a minute and try again.';
    if (/token has expired|invalid.*(token|otp)|otp/i.test(m)) return 'That code is wrong or has expired.';
    if (/JWT expired|invalid jwt/i.test(m)) return 'Your session expired. Please sign in again.';
    if (/Password should be at least|weak_password/i.test(m)) return 'Password must be at least 6 characters.';
    if (/sms|phone provider|unsupported phone/i.test(m)) return 'Mobile OTP is not switched on for this app yet. Please use email.';
    if (e.code === '23505') return 'That already exists.';
    if (e.code === '23514') return 'Some of the details are not valid. Please check and try again.';
    if (e.code === '42501' || /permission denied|row-level security/i.test(m)) return "You don't have permission to do that.";
    if (e.code === '23503') return 'This is linked to other records and cannot be changed.';
    return 'Something went wrong. Please try again.';
  };

  /* ---------- tiny query DSL over supabase-js (flat queries only) ---------- */
  S.q = async (p) => { const r = await p; if (r.error) throw r.error; return r.data; };
  S.select = (table, o) => {
    o = o || {};
    let q = S.sb.from(table).select(o.cols || '*');
    ['eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'is'].forEach((m) => { const obj = o[m]; if (obj) Object.keys(obj).forEach((k) => { q = q[m](k, obj[k]); }); });
    if (o.order) (Array.isArray(o.order[0]) ? o.order : [o.order]).forEach((x) => { q = q.order(x[0], { ascending: x[1] !== false }); });
    if (o.limit) q = q.limit(o.limit);
    if (o.one) q = q.maybeSingle();
    return S.q(q);
  };
  S.insert = (table, rows) => { let q = S.sb.from(table).insert(rows).select(); if (!Array.isArray(rows)) q = q.single(); return S.q(q); };
  S.update = async (table, patch, eq) => {
    let q = S.sb.from(table).update(patch);
    Object.keys(eq).forEach((k) => { q = q.eq(k, eq[k]); });
    const rows = await S.q(q.select());
    if (!rows || !rows.length) { const e = new Error('forbidden'); throw e; }
    return rows[0];
  };
  S.remove = (table, eq) => { let q = S.sb.from(table).delete(); Object.keys(eq).forEach((k) => { q = q.eq(k, eq[k]); }); return S.q(q.select()); };
  S.rpc = (fn, args) => S.q(S.sb.rpc(fn, args || {}));

  /* ---------- images: compress in the browser, store in Supabase Storage ---------- */
  S.BUCKET = 'sorted-media';
  S.compress = (file, max, quality) => new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const r = Math.min(1, (max || 1280) / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * r)); c.height = Math.max(1, Math.round(img.height * r));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('bad_image'))), 'image/jpeg', quality || 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad_image')); };
    img.src = url;
  });
  S.upload = async (file, kind, max) => {
    if (!file || !/^image\//.test(file.type)) throw new Error('bad_image');
    if (file.size > 15 * 1024 * 1024) throw new Error('image_too_big');
    const blob = await S.compress(file, max);
    const path = S.state.user.id + '/' + kind + '/' + S.uuid() + '.jpg';
    const { error } = await S.sb.storage.from(S.BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
    if (error) throw error;
    return { url: S.sb.storage.from(S.BUCKET).getPublicUrl(path).data.publicUrl, path };
  };
  S.pathFromUrl = (url) => { const m = String(url || '').split('/' + S.BUCKET + '/')[1]; return m ? decodeURIComponent(m.split('?')[0]) : null; };
  S.removeFiles = (paths) => { const p = paths.filter(Boolean); if (!p.length) return Promise.resolve(); return S.sb.storage.from(S.BUCKET).remove(p).catch(() => {}); };
  S.pickImages = (multiple) => new Promise((resolve) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/jpeg,image/png,image/webp'; i.multiple = !!multiple;
    i.onchange = () => resolve(Array.from(i.files || [])); i.oncancel = () => resolve([]);
    i.click();
  });

  /* ---------- shared data helpers ---------- */
  S.cache = {};
  S.loadCities = async () => {
    const rows = await S.select('cities', { order: ['sort_order'] });
    S.state.cities = rows;
    const saved = S.ls.get('city'), p = S.state.profile;
    S.state.city = rows.find((c) => c.id === saved) || rows.find((c) => p && c.id === p.city_id) || rows.find((c) => c.name === S.cfg.CITY_NAME) || rows[0] || null;
    return rows;
  };
  S.cityId = () => (S.state.city ? S.state.city.id : null);
  S.loadCats = async (force) => {
    if (S.cache.cats && !force) return S.cache.cats;
    const rows = await S.select('product_categories', { order: [['sort_order'], ['name']] });
    const tops = rows.filter((r) => !r.parent_id), subs = {};
    rows.filter((r) => r.parent_id).forEach((r) => { (subs[r.parent_id] = subs[r.parent_id] || []).push(r); });
    return (S.cache.cats = { all: rows, tops, subs, byId: Object.fromEntries(rows.map((r) => [r.id, r])) });
  };
  S.loadSvcCats = async () => (S.cache.svc = S.cache.svc || await S.select('service_categories', { order: ['sort_order'] }));
  /* attach images to a list of products */
  S.withImages = async (products) => {
    if (!products.length) return products;
    const imgs = await S.select('product_images', { in: { product_id: products.map((p) => p.id) }, order: [['position'], ['created_at']] });
    const m = {}; imgs.forEach((i) => { (m[i.product_id] = m[i.product_id] || []).push(i); });
    products.forEach((p) => { p.images = m[p.id] || []; p.image_url = p.images[0] ? p.images[0].url : null; });
    return products;
  };
  S.bizMap = async (ids) => {
    ids = [...new Set(ids.filter(Boolean))];
    if (!ids.length) return {};
    const rows = await S.select('businesses', { cols: 'id,name,logo_url,locality,phone,is_active', in: { id: ids } });
    return Object.fromEntries(rows.map((b) => [b.id, b]));
  };
  S.digits = (v) => String(v || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').slice(-10);
})();
