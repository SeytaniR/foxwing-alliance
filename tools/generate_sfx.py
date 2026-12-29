#!/usr/bin/env python3
"""
Generate 31 rich, multi-layered dieselpunk SFX MP3 files for Foxwing Alliance
using pure Python stdlib synthesis + ffmpeg mastering (EQ, compression, fade, MP3).
"""
import math
import os
import random
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

SR = 44100
OUT_DIR = Path('/home/antigravity/foxwing-alliance/public/assets/audio/sfx')
OUT_DIR.mkdir(parents=True, exist_ok=True)


def clamp(x: float, lo: float = -1.0, hi: float = 1.0) -> float:
    return lo if x < lo else (hi if x > hi else x)


def tanh_sat(x: float, drive: float = 1.0) -> float:
    return math.tanh(x * drive)


def env_ad(t: float, a: float, d: float, power: float = 1.0) -> float:
    if t < 0.0:
        return 0.0
    if t < a:
        return t / max(1e-6, a)
    x = (t - a) / max(1e-6, d)
    if x >= 1.0:
        return 0.0
    return (1.0 - x) ** power


def env_exp(t: float, a: float, tau: float) -> float:
    if t < 0.0:
        return 0.0
    if t < a:
        return t / max(1e-6, a)
    return math.exp(-(t - a) / max(1e-6, tau))


class OnePoleLP:
    def __init__(self, fc: float = 1000.0):
        self.y = 0.0
        self.set_fc(fc)

    def set_fc(self, fc: float) -> None:
        fc = max(25.0, min(SR * 0.45, fc))
        self.a = 1.0 - math.exp(-2.0 * math.pi * fc / SR)

    def step(self, x: float) -> float:
        self.y += self.a * (x - self.y)
        return self.y


class OnePoleHP:
    def __init__(self, fc: float = 200.0):
        self.lp = OnePoleLP(fc)

    def set_fc(self, fc: float) -> None:
        self.lp.set_fc(fc)

    def step(self, x: float) -> float:
        return x - self.lp.step(x)


class BiquadBP:
    def __init__(self, fc: float = 1000.0, q: float = 2.5):
        self.x1 = self.x2 = self.y1 = self.y2 = 0.0
        self.b0 = self.b2 = self.a1 = self.a2 = 0.0
        self.set(fc, q)

    def set(self, fc: float, q: float) -> None:
        fc = max(35.0, min(SR * 0.44, fc))
        q = max(0.3, q)
        w0 = 2.0 * math.pi * fc / SR
        alpha = math.sin(w0) / (2.0 * q)
        cos_w0 = math.cos(w0)
        a0 = 1.0 + alpha
        self.b0 = alpha / a0
        self.b2 = -alpha / a0
        self.a1 = (-2.0 * cos_w0) / a0
        self.a2 = (1.0 - alpha) / a0

    def step(self, x: float) -> float:
        y = self.b0 * x + self.b2 * self.x2 - self.a1 * self.y1 - self.a2 * self.y2
        self.x2, self.x1 = self.x1, x
        self.y2, self.y1 = self.y1, y
        return y


def new_buf(dur: float) -> list[float]:
    return [0.0] * int(SR * dur)


def add_delay_verb(buf: list[float], taps: list[tuple[float, float]]) -> list[float]:
    n = len(buf)
    out = list(buf)
    for delay_s, gain in taps:
        d = int(delay_s * SR)
        if d <= 0:
            continue
        for i in range(d, n):
            out[i] += buf[i - d] * gain
    return out


def normalize(buf: list[float], peak: float = 0.92) -> list[float]:
    mx = max((abs(v) for v in buf), default=1e-6)
    if mx < 1e-6:
        return buf
    sc = peak / mx
    return [clamp(v * sc, -1.0, 1.0) for v in buf]


