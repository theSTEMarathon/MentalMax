/* Mental Max: games that players make themselves.
   #mygames  the player's list      #make  the editor      #game-CODE  a game someone shared
   A made game: { id, type, title, about, art, items: [{ q, a, n, x: [] }], mine, code, by, best, played }
     quiz   q question, a right answer, x wrong answers, n explanation
     match  q left side, a right side
     word   a word, q clue
     order  q what to sort, x the steps in the right order
   Sharing goes through features.js (Firebase). Everything else works without it. */
{
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => MentalMax.esc(s);
const LIMIT = { title: 40, about: 80, q: 200, a: 120, n: 200, x: 120, min: 3, max: 20 }; // database.rules.json uses the same sizes
const STEPS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
const TYPES = {
  quiz: { name: 'Quiz', one: 'question', art: 'eye', say: 'Ask questions and give a choice of answers.', rules: ['Read the question and pick an answer.', 'Each right answer is worth 20 points.'], keys: '1 to 4' },
  match: { name: 'Match the pairs', one: 'pair', art: 'pairs', say: 'Words and meanings, countries and capitals, sums and answers.', rules: ['Tap something on the left, then its partner on the right.', 'Each pair is worth 20 points, less 5 for each miss.'] },
  word: { name: 'Unscramble the word', one: 'word', art: 'words', say: 'Pick the words and write a clue for each.', rules: ['Use the clue to put the letters in order.', 'Each word is worth 20 points, less 5 for each hint or wrong try.'], keys: 'the letters' },
  order: { name: 'Put in order', one: 'list', art: 'next', say: 'Steps, dates or sizes to arrange from first to last.', rules: ['Tap the items from first to last.', 'You get two tries: 20 points for the first, 10 for the second.'] }
};
const LOOKS = ['echo', 'ink', 'eye', 'next', 'pairs', 'spin', 'sums', 'words'];
const FIELDS = {
  quiz: [['q', 'Question'], ['a', 'Right answer'], ['x0', 'Wrong answer'], ['x1', 'Another wrong answer (optional)'], ['x2', 'Another wrong answer (optional)'], ['n', 'Explanation shown afterwards (optional)']],
  match: [['q', 'Left side'], ['a', 'Right side']],
  word: [['a', 'Word'], ['q', 'Clue (optional)']],
  order: [['q', 'What should players put in order?'], ...STEPS.map((s, i) => ['x' + i, i < 3 ? s : `${s} (optional)`])]
};
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const letters = w => typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(w)].map(s => s.segment) : [...w];
const get = (it, f) => f[0] === 'x' ? it.x[+f[1]] || '' : it[f] || '';
const set = (it, f, v) => { if (f[0] === 'x') it.x[+f[1]] = v; else it[f] = v; };
const blank = () => ({ q: '', a: '', n: '', x: [] });
const empty = (type, it) => FIELDS[type].every(([f]) => !get(it, f).trim());
const mine = () => MentalMax.player().made ||= [];

