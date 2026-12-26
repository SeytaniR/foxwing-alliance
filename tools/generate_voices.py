#!/usr/bin/env python3
"""Generates 8 warm, expressive neural pilot voice lines (4 pt-BR + 4 en-US)
with full-bandwidth studio vocal mastering and subtle character atmospheric stinger beds.
"""
import asyncio
import math
import random
import struct
import subprocess
import wave
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public/assets/audio/voices"
SR = 44100

LINES = [
    # pt-BR (4 genuinely distinct native Portuguese voices, zero foreign accent, warm studio mastered)
    ("pt-BR", "fox",   "pt-BR-ThalitaMultilingualNeural", "+8%", "+4Hz", "Tenta me alcançar se puder! O céu já tem dona!"),
    ("pt-BR", "wolf",  "pt-BR-AntonioNeural",             "-3%", "-6Hz", "Deixa eles virem! Nenhum ferro dobra a minha vontade!"),
    ("pt-BR", "eagle", "pt-BR-FranciscaNeural",           "+4%", "-2Hz", "Escutou esse motor? Pois é... já é tarde demais!"),
    ("pt-BR", "owl",   "pt-PT-RaquelNeural",              "-2%", "-2Hz", "Eles confiam na força bruta... já eu, prefiro o choque perfeito!"),
    # en-US
    ("en-US", "fox",   "en-US-EmmaMultilingualNeural",    "+8%", "+4Hz", "Catch me if you can! The sky already belongs to me!"),
    ("en-US", "wolf",  "en-US-AndrewMultilingualNeural",  "-3%", "-5Hz", "Let them come! No iron breaks my will!"),
    ("en-US", "eagle", "en-US-AriaNeural",                "+4%", "-2Hz", "Hear that engine? Too bad... it's already too late!"),
    ("en-US", "owl",   "en-US-AvaMultilingualNeural",     "-3%", "-2Hz", "They trust brute force... me? I prefer the perfect spark!"),
]

# Full-bandwidth warm studio EQ + gentle compression + subtle hangar room reflection (NO harsh phone filter!)
VOCAL_FX = {
    "fox": (
        "highpass=f=75,equalizer=f=185:t=q:w=1.2:g=3.5,equalizer=f=3200:t=q:w=1.4:g=2.2,"
        "treble=g=2.6:f=7500,acompressor=threshold=-16dB:ratio=2.4:attack=15:release=140,"
        "aecho=0.88:0.9:20|36:0.09|0.04,volume=1.18"
    ),
    "wolf": (
        "highpass=f=65,equalizer=f=145:t=q:w=1.1:g=4.5,equalizer=f=2900:t=q:w=1.4:g=1.8,"
        "treble=g=2.2:f=7500,acompressor=threshold=-16dB:ratio=2.5:attack=14:release=150,"
        "aecho=0.88:0.9:22|38:0.10|0.045,volume=1.22"
    ),
    "eagle": (
        "highpass=f=75,equalizer=f=185:t=q:w=1.2:g=3.5,equalizer=f=3100:t=q:w=1.4:g=2.0,"
        "treble=g=2.5:f=7500,acompressor=threshold=-16dB:ratio=2.4:attack=15:release=140,"
        "aecho=0.88:0.9:20|36:0.09|0.04,volume=1.18"
    ),
    "owl": (
        "highpass=f=75,equalizer=f=180:t=q:w=1.2:g=3.8,equalizer=f=3000:t=q:w=1.4:g=1.9,"
        "treble=g=2.4:f=7500,acompressor=threshold=-16dB:ratio=2.4:attack=15:release=140,"
        "aecho=0.88:0.9:22|38:0.10|0.045,volume=1.18"
    ),
}

# Warm chord pad frequencies per pilot personality
BEDS = {
    "fox":   [293.66, 369.99, 440.00, 554.37, 659.25],  # Dmaj9 sunlit upbeat swell
    "wolf":  [110.00, 164.81, 220.00, 277.18],          # A deep heroic fifth + warm diesel rumble
    "eagle": [196.00, 293.66, 392.00, 440.00],          # G noble open sky fifths + breeze
    "owl":   [220.00, 261.63, 329.63, 392.00, 493.88],  # Am9 velvety warm + subtle spark shimmer
}


