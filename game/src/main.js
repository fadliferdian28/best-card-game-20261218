// Solstice Ledger — browser UI. The rules live in engine.js; this file renders the
// table, animates the rival's turn and the clash, and handles mouse + keyboard play.

import { CARDS, SEASONS, WARDENS, cardText } from './cards.js';
import {
  newMatch, playCard, resolveClash, choosePlay, canPlay, laneTotal, spiritPower,
} from './engine.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seedParam = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);

let state = null;
let selected = null; // hand index of the chosen card
let busy = false; // true while the rival or the clash is animating
let soundOn = true;
const beaten = new Set();
let audioCtx = null;

function tone(freq, dur = 0.12, type = 'sine', gain = 0.05, when = 0) {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + when;
    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch { /* sound is decoration; never break the game for it */ }
}
const sfx = {
  pick: () => tone(660, 0.07, 'triangle'),
  play: () => { tone(392, 0.1, 'triangle'); tone(587, 0.14, 'triangle', 0.05, 0.07); },
  trick: () => { tone(880, 0.1, 'sine'); tone(1175, 0.16, 'sine', 0.04, 0.08); },
  clash: () => tone(98, 0.3, 'sawtooth', 0.06),
  hurt: () => tone(196, 0.2, 'square', 0.035),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.06, i * 0.14)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.05, i * 0.16)),
};

// A slow starfield with drifting motes, drawn behind the table.
function paintSky() {
  const canvas = $('sky');
  const ctx = canvas.getContext('2d');
  let stars = [];
  function resize() {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    stars = Array.from({ length: 170 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.6 + 0.3,
      p: Math.random() * Math.PI * 2,
    }));
  }
  resize();
  addEventListener('resize', resize);
  (function frame(t) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const star of stars) {
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(t / 1400 + star.p));
      ctx.globalAlpha = twinkle * 0.8;
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  })(0);
}

function toast(text, ms = 1900) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, ms);
}

function seasonStyle(el, season) {
  el.style.setProperty('--c', SEASONS[season].colour);
  el.style.setProperty('--deep', SEASONS[season].deep);
}

function cardElement(inst, opts = {}) {
  const card = CARDS[inst.cardId];
  const el = document.createElement('div');
  el.className = `card ${card.kind}${opts.extra || ''}`;
  el.dataset.uid = inst.uid;
  seasonStyle(el, card.season);
  const guardLeft = card.kind === 'spirit' ? card.guard - inst.wear : 0;
  const powerNow = opts.power != null ? opts.power : card.power;
  el.innerHTML = `
    <span class="cost" title="Candle cost">${card.cost}</span>
    <span class="season-tag">${SEASONS[card.season].glyph} ${SEASONS[card.season].name}</span>
    <div class="art" aria-hidden="true">${SEASONS[card.season].glyph}</div>
    <div class="name">${card.name}</div>
    <div class="rules">${cardText(card)}</div>
    <div class="flavour">${card.flavour}</div>
    ${card.kind === 'spirit'
      ? `<div class="stats"><span class="power" title="Power">⚔ ${powerNow}</span>
         <span class="guard ${guardLeft < card.guard ? 'worn' : ''}" title="Guard left">⛨ ${guardLeft}</span></div>`
      : '<div class="stats"><span class="power">✧ trick</span></div>'}
    ${opts.keyHint ? `<span class="key-hint">${opts.keyHint}</span>` : ''}`;
  el.title = `${card.name} — ${cardText(card)}`;
  return el;
}

function candlesHtml(side) {
  let pips = '';
  for (let i = 0; i < side.maxCandles; i++) {
    pips += `<span class="${i < side.candles ? 'lit' : 'spent'}">🕯</span>`;
  }
  return `<span class="candle-label">candles ${side.candles}/${side.maxCandles}</span>${pips}`;
}

