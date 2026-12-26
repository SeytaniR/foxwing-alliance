#!/usr/bin/env python3
"""Generates 8 unique neural voice lines (4 pt-BR + 4 en-US) for Foxwing Alliance pilots
using edge-tts with distinct speakers per character and subtle aviation-radio EQ via ffmpeg.
"""
import asyncio
import subprocess
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public/assets/audio/voices"

LINES = [
    # pt-BR (4 genuinely distinct neural speakers + radio character EQ)
    ("pt-BR", "fox",   "pt-BR-FranciscaNeural",        "+8%",  "+6Hz",  "Tenta me alcançar se puder! O céu já tem dona!"),
    ("pt-BR", "wolf",  "pt-BR-AntonioNeural",          "-6%",  "-14Hz", "Deixa eles virem! Nenhum ferro dobra a minha vontade!"),
    ("pt-BR", "eagle", "en-US-AvaMultilingualNeural",  "+3%",  "-3Hz",  "Quando você ouvir o meu motor, já vai ser tarde demais."),
    ("pt-BR", "owl",   "en-US-EmmaMultilingualNeural", "-4%",  "-8Hz",  "Eles confiam na força bruta... eu confio no choque perfeito."),
    # en-US (4 genuinely distinct neural speakers)
    ("en-US", "fox",   "en-US-AnaNeural",              "+6%",  "+3Hz",  "Catch me if you can! The sky already belongs to me!"),
    ("en-US", "wolf",  "en-US-ChristopherNeural",      "-5%",  "-12Hz", "Let them come! No iron breaks my will!"),
    ("en-US", "eagle", "en-US-AriaNeural",             "+2%",  "-2Hz",  "By the time you hear my engine, it's already too late."),
    ("en-US", "owl",   "en-US-MichelleNeural",         "-4%",  "-5Hz",  "They trust brute force... I trust the perfect spark."),
]

# Subtle character-specific EQ on top of cockpit radio band-pass
FILTERS = {
    "fox":   "highpass=f=240,lowpass=f=5200,treble=g=2.5,acompressor=threshold=-18dB:ratio=3,volume=1.15",
    "wolf":  "highpass=f=160,lowpass=f=4200,bass=g=4:f=180,acompressor=threshold=-18dB:ratio=3.5,volume=1.22",
    "eagle": "highpass=f=220,lowpass=f=4800,acompressor=threshold=-18dB:ratio=3,volume=1.16",
    "owl":   "highpass=f=230,lowpass=f=4600,equalizer=f=1600:t=q:w=1.5:g=2,acompressor=threshold=-18dB:ratio=3,volume=1.16",
}


async def synth_one(locale: str, hero: str, voice: str, rate: str, pitch: str, text: str):
    out_folder = OUT_DIR / locale
    out_folder.mkdir(parents=True, exist_ok=True)
    raw = out_folder / f"{hero}.raw.mp3"
    final = out_folder / f"{hero}.mp3"

    comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
    await comm.save(str(raw))

    af = FILTERS[hero]
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-af", af, "-ac", "1", "-ar", "24000", "-b:a", "64k", str(final)],
        check=True
    )
    raw.unlink(missing_ok=True)
    print(f"OK {locale}/{hero}.mp3 ({final.stat().st_size // 1024} KB) [{voice}]")


async def main():
    for entry in LINES:
        await synth_one(*entry)


if __name__ == "__main__":
    asyncio.run(main())
