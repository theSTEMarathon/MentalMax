/* Mental Max: sign in, multiplayer rooms, timer and live chat.
   Uses Firebase Authentication and Realtime Database. The project config is in firebase-config.js.
   Without a config, the games and the solo timer still work.

   What a room looks like in the database:
   rooms/CODE/state/meta      { host, createdAt }
   rooms/CODE/state/members   uid: { name, badge, joinedAt, online }
   rooms/CODE/state/round     { n, game, seed, startAt, status }          host writes
                              plus { gid, title } when game is 'custom' (one a player made)
   rooms/CODE/state/timer     { length, left, endsAt, state }             host writes
   rooms/CODE/state/progress  uid: { n, score, step, done }               each player writes their own
   rooms/CODE/chat            id: { uid, name, text, at }
   games/CODE                 { owner, by, title, about, type, art, items, at }   shared games, only the owner writes
   users/UID                  { name, joined, seen, games, points }   each signed-in player's summary, for the admin dashboard
   admins/UID                 true   added by hand in the Firebase console; only these accounts see the dashboard */
{
'use strict';
const { $, $$, esc, badge, GAMES, hooks, plural } = MentalMax, MM = MentalMax;
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const SAVED_ROOM = 'mentalmax.room', MIN = 60000;

const config = typeof firebaseConfig === 'undefined' ? null : firebaseConfig;
// off: no config yet, loading, ready, failed
let cloud = !config?.apiKey ? 'off' : !config.databaseURL ? 'nodb' : 'loading';
let A, D, auth, db;          // Firebase Auth and Database modules, and their instances
let user = null;             // signed-in account
let clockGap = 0;            // server time minus this device's time
let connected = false;
let room = null;             // { code, state, joinedAt, stop: [], handled }
const now = () => Date.now() + clockGap;
const uid = () => user?.uid;
const verified = () => !!user?.emailVerified; // Google accounts are verified already
const isHost = () => !!room?.state && room.state.meta.host === uid();
const members = () => Object.entries(room?.state?.members || {}).map(([id, m]) => ({ id, ...m })).sort((a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : 1));
const at = path => D.ref(db, `rooms/${room.code}/${path}`);

/* ---------- Buttons and panels ---------- */
let openPanel = null;
const body = k => $(`#p-${k} .dbody`);
function toggle(k, focus = true) {
  const was = openPanel;
  openPanel = k === was ? null : k;
  $$('#dock button').forEach(b => {
    const on = b.dataset.panel === openPanel;
    b.setAttribute('aria-expanded', on); $('#p-' + b.dataset.panel).hidden = !on;
  });
  if (openPanel === 'chat') { unread = 0; showUnread(); }
  draw();
  if (openPanel === 'chat') scrollChat(true);
  if (!focus) return;
  if (openPanel) $('#p-' + openPanel).focus({ preventScroll: true });
  else if (was) $(`#dock [data-panel=${was}]`).focus({ preventScroll: true });
}
const open = (k, focus) => { if (openPanel !== k) toggle(k, focus); };
$$('#dock button').forEach(b => b.onclick = () => toggle(b.dataset.panel));
$$('.close').forEach(b => b.onclick = () => toggle(openPanel));
addEventListener('keydown', e => { if (e.key === 'Escape' && openPanel && !$('dialog[open]')) toggle(openPanel); });

let toastTimer;
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 4500);
}
// Redraws only when something changed, so typing and focus are not interrupted
function fill(el, html) {
  if (!el || el.drawn === html) return;
  const id = document.activeElement?.id, inside = el.contains(document.activeElement);
  el.drawn = html; el.innerHTML = html;
  if (inside && id) document.getElementById(id)?.focus({ preventScroll: true });
}
const err = (form, text) => { $('.err', form).textContent = text; };
async function busy(btn, work) { btn.disabled = true; try { return await work(); } finally { btn.disabled = false; } }

// Says why a feature can't be used yet. Returns '' when it can
function gate(what) {
  if (cloud === 'off') return `<p><b>Not set up yet.</b> ${what} needs a Firebase project. Paste your config into <b>firebase-config.js</b>. The steps are in README.md.</p>`;
  if (cloud === 'nodb') return '<p><b>The config has no databaseURL.</b> Create a Realtime Database in Firebase, then copy the config again into <b>firebase-config.js</b>.</p>';
  if (cloud === 'loading') return '<p>Connecting…</p>';
  if (cloud === 'failed') return '<p><b>Could not reach Firebase.</b> Check your internet connection and reload the page. The games still work.</p>';
  if (!user && what !== 'Sign in') return `<p>Sign in first. ${what} is for signed-in players only.</p><button class="btn main" type="button" id="toAuth">Sign in</button>`;
  if (!verified() && what !== 'Sign in') return `<p>Verify your email first. ${what} is for players with a verified email.</p><button class="btn main" type="button" id="toAuth">Verify my email</button>`;
  return '';
}

