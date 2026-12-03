// Headless playtest: the world rules run in plain Node (no browser) and the
// real game runs in headless Chrome over CDP. Asserts the mechanics — a
// word smelts into an ingot and scores, a wrong word cools the furnace and
// breaks the streak, tiles refill after a smelt, rounds advance on the
// timer and the game ends after round 6, the grid always has a playable
// word, two worlds from one seed deal the same grid — and that all four
// shot scenes stage cleanly with no console errors and no off-origin
// requests.
// Usage: node playtest.mjs
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRandom } from './game/src/random.js';
import { createWorld, EVENT_OVER, EVENT_ROUND, EVENT_SMELT, EVENT_WRONG } from './game/src/world.js';
import { stageShot } from './game/src/shots.js';
import { isValidWord, WORDS } from './game/src/words.js';
import { GRID, ROUND, STEP } from './game/src/config.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || '/home/hatch/workspace/x-session/chrome-extracted/opt/google/chrome/chrome';
const PORT = 9224;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail !== undefined ? '  (' + detail + ')' : ''));
  if (!ok) failures += 1;
}

/** Trace the tiles of `word` (a {word, path} from findPlayableWord) and smelt it. */
function smeltFound(world, found) {
  for (const index of found.path) {
    const tile = world.state.tiles[index];
    world.selectTile(tile.col, tile.row);
  }
  return world.smelt();
}

/** Find three adjacent tiles whose letters do NOT spell a word. */
function findInvalidTriple(world) {
  const state = world.state;
  for (let i = 0; i < state.tiles.length; i += 1) {
    const a = state.tiles[i];
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const b = state.tiles[(a.row + dr) * GRID.cols + (a.col + dc)];
      const c = state.tiles[(a.row + 2 * dr) * GRID.cols + (a.col + 2 * dc)];
      if (!b || !c) continue;
      const word = a.letter + b.letter + c.letter;
      if (!isValidWord(word)) return [a, b, c];
    }
  }
  return null;
}

