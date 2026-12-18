# best-card-game-20261218

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/fadliferdian28/best-card-game-20261218/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/fadliferdian28/best-card-game-20261218/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Solstice Ledger** — an original open-hand card duel for the desktop browser. Both hands lie
face-up on the table: you win by out-reading the warden, not by out-drawing her.

Spend candles (your budget grows every round) on spirits and tricks across three season
lanes — Ember, Tide, Thorn and Star. Bloom spirits fight harder in a lane of their own
season; Ward, Swift, Echo, Thorns and Mend bend the clash; tricks scorch, gust, swell and
drag. After both sides play, every lane clashes: the stronger Power wounds the rival
lantern heart, losing spirits take wear and fall when their Guard runs out. Challenge three
wardens of rising skill — Mira of the Low Tide, Bram Thornkeeper, and Solenne, Star
Cartographer — each with her own favoured seasons, heart total and temperament.

- Complete loop: title screen with warden choice, help page, animated rival turns, clash
  resolution, win and loss screens with match statistics, rematch and next-warden flow.
- Mouse and keyboard: click a card then a lane, or `1`–`7` to pick, `Q`/`W`/`E` to play to
  a lane, `Enter` to end the turn, `H` for help, `M` for sound.
- Synthesised WebAudio sound effects, a twinkling starfield, and zero network requests:
  every file lives under `game/`.
- The rules engine (`game/src/engine.js`) is pure and DOM-free, so full matches simulate
  headlessly in Node for balance testing.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or hand the entry in exactly as the grader runs it:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=jackpoot&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