/* ---------- 1. Sign in ---------- */
let signUp = false;
const myName = () => (user?.displayName || user?.email?.split('@')[0] || 'Player').slice(0, 20);
const AUTH_ERRORS = {
  'auth/invalid-credential': 'That email and password do not match. Try again or reset the password.',
  'auth/wrong-password': 'That email and password do not match. Try again or reset the password.',
  'auth/user-not-found': 'There is no account with that email. Choose Sign up to make one.',
  'auth/email-already-in-use': 'That email already has an account. Choose Log in instead.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/password-does-not-meet-requirements': 'That password is too simple for this site. Make it longer, with letters and numbers.',
  'auth/invalid-email': 'Check the email address.',
  'auth/missing-password': 'Type your password.',
  'auth/user-token-expired': 'Please log in again.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/popup-blocked': 'The browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/popup-closed-by-user': 'The Google window was closed before sign-in finished.',
  'auth/cancelled-popup-request': 'The Google window was closed before sign-in finished.',
  'auth/operation-not-allowed': 'This way of signing in is turned off. Turn it on in Firebase under Authentication, Sign-in method.',
  'auth/unauthorized-domain': `Google sign-in is not allowed from ${location.hostname || 'a local file'}. Add it in Firebase under Authentication, Settings, Authorized domains.`,
  'auth/operation-not-supported-in-this-environment': 'Google sign-in needs the app to run from a web address, not a file. See README.md.'
};
const authError = e => AUTH_ERRORS[e.code] || `Sign-in did not work (${e.code || e.message}). Try again.`;

function drawAuth() {
  const g = gate('Sign in');
  fill(body('auth'), g || (user && !verified() ? `
    <h3>${sentAt ? 'Check your email' : 'Verify your email'}</h3>
    <p>${sentAt ? `We sent a link to <b>${esc(user.email)}</b>. Open it, then come back here.` : `To use Multiplayer, Live chat and game sharing, confirm that <b>${esc(user.email)}</b> is yours. We will send you a link to click.`}</p>
    ${sentAt ? '<p class="note">Nothing there after a minute? Look in Spam or Promotions.</p><button class="btn main" type="button" id="checkMail">I clicked the link</button>' : ''}
    <button class="btn ${sentAt ? '' : 'main'}" type="button" id="sendMail">${sentAt ? 'Send it again' : 'Send the link'}</button>
    <p class="err" role="alert"></p>
    <button class="link" type="button" id="logout">Use a different account</button>` : user ? `
    <p>Signed in as</p><h3>${esc(myName())}</h3><p class="note">${esc(user.email || '')}</p>
    <p>Your email is verified. You can use Multiplayer and Live chat, and share games you make. Your scores still stay on this device.</p>
    <button class="btn" type="button" id="logout">Log out</button>` : `
    <div class="seg"><button type="button" id="tabIn" aria-pressed="${!signUp}">Log in</button><button type="button" id="tabUp" aria-pressed="${signUp}">Sign up</button></div>
    <form id="authForm" novalidate>
      ${signUp ? '<div><label class="f" for="aName">Name other players will see</label><input id="aName" maxlength="20" autocomplete="nickname"></div>' : ''}
      <div><label class="f" for="aMail">Email</label><input id="aMail" type="email" autocomplete="email" inputmode="email"></div>
      <div><label class="f" for="aPass">Password</label><input id="aPass" type="password" autocomplete="${signUp ? 'new-password' : 'current-password'}"></div>
      <p class="err" role="alert"></p>
      <button class="btn main">${signUp ? 'Sign up' : 'Log in'}</button>
    </form>
    ${signUp ? '' : '<button class="link" type="button" id="forgot">Reset my password</button>'}
    <p class="or">or</p>
    <button class="btn" type="button" id="google">Continue with Google</button>`));
  const b = $('#dock [data-panel=auth]');
  $('.lbl', b).textContent = !user ? 'Sign in' : verified() ? myName() : 'Verify email';
  b.setAttribute('aria-label', !user ? 'Sign in' : verified() ? `Signed in as ${myName()}` : 'Verify your email');
  b.classList.toggle('live', !!user);
  $('#h-auth').textContent = user ? 'Your account' : 'Sign in';
  waitToSend();
}
function setTab(up) { const mail = $('#aMail').value; signUp = up; drawAuth(); $('#aMail').value = mail; }
function signedIn() {
  signUp = false;
  MM.ensurePlayer(myName(), uid());
  if ($('.login') || location.hash === '#login' || !location.hash) MM.arrive();
  draw(); toast(verified() ? `Signed in as ${myName()}.` : sentAt ? 'Account made. Check your email for the link.' : 'Signed in. Verify your email to play with others.');
}