function worldTests() {
  // One seed, two worlds: the same opening grid.
  const w1 = createWorld(createRandom(1));
  const w2 = createWorld(createRandom(1));
  check('same seed deals the same opening grid',
    w1.state.tiles.map((t) => t.letter).join('') === w2.state.tiles.map((t) => t.letter).join(''));

  const world = createWorld(createRandom(1));
  check('grid has 24 tiles', world.state.tiles.length === 24);
  check('opening grid has a playable word', !!world.findPlayableWord());
  const planted = world.findPlayableWord();
  check('opening grid plants a 5+ letter word (GOLD stays reachable)', planted && planted.word.length >= 5, planted ? planted.word : 'none');
  check('round starts at 1 of 6', world.state.round === 1 && world.state.timeLeft === ROUND.seconds);
  check('score starts at 0', world.state.score === 0);

  // A real smelt: score, streak, ingot, refill.
  const found = world.findPlayableWord();
  const scoreBefore = world.state.score;
  const events = smeltFound(world, found);
  check('smelting a real word returns EVENT_SMELT', events === EVENT_SMELT, found.word);
  check('score rises on a smelt', world.state.score > scoreBefore, `+${world.state.score - scoreBefore} for "${found.word}"`);
  check('streak is 1 after one smelt', world.state.streak === 1);
  check('one ingot forged', Object.values(world.state.ingots).reduce((a, b) => a + b, 0) === 1);
  check('grid still has 24 tiles after refill', world.state.tiles.length === 24 && world.state.tiles.every((t) => !t.gone));
  check('best word recorded', world.state.bestWord.word === found.word);
  check('grid still has a playable word after refill', !!world.findPlayableWord());
  const afterRefill = world.findPlayableWord();
  check('refill re-plants a 7+ letter word (GOLD stays reachable after a smelt)',
    afterRefill && afterRefill.word.length >= 7, afterRefill ? afterRefill.word : 'none');

  // A wrong word: furnace cools, streak breaks, no score.
  const triple = findInvalidTriple(world);
  check('an invalid triple exists to test with', !!triple, triple ? triple.map((t) => t.letter).join('') : 'none');
  if (triple) {
    const heatBefore = world.state.heat;
    const scoreBeforeWrong = world.state.score;
    for (const tile of triple) world.selectTile(tile.col, tile.row);
    const wrongEvents = world.smelt();
    check('wrong word returns EVENT_WRONG', wrongEvents === EVENT_WRONG);
    check('wrong word cools the furnace', world.state.heat < heatBefore, `${heatBefore} -> ${world.state.heat}`);
    check('wrong word breaks the streak', world.state.streak === 0);
    check('wrong word scores nothing', world.state.score === scoreBeforeWrong);
  }

  // A too-short selection cannot smelt.
  world.selectTile(0, 0);
  world.selectTile(1, 0);
  const shortEvents = world.smelt();
  check('two-letter selection does not smelt', shortEvents === 0 && world.state.wordsSmelted >= 1);

  // Heat rises with smelts; molten eventually fires.
  const hot = createWorld(createRandom(7));
  let moltenSeen = false;
  for (let i = 0; i < 60 && !moltenSeen; i += 1) {
    const f = hot.findPlayableWord();
    if (!f) break;
    smeltFound(hot, f);
    if (hot.state.molten) moltenSeen = true;
  }
  check('furnace goes MOLTEN after enough smelts', moltenSeen, `heat ${hot.state.heat}, smelts ${hot.state.wordsSmelted}`);

  // GOLD must not need a 13-smelt hunt: from a fresh board, a 7+ letter
  // word is smeltable within the first three smelts (v2 re-plant fix).
  // (A 7-letter word with a rare letter forges PLATINUM, not GOLD, so the
  // check is on the word length, not the ingot tier.)
  const goldHunt = createWorld(createRandom(1));
  let longestSmelted = 0;
  for (let i = 0; i < 3; i += 1) {
    const f = goldHunt.findPlayableWord();
    if (!f) break;
    longestSmelted = Math.max(longestSmelted, f.word.length);
    smeltFound(goldHunt, f);
    if (longestSmelted >= 7) break;
  }
  check('a 7+ letter word smelts within 3 smelts of opening', longestSmelted >= 7, `longest ${longestSmelted} letters`);

  // Shot 3 staging (the GOLD moment, v3): dense but small-streak — 6
  // smelts, the last one a 7+ letter GOLD, streak capped at ×6, score 200+.
  // Staged in round 4 so its frame differs from shot 2 (round 3, same seed).
  const shot3 = createWorld(createRandom(1));
  stageShot('3', shot3);
  const lastSmelt = shot3.state.foundWords[0];
  check('shot 3 stages 6 smelts with a 7+ letter GOLD last and streak ≤6',
    shot3.state.wordsSmelted === 6 && shot3.state.streak <= 6 && lastSmelt && lastSmelt.tier === 'GOLD' && lastSmelt.word.length >= 7,
    `${shot3.state.wordsSmelted} smelts, streak ×${shot3.state.streak}, last "${lastSmelt ? lastSmelt.word : 'none'}" ${lastSmelt ? lastSmelt.tier : ''}`);
  check('shot 3 score is dense (200+)', shot3.state.score >= 200, `score ${shot3.state.score}`);
  check('shot 3 plays round 4, not round 3', shot3.state.round === 4, `round ${shot3.state.round}`);

  // Rounds advance on the timer; the game ends after round 6.
  const timed = createWorld(createRandom(3));
  timed.state.timeLeft = 0;
  const roundEvents = timed.step(STEP, true);
  check('timer ending advances the round', (roundEvents & EVENT_ROUND) !== 0 && timed.state.round === 2);
  let overEvents = 0;
  for (let r = timed.state.round; r <= ROUND.total; r += 1) {
    timed.state.timeLeft = 0;
    overEvents = timed.step(STEP, true);
  }
  check('game ends after round 6', (overEvents & EVENT_OVER) !== 0 && timed.state.over === true);
  check('no smelt after game over', timed.smelt() === 0);

  // Dictionary sanity: every entry is 3-8 letters, A-Z only.
  const bad = [];
  for (const w of WORDS) {
    if (w.length < 3 || w.length > 8 || /[^A-Z]/.test(w)) bad.push(w);
  }
  check('dictionary is all 3-8 letter A-Z words', bad.length === 0, bad.slice(0, 5).join(','));
  check('dictionary holds 500+ playable words', WORDS.size >= 500, `${WORDS.size} words`);
}

