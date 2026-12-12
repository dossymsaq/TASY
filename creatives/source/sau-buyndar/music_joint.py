import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
import wave

SR = 44100
DUR = 27.0
BPM = 120
BEAT = 60 / BPM
N = int(SR * DUR)
rng = np.random.default_rng(3)

def t_arr(n): return np.arange(n) / SR
def add(buf, sig, start):
    i = int(start * SR)
    if i >= len(buf): return
    j = min(len(buf), i + len(sig)); buf[i:j] += sig[:j - i]
def note(n):  # midi -> Hz
    return 440 * 2 ** ((n - 69) / 12)
def lp(x, fc, order=2): return sosfilt(butter(order, fc, 'low', fs=SR, output='sos'), x)
def hp(x, fc, order=2): return sosfilt(butter(order, fc, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)

def kick():
    n = int(0.45 * SR); t = t_arr(n)
    f = 45 + 110 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 7.5)
    s += 0.25 * np.exp(-t * 300) * rng.standard_normal(n)
    return np.tanh(s * 1.6)
def clap():
    n = int(0.3 * SR); t = t_arr(n)
    env = np.exp(-t * 22)
    for d in (0.0, 0.012, 0.024): env += 0.6 * np.exp(-np.clip(t - d, 0, None) * 120) * (t >= d)
    return bp(rng.standard_normal(n), 900, 4000) * env * 0.5
def hat(open_=False):
    n = int((0.25 if open_ else 0.06) * SR); t = t_arr(n)
    return hp(rng.standard_normal(n), 7000) * np.exp(-t * (14 if open_ else 70)) * 0.22
def saw(f, t, det=0.0):
    out = np.zeros_like(t)
    for d in (-det, 0, det):
        ph = (t * f * (1 + d)) % 1.0
        out += 2 * ph - 1
    return out / 3
def crash():
    n = int(2.0 * SR); t = t_arr(n)
    return hp(rng.standard_normal(n), 4000) * np.exp(-t * 2.2) * 0.25
def riser(length):
    n = int(length * SR); t = t_arr(n)
    x = rng.standard_normal(n)
    # sweep via chunks
    out = np.zeros(n); ch = 2048
    for i in range(0, n, ch):
        fc = 400 + 9000 * (i / n) ** 2
        out[i:i + ch] = bp(x[i:i + ch], fc * 0.7, min(fc * 1.4, 20000))
    return out * (t / length) ** 2 * 0.35
def whoosh(length=0.7):
    n = int(length * SR); t = t_arr(n)
    env = np.sin(np.pi * t / length) ** 2
    return bp(rng.standard_normal(n), 600, 3500) * env * 0.18
def impact():
    n = int(1.2 * SR); t = t_arr(n)
    f = 30 + 80 * np.exp(-t * 10)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.5)
    return np.tanh(s * 2) * 0.9 + lp(rng.standard_normal(n), 1500) * np.exp(-t * 6) * 0.2

# progression C G Am F (each 1 bar = 4 beats = 2s)
chords = [[57, 60, 64, 69], [53, 57, 60, 65], [60, 64, 67, 72], [55, 59, 62, 67]]
roots = [33, 29, 36, 31]

drums = np.zeros(N); bass = np.zeros(N); pad = np.zeros(N); pluck = np.zeros(N); fx = np.zeros(N)
nbeats = int(DUR / BEAT)
END = 26.0  # last downbeat hit
K, C = kick(), clap()
for b in range(nbeats):
    tb = b * BEAT
    if tb >= END: break
    # little breaks before transitions (drop the kick on the beat right before 4.0,10.0,14.0)
    pre = any(abs(tb - (x - BEAT)) < 1e-6 for x in (5.0, 10.5, 17.0, 22.0))
    if not pre: add(drums, K, tb)
    if b % 2 == 1 and tb >= 2.0: add(drums, C, tb)
    add(drums, hat(open_=(b % 2 == 1)), tb + BEAT / 2)
    if tb >= 5.0:
        add(drums, hat(), tb + BEAT / 4); add(drums, hat(), tb + 3 * BEAT / 4)