function render() {
  if (!state) return;
  $('round-banner').textContent = state.phase === 'over'
    ? 'The ledger closes'
    : `Round ${state.round} · ${busy ? 'the warden writes…' : 'your move'}`;
  $('rival-portrait').textContent = state.warden.glyph;
  $('rival-name').textContent = state.warden.name;
  $('rival-title').textContent = state.warden.title;
  $('rival-heart').textContent = `♥ ${Math.max(0, state.rival.heart)}`;
  $('your-heart').textContent = `♥ ${Math.max(0, state.you.heart)}`;
  $('rival-heart-fill').style.width = `${Math.max(0, (state.rival.heart / state.rival.maxHeart) * 100)}%`;
  $('your-heart-fill').style.width = `${Math.max(0, (state.you.heart / state.you.maxHeart) * 100)}%`;
  $('rival-deck').textContent = `deck ${state.rival.deck.length} · discard ${state.rival.discard.length}`;
  $('your-deck').textContent = `deck ${state.you.deck.length} · discard ${state.you.discard.length}`;
  $('rival-candles').innerHTML = candlesHtml(state.rival);
  $('your-candles').innerHTML = candlesHtml(state.you);
  $('turn-hint').textContent = busy
    ? 'Watch the warden play…'
    : selected == null
      ? 'Pick a card, then a lane. Tricks resolve at once.'
      : `${CARDS[state.you.hand[selected].cardId].name} chosen — click a glowing lane (Q/W/E).`;
  $('end-turn').disabled = busy || state.phase === 'over';
  $('status').textContent = `Round ${state.round}. Your heart ${state.you.heart}, rival heart ${state.rival.heart}.`;

  const rivalHand = $('rival-hand');
  rivalHand.innerHTML = '';
  for (const inst of state.rival.hand) rivalHand.appendChild(cardElement(inst));

  const lanesEl = $('lanes');
  lanesEl.innerHTML = '';
  state.lanes.forEach((lane, laneIndex) => {
    const laneEl = document.createElement('div');
    laneEl.className = 'lane';
    seasonStyle(laneEl, lane.season);
    const selectedCard = selected != null ? CARDS[state.you.hand[selected].cardId] : null;
    const targetable = !busy && selectedCard && selectedCard.kind === 'spirit'
      && canPlay(state, 'you', selected, laneIndex);
    if (targetable) laneEl.classList.add('targetable');
    laneEl.addEventListener('click', () => tryPlayToLane(laneIndex));

    const rowFor = (who) => {
      const row = document.createElement('div');
      row.className = 'lane-row';
      for (const inst of lane[who]) {
        row.appendChild(cardElement(inst, { power: spiritPower(state, who, laneIndex, inst) }));
      }
      while (row.children.length < 3) {
        const slot = document.createElement('div');
        slot.className = 'empty-slot';
        slot.textContent = SEASONS[lane.season].glyph;
        row.appendChild(slot);
      }
      return row;
    };
    const mine = laneTotal(state, 'you', laneIndex);
    const theirs = laneTotal(state, 'rival', laneIndex);
    const banner = document.createElement('div');
    banner.className = 'lane-banner';
    banner.innerHTML = `
      <span class="lane-name">${lane.name}</span>
      <span class="lane-score ${mine > theirs ? 'winning' : mine < theirs ? 'losing' : ''}">
        <span class="theirs">${theirs}</span><span class="vs">clash</span><span class="mine">${mine}</span>
      </span>
      <span class="lane-season">${SEASONS[lane.season].glyph} ${SEASONS[lane.season].name} lane</span>`;
    laneEl.append(rowFor('rival'), banner, rowFor('you'));
    lanesEl.appendChild(laneEl);
  });

  const yourHand = $('your-hand');
  yourHand.innerHTML = '';
  state.you.hand.forEach((inst, handIndex) => {
    const card = CARDS[inst.cardId];
    const extra = `${selected === handIndex ? ' selected' : ''}${card.cost > state.you.candles ? ' unaffordable' : ''}`;
    const el = cardElement(inst, { extra, keyHint: handIndex + 1 });
    el.addEventListener('click', () => pickCard(handIndex));
    yourHand.appendChild(el);
  });

  const log = $('log');
  log.innerHTML = state.log.slice(-9).map((line) => `<li>${line}</li>`).join('');
  log.scrollTop = log.scrollHeight;
}

function pickCard(handIndex) {
  if (busy || !state || state.phase === 'over') return;
  const card = CARDS[state.you.hand[handIndex].cardId];
  if (card.cost > state.you.candles) {
    toast(`Not enough candles for ${card.name} (needs ${card.cost}).`);
    return;
  }
  if (card.kind === 'trick') {
    const events = playCard(state, 'you', handIndex, null);
    selected = null;
    sfx.trick();
    announce(events);
    render();
    maybeEnd();
    return;
  }
  selected = selected === handIndex ? null : handIndex;
  sfx.pick();
  render();
}

