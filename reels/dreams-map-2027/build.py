#!/usr/bin/env python3
"""Армандар картасы — 2027 : Reels монтажы.

Usage:  python3 build.py /path/to/source.mov [out.mp4]

Pipeline
  1. FFmpeg: CapCut watermark removal (delogo) + 2-pass stabilisation (vidstab)
     + colour grade (contrast / saturation / soft highlight roll-off).
  2. Python: per-frame smooth zoom/pan (keyframes below), animated titles,
     pop-up pills, karaoke-style subtitles, WhatsApp CTA with animated arrow.
  3. Audio: voice clean-up (high-pass, FFT denoise, presence EQ, compressor),
     original generated music bed at ~12 %, Whoosh/Pop/Click/Impact SFX,
     loudness normalised to -14 LUFS.
  4. Export: MP4 H.264 High, 1080x1920, 30 fps, ~18 Mbps, AAC 320k.
"""
import json
import math
import os
import subprocess
import sys
import wave

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

import audio_gen as AG

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_XB = os.path.join(HERE, "fonts", "Montserrat-ExtraBold.ttf")
FONT_BL = os.path.join(HERE, "fonts", "Montserrat-Black.ttf")
W, H, FPS = 1080, 1920, 30

YELLOW = (255, 212, 0, 255)
GREEN = (46, 224, 113, 255)
WA_GREEN = (37, 211, 102, 255)
WHITE = (255, 255, 255, 255)
PINK = (255, 79, 154, 255)

# Optional: phone number shown under the CTA button (leave "" to hide)
CTA_PHONE = os.environ.get("CTA_PHONE", "")

# --------------------------------------------------------------- camera moves
# (time, zoom, centre-x, centre-y) in source pixels; eased between keys.
CAM = [
    (0.00, 1.10, 540, 900),
    (2.90, 1.18, 560, 900),   # HOOK: smooth zoom in
    (3.40, 1.10, 540, 960),   # PROBLEM: zoom out
    (6.90, 1.16, 560, 1000),
    (7.40, 1.45, 400, 1170),  # SOLUTION: close on the map (left: dream map)
    (9.90, 1.50, 680, 1130),  # pan to "2027 жылға жоспар"
    (12.20, 1.42, 520, 1200), # lower blocks (goals / finance)
    (13.20, 1.14, 540, 1080), # PRODUCT: reveal colour versions
    (14.40, 1.32, 480, 1250), # purple version close
    (15.40, 1.18, 540, 1150),
    (16.40, 1.32, 540, 1250), # pink version close
    (17.40, 1.16, 560, 1100),
    (18.50, 1.55, 520, 1230), # VALUE: picture set close-up
    (20.60, 1.72, 480, 1230),
    (22.70, 1.50, 520, 1200),
    (23.20, 1.20, 460, 800),  # CTA: open frame, face kept below the end card
    (26.10, 1.24, 460, 790),
]


def ease(x):
    return 0.5 - 0.5 * math.cos(math.pi * max(0.0, min(1.0, x)))


def cam_at(t):
    if t <= CAM[0][0]:
        k = CAM[0]
        return k[1], k[2], k[3]
    for a, b in zip(CAM, CAM[1:]):
        if a[0] <= t <= b[0]:
            u = ease((t - a[0]) / (b[0] - a[0]))
            return tuple(a[i] + (b[i] - a[i]) * u for i in (1, 2, 3))
    k = CAM[-1]
    return k[1], k[2], k[3]


