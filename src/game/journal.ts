// Indexed by race finish, independent of points in the Cup.
// Older albums have no recorded placing. These lines fit any race.
const anyFinish = [
  'I owe the pit crew beer.',
  'My socks used to be white.',
  'Next time, less hot sauce.',
  'I think I swallowed a bug.',
]

export const journalLines: readonly (readonly string[])[] = [
  // 1st
  [
    'I won. Check it again.',
    "First beer's on me.",
    'Ma, I beat all seven.',
    'Guess I owe my legs a pint.',
    'I won on a bent rim.',
    "First. Don't tell my boss.",
    anyFinish[0],
    'Dad, frame the results!',
    'I get the tall box!',
    'Won it. Still late to work.',
    'My boss owes me twenty.',
    'No wheel left to chase.',
    'Fastest courier in town.',
  ],
  // 2nd
  [
    'Beat six. Forgot one.',
    "I'd like one more lap.",
    'I towed the winner. Great.',
    'Missed by a tire knob.',
    'I blinked at the line.',
    'Next time I throw the bike.',
    'So close I know their socks.',
    'I prefer silver anyway.',
    'First one to lose. Lovely.',
    'I led all the wrong bits.',
    'I want that sprint back.',
    'I got the smaller check.',
    'I can still see that tire.',
  ],
  // 3rd
  [
    'Bronze matches my chain.',
    'Snuck onto the box.',
    "Five behind. I'll take it.",
    'I got the short stool.',
    'Third gets a beer, right?',
    'Made it. Scoot over.',
    'Two faster. Five louder.',
    'My socks made the podium.',
    'Third. By a spoke.',
    'Third. My knees are smug.',
    'I can see my bar from here.',
    'Do I get to keep the block?',
    'Pipped fourth. Sorry, pal.',
  ],
  // 4th
  [
    'I hate counting to four.',
    'One spot shy of free fizz.',
    "My podium's in the car.",
    "Fourth. Where's my crate?",
    'I clapped through my teeth.',
    'Best seat on the grass.',
    'I brought my own step.',
    "I'll take a wooden medal.",
    'One more gear. Just one.',
    'I could smell the podium.',
    'Top half. Just.',
    'Who stopped at three?',
  ],
  // 5th
  [
    'Fifth. I blame breakfast.',
    'I won the slow heat.',
    'My legs clocked out early.',
    'My sprint starts tomorrow.',
    'Four ahead. Three heckling.',
    'They dropped me mid-heckle.',
    'I passed my lunch twice.',
    anyFinish[2],
    "I should've run that bit.",
    anyFinish[1],
    'Fifth on purpose. Honest.',
    'I owe my chain an apology.',
  ],
  // 6th
  [
    'Sixth. Nice view of backs.',
    'I beat two and a hangover.',
    'My legs filed a complaint.',
    'Five ahead. I took notes.',
    'I found all the bad lines.',
    'I peaked at the whistle.',
    anyFinish[3],
    'Two people want a rematch.',
    'I miss my other lungs.',
    'I was fast in the warmup.',
    'My brakes had a great day.',
    'Beat two. Both had flats.',
  ],
  // 7th
  [
    'I beat one. We hugged.',
    'Seventh beats walking home.',
    'One rider liked my pace.',
    'Almost last. Almost.',
    'Lost six races. Won one.',
    'Barely dodged the broom.',
    'I saved my kick for work.',
    'At least I had company.',
    'I owe eighth a round.',
    'My one pass was glorious.',
    'One person ate my dust.',
    'One more lap? No thanks.',
  ],
  // 8th
  [
    'Last. Still got paid.',
    'I got a private bell lap.',
    'I helped them pull tape.',
    'I drafted the broom van.',
    'Please save me a waffle.',
    'I let the whole town pass.',
    'Eight out of eight, baby.',
    'I stopped for a hot dog.',
    'My own lanterne rouge.',
    'Last. First to the chips.',
    'I cooled down mid-race.',
    'I heard them packing up.',
    'I won the ride home.',
  ],
]

// Draw without replacement for each place. Remember each pick until
// the book closes, so a swipe back doesn't change the rider's story.
export class Journal {
  private readonly pages = new Map<string, string>()
  private readonly bags = new Map<readonly string[], { pool: string[]; last?: string }>()

  close() {
    this.pages.clear()
  }

  entry(key: string, place?: number) {
    const seen = this.pages.get(key)
    if (seen) return seen
    const lines = place ? (journalLines[place - 1] ?? anyFinish) : anyFinish
    let bag = this.bags.get(lines)
    if (!bag) {
      bag = { pool: [] }
      this.bags.set(lines, bag)
    }
    const { pool, last } = bag
    if (!pool.length) pool.push(...lines)
    // Don't repeat the last line when a bag refills.
    const skip = last ? pool.indexOf(last) : -1
    const draw = Math.floor(Math.random() * (pool.length - Number(skip >= 0)))
    const [line] = pool.splice(skip >= 0 && draw >= skip ? draw + 1 : draw, 1)
    bag.last = line
    this.pages.set(key, line)
    return line
  }
}