// Email verification. Firebase sends the email and hosts the page behind the link
let sentAt = 0, checking = false;
const WAIT = 60000; // between two emails
function waitToSend() { // counts down on the button
  const b = $('#sendMail'); if (!b || !sentAt) return;
  const left = Math.ceil((sentAt + WAIT - Date.now()) / 1000);
  b.disabled = left > 0; b.textContent = left > 0 ? `Send it again in ${left}s` : 'Send it again';
}
async function sendLink() {
  // The link's page offers a way back to the app. Firebase refuses addresses that are not in Authorized domains, so then send it without one
  try { await A.sendEmailVerification(user, { url: location.origin + location.pathname }); }
  catch (e) { if (/continue-uri/.test(e.code)) await A.sendEmailVerification(user); else throw e; }
  sentAt = Date.now();
}
async function onSendLink(b) {
  await busy(b, async () => { try { await sendLink(); drawAuth(); toast('Link sent. Check your email.'); } catch (e) { err(body('auth'), authError(e)); } });
  waitToSend();
}
// The database rules read the sign-in token, so it has to be renewed once the email is verified
async function freshToken(u) { if (u.emailVerified && !(await u.getIdTokenResult()).claims.email_verified) await u.getIdToken(true); }
async function checkVerified(asked) {
  if (!user || verified() || checking) return;
  checking = true;
  try {
    await A.reload(user); await freshToken(user);
    if (verified()) { sentAt = 0; draw(); toast('Email verified. You can play with others now.'); }
    else if (asked) err(body('auth'), 'Not verified yet. Open the link in the email first.');
  } catch (e) { if (asked) err(body('auth'), authError(e)); } finally { checking = false; }
}
addEventListener('focus', () => checkVerified());
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVerified(); });
setInterval(() => { waitToSend(); if (sentAt && openPanel === 'auth' && !document.hidden && Date.now() - sentAt < 10 * MIN && Math.floor(Date.now() / 1000) % 5 === 0) checkVerified(); }, 1000);
async function logOut() {
  if (room) await leave();
  sentAt = 0; await A.signOut(auth); toast('Logged out.');
}
async function onAuthSubmit(form) {
  const mail = $('#aMail').value.trim(), pass = $('#aPass').value, name = $('#aName')?.value.trim();
  if (signUp && !name) { err(form, 'Type a name.'); $('#aName').focus(); return; }
  if (!mail) { err(form, 'Type your email address.'); $('#aMail').focus(); return; }
  if (!pass) { err(form, 'Type your password.'); $('#aPass').focus(); return; }
  err(form, '');
  await busy($('.btn', form), async () => {
    try {
      if (signUp) { const c = await A.createUserWithEmailAndPassword(auth, mail, pass); await A.updateProfile(c.user, { displayName: name }); user = c.user; try { await sendLink(); } catch (e) { console.warn('Verification email', e); } } else await A.signInWithEmailAndPassword(auth, mail, pass);
      signedIn();
    } catch (e) { err(form, authError(e)); }
  });
}
async function onGoogle() {
  try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); signedIn(); } catch (e) { err(body('auth'), authError(e)); }
}
async function onForgot() {
  const mail = $('#aMail').value.trim();
  if (!mail) { err(body('auth'), 'Type your email address above, then choose Reset my password.'); $('#aMail').focus(); return; }
  try { await A.sendPasswordResetEmail(auth, mail); err(body('auth'), ''); toast('If that email has an account, a reset link is on its way.'); } catch (e) { err(body('auth'), authError(e)); }
}

/* ---------- 2. Multiplayer rooms ---------- */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0 or 1, which look alike
const newCode = (size = 6) => [...crypto.getRandomValues(new Uint8Array(size))].map(n => LETTERS[n % 32]).join('');
const meAsMember = () => ({ name: myName(), badge: MM.player()?.badge ?? 0, online: true });
const idleTimer = length => ({ length, left: length, endsAt: 0, state: 'idle' });
let pickGame = 'ink'; // a built-in game's id, or the code of a shared one
const sharedGames = () => (MM.player()?.made || []).filter(c => c.code);

