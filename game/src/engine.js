// Solstice Ledger — pure game engine. No DOM in here: the browser UI and the headless
// playtest both drive these functions, so a full match can be simulated in Node.

import { CARDS, SEASONS, WARDENS, buildDeck, counterSeasons } from './cards.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffled(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

let uidCounter = 1;
function instance(cardId) {
  return { uid: uidCounter++, cardId, wear: 0, wardUsed: false, bonus: 0 };
}

export const LANE_NAMES = ['Harbour Steps', 'Briar Market', 'Solstice Tower'];
export const LANE_CAP = 3;
export const HAND_CAP = 7;

function makeSide(name, heart, deckIds, rng) {
  return {
    name,
    heart,
    maxHeart: heart,
    deck: shuffled(deckIds, rng).map(instance),
    hand: [],
    discard: [],
    candles: 0,
    maxCandles: 0,
    fatigue: 0,
    surge: 0,
    drag: 0,
  };
}

export function newMatch(wardenId, seed = 1) {
  const warden = WARDENS.find((w) => w.id === wardenId) || WARDENS[0];
  const rng = makeRng(seed);
  const laneSeasons = shuffled(Object.keys(SEASONS), rng).slice(0, 3);
  const state = {
    warden,
    seed,
    rng,
    round: 1,
    phase: 'play', // play -> rival -> clash -> play ... -> over
    winner: null,
    lanes: laneSeasons.map((season, i) => ({ name: LANE_NAMES[i], season, you: [], rival: [] })),
    you: makeSide('You', 24, buildDeck(counterSeasons(warden.seasons)), rng),
    rival: makeSide(warden.name, warden.heart, buildDeck(warden.seasons), rng),
    log: [],
    stats: { played: 0, rivalPlayed: 0, damage: 0, felled: 0, clashesWon: 0 },
    lastClash: null,
  };
  for (let i = 0; i < 5; i++) {
    drawCard(state, 'you', true);
    drawCard(state, 'rival', true);
  }
  beginRound(state, true);
  say(state, `${warden.name} opens the ledger. Both hands lie face-up — out-read her.`);
  return state;
}

