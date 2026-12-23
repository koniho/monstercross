# Stage benchmark

**17 of 18 routes pass.** Both directions of the longer Blackwater circuit pass. The last finisher on Jingle Cross forward takes 164.92 seconds, just over the benchmark limit. The same finish time was recorded before the Blackwater change. Players have no time limit.

These are simulated design checks. A person rated the first stage. Only playtesting can establish whether a person enjoys the new ones more.

## How to reproduce

Run from the repository root with Node.js 22.18 or newer.

```sh
npm run test:stages
node scripts/stage-bench.ts --baseline
node scripts/stage-bench.ts
node scripts/stage-bench.ts --json
node scripts/stage-bench.ts --pace
node scripts/stage-bench.ts --cup
node scripts/montrose-bench.ts
node scripts/steering-bench.ts
node --test tests/stage-lines.test.ts tests/elevation.test.ts tests/descent.test.ts tests/mud.test.ts tests/montrose.test.ts
```

Use `npm run test:stages` to run the benchmark and the separate thumb control check. The baseline option scores the [original recorded measurements](stage-before.json) through the same formula without requiring an older checkout. A normal run simulates all eighteen routes and exits unsuccessfully if a redesigned route misses the target or a hard check. The JSON option includes per-seed results, every rider's time, raw speed percentiles, tape hits and point contributions. For courses with a main climb, `line.hill` also gives first-lap distances, ride times and seconds on the bank. The pace report times every route in clear weather and again in its usual conditions. The beach trial isolates the cost of riding and carrying. The last command checks the mechanics in isolation and repeats all sixteen routes outside Cowbell County with level-three parts and experienced opponents.

## Definition set before tuning

The player's estimate of 6/10 for Cowbell County forward is the one subjective anchor. The target was **at least 8.00/10 for each new route, forward and reverse independently**, plus the checks below. Use unrounded values throughout.

For each route use the following raw points. Clamp every fraction to [0, 1] before multiplying. A single flat speedway cannot score highly just by being fast. A slow obstacle course also needs enough sustained speed to pass.

| Weight | Observation | Full credit |
| --- | --- | --- |
| 2.5 | Signature. Largest fraction of the lap spent on any one of cobbles, mud, sand, ice, or grades of at least 18% in either direction, sampled every metre | 36% of lap |
| 2.5 | Choice. Fraction of solo race time saved by following visible lines and using the steps instead of the middle and ramp | 8% saving |
| 1.5 | Variation. 90th minus 10th percentile ridden speed on the line after the first two seconds | 7.5 m/s spread |
| 1.5 | Flow. Mean progress around the lap including launch | Scale linearly from zero points at 9 m/s to full points at 15 m/s |
| 1 | Timing. Fraction of board hops landed cleanly across both solo races | 12 of 12 on pairs, 18 of 18 in Vegas |
| 1 | Racing. Fraction of active rider samples within 12 m longitudinally of another active rider. Sample at 4 Hz from two seconds until player finish across seeded races | 65% |

B is the original raw forward Cowbell total, frozen at 6.946135606984913. Convert raw total R to 6R/B for R ≤ B, or 6 + 4(R − B)/(10 − B) otherwise. The conversion pins 0, 6 and 10, preserves rank, and applies uniformly to all routes and both runs.

**Hard checks** for the redesigned courses require every solo hop on the chosen line (six for a pair, nine for the Vegas triple), at least 10 m/s solo on the middle line and eight finishes in each of three seeded races. Players can take as long as they need to finish. The benchmark allows 140 simulated seconds for the last rider. It scales that check with lap length at Jingle Cross (about 164 s for 627 m), Hoogerheide (175 s for 655 m) and Blackwater (232 s for 886 m). In the last seed the player starts one second late and intentionally misses the first hop to test recovery. The simulation uses only ordinary controls. The driver can see the map and reacts 20 times a second. Its reaction time and knowledge are optimistic. Close racing between two AI riders also counts, so proximity is a pack measure and cannot establish how competitive an individual player will feel.

