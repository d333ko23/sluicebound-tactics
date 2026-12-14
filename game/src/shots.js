// Screenshot scenes (?shot=cover|move|flood|final). Each stages a real mid-game
// state through the engine — units moved, damaged and marked by the same rules the
// player uses — so the frame is exactly what a hard round of SLUICEBOUND looks like:
// grid, move/range overlay, turn-order ribbon, telegraphed intent, flooding forecast.
import { startMap, damage, refreshIntents, log } from './engine.js';

function putActive(state, defId, abilityIdx) {
  const u = state.units.find((x) => x.defId === defId);
  state.order = [u.id, ...state.order.filter((id) => id !== u.id)];
  state.turnIdx = 0;
  u.ap = 2;
  state.selectedAbility = abilityIdx;
  return u;
}
function place(state, defId, x, y, hp) {
  const u = state.units.find((v) => v.defId === defId && v.alive);
  if (u) { u.x = x; u.y = y; if (hp != null) u.hp = hp; }
  return u;
}
function placeKind(state, kind, n, x, y, hp) {
  const u = state.units.filter((v) => v.defId === kind)[n];
  if (u) { u.x = x; u.y = y; if (hp != null) u.hp = hp; }
  return u;
}

export function stageShot(name, campaign) {
  const ui = { screen: 'play', mode: 'ability', hover: null, hoverTarget: null, inspect: null, help: false };
  if (name === 'move') {
    const state = startMap(campaign, 0);
    state.round = 3; state.water = 1;
    placeKind(state, 'hound', 0, 4, 2, 5);
    placeKind(state, 'hound', 1, 4, 5, 7);
    placeKind(state, 'hound', 2, 5, 3, 4);
    place(state, 'stalker', 3, 3, 6);
    const sef = putActive(state, 'lantern', 0);
    sef.x = 7; sef.y = 3;
    ui.mode = 'move';
    ui.hover = { x: 5, y: 2 };
    ui.inspect = sef;
    log(state, 'Sef reads the forecast: low banks flood next round.', 'tide');
    refreshIntents(state);
    return { state, ui };
  }
  if (name === 'flood') {
    const state = startMap(campaign, 3);
    state.round = 3; state.water = 2;
    placeKind(state, 'eel', 0, 5, 2, 6);
    placeKind(state, 'eel', 1, 5, 3, 8);
    placeKind(state, 'hound', 0, 4, 2, 5);
    placeKind(state, 'hound', 1, 4, 5, 7);
    place(state, 'brute', 3, 3, 11);
    const sef = putActive(state, 'lantern', 0);
    sef.x = 8; sef.y = 2;
    const eel = state.units.filter((v) => v.defId === 'eel')[0];
    ui.hover = { x: eel.x, y: eel.y };
    ui.hoverTarget = { x: eel.x, y: eel.y, unit: eel };
    ui.inspect = sef;
    log(state, '⚡ Flare will arc through the floodwater into the hound.', 'good');
    refreshIntents(state);
    return { state, ui };
  }
  if (name === 'final') {
    const state = startMap(campaign, 4);
    state.round = 4; state.water = 2; state.gateHp = 11; state.score = 1450;
    place(state, 'leviathan', 6, 3, 19);
    placeKind(state, 'eel', 0, 5, 1, 5);
    placeKind(state, 'eel', 1, 5, 5, 8);
    placeKind(state, 'hound', 0, 4, 2, 3);
    placeKind(state, 'hound', 1, 4, 5, 7);
    const mara = putActive(state, 'warden', 2);
    mara.x = 8; mara.y = 3; mara.hp = 12; mara.shield = 3;
    const boss = state.units.find((v) => v.defId === 'leviathan');
    boss.mark = 2;
    ui.hover = { x: boss.x, y: boss.y };
    ui.hoverTarget = { x: boss.x, y: boss.y, unit: boss };
    ui.inspect = mara;
    log(state, 'The Leviathan is marked. Anchor Throw drags it off the gate line.', 'act');
    refreshIntents(state);
    return { state, ui };
  }
  // cover: map 3, the brute closing on the gate, tide rising, anchor preview up.
  const state = startMap(campaign, 2);
  state.round = 3; state.water = 2; state.score = 620;
  place(state, 'brute', 5, 3, 9);
  placeKind(state, 'hound', 0, 4, 1, 4);
  placeKind(state, 'hound', 1, 4, 5, 7);
  place(state, 'eel', 5, 5, 6);
  place(state, 'stalker', 3, 6, 6);
  const mara = putActive(state, 'warden', 2);
  mara.x = 7; mara.y = 3; mara.hp = 13; mara.shield = 3;
  const brute = state.units.find((v) => v.defId === 'brute');
  damage(state, brute, 0, 'ability'); // flash + fx through the real damage path
  brute.flash = 0; state.fx = [];
  ui.hover = { x: brute.x, y: brute.y };
  ui.hoverTarget = { x: brute.x, y: brute.y, unit: brute };
  ui.inspect = mara;
  log(state, '⚠ The brute wants the gate. Drag it into the deep canal.', 'bad');
  refreshIntents(state);
  return { state, ui };
}