/* ---------- Checking a game ---------- */
// Returns [{ at: 'title' or 'itemNumber-field', say }]. Empty means the game is ready
function problems(d) {
  const out = [], bad = (at, say) => out.push({ at, say });
  if (!d.title.trim()) bad('title', 'Give your game a title.');
  d.items.forEach((it, i) => {
    if (empty(d.type, it)) return;
    const v = f => get(it, f).trim(), x = it.x.map(s => (s || '').trim()).filter(Boolean);
    if (d.type === 'quiz') {
      if (!v('q')) bad(`${i}-q`, 'Type the question.');
      if (!v('a')) bad(`${i}-a`, 'Type the right answer.');
      if (!x.length) bad(`${i}-x0`, 'Add at least one wrong answer.');
      it.x.forEach((s, k) => { if (s?.trim() && (same(s, it.a) || it.x.some((o, j) => j < k && o && same(o, s)))) bad(`${i}-x${k}`, 'This answer is already used. Change it.'); });
    }
    if (d.type === 'match') { if (!v('q')) bad(`${i}-q`, 'Fill in this side.'); if (!v('a')) bad(`${i}-a`, 'Fill in this side.'); }
    if (d.type === 'word') {
      const l = letters(v('a').toLowerCase());
      if (/\s/.test(v('a'))) bad(`${i}-a`, 'Use one word, without spaces.');
      else if (l.length < 3 || l.length > 10) bad(`${i}-a`, 'Use a word with 3 to 10 letters.');
      else if (new Set(l).size < 2) bad(`${i}-a`, 'Use a word with different letters.');
    }
    if (d.type === 'order') {
      if (!v('q')) bad(`${i}-q`, 'Say what to put in order.');
      [0, 1, 2].forEach(k => { if (!v('x' + k) && x.length < 3) bad(`${i}-x${k}`, 'Add at least three.'); });
      it.x.forEach((s, k) => { if (s?.trim() && it.x.some((o, j) => j < k && o && same(o, s))) bad(`${i}-x${k}`, 'This is already in the list.'); });
    }
  });
  const n = d.items.filter(it => !empty(d.type, it)).length;
  if (n < LIMIT.min) bad('count', `Add at least ${LIMIT.min} ${TYPES[d.type].one}s. You have ${n}.`);
  return out;
}
// Turns anything, including data from the internet, into a safe game, or null if it can't be played
function clean(raw) {
  if (!raw || !Object.hasOwn(TYPES, raw.type)) return null;
  const text = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '', list = v => v && typeof v === 'object' ? Object.values(v) : [];
  const g = { type: raw.type, title: text(raw.title, LIMIT.title), about: text(raw.about, LIMIT.about), art: LOOKS.includes(raw.art) ? raw.art : TYPES[raw.type].art,
    items: list(raw.items).slice(0, LIMIT.max).map(it => ({ q: text(it?.q, LIMIT.q), a: text(it?.a, LIMIT.a), n: text(it?.n, LIMIT.n), x: list(it?.x).slice(0, 6).map(s => text(s, LIMIT.x)).filter(Boolean) })).filter(it => !empty(raw.type, it)) };
  return problems(g).length ? null : g;
}

