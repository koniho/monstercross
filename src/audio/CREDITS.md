# MonsterCross sound

The title and rider selection use **Monstercross**. Racing uses **Tire Treads and Teeth**. The post-ride summary and bike shop use **Liquid DnB Jungle Gaming** by Databend (`databend-liquid-dnb-jungle-gaming-549761.mp3`). All three recordings are embedded as supplied. The playback engine handles their loop points and fades.

## Along the tape

The mix uses the following [CC0](https://creativecommons.org/publicdomain/zero/1.0/) recordings. Each was trimmed, filtered and levelled for the game. The wind, chatter, cheers and boos have overlapping ends for continuous playback.

- [Open field, summer ambience](https://freesound.org/people/nickmaysoundmusic/sounds/523374/) by nickmaysoundmusic provides the wind through trees and birdsong.
- [Outdoors Walla](https://freesound.org/people/IENBA/sounds/834339/) by IENBA provides conversation and laughter in the open air.
- [Cheering and whistling](https://freesound.org/people/ShangusBurger/sounds/763829/) and [angry booing](https://freesound.org/people/ShangusBurger/sounds/764142/) were recorded by Shane Vincent (ShangusBurger) with the GameSoundCon 2024 crowd.
- [Referee whistle blow, gymnasium](https://commons.wikimedia.org/wiki/File:218318_splicesound_referee-whistle-blow-gymnasium.wav) by SpliceSound provides the starting whistle.

[Ohhh ahhh](https://commons.wikimedia.org/wiki/File:Ohhh_ahhh.ogg) by starlite is the public domain crowd reaction to a crash.

## Cowbells

The marshal's bell in `assets/bell-lap.mp3` and the spectator bells in `assets/clank.mp3` come from the supplied Shimano recording **Make some noise with the Shimano cowbells**. The cuts begin at 25.683 and 70.968 seconds. We isolated the centered bell strikes, reduced the background music and voices, softened piercing overtones and faded the tails. The game varies distance, brightness and level as the rider passes the line.

## Hecklers

The 49 English calls in `assets/heckles.mp3` were written for MonsterCross and rendered locally with [Qwen3-TTS VoiceDesign](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-4bit) and [MLX Audio](https://github.com/Blaizzy/mlx-audio) using descriptions of fictional spectators. The final takes have some outdoor reflections and softer high frequencies. [The cue sheet](calls.ts) gives each line and its start and duration in seconds.

## Starting grid

The eight exchanges in `assets/banter.mp3` were written for the three fictional racers and rendered locally with the same Qwen3-TTS VoiceDesign model and MLX Audio. We used the dry takes without added echoes and placed each speaker across the grid over the wind and spectators. The [dialogue cue sheet](../game/banter.ts) gives the speaker, line, start time and length in seconds.

The game plays these voices as sound effects. The bike, drink, timber, shutter and paper sounds in `assets/foley.mp3` were synthesized for this game from filtered noise and damped impacts. The [cue sheet](mixer.ts) gives their offsets and lengths. Web Audio also generates the soft thud when a rider hits sand and the continuous tyre, wind and marsh sounds.
