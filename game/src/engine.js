// SLUICEBOUND engine: pure state transitions, no rendering. The renderer and the
// screenshot staging both drive this same code, so every frame shown is a real game.
// Turn order is individual initiative; the tide table floods the grid round by round.
import { GRID_W, GRID_H, TERRAIN, KEEPERS, BEASTS, MAPS } from './data.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;

let nextId = 1;
function makeUnit(kind, def, x, y) {
  return {
    id: nextId++, kind, defId: def.id || kind, name: def.name, short: def.short || def.name,
    x, y, hp: def.hp, maxHp: def.hp, mov: def.mov, spd: def.spd, color: def.color,
    dark: def.dark || '#333', glyph: def.glyph, swim: !!def.swim, boss: !!def.boss,
    shield: 0, mark: 0, slow: 0, ap: 0, cds: {}, alive: true, flash: 0, intent: null,
  };
}

export function newCampaign() {
  return { mapIndex: 0, score: 0, keeperHp: null, state: null };
}

export function startMap(campaign, mapIndex) {
  const map = MAPS[mapIndex];
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const ch = map.rows[y][x];
    tiles.push({ x, y, ch, elev: TERRAIN[ch].elev, raised: 0 });
  }
  const keepers = KEEPERS.map((def, i) => {
    const u = makeUnit('keeper', def, map.keepers[i][0], map.keepers[i][1]);
    if (campaign.keeperHp && campaign.keeperHp[i] != null) {
      u.hp = Math.min(u.maxHp, Math.max(1, Math.round(campaign.keeperHp[i] + u.maxHp * 0.4)));
    }
    return u;
  });
  const beasts = map.beasts.map(([kind, x, y]) => makeUnit('beast', { ...BEASTS[kind], id: kind }, x, y));
  const state = {
    map, mapIndex, tiles, units: [...keepers, ...beasts],
    gateHp: map.gateHp, gateMax: map.gateHp, round: 1, water: map.tide[0],
    order: [], turnIdx: 0, phase: 'play', log: [], fx: [], score: campaign.score,
    selectedAbility: 0, hover: null, banner: null, kills: 0,
  };
  log(state, map.name + ' — ' + map.intro);
  beginRound(state);
  campaign.state = state;
  return state;
}

export function log(state, text, cls) {
  state.log.push({ text, cls: cls || '' });
  if (state.log.length > 40) state.log.shift();
}

export const tileAt = (state, x, y) => state.tiles[y * GRID_W + x];
export const elevOf = (t) => t.elev + t.raised;
export const isDeep = (t) => !!TERRAIN[t.ch].deep;
export const isBlocked = (t) => !!TERRAIN[t.ch].block || !!TERRAIN[t.ch].gate;
export const isFlooded = (state, t) => !isDeep(t) && elevOf(t) < state.water;
export const floodsNext = (state, t) => {
  const next = state.map.tide[Math.min(state.round, state.map.tide.length - 1)];
  return !isDeep(t) && elevOf(t) >= state.water && elevOf(t) < next;
};
export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y);
export const activeUnit = (state) => state.units.find((u) => u.id === state.order[state.turnIdx]);
export const keepersAlive = (state) => state.units.filter((u) => u.kind === 'keeper' && u.alive);
export const beastsAlive = (state) => state.units.filter((u) => u.kind === 'beast' && u.alive);

export function gateTiles(state) {
  return state.tiles.filter((t) => TERRAIN[t.ch].gate);
}

function beginRound(state) {
  state.water = state.map.tide[Math.min(state.round - 1, state.map.tide.length - 1)];
  state.order = state.units.filter((u) => u.alive)
    .sort((a, b) => b.spd - a.spd || a.id - b.id).map((u) => u.id);
  state.turnIdx = 0;
  log(state, '— Round ' + state.round + ' · tide ' + state.water +
    (state.round < state.map.tide.length ? ' (next ' + state.map.tide[state.round] + ')' : ' (peak)') + ' —', 'round');
  refreshIntents(state);
  startTurn(state);
}

function startTurn(state) {
  const u = activeUnit(state);
  if (!u) return;
  u.ap = 2;
  state.selectedAbility = 0;
  for (const k in u.cds) if (u.cds[k] > 0) u.cds[k]--;
  const t = tileAt(state, u.x, u.y);
  if (isFlooded(state, t) && !u.swim) {
    damage(state, u, 1, 'floodwater');
    log(state, u.short + ' stands in floodwater: -1 HP.', 'bad');
  }
  refreshIntents(state);
  checkEnd(state);
}

