/* Mental Max. Plain JavaScript, no libraries.
   Sections: helpers, storage, backgrounds, screens, game runner, the eight games, start-up.
   Wrapped (the year in review) is in wrapped.js. Games that players make are in maker.js.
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

// Made games keep their own best score and stay out of points and Wrapped, so nobody can pad their total
function addMadePlay(id, score) {
  const p = me(), c = p.made?.find(x => 'c-' + x.id === id), before = c?.best;
  if (c) { c.best = Math.max(before ?? 0, score); c.played = (c.played || 0) + 1; }
  if (!p.days.includes(dayKey())) p.days = [...p.days, dayKey()].slice(-400);
  save();
  return { before, isBest: before !== undefined && score > before };
}
function addPlay(game, score, stars) {
  const p = me();
  const before = p.best[game];
  p.plays.push({ game, score, stars, at: Date.now() });
  p.plays = p.plays.slice(-1500);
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

/* ---------- Backgrounds: op-art illusions ---------- */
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
  },
  // Stacked cubes that flip between poking out and poking in
  cubes(c, w, h, t, p, k) {
    const s = k.s || Math.max(34, w / 30), dx = s * Math.sqrt(3), dy = s * 1.5, ox = (t * 3) % dx, oy = (t * 1.73) % (dy * 2);
    [[p[1], -1], [p[2], 1]].forEach(([col, side]) => {
      c.fillStyle = col; c.beginPath();
      for (let j = -3; j * dy < h + dy * 2; j++) for (let i = -2; i * dx < w + dx * 2; i++) {
        const x = i * dx + (j & 1 ? dx / 2 : 0) + ox, y = j * dy + oy, e = side * dx / 2;
        c.moveTo(x, y); c.lineTo(x + e, y - s / 2); c.lineTo(x + e, y + s / 2); c.lineTo(x, y + s); c.closePath();
      }
      c.fill();
    });
  },
  // Nested squares that seem to spiral down a tunnel
  twist(c, w, h, t, p, k) {
    const step = .13 + .05 * Math.sin(t * .13), cy = h * (k.cy ?? .5), shrink = k.s || .88;
    for (let r = Math.hypot(w, h), i = 0; r > 5; r *= shrink, i++) {
      c.fillStyle = p[i % 2]; c.beginPath();
      for (let q = 0; q < 4; q++) { const a = q * TAU / 4 + i * step + t * .02; c.lineTo(w / 2 + Math.cos(a) * r, cy + Math.sin(a) * r); }
      c.closePath(); c.fill();
    }
  },
  // Dots that swell and shrink, so the flat page looks rolled
  dots(c, w, h, t, p, k) {
    const s = k.s || Math.max(36, w / 32);
    c.fillStyle = p[1]; c.beginPath();
    for (let j = 0, y = s / 2; y < h + s; y += s * .87, j++) for (let x = j % 2 ? 0 : s / 2; x < w + s; x += s) {
      const r = s * (.28 + .17 * Math.sin(x * .16 / s * 2 + t * .25) * Math.cos(y * .2 / s * 2 - t * .18));
      c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU);
    }
    c.fill();
  },
  // Zigzag bands that look like folded paper
  folds(c, w, h, t, p, k) {
    const s = k.s || Math.max(44, w / 24), b = s * .62, drift = (t * 4) % (b * 2);
    [0, 1].forEach(side => {
      c.fillStyle = p[1 + side]; c.beginPath();
      for (let i = side, x = side * s; x < w; i += 2, x += s * 2) for (let y = -s * 2 + drift; y < h + s; y += b * 2) {
        const a = side ? s * .6 : 0, z = s * .6 - a;
        c.moveTo(x, y + a); c.lineTo(x + s, y + z); c.lineTo(x + s, y + z + b); c.lineTo(x, y + a + b); c.closePath();
      }
      c.fill();
    });
  }
};
// soft: page background. bold: posters and Wrapped. s: pattern size on posters
const SCENES = {
  home: { art: 'spin', soft: ['#a4aeff', '#b7bfff'], bold: ['#8f97ff', '#c9ceff'] },
  echo: { art: 'cafe', soft: ['#7f82f3', '#8f93f8', '#7376e6'], bold: ['#c9ceff', '#3a34a0', '#7d86f5'], s: 30 },
  ink: { art: 'moire', soft: ['#ff9c87', '#ff8f78', '#ffab98'], bold: ['#ffe1d9', '#ef4a30', '#1e1b4b'], s: 13 },
  eye: { art: 'bulge', soft: ['#ffcb4a', '#ffc233'], bold: ['#ffe7a3', '#d97706'], s: 24 },
  next: { art: 'waves', soft: ['#5ccdbb', '#4fc3b0'], bold: ['#d3f7ef', '#0f7f70'], s: 17 },
  pairs: { art: 'cubes', soft: ['#ffa9d2', '#ff9bc9', '#ff8ec1'], bold: ['#ffe3f0', '#f0479a', '#8a1f5c'], s: 22 },
  spin: { art: 'twist', soft: ['#7fceff', '#6cc4fb'], bold: ['#d8f0ff', '#0b6fb8'], s: .84 },
  sums: { art: 'dots', soft: ['#c0e460', '#b1d94d'], bold: ['#eefac8', '#4f7d0c'], s: 21 },
  words: { art: 'folds', soft: ['#dcafff', '#d3a0ff', '#cb94fb'], bold: ['#f3e2ff', '#a04bf0', '#5b1fa3'], s: 27 }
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
  paint(cv, cv.dataset.art, SCENES[cv.dataset.art].bold, 6, { dpr: Math.min(2, devicePixelRatio || 1), s: SCENES[cv.dataset.art].s }));

