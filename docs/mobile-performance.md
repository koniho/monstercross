# Mobile frame rates

The adaptive renderer averaged **58.6 FPS on an iPhone 12** and **60.0 FPS on the Mac** with eight riders. In a separate 90-second Vegas Inferno run the iPhone averaged **57.6 FPS**, with six frames over 34 ms and a longest frame of 74 ms. The last 30 seconds averaged 58.5 FPS.

## How steady was each ride?

Each cell shows average FPS and the 95th percentile frame time. At 60 FPS the time available per frame is 16.7 ms. A 20 ms figure means 95% of the intervals were at or below 20 ms.

| Course | Mac M5 · Chrome | iPhone 12 · Safari |
| --- | ---: | ---: |
| Vegas Inferno | 60.0 / 16.7 ms | 58.3 / 20 ms |
| Cowbell County | 60.0 / 16.8 ms | 58.1 / 21 ms |
| Costa Blanca | 60.0 / 16.7 ms | 58.9 / 20 ms |
| Montrose Cross | 60.0 / 16.7 ms | 59.0 / 19 ms |

On the same iPhone, a development build averaged 53.0 FPS at 844 × 390. Reducing the 3D buffer to 800 pixels wide and shrinking the HUD buffer yielded 54.4 FPS in shorter 22-second runs. After reusing tire marks and spectator poses, the game kept a 928 × 429 scene and a 1393 × 644 HUD at the lowest setting. The phone had a break between runs, so the measurements include any changes in temperature and system load.

## How the game adapts

The [frame budget](../src/view/frameBudget.ts) measures only live touch rides. The view, simulation, steering, handups and camera timing stay the same across all three settings.

| Setting | Maximum scene width | Maximum pixel ratio | Drawing detail |
| --- | ---: | ---: | --- |
| High | 2350 px | 1.65 | Full models and 4× multisampling |
| Balanced | 1280 px | 1.30 | All rider parts, fewer polygons on small round parts, lighter scenery |
| Performance | 960 px | 1.10 | Simplified rider geometry with chunky treads, drop bars, spokes and facial features |

- Every 30 frames, the game checks for sustained slow rendering. It steps down if at least 18 frames exceed 19 ms, or if two successive windows each exceed 540 ms with at least five late frames. A single hitch or background pause cannot cause a downgrade.
- Eight seconds of steady riding earn a one-step trial at the next setting. If the higher setting falls back within four seconds, the next attempt waits for 24 smooth seconds, then up to a minute after repeated failures. Each setting has its own retry timer.
- On both lower settings, the [print shader](../src/view/print.ts) uses the existing rider mask and four neighboring samples to smooth edges. It separates rider and scenery colors to keep dark kit legible. Race photographs, menus, podiums and finish close-ups keep their own full-detail rendering.
- The browser composites the touch HUD separately during races. Scenery is grouped by location, and the renderer skips off-camera groups before drawing. Reduced settings update crowd poses at 30 Hz. The photographer and handups update every frame. A ring buffer holds the 1,160 latest tire marks and updates only new contacts.

## Test setup

Measured on 18 December 2026 with instrumented production builds. The Mac used hardware-accelerated headless Chrome at 1440 × 810. The physical iPhone used an 844 × 390 landscape game frame rotated inside portrait Safari over USB. Home Screen launch was tested separately. The performance figures above cover the Safari tab only.

The [test driver](../tests/steering.ts) pedaled, steered, braked and hopped with race seed 335, automatic camera, motion on, audio muted and haptics off. Each course ran for 26 seconds in the order shown above in one page session. Sampling began 0.1 seconds after the whistle. FPS counts positive `requestAnimationFrame` intervals divided by their total time in seconds. It excludes loading and does not measure touch latency.

Run `npm test` for the [timing rules](../tests/frameBudget.test.ts) and [scene cache checks](../tests/mobile-effects.test.ts). Run `npm run test:mobile-rendering` for simulated iPhone launch, rotation, safe areas, quality drops, pause, resume and recovery in Chrome.

## Earlier measurements

Before the three settings were added, the Mac averaged **60.0 FPS**, the Pixel 11 Pro **59.8 FPS** at 918 × 411 in fullscreen Chrome, and the iPhone 12 **59.1 FPS** at 696 × 390 in Safari. The Pixel was disconnected during the adaptive renderer tests.

For comparison with `d7809bd`, these earlier results use the first nine seconds of each ride, the longest common window in the original runs.

| Course | Mac M5 | Pixel 11 Pro | iPhone 12 |
| --- | ---: | ---: | ---: |
| Cowbell County | 60.0 → 60.0 | 39.9 → 60.0 | 10.9 → 59.8 |
| Costa Blanca | 56.3 → 60.0 | 40.7 → 60.0 | 10.8 → 58.6 |
| Vegas Inferno | 60.0 → 60.0 | 37.8 → 60.0 | 10.7 → 58.5 |