export function endTurn(state) {
  if (state.phase !== 'play') return;
  const u = activeUnit(state);
  if (u) { u.ap = 0; if (u.slow > 0) u.slow--; }
  do {
    state.turnIdx++;
    if (state.turnIdx >= state.order.length) {
      state.round++;
      beginRound(state);
      return;
    }
  } while (!activeUnit(state) || !activeUnit(state).alive);
  startTurn(state);
}

// Movement: Dijkstra over tile costs. Flooded +1, reed +1, deep impassable unless swim.
export function moveRange(state, unit) {
  const budget = Math.max(1, unit.mov - (unit.slow > 0 ? 2 : 0));
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = queue.shift();
    if (c > cost.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inGrid(nx, ny)) continue;
      const t = tileAt(state, nx, ny);
      if (isBlocked(t)) continue;
      if (isDeep(t) && !unit.swim) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.id !== unit.id) continue;
      let step = 1;
      if (isFlooded(state, t) && !unit.swim) step += 1;
      if (TERRAIN[t.ch].cover) step += 1;
      const nc = c + step;
      if (nc <= budget && (cost.get(key(nx, ny)) === undefined || nc < cost.get(key(nx, ny)))) {
        cost.set(key(nx, ny), nc);
        prev.set(key(nx, ny), key(x, y));
        queue.push([nc, nx, ny]);
      }
    }
  }
  cost.delete(key(unit.x, unit.y));
  return { cost, prev, budget };
}

export function pathTo(range, x, y) {
  const path = [];
  let k = key(x, y);
  while (k && range.prev.has(k)) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    k = range.prev.get(k);
  }
  return path;
}

export function moveUnit(state, unit, x, y) {
  if (unit.ap < 1) return false;
  const range = moveRange(state, unit);
  if (!range.cost.has(key(x, y))) return false;
  unit.x = x; unit.y = y; unit.ap--;
  state.fx.push({ kind: 'splash', x, y, t: 0 });
  log(state, unit.short + ' moves to ' + String.fromCharCode(65 + x) + (y + 1) + '.');
  refreshIntents(state);
  return true;
}

// Line of sight for ranged shots: crates block, nothing else does.
export function hasLos(state, a, b) {
  let x = a.x, y = a.y;
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2;
  for (let i = 1; i < steps; i++) {
    const nx = Math.round(a.x + (b.x - a.x) * i / steps);
    const ny = Math.round(a.y + (b.y - a.y) * i / steps);
    if ((nx !== x || ny !== y) && inGrid(nx, ny) && TERRAIN[tileAt(state, nx, ny).ch].block) return false;
    x = nx; y = ny;
  }
  return true;
}

export function damage(state, unit, amount, source) {
  let dmg = amount;
  const t = tileAt(state, unit.x, unit.y);
  if (TERRAIN[t.ch].cover && source !== 'floodwater') dmg = Math.max(1, dmg - 1);
  if (unit.mark > 0 && source !== 'floodwater') dmg += 2;
  if (unit.shield > 0 && source !== 'floodwater') {
    const absorbed = Math.min(unit.shield, dmg);
    unit.shield -= absorbed; dmg -= absorbed;
  }
  unit.hp -= dmg;
  unit.flash = 1;
  state.fx.push({ kind: 'dmg', x: unit.x, y: unit.y, t: 0, text: '-' + dmg, color: unit.kind === 'beast' ? '#ffd166' : '#ff7a6b' });
  if (unit.hp <= 0 && unit.alive) {
    unit.alive = false; unit.hp = 0;
    state.fx.push({ kind: 'burst', x: unit.x, y: unit.y, t: 0, color: unit.color });
    log(state, unit.name + ' is down!', unit.kind === 'beast' ? 'good' : 'bad');
    if (unit.kind === 'beast') { state.kills++; state.score += unit.boss ? 500 : 100; }
  }
  return dmg;
}