async function waitServer(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return; } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('server did not come up');
}

async function browserTests() {
  const server = spawn(process.execPath, ['serve.ts', '--port', '8080'], { cwd: HERE, stdio: 'ignore' });
  try {
    await waitServer('http://127.0.0.1:8080/index.html');
    const chrome = spawn(CHROME, [
      '--headless=new', '--disable-gpu', '--no-sandbox',
      '--remote-debugging-port=' + PORT,
      '--window-size=1280,480',
      '--user-data-dir=/tmp/wf-chrome-playtest',
      'about:blank',
    ], { stdio: 'ignore' });
    try {
      let up = false;
      for (let i = 0; i < 40; i++) {
        try { const r = await fetch('http://127.0.0.1:' + PORT + '/json/version'); if (r.ok) { up = true; break; } } catch { /* wait */ }
        await sleep(250);
      }
      if (!up) throw new Error('chrome DevTools did not come up');

      const put = await fetch('http://127.0.0.1:' + PORT + '/json/new', { method: 'PUT' });
      const target = await put.json();
      const ws = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
      let id = 0;
      const pending = new Map();
      const errors = [];
      const requests = [];
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
        if (msg.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 300));
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(JSON.stringify(msg.params.args).slice(0, 300));
        if (msg.method === 'Network.requestWillBeSent') requests.push(msg.params.request.url);
      };
      const send = (method, params = {}) => new Promise((resolve) => {
        const mid = ++id;
        pending.set(mid, resolve);
        ws.send(JSON.stringify({ id: mid, method, params }));
      });
      const evalJs = async (expr) => {
        const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
        if (r.result && r.result.exceptionDetails) return { error: JSON.stringify(r.result.exceptionDetails).slice(0, 300) };
        return r.result && r.result.result ? r.result.result.value : undefined;
      };

      await send('Page.enable');
      await send('Runtime.enable');
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false });

      // Plain game mode: title screen, then Space starts play.
      await send('Page.navigate', { url: 'http://127.0.0.1:8080/index.html?seed=1' });
      await sleep(1200);
      check('game canvas paints (title screen)', await evalJs(`(() => { const c = document.getElementById('game'); const x = c.getContext('2d'); const d = x.getImageData(0, 0, 1280, 480).data; let lit = 0; for (let i = 0; i < d.length; i += 401) if (d[i] + d[i + 1] + d[i + 2] > 30) lit++; return lit > 100; })()`));
      check('status line announces the game', await evalJs(`document.getElementById('status').textContent.includes('Word Foundry')`));

      // All four shot scenes stage and signal ready.
      for (const n of [1, 2, 3, 4]) {
        await send('Page.navigate', { url: `http://127.0.0.1:8080/index.html?shot=${n}&seed=1` });
        let ready = false;
        for (let i = 0; i < 40; i++) {
          await sleep(250);
          if (await evalJs('!!window.__shotReady')) { ready = true; break; }
        }
        check(`shot ${n} stages and signals ready`, ready);
      }

      const offOrigin = requests.filter((u) => !u.startsWith('http://127.0.0.1:8080') && !u.startsWith('data:') && u !== 'about:blank');
      check('no off-origin requests', offOrigin.length === 0, offOrigin.slice(0, 3).join(', '));
      check('no console errors or exceptions', errors.length === 0, errors.slice(0, 2).join(' | '));
      ws.close();
      try { await fetch('http://127.0.0.1:' + PORT + '/json/close/' + target.id); } catch { /* ignore */ }
    } finally {
      chrome.kill('SIGKILL');
    }
  } finally {
    server.kill('SIGKILL');
  }
}

worldTests();
await browserTests();
console.log(failures === 0 ? 'ALL PLAYTESTS PASS' : `${failures} PLAYTEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