async function createRoom() {
  for (let i = 0; i < 3; i++) {
    const code = newCode();
    try {
      await D.set(D.ref(db, `rooms/${code}`), { state: {
        meta: { host: uid(), createdAt: D.serverTimestamp() },
        members: { [uid()]: { ...meAsMember(), joinedAt: D.serverTimestamp() } },
        timer: idleTimer(3 * MIN)
      } });
      enterRoom(code); return;
    } catch (e) { if (i === 2) toast(dbError(e, 'Could not create a room.')); }
  }
}
async function joinRoom(code) {
  const ref = D.ref(db, `rooms/${code}/state/members/${uid()}`);
  // Already a member (came back after leaving the page)? Keep the place. Otherwise join as new
  try { await D.update(ref, meAsMember()); } catch { await D.set(ref, { ...meAsMember(), joinedAt: D.serverTimestamp() }); }
  enterRoom(code);
}
const dbError = (e, text) => /permission/i.test(e.code + e.message) ? `${text} Firebase refused it. Check that the rules from database.rules.json are published.` : `${text} Check your connection and try again.`;

function enterRoom(code) {
  room = { code, state: null, joinedAt: now(), stop: [], handled: 0 };
  try { sessionStorage.setItem(SAVED_ROOM, code); } catch { /* the room just won't survive a reload */ }
  messages.clear(); unread = 0;
  room.stop.push(D.onValue(at('state'), s => onState(s.val()), () => closed('You are no longer in that room.')));
  listenChat();
  presence();
  draw();
}
// Marks this player away if the connection drops, the tab closes or the phone sleeps
async function presence() {
  if (!room || !connected) return;
  const online = at(`state/members/${uid()}/online`);
  try { await D.onDisconnect(online).set(false); await D.set(online, true); } catch { /* onState reports a lost room */ }
}
function closed(why) {
  if (!room) return;
  const playing = MM.session()?.match;
  room.stop.forEach(f => f()); room = null; clearTimeout(takeOver); takeOver = 0;
  try { sessionStorage.removeItem(SAVED_ROOM); } catch { /* nothing saved */ }
  messages.clear(); unread = 0; showUnread(); solo = idleTimer(solo.length); MM.pause(false);
  if (playing) MM.go('games');
  draw(); if (why) toast(why);
}
async function leave() {
  const { code, state } = room, id = uid(), others = members().filter(m => m.id !== id && m.online), wasHost = isHost();
  const base = D.ref(db, `rooms/${code}`), mine = D.ref(db, `rooms/${code}/state/members/${id}/online`);
  closed('You left the room.');
  try {
    await D.onDisconnect(mine).cancel();
    if (!others.length && wasHost) { await D.remove(base); return; } // last one out closes the room
    const change = { [`state/members/${id}`]: null };
    if (state?.progress?.[id]) change[`state/progress/${id}`] = null;
    if (wasHost) change['state/meta/host'] = others[0].id;
    await D.update(base, change);
  } catch (e) { console.warn('Leaving the room', e); }
}

let takeOver = 0;
function onState(state) {
  if (!room) return;
  if (!state?.meta || !state.members?.[uid()]) { closed('The room was closed.'); return; }
  const before = room.state, wasHost = isHost(); room.state = state;
  if (before) {
    for (const [id, m] of Object.entries(state.members)) {
      const old = before.members[id];
      if (id !== uid() && (!old || (m.online && !old.online))) toast(`${m.name} ${old ? 'is back' : 'joined'}.`);
      if (old?.online && !m.online && id !== uid()) toast(`${m.name} lost connection.`);
    }
    for (const [id, m] of Object.entries(before.members)) if (!state.members[id]) toast(`${m.name} left the room.`);
    if (!wasHost && isHost()) toast('You are the host now.');
  }
  if (!state.members[uid()].online && connected) presence();

  // If the host disappears, the player who has been here longest takes over
  const host = state.members[state.meta.host];
  if (host?.online) { clearTimeout(takeOver); takeOver = 0; }
  else if (!takeOver && members().find(m => m.online)?.id === uid()) {
    takeOver = setTimeout(() => {
      takeOver = 0;
      if (room && !room.state.members[room.state.meta.host]?.online) D.set(at('state/meta/host'), uid()).catch(() => {});
    }, 5000);
  }

  const r = state.round;
  if (r?.status === 'playing' && room.handled !== r.n) {
    room.handled = r.n;
    const mine = state.progress?.[uid()];
    if (mine?.n === r.n) { if (!mine.done) sendProgress(r.n, mine.score, mine.step, true); } // came back mid-round
    else if (state.members[uid()].joinedAt < r.startAt && r.startAt - now() > -8000) beginRound(r);
  }
  if (r?.status === 'done' && MM.session()?.match?.n === r.n) MM.endRun('The round is over.');
  tick(); draw();
}
// The host closes the round once everyone still here has finished
function endIfAllDone() {
  const r = room?.state?.round;
  if (!isHost() || r?.status !== 'playing' || now() < r.startAt + 2500 || room.closing === r.n) return;
  if (players().filter(p => p.online).every(p => p.done)) { room.closing = r.n; endRound(); }
}
// People who took part in the current round, best score first
function players() {
  const s = room?.state, n = s?.round?.n;
  return members().filter(m => s.progress?.[m.id]?.n === n && n).map(m => ({ ...m, ...s.progress[m.id] })).sort((a, b) => b.score - a.score);
}
const sendProgress = (n, score, step, done) => room && D.set(at(`state/progress/${uid()}`), { n, score, step, done }).catch(() => {});

