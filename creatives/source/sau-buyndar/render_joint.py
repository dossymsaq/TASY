import sys, math, subprocess
sys.path.insert(0, '/tmp/claude-0/s/516767168392/scratchpad/joint')
from helpers import *
import helpers

J = D + 'joint/'
DUR = 27.0
NF = int(DUR * FPS)

PURPLE = (90, 40, 160)
DEEP = (28, 8, 52)
ORANGE = (255, 122, 26)
WHITE = (255, 255, 255)
LAV = (214, 196, 255)

# ---------- assets ----------
SET = Image.open(J + 'set.png').convert('RGBA')
knee_src = Image.open(J + 'knee.png').convert('RGB')

# background
yy, xx = np.mgrid[0:H, 0:W]
rad = np.sqrt(((xx - W * 0.5) / W) ** 2 + ((yy - H * 0.42) / H) ** 2)
k = np.clip(rad * 1.5, 0, 1)[:, :, None]
c1 = np.array([128, 70, 210]); c2 = np.array(DEEP)
bg = c1 * (1 - k) + c2 * k
# warm diagonal glow
diag = np.exp(-(((xx + yy * 0.5) - 1500) / 500.0) ** 2)[:, :, None]
bg = bg + diag * np.array([70, 20, -20]) * 0.5
BG = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8)).convert('RGBA')

rng = np.random.default_rng(11)
def bokeh_sprite(r, a, col):
    s = int(r * 4); r = float(r)
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    ImageDraw.Draw(im).ellipse((s / 2 - r, s / 2 - r, s / 2 + r, s / 2 + r), fill=col + (int(a),))
    return im.filter(ImageFilter.GaussianBlur(r * 0.35))
parts = []
for _ in range(34):
    r = rng.uniform(6, 30)
    col = (255, 170, 90) if rng.random() < 0.3 else (210, 180, 255)
    parts.append(dict(x=rng.uniform(0, W), y=rng.uniform(0, H), sp=rng.uniform(10, 30), ph=rng.uniform(0, 6.3),
                      img=bokeh_sprite(r, rng.uniform(40, 110), col)))

# light rays
def make_rays(size=1700, n=14):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im); c = size / 2
    for i in range(n):
        a0 = i * 2 * math.pi / n; a1 = a0 + math.pi / n * 0.55
        d.polygon([(c, c), (c + c * 1.5 * math.cos(a0), c + c * 1.5 * math.sin(a0)),
                   (c + c * 1.5 * math.cos(a1), c + c * 1.5 * math.sin(a1))], fill=(255, 230, 255, 34))
    im = im.filter(ImageFilter.GaussianBlur(18))
    m = Image.new('L', (size, size), 0)
    ImageDraw.Draw(m).ellipse((0, 0, size, size), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(220))
    a = np.array(im); a[:, :, 3] = (a[:, :, 3].astype(float) * np.array(m) / 255).astype(np.uint8)
    return Image.fromarray(a)
RAYS = make_rays().resize((1200, 1200), Image.BILINEAR)

def sparkle(size, col=(255, 240, 220)):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im); c = size / 2
    d.polygon([(c, 0), (c + size * .08, c - size * .08), (size, c), (c + size * .08, c + size * .08),
               (c, size), (c - size * .08, c + size * .08), (0, c), (c - size * .08, c - size * .08)], fill=col + (255,))
    g = im.filter(ImageFilter.GaussianBlur(size * .08)); g.alpha_composite(im)
    return g
SPARK = sparkle(64)

def grad_text(text, size, top=WHITE, bottom=(255, 196, 140), italic=0.0, align='center', spacing=8):
    base = text_img(text, size, 'Black', italic=italic, align=align, spacing=spacing)
    arr = np.zeros((base.height, base.width, 4), np.uint8)
    t = np.linspace(0, 1, base.height)[:, None]
    for i in range(3): arr[:, :, i] = (top[i] * (1 - t) + bottom[i] * t).astype(np.uint8)
    arr[:, :, 3] = np.array(base)[:, :, 3]
    return shadowed(Image.fromarray(arr, 'RGBA'), blur=14, off=(0, 8), color=(20, 0, 40), strength=230)[0]

def plain(text, size, weight='ExtraBold', fill=WHITE, align='center', spacing=8):
    return shadowed(text_img(text, size, weight, fill=fill, align=align, spacing=spacing),
                    blur=12, off=(0, 5), color=(20, 0, 40), strength=230)[0]

