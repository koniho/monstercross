# MonsterCross languages

The globe on the title screen and the Language button in Settings control text and spoken lines together. Automatic tries the device’s languages in order, then English. The explicit preference lives in `monstercross.language`, separately from rider progress and photos.

## Cycling terms

Mika names the control printed on the player’s screen. The carry action dismounts and shoulders the bike. Letting go remounts. A tap on the hop button clears a plank, a hold sprints, and a swipe uses a can. Keep these actions distinct in coaching, button hints and the control guide.

| Meaning | Deutsch | Español | Français | Italiano | Nederlands |
| --- | --- | --- | --- | --- | --- |
| Pedal button | Treten | Pedalea | Pédaler | Pedala | Trap |
| Carry button | Tragen | Carga | Porter | Corri | Draag |
| Carry and remount drill | Schultern & Aufsteigen | Cargar y volver a montar | Portage et remontée | Scendi e risali | Dragen en opspringen |
| Single plank | Einzelhürde | Un tablón | Une planche | Tavola singola | Eén balk |
| Handups | Verpflegung | Avituallamientos | Ravitos | Rifornimenti | Bevoorrading |
| Drafting call | Windschatten! | ¡A rueda! | Aspiration ! | In scia! | Uit de wind! |
| Bell lap | Letzte Runde | Última vuelta | Dernier tour | Ultimo giro | Laatste ronde |
| Standard route | Normalrichtung | Sentido normal | Sens normal | Senso normale | Normale route |
| Reverse route | Gegenrichtung | Sentido inverso | Sens inverse | Senso inverso | Route andersom |

In Stages, route direction applies to every race map. It means riding the course the other way around. The Dutch buttons use short route labels to keep the distinction readable on phones.

Rider names, venue names, Crossed Heart and physical key symbols stay recognizable. Keep jokes short enough for a rider to say in the original time slot. For example, the spare race bike in Trackstand’s bag is a *muletto* in Italian and a *wisselfiets* in Dutch.

## Editing the game

- Keep the English messages as keys in each locale. `dialogue.json` holds Mika’s cues, the Alley Cat invitation and journal lines. `ui.json` contains labels, race calls and course tips. `access.json` holds screen announcements. Keep named slots such as `{rider}` and paired emphasis marks intact.
- Translate whole sentences at the point of display. Pass actual control labels as slots. Numeric placings, saved journal picks and course IDs keep their underlying meaning across language changes.
- Keep `voice.json` in cue order. The title uses the same strings for captions and speech. Changes to voiced lines need updated recordings for the affected language. See [voice credits](../audio/CREDITS.md) and [rendering instructions](../../scripts/render-voices.py).
- Run `python scripts/render-voices.py de es fr it nl --check` on the final MP3s. It checks each spoken line against the corresponding English take, including pauses and peak headroom. Listen with music and crowds enabled to catch words masked by the soundtrack.
- The installed and single-file editions contain every dub. The hosted game loads the four spoken reels for the selected language on demand. A missing reel stays silent. The music, effects and text continue in the game. No device speech service is needed.

Run `npm test`, `npm run test:localization` and `npm run test:audio`. After `npm run build`, check `npm run test:offline` and `npm run test:pages`. Inspect the captured title, coaching and settings screens in `playtest/localization` and audition any changed voice slots alongside their captions.