export function say(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export function sideOf(state, who) {
  return who === 'you' ? state.you : state.rival;
}
export function foeOf(who) {
  return who === 'you' ? 'rival' : 'you';
}

export function drawCard(state, who, silent = false) {
  const side = sideOf(state, who);
  if (side.deck.length === 0) {
    side.fatigue += 1;
    side.heart -= side.fatigue;
    if (!silent) say(state, `${side.name} reaches into an empty deck — fatigue bites for ${side.fatigue}.`);
    checkEnd(state);
    return null;
  }
  const card = side.deck.pop();
  if (side.hand.length >= HAND_CAP) {
    side.discard.push(card);
    if (!silent) say(state, `${side.name}'s hand is full; ${CARDS[card.cardId].name} slips away.`);
    return null;
  }
  side.hand.push(card);
  return card;
}

export function candlesForRound(round, skill) {
  const base = Math.min(2 + round, 8);
  return skill === 'story' && round > 2 ? base - 1 : base;
}

export function beginRound(state, first = false) {
  state.you.maxCandles = candlesForRound(state.round, 'standard');
  state.rival.maxCandles = candlesForRound(state.round, state.warden.skill);
  state.you.candles = state.you.maxCandles;
  state.rival.candles = state.rival.maxCandles;
  state.you.surge = 0;
  state.rival.surge = 0;
  state.you.drag = 0;
  state.rival.drag = 0;
  if (!first) {
    drawCard(state, 'you');
    drawCard(state, 'rival');
  }
  state.phase = 'play';
}

export function spiritPower(state, who, laneIndex, inst) {
  const card = CARDS[inst.cardId];
  let power = card.power + inst.bonus + sideOf(state, who).surge - sideOf(state, who).drag;
  if (card.keyword === 'bloom' && state.lanes[laneIndex].season === card.season) power += 2;
  return Math.max(0, power);
}

export function laneTotal(state, who, laneIndex) {
  return state.lanes[laneIndex][who].reduce(
    (sum, inst) => sum + spiritPower(state, who, laneIndex, inst),
    0,
  );
}

export function canPlay(state, who, handIndex, laneIndex) {
  const side = sideOf(state, who);
  const inst = side.hand[handIndex];
  if (!inst || state.phase === 'over') return false;
  const card = CARDS[inst.cardId];
  if (card.cost > side.candles) return false;
  if (card.kind === 'spirit') {
    if (laneIndex == null || laneIndex < 0 || laneIndex > 2) return false;
    if (state.lanes[laneIndex][who].length >= LANE_CAP) return false;
  }
  return true;
}

function strongest(state, who) {
  let best = null;
  state.lanes.forEach((lane, laneIndex) => {
    for (const inst of lane[who]) {
      const power = spiritPower(state, who, laneIndex, inst);
      if (!best || power > best.power) best = { inst, laneIndex, power };
    }
  });
  return best;
}

function applyWear(state, owner, laneIndex, inst, amount, events) {
  const card = CARDS[inst.cardId];
  if (amount <= 0) return;
  if (card.keyword === 'ward' && !inst.wardUsed) {
    inst.wardUsed = true;
    events.push({ type: 'ward', who: owner, laneIndex, uid: inst.uid, text: `${card.name}'s ward shrugs it off.` });
    return;
  }
  inst.wear += amount;
  events.push({ type: 'wear', who: owner, laneIndex, uid: inst.uid, amount });
  if (inst.wear >= card.guard) fellSpirit(state, owner, laneIndex, inst, events);
}

function fellSpirit(state, owner, laneIndex, inst, events) {
  const lane = state.lanes[laneIndex];
  const at = lane[owner].indexOf(inst);
  if (at < 0) return;
  lane[owner].splice(at, 1);
  sideOf(state, owner).discard.push(inst);
  const card = CARDS[inst.cardId];
  if (owner === 'rival') state.stats.felled += 1;
  events.push({ type: 'felled', who: owner, laneIndex, uid: inst.uid, text: `${card.name} is felled.` });
  say(state, `${card.name} (${sideOf(state, owner).name}) is felled in ${lane.name}.`);
  if (card.keyword === 'thorns') {
    const foe = sideOf(state, foeOf(owner));
    foe.heart -= 1;
    events.push({ type: 'heart', who: foeOf(owner), amount: 1, text: 'Thorns prick for 1.' });
    if (owner === 'you') state.stats.damage += 1;
  }
  checkEnd(state);
}

function heal(state, who, amount, events) {
  const side = sideOf(state, who);
  const before = side.heart;
  side.heart = Math.min(side.maxHeart, side.heart + amount);
  if (side.heart > before) {
    events.push({ type: 'heal', who, amount: side.heart - before });
    say(state, `${side.name} restores ${side.heart - before} heart.`);
  }
}

// Play hand[handIndex] for `who`; spirits need a lane, tricks resolve at once.
// Returns an events array for the UI to animate, or null when the play is illegal.
export function playCard(state, who, handIndex, laneIndex = null) {
  if (!canPlay(state, who, handIndex, laneIndex)) return null;
  const side = sideOf(state, who);
  const foe = foeOf(who);
  const [inst] = side.hand.splice(handIndex, 1);
  const card = CARDS[inst.cardId];
  side.candles -= card.cost;
  if (who === 'you') state.stats.played += 1;
  else state.stats.rivalPlayed += 1;
  const events = [{ type: 'play', who, laneIndex, uid: inst.uid, cardId: card.id }];

  if (card.kind === 'spirit') {
    state.lanes[laneIndex][who].push(inst);
    say(state, `${side.name} plays ${card.name} (${card.power}/${card.guard}) to ${state.lanes[laneIndex].name}.`);
    if (card.keyword === 'swift') {
      sideOf(state, foe).heart -= 1;
      events.push({ type: 'heart', who: foe, amount: 1, text: `${card.name} singes for 1.` });
      if (who === 'you') state.stats.damage += 1;
    }
    if (card.keyword === 'mend') heal(state, who, 2, events);
    if (card.keyword === 'echo') drawCard(state, who);
  } else {
    side.discard.push(inst);
    say(state, `${side.name} plays the trick ${card.name}.`);
    resolveTrick(state, who, card, events);
  }
  checkEnd(state);
  return events;
}

function resolveTrick(state, who, card, events) {
  const foe = foeOf(who);
  const side = sideOf(state, who);
  switch (card.effect) {
    case 'scorch': {
      const target = strongest(state, foe);
      if (target) applyWear(state, foe, target.laneIndex, target.inst, card.amount, events);
      else say(state, 'The scorch mark finds no spirit and fizzles.');
      break;
    }
    case 'wildfire': {
      let fullest = 0;
      state.lanes.forEach((lane, i) => {
        if (lane[foe].length > state.lanes[fullest][foe].length) fullest = i;
      });
      for (const inst of state.lanes[fullest][foe].slice()) {
        applyWear(state, foe, fullest, inst, card.amount, events);
      }
      break;
    }
    case 'gust': {
      const target = strongest(state, foe);
      if (target) {
        const lane = state.lanes[target.laneIndex];
        lane[foe].splice(lane[foe].indexOf(target.inst), 1);
        target.inst.wear = 0;
        target.inst.wardUsed = false;
        sideOf(state, foe).hand.push(target.inst);
        events.push({ type: 'gust', who: foe, laneIndex: target.laneIndex, uid: target.inst.uid });
        say(state, `${CARDS[target.inst.cardId].name} is blown back to hand.`);
      }
      break;
    }
    case 'heal':
      heal(state, who, card.amount, events);
      break;
    case 'draw':
      for (let i = 0; i < card.amount; i++) drawCard(state, who);
      break;
    case 'dawn':
      side.candles += card.amount;
      drawCard(state, who);
      break;
    case 'overgrow':
      side.surge += card.amount;
      say(state, `${side.name}'s spirits swell with spring (+${card.amount} Power).`);
      break;
    case 'undertow':
      sideOf(state, foe).drag += card.amount;
      say(state, `The undertow drags at ${sideOf(state, foe).name}'s spirits (−${card.amount} Power).`);
      break;
    case 'ledger':
      drawCard(state, who);
      drawCard(state, who);
      heal(state, who, 2, events);
      break;
    default:
      break;
  }
}

export function checkEnd(state) {
  if (state.phase === 'over') return;
  if (state.rival.heart <= 0 && state.you.heart <= 0) {
    state.winner = state.you.heart >= state.rival.heart ? 'you' : 'rival';
  } else if (state.rival.heart <= 0) state.winner = 'you';
  else if (state.you.heart <= 0) state.winner = 'rival';
  if (state.winner) {
    state.phase = 'over';
    say(state, state.winner === 'you' ? 'The rival heart gutters out. The ledger is yours.' : 'Your heart gutters out.');
  }
}

// After both sides have played, every lane clashes: the stronger total wounds the rival
// heart by the difference (capped at 6), the losing spirits take 2 wear, winners take 1,
// and a tied lane wears everyone by 1. Returns events for animation.
export function resolveClash(state) {
  const events = [];
  const summary = [];
  state.lanes.forEach((lane, laneIndex) => {
    const mine = laneTotal(state, 'you', laneIndex);
    const theirs = laneTotal(state, 'rival', laneIndex);
    const diff = Math.min(6, Math.abs(mine - theirs));
    summary.push({ laneIndex, mine, theirs });
    if (mine > theirs) {
      state.rival.heart -= diff;
      state.stats.damage += diff;
      state.stats.clashesWon += 1;
      events.push({ type: 'heart', who: 'rival', laneIndex, amount: diff, text: `${lane.name} breaks through for ${diff}.` });
      say(state, `${lane.name}: your ${mine} beats ${theirs} — rival heart −${diff}.`);
    } else if (theirs > mine) {
      state.you.heart -= diff;
      events.push({ type: 'heart', who: 'you', laneIndex, amount: diff, text: `${lane.name} breaks through for ${diff}.` });
      say(state, `${lane.name}: rival ${theirs} beats your ${mine} — your heart −${diff}.`);
    } else if (mine > 0) {
      say(state, `${lane.name}: ${mine} against ${theirs} — a standstill.`);
    }
    const wearFor = (who) => {
      if (mine === theirs) return mine > 0 ? 1 : 0;
      const won = who === 'you' ? mine > theirs : theirs > mine;
      return won ? 1 : 2;
    };
    for (const who of ['you', 'rival']) {
      const wear = wearFor(who);
      if (wear === 0) continue;
      for (const inst of lane[who].slice()) applyWear(state, who, laneIndex, inst, wear, events);
    }
  });
  state.lastClash = summary;
  checkEnd(state);
  if (state.phase !== 'over') {
    state.round += 1;
    beginRound(state);
    say(state, `Round ${state.round}: ${state.you.maxCandles} candles lit.`);
  }
  return events;
}

// --- The warden AI ---------------------------------------------------------------------
// Greedy with lane awareness: flipping a lane you are losing is worth more than piling
// onto one you already hold, and tricks are valued by what they would actually do now.

function spiritScore(state, who, card, laneIndex) {
  const foe = foeOf(who);
  let power = card.power;
  if (card.keyword === 'bloom' && state.lanes[laneIndex].season === card.season) power += 2;
  const mine = laneTotal(state, who, laneIndex);
  const theirs = laneTotal(state, foe, laneIndex);
  let score = power * 1.6 + card.guard * 0.55 - card.cost * 1.15;
  if (mine <= theirs && mine + power > theirs) score += 3.2; // flips the lane
  else if (mine > theirs + 4) score -= 2.4; // already safe, wasteful
  if (card.keyword === 'swift') score += 1.4;
  if (card.keyword === 'echo') score += 1.6;
  if (card.keyword === 'mend') score += sideOf(state, who).heart < 14 ? 2.2 : 0.7;
  if (card.keyword === 'ward') score += 1.1;
  if (card.keyword === 'thorns') score += 0.9;
  if (state.lanes[laneIndex][who].length === 0 && theirs > 0) score += 1.2; // contest empty lanes
  return score;
}

function trickScore(state, who, card) {
  const foe = foeOf(who);
  const side = sideOf(state, who);
  switch (card.effect) {
    case 'scorch': {
      const target = strongest(state, foe);
      if (!target) return -5;
      const kills = target.inst.wear + card.amount >= CARDS[target.inst.cardId].guard;
      return kills ? 4.5 + target.power * 0.4 : 1.2;
    }
    case 'wildfire': {
      const fullest = Math.max(...state.lanes.map((lane) => lane[foe].length));
      return fullest >= 2 ? 2 + fullest * 1.6 : 0.4;
    }
    case 'gust': {
      const target = strongest(state, foe);
      return target && target.power >= 4 ? 3.4 : 0.6;
    }
    case 'heal':
      return side.heart <= side.maxHeart - 5 ? 3.6 : 0.3;
    case 'draw':
    case 'ledger':
      return side.hand.length <= 5 ? 3.0 : 1.0;
    case 'dawn':
      return 2.6;
    case 'overgrow': {
      const spirits = state.lanes.reduce((n, lane) => n + lane[who].length, 0);
      return spirits >= 2 ? 1 + spirits * 1.1 : 0.2;
    }
    case 'undertow': {
      const spirits = state.lanes.reduce((n, lane) => n + lane[foe].length, 0);
      return spirits >= 2 ? 1 + spirits * 1.0 : 0.2;
    }
    default:
      return 1;
  }
}

// Choose one play for `who`, or null to pass. Story wardens pick loosely among their
// best options; the final warden always takes the sharpest line.
export function choosePlay(state, who) {
  const side = sideOf(state, who);
  const options = [];
  side.hand.forEach((inst, handIndex) => {
    const card = CARDS[inst.cardId];
    if (card.cost > side.candles) return;
    if (card.kind === 'trick') {
      options.push({ handIndex, laneIndex: null, score: trickScore(state, who, card) });
    } else {
      for (let laneIndex = 0; laneIndex < 3; laneIndex++) {
        if (state.lanes[laneIndex][who].length >= LANE_CAP) continue;
        options.push({ handIndex, laneIndex, score: spiritScore(state, who, card, laneIndex) });
      }
    }
  });
  const viable = options.filter((o) => o.score > 0.15).sort((a, b) => b.score - a.score);
  if (viable.length === 0) return null;
  const skill = who === 'rival' ? state.warden.skill : 'standard';
  if (skill === 'story' && viable.length > 1) {
    const pool = viable.slice(0, Math.min(3, viable.length));
    return pool[Math.floor(state.rng() * pool.length)];
  }
  return viable[0];
}

// Play a whole turn for `who` (used by the rival in-game and by AI-vs-AI playtests).
// onPlay, when given, receives each play's events so the UI can animate step by step.
export function takeTurn(state, who, onPlay = null) {
  const all = [];
  for (let guard = 0; guard < 24 && state.phase !== 'over'; guard++) {
    const choice = choosePlay(state, who);
    if (!choice) break;
    const events = playCard(state, who, choice.handIndex, choice.laneIndex);
    if (!events) break;
    all.push(...events);
    if (onPlay) onPlay(events);
  }
  return all;
}

// Headless full match: the player side uses the same AI. Used by the playtest script.
export function simulateMatch(wardenId, seed) {
  const state = newMatch(wardenId, seed);
  for (let round = 0; round < 60 && state.phase !== 'over'; round++) {
    takeTurn(state, 'you');
    if (state.phase === 'over') break;
    takeTurn(state, 'rival');
    if (state.phase === 'over') break;
    resolveClash(state);
  }
  return state;
}

export { CARDS, SEASONS, WARDENS };