/* ---------- Playing a made game ---------- */
const chunks = n => { const boards = Math.ceil(n / 5), out = []; for (let i = 0; i < boards; i++) out.push(Math.floor((n + i) / boards)); return out; }; // 7 pairs: boards of 3 and 4
window.buildGame = (g, id) => {
  const t = TYPES[g.type], n = g.items.length, max = n * 20;
  return { id, name: g.title, skill: t.name, colour: MentalMax.GAMES[g.art].colour, art: g.art, blurb: g.about || `${MentalMax.plural(n, t.one)} to play.`, rules: t.rules, keys: t.keys,
    rounds: g.type === 'match' ? chunks(n).length : n, max, stars: [Math.round(max * .6 / 5) * 5, Math.round(max * .85 / 5) * 5], custom: g, play: s => PLAY[g.type](s, g.items) };
};
const textButtons = (list, cols, pick) => { const d = MentalMax.options(list.map(esc), cols, pick); [...d.children].forEach(b => b.classList.add('txt')); return d; };
const PLAY = {
  quiz(g, items) {
    let i = 0;
    const next = () => {
      if (i === items.length) return g.end();
      g.round(i); const it = items[i++], list = MentalMax.shuffle([it.a, ...it.x]);
      g.stage.innerHTML = `<h2 class="ask">${esc(it.q)}</h2>`; g.say('');
      g.stage.append(textButtons(list, list.some(s => s.length > 16) ? 1 : 2, (k, b, all) => {
        const right = list[k] === it.a; all.forEach(x => x.disabled = true);
        all[list.indexOf(it.a)].classList.add('right'); if (right) g.add(20); else b.classList.add('wrong');
        g.say(`${right ? 'Right.' : 'Not this time.'} ${it.n || ''}`, right ? 'good' : 'bad');
        g.next(next, i === items.length);
      }));
    };
    next();
  },
  match(g, items) {
    const sizes = chunks(items.length); let b = 0, from = 0;
    const next = () => {
      if (b === sizes.length) return g.end();
      g.round(b); const set = items.slice(from, from += sizes[b++]), left = MentalMax.shuffle(set), right = MentalMax.shuffle(set);
      let picked = null, found = 0; const cost = new Map();
      g.stage.innerHTML = `<div class="match"><div>${left.map(it => `<button type="button" class="btn txt">${esc(it.q)}</button>`).join('')}</div><div>${right.map(it => `<button type="button" class="btn txt">${esc(it.a)}</button>`).join('')}</div></div>`;
      const [L, R] = $$('.match > div', g.stage).map(d => [...d.children]);
      g.say('Pick one on the left first.');
      L.forEach((el, i) => el.onclick = () => { L.forEach(o => o.setAttribute('aria-pressed', o === el)); picked = i; g.say('Now pick its partner on the right.'); });
      R.forEach((el, i) => el.onclick = () => {
        if (picked === null) { g.say('Pick one on the left first.'); return; }
        const it = left[picked], l = L[picked];
        if (it.a !== right[i].a) { cost.set(it, (cost.get(it) || 0) + 5); g.say('Those two do not go together.', 'bad'); return; } // two pairs may share an answer
        [l, el].forEach(o => { o.disabled = true; o.classList.add('right'); o.setAttribute('aria-pressed', false); });
        const pts = Math.max(5, 20 - (cost.get(it) || 0)); g.add(pts); picked = null; found++;
        if (found < set.length) { g.say(`A match. ${pts} points.`, 'good'); return; }
        g.say('All matched.', 'good'); g.next(next, b === sizes.length);
      });
    };
    next();
  },
  word(g, items) { MentalMax.playWords(g, items.map(it => ({ chars: letters(it.a.toLowerCase()), clue: it.q }))); },
  order(g, items) {
    let i = 0;
    const next = () => {
      if (i === items.length) return g.end();
      g.round(i); const it = items[i++]; let list, put = [], tries = 0;
      do list = MentalMax.shuffle(it.x); while (list.every((s, k) => s === it.x[k]));
      g.stage.innerHTML = `<h2 class="ask">${esc(it.q)}</h2>`; g.say('Tap the items from first to last. Tap one again to undo it.');
      const box = textButtons(list, 1, k => {
        if (put.includes(k)) put = put.slice(0, put.indexOf(k)); else put.push(k);
        show(); if (put.length < list.length) return;
        tries++;
        const right = put.every((p, n) => list[p] === it.x[n]);
        if (!right && tries === 1) { const ok = put.filter((p, n) => list[p] === it.x[n]).length; put = []; show(); g.say(`${ok ? `${ok} in the right place` : 'None in the right place'}. Try once more.`, 'bad'); return; }
        if (right) { g.add(tries === 1 ? 20 : 10); g.say('That is the right order.', 'good'); }
        else { it.x.forEach((s, n) => { const el = box.children[n]; el.innerHTML = `<b>${n + 1}</b><span>${esc(s)}</span>`; }); g.say('Here is the right order.'); }
        [...box.children].forEach(el => { el.disabled = true; el.classList.add('right'); });
        g.next(next, i === items.length);
      });
      const show = () => [...box.children].forEach((el, k) => { const n = put.indexOf(k); el.innerHTML = `<b>${n < 0 ? '' : n + 1}</b><span>${esc(list[k])}</span>`; el.setAttribute('aria-pressed', n >= 0); });
      box.classList.add('ordered'); show(); g.stage.append(box);
    };
    next();
  }
};

