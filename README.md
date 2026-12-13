[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/wwwaang3/makefun-tactics-sunstep-bastion/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/wwwaang3/makefun-tactics-sunstep-bastion/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Sunstep Bastion

**Sunstep Bastion** is a sunlit 2.5D isometric turn-based tactical strategy game built offline with zero external runtime dependencies. Command a four-hero vanguard across terraced sandstone bastions, flooded aqueducts, oil foundries, and obsidian spires where elevation, directional stone cover, knockback collisions, and elemental chain reactions decide every turn.

## Tactical Systems

- **Elevation & Directional Cover**: Climb stone terraces (`H0–H3`) for **`+3 DMG`** and **`+25% HIT`** high-ground advantage, or shelter behind **Half Pillars (`-25% HIT`)** and **Full Stone Parapets (`-45% HIT`)** while firing uphill applies **`-20% HIT`**.
- **Flanking & Knockback Physics**: Strike across an ally's crossfire or behind a unit for **`+4 FLANK DMG`**. Slam foes with **Shield Bash** into walls or allies for **`+4 WALL CRASH DMG`**, or pitch them into abyssal chasms.
- **Elemental Chain Combos**: Ignite **Oil Slicks** with *Ember Arcanist* (`+6 IGNITED OIL!`), conduct **Spark Arc** across connected **Water Conduits** (`+5 SHOCK COMBO!`), or douse flames with **Frost Deluge**.
- **Transparent Forecast & Miss Diagnostics**: Hover any vantage tile or enemy target for an exact damage, hit-chance, lethal preview, and modifier chip breakdown. Every missed shot displays its explicit physical cause (e.g., `MISS — FULL COVER (-45%) · UPHILL (-20%)`) with parapet ricochet sparks.

## 24-Operation Campaign Across 4 Biomes & 3 Modes

- **Act I (Ops 1–6) — Sunlit Terrace Bastion**: Sandstone tiers, oil jars, parapet forts.
- **Act II (Ops 7–12) — Flooded Aqueduct Locks**: Slate causeways & conductive turquoise water channels.
- **Act III (Ops 13–18) — Ashen Oil Foundry**: Molten basalt trenches, explosive oil slicks, and Siege Ballista corridors.
- **Act IV (Ops 19–24) — Obsidian Spire Keep**: Abyssal chasms, narrow rune bridges, and the Bastion Warden finale.
- **Modes**: *Campaign (24 Ops)*, *Daily Skirmish* (deterministic daily seed), and *Ironman* (no Move Undo, heightened lethality).

## Controls

- **Left Click**: Select unit, move along highlighted path, or fire selected skill at enemy/tile.
- **Hover**: Preview elevation-aware pathfinding, target trajectory arc, predicted enemy HP cut, and Cream-Vellum Attack Forecast card.
- **`1` / `2` / `3`**: Switch hero skills (`Primary` / `Signature` / `Tactical`).
- **`Z`**: Undo move cleanly before committing an action.
- **`Tab`**: Cycle next ready hero.
- **`E`**: End active hero turn.
- **`H`**: Toggle Enemy Threat & Siege Ballista firing corridor overlay.
- **`C`**: Open 24-Stage Campaign Atlas & Mode selector.
- **`R`**: Restart current operation.

## 18-Module Architecture (`game/`)

1. `game/index.html` & `game/styles.css` — War-room layout, Turn Order Initiative Strip, Cream-Vellum Forecast Card, Ability Dock, Campaign Atlas & Victory Ledger.
2. `game/src/main.js` — `SunstepBastionApp` entry orchestrator, deterministic shot staging, and state snapshot API.
3. `game/src/deterministicSeed.js` — Seeded `Mulberry32` PRNG, Daily Skirmish seed generator, and deterministic replay log.
4. `game/src/fixedTimestepLoop.js` — `120Hz` fixed-timestep simulation loop, hit-stop freeze frames, and camera springs.
5. `game/src/campaignMaps.js` — 24 procedural/authored operations across 4 Biomes, 3 Modes, and map reachability verifier.
6. `game/src/unitClasses.js` — 4 Hero Classes (*Bulwark Vanguard*, *Gale Arbalest*, *Ember Arcanist*, *Chrono Lancer*) & 6 Enemy Archetypes.
7. `game/src/turnOrderQueue.js` — Initiative sorting, round cycling, active unit spotlight, and end-of-turn status/Siege ticks.
8. `game/src/gridPathfinder.js` — Elevation-aware Dijkstra reachability (`+-1` step height), dotted shortest path, and flank tile detection.
9. `game/src/lineOfSightAndCover.js` — Grid LOS raytracer, directional Half/Full Stone Parapet cover checks, and elevation hit modifiers.
10. `game/src/positioningAndCombos.js` — High Ground, Flanking, Shield-Bash Wall Crash / Chasm drops, and Oil/Water elemental chains.
11. `game/src/damageAndHitForecast.js` — Deterministic attack preview calculator (`evaluateAttackForecast`) returning reason chips & lethal flags.
12. `game/src/missFeedbackAndImpact.js` — Knockback slides, elemental particles, bold damage numbers, and explicit `MISS — FULL COVER ...` callouts.
13. `game/src/enemyTacticalAI.js` — Tactical enemy planner (cover, high ground, flanking, Siege Ballista firing lanes) & clean turn sequencer.
14. `game/src/actionUndoAndInput.js` — Isometric tile picking, Move Undo `[Z]` snapshot stack, hotkeys, and hover forecast controller.
15. `game/src/isometricBoardRenderer.js` — 2.5D sunlit isometric terrain renderer with `H0–H3` cliff faces, biome palettes, and translucent perimeter range overlays.
16. `game/src/unitSilhouettePainter.js` — Distinct layered 2.5D unit silhouettes, faction base rings, facing indicators, and predicted HP cut bars.
17. `game/src/tacticalHudOverlay.js` — Live Turn Order Strip, smart non-occluding Forecast Card, Combat Chronicle, Campaign Atlas, and Victory Debrief Ledger.
18. `game/src/audioSynth.js` — Offline Web Audio foley synthesizer for impacts, deflections, elemental combos, and turn chimes.

## Local Run & Verification

```bash
node serve.ts
# Open http://127.0.0.1:8080 in desktop Chrome
MAKEFUN_OUTPUT_DIR=out node main.ts
```
