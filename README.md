[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/lulutjati/when-the-mountain-calls-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/lulutjati/when-the-mountain-calls-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

# When the Mountain Calls — The ASCII Roguelike

An original desktop browser roguelike drawn in ASCII. One adventurer (`@`)
crosses a seeded mountain pass of **nine connected regions**, one keyboard
turn at a time. Each seed sets a single quest — **recover a relic, break a
curse, or drive out a beast** — a hermit's true clue points the way, the gear
you carry gets you past the danger, and the pass is changed when you turn
back through it. Death ends the run.

![A wolf declares its lunge; the red tiles are where it will land](screenshots/1-encounter.png)

## The tactical heart: declared intents

Every beast **declares its next move a turn ahead** — red tiles on the map,
words in the panel. A wolf will LUNGE down the marked line, a goat will
CHARGE (step aside and let rock stun it), a sentinel will SLAM the marked
3×3 (it is armored in front, soft at the flank), a poacher will THROW down a
clear line (cover behind `T`/`%` swallows the spear), a wraith casts a curse
bolt, a raven dives at your pack. Your answer is the game: sidestep, brace
`B`, stagger it with a thrown stone `F`, strike first, use terrain, spend a
gear trick `X` — or walk away.

## Gear is the decision

The pack holds **4 pieces**; the pass offers nine, each guaranteed to lie
before the hazard it answers:

- **crampons** `c` — no sliding on ice, knockback cannot move you
- **lantern** `l` — see in the Dark Gallery, bats keep away, `X` flare stuns
- **rope** `r` — cross the chasm, `X` haul a beast in line toward you
- **storm cloak** `k` — wind cannot shove you, spears lose their bite
- **ward charm** `w` — curse-mist and curse bolts break on it
- **short axe** `a`, **hide mail** `m`, **iron pitons** `n`, **goat horn** `y`
  — fight better, if you can spare the slot

A full pack forces a swap choice, dropped gear stays where you left it, and
the way back asks for the old answers again — choose like it matters.

![A full pack forces a swap decision](screenshots/2-explore.png)

## The way back

Settle the quest in region 9 and the pass changes: storm wind, rockfalls
choking old shortcuts, ice cracked into meltwater, thicker curse-mist, new
beasts, the hermit gone (his cache remains), and a carried relic drawing
wraiths. Get home to the cairn `H` in region 1.

![The changed pass on the return leg](screenshots/3-return.png)

## How to play

| Key | Action |
|---|---|
| Arrows / WASD | Move; bump a beast to strike it, bump the hermit `?` to listen |
| `.` / Space | Wait (+stamina) |
| `B` | Brace — half damage, wind cannot move you |
| `F` | Throw a stone — 2 damage and staggers a declared attack |
| `G` | Take what is underfoot (full pack = swap choice, keys 1–4) |
| `X` | Gear trick: horn blast, lantern flare, or rope haul |
| `Q` / `E` | Drink tonic (+8 HP) / eat ration (full stamina) |
| `H` | Help overlay |
| `R` | Restart with a new seed (Enter retries the same seed after a run) |

The seed is shown on screen and in the URL: `?seed=FALCON-1000` always
rebuilds the same pass, quest, clue and gear placement.

![The run's end, with its outcome](screenshots/4-end.png)

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts            # http://localhost:8080
# or open game/index.html in a desktop browser
```

Hand-in program (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
make.fun's vendored library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Source layout

- `game/src/data.js` — regions, gear, beasts, quests
- `game/src/world.js` — seeded generation of the nine-region pass
- `game/src/engine.js` — turns, declared intents, gear rules, return leg
- `game/src/render.js` — ASCII map, pass strip, side panel, overlays
- `game/src/shots.js` — the `?shot=` scenes behind the screenshots
- `game/src/main.js` — keyboard input and boot

Art: original ASCII + CSS drawn by the game itself — no external assets, no
libraries, original work (not a fork or port of any roguelike).
