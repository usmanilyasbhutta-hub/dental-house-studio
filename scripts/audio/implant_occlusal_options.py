"""Three original sound options for the occlusal implant reel (owner, 2026-12-02: "Sounds should be changed").

All synthesised here from scratch (no samples, no licences needed). Cue times follow ImplantRevealOcclusal:
hook 0-2.3 s, lift 2.0 s, 360 turn 3.2-7.2 s, explode 7.4 s, labels 8.73/9.27/9.8/10.33 s, abutment seats 13.6 s,
screw 14.3-15.7 s, crown 15.7-16.5 s, landing 17.3-18.8 s, loop at 20 s.

  A piano    warm felt piano + cello, E major -> C# minor -> back to E (calm, clinic-like)
  B marimba  marimba + soft pulse at 96 bpm, D major (light, modern explainer)
  C cinema   stretch: low drone, air whooshes on the lift/turn/explode, glass ticks on labels, deep landing hit
  combo      the owner's pick (A + C): piano/cello score with C's whooshes, hits and glass ticks, in E

Usage: python3 scripts/audio/implant_occlusal_options.py piano|marimba|cinema|combo out.wav
"""
import sys
import wave

import numpy as np

SR, DUR = 48000, 20.0
N = int(SR * DUR)
rng = np.random.default_rng(11)
L = np.zeros(N)
R = np.zeros(N)
LABELS = (8.73, 9.27, 9.8, 10.33)


def hz(note):
    names = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
    n, o = note[:-1], int(note[-1])
    return 440.0 * 2 ** ((names[n] + 12 * (o + 1) - 69) / 12)


def add(sig, start, pan=0.0, gain=1.0):
    i = int(start * SR)
    j = min(N, i + len(sig))
    if j <= i or i < 0:
        return
    L[i:j] += sig[: j - i] * gain * np.sqrt(0.5 * (1 - pan))
    R[i:j] += sig[: j - i] * gain * np.sqrt(0.5 * (1 + pan))


def tt(sec):
    return np.arange(int(sec * SR)) / SR


def attack(t, a):
    return np.minimum(1, t / a)


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.zeros_like(x)
    acc = 0.0
    # one-pole, vectorised in blocks via cumulative filter
    from_ = x * (1 - a)
    for i in range(len(x)):
        acc = from_[i] + a * acc
        y[i] = acc
    return y


# ---------- instruments ----------
def piano(note, start, gain=0.2, pan=0.0, dec=2.8):
    f = hz(note)
    t = tt(dec * 2.2)
    s = np.zeros_like(t)
    for k, (amp, dk) in enumerate(((1, 1), (0.45, 0.6), (0.22, 0.4), (0.1, 0.28), (0.05, 0.2)), start=1):
        fk = f * k * np.sqrt(1 + 0.0004 * k * k)  # slight string inharmonicity
        s += amp * np.sin(2 * np.pi * fk * t) * np.exp(-t / (dec * dk))
    s += 0.6 * np.sin(2 * np.pi * f * 1.002 * t) * np.exp(-t / dec)  # two strings, slow beating
    s *= attack(t, 0.006)
    add(s / 2, start, pan, gain)


def cello(notes, start, end, gain=0.06):
    t = tt(end - start)
    s = np.zeros_like(t)
    for note in notes:
        f = hz(note)
        vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / 1.5)
        ph = 2 * np.pi * np.cumsum(f * vib) / SR
        for k, a in ((1, 1), (2, 0.5), (3, 0.33), (4, 0.2), (5, 0.12)):
            s += a * np.sin(k * ph)
    e = np.minimum(1, t / 1.4) * np.minimum(1, (t[-1] - t) / 1.4)
    add(s * e / len(notes), start, -0.2, gain)
    add(s * e / len(notes), start + 0.017, 0.2, gain)


def marimba(note, start, gain=0.22, pan=0.0):
    f = hz(note)
    t = tt(1.6)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.55) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t / 0.09)
    s += 0.15 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t / 0.02)
    add(s * attack(t, 0.002), start, pan, gain)


def softpad(notes, start, end, gain=0.04):
    t = tt(end - start)
    s = np.zeros_like(t)
    for note in notes:
        for det in (-0.15, 0.15):
            s += np.sin(2 * np.pi * hz(note) * (1 + det / 100) * t + rng.uniform(0, 6.28))
    e = np.minimum(1, t / 1.0) * np.minimum(1, (t[-1] - t) / 1.0)
    add(s * e / len(notes), start, 0, gain)


def kick(start, gain=0.25):
    t = tt(0.35)
    f = 55 + 70 * np.exp(-t / 0.03)
    add(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.12), start, 0, gain)