def apply_cam(frame, t):
    z, cx, cy = cam_at(t)
    hw, hh = W / (2 * z), H / (2 * z)
    cx = min(max(cx, hw), W - hw)
    cy = min(max(cy, hh), H - hh)
    M = np.array([[z, 0, W / 2 - z * cx], [0, z, H / 2 - z * cy]], dtype=np.float64)
    out = cv2.warpAffine(frame, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    if z > 1.2:  # restore crispness lost by upscaling
        blur = cv2.GaussianBlur(out, (0, 0), 1.2)
        amt = min(0.6, (z - 1.2) * 1.2)
        out = cv2.addWeighted(out, 1 + amt, blur, -amt, 0)
    return out


# --------------------------------------------------------------- text drawing
_fonts = {}


def font(path, size):
    key = (path, size)
    if key not in _fonts:
        _fonts[key] = ImageFont.truetype(path, size)
    return _fonts[key]


def seg_width(segs, f):
    return sum(f.getlength(t) for t, _ in segs)


def render_lines(lines, size, max_w=960, align="center", path=FONT_XB, gap=0.12, stroke=None, shadow=True):
    """lines: list of (segments, size_mult); segments: list of (text, color)."""
    # fit each line into max_w
    fitted = []
    for segs, mult in lines:
        s = int(size * mult)
        while seg_width(segs, font(path, s)) > max_w and s > 20:
            s -= 2
        fitted.append((segs, s))
    pad = 40
    widths = [seg_width(segs, font(path, s)) for segs, s in fitted]
    heights = [int(s * 1.08) for _, s in fitted]
    img_w = int(max(widths)) + 2 * pad
    img_h = int(sum(heights) + gap * size * (len(fitted) - 1)) + 2 * pad
    txt = Image.new("RGBA", (img_w, img_h), (0, 0, 0, 0))
    d = ImageDraw.Draw(txt)
    y = pad
    for (segs, s), lw, lh in zip(fitted, widths, heights):
        f = font(path, s)
        x = pad if align == "left" else pad + (img_w - 2 * pad - lw) / 2
        sw = stroke if stroke is not None else max(3, int(s * 0.07))
        for t, col in segs:
            d.text((x, y), t, font=f, fill=col, stroke_width=sw, stroke_fill=(10, 10, 14, 255))
            x += f.getlength(t)
        y += lh + gap * size
    if not shadow:
        return txt
    a = txt.split()[3]
    sh = Image.new("RGBA", txt.size, (0, 0, 0, 0))
    sh.putalpha(a.filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * 0.65)))
    out = Image.new("RGBA", txt.size, (0, 0, 0, 0))
    out.alpha_composite(sh, (0, 6))
    out.alpha_composite(txt)
    return out


def rounded(w, h, r, fill):
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=fill)
    return im


def soft_shadow(im, blur=16, alpha=0.5, dy=8):
    pad = blur * 2
    out = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad + dy), (0, 0, 0, 0))
    sh = Image.new("RGBA", im.size, (0, 0, 0, 255))
    sh.putalpha(im.split()[3].point(lambda v: int(v * alpha)))
    out.alpha_composite(sh, (pad, pad + dy))
    out = out.filter(ImageFilter.GaussianBlur(blur))
    out.alpha_composite(im, (pad, pad))
    return out


