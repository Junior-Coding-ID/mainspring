# MAINSPRING

**A roguelike deckbuilder about winding yourself too tight.**

Built for the make.fun bounty **"Make the best roguelike deckbuilder game"**:
https://make.fun/c/best-roguelike-deckbuilder-game-20261212-1600

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/Junior-Coding-ID/mainspring/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/Junior-Coding-ID/mainspring/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

![Combat at OVERCLOCK — Guillotine Hand reads 21 and LETHAL](screenshots/1-combat.jpg)

## The one idea: Torque

Every card winds (**+T**) or vents (**-T**) a mainspring dial that runs **0–5**:

- **Torque 0–2 — WINDING.** Card numbers are face value.
- **Torque 3–4 — OVERCLOCK.** Every damage and Block number on your cards is
  multiplied by **×1.5**, printed live on the card face. A 14-damage Guillotine
  Hand reads **21**; the game stamps **LETHAL** on it when that kills your target.
- **Torque 5 — REDLINE.** The ×1.5 still applies, but ending your turn there
  causes **SNAPBACK**: −6 HP straight through your Block, plus a *Jammed Gear*
  curse shuffled into your discard.

The dial unwinds by 1 at the start of each turn after the first, so every turn
is the same delicious decision: wind up, cash in at ×1.5, or vent before the
spring tears. Vent cards are the payoff — *Thermal Vent* deals 5 damage per
Torque vented (30 at REDLINE), *Zero-Point Brake* turns the whole dial into
Block (also 30).

## The run

Climb a **10-room map** across 6 floors to the **Grand Chronometrist**:

- **Combat** rooms (Tick-Hounds, Pendulum Sentries, Brass Beetles, Gear-Grinders)
  — every enemy telegraphs its **intent**; the boss shows **two at once**, and
  below half health its Phase II hits for 14 and curses you every turn.
- **Elite** (The Warden) for a guaranteed rare card.
- **Treasury** — choose 1 of 2 permanent relics (start at 1 Torque, Block when
  you cross into OVERCLOCK, heal on victory, softer Snapback).
- **Calibration** — heal 18 HP or upgrade a card forever.
- After every victory, **draft 1 of 3 cards** (or skip to stay lean) from a
  15-card pool: multi-hit flurries, CRACKED (+25% damage taken), draw engines,
  and the Ruby Bearing power (+3 while overclocked).

60 HP, 3 energy, draw 5, hand limit 7, reshuffle on empty. One full run is
winnable and losable — a greedy headless bot wins about a third of 300 seeded
runs (`node tests/sim.test.mjs`).

## Controls

| Input | Action |
|---|---|
| Mouse | Hover a card to preview its live numbers and targeting curve; hover an enemy to target it; click to play |
| `1`–`7` | Play that card (or pick that draft card) |
| `←` / `→` | Switch target |
| `Space` | End turn |
| `M` / `D` | Map overlay / deck overlay |
| `Esc` | Close overlay |
| `R` | New run (on title / victory / defeat) |

## Run it

Static files, no build step, no network, no libraries — plain canvas at
1280×720:

```sh
node serve.ts          # then open http://localhost:8080
```

Screenshot stages are real playable states, not mock images:
`?stage=1` combat · `?stage=2` map · `?stage=3` draft · `?stage=4` boss.

## Layout

- `game/index.html` + `game/src/main.js` — canvas front-end (rendering, input)
- `game/src/logic.js` — pure rules (cards, Torque, enemies, map, relics); no DOM
- `tests/sim.test.mjs` — headless tests + 300-seed bot simulation
- `main.ts`, `vendor/makefun-game.ts`, `serve.ts`, `shots.json` — make.fun kit plumbing
- `screenshots/` — 4 real renders of the game

MIT licensed. All art is drawn in code; all names, cards, and creatures are original.