function shove(state, unit, dx, dy, force) {
  for (let i = 0; i < force; i++) {
    const nx = unit.x + dx, ny = unit.y + dy;
    if (!inGrid(nx, ny)) { damage(state, unit, 2, 'slam'); log(state, unit.short + ' slammed into the bank: +2.'); return; }
    const t = tileAt(state, nx, ny);
    if (isBlocked(t) || unitAt(state, nx, ny)) { damage(state, unit, 2, 'slam'); log(state, unit.short + ' slammed into an obstacle: +2.'); return; }
    unit.x = nx; unit.y = ny;
    if (isDeep(t) && !unit.swim) {
      damage(state, unit, 3, 'deep');
      log(state, unit.short + ' shoved into the deep canal: +3!', 'good');
      // It claws back to the nearest bank if it survives.
      if (unit.alive) {
        const bank = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([ax, ay]) => ({ x: nx + ax, y: ny + ay }))
          .find((p) => inGrid(p.x, p.y) && !isDeep(tileAt(state, p.x, p.y)) && !isBlocked(tileAt(state, p.x, p.y)) && !unitAt(state, p.x, p.y));
        if (bank) { unit.x = bank.x; unit.y = bank.y; }
      }
      return;
    }
    if (isFlooded(state, t) && !unit.swim) { damage(state, unit, 1, 'flood'); log(state, unit.short + ' splashes into floodwater: +1.'); }
  }
}

export function abilityOf(unit, idx) {
  const def = KEEPERS.find((k) => k.id === unit.defId);
  return def ? def.abilities[idx] : null;
}

export function validTargets(state, unit, ability) {
  const out = [];
  if (!ability || unit.ap < 1 || (unit.cds[ability.id] || 0) > 0) return out;
  if (ability.target === 'self') return [{ x: unit.x, y: unit.y, unit }];
  for (const u of state.units) {
    if (!u.alive || u.id === unit.id) continue;
    const want = ability.target === 'enemy' ? 'beast' : ability.target === 'ally' ? 'keeper' : null;
    if (!want || u.kind !== want) continue;
    if (dist(unit, u) <= ability.range && (ability.range <= 1 || hasLos(state, unit, u))) out.push({ x: u.x, y: u.y, unit: u });
  }
  if (ability.target === 'ally' && ability.heal) out.push({ x: unit.x, y: unit.y, unit });
  if (ability.target === 'tile') {
    for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
      if (dist(unit, { x, y }) <= ability.range && dist(unit, { x, y }) > 0) out.push({ x, y });
    }
  }
  return out;
}

// Damage preview for the panel: exactly what useAbility will deal, and why.
export function previewDamage(state, unit, ability, target) {
  if (!ability.dmg || !target.unit) return null;
  let dmg = ability.dmg;
  const notes = [];
  const t = tileAt(state, target.unit.x, target.unit.y);
  if (TERRAIN[t.ch].cover) { dmg = Math.max(1, dmg - 1); notes.push('reed cover -1'); }
  if (target.unit.mark > 0) { dmg += 2; notes.push('marked +2'); }
  if (target.unit.shield > 0) notes.push('shield absorbs ' + Math.min(target.unit.shield, dmg));
  if (ability.push) notes.push('push ' + ability.push);
  if (ability.pull) notes.push('pull ' + ability.pull);
  if (ability.chain && isFlooded(state, t)) notes.push('⚡ arcs through floodwater');
  return { dmg, kill: dmg - Math.min(target.unit.shield, dmg) >= target.unit.hp, notes };
}