const bg = $('#bg');
let scene = 'home', clock = 40, lastFrame = 0, centreY = .5;
let motion = db.motion ?? !matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrolled = () => scene === 'home' ? Math.max(0, scrollY) : 0;
const paintBg = () => paint(bg, scene, SCENES[scene].soft, clock, { cy: centreY - (motion ? scrolled() * .3 / innerHeight : 0) });
function frame(now) {
  if (motion && !document.hidden && now - lastFrame > 32) {
    clock += Math.min(.1, (now - lastFrame) / 1000); lastFrame = now; hooks.frame ? hooks.frame(clock) : paintBg();
  }
  requestAnimationFrame(frame);
}
function setScene(name) {
  scene = name;
  const hero = $('.login > img'), hello = $('.hello');
  centreY = hero ? (hero.offsetTop + hero.offsetWidth * .2) / innerHeight : hello ? (hello.offsetTop + hello.offsetHeight / 2) / innerHeight : .62;
  layFloats(); paintBg();
}
function showMotion() {
  root.dataset.motion = motion ? 'on' : 'off';
  $('#motion').setAttribute('aria-checked', motion);
}
$('#motion').onclick = () => { motion = !motion; db.motion = motion; save(); showMotion(); layFloats(); paintBg(); };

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

/* ---------- Parallax ----------
   Runs on the pages that scroll, not in games. The Motion switch turns it off.
   Layers from back to front: background pattern, floating shapes, greeting, posters.
   Each shape: picture (a badge number or a star colour), left %, place down the page 0 to 1, size, speed, turn.
   Speed 1 moves with the page. Lower looks farther away, higher looks closer. */
const FLOATS = [
  [A, 7, .12, 44, .35, 0], [2, 88, .13, 104, .7, .04], [0, 2, .3, 92, .75, 0], [I, 95, .33, 34, .3, 0], [5, 15, .24, 50, .4, .12], [A, 71, .22, 30, .5, 0],
  [3, 97, .5, 84, .8, .03], [A, 1, .55, 58, 1.25, 0], [1, 26, .4, 46, .4, .08], [4, 94, .74, 74, 1.2, 0], [5, 0, .78, 108, .85, .06], [A, 50, .64, 38, .45, 0], [2, 4, .97, 60, .55, -.05], [0, 90, .95, 62, .6, 0]
];
const floats = $('#float');
floats.innerHTML = FLOATS.map(([k]) => typeof k === 'number' ? badge(k) : `<svg viewBox="0 0 100 100"><path d="M50 2Q56 44 98 50Q56 56 50 98Q44 56 2 50Q44 44 50 2Z" fill="${k}" stroke="${N}" stroke-width="5" stroke-linejoin="round"/></svg>`).join('');
// Spreads the shapes over the whole page, however long it is
function layFloats() {
  floats.hidden = scene !== 'home';
  const extra = Math.max(0, root.scrollHeight - innerHeight), small = innerWidth < 760 ? .62 : 1, text = !$('.hello') && !$('.login'); // pages with plain text keep the middle clear
  [...floats.children].forEach((el, i) => {
    const [, x, down, size, speed] = FLOATS[i], s = size * small;
    el.style.cssText = `width:${s}px;left:calc(${x}% - ${s / 2}px);top:${down * (innerHeight + extra * (motion ? speed : 1)) - s / 2}px;opacity:${speed < .5 ? .7 : 1};${text && x > 5 && x < 94 ? 'display:none' : ''}`;
  });
  drift();
}
function drift() {
  const y = scrolled(), hello = $('.hello'), arts = $$('[data-drift]').map(el => [el, el.parentElement.getBoundingClientRect()]);
  [...floats.children].forEach((el, i) => { const [, , , , speed, turn] = FLOATS[i]; el.style.transform = `translate3d(0,${-y * (motion ? speed : 1)}px,0) rotate(${motion ? y * turn : 0}deg)`; });
  if (hello) { hello.style.transform = motion ? `translate3d(0,${y * .45}px,0)` : ''; hello.style.opacity = motion ? Math.max(0, 1 - y / (hello.offsetHeight * .8)) : ''; }
  // Pictures are taller than their frames and slide inside them, like a view through a window
  arts.forEach(([el, r]) => { const k = Math.max(-1, Math.min(1, (r.top + r.height / 2) / innerHeight * 2 - 1)); el.style.transform = motion ? `translate3d(0,${-k * r.height * .165}px,0)` : ''; });
}
let drifting = false;
addEventListener('scroll', () => {
  if (!motion || drifting || scene !== 'home') return;
  drifting = true; requestAnimationFrame(() => { drifting = false; drift(); if (!hooks.frame) paintBg(); });
}, { passive: true });