def save_mp3(name: str, samples: list[float], af_filter: str = '', bitrate: str = '96k') -> tuple[str, float, int]:
    samples = normalize(samples, 0.91)
    # Soft 3ms fade out to eliminate clicks
    fade_n = min(len(samples), int(0.004 * SR))
    for i in range(fade_n):
        samples[len(samples) - 1 - i] *= i / max(1, fade_n)

    out_path = OUT_DIR / f'{name}.mp3'
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tf:
        wav_path = tf.name
    try:
        with wave.open(wav_path, 'wb') as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            raw = struct.pack('<' + 'h' * len(samples), *(int(clamp(s) * 32767.0) for s in samples))
            wf.writeframes(raw)
        cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-i', wav_path]
        if af_filter:
            cmd += ['-af', af_filter]
        cmd += ['-ac', '1', '-ar', '44100', '-b:a', bitrate, str(out_path)]
        subprocess.run(cmd, check=True)
    finally:
        if os.path.exists(wav_path):
            os.remove(wav_path)
    return name, len(samples) / SR, out_path.stat().st_size


# ---------------- WEAPONS ----------------

def sfx_mg(rng: random.Random) -> list[float]:
    b = new_buf(0.16)
    lp, bp, hp = OnePoleLP(2600), BiquadBP(1850, 2.8), OnePoleHP(900)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        # Gunpowder crack + mechanical brass bolt clack + punchy low thump
        f = 95 + 210 * math.exp(-t / 0.018)
        ph += 2 * math.pi * f / SR
        thump = math.sin(ph) * env_exp(t, 0.001, 0.026) * 1.1
        lp.set_fc(3600 * math.exp(-t / 0.045) + 420)
        crack = lp.step(w) * env_exp(t, 0.0005, 0.022) * 1.25
        bolt = bp.step(w) * env_exp(t - 0.028, 0.001, 0.012) * 0.45
        ping = hp.step(math.sin(2 * math.pi * 2450 * t) * env_exp(t, 0.001, 0.008)) * 0.14
        b[i] = tanh_sat(thump + crack + bolt + ping, 1.8)
    return add_delay_verb(b, [(0.032, 0.12), (0.068, 0.06)])


def sfx_gatling(rng: random.Random) -> list[float]:
    b = new_buf(0.11)
    lp, bp = OnePoleLP(3000), BiquadBP(2200, 3.2)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        f = 120 + 260 * math.exp(-t / 0.012)
        ph += 2 * math.pi * f / SR
        punch = math.sin(ph) * env_exp(t, 0.0008, 0.016) * 0.95
        lp.set_fc(4200 * math.exp(-t / 0.028) + 600)
        snap = lp.step(w) * env_exp(t, 0.0004, 0.016) * 1.35
        brass = bp.step(w) * env_exp(t - 0.016, 0.001, 0.01) * 0.4
        b[i] = tanh_sat(punch + snap + brass, 2.0)
    return b


def sfx_cannon(rng: random.Random) -> list[float]:
    b = new_buf(0.58)
    lp, hp, bp = OnePoleLP(1600), OnePoleHP(180), BiquadBP(620, 2.0)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        f = 42 + 150 * math.exp(-t / 0.045)
        ph += 2 * math.pi * f / SR
        sub = math.sin(ph) * env_exp(t, 0.002, 0.13) * 1.5
        lp.set_fc(2400 * math.exp(-t / 0.09) + 180)
        blast = lp.step(w) * env_exp(t, 0.001, 0.11) * 1.45
        breech = bp.step(w) * env_exp(t - 0.055, 0.004, 0.035) * 0.35
        ring = hp.step(math.sin(2 * math.pi * 410 * t) * env_exp(t, 0.002, 0.09)) * 0.18
        b[i] = tanh_sat(sub + blast + breech + ring, 2.1)
    return add_delay_verb(b, [(0.075, 0.22), (0.16, 0.13), (0.28, 0.07)])


