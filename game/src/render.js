// SLUICEBOUND renderer: one dense 1280x720 frame — turn-order ribbon on top, the
// flooding grid left, unit card + telegraphed intents + log right, abilities below.
// Everything is drawn with canvas vectors; unit classes differ in silhouette and tool.
import { GRID_W, GRID_H, TERRAIN, KEEPERS, BEASTS, RULES_TEXT } from './data.js';
import {
  tileAt, elevOf, isDeep, isFlooded, floodsNext, activeUnit, abilityOf,
  validTargets, moveRange, pathTo, previewDamage, keepersAlive, beastsAlive, dist,
} from './engine.js';

export const W = 1280, H = 720;
export const BOARD = { x: 24, y: 96, tile: 64 };
export const PANEL = { x: 744, y: 96, w: 512, h: 512 };
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

const hash = (x, y, n) => { let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0; h = (h ^ (h >> 13)) >>> 0; return (h % 1000) / 1000; };
export const tileCenter = (x, y) => ({ x: BOARD.x + x * BOARD.tile + 32, y: BOARD.y + y * BOARD.tile + 32 });

export function abilityButtons(state) {
  const u = activeUnit(state);
  const btns = [];
  if (u && u.kind === 'keeper') {
    KEEPERS.find((k) => k.id === u.defId).abilities.forEach((ab, i) => {
      btns.push({ x: 24 + i * 196, y: 622, w: 186, h: 84, idx: i, ability: ab });
    });
  }
  btns.push({ x: 612, y: 622, w: 116, h: 84, idx: -1, ability: null });
  return btns;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, size, color, weight, align) {
  ctx.font = (weight || 400) + ' ' + size + 'px ' + FONT;
  ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

const TILE_COLORS = {
  ',': ['#c9b183', '#bfa678'], '.': ['#a8b078', '#9aa86c'], '^': ['#8a9a5b', '#7d8f52'],
  'R': ['#7fae6a', '#74a35f'], '#': ['#9a7a52', '#8f6f49'], 'G': ['#6b7f8f', '#5d707f'],
  'S': ['#b0a284', '#a39476'], '~': ['#1d5a73', '#174e63'],
};

function drawTile(ctx, state, t, time) {
  const x = BOARD.x + t.x * BOARD.tile, y = BOARD.y + t.y * BOARD.tile, s = BOARD.tile;
  const flooded = isFlooded(state, t) && t.ch !== 'G' && t.ch !== '#';
  const cols = TILE_COLORS[t.ch];
  ctx.fillStyle = cols[(t.x + t.y) % 2];
  ctx.fillRect(x, y, s, s);
  // Elevation shading: higher ground is lighter and casts a south lip.
  if (elevOf(t) === 2) { ctx.fillStyle = 'rgba(255,255,240,0.18)'; ctx.fillRect(x, y, s, s - 8); ctx.fillStyle = 'rgba(60,50,20,0.35)'; ctx.fillRect(x, y + s - 8, s, 8); }
  if (elevOf(t) === 0 && !flooded) { ctx.fillStyle = 'rgba(90,70,40,0.15)'; ctx.fillRect(x, y, s, s); }
  // Deterministic ground texture.
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  for (let i = 0; i < 5; i++) ctx.fillRect(x + 6 + hash(t.x, t.y, i) * 50, y + 6 + hash(t.y, t.x, i + 9) * 50, 3, 2);
  if (t.ch === 'R') {
    ctx.strokeStyle = '#4f7d3a'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 7; i++) {
      const rx = x + 8 + hash(t.x, t.y, i + 20) * 48;
      ctx.beginPath(); ctx.moveTo(rx, y + s - 6);
      ctx.quadraticCurveTo(rx + 3, y + 30, rx + (hash(t.y, t.x, i) - 0.5) * 14, y + 10 + hash(t.x, t.y, i + 30) * 14); ctx.stroke();
    }
  }
  if (t.ch === '#') {
    ctx.fillStyle = '#a9835a'; ctx.fillRect(x + 8, y + 12, 48, 40);
    ctx.strokeStyle = '#6e5233'; ctx.lineWidth = 3; ctx.strokeRect(x + 8, y + 12, 48, 40);
    ctx.beginPath(); ctx.moveTo(x + 8, y + 12); ctx.lineTo(x + 56, y + 52); ctx.moveTo(x + 56, y + 12); ctx.lineTo(x + 8, y + 52); ctx.stroke();
  }
  if (t.ch === 'S') {
    ctx.strokeStyle = '#5d4a2a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x + 32, y + 32, 17, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; ctx.beginPath(); ctx.moveTo(x + 32, y + 32); ctx.lineTo(x + 32 + Math.cos(a) * 17, y + 32 + Math.sin(a) * 17); ctx.stroke(); }
    ctx.fillStyle = '#e8b34b'; ctx.beginPath(); ctx.arc(x + 32, y + 32, 5, 0, Math.PI * 2); ctx.fill();
  }
  if (t.ch === 'G') {
    ctx.fillStyle = '#54626e'; ctx.fillRect(x + 4, y + 4, 56, 56);
    ctx.fillStyle = '#71828f';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 9 + i * 13, y + 8, 8, 48);
    ctx.fillStyle = '#e8b34b'; ctx.fillRect(x + 4, y + 28, 56, 7);
  }
  if (isDeep(t) || flooded) {
    const deep = isDeep(t);
    ctx.fillStyle = deep ? 'rgba(23,78,99,0.92)' : 'rgba(46,134,171,0.42)';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = deep ? 'rgba(160,220,240,0.55)' : 'rgba(220,245,255,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = y + 14 + i * 18 + Math.sin(time * 2 + t.x + i * 2) * 2;
      ctx.beginPath();
      for (let px = 0; px <= s; px += 8) ctx.lineTo(x + px, wy + Math.sin(px / 9 + time * 3 + t.y) * 2.5);
      ctx.stroke();
    }
    if (!deep) text(ctx, '≈', x + s - 13, y + 16, 15, 'rgba(255,255,255,0.9)', 700);
  }
  if (floodsNext(state, t)) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,209,102,0.95)'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 5]);
    ctx.strokeRect(x + 3, y + 3, s - 6, s - 6);
    ctx.restore();
    text(ctx, '💧', x + 4, y + 17, 13, '#fff', 400);
  }
  if (t.raised > 0) text(ctx, '▲' + t.raised, x + 4, y + s - 5, 12, '#5d4a2a', 800);
  ctx.strokeStyle = 'rgba(30,40,30,0.25)'; ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
}