/* ---------- NotMadMax, the mascot ---------- */
// A calm brain who cheers people on and never scolds. say: what he says in his speech bubble
const mascot = (say = '', cls = '') => `<div class="max ${cls}"><svg viewBox="0 0 400 400" aria-hidden="true"><g stroke="#1e1b4b" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><path d="M165 300 L160 352 M240 300 L246 352" fill="none"/><ellipse cx="150" cy="358" rx="26" ry="13" fill="#1e1b4b"/><ellipse cx="256" cy="358" rx="26" ry="13" fill="#1e1b4b"/><path d="M330 205 Q372 182 368 138" fill="none"/><circle cx="368" cy="128" r="17" fill="#8f97ff"/><path d="M78 225 Q44 246 52 284" fill="none"/><circle cx="54" cy="292" r="17" fill="#8f97ff"/><path d="M118 268 C62 270 46 206 84 182 C66 128 120 86 166 104 C186 58 256 58 278 104 C330 92 366 140 344 184 C378 212 356 276 304 272 C284 304 226 310 204 284 C178 310 128 304 118 268 Z" fill="#8f97ff"/><path d="M204 104 C192 140 218 156 204 196 M128 150 C148 138 168 160 156 182 M280 142 C258 138 252 162 268 180 M110 222 C126 212 140 224 136 238 M300 218 C282 214 278 230 288 240 M204 236 C196 256 214 270 204 284" fill="none" stroke-width="6"/><path d="M66 150 Q208 112 352 150 L350 184 Q208 148 68 184 Z" fill="#fbbf24"/><path d="M350 160 L392 140 L382 170 L394 194 L350 180 Z" fill="#d97706"/><circle cx="168" cy="214" r="25" fill="#fff"/><circle cx="246" cy="214" r="25" fill="#fff"/></g><circle cx="172" cy="218" r="11" fill="#1e1b4b"/><circle cx="250" cy="218" r="11" fill="#1e1b4b"/><circle cx="176" cy="213" r="4" fill="#fff"/><circle cx="254" cy="213" r="4" fill="#fff"/><path d="M184 252 Q208 272 232 252" fill="none" stroke="#1e1b4b" stroke-width="8" stroke-linecap="round"/><ellipse cx="140" cy="246" rx="14" ry="8" fill="#ff98c9"/><ellipse cx="276" cy="246" rx="14" ry="8" fill="#ff98c9"/><path d="M300 70 L308 92 L330 100 L308 108 L300 130 L292 108 L270 100 L292 92 Z" fill="#fbbf24" stroke="#1e1b4b" stroke-width="5" stroke-linejoin="round"/><path d="M78 60 L83 75 L98 80 L83 85 L78 100 L73 85 L58 80 L73 75 Z" fill="#fbbf24" stroke="#1e1b4b" stroke-width="4" stroke-linejoin="round"/></svg>${say ? `<p class="bubble"><b>NotMadMax</b>${say}</p>` : ''}</div>`;
function maxSays(stars, best, first) {
  if (best) return pick(['A new best! I knew you had it.', 'New best score. Your brain is on fire, in a good way.']);
  if (first) return 'Your first score here. Now you have something to beat.';
  return stars === 3 ? pick(['Brilliant round. Three stars!', 'Top marks. Stay cool, champion.'])
    : stars === 2 ? pick(['Nice work. Your brain is warming up.', 'Good round. One more star is close.'])
    : pick(['Every round trains your brain. Try once more?', 'No stress. Slow down and you will get there.']);
}

/* ---------- Screens ---------- */
const star = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.1L12 17.9l-6.3 3.5L7 14.3l-5.2-5 7.1-.9z" fill="${on ? A : '#e4e6f7'}" stroke="${N}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const saveNote = () => canSave ? 'Scores are saved in this browser on this device.' : 'This browser is blocking storage, so scores will be lost when you close the page.';