def sfx_tesla(rng: random.Random) -> list[float]:
    b = new_buf(0.32)
    bp, hp = BiquadBP(2600, 3.5), OnePoleHP(700)
    ph1 = ph2 = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        f1 = 220 + 680 * math.exp(-t / 0.045) + 45 * math.sin(2 * math.pi * 55 * t)
        f2 = f1 * 1.498
        ph1 += 2 * math.pi * f1 / SR
        ph2 += 2 * math.pi * f2 / SR
        zap = (math.sin(ph1) + 0.55 * math.sin(ph2)) * env_exp(t, 0.001, 0.065)
        crackle_gate = 1.0 if (rng.random() < 0.22 or t < 0.035) else 0.18
        arc = bp.step(w * crackle_gate) * env_exp(t, 0.001, 0.095) * 1.4
        snap = hp.step(w) * env_exp(t, 0.0005, 0.025) * 0.65
        b[i] = tanh_sat(zap * 0.72 + arc + snap, 1.9)
    return add_delay_verb(b, [(0.048, 0.16), (0.11, 0.09)])


def sfx_missile(rng: random.Random) -> list[float]:
    b = new_buf(0.54)
    bp, lp = BiquadBP(1100, 1.2), OnePoleLP(2200)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        # Ignitor pop + rocket swoosh rising then fading
        pop = lp.step(w) * env_exp(t, 0.002, 0.028) * 1.1
        fc = 680 + 1650 * min(1.0, t / 0.16) * math.exp(-max(0.0, t - 0.16) / 0.35)
        bp.set(fc, 1.35)
        whoosh = bp.step(w) * env_ad(t, 0.02, 0.50, 1.6) * 1.6
        whine = math.sin(2 * math.pi * (440 + 480 * min(1.0, t / 0.22)) * t) * env_ad(t, 0.015, 0.24, 1.4) * 0.14
        b[i] = tanh_sat(pop + whoosh + whine, 1.6)
    return add_delay_verb(b, [(0.09, 0.14), (0.20, 0.07)])


def sfx_flamer(rng: random.Random) -> list[float]:
    b = new_buf(0.28)
    lp, bp = OnePoleLP(950), BiquadBP(480, 1.0)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        turb = 0.72 + 0.28 * math.sin(2 * math.pi * 24 * t + rng.uniform(-0.3, 0.3))
        lp.set_fc(620 + 900 * math.exp(-t / 0.12))
        roar = (lp.step(w) * 1.1 + bp.step(w) * 0.9) * turb * env_ad(t, 0.025, 0.25, 1.5)
        b[i] = tanh_sat(roar, 1.7)
    return b


def sfx_mine(rng: random.Random) -> list[float]:
    b = new_buf(0.26)
    bp = BiquadBP(920, 4.0)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        clunk = math.sin(2 * math.pi * 165 * t) * env_exp(t, 0.002, 0.045) * 0.85
        latch = bp.step(w) * env_exp(t, 0.001, 0.025) * 0.7
        # Mechanical arming ping
        f = 740 if t > 0.08 else 520
        ph += 2 * math.pi * f / SR
        ping = math.sin(ph) * env_exp(t - (0.08 if t > 0.08 else 0.02), 0.001, 0.042) * 0.32
        b[i] = tanh_sat(clunk + latch + ping, 1.4)
    return b


# ---------------- IMPACTS & EXPLOSIONS ----------------

def sfx_armor_hit(rng: random.Random) -> list[float]:
    b = new_buf(0.14)
    bp = BiquadBP(2900, 6.0)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        clink = (math.sin(2 * math.pi * 1720 * t) + 0.65 * math.sin(2 * math.pi * 2840 * t) + 0.4 * math.sin(2 * math.pi * 4120 * t)) * env_exp(t, 0.0005, 0.024)
        ric = bp.step(w) * env_exp(t, 0.0004, 0.032) * 0.9
        thud = math.sin(2 * math.pi * 180 * t) * env_exp(t, 0.001, 0.018) * 0.5
        b[i] = tanh_sat(clink * 0.45 + ric + thud, 1.5)
    return b


