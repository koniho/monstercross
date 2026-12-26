# Three race decisions to try in MonsterCross

These are prototype proposals. The timings below measure the existing game at `d7809bd` with a stock bike.

## 1. Blackwater bike exchange

**Would you give up a place for a clean bike?** At the [Dublin World Cup](https://www.ucicyclocrossworldcup.com/en/news/van-empel-wins-after-an-exciting-duel-with-pieterse-in-dublin), Pieterse attacked while Van Empel changed bikes. On the last lap, Pieterse had to chase after her own swap.

Try a short pit lane beside the dirt straight, 221–235 m into Blackwater, about 191–205 m in reverse. Flag both ends yellow, with a mechanic holding a matching spare. Steer in, hold **K** or **Carry**, run through the exchange and release to remount. A rival who stays out can spend stamina to attack. The lane compresses the [UCI pit layout](https://assets.ctfassets.net/761l7gh5x5an/3X0PPNdbWNAhMGaZzKly8J/c1ffde19720611fa2fddae4e4601845b/5-CRO-20260701-E.pdf#page=11) to fit a 426 m lap.

Track mud clogging the bike separately from the rider's dirty kit and the ruts in the ground. Riding through fresh peat adds drag. Carrying keeps the wheels clear. Let riders see the packed fork and hear the tire rub. A swap clears the bike and keeps every upgrade.

**First test.** A 14 m carry in the middle of a 26 m segment already costs 0.45 s forward and 0.44 s reverse against ordinary pedaling. That excludes steering into the lane and the exchange itself. Start with a moving handoff. A heavily clogged bike should earn the time back over the next sector. A clean one should lose time. Check the handup at 216.6 m and leave room to set up for the planks in reverse.

## 2. Dune Patrol sand bowl

**Can you carry speed up the far bank?** [At Zonhoven](https://www.ucicyclocrossworldcup.com/en/news/van-der-poels-dominance-in-zonhoven-cyclo-cross-showdown), Van der Poel rode up a section that forced rivals off their bikes. Dune Patrol already dips from 4.7 m to 0.3 m and back to 4.5 m through a sandy hairpin.

Make the two faces steeper, crowd the rim and put the photographer low in the bowl. Shape a wide, firm arc around a short, loose inside line. Hold **J** to sprint around the outside or cut inside on foot with **K** if someone blocks the exit. Show the lines with tire texture, churned sand and sliding riders.

**First test.** Over 50 m, median time sprinting toward the packed line was 3.15 s forward versus 4.41 s running the exit climb. In reverse it was 4.50 s versus 4.44 s. Start by improving the reverse approach. Test both directions at speed and behind a stalled rival. A clean ride should win in open space and the inside run should win in traffic.

## 3. A lap-one sprint prize

**Burn a Crossed Heart now or save it for the bell lap?** The [2025–26 X²O Trofee rules, article 5](https://x2otrofee.be/wp-content/uploads/sites/133/2025/09/Reglement-X2O-Badkamers-trofee-veldrijden-2025-2026.pdf#page=3) awarded time bonuses at the end of lap one and for fastest laps. Try a cash prize on Costa Blanca. Have a marshal hang the prize on the finish gantry for lap one. Give two sprinters a reason to go early and let a third rival sit on their wheel.

**First test.** In 48 paired simulations, spending a can late in lap one changed the leader once. A three-place prize would have improved the player's payout four times. Test rival attacks and staggered prizes before adding cash. Rank riders by their interpolated crossing times in [Race](../src/game/race.ts). Check near ties and restarts. Pay once through the existing shop earnings. Keep the holeshot, records, stage unlocks and Cup points independent.

## Other experiments

- [Chicago Relay Cross](https://www.xxxracing.org/relay-cross-chicago/) was organized by a [team founded by bike messengers](https://www.xxxracing.org/mission-history/). Pair couriers in the park and switch the player to the waiting teammate each lap.
- Put a [tape spiral](https://www.madscramble.org/course) in Training. Ride the long arc or dismount to pivot through the tight center.
- Use a [top-tube lift for short barriers](https://usacycling.org/article/complete-guide-to-getting-started-in-cyclocross) and a shoulder carry for long runs. Let the same **Carry** input cover both.
- Stage a [Campton-style costume race](https://chicrosscup.com/2018/10/30/ccc-tuesday-updates-20181030/) with a special Palmarès print for catching a costumed rival in frame.

## Timing method

Solo runs used [ride](../src/game/physics.ts) at 120 Hz and the [steering test driver](../tests/steering.ts), seed 335, center start, 15 m/s entry and no pickups. Blackwater used 216–242 m, with the same physical interval reversed. Dune Patrol used 32–82 m, with start times spaced every 0.25 s from 0 to 5.75 s to sample 24 wind timings. Sprint targeted `sandLine` at the driver's lookahead. The other rider aimed for center, pedaled to the low point and carried over 50–75 m forward or 50–37 m in reverse, measured in forward course coordinates. Times exclude rivals and human reaction delays.

Costa Blanca used all eight racers, seeds 335–346 in both directions and the [rival driver](../src/game/ai.ts) in the player slot. Launch delays cycled through 0.62, 0.12 and 0.26 s. The player reserved drinks for lap three except for one use in the last 32 m of lap one in the attack runs. The test rider won 48 of 48 races at beginner difficulty and 12 of 48 at the stock bike difficulty cap. Human playtests should cover a wider range of riding skills.
