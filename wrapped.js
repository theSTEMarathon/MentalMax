/* Mental Max Wrapped: turns a player's saved games into a full-screen story and a picture to share.
   drawWrapped() is the page at #wrapped. tell() plays the story. */
{
'use strict';
const $ = s => document.querySelector(s);
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const num = n => n.toLocaleString('en');
const some = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
const TYPES = {
  Memory: ['The Memory Keeper', 'You see it once and it stays put.'],
  Focus: ['The Sharp Eye', 'Tricks and distractions do not get far with you.'],
  Logic: ['The Pattern Hunter', 'If there is a rule, you find it.'],
  Shapes: ['The Shape Shifter', 'You can turn the world around in your head.'],
  Numbers: ['The Number Cruncher', 'Totals fall into place when you are near.'],
  Words: ['The Word Weaver', 'Give you a jumble and you give back a word.']
};
// Full-screen colours for the story: bright, but softer than the posters so big moving patterns stay easy on the eyes
const STORY = {
  home: ['#959dff', '#b9c0ff'], echo: ['#a9b0ff', '#8288f5', '#6468e0'], ink: ['#ffb09d', '#ff9079', '#ff7a61'], eye: ['#ffd566', '#fbb62c'], next: ['#86dccd', '#52c6b3'],
  pairs: ['#ffc0de', '#fa90c2', '#ea69a9'], spin: ['#9bd8ff', '#62bdf7'], sums: ['#d2ef83', '#aad548'], words: ['#e4c3ff', '#cd9bfb', '#b377ee']
};
let period = 'year', tale = null; // tale: the story being shown

/* ---------- Working out the numbers ---------- */
function periods(plays) {
  const y = new Date().getFullYear(), m = new Date().getMonth(), list = [
    { id: 'month', name: MONTHS[m], from: new Date(y, m, 1), to: new Date(y, m + 1, 1) },
    { id: 'year', name: String(y), from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1) }];
  if (plays.some(p => new Date(p.at).getFullYear() === y - 1)) list.push({ id: 'last', name: String(y - 1), from: new Date(y - 1, 0, 1), to: new Date(y, 0, 1) });
  return list;
}
function sumUp(all) {
  const { GAMES, dayKey } = MentalMax, plays = all.filter(p => GAMES[p.game]).sort((a, b) => a.at - b.at);
  if (!plays.length) return null;
  const group = (list, key) => list.reduce((o, p) => { (o[key(p)] ||= []).push(p); return o; }, {});
  const pct = p => p.score / GAMES[p.game].max, mean = l => l.reduce((a, p) => a + pct(p), 0) / l.length;
  const byGame = group(plays, p => p.game), bySkill = group(plays, p => GAMES[p.game].skill), byDay = group(plays, p => dayKey(new Date(p.at)));
  const days = Object.keys(byDay).sort();
  let streak = 0, run = 0, prev = null;
  for (const d of days) { // noon avoids clock-change surprises
    const t = new Date(d + 'T12:00').getTime(); run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; streak = Math.max(streak, run); prev = t;
  }
  const [favId, favPlays] = Object.entries(byGame).sort((a, b) => b[1].length - a[1].length)[0];
  const skills = Object.entries(bySkill).map(([name, l]) => ({ name, avg: mean(l), colour: GAMES[l[0].game].colour })).sort((a, b) => b.avg - a.avg);
  const best = plays.reduce((a, p) => pct(p) > pct(a) ? p : a);
  const climb = Object.entries(byGame).map(([id, l]) => { const top = l.reduce((a, p) => p.score > a.score ? p : a); return { id, first: l[0].score, top: top.score, gain: pct(top) - pct(l[0]) }; }).sort((a, b) => b.gain - a.gain)[0];
  const [monthKey, monthPlays] = Object.entries(group(plays, p => dayKey(new Date(p.at)).slice(0, 7))).sort((a, b) => b[1].length - a[1].length)[0];
  const time = Object.entries(group(plays, p => { const h = new Date(p.at).getHours(); return h < 5 || h >= 21 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'; })).sort((a, b) => b[1].length - a[1].length)[0][0];
  return {
    games: plays.length, points: plays.reduce((a, p) => a + p.score, 0), stars: plays.reduce((a, p) => a + p.stars, 0), days: days.length, kinds: Object.keys(byGame).length,
    streak, fav: { id: favId, n: favPlays.length, best: Math.max(...favPlays.map(p => p.score)) }, skills, best, bestPct: Math.round(pct(best) * 100), climb,
    month: { key: monthKey, n: monthPlays.length, days: new Set(monthPlays.map(p => new Date(p.at).getDate())) }, time, type: TYPES[skills[0].name]
  };
}
// Made-up plays for the example story
function examplePlays() {
  const { GAMES } = MentalMax, ids = Object.keys(GAMES), weight = ['echo', 'eye', 'next', 'pairs', 'words', 'eye', 'spin', 'eye', ...ids], out = [], day = new Date();
  for (let d = 44; d >= 0; d--) {
    if ((d * 7) % 5 === 1 && d > 9) continue;
    for (let k = 0; k <= (d * 5) % 3; k++) {
      const game = weight[(d * 11 + k * 7) % weight.length], g = GAMES[game], at = new Date(day.getFullYear(), day.getMonth(), day.getDate() - d, 18 + k, 12).getTime();
      const skill = { Focus: .66, Memory: .55, Words: .6, Logic: .58, Shapes: .5, Numbers: .62 }[g.skill], score = Math.round(g.max * Math.min(.97, skill + (44 - d) * .006 + ((d * 13 + k * 5) % 10) * .012) / 5) * 5;
      out.push({ game, score, at, stars: score >= g.stars[1] ? 3 : score >= g.stars[0] ? 2 : 1 });
    }
  }
  return out;
}

/* ---------- The page at #wrapped ---------- */
window.drawWrapped = () => {
  const { player, esc, paint, SCENES } = MentalMax, p = player(), list = periods(p.plays);
  const now = list.find(x => x.id === period) || list[1], plays = p.plays.filter(x => x.at >= now.from && x.at < now.to);
  $('#app').innerHTML = `<section class="wcover"><canvas data-drift aria-hidden="true"></canvas>
    <h1 tabindex="-1" class="rib">${esc(p.name)}'s Wrapped</h1>
    <div class="mega ${now.name.length > 5 ? 'word' : ''}" data-t="${now.name}" style="${now.name.length > 5 ? '' : '--fs:clamp(96px,27vw,200px)'}"><span>${now.name}</span></div>
    <div class="seg" role="group" aria-label="Period">${list.map(x => `<button type="button" data-p="${x.id}" aria-pressed="${x === now}">${x.name}</button>`).join('')}</div>
    <p>${plays.length ? `You have played ${some(plays.length, 'game')} so far. Your story is ready, and it grows each time you play.` : `You have no games in ${now.name} yet. Finish one and your story starts here.`}</p>
    <div class="row" style="justify-content:center">${plays.length ? '<button class="btn main" type="button" id="tell">Play my Wrapped</button>' : '<a class="btn main" href="#games">Pick a game</a>'}
    ${plays.length < 8 ? '<button class="btn" type="button" id="sample">See an example</button>' : ''}</div></section>`;
  paint($('.wcover canvas'), 'home', SCENES.home.bold, 6, { dpr: Math.min(2, devicePixelRatio || 1), cy: .36 });
  MentalMax.drift();
  document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { period = b.dataset.p; window.drawWrapped(); $(`[data-p=${period}]`).focus(); });
  if ($('#tell')) $('#tell').onclick = () => tell(sumUp(plays), now.name, p.name);
  if ($('#sample')) $('#sample').onclick = () => tell(sumUp(examplePlays()), now.name, p.name, true);
};

/* ---------- The story ---------- */
const mega = (text, kind = '', style = '') => `<div class="mega ${kind}" data-t="${text}" style="${style}"><span>${text}</span></div>`;
const count = n => mega(num(n), 'count', num(n).length > 3 ? `--fs:clamp(80px,${Math.round(88 / num(n).length)}vw,170px)` : '');
// Long names go on separate lines so the big letters always fit
const bigName = (t, kind = '') => { const lines = t.split(' ').reduce((a, w) => { const l = a.at(-1); if (l !== undefined && (l + ' ' + w).length <= 11) a[a.length - 1] = l + ' ' + w; else a.push(w); return a; }, []), long = Math.max(...lines.map(l => l.length)) > 8; return `<div>${lines.map(l => mega(l, 'word ' + kind, long ? '--fs:clamp(46px,14vw,92px)' : '')).join('<br>')}</div>`; };

function slides(s, when, name) {
  const { GAMES, badge, player } = MentalMax, fav = GAMES[s.fav.id], b = GAMES[s.best.game], [y, m] = s.month.key.split('-').map(Number);
  const year = /^\d/.test(when), date = new Date(s.best.at), size = new Date(y, m, 0).getDate(), gap = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  // Each card gets its own background, and the favourite game keeps its own
  const pool = ['sums', 'next', 'words', 'ink', 'pairs', 'spin', 'eye', 'echo'].filter(x => x !== s.fav.id), bg = () => pool.shift();
  return [
    ['home', `<img class="wlogo" src="assets/logo.webp" alt="Mental Max" width="1100" height="441">${mega(when, when.length > 5 ? 'word gold' : 'gold', when.length > 5 ? '' : '--fs:clamp(104px,30vw,190px)')}<p class="rib">${name}, this is your Wrapped</p>`],
    [bg(), `<p class="rib">You played</p>${count(s.games)}<p class="slab">brain ${s.games === 1 ? 'game' : 'games'} on <b>${some(s.days, 'day')}</b>, and picked up <b>${num(s.points)}</b> points and <b>${some(s.stars, 'star')}</b>.</p>`],
    [s.fav.id, `<p class="rib">${s.kinds > 1 ? 'Your favourite was' : 'You stuck with one game'}</p>${bigName(fav.name, 'gold')}<p class="slab">You played it <b>${some(s.fav.n, 'time')}</b>. Your best score was <b>${s.fav.best}</b> out of ${fav.max}.</p>`],
    [bg(), s.skills.length > 1
      ? `<p class="rib">Your strongest skill</p>${bigName(s.skills[0].name)}<div class="slab bars"><p class="note">Your average score in each skill</p>${s.skills.map(k => `<div><span>${k.name}</span><i style="--c:${k.colour};--w:${Math.round(k.avg * 100)}%"></i><span>${Math.round(k.avg * 100)}%</span></div>`).join('')}</div>`
      : `<p class="rib">You trained your</p>${bigName(s.skills[0].name)}<p class="slab">You scored <b>${Math.round(s.skills[0].avg * 100)}%</b> on average. Try games for other skills to see how they compare.</p>`],
    [bg(), `<p class="rib">Your finest round</p>${count(s.best.score)}<p class="slab">in <b>${b.name}</b> on ${date.getDate()} ${MONTHS[date.getMonth()]}. That is <b>${s.bestPct}%</b> of a perfect score.</p>`],
    s.climb.gain >= .05 && [bg(), `<p class="rib">You got better at</p>${bigName(GAMES[s.climb.id].name)}<p class="slab">From <b>${s.climb.first}</b> in your first round to <b>${s.climb.top}</b> at your best.</p>`],
    [bg(), `<p class="rib">${s.streak > 1 ? `${s.streak} days in a row` : year ? `Busiest in ${MONTHS[m - 1]}` : `Your ${when}`}</p>
      <div class="slab"><h2 style="margin-bottom:12px">${MONTHS[m - 1]}</h2><div class="cal">${'MTWTFSS'.split('').map(d => `<span class="h">${d}</span>`).join('')}${'<i></i>'.repeat(gap)}${Array.from({ length: size }, (_, i) => `<span class="${s.month.days.has(i + 1) ? 'y' : ''}">${i + 1}</span>`).join('')}</div></div>
      <p class="slab">You played most at <b>${s.time === 'night' ? 'night' : `${s.time} time`}</b>.</p>`.replace('at <b>morning time</b>', 'in the <b>morning</b>').replace('at <b>afternoon time</b>', 'in the <b>afternoon</b>').replace('at <b>evening time</b>', 'in the <b>evening</b>')],
    [bg(), `<p class="rib">You played like</p><div class="hero">${badge(player().badge)}</div>${bigName(s.type[0], 'gold')}<p class="slab">${s.type[1]}</p>`],
    ['home', '<div id="cardBox"></div><div class="row" id="share"></div>']
  ].filter(Boolean);
}
function tell(s, when, name, example) {
  const story = $('#story'), list = slides(s, when, MentalMax.esc(name));
  tale = { s, when, name, example, list, i: 0 };
  $('.segs').innerHTML = '<i></i>'.repeat(list.length);
  $('.ex')?.remove(); if (example) $('#storyBack').insertAdjacentHTML('afterend', '<span class="ex">Example</span>');
  story.showModal(); turn(0);
  MentalMax.hooks.frame = backdrop;
}
function backdrop(t) {
  if (!tale) return;
  const id = tale.list[tale.i][0];
  MentalMax.paint($('#storyBg'), id, STORY[id], t, { cy: .42 });
}
function turn(i) {
  if (!tale || i < 0) return;
  if (i >= tale.list.length) { $('#story').close(); return; }
  tale.i = i;
  const last = i === tale.list.length - 1, box = $('#slide');
  box.innerHTML = tale.list[i][1]; box.scrollTop = 0;
  document.querySelectorAll('.segs i').forEach((x, k) => x.className = k <= i ? 'on' : '');
  $('#storyBack').disabled = !i; $('#storyBack').style.visibility = i ? '' : 'hidden';
  $('#storyNext').textContent = last ? 'Done' : 'Next'; $('#storyNext').focus({ preventScroll: true });
  backdrop(MentalMax.clock());
  const big = box.querySelector('.count');
  if (big && MentalMax.motion()) { // numbers roll up to their value
    const end = big.dataset.t, n = +end.replace(/\D/g, ''), t0 = performance.now(), me = tale.i;
    big.style.minWidth = big.offsetWidth + 'px'; big.setAttribute('aria-label', end);
    const step = now => { const k = Math.min(1, (now - t0 - 200) / 900), v = k < 1 ? num(Math.round(n * (1 - (1 - Math.max(0, k)) ** 3))) : end; big.dataset.t = v; big.firstChild.textContent = v; if (k < 1 && tale?.i === me && big.isConnected) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  if (last) share();
}

/* ---------- The picture to share ---------- */
async function share() {
  const t = tale, c = await card(t); if (tale !== t || !$('#cardBox')) return;
  c.id = 'card'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', words(t));
  $('#cardBox').append(c);
  const row = $('#share');
  const button = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = text; b.onclick = () => fn(b); row.append(b); };
  if (!t.example) button('Copy as text', async b => { try { await navigator.clipboard.writeText(words(t)); b.textContent = 'Copied'; } catch { b.textContent = 'Copy was blocked'; } });
  // Saving needs the app's own web address: previews and double-clicked files block it
  if (window.top === window && location.protocol !== 'file:') button('Save picture', b => c.toBlob(blob => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Mental Max Wrapped ${t.when}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); b.textContent = 'Saved';
  }));
  button('Watch again', () => turn(0));
}
const words = ({ s, when, name }) => `${name}'s Mental Max Wrapped, ${when}: ${some(s.games, 'game')} on ${some(s.days, 'day')}, ${num(s.points)} points, longest streak ${some(s.streak, 'day')}. Favourite: ${MentalMax.GAMES[s.fav.id].name}. Played like ${s.type[0]}.`;
async function card({ s, when, name, example }) {
  const { GAMES, SCENES, paint } = MentalMax, W = 1080, H = 1350, c = document.createElement('canvas'), INK = '#1e1b4b';
  try { await document.fonts.load('80px Anton'); } catch { /* falls back to the system font */ }
  const art = document.createElement('canvas'); Object.defineProperties(art, { clientWidth: { value: W }, clientHeight: { value: H } });
  paint(art, 'home', SCENES.home.bold, 6, { cy: .2, r: 90 });
  c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(art, 0, 0); x.lineJoin = 'round'; x.textBaseline = 'alphabetic';
  const font = (text, size, max) => { do x.font = `${size}px Anton, Impact, sans-serif`; while (x.measureText(text).width > max && (size -= 3) > 20); };
  const box = (l, t, w, h, fill, deep = 14) => { x.fillStyle = INK; for (let i = deep; i > 0; i--) x.fillRect(l - 5 + i, t - 5 + i, w + 10, h + 10); x.fillRect(l - 5, t - 5, w + 10, h + 10); x.fillStyle = fill; x.fillRect(l, t, w, h); };
  const text = (str, px, py, size, max, colour = INK, align = 'center') => { font(str, size, max); x.textAlign = align; x.fillStyle = colour; x.fillText(str, px, py); };
  const logo = new Image(); logo.src = 'assets/logo.webp'; try { await logo.decode(); x.drawImage(logo, 215, 40, 650, 261); } catch { text('Mental Max', W / 2, 200, 130, 800); }
  x.save(); x.translate(W / 2, 372); x.rotate(-.025); box(-400, -50, 800, 100, '#fbbf24', 8); text(`${name}'s ${when} Wrapped`, 0, 24, 62, 750); x.restore();
  [[s.games, s.games === 1 ? 'game' : 'games', '#ff98c9'], [s.days, s.days === 1 ? 'day played' : 'days played', '#6fc6fb'], [num(s.points), 'points', '#b8dd57'], [s.streak, 'day streak', '#ff8c74']].forEach(([n, label, col], i) => {
    const l = 80 + (i % 2) * 475, t = 475 + Math.floor(i / 2) * 235; box(l, t, 445, 200, col); text(String(n), l + 222, t + 122, 118, 400); text(label, l + 222, t + 176, 40, 400);
  });
  const f = SCENES[s.fav.id], strip = document.createElement('canvas'); Object.defineProperties(strip, { clientWidth: { value: 250 }, clientHeight: { value: 150 } });
  paint(strip, s.fav.id, f.bold, 6, { s: f.s });
  box(80, 945, 920, 150, '#fff'); x.drawImage(strip, 80, 945); x.fillStyle = INK; x.fillRect(330, 945, 5, 150);
  text('Favourite game', 365, 1000, 34, 600, INK, 'left'); text(GAMES[s.fav.id].name, 365, 1072, 64, 600, INK, 'left');
  box(80, 1130, 920, 160, '#4f46c8'); text('Played like', W / 2, 1180, 34, 800, '#fff'); text(s.type[0], W / 2, 1264, 78, 860, '#fbbf24');
  if (example) { x.fillStyle = INK; x.fillRect(0, 0, 190, 54); text('Example', 95, 39, 32, 180, '#fff'); }
  return c;
}

/* ---------- Moving through the story ---------- */
$('#storyNext').onclick = () => turn(tale.i + 1);
$('#storyBack').onclick = () => turn(tale.i - 1);
$('#storyClose').onclick = () => $('#story').close();
$('#story').addEventListener('close', () => { tale = null; delete MentalMax.hooks.frame; $('#slide').innerHTML = ''; });
$('#story').addEventListener('keydown', e => { if (e.key === 'ArrowRight' && tale.i < tale.list.length - 1) turn(tale.i + 1); if (e.key === 'ArrowLeft') turn(tale.i - 1); });
let downX = null;
$('#slide').addEventListener('touchstart', e => { downX = e.touches[0].clientX; }, { passive: true });
$('#slide').addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - downX; if (tale && Math.abs(d) > 55 && (d > 0 || tale.i < tale.list.length - 1)) turn(tale.i + (d < 0 ? 1 : -1)); });
addEventListener('resize', () => { if (tale) backdrop(MentalMax.clock()); });
}
