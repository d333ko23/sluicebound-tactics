# SLUICEBOUND

**Turn-based tactics on a flooding canal. The tide is the clock.**

Five keepers hold the floodgates of a canal town against silt beasts, map by map
upstream. Every round the tide follows the map's table and the grid floods from the
low banks up: flooded tiles cost more to cross, bite at the start of a turn, and
conduct lantern flare. Tiles that flood next round are hatched on the board, and
every beast telegraphs its intent — who it will hit, for how much — before it moves.

- **5 maps, one campaign** — Lower Lock to the Silt Leviathan, keepers heal 40% between maps, score carries.
- **5 keeper classes, 15 abilities** — Lockwarden (push/pull), Sluicewright (raise/drain the whole canal),
  Chain-Hauler (towline rescues), Lantern-Keeper (mark + flare that arcs through floodwater),
  Dredger (raise dry banks, mud bombs).
- **Individual initiative** — every unit acts in speed order on the ribbon; 2 AP per turn, move + strike or strike twice.
- **Terrain that changes the plan** — deep canal (shove beasts in for +3), reed cover, crates blocking shots,
  levee crests that stay dry until the tide tops them, a floodgate to defend.
- **Damage preview with reasons** — cover, mark, shield and chain effects spelled out before you commit.
- Mouse + keyboard (1-3 abilities, arrows/WASD cursor, Space end turn, H help), synth sound, fully offline.

Source is split by job under `game/src/` (data, engine, render, shots, main); the engine is
pure state transitions, so an autopilot can play whole campaigns through it for balance checks.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```
