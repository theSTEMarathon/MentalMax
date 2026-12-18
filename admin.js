/* Mental Max admin dashboard, at #admin.
   Only accounts listed under admins/UID in the database can open it, and the rules check the same thing.
   Shows players, live rooms and shared games, and lets an admin close rooms and take down games. */
{
'use strict';
const MM = window.MentalMax, $ = s => document.querySelector(s), DAY = 864e5;
let stop = [], data = { users: null, rooms: null, games: null }, fail = '';
const esc = s => MM.esc(s ?? '');
const ago = t => { if (!t) return '–'; const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const day = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const TYPES = { quiz: 'Quiz', match: 'Match the pairs', word: 'Unscramble', order: 'Put in order' };

function listen() {
  stop.forEach(f => f()); stop = []; fail = '';
  const { D, db } = MM.fb;
  for (const k of ['users', 'rooms', 'games']) stop.push(D.onValue(D.ref(db, k), s => { data[k] = s.val() || {}; draw(); }, () => { fail = 'Firebase refused the dashboard. Check that this account is under admins in the database and the latest rules are published.'; draw(); }));
}
addEventListener('hashchange', () => { if (location.hash !== '#admin') { stop.forEach(f => f()); stop = []; } });

window.drawAdmin = () => {
  const app = $('#app');
  if (!MM.fb || !MM.hooks.me?.()) { app.innerHTML = '<div class="narrow"><h1 tabindex="-1">Admin</h1><p class="panel">Sign in with an admin account to see the dashboard.</p></div>'; return; }
  if (!MM.isAdmin()) { app.innerHTML = '<div class="narrow"><h1 tabindex="-1">Admin</h1><p class="panel">This account is not an admin. The README says how to add one.</p></div>'; return; }
  data = { users: null, rooms: null, games: null };
  app.innerHTML = '<div class="admin"><h1 tabindex="-1">Admin dashboard</h1><div id="adm"><p>Loading…</p></div></div>';
  listen();
};

function draw() {
  const box = $('#adm'); if (!box || location.hash !== '#admin') return;
  if (fail) { box.innerHTML = `<p class="panel err">${esc(fail)}</p>`; return; }
  if (Object.values(data).some(v => v === null)) return;
  const users = Object.values(data.users), rooms = Object.entries(data.rooms).map(([code, r]) => ({ code, ...r.state })).filter(r => r.meta);
  const games = Object.entries(data.games).map(([code, g]) => ({ code, ...g })).sort((a, b) => b.at - a.at);
  const now = Date.now(), weekNew = users.filter(u => u.joined > now - 7 * DAY).length, active = users.filter(u => u.seen > now - 7 * DAY).length;
  const online = r => Object.values(r.members || {}).filter(m => m.online).length, live = rooms.filter(online);
  const stale = rooms.filter(r => !online(r) && r.meta.createdAt < now - 6 * 36e5);
  // New players over the last 14 days
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 13 + i); return d.getTime(); });
  const per = days.map(d => users.filter(u => u.joined >= d && u.joined < d + DAY).length), top = Math.max(1, ...per);
  const fig = (n, label, sub) => `<div class="fig"><b>${n}</b><span>${label}</span>${sub ? `<i>${sub}</i>` : ''}</div>`;
  box.innerHTML = `
    <div class="figs">${fig(users.length, 'signed-in players', `${weekNew} new this week`)}${fig(active, 'active this week', 'played or signed in')}${fig(live.length, 'rooms live now', `${rooms.length} rooms in total`)}${fig(games.length, 'shared games', `${games.filter(g => g.at > now - 7 * DAY).length} shared this week`)}</div>
    <section class="panel adm-chart"><h2>New players, last 14 days</h2><p class="note">Day of the month under every third bar. Today is the last bar.</p>
      <div class="adm-bars" role="img" aria-label="New players per day, oldest first: ${per.join(', ')}">${per.map((n, i) => `<div title="${day(days[i])}: ${n}"><span>${n || ''}</span><i style="height:${n ? Math.max(6, n / top * 100) : 0}%"></i><small>${i % 3 ? '' : new Date(days[i]).getDate()}</small></div>`).join('')}</div></section>
    <div class="adm-two">
    <section class="panel"><div class="adm-head"><h2>Rooms</h2>${stale.length ? `<button class="btn" type="button" id="sweep">Close ${MM.plural(stale.length, 'empty room')}</button>` : ''}</div>
      ${rooms.length ? `<div class="scroll"><table><thead><tr><th>Code</th><th>Host</th><th>Players</th><th>Playing</th><th></th></tr></thead><tbody>
      ${rooms.sort((a, b) => online(b) - online(a) || b.meta.createdAt - a.meta.createdAt).map(r => `<tr><td><b>${esc(r.code)}</b><br><small>${ago(r.meta.createdAt)}</small></td><td>${esc(r.members?.[r.meta.host]?.name || 'Gone')}</td><td>${online(r)} of ${Object.keys(r.members || {}).length} online</td><td>${r.round?.status === 'playing' ? esc(r.round.title || MM.GAMES[r.round.game]?.name || 'A game') : 'Between rounds'}</td><td><button class="btn small" type="button" data-room="${esc(r.code)}">Close</button></td></tr>`).join('')}</tbody></table></div>` : '<p>No rooms right now.</p>'}</section>
    <section class="panel"><h2>Recent players</h2>
      ${users.length ? `<div class="scroll"><table><thead><tr><th>Name</th><th>Joined</th><th>Last seen</th><th class="r">Games</th></tr></thead><tbody>
      ${users.sort((a, b) => (b.seen || 0) - (a.seen || 0)).slice(0, 12).map(u => `<tr><td>${esc(u.name)}</td><td>${u.joined ? day(u.joined) : '–'}</td><td>${ago(u.seen)}</td><td class="r">${Number(u.games) || 0}</td></tr>`).join('')}</tbody></table></div>` : '<p>No players have signed in yet.</p>'}</section>
    </div>
    <section class="panel"><h2>Shared games</h2>
      ${games.length ? `<div class="scroll"><table><thead><tr><th>Title</th><th>Made by</th><th>Kind</th><th>Shared</th><th></th></tr></thead><tbody>
      ${games.map(g => `<tr><td><b>${esc(g.title)}</b><br><small>${esc(g.code)}, ${MM.plural(Object.keys(g.items || {}).length, 'item')}</small></td><td>${esc(g.by)}</td><td>${TYPES[g.type] || esc(g.type)}</td><td>${g.at ? day(g.at) : '–'}</td><td class="acts"><a class="btn small" href="#game-${esc(g.code)}">Open</a><button class="btn small" type="button" data-game="${esc(g.code)}">Take down</button></td></tr>`).join('')}</tbody></table></div>` : '<p>No one has shared a game yet.</p>'}</section>
    <p class="note">Scores and players who never sign in stay on their own devices, so they are not counted here.</p>`;
  const { D, db } = MM.fb, gone = (path, msg) => D.remove(D.ref(db, path)).then(() => MM.toast(msg)).catch(() => MM.toast('Firebase refused that. Check the admin rules are published.'));
  box.querySelectorAll('[data-room]').forEach(b => b.onclick = () => MM.ask(`Close room ${b.dataset.room}?`, 'Everyone in it is sent back to the menu, and its chat is deleted.', 'Close room', 'Keep it', () => gone('rooms/' + b.dataset.room, 'Room closed.')));
  box.querySelectorAll('[data-game]').forEach(b => b.onclick = () => MM.ask('Take this game down?', 'Its link and code stop working for everyone. The maker keeps their own copy.', 'Take it down', 'Keep it', () => gone('games/' + b.dataset.game, 'Game taken down.')));
  if ($('#sweep')) $('#sweep').onclick = () => MM.ask(`Close ${MM.plural(stale.length, 'empty room')}?`, 'These rooms are more than 6 hours old and nobody is online in them.', 'Close them', 'Keep them', () => D.update(D.ref(db, 'rooms'), Object.fromEntries(stale.map(r => [r.code, null]))).then(() => MM.toast('Empty rooms closed.')).catch(() => MM.toast('Firebase refused that. Check the admin rules are published.')));
}
}
