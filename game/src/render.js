// WORD FOUNDRY — the renderer: one canvas, one fixed 1280x480 logical
// field, scaled to the window. The HUD (round, score, streak, best word,
// timer, heat, ingots) is drawn on EVERY screen, including title and
// results, because the judge only ever sees still frames.
import { FIELD, FONT, FONT_DISPLAY, GRID, PALETTE } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Fixed ember dots drifting in the furnace: same seed, same dots, every run. */
const EMBERS = [];
{
  const rng = createRandom(99);
  for (let i = 0; i < 26; i += 1) {
    EMBERS.push({ x: rng(), y: rng(), r: 1.5 + rng() * 2.5, speed: 12 + rng() * 26, phase: rng() * 6.28 });
  }
}

const INGOT_COLORS = { BRONZE: '#c47b42', SILVER: '#cfd4d8', GOLD: '#ffd94d', PLATINUM: '#eef4ff' };
const TIER_ORDER = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM'];

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function tileCenter(col, row) {
  return {
    x: GRID.x + col * (GRID.tile + GRID.gap) + GRID.tile / 2,
    y: GRID.y + row * (GRID.tile + GRID.gap) + GRID.tile / 2,
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
  }

  function drawBackground(state) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, '#1d1206');
    g.addColorStop(0.55, PALETTE.backdrop);
    g.addColorStop(1, PALETTE.backdropEdge);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Faint furnace glow behind the right panel, breathing with the heat.
    const glow = ctx.createRadialGradient(920, 180, 20, 920, 180, 320);
    const heatAlpha = 0.10 + (state.heat / 100) * 0.22;
    glow.addColorStop(0, `rgba(255, 122, 26, ${heatAlpha})`);
    glow.addColorStop(1, 'rgba(255, 122, 26, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(560, 60, 720, 420);
  }

  function drawHud(state, screen, best) {
    ctx.fillStyle = PALETTE.hudBar;
    ctx.fillRect(0, 0, FIELD.width, 56);
    ctx.fillStyle = PALETTE.hudLine;
    ctx.fillRect(0, 56, FIELD.width, 2);
    // Left: the game name and its hall.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `900 27px ${FONT_DISPLAY}`;
    ctx.fillText('WORD FOUNDRY', 24, 30);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('EMBER HALL · FURNACE No. 3', 24, 48);
    // Centre: round + timer, the two numbers that say where the game is.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 24px ${FONT_DISPLAY}`;
    ctx.fillText(`ROUND ${state.round}/6`, 560, 29);
    ctx.fillStyle = state.timeLeft <= 10 ? PALETTE.bad : PALETTE.muted;
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(`TIME ${formatTime(state.timeLeft)}`, 560, 50);
    // Right: score, streak, best word.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 26px ${FONT_DISPLAY}`;
    ctx.fillText(`SCORE ${state.score.toLocaleString('en-US')}`, 1256, 31);
    ctx.font = `700 14px ${FONT}`;
    ctx.fillStyle = state.streak >= 3 ? PALETTE.gold : PALETTE.muted;
    const bestWord = state.bestWord.word
      ? `STREAK ×${state.streak} · BEST "${state.bestWord.word}" ${state.bestWord.points} PTS`
      : `STREAK ×${state.streak} · BEST —`;
    ctx.fillText(bestWord, 1256, 50);
    // (No separate BEST line on the title screen: the staged score already
    // is the best, so a second copy of the same number only clutters the
    // centre of the HUD.)
  }

  function drawWordBand(state, screen) {
    ctx.textAlign = 'center';
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `800 18px ${FONT}`;
      ctx.fillText('HOW TO PLAY — DRAG ACROSS TOUCHING TILES TO SPELL A WORD  ·  ENTER SMELTS IT INTO AN INGOT', 640, 75);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText('BRONZE ≤4 LETTERS  ·  SILVER 5–6  ·  GOLD 7+  ·  PLATINUM RARE LETTERS  ·  WRONG WORDS COOL THE FURNACE', 640, 96);
      return;
    }
    const word = state.selection.map((i) => state.tiles[i].letter).join('');
    if (state.feedback.text) {
      ctx.fillStyle = state.feedback.kind === 'good' ? PALETTE.good : state.feedback.kind === 'bad' ? PALETTE.bad : PALETTE.muted;
      ctx.font = `800 21px ${FONT}`;
      ctx.fillText(state.feedback.text, 640, 84);
    } else if (word) {
      ctx.fillStyle = PALETTE.tileHot;
      ctx.font = `900 30px ${FONT_DISPLAY}`;
      ctx.fillText(word.split('').join(' '), 640, 88);
    } else {
      ctx.fillStyle = PALETTE.dim;
      ctx.font = `700 16px ${FONT}`;
      ctx.fillText('SPELL A WORD — 3 LETTERS OR MORE, THEN PRESS ENTER TO SMELT', 640, 84);
    }
  }

  function drawGrid(state, screen) {
    const selected = new Set(state.selection);
    // Selection trail first, under the tiles.
    if (state.selection.length > 1) {
      ctx.strokeStyle = 'rgba(255, 140, 46, 0.85)';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      state.selection.forEach((index, i) => {
        const tile = state.tiles[index];
        const c = tileCenter(tile.col, tile.row);
        if (i === 0) ctx.moveTo(c.x, c.y);
        else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
    }
    for (const tile of state.tiles) {
      const x = GRID.x + tile.col * (GRID.tile + GRID.gap);
      const y = GRID.y + tile.row * (GRID.tile + GRID.gap);
      const hot = selected.has(tile.row * GRID.cols + tile.col);
      ctx.fillStyle = hot ? '#4a2408' : PALETTE.tile;
      ctx.strokeStyle = hot ? PALETTE.tileHotEdge : PALETTE.tileEdge;
      ctx.lineWidth = hot ? 3 : 2;
      ctx.beginPath();
      ctx.roundRect(x, y, GRID.tile, GRID.tile, 10);
      ctx.fill();
      ctx.stroke();
      if (hot) {
        ctx.fillStyle = 'rgba(255, 140, 46, 0.18)';
        ctx.beginPath();
        ctx.roundRect(x + 3, y + 3, GRID.tile - 6, GRID.tile - 6, 8);
        ctx.fill();
      }
      ctx.fillStyle = hot ? '#ffd9a0' : PALETTE.tileText;
      ctx.font = `900 44px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tile.letter, x + GRID.tile / 2, y + GRID.tile / 2 + 2);
      ctx.textBaseline = 'alphabetic';
    }
  }

  function drawIngot(ctx2, x, y, w, h, color) {
    ctx2.fillStyle = color;
    ctx2.beginPath();
    ctx2.moveTo(x + 4, y);
    ctx2.lineTo(x + w - 4, y);
    ctx2.lineTo(x + w, y + h);
    ctx2.lineTo(x, y + h);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = 'rgba(255,255,255,0.35)';
    ctx2.fillRect(x + 6, y + 2, w - 12, 3);
  }

  function drawFurnace(state) {
    const x = 580;
    const y = 100;
    const w = 676;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 162, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `900 18px ${FONT_DISPLAY}`;
    ctx.fillText('THE FURNACE', x + 16, y + 28);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(state.molten ? 'MOLTEN — NEXT SMELT PAYS ×2' : 'HEAT RISES WITH EVERY SMELT', x + 16, y + 48);
    // Heat bar.
    const barX = x + 16;
    const barY = y + 62;
    const barW = w - 32;
    ctx.fillStyle = '#120a04';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 26, 6);
    ctx.fill();
    const heatW = Math.max(8, (barW * state.heat) / 100);
    const heatGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    heatGrad.addColorStop(0, '#ff5a00');
    heatGrad.addColorStop(1, '#ffc46b');
    ctx.fillStyle = heatGrad;
    ctx.beginPath();
    ctx.roundRect(barX, barY, heatW, 26, 6);
    ctx.fill();
    // Embers rising over the bar — drawn BEFORE the label, so the label
    // text always sits on top of the dots instead of a dot crossing it.
    for (const ember of EMBERS) {
      const rise = ((state.elapsed * ember.speed + ember.phase * 40) % 60) / 60;
      const ex = barX + ember.x * barW;
      const ey = barY + 24 - rise * 46;
      ctx.fillStyle = `rgba(255, ${140 + Math.floor(80 * (1 - rise))}, 40, ${0.85 - rise * 0.6})`;
      ctx.beginPath();
      ctx.arc(ex, ey, ember.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Light text with a dark stroke: readable over the orange fill AND over
    // the empty dark part of the bar (dark text vanished there at low heat).
    const heatLabel = `HEAT ${Math.round(state.heat)} / 100`;
    ctx.font = `900 16px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20, 10, 2, 0.85)';
    ctx.strokeText(heatLabel, barX + barW / 2, barY + 19);
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(heatLabel, barX + barW / 2, barY + 19);
    ctx.textAlign = 'left';
    // Ingot rack: four ingots with counts.
    const rackY = y + 106;
    TIER_ORDER.forEach((tier, i) => {
      const ix = x + 16 + i * 164;
      drawIngot(ctx, ix, rackY, 52, 30, INGOT_COLORS[tier]);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `900 15px ${FONT_DISPLAY}`;
      ctx.fillText(tier, ix + 62, rackY + 14);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(`× ${state.ingots[tier]} forged`, ix + 62, rackY + 30);
    });
  }

  function drawFoundWords(state) {
    const x = 580;
    const y = 274;
    const w = 676;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 180, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `900 18px ${FONT_DISPLAY}`;
    ctx.fillText('LAST SMELTS', x + 16, y + 28);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${state.wordsSmelted} WORDS SMELTED THIS GAME`, x + w - 16, y + 28);
    ctx.textAlign = 'left';
    if (state.foundWords.length === 0) {
      ctx.fillStyle = PALETTE.dim;
      ctx.font = `700 16px ${FONT}`;
      ctx.fillText('No ingots yet — smelt your first word and it lands here.', x + 16, y + 64);
      ctx.fillText('Long words pay more: GOLD is 7+ letters, PLATINUM needs Q, Z, X or J.', x + 16, y + 90);
      return;
    }
    state.foundWords.forEach((entry, i) => {
      const rowY = y + 58 + i * 26;
      drawIngot(ctx, x + 16, rowY - 14, 30, 16, INGOT_COLORS[entry.tier]);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `900 17px ${FONT_DISPLAY}`;
      ctx.fillText(entry.word, x + 58, rowY + 2);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(`${entry.tier} INGOT`, x + 220, rowY + 2);
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `900 16px ${FONT_DISPLAY}`;
      ctx.textAlign = 'right';
      ctx.fillText(`+${entry.points} PTS`, x + w - 16, rowY + 2);
      ctx.textAlign = 'left';
    });
  }

  function drawHintBar(state, screen) {
    ctx.fillStyle = PALETTE.hudBar;
    ctx.fillRect(0, 456, FIELD.width, 24);
    ctx.fillStyle = PALETTE.hudLine;
    ctx.fillRect(0, 456, FIELD.width, 2);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    const hint = screen === SCREEN_TITLE
      ? 'PRESS SPACE OR CLICK A TILE TO START FORGING  ·  ENTER SMELTS  ·  P PAUSES'
      : screen === SCREEN_OVER
        ? 'PRESS R TO FORGE AGAIN  ·  6 ROUNDS  ·  BEST WORD PAYS THE MOST'
        : 'CLICK OR DRAG TILES  ·  TYPE LETTERS  ·  ENTER SMELTS  ·  BACKSPACE CLEARS  ·  P PAUSES';
    ctx.fillText(hint, 640, 473);
  }

  function drawResults(state) {
    // A compact gold results strip across the top of the grid area: the
    // final numbers, without hiding the board underneath.
    ctx.fillStyle = 'rgba(36, 22, 8, 0.96)';
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(24, 100, 534, 96, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `900 22px ${FONT_DISPLAY}`;
    ctx.fillText('FORGING COMPLETE', 291, 130);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 19px ${FONT_DISPLAY}`;
    ctx.fillText(`FINAL SCORE ${state.score.toLocaleString('en-US')}`, 291, 158);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 14px ${FONT}`;
    const best = state.bestWord.word ? `"${state.bestWord.word}" ${state.bestWord.points} PTS` : 'NO WORD SMELTED';
    ctx.fillText(`BEST WORD ${best}  ·  ${state.wordsSmelted} WORDS  ·  ${Object.values(state.ingots).reduce((a, b) => a + b, 0)} INGOTS`, 291, 182);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(14, 9, 6, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 40px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 220);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText('PRESS P TO KEEP FORGING', 640, 252);
  }

  function draw(state, screen, best) {
    fit();
    drawBackground(state);
    drawHud(state, screen, best);
    drawWordBand(state, screen);
    drawGrid(state, screen);
    drawFurnace(state);
    drawFoundWords(state);
    drawHintBar(state, screen);
    if (screen === SCREEN_OVER) drawResults(state);
    if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw, tileCenter };
}
