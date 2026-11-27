/* SORTED · UI kit: toasts, sheets, dialogs, form validation, reusable fragments */
(function () {
  const $ = S.$, $$ = S.$$, esc = S.esc;

  /* ---------- toasts ---------- */
  S.toast = (msg, o) => {
    o = o || {};
    const box = $('#toasts');
    while (box.children.length >= 3) box.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'toast ' + (o.type || '');
    el.setAttribute('role', o.type === 'bad' ? 'alert' : 'status');
    el.innerHTML = S.icon(o.icon || (o.type === 'bad' ? 'alert' : 'checkCircle')) + '<span>' + esc(msg) + '</span>' +
      (o.action ? '<button class="t-act">' + esc(o.action.label) + '</button>' : '');
    if (o.action) el.querySelector('.t-act').onclick = () => { o.action.fn(); el.remove(); };
    box.append(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, o.ms || 2800);
  };
  S.ok = (m, o) => S.toast(m, o); S.bad = (m) => S.toast(m, { type: 'bad', ms: 4200 });
  // a scrolling row of tabs/chips keeps the selected one in view (e.g. "Rejected / Cancelled" sits off-screen on a phone)
  S.centerTabs = (root) => root.querySelectorAll('.otabs, .chips').forEach((sc) => {
    const on = sc.querySelector('.chip.on'); if (!on || sc.scrollWidth <= sc.clientWidth + 1) return;
    sc.scrollLeft = Math.max(0, on.getBoundingClientRect().left - sc.getBoundingClientRect().left + sc.scrollLeft - (sc.clientWidth - on.offsetWidth) / 2);
  });
  // errors we expect (out of stock, wrong password, ...) are only warnings; anything unrecognised is logged as a real error
  S.fail = (e) => {
    const m = S.errMsg ? S.errMsg(e) : String((e && e.message) || e);
    (m === 'Something went wrong. Please try again.' ? console.error : console.warn)(e);
    S.bad(m);
  };

  /* ---------- sheets (bottom dialogs). They own a history entry so the Android back button closes them. ---------- */
  S.sheets = []; S.ignorePop = 0; let sid = 0;
  S.openSheet = (html, opt) => {
    opt = opt || {};
    const id = 'sh' + (++sid), veil = document.createElement('div'), el = document.createElement('div');
    veil.className = 'veil'; el.className = 'sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="grab"></div>' + html;
    $('#layer').append(veil, el);
    history.pushState({ sheet: id, d: S.depth() }, '');
    const sh = { id, el, veil, onClose: opt.onClose };
    S.sheets.push(sh);
    veil.addEventListener('click', () => S.closeSheet(sh));
    if (opt.onMount) opt.onMount(el, sh);
    const f = el.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 140);
    return sh;
  };
  S.dropSheet = (sh) => {
    S.sheets = S.sheets.filter((s) => s !== sh);
    sh.el.remove(); sh.veil.remove();
    if (sh.onClose) { const f = sh.onClose; sh.onClose = null; f(); }
  };
  /* then() runs once the history entry is settled, so it is safe to navigate from it */
  S.closeSheet = (sh, then) => {
    if (!sh || !S.sheets.includes(sh)) { if (then) then(); return; }
    S.dropSheet(sh);
    if (history.state && history.state.sheet === sh.id) {
      S.ignorePop++; if (then) S.afterPop = then;
      history.back();
    } else if (then) then();
  };
  S.closeSheets = () => { S.sheets.slice().forEach(S.dropSheet); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.sheets.length) { e.preventDefault(); S.closeSheet(S.sheets[S.sheets.length - 1]); } }); // keyboards and tablets

  S.confirm = (o) => new Promise((resolve) => {
    let done = false;
    const sh = S.openSheet('<h2>' + esc(o.title) + '</h2>' + (o.text ? '<p class="muted">' + esc(o.text) + '</p>' : '') +
      '<div class="actions"><button class="btn btn-soft" data-s="no">' + esc(o.cancel || 'Cancel') + '</button><button class="btn ' + (o.danger ? 'btn-danger' : '') + '" data-s="yes">' + esc(o.ok || 'Confirm') + '</button></div>', {
      onClose: () => { if (!done) { done = true; resolve(false); } },
      onMount: (el) => el.addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b || done) return; done = true; S.closeSheet(sh, () => resolve(b.dataset.s === 'yes')); })
    });
  });
  S.askText = (o) => new Promise((resolve) => {
    let done = false;
    const sh = S.openSheet('<h2>' + esc(o.title) + '</h2>' + (o.text ? '<p class="muted">' + esc(o.text) + '</p>' : '') +
      '<form novalidate><div class="field mt-12"><label>' + esc(o.label || '') + '</label><textarea class="textarea" name="v" rows="3" maxlength="' + (o.max || 300) + '" placeholder="' + esc(o.placeholder || '') + '" autofocus></textarea></div>' +
      '<div class="actions"><button type="button" class="btn btn-soft" data-s="no">Cancel</button><button class="btn ' + (o.danger ? 'btn-danger' : '') + '" type="submit">' + esc(o.ok || 'Submit') + '</button></div></form>', {
      onClose: () => { if (!done) { done = true; resolve(null); } },
      onMount: (el) => {
        const f = el.querySelector('form');
        el.querySelector('[data-s=no]').onclick = () => { if (!done) { done = true; S.closeSheet(sh, () => resolve(null)); } };
        f.addEventListener('submit', (e) => {
          e.preventDefault(); const v = f.v.value.trim();
          if (o.required && !v) { S.clearErrs(f); S.setErr(f, 'v', 'Please enter a reason'); return; }
          if (!done) { done = true; S.closeSheet(sh, () => resolve(v)); }
        });
      }
    });
  });

  /* ---------- forms ---------- */
  S.formData = (form) => {
    const d = {};
    Array.from(form.elements).forEach((el) => {
      if (!el.name) return;
      if (el.type === 'checkbox') d[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) d[el.name] = el.value; }
      else d[el.name] = String(el.value == null ? '' : el.value).trim();
    });
    return d;
  };
  S.clearErrs = (form) => { $$('.field.bad', form).forEach((f) => f.classList.remove('bad')); $$('.err[data-e]', form).forEach((e) => e.remove()); };
  S.setErr = (form, name, msg) => {
    const el = form.elements[name], wrap = el && el.closest('.field');
    if (!wrap) return;
    wrap.classList.add('bad');
    const d = document.createElement('div'); d.className = 'err'; d.dataset.e = '1'; d.textContent = msg; wrap.append(d);
  };
  // an error disappears as soon as the person edits that field
  const clearField = (e) => { const f = e.target.closest && e.target.closest('.field.bad'); if (!f) return; f.classList.remove('bad'); f.querySelectorAll('.err[data-e]').forEach((x) => x.remove()); };
  document.addEventListener('input', clearField); document.addEventListener('change', clearField);
  S.validate = (form, rules) => {
    S.clearErrs(form);
    const data = S.formData(form); let first = null;
    Object.keys(rules).forEach((name) => {
      for (const rule of rules[name]) {
        const msg = rule(data[name] == null ? '' : data[name], data);
        if (msg) { S.setErr(form, name, msg); first = first || form.elements[name]; break; }
      }
    });
    if (first) { try { first.focus({ preventScroll: true }); first.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ } return null; }
    return data;
  };
  S.V = {
    req: (l) => (v) => (String(v).length ? null : (l || 'This field') + ' is required'),
    phone: (v) => (/^[6-9]\d{9}$/.test(v) ? null : 'Enter a valid 10-digit mobile number'),
    phoneOpt: (v) => (!v || /^[6-9]\d{9}$/.test(v) ? null : 'Enter a valid 10-digit mobile number'),
    email: (v) => (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? null : 'Enter a valid email address'),
    emailOpt: (v) => (!v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? null : 'Enter a valid email address'),
    min: (n, l) => (v) => (v.length >= n ? null : (l || 'This') + ' must be at least ' + n + ' characters'),
    max: (n, l) => (v) => (v.length <= n ? null : (l || 'This') + ' must be at most ' + n + ' characters'),
    pin: (v) => (/^\d{6}$/.test(v) ? null : 'Enter a valid 6-digit PIN code'),
    pinOpt: (v) => (!v || /^\d{6}$/.test(v) ? null : 'Enter a valid 6-digit PIN code'),
    num: (l, lo, hi) => (v) => { const n = Number(v); if (v === '' || isNaN(n)) return 'Enter ' + (l || 'a number'); if (lo != null && n < lo) return (l || 'Value') + ' must be at least ' + lo; if (hi != null && n > hi) return (l || 'Value') + ' must be at most ' + hi; return null; },
    int: (l, lo, hi) => (v) => { const n = Number(v); if (v === '' || !Number.isInteger(n)) return 'Enter a whole number for ' + (l || 'this field'); if (lo != null && n < lo) return (l || 'Value') + ' must be at least ' + lo; if (hi != null && n > hi) return (l || 'Value') + ' must be at most ' + hi; return null; },
    match: (other, msg) => (v, d) => (v === d[other] ? null : msg || 'Does not match')
  };
  S.busy = async (btn, fn) => {
    if (btn) { btn.classList.add('loading'); btn.disabled = true; }
    try { return await fn(); } finally { if (btn) { btn.classList.remove('loading'); btn.disabled = false; } }
  };
  S.submitBtn = (form) => form.querySelector('[type=submit]');
  S.togglePw = (el) => { const i = el.parentElement.querySelector('input'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; el.innerHTML = S.icon(show ? 'eyeOff' : 'eye'); };
  S.act('pw', (el) => S.togglePw(el));

  /* ---------- fragments ---------- */
  S.topbar = (o) => '<header class="topbar' + (o.line ? ' line' : '') + '">' +
    (o.back === false ? '' : '<button class="ibtn plain" data-back="' + esc(o.back && o.back !== true ? o.back : '') + '" aria-label="Back">' + S.icon('chevL') + '</button>') +
    '<h1>' + esc(o.title || '') + '</h1>' + (o.actions ? '<div class="actions">' + o.actions + '</div>' : '') + '</header>';
  S.empty = (icon, title, text, btn) => '<div class="empty"><div class="art">' + S.icon(icon) + '</div><h2 class="h3">' + esc(title) + '</h2>' + (text ? '<p>' + esc(text) + '</p>' : '') + (btn || '') + '</div>';
  S.errorView = (e) => '<div class="empty"><div class="art">' + S.icon('alert') + '</div><h2 class="h3">Something went wrong</h2><p>' + esc(S.errMsg ? S.errMsg(e) : 'Please try again.') + '</p><button class="btn mt-8" data-act="retry">Try again</button></div>';
  S.act('retry', () => S.render({ force: true }));
  S.skelList = (n, h) => '<div class="stack pad">' + Array.from({ length: n || 4 }, () => '<div class="sk" style="height:' + (h || 84) + 'px;border-radius:16px"></div>').join('') + '</div>';
  S.skelGrid = (n) => '<div class="pgrid pad">' + Array.from({ length: n || 6 }, () => '<div><div class="sk" style="aspect-ratio:1;border-radius:16px"></div><div class="sk mt-8" style="height:14px;width:80%"></div><div class="sk mt-8" style="height:14px;width:50%"></div></div>').join('') + '</div>';
  S.stars = (avg, n) => (Number(n) > 0 ? '<span class="stars">' + S.icon('star') + Number(avg).toFixed(1) + ' <span class="muted semi">(' + n + ')</span></span>' : '<span class="xs muted semi">New</span>');
  S.ORDER_LABEL = { pending: 'New', accepted: 'Accepted', preparing: 'Preparing', ready: 'Ready for pickup', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled' };
  S.BOOKING_LABEL = { pending: 'Requested', accepted: 'Confirmed', rejected: 'Declined', cancelled: 'Cancelled', completed: 'Completed' };
  S.badge = (status, kind) => '<span class="badge b-' + status + '">' + esc((kind === 'booking' ? S.BOOKING_LABEL : S.ORDER_LABEL)[status] || status) + '</span>';
  S.priceType = { fixed: '', per_hour: '/ hour', per_day: '/ day', per_visit: '/ visit', consultation: 'consultation', starting_at: 'onwards' };
  S.svcPrice = (s) => (Number(s.price) === 0 ? 'Free consultation' : (s.price_type === 'starting_at' ? 'From ' : '') + S.money(s.price) + (S.priceType[s.price_type] && s.price_type !== 'starting_at' ? ' ' + S.priceType[s.price_type] : ''));
  S.copy = async (text) => { try { await navigator.clipboard.writeText(text); S.ok('Copied'); } catch (e) { S.bad('Could not copy'); } };
  S.callBtn = (phone) => phone ? '<a class="btn btn-soft btn-sm" href="tel:+91' + esc(phone) + '">' + S.icon('phone', 'sm') + ' Call</a>' : '';
  S.waBtn = (phone, text) => phone ? '<a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href="https://wa.me/91' + esc(phone) + (text ? '?text=' + encodeURIComponent(text) : '') + '">' + S.icon('chat', 'sm') + ' WhatsApp</a>' : '';
})();