function drawUnit(ctx, state, u, time) {
  const c = tileCenter(u.x, u.y);
  const bob = Math.sin(time * 3 + u.id * 1.7) * 1.6;
  const active = activeUnit(state) && activeUnit(state).id === u.id && state.phase === 'play';
  // Ground shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(c.x, c.y + 24, 21, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.kind === 'keeper' ? '#ffd166' : '#ff5a4f';
  ctx.lineWidth = active ? 4 : 2.5;
  ctx.beginPath(); ctx.ellipse(c.x, c.y + 23, active ? 25 + Math.sin(time * 5) * 2 : 22, 8, 0, 0, Math.PI * 2); ctx.stroke();

  ctx.save();
  ctx.translate(c.x, c.y + bob);
  if (u.flash > 0) { ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 30); }
  if (u.kind === 'keeper') {
    // Cloak body, distinct per class by colour + tool glyph.
    ctx.fillStyle = u.color;
    ctx.beginPath(); ctx.moveTo(-15, 22); ctx.quadraticCurveTo(-17, -8, -7, -14);
    ctx.lineTo(7, -14); ctx.quadraticCurveTo(17, -8, 15, 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = u.dark; ctx.fillRect(-15, 12, 30, 6);
    ctx.fillStyle = '#f0c8a0'; ctx.beginPath(); ctx.arc(0, -20, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = u.dark; ctx.beginPath(); ctx.arc(0, -23, 10, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-12, -24, 24, 4);
    text(ctx, u.glyph, 13, 8, 19, '#fff', 400, 'center');
  } else if (u.boss) {
    ctx.fillStyle = u.color;
    ctx.beginPath(); ctx.ellipse(0, 2, 27, 23, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a2438'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const sx of [-24, -10, 10, 24]) {
      ctx.beginPath(); ctx.moveTo(sx, 14);
      ctx.quadraticCurveTo(sx * 1.25, 26 + Math.sin(time * 4 + sx) * 4, sx * 1.05, 30); ctx.stroke();
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-10, -8, 6, 0, Math.PI * 2); ctx.arc(10, -8, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a1a22'; ctx.beginPath(); ctx.arc(-10, -8, 3, 0, Math.PI * 2); ctx.arc(10, -8, 3, 0, Math.PI * 2); ctx.fill();
    text(ctx, u.glyph, 0, 16, 17, '#fff', 400, 'center');
  } else {
    const big = u.defId === 'brute' ? 1.25 : 1;
    ctx.scale(big, big);
    ctx.fillStyle = u.color;
    if (u.defId === 'eel') {
      ctx.strokeStyle = u.color; ctx.lineWidth = 13; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-20, 16);
      ctx.quadraticCurveTo(-4, -6 + Math.sin(time * 5) * 4, 8, 6);
      ctx.quadraticCurveTo(16, 14, 18, -8); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(0, 8, 19, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(13, -6, 11, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(6, -14); ctx.lineTo(10, -24); ctx.lineTo(15, -14); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(15, -14); ctx.lineTo(20, -23); ctx.lineTo(23, -12); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(16, -8, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a1a22'; ctx.beginPath(); ctx.arc(17, -8, 1.9, 0, Math.PI * 2); ctx.fill();
    text(ctx, u.glyph, -13, 2, 16, '#fff', 400, 'center');
  }
  ctx.restore();

  // HP bar + status pips.
  const bw = u.boss ? 56 : 44;
  ctx.fillStyle = 'rgba(10,14,18,0.75)'; rr(ctx, c.x - bw / 2, c.y - 42, bw, 9, 4); ctx.fill();
  ctx.fillStyle = u.kind === 'keeper' ? '#8be28b' : '#ff7a6b';
  if (u.hp > 0) { rr(ctx, c.x - bw / 2 + 1, c.y - 41, (bw - 2) * u.hp / u.maxHp, 7, 3); ctx.fill(); }
  text(ctx, u.hp + '', c.x, c.y - 34.5, 9, '#fff', 800, 'center');
  let sx = c.x - bw / 2;
  if (u.shield > 0) { text(ctx, '⛨' + u.shield, sx, c.y + 40, 12, '#bfe8ff', 800); sx += 30; }
  if (u.mark > 0) { text(ctx, '✦MARK', sx, c.y + 40, 11, '#f2e37a', 800); sx += 44; }
  if (u.slow > 0) text(ctx, '🐌', sx, c.y + 40, 12, '#fff', 400);

  // Telegraphed intent pill above every beast.
  if (u.kind === 'beast' && u.intent && state.phase === 'play') {
    const label = u.intent.text;
    ctx.font = '800 12px ' + FONT;
    const tw = ctx.measureText(label).width + 14;
    const px = Math.max(BOARD.x, Math.min(BOARD.x + GRID_W * BOARD.tile - tw, c.x - tw / 2));
    ctx.fillStyle = u.intent.kind === 'attack' || u.intent.kind === 'gate' ? 'rgba(160,30,25,0.92)' : 'rgba(40,48,60,0.88)';
    rr(ctx, px, c.y - 62, tw, 18, 9); ctx.fill();
    text(ctx, label, px + tw / 2, c.y - 49, 12, '#fff', 800, 'center');
  }
}

function drawRibbon(ctx, state) {
  ctx.fillStyle = 'rgba(13,24,32,0.96)'; ctx.fillRect(0, 0, W, 86);
  ctx.fillStyle = '#e8b34b'; ctx.fillRect(0, 86, W, 3);
  text(ctx, 'SLUICEBOUND', 24, 38, 30, '#ffd166', 900);
  text(ctx, '5 maps · 15 abilities · flooding grid · telegraphed intent', 24, 62, 14.5, '#cfe3ee', 600);
  text(ctx, 'TURN ORDER →', 470, 24, 12, '#8fb6c9', 800);
  const order = state.order.map((id) => state.units.find((u) => u.id === id)).filter((u) => u && u.alive);
  order.slice(0, 11).forEach((u, i) => {
    const x = 470 + i * 70, y = 32;
    const isActive = state.order[state.turnIdx] === u.id;
    const done = state.order.indexOf(u.id) < state.turnIdx;
    ctx.globalAlpha = done ? 0.38 : 1;
    ctx.fillStyle = isActive ? '#ffd166' : u.kind === 'keeper' ? '#23404f' : '#4f2323';
    rr(ctx, x, y, 62, 46, 9); ctx.fill();
    if (isActive) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; rr(ctx, x, y, 62, 46, 9); ctx.stroke(); }
    text(ctx, u.glyph, x + 31, y + 24, 19, '#fff', 400, 'center');
    text(ctx, u.short.slice(0, 9), x + 31, y + 40, 10.5, isActive ? '#33270a' : '#e8f2f8', 800, 'center');
    ctx.globalAlpha = 1;
  });
}

function drawPanel(ctx, state, ui) {
  const { x, y, w } = PANEL;
  ctx.fillStyle = 'rgba(16,30,40,0.97)'; rr(ctx, x, y, w, PANEL.h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.5)'; ctx.lineWidth = 2; rr(ctx, x, y, w, PANEL.h, 14); ctx.stroke();
  let cy = y + 34;
  text(ctx, state.map.name, x + 20, cy, 23, '#ffd166', 900);
  text(ctx, 'Round ' + state.round + ' · Score ' + state.score, x + w - 20, cy, 15, '#cfe3ee', 700, 'right');
  cy += 24;
  // Gate + tide gauges.
  text(ctx, '🚪 Floodgate ' + Math.max(0, state.gateHp) + '/' + state.gateMax, x + 20, cy, 15, '#e8f2f8', 700);
  ctx.fillStyle = '#2a3d4a'; rr(ctx, x + 170, cy - 13, 150, 14, 7); ctx.fill();
  ctx.fillStyle = state.gateHp > state.gateMax / 3 ? '#8be28b' : '#ff7a6b';
  rr(ctx, x + 171, cy - 12, 148 * Math.max(0, state.gateHp) / state.gateMax, 12, 6); ctx.fill();
  const next = state.map.tide[Math.min(state.round, state.map.tide.length - 1)];
  text(ctx, '🌊 Tide ' + state.water + ' → ' + next, x + 336, cy, 15, '#9adcf5', 800);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < state.water ? '#2e86ab' : '#2a3d4a';
    rr(ctx, x + 436 + i * 20, cy - 13, 16, 14, 4); ctx.fill();
  }
  cy += 22;
  text(ctx, 'Hatched 💧 tiles flood next round · flooded: +1 move, 1 dmg/turn, conducts flare', x + 20, cy, 12.5, '#8fb6c9', 600);
  cy += 14;
  ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x + 20, cy, w - 40, 1);
  cy += 28;

  const u = ui.inspect || activeUnit(state);
  if (u) {
    ctx.fillStyle = u.color; rr(ctx, x + 20, cy - 22, 46, 46, 10); ctx.fill();
    text(ctx, u.glyph, x + 43, cy + 9, 27, '#fff', 400, 'center');
    text(ctx, u.name, x + 78, cy - 2, 19, '#fff', 900);
    const def = u.kind === 'keeper' ? KEEPERS.find((k) => k.id === u.defId) : BEASTS[u.defId];
    text(ctx, 'HP ' + u.hp + '/' + u.maxHp + ' · Move ' + u.mov + ' · Speed ' + u.spd +
      (u.kind === 'beast' ? ' · Dmg ' + def.dmg + ' rng ' + def.range : ' · AP ' + u.ap + '/2') +
      (u.shield ? ' · ⛨' + u.shield : '') + (u.mark ? ' · ✦marked' : ''), x + 78, cy + 20, 14, '#cfe3ee', 600);
    cy += 44;
    // Wrap blurb.
    const words = (def.blurb || '').split(' ');
    let line = '';
    for (const word of words) {
      if ((line + word).length > 62) { text(ctx, line, x + 20, cy, 13.5, '#a9c6d6', 400); cy += 18; line = ''; }
      line += word + ' ';
    }
    if (line) { text(ctx, line, x + 20, cy, 13.5, '#a9c6d6', 400); cy += 18; }
  }
  cy += 4;
  // Damage preview / selected ability.
  const active = activeUnit(state);
  if (active && active.kind === 'keeper' && state.phase === 'play') {
    const ab = abilityOf(active, state.selectedAbility);
    ctx.fillStyle = 'rgba(232,179,75,0.14)'; rr(ctx, x + 20, cy - 18, w - 40, 52, 10); ctx.fill();
    text(ctx, ab.icon + ' ' + ab.name + (ui.mode === 'move' ? '  ·  MOVE mode (click blue tile)' : '  ·  click a red target'), x + 32, cy + 2, 16, '#ffd166', 900);
    let preview = ab.desc;
    if (ui.hoverTarget && ui.hoverTarget.unit) {
      const p = previewDamage(state, active, ab, ui.hoverTarget);
      if (p) preview = '▶ ' + ui.hoverTarget.unit.short + ': ' + p.dmg + ' dmg' + (p.kill ? ' — KILL ☠' : ' (' + ui.hoverTarget.unit.hp + ' HP)') +
        (p.notes.length ? ' · ' + p.notes.join(' · ') : '');
    }
    text(ctx, preview.slice(0, 66), x + 32, cy + 24, 13.5, '#fff3d6', 600);
    cy += 48;
  }
  // Enemy intent list.
  text(ctx, '⚠ ENEMY INTENT (telegraphed)', x + 20, cy, 13, '#ff9a8a', 900);
  cy += 20;
  for (const b of beastsAlive(state).slice(0, 6)) {
    text(ctx, b.glyph + ' ' + b.short + ' ' + b.hp + 'HP', x + 20, cy, 13.5, '#e8f2f8', 700);
    text(ctx, b.intent ? b.intent.text : '', x + w - 20, cy, 13.5,
      b.intent && (b.intent.kind === 'attack' || b.intent.kind === 'gate') ? '#ff7a6b' : '#a9c6d6', 800, 'right');
    cy += 19;
  }
  cy += 2;
  ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x + 20, cy, w - 40, 1);
  cy += 20;
  for (const entry of state.log.slice(-6)) {
    const color = entry.cls === 'bad' ? '#ff9a8a' : entry.cls === 'good' ? '#8be28b'
      : entry.cls === 'round' ? '#ffd166' : entry.cls === 'tide' ? '#9adcf5' : '#cfe3ee';
    text(ctx, entry.text.slice(0, 66), x + 20, cy, 12.5, color, entry.cls === 'round' ? 800 : 500);
    cy += 17;
  }
}

function drawBottom(ctx, state, ui) {
  const u = activeUnit(state);
  for (const b of abilityButtons(state)) {
    if (b.idx === -1) {
      ctx.fillStyle = u && u.kind === 'keeper' ? '#2e7d4f' : '#33424e';
      rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
      text(ctx, 'END', b.x + b.w / 2, b.y + 36, 20, '#fff', 900, 'center');
      text(ctx, 'TURN ⏎', b.x + b.w / 2, b.y + 60, 15, '#d8f5e2', 800, 'center');
      continue;
    }
    const ab = b.ability;
    const cd = u.cds[ab.id] || 0;
    const selected = state.selectedAbility === b.idx && ui.mode === 'ability';
    ctx.fillStyle = selected ? '#8a5a1d' : '#1d3444';
    rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = selected ? '#ffd166' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = selected ? 3 : 1.5; rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.stroke();
    text(ctx, (b.idx + 1) + '  ' + ab.icon + ' ' + ab.name, b.x + 12, b.y + 26, 16.5, cd ? '#7d93a5' : '#fff', 900);
    text(ctx, cd ? 'cooldown ' + cd + ' round' + (cd > 1 ? 's' : '') :
      (ab.dmg ? ab.dmg + ' dmg · ' : '') + 'range ' + ab.range + (ab.cd ? ' · cd ' + ab.cd : ''), b.x + 12, b.y + 48, 13, '#ffd166', 700);
    text(ctx, ab.desc.slice(0, 30), b.x + 12, b.y + 68, 11.5, '#a9c6d6', 500);
  }
  text(ctx, 'Click blue tile = move · 1-3 ability · Space end turn · H help · M mute', 744, 648, 14, '#8fb6c9', 600);
  text(ctx, 'Keepers ' + keepersAlive(state).length + '/5 alive · Beasts ' + beastsAlive(state).length + ' left · Defend the gate, clear the map', 744, 674, 14, '#cfe3ee', 700);
  text(ctx, 'Push into deep canal (+3) · flood + flare = chain · raise banks dry', 744, 700, 13, '#7d93a5', 500);
}

export function draw(ctx, state, ui, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#10222e'); grad.addColorStop(1, '#0a161f');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

  for (const t of state.tiles) drawTile(ctx, state, t, time);

  const active = activeUnit(state);
  if (active && active.kind === 'keeper' && state.phase === 'play') {
    if (ui.mode === 'move' && active.ap > 0) {
      const range = moveRange(state, active);
      for (const k of range.cost.keys()) {
        const [x, y] = k.split(',').map(Number);
        ctx.fillStyle = 'rgba(59,164,247,0.55)';
        ctx.fillRect(BOARD.x + x * BOARD.tile + 3, BOARD.y + y * BOARD.tile + 3, BOARD.tile - 6, BOARD.tile - 6);
        text(ctx, range.cost.get(k) + '', BOARD.x + x * BOARD.tile + 10, BOARD.y + y * BOARD.tile + 16, 11, '#e8f7ff', 800);
      }
      if (ui.hover && range.cost.has(ui.hover.x + ',' + ui.hover.y)) {
        ctx.fillStyle = '#fff';
        for (const p of pathTo(range, ui.hover.x, ui.hover.y)) {
          const c = tileCenter(p.x, p.y);
          ctx.beginPath(); ctx.arc(c.x, c.y, 6, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (ui.mode === 'ability') {
      const ab = abilityOf(active, state.selectedAbility);
      for (const tg of validTargets(state, active, ab)) {
        ctx.strokeStyle = ab.target === 'ally' ? '#8be28b' : ab.target === 'tile' ? '#ffd166' : '#ff5a4f';
        ctx.lineWidth = 3.5;
        rr(ctx, BOARD.x + tg.x * BOARD.tile + 4, BOARD.y + tg.y * BOARD.tile + 4, BOARD.tile - 8, BOARD.tile - 8, 8); ctx.stroke();
        ctx.fillStyle = 'rgba(255,90,79,0.16)';
        if (ab.target === 'enemy') ctx.fillRect(BOARD.x + tg.x * BOARD.tile + 4, BOARD.y + tg.y * BOARD.tile + 4, BOARD.tile - 8, BOARD.tile - 8);
      }
    }
  }
  if (ui.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    ctx.strokeRect(BOARD.x + ui.hover.x * BOARD.tile + 1.5, BOARD.y + ui.hover.y * BOARD.tile + 1.5, BOARD.tile - 3, BOARD.tile - 3);
  }

  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const u of sorted) drawUnit(ctx, state, u, time);

  // FX: damage numbers, splashes, bursts.
  for (const fx of state.fx) {
    const c = tileCenter(fx.x, fx.y);
    const p = fx.t;
    if (fx.kind === 'dmg') {
      ctx.globalAlpha = 1 - p;
      text(ctx, fx.text, c.x, c.y - 46 - p * 34, 21, fx.color, 900, 'center');
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'burst' || fx.kind === 'wave') {
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = fx.color || '#9adcf5'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(c.x, c.y, 8 + p * (fx.kind === 'wave' ? 150 : 34), 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'splash') {
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = '#bfe8ff';
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        ctx.beginPath(); ctx.arc(c.x + Math.cos(a) * p * 26, c.y + 18 + Math.sin(a) * p * 8 - p * 16, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  drawRibbon(ctx, state);
  drawPanel(ctx, state, ui);
  drawBottom(ctx, state, ui);

  if (ui.screen === 'title') {
    ctx.fillStyle = 'rgba(8,18,26,0.72)'; ctx.fillRect(0, 89, W, H - 89);
    ctx.fillStyle = 'rgba(16,34,46,0.97)'; rr(ctx, 290, 150, 700, 430, 20); ctx.fill();
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 3; rr(ctx, 290, 150, 700, 430, 20); ctx.stroke();
    text(ctx, '🌊 SLUICEBOUND', 640, 228, 52, '#ffd166', 900, 'center');
    text(ctx, 'Turn-based tactics on a flooding canal. The tide is the clock.', 640, 262, 19, '#cfe3ee', 600, 'center');
    text(ctx, '5 maps · 5 keeper classes · 15 abilities · telegraphed enemy intent', 640, 292, 16, '#9adcf5', 800, 'center');
    RULES_TEXT.forEach((line, i) => text(ctx, '•  ' + line, 350, 336 + i * 30, 14.5, '#e8f2f8', 500));
    ctx.fillStyle = '#2e7d4f'; rr(ctx, 490, 500, 300, 56, 14); ctx.fill();
    text(ctx, '▶  DEFEND THE GATE  (Enter)', 640, 536, 20, '#fff', 900, 'center');
  }
  if (state.phase !== 'play' && ui.screen !== 'title') {
    ctx.fillStyle = 'rgba(8,18,26,0.55)'; ctx.fillRect(BOARD.x, BOARD.y, GRID_W * BOARD.tile, GRID_H * BOARD.tile);
    ctx.fillStyle = 'rgba(16,34,46,0.97)'; rr(ctx, 140, 250, 480, 210, 18); ctx.fill();
    ctx.strokeStyle = state.phase === 'lost' ? '#ff7a6b' : '#8be28b'; ctx.lineWidth = 3;
    rr(ctx, 140, 250, 480, 210, 18); ctx.stroke();
    text(ctx, state.phase === 'won' ? '🏆 ' : state.phase === 'lost' ? '🌊 ' : '✓ ', 380, 318, 34, '#fff', 900, 'center');
    text(ctx, state.banner || '', 380, 356, 27, '#ffd166', 900, 'center');
    text(ctx, 'Score ' + state.score + ' · Gate ' + Math.max(0, state.gateHp) + '/' + state.gateMax +
      ' · Keepers ' + keepersAlive(state).length + '/5', 380, 390, 16, '#cfe3ee', 700, 'center');
    text(ctx, state.phase === 'cleared' ? 'Enter: next map upstream (keepers heal 40%)'
      : state.phase === 'won' ? 'Enter: play the campaign again' : 'Enter: retry this map', 380, 428, 16, '#8be28b', 800, 'center');
  }
  if (ui.help) {
    ctx.fillStyle = 'rgba(8,18,26,0.82)'; ctx.fillRect(0, 89, W, H - 89);
    ctx.fillStyle = 'rgba(16,34,46,0.98)'; rr(ctx, 240, 140, 800, 460, 18); ctx.fill();
    text(ctx, 'HOW TO PLAY', 640, 196, 32, '#ffd166', 900, 'center');
    RULES_TEXT.concat([
      'Mouse: click blue tiles to move, click an ability then a highlighted target. Hover anything to inspect it.',
      'Keys: 1-3 abilities, arrows/WASD move cursor, Enter confirm, Space end turn, H help, M mute, R restart map.',
      'Combos: Open Sluice then Flare Shot (arc), Anchor Throw into deep canal, Raise Bank then stand dry, Towline rescues.',
    ]).forEach((line, i) => text(ctx, '•  ' + line, 300, 244 + i * 38, 15, '#e8f2f8', 500));
  }
  void dist;
}