async function beginRound(r) {
  MM.ensurePlayer(myName(), uid());
  sendProgress(r.n, 0, 0, false);
  if (openPanel && (openPanel !== 'chat' || innerWidth < 1100)) toggle(openPanel, false);
  let made = null;
  if (r.game === 'custom') {
    try { made = window.cleanGame(await hooks.loadGame(r.gid)); } catch { /* told below */ }
    if (room?.state?.round?.n !== r.n || room.state.round.status !== 'playing') return; // ended while loading
    if (!made) { toast('That game did not open. You are out for this round.'); sendProgress(r.n, 0, 0, true); return; }
  }
  MM.startMatch({ n: r.n, game: made ? 'room' : r.game, seed: r.seed, startsAt: performance.now() + r.startAt - now() }, made);
}
function startRound() {
  const s = room.state, length = s.timer.length, startAt = Math.round(now()) + 4000;
  const made = sharedGames().find(c => c.code === pickGame), what = made ? { game: 'custom', gid: made.code, title: made.title } : { game: GAMES[pickGame] ? pickGame : 'ink' };
  return D.update(at('state'), {
    round: { n: (s.round?.n || 0) + 1, ...what, seed: Math.floor(Math.random() * 1e9), startAt, status: 'playing' },
    timer: { length, left: length, endsAt: startAt + length, state: 'running' }
  }).catch(e => toast(dbError(e, 'Could not start the round.')));
}
function endRound(timeUp) {
  const { timer, round } = room.state, change = { timer: timeUp ? { ...timer, left: 0, endsAt: 0, state: 'over' } : idleTimer(timer.length) };
  if (round?.status === 'playing') change['round/status'] = 'done';
  return D.update(at('state'), change).catch(() => {});
}
hooks.progress = g => sendProgress(g.match.n, g.score, g.step, false);
hooks.left = g => sendProgress(g.match.n, g.score, g.step, true);
hooks.finished = (m, score) => { sendProgress(m.n, score, MM.gameOf(m.game).rounds, true); draw(); };
hooks.openRoom = () => open('room');

const ranking = () => `<ol class="who">${players().map(p => `<li class="${p.online ? '' : 'away'}">${badge(p.badge)}<span><b>${esc(p.name)}${p.id === uid() ? ' (you)' : ''}</b>${p.done ? 'Finished' : p.online ? 'Still playing' : 'Lost connection'}</span><span class="pt">${p.score}</span></li>`).join('')}</ol>`;
const lengths = (on, off) => `<div class="mins"><span>Minutes</span><div class="seg" role="group" aria-label="Minutes">${[1, 2, 3, 5, 10].map(m => `<button type="button" data-min="${m}" aria-pressed="${on === m * MIN}" ${off ? 'disabled' : ''} aria-label="${plural(m, 'minute')}">${m}</button>`).join('')}</div></div>`;

