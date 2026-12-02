"""Calm, clinical score for the short "Implant inside" reel (16.7 s). Original, synthesised here, no licences needed.

Owner, 2026-12-02: "Music is more dramatic not related to clinical sense." So: no drones, hits or whooshes.
Soft felt piano over a quiet warm pad in E major, gentle and even; one light note per label; resolves on the offer.
Cue times follow the short cut: hook 0-2.5, lift/turn 2.5-5.0, explode 5.0, labels 6.1/6.55/7.4/7.85,
reassembly 9.5-11.1, landing 11.9-13.0, offer card 13.0-16.7.
Usage: python3 scripts/audio/implant_inside_short_score.py out.wav
"""
import sys
import wave

import numpy as np

SR, DUR = 48000, 16.72
N = int(SR * DUR)
rng = np.random.default_rng(5)
L = np.zeros(N)
R = np.zeros(N)


def hz(note):
    names = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
    return 440.0 * 2 ** ((names[note[:-1]] + 12 * (int(note[-1]) + 1) - 69) / 12)


def add(sig, start, pan=0.0, gain=1.0):
    i = int(start * SR)
    j = min(N, i + len(sig))
    if j <= i:
        return
    L[i:j] += sig[: j - i] * gain * np.sqrt(0.5 * (1 - pan))
    R[i:j] += sig[: j - i] * gain * np.sqrt(0.5 * (1 + pan))


def piano(note, start, gain=0.14, pan=0.0, dec=2.6):
    """Soft felt piano: few partials, slow attack, gentle decay."""
    f = hz(note)
    t = np.arange(int(dec * 2.2 * SR)) / SR
    s = np.zeros_like(t)
    for k, (amp, dk) in enumerate(((1, 1), (0.3, 0.55), (0.1, 0.35), (0.04, 0.25)), start=1):
        s += amp * np.sin(2 * np.pi * f * k * np.sqrt(1 + 0.0003 * k * k) * t) * np.exp(-t / (dec * dk))
    s += 0.5 * np.sin(2 * np.pi * f * 1.0015 * t) * np.exp(-t / dec)
    s *= np.minimum(1, t / 0.018)  # felt: softer hammer
    add(s / 2, start, pan, gain)


def pad(notes, start, end, gain=0.03):
    t = np.arange(int((end - start) * SR)) / SR
    s = np.zeros_like(t)
    for note in notes:
        for det in (-0.1, 0.1):
            s += np.sin(2 * np.pi * hz(note) * (1 + det / 100) * t + rng.uniform(0, 6.28))
    e = np.minimum(1, t / 1.2) * np.minimum(1, (t[-1] - t) / 1.2)
    add(s * e / len(notes), start, -0.1, gain)
    add(s * e / len(notes), start + 0.015, 0.1, gain)


# quiet harmonic bed: I - vi - IV - V - I (E, C#m, A, B, E)
pad(["E3", "G#3", "B3"], 0.0, 3.2)
pad(["C#3", "E3", "G#3"], 2.6, 5.6)
pad(["A2", "C#3", "E3"], 5.0, 9.8)
pad(["B2", "D#3", "F#3"], 9.3, 13.3)
pad(["E3", "G#3", "B3"], 12.8, DUR)

# gentle piano line, even quarter-ish pulse (~84 bpm), never louder than the voice of a clinic
beat = 60 / 84
line = [("E4", 0.2), ("B4", 0.2 + beat), ("G#4", 0.2 + 2 * beat),
        ("C#4", 2.6), ("G#4", 2.6 + beat), ("E4", 2.6 + 2 * beat),
        ("A3", 5.0)]
for n, s in line:
    piano(n, s, 0.13, 0.15 if "4" in n else -0.15)
for n, s, p in zip(("C#5", "E5", "A4", "C#5"), (6.1, 6.55, 7.4, 7.85), (0.25, -0.25, 0.25, -0.25)):
    piano(n, s, 0.1, p)  # one light note per label
for n, s in (("B3", 9.5), ("F#4", 10.1), ("D#4", 10.6), ("B4", 11.1)):
    piano(n, s, 0.11)
piano("E4", 11.9, 0.13, 0, 3.2)
piano("G#4", 12.4, 0.09)
piano("B4", 12.9, 0.09)
piano("E3", 13.0, 0.11, -0.2, 3.5)  # offer card: settle home
piano("E5", 13.0, 0.08, 0.2, 3.5)
piano("B4", 14.4, 0.07)
piano("G#4", 15.1, 0.06)


def reverb(x, sec=1.8, mix=0.2):
    n = int(sec * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t / (sec / 6.9))
    ir[: int(0.01 * SR)] = 0
    m = 1 << int(np.ceil(np.log2(len(x) + n)))
    y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[: len(x)]
    return x + mix * y / (np.abs(y).max() + 1e-9) * np.abs(x).max()


L[:] = reverb(L)
R[:] = reverb(R)
fade = np.ones(N)
fade[-int(0.8 * SR):] = np.linspace(1, 0, int(0.8 * SR))
fade[: int(0.02 * SR)] = np.linspace(0, 1, int(0.02 * SR))
L *= fade
R *= fade
peak = max(np.abs(L).max(), np.abs(R).max())
st = (np.stack([L, R], 1) / peak * 0.7 * 32767).astype(np.int16)
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(st.tobytes())
print("score →", sys.argv[1])
