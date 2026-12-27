#!/usr/bin/env python3
"""The score of the "Coming soon" film (soon.js), every sound made here out of sines and noise, mixed with the game's own effects.
   python3 score.py fx.f32 mix.wav seconds     fx.f32: the game's effects, 48 kHz stereo floats, from trailer.mjs
100 beats a minute: a beat is 0.6 s, a bar 2.4 s, D minor. The times are the film's: a hit here is a cut or a blow there.
From 7.2 on they're written CUT seconds late (the lone fire lost two beats after the score was written): when() puts them right.
  0.6 the wall · 2.4 the lone fire · 7.2 to 13.8 it builds · 13.8 silence · 14.4 FIRST DROP · 24 the music falls away, they come for your fire · 27.6 the mace: SECOND DROP
and from there with OFF more seconds on top: 28.2 (30) at their fire · 29.4 (31.2) it goes out, silence · 31.2 (33) THE TITLE"""
import sys, wave
import numpy as np
SR, B, CUT, OFF = 48000, 0.6, 1.2, 0
when = lambda t: t - CUT + OFF if t > 7.19 else t
FX, OUT, SECS = sys.argv[1], sys.argv[2], float(sys.argv[3])
N = int(round(SECS * SR)); R = np.random.default_rng(7)
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
tt = lambda s: np.arange(int(s * SR)) / SR

def band(x, lo=0, hi=1e9, w=0.25):                         # a filter with soft edges, done on the spectrum
    n = len(x); f = np.fft.rfftfreq(2 * n, 1 / SR) + 1e-9; g = np.ones_like(f)
    if lo > 0: g *= 1 / (1 + (lo / f) ** (1 / w))
    if hi < SR / 2: g *= 1 / (1 + (f / hi) ** (1 / w))
    return np.fft.irfft(np.fft.rfft(x, 2 * n) * g, 2 * n)[:n]
noise = lambda s: R.standard_normal(int(s * SR))
def sweep(f0, f1, tau, s): t = tt(s); return np.sin(2 * np.pi * (f1 * t + (f0 - f1) * tau * (1 - np.exp(-t / tau))))
def dec(s, tau, a=0.001): t = tt(s); return np.minimum(1, t / a) * np.exp(-t / tau) * np.minimum(1, (s - t) / 0.01)
def norm(x, p=1.0): return x * p / np.max(np.abs(x))

# ---- drums ---- (each with some knock between 150 and 900 Hz: a phone plays nothing much under that)
def kick():
    s = 0.5; x = sweep(170, 47, 0.035, s) * dec(s, 0.16) + 0.55 * np.tanh(3 * sweep(420, 150, 0.02, s)) * dec(s, 0.045) + 0.35 * band(noise(s), 1800, 6000) * dec(s, 0.006)
    return norm(np.tanh(1.5 * x))
def taiko(f, s=1.1, tau=0.28):
    x = sum(a * sweep(f * m * 1.5, f * m, 0.03, s) * dec(s, tau * d) for m, a, d in [(1, 1, 1), (1.6, .55, .6), (2.3, .42, .45), (3.4, .3, .28), (4.9, .16, .18)])
    x = x + 0.6 * band(noise(s), 180, 1100) * dec(s, 0.05) + 0.25 * band(noise(s), 2000, 6000) * dec(s, 0.008); return norm(np.tanh(1.4 * x))
def snare():
    s = 0.6; x = 0.7 * sweep(290, 185, 0.02, s) * dec(s, 0.09) + 0.45 * sweep(470, 330, 0.02, s) * dec(s, 0.06) + 0.8 * norm(band(noise(s), 1400, 9000)) * dec(s, 0.13) + 0.4 * norm(band(noise(s), 500, 1500)) * dec(s, 0.09)
    for d in (0, .011, .023): i = int(d * SR); x[i:] += 0.4 * (norm(band(noise(s), 900, 4200)) * dec(s, 0.05 if d else 0.012))[:len(x) - i]
    return norm(np.tanh(1.5 * x))