/* ---------- My games ---------- */
const about = c => `${TYPES[c.type].name}, ${MentalMax.plural(c.items.length, TYPES[c.type].one)}`;
window.drawMine = () => {
  const list = mine();
  $('#app').innerHTML = `<h1 tabindex="-1">My games</h1>
    <div class="minetop"><a class="btn main" href="#make">${draft() ? 'Carry on with your unsaved game' : 'Make a game'}</a>
      <form id="openCode" novalidate><label for="gcode">Got a code from a friend?</label><input id="gcode" type="text" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="8 letters and numbers"><button class="btn">Open</button><p class="err" role="alert"></p></form></div>
    ${list.length ? `<div class="minelist">${list.map(c => `<article class="panel mine"><canvas data-art="${c.art}" aria-hidden="true"></canvas><div>
        <h2>${esc(c.title)}</h2><p>${about(c)}${c.mine ? '' : `, made by ${esc(c.by || 'a friend')}`}. ${c.best === undefined ? 'Not played yet' : `Best ${c.best} of ${c.items.length * 20}`}.</p>
        <div class="row"><a class="btn main" href="#play-c-${c.id}">Play</a>${c.mine ? `<button class="btn" type="button" data-edit="${c.id}">Edit</button><button class="btn" type="button" data-share="${c.id}">${c.code ? 'Shared' : 'Share'}</button>` : ''}<button class="btn" type="button" data-del="${c.id}">${c.mine ? 'Delete' : 'Remove'}</button></div></div></article>`).join('')}</div>`
      : `<div class="panel" style="max-width:640px"><p>Games you make show up here. Build a quiz, match pairs, unscramble words or put things in order, then play it, share it with a link or use it in multiplayer.</p></div>`}`;
  MentalMax.paintPosters();
  const find = id => mine().find(c => c.id === id);
  $$('[data-edit]').forEach(b => b.onclick = () => {
    const { id, type, title, about, art, items } = find(b.dataset.edit), old = draft();
    const edit = () => { keepDraft({ id, type, title, about, art, items: structuredClone(items) }); MentalMax.go('make'); };
    if (old?.id === id) MentalMax.go('make');
    else if (old) MentalMax.ask('Leave your unfinished game?', `You have not saved ${old.title || 'the game you started'}. Editing this one throws it away.`, 'Throw it away', 'Go back', edit);
    else edit();
  });
  $$('[data-share]').forEach(b => b.onclick = () => openShare(find(b.dataset.share)));
  $$('[data-del]').forEach(b => b.onclick = () => {
    const c = find(b.dataset.del);
    MentalMax.ask(c.mine ? `Delete ${c.title}?` : `Remove ${c.title}?`, c.mine ? `This deletes the game${c.code ? ' and stops its link working' : ''}. It cannot be undone.` : 'You can open it again with its code.', c.mine ? 'Delete game' : 'Remove game', 'Keep it', async () => {
      if (c.mine && c.code) try { await MentalMax.hooks.unshare(c.code); } catch { MentalMax.toast('Could not stop the link. Sign in and check your connection, then delete again.'); return; }
      const p = MentalMax.player(); p.made = p.made.filter(x => x !== c); MentalMax.save(); window.drawMine();
    });
  });
  $('#openCode').onsubmit = e => {
    e.preventDefault(); const code = $('#gcode').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) { $('#openCode .err').textContent = 'A game code has 8 letters and numbers.'; $('#gcode').focus(); return; }
    MentalMax.go('game-' + code);
  };
};

