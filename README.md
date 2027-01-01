# MonsterCross

[Play MonsterCross on GitHub Pages](https://koniho.github.io/monstercross/) · [Train with Mika](https://koniho.github.io/monstercross/?stage=training) · [Scan the phone QR code](docs/monstercross-qr.png)

Pick Trackstand, Jett or Bonk and race seven other bike messengers and mechanics on drop-bar fatbikes. Trackstand is the only one who brought a backpack. Leave the title screen running for a few seconds and Bonk will ask him about it.

**Play in landscape.** On a fresh save, choose **Start** and pick your rider. Back out of the intro or rider picker to see **Start Season** and **Just Race!**. Returning players can resume a saved season, start a new one or pick a track. On your first ride and after **Reset All**, select **Next** and Mika will offer a choice. Pick **Race!** to line up at Cowbell County or **Train** to [practice with Mika](docs/screenshots/first-ride-phone.webp) first. To revisit Training, choose **Just Race!** on the title screen or press **T**, choose a rider, then pick **Get Trained** in the top left. To try the first ride without losing your save, open the game in a fresh private browser window.

![MonsterCross race flyer with a courier in a yellow cap on a pink fatbike](docs/screenshots/title.webp)

[See Bonk roast Trackstand](docs/screenshots/line-up.webp) · [View the custom lettering](docs/screenshots/monstercross-cut.webp) · [See the phone layout](docs/screenshots/title-phone.webp)

[See the race photos](#race-photos) · [Play on a phone](#play-on-a-phone) · [Courses and their World Cup inspirations](docs/world-cup.md) · [Hear 20 seconds from the starting line](docs/crowd.mp3) · [Trackstand](docs/screenshots/trackstand.webp) · [Jett](docs/screenshots/jett.webp) · [Bonk](docs/screenshots/bonk.webp)

Press **Space** or tap **J** to hop. Hold **J** to sprint and **K** to carry. Press **J + K** together to use a Crossed Heart. The stamina bars appear during a sprint, a crash, recovery or a refill. Yellow means sprinting, pink means exhausted and teal means recovering. A separate strip counts down an active boost. [See the keyboard layout](docs/screenshots/controls.webp).

## Sharing on the web

After your first top-three finish, share your course, place, race time and a link to the game. If your browser has no share sheet, choose **Copy result** instead. Nothing is shared automatically. Choose **Continue** to stay on the results screen.

The first season results screen offers the phone editions. On desktop, scan the QR code to [open the phone links](https://koniho.github.io/monstercross/?mobile=1) or continue in a browser. Google Play access is currently for testers. Each automatic prompt appears once per browser when local storage is available. The native apps keep their own store review flow.

## Language

Tap the **globe** on the title screen or open **Settings → Language**. On either screen, press **I** or **LB** to open the list. Choose with the arrows or D-pad, then confirm with **J**, **K** or **A**. Text and voices switch together. You can change them from a paused ride without losing the race or your training progress.

**Automatic** uses the first supported language in your device preferences and falls back to English. Choose Deutsch, English, Español, Français, Italiano or Nederlands to override it. The choice stays on this device across saves and **Reset All**. If storage is blocked, it lasts for the session.

The web game loads the selected dub on demand. The [offline edition](#run-it) and installed apps include all six languages. See the [translation notes](src/i18n/README.md) for cycling terms, voice cues and testing.

## Start a season

Every new season runs forward. You start on a stock bike with an empty wallet. Each of the eight venues runs for three laps in Cat 4-5 and Cat 2-3. World Cup runs for four laps. Alley Cat stays a single bonus lap. All eight are in the season from day one. Your finishing place changes your points. Even eighth place takes you to the next round. Course locks apply only in **Just Race!**. After Frostbite Pass, race [Hoogerheide](docs/world-cup.md#hoogerheide-noord-brabant) in round seven and [CrossVegas](#crossvegas) in round eight.

Your last chance to buy upgrades is after Hoogerheide. CrossVegas decides the standings. Choose **Celebrate** on its podium to go straight to the reunion. All eight riders pass around photos from the season, starting with the shots you kept. Win the World Cup and they throw a medal party first. The top three jump on the podium with gold, silver and bronze, the champion bites the gold, and their friends spray Crossed Heart over the toasts. When you leave, [NEEKO invites you to the Alley Cat](docs/screenshots/neeko.webp). If you leave the invitation with **Esc**, **Resume Season** brings you back to it.

Press **J** or **K**, tap **I’m in!** or use **A** to accept. This final, unscored lap takes you over two Chicago River bridges and around the park fountain. Pass five slow buses and watch for yellow paw signs at five crossings. Two dogs use each crossing and four more circle the fountain. They change pace and try to cut across the leader’s line. Dodge or hop over them. A collision sends you over the bars while the dog keeps running. Under the city, follow Lower Wacker along the river. Look for two **Sugar Rush** donuts on opposite sides of the road between the bins and oil slicks. After the tunnel, watch five parked cars for a blinking light and a warning diamond. You have just over half a second to swerve or brake before the door swings out.

The 3.07 km street circuit has 38 square corners. Six brick alleys cut up to 264 metres off the route. Once you commit to a shortcut, the camera eases into line with the alley. On touchscreens, push up when you see the rider’s back. In the two alleys where you face the rider, the camera pulls back to show more of the road ahead. Push down to keep going. Watch for yellow chevrons as you turn back onto the street.

Hop the rails and follow the painted arrows around the steel dumpsters. The bins stop even a full hop. Ride through a rainbow oil slick and you keep your speed, but the tyres slide wide on the next turn. The yellow **OIL!** badge stays under the timer until the skid starts. Brake before turning for a shorter slide, or countersteer to catch it.

Each shortcut has a **Crossed Heart** handup. Ride close to the volunteer with the heart icon to grab a can. Each rider can collect one can per alley and carry up to five. The **Drops** counter tracks the four cash couriers on the streets.

You can double back in Alley Cat. Steer through a U-turn and pedal with the usual controls. The camera pulls back to the street view as you retrace your route. You can pick up a missed can or cash drop once, then turn around and continue the race. Only forward crossings count toward the finish.

With Reduce Motion on, the camera keeps a steady three-quarter view through the alleys. Four couriers each have a $75 cash drop. Your final race sheet shows how much cash you picked up. The next season starts with an empty wallet. This unsanctioned lap awards no points and stays out of the head-to-head stats.

To practice just the city race, add `?stage=alley-cat` or `?stage=alley-cat&reverse` to the local web URL on localhost or 127.0.0.1. This starts an unranked lap with a stock bike and keeps your season and Cup saves intact.

Earn **15, 12, 10, 8, 6, 4, 2 or 1** points for first through eighth. If riders tie on points, the better finish in the last scoring race wins. Score **80 points in a single completed season** to move that rider up a category. Eight third places do it. One bad race can be covered by a win. Each rider progresses from **Cat 4-5** through **Cat 2-3** to **World Cup**, where the goal is to win the title. You can race any class you’ve opened.

Use **Standings** in the shop to check the points race. Pause with **Esc** or mobile Back to take a break. **Save & quit** keeps finished races, cash and purchases on this device. Use **Left** and **Right** on the title screen and **J** or **K** to confirm. **Resume Season** takes you back to your last stop. **New Season** shows the rider, category and round you’d give up. You can still back out of rider selection. Your old season and bike stay saved until you choose **Race!**.

Only a completed season goes into **Records**. The sheet tracks each finish, race time, points, wins, podiums and head-to-head gaps. A dashed line compares each round with your highest-scoring previous season on the same rider, class and route direction. After a loss, the yellow strip shows how much faster you’d have needed to ride on one course to change the outcome or gain points. Press **J** for **Run it back** to restart immediately with the same rider and class. **K** takes you up a class when available. Your bike, cash and extra cans stay behind.

| Screen | Keyboard | Controller |
| --- | --- | --- |
| Title | Left/right to choose a mode, J or K to confirm, T for Just Race!, R for Records | D-pad left/right, A, X, RB |
| [Rider and category](docs/screenshots/season-picker.webp) | W/↑ for rider, S/↓ for category, A/← and D/→ to change the selection, J or K to race | D-pad up/down for row, left/right to choose, A to race |
| Just Race! | Arrows to pick a course, R to change rider, Tab to reverse after completing a season, J or K to race | D-pad, RB, X, A |
| Shop | Tab opens Standings, Enter races | RB, Y |
| Records | Left/right browses seasons, Tab switches to head-to-head | D-pad, X |
| Results | J starts a rematch, K moves up if unlocked | A, RB |

### Dev panel

On a debug phone, tap **?** on the title screen, then **Dev panel**. On a keyboard, press **H**, **Up**, **J**. The same controls are available in the pause menu. Press Back to return without changing anything.

| Mode | Stages | Rider categories |
| --- | --- | --- |
| My save | Earned | Earned by each rider |
| Lock extras | First two | Cat 4-5 |
| Unlock all | All nine, including Alley Cat | All three, including World Cup |

Under **Practice lap**, choose **Ride Alley Cat** in the **Forward** or **Reverse** direction. Both buttons start an unranked lap on a stock bike in any access mode. Your season checkpoint stays intact.

Each mode has its own progress, season records and Palmarès. A debug build remembers the selected mode. Switching saves returns to the title.

The panel is available in native Debug builds, `npm run dev` and `npm run build:debug` (preview with `npm run preview -- --outDir dist-debug`). Release builds always load **My save**. To check the four web and phone configurations locally, build the regular, debug and native web bundles, then run `npm run test:dev-panel`.

## Ride with Coach Mika

Open the [training field](https://koniho.github.io/monstercross/?stage=training) or choose **Get Trained** on the stage screen after picking your courier. It’s the top-left tile, one step left of Cowbell County. The three-quarter camera looks diagonally across the field and stays pointed the same way as you turn. Mika parks to the left of the starting spot. Her tips stay on screen as you ride away. Ride anywhere. There are no laps, prizes or changes to your Cup.

![Mika watching from the sideline at the three handup tents in Training](docs/screenshots/training.webp)

In your first keyboard lesson, look for **WASD** in the bottom left and **J** and **K** in the bottom right. On a phone, Mika [highlights the touch controls you need](docs/screenshots/training-highlight.webp). In both layouts, the other controls fade but still work. Finish all 14 drills and an [EXIT arrow](docs/screenshots/training-guide.webp) appears under your bike. Follow it around the obstacles and through the gate.

You can leave at any time, even in the middle of a drill. Follow the yellow arrows through the [EXIT gate](docs/screenshots/training-exit.webp) on the north fence between the double planks and the taped turns. On your first ride the gate starts the season with the rider you picked. You can also press **Enter** or tap **Start Season**. On practice visits the gate takes you back to the title screen.

Ride between drills in any order. The yellow arrow on the [field map](docs/screenshots/training-screen.webp) shows where you are facing. Gold brackets mark the next obstacle or handup when it’s across the field. The tent icons match the handups on the field. A checkmark covers an unavailable handup until you can take it again.

The 14 drills include pedaling, steering, braking, sprinting, a bunny hop, a sideways landing, carrying and remounting, single and double planks, sand, handups, Crossed Heart, [Taped turns](docs/screenshots/training-turns.webp) and [Hill & descent](docs/screenshots/training-hill.webp). The practice pair gives you extra landing room. Slow down for the tighter race pairs.

If you crash, get back on the bike and keep riding. You can turn around and try the same obstacle again. Completed drills stay checked until you leave the field. The Training pause menu offers Resume, Controls and Title.

Try the hill along the west fence. Keep pedaling at a steady effort. Feel the bike slow down as the camera drops toward the crest, then let it roll down the other side. Try braking just before the bottom. You can ride the hill in either direction.

Ride past the tents from either direction. Each volunteer’s icon shows what you can grab. The Crossed Heart panel slides down while you drink and returns if you have cans left. On a phone, swipe up on **Hop** to use a can. The number beside it shows how many you have left.

On a phone, [scan the Training QR code](docs/monstercross-training-qr.png) and try [Taped turns](docs/screenshots/training-screen.webp). Aim your thumb at the next gap in the tape. Try the same section in the other direction.

## Run it

Use a browser with WebGL 2. To build or serve the game, install Node.js 22.18 or later and npm.

```sh
npm ci
npm run dev
```

Open the local URL Vite prints. Append `?stage=jingle-cross&preview` for one unranked lap of Iowa City on a stock bike. Add `&reverse` to ride the other direction. These preview links work on the local development server and leave your progress untouched. Run `npm run test:season` for the desktop and touch season checks in Chrome. Run `npm run test:loading` to check the startup wheel, venue preparation during results and purchases made while the next round loads. Run `npm run bench:season -- 719 --attack --reverse` to compare the four fields over nine races with the same steering inputs. Use `--stock` to skip purchases or `--expert` for more aggressive riding and spending.

To test the production build, run these commands.

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 5173 --strictPort
```

The preview runs at [127.0.0.1:5173](http://127.0.0.1:5173/). The build also creates `dist/MonsterCross.html`. Open that single file directly to play offline. It includes the game, fonts, artwork, music, sound effects and credits.

Both editions include **Monstercross**, **Tire Treads and Teeth**, Databend’s **Liquid DnB Jungle Gaming** and MFCC’s **Ambient Music**. Music starts on the [title screen](docs/screenshots/title.webp). If your browser blocks autoplay, tap the screen, click or press **J** to start with sound. **M** switches all sound on or off. **H** opens the separate music and effects settings. The riders’ voices, footsteps and distant traffic during the reunion follow the effects setting.

[Listen to the course with music off](docs/trackside.mp3). You can hear the riders cross the timber bridge, hit the mud and splash through the water. Each bike has its own rolling sound that follows it around the course and fades when both wheels leave the ground.

## Play on a phone

Open [the game](https://koniho.github.io/monstercross/) on your phone or scan this code. Turn sideways and play directly in the browser. Adding a Home Screen icon is optional.

![QR code for the public game](docs/monstercross-qr.png)

**Want more room on iPhone?** In Safari, tap [**Page Menu → Hide Toolbar**](https://support.apple.com/guide/iphone/customize-your-safari-settings-iphb3100d149/ios). To launch without the browser bars each time, open the [public game](https://koniho.github.io/monstercross/) in Safari, tap **Share → Add to Home Screen**, enable **Open as Web App** if shown, and tap **Add**. Launch **MonsterCross** from that icon. If the action is missing, use **Edit Actions** in the Share menu. [Apple’s guide](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios) shows the steps. Tap the corners icon on the title screen to see the instructions again.

The [Home Screen version](public/manifest.webmanifest) requests landscape and launches without the browser toolbar. iOS decides whether to rotate. Use a stable game URL for the icon. A temporary test server must stay running for its link to work, and saved games may be separate between Safari and a Home Screen app.

[Turn the phone sideways](docs/screenshots/rotate-phone.webp) or tap **Play in landscape** if available. If it stays upright, turn off **Portrait Orientation Lock** in Control Center on iPhone or turn on **Auto-rotate** in Quick Settings on Android. Tap **Start!** on the flyer and tap again to skip the intro. Choose a courier, tap **Choose a stage**, then select a map and **Start race** or **Train**. Turning upright during a ride clears the controls and pauses the race. Turn back and tap **Resume** when you’re ready. The camera follows your bike and looks into the next bend. The view widens before paired barriers.

Hold **Pedal** to ride straight. The first touch sets the center. Drag toward the direction you want to ride on the screen. Dragging down steers toward the bottom edge. Lift your thumb to coast. The pedals stay put while the wheels roll.

At a stop, including on the starting grid, your rider puts one foot down. Drag sideways to shoulder the bike and turn. Keep pointing where you want to go to ride away.

The three buttons on the right run from top to bottom.

- **Carry** — Hold to run through sand or mud, up steps or over barriers. Dismounting above normal pedaling speed sends you sliding and costs 30% of your remaining stamina. Your speed and the surface determine how far you slide. Release to remount. Miss the dismount and you’ll fall as the bike stops, then get up running. For a clean climb, hold **Carry** until you reach the yellow steps. Release on yellow for a flying remount on the stairs or in Blackwater.
- **Hop** — Tap to hop, hold to sprint or swipe up to boost. The label changes to **Sprint** while sprinting. To hop out of a sprint, release and tap again. Each boost uses one Crossed Heart. The can icon and count disappear when you run out.
- **Brake** — Hold to slow down. You can keep steering with your left thumb.

Open **?** on the title screen or **Controls** while paused to switch **Haptics** on or off. The setting appears in [browsers that support vibration](https://caniuse.com/vibration), including Chrome on Android. Safari on iPhone doesn’t offer it. The game remembers your choice independently of sound.

Controllers rumble too, in browsers that support it: Chrome, Edge and Safari on a Mac. Firefox, iPhone and iPad don’t. **Haptics** appears under Options on the controls screen while you use a controller with motors.

The left stick works like the thumb control on a phone. Point it where you want to go on the screen. The bike turns that way and pedals until you let go. Wait for the whistle, because pushing the stick early is a false start. Use the D-pad if you want to steer without pedaling, or turn off **Point with stick** under Options to make the stick steer left and right only.

A double tap marks the lift onto your shoulder. Lighter taps follow your footsteps. A single pulse marks ground contact when you fall in sand or go over the bars. Feel the difference between a bunny hop landing, a hit on the tape and a crash. Ground pulses get farther apart on packed sand and in a firm mud rut. The tires go quiet in the air.

**Pause** by tapping the lap counter or timer during a race. In a race or Training, swipe right from the left edge, use your phone’s **Back** action or press **Escape**. A drag that starts on the steering stick stays with the stick. In menus, swipe from the left edge to go back. To flip photos, start the swipe on the print.

A browser may use Back to leave fullscreen. Using a keyboard or gamepad switches the prompts. Tap the course to bring the touch pad back.

During a ride, the game adjusts rendering detail in steps to keep the race smooth and restores it after sustained smooth frames. See [mobile frame rates](docs/mobile-performance.md) for the desktop and phone comparisons.

### Race camera

On a phone, the camera starts with the pack centered between your thumbs. It stays close in Training and through tight turns, then pulls back at speed and on steep drops to keep the next nine metres of track in view.

The camera lowers and moves a little to the side as you climb. At the crest the view opens up so you can see the next bend. The angle follows the land, and steering stays in your hands. At the [planks](docs/screenshots/camera-planks.webp) you can see the whole set before the first hop, including the [Vegas triple](docs/screenshots/vegas.webp). The camera holds steady through jumps and timed remounts. With Reduce Motion enabled on your device, the game uses a steady overhead view.

### Test local changes on your phone

Connect your computer and phone to the same trusted Wi-Fi. After `npm ci`, run this in the project folder on the computer.

```sh
npm run play:phone
```

On your phone, open Safari or Chrome and enter the **Network** address from the terminal. The launcher builds the game, then serves `dist` on one private address at port 4173. Other devices on that network can also open the build. Press **Ctrl+C** to stop sharing. If a VPN or a second adapter is selected, use `npm run play:phone -- <Wi-Fi-IP>` with the computer’s Wi-Fi address. A `127.0.0.1` address only works on the computer serving the game.

### Run the iPhone build

On a Mac with Xcode and Node 24 or later, run these commands from the project root.

```sh
npm ci
npm run ios:sync
open ios/App/App.xcodeproj
```

Choose the **App** scheme and an iPhone simulator, then press **Run**. The app opens in landscape. It bundles the game, music and art locally and keeps its own saves. Rerun `npm run ios:sync` after game changes. The bundle ID is `com.koniho.monstercross`.

### Android and Mac builds

For Android, use JDK 21 and an Android SDK with the platform listed in [variables.gradle](android/variables.gradle). Run `npm run android:sync`, then open `android/` in Android Studio or use `cd android && ./gradlew :app:assembleDebug`. The native apps bundle the music and game locally. Saves stay on each device.

For macOS, install Xcode and XcodeGen. Run `npm run mac:build` and open `macos/build/Build/Products/Debug/MonsterCross.app`. The Mac client packages the offline browser build. Use the keyboard, mouse or gamepad. The touch controls only appear on phones and tablets.

[MonsterCross fastlane commands](docs/store-builds.md) cover local builds, Android signing, Google Play testing drafts and TestFlight.

## GitHub Pages

The public game runs from the root of the [`gh-pages` branch](https://github.com/koniho/monstercross/tree/gh-pages). To update it, run `npm run build` and `npm run test:pages`. In a separate checkout of `gh-pages`, replace the deployed `assets/` directory and copy `index.html`, `privacy.html`, `apple-privacy.html`, `support.html`, `manifest.webmanifest`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `THIRD-PARTY.txt` and `.nojekyll` from `dist/`. Commit and push that build to `gh-pages`. The standalone `MonsterCross.html` stays local.

The Android app opens the bundled copy of [the privacy policy](public/privacy.html) from **? → Privacy Policy**, even offline. Keep the [public Play listing copy](https://koniho.github.io/monstercross/privacy.html) in sync.

After deployment, run `npm run test:pages -- --live` to check the public URL. The test compares the live HTML with the local build, checks the assets and starts a race on desktop and in mobile emulation.

## Race photos

Watch for a photographer in a yellow bib at the double planks, the switchbacks or the sand barn. Each course has two shooting spots. One photographer works both sides of the tape, waits for a gap in all eight riders and runs to the other spot. A small flash and shutter click mark the shot. Traffic and your pace determine how many pictures you get. With Reduce Motion on, the flash and pen animation are off and photos switch instantly.

![Palmarès open to three race photos, with Trackstand jumping the Cowbell County boards](docs/screenshots/palmares.jpg)

- **Pick a print** from the stack to the left of the [podium](docs/screenshots/finish-photos.jpg). In [landscape on a phone](docs/screenshots/finish-photos-phone.jpg), the results sit to the right. Use **←** and **→**, swipe the photo or tap its left or right side. The top print slides to the side and slips under the stack. Browsing stops the countdown on the results screen.
- **Keep one per race** with **J** or **Save photo**. Choose another frame and use **Swap pick** to replace it before you move on. The pen writes the course and date on the results screen. In Palmarès, the ink is already on the page.
- **Open Palmarès** from the title screen with **L**, **LT** or a tap. The [notebook](docs/screenshots/palmares-cover.webp) opens to a [bike sketch and season finishes](docs/screenshots/palmares-finishes.webp). The five most recent completed seasons appear first. Use **↑** and **↓** or swipe up and down on the results to see the rest. Each entry shows your final placing, rider, category, date and points.
- **Choose Photos** to see the latest saved print. Turn the pages with **←** and **→**, click a taped print or swipe on a [phone](docs/screenshots/palmares-phone.jpg). Turning back from the newest photo brings you to the bike again. When there’s room, the [route sketch](docs/screenshots/palmares-course.jpg) marks the camera spot. **Back** closes the notebook. With Reduce Motion on, the album opens and closes instantly.
- **Read your journal** beneath each print. The game picks one of [100 handwritten lines](docs/journal.md) based on your finish in that race. Second place might get “Beat six. Forgot one.” Your line stays the same while you flip through the album. Reopen Palmarès for a fresh one. Older photos with no recorded place get a neutral line.
- **Download** the selected print as a 920 × 1078 PNG with **Enter**. **Esc** goes back. The album lives in this browser on this site. If the browser blocks storage or runs out of space, download the photo before closing or reloading the tab.

[Three examples](docs/prints/ballpoint.jpg) · [Cowbell County](docs/prints/cowbell-county.png) · [Citadel Grind](docs/prints/citadel-grind.png) · [Retired Costa Blanca print](docs/prints/costa-blanca.png) · [Dune Patrol](docs/prints/dune-patrol.png) · [Try the handwriting](src/art/fonts/ballpoint.html) · [Download both fonts and the sample](docs/prints/MonsterCrossBallpoint.zip)

## Keep racing

After the finish replay, the top three stand together and raise their joined hands. Each venue has its own [3D podium](docs/screenshots/podiums.webp), from the oak barrels at Cowbell County to the poker chips at CrossVegas. In a season, the next course starts loading once the riders have raised their hands. Only the winner wears the venue’s [pendant](src/art/podium/pendants.webp). The final Cup podium goes to the top three in the overall standings. The results sheet shows all eight riders and your earnings.

In **Just Race!**, choose **Next track** (Enter or controller Y) for the next course in order, including Alley Cat after CrossVegas. If that stop is locked, use **Choose track** (K or controller A) for a rematch or another open course. Both choices lead to the **Bike shop** before the next race. In a season, the first seven podiums lead to the shop. The CrossVegas podium leads straight to the celebration. **Season results** opens after Alley Cat.

After eight seconds, Just Race! opens the map with the last course selected. Season results advance to the next screen. Browse or save a photo, open help or switch away and the countdown stops.

In the shop, tap a part to buy it. With a keyboard, choose a part and press **J** or **K** to buy it, or **A** on a controller. If you’re short on cash, the part flashes red and a buzzer sounds. Tap **Next race**, press **Enter** or use **Y** to ride the course shown under the rider. A **Reverse** label marks courses run backwards.

In **Just Race!**, Training, Cowbell County and Citadel Grind are open on a fresh save. Your first podium at each venue unlocks one more course. You can earn it in a season or in **Just Race!**. Each venue counts once across all riders, modes and directions. For example, a podium at either starting venue opens Jingle Cross. If your next Cup race is locked, pick an open course without a checkmark and finish in the top three. Replays keep your Cup score intact. A link to a locked course opens its tile after rider selection and shows how many podiums you need.

The Cup pays out at Frostbite Pass. After that, you can race for cash and records. Five different podium finishes unlock Hoogerheide, six unlock CrossVegas and seven unlock Alley Cat. The next Cup starts at Cowbell County.

Finish a season, including its bonus Alley Cat lap, to unlock **Reverse Route** in **Just Race!** for every rider. Any placing counts. Until then, every Cup runs forward. Once both routes are available, finishing the Cup’s scheduled Alley Cat lap flips the whole grid for the next Cup. The next stop and direction survive a reload with browser storage enabled.

### How the pack responds

Season rivals start at difficulty 0.35 in Cat 4-5, 1.325 in Cat 2-3 and 2.30 in World Cup. Each scored round steps up by 0.10, with Alley Cat matching the Vegas field. The field ignores old race totals, wins and upgrades.

In the original Cup, rivals gain 0.28 difficulty per completed race. That part stops at 0.9 on a stock bike. Each level of Monster Wheels, Drivetrain or Fitness raises this ceiling by 0.25. Repeated wins add up to 0.65 more, starting with the second win and tapering as your win rate falls. Total difficulty tops out at 5. Buying Skills or packing extra cans leaves it unchanged.

After the first four seconds, rivals more than six metres behind you start chasing. A clear lead of 36 metres lets them aim for up to 16% more pedalling pace and react faster to obstacles. When you trail, nearby riders behind you ease their pursuit. Rivals more than 18 metres ahead can ease off by up to 5%. Everyone still has to steer, brake and clear the planks.

The adjustment fades as the leader approaches the line and ends with 50 metres to go. Your own power, grip, jumps and stamina stay the same. Training uses no catch-up.

### Start over

Open **Controls** with **H**, the **?** button or **Pause → Controls**. Choose [**Reset All**](docs/screenshots/reset-all.webp). The confirmation starts on **Cancel**. Tap **Reset All** again or press **→** then **J** to confirm.

**This permanently deletes every Palmarès photo in this browser’s game save.** Download any prints you want to keep first. Reset All ends the current ride, clears upgrades, cash, packed cans, Cup points, unlocks, season checkpoints, rider categories and records, and returns you to the title. You start with a stock bike, beginner rivals, Training and the first two stages. Your controls, sound, haptics, motion and camera settings stay the same.

## CrossVegas

[Ride CrossVegas](https://koniho.github.io/monstercross/?stage=crossvegas) · [Scan the Vegas QR code](docs/vegas-qr.png) · [See the touch controls](docs/screenshots/vegas-mobile.webp)

On the 556 m night lap, climb Snake Eyes and drop down the muddy bank. Follow the smooth, gold-edged strip through the rough paving. Brake as the fire comes into view. Ease off when the first plank’s pink brake cue clears. Tap **J** once per plank. Each clean landing lights a seven on the sign. Three in one lap earn **$77** to spend in the bike shop. Hold **K** through the flames for a safer crossing.

![The three sevens light up over the fire straight after a clean run](docs/screenshots/vegas.webp)

The photographer catches the [middle jump](docs/screenshots/vegas-print.webp) on lap one.

After the sand, stay on the bike for the 21° wooden bank. Follow the red line around the Velodrome, then loop back under it. Brake on the lower straight and shoulder the bike before [High Roller](docs/screenshots/high-roller.webp). The stairs span the full width. Remount on yellow, ride down and pass under the landing on the way to the finish.

![Riders on the wooden bank above the lower straight, with the grandstand and High Roller stairs in view](docs/screenshots/crossvegas.webp)

## Pick a stage

[Ride the highest climb](https://koniho.github.io/monstercross/?stage=citadel-grind). Stage links open the rider picker in single-race mode using your saved route direction. Use **Next track** to continue in order, or **Choose track** to return to the map and resume your saved Cup.

Choose **Just Race!** on the title screen or press **T**. Pick your rider, then choose a course on the map. Tap the portrait or press **R** to change riders without losing your course selection. Above the maps, **All Stages** lets you choose **Standard Route** or **Reverse Route**. Press **Tab** or controller **X** to switch. Your choice is saved immediately and applies to every race on the grid. Training and new seasons stay unchanged.

On [phones](docs/screenshots/circuit-phone.webp) and desktop, the arrows show which way you’ll race. Read each elevation profile from left to right. The number beside it gives the height of the peak above the starting grid. Switching direction flips the arrows and profiles together.

![Training and the nine race maps on the stage selection screen](docs/screenshots/circuit.webp)

**Just Race!** has its own Cup, bike, cash and records. You can race here while a season is paused and resume that season where you left off. The two rows run from Training through the eight numbered season rounds to Alley Cat. Use left and right to follow the race order, or up and down to switch rows.

Race the current [Cup stage](docs/world-cup.md) to score Cup points. Other races pay cash and save times without changing the standings. Each direction has its own records. A checkmark means you’ve already placed in the top three there.

| Stage | Peak above start | Where to find speed |
| --- | ---: | --- |
| [Cowbell County](https://koniho.github.io/monstercross/?stage=cowbell-county) | 8 m | Run the first flyover, hop the two planks separately and attack the [Barnstorm trestle](docs/screenshots/barnstorm.webp) after the splash. |
| [Citadel Grind](https://koniho.github.io/monstercross/?stage=citadel-grind) | 32 m | [Run the wall](docs/screenshots/citadel-wall.webp), brake into [the downhill switchbacks](docs/screenshots/citadel-descent.webp) and cross the [Drawbridge](docs/screenshots/drawbridge.webp). |
| [Jingle Cross](docs/world-cup.md#03--jingle-cross-iowa-city) | 30 m | Ride the full 72 m climb up [Mount Krumpit](docs/screenshots/jingle-krumpit.webp) and pick your line around the grassy summit. Sprint through the [sand barn](docs/screenshots/jingle-sand-barn.webp) and under the [Show Ring flyover](docs/screenshots/jingle-show-ring.webp). |
| [Dune Patrol](https://koniho.github.io/monstercross/?stage=dune-patrol) | 12 m | [Read the wind](docs/screenshots/dune-gust.webp) on the [Storm Pier](docs/screenshots/storm-pier.webp) and run the [Sand Ladder](docs/screenshots/sand-ladder.webp). Tire tracks pack the sand and reduce the effect of the crosswind. |
| [Blackwater](https://koniho.github.io/monstercross/?stage=blackwater) | 14.2 m | Shoulder the bike up [De Bult’s 32 steps](docs/screenshots/blackwater-stairs.webp). Remount on yellow, sprint down the [sandy back](docs/screenshots/blackwater-sand.webp) and brake before the muddy switchbacks. |
| [Frostbite Pass](https://koniho.github.io/monstercross/?stage=frostbite-pass) | 23 m | Launch off the [Ski Jump](docs/screenshots/ski-jump.webp) and hold the 95 cm grip strip in the [packed snow](docs/screenshots/snow-line.webp) down [Blue Run](docs/screenshots/blue-run.webp). |
| [Hoogerheide](https://koniho.github.io/monstercross/?stage=hoogerheide) | 14.4 m | Brake for the [Twelve Apostles tree](docs/screenshots/hoogerheide.webp), thread the [muddy S bends](docs/screenshots/hoogerheide-mud.webp) and take the high line [below the stairs](docs/screenshots/hoogerheide-descent.webp). |
| [CrossVegas](#crossvegas) | 14.5 m | Find the gold-edged line, brake for the [flaming triple](#crossvegas) and ride the [banked Velodrome](docs/screenshots/crossvegas.webp) before running up [High Roller](docs/screenshots/high-roller.webp). |
| [Alley Cat](#start-a-season) | 2.6 m | Race one 3.07 km lap through Chicago. Take the alleys to cut corners, dodge the dumpsters and brake before the oil slicks. |

The [course benchmark](docs/stage-scores.md) scores every route against a fixed 6/10 reference for Cowbell County. It estimates how much the course rewards your choices. The scores come from simulated riders.

## The first corner at Cowbell County

Press **J** to start the intro on the beat. Press it again to skip. Choose your rider with **left** or **right** and press **J** to race the season. For a single race, choose **Just Race!** from the title, choose a rider, pick a map and confirm with **J** or **K**. Let go and wait for the whistle. At GO, hold **W** to pedal and hold **J** to sprint. Press **J + K** together to drink a Crossed Heart.

Trackstand, Jett and Bonk sprint out of the saddle at 95 RPM in the picker and [bike shop](docs/screenshots/shop.webp). Watch their bikes rock away from the pedal on each downstroke. With Reduce Motion on, they hold the sprint pose.

On the forward course, start turning left with **A** as you cross the stripe. Tap **A** or **D** to trim your heading, hold to turn and release to ease the bars straight. Keyboard steering follows the rider’s left and right, including when you’re racing back across the screen. Steer at a stop to shoulder the bike and turn on foot. Pedal to remount or hold **K** to run. The [course tape](docs/screenshots/tape.webp) bends around either tire and springs back as you pull away. A graze lets you keep rolling along it. Steer away to get clear. Hitting it head-on costs more speed. All eight riders start with gentler acceleration, steering and top speed. Upgrades make the bike quicker.

A good start helps you get to the inside. The first rider through the checkpoint after the bend earns the $50 holeshot. If you pedal before the whistle, you stumble off the bike and have to get back on.

**Uphill steps.** On The Wall, Sand Ladder, High Roller and Stairway to Heaven, the stairs go all the way across the course in either race direction. Blackwater’s De Bult has full-width steps on the front face only. In reverse you climb the sandy side and ride down the steps. Hold **K** to shoulder the bike before the steps. Keep **W** down and release **K** on yellow for a flying remount. If the bike stops against a step before you finish the lift, you go over the bars. Pedaling through it won’t save you. After any fall on the steps you get up running. You remount normally at the top or on the ramp unless you keep holding **K**.

**Right ramp.** On split climbs, stay right to pedal up. It's a good line when the steps are crowded. Sprint and steer into a rider alongside you to shoulder past. This costs stamina. Loose ground and a heavier rival can make you wobble.

**Downhill steps.** Ride down any staircase. On split descents, the smooth lane is on the left. Your rider levels the pedals, shifts back and absorbs the drops with bent elbows and knees. On phones with vibration, the steps give short taps.

**Flyover lips.** A flying remount, sprint or boost can lift you off the red-and-white seam across the deck. Line up your landing before you leave the ground. The kick gets smaller when the tape is close. Brake before the seam to stay on the ground. The bike keeps its direction through the air.

**[Underpasses](docs/screenshots/underpass.webp).** On the lower route, the whole bridge fades as you approach and turns solid once you ride clear. You’ll see this at Cowbell CX, the Drawbridge, Show Ring, both Blackwater and CrossVegas crossings, and De Wal. At Jingle Cross, the sand barn roof also fades as you enter. Only your position counts. [The deck stays solid](docs/screenshots/drawbridge.webp) when you ride over a rival.

**[Long climbs](docs/screenshots/citadel-climb.webp).** Watch the layers of rock beside the road to judge the slope. Carry speed into the climb and keep pedaling. Steeper pitches slow you faster, especially if you coast. On a steep muddy bank, follow a packed rut or run. As you crest, look for the red and white curbs on the [descent](docs/screenshots/citadel-descent.webp). Save a drink for the steepest pitch or the remount. Riders more than 30 metres behind can spend a drink to chase on a long climb.

**[Downhill turns](docs/stage-scores.md#braking-into-the-switchbacks).** Brake before the first bend with **S**, **LT** or the **Brake** button in either mobile mode. Release as the bike turns and pedal between the hairpins. If you hear the front tire scrape and see grit kick out, ease off and brake earlier for the next turn. The bike holds its line in the air, so brake before the crest if you want to stay down.

**[Off camber](docs/screenshots/off-camber.webp).** Follow the dry wheel tracks along the [high side](docs/screenshots/citadel-bank.webp). Water and loose soil collect in the muddy gutter below. At the Citadel, counter the downhill drift by steering left going forward or [right in reverse](docs/screenshots/citadel-bank-reverse.webp). At Blackwater the slope changes sides between the two bends. The bank reaches 18° in Cowbell County and 24° at the Citadel, where holding the high line gives extra grip.

**Loose sand.** Every pit starts fresh. Sprint or shoulder the bike. After about two seconds of ordinary riding in loose sand, the front wheel digs in and you fall. Watch for darker grooves where tires have packed the sand. You can pedal along those tracks without sprinting. Carrying the bike leaves the sand loose.

**Training sand pit.** Keep pedaling until the bike is on your shoulder. Coasting here tips you over immediately, even in a groove. Hold **K** or **Carry** during a fall to get up running. If you pause in the pit, the drill waits for you to pedal or carry.

**Muddy corners.** Mud slows your pedaling and limits how much you gain from sprinting. Brake before the bend and ease into the turn. A sharp turn at speed can send you skidding wide, especially in rain. Watch for the spray behind your tires. Grip returns over 1.25 seconds after you leave the mud. Riding through water rinses the tires immediately.

**[Deep mud](docs/screenshots/mud.webp).** Fresh mud has no fast line. Hold **K** to [shoulder and run](docs/screenshots/mud-run.webp). Release near the exit before the underpass. Every bike that rolls through leaves a shallow rut. Repeated passes pack it down and darken it. Follow the darkest groove with small steering inputs. Once the grip bar reaches the yellow mark, hold **J** or use a **Crossed Heart** for speed. The pack can split the line, so look ahead at forks. Tire tracks last the entire race and clear with a new race.

**[Close planks](docs/screenshots/hop.webp).** The pairs are 9.5 metres apart. The three flaming planks in [Vegas](#crossvegas) are 9.75 metres apart. At full speed you’ll usually hit the second one before you can lift again. Brake with **S**, **↓** or **LT** on the approach. Press **Space** once per plank. You can keep **J** held for a sprint, or let go and tap **J** for each hop. The rider crouches as you press, lifts the front wheel first and tucks the rear over the plank with level pedals. The rear tire lands first. Watch for the next tap cue as the front wheel clears the first plank. A clean bike hop earns speed and stamina.

**Running over planks.** Hold **K** or **Carry** early. Once the bike is on your shoulder, your rider jumps each plank automatically. Until then, the front wheel can still catch the board. Pick your line before takeoff. Steering can turn your body in the air, but your landing point stays fixed. A boost used in the air kicks in on landing. Release to remount after the last plank. If you release midair, the rider lands first. When other riders crowd their line or someone falls directly ahead, rivals shoulder early and run the whole set.

**Going over the bars.** Hit a plank at speed or stall on the way up the steps and the rear wheel kicks up. The rider lets go, braces with both hands and rolls over a shoulder. They dive back over the plank, catch the bars and put a foot down. A low-speed tumble lasts about a second and lands you just beyond the plank. At full sprint you travel about twice as far as at normal pedaling pace, and recovery can take 2.47 seconds. Stalling on stairs always counts as a low-speed crash. You get up carrying the bike. A slow knock against a plank costs speed but leaves your stamina alone.

**Crash recovery.** Going over the bars empties your stamina. A rolling crash or a fall in sand takes 30% of what you have left. The [bar flashes red, then white](docs/screenshots/crash-stamina.webp) and shrinks to the new level. You start recovering when you get up. If you ran out, you can sprint again at 32%. Rivals take the same penalties.

[Starting grid](docs/screenshots/grid.webp) · [Live carry panel](docs/screenshots/shoulder.webp)

**Sideways landings.** Take off on the line you want. In the air, steer with **A** or **D** to [rotate the bike](docs/screenshots/air-turn.webp). Land sideways for a [brief skid](docs/screenshots/skid.webp), or line up the wheels before touchdown to keep your speed. The sharper the angle, the more speed you lose. Wet ground extends the slide.

**Bell lap.** The bell at the start line sounds for every rider who begins lap three. It gets louder and brighter as you approach the line, including while a rival’s bell is still ringing. Your [bell lap banner](docs/screenshots/bell-lap.webp) appears when you cross, then a small yellow bell stays under the clock until the finish. Save some stamina or a Crossed Heart for the straight. Sprint over the line to throw the front wheel forward. Your result locks at the [finish line](docs/screenshots/finish.webp), and your rider coasts through the celebration at the speed you crossed it. With Reduce Motion off, the finish camera follows the winner over the stripe for half a second before the celebration. [Trackstand](docs/screenshots/reaction.webp) flaps one arm up as the other comes down. [Jett](docs/screenshots/reaction-jett.webp) points skyward and looks up. [Bonk](docs/screenshots/reaction-bonk.webp) flexes low, then high, crosses his arms and throws them wide. These gestures only appear at the line. Third place celebrates, second and fourth pound the bars and the rest slump over the bike.

## Controls

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Start or skip the intro | J, K or Enter | A |
| Open Records from the title | R | RB |
| Start the season from your first Training ride | Enter | Press the right stick |
| Open Just Race! from the title | T or Tab | X |
| Change rider in Just Race! | R | RB |
| Change direction in Just Race! after finishing a season | Tab | X |
| Choose a courier | Arrows or WASD | Left stick or D-pad |
| Confirm the rider or selected stage | J, K or Enter | A |
| Pedal and brake | W and S or ↑ and ↓ | Left stick, RT or D-pad up, and LT |
| Steer | A and D or ← and → | Left stick or D-pad |
| Launch at GO | W or J | RT or A |
| Hop | Press Space or tap J | Tap A or press Y |
| Sprint | Hold J | Hold A |
| Hop while sprinting | Hold J and press Space | Press Y |
| Shoulder the bike on the steps | Hold K, release on yellow | Hold B, release on yellow |
| Carry at a safe speed | Hold K | Hold B |
| Drink Crossed Heart | J + K together or press Shift | X |
| Pause or resume | Esc or P | Start |
| Restart a race | Pause, then Restart | Pause, then Restart |
| Controls and options | H | View |
| Language on the title or Settings screen | I | LB |
| Open Palmarès from the title | L | LT |
| Browse season finishes in Palmarès | ↑ or ↓ | D-pad up or down |
| Open saved photos in Palmarès | Enter, J or K | A |
| Flip prints | ← or → | D-pad left or right |
| Save or replace a photo from results | J | RT |
| Download in Palmarès | K or Enter | A |
| Close Palmarès | Esc | B |
| Choose track from Just Race! results | K | A |
| Next track from Just Race! results | Enter | Y |
| Continue from season results | K | Y or A |
| Buy a part in the shop | J or K | A |
| Next race from the shop | Enter | Y |
| Mute or fullscreen | M or F | On-screen buttons |

Press **H** to see the race controls. To change a race button on a controller, press **View**, select a row with **A**, then press the new button. If another action already uses it, press it again to swap them. **Start** cancels. Steering stays on the left stick and D-pad, D-pad up always pedals, and the menus always use the buttons above. Press **Space** to hop on keydown, even while sprinting. Release it before your next hop. A quick tap of **J** hops on release. Holding **J** for 180 ms starts a sprint.

For Crossed Heart, press the sprint and carry keys together. To [boost a sprint](docs/screenshots/sprint-boost.webp), keep **J** down and tap **K**. To [boost on foot](docs/screenshots/carry-boost.webp), keep **K** down and tap **J**. Either move uses one can. If you hold both, release **J** to carry or release **K** to sprint. The combination follows both keys if you remap them.

The controls follow the position of each key, so the same four keys work on every keyboard. The game shows the letters printed on yours, such as **ZQSD** on a French keyboard. Chrome and Edge report the layout. Other browsers start with a guess from your region and correct it when you press a key.

**L** opens Palmarès from the title screen. In **Controls**, select a row and press a new key to rebind it. If another action uses that key, press it again to [confirm the swap](docs/screenshots/key-swap.webp) or **Esc** to cancel. The arrows and **Space** stay fixed during a ride. Music and sound effects have separate switches. The game checks your device’s Reduce Motion setting at launch.

## Cash, cans and the Cup

Ride close to an outstretched hand to grab the item without slowing down. Seven regular handups are shared each lap. The volunteers switch sides on the next lap. Cash is worth $75. Waffles refill stamina. The bar lights up and fills when you grab a waffle or a catch-up can. You can spend the stamina right away. Donuts add acceleration. The cowbell helps you hold your line in a crowd for 3.5 seconds. It absorbs bumps without boosting your speed. Crossed Heart goes in your rack for later.

![A chaser riding up to a Crossed Heart handup](docs/screenshots/handup.webp)

**[Catch-up handups](docs/screenshots/chase.webp).** Fall ten metres behind the leader and three extra handups open on the opposite side of the last regular offer. The extra can restores 34% of your stamina bar and adds one Crossed Heart to your rack. The donut helps you accelerate out of mud. The waffle refills stamina for the finish sprint. The prompt shows which way to steer. The offers stay open until you close to within six metres. Volunteers restock after 0.55 seconds. Each rider can claim each offer once per lap. The computer riders follow the same rules.

In **Just Race!**, keep your upgrades when you change tracks or riders. Going back to the title or reloading ends the session and clears your bike upgrades, cash and extra cans. Cup points, course unlocks, records and any paused season stay saved. The [bike shop](docs/screenshots/shop.webp) has four upgrades with five levels each. Each level costs $65 more than the previous one.

| Purchase | First price | What changes | Stock | Level 1 | Level 5 |
| --- | ---: | --- | ---: | ---: | ---: |
| Monster Wheels | $110 | Speed after 0.8 s from a standing start | 11.36 m/s | 12.71 m/s | 15.15 m/s |
| Drivetrain | $105 | Cruising speed on flat dirt | 16.20 m/s | 16.33 m/s | 16.85 m/s |
| Fitness | $145 | Stamina left after a 2.5 s sprint | 24% | 29.6% | 45.7% |
| Skills | $120 | Time to shoulder the bike or get back in the saddle | 333 ms | 300 ms | 167 ms |

The [shop tests](tests/stages.test.ts) and [handling tests](tests/skills.test.ts) change one purchase at a time. Speeds are internal simulation values.

**Monster Wheels** help you accelerate from the line and out of corners. They add grip on landings and in turns, help you hold your line in a crowd and roll better through sand, mud and snow. Flat cruising speed, braking force and crash recovery stay the same.

**Drivetrain** improves acceleration and gives you a little more speed on the straights. At level five you reach 15.47 m/s after 0.8 seconds from rest. As you improve the drivetrain, each wheel upgrade adds less to your initial acceleration.

**Fitness** lets you sprint faster and longer, recover stamina sooner and run faster up steps and through bogs. On flat dirt with stock gears, you cruise at 16.2 m/s at every Fitness level. Max Fitness raises sprint speed from 19.65 to 21.91 m/s and extends a full sprint from 3.3 to 4.6 seconds. Mud limits the extra speed you get from sprinting.

**Skills** gives twice the cornering bonus per level of Monster Wheels. At 16 m/s, the same 0.29-second turn covers 29.4° on a stock bike, 33.9° with max Wheels and 38.6° with max Skills. Keep the bars steady to lose less speed in mud and sand. You still need to sprint or run through loose sand. Skills also lets you shoulder and remount faster, tap earlier, hop higher and set up the next hop sooner. You have more time to release the bike at a stair crest or between Blackwater bogs. Buying Skills leaves rival difficulty unchanged.

You start each race with one free can of [Crossed Heart](docs/screenshots/boost.webp). Buy up to three [extra cans](docs/screenshots/crossed-heart.webp) for $45 each. Each gives a 1.38-second boost on the bike or on foot. You can hold five with handups. The extras expire at the end of the race.

Each Cup has six stages. Race prizes range from $85 to $350. [Cup points](docs/screenshots/cup.webp) run 15, 12, 10, 8, 6, 4, 2, 1. The last race breaks ties. Winning the Cup adds $400. A new Cup keeps your cash and equipment.

Settings, records and progress use browser storage under `monstercross.cowbell.v1`. Play from the same address to keep the same save. Local file storage depends on browser settings and can be separate from the hosted build. If storage is blocked, progress lasts for the session.

## Checks

```sh
npm test
npm run format:check
npm run build
npm run test:browser
npm run test:localization
npm run test:training
npm run test:touch
npm run test:mobile-rendering
node scripts/steering-bench.ts
node scripts/steering-bench.ts --compare
npm run test:audio
npm run test:photos
npm run test:cup
npm run test:vegas
npm run test:stages
node scripts/stage-bench.ts --cup
npm run test:camera
npm run test:offline
npm run test:pages
```

The unit tests and stage benchmark use Node's TypeScript support. The browser checks launch an isolated desktop Chrome through Playwright. Set `CHROME_PATH` to a Chromium executable if Chrome isn't installed. Browser tests use temporary local servers or open the offline build. Screenshots go to `playtest/`. On machines without an audio output, set `MCX_SILENT_OUTPUT=1` for the audio, browser and offline tests. Chromium still renders the audio for measurement.

- [HUD tests](tests/meters.test.ts) cover sprint, exhaustion, recovery and overlapping boosts. The desktop and phone tests check that the speed readout stays off in races and Training.
- [Barrier tests](tests/barriers.test.ts) check front tire contact, falls, recovery, launch and landing sounds. They compare seven takeoff timings at sprint speed and under braking on all 16 routes, then check a separate running jump and landing over each plank. They also compare each airborne position against the takeoff velocity while the player steers, brakes or boosts.
- [Photo tests](tests/photos.test.ts) drive all 16 routes and put each rider in the photographer’s path. `test:photos` also checks the WebGL shots, flash, pen strokes, one saved frame per race, page turns, touch controls, PNG export, reload and storage fallback. [Journal tests](tests/journal.test.ts) cover all 100 lines, the handwritten alphabet, repeat visits and older photos.
- [Running tests](tests/stride.test.ts) check each boot from landing to push-off on turns, uneven ground and stair treads. [Downhill tests](tests/downhill.test.ts) compare eight pairs of runs with the same entry speed and steering rules. [Course order tests](tests/sequence.test.ts) cover the full 14-race cycle, reloads, the shop, focus changes and direct links.
- [Mud tests](tests/mud.test.ts) check tire-only wear, branching routes, AI decisions, fresh starts, grip, and crossing times in dry and rainy conditions.
- [Elevation tests](tests/elevation.test.ts) compare the picker profiles to the actual lap heights, exercise all 26 stair approaches, and check clearance and visibility at the crossings. [Stair descent tests](tests/descent.test.ts) check that the stairs stay in the same place in reverse and that each tire clears the tread edges. The elevation tests also cover launch, braking, flight and landing in both directions.
- [Camera tests](tests/camera.test.ts) check both directions at five screen shapes. They measure plank visibility at three speeds, the camera angle on hills, zoom speed, landing and remount stability, and full course coverage in Fixed.
- `test:camera` rides every course both ways and samples each lap on four screen shapes at 15, 24, 30, 60 and 120 frames per second, plus a run with dropped frames. It checks the rider, the next nine metres, every plank landing and the zoom rate.
- `test:browser` drives a complete race with the keyboard and checks key swap confirmation, boosting with J + K, carrying with K, hopping with Space during a sprint, tapping J to hop after a sprint, sideways landings, pause, restart, the flying remount, the barriers, a crash, shopping, persistence and the next race. It puts the player and seven rivals on opposite decks in both directions to check the road, structure and sign fade together only for the player below. It prints the renderer, frame rate and 95th percentile frame interval.
- The [steering benchmark](docs/stage-scores.md#mobile-steering) runs 48 simulated laps with jitter, delayed corrections and diagonal thumb drags. Add `--compare` to compare the historical rider-relative model with the current screen steering over 96 laps each. [Haptic tests](tests/haptics.test.ts) check impacts, ground contact, steps and cancellation.
- `test:training` checks Mika’s prompts, free riding, stopped turns, running, remounts, both hop calls, fresh handups, boosts and screen steering in Chrome. At two landscape phone sizes it releases Carry during a running jump, checks the remount after landing, rides the hill and times the thud in a sand fall. It exits to a regular race to check the layout and saved Cup.
- `test:mobile-rendering` emulates the iPhone tab and Home Screen states in Chrome. It checks notch clearance, the fullscreen guide, rotation, pause and three levels of render detail.
- `test:touch` uses Chrome mobile emulation and multi-touch events. It records vibration requests at the browser boundary. It checks timer taps, canceled and completed edge swipes, saved haptics across reloads, the pause menu, camera framing, analog steering and the Brake button, taps, holds, swipes, cancellation, pause, the upright rotation prompt, and keyboard switching. It rides three laps of Frostbite Pass in reverse, returns to the Cup through the shop and tests the flaming triple with three 100 ms taps.
- `test:audio` checks automatic playback, the first-gesture fallback, the song clock and the race music loop. It measures both ends of the four outdoor loops, the pre-start crowd and the whistle. It also checks the moving bikes, an opponent's sprint, wind shelter, swamp calls, lake surf, fire, tire sounds on sand and ice, the audio switches and reduced motion. At the reunion it checks the cheers, quiet conversations, city sounds and return to the bike shop song.
- `test:cup` starts with a completed season, supplies simulated gamepad inputs and advances the regular simulation through six reverse Cup stages, course selection after each podium, purchases, the bonus race and a reload.
- `test:vegas` races in both directions with seven rivals. It checks the $77 prize, a boosted crash at plank two, carrying all three, the photos, results, records and the return to daylight through the shop.
- `test:stages` measures both directions of every stage and fails if a redesigned route scores below 8/10 or misses a completion check. A second driver reacts five times a second and misses the first jump to test recovery.
- `node scripts/stage-bench.ts --cup` compares [20 stock-bike Cups and 20 with purchases](docs/stage-scores.md#cup-difficulty). Each result affects the next race.
- `test:offline` checks that both builds embed each original recording once and that the offline browser loads MonsterCross Cut and MonsterCross Ballpoint. It opens the portable HTML with networking disabled and checks the rider picker, grid, both songs, whistle, race and pause.

## Tuning

Press the backtick key during a race to show the performance overlay and tuning shortcuts. F2 opens a solo handling oval. F3 shows AI targets and checkpoints. F4 draws contact bounds. F6 cycles the weather. F7 toggles the surface editor. Choose a sector with [ and ] and press backslash to change its surface. The bridge stays timber. A test oval, weather override or edited track runs without prizes. Return to the title to restore Cowbell County.

## Design notes

- The simulation steps at 120 Hz. Courses use distance along a closed spline, lateral position, elevation and ordered gates. A rider above a tunnel has a different course distance from a rider underneath. Alley Cat uses straight blocks with square corners. The two routes around a block share progress markers, with separate kerbs and hazards.
- The mud shader, handling and rivals read the same pressure map. On Blackwater’s middle bog, a simulated rider sprinted 54.1 metres to the remount point in 8.72 seconds on fresh mud, 5.48 after one previous pass and 3.88 after two. Running took 4.47 seconds. The [test](tests/mud.test.ts) uses stock equipment, a 15 m/s entry and the same line for every pass. In rain, the corresponding times were 9.53, 5.81, 3.92 and 4.48 seconds.
- Steering uses a critically damped spring. Reversing direction crosses centre faster than an ordinary turn. The simulation tests compare short taps, held inputs and reversals. They also run 64 paired races with the same late start to measure how much time and position a chaser can recover.
- The photographer uses a second camera only on shutter frames. The short, low lens emphasizes the front tire and the slope. Each print keeps its own paper wear, dirt and date. [MonsterCross Ballpoint](src/art/fonts/MonsterCrossBallpoint.ttf) shares its outlines with the [animated pen](docs/screenshots/inscription.jpg).
- [MonsterCross Cut](docs/screenshots/monstercross-cut.webp) is an original all-caps display face with eight alternate cuts. The title, selection menus, start and finish calls, bell lap, podium and help screen use the [WOFF2](src/art/fonts/MonsterCrossCut.woff2). Install the [TrueType version](src/art/fonts/MonsterCrossCut.ttf) for local artwork. The normal game build uses the finished fonts. To redraw a letter, edit its points in [the font builder](scripts/build-title-font.py) and run `python3 scripts/build-title-font.py` with Python 3.12, FontTools 4.69.1 and Brotli 1.2.1.
- On foot, the rider plants each boot in the world and rolls over it before pushing off. The knee lifts for the next step. The same contact triggers the shoe sound, shadow and debris. The pedals stop turning while the bike is on the shoulder.
- The title uses measured accents from **Monstercross**. The intro lines up with the running song. **Tire Treads and Teeth** loops for 40 bars at a time. It comes up after the whistle. **Liquid DnB Jungle Gaming** starts on the podium and keeps playing through stage selection and the bike shop. It fades out when you start the next ride or return to the title.
- Wind, birds, chatter, cheers and boos run continuously from the title through the results. Spectators along the tape sound farther away on the back stretch. The 49 calls include the selected rider's name, heckles for carrying, splashing and crashing, and shouts for the bell lap and sprint. Every group along the course waves and jumps as the field goes by. Fans on both sides get louder when any rider sprints for the finish. Turn off effects to silence the crowd. See the [recording credits](src/audio/CREDITS.md).
- A custom tire and contact model handles manual steering, changing grip, traffic, jumps and the two flyover lines. Tires follow the bike’s heading once they have grip. Takeoff preserves the velocity across the course, including any sideways slip. A local projection measures progress around the course and keeps the upper and lower decks separate. A general rigid-body engine such as Rapier is an option for later courses with loose obstacles or free riding beyond the tape.
- Three.js draws the venue, animated couriers, bikes, menus and live shoulder panel. The rider rig solves knees to match the pedals. A WebGL shading pass adds stepped lighting. A second pass adds broken contours, crosshatching, print dots and paper grain. [Art notes and prompts](src/art/README.md) cover the original illustrations. The photos and comic references stay out of the build.
- The build includes licenses for Three.js and the Barlow, Barlow Condensed and Bangers fonts in `dist/THIRD-PARTY.txt` and the portable file.

[Original playable demo brief](https://github.com/koniho/monstercross/issues/1)