function tryPlayToLane(laneIndex) {
  if (busy || selected == null || !state || state.phase === 'over') return;
  const events = playCard(state, 'you', selected, laneIndex);
  if (!events) {
    toast('That lane is full — three spirits at most.');
    return;
  }
  selected = null;
  sfx.play();
  announce(events);
  render();
  maybeEnd();
}

function announce(events) {
  if (!events) return;
  for (const event of events) {
    if (event.type === 'heart' && event.text) toast(event.text);
  }
}

function maybeEnd() {
  if (state && state.phase === 'over') showEnd();
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, shot ? 0 : ms));

async function endTurn() {
  if (busy || !state || state.phase === 'over') return;
  busy = true;
  selected = null;
  render();
  toast(`${state.warden.name} takes her turn…`);
  await sleep(650);
  for (let guard = 0; guard < 24 && state.phase !== 'over'; guard++) {
    const choice = choosePlay(state, 'rival');
    if (!choice) break;
    const events = playCard(state, 'rival', choice.handIndex, choice.laneIndex);
    if (!events) break;
    const played = events.find((e) => e.type === 'play');
    if (played && CARDS[played.cardId].kind === 'trick') sfx.trick();
    else sfx.play();
    announce(events);
    render();
    if (played) {
      const el = document.querySelector(`[data-uid="${played.uid}"]`);
      if (el) el.classList.add('just-played');
    }
    await sleep(720);
  }
  if (state.phase !== 'over') {
    toast('The lanes clash!');
    sfx.clash();
    await sleep(550);
    const before = { you: state.you.heart, rival: state.rival.heart };
    const events = resolveClash(state);
    announce(events);
    render();
    if (state.you.heart < before.you) {
      $('player-strip').classList.add('shaking');
      sfx.hurt();
      setTimeout(() => $('player-strip').classList.remove('shaking'), 350);
    }
    if (state.rival.heart < before.rival) {
      $('rival-strip').classList.add('shaking');
      setTimeout(() => $('rival-strip').classList.remove('shaking'), 350);
    }
    await sleep(800);
  }
  busy = false;
  render();
  maybeEnd();
}

function showOverlay(html) {
  $('overlay-body').innerHTML = html;
  $('overlay').hidden = false;
}
function hideOverlay() {
  $('overlay').hidden = true;
}

function wardenCard(warden) {
  const seasons = warden.seasons.map((s) => `${SEASONS[s].glyph} ${SEASONS[s].name}`).join(' + ');
  return `
    <button class="warden-card" data-warden="${warden.id}" type="button">
      <div class="glyph" aria-hidden="true">${warden.glyph}</div>
      <h3>${warden.name}</h3>
      <div class="w-title">${warden.title}</div>
      <p>${warden.blurb}</p>
      <div class="w-stats">
        ♥ heart ${warden.heart} · favours ${seasons}<br>
        <em>“${warden.taunt}”</em>
        ${beaten.has(warden.id) ? '<br><span class="beaten">★ beaten — the ledger remembers</span>' : ''}
      </div>
    </button>`;
}

function showTitle() {
  showOverlay(`
    <h2>☀ Solstice Ledger ☾</h2>
    <p class="subtitle">An open-hand card duel. Both hands lie face-up — win by out-reading, not out-drawing.</p>
    <div class="rules-grid">
      <div><strong>1 · Play spirits to lanes</strong>
        Spend candles (they grow each round) on spirits and tricks. A spirit in a lane of its
        own season with <b>Bloom</b> fights at +2 Power. Three spirits per lane, at most.</div>
      <div><strong>2 · The warden answers</strong>
        Her hand is face-up too. She will contest the lanes you threaten — bait her candles
        into the wrong lane, then strike where she is thin.</div>
      <div><strong>3 · Lanes clash</strong>
        Each lane compares Power. The stronger side wounds the rival lantern heart by the
        difference; losing spirits take wear and fall when their Guard runs out. First heart
        to gutter out loses.</div>
    </div>
    <p><strong>Choose your warden.</strong> Beat all three and the Solstice Ledger is yours.</p>
    <div class="warden-row">${WARDENS.map(wardenCard).join('')}</div>
    <p>Mouse: click a card, then a lane. Keyboard: <kbd>1</kbd>–<kbd>7</kbd> pick,
       <kbd>Q</kbd>/<kbd>W</kbd>/<kbd>E</kbd> play to a lane, <kbd>Enter</kbd> end turn,
       <kbd>H</kbd> help, <kbd>M</kbd> sound.</p>`);
  document.querySelectorAll('[data-warden]').forEach((el) => {
    el.addEventListener('click', () => startMatch(el.dataset.warden));
  });
}