def shaker(start, gain=0.035, pan=0.2):
    t = tt(0.09)
    n = rng.standard_normal(len(t))
    n = n - np.concatenate([[0], n[:-1]])  # brighter
    add(n * np.exp(-t / 0.025) * attack(t, 0.01), start, pan, gain)


def whoosh(start, length, gain=0.12, rise=True, pan_from=-0.6, pan_to=0.6):
    t = tt(length)
    n = rng.standard_normal(len(t))
    shape = np.sin(np.pi * t / length) ** 2 if not rise else (t / length) ** 2 * np.exp(-(t / length - 1) ** 2 * 0)
    if rise:
        shape = np.sin(0.5 * np.pi * t / length) ** 3
    lp = lowpass(n, 900) + 0.35 * (n - lowpass(n, 2500)) * (t / length)
    sig = lp * shape
    pans = np.linspace(pan_from, pan_to, len(t))
    i = int(start * SR)
    j = min(N, i + len(t))
    L[i:j] += (sig * np.sqrt(0.5 * (1 - pans)))[: j - i] * gain
    R[i:j] += (sig * np.sqrt(0.5 * (1 + pans)))[: j - i] * gain


def drone(note, start, end, gain=0.05):
    t = tt(end - start)
    f = hz(note)
    s = np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2.003 * t) + 0.25 * np.sin(2 * np.pi * f * 3 * t)
    s *= 1 + 0.15 * np.sin(2 * np.pi * 0.17 * t)
    e = np.minimum(1, t / 2.0) * np.minimum(1, (t[-1] - t) / 1.5)
    add(s * e, start, 0, gain)


def glass(note, start, gain=0.07, pan=0.0):
    f = hz(note)
    t = tt(1.8)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.7) + 0.4 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.25)
    add(s * attack(t, 0.001), start, pan, gain)


def hit(start, gain=0.3):
    t = tt(2.2)
    f = 40 + 50 * np.exp(-t / 0.08)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.7)
    s += 0.2 * lowpass(rng.standard_normal(len(t)), 400) * np.exp(-t / 0.15)
    add(s, start, 0, gain)


# ---------- the three options ----------
def option_piano():
    cello(["E2", "B2"], 0.0, 3.8)
    cello(["C#2", "G#2"], 3.2, 8.2)          # major -> relative minor as it lifts and turns
    cello(["A1", "E2"], 7.6, 13.8)
    cello(["B1", "F#2"], 13.2, 17.0)
    cello(["E2", "B2"], 16.4, 20.0)
    for i, n in enumerate(["E4", "G#4", "B4"]):
        piano(n, 0.15 + i * 0.5, 0.14, -0.2 + 0.2 * i)
    for i, n in enumerate(["C#4", "E4", "G#4", "C#5", "E5"]):  # lift
        piano(n, 2.0 + i * 0.42, 0.13, -0.3 + 0.15 * i)
    for i, n in enumerate(["G#4", "E4", "C#4", "E4"]):  # the turn
        piano(n, 4.6 + i * 0.68, 0.08, 0.25 * (-1) ** i)
    piano("A2", 7.4, 0.16, 0, 4)
    piano("E4", 7.4, 0.1, 0.1, 3)
    for n, s, p in zip(("A4", "C#5", "E5", "A5"), LABELS, (0.3, -0.3, 0.3, -0.3)):
        piano(n, s, 0.15, p)
    piano("B3", 13.6, 0.15)
    for i, n in enumerate(["D#4", "F#4", "B4"]):
        piano(n, 14.3 + i * 0.45, 0.1, 0.2 * (i - 1))
    piano("E5", 15.8, 0.15, 0, 3.5)
    piano("E3", 15.8, 0.12, 0, 3.5)
    piano("B4", 17.6, 0.08)
    piano("G#4", 18.3, 0.07)


