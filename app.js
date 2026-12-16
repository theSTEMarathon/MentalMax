/* Mental Max. Plain JavaScript, no libraries.
   Sections: helpers, storage, backgrounds, screens, game runner, the four games, start-up.
   Sign-in, multiplayer, timer and chat live in features.js and use window.MentalMax (at the end). */
{
'use strict';

/* ---------- Helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app'), root = document.documentElement;
let random = Math.random; // swapped for a seeded version in multiplayer, so everyone gets the same questions
const seeded = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rnd = n => Math.floor(random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- Storage ---------- */
const KEY = 'mentalmax.v1';
let canSave = true;
let db = { players: [], current: null, motion: null };
try {
  const raw = localStorage.getItem(KEY);
  if (raw) db = { ...db, ...JSON.parse(raw) };
  if (!Array.isArray(db.players)) db.players = [];
} catch { canSave = false; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); canSave = true; } catch { canSave = false; } };
const me = () => db.players.find(p => p.id === db.current);

function addPlay(game, score, stars) {
  const p = me();
  const before = p.best[game];
  p.plays.push({ game, score, stars, at: Date.now() });
  p.plays = p.plays.slice(-300);
  p.count[game] = (p.count[game] || 0) + 1;
  p.total += score;
  p.best[game] = Math.max(before ?? 0, score);
  if (!p.days.includes(dayKey())) p.days = [...p.days, dayKey()].slice(-400);
  save();
  return { before, isBest: before === undefined ? false : score > before };
}
function streak(p) {
  const d = new Date(); let n = 0;
  if (!p.days.includes(dayKey(d))) d.setDate(d.getDate() - 1); // today can still be played
  while (p.days.includes(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ---------- Backgrounds: five classic op-art illusions ---------- */
const TAU = Math.PI * 2;
const ART = {
  // Skewed rings that seem to spiral
  spin(c, w, h, t, p, k) {
    const cx = w / 2, cy = h * (k.cy ?? .5), far = Math.hypot(w, h), n = 18, s = TAU / n / 2;
    c.fillStyle = p[1]; c.beginPath();
    for (let r = k.r || 70, i = 0; r < far; r *= 1.36, i++) {
      const dir = i % 2 ? 1 : -1, a0 = dir * t * .045 + i * s * .5, out = r * 1.36;
      for (let j = 0; j < n; j++) {
        const a = a0 + j * s * 2, b = a + dir * s * .9;
        c.moveTo(cx + Math.cos(b) * out, cy + Math.sin(b) * out);
        c.arc(cx, cy, out, b, b + s); c.arc(cx, cy, r, a + s, a, true); c.closePath();
      }
    }
    c.fill();
  },
  // Cafe wall: the straight rows look tilted
  cafe(c, w, h, t, p, k) {
    const s = k.s || Math.max(48, w / 22), off = [0, .28, .56, .28];
    c.fillStyle = p[1]; c.beginPath();
    for (let y = 0, i = 0; y < h; y += s, i++) {
      const shift = off[i % 4] * s + Math.sin(t * .12 + (i % 4)) * s * .25;
      for (let x = shift - s * 2; x < w; x += s * 2) c.rect(x, y, s, s);
    }
    c.fill();
    c.fillStyle = p[2]; for (let y = 0; y < h; y += s) c.fillRect(0, y - 1.5, w, 3);
  },
  // Moire: two sets of rings drift across each other
  moire(c, w, h, t, p, k) {
    const gap = k.s || 26, far = Math.hypot(w, h), m = Math.min(w, h);
    c.lineWidth = gap * .42;
    [[.5 + .16 * Math.cos(t * .09), .5 + .12 * Math.sin(t * .11), p[1]], [.5 - .16 * Math.cos(t * .09), .5 - .1 * Math.sin(t * .07), p[2]]].forEach(([x, y, col]) => {
      c.strokeStyle = col; c.beginPath();
      const cx = w / 2 + (x - .5) * m * 1.2, cy = h / 2 + (y - .5) * m * 1.2;
      for (let r = gap / 2; r < far * .72; r += gap) { c.moveTo(cx + r, cy); c.arc(cx, cy, r, 0, TAU); }
      c.stroke();
    });
  },
  // Flat checkerboard that seems to bulge
  bulge(c, w, h, t, p, k) {
    const s = k.s || Math.max(38, w / 26), R = Math.min(w, h) * .52;
    const cx = w * (.5 + .12 * Math.sin(t * .11)), cy = h * (.5 + .08 * Math.cos(t * .09));
    const at = (i, j) => {
      const x = i * s - cx, y = j * s - cy, d = Math.hypot(x, y);
      const f = d < R && d > 0 ? R * Math.sin(d / R * Math.PI / 2) / d : 1;
      return [cx + x * f, cy + y * f];
    };
    c.fillStyle = p[1]; c.beginPath();
    for (let j = 0; j * s < h; j++) for (let i = j % 2; i * s < w; i += 2) {
      c.moveTo(...at(i, j)); c.lineTo(...at(i + 1, j)); c.lineTo(...at(i + 1, j + 1)); c.lineTo(...at(i, j + 1)); c.closePath();
    }
    c.fill();
  },
  // Wavy stripes that seem to ripple
  waves(c, w, h, t, p, k) {
    const s = k.s || 30, z = s / 30, q = 14 * z;
    const x = (i, y) => i * s + 20 * z * Math.sin(y * .013 / z + t * .25) + 9 * z * Math.sin(y * .02 / z + i * .4 - t * .3);
    c.fillStyle = p[1]; c.beginPath();
    for (let i = -2; i * s < w + s * 2; i += 2) {
      c.moveTo(x(i, 0), 0);
      for (let y = q; y < h + q; y += q) c.lineTo(x(i, y), y);
      for (let y = h + q; y > -q; y -= q) c.lineTo(x(i + 1, y), y);
      c.closePath();
    }
    c.fill();
  }
};
const SCENES = {
  home: { art: 'spin', soft: ['#a4aeff', '#b7bfff'] },
  echo: { art: 'cafe', soft: ['#7f82f3', '#8f93f8', '#7376e6'], bold: ['#c9ceff', '#3a34a0', '#7d86f5'] },
  ink: { art: 'moire', soft: ['#ff9c87', '#ff8f78', '#ffab98'], bold: ['#ffe1d9', '#ef4a30', '#1e1b4b'] },
  eye: { art: 'bulge', soft: ['#ffcb4a', '#ffc233'], bold: ['#ffe7a3', '#d97706'] },
  next: { art: 'waves', soft: ['#5ccdbb', '#4fc3b0'], bold: ['#d3f7ef', '#0f7f70'] }
};
function paint(canvas, scene, colours, t, opt = {}) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const r = opt.dpr || 1, W = Math.round(w * r), H = Math.round(h * r);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const c = canvas.getContext('2d');
  c.setTransform(r, 0, 0, r, 0, 0);
  c.fillStyle = colours[0]; c.fillRect(0, 0, w, h);
  ART[SCENES[scene].art](c, w, h, t, colours, opt);
}
const paintPosters = () => $$('canvas[data-art]').forEach(cv =>
  paint(cv, cv.dataset.art, SCENES[cv.dataset.art].bold, 6, { dpr: Math.min(2, devicePixelRatio || 1), s: { echo: 30, ink: 13, eye: 24, next: 17 }[cv.dataset.art] }));

const bg = $('#bg');
let scene = 'home', clock = 40, lastFrame = 0, centreY = .5;
let motion = db.motion ?? !matchMedia('(prefers-reduced-motion: reduce)').matches;
const paintBg = () => paint(bg, scene, SCENES[scene].soft, clock, { cy: centreY });
function frame(now) {
  if (motion && !document.hidden && now - lastFrame > 32) {
    clock += Math.min(.1, (now - lastFrame) / 1000); lastFrame = now; paintBg();
  }
  requestAnimationFrame(frame);
}
function setScene(name) {
  scene = name;
  const hero = $('.login > img');
  centreY = hero ? (hero.offsetTop + hero.offsetWidth * .2) / innerHeight : .62;
  paintBg();
}
function showMotion() {
  root.dataset.motion = motion ? 'on' : 'off';
  $('#motion').setAttribute('aria-checked', motion);
}
$('#motion').onclick = () => { motion = !motion; db.motion = motion; save(); showMotion(); paintBg(); };

/* ---------- Player badges ---------- */
const N = '#1e1b4b', A = '#fbbf24', I = '#6366f1', C = '#ff7f66', T = '#3fc3ae';
const BADGES = [
  ['Target', `<circle cx="50" cy="50" r="46" fill="${C}"/><circle cx="46" cy="50" r="36" fill="#fff"/><circle cx="52" cy="50" r="27" fill="${C}"/><circle cx="47" cy="50" r="18" fill="#fff"/><circle cx="51" cy="50" r="9" fill="${N}"/>`],
  ['Hidden square', `<circle cx="50" cy="50" r="46" fill="${A}"/>` + [[32, 32, 0], [68, 32, 90], [68, 68, 180], [32, 68, 270]].map(([x, y, r]) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0 0V14A14 14 0 1 1 14 0Z" fill="${N}"/>`).join('')],
  ['Cube', `<circle cx="50" cy="50" r="46" fill="${I}"/><path d="M50 20 76 35 50 50 24 35Z" fill="#fff"/><path d="M24 35 50 50V80L24 65Z" fill="${A}"/><path d="M76 35 50 50V80L76 65Z" fill="${N}"/>`],
  ['Ripple', `<clipPath id="b4"><circle cx="50" cy="50" r="46"/></clipPath><g clip-path="url(#b4)"><path fill="${T}" d="M0 0H100V100H0Z"/><g fill="none" stroke="${N}" stroke-width="8">${[12, 32, 52, 72, 92].map(y => `<path d="M-5 ${y}Q20 ${y - 18} 50 ${y}T105 ${y}"/>`).join('')}</g></g>`],
  ['Two faces', `<circle cx="50" cy="50" r="46" fill="${N}"/><path d="M30 14H70C68 30 58 32 58 42S66 52 58 58 62 74 72 86H28C38 74 50 66 42 58S42 52 42 42 32 30 30 14Z" fill="${A}"/>`],
  ['Sunburst', `<circle cx="50" cy="50" r="46" fill="#fff"/>${times(8, i => `<path transform="rotate(${i * 45} 50 50)" d="M50 50 41 5A46 46 0 0 1 59 5Z" fill="${I}"/>`).join('')}<circle cx="50" cy="50" r="13" fill="${C}"/>`]
];
const badge = i => `<svg class="badge" viewBox="0 0 100 100" role="img" aria-label="${BADGES[i][0]}">${BADGES[i][1]}<circle cx="50" cy="50" r="46" fill="none" stroke="${N}" stroke-width="5"/></svg>`;
const badgePicker = on => `<fieldset><legend>Badge</legend><div class="badges">${BADGES.map((b, i) => `<label><input type="radio" name="badge" value="${i}" aria-label="${b[0]}" ${i === on ? 'checked' : ''}>${badge(i)}</label>`).join('')}</div></fieldset>`;

/* ---------- Screens ---------- */
const star = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.1L12 17.9l-6.3 3.5L7 14.3l-5.2-5 7.1-.9z" fill="${on ? A : '#e4e6f7'}" stroke="${N}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const saveNote = () => canSave ? 'Scores are saved in this browser on this device.' : 'This browser is blocking storage, so scores will be lost when you close the page.';

let adding = false;
function login() {
  const list = db.players.length && !adding;
  app.innerHTML = `<section class="login">
    <img src="assets/logo.webp" alt="Mental Max" width="1100" height="441">
    <div class="panel">${list ? `
      <h1 tabindex="-1">Who's playing?</h1>
      <ul class="players">${db.players.map(p => `<li><button type="button" data-id="${esc(p.id)}">${badge(p.badge)}<span><b>${esc(p.name)}</b>${p.total} points</span></button></li>`).join('')}</ul>
      <button class="btn" type="button" id="new">Add a player</button>` : `
      <h1 tabindex="-1">Create your player</h1>
      <p>Four short games for memory, focus and logic. Play one in about two minutes.</p>
      <form novalidate>
        <div><label class="f" for="name">Name</label><input id="name" type="text" maxlength="20" autocomplete="nickname" aria-describedby="nameErr"><p class="err" id="nameErr" role="alert"></p></div>
        ${badgePicker(rnd(6))}
        <div class="row"><button class="btn main">Start playing</button>${db.players.length ? '<button class="btn" type="button" id="back">Back to players</button>' : ''}</div>
      </form>`}
      <p class="note">${saveNote()}</p>
    </div></section>`;
  $$('[data-id]').forEach(b => b.onclick = () => enter(b.dataset.id));
  if ($('#new')) $('#new').onclick = () => { adding = true; show(); };
  if ($('#back')) $('#back').onclick = () => { adding = false; show(); };
  if ($('form')) $('form').onsubmit = e => {
    e.preventDefault();
    const name = checkName(); if (!name) return;
    adding = false; enter(newPlayer(name, +$('[name=badge]:checked').value).id);
  };
}
function newPlayer(name, badge, uid) {
  const p = { id: 'p' + Date.now().toString(36), name, badge, plays: [], best: {}, count: {}, days: [], total: 0 };
  if (uid) p.uid = uid;
  db.players.push(p);
  return p;
}
// Signed-in people without a chosen player get one that matches their account
function ensurePlayer(name, uid) {
  if (me()) return;
  db.current = (db.players.find(p => p.uid === uid) || newPlayer(name.slice(0, 20), rnd(6), uid)).id;
  save();
}
function checkName(id) {
  const name = $('#name').value.trim(), same = db.players.some(p => p.id !== id && p.name.toLowerCase() === name.toLowerCase());
  $('#nameErr').textContent = !name ? 'Type a name to continue.' : same ? 'That name is taken. Try another.' : '';
  if (!name || same) { $('#name').focus(); return ''; }
  return name;
}
function enter(id) { db.current = id; save(); go('games'); }

function home() {
  const p = me(), s = streak(p), today = p.days.includes(dayKey());
  app.innerHTML = `<div class="hello"><div><h1 tabindex="-1">Hello, ${esc(p.name)}</h1>
    <p>Pick a game. Each one takes about two minutes.</p></div>
    ${s ? `<p class="streak">${s}-day streak${today ? '' : '. Play today to keep it going'}</p>` : ''}</div>
    <div class="posters">${Object.entries(GAMES).map(([id, g]) => `<a class="poster" href="#play-${id}" style="--c:${g.colour}">
      <canvas data-art="${id}" aria-hidden="true"></canvas>
      <div class="t"><h2>${g.name}</h2><p><b>${g.skill}.</b> ${g.blurb}</p>
      <div class="go"><span>Play</span><span>${p.best[id] === undefined ? 'New' : `Best ${p.best[id]}`}</span></div></div></a>`).join('')}</div>`;
  paintPosters();
}

function scores() {
  const p = me(), n = Object.values(p.count).reduce((a, b) => a + b, 0);
  const when = t => dayKey(new Date(t)) === dayKey() ? 'Today' : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  app.innerHTML = `<h1 tabindex="-1">${esc(p.name)}'s scores</h1>` + (!n ? `
    <div class="panel empty" style="margin-top:22px"><p>No scores yet. Finish a game and your score, stars and best will show up here.</p><a class="btn main" href="#games">Pick a game</a></div>` : `
    <div class="sum"><div><b>${p.total}</b>points</div><div><b>${n}</b>${n === 1 ? 'game' : 'games'} played</div><div><b>${streak(p)}</b>day streak</div></div>
    <div class="panel track-list">${Object.entries(GAMES).map(([id, g]) => {
      const h = p.plays.filter(x => x.game === id).slice(-12);
      return `<div class="g" style="--c:${g.colour}"><h3>${g.name}</h3>
        <div class="n"><b>${p.best[id] ?? 'None'}</b>best score</div><div class="n"><b>${p.count[id] || 0}</b>played</div>
        ${h.length ? `<div class="hist" role="img" aria-label="Last scores, oldest first: ${h.map(x => x.score).join(', ')}">${h.map(x => `<i style="height:${Math.max(6, x.score / g.max * 100)}%" title="${x.score}"></i>`).join('')}</div>` : '<p class="hist note" style="align-items:center">Not played yet</p>'}
        <a class="btn" href="#play-${id}" aria-label="Play ${g.name}">Play</a></div>`;
    }).join('')}</div>
    <section class="panel recent"><h2>Recent games</h2><table><thead><tr><th>Game</th><th>When</th><th class="r">Stars</th><th class="r">Score</th></tr></thead><tbody>
    ${p.plays.slice(-8).reverse().map(x => `<tr><td>${GAMES[x.game]?.name ?? ''}</td><td>${when(x.at)}</td><td class="r">${x.stars} of 3</td><td class="r"><b>${x.score}</b></td></tr>`).join('')}</tbody></table></section>`);
}

function player() {
  const p = me();
  app.innerHTML = `<div class="narrow"><h1 tabindex="-1">Your profile</h1>
    <form class="panel" novalidate>
      <div><label class="f" for="name">Name</label><input id="name" type="text" maxlength="20" value="${esc(p.name)}" aria-describedby="nameErr"><p class="err" id="nameErr" role="alert"></p></div>
      ${badgePicker(p.badge)}
      <div class="row" style="align-items:center"><button class="btn main">Save changes</button><span id="saved" role="status"></span></div></form>
    <div class="panel"><div class="row"><button class="btn" type="button" id="out">Switch player</button><button class="btn" type="button" id="del">Delete player</button></div>
    <p class="note" style="margin-top:18px">${saveNote()} Anyone using this device can open any player.</p></div></div>`;
  $('form').onsubmit = e => {
    e.preventDefault(); $('#saved').textContent = '';
    const name = checkName(p.id); if (!name) return;
    p.name = name; p.badge = +$('[name=badge]:checked').value; save(); $('#saved').textContent = 'Changes saved.';
  };
  $('#out').onclick = () => { db.current = null; save(); go('login'); };
  $('#del').onclick = () => {
    $('#cTitle').textContent = `Delete ${p.name}?`;
    $('#cText').textContent = 'This removes the player and all their scores. It cannot be undone.';
    $('#confirm').showModal();
  };
}
$('#cNo').onclick = () => $('#confirm').close();
$('#cYes').onclick = () => { $('#confirm').close(); db.players = db.players.filter(p => p.id !== db.current); db.current = null; save(); go('login'); };

/* ---------- Game runner ---------- */
let run = null; // the game in progress
let match = null; // a multiplayer round waiting to open
const hooks = { progress() {}, finished() {}, left() {}, openRoom() {} }; // filled in by features.js

// A session owns its delayed steps, so a game can be paused, resumed or stopped cleanly
function session(id, m) {
  return {
    id, match: m, score: 0, step: 0, jobs: new Set(), over: false, paused: false, pausedAt: 0, lost: 0, stage: $('#body'),
    now() { return (this.paused ? this.pausedAt : performance.now()) - this.lost; },
    arm(job) { job.from = performance.now(); job.t = setTimeout(() => { this.jobs.delete(job); if (!this.over) job.fn(); }, job.left); },
    later(fn, ms) { const job = { fn, left: ms }; this.jobs.add(job); if (!this.paused) this.arm(job); },
    pause(on) {
      if (on === this.paused) return;
      const t = performance.now();
      if (on) { this.pausedAt = t; this.jobs.forEach(j => { clearTimeout(j.t); j.left = Math.max(0, j.left - (t - j.from)); }); } else this.lost += t - this.pausedAt;
      this.paused = on;
      if (!on) this.jobs.forEach(j => this.arm(j));
    },
    stop() { this.over = true; this.jobs.forEach(j => clearTimeout(j.t)); }
  };
}
function stopRun(finished) {
  if (!run) return;
  const r = run; run = null; r.stop(); random = Math.random;
  if (r.match && !finished) hooks.left(r);
}

function play(id) {
  const g = GAMES[id];
  app.innerHTML = `<section class="panel play" style="--c:${g.colour}">
    <div class="bar"><button class="quit" type="button">Back</button><h1 tabindex="-1">${g.name}</h1><div class="pts" aria-label="Score" hidden>0</div></div>
    <div id="live" hidden></div><div class="body" id="body"></div></section>`;
  $('.quit').onclick = () => go('games');
  if (match && match.game === id) { const m = match; match = null; countIn(id, m); } else intro(id);
}
// Multiplayer rounds open on a short countdown so everyone starts together
function countIn(id, m) {
  const g = GAMES[id];
  run = session(id, m);
  $('.quit').textContent = 'Quit';
  $('#body').innerHTML = `<div class="stage intro"><h2>Round ${m.n} starts in</h2><div class="big" id="count"></div><ul>${g.rules.map(r => `<li>${r}</li>`).join('')}</ul></div>`;
  const tick = () => {
    const left = m.startsAt - performance.now();
    if (left <= 0) { stopRun(true); start(id, m); return; }
    $('#count').textContent = Math.ceil(left / 1000);
    run.later(tick, 200);
  };
  tick();
}
function intro(id) {
  const g = GAMES[id];
  $('#body').innerHTML = `<div class="stage intro"><canvas data-art="${id}" aria-hidden="true"></canvas>
    <h2>How to play</h2><ul>${g.rules.map(r => `<li>${r}</li>`).join('')}</ul>
    ${g.keys ? `<p class="keys">On a keyboard, press ${g.keys} to answer.</p>` : ''}
    <button class="btn main" type="button" id="start">Start</button></div>`;
  paintPosters();
  $('#start').onclick = () => start(id);
}
function start(id, m) {
  stopRun(true);
  if (m) random = seeded(m.seed);
  const g = GAMES[id];
  $('#body').innerHTML = `<div class="pips" aria-hidden="true">${'<i></i>'.repeat(g.rounds)}</div><div class="stage" id="stage"></div><div class="say" role="status"></div>`;
  $('.quit').textContent = 'Quit';
  const pts = $('.pts'); pts.hidden = false; pts.textContent = '0';
  const s = run = Object.assign(session(id, m), {
    stage: $('#stage'),
    add(n) { this.score += n; pts.textContent = this.score; if (m) hooks.progress(this); },
    round(i) { this.step = i; if (m) { random = seeded(m.seed + (i + 1) * 7919); hooks.progress(this); } $$('.pips i').forEach((p, j) => p.className = j < i ? 'on' : j === i ? 'now' : ''); },
    say(text, kind = '') { const s = $('.say'); s.className = 'say ' + kind; s.textContent = text; },
    // Shows a Next button so the player sets the pace
    next(fn, last) { const b = document.createElement('button'); b.className = 'btn main'; b.type = 'button'; b.textContent = last ? 'See my score' : 'Next'; b.onclick = () => { b.remove(); fn(); }; $('#body').append(b); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); },
    end(why) { stopRun(true); result(id, this.score, m, why); }
  });
  g.play(s);
}
function result(id, score, m, why) {
  const g = GAMES[id], stars = score >= g.stars[1] ? 3 : score >= g.stars[0] ? 2 : 1;
  const r = addPlay(id, score, stars), ids = Object.keys(GAMES), nextId = ids[(ids.indexOf(id) + 1) % ids.length];
  const line = r.before === undefined ? 'Your first score for this game.' : r.isBest ? `Up from ${r.before}.` : score === r.before ? 'Level with your best.' : `Your best is ${r.before}.`;
  $('.pts').hidden = true; $('.quit').textContent = 'Back';
  $('#body').innerHTML = `<div class="stage result">
    ${why ? `<p class="tag">${esc(why)}</p>` : ''}
    <div class="stars" role="img" aria-label="${stars} of 3 stars">${[1, 2, 3].map(i => star(i <= stars)).join('')}</div>
    <div><div class="big">${score}</div><p>out of ${g.max} points. ${line}</p></div>
    ${r.isBest ? '<p class="tag">New best score</p>' : ''}
    ${m ? '<div id="board"></div>' : ''}
    ${stars < 3 && !m ? `<p>Score ${stars === 1 ? g.stars[0] : g.stars[1]} for ${stars + 1} stars.</p>` : ''}
    <div class="row">${m
      ? '<button class="btn main" type="button" id="again">Open the room</button><a class="btn" href="#scores">See scores</a>'
      : `<button class="btn main" type="button" id="again">Play again</button><a class="btn" href="#play-${nextId}">Next game: ${GAMES[nextId].name}</a><a class="btn" href="#scores">See scores</a>`}</div></div>`;
  $('#again').onclick = () => m ? hooks.openRoom() : start(id);
  if (m) hooks.finished(m, score);
  $('#again').focus({ preventScroll: true });
}
// Answer buttons shared by three of the games. Number keys 1 to 4 press them.
function options(html, cols, onPick, pic) {
  const d = document.createElement('div'); d.className = 'opts'; d.style.setProperty('--n', cols);
  d.innerHTML = html.map((h, i) => `<button type="button" class="btn opt${pic ? ' pic cell' : ''}" ${pic ? `aria-label="Option ${i + 1}"` : ''}>${h}</button>`).join('');
  [...d.children].forEach((b, i) => b.onclick = () => onPick(i, b, [...d.children]));
  return d;
}
addEventListener('keydown', e => {
  if (!run || run.paused || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, .drawer, dialog')) return;
  const b = $$('.opt', run.stage)[+e.key - 1];
  if (b && !b.disabled) { e.preventDefault(); b.click(); }
});

/* ---------- Game 1: Tile Echo (memory) ---------- */
function playEcho(g) {
  let size = 3, round = 0;
  const next = () => {
    if (round === 8) return g.end();
    g.round(round++);
    const side = size <= 4 ? 3 : size <= 7 ? 4 : 5;
    const target = new Set(shuffle(times(side * side, i => i)).slice(0, size));
    g.stage.innerHTML = `<div class="grid locked" style="--n:${side}">${times(side * side, i => `<button class="tile" type="button" aria-label="Row ${Math.floor(i / side) + 1}, column ${i % side + 1}"></button>`).join('')}</div>`;
    const grid = $('.grid', g.stage), tiles = [...grid.children];
    g.say(`Watch ${size} tiles.`);
    g.later(() => target.forEach(i => tiles[i].classList.add('lit')), 700);
    g.later(() => { tiles.forEach(t => t.classList.remove('lit')); grid.classList.remove('locked'); g.say('Now tap the tiles that lit up.'); }, 1700 + size * 260);
    let found = 0, slips = 0;
    tiles.forEach((t, i) => t.onclick = () => {
      if (grid.classList.contains('locked') || t.classList.contains('hit') || t.classList.contains('miss')) return;
      if (target.has(i)) { t.classList.add('hit'); found++; } else { t.classList.add('miss'); slips++; }
      if (found < size && slips < 2) { if (slips) g.say('One slip. One more ends the round.'); return; }
      grid.classList.add('locked');
      const perfect = !slips;
      g.add(found * (perfect ? 10 : 5));
      if (found < size) target.forEach(k => { if (!tiles[k].classList.contains('hit')) tiles[k].classList.add('was'); });
      if (perfect) { g.say(`All ${size} found. One more tile next time.`, 'good'); size++; }
      else if (found === size) g.say(`All ${size} found, with one slip.`);
      else { g.say(`You found ${found} of ${size}. The outlined tiles were the ones to find.`); size = Math.max(3, size - 1); }
      if (round === 8) g.say(perfect ? `All ${size - 1} found.` : `You found ${found}.`, perfect ? 'good' : '');
      g.later(next, perfect ? 1500 : 2600);
    });
  };
  next();
}

/* ---------- Game 2: Ink or Word (focus) ---------- */
const INKS = [['Blue', '#1d5fe0'], ['Orange', '#e06a00'], ['Pink', '#e0409a'], ['Black', '#111111']];
function playInk(g) {
  const total = 20; let round = 0, prev = '';
  // First 8 words use the ink rule, then the rule switches every few words
  const rules = times(total, i => i < 8 ? 'ink' : i < 12 ? 'word' : i < 15 ? 'ink' : i < 18 ? 'word' : 'ink');
  g.stage.innerHTML = `<p class="rule"></p><div class="inkword"></div>`;
  const ruleEl = $('.rule', g.stage), wordEl = $('.inkword', g.stage);
  let ans = 0, shownAt = 0, open = false;
  const opts = options(INKS.map(c => c[0]), 2, (i, b, all) => {
    if (!open) return; open = false;
    const ms = g.now() - shownAt, right = i === ans;
    all[ans].classList.add('right'); if (!right) b.classList.add('wrong');
    if (right) { const fast = ms < 1500; g.add(fast ? 15 : 10); g.say(fast ? 'Right, and quick. 15 points.' : 'Right. 10 points.', 'good'); }
    else g.say(rules[round] === 'ink' ? `The ink was ${INKS[ans][0].toLowerCase()}.` : `The word said ${INKS[ans][0].toLowerCase()}.`, 'bad');
    round++;
    g.later(() => { all.forEach(x => x.classList.remove('right', 'wrong')); next(); }, right ? 650 : 1500);
  });
  g.stage.append(opts);
  const next = () => {
    if (round === total) return g.end();
    g.round(round);
    const rule = rules[round], switched = round && rules[round - 1] !== rule;
    ruleEl.className = 'rule ' + rule;
    ruleEl.innerHTML = rule === 'ink' ? '<b>Ink</b> Tap the colour you see' : '<b>Word</b> Tap the word you read';
    g.say(switched ? `The rule changed. Now go by the ${rule}.` : '');
    const show = () => {
      let w, c; do { w = rnd(4); c = rnd(4); } while ((w === c && random() < .85) || `${w}${c}` === prev);
      prev = `${w}${c}`; ans = rule === 'ink' ? c : w;
      wordEl.textContent = INKS[w][0]; wordEl.style.color = INKS[c][1];
      shownAt = g.now(); open = true;
    };
    if (switched || !round) { wordEl.textContent = ''; g.later(show, round ? 1600 : 800); } else show();
  };
  next();
}

/* ---------- Game 3: Trick of the Eye (focus) ---------- */
const line = (x1, y1, x2, y2, o = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${N}" stroke-width="5" ${o}/>`;
const guide = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#d6336c" stroke-width="2.5" stroke-dasharray="7 5"/>`;
const label = (x, y, t) => `<text x="${x}" y="${y}" text-anchor="middle">${t}</text>`;
const ctx = s => `<g class="ctx">${s}</g>`, hid = s => `<g class="guide">${s}</g>`;
// Builds an "A, B or the same?" question. Half of them really are the same.
function compare(q, adj, tip, size, draw, names = ['A', 'B']) {
  const r = pick([0, 0, 1, 2]), a = r === 1 ? size * 1.16 : size, b = r === 2 ? size * 1.16 : size;
  return { q, opts: [...names, 'Same'], ans: r ? r - 1 : 2, svg: draw(a, b, random() < .5), why: (r ? `${names[r - 1]} really is ${adj}. ` : `They are the same. `) + tip };
}
const ILLUSIONS = [
  () => compare('Which line is longer?', 'longer', 'The fins pull your eye past the ends of a line, or hold it back.', 165, (a, b, f) => {
    const one = (y, L, out) => { const x = 200 - L / 2, X = 200 + L / 2, d = out ? -22 : 22; return line(x, y, X, y) + ctx([[x, d], [X, -d]].map(([p, k]) => line(p, y, p + k, y - 20, 'stroke-linecap="round"') + line(p, y, p + k, y + 20, 'stroke-linecap="round"')).join('')); };
    return one(70, a, f) + one(170, b, !f) + label(30, 78, 'A') + label(30, 178, 'B') + hid(guide(200 - a / 2, 30, 200 - a / 2, 210) + guide(200 + a / 2, 30, 200 + a / 2, 210));
  }),
  () => compare('Which orange circle is bigger?', 'bigger', 'A circle looks smaller beside big neighbours and bigger beside small ones.', 25, (a, b, f) => {
    const one = (x, r, big) => ctx(times(big ? 6 : 8, i => { const t = i * TAU / (big ? 6 : 8), d = big ? 62 : 41; return `<circle cx="${x + Math.cos(t) * d}" cy="${112 + Math.sin(t) * d}" r="${big ? 25 : 8}" fill="#818cf8"/>`; }).join('')) + `<circle cx="${x}" cy="112" r="${r}" fill="#e06a00"/>`;
    return one(105, a, f) + one(295, b, !f) + label(105, 230, 'A') + label(295, 230, 'B') + hid(guide(60, 112 - a, 340, 112 - a) + guide(60, 112 + a, 340, 112 + a));
  }),
  () => compare('Which orange bar is wider?', 'wider', 'The rails suggest distance, so the upper bar looks farther away and wider.', 78, (a, b) => {
    const half = y => 15 + 125 * (y - 20) / 215;
    const bar = (y, w) => `<rect x="${200 - w / 2}" y="${y - 8}" width="${w}" height="16" fill="#e06a00"/>`;
    return ctx(line(185, 20, 60, 235) + line(215, 20, 340, 235) + [36, 52, 98, 124, 154, 216].map(y => line(200 - half(y) - 8, y, 200 + half(y) + 8, y, 'stroke-opacity=".35"')).join('')) + bar(75, a) + bar(185, b) + label(30, 83, 'A') + label(30, 193, 'B') + hid(guide(200 - a / 2, 50, 200 - a / 2, 215) + guide(200 + a / 2, 50, 200 + a / 2, 215));
  }),
  () => {
    const r = pick([0, 0, 1, 2]), L = [r === 1 ? 64 : 56, r === 2 ? 64 : 56], f = random() < .5, col = l => `hsl(243 28% ${l}%)`;
    return {
      q: 'Which small square is lighter?', opts: ['A', 'B', 'Same'], ans: r ? r - 1 : 2,
      why: (r ? `${'AB'[r - 1]} really is lighter. ` : 'They are the same. ') + 'A dark surround makes a colour look lighter than it is.',
      svg: ctx(`<rect width="200" height="196" fill="${f ? '#26224f' : '#dcdff8'}"/><rect x="200" width="200" height="196" fill="${f ? '#dcdff8' : '#26224f'}"/>`) + L.map((l, i) => `<rect x="${70 + i * 200}" y="68" width="60" height="60" fill="${col(l)}"/>`).join('') + label(100, 228, 'A') + label(300, 228, 'B') + hid(`<rect x="130" y="88" width="140" height="20" fill="${col(L[0])}"/>`)
    };
  },
  () => compare('Which line is longer?', 'longer', 'Upright lines tend to look longer than flat ones.', 145, (a, b) =>
    line(200, 195, 200, 195 - a) + line(200 - b / 2, 195, 200 + b / 2, 195) + hid(`<path d="M${200 - b / 2} 214h${a}" stroke="#d6336c" stroke-width="5"/>` + guide(200 - b / 2, 180, 200 - b / 2, 225) + guide(200 + b / 2, 180, 200 + b / 2, 225)), ['Upright', 'Flat']),
  () => compare('Which gap is wider?', 'wider', 'A gap filled with lines looks wider than an empty one.', 145, (a, b, f) => {
    const x0 = 200 - (a + b) / 2, x1 = x0 + a, x2 = x1 + b, [s, w] = f ? [x0, a] : [x1, b];
    return [x0, x1, x2].map(x => line(x, 60, x, 150)).join('') + ctx(times(9, i => line(s + w * (i + 1) / 10, 72, s + w * (i + 1) / 10, 138, 'stroke-opacity=".6"')).join('')) + label((x0 + x1) / 2, 228, 'A') + label((x1 + x2) / 2, 228, 'B') + hid([[x0, 172], [x1, 188]].map(([x, y]) => `<path d="M${x} ${y}h${a}" stroke="#d6336c" stroke-width="5"/>`).join(''));
  }),
  () => {
    const tilt = random() < .5 ? 0 : pick([-3.5, 3.5]), odd = 1 + rnd(2);
    const rows = times(4, i => { const y = 45 + i * 50, g = `transform="rotate(${i === odd ? tilt : 0} 200 ${y})"`; return `<g ${g}>${line(30, y, 370, y)}${ctx(times(16, k => { const x = 45 + k * 20.6, s = i % 2 ? 13 : -13; return line(x - s, y - 15, x + s, y + 15, 'stroke-width="3"').replace('stroke-width="5"', ''); }).join(''))}</g>`; }).join('');
    return { q: 'Are the four long lines parallel?', opts: ['Parallel', 'One is tilted'], ans: tilt ? 1 : 0, svg: rows, why: tilt ? `Line ${odd + 1} from the top really is tilted.` : 'All four are parallel. The short slanted strokes make them seem to lean.' };
  },
  () => {
    const idx = rnd(3), m = .6, end = k => 122 + (k - idx) * 25;
    return {
      q: 'Which line on the right continues the one on the left?', opts: ['A', 'B', 'C'], ans: idx,
      why: `${'ABC'[idx]} is the match. A slanted line seems to shift when it passes behind something.`,
      svg: line(60, 230, 160, 170) + [0, 1, 2].map(k => line(240, end(k), 310, end(k) - 70 * m) + label(328, end(k) - 70 * m + 8, 'ABC'[k])).join('') + ctx(`<rect x="160" y="10" width="80" height="225" fill="#818cf8"/>`) + hid(guide(160, 170, 240, 122))
    };
  }
];
function playEye(g) {
  const set = shuffle(ILLUSIONS); let i = 0;
  const next = () => {
    if (i === set.length) return g.end();
    g.round(i);
    const q = set[i++]();
    g.stage.innerHTML = `<h2>${q.q}</h2><svg class="eye" viewBox="0 0 400 240" role="img" aria-label="Illusion picture">${q.svg}</svg>`;
    g.say('Take your time and trust your eyes, or don’t.');
    g.stage.append(options(q.opts, q.opts.length, (k, b, all) => {
      all.forEach(x => x.disabled = true);
      all[q.ans].classList.add('right');
      const right = k === q.ans;
      if (right) g.add(25); else b.classList.add('wrong');
      $('.eye').classList.add('shown');
      g.say((right ? 'Right. ' : 'Not this time. ') + q.why, right ? 'good' : 'bad');
      g.next(next, i === set.length);
    }));
  };
  next();
}

/* ---------- Game 4: What's Next (logic) ---------- */
const PERIM = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
const polygon = (n, r = 34) => times(n, i => { const a = i * TAU / n - Math.PI / 2; return `${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`; }).join(' ');
const DRAW = {
  wedge: o => `<circle cx="50" cy="50" r="34" fill="#fff" stroke="${N}" stroke-width="5"/><path transform="rotate(${o.rot} 50 50)" d="M50 50V16A34 34 0 0 1 84 50Z" fill="${o.fill ? N : '#ff7f66'}" stroke="${N}" stroke-width="4"/>`,
  dots: o => { const rows = Math.ceil(o.n / 4), y0 = 50 - (rows - 1) * 11; return times(o.n, i => { const r = Math.floor(i / 4), inRow = Math.min(4, o.n - r * 4); return `<circle cx="${50 - (inRow - 1) * 10 + (i % 4) * 20}" cy="${y0 + r * 22}" r="7.5" fill="${N}"/>`; }).join(''); },
  poly: o => `<polygon points="${polygon(o.n)}" fill="${o.fill ? N : '#fff'}" stroke="${N}" stroke-width="5" stroke-linejoin="round"/>`,
  grid: o => times(9, i => `<rect x="${17 + (i % 3) * 23}" y="${17 + Math.floor(i / 3) * 23}" width="20" height="20" fill="#fff" stroke="${N}" stroke-width="2"/>`).join('') + `<rect x="${17 + PERIM[o.pos][0] * 23}" y="${17 + PERIM[o.pos][1] * 23}" width="20" height="20" fill="${N}"/>`,
  shape: o => [`<circle cx="50" cy="50" r="30"`, `<rect x="22" y="22" width="56" height="56"`, `<polygon points="50,18 84,78 16,78"`][o.n] + ` fill="${o.fill ? N : '#fff'}" stroke="${N}" stroke-width="5" stroke-linejoin="round"/>`,
  num: o => `<text x="50" y="66" text-anchor="middle" font-family="Anton,sans-serif" font-size="${o.n > 99 ? 38 : 46}" fill="${N}">${o.n}</text>`
};
const draw = o => `<svg viewBox="0 0 100 100" aria-hidden="true">${DRAW[o.k](o)}</svg>`;
const mod = (n, m) => ((n % m) + m) % m;
const numbers = (seq, why) => { const a = seq[4], gap = Math.abs(a - seq[3]); return { seq: seq.slice(0, 4), ans: a, wrong: shuffle([...new Set([a + 1, a - 1, a + 2, a - 2, a + gap, seq[3] + Math.abs(seq[3] - seq[2])])].filter(x => x !== a && x > 0)).slice(0, 3), why }; };
const asNum = q => ({ seq: q.seq.map(n => ({ k: 'num', n })), ans: { k: 'num', n: q.ans }, wrong: q.wrong.map(n => ({ k: 'num', n })), why: q.why });
const PATTERNS = [
  () => { const s = pick([90, -90]), a = rnd(4) * 90, f = i => ({ k: 'wedge', rot: mod(a + i * s, 360) }); return { seq: times(4, f), ans: f(4), wrong: [5, 6, 7].map(f), why: `It makes a quarter turn ${s > 0 ? 'clockwise' : 'anticlockwise'} each step.` }; },
  () => { const s = pick([1, 2]), a = 1 + rnd(2), f = n => ({ k: 'dots', n }), n = a + s * 4; return { seq: times(4, i => f(a + s * i)), ans: f(n), wrong: [n - 1, n + 1, n + 2].map(f), why: `Add ${plural(s, 'dot')} each step.` }; },
  () => { const s = pick([1, 2, -1, -2, 3]), a = rnd(8), f = i => ({ k: 'grid', pos: mod(a + i * s, 8) }), p = mod(a + 4 * s, 8); return { seq: times(4, f), ans: f(4), wrong: [1, -1, 2].map(d => ({ k: 'grid', pos: mod(p + d, 8) })), why: `The square moves ${plural(Math.abs(s), 'place')} ${s > 0 ? 'clockwise' : 'anticlockwise'} around the edge.` }; },
  () => { const up = random() < .5, a = up ? 3 : 8, s = up ? 1 : -1, fl = rnd(2), f = i => ({ k: 'poly', n: a + s * i, fill: (i + fl) % 2 }), r = f(4); return { seq: times(4, f), ans: r, wrong: [{ ...r, fill: 1 - r.fill }, { ...r, n: r.n + s }, { ...r, n: r.n - s }], why: `One ${up ? 'more' : 'fewer'} side each step, switching between solid and open.` }; },
  () => { const o = shuffle([0, 1, 2]), fl = rnd(2), f = i => ({ k: 'shape', n: o[i % 3], fill: (i + fl) % 2 }), r = f(4); return { seq: times(4, f), ans: r, wrong: [{ ...r, fill: 1 - r.fill }, { ...r, n: o[2] }, { ...r, n: o[0] }], why: 'Three shapes repeat in order, while solid and open take turns.' }; },
  () => { const s = 3 + rnd(6), up = random() < .6, a = up ? 2 + rnd(9) : 50 + rnd(30); return asNum(numbers(times(5, i => a + (up ? s : -s) * i), `${up ? 'Add' : 'Take away'} ${s} each step.`)); },
  () => { const s = pick([45, 135, -45]), a = rnd(8) * 45, fl = rnd(2), f = i => ({ k: 'wedge', rot: mod(a + i * s, 360), fill: (i + fl) % 2 }), r = f(4); return { seq: times(4, f), ans: r, wrong: [{ ...r, fill: 1 - r.fill }, { ...r, rot: mod(r.rot + 45, 360) }, { ...r, rot: mod(r.rot - 90, 360) }], why: `It turns ${s === 135 ? 'three eighths' : 'an eighth'} of a circle ${s > 0 ? 'clockwise' : 'anticlockwise'}, and the colour alternates.` }; },
  () => asNum(pick([
    () => { const a = 2 + rnd(4); return numbers(times(5, i => a * 2 ** i), 'Each number is double the one before.'); },
    () => { const a = 1 + rnd(6); return numbers([0, 1, 3, 6, 10].map(x => a + x), 'Add 1, then 2, then 3, then 4.'); },
    () => { const s = [1 + rnd(4), 3 + rnd(4)]; while (s.length < 5) s.push(s.at(-1) + s.at(-2)); return numbers(s, 'Each number is the sum of the two before it.'); }
  ])())
];
function playNext(g) {
  let i = 0;
  const next = () => {
    if (i === PATTERNS.length) return g.end();
    g.round(i);
    const q = PATTERNS[i++](), opts = shuffle([q.ans, ...q.wrong]); let tries = 0;
    g.stage.innerHTML = `<h2>What comes next?</h2><div class="seq">${q.seq.map(o => `<div class="cell">${draw(o)}</div>`).join('')}<div class="cell q">?</div></div>`;
    g.say('Pick the tile that fits the last space.');
    g.stage.append(options(opts.map(draw), 4, (k, b, all) => {
      tries++;
      const right = opts[k] === q.ans;
      if (!right && tries === 1) { b.classList.add('wrong'); b.disabled = true; g.say('Not that one. Have another look.', 'bad'); return; }
      all.forEach(x => x.disabled = true);
      all[opts.indexOf(q.ans)].classList.add('right');
      if (right) g.add(tries === 1 ? 20 : 10); else b.classList.add('wrong');
      const slot = $('.cell.q'); slot.innerHTML = draw(q.ans); slot.classList.add('solved');
      g.say((right ? 'Right. ' : 'Here is the pattern. ') + q.why, right ? 'good' : '');
      g.next(next, i === PATTERNS.length);
    }, true));
  };
  next();
}

/* ---------- The games list. Add a new game here. ----------
   stars: scores needed for 2 and 3 stars. max: best possible score. */
const GAMES = {
  echo: { name: 'Tile Echo', skill: 'Memory', colour: '#8f97ff', blurb: 'Some tiles light up. Tap them back from memory.', rounds: 8, max: 520, stars: [180, 320], play: playEcho,
    rules: ['Watch the tiles that light up.', 'When they go dark, tap the same tiles in any order.', 'Get them all and the next round adds a tile. Two slips end a round.'] },
  ink: { name: 'Ink or Word', skill: 'Focus', colour: '#ff8c74', blurb: 'The word says one colour, the ink is another. Which one counts?', rounds: 20, max: 300, stars: [190, 260], play: playInk, keys: '1 to 4',
    rules: ['A colour name appears in a different colour of ink.', 'Check the rule at the top: go by the ink, or go by the word.', 'The rule changes as you play. Quick answers earn 5 extra points.'] },
  eye: { name: 'Trick of the Eye', skill: 'Focus', colour: '#ffc93f', blurb: 'Eight illusions. Can you see what is really there?', rounds: 8, max: 200, stars: [100, 150], play: playEye, keys: '1 to 3',
    rules: ['Look at each picture and answer the question.', 'Sometimes the two things match. Sometimes one really is bigger.', 'After you answer, the trick fades away so you can check.'] },
  next: { name: 'What’s Next', skill: 'Logic', colour: '#4fc9b6', blurb: 'Spot the pattern and finish the row.', rounds: 8, max: 160, stars: [100, 140], play: playNext, keys: '1 to 4',
    rules: ['Work out how the row changes from one tile to the next.', 'Pick the tile that comes next. Take the time you need.', 'You get two tries: 20 points for the first, 10 for the second.'] }
};

/* ---------- Moving between screens ---------- */
const go = h => { if (location.hash === '#' + h) show(); else location.hash = h; };
function show() {
  stopRun();
  let h = location.hash.slice(1);
  if (!me()) h = 'login'; else if (h === 'login' || !h) h = 'games';
  const game = h.startsWith('play-') && GAMES[h.slice(5)] ? h.slice(5) : '';
  const screen = game ? () => play(game) : { login, scores, player }[h] || home;
  screen();
  $('#nav').hidden = $('.brand').hidden = h === 'login';
  $$('#nav a').forEach(a => { const on = a.hash === '#' + h || (a.hash === '#games' && (game || screen === home)); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  setScene(game || 'home');
  scrollTo(0, 0);
  if (shown) $('h1', app)?.focus({ preventScroll: true });
  shown = true;
}
let shown = false;
addEventListener('hashchange', show);
addEventListener('resize', () => { setScene(scene); paintPosters(); });
// Another tab changed the saved data: use the newer copy
addEventListener('storage', e => { if (e.key === KEY && e.newValue && !run) { try { db = { ...db, ...JSON.parse(e.newValue) }; show(); } catch { /* keep what we have */ } } });

/* ---------- What features.js can use ---------- */
window.MentalMax = {
  $, $$, esc, badge, GAMES, hooks, go, plural, ensurePlayer,
  player: me,
  session: () => run,
  // Opens a shared round. m: { n, game, seed, startsAt } with startsAt on the performance.now() clock
  startMatch(m) { match = m; go('play-' + m.game); },
  endRun(why) { if (run && run.end) run.end(why); else if (run) { const r = run; stopRun(true); start(r.id, r.match); run.end(why); } },
  // Freezes the current game behind a cover. html is what the cover says
  pause(on, html = '') {
    const body = $('#body'), old = $('.cover');
    if (!on) { if (old) { old.remove(); body.inert = false; } run?.pause(false); return; }
    if (!run) return;
    run.pause(true);
    if (!old && body) { body.inert = true; body.insertAdjacentHTML('afterend', `<div class="cover">${html}</div>`); }
  }
};

showMotion();
show();
requestAnimationFrame(frame);
}