def make_boom(rng: random.Random, dur: float, sub_f0: float, lp_f0: float, crack_g: float, reverb_g: float) -> list[float]:
    b = new_buf(dur)
    lp, bp, hp = OnePoleLP(lp_f0), BiquadBP(520, 1.2), OnePoleHP(1200)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        f = 28 + sub_f0 * math.exp(-t / (dur * 0.14))
        ph += 2 * math.pi * f / SR
        sub = math.sin(ph) * env_exp(t, 0.003, dur * 0.28) * 1.45
        lp.set_fc(lp_f0 * math.exp(-t / (dur * 0.24)) + 95)
        rumble = lp.step(w) * env_exp(t, 0.002, dur * 0.30) * 1.65
        fire = bp.step(w) * env_ad(t, 0.015, dur * 0.62, 1.9) * 0.72
        debris = hp.step(w) * env_exp(t, 0.001, 0.055) * crack_g
        b[i] = tanh_sat(sub + rumble + fire + debris, 2.2)
    return add_delay_verb(b, [(0.085, reverb_g), (0.19, reverb_g * 0.62), (0.34, reverb_g * 0.35)])


def sfx_boom_air(rng: random.Random) -> list[float]:
    return make_boom(rng, 0.72, 95, 1900, 0.8, 0.20)


def sfx_boom_ground(rng: random.Random) -> list[float]:
    return make_boom(rng, 0.95, 72, 1300, 0.65, 0.28)


def sfx_kamikaze(rng: random.Random) -> list[float]:
    b = make_boom(rng, 0.88, 130, 2400, 1.15, 0.24)
    # Sharp metallic shrapnel ring on front
    for i in range(int(0.18 * SR)):
        t = i / SR
        b[i] += (math.sin(2 * math.pi * 1380 * t) * 0.25 + math.sin(2 * math.pi * 2140 * t) * 0.16) * env_exp(t, 0.001, 0.04)
    return b


def sfx_bomb_drop(rng: random.Random) -> list[float]:
    b = new_buf(0.56)
    bp = BiquadBP(1200, 2.2)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        u = t / 0.56
        f = 1320 * (0.24 ** u)
        ph += 2 * math.pi * f / SR
        whistle = math.sin(ph) * env_ad(t, 0.04, 0.52, 1.3) * 0.65
        bp.set(f * 1.1, 3.0)
        air = bp.step(rng.uniform(-1, 1)) * env_ad(t, 0.03, 0.52, 1.4) * 0.48
        b[i] = tanh_sat(whistle + air, 1.2)
    return b


def sfx_aa_fire(rng: random.Random) -> list[float]:
    b = new_buf(0.38)
    lp, bp = OnePoleLP(1400), BiquadBP(440, 2.0)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        f = 58 + 145 * math.exp(-t / 0.035)
        ph += 2 * math.pi * f / SR
        thump = math.sin(ph) * env_exp(t, 0.002, 0.085) * 1.35
        lp.set_fc(1800 * math.exp(-t / 0.07) + 190)
        bark = lp.step(w) * env_exp(t, 0.001, 0.085) * 1.3
        pipe = bp.step(w) * env_exp(t, 0.004, 0.065) * 0.55
        b[i] = tanh_sat(thump + bark + pipe, 2.0)
    return add_delay_verb(b, [(0.07, 0.16), (0.15, 0.08)])


def sfx_aa_flyby(rng: random.Random) -> list[float]:
    b = new_buf(0.42)
    bp = BiquadBP(900, 3.2)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        u = t / 0.42
        # Doppler zip past camera!
        f = 980 * (0.20 ** u)
        ph += 2 * math.pi * f / SR
        env = math.sin(math.pi * u) ** 1.4
        bp.set(f * 1.4, 2.8)
        air = bp.step(rng.uniform(-1, 1)) * env * 1.25
        tone = math.sin(ph) * env * 0.35
        b[i] = tanh_sat(air + tone, 1.4)
    return b


