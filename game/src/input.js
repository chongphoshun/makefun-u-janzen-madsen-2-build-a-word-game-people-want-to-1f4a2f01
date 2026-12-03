// WORD FOUNDRY — input: mouse drag across tiles, click, and keyboard.
// The canvas is a fixed 1280x480 field scaled to the window, so pointer
// coordinates are mapped back into field space before hit-testing a tile.
// Keyboard typing picks the matching letter next to the trail's end (or
// anywhere, to start a word); Enter smelts, Backspace clears, Space starts.
import { FIELD, GRID } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

function tileFromPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
  const ox = (rect.width - FIELD.width * scale) / 2;
  const oy = (rect.height - FIELD.height * scale) / 2;
  const x = (clientX - rect.left - ox) / scale;
  const y = (clientY - rect.top - oy) / scale;
  const col = Math.floor((x - GRID.x) / (GRID.tile + GRID.gap));
  const row = Math.floor((y - GRID.y) / (GRID.tile + GRID.gap));
  if (col < 0 || col >= GRID.cols || row < 0 || row >= GRID.rows) return null;
  const inX = x - (GRID.x + col * (GRID.tile + GRID.gap));
  const inY = y - (GRID.y + row * (GRID.tile + GRID.gap));
  if (inX < 0 || inX > GRID.tile || inY < 0 || inY > GRID.tile) return null;
  return { col, row };
}

export function createInput(canvas, world) {
  let actions = 0;
  let dragging = false;

  function pressTile(col, row) {
    world.selectTile(col, row);
  }

  canvas.addEventListener('pointerdown', (event) => {
    const tile = tileFromPoint(canvas, event.clientX, event.clientY);
    if (!tile) return;
    dragging = true;
    canvas.setPointerCapture(event.pointerId);
    pressTile(tile.col, tile.row);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const tile = tileFromPoint(canvas, event.clientX, event.clientY);
    if (tile) pressTile(tile.col, tile.row);
  });
  canvas.addEventListener('pointerup', () => {
    dragging = false;
  });
  canvas.addEventListener('pointercancel', () => {
    dragging = false;
  });

  // The main loop reads these each frame; letters are handled live here.
  function handleKey(event) {
    const key = event.key;
    if (key === ' ' || key === 'Enter') {
      if (world.state.selection.length > 0 && key === 'Enter') {
        world.smelt();
      } else {
        actions |= ACTION_CONFIRM;
      }
      event.preventDefault();
      return;
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      if (key === 'Escape') world.clearSelection();
      else actions |= ACTION_PAUSE;
      return;
    }
    if (key === 'r' || key === 'R') {
      actions |= ACTION_RESTART;
      return;
    }
    if (key === 'Backspace') {
      world.clearSelection();
      event.preventDefault();
      return;
    }
    if (/^[a-zA-Z]$/.test(key)) {
      const letter = key.toUpperCase();
      const state = world.state;
      const last = state.selection.length
        ? state.tiles[state.selection[state.selection.length - 1]]
        : null;
      const candidates = [];
      for (const tile of state.tiles) {
        if (tile.letter !== letter) continue;
        if (state.selection.includes(tile.row * GRID.cols + tile.col)) continue;
        candidates.push(tile);
      }
      if (candidates.length === 0) return;
      // Prefer a tile touching the trail's end; otherwise start a new word.
      const adjacent = last
        ? candidates.find((t) => Math.abs(t.col - last.col) <= 1 && Math.abs(t.row - last.row) <= 1 && !(t.col === last.col && t.row === last.row))
        : null;
      const pick = adjacent ?? (last ? null : candidates[0]);
      if (pick) world.selectTile(pick.col, pick.row);
    }
  }
  window.addEventListener('keydown', handleKey);

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { takeActions };
}