The driver steers from a point ahead of the bike and never sets its speed or position. Both solos run three laps on stock parts without cans or hand-ups. They use the same sprint, hop and braking rules. Both brake before the planks and tap separately for each jump. On descents both riders sample the next six metres of bends and brake when the speed and curvature together would carry them wide. This [test driver](../tests/steering.ts) controls only simulated runs. The middle rider takes ramps where available, pedals along the center and tries to sprint through the mud. The other rider runs the stairs, aims for the high bank, snow, gates or smooth strip in Vegas, and shoulders through fresh bogs. In loose sand it takes the inside of the bend and looks for tracks on later passes. It runs through fresh sand at Montrose and can dismount elsewhere when it runs out of stamina. In the full field it can switch to a worn rut, take hand-ups and spend drinks. The driver now looks for traffic instead of following a preset curve. The formula, calibration and seeds 335, 2026 and 777 remain fixed. The comparison includes changes to the riding strategy and physics alongside the layouts.

## Current results

The line rider starts the lift 0.12 seconds before the time needed to shoulder the bike, with a minimum approach of 4.5 metres. The rider releases the bike on the yellow steps. The middle rider takes the ramp on split climbs. Both riders shoulder on The Wall, Sand Ladder, High Roller and the front of De Bult, where the stairs fill both lanes. Trying to pedal up the stairs drains speed and leads to a fall at zero. Riders get up carrying and remount at the crest. They can ride down the steps.

Uphill gravity is 50% stronger. The [slope test](../tests/elevation.test.ts) gives a stock rider a 16 m/s approach and one second of pedalling. Speed drops to 10.86 m/s on a 20% slope and 8.94 m/s on a 35% slope. All eight riders feel the climb. The seeds and scoring formula are unchanged.

| Course | Feature | Middle s | Line s | Saved | Swing | Flow | Hops | Pack | Last s | Raw | /10 | Gates |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Cowbell County F | steep 31.1% | 83.18 | 79.67 | 4.2% | 8.99 | 13.79 | 12 | 71.5% | 101.49 | 8.18 | 7.61 | pass |
| Cowbell County R | steep 32.2% | 83.32 | 79.58 | 4.5% | 9.03 | 13.81 | 12 | 62.5% | 103.93 | 8.31 | 7.78 | pass |
| Citadel Grind F | steep 62.4% | 139.17 | 121.07 | 13.0% | 10.27 | 13.11 | 12 | 78.5% | 139.13 | 9.53 | 9.38 | pass |
| Citadel Grind R | steep 62.2% | 137.42 | 117.15 | 14.8% | 11.39 | 13.55 | 12 | 72.5% | 138.06 | 9.64 | 9.52 | pass |
| Jingle Cross F | steep 40.5% | 135.55 | 120.06 | 11.4% | 13.65 | 15.67 | 12 | 48.1% | 164.92 | 9.74 | 9.66 | fail |
| Jingle Cross R | steep 40.5% | 130.05 | 120.92 | 7.0% | 12.45 | 15.56 | 12 | 55.3% | 161.49 | 9.55 | 9.40 | pass |
| Dune Patrol F | sand 67.9% | 95.45 | 89.44 | 6.3% | 10.29 | 13.17 | 12 | 74.2% | 106.68 | 9.01 | 8.70 | pass |
| Dune Patrol R | sand 68.4% | 94.45 | 88.23 | 6.6% | 10.63 | 13.35 | 12 | 75.3% | 107.22 | 9.15 | 8.88 | pass |
| Blackwater F | mud 32.2% | 200.51 | 184.71 | 7.9% | 10.21 | 14.40 | 12 | 56.6% | 219.12 | 9.42 | 9.23 | pass |
| Blackwater R | mud 32.5% | 206.58 | 190.02 | 8.0% | 8.85 | 13.99 | 12 | 49.4% | 226.63 | 9.27 | 9.04 | pass |
| Frostbite Pass F | ice 51.2% | 118.86 | 108.05 | 9.1% | 10.30 | 14.21 | 12 | 55.3% | 139.17 | 9.65 | 9.55 | pass |
| Frostbite Pass R | ice 51.2% | 121.75 | 103.93 | 14.6% | 11.67 | 14.78 | 12 | 63.8% | 134.03 | 9.93 | 9.90 | pass |
| Montrose Cross F | cobbles 27.1% | 110.21 | 101.59 | 7.8% | 7.74 | 14.91 | 12 | 53.0% | 137.69 | 9.12 | 8.85 | pass |
| Montrose Cross R | cobbles 27.1% | 111.75 | 102.61 | 8.2% | 8.06 | 14.76 | 12 | 61.3% | 129.95 | 9.27 | 9.04 | pass |
| CrossVegas F | cobbles 48.4% | 117.34 | 109.89 | 6.3% | 13.35 | 15.17 | 18 | 52.4% | 136.18 | 9.29 | 9.07 | pass |
| CrossVegas R | cobbles 48.4% | 119.48 | 111.71 | 6.5% | 15.00 | 14.93 | 18 | 59.3% | 138.18 | 9.43 | 9.25 | pass |
| Hoogerheide F | steep 31.5% | 138.33 | 131.62 | 4.8% | 9.50 | 14.93 | 12 | 54.8% | 168.19 | 8.52 | 8.07 | pass |
| Hoogerheide R | steep 31.1% | 136.82 | 127.78 | 6.6% | 10.87 | 15.38 | 12 | 48.1% | 168.44 | 8.97 | 8.65 | pass |