function drawRoom() {
  const g = gate('Multiplayer'), el = body('room'), s = room?.state;
  const b = $('#dock [data-panel=room]');
  b.classList.toggle('live', !!room);
  $('.lbl', b).textContent = room ? `Room (${members().filter(m => m.online).length})` : 'Multiplayer';
  b.setAttribute('aria-label', room ? `Multiplayer, in room ${room.code}` : 'Multiplayer');
  if (g) return fill(el, g);
  if (!room) return fill(el, `
    <p>Everyone in a room plays the same questions at the same time.</p>
    <button class="btn main" type="button" id="create">Create a room</button>
    <p class="or">or join a friend</p>
    <form id="joinForm" novalidate><div><label class="f" for="code">Room code</label><input id="code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false"></div>
    <p class="err" role="alert"></p><button class="btn">Join room</button></form>`);
  if (!s) return fill(el, '<p>Opening the room…</p>');
  const r = s.round, playing = r?.status === 'playing', host = s.members[s.meta.host], scores = !!r && players().length;
  fill(el, `
    <div class="code"><span>Room code</span><b>${room.code}</b><button class="btn" type="button" id="copy">Copy code</button></div>
    ${connected ? '' : '<p class="err" role="alert">Connection lost. Trying to reconnect…</p>'}
    ${scores ? `<h3>${esc(r.title || GAMES[r.game]?.name || 'Round')}: ${playing ? 'scores so far' : 'results'}</h3>${ranking()}` : ''}
    <h3>In the room</h3>
    <ul class="who">${members().map(m => `<li class="${m.online ? '' : 'away'}">${badge(m.badge)}<span><b>${esc(m.name)}${m.id === uid() ? ' (you)' : ''}</b>${[m.id === s.meta.host ? 'Host' : '', m.online ? '' : 'Away'].filter(Boolean).join(', ') || 'Here'}</span></li>`).join('')}</ul>
    ${playing ? (isHost() ? '<button class="btn" type="button" id="stopRound">End the round now</button>' : '') : isHost() ? `
      <h3>${r ? 'Next round' : 'First round'}</h3>
      <div class="games" role="group" aria-label="Game">${Object.entries(GAMES).map(([id, x]) => `<button type="button" data-game="${id}" style="--c:${x.colour}" aria-pressed="${id === pickGame}">${x.name}</button>`).join('')}${sharedGames().map(c => `<button type="button" data-game="${c.code}" style="--c:${GAMES[c.art].colour}" aria-pressed="${c.code === pickGame}">${esc(c.title)}</button>`).join('')}</div>
      ${sharedGames().length ? '' : '<p class="note">Want to play a game you made? Share it in My games and it shows up here.</p>'}
      ${lengths(s.timer.length)}
      <button class="btn main" type="button" id="startRound">Start round</button>` : `<p>${esc(host?.name || 'The host')} picks the next game.</p>`}
    <button class="btn" type="button" id="leave">Leave room</button>`);
}
function drawLive() {
  const live = $('#live'), m = MM.session()?.match;
  if (live) { live.hidden = !m || !room; if (m && room) fill(live, players().map(p => `<span class="${p.id === uid() ? 'you' : ''}">${esc(p.name)} <b>${p.score}</b></span>`).join('')); }
  const board = $('#board');
  if (board && room?.state?.round) {
    const wait = players().filter(p => !p.done && p.online).length;
    fill(board, `<h2>${wait ? `Waiting for ${plural(wait, 'player')}` : 'Round results'}</h2>${ranking()}`);
  }
}

/* ---------- 3. Timer ---------- */
let solo = idleTimer(3 * MIN); // used when not in a room. Same shape as the room timer
const timer = () => room?.state?.timer || solo;
const leftOn = t => t.state === 'running' ? Math.max(0, Math.min(t.length, t.endsAt - now())) : t.left;
const show = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function setTimer(t) {
  if (!room) { solo = t; tick(); draw(); return; }
  if (isHost()) D.set(at('state/timer'), t).catch(e => toast(dbError(e, 'Could not change the timer.')));
}
const timerDo = {
  start() { const t = timer(), left = t.state === 'over' ? t.length : t.left; setTimer({ length: t.length, left, endsAt: Math.round(now() + left), state: 'running' }); },
  pause() { const t = timer(); setTimer({ length: t.length, left: Math.round(leftOn(t)), endsAt: 0, state: 'paused' }); },
  reset() { setTimer(idleTimer(timer().length)); }
};
function drawTimer() {
  const t = timer(), locked = !!room && !isHost(), left = leftOn(t), host = room?.state?.members[room.state.meta.host];
  const on = t.state === 'running', say = { idle: room ? 'Starts by itself when a round starts.' : 'When time runs out, the game ends and shows your score.', running: 'Counting down.', paused: 'Paused. The game waits too.', over: 'Time is up.' }[t.state];
  fill(body('timer'), `<div class="clock" role="timer" aria-label="Time left"></div><p style="text-align:center">${say}</p>
    ${locked ? `<p>Only the host${host ? `, ${esc(host.name)},` : ''} can control the timer. Everyone sees the same time.</p>` : `
    <div class="two"><button class="btn main" type="button" id="${on ? 'tPause' : 'tStart'}">${on ? 'Pause' : t.state === 'paused' ? 'Resume' : 'Start'}</button><button class="btn" type="button" id="tReset">Reset</button></div>
    ${lengths(t.length, on || t.state === 'paused')}
    ${on || t.state === 'paused' ? '<p class="note">Reset to change the length.</p>' : ''}`}`);
  $('.clock').textContent = show(left);
  const b = $('#dock [data-panel=timer]');
  $('.lbl', b).textContent = t.state === 'idle' ? 'Timer' : t.state === 'over' ? 'Time up' : show(left);
  b.setAttribute('aria-label', t.state === 'idle' ? 'Timer' : `Timer, ${t.state === 'over' ? 'time is up' : t.state}`);
  b.classList.toggle('live', t.state !== 'idle');
}
function tick() {
  const t = timer(), game = MM.session();
  const canResume = !room || isHost();
  MM.pause(t.state === 'paused' && !!game && (!room || !!game.match), `<h2>Paused</h2>${canResume ? '<button class="btn main" type="button" id="resume">Resume</button>' : '<p>The host paused the timer.</p>'}`);
  if (t.state === 'running' && leftOn(t) <= 0) {
    if (!room) { solo = { ...t, left: 0, endsAt: 0, state: 'over' }; if (game) MM.endRun('Time is up.'); else open('timer', false); toast('Time is up.'); }
    else {
      if (game?.match) MM.endRun('Time is up.');
      if (isHost() && room.ended !== t.endsAt) { room.ended = t.endsAt; endRound(true); }
    }
  }
  endIfAllDone(); drawTimer(); drawLive();
}
setInterval(tick, 250);

