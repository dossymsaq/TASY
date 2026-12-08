"""Procedural background music + final mix (voice over music with ducking)."""
import numpy as np, wave, json, sys

SR = 44100
DUR = 15.0
N = int(SR * DUR)
rng = np.random.default_rng(7)


def note(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def env(n, a, d, s=0.0, r=0.0):
    a, d = max(1, int(a * SR)), max(1, int(d * SR))
    e = np.full(n, s, float)
    e[:min(a, n)] = np.linspace(0, 1, a)[:n]
    if a < n:
        k = min(d, n - a)
        e[a:a + k] = np.linspace(1, s, d)[:k]
    return e


def lp(x, cut):
    # one-pole lowpass
    a = np.exp(-2 * np.pi * cut / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a) * x[i] + a * acc
        y[i] = acc
    return y


def lp_fast(x, cut):
    from scipy.signal import lfilter
    a = np.exp(-2 * np.pi * cut / SR)
    return lfilter([1 - a], [1, -a], x)


def hp_fast(x, cut):
    return x - lp_fast(x, cut)


def saw(f, n, detune=0.0):
    t = np.arange(n) / SR
    out = 0
    for dv in ([0] if not detune else [-detune, 0, detune]):
        ph = (t * f * (1 + dv)) % 1.0
        out = out + (2 * ph - 1)
    return out / (1 if not detune else 3)


def add(buf, x, at, gain=1.0):
    i = int(at * SR)
    if i >= len(buf):
        return
    j = min(len(buf), i + len(x))
    buf[i:j] += gain * x[:j - i]


def kick(n=int(.35 * SR)):
    t = np.arange(n) / SR
    f = 45 + 110 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 9) + 0.3 * np.sin(ph) * np.exp(-t * 40)


def clap(n=int(.25 * SR)):
    x = rng.standard_normal(n)
    x = hp_fast(x, 900)
    t = np.arange(n) / SR
    e = np.exp(-t * 22) + .5 * np.exp(-((t - .012) ** 2) / 1e-5)
    return x * e * .5


def hat(n=int(.06 * SR), open_=False):
    if open_:
        n = int(.22 * SR)
    x = hp_fast(rng.standard_normal(n), 7000)
    t = np.arange(n) / SR
    return x * np.exp(-t * (14 if open_ else 70)) * .35


def riser(d):
    n = int(d * SR)
    t = np.arange(n) / SR
    x = hp_fast(rng.standard_normal(n), 2000) * (t / d) ** 2 * .35
    f = 200 + 1800 * (t / d) ** 2
    x += .08 * np.sin(2 * np.pi * np.cumsum(f) / SR) * (t / d)
    return x


def impact():
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    f = 38 + 70 * np.exp(-t * 6)
    b = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.2)
    nz = lp_fast(rng.standard_normal(n), 3000) * np.exp(-t * 5) * .4
    return b + nz