/* ---------- The editor ---------- */
const draft = () => MentalMax.player().draft;
const keepDraft = d => { const p = MentalMax.player(); if (d) p.draft = d; else delete p.draft; MentalMax.save(); };
let saving;
window.drawMake = () => {
  const d = draft();
  if (!d) {
    $('#app').innerHTML = `<h1 tabindex="-1">Make a game</h1><p class="lead">Pick a kind of game. You fill in the rest.</p>
      <div class="kinds">${Object.entries(TYPES).map(([id, t]) => `<button type="button" class="poster" data-type="${id}" style="--c:${MentalMax.GAMES[t.art].colour}"><div class="art"><canvas data-art="${t.art}" data-drift aria-hidden="true"></canvas></div><div class="t"><h2>${t.name}</h2><p>${t.say}</p></div></button>`).join('')}</div>`;
    MentalMax.paintPosters();
    $$('[data-type]').forEach(b => b.onclick = () => { const type = b.dataset.type; keepDraft({ type, title: '', about: '', art: TYPES[type].art, items: [blank(), blank(), blank()] }); window.drawMake(); scrollTo(0, 0); $('#f-title').focus(); });
    return;
  }
  const t = TYPES[d.type], field = (at, text, value, max, big) => `<div><label class="f" for="f-${at}">${text}</label>${big ? `<textarea id="f-${at}" rows="2" maxlength="${max}">${esc(value)}</textarea>` : `<input id="f-${at}" type="text" maxlength="${max}" value="${esc(value)}" autocomplete="off">`}<p class="err" id="e-${at}" role="alert"></p></div>`;
  $('#app').innerHTML = `<form class="editor" novalidate><h1 tabindex="-1">${d.id ? 'Edit your game' : `New ${t.name.toLowerCase()} game`}</h1>
    <section class="panel">${field('title', 'Title', d.title, LIMIT.title)}${field('about', 'Short description (optional)', d.about, LIMIT.about)}
      <fieldset><legend>Look</legend><div class="looks">${LOOKS.map(l => `<label><input type="radio" name="look" value="${l}" aria-label="${MentalMax.GAMES[l].name} pattern" ${l === d.art ? 'checked' : ''}><canvas data-art="${l}" aria-hidden="true"></canvas></label>`).join('')}</div></fieldset></section>
    ${d.items.map((it, i) => `<section class="panel item"><div class="ihead"><h2>${t.one[0].toUpperCase() + t.one.slice(1)} ${i + 1}</h2>${d.items.length > LIMIT.min ? `<button type="button" class="close" data-cut="${i}" aria-label="Remove ${t.one} ${i + 1}">Remove</button>` : ''}</div>
      <div class="fields ${d.type}">${FIELDS[d.type].map(([f, text]) => field(`${i}-${f}`, text, get(it, f), LIMIT[f[0]], f === 'q' && d.type === 'quiz' || f === 'n')).join('')}</div></section>`).join('')}
    <div class="row"><button type="button" class="btn" id="more" ${d.items.length >= LIMIT.max ? 'disabled' : ''}>Add a ${t.one}</button><span class="note">${d.items.length} of ${LIMIT.max}. Your work is kept as you type.</span></div>
    <p class="err" id="e-count" role="alert"></p>
    <div class="row"><button class="btn main" value="save">Save game</button><button class="btn" value="play">Save and play</button><button type="button" class="btn" id="drop">${d.id ? 'Cancel changes' : 'Throw away'}</button></div></form>`;
  MentalMax.paintPosters();
  const form = $('.editor');
  form.oninput = e => {
    const el = e.target;
    if (el.name === 'look') d.art = el.value;
    else { const at = el.id.slice(2); if (at === 'title' || at === 'about') d[at] = el.value; else { const [i, f] = at.split('-'); set(d.items[+i], f, el.value); } const er = $('#e-' + at); if (er) er.textContent = ''; }
    clearTimeout(saving); saving = setTimeout(() => { if (MentalMax.player() && draft() === d) MentalMax.save(); }, 300);
  };
  const redraw = focus => { MentalMax.save(); const y = scrollY; window.drawMake(); scrollTo(0, y); MentalMax.relay(); $(focus)?.focus(); };
  $('#more').onclick = () => { d.items.push(blank()); redraw(`#f-${d.items.length - 1}-${FIELDS[d.type][0][0]}`); };
  $$('[data-cut]').forEach(b => b.onclick = () => { d.items.splice(+b.dataset.cut, 1); redraw('#more'); });
  $('#drop').onclick = () => { const leave = () => { keepDraft(null); MentalMax.go('mygames'); }; if (d.title || d.items.some(it => !empty(d.type, it))) MentalMax.ask(d.id ? 'Cancel your changes?' : 'Throw this game away?', d.id ? 'The game stays as it was before you opened it.' : 'What you typed will be lost.', d.id ? 'Cancel changes' : 'Throw away', 'Keep editing', leave); else leave(); };
  form.onsubmit = async e => {
    e.preventDefault();
    const found = problems(d); $$('.err', form).forEach(x => x.textContent = '');
    if (found.length) { found.forEach(p => { $('#e-' + p.at).textContent = p.say; }); const first = $('#f-' + found[0].at) || $('#more'); first.focus(); first.scrollIntoView({ block: 'center' }); return; }
    const g = clean(d), list = mine(); let c = d.id && list.find(x => x.id === d.id);
    if (c) { if (JSON.stringify(c.items) !== JSON.stringify(g.items)) { delete c.best; } Object.assign(c, g); } else list.unshift(c = { id: Date.now().toString(36), mine: true, ...g });
    keepDraft(null);
    if (c.code) MentalMax.hooks.shareGame(c).then(() => MentalMax.toast('Saved. The shared game is updated too.')).catch(() => MentalMax.toast('Saved here, but not in the shared copy. Open Shared to try again.'));
    else MentalMax.toast('Game saved.');
    MentalMax.go(e.submitter?.value === 'play' ? 'play-c-' + c.id : 'mygames');
  };
};