def get_duration_sec(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        text=True,
    ).strip()
    return float(out)


def make_bed_wav(hero: str, duration: float, wav_path: Path) -> None:
    total = int(SR * duration)
    freqs = BEDS[hero]
    rng = random.Random(42 + len(hero))
    lp = 0.0
    fade_in = int(SR * 0.15)
    fade_out = int(SR * 0.65)
    frames = bytearray()

    for i in range(total):
        t = i / SR
        env = 1.0
        if i < fade_in:
            env = i / fade_in
        elif i > total - fade_out:
            env = max(0.0, (total - i) / fade_out)
        # Smooth gentle swell curve
        env = env * env * (3.0 - 2.0 * env)

        pad = 0.0
        for idx, f in enumerate(freqs):
            detune = 1.0 + math.sin(t * (0.45 + idx * 0.17) + idx) * 0.0028
            amp = 0.24 / (1.0 + idx * 0.28)
            pad += math.sin(2.0 * math.pi * f * detune * t) * amp
            if idx < 2:
                pad += math.sin(2.0 * math.pi * f * 2.0 * t) * (amp * 0.16)

        # Gentle character texture (soft breeze/engine/shimmer)
        wn = rng.random() * 2.0 - 1.0
        lp = lp * 0.96 + wn * 0.04
        tex = 0.0
        if hero == "fox":
            tex = lp * 0.22 * (0.65 + 0.35 * math.sin(t * 2.1))
        elif hero == "wolf":
            thrum = math.sin(2.0 * math.pi * 55.0 * t) * (0.65 + 0.35 * math.sin(2.0 * math.pi * 9.0 * t))
            tex = thrum * 0.24 + lp * 0.12
        elif hero == "eagle":
            tex = lp * 0.30 * (0.55 + 0.45 * math.sin(t * 1.4))
        elif hero == "owl":
            shimmer = math.sin(2.0 * math.pi * 1318.5 * t) * (0.5 + 0.5 * math.sin(t * 5.2))
            tex = shimmer * 0.055 + lp * 0.08

        sample = max(-1.0, min(1.0, (pad * 0.58 + tex) * env * 0.52))
        frames.extend(struct.pack("<h", int(sample * 32767)))

    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(bytes(frames))


async def synth_one(locale: str, hero: str, voice: str, rate: str, pitch: str, text: str) -> None:
    out_folder = OUT_DIR / locale
    out_folder.mkdir(parents=True, exist_ok=True)
    raw = out_folder / f"{hero}.raw.mp3"
    vox = out_folder / f"{hero}.vox.wav"
    bed = out_folder / f"{hero}.bed.wav"
    final = out_folder / f"{hero}.mp3"

    for attempt in range(4):
        try:
            comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
            await comm.save(str(raw))
            break
        except Exception as err:
            if attempt == 3:
                raise
            print(f"RETRY {locale}/{hero} ({attempt + 1}): {type(err).__name__}")
            await asyncio.sleep(2.0)

    # Render warm full-bandwidth vocal track
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-af", VOCAL_FX[hero], "-ac", "1", "-ar", str(SR), str(vox)],
        check=True,
    )
    dur = get_duration_sec(vox) + 0.45
    make_bed_wav(hero, dur, bed)

    # Mix subtle atmospheric stinger bed at -19 dB under voice (pad voice with tail so bed rings out smoothly)
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error",
            "-i", str(vox), "-i", str(bed),
            "-filter_complex",
            "[0:a]apad=pad_dur=0.45[v];[1:a]volume=-19dB[b];[v][b]amix=inputs=2:duration=shortest:normalize=0,alimiter=limit=0.95[out]",
            "-map", "[out]", "-ac", "1", "-ar", str(SR), "-b:a", "96k", str(final),
        ],
        check=True,
    )
    raw.unlink(missing_ok=True)
    vox.unlink(missing_ok=True)
    bed.unlink(missing_ok=True)
    print(f"OK {locale}/{hero}.mp3 ({final.stat().st_size // 1024} KB, {dur:.2f}s) [{voice}]")


async def main() -> None:
    for entry in LINES:
        await synth_one(*entry)
        await asyncio.sleep(1.2)


if __name__ == "__main__":
    asyncio.run(main())
