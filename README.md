# When the Mountain Calls — An ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/isyaweb-a11y/ascii-roguelike-1211/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/isyaweb-a11y/ascii-roguelike-1211/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser roguelike drawn in ASCII. One adventurer, `@`, crosses a
seeded mountain pass of **nine connected regions**, one keyboard turn at a time. Each seed
sets a single quest — recover the Sunken Bell, break the Curse of the White Elk, or drive
out the Mountain Warden. A true clue, carved in stone, points the way; the gear you find
gets you past the danger; and the pass is changed when you turn back through it. Death
ends the run.

## Play

```sh
node serve.ts   # then open http://localhost:8080
```

Or open `game/index.html` from any static server. No network requests, no build step.
`?seed=N` fixes the mountain; `?shot=start|play|return|end&seed=N` stages the
screenshot scenes (see `shots.json`).

## The pass

| Region | Name | What waits there |
| --- | --- | --- |
| 1 | Trailhead | Where every run begins — and where a finished quest ends. |
| 2 | Pinewood | Wolves, the carved clue stone, the storm torch. |
| 3 | Scree Slope | Charging goats, the climbing rope. |
| 4 | Old Shrine | Bats, the shrine that breaks the curse, the ice axe. |
| 5 | Icefall | Ice sprites, rock elementals, the miner's pick. |
| 6 | The Narrows | The Cursed Idol, chasm pools, rock elementals. |
| 7 | Wind Cave | Dark without a torch; bats and sprites. The warm cloak. |
| 8 | Snowfield | Cold that bites without a cloak; wolves and sprites. |
| 9 | The Summit | The Sunken Bell, the Mountain Warden, the wind itself. |

Between the middle regions and the bottom row runs the **White Rush**, a meltwater
chasm two rows deep across the whole pass. Only a climbing rope carries you over it —
the rope is what makes the summit reachable at all.

## Tactics — the ordinary encounter is the game

Every foe fights differently, and every fight offers a choice:

- **Bump** to fight. Attack is 2, +1 with the ice axe; the pick pierces rock armour.
- **Shove** (`X` + direction): into a chasm it falls, onto spikes it bleeds, into a wall
  it staggers, stunned. The shove is how a weak adventurer beats a strong foe.
- **Throw** (`T` + direction): a stone flies five tiles — the answer to ice sprites
  (which freeze you) and to rock elementals (whose armour laughs at your fists).
- **Goats charge** in a straight line — step aside and they slam into the rock.
- **Bats fear a lit torch.** **Sprites freeze you** half the time they hit.
- **Wait** (`.`) to let the mountain come to you; you catch your breath over time.

Gear gates danger: the rope crosses chasms, the torch lights the Wind Cave, the cloak
stops the Snowfield's cold, the pick breaks cracked walls (`D`) into shortcuts.

## The way back

The moment the quest is done, **the mountain wakes**: rockfalls seal parts of the old
trail (never the way home itself), the quake cracks two sealed walls open into new
shortcuts, and roused foes — stronger than before — stir in the regions behind you.
The return journey is a different mountain. Reach the Trailhead alive and the mountain
releases you.

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD / HJKL | Move (one turn per step; diagonals work) |
| `.` or Space | Wait a turn |
| `G` | Pick up gear, herbs, the relic, the idol |
| `X` then a direction | Shove a foe |
| `T` then a direction | Throw a stone |
| `1`–`6` | Use healing herbs |
| `?` | Help |
| `R` | Same seed again |
| `N` | A new mountain |

## Screenshots

All four are real renders of the game's own code in a browser (seed 7):

1. `1-start.jpg` — the title over the whole pass.
2. `2-play.jpg` — an ordinary encounter: `@` beside a foe, with a real choice.
3. `3-return.jpg` — the quest done, the mountain woken, the pass changed.
4. `4-end.jpg` — the run's end: the mountain releases you.

## Files

- `game/src/config.js` — tuning, regions, foes, gear, palette.
- `game/src/random.js` — seeded randomness; every run is a pure function of its seed.
- `game/src/world.js` — the rules: map, quest, combat, gear, the waking mountain.
- `game/src/render.js` — drawing only: the ASCII grid, HUD panel, log, screens.
- `game/src/input.js` — keyboard and pointer input.
- `game/src/shots.js` — the screenshot scenes and the autopilot that plays them.
- `game/src/main.js` — boot and the one loop.
- `main.ts` — the hand-in program (Node 22, stdlib only): copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json`.
- `vendor/makefun-game.ts` — the make.fun game library, unchanged.

## Credits

All art is original ASCII drawn by this game's own code. No external assets, no asset
packs, nothing borrowed. An original roguelike, not a fork or a port of any existing one.