def option_marimba():
    beat = 60 / 96
    t = 0.0
    k = 0
    while t < 19.4:
        if not (7.2 < t < 8.6):  # a breath of space at the explode
            if k % 4 == 0 and 2.0 < t < 17.5:
                kick(t, 0.16)
            shaker(t + beat / 2, 0.025, 0.25 * (-1) ** k)
        t += beat
        k += 1
    chords = [(0.0, 3.6, ["D4", "F#4", "A4"]), (3.0, 7.6, ["B3", "D4", "F#4"]), (7.2, 13.6, ["G3", "B3", "D4"]),
              (13.0, 17.0, ["A3", "C#4", "E4"]), (16.4, 20.0, ["D4", "F#4", "A4"])]
    for s, e, ch in chords:
        softpad(ch, s, e, 0.03)
    for i, n in enumerate(["D5", "F#5", "A5"]):
        marimba(n, 0.2 + i * beat / 2, 0.16)
    for i, n in enumerate(["B4", "D5", "F#5", "B5", "F#5", "D5", "B4", "D5"]):  # lift + turn
        marimba(n, 2.0 + i * beat / 2, 0.15, 0.3 * (-1) ** i)
    for i, n in enumerate(["F#5", "D5", "B4", "F#4"]):
        marimba(n, 4.6 + i * beat, 0.11, -0.2 * (-1) ** i)
    marimba("G3", 7.4, 0.25)
    marimba("D4", 7.4, 0.18)
    for n, s, p in zip(("G5", "B5", "D6", "G6"), LABELS, (0.3, -0.3, 0.3, -0.3)):
        marimba(n, s, 0.2, p)
    marimba("A4", 13.6, 0.2)
    for i in range(3):
        marimba("E5", 14.3 + i * 0.45, 0.13, 0.2 * (i - 1))
    marimba("D5", 15.8, 0.22)
    marimba("D4", 15.8, 0.2)
    for i, n in enumerate(["A5", "F#5", "D5"]):
        marimba(n, 17.4 + i * beat / 2, 0.12)


def option_cinema():
    drone("D2", 0.0, 20.0, 0.05)
    drone("A2", 2.0, 17.5, 0.025)
    softpad(["D3", "A3", "E4"], 0.0, 20.0, 0.02)
    whoosh(0.9, 1.3, 0.16)                      # into the lift
    whoosh(3.2, 4.0, 0.1, rise=False, pan_from=-0.8, pan_to=0.8)  # the 360 turn sweeps across
    whoosh(6.4, 1.0, 0.18)
    hit(7.4, 0.32)                              # explode
    glass("A6", 7.45, 0.04)
    for n, s, p in zip(("E6", "A6", "C#7", "E7"), LABELS, (0.35, -0.35, 0.35, -0.35)):
        glass(n, s, 0.08, p)
    whoosh(12.6, 1.0, 0.08)
    glass("D6", 13.6, 0.06)
    for i in range(3):
        glass("A5", 14.3 + i * 0.45, 0.05, 0.2 * (i - 1))
    glass("D6", 15.8, 0.08)
    whoosh(16.4, 1.0, 0.1, pan_from=0.6, pan_to=-0.6)
    hit(17.4, 0.18)                             # lands back in the photo
    glass("F#6", 17.5, 0.05)


def option_combo():
    """Owner pick 2026-12-02: "A plus c". Piano + cello score with the cinematic motion layer, retuned to E."""
    option_piano()
    drone("E2", 1.5, 18.0, 0.022)
    whoosh(0.9, 1.3, 0.11)                      # into the lift
    whoosh(3.2, 4.0, 0.07, rise=False, pan_from=-0.8, pan_to=0.8)  # the 360 turn
    whoosh(6.4, 1.0, 0.13)
    hit(7.4, 0.24)                              # explode
    glass("A6", 7.45, 0.03)
    for n, s, p in zip(("E6", "A6", "C#7", "E7"), LABELS, (0.35, -0.35, 0.35, -0.35)):
        glass(n, s, 0.05, p)
    glass("F#6", 13.6, 0.04)
    for i in range(3):
        glass("B5", 14.3 + i * 0.45, 0.035, 0.2 * (i - 1))
    glass("E6", 15.8, 0.05)
    whoosh(16.4, 1.0, 0.07, pan_from=0.6, pan_to=-0.6)
    hit(17.4, 0.13)                             # lands back in the photo
    glass("G#6", 17.5, 0.035)


def reverb(x, sec=2.2, mix=0.22):
    n = int(sec * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t / (sec / 6.9))
    ir[: int(0.012 * SR)] = 0
    m = 1 << int(np.ceil(np.log2(len(x) + n)))
    y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[: len(x)]
    y /= np.abs(y).max() + 1e-9
    return x + mix * y * np.abs(x).max()


style = sys.argv[1]
{"piano": option_piano, "marimba": option_marimba, "cinema": option_cinema, "combo": option_combo}[style]()
mix = {"piano": 0.28, "marimba": 0.16, "cinema": 0.3, "combo": 0.28}[style]
L[:] = reverb(L, mix=mix)
R[:] = reverb(R, mix=mix)
fade = np.ones(N)
fade[-int(0.3 * SR):] = np.linspace(1, 0, int(0.3 * SR))  # clean loop point
fade[: int(0.02 * SR)] = np.linspace(0, 1, int(0.02 * SR))
L *= fade
R *= fade
peak = max(np.abs(L).max(), np.abs(R).max())
st = (np.stack([L, R], 1) / peak * 0.7 * 32767).astype(np.int16)
with wave.open(sys.argv[2], "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(st.tobytes())
print(style, "→", sys.argv[2])