/* ---------- 4. Live chat ---------- */
let unread = 0;
const messages = new Map();
function showUnread() {
  const b = $('#dock .unread'); b.hidden = !unread; b.textContent = unread > 99 ? '99+' : unread;
  $('#dock [data-panel=chat]').setAttribute('aria-label', unread ? `Live chat, ${plural(unread, 'unread message')}` : 'Live chat');
}
function listenChat() {
  const q = D.query(at('chat'), D.limitToLast(100)), since = room.joinedAt;
  const gone = () => {};
  room.stop.push(
    D.onChildAdded(q, s => {
      const m = s.val(); messages.set(s.key, m);
      if (m.uid !== uid() && m.at > since && openPanel !== 'chat') { unread++; showUnread(); }
      drawChat();
    }, gone),
    D.onChildChanged(q, s => { messages.set(s.key, s.val()); }, gone),
    D.onChildRemoved(q, s => { messages.delete(s.key); drawChat(); }, gone));
}
function scrollChat(force) {
  const log = $('.log'); if (log && (force || log.scrollHeight - log.scrollTop - log.clientHeight < 140)) log.scrollTop = log.scrollHeight;
}
function drawChat() {
  const el = body('chat'), g = gate('Live chat');
  if (g || !room) return fill(el, `<div class="gate">${g || '<p>Chat is for players in the same room. Create a room or join one to start.</p><button class="btn main" type="button" id="toRoom">Open Multiplayer</button>'}</div>`);
  fill(el, `<div class="log" role="log" aria-label="Messages" tabindex="0"></div><form id="chatForm"><input id="say" maxlength="300" autocomplete="off" aria-label="Message" placeholder="Message the room"><button class="btn main">Send</button></form>`);
  const log = $('.log', el), mineLast = [...messages.values()].at(-1)?.uid === uid();
  const near = log.scrollHeight - log.scrollTop - log.clientHeight < 140;
  fill(log, messages.size ? [...messages.values()].map(m => `<div class="msg ${m.uid === uid() ? 'me' : ''}"><div><b>${esc(m.name)}</b><time>${new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></div><p>${esc(m.text)}</p></div>`).join('') : '<p>No messages yet. Say hello.</p>');
  scrollChat(near || mineLast);
}
async function sendChat() {
  const box = $('#say'), text = box.value.trim();
  if (!text || !room) return;
  box.value = '';
  try { await D.push(at('chat'), { uid: uid(), name: room.state.members[uid()].name, text, at: D.serverTimestamp() }); } catch (e) { if (!box.value) box.value = text; toast(dbError(e, 'That message was not sent.')); }
}

/* ---------- 5. Sharing made games ---------- */
let wakeUp; const started = new Promise(r => wakeUp = r); // settles once Firebase has loaded or failed
const plain = h => Object.assign(document.createElement('p'), { innerHTML: h }).textContent;
const say = text => Object.assign(new Error(text), { shown: true });
MM.toast = toast;
hooks.me = uid;