def hat(tau=0.028): s = 0.22; return norm(band(noise(s), 7500, 15000) * dec(s, tau))
def crash(s=3.0): return norm(band(noise(s), 2600, 14000) * dec(s, 0.75) + 0.5 * band(noise(s), 5000, 12000) * dec(s, 0.18))
def impact(s=3.4, deep=31):
    x = 1.0 * sweep(120, deep, 0.13, s) * dec(s, 0.85) + 0.75 * np.tanh(2.4 * sweep(330, 92, 0.05, s)) * dec(s, 0.2)
    x += 0.7 * norm(band(noise(s), 90, 900)) * dec(s, 0.16) + 0.45 * norm(band(noise(s), 900, 7000)) * dec(s, 0.09) + 0.16 * norm(band(noise(s), 300, 4000)) * dec(s, 0.8)
    for m in (211, 347, 523, 811): x += 0.05 * np.sin(2 * np.pi * m * tt(s)) * dec(s, 0.5)
    return norm(np.tanh(1.7 * x))
# ---- notes ----
def saw(f, s, bright, vib=0.0, det=0.0):                  # bright(t): how fast its harmonics fall off
    t = tt(s); ph = 2 * np.pi * f * (1 + det) * t + vib * np.sin(2 * np.pi * 5.4 * t) * np.minimum(1, t / 0.4); x = np.zeros_like(t); K = int(min(40, 11000 // f)); br = bright(t) if callable(bright) else bright
    for k in range(1, K + 1): x += np.sin(k * ph) / k * np.exp(-(k - 1) * br)
    return x
def pulse(f, s, duty=0.25, vib=0.0):                      # the game's own kind of voice: a pulse wave, as on an old console
    t = tt(s); ph = 2 * np.pi * f * t + vib * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.15) / 0.25, 0, 1); x = np.zeros_like(t)
    for k in range(1, int(min(30, 12000 // f)) + 1): x += np.sin(k * np.pi * duty) / k * np.cos(k * ph) * np.exp(-k * 0.035)
    return x
def adsr(s, a=0.01, r=0.05, sus=1.0, d=0.1): t = tt(s); return np.minimum(1, t / a) * (sus + (1 - sus) * np.exp(-t / d)) * np.clip((s - t) / r, 0, 1)
def braam(root, s=2.3):
    t = tt(s); x = sum(a * saw(hz(root + o), s, lambda t: 0.05 + 0.32 * (1 - np.exp(-t / 0.7)), 0.0, d) for o, a, d in [(0, 1, 0), (0, .7, .006), (12, .8, -.004), (12, .6, .005), (19, .35, .002), (24, .3, -.003)])
    return norm(band(np.tanh(1.1 * x), 45, 5200) * np.minimum(1, t / 0.035) * np.exp(-t / 1.0) * np.minimum(1, (s - t) / 0.2))
def sweepnoise(s, f0, f1, shape):                         # noise through a band that slides from f0 to f1
    n = int(s * SR); x = R.standard_normal(n); k = 9; fs = np.geomspace(f0, f1, k); p = np.linspace(0, k - 1, n); y = np.zeros(n)
    for i, f in enumerate(fs): y += norm(band(x, f / 1.45, f * 1.45, 0.14)) * np.clip(1 - np.abs(p - i), 0, 1)
    return y * shape(np.linspace(0, 1, n))
def riser(s, top=1.0):
    t = tt(s); q = t / s; f = 146.8 * 2 ** (2 * q ** 1.4); ph = 2 * np.pi * np.cumsum(f) / SR; tone = sum(np.sin(k * ph * d) / k for k in range(1, 9) for d in (1, 1.007))
    return norm(0.8 * sweepnoise(s, 300, 7000, lambda q: q ** 2.2) + 0.16 * tone * q ** 2 * (0.65 + 0.35 * np.sin(2 * np.pi * np.cumsum(4 + 12 * q) / SR))) * top
def whoosh(s=0.7, peak=0.6): return norm(sweepnoise(s, 250, 3800, lambda q: np.where(q < peak, (q / peak) ** 2.5, ((1 - q) / (1 - peak)) ** 1.6)))
def swell(x, s): n = int(s * SR); y = np.zeros(n); r = x[:n][::-1]; y[-len(r):] = r; return y * np.linspace(0, 1, n) ** 1.5   # a hit, backwards

BUS = {k: np.zeros((N, 2)) for k in ('drums', 'hits', 'low', 'notes', 'lead', 'air')}; SEND = np.zeros((N, 2)); DUCK = np.ones(N)
def put(bus, t, x, v=1.0, pan=0.0, wet=0.0):
    i = int(round(when(t) * SR)); j = 0
    if i < 0: j, i = -i, 0
    n = min(len(x) - j, N - i)
    if n <= 0: return
    y = x[j:j + n, None] * v * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.414; BUS[bus][i:i + n] += y
    if wet: SEND[i:i + n] += y * wet
def duck(t, depth, tau):                                  # the music steps back for a blow
    i = max(0, int(when(t) * SR)); n = min(N - i, int(tau * 6 * SR)); DUCK[i:i + n] = np.minimum(DUCK[i:i + n], 1 - depth * np.exp(-np.arange(n) / SR / tau))

K, SN, HT, OH, CR = kick(), snare(), hat(), hat(0.09), crash(); TK = [taiko(f) for f in (62, 78, 98, 131)]; IMP, IMP2 = impact(), impact(4.2, 27)
def boom(t, v=1.0, big=False, wet=0.35): put('hits', t, IMP2 if big else IMP, v, 0, wet); duck(t, 0.75 if big else 0.6, 0.22 if big else 0.14)
def drum(t, x, v, pan=0.0, wet=0.1): put('drums', t, x, v, pan, wet)

# ---- the hook ----
put('hits', 0.0, whoosh(0.62, 0.93), 0.4, -0.3, 0.2); put('low', 0.0, saw(hz(26), 0.62, 0.12) * adsr(0.62, 0.05, 0.05), 0.16)
boom(0.6, 1.35, True, 0.3); drum(0.6, SN, 0.8, 0, 0.3); drum(0.6, TK[1], 1.0, 0, 0.3); drum(0.6, CR, 0.4, 0, 0.2); put('low', 0.6, braam(26, 1.7), 0.62, 0, 0.25)

# ---- the lone fire: a drone that rises, a heartbeat, the tune for the first time, very small ----
def crackle(s, v):
    x = band(noise(s), 90, 420) * 0.16; n = len(x); i = 0
    while i < n - 6000:
        i += int(SR * (R.uniform(0.004, 0.03) if R.random() < 0.35 else R.uniform(0.04, 0.2))); L = int(R.uniform(10, 90)); m = min(n - i, L * 6)
        if m > 0: x[i:i + m] += R.standard_normal(m) * np.exp(-np.arange(m) / L) * R.uniform(0.1, 0.9) ** 2
    e = np.minimum(1, np.minimum(tt(s) / 0.7, (s - tt(s)) / 0.7)); return band(x, 80, 8000) * e * v
put('air', 2.4, crackle(4.2, 0.5), 0.55, -0.15, 0.1)
heart = lambda t, v: (drum(t, TK[0], v, 0, 0.35), drum(t + 0.24, TK[0], v * 0.6, 0, 0.35), drum(t, K, v * 0.35, 0, 0.1))
for i, t in enumerate((2.7, 3.9, 5.1)): heart(t, 0.30 + 0.05 * i)
t = tt(10.4); rise = (t / 10.4)
for n, d, p in ((38, 0.002, -0.5), (38, -0.003, 0.5), (45, 0.001, 0.2), (50, -0.002, -0.2)): put('low', 2.4, saw(hz(n), 10.4, 0.55 - 0.42 * rise, 0, d) * np.minimum(1, t / 2.2) * (0.35 + 0.65 * rise ** 1.5) * np.clip((10.2 - t) / 0.03, 0, 1), 0.05, p, 0.35)
def bell(n, s=1.6): t = tt(s); return (np.sin(2 * np.pi * hz(n) * t) + 0.35 * np.sin(2 * np.pi * hz(n + 12) * t) * np.exp(-t / 0.15) + 0.22 * pulse(hz(n), s) * np.exp(-t / 0.1)) * dec(s, 0.55, 0.004)
for b, n in ((3.3, 74), (3.9, 77), (4.5, 81)):               # the title's own first three notes, under its name
    put('lead', b, bell(n), 0.2, 0.15, 0.8)

# ---- it builds: 7.2 to 13.8 ----
def stab(n, s=0.16, br=0.16): return norm(saw(hz(n), s, br) + saw(hz(n), s, br, 0, 0.006)) * adsr(s, 0.004, 0.05, 0.4, 0.05)
bars = [(7.2, 38), (9.6, 34), (12.0, 36)]                 # D, B flat, C
for i in range(44):                                       # low strings, eight to a bar and then sixteen
    t = 7.2 + i * 0.15; root = [r for a, r in bars if a <= t + 1e-6][-1]; q = i / 44
    if t < 9.59 and i % 2: continue
    put('notes', t, stab(root + (12 if i % 4 == 2 else 0), 0.17, 0.3 - 0.2 * q), 0.13 + 0.17 * q, -0.35 if i % 2 else 0.35, 0.18)
for i in range(22):                                       # low drums: two a bar, then every beat, then every half
    t = 7.2 + i * 0.3; b = i % 8
    if t < 9.59: v = {0: .62, 3: .4, 4: .5, 6: .34, 7: .3}.get(b, 0)
    else: v = (.72 if b % 2 == 0 else .42)
    if v: drum(t, TK[(0, 1, 2, 1)[i % 4]], v, (-0.3, 0.3, 0.1, -0.1)[i % 4], 0.22)
for k in range(5): drum(9.6 + k * 0.6, K, 0.62, 0, 0.05); put('hits', 9.6 + k * 0.6, TK[3], 0.32, 0.25 * (-1) ** k, 0.3)      # a building goes up on every beat
for i in range(28): drum(9.6 + i * 0.15, HT, 0.05 + 0.08 * i / 28, 0.3)
for k in (10.2, 11.4, 12.6): drum(k, SN, 0.38, 0, 0.3)
for i in range(16):                                       # the gathering: a plucked figure up where a phone can play it, with a wooden tap under it
    t = 7.2 + i * 0.15; put('lead', t, pulse(hz((62, 69, 74, 69, 65, 69, 74, 77)[i % 8]), 0.16, 0.25) * dec(0.16, 0.07), 0.085 + 0.004 * i, 0.35 * (-1) ** i, 0.35)
    if i % 2 == 0: drum(t, band(TK[3], 180), 0.28 if i % 4 else 0.42, 0.3 * (-1) ** (i // 2), 0.25)
arp = {34: (70, 74, 77, 81), 36: (72, 76, 79, 84)}
for i in range(28): t = 9.6 + i * 0.15; r = [x for a, x in bars if a <= t + 1e-6][-1]; put('lead', t, pulse(hz(arp[r][(0, 1, 2, 3, 2, 1)[i % 6]]), 0.14, 0.125) * adsr(0.14, 0.003, 0.04, 0.3, 0.05), 0.17 + 0.12 * i / 28, 0.4 * (-1) ** i, 0.3)
put('hits', 11.4, riser(2.4), 0.5, 0, 0.15)
roll = [12.6 + i * 0.15 for i in range(4)] + [13.2 + i * 0.075 for i in range(8)]
for i, t in enumerate(roll): drum(t, SN, 0.16 + 0.3 * i / len(roll), 0.15 * (-1) ** i, 0.12); drum(t, TK[1 + i % 3], 0.2 + 0.32 * i / len(roll), -0.3 * (-1) ** i, 0.12)
drum(13.8, K, 0.7, 0, 0.0); drum(13.8, SN, 0.55, 0, 0.12)   # and stop.

# ---- the tune ---- [beats, note]: a bar each over D minor, B flat, F, C
TUNE = [[(1.5, 74), (.5, 77), (2, 81)], [(1, 82), (1, 81), (1.5, 77), (.5, 74)], [(1.5, 84), (.5, 81), (1, 77), (1, 79)], [(1.5, 79), (.5, 76), (1, 72), (1, 76)], [(1, 74), (1, 77), (1, 81), (1, 86)]]
CH = [(38, (50, 57, 62, 65)), (34, (46, 53, 58, 62)), (41, (53, 57, 60, 65)), (36, (48, 55, 60, 64)), (38, (50, 57, 62, 65))]
def lead(t, n, s, v=1.0):
    x = norm(pulse(hz(n), s, 0.25, 0.22) + 0.6 * pulse(hz(n) * 1.004, s, 0.5, 0.2)) * adsr(s, 0.006, 0.05, 0.72, 0.12); y = norm(saw(hz(n - 12), s, 0.14, 0.15) + saw(hz(n - 12), s, 0.14, 0.15, 0.007)) * adsr(s, 0.02, 0.06, 0.8, 0.15)
    put('lead', t, x, 0.27 * v, 0.08, 0.3); put('lead', t, y, 0.25 * v, -0.15, 0.3); put('lead', t + 0.45, x, 0.075 * v, 0.6, 0.3); put('lead', t + 0.9, x, 0.035 * v, -0.6, 0.3)
def pad(t, notes, s, v): 
    for i, n in enumerate(notes): put('notes', t, (saw(hz(n), s, 0.2, 0.1, 0.004) + saw(hz(n), s, 0.2, 0.1, -0.005)) * adsr(s, 0.02, 0.12, 0.75, 0.3), v, (-0.6, 0.5, -0.3, 0.6)[i % 4], 0.25)
def bass(t, n, s=0.27, v=1.0): x = np.tanh(1.6 * (saw(hz(n), s, 0.16) + 0.7 * np.sin(2 * np.pi * hz(n) * tt(s)))); put('low', t, x * adsr(s, 0.004, 0.05, 0.7, 0.1), 0.27 * v)

# ---- THE FIRST DROP: 14.4 to 24, four bars ----
boom(14.4, 1.0, True); put('low', 14.4, braam(26, 2.0), 0.5, 0, 0.3); put('drums', 14.4, CR, 0.32, 0.2, 0.2)
KS, TS_ = (0, 3, 6, 10, 11), {0: .7, 2: .3, 3: .5, 6: .55, 7: .3, 8: .4, 10: .5, 11: .32, 13: .3, 14: .5, 15: .42}
for b in range(4):
    t0 = 14.4 + b * 2.4; root, ch = CH[b]; heavy = b == 3
    for s in range(16):
        t = t0 + s * 0.15
        if heavy:                                         # Golem on Golem: half as many, twice as heavy
            if s in (0, 8): drum(t, K, 1.0, 0, 0.1); drum(t, TK[0], 0.95, 0, 0.3)
            if s in (4, 12): drum(t, SN, 0.7, 0, 0.3)
            if s in (6, 7, 14, 15): drum(t, TK[1 + s % 3], 0.6, 0.3 * (-1) ** s, 0.2)
        else:
            if s in KS: drum(t, K, 0.95 if s in (0, 6) else 0.75, 0, 0.05)
            if s in (4, 12): drum(t, SN, 0.8, 0, 0.25)
            if s in TS_: drum(t, TK[(s * 5 + b) % 4], TS_[s], 0.35 * (-1) ** s, 0.15)
            drum(t, OH if s % 4 == 2 else HT, 0.17 if s % 4 == 2 else 0.1, 0.35, 0.05)
        if s % 2 == 0: bass(t, root + (12 if s in (6, 14) else 0), 0.27 if s % 4 else 0.29)
        put('notes', t, stab(root + (24 if s % 4 in (0, 3) else 12), 0.15, 0.12), 0.15, 0.5 * (-1) ** s, 0.12)
    pad(t0, ch, 2.4, 0.07)
    q = t0
    for d, n in TUNE[b]:
        s = d * B
        lead(q, n, s, 0.95); q += s
boom(15.0, 0.55)
drum(18.0, CR, 0.2, 0.3, 0.2); drum(18.6, TK[0], 0.8, 0, 0.3); put('hits', 18.8, swell(CR, 1.0), 0.28, 0, 0.1); boom(19.8, 0.95, True); drum(19.8, CR, 0.3, -0.1, 0.25)   # the shell: away, down
boom(21.6, 0.8); put('low', 21.6, braam(26, 1.2), 0.55, 0, 0.25); boom(22.8, 0.95, True); put('low', 22.8, braam(26, 1.2), 0.55, 0, 0.25); drum(22.8, CR, 0.3, 0.1, 0.25)

# ---- they come for your fire: 24 to 27.6. Everything falls away but a heart that quickens, the fire, and the tune alone; then it winds up, and stops for a breath ----
drum(24.0, TK[0], 0.7, 0, 0.6); put('air', 24.0, crackle(3.3, 0.5), 0.5, -0.1, 0.1)
for t, v in ((24.6, .4), (25.5, .46), (26.25, .52), (26.85, .6)): heart(t, v)
for b, n in ((24.6, 74), (25.2, 77), (25.8, 82), (26.4, 81)): put('lead', b, bell(n), 0.24, 0.1, 0.8)
t = tt(3.3); q = t / 3.3
for n, d, p in ((50, 0.003, -0.5), (57, -0.003, 0.5), (62, 0.002, 0.0)): put('notes', 24.0, saw(hz(n), 3.3, 0.5 - 0.4 * q, 0, d) * np.minimum(1, t / 0.6) * (0.25 + 0.75 * q ** 2) * np.clip((3.28 - t) / 0.02, 0, 1), 0.1, p, 0.3)
put('hits', 25.2, riser(2.1), 0.55, 0, 0.12)
for i in range(12): t = 26.4 + i * 0.075; drum(t, SN, 0.12 + 0.028 * i, 0.2 * (-1) ** i, 0.12); drum(t, TK[1 + i % 3], 0.16 + 0.03 * i, -0.3 * (-1) ** i, 0.12)

# ---- THE SECOND DROP: 27.6, the mace; the tune at its highest over the heaviest drums of all ----
boom(27.6, 1.25, True, 0.4); put('low', 27.6, braam(26, 2.2), 0.6, 0, 0.3); drum(27.6, CR, 0.42, 0.1, 0.3)
for s in range(16):
    t = 27.6 + s * 0.15
    if s in (0, 3, 6, 8, 10, 11, 14): drum(t, K, 1.0 if s in (0, 6, 8) else 0.8, 0, 0.05)
    if s in (4, 12): drum(t, SN, 0.9, 0, 0.3)
    if s in TS_: drum(t, TK[(s * 5) % 4], TS_[s] * 1.15, 0.35 * (-1) ** s, 0.2)
    drum(t, OH if s % 4 == 2 else HT, 0.18 if s % 4 == 2 else 0.11, 0.35, 0.05); put('notes', t, stab(38 + (24 if s % 4 in (0, 3) else 12), 0.15, 0.12), 0.17, 0.5 * (-1) ** s, 0.12)
    if s % 2 == 0: bass(t, 38 + (12 if s in (6, 14) else 0), 0.28, 1.05)
pad(27.6, CH[4][1], 2.4, 0.085); q = 27.6
for d, n in TUNE[4]: lead(q, n, d * B, 1.1); q += d * B
boom(29.4, 0.85, True); drum(29.4, CR, 0.3, -0.2, 0.25)    # the fireball, through their wall

# ---- at their fire: closer and closer, till it goes out ----
OFF = 1.8
boom(28.2, 0.8); boom(28.8, 0.8); put('hits', 28.2, riser(1.2), 0.5, 0, 0.12)
for i in range(16): t = 28.2 + i * 0.075; drum(t, SN, 0.24 + 0.022 * i, 0.2 * (-1) ** i, 0.08); drum(t, TK[3 - i % 2], 0.3 + 0.02 * i, 0, 0.08)
for i in range(8): bass(28.2 + i * 0.15, 37, 0.14, 0.95); put('lead', 28.2 + i * 0.15, pulse(hz(81 + i % 2), 0.14, 0.25) * adsr(0.14, 0.003, 0.04), 0.12 + 0.012 * i, 0, 0.2)
drum(29.4, TK[0], 0.75, 0, 0.12); drum(29.4, K, 0.8)       # the last blow, and it all stops
out = band(noise(1.5), 700, 6500) * dec(1.5, 0.35, 0.02); put('air', 29.44, norm(out), 0.10, 0, 0.12)                             # the fire hissing out
put('air', 30.3, TK[0], 0.13); put('air', 30.54, TK[0], 0.08)  # one heartbeat more
put('hits', 30.85, swell(CR, 0.35), 0.10)

# ---- THE TITLE: 31.2, COMING SOON on 32.4, the last chord on 33.6, left to ring ----
boom(31.2, 1.15, True, 0.45); drum(31.2, CR, 0.42, 0.1, 0.4); put('low', 31.2, braam(26, 2.4), 0.6, 0, 0.35)
boom(32.4, 0.9, True, 0.4); drum(32.4, CR, 0.34, -0.2, 0.35); put('low', 32.4, braam(22, 1.4), 0.5, 0, 0.3)
boom(33.6, 1.05, True, 0.55); drum(33.6, CR, 0.4, 0.1, 0.5); put('low', 33.6, braam(26, 2.4), 0.55, 0, 0.45)
for s in (3, 4, 6, 7, 10, 11, 12, 13, 14, 15): t = 31.2 + s * 0.15; drum(t, TK[s % 4], 0.45 + 0.02 * s, 0.35 * (-1) ** s, 0.2); (s in (4, 12)) and drum(t, SN, 0.75, 0, 0.3); (s in (3, 6, 11, 14)) and drum(t, K, 0.8)
for s in range(16): bass(31.2 + s * 0.15, 38 if s < 8 else 34 if s < 12 else 36, 0.14, 0.95); put('notes', 31.2 + s * 0.15, stab((50 if s < 8 else 46 if s < 12 else 48) + (12 if s % 4 == 0 else 0), 0.15, 0.1), 0.15, 0.5 * (-1) ** s, 0.15)
pad(31.2, (50, 57, 62, 65), 1.2, 0.085); pad(32.4, (46, 53, 58, 62), 0.6, 0.085); pad(33.0, (48, 55, 60, 64), 0.6, 0.085)
for t, n, s in ((31.2, 74, 0.6), (31.8, 77, 0.6), (32.4, 82, 0.6), (33.0, 84, 0.6)): lead(t, n, s, 1.05)
x = tt(2.35)
for n, v, p in ((50, .10, -.4), (57, .09, .4), (62, .09, -.2), (66, .08, .3), (69, .07, -.5)): put('notes', 33.6, (saw(hz(n), 2.35, 0.16 + 0.12 * x, 0.1, 0.004) + saw(hz(n), 2.35, 0.16 + 0.12 * x, 0.1, -0.004)) * np.minimum(1, x / 0.01) * np.exp(-x / 1.1), v, p, 0.6)
put('lead', 33.6, norm(pulse(hz(86), 2.35, 0.25, 0.25)) * np.exp(-x / 0.8) * np.minimum(1, x / 0.006), 0.26, 0, 0.7); put('low', 33.6, np.sin(2 * np.pi * hz(38) * x) * np.exp(-x / 0.9), 0.3)

# ---- the mix ----
n = int(2.4 * SR); ir = np.stack([band(R.standard_normal(n), 220, 5200) * np.exp(-np.arange(n) / SR / 0.55) for _ in (0, 1)], 1); ir /= np.sqrt((ir ** 2).sum(0)); L = 2 ** 21
room = np.stack([np.fft.irfft(np.fft.rfft(SEND[:, c], L) * np.fft.rfft(ir[:, c], L), L)[:N] for c in (0, 1)], 1)
raw = np.fromfile(FX, dtype=np.float32).reshape(-1, 2).astype(float); fx = np.zeros((N, 2)); fx[:min(N, len(raw))] = raw[:N]
T = np.arange(N) / SR
def gate(windows):                                        # the silences: what still rings is taken down with them. (from, till, how much is left)
    g = np.ones(N)
    for a, b, k in windows: g = np.where(T >= a, np.where(T < b, np.maximum(k, np.exp(-(T - a) / 0.055)), g), g)
    return g
music = (BUS['low'] * 0.9 + BUS['notes'] * 0.8 + BUS['lead'] * 1.25) * DUCK[:, None]; hits = BUS['hits'] * 0.62 + BUS['drums'] * 0.72
quiet = gate([(2.02, 2.4, 0.12), (13.9 - CUT, 14.4 - CUT, 0.012), (27.33 - CUT, 27.6 - CUT, 0.03), (31.3 - CUT, 33.0 - CUT, 0.02)])[:, None]
if len(sys.argv) > 4 and sys.argv[4] == 'nofx': fx *= 0
mix = (music + hits + room * 0.42) * quiet + BUS['air'] * 0.55 + fx * 0.55 * np.maximum(quiet, 0.35)
def tilt(x):                                              # less rumble, more knock and air: most people will hear it on a phone
    f = np.fft.rfftfreq(N, 1 / SR) + 1e-9; d = -6.5 / (1 + (f / 135) ** 3) + 4.5 / (1 + (1500 / f) ** 1.5) - 30 / (1 + (f / 24) ** 4)
    return np.stack([np.fft.irfft(np.fft.rfft(x[:, c]) * 10 ** (d / 20), N) for c in (0, 1)], 1)
mix = tilt(mix)
# A phone plays nothing much under 300 Hz, and there the build was all but silent. So the low drums get the overtones an ear hears the low note out of.
low = np.stack([band(mix[:, c], 45, 190) for c in (0, 1)], 1); over = np.abs(low); mix = mix + 1.1 * np.stack([band(over[:, c], 200, 1100) for c in (0, 1)], 1)
# The bass goes out of it as each drop comes, so that it comes back WITH the drop (how build-ups are made: Solberg and Dibben, 2019)
thin = np.interp(T + CUT, [12.6, 13.7, 14.39, 14.4, 25.8, 27.0, 27.59, 27.6, 30.0, 31.0, 31.19, 31.2], [0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0])[:, None]; mix = mix * (1 - thin) + thin * np.stack([band(mix[:, c], 240) for c in (0, 1)], 1)
mix *= np.interp(T + CUT, [7.2, 14.39, 14.4, 27.59, 27.6, 32.9, 32.99], [1.25, 1.1, 0.8, 0.8, 0.98, 0.98, 1.14])[:, None]   # each drop is bigger than the last, and the title is the biggest of all
mix = np.tanh(mix * 0.42) / 0.42                           # a little warmth, and the first of the peaks

def lufs(x):                                              # ITU-R BS.1770, gated
    f = np.fft.rfftfreq(N, 1 / SR); z = np.exp(-2j * np.pi * f / SR)
    H = (1.53512485958697 - 2.69169618940638 * z + 1.19839281085285 * z ** 2) / (1 - 1.69065929318241 * z + 0.73248077421585 * z ** 2) * (1 - 2 * z + z ** 2) / (1 - 1.99004745483398 * z + 0.99007225036621 * z ** 2)
    p = sum(np.fft.irfft(np.fft.rfft(x[:, c]) * H, N) ** 2 for c in (0, 1)); cs = np.concatenate([[0], np.cumsum(p)]); w, h = int(0.4 * SR), int(0.1 * SR); i = np.arange(0, N - w, h); e = (cs[i + w] - cs[i]) / w
    l = -0.691 + 10 * np.log10(e + 1e-12); a = e[l > -70]; a = e[l > -0.691 + 10 * np.log10(a.mean()) - 10]; return -0.691 + 10 * np.log10(a.mean())
def limit(x, ceil):                                       # looks 4 ms ahead; peaks measured between the samples too (four times over)
    M = 4 * N; pk = np.zeros(N)
    for c in (0, 1): u = np.fft.irfft(np.fft.rfft(x[:, c]), M) * 4; pk = np.maximum(pk, np.abs(u).reshape(N, 4).max(1))
    g = np.minimum(1, ceil / np.maximum(pk, 1e-9)); w = int(0.004 * SR)
    for s in [2 ** k for k in range(int(np.log2(w)) + 1)]: g = np.minimum(g, np.concatenate([g[s:], np.ones(s)]))
    m = int(0.02 * SR) // 480 * 480; q = g[:N // 48 * 48].reshape(-1, 48).min(1); r = q.copy(); k = np.exp(-0.001 / 0.07)
    for i in range(1, len(r)): r[i] = min(q[i], 1 - (1 - r[i - 1]) * k)
    s = np.minimum(np.interp(np.arange(N), np.arange(len(r)) * 48 + 47, r), g); ker = np.hanning(97); ker /= ker.sum(); return x * np.minimum(np.convolve(np.pad(s, 48, 'edge'), ker, 'valid'), g)[:, None]
g = 1.0
for _ in range(4): y = limit(mix * g, 10 ** (-3.4 / 20)); g *= 10 ** ((-14 - lufs(y)) / 20)
y[-int(0.08 * SR):] *= np.linspace(1, 0, int(0.08 * SR))[:, None]
o = (np.clip(y, -1, 1) * 32767).astype('<i2')
with wave.open(OUT, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(o.tobytes())
print(f'score: {lufs(y):.1f} LUFS, peak {20 * np.log10(np.abs(y).max()):.1f} dB, gain {20 * np.log10(g):.1f} dB')
