// WORD FOUNDRY — the world: the letter grid, the selection, the smelt,
// the furnace heat, the rounds and the score. No drawing here, no input
// here: pure state plus the rules that change it, stepped in fixed 1/60 s
// slices so a staged screenshot and a live game run the same code.
import { GRID, HEAT, INGOT, LETTER_BAG, LETTER_POINTS, MIN_WORD, ROUND, STEP, STREAK } from './config.js';
import { isValidWord, WORDS } from './words.js';
import { shuffle } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_SMELT = 1;
export const EVENT_WRONG = 2;
export const EVENT_ROUND = 4;
export const EVENT_OVER = 8;

/** Every prefix of every dictionary word, so the grid solver can prune dead paths early. */
const PREFIXES = new Set();
for (const word of WORDS) {
  for (let i = 1; i < word.length; i += 1) PREFIXES.add(word.slice(0, i));
}

export const NEIGHBOURS = [
  [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1],
];

/** Dictionary words grouped by length, so the grid can plant real words. */
const WORDS_BY_LENGTH = {};
for (const word of WORDS) {
  (WORDS_BY_LENGTH[word.length] ??= []).push(word);
}

function tileIndex(col, row) {
  return row * GRID.cols + col;
}

export function tileAt(state, col, row) {
  if (col < 0 || col >= GRID.cols || row < 0 || row >= GRID.rows) return null;
  return state.tiles[tileIndex(col, row)];
}

function isAdjacent(a, b) {
  return Math.abs(a.col - b.col) <= 1 && Math.abs(a.row - b.row) <= 1 && !(a.col === b.col && a.row === b.row);
}

/** Depth-first search for a dictionary word on the grid, longest first. Returns tile indices or null. */
export function findPlayableWord(state, minLength = 3) {
  let best = null;
  const used = new Array(state.tiles.length).fill(false);
  const path = [];
  function dfs(tile, word) {
    if (word.length >= minLength && isValidWord(word)) {
      if (best === null || word.length > best.word.length) best = { word, path: path.slice() };
    }
    if (word.length >= 8 || best !== null && best.word.length >= 7) return;
    if (!PREFIXES.has(word)) return;
    for (const [dc, dr] of NEIGHBOURS) {
      const next = tileAt(state, tile.col + dc, tile.row + dr);
      if (!next || used[tileIndex(next.col, next.row)]) continue;
      used[tileIndex(next.col, next.row)] = true;
      path.push(tileIndex(next.col, next.row));
      dfs(next, word + next.letter);
      path.pop();
      used[tileIndex(next.col, next.row)] = false;
    }
  }
  for (let i = 0; i < state.tiles.length; i += 1) {
    const tile = state.tiles[i];
    used[i] = true;
    path.push(i);
    dfs(tile, tile.letter);
    path.pop();
    used[i] = false;
    if (best !== null && best.word.length >= 7) break;
  }
  return best;
}

export function ingotTier(word) {
  const rare = [...word].some((ch) => INGOT.rareLetters.has(ch));
  if (rare && word.length >= INGOT.rareMinLength) return 'PLATINUM';
  if (word.length > INGOT.silverMax) return 'GOLD';
  if (word.length > INGOT.bronzeMax) return 'SILVER';
  return 'BRONZE';
}

export function wordPoints(word, streak, molten) {
  let base = 0;
  for (const ch of word) base += LETTER_POINTS[ch] ?? 1;
  const lengthBonus = 1 + 0.25 * Math.max(0, word.length - MIN_WORD);
  const streakMult = Math.min(STREAK.cap, 1 + STREAK.perSmelt * Math.max(0, streak));
  const moltenMult = molten ? STREAK.moltenBonus : 1;
  return Math.round(base * lengthBonus * streakMult * moltenMult);
}

