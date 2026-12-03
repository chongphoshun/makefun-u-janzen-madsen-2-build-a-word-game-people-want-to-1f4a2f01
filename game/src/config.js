// WORD FOUNDRY — every tuning number and colour in one place.
// The playfield is a fixed 1280x480 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size. Screenshots are
// taken at exactly 1280x480, so the layout below IS the judged frame.

export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Letter grid: 6 columns x 4 rows of tiles on the left of the frame. */
export const GRID = { cols: 6, rows: 4, x: 24, y: 100, tile: 84, gap: 6 };

/** Seconds of play per round, and how many rounds a full game lasts. */
export const ROUND = { seconds: 75, total: 6 };

/** Furnace heat: 0-100. Smelting adds heat, time cools it, a wrong word chills it hard. */
export const HEAT = {
  perLetter: 4,
  decayPerSecond: 0.5,
  wrongPenalty: 15,
  moltenAt: 100,
  moltenReset: 45,
  roundStart: 30,
};

/** Streak multiplier grows 10% per consecutive smelt, capped at x2. Molten doubles again. */
export const STREAK = { perSmelt: 0.1, cap: 2.0, moltenBonus: 2.0 };

/** Minimum letters in a word. Shorter selections cannot be smelted. */
export const MIN_WORD = 3;

/** Ingot tiers, by word length. A rare letter (Q Z X J) in a 5+ letter word upgrades to PLATINUM. */
export const INGOT = {
  bronzeMax: 4,
  silverMax: 6,
  rareLetters: new Set(['Q', 'Z', 'X', 'J']),
  rareMinLength: 5,
};

/** Letter points, Scrabble-style: common letters cheap, rare letters pay. */
export const LETTER_POINTS = {
  A: 1, E: 1, I: 1, O: 1, N: 1, R: 1, T: 1, L: 1, S: 1, U: 1,
  D: 2, G: 2, B: 3, C: 3, M: 3, P: 3, F: 4, H: 4, V: 4, W: 4, Y: 4,
  K: 5, J: 8, X: 8, Q: 10, Z: 10,
};

/** The letter bag a fresh grid (and every refill) is drawn from, without replacement. */
export const LETTER_BAG = [
  'E', 'E', 'E', 'E', 'A', 'A', 'A', 'I', 'I', 'I', 'O', 'O', 'O',
  'N', 'N', 'N', 'R', 'R', 'R', 'T', 'T', 'T', 'L', 'L', 'S', 'S',
  'U', 'U', 'D', 'D', 'G', 'G', 'B', 'C', 'M', 'P', 'F', 'H', 'V',
  'W', 'Y', 'K', 'J', 'X', 'Q', 'Z',
];

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'word-foundry.best';

export const PALETTE = {
  backdrop: '#171009',
  backdropEdge: '#0e0906',
  furnaceGlow: '#ff7a1a',
  furnaceDeep: '#7a2d00',
  hudBar: '#241608',
  hudLine: '#4a2c10',
  tile: '#2e2113',
  tileEdge: '#5a3d1c',
  tileHot: '#ff8c2e',
  tileHotEdge: '#ffc46b',
  tileText: '#f7ead0',
  tileMuted: '#8a6f4d',
  text: '#f5e9d0',
  muted: '#b99c6d',
  dim: '#7a6242',
  bronze: '#c47b42',
  silver: '#cfd4d8',
  gold: '#ffd94d',
  platinum: '#eef4ff',
  good: '#7ddc8a',
  bad: '#ff6b5e',
  panel: '#221708',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_DISPLAY = '"Arial Black", system-ui, sans-serif';
