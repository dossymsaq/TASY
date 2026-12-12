import math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

D = '/tmp/claude-0/s/516767168392/scratchpad/'
W, H, FPS, DUR = 1080, 1920, 30, 22.5
NF = int(DUR * FPS)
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

# ---------- assets ----------
src = Image.open(D + 'src.jpg').convert('RGB')
woman = Image.open(D + 'woman.png').convert('RGBA')
product = Image.open(D + 'product2.png').convert('RGBA')
mg = Image.open(D + 'mg2.png').convert('RGBA')

# clean product small specks
pa = np.array(product)
from scipy import ndimage as nd
lab, n = nd.label(pa[:, :, 3] > 30)
if n > 1:
    sizes = nd.sum(pa[:, :, 3] > 30, lab, range(1, n + 1))
    keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 3000])
    pa[:, :, 3] = (pa[:, :, 3] * keep).astype(np.uint8)
product = Image.fromarray(pa, 'RGBA')

# woman: fade bottom
wa = np.array(woman).astype(np.float32)
hh = wa.shape[0]
fade = np.clip((hh - np.arange(hh)) / 380.0, 0, 1)[:, None] ** 1.5
wa[:, :, 3] *= fade
ww = wa.shape[1]
wa[:, :, 3] *= np.clip((np.arange(ww) - 110) / 90.0, 0, 1)[None, :]
woman = Image.fromarray(wa.astype(np.uint8), 'RGBA')

# background (blurred original, green tinted)
bg_base = src.resize((1086, 1920), Image.LANCZOS).crop((3, 0, 1083, 1920)).filter(ImageFilter.GaussianBlur(26))
bg_base = ImageEnhance.Brightness(bg_base).enhance(0.75)
tint = Image.new('RGB', (W, H), (12, 90, 40))
bg_base = Image.blend(bg_base, tint, 0.45)
# radial light
yy, xx = np.mgrid[0:H, 0:W]
rad = np.sqrt(((xx - W / 2) / W) ** 2 + ((yy - H * 0.45) / H) ** 2)
light = np.clip(1.0 - rad * 1.6, 0, 1)
vign = np.clip(1.15 - rad * 0.9, 0.35, 1)
ba = np.array(bg_base).astype(np.float32)
ba = ba * vign[:, :, None] + light[:, :, None] * np.array([60, 110, 30])
bg_base = Image.fromarray(np.clip(ba, 0, 255).astype(np.uint8)).convert('RGBA')
bg_big = bg_base.resize((int(W * 1.12), int(H * 1.12)), Image.LANCZOS)

# bokeh particles
rng = np.random.default_rng(7)
parts = [dict(x=rng.uniform(0, W), y=rng.uniform(0, H), r=rng.uniform(6, 34),
              sp=rng.uniform(10, 32), ph=rng.uniform(0, 6.28), a=rng.uniform(40, 120)) for _ in range(38)]
def bokeh_sprite(r, a):
    s = int(r * 4)
    r = float(r)
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    ImageDraw.Draw(im).ellipse((s / 2 - r, s / 2 - r, s / 2 + r, s / 2 + r), fill=(220, 255, 140, int(a)))
    return im.filter(ImageFilter.GaussianBlur(r * 0.35))
for p in parts: p['img'] = bokeh_sprite(p['r'], p['a'])

def sparkle(size):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im); c = size / 2
    d.polygon([(c, 0), (c + size * .08, c - size * .08), (size, c), (c + size * .08, c + size * .08),
               (c, size), (c - size * .08, c + size * .08), (0, c), (c - size * .08, c - size * .08)],
              fill=(255, 255, 220, 255))
    g = im.filter(ImageFilter.GaussianBlur(size * .08)); g.alpha_composite(im)
    return g
SPARK = sparkle(70)

# icons from source (benefits + badges)
icon_pos = [(72, 298), (72, 410), (72, 520), (72, 630), (72, 738)]
icons = [circle_crop(src, x, y, 44, 2.3) for x, y in icon_pos]
badge_pos = [(97, 1221), (308, 1221), (507, 1221)]
badges_ic = [circle_crop(src, x, y, 44, 2.4) for x, y in badge_pos]