# bass: offbeat 8ths
for b in range(nbeats):
    tb = b * BEAT
    if tb >= END: break
    ci = int(tb // (4 * BEAT)) % 4
    n = int(BEAT / 2 * SR); t = t_arr(n)
    f = note(roots[ci] + 12)
    s = lp(saw(f, t, 0.004), 900) * np.exp(-t * 6) * 0.55
    s += np.sin(2 * np.pi * f / 2 * t) * np.exp(-t * 5) * 0.4
    add(bass, s, tb + BEAT / 2)

# pad (whole bars)
for bar in range(int(END / (4 * BEAT))):
    ci = bar % 4
    n = int(4 * BEAT * SR); t = t_arr(n)
    s = sum(saw(note(m), t, 0.006) for m in chords[ci]) / 4
    env = np.minimum(1, t / 0.08) * np.minimum(1, (4 * BEAT - t) / 0.1)
    add(pad, lp(s, 2200) * env * 0.35, bar * 4 * BEAT)

# pluck arpeggio 16ths
pat = [0, 2, 1, 3, 2, 1, 3, 2]
step = BEAT / 4
for i in range(int(END / step)):
    ts = i * step
    ci = int(ts // (4 * BEAT)) % 4
    m = chords[ci][pat[i % 8] % 4] + 12
    n = int(0.25 * SR); t = t_arr(n)
    f = note(m)
    s = (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(4 * np.pi * f * t) + 0.15 * saw(f, t)) * np.exp(-t * 16)
    add(pluck, s * (0.22 if i % 4 == 0 else 0.15), ts)

# sidechain ducking for pad/bass
duck = np.ones(N)
for b in range(nbeats):
    tb = b * BEAT
    if tb >= END: break
    n = int(BEAT * SR); t = t_arr(n)
    i = int(tb * SR); j = min(N, i + n)
    duck[i:j] = np.minimum(duck[i:j], (1 - 0.7 * np.exp(-t * 9))[:j - i])
pad *= duck; bass *= (0.4 + 0.6 * duck)

# FX synced to visuals
add(fx, impact() * 0.8, 0.0)
for tc in (5.0, 10.5, 17.0, 22.0):
    r = riser(1.5); add(fx, r, tc - 1.5)
    add(fx, crash(), tc); add(fx, impact() * 0.5, tc)
for tw in (0.2, 0.8, 1.2, 2.0, 2.35, 2.7, 3.05, 3.4, 5.1, 5.3, 6.8, 7.6, 10.5, 11.2, 12.2, 13.2, 14.2, 15.2, 17.1, 17.8, 18.6, 19.4, 20.2, 22.2, 22.4, 23.4, 24.2):
    add(fx, whoosh(0.7) * 0.8, tw - 0.2)
# final hit + chord
add(fx, impact(), END); add(fx, crash() * 1.2, END)
n = int(1.0 * SR); t = t_arr(n)
fin = sum(saw(note(m), t, 0.008) for m in chords[0] + [48]) / 5
add(pad, lp(fin, 3000) * np.exp(-t * 2.5) * 0.5, END)

# reverb
ir_n = int(1.6 * SR); ir = rng.standard_normal(ir_n) * np.exp(-t_arr(ir_n) * 3.2); ir /= np.abs(ir).sum() / 40
wet_src = pad * 0.6 + pluck * 0.9 + C.mean() * 0 + fx * 0.3
wet = fftconvolve(wet_src, ir)[:N] * 0.12

mix = drums * 0.9 + bass * 0.9 + pad * 0.55 + pluck * 0.7 + fx * 0.8 + wet
mix = hp(mix, 30)
# fade out tail
fo = np.ones(N); s0 = int((DUR - 0.6) * SR); fo[s0:] = np.linspace(1, 0, N - s0)
mix *= fo
mix = np.tanh(mix * 1.3) / np.tanh(1.3)
mix /= np.abs(mix).max() / 0.92
st = np.stack([mix, np.roll(mix, int(0.0004 * SR))], 1)  # slight width
pcm = (st * 32767).astype(np.int16)
with wave.open('/tmp/claude-0/s/516767168392/scratchpad/joint/track.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok')
