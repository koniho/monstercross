# Montrose Cross

[Race in Chicago](https://koniho.github.io/monstercross/?stage=montrose-cross) · [See the full lap](screenshots/montrose-map.webp)

Choose your rider, open **Stages** and select the Chicago flag. Once you’ve completed a season, **Tab** switches direction. Press **J** to confirm. At the whistle, hold **W** to pedal. Steer with **A** and **D**. Montrose pays race prizes and saves separate times for each direction. In **Stages**, Montrose follows the six Cup rounds. After the beach, ride [Hoogerheide](world-cup.md#hoogerheide-noord-brabant), [CrossVegas](../README.md#crossvegas) and [Alley Cat](../README.md#start-a-season). The next pass starts at Cowbell County and changes direction if you’ve unlocked Reverse. In **Start Season**, Hoogerheide takes the seventh spot and Montrose stays available separately. Times from the original 465-metre lap stay in the save as an archive. The longer course starts a fresh pair of records.

![Trackstand following tire tracks through the beach beside Lake Michigan on lap three](screenshots/montrose-beach.webp)

## Where to make a pass

1. **Take the first bend early.** From the [paved grid](screenshots/montrose-start.webp), the road narrows at the wooden ramp 18 metres past the stripe. Aim left on the forward course as you cross onto the grass. The first rider through the bend takes the $50 holeshot.
2. **Hold the high side of [Cricket Hill](screenshots/cricket-hill.webp).** The grass slopes down to a muddy gutter. Follow the dry wheel tracks on your left going forward and your right in reverse. The skyline sits beyond the bank. The descent opens onto Lake Michigan.
3. **Read the sand.** On the [first pass](screenshots/montrose-fresh.webp) the whole beach is loose. Sprint or dismount. Ordinary pedaling in loose sand leads to a fall in about two seconds. Tires pack down a darker groove that you can follow on later laps. Its position depends on where the riders went. Keep **W** or the pedal stick down. Coasting anywhere on the beach makes you [fall](screenshots/montrose-fall.webp), even with a boost active. A fall takes 30% of your remaining stamina. To run, hold **K** or the [**Carry** button](screenshots/montrose-run.webp). Keep pedaling until the bike is on your shoulder. You can also hold it during a fall to start running as you get up. Release at the [yellow stripe](screenshots/montrose-exit.webp). Both directions give you 17 metres of grass before the next bend.
4. **Hop twice in the park.** Brake before the first board. The pair sits 9.5 metres apart. Tap **J** once for each plank. In reverse the planks come before the beach.

The [official map](https://chicrosscup.com/content/uploads/2026/12/CourseMap%402x-1024x663.png) and [ChiCrossCup preview](https://www.chicrosscup.com/2026/12/03/2026-montrose-beach-preview/) informed the order of the landmarks and surface changes. The game uses original geometry and artwork for a 505-metre lap. The design brief is [issue 2](https://github.com/koniho/monstercross/issues/2).

## When to shoulder the bike

In the [paired trials](../scripts/montrose-bench.ts), Trackstand starts on a stock bike two metres before the sand. Each pair uses the same approach speed. The rider follows a groove packed by three earlier passes. The runner dismounts on entering fresh sand and remounts at the stripe. The last reading comes six metres beyond the stripe, with both riders back on the bike. These solo trials exclude traffic, sprints and boosts. The entry speeds below are internal simulation values. The sand spans 66.9 metres, about 13.3% of the lap.

| Direction | Speed entering sand | Ride to stripe | Run to stripe | Ride through exit | Run through exit | Faster choice |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Forward | 15.9 m/s | 5.88 s | 6.98 s | 6.33 s | 7.57 s | Ride by 1.24 s |
| Reverse | 15.9 m/s | 5.88 s | 6.99 s | 6.33 s | 7.55 s | Ride by 1.22 s |
| Forward | 9.6 m/s | 10.28 s | 7.25 s | 10.85 s | 7.83 s | Run by 3.02 s |
| Reverse | 9.8 m/s | 10.28 s | 7.26 s | 10.83 s | 7.82 s | Run by 3.01 s |

Carry speed into a groove to beat a runner by just over a second. With a slow entry, shouldering saves over three seconds. On fresh sand, trying to pedal all the way without sprinting caused repeated falls. Even with the faster approach, it took about 18.4 seconds to clear the exit.

If you pause or switch tabs on the sand, the whole field waits after you resume until you pedal or carry. Release the pedal during a hop and you keep your trajectory. Start pedaling again by touchdown to stay on the bike.

## Desktop race with seven rivals

The [browser test](../tests/montrose.mjs) uses the stage picker and sends keyboard events in real time in Chrome. On lap one the rider sprints into fresh sand and then dismounts. On lap two the rider brakes before the sand and runs. On lap three the rider follows the groove left by the field. Entry speed and traffic also affect the times. All times below are seconds. The final three columns cover the beach from two metres before the sand to six metres beyond it. Times use the race clock rounded to the nearest hundredth.

| Direction | Lap 1 | Lap 2 | Lap 3 | Finish | Sprint then run | Run | Ride the groove |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Forward | 34.31 | 33.86 | 31.09 | 99.26 | 8.57 | 7.92 | 5.78 |
| Reverse | 34.95 | 34.73 | 31.88 | 101.56 | 8.57 | 7.90 | 5.77 |

Both runs registered the start, lap change, bell lap, six clean hops, all eight finishers and the new lap and race records. Both races continued to Vegas in the same direction after the shop.

## How the rhythm compares

All courses used clear weather, the same stock rider, seven opponents, seed 335 and identical steering and action rules. A turn begins where the next ten metres change heading by at least 0.5 radians. Decision gaps measure the first lap between bends, jumps, run-ups, sprint gates and entries to sand, ice, mud or water. The test groups marks less than 12 metres apart. Recovery measures the time from deliberately hitting the first plank until the rider is back at 10 m/s, using seed 777. All columns are in seconds. F and R mean forward and reverse.

| Course | Lap 1 | Lap 2 | Lap 3 | First turn | Median gap | Longest gap | Recovery |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Cowbell County F | 26.82 | 26.44 | 25.00 | 0.67 | 1.54 | 4.06 | 2.11 |
| Cowbell County R | 27.29 | 25.78 | 25.36 | 1.73 | 1.54 | 3.14 | 2.26 |
| Citadel Grind F | 38.20 | 38.15 | 37.68 | 5.48 | 1.97 | 3.77 | 2.29 |
| Citadel Grind R | 37.84 | 37.11 | 36.61 | 1.76 | 2.20 | 4.51 | 2.75 |
| Costa Blanca F | 23.29 | 23.37 | 22.44 | 1.63 | 1.76 | 2.78 | 2.93 |
| Costa Blanca R | 23.89 | 23.65 | 22.64 | 3.54 | 2.12 | 3.61 | 3.18 |
| Dune Patrol F | 30.70 | 29.13 | 28.76 | 0.78 | 2.38 | 3.56 | 1.52 |
| Dune Patrol R | 29.98 | 28.15 | 28.23 | 1.06 | 1.82 | 4.88 | 1.76 |
| Blackwater F | 31.68 | 29.52 | 28.02 | 4.38 | 2.22 | 5.00 | 2.08 |
| Blackwater R | 31.61 | 29.26 | 28.32 | 1.64 | 1.76 | 5.44 | 2.41 |
| Frostbite Pass F | 34.53 | 34.54 | 33.21 | 2.75 | 1.45 | 3.51 | 2.23 |
| Frostbite Pass R | 33.81 | 33.07 | 32.61 | 1.75 | 1.56 | 3.07 | 2.32 |
| Montrose Cross F | 33.75 | 32.06 | 31.28 | 1.27 | 1.75 | 7.92 | 2.12 |
| Montrose Cross R | 34.24 | 32.48 | 32.24 | 1.12 | 1.91 | 7.77 | 2.36 |
| Vegas Inferno F | 32.13 | 31.95 | 31.42 | 3.07 | 1.98 | 3.49 | 2.76 |
| Vegas Inferno R | 33.90 | 32.07 | 31.81 | 1.69 | 2.17 | 5.58 | 2.74 |

The Cup courses span 23.37 to 38.15 seconds on lap two. Montrose is near the long end of the range and reaches the first turn in under 1.3 seconds. The timing test counts the sand as one long section. Its two gentle bends fall below the turn threshold. Repeating the test with each course’s own weather widened the Cup range to 23.37 to 40.61 seconds. Montrose kept the same splits. The [stage benchmark](stage-scores.md#montrose-cross) also tests slower reactions and missed hops.

These are automated runs. A driver that knows the route can pull clear of the stock field. The slower driver finished first or second across six trials. A human playtest on a phone would help check how easy it is to find the emerging groove and decide when to dismount.

## Repeat the checks

```sh
node scripts/montrose-bench.ts
node scripts/stage-bench.ts --pace
node --test tests/montrose.test.ts
npm run test:montrose
npm run test:montrose -- --reverse
```

The desktop test uses the normal race clock and live rivals, so its splits can vary. Run the [full suite](../README.md#checks) to check the Cup, touch controls, camera, audio, offline build and Pages release.