function showHelp() {
  showOverlay(`
    <h2>How the ledger works</h2>
    <p class="subtitle">Every rule on one page — the rest is reading your rival.</p>
    <div class="rules-grid">
      <div><strong>Candles</strong>Your budget each round: 3, then 4, 5… up to 8. Unspent
        candles do not carry over, so spend them or lose them.</div>
      <div><strong>Seasons</strong>Ember ✹, Tide ≋, Thorn ✿, Star ✦. Each lane belongs to a
        season; Bloom spirits gain +2 Power at home.</div>
      <div><strong>Keywords</strong>Ward shrugs off first wear · Swift singes the heart ·
        Echo draws · Thorns pricks when felled · Mend restores your heart.</div>
      <div><strong>Tricks</strong>One-shot verses: scorch the strongest rival spirit, blow it
        back to hand, swell your lanes, drag at theirs, draw, heal.</div>
      <div><strong>The clash</strong>After both sides play, lanes compare Power. Difference
        wounds the heart (max 6 a lane). Winners take 1 wear, losers 2, ties 1 each.</div>
      <div><strong>Open hands</strong>You can always see her cards and candles. If she is
        holding a gust, do not feed her your best spirit early.</div>
    </div>
    <button class="big-btn" id="help-close" type="button">Back to the table</button>`);
  $('help-close').addEventListener('click', () => {
    if (state && state.phase !== 'over') hideOverlay();
    else showTitle();
  });
}

function showEnd() {
  const won = state.winner === 'you';
  if (won) {
    beaten.add(state.warden.id);
    sfx.win();
  } else sfx.lose();
  const next = WARDENS[WARDENS.findIndex((w) => w.id === state.warden.id) + 1];
  showOverlay(`
    <h2>${won ? '★ The ledger is yours ★' : '☾ The ledger closes on you'}</h2>
    <p class="subtitle">${won
      ? `${state.warden.name} bows over the table. “Well read, challenger.”`
      : `${state.warden.name} closes the book. “${state.warden.taunt}”`}</p>
    <div class="end-stats">
      <span><b>${state.round}</b>rounds</span>
      <span><b>${state.stats.played}</b>cards played</span>
      <span><b>${state.stats.damage}</b>heart damage dealt</span>
      <span><b>${state.stats.felled}</b>rival spirits felled</span>
      <span><b>${state.stats.clashesWon}</b>lanes won</span>
    </div>
    <p>Final hearts — you ♥ ${Math.max(0, state.you.heart)} · ${state.warden.name} ♥ ${Math.max(0, state.rival.heart)}.
       ${beaten.size === WARDENS.length ? 'All three wardens beaten: the Solstice Ledger is complete. ★★★' : `Wardens beaten: ${beaten.size} of ${WARDENS.length}.`}</p>
    ${won && next ? `<button class="big-btn" id="next-warden" type="button">Challenge ${next.name} →</button>` : ''}
    <button class="big-btn" id="rematch" type="button">Rematch ${state.warden.name.split(',')[0]}</button>
    <button class="big-btn" id="to-title" type="button">Choose a warden</button>`);
  if (won && next) $('next-warden').addEventListener('click', () => startMatch(next.id));
  $('rematch').addEventListener('click', () => startMatch(state.warden.id));
  $('to-title').addEventListener('click', showTitle);
}

function startMatch(wardenId) {
  state = newMatch(wardenId, seedParam + Math.floor(Math.random() * 997));
  selected = null;
  busy = false;
  hideOverlay();
  render();
  toast(`${state.warden.name}: “${state.warden.taunt}”`, 2600);
}

