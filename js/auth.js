/* Trade Desk accounts (Supabase).
   - Sign up / log in with email and password (Google too, once switched on).
   - Practice money and School progress sync to the account, so they follow you to any device.
     Practice and School already know how to sync: this file hands them a small database
     through claude.use('db') / claude.use('user'), the same way the Claude version did.
   - Your name and goal live in your profile.
   Off until js/config.js has the Supabase settings. */
(() => {
  const C = window.TD_CONFIG || {};
  const on = !!(C.supabaseUrl && C.supabaseAnonKey && window.supabase && window.supabase.createClient);
  const root = document.querySelector('.tr');
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (v) => '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const LOCAL_KEYS = ['td-practice', 'td-school'];
  const here = () => location.origin + location.pathname;

  const A = { client: null, session: null, user: null, profile: null, ready: null, nameOf: () => 'there' };
  window.TDAuth = A;
  if (!on) { root.dataset.auth = 'off'; return; }

  const sb = A.client = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
  });

  /* ---------- Who is signed in (known before Practice and School start) ---------- */
  A.ready = sb.auth.getSession().then(({ data }) => {
    A.session = data.session || null;
    A.user = A.session ? A.session.user : null;
    return A.user;
  }).catch(() => null);
  const startedAs = A.ready.then((u) => (u ? u.id : null));

  /* ---------- The small database Practice and School save through ---------- */
  const NAMES = new Set(['practice', 'school']);
  const db = {
    doc(path) {
      const parts = String(path).split('/'), name = parts[parts.length - 1], uid = parts[2];
      const ok = () => A.user && uid === A.user.id && NAMES.has(name);
      return {
        async get() {
          if (!ok()) throw new Error('not signed in');
          const { data, error } = await sb.from('user_docs').select('data').eq('user_id', uid).eq('name', name).maybeSingle();
          if (error) throw error;
          return { exists: !!data, data: () => (data ? data.data : undefined), metadata: { fromCache: false } };
        },
        async set(obj) {
          if (!ok()) throw new Error('not signed in');
          const { error } = await sb.from('user_docs').upsert({ user_id: uid, name, data: obj, updated_at: new Date().toISOString() });
          if (error) throw error;
          setSync('saved');
        },
      };
    },
  };
  const user = { id: async () => (A.user ? A.user.id : null) };
  const prevUse = window.claude && window.claude.use;
  window.claude = window.claude || {};
  window.claude.use = async (what) => {
    if (what === 'db' || what === 'user') { const u = await A.ready; return u ? (what === 'db' ? db : user) : null; }
    return prevUse ? prevUse(what) : null;
  };

  /* ---------- Profile: name and goal ---------- */
  async function loadProfile() {
    if (!A.user) return null;
    const { data } = await sb.from('profiles').select('display_name, goal').eq('id', A.user.id).maybeSingle();
    if (data) return (A.profile = data);
    const fresh = { id: A.user.id, display_name: (A.user.user_metadata && A.user.user_metadata.display_name) || (A.user.user_metadata && A.user.user_metadata.full_name) || '', goal: 1000 };
    const { data: made } = await sb.from('profiles').insert(fresh).select('display_name, goal').maybeSingle();
    return (A.profile = made || { display_name: fresh.display_name, goal: fresh.goal });
  }
  async function saveProfile(ch) {
    const { data, error } = await sb.from('profiles').update({ ...ch, updated_at: new Date().toISOString() }).eq('id', A.user.id).select('display_name, goal').maybeSingle();
    if (error) throw error;
    A.profile = data || { ...A.profile, ...ch };
    renderAll();
  }
  const nameOf = A.nameOf = () => (A.profile && A.profile.display_name) || (A.user && A.user.email ? A.user.email.split('@')[0] : 'there');

  /* ---------- Top bar: Log in / Sign up, or your account menu ---------- */
  const slot = document.createElement('div');
  slot.className = 'ac-slot';
  $('.tr-bar').append(slot);
  let menuOpen = false;
  function renderBar() {
    if (!A.user) {
      slot.innerHTML = `<button type="button" class="ac-btn ghost" data-ac="login">Log in</button><button type="button" class="ac-btn" data-ac="signup">Sign up</button>`;
      return;
    }
    const n = nameOf();
    slot.innerHTML = `<button type="button" class="ac-me" data-ac="menu" aria-haspopup="true" aria-expanded="${menuOpen}"><span class="ac-av" aria-hidden="true">${esc(n[0] || '?').toUpperCase()}</span><span class="ac-nm">${esc(n)}</span><span class="ac-sync" id="acSync" title="Your progress is saved to your account"></span></button>
      <div class="ac-menu" role="menu" ${menuOpen ? '' : 'hidden'}>
        <div class="ac-who"><b>${esc(n)}</b><span>${esc(A.user.email || '')}</span></div>
        <button type="button" role="menuitem" data-ac="profile">Name and goal</button>
        <button type="button" role="menuitem" data-ac="logout">Log out</button>
        <button type="button" role="menuitem" class="danger" data-ac="delete">Delete account</button>
      </div>`;
    setSync(syncState);
  }
  let syncState = 'saved';
  function setSync(s) {
    syncState = s;
    const el = $('#acSync');
    if (el) { el.dataset.s = s; el.textContent = s === 'saved' ? 'Synced' : s === 'off' ? 'Offline' : ''; }
  }
  addEventListener('offline', () => setSync('off'));
  addEventListener('online', () => setSync('saved'));
  slot.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ac]');
    if (!b) return;
    const a = b.dataset.ac;
    if (a === 'menu') { menuOpen = !menuOpen; renderBar(); return; }
    menuOpen = false; renderBar();
    if (a === 'login' || a === 'signup') openAuth(a);
    if (a === 'profile') openProfile();
    if (a === 'logout') logout();
    if (a === 'delete') deleteAccount();
  });
  document.addEventListener('click', (e) => { if (menuOpen && !e.composedPath().includes(slot)) { menuOpen = false; renderBar(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menuOpen) { menuOpen = false; renderBar(); } });

  /* ---------- Sign-in dialog ---------- */
  const dlg = document.createElement('dialog');
  dlg.className = 'ac-dlg';
  dlg.setAttribute('aria-labelledby', 'acT');
  root.append(dlg);
  let mode = 'login';
  const G = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z"/></svg>';
  function view() {
    const T = { login: ['Log in', 'Welcome back. Your practice account and lessons are waiting.'], signup: ['Create your account', 'Free. Your practice money, lessons and goal follow you to any device.'], reset: ['Reset your password', 'We’ll email you a link to choose a new one.'], newpw: ['Choose a new password', 'At least 8 characters.'] }[mode];
    const google = C.google && (mode === 'login' || mode === 'signup')
      ? `<button type="button" class="ac-google" data-x="google">${G}Continue with Google</button><div class="ac-or"><span>or</span></div>` : '';
    const fields = mode === 'newpw'
      ? `<label class="ac-f"><span>New password</span><input name="password" type="password" autocomplete="new-password" minlength="8" required></label>`
      : `${mode === 'signup' ? '<label class="ac-f"><span>Your name</span><input name="name" type="text" autocomplete="given-name" maxlength="40" required></label>' : ''}
         <label class="ac-f"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
         ${mode === 'reset' ? '' : `<label class="ac-f"><span>Password</span><input name="password" type="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" minlength="${mode === 'signup' ? 8 : 1}" required></label>`}
         ${mode === 'signup' ? '<label class="ac-agree"><input type="checkbox" name="agree" required><span>I’m 18 or older and I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>, and I’ve read the <a href="risk.html" target="_blank" rel="noopener">risk notice</a>.</span></label>' : ''}`;
    const go = { login: 'Log in', signup: 'Create account', reset: 'Send reset link', newpw: 'Save new password' }[mode];
    const foot = mode === 'login' ? `<button type="button" class="ac-link" data-x="reset">Forgot password?</button><p>New here? <button type="button" class="ac-link" data-x="signup">Create an account</button></p>`
      : mode === 'signup' ? `<p>Already have an account? <button type="button" class="ac-link" data-x="login">Log in</button></p><p class="ac-fine">Free. Your account saves your practice and lessons. Real trading is optional and only happens on your own Coinbase account after you press Confirm.</p>`
      : mode === 'reset' ? `<p><button type="button" class="ac-link" data-x="login">Back to log in</button></p>` : '';
    dlg.innerHTML = `<form class="ac-box" novalidate>
      <button type="button" class="ac-x" data-x="close" aria-label="Close">×</button>
      <h2 id="acT">${T[0]}</h2><p class="ac-sub">${T[1]}</p>
      ${google}${fields}
      <p class="ac-msg" role="alert" hidden></p>
      <button type="submit" class="ac-go">${go}</button>
      <div class="ac-foot">${foot}</div>
    </form>`;
    const first = dlg.querySelector('input');
    if (first) setTimeout(() => first.focus(), 30);
  }
  function msg(t, good) { const m = dlg.querySelector('.ac-msg'); m.hidden = !t; m.textContent = t || ''; m.classList.toggle('good', !!good); }
  function openAuth(m) { mode = m; view(); if (!dlg.open) dlg.showModal(); }
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) { dlg.close(); return; }
    const b = e.target.closest('[data-x]');
    if (!b) return;
    const x = b.dataset.x;
    if (x === 'close') dlg.close();
    else if (x === 'google') sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: here() } }).then(({ error }) => error && msg(plain(error)));
    else { mode = x; view(); }
  });
  const plain = (err) => {
    const m = String((err && err.message) || err || '');
    if (/invalid login credentials/i.test(m)) return 'That email and password don’t match. Try again, or reset your password.';
    if (/email not confirmed/i.test(m)) return 'Confirm your email first: open the link we sent you, then log in.';
    if (/already registered|already been registered/i.test(m)) return 'There’s already an account with that email. Log in instead.';
    if (/password should be at least|weak/i.test(m)) return 'Pick a longer password: at least 8 characters.';
    if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
    if (/fetch|network/i.test(m)) return 'Couldn’t reach the server. Check your internet connection.';
    return m || 'Something went wrong. Try again.';
  };
  dlg.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, go = f.querySelector('.ac-go');
    const v = (n) => (f.elements[n] ? f.elements[n].value.trim() : '');
    if (mode === 'signup' && f.elements.agree && !f.elements.agree.checked) { msg('Tick the box to agree to the Terms and Privacy Policy first.'); return; }
    if (!f.checkValidity()) { msg(mode === 'signup' && v('password').length < 8 ? 'Pick a password with at least 8 characters.' : 'Fill in every box first.'); return; }
    go.disabled = true; msg('');
    try {
      if (mode === 'login') {
        const { error } = await sb.auth.signInWithPassword({ email: v('email'), password: f.elements.password.value });
        if (error) throw error;
        msg('Logged in. Loading your desk…', true);
      } else if (mode === 'signup') {
        const { data, error } = await sb.auth.signUp({ email: v('email'), password: f.elements.password.value, options: { data: { display_name: v('name') }, emailRedirectTo: here() } });
        if (error) throw error;
        if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) throw new Error('already registered');
        if (!data.session) { msg('Almost done: we sent a link to ' + v('email') + '. Open it to confirm your email, and you’ll be logged in.', true); go.disabled = false; return; }
        msg('Account created. Loading your desk…', true);
      } else if (mode === 'reset') {
        const { error } = await sb.auth.resetPasswordForEmail(v('email'), { redirectTo: here() });
        if (error) throw error;
        msg('If that email has an account, a reset link is on its way.', true);
      } else if (mode === 'newpw') {
        const { error } = await sb.auth.updateUser({ password: f.elements.password.value });
        if (error) throw error;
        msg('Password saved.', true);
        setTimeout(() => dlg.close(), 900);
      }
    } catch (err) { msg(plain(err)); }
    go.disabled = false;
  });

  /* ---------- Name and goal dialog ---------- */
  function openProfile() {
    const p = A.profile || {};
    dlg.innerHTML = `<form class="ac-box" data-form="profile" novalidate>
      <button type="button" class="ac-x" data-x="close" aria-label="Close">×</button>
      <h2 id="acT">Name and goal</h2><p class="ac-sub">Your goal is what you’re building your practice account toward. Your progress shows on Home.</p>
      <label class="ac-f"><span>Your name</span><input name="name" type="text" maxlength="40" value="${esc(p.display_name || '')}" required></label>
      <label class="ac-f"><span>Practice goal (dollars)</span><input name="goal" type="text" inputmode="decimal" value="${esc(p.goal || 1000)}" required></label>
      <p class="ac-msg" role="alert" hidden></p>
      <button type="submit" class="ac-go">Save</button>
      <div class="ac-foot"><button type="button" class="ac-link danger" data-del>Delete my account</button></div>
    </form>`;
    if (!dlg.open) dlg.showModal();
    const f = dlg.querySelector('form');
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); e.stopImmediatePropagation();
      const name = f.elements.name.value.trim(), goal = parseFloat(f.elements.goal.value.replace(/[$,\s]/g, ''));
      if (!name) return msg('Add your name first.');
      if (!(goal > 0 && goal < 1e9)) return msg('Set a goal above $0, like 1000.');
      try { await saveProfile({ display_name: name, goal }); msg('Saved.', true); setTimeout(() => dlg.close(), 700); } catch (err) { msg(plain(err)); }
    }, { capture: true });
    f.querySelector('[data-del]').addEventListener('click', () => deleteAccount());
  }

  /* ---------- Delete account: the login and everything saved with it ---------- */
  async function deleteAccount() {
    if (!A.user) return;
    const typed = prompt('Delete your Trade Desk account?\n\nThis removes your login, name, goal, practice account, lesson progress and alerts. It can’t be undone. Your Coinbase account isn’t touched (you can delete your API key on Coinbase).\n\nType DELETE to confirm.');
    if (typed == null) return;
    if (typed.trim().toUpperCase() !== 'DELETE') { alert('Nothing was deleted. Type DELETE to confirm.'); return; }
    try {
      const { data } = await sb.auth.getSession();
      const tok = data && data.session && data.session.access_token;
      const r = await fetch(C.supabaseUrl.replace(/\/$/, '') + '/functions/v1/alerts', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.supabaseAnonKey, Authorization: 'Bearer ' + tok }, body: JSON.stringify({ action: 'delete_account' }) }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (!r || !r.ok || !j.ok) {
        // the account service isn't reachable: still remove everything saved, and say the login remains
        await sb.from('alerts').delete().eq('user_id', A.user.id).then(() => {}, () => {});
        await sb.from('user_docs').delete().eq('user_id', A.user.id);
        await sb.from('profiles').delete().eq('id', A.user.id);
        alert('Your saved data was deleted, but your login couldn’t be removed right now. Try Delete account again later, or contact us from the Privacy page.');
      } else alert('Your account was deleted.');
      await logout();
    } catch (err) { alert(plain(err)); }
  }

  /* ---------- Home: your desk at a glance ---------- */
  const card = document.createElement('section');
  card.className = 'hm-me';
  card.setAttribute('aria-label', 'Your desk');
  card.hidden = true;
  ($('#hmMine') || $('#tab-home')).appendChild(card);
  function practiceValue() {
    const t = ($('#aVal') || {}).textContent || '';
    const n = parseFloat(t.replace(/[^0-9.\-]/g, ''));
    return isFinite(n) && n > 0 ? n : NaN;
  }
  function lessonsDone() {
    try { const s = JSON.parse(localStorage.getItem('td-school') || '{}'); return Object.keys(s.done || {}).length; } catch { return 0; }
  }
  function renderCard() {
    card.hidden = !A.user;
    if (!A.user) return;
    const val = practiceValue(), goal = Number((A.profile && A.profile.goal) || 1000);
    const pct = isFinite(val) ? Math.max(0, Math.min(100, (val / goal) * 100)) : 0;
    card.innerHTML = `<div class="hm-me-row">
        <div class="hm-me-k"><span>Practice account</span><b>${isFinite(val) ? money(val) : '—'}</b></div>
        <div class="hm-me-k hm-me-goal"><span>Practice goal · ${money(goal)} <button type="button" class="ac-link" data-ac2="goal">Change</button></span>
          <div class="hm-me-bar" role="img" aria-label="${pct.toFixed(0)}% of your goal"><i style="width:${pct.toFixed(2)}%"></i></div>
          <em>${isFinite(val) ? `${pct.toFixed(1)}% of the way` : 'Open Practice to load your account'}</em></div>
        <div class="hm-me-k"><span>Lessons done</span><b>${lessonsDone()} of 19</b></div>
        <div class="hm-me-acts"><button type="button" class="ap-btn" data-goto="tab-practice">Practice</button><button type="button" class="ap-btn ghost" data-goto="tab-school">Lessons</button></div>
      </div>`;
  }
  card.addEventListener('click', (e) => { if (e.target.closest('[data-ac2=goal]')) openProfile(); });
  setInterval(() => { if (A.user && root.dataset.tab === 'tab-home' && !document.hidden) renderCard(); }, 3000);

  function renderAll() { root.dataset.auth = A.user ? 'in' : 'out'; renderBar(); renderCard(); }

  /* ---------- Log out: clear this device's copy so the next person starts fresh ---------- */
  async function logout() {
    try { await sb.auth.signOut(); } catch {}
    try { if (window.TDLive) await window.TDLive.forgetAll(); } catch {}
    for (const k of LOCAL_KEYS) { try { localStorage.removeItem(k); } catch {} }
    location.reload();
  }

  /* ---------- React to sign-in, sign-out and password-reset links ---------- */
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') { A.session = session; A.user = session && session.user; openAuth('newpw'); return; }
    startedAs.then((was) => {
      const now = session ? session.user.id : null;
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') { A.session = session; return; }
      if (now !== was) {
        // a different person is now signed in (or nobody): start the page again so Practice and School load the right progress
        if (!now) { for (const k of LOCAL_KEYS) { try { localStorage.removeItem(k); } catch {} } try { if (window.TDLive) window.TDLive.forgetAll(); } catch {} }
        setTimeout(() => location.reload(), 300);
      }
    });
  });

  A.ready.then(async () => {
    renderAll();
    if (A.user) { try { await loadProfile(); } catch {} renderAll(); }
    // came back from an email link: clean the address bar
    if (/[?&](code|error_description)=/.test(location.search)) history.replaceState(null, '', here() + location.hash);
  });
})();