def sfx_hit_hull(rng: random.Random) -> list[float]:
    b = new_buf(0.28)
    lp, bp = OnePoleLP(1500), BiquadBP(780, 3.4)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        f = 64 + 170 * math.exp(-t / 0.028)
        ph += 2 * math.pi * f / SR
        thud = math.sin(ph) * env_exp(t, 0.001, 0.08) * 1.3
        crunch = lp.step(w) * env_exp(t, 0.001, 0.075) * 1.2
        plate = (bp.step(w) + math.sin(2 * math.pi * 620 * t) * 0.3 + math.sin(2 * math.pi * 1090 * t) * 0.2) * env_exp(t, 0.001, 0.055)
        b[i] = tanh_sat(thud + crunch + plate * 0.7, 2.1)
    return b


def sfx_hit_shield(rng: random.Random) -> list[float]:
    b = new_buf(0.28)
    bp = BiquadBP(1800, 4.5)
    for i in range(len(b)):
        t = i / SR
        fm = math.sin(2 * math.pi * 140 * t) * 160 * math.exp(-t / 0.08)
        chime = (math.sin(2 * math.pi * 680 * t + fm * 0.01) + 0.5 * math.sin(2 * math.pi * 1240 * t)) * env_exp(t, 0.002, 0.095)
        shimmer = bp.step(rng.uniform(-1, 1)) * env_exp(t, 0.001, 0.06) * 0.65
        b[i] = tanh_sat(chime * 0.75 + shimmer, 1.3)
    return add_delay_verb(b, [(0.05, 0.16)])


# ---------------- BOSSES, MINING & SPECIALS ----------------

def sfx_boss_roar(rng: random.Random) -> list[float]:
    b = new_buf(1.18)
    lp, bp = OnePoleLP(780), BiquadBP(260, 2.2)
    ph1 = ph2 = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        # Industrial diesel foghorn + metallic groan
        f = 74 + 30 * math.sin(2 * math.pi * 2.1 * t) - 24 * (t / 1.18)
        ph1 += 2 * math.pi * f / SR
        ph2 += 2 * math.pi * (f * 1.498) / SR
        horn = (math.sin(ph1) + 0.55 * math.sin(2 * ph1) + 0.45 * math.sin(ph2) + 0.25 * math.sin(3 * ph1))
        env = env_ad(t, 0.08, 1.1, 1.4)
        growl = (lp.step(w) * 0.9 + bp.step(w) * 0.6) * env
        b[i] = tanh_sat((horn * 0.8 + growl) * env, 2.1)
    return add_delay_verb(b, [(0.11, 0.26), (0.24, 0.16), (0.42, 0.09)])


def sfx_boss_beam(rng: random.Random) -> list[float]:
    b = new_buf(0.86)
    bp, lp = BiquadBP(1150, 2.0), OnePoleLP(1800)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        env = env_ad(t, 0.04, 0.82, 1.45)
        f = 155 + 310 * math.exp(-t / 0.22) + 28 * math.sin(2 * math.pi * 42 * t)
        ph += 2 * math.pi * f / SR
        core = (math.sin(ph) + 0.45 * math.sin(2.5 * ph)) * env
        sizzle = (bp.step(w) * 0.95 + lp.step(w) * 0.5) * env
        b[i] = tanh_sat(core * 0.72 + sizzle, 1.9)
    return add_delay_verb(b, [(0.08, 0.18), (0.17, 0.10)])


def sfx_crunch(rng: random.Random) -> list[float]:
    b = make_boom(rng, 0.62, 110, 1750, 1.1, 0.22)
    bp = BiquadBP(1450, 3.0)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        shear = bp.step(w) * env_exp(t, 0.001, 0.14) * 1.1
        clang = math.sin(2 * math.pi * 340 * t) * env_exp(t, 0.002, 0.11) * 0.45
        b[i] = tanh_sat(b[i] * 0.85 + shear + clang, 1.8)
    return b