export function useAbility(state, unit, ability, target) {
  if (unit.ap < 1 || (unit.cds[ability.id] || 0) > 0) return false;
  unit.ap--;
  if (ability.cd) unit.cds[ability.id] = ability.cd + 1;
  const tx = target.x, ty = target.y;
  log(state, unit.short + ' uses ' + ability.name + '.', 'act');

  if (ability.tide) {
    state.water = Math.max(0, Math.min(3, state.water + ability.tide));
    log(state, ability.tide > 0 ? '🌊 The sluice roars open — water rises to ' + state.water + '!' : 'The canal drains — water falls to ' + state.water + '.', 'tide');
    state.fx.push({ kind: 'wave', x: unit.x, y: unit.y, t: 0 });
  }
  if (ability.gateHeal) {
    state.gateHp = Math.min(state.gateMax, state.gateHp + ability.gateHeal);
    log(state, 'Floodgate repaired to ' + state.gateHp + '/' + state.gateMax + '.', 'good');
  }
  if (ability.raise) {
    const t = tileAt(state, tx, ty);
    if (!isDeep(t) && !isBlocked(t)) { t.raised++; log(state, 'Bank raised at ' + String.fromCharCode(65 + tx) + (ty + 1) + ' — dry ground.', 'good'); }
    state.fx.push({ kind: 'burst', x: tx, y: ty, t: 0, color: '#c9a86a' });
  }
  if (ability.area === 'selfAdj') {
    for (const u of state.units) if (u.alive && u.kind === 'keeper' && dist(unit, u) <= 1) u.shield += ability.shield;
    log(state, 'Bulwark up: shield ' + ability.shield + ' on the line.', 'good');
  }
  if (ability.area === 'adjEnemies') {
    for (const u of beastsAlive(state).filter((b) => dist(unit, b) === 1)) {
      damage(state, u, ability.dmg, 'ability');
      if (u.alive && ability.push) shove(state, u, Math.sign(u.x - unit.x), Math.sign(u.y - unit.y), ability.push);
    }
  }
  if (ability.area === 'cross' || ability.area === 'radiusEnemies') {
    const cells = ability.area === 'cross'
      ? [{ x: tx, y: ty }, { x: tx + 1, y: ty }, { x: tx - 1, y: ty }, { x: tx, y: ty + 1 }, { x: tx, y: ty - 1 }]
      : [{ x: tx, y: ty }, { x: tx + 1, y: ty }, { x: tx - 1, y: ty }, { x: tx, y: ty + 1 }, { x: tx, y: ty - 1 },
         { x: tx + 1, y: ty + 1 }, { x: tx - 1, y: ty - 1 }, { x: tx + 1, y: ty - 1 }, { x: tx - 1, y: ty + 1 }];
    for (const c of cells) {
      if (!inGrid(c.x, c.y)) continue;
      state.fx.push({ kind: 'burst', x: c.x, y: c.y, t: 0, color: ability.mark ? '#f2e37a' : '#9ac74f' });
      const u = unitAt(state, c.x, c.y);
      if (u && u.kind === 'beast') {
        if (ability.dmg) damage(state, u, ability.dmg, 'ability');
        if (ability.slow && u.alive) { u.slow = 2; log(state, u.short + ' is mired: slowed.'); }
        if (ability.mark && u.alive) { u.mark = 2; log(state, u.short + ' marked (+2 dmg taken).', 'good'); }
      }
    }
  }
  if (target.unit && ability.target === 'enemy') {
    const u = target.unit;
    if (ability.dmg) damage(state, u, ability.dmg, 'ability');
    if (ability.mark && u.alive) u.mark = 2;
    if (ability.chain && isFlooded(state, tileAt(state, u.x, u.y))) {
      for (const b of beastsAlive(state)) {
        if (b.id !== u.id && dist(u, b) === 1 && isFlooded(state, tileAt(state, b.x, b.y))) {
          damage(state, b, 1, 'chain');
          log(state, '⚡ Flare arcs through floodwater into ' + b.short + ': 1 dmg.', 'good');
        }
      }
    }
    if (u.alive && ability.push) shove(state, u, Math.sign(u.x - unit.x), Math.sign(u.y - unit.y), ability.push);
    if (u.alive && ability.pull) shove(state, u, Math.sign(unit.x - u.x), Math.sign(unit.y - u.y), ability.pull);
  }
  if (target.unit && ability.target === 'ally') {
    const u = target.unit;
    if (ability.heal) { u.hp = Math.min(u.maxHp, u.hp + ability.heal); state.fx.push({ kind: 'dmg', x: u.x, y: u.y, t: 0, text: '+' + ability.heal, color: '#8be28b' }); log(state, u.short + ' healed to ' + u.hp + '.', 'good'); }
    if (ability.shield && ability.id === 'tow') {
      for (let i = 0; i < 3; i++) {
        const dx = Math.sign(unit.x - u.x), dy = Math.sign(unit.y - u.y);
        const stepX = Math.abs(unit.x - u.x) >= Math.abs(unit.y - u.y);
        const nx = u.x + (stepX ? dx : 0), ny = u.y + (stepX ? 0 : dy);
        if (!inGrid(nx, ny) || isBlocked(tileAt(state, nx, ny)) || unitAt(state, nx, ny)) break;
        if (isDeep(tileAt(state, nx, ny)) && !u.swim) break;
        u.x = nx; u.y = ny;
        if (dist(unit, u) <= 1) break;
      }
      u.shield += ability.shield;
      log(state, u.short + ' towed to safety, shield ' + ability.shield + '.', 'good');
    }
  }
  refreshIntents(state);
  checkEnd(state);
  return true;
}