### Cup difficulty

Run `node scripts/stage-bench.ts --cup` to compare 20 forward Cups on stock equipment with the same 20 Cups buying one upgrade between stages. This driver takes the racing line, checks controls at 20 Hz and sprints above 36% stamina when clear of braking and carrying. The purchases cycle through Fitness, Monster Wheels, Drivetrain and Skills. Each Cup starts with a fresh profile. The simulation carries the actual results forward and stops if the next course remains locked. These runs do not affect the scores above.

| Tuning | Purchases | Stage wins out of 120 | Mean lead over fastest rival | Won all six stages | Cup titles |
| --- | --- | ---: | ---: | ---: | ---: |
| Previous | None | 115 | 6.39 s | 17 | 20 |
| Current | None | 85 | 2.57 s | 2 | 20 |
| Previous | One per round | 120 | 9.77 s | 20 | 20 |
| Current | One per round | 112 | 4.32 s | 12 | 20 |

The current runs include the pack’s response to gaps and the new stamina penalties for all riders. Going over the bars empties the reserve. A full sprint can throw a rider about twice as far as a normal approach. The hardest hits take 2.5 times as long to recover from as a slow tumble. Stalling on steps always counts as a low-speed impact. When the approach gets crowded, rivals shoulder before the first plank and run the whole set. On mountain courses, chasing rivals who miss a hop can run the next set. Rolling or falling in sand costs 30% of the stamina left. Recovery starts when the rider gets up.

The stock driver still won on points in every Cup. It won all 20 visits each to Cowbell County and Jingle Cross and 17 of 20 races on Frostbite Pass. Dune Patrol and Blackwater produced the most losses. The figures describe one scripted riding style. Human win rates will vary.

## Earlier measurements

The sections below capture earlier versions of the courses and riding physics. Use the results above for the current game.

### After the redesign

The ten redesigned routes averaged **9.48/10**, up from **5.41/10** on the original layouts. Each one passed the 8.00 target in both directions. Blackwater forward had the smallest margin at 8.72. The original Cowbell County stays fixed at 6.00 forward and 5.87 reverse as the reference. With the extra flyover and longer off-camber hill, the then-current Cowbell layout scores 7.82 forward and 7.66 reverse.

