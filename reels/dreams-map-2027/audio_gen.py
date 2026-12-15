"""Original, royalty-free audio generated from code: a motivational music bed
and the Whoosh / Pop / Click / Impact sound effects. Nothing is sampled from
third-party recordings, so the result is free of copyright claims."""
import numpy as np
import wave

SR = 48000


def write_wav(path, x):
    x = np.clip(x, -1, 1)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())


def env_adsr(n, a, d, s, r):
    a, d, r = int(a * SR), int(d * SR), int(r * SR)
    e = np.full(n, s, dtype=np.float64)
    e[:a] = np.linspace(0, 1, a, endpoint=False) if a else e[:a]
    e[a:a + d] = np.linspace(1, s, len(e[a:a + d]))
    if r:
        e[-r:] *= np.linspace(1, 0, len(e[-r:]))
    return e


def onepole_lp(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


# ---------------------------------------------------------------- music bed
def music(duration, bpm=104, seed=7):
    rng = np.random.default_rng(seed)
    n = int(duration * SR)
    t = np.arange(n) / SR
    L = np.zeros(n)
    R = np.zeros(n)
    beat = 60 / bpm
    bar = beat * 4
    # I - V - vi - IV in D major (uplifting pop progression)
    chords = [[62, 66, 69, 74], [57, 61, 64, 69], [59, 62, 66, 71], [55, 59, 62, 67]]
    bass = [38, 33, 35, 31]

    def add(sig, start, pan=0.0):
        i = int(start * SR)
        if i >= n:
            return
        sig = sig[: n - i]
        L[i:i + len(sig)] += sig * (1 - pan) / 2 * 2
        R[i:i + len(sig)] += sig * (1 + pan) / 2 * 2

    nbars = int(np.ceil(duration / bar)) + 1
    for b in range(nbars):
        c = chords[b % 4]
        t0 = b * bar
        # warm pad (detuned saws, low-passed)
        m = int(bar * SR)
        tt = np.arange(m) / SR
        pad = np.zeros(m)
        for note in c:
            f = midi(note)
            for det in (-0.12, 0.12):
                ph = 2 * np.pi * f * (1 + det / 100) * tt
                pad += 2 * ((ph / (2 * np.pi)) % 1) - 1
        pad = onepole_lp(pad / 8, 1400) * env_adsr(m, 0.35, 0.3, 0.85, 0.3)
        add(pad * 0.35, t0, -0.2)
        add(pad * 0.35, t0 + 0.012, 0.2)
        # pluck arpeggio on 8ths
        arp = [c[0] + 12, c[1] + 12, c[2] + 12, c[3] + 12, c[2] + 12, c[1] + 12, c[2] + 12, c[3] + 12]
        for k, note in enumerate(arp):
            m2 = int(0.35 * SR)
            tt2 = np.arange(m2) / SR
            f = midi(note)
            s = (np.sin(2 * np.pi * f * tt2) + 0.3 * np.sin(4 * np.pi * f * tt2)) * np.exp(-tt2 * 9)
            add(s * 0.16, t0 + k * beat / 2, 0.35 if k % 2 else -0.35)
        # bass on beats
        for k in range(4):
            m3 = int(beat * 0.9 * SR)
            tt3 = np.arange(m3) / SR
            f = midi(bass[b % 4])
            s = np.sin(2 * np.pi * f * tt3) * env_adsr(m3, 0.005, 0.1, 0.7, 0.08)
            add(s * 0.35, t0 + k * beat)
        # light drums after the hook bar
        if t0 >= bar * 0.99:
            for k in range(4):
                tb = t0 + k * beat
                m4 = int(0.35 * SR)
                tt4 = np.arange(m4) / SR
                kick = np.sin(2 * np.pi * (50 + 90 * np.exp(-tt4 * 30)) * tt4) * np.exp(-tt4 * 9)
                add(kick * 0.55, tb)
                hat = rng.standard_normal(int(0.05 * SR))
                hat = (hat - onepole_lp(hat, 6000)) * np.exp(-np.arange(len(hat)) / SR * 80)
                add(hat * 0.10, tb + beat / 2, 0.3)
                if k in (1, 3):
                    sn = rng.standard_normal(int(0.18 * SR))
                    sn = (sn - onepole_lp(sn, 1500)) * np.exp(-np.arange(len(sn)) / SR * 22)
                    add(sn * 0.18, tb)
    out = np.stack([L, R], 1)
    fade = int(1.2 * SR)
    out[-fade:] *= np.linspace(1, 0, fade)[:, None]
    out[: int(0.05 * SR)] *= np.linspace(0, 1, int(0.05 * SR))[:, None]
    return out / (np.abs(out).max() + 1e-9) * 0.9


# ---------------------------------------------------------------- SFX
def sfx_whoosh(d=0.45, seed=1):
    rng = np.random.default_rng(seed)
    n = int(d * SR)
    x = rng.standard_normal(n)
    t = np.arange(n) / SR
    # swept band-pass approximation: difference of two sweeping low-passes
    fc = 300 + 5000 * np.sin(np.pi * t / d) ** 2
    y = np.zeros(n)
    lo1 = lo2 = 0.0
    for i in range(n):
        a1 = np.exp(-2 * np.pi * fc[i] / SR)
        a2 = np.exp(-2 * np.pi * fc[i] * 0.35 / SR)
        lo1 = (1 - a1) * x[i] + a1 * lo1
        lo2 = (1 - a2) * x[i] + a2 * lo2
        y[i] = lo1 - lo2
    y *= np.sin(np.pi * t / d) ** 2
    return y / np.abs(y).max() * 0.8


def sfx_pop(d=0.12):
    t = np.arange(int(d * SR)) / SR
    f = 900 * np.exp(-t * 18) + 380
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 38) * 0.9


def sfx_click(d=0.05, seed=3):
    rng = np.random.default_rng(seed)
    t = np.arange(int(d * SR)) / SR
    x = rng.standard_normal(len(t)) * np.exp(-t * 400) + np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 160)
    return x / np.abs(x).max() * 0.7


def sfx_impact(d=1.1, seed=5):
    rng = np.random.default_rng(seed)
    t = np.arange(int(d * SR)) / SR
    boom = np.sin(2 * np.pi * (42 + 70 * np.exp(-t * 12)) * t) * np.exp(-t * 3.2)
    noise = onepole_lp(rng.standard_normal(len(t)), 2500) * np.exp(-t * 14) * 1.2
    x = boom + noise
    return np.tanh(x * 1.6) / np.tanh(1.6) * 0.9


SFX = {"whoosh": sfx_whoosh, "pop": sfx_pop, "click": sfx_click, "impact": sfx_impact}


def sfx_track(duration, events):
    n = int(duration * SR)
    out = np.zeros(n)
    cache = {}
    for t0, name, gain in events:
        if name not in cache:
            cache[name] = SFX[name]()
        s = cache[name] * gain
        i = int(t0 * SR)
        j = min(n, i + len(s))
        out[i:j] += s[: j - i]
    return out