def sfx_hook(rng: random.Random) -> list[float]:
    b = new_buf(0.38)
    bp = BiquadBP(1950, 3.8)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        # Rapid chain rattle + heavy latch
        rattle = sum(env_exp(t - k * 0.032, 0.001, 0.015) for k in range(8))
        clank = (math.sin(2 * math.pi * 1180 * t) + 0.6 * math.sin(2 * math.pi * 2340 * t)) * rattle * 0.16
        chain = bp.step(w) * (0.35 + 0.65 * rattle * 0.35) * env_ad(t, 0.01, 0.36, 1.3)
        b[i] = tanh_sat(chain + clank, 1.7)
    return b


def sfx_venom(rng: random.Random) -> list[float]:
    b = new_buf(0.46)
    bp = BiquadBP(1300, 3.0)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        fc = 520 + 1800 * (0.5 + 0.5 * math.sin(2 * math.pi * 16 * t))
        bp.set(fc, 3.2)
        sizzle = bp.step(w) * env_ad(t, 0.012, 0.44, 1.7) * 1.35
        b[i] = tanh_sat(sizzle, 1.5)
    return b


def sfx_hive_shield(rng: random.Random) -> list[float]:
    b = new_buf(0.55)
    bp = BiquadBP(1400, 4.0)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        f = 240 + 420 * (t / 0.55)
        ph += 2 * math.pi * f / SR
        hum = (math.sin(ph) + 0.5 * math.sin(ph * 1.5)) * env_ad(t, 0.03, 0.50, 1.3)
        clang = bp.step(rng.uniform(-1, 1)) * env_exp(t, 0.002, 0.08) * 0.8
        b[i] = tanh_sat(hum * 0.72 + clang, 1.4)
    return add_delay_verb(b, [(0.06, 0.18), (0.14, 0.10)])


def sfx_dash(rng: random.Random) -> list[float]:
    b = new_buf(0.42)
    bp, lp = BiquadBP(800, 1.3), OnePoleLP(1600)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        u = t / 0.42
        bp.set(340 + 2100 * math.sin(math.pi * u), 1.4)
        whoosh = (bp.step(w) * 1.3 + lp.step(w) * 0.7) * env_ad(t, 0.03, 0.39, 1.5)
        b[i] = tanh_sat(whoosh, 1.65)
    return add_delay_verb(b, [(0.06, 0.14)])


def sfx_skill_buff(rng: random.Random) -> list[float]:
    b = new_buf(0.62)
    # Warm dieselpunk brass chord swell (C4-G4-D5)
    notes = [261.63, 392.00, 523.25, 587.33]
    for i in range(len(b)):
        t = i / SR
        env = env_ad(t, 0.04, 0.56, 1.5)
        s = 0.0
        for idx, f in enumerate(notes):
            fe = f * (1.0 + 0.004 * math.sin(2 * math.pi * 5.2 * t + idx))
            s += (math.sin(2 * math.pi * fe * t) + 0.28 * math.sin(4 * math.pi * fe * t)) * (0.28 / (1 + idx * 0.12))
        b[i] = tanh_sat(s * env, 1.35)
    return add_delay_verb(b, [(0.08, 0.22), (0.18, 0.12)])


def sfx_skill_emp(rng: random.Random) -> list[float]:
    b = new_buf(0.72)
    bp, lp = BiquadBP(1400, 2.2), OnePoleLP(900)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        f = 920 * math.exp(-t / 0.16) + 52
        ph += 2 * math.pi * f / SR
        drop = (math.sin(ph) + 0.35 * math.sin(ph * 2)) * env_exp(t, 0.003, 0.24)
        burst = (bp.step(w) * 1.1 + lp.step(w) * 0.9) * env_exp(t, 0.002, 0.22)
        b[i] = tanh_sat(drop * 0.9 + burst, 1.9)
    return add_delay_verb(b, [(0.09, 0.22), (0.21, 0.11)])