| Course | Feature | Middle s | Line s | Saved | Swing | Flow | Hops | Pack | Last s | Raw | /10 | Gates |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Cowbell County F | steep 31.1% | 76.64 | 73.13 | 4.6% | 6.21 | 15.03 | 12 | 73.9% | 94.73 | 8.33 | 7.82 | pass |
| Cowbell County R | steep 32.2% | 77.02 | 73.77 | 4.2% | 6.10 | 14.90 | 12 | 62.6% | 96.93 | 8.21 | 7.66 | pass |
| Citadel Grind F | steep 62.4% | 115.42 | 106.87 | 7.4% | 7.82 | 14.85 | 12 | 55.0% | 139.52 | 9.62 | 9.50 | pass |
| Citadel Grind R | steep 62.2% | 113.54 | 104.55 | 7.9% | 7.79 | 15.18 | 12 | 51.5% | 133.53 | 9.77 | 9.70 | pass |
| Costa Blanca F | cobbles 62.0% | 77.81 | 68.54 | 11.9% | 12.44 | 18.76 | 12 | 64.3% | 97.83 | 9.99 | 9.99 | pass |
| Costa Blanca R | cobbles 62.0% | 78.00 | 70.41 | 9.7% | 10.40 | 18.26 | 12 | 52.8% | 100.18 | 9.81 | 9.75 | pass |
| Dune Patrol F | sand 67.9% | 85.65 | 79.42 | 7.3% | 6.92 | 14.83 | 12 | 54.7% | 107.79 | 9.46 | 9.29 | pass |
| Dune Patrol R | sand 68.4% | 84.95 | 78.94 | 7.1% | 6.90 | 14.92 | 12 | 65.4% | 109.18 | 9.57 | 9.44 | pass |
| Blackwater F | mud 55.6% | 105.96 | 92.28 | 12.9% | 4.07 | 13.84 | 12 | 69.4% | 112.20 | 9.03 | 8.72 | pass |
| Blackwater R | mud 55.9% | 105.14 | 91.78 | 12.7% | 4.37 | 13.92 | 12 | 62.6% | 111.06 | 9.07 | 8.78 | pass |
| Frostbite Pass F | ice 51.2% | 104.53 | 93.18 | 10.9% | 6.12 | 16.48 | 12 | 64.2% | 133.67 | 9.71 | 9.62 | pass |
| Frostbite Pass R | ice 51.2% | 103.77 | 93.91 | 9.5% | 7.62 | 16.35 | 12 | 68.5% | 132.81 | 10.00 | 10.00 | pass |

## Montrose Cross

Chicago passes the same 8.00 target in each direction. It was added after the Cup redesign, so its scores stay separate from the before and after averages. The benchmark counts the Chicago paving as cobbles. The new 505-metre lap includes 67 metres of sand in two bends. The previous 30-metre straight scored 8.40 forward and 8.52 in reverse. The beach now starts loose. A rider with momentum can follow the grooves cut by the field. If the line is still fresh, running can win. The [Chicago trials](montrose.md) compare riding and running through the shared exit.

| Course | Feature | Middle s | Line s | Saved | Swing | Flow | Hops | Pack | Last s | Raw | /10 | Gates |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Montrose Cross F | cobbles 27.1% | 113.55 | 98.96 | 12.9% | 6.01 | 15.30 | 12 | 53.4% | 133.76 | 8.91 | 8.57 | pass |
| Montrose Cross R | cobbles 27.1% | 114.21 | 99.41 | 13.0% | 6.25 | 15.23 | 12 | 63.8% | 130.09 | 9.12 | 8.84 | pass |

## CrossVegas

