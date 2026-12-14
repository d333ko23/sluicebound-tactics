// SLUICEBOUND entry point: canvas, mouse + keyboard input, enemy turn pacing,
// campaign flow across the 5 maps, tiny synth sound. No network, no assets.
import { GRID_W, GRID_H, MAPS } from './data.js';
import {
  newCampaign, startMap, activeUnit, abilityOf, validTargets, useAbility,
  moveUnit, endTurn, beastTurn, unitAt, refreshIntents,
} from './engine.js';
import { draw, BOARD, abilityButtons, W, H } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;

const params = new URLSearchParams(location.search);
const campaign = newCampaign();
let state;
let ui = { screen: 'title', mode: 'move', hover: null, hoverTarget: null, inspect: null, help: false };
let busy = false;
let muted = false;
let audio = null;

if (params.has('shot')) {
  const staged = stageShot(params.get('shot'), campaign);
  state = staged.state; ui = staged.ui;
} else {
  state = startMap(campaign, 0);
}

function beep(freq, dur, type) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type || 'sine'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    osc.connect(gain).connect(audio.destination);
    osc.start(); osc.stop(audio.currentTime + dur);
  } catch { /* sound is optional */ }
}

function syncUi() {
  const u = activeUnit(state);
  ui.inspect = u;
  ui.hoverTarget = null;
  if (u && u.kind === 'keeper' && ui.mode === 'ability' && ui.hover) {
    const ab = abilityOf(u, state.selectedAbility);
    ui.hoverTarget = validTargets(state, u, ab)
      .find((t) => t.x === ui.hover.x && t.y === ui.hover.y) || null;
  }
  document.getElementById('status').textContent =
    state.map.name + ', round ' + state.round + ', tide ' + state.water +
    ', gate ' + state.gateHp + '/' + state.gateMax +
    (u ? ', ' + u.name + ' to act, ' + u.ap + ' AP' : '');
}

// After any player action: if AP is spent, advance; pace beast turns one by one.
function advance() {
  if (state.phase !== 'play' || busy) { syncUi(); return; }
  const u = activeUnit(state);
  if (!u) { endTurn(state); advance(); return; }
  if (u.kind === 'keeper') {
    if (u.ap <= 0) { endTurn(state); advance(); return; }
    ui.mode = 'move';
    syncUi();
    return;
  }
  busy = true;
  setTimeout(() => {
    beastTurn(state, u);
    beep(140, 0.18, 'sawtooth');
    endTurn(state);
    busy = false;
    advance();
  }, 620);
}

function playerEndTurn() {
  const u = activeUnit(state);
  if (!u || u.kind !== 'keeper' || busy || state.phase !== 'play') return;
  endTurn(state);
  beep(330, 0.12);
  advance();
}

function clickTile(x, y) {
  if (ui.screen === 'title') { ui.screen = 'play'; return; }
  if (state.phase !== 'play' || busy) return;
  const u = activeUnit(state);
  if (!u || u.kind !== 'keeper') return;
  ui.hover = { x, y };
  if (ui.mode === 'ability') {
    const ab = abilityOf(u, state.selectedAbility);
    const target = validTargets(state, u, ab).find((t) => t.x === x && t.y === y);
    if (target && useAbility(state, u, ab, target)) {
      beep(ab.tide ? 90 : 520, 0.16, ab.tide ? 'sine' : 'triangle');
      ui.mode = 'move';
      advance();
      return;
    }
  }
  if (moveUnit(state, u, x, y)) { beep(240, 0.1); advance(); return; }
  // Clicking a beast with no ability armed selects the basic attack on it.
  const clicked = unitAt(state, x, y);
  if (clicked && clicked.kind === 'beast') {
    state.selectedAbility = 0; ui.mode = 'ability'; syncUi();
  }
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * W / rect.width,
    y: (event.clientY - rect.top) * H / rect.height,
  };
}

canvas.addEventListener('mousemove', (event) => {
  const p = canvasPos(event);
  const tx = Math.floor((p.x - BOARD.x) / BOARD.tile);
  const ty = Math.floor((p.y - BOARD.y) / BOARD.tile);
  ui.hover = tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H ? { x: tx, y: ty } : null;
  syncUi();
});

canvas.addEventListener('click', (event) => {
  const p = canvasPos(event);
  if (ui.screen === 'title') { ui.screen = 'play'; beep(440, 0.15); return; }
  if (state.phase !== 'play') { nextScreen(); return; }
  for (const b of abilityButtons(state)) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      if (b.idx === -1) playerEndTurn();
      else {
        state.selectedAbility = b.idx;
        ui.mode = 'ability';
        const u = activeUnit(state);
        const ab = abilityOf(u, b.idx);
        if (ab.target === 'self') clickTile(u.x, u.y);
        else syncUi();
      }
      return;
    }
  }
  const tx = Math.floor((p.x - BOARD.x) / BOARD.tile);
  const ty = Math.floor((p.y - BOARD.y) / BOARD.tile);
  if (tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H) clickTile(tx, ty);
});

function nextScreen() {
  if (state.phase === 'cleared') {
    campaign.keeperHp = state.units.filter((u) => u.kind === 'keeper').map((u) => u.hp);
    campaign.score = state.score;
    campaign.mapIndex = state.mapIndex + 1;
    state = startMap(campaign, campaign.mapIndex);
  } else if (state.phase === 'won') {
    campaign.keeperHp = null; campaign.score = 0; campaign.mapIndex = 0;
    state = startMap(campaign, 0);
  } else if (state.phase === 'lost') {
    state = startMap(campaign, state.mapIndex);
  }
  ui.mode = 'move'; ui.screen = 'play';
  advance();
}

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'h') { ui.help = !ui.help; return; }
  if (k === 'm') { muted = !muted; return; }
  if (ui.screen === 'title') { if (k === 'enter' || k === ' ') { ui.screen = 'play'; } return; }
  if (state.phase !== 'play') { if (k === 'enter' || k === ' ') nextScreen(); return; }
  if (k === ' ' || k === 'enter' && !ui.hover) { event.preventDefault(); playerEndTurn(); return; }
  if (k === 'r') { state = startMap(campaign, state.mapIndex); ui.mode = 'move'; advance(); return; }
  if (['1', '2', '3'].includes(k)) {
    state.selectedAbility = Number(k) - 1;
    ui.mode = 'ability';
    const u = activeUnit(state);
    if (u && abilityOf(u, state.selectedAbility).target === 'self') clickTile(u.x, u.y);
    else syncUi();
    return;
  }
  if (k === 'escape') { ui.mode = 'move'; syncUi(); return; }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    event.preventDefault();
    const cur = ui.hover || { x: 5, y: 4 };
    ui.hover = {
      x: Math.max(0, Math.min(GRID_W - 1, cur.x + dirs[k][0])),
      y: Math.max(0, Math.min(GRID_H - 1, cur.y + dirs[k][1])),
    };
    syncUi();
    return;
  }
  if (k === 'enter' && ui.hover) clickTile(ui.hover.x, ui.hover.y);
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const fx of state.fx) fx.t += dt * 1.4;
  state.fx = state.fx.filter((fx) => fx.t < 1);
  for (const u of state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 2);
  draw(ctx, state, ui, now / 1000);
  requestAnimationFrame(frame);
}
syncUi();
requestAnimationFrame(frame);
void MAPS; void refreshIntents;