/* ---------- 6. Player records and admin access ---------- */
// Each signed-in player keeps a small summary, so the admin dashboard can count players and games
async function saveRecord() {
  if (!user) return;
  const p = MM.player(), ref = D.ref(db, 'users/' + uid()), games = p ? p.plays.length : 0, points = p ? p.total : 0;
  const now = { name: myName(), seen: D.serverTimestamp(), games, points };
  try { if ((await D.get(ref)).exists()) await D.update(ref, now); else await D.set(ref, { ...now, joined: D.serverTimestamp() }); } catch (e) { console.warn('Player record', e); }
}
hooks.played = () => saveRecord();
let admin = false;
async function checkAdmin(u) {
  admin = false;
  if (u) try { admin = (await D.get(D.ref(db, 'admins/' + u.uid))).val() === true; } catch { /* not an admin */ }
  $('#navAdmin').hidden = !admin; $('#nav').classList.toggle('admin-on', admin);
  if (location.hash === '#admin') MM.go('admin');
}
MM.isAdmin = () => admin;
hooks.blocked = gate;
hooks.loadGame = async code => {
  await started;
  if (cloud !== 'ready') throw say(plain(gate('Opening a shared game')));
  try { return (await D.get(D.ref(db, 'games/' + code))).val(); } catch { throw say('Could not reach Firebase. Check your connection and try again.'); }
};
// Saves a game under its code, or under a new one the first time. Returns the code
hooks.shareGame = async c => {
  if (gate('Sharing')) throw say(plain(gate('Sharing')));
  const { title, about, type, art } = c, items = c.items.map(it => ({ q: it.q, a: it.a, n: it.n, x: it.x }));
  for (let i = 0; ; i++) {
    const code = c.code || newCode(8);
    try { await D.set(D.ref(db, 'games/' + code), { owner: uid(), by: myName(), title, about, type, art, items, at: D.serverTimestamp() }); return code; }
    catch (e) { if (c.code || i === 2) throw say(c.code ? 'The shared game was not updated. Sign in with the account that shared it.' : dbError(e, 'Could not share the game.')); }
  }
};
hooks.unshare = async code => {
  if (gate('Sharing')) throw say(plain(gate('Sharing')));
  try { await D.remove(D.ref(db, 'games/' + code)); } catch { throw say('Could not stop sharing. Sign in with the account that shared it.'); }
};

/* ---------- Clicks and forms inside the panels ---------- */
const draw = () => { drawAuth(); drawRoom(); drawTimer(); drawChat(); drawLive(); };
const CLICKS = {
  tabIn() { setTab(false); }, tabUp() { setTab(true); },
  google: onGoogle, forgot: onForgot, logout: logOut,
  checkMail: b => busy(b, () => checkVerified(true)), sendMail: onSendLink,
  toAuth() { $('#shareBox').close(); open('auth'); }, toRoom() { open('room'); },
  create: b => busy(b, createRoom), leave,
  async copy() { try { await navigator.clipboard.writeText(room.code); toast('Room code copied.'); } catch { toast(`The room code is ${room.code}.`); } },
  startRound: b => busy(b, startRound), stopRound() { endRound(); },
  tStart: timerDo.start, tPause: timerDo.pause, tReset: timerDo.reset, resume: timerDo.start
};
addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.closest('.drawer, .cover, #shareBox')) {
    if (b.dataset.min) setTimer(idleTimer(b.dataset.min * MIN));
    else if (b.dataset.game) { pickGame = b.dataset.game; drawRoom(); }
    else CLICKS[b.id]?.(b);
  }
});
addEventListener('submit', e => {
  const f = e.target; if (!f.closest('.drawer')) return;
  e.preventDefault();
  if (f.id === 'authForm') onAuthSubmit(f);
  if (f.id === 'chatForm') sendChat();
  if (f.id === 'joinForm') {
    const code = $('#code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) { err(f, 'A room code has 6 letters and numbers.'); $('#code').focus(); return; }
    err(f, '');
    busy($('.btn', f), () => joinRoom(code).catch(() => { err(f, 'No open room has that code. Check it with your friend.'); }));
  }
});

/* ---------- Connect to Firebase ---------- */
async function connect() {
  try {
    const [app, a, d] = await Promise.all(['app', 'auth', 'database'].map(n => import(`${SDK}firebase-${n}.js`)));
    const fb = app.initializeApp(config); A = a; D = d; auth = A.getAuth(fb); db = D.getDatabase(fb);
  } catch (e) { console.error('Firebase did not load', e); cloud = 'failed'; wakeUp(); draw(); return; }
  cloud = 'ready'; A.useDeviceLanguage(auth); MM.fb = { D, db }; wakeUp();
  D.onValue(D.ref(db, '.info/serverTimeOffset'), s => clockGap = s.val() || 0);
  D.onValue(D.ref(db, '.info/connected'), s => { connected = !!s.val(); if (connected) presence(); draw(); });
  A.onAuthStateChanged(auth, async u => {
    if (!u && room) closed();
    if (u) try { await freshToken(u); } catch { /* offline: try again when the window gets focus */ }
    user = u; draw();
    if (u) saveRecord();
    checkAdmin(u);
    let code = null; try { code = sessionStorage.getItem(SAVED_ROOM); } catch { /* storage blocked */ }
    if (u && code && !room) { // page was reloaded while in a room
      try { await D.update(D.ref(db, `rooms/${code}/state/members/${u.uid}`), meAsMember()); enterRoom(code); } catch { try { sessionStorage.removeItem(SAVED_ROOM); } catch { /* storage blocked */ } }
    }
  });
}
draw();
if (cloud === 'loading') connect(); else wakeUp();
dispatchEvent(new Event('cloud')); // a shared game may be waiting for this file
}
