"""Light background score for the "Implant inside" reel (ImplantInsideReel, 429 frames = 14.3 s).

Owner, 2026-12-02: "More light background score. Soft piano matching with annotations."
Original, synthesised here (no samples, no licences). A quiet, bright piano arpeggio bed in E major (I-V-vi-IV) and a
soft piano note exactly on every annotation: hook words, the ring, each label and its Roman-Urdu line, the caption,
the price, the WhatsApp line, the logo. No drones, hits or whooshes.
Cue times come from the same time map as src/templates/ImplantInsideReel.tsx (SEGMENTS); keep the two in step.
Usage: python3 scripts/audio/implant_inside_light_score.py out.wav
"""
import sys
import wave

import numpy as np

FPS, SR = 30, 48000
SEGMENTS = [(0, 60, 1.1), (60, 222, 2.8), (222, 262, 1.8), (262, 330, 1.6), (330, 400, 1.4), (400, 500, 1.9), (500, 599, 2.4)]
_b, _t = [], 0.0
for a, b, sp in SEGMENTS:
    _b.append((a, b, _t, _t + (b - a) / sp))
    _t += (b - a) / sp
MOTION_END = round(_t)
OFFER, SIGN = MOTION_END, MOTION_END + 78
DUR = (SIGN + 30) / FPS


def at(src):
    """Source frame of the 3D shot -> reel seconds."""
    for a, b, o0, o1 in _b:
        if src <= b:
            return (o0 + (src - a) * (o1 - o0) / (b - a)) / FPS
    return MOTION_END / FPS


def fr(f):
    return f / FPS


N = int(SR * DUR)
rng = np.random.default_rng(3)
L = np.zeros(N)
R = np.zeros(N)


def hz(note):
    names = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
    return 440.0 * 2 ** ((names[note[:-1]] + 12 * (int(note[-1]) + 1) - 69) / 12)


def add(sig, start, pan=0.0, gain=1.0):
    i = int(start * SR)
    j = min(N, i + len(sig))
    if j <= i or i < 0:
        return
    L[i:j] += sig[: j - i] * gain * np.sqrt(0.5 * (1 - pan))
    R[i:j] += sig[: j - i] * gain * np.sqrt(0.5 * (1 + pan))


def piano(note, start, gain=0.1, pan=0.0, dec=1.8):
    """Soft, bright piano: felt attack, light upper partials."""
    f = hz(note)
    t = np.arange(int(dec * 2.5 * SR)) / SR
    s = np.zeros_like(t)
    for k, (amp, dk) in enumerate(((1, 1), (0.4, 0.5), (0.16, 0.32), (0.06, 0.22)), start=1):
        s += amp * np.sin(2 * np.pi * f * k * np.sqrt(1 + 0.0003 * k * k) * t) * np.exp(-t / (dec * dk))
    s += 0.5 * np.sin(2 * np.pi * f * 1.0012 * t) * np.exp(-t / dec)
    s *= np.minimum(1, t / 0.012)
    add(s / 2, start, pan, gain)


def air(notes, start, end, gain=0.012):
    """Barely-there high pad so the piano doesn't sit in silence."""
    t = np.arange(int((end - start) * SR)) / SR
    s = sum(np.sin(2 * np.pi * hz(n) * t + rng.uniform(0, 6.28)) for n in notes)
    e = np.minimum(1, t / 0.8) * np.minimum(1, (t[-1] - t) / 0.8)
    add(s * e / len(notes), start, 0, gain)


# --- light bed: gentle arpeggios at 100 bpm, I - V - vi - IV, quiet under the cue notes ---
beat = 60 / 100
prog = [["E4", "G#4", "B4", "G#4"], ["B3", "D#4", "F#4", "D#4"], ["C#4", "E4", "G#4", "E4"], ["A3", "C#4", "E4", "C#4"]]
t, bar = 0.25, 0
while t < DUR - 1.2:
    for k, n in enumerate(prog[bar % 4]):
        if t + k * beat / 2 < DUR - 1.2:
            piano(n, t + k * beat / 2, 0.035, -0.25 + 0.17 * k, 1.4)
    air([prog[bar % 4][0][:-1] + "5", prog[bar % 4][2][:-1] + "5"], t, t + 2 * beat + 0.6)
    t += 2 * beat
    bar += 1

# --- cue notes, one per annotation (all from the E major scale, high and soft) ---
cues = [
    (fr(0), "B5", 0.0),  # hook line appears
    (fr(6), "E6", 0.2),  # logo reveal
    (fr(10), "G#5", -0.2),  # ring draws round the crown
    (fr(16), "C#6", 0.15),  # "andar dekhiye…"
    (at(60), "E5", 0.0),  # crown lifts
    (at(222), "B4", 0.0),  # explode
]
for (src, note, pan) in ((262, "E6", 0.3), (278, "G#5", -0.3), (294, "B5", 0.3), (310, "E5", -0.3)):
    cues.append((at(src), note, pan))  # each label starts writing
    cues.append((at(src + 13), {"E6": "C#6", "G#5": "E5", "B5": "G#5", "E5": "B4"}[note], pan * 0.6))  # its Roman-Urdu line
cues += [
    (at(410), "F#5", 0.0),  # caption line 1
    (at(410) + 0.45, "D#5", 0.1),  # caption line 2
    (at(432), "B4", -0.1),  # abutment seated
    (at(470), "F#5", 0.1),  # screw home
    (at(496), "E5", 0.0),  # crown seated
    (fr(OFFER + 2), "B5", 0.0),  # offer title
    (fr(OFFER + 28), "E6", 0.0),  # price lands
    (fr(OFFER + 36), "G#5", -0.2),  # WhatsApp line
    (fr(OFFER + 46), "B5", 0.2),  # nudge line
    (fr(SIGN + 8), "E5", 0.0),  # logo sign-off
    (fr(SIGN + 8), "B5", 0.0),
    (fr(SIGN + 18), "E6", 0.15),
]
for s, note, pan in cues:
    piano(note, s, 0.11, pan, 2.2)


def reverb(x, sec=1.6, mix=0.22):
    n = int(sec * SR)
    tt = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-tt / (sec / 6.9))
    ir[: int(0.01 * SR)] = 0
    m = 1 << int(np.ceil(np.log2(len(x) + n)))
    y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[: len(x)]
    return x + mix * y / (np.abs(y).max() + 1e-9) * np.abs(x).max()


L[:] = reverb(L)
R[:] = reverb(R)
fade = np.ones(N)
fade[-int(0.7 * SR):] = np.linspace(1, 0, int(0.7 * SR))
fade[: int(0.01 * SR)] = np.linspace(0, 1, int(0.01 * SR))
L *= fade
R *= fade
peak = max(np.abs(L).max(), np.abs(R).max())
st = (np.stack([L, R], 1) / peak * 0.7 * 32767).astype(np.int16)
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(st.tobytes())
print(f"score {DUR:.2f} s, {len(cues)} cue notes →", sys.argv[1])