# ---------- text assets ----------
logo = text_img('tianDe', 64, 'SemiBold')
logo = shadowed(logo, blur=8, strength=140)[0]
t_magn = gradient_text('МАГНИЙ', 150)
t_multi = gradient_text('МУЛЬТИМИКС', 112)
t_formula = pill('Магнийдің кешенді формуласы', 44)
hook = text_img('Стресс, шаршау,\nұйқысыздық мазалай ма?', 58, 'ExtraBold', align='center', spacing=10)
hook = shadowed(hook, blur=12, strength=230)[0]

def card(icon, text):
    t = text_img(text, 41, 'Bold', spacing=6)
    w, h = 960, 150
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=40, fill=(8, 55, 22, 205), outline=(190, 240, 70, 255), width=4)
    ic = icon.resize((124, 124), Image.LANCZOS)
    im.alpha_composite(ic, (16, (h - 124) // 2))
    im.alpha_composite(t, (160, (h - t.height) // 2))
    return shadowed(im, blur=16, off=(0, 10), strength=170)[0]

benefits_txt = ['Стресс пен ашуланшақтықтан\nқорғайды', 'Ұйқының сапасын\nжақсартады',
                'Жүрек-қан тамыр жүйесін\nқолдайды', 'Бұлшықет кернеуін\nазайтады',
                'Зейінге, жадыға, ойлауға\nоң әсер етеді']
cards = [card(icons[i], benefits_txt[i]) for i in range(5)]
b_head = pill('Магний сізге не береді?', 50, bg=(255, 255, 255), fg=(10, 80, 30), weight='Black')

c_head = gradient_text('5 БЕЛСЕНДІ\nҚОСЫЛЫС', 96)
chip_txt = ['лактат', 'цитрат', 'малат', 'бисглицинат', 'L-треонат']
chips = [pill('✱ ' + t if False else t, 46, bg=(255, 255, 255), fg=(10, 80, 30), weight='ExtraBold', border=(190, 240, 70)) for t in chip_txt]
b6 = pill('B₆ дәруменімен және глицинмен күшейтілген', 36, padx=34, pady=16)
if b6.width > 1040: b6 = pill('B₆ + глицинмен күшейтілген', 44)

def badge(ic, text):
    t = text_img(text, 34, 'Bold', align='center', spacing=4)
    w = max(300, t.width + 10)
    im = Image.new('RGBA', (w, 170 + t.height + 10), (0, 0, 0, 0))
    i2 = ic.resize((160, 160), Image.LANCZOS)
    im.alpha_composite(i2, ((w - 160) // 2, 0))
    im.alpha_composite(t, ((w - t.width) // 2, 172))
    return shadowed(im, blur=10, strength=200)[0]
badges = [badge(badges_ic[0], 'Қауіпсіз\nқұрам'), badge(badges_ic[1], 'Жасанды\nқоспасыз'),
          badge(badges_ic[2], 'Күнделікті\nқолдануға\nыңғайлы')]

def cta_btn():
    t = text_img('ТАПСЫРЫС БЕРУ', 62, 'Black', fill=(10, 70, 30))
    w, h = t.width + 140, t.height + 50
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=h // 2, fill=(245, 232, 30))
    im.alpha_composite(t, (50, 25))
    # arrow
    ax, ay = w - 70, h // 2
    d.polygon([(ax - 18, ay - 24), (ax + 14, ay), (ax - 18, ay + 24)], fill=(10, 70, 30))
    return shadowed(im, blur=18, off=(0, 10), strength=200)[0]
CTA = cta_btn()
cta_sub = shadowed(text_img('Директке жазыңыз — кеңес тегін!', 42, 'Bold'), blur=10, strength=230)[0]

# ---------- element system ----------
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

els = []
# ----- Scene A (0 - 4) : hook -----
mg_big = mg.resize((int(mg.width * 2.0), int(mg.height * 2.0)), Image.LANCZOS)
els += [
    El(logo, 540, 250, 0.1, 4.5, frm=(0, -200), dur=1.0, ease=e_out_cubic, exit_dur=0.5),
    El(t_magn, 540, 400, 0.4, 4.5, frm=(-1100, 0), dur=1.1, ease=e_out_cubic, exit=(-1200, 0), exit_dur=0.5),
    El(t_multi, 540, 530, 1.0, 4.5, frm=(1100, 0), dur=1.1, ease=e_out_cubic, exit=(1200, 0), exit_dur=0.5),
    El(t_formula, 540, 660, 1.8, 4.5, scale_in=0.2, dur=0.9, ease=lambda x: e_out_back(x, 1.0), exit=(0, 0), exit_dur=0.5),
    El(mg_big, 540, 1060, 1.2, 4.5, frm=(0, 900), dur=1.4, ease=e_out_cubic, scale_in=0.4, rot_in=-25, bob=6, exit=(0, 0), exit_dur=0.5),
    El(hook, 540, 1480, 2.6, 4.5, frm=(0, 500), dur=1.0, ease=e_out_cubic, exit=(0, 600), exit_dur=0.5),
]
# ----- Scene B (4 - 10) : woman + benefits -----
woman_b = woman.resize((int(woman.width * 1.75), int(woman.height * 1.75)), Image.LANCZOS)
els += [
    El(woman_b, W - woman_b.width / 2, 330 + woman_b.height / 2, 4.9, 11.5, frm=(900, 0), dur=1.3, ease=e_out_cubic, exit=(1000, 0), exit_dur=0.5),
    El(b_head, 540, 250, 5.1, 11.5, frm=(0, -300), dur=1.0, ease=e_out_cubic, exit=(0, -400), exit_dur=0.5),
]
dirs = [(-1200, 0), (1200, 0), (0, 900), (-1200, 0), (1200, 0)]
for i, c in enumerate(cards):
    t0 = 5.8 + i * 1.1
    exitd = (-1300, 0) if i % 2 == 0 else (1300, 0)
    els.append(El(c, 540, 880 + i * 160, t0, 11.4 + i * 0.05, frm=dirs[i], dur=1.0, ease=e_out_cubic, exit=exitd, exit_dur=0.5))
# ----- Scene C1 (10 - 14) : product + compounds -----
prod_c = product.resize((int(product.width * 0.75), int(product.height * 0.75)), Image.LANCZOS)
prod_c = shadowed(prod_c, blur=22, off=(0, 28), strength=110)[0]
els += [
    El(c_head, 540, 330, 12.1, 16.6, frm=(0, -500), dur=1.0, ease=e_out_cubic, exit=(0, -600), exit_dur=0.5),
]
# product handled separately (continuous across C1/C2)
chip_layout = [((210, 640), (-900, -200)), ((880, 720), (900, -100)), ((180, 1180), (-900, 300)),
               ((850, 1250), (900, 300)), ((540, 1440), (0, 800))]
for i, (pos, frm) in enumerate(chip_layout):
    els.append(El(chips[i], pos[0], pos[1], 13.2 + i * 0.55, 16.6, frm=frm, dur=0.9, ease=e_out_cubic, exit=(0, 0), exit_dur=0.5))
els.append(El(b6, 540, 1580, 15.9, 16.6, scale_in=0.3, dur=0.8, ease=lambda x: e_out_back(x, 1.0), exit=(0, 400), exit_dur=0.5))
# ----- Scene C2 (14 - 17) : badges + CTA -----
mg_small = mg.resize((int(mg.width * 0.95), int(mg.height * 0.95)), Image.LANCZOS)
els += [
    El(logo, 540, 240, 17.0, 99, frm=(0, -200), dur=0.9, ease=e_out_cubic),
    El(mg_small, 930, 420, 17.3, 99, scale_in=0.2, dur=1.0, ease=e_out_cubic, bob=5, rot_in=30),
]
for i, b in enumerate(badges):
    xs = [190, 540, 890][i]
    frm = [(-600, 0), (0, 700), (600, 0)][i]
    els.append(El(b, xs, 1250, 17.7 + i * 0.4, 99, frm=frm, dur=0.9, ease=e_out_cubic))
els += [
    El(CTA, 540, 1500, 19.1, 99, scale_in=0.3, dur=0.9, ease=lambda x: e_out_back(x, 1.2), pulse=0.04),
    El(cta_sub, 540, 1615, 19.7, 99, frm=(0, 200), dur=0.8, ease=e_out_cubic),
]

def product_draw(fr, t):
    if t < 11.9: return
    # C1: rises from bottom; C2: shrinks & moves up
    p = (t - 11.9) / 1.3
    k = e_out_back(p, 0.9)
    x, y, s = 540, 960 + 1200 * (1 - k), 0.92 + 0.08 * k
    rot = -12 * (1 - e_out_cubic(p))
    if t > 16.7:
        q = e_out_cubic((t - 16.7) / 1.0)
        y = 960 - 170 * q; s = 1.0 - 0.22 * q
    y += math.sin(t * 1.0) * 4
    place(fr, prod_c, x, y, 1.0, s, rot)

# glow burst & flash at transitions
def flash(fr, t):
    for tc in (5.0, 12.0, 17.0):
        d = t - tc
        if -0.12 < d < 0.35:
            a = (1 - abs(d) / 0.35) if d > 0 else (1 - abs(d) / 0.12)
            ov = Image.new('RGBA', (W, H), (235, 255, 200, int(70 * clamp(a))))
            fr.alpha_composite(ov)

def sparkles(fr, t):
    rr = np.random.default_rng(int(t * 6))
    for i in range(3):
        ph = (t * 0.5 + i * 0.37) % 1.0
        if ph > 0.5: continue
        r2 = np.random.default_rng(i * 13 + int((t * 0.5 + i * 0.37)))
        x, y = r2.uniform(80, 1000), r2.uniform(300, 1700)
        s = math.sin(ph / 0.5 * math.pi) * 0.9 + 0.05
        place(fr, SPARK, x, y, min(1, s * 1.2), s, ph * 90)

def background(t):
    z = 1.0 + 0.06 * (t / DUR)
    cw, ch = int(W * z), int(H * z)
    ox = (bg_big.width - cw) // 2 + int(math.sin(t * 0.4) * 20)
    oy = (bg_big.height - ch) // 2
    b = bg_big.crop((ox, oy, ox + cw, oy + ch)).resize((W, H), Image.BILINEAR)
    for p in parts:
        y = (p['y'] - p['sp'] * t) % (H + 100) - 50
        x = p['x'] + math.sin(t * 0.8 + p['ph']) * 25
        paste_clip(b, p['img'], int(x - p['img'].width / 2), int(y - p['img'].height / 2))
    return b

def render(t):
    fr = background(t)
    for e in els:
        if e.img is prod_c: continue
    # draw order: woman first, product, then others
    for e in els[:6]: e.draw(fr, t)
    for e in els[6:]:
        if e.img is woman_b: e.draw(fr, t)
    product_draw(fr, t)
    for e in els[6:]:
        if e.img is not woman_b: e.draw(fr, t)
    sparkles(fr, t)
    flash(fr, t)
    # final fade
    if t > DUR - 0.25:
        fr.alpha_composite(Image.new('RGBA', (W, H), (0, 0, 0, int(255 * clamp((t - (DUR - 0.25)) / 0.25)))))
    return fr.convert('RGB')

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        for ts in map(float, sys.argv[2:]):
            render(ts).save(D + f'prev_{ts:05.2f}.jpg', quality=85)
        sys.exit()
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
                          '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium',
                          '-crf', '18', '-pix_fmt', 'yuv420p', D + 'video_noaudio.mp4'], stdin=subprocess.PIPE)
    for i in range(NF):
        p.stdin.write(render(i / FPS).tobytes())
        if i % 60 == 0: print(i, flush=True)
    p.stdin.close(); p.wait()