// Deterministic staged states for screenshots (?shot=title|play|win|lose&seed=1).
// These are real engine states, arranged so every required element is on the table.
let stagedUid = 9000;
function pullCard(side, cardId) {
  for (const pile of [side.hand, side.deck]) {
    const at = pile.findIndex((inst) => inst.cardId === cardId);
    if (at >= 0) return pile.splice(at, 1)[0];
  }
  // Staging only: a card outside this deck still makes a legal table state.
  return { uid: stagedUid++, cardId, wear: 0, wardUsed: false, bonus: 0 };
}

function stageShot(kind) {
  state = newMatch('bram', 20261218);
  const put = (who, cardId, laneIndex, wear = 0) => {
    const inst = pullCard(state[who], cardId);
    if (inst) {
      inst.wear = wear;
      state.lanes[laneIndex][who].push(inst);
    }
  };
  const hold = (who, cardIds) => {
    state[who].hand = cardIds.map((id) => pullCard(state[who], id)).filter(Boolean);
  };
  state.lanes[0].season = 'tide';
  state.lanes[1].season = 'thorn';
  state.lanes[2].season = 'star';
  put('rival', 'briar-stag', 1, 1);
  put('rival', 'seedling-guard', 1);
  put('rival', 'coal-serpent', 0);
  put('rival', 'astrolabe-owl', 2, 2);
  put('you', 'reef-knight', 0);
  put('you', 'mist-eel', 0, 1);
  put('you', 'fern-duelist', 1);
  put('you', 'nebula-foal', 2);
  put('you', 'moon-moth', 2);
  hold('you', ['sun-herald', 'scorch', 'comet-cat', 'seed-vault', 'moss-tortoise']);
  hold('rival', ['kiln-golem', 'gust', 'ash-fox', 'orchard-witch', 'star-chart']);
  state.round = 4;
  state.you.heart = 17;
  state.rival.heart = 14;
  state.you.maxCandles = 6;
  state.you.candles = 6;
  state.rival.maxCandles = 6;
  state.rival.candles = 6;
  state.log = [
    'Bram Thornkeeper opens the ledger. Both hands lie face-up.',
    'Harbour Steps: your 5 beats 4 — rival heart −1.',
    'Briar Market: rival 6 beats your 5 — your heart −1.',
    'You play Nebula Foal (4/3) to Solstice Tower.',
    'Round 4: 6 candles lit. Bram is holding a Returning Gust…',
  ];
  state.stats = { played: 11, rivalPlayed: 10, damage: 11, felled: 3, clashesWon: 5 };
  selected = 0; // Sun Herald lifted, lanes glowing
  busy = false;
  hideOverlay();
  render();
  if (kind === 'win' || kind === 'lose') {
    selected = null;
    state.phase = 'over';
    state.winner = kind === 'win' ? 'you' : 'rival';
    if (kind === 'win') {
      state.rival.heart = 0;
      state.you.heart = 9;
    } else {
      state.you.heart = 0;
      state.rival.heart = 6;
    }
    render();
    showEnd();
  }
}

$('end-turn').addEventListener('click', endTurn);
$('help-btn').addEventListener('click', showHelp);
$('menu-btn').addEventListener('click', showTitle);
$('sound-btn').addEventListener('click', () => {
  soundOn = !soundOn;
  $('sound-btn').innerHTML = soundOn ? 'Sound on <kbd>M</kbd>' : 'Sound off <kbd>M</kbd>';
  if (soundOn) sfx.pick();
});

addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'h') showHelp();
  else if (key === 'm') $('sound-btn').click();
  else if (key === 'escape') {
    selected = null;
    if (state && state.phase !== 'over') hideOverlay();
    render();
  } else if (!$('overlay').hidden) return;
  else if (key >= '1' && key <= '7') {
    const index = Number(key) - 1;
    if (state && index < state.you.hand.length) pickCard(index);
  } else if (key === 'q') tryPlayToLane(0);
  else if (key === 'w') tryPlayToLane(1);
  else if (key === 'e') tryPlayToLane(2);
  else if (key === 'enter' || key === ' ') {
    event.preventDefault();
    endTurn();
  }
});

paintSky();
if (shot === 'play' || shot === 'win' || shot === 'lose') {
  stageShot(shot);
} else {
  state = newMatch('mira', seedParam);
  render();
  showTitle();
}