def sfx_level_up(rng: random.Random) -> list[float]:
    b = new_buf(1.15)
    # Heroic brass-chime arpeggio (C4 -> E4 -> G4 -> C5!)
    chord = [(0.00, 392.00), (0.09, 523.25), (0.18, 659.25), (0.28, 783.99), (0.28, 1046.50)]
    for i in range(len(b)):
        t = i / SR
        s = 0.0
        for st, f in chord:
            dt = t - st
            if dt < 0:
                continue
            env = env_ad(dt, 0.015, 0.78 if st >= 0.27 else 0.32, 1.65)
            s += (math.sin(2 * math.pi * f * dt) + 0.38 * math.sin(4 * math.pi * f * dt) + 0.14 * math.sin(6 * math.pi * f * dt)) * env * 0.28
        b[i] = tanh_sat(s, 1.25)
    return add_delay_verb(b, [(0.085, 0.25), (0.19, 0.15), (0.34, 0.08)])


# ---------------- WEATHER & WORKSHOP / UI ----------------

def sfx_thunder(rng: random.Random) -> list[float]:
    b = new_buf(1.65)
    lp, bp = OnePoleLP(340), BiquadBP(180, 1.0)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        crack = math.sin(2 * math.pi * 62 * t) * env_exp(t, 0.004, 0.18) * 0.6
        surge = 0.65 + 0.35 * math.sin(2 * math.pi * 3.8 * t) * math.sin(2 * math.pi * 9.2 * t)
        lp.set_fc(520 * math.exp(-t / 0.55) + 75)
        roll = (lp.step(w) * 1.45 + bp.step(w) * 0.85) * surge * env_ad(t, 0.012, 1.60, 1.75)
        b[i] = tanh_sat(crack + roll, 1.8)
    return add_delay_verb(b, [(0.18, 0.28), (0.41, 0.18), (0.68, 0.11)])


def sfx_solar_beam(rng: random.Random) -> list[float]:
    b = new_buf(0.68)
    bp, hp = BiquadBP(2200, 1.8), OnePoleHP(500)
    ph = 0.0
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        f = 780 * math.exp(-t / 0.18) + 120
        ph += 2 * math.pi * f / SR
        burn = (bp.step(w) * 1.2 + hp.step(w) * 0.5) * env_exp(t, 0.003, 0.26)
        tone = math.sin(ph) * env_exp(t, 0.002, 0.2) * 0.55
        b[i] = tanh_sat(burn + tone, 1.7)
    return add_delay_verb(b, [(0.08, 0.2), (0.18, 0.1)])


def sfx_weld(rng: random.Random) -> list[float]:
    b = new_buf(0.56)
    bp, hp = BiquadBP(2400, 2.2), OnePoleHP(1400)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        # Blowtorch hiss + electric arc crackle
        sp = 1.0 if rng.random() < 0.16 else 0.25
        hiss = bp.step(w) * env_ad(t, 0.02, 0.52, 1.35) * 1.05
        crackle = hp.step(w * sp) * env_ad(t, 0.01, 0.44, 1.6) * 0.85
        hum = math.sin(2 * math.pi * 120 * t) * env_ad(t, 0.02, 0.42, 1.3) * 0.18
        b[i] = tanh_sat(hiss + crackle + hum, 1.6)
    return b


def sfx_forge(rng: random.Random) -> list[float]:
    b = new_buf(0.52)
    bp = BiquadBP(1850, 4.5)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        # Heavy anvil hammer strike + warm steel ring
        hit = math.sin(2 * math.pi * 185 * t) * env_exp(t, 0.001, 0.04) * 1.1
        ring = (
            math.sin(2 * math.pi * 880 * t) * 0.55
            + math.sin(2 * math.pi * 1790 * t) * 0.35
            + math.sin(2 * math.pi * 2720 * t) * 0.2
        ) * env_exp(t, 0.001, 0.18)
        spark = bp.step(w) * env_exp(t, 0.0005, 0.03) * 0.7
        b[i] = tanh_sat(hit + ring * 0.65 + spark, 1.45)
    return add_delay_verb(b, [(0.065, 0.2), (0.14, 0.11)])