def song(bpm, root, prog, style):
    L = np.zeros(N)
    R = np.zeros(N)
    beat = 60 / bpm
    bar = 4 * beat
    nb = int(DUR / bar) + 1
    sidechain = np.ones(N)
    # intro riser into first downbeat at 0.0 (we start straight with hook)
    for b in range(nb):
        t0 = b * bar
        chord = prog[b % len(prog)]
        drop = t0 >= 0
        # drums
        for q in range(4):
            tq = t0 + q * beat
            if tq > DUR - 2.4 and style != "end":
                pass
            if tq < DUR - 2.2 or q == 0:
                if style == "trap":
                    if q in (0,) or (q == 2 and b % 2 == 1):
                        add(L, kick(), tq, .9); add(R, kick(), tq, .9)
                    if q in (1, 3):
                        c = clap(); add(L, c, tq, .7); add(R, c, tq, .7)
                    for s in range(4 if b % 2 else 2):
                        h = hat(); off = tq + s * beat / (4 if b % 2 else 2)
                        add(L, h, off, .5); add(R, h, off, .6)
                else:  # four on the floor
                    add(L, kick(), tq, .85); add(R, kick(), tq, .85)
                    k = int(tq * SR); w = int(.22 * SR)
                    sidechain[k:k + w] = np.minimum(sidechain[k:k + w], np.linspace(.25, 1, len(sidechain[k:k + w])))
                    if q in (1, 3):
                        c = clap(); add(L, c, tq, .55); add(R, c, tq, .55)
                    h = hat(open_=True); add(L, h, tq + beat / 2, .35); add(R, h, tq + beat / 2, .45)
        # bass
        bn = int(bar * SR)
        f = note(root + chord[0] - 24)
        if style == "trap":
            t = np.arange(int(beat * 1.5 * SR)) / SR
            b808 = np.sin(2 * np.pi * f * t + 2 * np.sin(2 * np.pi * f * t) * np.exp(-t * 4)) * np.exp(-t * 1.6)
            for q in (0, 2.5):
                if t0 + q * beat < DUR - 2.2:
                    add(L, b808, t0 + q * beat, .55); add(R, b808, t0 + q * beat, .55)
        else:
            for e8 in range(8):
                te = t0 + e8 * beat / 2
                if te >= DUR - 2.2:
                    break
                n8 = int(beat / 2 * SR)
                x = lp_fast(saw(f * (2 if e8 % 2 else 1), n8), 500) * env(n8, .005, beat / 2 * .9)
                add(L, x, te, .32); add(R, x, te, .32)
        # pad / chord stabs
        pn = int(bar * SR)
        pad = sum(saw(note(root + iv), pn, detune=.004) for iv in chord) / len(chord)
        pad = lp_fast(pad, 1400 if style != "trap" else 900) * env(pn, .08, bar, .8)
        add(L, pad, t0, .16); add(R, np.roll(pad, 300), t0, .16)
        # pluck arpeggio
        step = beat / 4 if style == "house" else beat / 2
        k = 0
        tt = t0
        while tt < t0 + bar - 1e-6 and tt < DUR - 2.2:
            iv = chord[[0, 1, 2, 1, 0, 2, 1, 2][k % 8]] + 12 + (12 if k % 4 == 3 else 0)
            n2 = int(.25 * SR)
            x = lp_fast(saw(note(root + iv), n2, detune=.003), 2600) * env(n2, .002, .2)
            pan = .5 + .35 * np.sin(k)
            add(L, x, tt, .13 * (1 - pan) * 2); add(R, x, tt, .13 * pan * 2)
            tt += step; k += 1
    # riser into end card + impact
    rs = riser(1.4)
    add(L, rs, DUR - 3.6, .8); add(R, rs, DUR - 3.6, .8)
    im = impact()
    add(L, im, DUR - 2.2, .9); add(R, im, DUR - 2.2, .9)
    # final chord swell
    fin = sum(saw(note(root + iv), int(2.2 * SR), detune=.005) for iv in prog[0]) / 3
    fin = lp_fast(fin, 1200) * env(len(fin), .02, 2.2, 0)
    add(L, fin, DUR - 2.2, .25); add(R, fin, DUR - 2.2, .25)
    L *= sidechain ** .6
    R *= sidechain ** .6
    # fade in/out edges
    fade = np.ones(N); fade[:int(.02 * SR)] = np.linspace(0, 1, int(.02 * SR)); fade[-int(.4 * SR):] = np.linspace(1, 0, int(.4 * SR))
    st = np.stack([L * fade, R * fade], 1)
    return st / (np.abs(st).max() + 1e-9) * .9


def read_mono(path):
    w = wave.open(path)
    sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
    # resample to SR
    tn = np.arange(int(len(x) * SR / sr)) / SR
    return np.interp(tn, np.arange(len(x)) / sr, x)


def mix(name, music):
    vo = read_mono(f"{name}_vo.wav")
    vo = vo / (np.abs(vo).max() + 1e-9) * .95
    v = np.zeros(N); v[:min(N, len(vo))] = vo[:N]
    # voice "radio" polish: slight presence boost via simple shelf
    v = v + .35 * hp_fast(v, 2500)
    # compressor-ish
    v = np.tanh(v * 1.6) / np.tanh(1.6)
    envv = lp_fast(np.abs(v), 8)
    duck = 1 - .55 * np.clip(envv / (envv.max() + 1e-9) * 4, 0, 1)
    m = music * (duck[:, None]) * .42
    out = m + np.stack([v, v], 1) * .88
    out = out / (np.abs(out).max() + 1e-9) * .95
    pcm = (out * 32767).astype(np.int16)
    with wave.open(f"{name}_mix.wav", "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


CFG = {
    # name: bpm, root midi, progression (intervals), style
    "v1": (124, 57, [[0, 3, 7], [-4, 0, 3], [-9, -5, -2], [-2, 2, 5]], "house"),   # A minor drive
    "v2": (100, 54, [[0, 4, 7], [-3, 0, 4], [-5, -1, 2], [-7, -3, 0]], "trap"),     # F# major tech
    "v3": (128, 52, [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -2, 2]], "house"),    # E minor punchy
}

if __name__ == "__main__":
    for name in sys.argv[1:]:
        bpm, root, prog, style = CFG[name]
        mus = song(bpm, root, prog, style)
        pcm = (mus * 32767).astype(np.int16)
        with wave.open(f"{name}_music.wav", "wb") as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
        mix(name, mus)
        print("ok", name)