// Telegraphed intent: what each beast will do on its turn, recomputed after every action.
export function refreshIntents(state) {
  for (const b of beastsAlive(state)) {
    const def = BEASTS[b.defId];
    const gate = gateTiles(state)[0];
    const gateDist = Math.min(...gateTiles(state).map((g) => dist(b, g)));
    const targets = keepersAlive(state).sort((a, c) => dist(b, a) - dist(b, c));
    const nearest = targets[0];
    const wantsGate = (b.defId === 'brute' || b.boss) && gateDist <= (nearest ? dist(b, nearest) + 2 : 99);
    if (wantsGate && gateDist <= 1) b.intent = { kind: 'gate', text: '⚔ GATE ' + def.dmg, dmg: def.dmg };
    else if (nearest && dist(b, nearest) <= def.range && (def.range <= 1 || hasLos(state, b, nearest))) {
      let dmg = def.dmg + (b.defId === 'eel' && isFlooded(state, tileAt(state, b.x, b.y)) ? 2 : 0);
      b.intent = { kind: 'attack', targetId: nearest.id, text: '⚔ ' + nearest.short + ' ' + dmg, dmg };
    } else if (wantsGate) b.intent = { kind: 'moveGate', text: '➜ GATE', dmg: def.dmg };
    else if (nearest) b.intent = { kind: 'move', targetId: nearest.id, text: '➜ ' + nearest.short, dmg: def.dmg };
    else b.intent = { kind: 'idle', text: '…', dmg: 0 };
    void gate;
  }
}

// One beast turn, resolved instantly; the main loop paces these with a delay + fx.
export function beastTurn(state, beast) {
  const def = BEASTS[beast.defId];
  refreshIntents(state);
  let guard = 0;
  while (beast.ap > 0 && beast.alive && state.phase === 'play' && guard++ < 4) {
    const intent = beast.intent;
    if (!intent) break;
    if (intent.kind === 'gate') {
      beast.ap--;
      state.gateHp -= def.dmg;
      state.fx.push({ kind: 'dmg', x: GRID_W - 1, y: beast.y, t: 0, text: 'GATE -' + def.dmg, color: '#ff7a6b' });
      log(state, beast.short + ' smashes the floodgate: ' + Math.max(0, state.gateHp) + '/' + state.gateMax + ' left!', 'bad');
    } else if (intent.kind === 'attack') {
      beast.ap--;
      const target = state.units.find((u) => u.id === intent.targetId && u.alive);
      if (!target) { refreshIntents(state); continue; }
      const dealt = damage(state, target, intent.dmg, 'beast');
      log(state, beast.short + ' hits ' + target.short + ' for ' + dealt + (target.alive ? ' (' + target.hp + ' HP left).' : '.'), 'bad');
      if (beast.boss && target.alive) shove(state, target, Math.sign(target.x - beast.x), Math.sign(target.y - beast.y), 1);
    } else {
      // Move toward the intent target along the cheapest path.
      const goal = intent.kind === 'moveGate'
        ? gateTiles(state).sort((a, b) => dist(beast, a) - dist(beast, b))[0]
        : state.units.find((u) => u.id === intent.targetId);
      if (!goal) break;
      const range = moveRange(state, beast);
      let best = null, bestScore = 1e9;
      for (const k of range.cost.keys()) {
        const [x, y] = k.split(',').map(Number);
        const d = Math.abs(x - goal.x) + Math.abs(y - goal.y);
        const score = d * 10 + range.cost.get(k) + (isFlooded(state, tileAt(state, x, y)) && !beast.swim ? 3 : 0);
        if (score < bestScore) { bestScore = score; best = { x, y }; }
      }
      if (!best || (best.x === beast.x && best.y === beast.y)) { beast.ap = 0; break; }
      beast.x = best.x; beast.y = best.y; beast.ap--;
      state.fx.push({ kind: 'splash', x: best.x, y: best.y, t: 0 });
      log(state, beast.short + ' advances' + (intent.kind === 'moveGate' ? ' on the gate.' : '.'));
    }
    refreshIntents(state);
    checkEnd(state);
  }
  beast.ap = 0;
}

export function checkEnd(state) {
  if (state.phase !== 'play') return;
  if (state.gateHp <= 0) { state.phase = 'lost'; state.banner = 'THE GATE HAS FALLEN'; log(state, 'The floodgate splinters. The canal takes the town.', 'bad'); }
  else if (keepersAlive(state).length === 0) { state.phase = 'lost'; state.banner = 'ALL KEEPERS DOWN'; }
  else if (beastsAlive(state).length === 0) {
    state.phase = state.mapIndex >= MAPS.length - 1 ? 'won' : 'cleared';
    state.banner = state.phase === 'won' ? 'THE CANAL RUNS CLEAR' : 'MAP CLEARED';
    state.score += state.gateHp * 10 + keepersAlive(state).reduce((s, u) => s + u.hp, 0) * 5;
    log(state, 'Every beast cleared. Gate ' + state.gateHp + '/' + state.gateMax + '.', 'good');
  }
}
