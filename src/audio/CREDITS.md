# MonsterCross sound

The title and rider selection use **Monstercross**. Racing uses **Tire Treads and Teeth**. The post-ride summary and bike shop use **Liquid DnB Jungle Gaming** by Databend (`databend-liquid-dnb-jungle-gaming-549761.mp3`). The riders’ reunion uses **Ambient Music** by MFCC (`mfcc-ambient-ambient-music-479762.mp3`). The game embeds all four recordings as supplied and handles loop points and fades during playback.

**Monstercross** and **Tire Treads and Teeth** are original tracks by the game’s developer. The Databend and MFCC tracks come from [Pixabay](https://pixabay.com/music/) and are used under the [Pixabay Content License](https://pixabay.com/service/license-summary/).

## Along the tape

The mix uses the following [CC0](https://creativecommons.org/publicdomain/zero/1.0/) recordings. Each was trimmed, filtered and levelled for the game. The wind, chatter, cheers and boos have overlapping ends for continuous playback.

- [Open field, summer ambience](https://freesound.org/people/nickmaysoundmusic/sounds/523374/) by nickmaysoundmusic provides the wind through trees and birdsong.
- [Outdoors Walla](https://freesound.org/people/IENBA/sounds/834339/) by IENBA provides conversation and laughter in the open air.
- [Cheering and whistling](https://freesound.org/people/ShangusBurger/sounds/763829/) and [angry booing](https://freesound.org/people/ShangusBurger/sounds/764142/) were recorded by Shane Vincent (ShangusBurger) with the GameSoundCon 2024 crowd.
- [Referee whistle blow, gymnasium](https://commons.wikimedia.org/wiki/File:218318_splicesound_referee-whistle-blow-gymnasium.wav) by SpliceSound provides the starting whistle.

[Ohhh ahhh](https://commons.wikimedia.org/wiki/File:Ohhh_ahhh.ogg) by starlite is the public domain crowd reaction to a crash.

## Cowbells

The marshal's bell in `assets/bell-lap.mp3` and the spectator bells in `assets/clank.mp3` come from the supplied Shimano recording **Make some noise with the Shimano cowbells**, used with permission. The cuts begin at 25.683 and 70.968 seconds. We isolated the centered bell strikes, reduced the background music and voices, softened piercing overtones and faded the tails. The game varies distance, brightness and level as the rider passes the line.

## Hecklers

The 49 English calls in `assets/heckles.mp3` were written for MonsterCross and rendered locally with [Qwen3-TTS VoiceDesign](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-4bit) and [MLX Audio](https://github.com/Blaizzy/mlx-audio) using descriptions of fictional spectators. The final takes have some outdoor reflections and softer high frequencies. [The cue sheet](calls.ts) gives each line and its start and duration in seconds.

## Starting grid

The eight exchanges in `assets/banter.mp3` were written for the three fictional racers and rendered locally with the same Qwen3-TTS VoiceDesign model and MLX Audio. We used the dry takes without added echoes and placed each speaker across the grid over the wind and spectators. The [dialogue cue sheet](../game/banter.ts) gives the speaker, line, start time and length in seconds.

## After the last points race

The same local voice tools produced two short chuckles for each fictional rider in `assets/chuckles.mp3`. Each take occupies 1.32 seconds in roster order. The replies in `assets/gestures.mp3` run in three sets of eight, with a 0.96-second slot per rider. The first set cheers the high five and fist bump, the second grunts with the flex, and the third exhales during the brow wipe. [The reunion timeline](../game/celebration.ts) keeps each sound with its rider.

We wrote six short conversations for the riders at the edges of the group and rendered both sides with the same local voice tools. Each line in `assets/chatter.mp3` has eight 0.96-second takes in roster order. They have softer highs and short reflections to put them a few steps farther away.

| First rider | Friend |
| --- | --- |
| Nice line! | Pure luck. |
| Where’s my glove? | In your pocket. |
| You got that? | Every bit. |
| You hungry? | I could eat. |
| Did you see that? | I saw it. |
| One more lap? | I’m good. |

The street loop in `assets/after-hours.mp3` is an original stereo mix of synthesized distant engines, rolling tyres, footsteps and their reflections. It runs on the effects channel while the race crowds are silent. Web Audio synthesizes the high five and shoulder pats from short bursts of filtered noise.

The game plays these voices as sound effects. The bike, drink, timber, shutter and paper sounds in `assets/foley.mp3` were synthesized for this game from filtered noise and damped impacts. The [cue sheet](mixer.ts) gives their offsets and lengths. Web Audio also generates the soft thud when a rider hits sand and the continuous tyre, wind and marsh sounds.

## Localized voices

The German, Spanish, French, Italian and Dutch recordings in `assets/de`, `assets/es`, `assets/fr`, `assets/it` and `assets/nl` use the same cue times as the original English tracks. Each language has 16 starting grid lines, 49 spectator calls, eight victory cheers and 96 reunion lines. All five use the original wordless chuckles, grunts and exhales.

We rendered the voices locally with [MLX Audio](https://github.com/Blaizzy/mlx-audio). [Qwen3-TTS VoiceDesign](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-4bit) produced the German, Spanish, French and Italian voices. [Chatterbox Multilingual V3](https://huggingface.co/mlx-community/chatterbox-multilingual-v3) by [Resemble AI](https://huggingface.co/ResembleAI/chatterbox) produced the Dutch voices and selected starting grid lines in the other languages. Its voice references came from the fictional riders and spectators recorded for the English game. Only the finished audio ships with the game.
