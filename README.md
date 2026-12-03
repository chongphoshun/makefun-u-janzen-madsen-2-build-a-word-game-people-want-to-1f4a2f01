# WORD FOUNDRY

[![Bounty](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![Rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/chongphoshun/makefun-u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![Reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/chongphoshun/makefun-u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

Entry for [Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) — a word game where you forge words into ingots.

## The game

Drag across touching letter tiles to spell a word (3 letters or more), then press **Enter** to smelt it in the furnace. Longer words forge better ingots:

- **BRONZE** — up to 4 letters
- **SILVER** — 5–6 letters
- **GOLD** — 7+ letters
- **PLATINUM** — 5+ letters with a rare letter (Q, Z, X, J)

Every smelt heats the furnace; wrong words cool it and break your streak. Fill the heat meter to go **MOLTEN** — the next smelt pays double. Six rounds, 75 seconds each; the best word pays the most.

## Controls

- **Mouse:** click or drag across touching tiles
- **Keyboard:** type letters to trace a word, **Enter** smelts, **Backspace** clears, **P** pauses, **R** restarts after the final round

## Play it

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network, no libraries — plain static files under `game/`.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.
