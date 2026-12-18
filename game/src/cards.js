// Solstice Ledger — card pool. Every name, season and spirit here is original to this game.
// A spirit fights in a lane with Power and Guard; a trick resolves the moment it is played.

export const SEASONS = {
  ember: { name: 'Ember', glyph: '✹', colour: '#ff7a45', deep: '#7a2d16', motto: 'Strike first, ask later.' },
  tide: { name: 'Tide', glyph: '≋', colour: '#3ec6d8', deep: '#14505e', motto: 'What bends does not break.' },
  thorn: { name: 'Thorn', glyph: '✿', colour: '#7ed957', deep: '#2c5a1e', motto: 'Every wall has teeth.' },
  star: { name: 'Star', glyph: '✦', colour: '#c792ff', deep: '#4a2a72', motto: 'Know the sky, know the hand.' },
};

export const KEYWORDS = {
  bloom: 'Bloom — +2 Power in a lane of its own season.',
  ward: 'Ward — shrugs off the first wear it would take.',
  swift: 'Swift — singes the rival heart for 1 when played.',
  echo: 'Echo — draw a card when played.',
  thorns: 'Thorns — when felled, pricks the rival heart for 1.',
  mend: 'Mend — restore 2 to your heart when played.',
};

// id, name, season, cost, power, guard, keyword, flavour line shown on the card face.
const SPIRITS = [
  ['cinder-imp', 'Cinder Imp', 'ember', 1, 2, 1, 'swift', 'It signs its name in sparks.'],
  ['ash-fox', 'Ash Fox', 'ember', 2, 3, 2, 'swift', 'Nine tails, all of them lit.'],
  ['kiln-golem', 'Kiln Golem', 'ember', 4, 5, 5, 'ward', 'Fired once, warm forever.'],
  ['sun-herald', 'Sun Herald', 'ember', 5, 7, 4, 'bloom', 'Dawn arrives when she does.'],
  ['coal-serpent', 'Coal Serpent', 'ember', 3, 4, 3, 'thorns', 'Mind where you step.'],
  ['flare-dancer', 'Flare Dancer', 'ember', 2, 2, 3, 'bloom', 'The floor is lava, politely.'],
  ['puddle-sprite', 'Puddle Sprite', 'tide', 1, 1, 3, 'mend', 'Small rain, kind heart.'],
  ['reef-knight', 'Reef Knight', 'tide', 3, 3, 5, 'ward', 'His shield is a shoreline.'],
  ['mist-eel', 'Mist Eel', 'tide', 2, 3, 2, 'echo', 'It whispers what the fog saw.'],
  ['harbour-whale', 'Harbour Whale', 'tide', 6, 7, 7, 'mend', 'The whole port rides its back.'],
  ['tide-oracle', 'Tide Oracle', 'tide', 3, 2, 4, 'echo', 'She reads tomorrow in foam.'],
  ['brine-hound', 'Brine Hound', 'tide', 2, 3, 3, 'bloom', 'Loyal as the returning wave.'],
  ['seedling-guard', 'Seedling Guard', 'thorn', 1, 1, 4, 'thorns', 'Do not hug the recruit.'],
  ['briar-stag', 'Briar Stag', 'thorn', 4, 5, 4, 'thorns', 'Antlers first, questions never.'],
  ['moss-tortoise', 'Moss Tortoise', 'thorn', 3, 2, 7, 'ward', 'A hill that decided to walk.'],
  ['orchard-witch', 'Orchard Witch', 'thorn', 4, 4, 4, 'mend', 'Her apples argue back.'],
  ['fern-duelist', 'Fern Duelist', 'thorn', 2, 3, 2, 'bloom', 'En garde, says the undergrowth.'],
  ['elderroot', 'Elderroot', 'thorn', 6, 6, 8, 'bloom', 'Older than the ledger itself.'],
  ['comet-cat', 'Comet Cat', 'star', 2, 3, 2, 'swift', 'It chases its own tail of light.'],
  ['moon-moth', 'Moon Moth', 'star', 1, 1, 2, 'echo', 'Drawn to every lit window.'],
  ['astrolabe-owl', 'Astrolabe Owl', 'star', 3, 3, 4, 'echo', 'It has already seen this trick.'],
  ['void-cartographer', 'Void Cartographer', 'star', 5, 6, 5, 'ward', 'Maps places that refuse to exist.'],
  ['nebula-foal', 'Nebula Foal', 'star', 3, 4, 3, 'bloom', 'Born in a stable of stardust.'],
  ['eclipse-warden', 'Eclipse Warden', 'star', 7, 9, 6, 'ward', 'When she stands, the sun sits.'],
];