export function createWorld(random) {
  const state = {
    tiles: [],
    selection: [],
    score: 0,
    streak: 0,
    bestWord: { word: '', points: 0 },
    heat: HEAT.roundStart,
    molten: false,
    round: 1,
    timeLeft: ROUND.seconds,
    ingots: { BRONZE: 0, SILVER: 0, GOLD: 0, PLATINUM: 0 },
    wordsSmelted: 0,
    foundWords: [],
    feedback: { text: 'DRAG ACROSS TOUCHING TILES — SPELL A WORD, THEN SMELT IT', kind: 'info', until: 0 },
    over: false,
    elapsed: 0,
  };
  let bag = [];

  function drawLetter() {
    if (bag.length === 0) bag = shuffle([...LETTER_BAG], random);
    return bag.pop();
  }

  /** Lay `word` along a random snake of touching tiles, avoiding `blocked` tiles. Returns the used indices, or null. */
  function plantWord(word, blocked) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      let col = Math.floor(random() * GRID.cols);
      let row = Math.floor(random() * GRID.rows);
      const path = [{ col, row }];
      const seen = new Set([tileIndex(col, row)]);
      let ok = !blocked.has(tileIndex(col, row));
      for (let i = 1; i < word.length && ok; i += 1) {
        const options = NEIGHBOURS
          .map(([dc, dr]) => ({ col: col + dc, row: row + dr }))
          .filter((p) => p.col >= 0 && p.col < GRID.cols && p.row >= 0 && p.row < GRID.rows && !seen.has(tileIndex(p.col, p.row)) && !blocked.has(tileIndex(p.col, p.row)));
        if (options.length === 0) { ok = false; break; }
        const next = options[Math.floor(random() * options.length)];
        col = next.col;
        row = next.row;
        path.push({ col, row });
        seen.add(tileIndex(col, row));
      }
      if (!ok) continue;
      path.forEach((p, i) => { state.tiles[tileIndex(p.col, p.row)].letter = word[i]; });
      return seen;
    }
    return null;
  }

  /** Plant one 7-letter word and one 5-letter word, so GOLD is always
   * reachable and no board is a desert of 3-letter scraps. A purely random
   * 24-tile board almost never holds a 7-letter path word — without this,
   * the GOLD tier (and the shot-3 smelt) could never happen. */
  function plantWords() {
    const used = new Set();
    const seven = WORDS_BY_LENGTH[7][Math.floor(random() * WORDS_BY_LENGTH[7].length)];
    const usedSeven = plantWord(seven, used);
    if (usedSeven) for (const i of usedSeven) used.add(i);
    const five = WORDS_BY_LENGTH[5][Math.floor(random() * WORDS_BY_LENGTH[5].length)];
    plantWord(five, used);
  }

  function dealGrid() {
    state.tiles = [];
    for (let row = 0; row < GRID.rows; row += 1) {
      for (let col = 0; col < GRID.cols; col += 1) {
        state.tiles.push({ col, row, letter: drawLetter() });
      }
    }
    plantWords();
    // A grid with no word on it is a dead board: reshuffle until one plays.
    for (let attempt = 0; attempt < 24 && !findPlayableWord(state); attempt += 1) {
      for (const tile of state.tiles) tile.letter = drawLetter();
      plantWords();
    }
  }

  function refill() {
    // Build the next grid outright: kept tiles fall to the bottom of their
    // column, fresh letters drop in at the top. (An earlier version patched
    // tiles into the old array and lost any kept tile whose old slot a fresh
    // tile overwrote — that left holes in the grid.)
    const next = new Array(GRID.cols * GRID.rows);
    for (let col = 0; col < GRID.cols; col += 1) {
      const kept = [];
      for (let row = GRID.rows - 1; row >= 0; row -= 1) {
        const tile = tileAt(state, col, row);
        if (tile && !tile.gone) kept.push(tile);
      }
      let row = GRID.rows - 1;
      for (const tile of kept) {
        tile.row = row;
        next[tileIndex(col, row)] = tile;
        row -= 1;
      }
      while (row >= 0) {
        next[tileIndex(col, row)] = { col, row, letter: drawLetter() };
        row -= 1;
      }
    }
    state.tiles = next;
    // A refill is a fresh board, so it gets fresh planted words too — but
    // only when the refill did not already deal a 7-letter word of its own:
    // the opening board plants one, and without this a refill almost never
    // holds one, so GOLD was reachable only on the first board and shot 3
    // needed 13 smelts to hunt one down. Planting here makes GOLD reachable
    // on every board, in live play as well as in screenshots.
    const longest = findPlayableWord(state);
    if (!longest || longest.word.length < 7) plantWords();
  }

  function reset() {
    state.selection = [];
    state.score = 0;
    state.streak = 0;
    state.bestWord = { word: '', points: 0 };
    state.heat = HEAT.roundStart;
    state.molten = false;
    state.round = 1;
    state.timeLeft = ROUND.seconds;
    state.ingots = { BRONZE: 0, SILVER: 0, GOLD: 0, PLATINUM: 0 };
    state.wordsSmelted = 0;
    state.foundWords = [];
    state.feedback = { text: 'DRAG ACROSS TOUCHING TILES — SPELL A WORD, THEN SMELT IT', kind: 'info', until: 0 };
    state.over = false;
    state.elapsed = 0;
    bag = [];
    dealGrid();
  }

  function wordSoFar() {
    return state.selection.map((i) => state.tiles[i].letter).join('');
  }

  function selectTile(col, row) {
    if (state.over) return false;
    const tile = tileAt(state, col, row);
    if (!tile) return false;
    const index = tileIndex(col, row);
    const at = state.selection.indexOf(index);
    if (at !== -1) {
      // Tapping the tile before the last one steps the trail back one tile.
      if (at === state.selection.length - 2) state.selection.pop();
      return true;
    }
    if (state.selection.length === 0) {
      state.selection.push(index);
      return true;
    }
    const last = state.tiles[state.selection[state.selection.length - 1]];
    if (isAdjacent(last, tile)) {
      state.selection.push(index);
      return true;
    }
    return false;
  }

  function clearSelection() {
    state.selection = [];
  }

  function smelt() {
    if (state.over || state.selection.length === 0) return EVENT_NONE;
    const word = wordSoFar();
    if (word.length < MIN_WORD) {
      state.feedback = { text: `"${word}" IS TOO SHORT — 3 LETTERS MINIMUM`, kind: 'bad', until: state.elapsed + 2 };
      clearSelection();
      return EVENT_NONE;
    }
    if (!isValidWord(word)) {
      state.streak = 0;
      state.heat = Math.max(0, state.heat - HEAT.wrongPenalty);
      state.feedback = { text: `"${word}" IS NOT A WORD — THE FURNACE COOLS`, kind: 'bad', until: state.elapsed + 2.5 };
      clearSelection();
      return EVENT_WRONG;
    }
    const points = wordPoints(word, state.streak, state.molten);
    const tier = ingotTier(word);
    state.score += points;
    state.streak += 1;
    state.ingots[tier] += 1;
    state.wordsSmelted += 1;
    if (points > state.bestWord.points) state.bestWord = { word, points };
    state.foundWords.unshift({ word, tier, points });
    if (state.foundWords.length > 5) state.foundWords.pop();
    const wasMolten = state.molten;
    state.molten = false;
    state.heat = Math.min(HEAT.moltenAt, state.heat + word.length * HEAT.perLetter);
    if (state.heat >= HEAT.moltenAt) {
      state.molten = true;
      state.heat = HEAT.moltenReset;
    }
    state.feedback = {
      text: `"${word}" SMELTED! +${points} PTS — ${tier} INGOT${wasMolten ? ' — MOLTEN ×2' : ''}`,
      kind: 'good',
      until: state.elapsed + 2.5,
    };
    for (const i of state.selection) state.tiles[i].gone = true;
    clearSelection();
    refill();
    if (!findPlayableWord(state)) dealGrid();
    return EVENT_SMELT;
  }

  function step(dt, playing) {
    if (state.over) return EVENT_NONE;
    state.elapsed += dt;
    if (state.feedback.until && state.elapsed > state.feedback.until) {
      state.feedback = { text: '', kind: 'info', until: 0 };
    }
    if (!playing) return EVENT_NONE;
    state.heat = Math.max(0, state.heat - HEAT.decayPerSecond * dt);
    state.timeLeft -= dt;
    if (state.timeLeft > 0) return EVENT_NONE;
    if (state.round >= ROUND.total) {
      state.over = true;
      state.timeLeft = 0;
      return EVENT_OVER;
    }
    state.round += 1;
    state.timeLeft = ROUND.seconds;
    state.heat = HEAT.roundStart;
    state.streak = 0;
    clearSelection();
    dealGrid();
    state.feedback = {
      text: `ROUND ${state.round} — THE FURNACE ROARS HOTTER`,
      kind: 'info',
      until: state.elapsed + 3,
    };
    return EVENT_ROUND;
  }

  reset();
  return { state, reset, step, selectTile, clearSelection, smelt, wordSoFar, findPlayableWord: () => findPlayableWord(state) };
}
