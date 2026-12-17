# Montrose Cross

[Race in Chicago](https://koniho.github.io/monstercross/?stage=montrose-cross) · [See the full lap](screenshots/montrose-map.webp)

Choose a rider and press **Space**. At the whistle, hold **W** to pedal. Steer with **A** and **D**. To reverse the course, open **Stages** with **T**, select the Chicago flag below the Cup maps, then press **Tab** and confirm. Montrose pays race prizes and saves separate times for each direction. In the normal race order, Montrose follows the six Cup rounds. After the beach, [Vegas Inferno](../README.md#vegas-inferno) closes the tour. Cowbell County starts the next pass in the opposite direction. Times from the original 465-metre lap stay in the save as an archive. The longer course starts a fresh pair of records.

![Trackstand riding the packed strip toward the yellow exit beside Lake Michigan](screenshots/montrose-beach.webp)

## Where to make a pass

1. **Take the first bend early.** From the [paved grid](screenshots/montrose-start.webp), the road narrows at the wooden ramp 18 metres past the stripe. Aim left on the forward course as you cross onto the grass. The first rider through the bend takes the $50 holeshot.
2. **Hold the high side of [Cricket Hill](screenshots/cricket-hill.webp).** The grass slopes down to a muddy gutter. Follow the dry wheel tracks on your left going forward and your right in reverse. The skyline sits beyond the bank. The descent opens onto Lake Michigan.
3. **Pedal through both sand bends.** Stay on the dark strip by the lake, to your right going forward or left in reverse. Keep **W** or the pedal stick down. Coasting on either line makes you [fall](screenshots/montrose-fall.webp), even with a boost active. To run, hold **K** or the [**Carry** button](screenshots/montrose-run.webp) before you stop pedaling. You can also hold it during a fall to start running as you get up. Release at the [yellow stripe](screenshots/montrose-exit.webp). Both directions give you 17 metres of grass before the next bend.
4. **Hop twice in the park.** Brake before the first board. The pair sits 9.5 metres apart. Tap **J** once for each plank. In reverse the planks come before the beach.

The [official map](https://chicrosscup.com/content/uploads/2026/12/CourseMap%402x-1024x663.png) and [ChiCrossCup preview](https://www.chicrosscup.com/2026/12/03/2026-montrose-beach-preview/) informed the order of the landmarks and surface changes. The game uses original geometry and artwork for a 505-metre lap. The design brief is [issue 2](https://github.com/koniho/monstercross/issues/2).

## When to shoulder the bike

In the [paired trials](../scripts/montrose-bench.ts), Trackstand starts on a stock bike two metres before the sand. Each pair uses the same approach speed. In the second trial, Trackstand dismounts on entering the sand and remounts at the stripe. The last reading comes six metres beyond the stripe, with both riders back on the bike. These solo trials exclude traffic, sprints and boosts. The entry speeds below are internal simulation values. The sand spans 66.9 metres, about 13.3% of the lap.

| Direction | Speed entering sand | Ride to stripe | Run to stripe | Ride through exit | Run through exit | Faster choice |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Forward | 15.9 m/s | 5.83 s | 6.88 s | 6.27 s | 7.42 s | Ride by 1.15 s |
| Reverse | 15.9 m/s | 5.83 s | 6.88 s | 6.26 s | 7.40 s | Ride by 1.14 s |
| Forward | 9.6 m/s | 10.28 s | 7.13 s | 10.85 s | 7.66 s | Run by 3.19 s |
| Reverse | 9.8 m/s | 10.28 s | 7.13 s | 10.83 s | 7.64 s | Run by 3.19 s |

Carry speed onto the packed strip to beat a runner by just over a second. With a slow entry, shouldering saves over three seconds. Even with a fast entry, the loose line took 10.53 seconds through the exit in both directions.

If you pause or switch tabs on the sand, the whole field waits after you resume until you pedal or carry. Release the pedal during a hop and you keep your trajectory. Start pedaling again by touchdown to stay on the bike.

## Desktop race with seven rivals

The [browser test](../tests/montrose.mjs) uses the stage picker and sends keyboard events in real time in Chrome. On lap one the rider pedals through at speed. On lap two the rider brakes before the sand and runs. On lap three the rider brakes again and stays on the bike. All times below are seconds. The final three columns cover the beach from two metres before the sand to six metres beyond it. Times use the race clock rounded to the nearest hundredth.

| Direction | Lap 1 | Lap 2 | Lap 3 | Finish | Fast ride | Slow run | Slow ride |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Forward | 31.01 | 32.74 | 35.90 | 99.64 | 6.27 | 7.82 | 10.95 |
| Reverse | 31.36 | 33.07 | 36.21 | 100.64 | 6.20 | 7.78 | 10.95 |

Both runs registered the start, lap change, bell lap, six clean hops, all eight finishers and the new lap and race records. The rider brushed the tape four times forward and three times in reverse. Both races continued to Vegas in the same direction after the shop.

## How the rhythm compares

All courses used clear weather, the same stock rider, seven opponents, seed 335 and identical steering and action rules. A turn begins where the next ten metres change heading by at least 0.5 radians. Decision gaps measure the first lap between bends, jumps, run-ups, sprint gates and entries to sand, ice, mud or water. The test groups marks less than 12 metres apart. Recovery measures the time from deliberately hitting the first plank until the rider is back at 10 m/s, using seed 777. All columns are in seconds. F and R mean forward and reverse.

| Course | Lap 1 | Lap 2 | Lap 3 | First turn | Median gap | Longest gap | Recovery |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Cowbell County F | 24.60 | 24.11 | 23.35 | 0.66 | 1.68 | 3.87 | 1.16 |
| Cowbell County R | 24.91 | 23.54 | 23.44 | 1.73 | 1.57 | 3.17 | 1.47 |
| Citadel Grind F | 34.40 | 34.50 | 33.84 | 5.13 | 1.87 | 3.32 | 1.35 |
| Citadel Grind R | 33.98 | 33.71 | 33.43 | 1.75 | 1.80 | 3.80 | 1.47 |
| Costa Blanca F | 22.78 | 22.64 | 21.80 | 1.63 | 1.47 | 2.67 | 1.47 |
| Costa Blanca R | 23.34 | 23.32 | 22.67 | 3.53 | 2.23 | 3.42 | 1.47 |
| Dune Patrol F | 29.09 | 28.82 | 27.84 | 0.77 | 1.76 | 3.86 | 1.18 |
| Dune Patrol R | 29.58 | 28.68 | 27.83 | 1.06 | 2.02 | 4.26 | 1.25 |
| Blackwater F | 31.43 | 30.23 | 28.31 | 4.34 | 2.26 | 4.78 | 1.47 |
| Blackwater R | 31.21 | 29.87 | 28.26 | 1.65 | 1.80 | 5.20 | 1.47 |
| Frostbite Pass F | 30.99 | 30.87 | 30.14 | 2.60 | 1.44 | 2.39 | 1.47 |
| Frostbite Pass R | 31.51 | 30.93 | 30.88 | 1.74 | 1.42 | 2.80 | 1.47 |
| Montrose Cross F | 33.01 | 32.76 | 32.40 | 1.27 | 1.72 | 6.63 | 1.47 |
| Montrose Cross R | 33.04 | 32.92 | 32.38 | 1.12 | 1.56 | 6.49 | 1.47 |
| Vegas Inferno F | 30.93 | 31.54 | 30.85 | 3.00 | 1.77 | 3.47 | 1.47 |
| Vegas Inferno R | 33.57 | 31.31 | 31.27 | 1.69 | 1.68 | 5.68 | 1.00 |

The Cup courses span 22.64 to 34.50 seconds on lap two. Montrose is near the long end of the range and reaches the first turn in under 1.3 seconds. The timing test counts the sand as one long section. Its two gentle bends fall below the turn threshold. Repeating the test with each course’s own weather widened the Cup range to 22.64 to 36.33 seconds. Montrose kept the same splits. The [stage benchmark](stage-scores.md#montrose-cross) also tests slower reactions and missed hops.

These are automated runs. A driver that knows the route can pull clear of the stock field. The slower driver finished third or fourth across six trials. The public build passed the [Pages checks](../tests/pages.mjs) in desktop Chrome and mobile emulation. The offline HTML also remembered the reverse direction after a reload and kept Cowbell County as the next Cup round. Human playtesting and a physical phone check are still open.

## Repeat the checks

```sh
node scripts/montrose-bench.ts
node scripts/stage-bench.ts --pace
node --test tests/montrose.test.ts
npm run test:montrose
npm run test:montrose -- --reverse
```

The desktop test uses the normal race clock and live rivals, so its splits can vary. Run the [full suite](../README.md#checks) to check the Cup, touch controls, camera, audio, offline build and Pages release.
