/* SORTED · boot: connects Supabase auth to the router, install prompt, service worker, offline notices */
(function () {
  S.view = document.getElementById('view');
  const nav = document.getElementById('nav'), PUBLIC = /^\/(welcome|login|register|verify|forgot|reset)(\/|\?|$)/;
  const show = (html) => { S.closeSheets(); S.view.innerHTML = html; S.view.classList.add('no-nav'); nav.classList.add('hide'); };

  const fatal = (e) => {
    console.error(e);
    if (!navigator.onLine || /Failed to fetch|NetworkError|Load failed|network/i.test(String((e && e.message) || e))) return show(S.offlineView());
    show('<div class="setup screen"><div style="width:56px;height:56px">' + S.logo() + '</div><h1 class="h1 mt-16">We could not load your account</h1><p class="muted mt-8">' + S.esc(S.errMsg(e)) + '</p>' +
      '<button class="btn mt-16" data-act="reload">Try again</button><button class="btn btn-soft mt-8" data-act="signout-now">Log out</button></div>');
  };
  S.act('signout-now', async () => { try { await S.sb.auth.signOut(); } catch (e) { /* ignore */ } location.reload(); });

  /* ---------- signed-in handling (safe to call many times) ---------- */
  let starting = null;
  S.afterSignIn = (session) => {
    if (starting) return starting;
    starting = (async () => {
      if (S.state.recovering) return;
      if (!session) { const r = await S.sb.auth.getSession(); session = r.data && r.data.session; }
      if (!session) return;
      if (S.state.user && S.state.profile && S.state.user.id === session.user.id) { S.state.user = session.user; return; }
      S.state.user = session.user;
      try { await S.startSession(); } catch (e) { S.state.user = null; S.state.profile = null; return fatal(e); }
      S.pend.set(null);
      // a link opened from a notification may belong to the other mode: follow it
      const p = S.path();
      if (p && !PUBLIC.test(p)) S.adoptMode(p);
      let next = null; try { next = sessionStorage.getItem('sorted.next'); sessionStorage.removeItem('sorted.next'); } catch (e) { /* ignore */ }
      const onAuthScreen = !p || PUBLIC.test(p);
      if (next && onAuthScreen && !PUBLIC.test(next)) { S.adoptMode(next); S.resetStack(next); }
      else if (onAuthScreen) S.resetStack(S.home()); // the sign-in screens are dropped from the back stack
      else S.render();
    })().catch(fatal).finally(() => { starting = null; });
    return starting;
  };

  const onAuth = (event, session) => {
    if (event === 'PASSWORD_RECOVERY') { S.state.recovering = true; setTimeout(() => S.go('/reset', { replace: true, force: true }), 0); return; }
    if (event === 'SIGNED_OUT') {
      setTimeout(() => {
        const was = !!S.state.user; S.endSession(); S.state.recovering = false;
        try { sessionStorage.removeItem('sorted.next'); } catch (e) { /* ignore */ }
        S.resetStack('/welcome', () => { if (was) S.ok('You are logged out', { icon: 'logout' }); }); // nothing from the old session stays reachable with Back
      }, 0);
      return;
    }
    if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') && session) {
      if (S.state.user && S.state.user.id === session.user.id) { S.state.user = session.user; return; }
      if (event === 'SIGNED_IN') setTimeout(() => S.afterSignIn(session), 0);
    }
  };

  /* ---------- install to home screen (Android / Chrome) ---------- */
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; if (S.curPath && /profile/.test(S.curPath)) S.render({ silent: true }); });
  window.addEventListener('appinstalled', () => { deferred = null; S.ok('SORTED is installed on your phone'); });
  S.installItem = () => (deferred ? S.menuItem('phone', 'Install the SORTED app', 'data-act="install-app"', 'Add it to your home screen') : '');
  S.act('install-app', async () => { if (!deferred) return; const d = deferred; deferred = null; d.prompt(); try { await d.userChoice; } catch (e) { /* ignore */ } S.render({ silent: true }); });

  /* ---------- connectivity ---------- */
  window.addEventListener('offline', () => S.bad('You are offline. Some things will not work until you reconnect.'));
  window.addEventListener('online', () => { S.ok('Back online', { icon: 'check' }); if (S.state.user) { S.refreshBadgesSoon(); S.refresh(); } });
  window.addEventListener('unhandledrejection', (e) => console.error('Unhandled', e.reason));

  /* ---------- boot ---------- */
  async function boot() {
    if (S.cfgMissing) return show(S.setupView());
    if (S.libMissing) return show(S.offlineView());
    S.initClient();
    S.initHistory();
    S.sb.auth.onAuthStateChange(onAuth);
    let session = null;
    try { const r = await S.sb.auth.getSession(); session = r.data && r.data.session; } catch (e) { return fatal(e); }
    if (S.state.recovering) return; // the password-reset link is being handled
    if (session) return S.afterSignIn(session);
    const p = S.path();
    if (p && !PUBLIC.test(p)) { try { sessionStorage.setItem('sorted.next', p); } catch (e) { /* ignore */ } }
    S.render();
  }
  boot();

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker not registered', e)); });
  }
})();