// id, name, season, cost, effect, amount, rules text, flavour line.
const TRICKS = [
  ['scorch', 'Scorch Mark', 'ember', 2, 'scorch', 3, 'Deal 3 wear to the strongest rival spirit.', 'A signature, burned in.'],
  ['wildfire', 'Wildfire Verse', 'ember', 4, 'wildfire', 2, 'Deal 2 wear to every rival spirit in their fullest lane.', 'The poem reads itself aloud.'],
  ['second-dawn', 'Second Dawn', 'ember', 1, 'dawn', 2, 'Gain 2 candles and draw a card.', 'Morning, again, on purpose.'],
  ['gust', 'Returning Gust', 'tide', 2, 'gust', 0, 'Send the strongest rival spirit back to its hand.', 'The tide returns what it borrowed.'],
  ['deep-breath', 'Deep Breath', 'tide', 2, 'heal', 4, 'Restore 4 to your heart.', 'In with the wave, out with the worry.'],
  ['undertow', 'Undertow', 'tide', 3, 'undertow', 2, 'Rival spirits lose 2 Power in the coming clash.', 'The floor quietly leaves.'],
  ['overgrow', 'Overgrow', 'thorn', 3, 'overgrow', 1, 'Your spirits gain +1 Power in the coming clash.', 'Spring, weaponised.'],
  ['seed-vault', 'Seed Vault', 'thorn', 2, 'draw', 2, 'Draw 2 cards.', 'Every seed is a plan.'],
  ['star-chart', 'Star Chart', 'star', 2, 'draw', 2, 'Draw 2 cards.', 'The sky, annotated.'],
  ['fate-ledger', 'Fate Ledger', 'star', 3, 'ledger', 0, 'Draw 2 cards and restore 2 to your heart.', 'Balanced, at last, in your favour.'],
];

export const CARDS = {};
for (const [id, name, season, cost, power, guard, keyword, flavour] of SPIRITS) {
  CARDS[id] = { id, name, season, cost, power, guard, keyword, flavour, kind: 'spirit' };
}
for (const [id, name, season, cost, effect, amount, text, flavour] of TRICKS) {
  CARDS[id] = { id, name, season, cost, effect, amount, text, flavour, kind: 'trick' };
}

export function cardText(card) {
  if (card.kind === 'trick') return card.text;
  return KEYWORDS[card.keyword];
}

// The three wardens you can challenge from the title screen. Each favours two seasons,
// which bends both decks: yours leans to the counter-seasons, theirs to their own.
export const WARDENS = [
  {
    id: 'mira',
    name: 'Mira of the Low Tide',
    title: 'Keeper of the Harbour Ledger',
    glyph: '☾',
    seasons: ['tide', 'thorn'],
    heart: 25,
    skill: 'story',
    blurb: 'A patient healer. She outlasts storms and beginners alike — gently.',
    taunt: 'The tide always comes back, dear.',
  },
  {
    id: 'bram',
    name: 'Bram Thornkeeper',
    title: 'Warden of the Briar Gate',
    glyph: '♜',
    seasons: ['thorn', 'ember'],
    heart: 25,
    skill: 'standard',
    blurb: 'Every wall he builds has teeth. Winning a lane against Bram costs blood.',
    taunt: 'Come through the briars, then.',
  },
  {
    id: 'solenne',
    name: 'Solenne, Star Cartographer',
    title: 'Final Auditor of the Solstice',
    glyph: '☀',
    seasons: ['star', 'ember'],
    heart: 28,
    skill: 'warden',
    blurb: 'She has charted every hand you might draw. Beat her and the ledger is yours.',
    taunt: 'I have already written this ending.',
  },
];

const SPIRIT_IDS = Object.values(CARDS).filter((c) => c.kind === 'spirit').map((c) => c.id);
const TRICK_IDS = Object.values(CARDS).filter((c) => c.kind === 'trick').map((c) => c.id);

// Build a deck of about 34 cards leaning into the given seasons: every favoured spirit, the
// cheaper spirits of the other seasons, a second copy of cheap favoured spirits, and
// a spread of tricks. The seeded shuffle happens in the engine.
export function buildDeck(favoured) {
  const deck = [];
  for (const id of SPIRIT_IDS) {
    const card = CARDS[id];
    if (favoured.includes(card.season)) {
      deck.push(id);
      if (card.cost <= 2) deck.push(id);
    } else if (card.cost <= 4) {
      deck.push(id);
    }
  }
  for (const id of TRICK_IDS) {
    if (favoured.includes(CARDS[id].season)) deck.push(id);
  }
  deck.push('seed-vault', 'star-chart', 'second-dawn');
  return deck;
}

export function counterSeasons(seasons) {
  return Object.keys(SEASONS).filter((s) => !seasons.includes(s));
}
