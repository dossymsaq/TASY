import math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

D = '/tmp/claude-0/s/516767168392/scratchpad/'
W, H, FPS = 1080, 1920, 30
FONT = D + 'fonts/Montserrat.ttf'

def font(size, weight='Bold'):
    f = ImageFont.truetype(FONT, size)
    f.set_variation_by_name(weight)
    return f

# ---------- easing ----------
def clamp(x): return max(0.0, min(1.0, x))
def e_out_cubic(x): x = clamp(x); return 1 - (1 - x) ** 3
def e_out_back(x, s=1.7):
    x = clamp(x); x -= 1; return 1 + (s + 1) * x ** 3 + s * x ** 2
def e_in_cubic(x): x = clamp(x); return x ** 3
def e_out_elastic(x):
    x = clamp(x)
    if x in (0, 1): return x
    return 2 ** (-10 * x) * math.sin((x * 10 - 0.75) * (2 * math.pi / 3)) + 1

# ---------- helpers ----------
def shadowed(img, blur=10, off=(0, 6), color=(0, 30, 10), strength=170, glow=False):
    pad = blur * 3
    out = Image.new('RGBA', (img.width + pad * 2, img.height + pad * 2), (0, 0, 0, 0))
    a = img.split()[3].point(lambda v: v * strength // 255)
    sh = Image.new('RGBA', img.size, color + (0,)); sh.putalpha(a)
    out.alpha_composite(sh, (pad + off[0], pad + off[1]))
    out = out.filter(ImageFilter.GaussianBlur(blur))
    out.alpha_composite(img, (pad, pad))
    return out, pad

def text_img(text, size, weight='Black', fill=(255, 255, 255), italic=0.0, stroke=0,
             stroke_fill=(10, 60, 25), spacing=6, align='left'):
    f = font(size, weight)
    tmp = ImageDraw.Draw(Image.new('RGBA', (1, 1)))
    bb = tmp.multiline_textbbox((0, 0), text, font=f, spacing=spacing, stroke_width=stroke, align=align)
    w, h = int(bb[2] - bb[0] + 20), int(bb[3] - bb[1] + 20)
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.multiline_text((10 - int(bb[0]), 10 - int(bb[1])), text, font=f, fill=fill, spacing=spacing,
                     stroke_width=stroke, stroke_fill=stroke_fill, align=align)
    if italic:
        sh = int(h * italic)
        im = im.transform((w + sh, h), Image.AFFINE, (1, italic, -sh, 0, 1, 0), Image.BICUBIC)
    return im

def gradient_text(text, size, top=(255, 255, 255), bottom=(214, 255, 120), italic=0.18):
    base = text_img(text, size, 'Black', italic=italic)
    g = Image.new('RGBA', base.size)
    arr = np.zeros((base.height, base.width, 4), np.uint8)
    t = np.linspace(0, 1, base.height)[:, None]
    for i in range(3):
        arr[:, :, i] = (top[i] * (1 - t) + bottom[i] * t).astype(np.uint8)
    arr[:, :, 3] = np.array(base)[:, :, 3]
    g = Image.fromarray(arr, 'RGBA')
    out, pad = shadowed(g, blur=12, off=(0, 8), color=(0, 40, 10), strength=220)
    return out

def pill(text, size, bg=(240, 230, 40), fg=(10, 70, 30), padx=40, pady=18, weight='ExtraBold', border=None):
    t = text_img(text, size, weight, fill=fg)
    w, h = t.width + padx * 2, t.height + pady * 2
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=h // 2, fill=bg,
                        outline=border, width=4 if border else 0)
    im.alpha_composite(t, (padx, pady))
    return shadowed(im, blur=14, off=(0, 8), strength=150)[0]

def circle_crop(img, cx, cy, r, scale):
    c = img.crop((cx - r, cy - r, cx + r, cy + r)).convert('RGBA')
    c = c.resize((int(2 * r * scale), int(2 * r * scale)), Image.LANCZOS)
    m = Image.new('L', c.size, 0)
    ImageDraw.Draw(m).ellipse((2, 2, c.width - 3, c.height - 3), fill=255)
    c.putalpha(m.filter(ImageFilter.GaussianBlur(1)))
    return c

def place(frame, img, x, y, alpha=1.0, scale=1.0, rot=0.0, anchor='center'):
    if alpha <= 0.003: return
    im = img
    if scale != 1.0:
        sw, sh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
        im = im.resize((sw, sh), Image.BILINEAR)
    if rot:
        im = im.rotate(rot, Image.BICUBIC, expand=True)
    if alpha < 1:
        a = im.split()[3].point(lambda v: int(v * alpha))
        im = im.copy(); im.putalpha(a)
    if anchor == 'center':
        px, py = int(x - im.width / 2), int(y - im.height / 2)
    else:
        px, py = int(x), int(y)
    frame.alpha_composite(im, (px, py)) if (px >= 0 and py >= 0 and px + im.width <= W and py + im.height <= H) else paste_clip(frame, im, px, py)

def paste_clip(frame, im, px, py):
    x0, y0 = max(0, px), max(0, py)
    x1, y1 = min(W, px + im.width), min(H, py + im.height)
    if x1 <= x0 or y1 <= y0: return
    frame.alpha_composite(im.crop((x0 - px, y0 - py, x1 - px, y1 - py)), (x0, y0))

class El:
    def __init__(self, img, x, y, t_in, t_out, frm=(0, 0), dur=0.6, ease=e_out_back, scale_in=None,
                 exit=(0, 0), exit_dur=0.4, bob=0.0, rot_in=0.0, pulse=0.0, fade_in=True):
        self.__dict__.update(locals()); del self.__dict__['self']
    def draw(self, fr, t):
        if t < self.t_in or t > self.t_out + self.exit_dur: return
        p = (t - self.t_in) / self.dur
        k = self.ease(p)
        x = self.x + self.frm[0] * (1 - k); y = self.y + self.frm[1] * (1 - k)
        a = clamp(p * 3) if self.fade_in else 1.0
        s = 1.0; rot = self.rot_in * (1 - e_out_cubic(p))
        if self.scale_in is not None:
            s = self.scale_in + (1 - self.scale_in) * k
        if t > self.t_out:
            q = e_in_cubic((t - self.t_out) / self.exit_dur)
            x += self.exit[0] * q; y += self.exit[1] * q
            a *= 1 - q
            if self.exit == (0, 0): s *= 1 + 0.3 * q
        if self.bob: y += math.sin(t * 1.1 + self.x * 0.01) * self.bob
        if self.pulse: s *= 1 + self.pulse * max(0, math.sin(t * 2 * math.pi * 0.5)) ** 4
        place(fr, self.img, x, y, a, max(0.01, s), rot)