let adding = false;
function login() {
  const list = db.players.length && !adding;
  app.innerHTML = `<section class="login">
    <img src="assets/logo.webp" alt="Mental Max" width="1100" height="441">
    ${mascot(list ? 'Welcome back! Pick your player.' : 'Hi, I’m NotMadMax. Let’s warm up your brain.', 'wide')}
    <div class="panel">${list ? `
      <h1 tabindex="-1">Who's playing?</h1>
      <ul class="players">${db.players.map(p => `<li><button type="button" data-id="${esc(p.id)}">${badge(p.badge)}<span><b>${esc(p.name)}</b>${p.total} points</span></button></li>`).join('')}</ul>
      <button class="btn" type="button" id="new">Add a player</button>` : `
      <h1 tabindex="-1">Create your player</h1>
      <p>${location.hash.startsWith('#game-') ? 'Someone sent you a game. Make a player to open it. ' : ''}Eight short games for memory, focus, logic, shapes, numbers and words. Each takes about two minutes.</p>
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
// Goes to the game someone was sent a link to, or to the home page
const arrive = () => go(location.hash.startsWith('#game-') ? location.hash.slice(1) : 'games');
function enter(id) { db.current = id; save(); arrive(); }

const best = (p, id) => EXTRA[id] ? p.made.find(c => 'c-' + c.id === id).best : p.best[id];
function home() {
  const p = me(), s = streak(p), today = p.days.includes(dayKey());
  app.innerHTML = `<div class="hello">${mascot('', 'hero')}<h1 tabindex="-1" aria-label="Hello, ${esc(p.name)}"><span class="hi">Hello,</span><span class="mega" data-t="${esc(p.name)}" style="--fs:min(132px,${Math.round(2000 / p.name.length)}px,${Math.round(150 / p.name.length)}vw)"><span>${esc(p.name)}</span></span></h1>
    <p class="rib">Pick a game. Each takes about two minutes</p>
    ${s ? `<p class="streak">${s}-day streak${today ? '' : '. Play today to keep it going'}</p>` : ''}</div>
    <div class="banners"><a class="wrapban" href="#wrapped"><canvas data-art="home" data-drift aria-hidden="true"></canvas><span class="wt">Your ${new Date().getFullYear()} Wrapped</span><span class="wb">See my story</span></a>
      <a class="wrapban" href="#mygames"><canvas data-art="pairs" data-drift aria-hidden="true"></canvas><span class="wt">Make your own game</span><span class="wb">${p.made?.length ? 'My games' : 'Start'}</span></a></div>
    <div class="posters">${[...Object.entries(GAMES), ...(p.made || []).map(c => ['c-' + c.id, EXTRA['c-' + c.id]])].map(([id, g]) => `<a class="poster" href="#play-${id}" style="--c:${g.colour}">
      <div class="art"><canvas data-art="${g.art || id}" data-drift aria-hidden="true"></canvas></div>
      <div class="t"><h2>${esc(g.name)}</h2><p><b>${g.skill}.</b> ${esc(g.blurb)}</p>
      <div class="go"><span>Play</span><span>${best(p, id) === undefined ? 'New' : `Best ${best(p, id)}`}</span></div></div></a>`).join('')}</div>`;
  paintPosters();
}

/* ---------- Skill hexagon on the Scores page ----------
   Each skill's stat is the average of its last 5 games, as a percentage of the best possible score */
const SKILLS = ['Memory', 'Focus', 'Logic', 'Shapes', 'Numbers', 'Words'];
const grade = v => v === null ? '–' : v >= 90 ? 'S' : v >= 75 ? 'A' : v >= 60 ? 'B' : v >= 45 ? 'C' : v >= 30 ? 'D' : 'E';
function skillStats(p) {
  return SKILLS.map(name => {
    const ids = Object.keys(GAMES).filter(id => GAMES[id].skill === name);
    const last = p.plays.filter(x => ids.includes(x.game)).slice(-5);
    const v = last.length ? Math.round(last.reduce((a, x) => a + Math.min(1, x.score / GAMES[x.game].max), 0) / last.length * 100) : null;
    const next = ids.sort((a, b) => (p.count[a] || 0) - (p.count[b] || 0))[0]; // the game of this skill played least
    return { name, v, g: grade(v), n: last.length, next };
  });
}
function radar(stats) {
  const C = 260, M = 250, R = 165, at = (i, k) => { const a = -Math.PI / 2 + i * Math.PI / 3; return [C + Math.cos(a) * R * k, M + Math.sin(a) * R * k]; };
  const ring = k => stats.map((_, i) => at(i, k).map(n => n.toFixed(1)).join(',')).join(' ');
  const pts = stats.map((s, i) => at(i, Math.max(.04, (s.v || 0) / 100)));
  return `<svg class="radar" viewBox="0 0 520 500" role="img" aria-label="Skill hexagon. ${stats.map(s => `${s.name} ${s.v ?? 'not played'}${s.v === null ? '' : `, grade ${s.g}`}`).join('. ')}.">
    ${[.2, .4, .6, .8].map(k => `<polygon points="${ring(k)}" class="ring"/>`).join('')}
    ${stats.map((_, i) => `<line x1="${C}" y1="${M}" x2="${at(i, 1)[0].toFixed(1)}" y2="${at(i, 1)[1].toFixed(1)}" class="spoke"/>`).join('')}
    <polygon points="${ring(1)}" class="edge"/>
    <g class="shape"><polygon points="${pts.map(q => q.map(n => n.toFixed(1)).join(',')).join(' ')}"/>
    ${pts.map(([x, y], i) => stats[i].v === null ? '' : `<g class="pt"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="22" class="hit"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/><title>${stats[i].name}: ${stats[i].v === null ? 'not played yet' : `${stats[i].v} (${stats[i].g}), from your last ${plural(stats[i].n, 'game')}`}</title></g>`).join('')}</g>
    ${stats.map((s, i) => { const [x, y] = at(i, 1.25), side = x < C - 20 ? 'end' : x > C + 20 ? 'start' : 'middle', dx = side === 'end' ? 18 : side === 'start' ? -18 : 0;
      return `<g class="lab"><text x="${x.toFixed(1)}" y="${(y + 2).toFixed(1)}" text-anchor="middle">${s.name}</text><rect x="${(x - 20).toFixed(1)}" y="${(y + 10).toFixed(1)}" width="40" height="36" rx="5" class="g-${s.g === '–' ? 'none' : s.g}"/><text x="${x.toFixed(1)}" y="${(y + 38).toFixed(1)}" text-anchor="middle" class="gl">${s.g}</text></g>`; }).join('')}
  </svg>`;
}
function statsPanel(p) {
  const stats = skillStats(p), played = stats.filter(s => s.v !== null), all = Math.round(stats.reduce((a, s) => a + (s.v || 0), 0) / 6);
  const top = [...played].sort((a, b) => b.v - a.v)[0], weak = [...stats].sort((a, b) => (a.v ?? -1) - (b.v ?? -1))[0];
  return `<section class="panel stats"><div class="radarbox">${radar(stats)}</div>
    <div class="statside"><h2>Your stats</h2>
      <div class="rank"><span class="mega" data-t="${grade(all)}"><span>${grade(all)}</span></span><p><b>Overall rank</b>${all} out of 100${played.length < 6 ? `. Untried skills count as 0` : ''}</p></div>
      <ul class="skilllist">${stats.map(s => `<li><span>${s.name}</span><b>${s.v ?? '–'}</b><i class="g-${s.g === '–' ? 'none' : s.g}">${s.g}</i></li>`).join('')}</ul>
      ${top ? `<p>Strongest: <b>${top.name}</b>. ${weak !== top ? `Train next: <b>${weak.name}</b>.` : ''}</p>` : ''}
      ${weak !== top ? `<a class="btn main" href="#play-${weak.next}">Train ${weak.name}: ${GAMES[weak.next].name}</a>` : ''}
      <p class="note">Each stat is your average over your last 5 games of that skill.</p></div></section>`;
}
function scores() {
  const p = me(), n = Object.values(p.count).reduce((a, b) => a + b, 0);
  const when = t => dayKey(new Date(t)) === dayKey() ? 'Today' : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  app.innerHTML = `<h1 tabindex="-1">${esc(p.name)}'s scores</h1>` + (!n ? `
    <div class="panel empty" style="margin-top:22px"><p>No scores yet. Finish a game and your score, stars and best will show up here.</p><a class="btn main" href="#games">Pick a game</a></div>` : `
    <div class="sum"><div><b>${p.total}</b>points</div><div><b>${n}</b>${n === 1 ? 'game' : 'games'} played</div><div><b>${streak(p)}</b>day streak</div></div>
    ${statsPanel(p)}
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
  $('#del').onclick = () => ask(`Delete ${p.name}?`, 'This removes the player, their scores and the games they made on this device. It cannot be undone.', 'Delete player', 'Keep player',
    () => { db.players = db.players.filter(x => x.id !== db.current); db.current = null; save(); go('login'); });
}
// One question box for everything that can't be undone
function ask(title, text, yes, no, then) {
  $('#cTitle').textContent = title; $('#cText').textContent = text; $('#cYes').textContent = yes; $('#cNo').textContent = no;
  $('#cYes').onclick = () => { $('#confirm').close(); then(); };
  $('#confirm').showModal();
}
$('#cNo').onclick = () => $('#confirm').close();

/* ---------- Game runner ---------- */
// Made games, by id: 'c-...' for the player's own list, 'room' for the one a multiplayer room is playing
const EXTRA = {};
const gameOf = id => GAMES[id] || EXTRA[id];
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
  const g = gameOf(id);
  app.innerHTML = `<section class="panel play" style="--c:${g.colour}">
    <div class="bar"><button class="quit" type="button">Back</button><h1 tabindex="-1">${esc(g.name)}</h1><div class="pts" aria-label="Score" hidden>0</div></div>
    <div id="live" hidden></div><div class="body" id="body"></div></section>`;
  $('.quit').onclick = () => go(g.custom && id !== 'room' ? 'mygames' : 'games');
  if (match && match.game === id) { const m = match; match = null; countIn(id, m); } else intro(id);
}
// Multiplayer rounds open on a short countdown so everyone starts together
function countIn(id, m) {
  const g = gameOf(id);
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
  const g = gameOf(id);
  $('#body').innerHTML = `<div class="stage intro"><canvas data-art="${g.art || id}" aria-hidden="true"></canvas>
    ${g.custom?.about ? `<p>${esc(g.custom.about)}</p>` : ''}
    <h2>How to play</h2><ul>${g.rules.map(r => `<li>${r}</li>`).join('')}</ul>
    ${g.keys ? `<p class="keys">On a keyboard, press ${g.keys} to answer.</p>` : ''}
    <button class="btn main" type="button" id="start">Start</button></div>`;
  paintPosters();
  $('#start').onclick = () => start(id);
}
function start(id, m) {
  stopRun(true);
  if (m) random = seeded(m.seed);
  const g = gameOf(id);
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
  const g = gameOf(id), stars = score >= g.stars[1] ? 3 : score >= g.stars[0] ? 2 : 1;
  const r = g.custom ? addMadePlay(id, score) : addPlay(id, score, stars); hooks.played?.();
  const ids = Object.keys(GAMES), nextId = ids[(ids.indexOf(id) + 1) % ids.length];
  const line = r.before === undefined ? 'Your first score for this game.' : r.isBest ? `Up from ${r.before}.` : score === r.before ? 'Level with your best.' : `Your best is ${r.before}.`;
  $('.pts').hidden = true; $('.quit').textContent = 'Back';
  $('#body').innerHTML = `<div class="stage result">
    ${why ? `<p class="tag">${esc(why)}</p>` : ''}
    ${mascot(maxSays(stars, r.isBest, r.before === undefined), 'wide')}
    <div class="stars" role="img" aria-label="${stars} of 3 stars">${[1, 2, 3].map(i => star(i <= stars)).join('')}</div>
    <div><div class="big">${score}</div><p>out of ${g.max} points. ${line}</p></div>
    ${r.isBest ? '<p class="tag">New best score</p>' : ''}
    ${m ? '<div id="board"></div>' : ''}
    ${stars < 3 && !m ? `<p>Score ${stars === 1 ? g.stars[0] : g.stars[1]} for ${stars + 1} stars.</p>` : ''}
    <div class="row">${m
      ? '<button class="btn main" type="button" id="again">Open the room</button><a class="btn" href="#scores">See scores</a>'
      : g.custom ? '<button class="btn main" type="button" id="again">Play again</button><a class="btn" href="#mygames">My games</a>'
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
  if (run.onKey?.(e.key)) { e.preventDefault(); return; }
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

/* ---------- Game 5: Pair Up (memory) ---------- */
const FACES = [...BADGES.map(b => b[1]),
  `<circle cx="50" cy="50" r="46" fill="${N}"/><path d="M62 20A32 32 0 1 0 62 80A26 26 0 1 1 62 20Z" fill="${A}"/>`,
  `<circle cx="50" cy="50" r="46" fill="${C}"/><path d="M50 14 80 50 50 86 20 50Z" fill="#fff"/><path d="M50 32 65 50 50 68 35 50Z" fill="${N}"/>`];
const FACE_NAMES = [...BADGES.map(b => b[0]), 'Moon', 'Diamond'];
function playPairs(g) {
  const sizes = [4, 6, 8]; let board = 0;
  const next = () => {
    if (board === sizes.length) return g.end();
    g.round(board);
    const n = sizes[board++], deck = shuffle(shuffle(FACES.map((_, i) => i)).slice(0, n).flatMap(i => [i, i]));
    g.stage.innerHTML = `<div class="cards">${deck.map((_, i) => `<button class="card" type="button" aria-label="Card ${i + 1}, face down"></button>`).join('')}</div>`;
    const cards = $$('.card', g.stage); let up = [], found = 0, misses = 0;
    const turn = (i, on) => {
      cards[i].classList.toggle('up', on);
      cards[i].innerHTML = on ? `<svg viewBox="0 0 100 100" aria-hidden="true">${FACES[deck[i]]}</svg>` : '';
      cards[i].setAttribute('aria-label', `Card ${i + 1}, ${on ? FACE_NAMES[deck[i]] : 'face down'}`);
    };
    const cover = () => { up.forEach(i => turn(i, false)); up = []; };
    g.say(`Find ${n} pairs.`);
    cards.forEach((c, i) => c.onclick = () => {
      if (c.classList.contains('up')) return;
      if (up.length === 2) cover();
      turn(i, true); up.push(i);
      if (up.length < 2) return;
      if (deck[up[0]] !== deck[up[1]]) {
        misses++; const now = up;
        g.say(`No match. ${plural(n - found, 'pair')} to go.`);
        g.later(() => { if (up === now) cover(); }, 1100);
        return;
      }
      up.forEach(k => cards[k].classList.add('done')); up = []; found++; g.add(10);
      if (found < n) { g.say(`A pair. ${n - found} to go.`, 'good'); return; }
      const bonus = Math.max(0, n * 10 - Math.max(0, misses - n / 2) * 5);
      g.add(bonus);
      g.say(`All ${n} pairs, with ${misses ? `${misses} miss${misses === 1 ? '' : 'es'}` : 'no misses'}. Bonus: ${bonus} points.`, 'good');
      g.next(next, board === sizes.length);
    });
  };
  next();
}

/* ---------- Game 6: Spin Match (shapes) ---------- */
const spun = (cells, n = 1) => { for (let i = 0; i < n; i++) cells = cells.map(([x, y]) => [-y, x]); return cells; }; // quarter turns clockwise
const flipped = cells => cells.map(([x, y]) => [-x, y]);
const tidy = cells => { const x0 = Math.min(...cells.map(c => c[0])), y0 = Math.min(...cells.map(c => c[1])); return cells.map(([x, y]) => [x - x0, y - y0]).sort((a, b) => a[1] - b[1] || a[0] - b[0]); };
const shapeKey = cells => tidy(cells).join(' ');
const fits = cells => tidy(cells).every(c => c[0] < 4 && c[1] < 4);
const beside = (cells, [x, y]) => cells.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) === 1);
const joined = cells => { const seen = [cells[0]]; for (let i = 0; i < seen.length; i++) cells.forEach(c => { if (!seen.includes(c) && beside([seen[i]], c)) seen.push(c); }); return seen.length === cells.length; };
const grow = cells => { const all = cells.flatMap(([x, y]) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]).filter(([x, y]) => !cells.some(c => c[0] === x && c[1] === y)); return [...cells, pick(all)]; };
function spinPuzzle(n) {
  for (;;) {
    let cells = [[0, 0]]; while (cells.length < n) cells = grow(cells);
    const same = times(4, i => shapeKey(spun(cells, i))), mirror = times(4, i => shapeKey(spun(flipped(cells), i)));
    // Only shapes whose mirror image and every quarter turn look different
    if (!fits(cells) || new Set([...same, ...mirror]).size < 8) continue;
    for (let i = 0; i < 40; i++) {
      const cut = rnd(n), odd = grow(cells.filter((_, k) => k !== cut));
      if (joined(odd) && fits(odd) && ![...same, ...mirror].includes(shapeKey(odd))) {
        const turns = 1 + rnd(3), m = shuffle([0, 1, 2, 3]);
        return { cells, turns, ans: spun(cells, turns), wrong: [spun(flipped(cells), m[0]), spun(flipped(cells), m[1]), spun(odd, rnd(4))] };
      }
    }
  }
}
const drawShape = cells => {
  const t = tidy(cells), s = 21, w = (Math.max(...t.map(c => c[0])) + 1) * s, h = (Math.max(...t.map(c => c[1])) + 1) * s;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${t.map(([x, y]) => `<rect x="${50 - w / 2 + x * s}" y="${50 - h / 2 + y * s}" width="${s}" height="${s}" fill="#2f9be6" stroke="${N}" stroke-width="3.5"/>`).join('')}</svg>`;
};
function playSpin(g) {
  const sizes = [4, 5, 5, 5, 6, 6, 7, 7]; let i = 0;
  const next = () => {
    if (i === sizes.length) return g.end();
    g.round(i);
    const q = spinPuzzle(sizes[i++]), opts = shuffle([q.ans, ...q.wrong]); let tries = 0;
    g.stage.innerHTML = `<h2>Which one is this shape, turned?</h2><div class="ref">${drawShape(q.cells)}</div>`;
    g.say('Watch out for mirror images.');
    g.stage.append(options(opts.map(drawShape), 4, (k, b, all) => {
      tries++;
      const right = opts[k] === q.ans;
      if (!right && tries === 1) { b.classList.add('wrong'); b.disabled = true; g.say('Not that one. Have another look.', 'bad'); return; }
      all.forEach(x => x.disabled = true); all[opts.indexOf(q.ans)].classList.add('right');
      if (right) g.add(tries === 1 ? 25 : 10); else b.classList.add('wrong');
      $('.ref svg').style.transform = `rotate(${q.turns * 90}deg)`;
      g.say(`${right ? 'Right. ' : 'Here it is. '}It made ${['a quarter', 'a half', 'a three-quarter'][q.turns - 1]} turn clockwise.`, right ? 'good' : '');
      g.next(next, i === sizes.length);
    }, true));
  };
  next();
}

/* ---------- Game 7: Quick Sums (numbers) ---------- */
function playSums(g) {
  let round = 0;
  const next = () => {
    if (round === 10) return g.end();
    g.round(round);
    const [parts, lo, hi] = round < 3 ? [2, 2, 9] : round < 8 ? [3, 2, 14] : [4, 4, 19]; round++;
    const num = () => lo + rnd(hi - lo + 1), key = times(parts, num), target = key.reduce((a, b) => a + b);
    const nums = shuffle([...key, ...times(6 - parts, num)]), on = new Set(); let over = false, open = true;
    g.stage.innerHTML = `<h2>Make this number</h2><div class="target">${target}</div><p class="sum-line"></p>`;
    const line = $('.sum-line', g.stage);
    const tiles = options(nums.map(String), 3, (i, b) => {
      if (!open) return;
      on.has(i) ? on.delete(i) : on.add(i);
      b.setAttribute('aria-pressed', on.has(i));
      const list = [...on].map(k => nums[k]), sum = list.reduce((x, y) => x + y, 0);
      line.textContent = list.length ? `${list.join(' + ')} = ${sum}` : 'Nothing picked yet';
      if (sum > target) { over = true; g.say(`That is ${sum - target} too many. Tap a number to take it off.`, 'bad'); return; }
      if (sum < target) { g.say(list.length ? `${target - sum} to go.` : ''); return; }
      open = false; g.add(over ? 10 : 20); on.forEach(k => tiles.children[k].classList.add('right'));
      g.say(over ? 'Got it. 10 points.' : 'Got it first time. 20 points.', 'good');
      g.later(next, 1300);
    });
    line.textContent = 'Nothing picked yet';
    [...tiles.children].forEach(b => { b.classList.add('num'); b.setAttribute('aria-pressed', false); });
    g.stage.append(tiles);
    g.say('Tap the numbers that add up to it.');
  };
  next();
}

/* ---------- Game 8: Word Twist (words) ---------- */
// Every word here has one clear answer: no common word uses the same letters
const WORDS = {
  4: 'frog jump milk fish desk gift duck corn hand king book drum fork bulb tree'.split(' '),
  5: 'music tiger happy river queen piano candy juice zebra robot storm truck beach magic pizza honey plant world jelly chess'.split(' '),
  6: 'rocket banana monkey guitar bridge window yellow pencil puzzle spring summer rabbit butter jungle market dragon school turtle bright cookie ticket'.split(' '),
  7: 'rainbow kitchen balloon giraffe holiday dolphin penguin blanket diamond popcorn picture morning journey village chicken captain library volcano'.split(' ')
};
// list: words from a made game, as [{ chars, clue }]. Without it, words come from WORDS
function playWords(g, list) {
  const sizes = list || [4, 4, 5, 5, 6, 6, 7, 7], used = []; let i = 0;
  const next = () => {
    if (i === sizes.length) return g.end();
    g.round(i);
    const now = sizes[i++], word = list ? now.chars : [...pick(WORDS[now].filter(w => !used.includes(w)))], whole = word.join(''); used.push(whole);
    let letters; do letters = shuffle(word); while (letters.join('') === whole);
    const cols = word.length > 7 ? Math.ceil(word.length / 2) : word.length;
    let put = [], cost = 0, open = true;
    g.stage.innerHTML = `<h2 class="ask">${list && now.clue ? esc(now.clue) : 'Unscramble the word'}</h2><div class="slots" style="--n:${cols}"></div><div class="letters" style="--n:${cols}"></div><button class="btn" type="button" id="hint">Hint</button>`;
    const slots = $('.slots', g.stage), tray = $('.letters', g.stage);
    const draw = () => {
      slots.innerHTML = times(word.length, k => `<button type="button" class="slot" ${put[k] === undefined ? 'disabled aria-label="Empty"' : `aria-label="Take back ${esc(letters[put[k]])}"`}>${put[k] === undefined ? '' : esc(letters[put[k]])}</button>`).join('');
      tray.innerHTML = letters.map((l, k) => `<button type="button" class="btn letter" ${put.includes(k) ? 'disabled' : ''}>${esc(l)}</button>`).join('');
      [...slots.children].forEach((b, k) => b.onclick = () => { if (open) { put.splice(k, 1); draw(); } });
      [...tray.children].forEach((b, k) => b.onclick = () => add(k));
    };
    const add = k => {
      if (!open || put.includes(k)) return;
      put.push(k); draw();
      if (put.length < word.length) return;
      if (put.map(x => letters[x]).join('') !== whole) { cost++; g.say('Not quite. Tap a letter above to take it back.', 'bad'); return; }
      open = false; const pts = Math.max(5, 20 - cost * 5); g.add(pts);
      slots.classList.add('solved'); $('#hint').disabled = true;
      g.say(`Yes, ${whole}. ${pts} points.`, 'good'); g.later(next, 1300);
    };
    $('#hint').onclick = () => { // keeps the letters that are already right and adds the next one
      if (!open) return;
      cost++; let k = 0; while (k < put.length && letters[put[k]] === word[k]) k++;
      put = put.slice(0, k); g.say(`Letter ${k + 1} is ${word[k].toUpperCase()}.`);
      add(letters.findIndex((l, x) => l === word[k] && !put.includes(x)));
    };
    g.onKey = key => {
      if (key === 'Backspace') { if (open && put.length) { put.pop(); draw(); } return true; }
      const k = letters.findIndex((l, x) => l === key.toLowerCase() && !put.includes(x));
      if (k < 0) return false;
      add(k); return true;
    };
    draw(); g.say('Tap the letters in order.');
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
    rules: ['Work out how the row changes from one tile to the next.', 'Pick the tile that comes next. Take the time you need.', 'You get two tries: 20 points for the first, 10 for the second.'] },
  pairs: { name: 'Pair Up', skill: 'Memory', colour: '#ff98c9', blurb: 'Turn over two cards at a time and find the pairs.', rounds: 3, max: 360, stars: [220, 310], play: playPairs,
    rules: ['Turn over two cards. If they match, they stay up.', 'Remember where each picture was.', 'There are three boards. Fewer misses earn a bigger bonus.'] },
  spin: { name: 'Spin Match', skill: 'Shapes', colour: '#6fc6fb', blurb: 'One of these is the same shape, turned around. Which?', rounds: 8, max: 200, stars: [110, 165], play: playSpin, keys: '1 to 4',
    rules: ['Turn the shape around in your mind.', 'Pick the copy that matches. The others are mirror images or have a block out of place.', 'You get two tries: 25 points for the first, 10 for the second.'] },
  sums: { name: 'Quick Sums', skill: 'Numbers', colour: '#b8dd57', blurb: 'Pick the numbers that add up to the target.', rounds: 10, max: 200, stars: [140, 180], play: playSums, keys: '1 to 6',
    rules: ['Tap numbers until they add up to the target.', 'Tap a number again to take it off.', 'Never go over and you earn 20 points. Go over and fix it, and you earn 10.'] },
  words: { name: 'Word Twist', skill: 'Words', colour: '#d3a3ff', blurb: 'The letters got mixed up. Put the word back together.', rounds: 8, max: 160, stars: [100, 140], play: playWords, keys: 'the letters',
    rules: ['Tap the letters in the right order to make a word.', 'Tap a letter in the answer to take it back.', 'Each word is worth 20 points, less 5 for each hint or wrong try.'] }
};

/* ---------- Moving between screens ---------- */
const go = h => { if (location.hash === '#' + h) show(); else location.hash = h; };
function show() {
  stopRun(); $$('dialog[open]').forEach(d => d.close());
  let h = location.hash.slice(1);
  if (!me()) h = 'login'; else if (h === 'login' || !h) h = 'games';
  Object.keys(EXTRA).forEach(k => { if (k !== 'room') delete EXTRA[k]; });
  (me()?.made || []).forEach(c => { EXTRA['c-' + c.id] = window.buildGame(c, 'c-' + c.id); });
  const game = h.startsWith('play-') && gameOf(h.slice(5)) ? h.slice(5) : '', sent = /^game-[A-Z2-9]{8}$/.test(h) && h.slice(5);
  const screen = game ? () => play(game) : sent ? () => window.drawShared(sent) : { mygames: () => window.drawMine(), make: () => window.drawMake(), admin: () => window.drawAdmin(), login, scores, player, wrapped: () => window.drawWrapped() }[h] || home;
  screen();
  $('#nav').hidden = $('.brand').hidden = h === 'login';
  $$('#nav a').forEach(a => { const on = a.hash === '#' + h || (a.hash === '#games' && (game || sent || screen === home || h === 'mygames' || h === 'make')); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  setScene(game ? gameOf(game).art || game : 'home');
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
  session: () => run, gameOf, arrive, ask, save, shuffle, options, playWords, paintPosters, relay: () => setScene(scene), drift, paint, SCENES, dayKey,
  motion: () => motion, clock: () => clock,
  // Opens a shared round. m: { n, game, seed, startsAt } with startsAt on the performance.now() clock
  // made: the content, when it is a game somebody made
  startMatch(m, made) { if (made) EXTRA.room = window.buildGame(made, 'room'); match = m; go('play-' + m.game); },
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
document.fonts?.ready.then(() => setScene(scene)); // sizes change once the fonts arrive
requestAnimationFrame(frame);
}