/* ---------- Sharing ---------- */
const link = code => `${location.origin === 'null' ? '' : location.origin}${location.pathname}#game-${code}`;
async function copy(text, b) { const was = b.textContent; try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Copy was blocked'; } setTimeout(() => b.textContent = was, 1800); }
function openShare(c) {
  const box = $('#shareBox'), body = $('#shareBody'), { hooks } = MentalMax;
  const draw = (error = '') => {
    const why = hooks.blocked ? hooks.blocked('Sharing') : '<p>Connecting…</p>';
    $('#shareTitle').textContent = c.code ? 'Your game is shared' : 'Share your game';
    body.innerHTML = why ? why : c.code ? `<div class="code"><span>Game code</span><b>${c.code}</b></div>
        <p>Anyone with the link can play <b>${esc(c.title)}</b>, even without signing in. You can also pick it when you host a room.</p>
        <button class="btn main" type="button" id="cpLink">Copy link</button><button class="btn" type="button" id="cpCode">Copy code</button><button class="btn" type="button" id="unshare">Stop sharing</button>`
      : `<p>You get a link and a code for <b>${esc(c.title)}</b>. Anyone who has them can play it and will see your name as the maker.</p><p>Leave out private details such as phone numbers or addresses.</p><button class="btn main" type="button" id="doShare">Share this game</button>`;
    body.insertAdjacentHTML('beforeend', `<p class="err" role="alert">${esc(error)}</p>`);
    const on = (id, fn) => { const b = $(id); if (b) b.onclick = () => fn(b); };
    on('#cpLink', b => copy(link(c.code), b)); on('#cpCode', b => copy(c.code, b));
    on('#doShare', async b => { b.disabled = true; try { c.code = await hooks.shareGame(c); MentalMax.save(); draw(); } catch (e) { draw(e.message); } });
    on('#unshare', async b => { b.disabled = true; try { await hooks.unshare(c.code); delete c.code; MentalMax.save(); draw(); } catch (e) { draw(e.message); } });
  };
  draw(); box.showModal();
  box.onclose = () => { if (location.hash === '#mygames') window.drawMine(); };
}
$('#shareClose').onclick = () => $('#shareBox').close();

let opening = '';
window.drawShared = async code => {
  opening = code;
  const box = html => { $('#app').innerHTML = `<div class="narrow"><section class="panel shared">${html}</section></div>`; };
  box('<h1 tabindex="-1">Opening the game…</h1>');
  const { hooks } = MentalMax; if (!hooks.loadGame) return; // features.js is still loading and will ask again
  let raw, why = '';
  try { raw = await hooks.loadGame(code); } catch (e) { why = e.message; }
  if (opening !== code || location.hash !== '#game-' + code) return;
  const g = clean(raw);
  if (!g) { box(`<h1 tabindex="-1">This game did not open</h1><p>${esc(why) || 'No game has that code. Its maker may have stopped sharing it.'}</p><div class="row"><a class="btn main" href="#games">All games</a><a class="btn" href="#mygames">Try another code</a></div>`); return; }
  const by = String(raw.by || 'a friend').slice(0, 20), old = mine().find(c => c.code === code);
  box(`<canvas data-art="${g.art}" aria-hidden="true"></canvas><h1 tabindex="-1">${esc(g.title)}</h1><p>${about(g)}, made by ${esc(by)}.</p>${g.about ? `<p>${esc(g.about)}</p>` : ''}<button class="btn main" type="button" id="playIt">Play</button><p class="note">It will also be kept in My games.</p>`);
  MentalMax.paintPosters();
  $('#playIt').onclick = () => {
    let c = old; const own = !!hooks.me?.() && raw.owner === hooks.me();
    if (c) { if (!c.mine) Object.assign(c, g, { by }); } else mine().unshift(c = { id: Date.now().toString(36), mine: own, code, by, ...g });
    MentalMax.save(); MentalMax.go('play-c-' + c.id);
  };
};
addEventListener('cloud', () => { if (opening && location.hash === '#game-' + opening && MentalMax.player()) window.drawShared(opening); });
window.cleanGame = clean;
}