def check_icon(s):
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse((0, 0, s - 1, s - 1), fill=YELLOW)
    w = max(4, s // 9)
    d.line([(s * 0.27, s * 0.52), (s * 0.44, s * 0.68), (s * 0.74, s * 0.34)], fill=(20, 20, 24, 255), width=w, joint="curve")
    return im


def pill(text, size=56):
    f = font(FONT_XB, size)
    ic = check_icon(int(size * 1.15))
    tw = f.getlength(text)
    h = int(size * 1.75)
    w = int(tw + ic.width + size * 1.4)
    im = rounded(w, h, h // 2, (16, 16, 22, 215))
    ImageDraw.Draw(im).rounded_rectangle((1, 1, w - 2, h - 2), h // 2, outline=(255, 212, 0, 200), width=3)
    im.alpha_composite(ic, (int(size * 0.35), (h - ic.height) // 2))
    ImageDraw.Draw(im).text((int(size * 0.35) + ic.width + int(size * 0.35), h / 2), text, font=f, fill=WHITE, anchor="lm")
    return soft_shadow(im)


def whatsapp_icon(s):
    """Simple chat-bubble + handset glyph (white on transparent)."""
    k = 4
    S = s * k
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    lw = int(S * 0.075)
    m = int(S * 0.08)
    d.ellipse((m, m, S - m, S - m), outline=WHITE, width=lw)
    d.polygon([(S * 0.12, S * 0.94), (S * 0.20, S * 0.66), (S * 0.36, S * 0.82)], fill=WHITE)
    # handset
    hs = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hs)
    hd.arc((S * 0.30, S * 0.30, S * 0.70, S * 0.70), 100, 260, fill=WHITE, width=int(S * 0.09))
    hd.rounded_rectangle((S * 0.30, S * 0.24, S * 0.45, S * 0.36), int(S * 0.04), fill=WHITE)
    hd.rounded_rectangle((S * 0.30, S * 0.64, S * 0.45, S * 0.76), int(S * 0.04), fill=WHITE)
    hs = hs.rotate(-45, resample=Image.BICUBIC, center=(S / 2, S / 2))
    im.alpha_composite(hs)
    return im.resize((s, s), Image.LANCZOS)


def cta_button():
    size = 57
    f = font(FONT_BL, size)
    label = "ҚАЗІР ТАПСЫРЫС БЕР!"
    ic_d = 104
    h = 140
    w = int(ic_d + f.getlength(label) + 80)
    im = rounded(w, h, h // 2, WA_GREEN)
    hl = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(hl).rounded_rectangle((0, 0, w - 1, h // 2), h // 2, fill=(255, 255, 255, 38))
    im.alpha_composite(hl)
    ic = whatsapp_icon(ic_d - 14)
    im.alpha_composite(ic, (30, (h - ic.height) // 2))
    ImageDraw.Draw(im).text((30 + ic_d, h / 2 + 2), label, font=f, fill=WHITE, anchor="lm")
    return soft_shadow(im, blur=18, alpha=0.55)


def arrow_img():
    s = 110
    im = Image.new("RGBA", (s, int(s * 1.3)), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, a in enumerate((255, 170)):
        y = 10 + i * 42
        d.line([(12, y + 46), (s / 2, y), (s - 12, y + 46)], fill=(255, 212, 0, a), width=16, joint="curve")
    return soft_shadow(im, blur=8, alpha=0.6, dy=4)


# --------------------------------------------------------------- elements
class El:
    def __init__(self, img, x, y, t0, t1, anim="pop", anchor="lt", delay=0.0, pulse=0.0, bob=0.0, drift=0.0):
        self.img, self.x, self.y, self.t0, self.t1 = img, x, y, t0 + delay, t1
        self.anim, self.anchor, self.pulse, self.bob, self.drift = anim, anchor, pulse, bob, drift

    def state(self, t):
        if t < self.t0 or t > self.t1:
            return None
        a_in = (t - self.t0) / 0.28
        a_out = (self.t1 - t) / 0.18
        alpha = max(0.0, min(1.0, a_in * 1.6, a_out))
        sc, dx, dy = 1.0, 0.0, 0.0
        u = min(1.0, max(0.0, a_in))
        if self.anim == "pop":
            c1, c3 = 1.70158 * 1.3, 1.70158 * 1.3 + 1
            back = 1 + c3 * (u - 1) ** 3 + c1 * (u - 1) ** 2
            sc = 0.55 + 0.45 * back
        elif self.anim == "slam":
            sc = 1.0 + 0.45 * (1 - ease(min(1, u * 1.4))) ** 2
        elif self.anim == "slide":
            dx = -120 * (1 - ease(u)) ** 2
        elif self.anim == "rise":
            dy = 60 * (1 - ease(u))
        sc *= 1 + self.drift * (t - self.t0)
        if self.pulse:
            sc *= 1 + self.pulse * (0.5 - 0.5 * math.cos(2 * math.pi * (t - self.t0) / 0.9))
        if self.bob:
            dy += self.bob * math.sin(2 * math.pi * (t - self.t0) / 0.7)
        if a_out < 1:
            sc *= 1 + 0.06 * (1 - max(0, a_out))
        return alpha, sc, dx, dy

    def draw(self, canvas, t):
        st = self.state(t)
        if not st:
            return
        alpha, sc, dx, dy = st
        im = self.img
        if abs(sc - 1) > 1e-3:
            im = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.BICUBIC)
        if alpha < 1:
            im = im.copy()
            im.putalpha(im.split()[3].point(lambda v: int(v * alpha)))
        if self.anchor == "c":
            x, y = self.x - im.width / 2, self.y - im.height / 2
        elif self.anchor == "ct":  # centre-top
            x, y = self.x - im.width / 2, self.y - (im.height - self.img.height) / 2
        else:  # left-top, scale around left-middle
            x, y = self.x - (im.width - self.img.width) * 0.15, self.y - (im.height - self.img.height) / 2
        x, y = int(x + dx), int(y + dy)
        # clip to canvas
        sx, sy = max(0, -x), max(0, -y)
        if sx or sy:
            im = im.crop((sx, sy, im.width, im.height))
            x, y = x + sx, y + sy
        if x >= W or y >= H:
            return
        if x + im.width > W or y + im.height > H:
            im = im.crop((0, 0, min(im.width, W - x), min(im.height, H - y)))
        canvas.alpha_composite(im, (x, y))


# --------------------------------------------------------------- subtitles
# Grammar-corrected Kazakh, word timings from Whisper large-v3 (kk).
# "*" marks highlight: Y = yellow, G = green.
SUBS = [
    [("Қыздар,", 0.00), ("бізде", 0.76), ("осындай", 1.18)],
    [("АРМАНДАР*Y", 1.54), ("КАРТАСЫ*Y", 2.00), ("сатылымға", 2.48), ("шықты!", 2.94)],
    [("Бұл", 3.36), ("картада", 4.00), ("армандар*Y", 4.34), ("картасы*Y", 4.92), ("бар", 5.44)],
    [("және", 5.66), ("2027*Y", 5.98), ("жылға*Y", 6.86), ("жоспар*Y", 7.56), ("бар.", 8.18)],
    [("Және", 8.50), ("де", 8.88), ("1*G", 8.98), ("миллион*G", 9.22), ("теңге*G", 9.64)],
    [("жинауға", 9.92), ("арналған", 10.36), ("копилка*G", 10.70), ("бар.", 11.14)],
    [("Қазір", 11.54), ("бізде", 12.00)],
    [("3*Y", 12.44), ("түсті*Y", 12.82), ("нұсқасы", 13.06), ("бар.", 13.64)],
    [("Міне,", 13.92), ("осындай", 14.24), ("түсте", 14.80), ("бар,", 15.04)],
    [("және", 15.36), ("осындай", 15.70), ("түсте", 16.22), ("бар.", 16.48)],
    [("Және", 16.90), ("де", 17.24), ("армандар", 17.36), ("картасына", 17.84)],
    [("осындай", 18.40), ("дайын*Y", 19.12), ("суреттер*Y", 19.52), ("беріледі", 20.00)],
    [("және", 20.40), ("копилка*G", 20.60), ("беріледі.", 21.54)],
    [("Армандар*Y", 22.10), ("картасына*Y", 22.60), ("тапсырыс*G", 23.18), ("беру", 23.62)],
    [("үшін", 23.92), ("төмендегі", 24.14), ("нөмірге", 24.76), ("жазыңыз!*G", 25.06)],
]
SUB_END = 25.95
SUB_Y = 1660  # centre line; clear of the face and the product framing


def sub_elements():
    els = []
    for gi, g in enumerate(SUBS):
        t0 = g[0][1]
        t1 = SUBS[gi + 1][0][1] - 0.02 if gi + 1 < len(SUBS) else SUB_END
        segs = []
        for k, (w, _) in enumerate(g):
            col = WHITE
            if "*" in w:
                w, c = w.split("*")
                col = YELLOW if c == "Y" else GREEN
            segs.append((w + (" " if k < len(g) - 1 else ""), col))
        f = font(FONT_XB, 64)
        if seg_width(segs, f) <= 980:
            img = render_lines([(segs, 1.0)], 64, max_w=980, stroke=6, gap=0.05)
        else:  # wrap instead of shrinking: keeps every subtitle the same size
            k = (len(segs) + 1) // 2
            a = segs[:k - 1] + [(segs[k - 1][0].rstrip(), segs[k - 1][1])]
            img = render_lines([(a, 1.0), (segs[k:], 1.0)], 64, max_w=980, stroke=6, gap=0.05)
        e = El(img, W / 2, SUB_Y, t0, t1, anim="pop", anchor="c")
        els.append(e)
    return els


# --------------------------------------------------------------- titles
def build_elements():
    els = []
    # HOOK 0-3
    hook = render_lines([
        ([("2027 ЖЫЛЫ", YELLOW)], 1.36),
        ([("ӨМІРІҢДІ", WHITE)], 1.0),
        ([("ӨЗГЕРТ!", WHITE)], 1.0),
    ], 112, path=FONT_BL, gap=0.02)
    els.append(El(hook, W / 2, 110 + hook.height / 2, 0.08, 3.05, anim="slam", anchor="c", drift=0.015))

    # PROBLEM 3-7 : staggered slide-in lines
    lines = [[("Армандарың әлі", WHITE)], [("орындалмай", YELLOW)], [("жүр ме?", WHITE)]]
    y = 110
    for i, segs in enumerate(lines):
        im = render_lines([(segs, 1.0)], 92, max_w=880, align="left")
        els.append(El(im, 20, y, 3.20, 7.00, anim="slide", delay=i * 0.16))
        y += im.height - 62

    # SOLUTION 7-13 : one pill at a time
    items = [("2027 жылға жоспар", 7.25, 8.65), ("60 күндік пайдалы әдеттер", 8.70, 10.05),
             ("Қаржылық мақсаттар", 10.10, 11.45), ("Армандар мен жетістіктер", 11.50, 13.00)]
    for txt, a, b in items:
        im = pill(txt, 54)
        els.append(El(im, W / 2, 140 + im.height / 2, a, b, anim="pop", anchor="c"))

    # PRODUCT 13-18
    l1 = render_lines([([("АРМАНЫҢДЫ ", WHITE), ("НАҚТЫ", YELLOW)], 1.0)], 84, max_w=900, align="left", path=FONT_BL)
    l2 = render_lines([([("МАҚСАТҚА АЙНАЛДЫР!", WHITE)], 1.0)], 84, max_w=900, align="left", path=FONT_BL)
    els.append(El(l1, 20, 100, 13.15, 17.95, anim="pop"))
    els.append(El(l2, 20, 100 + l1.height - 58, 13.15, 17.95, anim="pop", delay=0.18))

    # VALUE 18-23
    v1 = render_lines([([("Болашағыңды", WHITE)], 1.0)], 92, max_w=840, align="left")
    v2 = render_lines([([("бүгіннен ", WHITE), ("жоспарла!", YELLOW)], 1.0)], 92, max_w=840, align="left")
    els.append(El(v1, 20, 100, 18.05, 22.95, anim="rise"))
    els.append(El(v2, 20, 100 + v1.height - 62, 18.05, 22.95, anim="rise", delay=0.16))

    # CTA 23-26
    c1 = render_lines([([("АРМАНДАР КАРТАСЫ", WHITE)], 1.0)], 100, max_w=980, path=FONT_BL)
    c2 = render_lines([([("— 2027 —", YELLOW)], 1.0)], 120, path=FONT_BL)
    els.append(El(c1, W / 2, 95 + c1.height / 2, 23.05, 26.07, anim="slam", anchor="c"))
    els.append(El(c2, W / 2, 95 + c1.height - 60 + c2.height / 2, 23.05, 26.07, anim="pop", anchor="c", delay=0.15))
    btn = cta_button()
    by = 95 + c1.height - 60 + c2.height - 34
    els.append(El(btn, W / 2, by + btn.height / 2, 23.05, 26.07, anim="pop", anchor="c", delay=0.35, pulse=0.03))
    # animated pointer: "төмендегі нөмірге" -> points down to the caption / number
    arr = arrow_img().transpose(Image.FLIP_TOP_BOTTOM)
    els.append(El(arr, W / 2, 1815, 23.05, 26.07, anim="pop", anchor="c", delay=0.6, bob=12))
    if CTA_PHONE:
        ph = render_lines([([(CTA_PHONE, WHITE)], 1.0)], 64, path=FONT_BL)
        els.append(El(ph, W / 2, by + btn.height + 20, 23.05, 26.07, anim="pop", anchor="c", delay=0.7))
    return els


def top_gradient():
    g = np.zeros((720, W, 4), np.uint8)
    a = (np.linspace(1, 0, 720) ** 1.6 * 150).astype(np.uint8)
    g[..., 3] = a[:, None]
    return Image.fromarray(g, "RGBA")


def bottom_gradient():
    g = np.zeros((420, W, 4), np.uint8)
    a = (np.linspace(0, 1, 420) ** 1.8 * 110).astype(np.uint8)
    g[..., 3] = a[:, None]
    return Image.fromarray(g, "RGBA")


# --------------------------------------------------------------- pipeline
def run(cmd):
    print("+", " ".join(cmd[:6]), "...", flush=True)
    subprocess.run(cmd, check=True)


def main():
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "armandar-kartasy-2027-reels.mp4")
    work = os.environ.get("WORK", os.path.join(HERE, ".work"))
    os.makedirs(work, exist_ok=True)
    trf = os.path.join(work, "tr.trf")
    stab = os.path.join(work, "stab_grade.mp4")
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src]).decode())

    # 1. watermark removal + stabilisation + grade
    delogo = "delogo=x=50:y=50:w=300:h=85"
    if not os.path.exists(stab):
        run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vf", f"{delogo},vidstabdetect=shakiness=5:accuracy=15:result={trf}", "-f", "null", "-"])
        grade = ("eq=contrast=1.07:saturation=1.14:gamma=0.98,"
                 "curves=master='0/0 0.06/0.045 0.5/0.5 0.85/0.88 1/0.965',"
                 "colorbalance=rm=0.02:bm=-0.015:rh=-0.01:bh=0.01")
        run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vf",
             f"{delogo},vidstabtransform=input={trf}:smoothing=20:optzoom=0:crop=keep:interpol=bicubic,{grade},fps={FPS}",
             "-an", "-c:v", "libx264", "-crf", "10", "-preset", "fast", "-pix_fmt", "yuv444p", stab])

    # 2. frames: camera + graphics
    vid = os.path.join(work, "video.mp4")
    els = build_elements() + sub_elements()
    tg, bg = top_gradient(), bottom_gradient()
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", stab, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "slow", "-crf", "12", "-pix_fmt", "yuv420p", vid], stdin=subprocess.PIPE)
    n = 0
    fsize = W * H * 3
    while True:
        buf = dec.stdout.read(fsize)
        if len(buf) < fsize:
            break
        t = n / FPS
        fr = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        fr = apply_cam(fr, t)
        if t >= 23.0:  # CTA: gentle dim so the end card reads clearly
            k = 1 - 0.28 * ease((t - 23.0) / 0.4)
            fr = (fr.astype(np.float32) * k).astype(np.uint8)
        canvas = Image.fromarray(fr).convert("RGBA")
        canvas.alpha_composite(tg, (0, 0))
        canvas.alpha_composite(bg, (0, H - bg.height))
        for e in els:
            e.draw(canvas, t)
        enc.stdin.write(canvas.convert("RGB").tobytes())
        n += 1
        if n % 60 == 0:
            print(f"  frame {n}", flush=True)
    enc.stdin.close()
    enc.wait()
    dec.wait()

    # 3. audio
    voice = os.path.join(work, "voice.wav")
    run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vn", "-af",
         "highpass=f=85,lowpass=f=14000,afftdn=nr=14:nf=-32:tn=1,"
         "equalizer=f=220:t=q:w=1.2:g=-2,equalizer=f=3200:t=q:w=1.4:g=3,"
         "acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=4dB,"
         "loudnorm=I=-16:TP=-2:LRA=9",
         "-ar", str(AG.SR), "-ac", "2", voice])
    with wave.open(voice) as w:
        v = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64).reshape(-1, 2) / 32768
    N = int(dur * AG.SR)
    v = np.pad(v, ((0, max(0, N - len(v))), (0, 0)))[:N]
    mus = AG.music(dur)[:N]
    rms = lambda x: np.sqrt(np.mean(x ** 2)) + 1e-9
    mus *= rms(v) / rms(mus) * 0.13          # music ≈ 13 % of the voice level
    ev = [(0.00, "whoosh", 0.35), (0.10, "impact", 0.55), (3.15, "whoosh", 0.40),
          (7.10, "whoosh", 0.35), (7.28, "pop", 0.40), (8.72, "pop", 0.40), (10.12, "pop", 0.40), (11.52, "pop", 0.40),
          (13.05, "whoosh", 0.40), (13.20, "pop", 0.30), (17.95, "whoosh", 0.40),
          (23.02, "impact", 0.50), (23.42, "pop", 0.40), (24.10, "click", 0.45)]
    fx = AG.sfx_track(dur, ev)
    mix = v + mus + np.stack([fx, fx], 1) * rms(v) / 0.12
    mix /= max(1.0, np.abs(mix).max() / 0.97)
    mixwav = os.path.join(work, "mix.wav")
    AG.write_wav(mixwav, mix)

    # 4. export
    run(["ffmpeg", "-v", "error", "-y", "-i", vid, "-i", mixwav,
         "-map", "0:v", "-map", "1:a",
         "-c:v", "libx264", "-profile:v", "high", "-level", "4.2", "-preset", "slow",
         "-b:v", "18M", "-maxrate", "20M", "-bufsize", "36M", "-r", str(FPS), "-pix_fmt", "yuv420p",
         "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "320k", "-ar", "48000",
         "-movflags", "+faststart", "-shortest", out])
    print("done:", out)


if __name__ == "__main__":
    main()