The 556 m [night race](../README.md#crossvegas) crosses its own route twice. The 53 m wooden turn rises to 8 m at the center, with a 21° bank across the track. The [elevation test](../tests/elevation.test.ts) sprints through the entire turn on a stock bike in both directions. High Roller rises to 7.25 m and requires a dismount. The [Chrome race](../tests/vegas.mjs) checks that the rider passes over and under both structures in order.

## Hoogerheide

The [woodland test](../tests/elevation.test.ts) samples the track every 25 cm, in both directions. It checks five stretches under six metres wide and at least seven changes of direction. The 192 m section widens from 5.26 m to 9.20 m. The meadow adds four alternating turns across 53 m of mud. Both sides of the ridge have 36 steps. The treads stay level across the road. The downhill turn beyond them slopes toward the muddy outside edge at 30% forward and 24% in reverse.

## Close planks

The [contact tests](../tests/barriers.test.ts) compare seven starting distances across all 18 routes. Each approach uses the first available tap for the next plank. At 19.65 m/s on entry, the rider hit the second plank in **122 of 126** trials. Braking from 21 m/s before the first hop cleared **124 of 126** sets. Carrying cleared **18 of 18**. The gaps are 9.5 m for the pairs and 9.75 m for the triple.

The [Chrome race](../tests/vegas.mjs) uses the same keys as a player. In both directions, lap one earned $77, lap two hit plank two under boost, and lap three cleared all three on foot. The [two-thumb check](../tests/touch.mjs) combines a downward pull and three separate 100 ms taps on the Space button.

## How long the hills last

The solo line rider pedals a stock bike, takes the stairs where available and remounts on yellow. Cricket Hill stays rideable throughout. The clock starts at the foot of each hill. The descent ends at the next valley. The bank can cross a hill, so its time overlaps the ascent and descent. The hill splits do not add points.

| Forward course | Peak above start | Uphill | Downhill | Off camber |
| --- | ---: | ---: | ---: | ---: |
| Cowbell County | 8 m | 39 m in 3.53 s | 36 m in 2.50 s | 3.33 s |
| Citadel Grind | 32 m | 114 m in 10.37 s | 133 m in 7.83 s | 7.50 s |
| Jingle Cross | 30 m | 72 m in 7.94 s | 83 m in 3.75 s | 2.33 s |
| Dune Patrol | 12 m | 60 m in 6.82 s | 32 m in 1.82 s | — |
| Blackwater | 14.2 m | 24 m in 3.07 s | 110 m in 7.92 s | 2.52 s on the first bank |
| Frostbite Pass | 23 m | 124 m in 10.55 s | 105 m in 6.47 s | — |
| Montrose Cross | 10 m | 48 m in 3.91 s | 55 m in 3.27 s | 4.23 s |
| CrossVegas | 14.5 m | 67 m in 5.73 s | 49 m in 3.06 s | 1.41 s |

In reverse, climbing the switchbacks takes 11.91 s at Citadel, 11.72 s at Blackwater and 8.66 s at Frostbite.

## Braking into the switchbacks

The [downhill check](../tests/downhill.test.ts) starts a stock rider at each summit at 21 m/s with no traffic. Both riders pedal and steer toward the middle, correcting for sideways drift on ice. Only one brakes. The keyboard driver holds each input for 50 ms. The touch driver updates the stick 60 times per second. Times are seconds from the summit to the end of the descent. The number in parentheses counts tape contacts.

| Descent | Keyboard, flat out | Keyboard, braking | Thumb stick, flat out | Thumb stick, braking |
| --- | ---: | ---: | ---: | ---: |
| Citadel Grind F | 8.83 (4) | 7.70 (0) | 9.16 (4) | 8.06 (0) |
| Citadel Grind R | 6.68 (2) | 6.08 (0) | 7.21 (3) | 6.26 (0) |
| Frostbite Pass F | 6.72 (3) | 6.47 (0) | 6.38 (3) | 6.19 (0) |
| Frostbite Pass R | 7.19 (3) | 7.10 (0) | 7.24 (4) | 6.84 (0) |

Braking on the approach saved 0.09 to 1.13 seconds and cleared every turn without touching the tape. These are paired simulations with a fixed entry speed. The full-lap driver approaches from below and follows the snow line on ice, so its splits differ.

## Reading the results

F and R denote forward and reverse. Middle and Line are elapsed times for three solo laps in seconds. Swing and Flow are speeds in metres per second. Last is the slowest of 24 stock finishes on that route. The Gates column checks completion and recoverability separately from score. Course fractions vary slightly with direction because whole-metre samples start at the stripe and the lap length is fractional.

In the original ten-route comparison, the mean time saved by choosing a line grew from 1.29% to 9.73%. Speed spread grew from 3.35 to 7.45 m/s. Across the ten redesigned routes, the two solo runs cleared 120 of 120 planned plank hops. The line rider stayed clear of the tape on seven routes. The other runs had one contact on Dune Patrol forward and four across both Frostbite directions. All 240 seeded stock finishes and all 80 upgraded finishes passed the 140-second limit. The slowest stock finish took 139.52 seconds.

- **Citadel Grind** reaches 32 m before the switchbacks. The 133 m descent has four alternating turns. The next bank tilts by up to 24 degrees.
- **Costa Blanca** is fastest. The second gate can give you enough speed to launch off Skyline. Aiming for the gates and running the steps saved 11.9% forward and 9.7% reverse.
- **Dune Patrol** alternates wind exposure, shelter and two steep climbs. The Sand Ladder puts the ramp on the shorter inside bend in one direction and on the longer outside bend in the other.
- **Blackwater** rewards early dismounts and well-timed releases. On the current circuit, the [middle bog test](../tests/mud.test.ts) covers 54.1 m to the remount point. In clear weather a sprint took 8.72 seconds on fresh mud and 3.88 seconds in a twice-ridden rut. Running took 4.47 seconds.
- **Frostbite Pass** pairs a steep jump with a winding descent from the higher stair climb. The final slalom follows the lodge turns even when the length of the climb changes.

Mean pack proximity stayed close to the original 60.9% at 60.8%. Costa Blanca forward and Frostbite reverse round to 9.99 and 10.00. The ceiling makes further gains there hard to interpret. This benchmark can reward a shortcut that is too powerful. The player-specific proximity figures below help surface races where the player spends a long time alone.

## Mobile steering

A long swipe used to leave the stick pinned at the edge. On an 844 × 390 screen, the simulated thumb could drag 110 pixels from its starting point and have to travel 65 pixels back before the bike responded. The stick now starts to unwind after about 9 pixels. A wider neutral zone absorbs small movements. Rider uses an upper semicircle. The flat edge lets you steer while coasting. Both steering modes use a separate Brake button.

The [steering test](../scripts/steering-bench.ts) rides one lap against seven rivals on each of the 16 routes using seeds 335, 777 and 2026. Every 200 ms the driver aims for the next bend. Its thumb starts moving about 67 ms later. The model adds a downward arc to each turn, overshoots the intended reach by 15% and adds jitter on both axes. It brakes for descents and close planks. A reversal counts when the steering crosses from above 10% on one side to above 10% on the other.

The first comparison used 14 routes. Both versions below used pull-down braking, which has since been retired.

| Mean per simulated lap | Previous controls | New controls |
| --- | ---: | ---: |
| Tape hits | 0.786 | 0.405 |
| Steering reversals | 35.8 | 21.7 |
| Braking outside intended pulls | 2.142 s | 0.298 s |
| Distance from the course center | 1.041 m | 0.824 m |
| Lap time | 34.602 s | 32.504 s |

The last check with pull-down braking used 16 routes and the tighter planks. Over the same 48 simulated laps, changing the Rider stick reduced time spent braking outside intended pulls from **0.406 to 0.192 seconds** per lap. Reversals fell from 21.9 to 18.3 and tape hits fell from 0.292 to 0.271. Mean distance from center fell from 0.796 m to 0.774 m. Mean lap time fell from 33.266 to 33.041 seconds.

### Rider and Screen steering

Run `node scripts/steering-bench.ts --compare` to try six other seeds on all 16 routes. Each row covers 96 laps. The Rider thumb pushes up to pedal, with a small downward arc on turns. Both drivers use the same brake button. Choose Rider or Screen in [mobile Controls](../README.md#play-on-a-phone). The same choice applies to Training and every stage.

| Mean per lap | Stick travel in CSS pixels | Tape hits | Steering reversals | Braking outside button holds | Distance from center | Time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Rider, semicircle | 2,401 | 0.208 | 18.6 | 0 s | 0.793 m | 35.515 s |
| Screen, button | 1,868 | 0.531 | 21.8 | 0 s | 0.772 m | 35.776 s |

Screen used 22% less stick travel than Rider. It averaged 0.32 more tape hits and took 0.26 seconds longer per lap. The simulation points at the next stretch of track through the moving race camera. It knows which way to turn when the bike faces the camera and always finds the brake button. To compare the two layouts by feel, try the same [Training](https://koniho.github.io/monstercross/?stage=training) drill twice. Change modes in **Pause → Controls** between attempts.

## Slower reactions and recovery

The [thumb control test](../scripts/stage-touch.ts) runs separately from the score with three other seeds, 2147, 5891 and 99. It updates the stick every 200 ms in eighths of the available travel and waits at least 350 ms to start. This rider takes the ramp on split climbs, lifts early for full-width stairs, aims near the center, carries through mud, skips the first plank hop and taps the middle button for 100 ms at the remaining hop prompts. It sprints on loose sand, releases in time for the next hop and brakes before steep bends. It never uses a can. The driver already knows where each bend starts, which gives it an advantage over a first-time player.

All 54 slower-reaction runs finished in **84.4 to 141.1 seconds**. Every route included at least one crash at the first plank. At lower speed the rider stumbles. After a hard impact the test checks that the thud coincides with ground contact.

The driver touched the tape 3 to 8 times at Citadel and up to 6 times at Frostbite. At Jingle Cross the longest contact lasted 0.13 seconds forward and 0.27 seconds in reverse. On the reverse routes the driver spent 87% to 97% of Citadel and 26% to 87% of Frostbite within 12 m of a rival.

At Montrose the rider finished first or second in both directions. Three laps took 113.9 to 115.9 seconds forward and 111.7 to 116.8 in reverse. Across the six runs the rider spent 66% to 95% of each race within 12 m of a rival.

The six CrossVegas trials took 118.6 to 121.7 seconds. After the deliberate miss the driver cleared seven or eight planks forward and eight in reverse. The test rider finished second in all six races.

At Hoogerheide the six trials with delayed steering took 138.9 to 141.1 seconds. The rider finished first in both directions and spent at most 0.17 seconds pinned against the tape.

## Before the redesign

| Course | Feature | Middle s | Line s | Saved | Swing | Flow | Hops | Pack | Last s | Raw | /10 | Gates |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Cowbell County F | steep 23.2% | 74.29 | 71.33 | 4.0% | 3.04 | 15.41 | 12 | 63.9% | 95.26 | 6.95 | 6.00 | pass |
| Cowbell County R | steep 22.4% | 73.08 | 70.87 | 3.0% | 4.37 | 15.51 | 12 | 60.0% | 95.58 | 6.80 | 5.87 | pass |
| Citadel Grind F | steep 15.6% | 72.71 | 71.34 | 1.9% | 3.94 | 15.11 | 12 | 69.6% | 94.95 | 5.96 | 5.15 | pass |
| Citadel Grind R | steep 15.0% | 71.45 | 71.40 | 0.1% | 2.75 | 15.10 | 12 | 64.8% | 95.07 | 5.12 | 4.42 | pass |
| Costa Blanca F | cobbles 32.3% | 75.57 | 75.57 | 0.0% | 5.01 | 16.08 | 12 | 55.4% | 100.92 | 6.60 | 5.70 | pass |
| Costa Blanca R | cobbles 32.1% | 75.15 | 75.15 | 0.0% | 4.73 | 16.17 | 12 | 49.5% | 103.55 | 6.44 | 5.56 | pass |
| Dune Patrol F | sand 50.4% | 79.68 | 77.47 | 2.8% | 2.35 | 15.20 | 12 | 64.0% | 110.79 | 7.32 | 6.49 | pass |
| Dune Patrol R | sand 50.4% | 81.33 | 78.58 | 3.4% | 3.41 | 14.99 | 12 | 48.7% | 111.97 | 7.49 | 6.71 | pass |
| Blackwater F | mud 27.7% | 86.20 | 86.00 | 0.2% | 3.75 | 14.85 | 12 | 62.7% | 113.41 | 6.17 | 5.33 | pass |
| Blackwater R | mud 27.2% | 86.28 | 85.71 | 0.7% | 3.72 | 14.90 | 12 | 58.4% | 114.28 | 6.21 | 5.37 | pass |
| Frostbite Pass F | ice 14.0% | 80.68 | 79.92 | 0.9% | 1.67 | 14.75 | 12 | 67.9% | 107.44 | 5.04 | 4.35 | pass |
| Frostbite Pass R | ice 14.0% | 81.05 | 78.66 | 2.9% | 2.19 | 14.99 | 12 | 68.4% | 104.22 | 5.82 | 5.03 | pass |
