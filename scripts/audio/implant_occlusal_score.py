"""Original score for the occlusal implant reveal (20 s, synthesised here, no samples, no licences needed).

Owner, 2026-12-01: "Instead of metal clinging sounds, educational sounds like D or E major to minor."
Calm, musical, in D: D major (photo) -> B minor (lift + 360 turn) -> G (explode + labels) -> A (clinical
reassembly) -> D (back into the photo, so the loop resolves). Cues are notes, never mechanical clicks:
harp arpeggio on the lift, a soft bell per label, plucks as each part seats.
Usage: python3 scripts/audio/implant_occlusal_score.py out/implant-occlusal-score.wav
"""
import sys
import wave

import numpy as np

SR, DUR = 48000, 20.0
N = int(SR * DUR)
t = np.arange(N) / SR
L = np.zeros(N)
R = np.zeros(N)
rng = np.random.default_rng(7)


def hz(note):
    names = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
    n, o = note[:-1], int(note[-1])
    return 440.0 * 2 ** ((names[n] + 12 * (o + 1) - 69) / 12)


def add(sig, start, pan=0.0, gain=1.0):
    i = int(start * SR)
    j = min(N, i + len(sig))
    if j <= i:
        return
    L[i:j] += sig[: j - i] * gain * np.sqrt(0.5 * (1 - pan))
    R[i:j] += sig[: j - i] * gain * np.sqrt(0.5 * (1 + pan))


def env(n, a, r_):
    e = np.ones(n)
    na, nr = int(a * SR), int(r_ * SR)
    e[:na] = np.sin(np.linspace(0, np.pi / 2, na)) ** 2
    if nr:
        e[-nr:] *= np.cos(np.linspace(0, np.pi / 2, nr)) ** 2
    return e


def pad(notes, start, end, gain=0.05):
    n = int((end - start) * SR)
    tt = np.arange(n) / SR
    s = np.zeros(n)
    for k, note in enumerate(notes):
        f = hz(note)
        for det in (-0.12, 0.0, 0.12):  # gentle chorus
            ph = rng.uniform(0, 2 * np.pi)
            s += np.sin(2 * np.pi * f * (1 + det / 100) * tt + ph) + 0.25 * np.sin(4 * np.pi * f * tt + ph) + 0.08 * np.sin(6 * np.pi * f * tt)
    s *= env(n, 1.2, 1.2) * (1 + 0.06 * np.sin(2 * np.pi * 0.3 * tt))
    add(s / len(notes), start, -0.15, gain)
    add(s / len(notes), start + 0.013, 0.15, gain)  # slight width


def bell(note, start, gain=0.16, dec=2.2, pan=0.0):
    f = hz(note)
    n = int((dec * 2) * SR)
    tt = np.arange(n) / SR
    s = (np.sin(2 * np.pi * f * tt) * np.exp(-tt / dec)
         + 0.35 * np.sin(2 * np.pi * f * 2.01 * tt) * np.exp(-tt / (dec * 0.5))
         + 0.12 * np.sin(2 * np.pi * f * 3.0 * tt) * np.exp(-tt / (dec * 0.3)))
    s *= np.minimum(1, tt / 0.004)
    add(s, start, pan, gain)


def pluck(note, start, gain=0.14, pan=0.0):
    """Karplus-Strong string: a warm harp/guitar pluck."""
    f = hz(note)
    p = int(SR / f)
    n = int(2.5 * SR)
    buf = rng.uniform(-1, 1, p)
    out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = 0.5 * (buf[i % p] + buf[(i + 1) % p]) * 0.996
    add(out, start, pan, gain)


def swell(note, start, length, gain=0.09):
    n = int(length * SR)
    tt = np.arange(n) / SR
    s = np.sin(2 * np.pi * hz(note) * tt) * np.sin(np.linspace(0, np.pi, n)) ** 2
    add(s, start, 0, gain)


# chord bed (times follow ImplantRevealOcclusal: lift 2.0 s, turn 3.2-7.2 s, explode 7.4 s, labels 8.9-10.9 s,
# reassembly 13.6-16.5 s, landing 17.3-18.8 s, loop at 20 s)
pad(["D3", "F#3", "A3", "D4"], 0.0, 3.6)
pad(["B2", "D3", "F#3", "B3"], 3.0, 7.9)            # major -> relative minor as it lifts and turns
pad(["G2", "B2", "D3", "G3"], 7.3, 13.9)
pad(["A2", "C#3", "E3", "A3"], 13.3, 16.9)          # dominant: building back up
pad(["D3", "F#3", "A3", "D4"], 16.3, 20.0, 0.045)   # home; fades to the loop point

# lift: harp arpeggio rising through B minor
for i, note in enumerate(["B3", "D4", "F#4", "B4", "D5", "F#5"]):
    pluck(note, 2.0 + i * 0.36, 0.11, -0.4 + i * 0.16)
# the 360 turn: a soft shimmer of the minor chord
for i, note in enumerate(["F#5", "D5", "B4", "D5"]):
    bell(note, 4.4 + i * 0.7, 0.05, 1.6, 0.3 * (-1) ** i)
# explode: low swell + open G bell
swell("G2", 7.0, 2.2, 0.12)
bell("D5", 7.5, 0.08, 2.5, -0.2)
# one bell per handwritten label (Crown, Abutment screw, Abutment, Implant fixture)
for note, s, pan in (("G4", 8.93, 0.3), ("B4", 9.6, -0.3), ("D5", 10.27, 0.3), ("G5", 10.93, -0.3)):
    bell(note, s, 0.15, 2.4, pan)
# clinical reassembly: abutment seats, screw threads in (three turns), crown goes on (resolves to D)
pluck("A3", 14.3, 0.15)
for i, note in enumerate(["C#4", "E4", "A4"]):
    pluck(note, 14.75 + i * 0.32, 0.09, 0.2 * (i - 1))
pluck("E4", 15.62, 0.14)
bell("D5", 16.5, 0.16, 2.8)
pluck("D3", 16.5, 0.12)
# landing back in the photo
swell("D2", 17.6, 1.8, 0.1)
bell("A5", 18.75, 0.06, 1.6, 0.2)

# soft room: two short delays
for d, g in ((0.11, 0.22), (0.23, 0.12)):
    k = int(d * SR)
    L[k:] += g * R[:-k]
    R[k:] += g * L[:-k]
fade = np.ones(N)
fade[-int(0.25 * SR):] = np.linspace(1, 0, int(0.25 * SR))  # clean loop point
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
