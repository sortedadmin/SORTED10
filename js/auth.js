/* SORTED · welcome, sign in, register (Buyer / Seller), OTP, forgot + reset password */
(function () {
  const esc = S.esc, V = S.V;
  const brand = () => '<div class="brand">' + S.logo() + '<span class="wordmark">SORTED</span></div>';
  S.formErr = (form, msg) => {
    let n = form.querySelector('.form-err');
    if (!n) { n = document.createElement('div'); n.className = 'notice bad form-err'; n.style.marginBottom = '14px'; form.prepend(n); }
    n.innerHTML = S.icon('alert') + '<span>' + esc(msg || '') + '</span>'; n.classList.toggle('hide', !msg);
  };
  let pend = null; // pending verification {type, email|phone, purpose}
  S.pend = { get() { try { return pend || JSON.parse(sessionStorage.getItem('sorted.pend')); } catch (e) { return pend; } }, set(v) { pend = v; try { sessionStorage.setItem('sorted.pend', JSON.stringify(v)); } catch (e) { /* ignore */ } } };
  const mobileField = (label) => '<div class="field"><label for="f-mobile">' + (label || 'Mobile number') + '</label><div class="input-group"><span class="pre">+91</span><input class="input" id="f-mobile" name="mobile" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="98765 43210"></div></div>';
  const pwField = (label, auto, name) => '<div class="field"><label for="f-' + (name || 'password') + '">' + label + '</label><div class="pw"><input class="input" id="f-' + (name || 'password') + '" name="' + (name || 'password') + '" type="password" autocomplete="' + auto + '" placeholder="At least 6 characters"><button type="button" class="eye" data-act="pw" aria-label="Show password">' + S.icon('eye') + '</button></div></div>';
  const seg = (act, a, b, cur) => '<div class="seg mt-8" role="tablist">' + [a, b].map((x) => '<button type="button" role="tab" data-act="' + act + '" data-m="' + x[0] + '" class="' + (cur === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>';
  S.digitsOnly = (el) => { el.value = el.value.replace(/\D/g, ''); };
  S.inp('digits', (el) => S.digitsOnly(el));
  document.addEventListener('input', (e) => { if (e.target.name === 'mobile' || e.target.name === 'code') S.digitsOnly(e.target); });

  /* ---------- setup / offline ---------- */
  S.setupView = () => '<div class="setup screen">' + brand() + '<h1 class="h1">Connect SORTED to Supabase</h1><p class="muted mt-8">This app needs your Supabase project details before it can run. It only takes a minute:</p>' +
    '<ol class="small"><li>Create a free project at <b>supabase.com</b>.</li><li>Open <b>SQL Editor</b>, paste the contents of <code>supabase/schema.sql</code> and press <b>Run</b>.</li>' +
    '<li>Open <b>Project Settings → API</b>, copy the <b>Project URL</b> and the <b>anon public</b> key.</li><li>Paste them into <code>config.js</code> and reload this page.</li></ol>' +
    '<div class="notice info mt-16">' + S.icon('info') + '<span>Never put the <b>service_role</b> key in this app. Only the anon key belongs here.</span></div></div>';
  S.offlineView = () => '<div class="setup screen">' + brand() + '<h1 class="h1">Can’t reach the server</h1><p class="muted mt-8">Please check your internet connection and try again.</p><button class="btn mt-16" data-act="reload">Try again</button></div>';
  S.act('reload', () => location.reload());

  /* ---------- welcome ---------- */
  S.route('/welcome', { mode: 'public', nav: false, title: 'Welcome', render(c) {
    const city = (S.cfg && S.cfg.CITY_NAME) || 'Kendujhar';
    c.paint('<div class="auth">' + brand() + '<h1 class="h1" style="font-size:34px">Everything<br>Around You.</h1>' +
      '<p class="sub">Shop from nearby businesses, book trusted local services and sell to your neighbourhood — now in ' + esc(city) + '.</p>' +
      '<div class="hero-pts"><div>' + S.icon('store') + 'Order from local shops, pick up in minutes</div><div>' + S.icon('calendar') + 'Book plumbers, tutors, electricians and more</div><div>' + S.icon('briefcase') + 'Open your own storefront for free</div></div>' +
      '<button class="btn btn-block" data-go="/register">Create account</button><button class="btn btn-outline btn-block mt-12" data-go="/login">Sign in</button></div>');
  } });

  /* ---------- sign in ---------- */
  S.route('/login', { mode: 'public', nav: false, title: 'Sign in', render(c) {
    c.paint('<div class="auth"><button class="ibtn plain" data-back="/welcome" aria-label="Back" style="margin-left:-10px">' + S.icon('chevL') + '</button>' + brand() + '<h1>Welcome back</h1><p class="sub">Sign in to continue.</p>' +
      '<form data-form="login" novalidate><input type="hidden" name="method" value="email">' + seg('login-method', ['email', 'Email'], ['phone', 'Mobile'], 'email') +
      '<div class="field mt-12" data-w="email"><label for="f-email">Email</label><input class="input" id="f-email" name="email" type="email" inputmode="email" autocomplete="username" placeholder="you@example.com"></div>' +
      '<div class="hide" data-w="phone">' + mobileField() + '</div>' + pwField('Password', 'current-password') +
      '<div style="text-align:right;margin:-4px 0 16px"><a href="#/forgot" data-go="/forgot" class="link small">Forgot password?</a></div>' +
      '<button class="btn btn-block" type="submit">Sign in</button></form><p class="alt">New to SORTED? <a href="#/register" data-go="/register" class="link">Create an account</a></p></div>');
  } });
  const setMethod = (el) => {
    const f = el.closest('form'), m = el.dataset.m;
    f.elements.method.value = m;
    S.$$('.seg button', f).forEach((b) => b.classList.toggle('on', b === el));
    S.$$('[data-w]', f).forEach((w) => w.classList.toggle('hide', w.dataset.w !== m && w.dataset.w !== 'both' && !(w.dataset.w === 'email-only' && m === 'email')));
    S.formErr(f, '');
  };
  S.act('login-method', setMethod); S.act('reg-method', setMethod); S.act('forgot-method', setMethod);
  S.sub('login', async (f) => {
    const m = f.elements.method.value;
    const d = S.validate(f, Object.assign({ password: [V.req('Password')] }, m === 'email' ? { email: [V.req('Email'), V.email] } : { mobile: [V.phone] }));
    if (!d) return;
    await S.busy(S.submitBtn(f), async () => {
      const { error } = await S.sb.auth.signInWithPassword(m === 'email' ? { email: d.email, password: d.password } : { phone: '+91' + d.mobile, password: d.password });
      if (error) {
        if (/not confirmed/i.test(error.message)) { S.pend.set(m === 'email' ? { type: 'signup', email: d.email } : { type: 'sms', phone: '+91' + d.mobile }); S.sb.auth.resend(m === 'email' ? { type: 'signup', email: d.email } : { type: 'sms', phone: '+91' + d.mobile }).catch(() => {}); return S.go('/verify'); }
        S.formErr(f, S.errMsg(error));
      }
    });
  });

  /* ---------- register ---------- */
  S.route('/register', { mode: 'public', nav: false, title: 'Create account', render(c) {
    c.paint('<div class="auth"><button class="ibtn plain" data-back="/welcome" aria-label="Back" style="margin-left:-10px">' + S.icon('chevL') + '</button>' + brand() + '<h1>Create your account</h1><p class="sub">Choose how you will use SORTED.</p>' +
      '<form data-form="register" novalidate><input type="hidden" name="role" value="buyer"><input type="hidden" name="method" value="email">' +
      '<div class="choice"><button type="button" class="on" data-act="pick-role" data-r="buyer">' + S.icon('bag', 'lg') + '<b>Buyer</b><span class="xs muted">Shop nearby and book services</span></button>' +
      '<button type="button" data-act="pick-role" data-r="seller">' + S.icon('store', 'lg') + '<b>Seller</b><span class="xs muted">Sell products or offer services</span></button></div>' +
      '<div class="field mt-16"><label for="f-name">Full name</label><input class="input" id="f-name" name="full_name" autocomplete="name" placeholder="Your name" maxlength="80"></div>' +
      mobileField('Mobile number') + '<div class="label">Verify my account with</div>' + seg('reg-method', ['email', 'Email'], ['phone', 'Mobile OTP'], 'email') +
      '<div class="field mt-12" data-w="email-only"><label for="f-email">Email</label><input class="input" id="f-email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com"></div>' +
      pwField('Password', 'new-password') + '<button class="btn btn-block" type="submit">Create account</button></form>' +
      '<p class="alt">Already have an account? <a href="#/login" data-go="/login" class="link">Sign in</a></p></div>');
  } });
  S.act('pick-role', (el) => {
    const f = el.closest('form'); f.elements.role.value = el.dataset.r;
    S.$$('.choice button', f).forEach((b) => b.classList.toggle('on', b === el));
  });
  S.sub('register', async (f) => {
    const m = f.elements.method.value;
    const d = S.validate(f, Object.assign({ full_name: [V.req('Your name'), V.min(2, 'Name')], mobile: [V.phone], password: [V.min(6, 'Password')] }, m === 'email' ? { email: [V.req('Email'), V.email] } : {}));
    if (!d) return;
    await S.busy(S.submitBtn(f), async () => {
      const meta = { full_name: d.full_name, role: d.role === 'seller' ? 'seller' : 'buyer', phone: d.mobile };
      const args = m === 'email'
        ? { email: d.email, password: d.password, options: { data: meta, emailRedirectTo: location.origin + location.pathname } }
        : { phone: '+91' + d.mobile, password: d.password, options: { data: meta } };
      const { data, error } = await S.sb.auth.signUp(args);
      if (error) return S.formErr(f, S.errMsg(error));
      if (data.user && data.user.identities && data.user.identities.length === 0) return S.formErr(f, 'An account with this email already exists. Try signing in.');
      if (data.session) return; // confirmations are off: onAuthStateChange takes over
      S.pend.set(m === 'email' ? { type: 'signup', email: d.email } : { type: 'sms', phone: '+91' + d.mobile });
      S.go('/verify');
    });
  });

  /* ---------- OTP verification ---------- */
  let cdT = null;
  S.route('/verify', { mode: 'public', nav: false, title: 'Verify', render(c) {
    const p = S.pend.get();
    if (!p) return S.go('/login', { replace: true });
    const target = p.email || p.phone;
    c.paint('<div class="auth"><button class="ibtn plain" data-back="/login" aria-label="Back" style="margin-left:-10px">' + S.icon('chevL') + '</button>' + brand() + '<h1>Verify your ' + (p.email ? 'email' : 'mobile') + '</h1>' +
      '<p class="sub">We sent a verification code to <b>' + esc(target) + '</b>. Enter it below' + (p.email ? ', or tap the link in the email' : '') + '.</p>' +
      '<form data-form="verify" novalidate><div class="field"><label for="f-code">Verification code</label><input class="input" id="f-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456" style="text-align:center;font-size:24px;font-weight:700;letter-spacing:.3em" autofocus></div>' +
      '<button class="btn btn-block" type="submit">Verify and continue</button></form>' +
      '<p class="alt">Didn’t get it? <button class="link" data-act="resend" id="resend">Resend code</button></p></div>');
  } });
  S.sub('verify', async (f) => {
    const p = S.pend.get(), d = S.validate(f, { code: [V.req('Code'), V.min(6, 'Code')] });
    if (!d) return;
    await S.busy(S.submitBtn(f), async () => {
      const { error } = await S.sb.auth.verifyOtp(p.email ? { email: p.email, token: d.code, type: p.type === 'recovery' ? 'recovery' : 'signup' } : { phone: p.phone, token: d.code, type: 'sms' });
      if (error) return S.formErr(f, S.errMsg(error));
      S.pend.set(null);
    });
  });
  S.act('resend', async (el) => {
    const p = S.pend.get(); if (!p) return;
    el.disabled = true;
    const { error } = await S.sb.auth.resend(p.email ? { type: 'signup', email: p.email } : { type: 'sms', phone: p.phone });
    if (error) { el.disabled = false; return S.bad(S.errMsg(error)); }
    S.ok('Code sent again');
    let n = 30; clearInterval(cdT);
    cdT = setInterval(() => { const b = S.$('#resend'); if (!b) return clearInterval(cdT); n--; b.textContent = n > 0 ? 'Resend in ' + n + 's' : 'Resend code'; if (n <= 0) { b.disabled = false; clearInterval(cdT); } }, 1000);
    el.textContent = 'Resend in 30s';
  });

  /* ---------- forgot / reset password ---------- */
  S.route('/forgot', { mode: 'public', nav: false, title: 'Reset password', render(c) {
    const p = S.pend.get(), step2 = p && p.purpose === 'reset';
    c.paint('<div class="auth"><button class="ibtn plain" data-back="/login" aria-label="Back" style="margin-left:-10px">' + S.icon('chevL') + '</button>' + brand() + '<h1>' + (step2 ? 'Set a new password' : 'Forgot password?') + '</h1>' +
      (step2
        ? '<p class="sub">Enter the code we sent to <b>' + esc(p.email || p.phone) + '</b> and choose a new password.</p><form data-form="reset-code" novalidate>' +
          '<div class="field"><label for="f-code">Code</label><input class="input" id="f-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456"></div>' + pwField('New password', 'new-password') +
          '<button class="btn btn-block" type="submit">Update password</button></form><p class="alt"><button class="link" data-act="reset-restart">Use a different email or number</button></p>'
        : '<p class="sub">We’ll send you a code to reset it.</p><form data-form="forgot" novalidate><input type="hidden" name="method" value="email">' + seg('forgot-method', ['email', 'Email'], ['phone', 'Mobile'], 'email') +
          '<div class="field mt-12" data-w="email"><label for="f-email">Email</label><input class="input" id="f-email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com"></div><div class="hide" data-w="phone">' + mobileField() + '</div>' +
          '<button class="btn btn-block" type="submit">Send reset code</button></form>') + '</div>');
  } });
  S.act('reset-restart', () => { S.pend.set(null); S.render({ force: true }); });
  S.sub('forgot', async (f) => {
    const m = f.elements.method.value, d = S.validate(f, m === 'email' ? { email: [V.req('Email'), V.email] } : { mobile: [V.phone] });
    if (!d) return;
    await S.busy(S.submitBtn(f), async () => {
      const r = m === 'email' ? await S.sb.auth.resetPasswordForEmail(d.email, { redirectTo: location.origin + location.pathname }) : await S.sb.auth.signInWithOtp({ phone: '+91' + d.mobile, options: { shouldCreateUser: false } });
      if (r.error) return S.formErr(f, S.errMsg(r.error));
      S.pend.set(m === 'email' ? { purpose: 'reset', email: d.email } : { purpose: 'reset', phone: '+91' + d.mobile });
      S.ok('Reset code sent'); S.render({ force: true });
    });
  });
  S.sub('reset-code', async (f) => {
    const p = S.pend.get(), d = S.validate(f, { code: [V.req('Code'), V.min(6, 'Code')], password: [V.min(6, 'Password')] });
    if (!d) return;
    await S.busy(S.submitBtn(f), async () => {
      S.state.recovering = true;
      const v = await S.sb.auth.verifyOtp(p.email ? { email: p.email, token: d.code, type: 'recovery' } : { phone: p.phone, token: d.code, type: 'sms' });
      if (v.error) { S.state.recovering = false; return S.formErr(f, S.errMsg(v.error)); }
      const u = await S.sb.auth.updateUser({ password: d.password });
      S.state.recovering = false;
      if (u.error) return S.formErr(f, S.errMsg(u.error));
      S.pend.set(null); S.ok('Password updated. You are signed in.');
      await S.afterSignIn();
    });
  });
  S.route('/reset', { mode: 'public', nav: false, title: 'New password', render(c) {
    c.paint('<div class="auth">' + brand() + '<h1>Choose a new password</h1><p class="sub">You opened a reset link. Set a new password to continue.</p><form data-form="reset" novalidate>' +
      pwField('New password', 'new-password') + pwField('Confirm password', 'new-password', 'password2') + '<button class="btn btn-block" type="submit">Save password</button></form></div>');
  } });
  S.sub('reset', async (f) => {
    const d = S.validate(f, { password: [V.min(6, 'Password')], password2: [V.match('password', 'Passwords do not match')] });
    if (!d) return;
    await S.busy(S.submitBtn(f), async () => {
      const { error } = await S.sb.auth.updateUser({ password: d.password });
      if (error) return S.formErr(f, S.errMsg(error));
      S.state.recovering = false; S.ok('Password updated');
      await S.afterSignIn();
    });
  });
})();