def check_icon(d=110):
    im = Image.new('RGBA', (d, d), (0, 0, 0, 0)); dr = ImageDraw.Draw(im)
    dr.ellipse((0, 0, d - 1, d - 1), fill=ORANGE)
    dr.line([(d * .27, d * .52), (d * .44, d * .69), (d * .74, d * .34)], fill=WHITE, width=int(d * .11), joint='curve')
    return im
CHECK = check_icon()

def card(text, w=980, h=180, size=44):
    t = text_img(text, size, 'Bold', spacing=6)
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=44, fill=(40, 14, 80, 215), outline=(255, 150, 70, 255), width=4)
    im.alpha_composite(CHECK, (30, (h - CHECK.height) // 2))
    im.alpha_composite(t, (165, (h - t.height) // 2))
    return shadowed(im, blur=16, off=(0, 10), color=(15, 0, 30), strength=190)[0]

def knee_disc(d=620):
    k = knee_src.resize((int(knee_src.width * d / knee_src.height * 1.15), int(d * 1.15)), Image.LANCZOS)
    ox = (k.width - d) // 2; k = k.crop((ox, (k.height - d) // 2, ox + d, (k.height - d) // 2 + d)).convert('RGBA')
    m = Image.new('L', (d, d), 0); ImageDraw.Draw(m).ellipse((4, 4, d - 5, d - 5), fill=255)
    k.putalpha(m)
    ring = Image.new('RGBA', (d + 80, d + 80), (0, 0, 0, 0))
    ImageDraw.Draw(ring).ellipse((30, 30, d + 49, d + 49), outline=(255, 170, 90, 255), width=10)
    g = ring.filter(ImageFilter.GaussianBlur(16)); g.alpha_composite(ring); g.alpha_composite(k, (40, 40))
    return g
KNEE = knee_disc()

def pain_glow(d=260):
    im = Image.new('RGBA', (d, d), (0, 0, 0, 0))
    ImageDraw.Draw(im).ellipse((d * .2, d * .2, d * .8, d * .8), fill=(255, 40, 40, 200))
    return im.filter(ImageFilter.GaussianBlur(d * .12))
PAIN = pain_glow()

def btn(text, size=62, bg=ORANGE, fg=WHITE, arrow=True):
    t = text_img(text, size, 'Black', fill=fg)
    w, h = t.width + (150 if arrow else 90), t.height + 50
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=h // 2, fill=bg)
    im.alpha_composite(t, (45, 25))
    if arrow:
        ax, ay = w - 70, h // 2
        d.polygon([(ax - 18, ay - 24), (ax + 14, ay), (ax - 18, ay + 24)], fill=fg)
    return shadowed(im, blur=18, off=(0, 10), color=(20, 0, 40), strength=200)[0]

# ---------- elements ----------
els = []
E = lambda *a, **k: els.append(El(*a, **k)) or els[-1]
EC = e_out_cubic
soft_back = lambda x: e_out_back(x, 1.0)

# Scene A 0-5 : hook
E(grad_text('БУЫНДАРЫҢЫЗ', 94), 540, 330, 0.2, 4.5, frm=(-1200, 0), dur=1.1, ease=EC, exit=(-1200, 0), exit_dur=0.5)
E(grad_text('АУЫРАДЫ МА?', 108), 540, 470, 0.8, 4.5, frm=(1200, 0), dur=1.1, ease=EC, exit=(1200, 0), exit_dur=0.5)
knee_el = E(KNEE, 540, 1000, 1.2, 4.5, frm=(0, 900), dur=1.3, ease=EC, scale_in=0.5, exit=(0, 0), exit_dur=0.5)
pain_words = [('Тізе', 200, 760, (-700, 0)), ('Бел', 890, 820, (700, 0)), ('Иық', 170, 1250, (-700, 0)), ('Шынтақ', 870, 1290, (700, 0))]
for i, (w, x, y, f) in enumerate(pain_words):
    E(pill(w, 46, bg=WHITE, fg=(120, 30, 160), weight='ExtraBold', border=ORANGE), x, y, 2.0 + i * 0.35, 4.5,
      frm=f, dur=0.9, ease=EC, exit=(0, 0), exit_dur=0.5)
E(plain('Қозғалу қиындады ма?', 60), 540, 1500, 3.4, 4.5, frm=(0, 400), dur=0.9, ease=EC, exit=(0, 500), exit_dur=0.5)

# Scene B 5-10.5 : product reveal
E(grad_text('БУЫНДАРҒА\nАРНАЛҒАН КЕШЕН', 92), 540, 330, 5.1, 10.0, frm=(0, -500), dur=1.0, ease=EC, exit=(0, -600), exit_dur=0.5)
setB = shadowed(SET.resize((int(SET.width * 0.84), int(SET.height * 0.84)), Image.LANCZOS), blur=24, off=(0, 26), color=(10, 0, 25), strength=150)[0]
setB_el = E(setB, 540, 1010, 5.3, 10.0, frm=(0, 1100), dur=1.3, ease=soft_back, exit=(0, 0), exit_dur=0.5)
E(pill('Алтай шөптерінен жасалған сироп', 44, bg=ORANGE, fg=WHITE, weight='ExtraBold'), 540, 1530, 6.8, 10.0,
  frm=(-1200, 0), dur=1.0, ease=EC, exit=(-1200, 0), exit_dur=0.5)
E(pill('+ «Ортофит» массаж гелі', 44, bg=WHITE, fg=(110, 30, 160), weight='ExtraBold'), 540, 1640, 7.6, 10.0,
  frm=(1200, 0), dur=1.0, ease=EC, exit=(1200, 0), exit_dur=0.5)

# Scene C 10.5-17 : benefits
E(pill('Кешен не береді?', 54, bg=WHITE, fg=(110, 30, 160), weight='Black'), 540, 300, 10.5, 16.5,
  frm=(0, -300), dur=0.9, ease=EC, exit=(0, -400), exit_dur=0.5)
ben = ['Буын сұйықтығын қалпына\nкелтіруге көмектеседі',
       'Шеміршек тінін қорғап,\nнығайтуға көмектеседі',
       'Буындағы ауырсыну мен\nісінуді жеңілдетеді',
       'Буындардың бүгіліп-жазылуын\nжеңілдетеді',
       'Жарақаттан кейін қалпына\nкелуді қолдайды']
dirs = [(-1200, 0), (1200, 0), (-1200, 0), (1200, 0), (0, 900)]
for i, t in enumerate(ben):
    E(card(t), 540, 560 + i * 215, 11.2 + i * 1.0, 16.5 + i * 0.05, frm=dirs[i], dur=1.0, ease=EC,
      exit=((-1300, 0) if i % 2 == 0 else (1300, 0)), exit_dur=0.5)

# Scene D 17-22 : composition (numbers counted live)
E(grad_text('ҚҰРАМЫНДА', 104), 540, 300, 17.1, 21.5, frm=(0, -500), dur=1.0, ease=EC, exit=(0, -600), exit_dur=0.5)
comp = [(700, 'Глюкозамин сульфаты', 'шеміршекті қорғайды'),
        (600, 'Хондроитин сульфаты', 'шеміршек тозуын баяулатады'),
        (240, 'MSM', 'қабынуды азайтады'),
        (18, 'Натрий гиалуронаты', 'үйкелісті азайтады')]
def comp_card(name, desc, w=980, h=230):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=44, fill=(40, 14, 80, 215), outline=(200, 170, 255, 255), width=3)
    n = text_img(name, 46, 'ExtraBold'); s = text_img(desc, 37, 'SemiBold', fill=LAV)
    im.alpha_composite(n, (290, 50)); im.alpha_composite(s, (290, 122))
    return im
comp_imgs = [comp_card(n, ds) for _, n, ds in comp]
num_cache = {}
def num_img(v):
    if v not in num_cache:
        num_cache[v] = text_img(f'{v}\nмг', 74, 'Black', fill=(255, 150, 60), align='center', spacing=-4)
    return num_cache[v]
class CompEl(El):
    def __init__(self, i, *a, **k):
        super().__init__(*a, **k); self.i = i
    def draw(self, fr, t):
        if t < self.t_in or t > self.t_out + self.exit_dur: return
        base = comp_imgs[self.i].copy()
        prog = e_out_cubic((t - self.t_in - 0.3) / 1.3)
        v = int(round(comp[self.i][0] * prog))
        n = num_img(v)
        base.alpha_composite(n, (150 - n.width // 2, (base.height - n.height) // 2))
        self.img = shadowed(base, blur=14, off=(0, 8), color=(15, 0, 30), strength=180)[0]
        super().draw(fr, t)
for i in range(4):
    f = [(-1200, 0), (1200, 0), (-1200, 0), (1200, 0)][i]
    els.append(CompEl(i, comp_imgs[i], 540, 560 + i * 265, 17.8 + i * 0.8, 21.5, frm=f, dur=1.0, ease=EC,
                      exit=(0, 0), exit_dur=0.5))

# Scene E 22-27 : offer
E(text_img('tianDe · Dr.Taiga', 50, 'SemiBold'), 540, 230, 22.0, 99, frm=(0, -200), dur=0.9, ease=EC)
E(grad_text('«САУ БУЫНДАР»\nЖИЫНТЫҒЫ', 88), 540, 390, 22.2, 99, frm=(0, -500), dur=1.0, ease=EC)
setE = shadowed(SET.resize((int(SET.width * 0.7), int(SET.height * 0.7)), Image.LANCZOS), blur=24, off=(0, 26), color=(10, 0, 25), strength=150)[0]
setE_el = E(setE, 540, 940, 22.4, 99, scale_in=0.6, dur=1.2, ease=soft_back, bob=5)
price = Image.new('RGBA', (1, 1))
pt = text_img('ЖЕТКІЗУ ТЕГІН', 86, 'Black', fill=WHITE)
pw, ph = pt.width + 90, pt.height + 40
price = Image.new('RGBA', (pw, ph), (0, 0, 0, 0))
ImageDraw.Draw(price).rounded_rectangle((0, 0, pw - 1, ph - 1), radius=40, fill=(230, 40, 90))
price.alpha_composite(pt, (45, 20))
price = shadowed(price.rotate(4, Image.BICUBIC, expand=True), blur=16, off=(0, 10), color=(20, 0, 40), strength=200)[0]
E(price, 540, 1380, 23.4, 99, scale_in=0.2, dur=0.9, ease=lambda x: e_out_back(x, 1.4))
E(btn('ТАПСЫРЫС БЕРУ'), 540, 1560, 24.2, 99, scale_in=0.3, dur=0.9, ease=soft_back, pulse=0.04)
E(plain('Директке жазыңыз', 46, 'Bold'), 540, 1675, 24.8, 99, frm=(0, 200), dur=0.8, ease=EC)
E(plain('ББҚ. Дәрілік зат емес.', 30, 'SemiBold', fill=(230, 220, 255)), 540, 1745, 25.0, 99, dur=0.8, ease=EC)

# ---------- frame ----------
def background(t):
    b = BG.copy()
    for p in parts:
        y = (p['y'] - p['sp'] * t) % (H + 100) - 50
        x = p['x'] + math.sin(t * 0.6 + p['ph']) * 22
        paste_clip(b, p['img'], int(x - p['img'].width / 2), int(y - p['img'].height / 2))
    # rays behind products
    for (a, z, cy) in ((5.3, 10.5, 1010), (22.4, 99, 940)):
        if a <= t <= z:
            al = clamp((t - a) / 1.0) * (1 - clamp((t - (z - 0.5)) / 0.5) if z < 90 else 1)
            place(b, RAYS.rotate(t * 8, Image.BILINEAR), 540, cy, al)
    return b

def flash(fr, t):
    for tc in (5.0, 10.5, 17.0, 22.0):
        d = t - tc
        if -0.12 < d < 0.35:
            a = (1 - abs(d) / 0.35) if d > 0 else (1 - abs(d) / 0.12)
            fr.alpha_composite(Image.new('RGBA', (W, H), (255, 235, 255, int(70 * clamp(a)))))

def sparkles(fr, t):
    for i in range(3):
        ph = (t * 0.5 + i * 0.37) % 1.0
        if ph > 0.5: continue
        r2 = np.random.default_rng(i * 17 + int(t * 0.5 + i * 0.37))
        s = math.sin(ph / 0.5 * math.pi) * 0.9 + 0.05
        place(fr, SPARK, r2.uniform(80, 1000), r2.uniform(300, 1700), min(1, s * 1.2), s, ph * 90)

def render(t):
    fr = background(t)
    for e in els:
        e.draw(fr, t)
        if e is knee_el and 2.0 < t < 4.6:  # pulsing pain point on the knee
            pa = (0.55 + 0.45 * math.sin((t - 2.0) * 5)) * clamp((t - 2.0) / 0.5) * (1 - clamp((t - 4.5) / 0.1))
            place(fr, PAIN, 495, 965, pa, 0.9 + 0.2 * math.sin((t - 2.0) * 5))
    sparkles(fr, t)
    flash(fr, t)
    if t > DUR - 0.3:
        fr.alpha_composite(Image.new('RGBA', (W, H), (0, 0, 0, int(255 * clamp((t - (DUR - 0.3)) / 0.3)))))
    return fr.convert('RGB')

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        for ts in map(float, sys.argv[2:]):
            render(ts).save(J + f'prev_{ts:05.2f}.jpg', quality=85)
        sys.exit()
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
                          '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium',
                          '-crf', '18', '-pix_fmt', 'yuv420p', J + 'video_noaudio.mp4'], stdin=subprocess.PIPE)
    for i in range(NF):
        p.stdin.write(render(i / FPS).tobytes())
        if i % 90 == 0: print(i, flush=True)
    p.stdin.close(); p.wait()