def sfx_ui_click(rng: random.Random) -> list[float]:
    b = new_buf(0.09)
    bp = BiquadBP(1650, 4.0)
    for i in range(len(b)):
        t = i / SR
        w = rng.uniform(-1, 1)
        # Tactile mechanical brass switch click
        tick = (math.sin(2 * math.pi * 780 * t) * 0.45 + math.sin(2 * math.pi * 1940 * t) * 0.25) * env_exp(t, 0.0005, 0.012)
        mech = bp.step(w) * env_exp(t, 0.0005, 0.014) * 0.75
        b[i] = tanh_sat(tick + mech, 1.3)
    return b


RECIPES = [
    ('mg', sfx_mg, 'highpass=f=70,acompressor=threshold=-14dB:ratio=3', '96k'),
    ('gatling', sfx_gatling, 'highpass=f=90,acompressor=threshold=-14dB:ratio=3', '96k'),
    ('cannon', sfx_cannon, 'lowshelf=g=3:f=110,acompressor=threshold=-15dB:ratio=4', '96k'),
    ('tesla', sfx_tesla, 'highpass=f=120', '96k'),
    ('missile', sfx_missile, 'highpass=f=90', '96k'),
    ('flamer', sfx_flamer, 'lowpass=f=3200', '96k'),
    ('mine', sfx_mine, '', '96k'),
    ('armor_hit', sfx_armor_hit, 'highpass=f=140', '96k'),
    ('boom_air', sfx_boom_air, 'lowshelf=g=3:f=95,acompressor=threshold=-15dB:ratio=4', '96k'),
    ('boom_ground', sfx_boom_ground, 'lowshelf=g=4:f=85,acompressor=threshold=-15dB:ratio=4', '96k'),
    ('kamikaze', sfx_kamikaze, 'lowshelf=g=3:f=95,acompressor=threshold=-14dB:ratio=4', '96k'),
    ('bomb_drop', sfx_bomb_drop, 'highpass=f=160', '96k'),
    ('aa_fire', sfx_aa_fire, 'lowshelf=g=3:f=100,acompressor=threshold=-15dB:ratio=3.5', '96k'),
    ('aa_flyby', sfx_aa_flyby, '', '96k'),
    ('hit_hull', sfx_hit_hull, 'lowshelf=g=2:f=100', '96k'),
    ('hit_shield', sfx_hit_shield, '', '96k'),
    ('boss_roar', sfx_boss_roar, 'lowshelf=g=3:f=90,acompressor=threshold=-14dB:ratio=4', '112k'),
    ('boss_beam', sfx_boss_beam, 'acompressor=threshold=-14dB:ratio=3', '96k'),
    ('crunch', sfx_crunch, 'lowshelf=g=3:f=95,acompressor=threshold=-14dB:ratio=4', '96k'),
    ('hook', sfx_hook, 'highpass=f=140', '96k'),
    ('venom', sfx_venom, '', '96k'),
    ('hive_shield', sfx_hive_shield, '', '96k'),
    ('dash', sfx_dash, '', '96k'),
    ('skill_buff', sfx_skill_buff, '', '96k'),
    ('skill_emp', sfx_skill_emp, 'lowshelf=g=3:f=100', '96k'),
    ('level_up', sfx_level_up, '', '112k'),
    ('thunder', sfx_thunder, 'lowshelf=g=4:f=85,acompressor=threshold=-15dB:ratio=3.5', '96k'),
    ('solar_beam', sfx_solar_beam, '', '96k'),
    ('weld', sfx_weld, '', '96k'),
    ('forge', sfx_forge, '', '96k'),
    ('ui_click', sfx_ui_click, '', '96k'),
]


def main() -> None:
    rng = random.Random(20261228)
    total_bytes = 0
    for name, fn, af, br in RECIPES:
        samples = fn(rng)
        n, dur, sz = save_mp3(name, samples, af, br)
        total_bytes += sz
        print(f'  {n:14s}  {dur:4.2f}s  {sz / 1024:5.1f} KB')
    print(f'Generated {len(RECIPES)} MP3 SFX files in {OUT_DIR} — total: {total_bytes / 1024:.1f} KB')


if __name__ == '__main__':
    main()
