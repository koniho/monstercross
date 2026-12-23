"""Render and check the five localized MonsterCross voice packs offline.

The game build needs only the checked-in MP3s. To reproduce the selected
performances on Apple silicon, use a Python 3.12 environment with MLX 0.32.4,
mlx-audio 0.6.5, numpy 2.5.5, scipy 1.18.1 and transformers 5.22.2. Install
ffmpeg with libmp3lame and the Node version used for the game. Cache these
weights once, with the same HF_HOME for download and rendering.

    hf download mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-4bit --revision 5c390979e4b93af5f2932f90742ca99c7dd04687
    hf download mlx-community/chatterbox-multilingual-v3 --revision 03565773edd72e949572557597af8063bb49a18a
    hf download mlx-community/S3TokenizerV2

    python scripts/render-voices.py es fr de it nl
    python scripts/render-voices.py es fr de it nl --mix
    python scripts/render-voices.py es fr de it nl --check

The first command renders into playtest/local-voices. Listen there before
using --mix to replace game assets. GPU model and library changes can affect
the performance even with fixed seeds. --check compares decoded speech against
English for timing, loudness and peak headroom. It only needs NumPy, SciPy,
Node and ffmpeg. Append --reel banter to limit any operation to a single reel.
"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

import numpy as np
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, resample_poly, sosfilt, sosfiltfilt

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / "playtest/local-voices"
ASSETS = ROOT / "src/audio/assets"
SR = 24000
LANGUAGES = {"fr": "French", "de": "German", "es": "Spanish", "it": "Italian", "nl": "Dutch"}
ACCENT = {"fr": "Paris", "de": "Germany", "es": "Spain", "it": "Italy", "nl": "the Netherlands"}
RIDERS = (
    "young adult man with a warm, slightly nasal dry mid-register tenor",
    "athletic woman in her thirties with a confident, smoky low alto voice",
    "young adult woman with a light clear bright high voice",
    "burly middle-aged man with a very deep and gravelly bass voice",
    "mature woman with a mellow velvety low raspy voice",
    "young man in his twenties with a high scratchy punk-rock tenor",
    "young adult woman with a playful, androgynous mid-register voice",
    "man in his thirties with a very low resonant, smooth baritone voice",
)
SPECTATORS = (
    "middle-aged male fan with a loud raspy voice",
    "young adult woman with a bright, penetrating voice",
    "adult male fan with a ringing tenor voice",
    "adult female fan with a big, low, soulful voice",
    "older man with a dry gravelly low voice",
    "young adult man with a nasal, slightly hoarse voice",
    "adult woman in her thirties with a powerful husky voice",
    "adult man with a deep, warm baritone",
    "woman with a high clear voice",
    "middle-aged man with a strong mid-range athletic voice",
    "older woman with a slightly raspy voice",
)
QWEN = "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-4bit"
QWEN_REV = "5c390979e4b93af5f2932f90742ca99c7dd04687"
CHATTERBOX = "mlx-community/chatterbox-multilingual-v3"
CHATTERBOX_REV = "03565773edd72e949572557597af8063bb49a18a"


def script(lang):
    """Read dialogue keys in reel order, timing and casting from gameplay."""
    js = """
      import {lines} from './src/game/banter.ts'
      import {calls} from './src/audio/calls.ts'
      console.log(JSON.stringify([lines, Object.values(calls).flat().sort((a,b)=>a[0]-b[0])]))
    """
    lines, calls = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", js], cwd=ROOT
    ))
    source = json.loads((ROOT / "src/i18n/en/voice.json").read_text())
    tr = json.loads((ROOT / f"src/i18n/{lang}/voice.json").read_text())
    keys = list(source)
    if tr.keys() != source.keys() or not all(tr.values()):
        raise ValueError(f"Missing or extra {lang} speech")
    if len(lines) != 16 or len(calls) != 49 or len(keys) != 78:
        raise ValueError("Check the new voice layout before rendering")
    if [row[1] for row in lines] != keys[:16]:
        raise ValueError("Unexpected starting grid dialogue order")
    # The English catalogue follows the recording. The cue sheet instead
    # groups lines by race event, with a transcript next to each timestamp.
    sheet = (ROOT / "src/audio/calls.ts").read_text()
    transcripts = {
        float(at): line.strip()
        for at, line in re.findall(r"\[([\d.]+),\s*[\d.]+\]\]?,\s*// (.+)", sheet)
    }
    if [transcripts.get(at) for at, _ in calls] != keys[16:65]:
        raise ValueError("Spectator lines are out of recording order")
    if keys[-1] != "Yeah!":
        raise ValueError("Expected the victory cheer after the reunion dialogue")
    return {
        "banter": [(tr[key], actor, at, duration) for actor, key, at, duration in lines],
        "heckles": [(tr[key], i % len(SPECTATORS), *times)
                    for i, (key, times) in enumerate(zip(keys[16:65], calls))],
        "gestures": [(tr[keys[-1]], actor, actor * .96, .96) for actor in range(8)],
        "chatter": [(tr[key], actor, (8 * row + actor) * .96, .96)
                    for row, key in enumerate(keys[65:77]) for actor in range(8)],
    }


def direction(lang, reel, index, actor, take):
    if take >= 5:
        if reel == "banter":
            voice = {
                0: "young adult MALE, clear mid-low tenor",
                1: "athletic adult FEMALE, confident, husky, mid-low pitch",
                3: "middle-aged MAN with a very low, rich, gruff baritone, deep and warm",
            }[actor]
            intent = "A bold, teasing, cheeky comeback with a smile to a friend. Confident, lively and quick."
        elif reel == "heckles":
            voice = SPECTATORS[actor]
            intent = "One strong, loud, proud spontaneous sports cheer. Outgoing and jubilant."
        else:
            voice = RIDERS[actor]
            intent = "A very quick, casual aside. Immediate, very quick and upbeat in half a second."
        return (f"{voice}. Native speaker of {LANGUAGES[lang]} from {ACCENT[lang]}. {intent} "
                "Speak clearly, no background sound.")
    if take >= 4:
        cast = SPECTATORS[actor] if reel == "heckles" else RIDERS[actor]
        return (f"The voice of a {cast} speaking {LANGUAGES[lang]} fluently. "
                "An energetic, very quick spontaneous quip. Extremely concise, natural and clear, "
                "punchy delivery. Quick, lively and cheerful. No pauses or background sounds.")
    if take >= 2:
        if reel == "heckles":
            cast = ("man with a bold gravelly baritone", "woman with a ringing alto",
                    "young man with a rich tenor", "young woman with a bright soprano")[index % 4]
            tone = "Loud exuberant, emphatic SHOUT of a sports fan at a bicycle race."
        else:
            cast = RIDERS[actor]
            tone = {
                "banter": "An upbeat friendly taunt between two athletes. Punchy and confident with a smile.",
                "gestures": "One huge, jubilant, full-throated victory SHOUT! Very loud, powerful and proud.",
                "chatter": "Soft, quick side conversation with a close friend. Casual and spontaneous.",
            }[reel]
        return (f"The speaker is a {cast}. {tone} Speaks very quickly in one breath. "
                f"Natural, vivid native {LANGUAGES[lang]} from {ACCENT[lang]}. "
                "Clear studio speech only, no other sound.")
    if reel == "heckles":
        casting = SPECTATORS[actor]
        mood = ("A jubilant sports fan shouting encouragement! Urgent, joyful and emphatic."
                if 23 <= index <= 33 or 37 <= index <= 41 or index in (14, 45, 46)
                else "A sports fan who shouts a good-natured taunt to a cyclist. Amused, cheeky and loud!")
        mood += " Project one bold, brisk call over the fence. Full voice with a strong attack."
    else:
        casting = RIDERS[actor]
        if reel == "banter":
            mood = ("A witty rider playfully calling out to a friend. Confident, teasing and lively."
                    if index % 2 == 0 else
                    "A witty rider delivering a cheeky, playful comeback. Punchy, amused and confident.")
            mood += " Speak briskly, crisp and direct, in one breath."
        elif reel == "gestures":
            mood = ("One powerful explosive shout of triumph! An ecstatic, full-throated, emphatic "
                    "victory yell with a strong attack, falling pitch and joyful energy.")
        else:
            mood = ("A very brief, spontaneous aside to a close friend. Quiet, quick, natural and "
                    "relaxed, with a soft smile. Just a few syllables in under one second.")
    if take == 1:
        mood += " Start immediately, clear and very quick."
    return (f"Native {LANGUAGES[lang]} speaker from {ACCENT[lang]}, {casting}. {mood} "
            "One voice only, dry studio sound, silent background.")


def spoken(text):
    return re.sub(r"\s+([!?])", r"\1", text.replace("’", "'"))


def wording(lang, text, take):
    text = spoken(text)
    if take >= 5:
        if lang == "de":
            text = text.replace("Jett", "Dschett").replace("Trackstand", "Träckständ")
        if lang == "it":
            text = text.replace("Jett", "Gett").replace("Trackstand", "Trèkstend")
        if lang == "es":
            text = text.replace("¡","").replace("¿","")
        if take == 6:
            text = text.rstrip("!?.") + "."
    return text


def batch_path(lang, reel, n, take, jobs):
    key = hashlib.sha256(json.dumps(jobs).encode()).hexdigest()[:12]
    return WORK / lang / f"{reel}-{n:02d}-{take}-{key}"


def save(path, result):
    if result.sample_rate != SR:
        raise ValueError(f"Unexpected rate {result.sample_rate}")
    y = np.asarray(result.audio).reshape(-1).astype(np.float32)
    path.parent.mkdir(exist_ok=True, parents=True)
    wavfile.write(path, SR, y)


def dutch(text):
    # Spell out contractions for the speech tokenizer. Dutch J is a y sound.
    return (spoken(text).replace("Jett", "Djet").replace("m'n", "mun")
            .replace("M'n", "Mun").replace(" 't", " het").replace(" 'm", " hem"))


def reference(reel, i, actor, stems, cues, take):
    """Only existing, synthetic English performances from the game."""
    def cut(group, n):
        _, _, at, seconds = cues[group][n]
        return stems[group][round(SR*at):round(SR*(at+seconds))]

    if reel == "heckles":
        return cut(reel, (i+7*take) % len(cues[reel]))
    if reel == "banter":
        refs = [n for n, line in enumerate(cues[reel]) if line[1] == actor]
        return np.concatenate([cut(reel, n) for n in (refs+refs)[take:take+3]])
    refs = [cut("chatter", actor+8*n) for n in range(5)]
    if reel == "gestures":
        refs = [cut("gestures", actor)] + refs[:2]
    return np.concatenate(refs)


def reference_text(lang, text):
    if lang == "nl":
        return dutch(text)
    if lang == "de":
        return spoken(text).replace("Jett", "Dschett")
    if lang == "it":
        return spoken(text).replace("Jett", "Gett")
    return spoken(text)


def reference_path(lang, reel, i, take, text):
    return batch_path(lang, reel, i, take, reference_text(lang, text))/f"{lang}.wav"


def selected(lang, reel):
    return list(map(int, EDITS[lang][reel].replace(" ", "")))


def design_batch(lang, reel, lines, n, take):
    # MLX samples one group together. Retake the full group after an edit.
    jobs = [(wording(lang, text, take), direction(lang, reel, n+i, actor, take))
            for i, (text, actor, _, _) in enumerate(lines[n:n+16])]
    return jobs, batch_path(lang, reel, n, take, jobs)


def render_design(lang, cues, reels):
    model = None
    for reel in reels:
        lines = cues[reel]
        takes = selected(lang, reel)
        for n in range(0, len(lines), 16):
            for take in sorted(set(takes[n:n+16])):
                if take >= 7:
                    continue
                jobs, folder = design_batch(lang, reel, lines, n, take)
                if all((folder / f"{n+i:02d}.wav").exists() for i in range(len(jobs))):
                    continue
                if model is None:
                    import mlx.core as mx
                    from huggingface_hub import snapshot_download
                    from mlx_audio.tts.utils import load_model

                    model = load_model(snapshot_download(QWEN, revision=QWEN_REV, local_files_only=True))
                mx.random.seed(25450 + n + 100*take + 1000*list(cues).index(reel))
                print(lang, reel, n, take, flush=True)
                for output in model.batch_generate(
                    texts=[text for text, _ in jobs],
                    instructs=[guide for _, guide in jobs],
                    lang_code=LANGUAGES[lang],
                    temperature=(.78, .89, .72, .84)[take % 4],
                    max_tokens=40 if reel in ("chatter", "gestures") else 64,
                ):
                    save(folder / f"{n+output.sequence_idx:02d}.wav", output)
                mx.clear_cache()


def render_reference(lang, cues, reels):
    model = None
    stems = {}
    for reel in reels:
        takes = selected(lang, reel)
        roles = {}
        for i, ((text, actor, _, duration), take) in enumerate(zip(cues[reel], takes, strict=True)):
            if lang != "nl" and take < 7:
                continue
            path = reference_path(lang, reel, i, take, text)
            if path.exists():
                continue
            if model is None:
                import mlx.core as mx
                from huggingface_hub import snapshot_download
                from mlx_audio.tts.utils import load_model

                model = load_model(snapshot_download(
                    CHATTERBOX, revision=CHATTERBOX_REV, local_files_only=True,
                    allow_patterns=["*.safetensors", "*.json"]
                ))
                stems = {name: decode(ASSETS/f"{name}.mp3") for name in cues}
            role = (take, i if reel == "heckles" else actor)
            if role not in roles:
                ref = reference(reel, i, actor, stems, cues, take % 7)
                roles[role] = model.prepare_conditionals(mx.array(ref), SR)
            mx.random.seed(17690 + i + 100*take + list(cues).index(reel)*1000)
            result = next(model.generate(
                text=reference_text(lang, text), lang_code=lang, conds=roles[role],
                cfg_weight=(.28, .13, .34, .21)[take % 4], temperature=.72,
                max_tokens=round(25*(duration+2)), verbose=False,
                exaggeration={"banter": .52, "heckles": .64, "chatter": .34, "gestures": .72}[reel],
            ))
            save(path, result)
            print(lang, reel, i, take, text, flush=True)


# Each digit picks a take in cue order. Dutch and take 7 use Chatterbox.
# Re-record a full Qwen batch to preserve the sequence of random draws.
# Optional time windows select individual pickups.
EDITS = {
    "fr": {
        # These masters leave the full atempo release inside the guard gap.
        "full_release": ("heckles", "gestures", "chatter"),
        "banter": "3023 2317 1732 7323",
        "heckles": "2211 1002 1100 2110 0102 0211 0120 0000 2101 2021 1101 1020 1",
        "gestures": "3130 0311",
        "chatter": "20222121 21002121 21001202 01021101 01021210 10000111 "
                   "01010100 00010000 00001200 10011102 01010100 00000110",
        "windows": {
            "banter": {14: (.92, 2.65)},
            "heckles": {10: (0, 1.93), 18: (.88, 2.5), 35: (0, 1.37), 44: (.68, 2.32)},
            "chatter": {19: (.94, 2.12), 43: (1.83, 2.82), 59: (0, .86), 72: (.69, 1.32),
                        75: (1.08, 2.29), 85: (0, 1.23)},
        },
    },
    "es": {
        "banter": "2137 7217 0073 1522",
        "heckles": "10111000 11000111 10100111 00100111 11100000 01011000 0",
        "gestures": "2000 2220",
        "chatter": "64665624 22111102 22100111 20142201 21112101 12212010 "
                   "01010001 11110110 22112000 21101010 01111110 10011110",
    },
    "de": {
        "banter": "40072404 07047402",
        "heckles": "22220200 00220222 22222222 02022202 00222002 50600020 2",
        "gestures": "02000000",
        "chatter": "04022444 40420240 24200224 02044202 00222222 20000002 "
                   "22000022 02200000 22000022 00022000 40222422 22400004",
        "windows": {"chatter": {19: (.65, 2.20), 29: (1.04, 2.78)}},
    },
    "it": {
        "banter": "54227257 07724220",
        "heckles": "00000002 20200200 02202002 22202200 02323256 26060005 0",
        "gestures": "22022000",
        "chatter": "54504404 04004240 42204400 02442022 22002200 50222200 "
                   "00222002 22000022 20002022 02022200 02222402 24402242",
        "windows": {"banter": {0: (0, 2.50)}},
    },
    "nl": {
        "banter": "1202 2000 2102 1210",
        "heckles": "1201 0200 0120 0000 0102 1210 2001 2102 0100 0002 1100 1000 0",
        "gestures": "1202 1112",
        "chatter": "02003020 00000030 01000000 10001000 10001000 01110001 "
                   "02300210 00000011 00001000 00001000 00000020 00000000",
        "windows": {
            "chatter": {17: (0, 1.26), 21: (0, 1.22), 31: (1.02, 2),
                        40: (0, .98), 41: (0, .8), 43: (0, .8), 44: (0, .8), 45: (0, .8),
                        46: (.82, 1.80), 49: (0, .80), 53: (0, .59), 54: (1.11, 2.1),
                        81: (0, 1.32), 93: (0, .88)},
        },
    },
}

# Dry grid voices, projected outdoor taunts and a muffled side conversation.
# Each tuple gives lower and upper cutoff, lead, guard and bitrate.
MIX = {
    "banter":   (135, 6800, .045, .155, 80),
    "heckles":  (149, 6100, .068, .202, 64),
    "gestures": (98,  8100, .008, .042, 64),
    "chatter":  (162, 4300, .005, .049, 40),
}


def decode(path):
    return np.frombuffer(subprocess.check_output([
        "ffmpeg", "-loglevel", "error", "-i", str(path),
        "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"
    ]), dtype="<f4")


def trim(y):
    # Keep unvoiced consonants and room for a short ramp at each end.
    active = np.flatnonzero(abs(y) > np.max(abs(y)) * .017)
    if not len(active):
        raise ValueError("Empty take")
    return y[max(0, active[0] - 480):active[-1] + 864].copy()


def tighten(y, target, full_release):
    # Tighten long pauses before changing articulation. Only join on silence.
    energy = np.sqrt(np.maximum(0, uniform_filter1d(y*y, 240)))
    voiced = np.flatnonzero(energy > energy.max()*.016)
    for j in reversed(np.flatnonzero(np.diff(voiced) > .235*SR)):
        if len(y) <= target:
            break
        a, b = voiced[j], voiced[j+1]
        n = min(len(y)-target, b-a-round(.154*SR))
        center = (a + b - n)//2
        y = np.concatenate([y[:center], y[center+n:]])
    if len(y) <= target:
        return y, 1
    # Extra silence keeps ffmpeg's overlap window off the final consonant.
    tempo = len(y)/target
    raw = subprocess.check_output([
        "ffmpeg", "-loglevel", "error", "-f", "f32le", "-ar", str(SR),
        "-ac", "1", "-i", "-", "-af", f"atempo={tempo}", "-f", "f32le", "-"
    ], input=np.pad(y, (0, 3000)).astype("<f4").tobytes())
    adjusted = trim(np.frombuffer(raw, dtype="<f4").astype(float))
    # Time stretching has frame granularity. Settle the remaining few
    # milliseconds with a tiny pitch change instead of cutting the release.
    if len(adjusted) > target and not full_release:
        adjusted = resample_poly(adjusted, 1000, int(np.ceil(1000 * len(adjusted)/target)))
    return adjusted, tempo


# BS.1770 K-weighting at 24 kHz for the mono voice masters.
K_WEIGHT = [
    [1.487900221, -2.246205468, .904909123, 1, -1.390234605, .536838481],
    [1, -2, 1, 1, -1.980144126, .980242818],
]
PRESENCE = butter(2, [1100, 5100], fs=SR, btype="band", output="sos")


def speech_level(x):
    """Gated loudness of one line in LUFS, excluding pauses and end padding."""
    weighted = sosfilt(K_WEIGHT, x)
    # 400 ms windows at 100 ms intervals, with absolute and relative gates.
    frames = np.lib.stride_tricks.sliding_window_view(weighted, SR*4//10)[::SR//10]
    energy = np.mean(frames**2, axis=1)
    energy = energy[energy > 10**((-70 + .691)/10)]
    if not energy.size:
        raise ValueError("Silent voice cue")
    return -.691 + 10*np.log10(np.mean(energy[energy > .1*energy.mean()]))


def match_speech(x, ref, reel):
    # A bass-heavy take can match the English RMS and disappear under the
    # music. Restore missing speech frequencies before setting the gain.
    presence = sosfiltfilt(PRESENCE, x)
    ratio = np.std(sosfiltfilt(PRESENCE, ref)) / np.std(ref)
    boost = np.clip(ratio * np.std(x) / np.std(presence), 1, 1.32 if reel == "chatter" else 1.90)
    x = x + (boost - 1)*presence

    # MP3 encoding costs about 0.45 dB. Leave a little extra for voices
    # competing with the title music and race crowds. Keep side chat soft.
    target = speech_level(ref) + (.50 if reel == "chatter" else .81)

    def normalize(samples):
        # Bound the total energy too, especially for very short replies.
        balance = np.sqrt(np.mean(ref*ref) / np.mean(samples*samples))
        gain = 10**((target - speech_level(samples)) / 20)
        return samples * np.clip(gain, .82*balance, 1.33*balance)

    x = normalize(x)
    # Smooth only the peaks, then restore any lost loudness. Applying gain
    # to the complete slot preserves the original cue boundaries.
    window = round(.003*SR) + 1
    peaks = maximum_filter1d(np.abs(x), window)
    return normalize(x * uniform_filter1d(.67 / np.maximum(peaks, .67), window))


def master(y, reel, i, actor, seconds, full_release):
    lo, hi, start, guard, _ = MIX[reel]
    slot = round(seconds*SR)
    lead = round(start*SR)
    target = slot - lead - round(guard*SR)
    if reel == "chatter" and i < 8:
        target = round(.666 * SR)  # The opening conversation yields to the brow wipe.
    y = sosfilt(butter(2, [lo, hi], fs=SR, btype="band", output="sos"), y)
    y = trim(y)
    if reel != "heckles":
        speed = (1., .969, 1., .938, .965, 1., .989, .94)[actor]
        y = resample_poly(y, 1000, round(speed*1000))
    y, tempo = tighten(y, target, full_release)
    y[:156] *= np.linspace(0, 1, 156)
    y[-481:] *= np.linspace(1, 0, 481)**1.6
    if len(y) + lead > slot or (reel == "chatter" and i < 8 and len(y) + lead > .70*SR):
        raise ValueError(f"{reel} {i} exceeded its slot")
    envelope = np.maximum(0, uniform_filter1d(y*y, round(.085*SR)))
    y /= (envelope + np.mean(envelope)*.55)**.135
    x = np.zeros(slot)
    x[lead:lead+len(y)] = y
    if reel in ("heckles", "chatter"):
        dry = x.copy()
        for seconds, gain in ((.019, .099), (.037, -.061), (.051, .062), (.072, .042), (.085, -.02)):
            n = round(seconds*SR)
            x[n:] += dry[:-n] * gain
    x[-950:] *= np.linspace(1, 0, 950)
    # Gentle limiting for a hot mic or a loud vowel.
    x = np.tanh(x * .21 / np.sqrt(np.mean(x*x)))
    if reel == "gestures":
        # Short, emphatic cheers retain their original balance with the grunts.
        x *= min(.092 / np.sqrt(np.mean(x*x)), .85/max(abs(x)))
    return x, tempo


def mix(lang, reel, lines):
    edit = EDITS[lang]
    takes = selected(lang, reel)
    cuts = edit.get("windows", {}).get(reel, {})
    full_release = reel in edit.get("full_release", ())
    end = round(sum(lines[-1][-2:])*SR)
    english = decode(ASSETS/f"{reel}.mp3")
    # Keep the original flexes and exhales after the eight cheers.
    output = english.copy() if reel == "gestures" else np.zeros(end, dtype="<f4")
    for i, ((text, actor, at, duration), take) in enumerate(zip(lines, takes, strict=True)):
        if lang == "nl" or take >= 7:
            path = reference_path(lang, reel, i, take, text)
        else:
            _, folder = design_batch(lang, reel, lines, i//16*16, take)
            path = folder/f"{i:02d}.wav"
        rate, raw = wavfile.read(path)
        if rate != SR:
            raise ValueError(f"Unexpected rate in {path}")
        a, b = cuts.get(i, (0, 12))
        x, tempo = master(raw[round(a*SR):round(b*SR)], reel, i, actor, duration, full_release)
        if tempo > 1.28:
            print(f"Time-stretched {lang} {reel} {i:02d} {tempo:.2f}x {text}")
        start = round(at*SR)
        if reel != "gestures":
            x = match_speech(x, english[start:start+len(x)], reel)
        output[start:start+len(x)] = x
    dst = WORK/lang/f"{reel}.mp3"
    dst.parent.mkdir(exist_ok=True, parents=True)
    subprocess.run([
        "ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR),
        "-ac", "1", "-i", "-", "-codec:a", "libmp3lame", "-b:a",
        f"{MIX[reel][-1]}k", str(dst),
    ], input=output.tobytes(), check=True)
    return dst


def check(path, reel, lines):
    """Verify each decoded slot, including quiet gaps and the short opening cue."""
    audio = decode(path)
    original = decode(ASSETS/f"{reel}.mp3")
    if len(audio) != len(original) or not np.max(abs(audio)) < 1:
        raise ValueError(f"{path} has incorrect length, nonfinite values or clipping")
    slots = [(at, seconds) for _, _, at, seconds in lines]
    if reel == "gestures":
        slots += [(i*.96, .96) for i in range(8, 24)]
    end = 0
    differences = []
    for i, (at, seconds) in enumerate(slots):
        start = round(at*SR)
        if start != end:
            raise ValueError(f"{reel} cue gap or overlap at {i}")
        end = round((at + seconds)*SR)
        x = audio[start:end]
        loudness = np.sqrt(np.mean(x*x))
        ref = original[start:end]
        baseline = np.sqrt(np.mean(ref*ref))
        if not .75 < loudness/baseline < 1.3:
            raise ValueError(f"{path} cue {i} has an unexpected volume")
        if np.max(abs(resample_poly(x, 4, 1))) > 10**(-1/20):
            raise ValueError(f"{path} cue {i} has less than 1 dB of peak headroom")
        if reel != "gestures":
            delta = speech_level(x) - speech_level(ref)
            if abs(delta) > 1.25:
                raise ValueError(f"{path} cue {i} differs from English by {delta:+.2f} LU")
            differences.append(delta)
        if np.max(abs(x[:96])) > .01 or np.max(abs(x[-240:])) > .01:
            raise ValueError(f"{path} cue {i} has an audible edge")
        if reel == "chatter" and i < 8 and np.max(abs(x[round(.70*SR):])) > .01:
            raise ValueError(f"{path} opening cue {i} overlaps the brow wipe")
    if end != len(audio):
        raise ValueError(f"{path} has uncovered samples")
    if differences and abs(np.mean(differences)) > .6:
        raise ValueError(f"{path} averages {np.mean(differences):+.2f} LU relative to English")
    print(f"{path.relative_to(ROOT)} {len(slots)} cues, {len(audio)/SR:.2f}s, {path.stat().st_size} bytes")


if __name__ == "__main__":
    os.environ["HF_HUB_OFFLINE"] = "1"
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("langs", nargs="+", choices=LANGUAGES)
    parser.add_argument("--reel", nargs="+", choices=MIX)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="check shipped audio, no model required")
    mode.add_argument("--mix", action="store_true", help="copy a checked mix from cached takes to src/audio/assets")
    args = parser.parse_args()
    for lang in args.langs:
        cues = script(lang)
        reels = args.reel or list(cues)
        if not args.mix and not args.check:
            if lang != "nl":
                render_design(lang, cues, reels)
            render_reference(lang, cues, reels)
        for reel in reels:
            target = ASSETS/lang/f"{reel}.mp3"
            if args.check:
                check(target, reel, cues[reel])
            else:
                preview = mix(lang, reel, cues[reel])
                check(preview, reel, cues[reel])
                if args.mix:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(preview.read_bytes())
