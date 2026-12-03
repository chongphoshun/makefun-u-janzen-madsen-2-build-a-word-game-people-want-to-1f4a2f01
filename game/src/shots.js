// WORD FOUNDRY — the screenshot scenes behind ?shot=1|2|3|4.
// Each one plays the real rules forward from a fresh world with a fixed
// seed, steered by a simple autopilot (find a dictionary word on the grid,
// trace its tiles, smelt it), so the frame is what a real game looks like
// and the same seed always gives the same frame.
//
//   1 — how-to-play: rules on screen, a demo word traced, ingots already forged
//   2 — round in play: a word mid-trace, feedback from the last smelt
//   3 — the smelt moment: a 7+ letter GOLD word just smelted on a hot streak
//   4 — results: a full 6-round game played out, final numbers on screen
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Smelt one word the autopilot found (longest first, at least `min` letters). Returns the word or null. */
function smeltOne(world, min = 3) {
  const found = world.findPlayableWord();
  if (!found || found.word.length < min) return null;
  for (const index of found.path) {
    const tile = world.state.tiles[index];
    world.selectTile(tile.col, tile.row);
  }
  world.smelt();
  return found.word;
}

/** Smelt `count` words in a row, shortest first so the streak builds cheaply. */
function smeltMany(world, count) {
  let done = 0;
  for (let i = 0; i < count * 4 && done < count; i += 1) {
    if (smeltOne(world, 3)) done += 1;
  }
  return done;
}

/** Advance the clock `seconds` of playing time, smelting whenever a word is handy. */
function playSeconds(world, seconds, smeltEvery = 2) {
  let sinceSmelt = 0;
  const steps = Math.ceil(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, true);
    sinceSmelt += STEP;
    if (sinceSmelt >= smeltEvery) {
      sinceSmelt = 0;
      smeltOne(world, 3);
    }
    if (events & EVENT_OVER) break;
    if (world.state.over) break;
  }
}

/** Jump to `round` by letting the round timer run out, without playing. */
function jumpToRound(world, round) {
  while (world.state.round < round && !world.state.over) {
    // Zero the timer, then one step carries it below zero and the round turns.
    // (Setting it to a small positive value and stepping once does NOT turn
    // the round — a single 1/60 s step cannot cross it — and loops forever.)
    world.state.timeLeft = 0;
    world.step(STEP, true);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === '2') {
    jumpToRound(world, 3);
    smeltMany(world, 5);
    // Leave a word mid-trace: the trail, the letters, the choice in progress.
    const found = world.findPlayableWord();
    if (found) {
      for (const index of found.path) {
        const tile = world.state.tiles[index];
        world.selectTile(tile.col, tile.row);
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === '3') {
    jumpToRound(world, 4);
    // Round 4, not 3: shot 2 already plays round 3 with the same seed, so
    // staging shot 3 in round 3 re-dealt the same words and the two frames
    // came out near-identical (same LAST SMELTS list). Round 4 re-deals a
    // fresh grid, so the GOLD moment reads as a different, later moment.
    // Five warm-up smelts first, so LAST SMELTS is full and the score is
    // already dense when the GOLD lands — v2 had only 3 smelts total,
    // score 93 and two empty rows, and 4 warm-ups in round 4 still only
    // reached 177. The GOLD is then the 6th smelt (streak ×6), the cap
    // v3 holds itself to; the hunt below never smelts past 6 total.
    smeltMany(world, 5);
    // Hunt a 7+ letter GOLD word. Every refill now re-plants a 7-letter
    // word when the board has none, so the GOLD smelt is normally the very
    // next word. The hunt is capped at 6 smelts total: if a hunt step has
    // to smelt a short word instead, the streak never runs past ×6.
    let gold = null;
    for (let attempt = 0; attempt < 3 && !gold && world.state.wordsSmelted < 6; attempt += 1) {
      const found = world.findPlayableWord();
      if (found && found.word.length >= 7) {
        for (const index of found.path) {
          const tile = world.state.tiles[index];
          world.selectTile(tile.col, tile.row);
        }
        world.smelt();
        gold = found.word;
      } else {
        smeltOne(world, 3);
      }
    }
    if (!gold && world.state.wordsSmelted < 6) {
      // No 7-letter word turned up: smelt the longest word there is instead.
      smeltOne(world, 5);
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === '4') {
    // A whole game: six rounds, autopilot smelting all the way through.
    let guard = 0;
    while (!world.state.over && guard < 600) {
      playSeconds(world, 5, 2);
      guard += 1;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // Shot 1 (and any unknown name): how-to-play. Six real smelts first so
  // the HUD shows real numbers and LAST SMELTS is full, then a demo word
  // traced on the grid while the rules band explains the game.
  smeltMany(world, 6);
  const found = world.findPlayableWord();
  if (found) {
    for (const index of found.path) {
      const tile = world.state.tiles[index];
      world.selectTile(tile.col, tile.row);
    }
  }
  return { screen: SCREEN_TITLE, best: world.state.score };
}
