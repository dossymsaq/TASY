#!/usr/bin/env python3
"""Three design variants (4 sample pages each) for the e-book."""
import math, random
from pathlib import Path

ROOT = Path(__file__).parent

# Links — replaced with real URLs when the author sends them.
LINKS = {
    "zhqsh": "https://example.com/otinish-zhqsh.docx",
    "bagban": "https://example.com/otinish-bagbandyq.docx",
    "sayazhay": "https://example.com/otinish-sayazhay.docx",
    "shagym": "https://example.com/shagym.docx",
    "kzjer": "https://example.com/kzjer",
    "arch": "https://example.com/architector",
    "wa": "https://wa.me/70000000000",
    "egkn": "https://map.gov4c.kz/egkn/",
}

FONTS = ["montserrat/cyrillic-ext-900", "montserrat/cyrillic-900", "montserrat/cyrillic-ext-700", "montserrat/cyrillic-700",
         "montserrat/cyrillic-ext-500", "montserrat/cyrillic-500",
         "onest/cyrillic-ext-400", "onest/cyrillic-400", "onest/cyrillic-ext-600", "onest/cyrillic-600",
         "onest/cyrillic-ext-800", "onest/cyrillic-800", "onest/cyrillic-ext-900", "onest/cyrillic-900",
         "oswald/cyrillic-ext-700", "oswald/cyrillic-700", "oswald/cyrillic-ext-500", "oswald/cyrillic-500",
         "golos-text/cyrillic-ext-400", "golos-text/cyrillic-400", "golos-text/cyrillic-ext-600", "golos-text/cyrillic-600",
         "golos-text/cyrillic-ext-700", "golos-text/cyrillic-700",
         "pt-serif/cyrillic-ext-400", "pt-serif/cyrillic-400", "pt-serif/cyrillic-ext-700", "pt-serif/cyrillic-700",
         "pt-serif/cyrillic-ext-400-italic", "pt-serif/cyrillic-400-italic"]
FONTS += sorted({f.split("/")[0] + "/latin-" + f.split("-", 2)[-1] if f.split("/")[1].startswith("cyrillic-ext") else f.split("/")[0] + "/latin-" + f.split("/")[1][len("cyrillic-"):] for f in FONTS})
FONT_LINKS = "\n".join(f'<link rel="stylesheet" href="node_modules/@fontsource/{f}.css">' for f in FONTS)

BASE = """
@page { size: 148mm 210mm; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.pg { width: 148mm; height: 210mm; position: relative; overflow: hidden; break-after: page; }
.pg:last-child { break-after: auto; }
.in { position: absolute; inset: 16mm 14mm 18mm; }
.foot { position: absolute; left: 14mm; right: 14mm; bottom: 8mm; display: flex; justify-content: space-between; font-size: 7pt; letter-spacing: .12em; text-transform: uppercase; }
.wm { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; font-size: 62pt; font-weight: 800; transform: rotate(-32deg); letter-spacing: .06em; }
p { margin: 0 0 2.6mm; }
a { text-decoration: none; color: inherit; }
ul.ck { list-style: none; padding: 0; margin: 0; }
ul.ck li { padding: 1.8mm 0 1.8mm 8mm; position: relative; }
.btn { display: flex; align-items: center; gap: 3mm; padding: 3mm 3.6mm; margin-bottom: 2.4mm; }
.btn .ic { flex: 0 0 9mm; height: 9mm; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 7pt; }
.btn .t { flex: 1; line-height: 1.25; }
.btn .t b { display: block; font-size: 9.6pt; }
.btn .t small { font-size: 7.4pt; opacity: .75; }
.btn .ar { font-size: 13pt; }
.field { display: flex; gap: 2mm; align-items: baseline; margin-top: 1.6mm; font-size: 8pt; }
.field span { flex: 1; border-bottom: .6pt dashed currentColor; height: 5mm; opacity: .6; }
"""

TEXT_P = [
    "Бос жер іздеу кадастр нөмірі бар учаскелерден басталады. Ауылдың шетіндегі, жаңа құрылыс жүріп жатқан көшелердегі учаскелердің арасында кадастрға енбеген бос алаңдар жиі қалады. Дәл соларды табу керек.",
    "Картада бос көрінген жердің бәрі бос емес. Сондықтан әр учаскені Яндекс 3D арқылы тексеріңіз: үй, қора, қоршау немесе егін болмауы тиіс.",
]
CHECK = ["ЕГКН жария кадастрлық картасын ашыңыз", "Ауданды және ауылды таңдаңыз",
         "Кадастры бар учаскелердің жанынан бос жер іздеңіз", "Скриншот алып, сызбасын жасаңыз",
         "Яндекс 3D-да бос екенін тексеріңіз"]


def rnd_parcels(seed, w, h, cols, rows, jitter):
    random.seed(seed)
    xs = [[i * w / cols + (random.uniform(-jitter, jitter) if 0 < i < cols else 0) for i in range(cols + 1)] for _ in range(rows + 1)]
    ys = [[j * h / rows + (random.uniform(-jitter, jitter) if 0 < j < rows else 0) for i in range(cols + 1)] for j in range(rows + 1)]
    polys = []
    for j in range(rows):
        for i in range(cols):
            pts = [(xs[j][i], ys[j][i]), (xs[j][i + 1], ys[j][i + 1]), (xs[j + 1][i + 1], ys[j + 1][i + 1]), (xs[j + 1][i], ys[j + 1][i])]
            polys.append((i, j, pts))
    return polys


def pts(p):
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in p)


def contours(cx, cy, n, r0, step, color, op, sw=0.8, seed=3, squash=0.6):
    random.seed(seed)
    out = []
    for k in range(n):
        r = r0 + k * step
        d = []
        for a in range(0, 361, 10):
            t = math.radians(a)
            rr = r * (1 + 0.12 * math.sin(3 * t + k * .4) + 0.06 * math.cos(5 * t + k))
            d.append(f"{cx + rr * math.cos(t):.1f},{cy + rr * math.sin(t) * squash:.1f}")
        out.append(f'<polygon points="{" ".join(d)}" fill="none" stroke="{color}" stroke-opacity="{op}" stroke-width="{sw}"/>')
    return "\n".join(out)


# ---------------------------------------------------------------- V1 ДАЛА
V1_CSS = """
:root { --bg:#F3ECDF; --ink:#16302A; --och:#E07A1F; --ter:#B4472B; --sand:#E6D8BF; --leaf:#3F6B4E; }
body { font-family: "Golos Text"; color: var(--ink); }
.pg { background: var(--bg); }
.wm { color: rgba(22,48,42,.045); font-family: "Montserrat"; }
.dark .wm { color: rgba(255,255,255,.05); }
.foot { font-family: "Montserrat"; font-size: 6pt; color: #8A8270; }
/* cover */
.c1 { background: var(--ink); color: #F6EFE2; }
.c1 .kick { position: absolute; top: 14mm; left: 12mm; right: 12mm; font-family: "Montserrat"; font-weight: 500; font-size: 9.6pt; letter-spacing: .04em; line-height: 1.25; }
.c1 .kick em { font-style: normal; color: var(--och); }
.c1 h1 { position: absolute; top: 31mm; left: 11mm; right: 8mm; margin: 0; font-family: "Montserrat"; font-weight: 900; font-size: 44pt; line-height: .95; letter-spacing: -.03em; text-transform: uppercase; }
.c1 h1 .o { color: var(--och); }
.c1 h1 .hl { display: inline-block; background: var(--och); color: var(--ink); padding: 0 2.2mm 1mm; margin: 1.2mm 0; transform: rotate(-2deg); }
.c1 .art { position: absolute; left: 0; right: 0; bottom: 0; height: 92mm; }
.c1 .badge { position: absolute; right: 10mm; top: 112mm; width: 30mm; height: 30mm; border-radius: 50%; background: #F6EFE2; color: var(--ink); display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; font-family: "Montserrat"; transform: rotate(10deg); box-shadow: 0 0 0 1.4mm var(--ink), 0 0 0 1.9mm var(--och); }
.c1 .badge b { font-size: 15pt; font-weight: 900; line-height: 1; }
.c1 .badge small { font-size: 5.6pt; font-weight: 700; letter-spacing: .08em; margin-top: 1mm; }
.c1 .who { position: absolute; left: 12mm; bottom: 11mm; font-family: "Montserrat"; color: #fff; }
.c1 .who b { display: block; font-size: 11pt; font-weight: 700; letter-spacing: .06em; }
.c1 .who small { font-size: 6pt; letter-spacing: .2em; color: #F6EFE2; opacity: .85; }
/* opener */
.op1 .num { font-family: "Montserrat"; font-weight: 900; font-size: 120pt; line-height: .8; color: var(--och); letter-spacing: -.04em; }
.op1 .lab { font-family: "Montserrat"; font-size: 7pt; letter-spacing: .3em; color: var(--ter); margin: 5mm 0 2mm; }
.op1 h2 { font-family: "Montserrat"; font-weight: 800; font-size: 22pt; line-height: 1.05; margin: 0 0 5mm; text-transform: uppercase; }
.op1 .lead { font-size: 11.5pt; line-height: 1.5; }
.op1 .art { position: absolute; left: 0; right: 0; bottom: 0; height: 70mm; }
/* body */
.b1 { font-size: 10.6pt; line-height: 1.55; }
.b1 h3 { font-family: "Montserrat"; font-weight: 700; font-size: 13.5pt; line-height: 1.15; margin: 0 0 3mm; }
.b1 .law { background: var(--ink); color: #F1EBDD; padding: 4mm 5mm; margin: 3.5mm 0; border-radius: 0 6mm 0 0; font-size: 9.8pt; }
.b1 .law .t { font-family: "Montserrat"; font-size: 6.6pt; letter-spacing: .2em; color: var(--och); margin-bottom: 1.5mm; }
.b1 ul.ck li { border-bottom: .6pt solid var(--sand); font-size: 10pt; }
.b1 ul.ck li::before { content: counter(c); counter-increment: c; position: absolute; left: 0; top: 1.7mm; width: 5mm; height: 5mm; border-radius: 50%; background: var(--och); color: #fff; font: 700 6.6pt "Montserrat"; display: flex; align-items: center; justify-content: center; }
.b1 ul.ck { counter-reset: c; }
/* resources */
.r1 h3 { font-family: "Montserrat"; font-weight: 800; font-size: 15pt; margin: 0 0 1.5mm; text-transform: uppercase; }
.r1 .sub { font-size: 9.6pt; margin-bottom: 4mm; }
.r1 .btn { background: #fff; border: .8pt solid var(--sand); border-radius: 3mm; }
.r1 .btn .ic { background: var(--leaf); color: #fff; border-radius: 2mm; font-family: "Montserrat"; }
.r1 .btn .ar { color: var(--och); }
.r1 .acc { background: var(--ink); color: #F6EFE2; border-radius: 4mm; padding: 4.5mm; margin-top: 4mm; }
.r1 .acc .t { font-family: "Montserrat"; font-size: 6.6pt; letter-spacing: .2em; color: var(--och); margin-bottom: 2mm; }
.r1 .acc .row { display: flex; gap: 2.5mm; }
.r1 .acc .site { flex: 1; background: rgba(255,255,255,.08); border-radius: 2.5mm; padding: 3mm; }
.r1 .acc .site b { font-family: "Montserrat"; font-size: 9pt; display: block; margin-bottom: 1mm; }
.r1 .acc .go { display: inline-block; margin-top: 2mm; background: var(--och); color: var(--ink); font: 700 7pt "Montserrat"; padding: 1.6mm 3mm; border-radius: 5mm; }
.r1 .wa { display: block; text-align: center; margin-top: 3mm; background: #25D366; color: #08311A; font: 700 8pt "Montserrat"; padding: 3mm; border-radius: 3mm; }
"""


def v1_cover_art():
    # layered steppe hills with contour lines and a highlighted plot
    hills = """
<path d="M0 60 C60 40 110 55 160 44 C220 30 280 50 340 38 L420 30 L420 260 L0 260Z" fill="#2B4A3E"/>
<path d="M0 96 C70 78 130 92 200 80 C260 70 320 88 420 70 L420 260 L0 260Z" fill="#3F6B4E"/>
<path d="M0 140 C90 120 170 136 250 124 C320 114 370 128 420 118 L420 260 L0 260Z" fill="#C9A86A"/>
<path d="M0 190 C80 176 170 188 260 178 C330 170 380 182 420 176 L420 260 L0 260Z" fill="#E6D8BF"/>"""
    rows = ""
    for k in range(9):
        y = 150 + k * 12
        rows += f'<path d="M0 {y} C100 {y-10} 200 {y+6} 420 {y-8}" stroke="#16302A" stroke-opacity=".12" stroke-width="1" fill="none"/>'
    plot = """
<g transform="translate(150 132) skewX(-18)">
 <rect x="0" y="0" width="92" height="34" fill="#E07A1F" fill-opacity=".9" stroke="#fff" stroke-width="2" stroke-dasharray="6 4"/>
</g>
<g font-family="Montserrat" font-weight="800" fill="#16302A" font-size="13"><text x="168" y="154">0,25 га</text></g>
<g transform="translate(232 96)"><path d="M0 40 V0" stroke="#fff" stroke-width="2.4"/><path d="M0 0 L26 8 L0 16Z" fill="#E07A1F" stroke="#fff" stroke-width="1.2"/></g>"""
    cont = contours(330, 40, 7, 30, 12, "#F6EFE2", .12, 1, 5, .45)
    return f'<svg class="art" viewBox="0 0 420 260" preserveAspectRatio="xMidYMax slice">{cont}{hills}{rows}{plot}</svg>'


def v1_open_art():
    random.seed(4)
    out = ['<svg class="art" viewBox="0 0 420 200" preserveAspectRatio="xMidYMax slice">']
    out.append(contours(300, 150, 12, 14, 13, "#16302A", .18, 1, 7, .5))
    out.append('<path d="M0 140 C90 120 170 136 250 124 C320 114 370 128 420 118 L420 200 L0 200Z" fill="#E6D8BF" fill-opacity=".85"/>')
    out.append('<path d="M0 172 C80 160 170 170 260 162 C330 156 380 164 420 160 L420 200 L0 200Z" fill="#16302A"/>')
    out.append('<g transform="translate(288 102) skewX(-18)"><rect width="56" height="22" fill="#E07A1F" stroke="#fff" stroke-width="1.6" stroke-dasharray="5 3"/></g>')
    out.append('<circle cx="320" cy="98" r="4" fill="#B4472B"/><path d="M320 98 L360 60 H410" stroke="#B4472B" stroke-width="1" fill="none"/>')
    out.append('<text x="364" y="56" font-family="Montserrat" font-size="9" font-weight="700" fill="#B4472B">БОС ЖЕР</text>')
    out.append('</svg>')
    return "".join(out)


def resources(prefix):
    items = [("zhqsh", "ЖҚШ", "Жеке қосалқы шаруашылыққа өтініш", "Word · 0,25 га"),
             ("bagban", "БАҒ", "Бағбандыққа өтініш", "Word · 0,12 га"),
             ("sayazhay", "САЯ", "Саяжай құрылысына өтініш", "Word · 0,12 га"),
             ("shagym", "ШАҒ", "Бас тартуға шағым", "Word · ӘРПК 91-бап")]
    btns = "".join(f'<a class="btn" href="{LINKS[k]}"><span class="ic">{ic}</span><span class="t"><b>{t}</b><small>{s}</small></span><span class="ar">↓</span></a>' for k, ic, t, s in items)
    return btns


def page_wm(cls=""):
    return '<div class="wm">kz_jer</div>'


def v1():
    p = []
    p.append(f'''<section class="pg c1 dark">{page_wm()}
<div class="kick">МЕМЛЕКЕТТЕН <em>ӨЗІҢЕ ТИЕСІЛІ</em></div>
<h1>Жеріңді<br><span class="o">кезексіз</span><br>әрі <span class="hl">тегін</span><br>ал!</h1>
{v1_cover_art()}
<div class="badge"><b>25</b><small>СОТЫҚ<br>ТЕГІН</small></div>
<div class="who"><b>ДОСЫМ ДАУЫСБЕК</b><small>ЖЕР ЭКСПЕРТІ · KZ_JER</small></div>
</section>''')
    p.append(f'''<section class="pg op1">{page_wm()}<div class="in">
<div class="num">06</div><div class="lab">II БӨЛІМ · ӘДІС</div>
<h2>ЕГКН картасынан бос жер іздеу</h2>
<div class="lead">Бұл — кітаптың ең маңызды тарауы. Мұнда мен өз клиенттеріме жер тапқан әдісті қадам-қадаммен көрсетемін.</div>
</div>{v1_open_art()}</section>''')
    p.append(f'''<section class="pg b1">{page_wm()}<div class="in">
<h3>Бос жерді қайдан іздейміз?</h3>
<p>{TEXT_P[0]}</p>
<div class="law"><div class="t">ЖЕР КОДЕКСІ · 50-БАП</div>ЖҚШ үшін ауылдық жерде — <b>0,25 га</b>, суармалы жерде — <b>0,15 га</b> жеке меншікке тегін беріледі.</div>
<p>{TEXT_P[1]}</p>
<ul class="ck">{"".join(f"<li>{c}</li>" for c in CHECK)}</ul>
</div><div class="foot"><span>Кезексіз әрі тегін</span><span>© kz_jer</span><span>34</span></div></section>''')
    p.append(f'''<section class="pg r1">{page_wm()}<div class="in">
<h3>Жүктеп алыңыз</h3><div class="sub">Батырманы басыңыз — Word үлгісі бірден ашылады. Толтырып, басып шығарасыз.</div>
{resources('r1')}
<div class="acc"><div class="t">КІТАП ИЕСІНЕ ТЕГІН ДОСТУП</div>
<div class="row">
<div class="site"><b>KZ JER</b><div class="field">Логин <span></span></div><div class="field">Пароль <span></span></div><a class="go" href="{LINKS['kzjer']}">Кіру →</a></div>
<div class="site"><b>АРХИТЕКТОР</b><div class="field">Логин <span></span></div><div class="field">Пароль <span></span></div><a class="go" href="{LINKS['arch']}">Кіру →</a></div>
</div></div>
<a class="wa" href="{LINKS['wa']}">WhatsApp-қа жазу →</a>
</div><div class="foot"><span>Кезексіз әрі тегін</span><span>© kz_jer</span><span>84</span></div></section>''')
    return V1_CSS, p


# ---------------------------------------------------------------- V2 КАДАСТР
V2_CSS = """
:root { --bg:#0C1512; --ink:#EAF1EC; --lime:#C8F031; --mut:#7F918A; --line:#24352F; --card:#13201B; }
body { font-family: "Onest"; color: var(--ink); }
.pg { background: var(--bg); }
.wm { color: rgba(200,240,49,.05); font-family: "Onest"; font-weight: 900; }
.foot { color: var(--mut); font-size: 6.4pt; }
.c2 .map { position: absolute; inset: 0; }
.c2 .top { position: absolute; top: 12mm; left: 12mm; right: 12mm; display: flex; justify-content: space-between; font-size: 6.6pt; letter-spacing: .22em; color: var(--lime); font-weight: 600; }
.c2 h1 { position: absolute; left: 11mm; right: 10mm; top: 24mm; margin: 0; font-weight: 900; font-size: 40pt; line-height: .92; letter-spacing: -.035em; text-transform: uppercase; }
.c2 h1 small { display: block; font-size: 11pt; letter-spacing: .02em; font-weight: 600; color: var(--mut); margin-bottom: 3mm; line-height: 1.2; }
.c2 h1 .l { color: var(--lime); }
.c2 .tag { position: absolute; left: 68mm; top: 128mm; background: var(--lime); color: #0C1512; font-weight: 800; font-size: 8pt; padding: 1.4mm 2.6mm; border-radius: 1mm; letter-spacing: .06em; }
.c2 .tag::before { content: ""; position: absolute; left: -9mm; top: 50%; width: 9mm; border-top: .8pt solid var(--lime); }
.c2 .chips { position: absolute; left: 11mm; right: 11mm; bottom: 30mm; display: flex; gap: 1.6mm; }
.c2 .chips span { flex: 1; text-align: center; border: .7pt solid var(--lime); color: var(--lime); border-radius: 5mm; font-size: 6.6pt; font-weight: 600; padding: 1.6mm 0; background: rgba(12,21,18,.85); }
.c2 .who { position: absolute; left: 11mm; right: 11mm; bottom: 11mm; display: flex; justify-content: space-between; align-items: end; border-top: .6pt solid var(--line); padding-top: 3mm; }
.c2 .who b { font-size: 12pt; font-weight: 800; letter-spacing: .04em; }
.c2 .who small { display: block; font-size: 6.4pt; color: var(--mut); letter-spacing: .2em; }
.c2 .who .s { font-size: 6.4pt; color: var(--lime); letter-spacing: .2em; }
.op2 .map { position: absolute; left: 0; right: 0; top: 0; height: 110mm; }
.op2 .in { top: 104mm; }
.op2 .lab { display: inline-block; background: var(--lime); color: #0C1512; font-weight: 800; font-size: 7pt; letter-spacing: .2em; padding: 1.3mm 2.6mm; }
.op2 .num { position: absolute; right: 12mm; top: 88mm; font-weight: 900; font-size: 64pt; line-height: 1; color: var(--bg); -webkit-text-stroke: 1.2pt var(--lime); }
.op2 h2 { font-weight: 900; font-size: 25pt; line-height: 1; letter-spacing: -.02em; margin: 4mm 0 4mm; }
.op2 .lead { font-size: 11.4pt; line-height: 1.5; color: #C6D2CC; }
.b2 { font-size: 10.6pt; line-height: 1.58; color: #D9E3DE; }
.b2 h3 { color: var(--ink); font-weight: 800; font-size: 15pt; letter-spacing: -.01em; margin: 0 0 3mm; }
.b2 h3::before { content: "// "; color: var(--lime); }
.b2 .law { border: .8pt solid var(--lime); padding: 4mm 4.5mm; margin: 3.5mm 0; border-radius: 2mm; background: var(--card); }
.b2 .law .t { color: var(--lime); font-size: 6.8pt; letter-spacing: .22em; font-weight: 700; margin-bottom: 1.4mm; }
.b2 .law b { color: var(--lime); }
.b2 ul.ck li { border-bottom: .6pt solid var(--line); font-size: 10pt; }
.b2 ul.ck li::before { content: ""; position: absolute; left: 0; top: 2.6mm; width: 3.6mm; height: 3.6mm; border: .9pt solid var(--lime); border-radius: .8mm; }
.r2 h3 { font-weight: 900; font-size: 18pt; letter-spacing: -.02em; margin: 0 0 1.5mm; }
.r2 .sub { color: var(--mut); font-size: 9.4pt; margin-bottom: 4mm; }
.r2 .btn { background: var(--card); border: .7pt solid var(--line); border-radius: 2.5mm; }
.r2 .btn .ic { background: var(--lime); color: #0C1512; border-radius: 1.6mm; }
.r2 .btn .ar { color: var(--lime); }
.r2 .acc { margin-top: 4mm; display: flex; gap: 2.5mm; }
.r2 .site { flex: 1; border: .8pt solid var(--lime); border-radius: 3mm; padding: 3.5mm; }
.r2 .site .t { font-size: 6pt; letter-spacing: .2em; color: var(--mut); }
.r2 .site b { display: block; font-size: 11pt; font-weight: 900; margin: .6mm 0 1.4mm; }
.r2 .site .field { color: var(--ink); }
.r2 .go { display: block; text-align: center; margin-top: 2.6mm; background: var(--lime); color: #0C1512; font-weight: 800; font-size: 7.6pt; padding: 1.8mm; border-radius: 1.6mm; }
.r2 .wa { display: block; text-align: center; margin-top: 3mm; border: .8pt solid #25D366; color: #25D366; font-weight: 800; font-size: 8.4pt; padding: 2.8mm; border-radius: 2mm; }
"""


def v2_map(w, h, hi, seed, label=True, dense=(9, 12)):
    cols, rows = dense
    polys = rnd_parcels(seed, w, h, cols, rows, w / cols * .22)
    out = [f'<svg class="map" viewBox="0 0 {w} {h}" preserveAspectRatio="xMidYMid slice">']
    # roads
    out.append(f'<g stroke="#1C2B26" stroke-width="7"><path d="M0 {h*.43} L{w} {h*.40}"/><path d="M{w*.38} 0 L{w*.42} {h}"/></g>')
    random.seed(seed)
    for i, j, pp in polys:
        if (i, j) in hi:
            continue
        built = random.random() < .7
        fill = "#16241F" if built else "none"
        out.append(f'<polygon points="{pts(pp)}" fill="{fill}" stroke="#2C423A" stroke-width=".8"/>')
        if built and random.random() < .5:
            cx = sum(x for x, _ in pp) / 4; cy = sum(y for _, y in pp) / 4
            out.append(f'<rect x="{cx-5:.1f}" y="{cy-4:.1f}" width="10" height="8" fill="#22352E"/>')
    for i, j, pp in polys:
        if (i, j) in hi:
            out.append(f'<polygon points="{pts(pp)}" fill="#C8F031" fill-opacity=".22" stroke="#C8F031" stroke-width="2" stroke-dasharray="5 3"/>')
            cx = sum(x for x, _ in pp) / 4; cy = sum(y for _, y in pp) / 4
            out.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="16" fill="none" stroke="#C8F031" stroke-opacity=".5"/><circle cx="{cx:.1f}" cy="{cy:.1f}" r="28" fill="none" stroke="#C8F031" stroke-opacity=".25"/><circle cx="{cx:.1f}" cy="{cy:.1f}" r="3.4" fill="#C8F031"/>')
    if label:
        random.seed(seed + 1)
        for i, j, pp in polys[::7]:
            cx = sum(x for x, _ in pp) / 4; cy = sum(y for _, y in pp) / 4
            out.append(f'<text x="{cx:.1f}" y="{cy+12:.1f}" font-family="Onest" font-size="5.5" fill="#3E5A50" text-anchor="middle">03-045-{random.randint(100,999)}</text>')
    out.append('</svg>')
    return "".join(out)


def v2():
    p = []
    shade = '<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(12,21,18,.96) 0%,rgba(12,21,18,.9) 40%,rgba(12,21,18,.15) 58%,rgba(12,21,18,.2) 78%,rgba(12,21,18,.95) 100%)"></div>'
    p.append(f'''<section class="pg c2">{v2_map(420, 600, {(4, 7)}, 11)}{shade}{page_wm()}
<div class="top"><span>KZ_JER</span><span>ЖЕР ЭКСПЕРТІНІҢ НҰСҚАУЛЫҒЫ</span></div>
<h1><small>Мемлекеттен өзіңе тиесілі</small>Жеріңді <span class="l">кезексіз</span> әрі <span class="l">тегін</span> ал</h1>
<div class="tag">БОС · 0,25 ГА</div>
<div class="chips"><span>ЕГКН</span><span>СЫЗБА</span><span>3D</span><span>ӨТІНІШ</span></div>
<div class="who"><div><small>АВТОР</small><b>ДОСЫМ ДАУЫСБЕК</b></div><div class="s">2026</div></div>
</section>''')
    p.append(f'''<section class="pg op2">{v2_map(420, 320, {(5, 3)}, 21, True, (8, 6))}<div style="position:absolute;left:0;right:0;top:60mm;height:52mm;background:linear-gradient(180deg,rgba(12,21,18,0),#0C1512)"></div>{page_wm()}
<div class="num">06</div>
<div class="in"><span class="lab">II БӨЛІМ · ӘДІС</span>
<h2>ЕГКН картасынан бос жер іздеу</h2>
<div class="lead">Бұл — кітаптың ең маңызды тарауы. Мұнда мен өз клиенттеріме жер тапқан әдісті қадам-қадаммен көрсетемін.</div></div></section>''')
    p.append(f'''<section class="pg b2">{page_wm()}<div class="in">
<h3>Бос жерді қайдан іздейміз?</h3>
<p>{TEXT_P[0]}</p>
<div class="law"><div class="t">ЖЕР КОДЕКСІ · 50-БАП</div>ЖҚШ үшін ауылдық жерде — <b>0,25 га</b>, суармалы жерде — <b>0,15 га</b> жеке меншікке тегін беріледі.</div>
<p>{TEXT_P[1]}</p>
<ul class="ck">{"".join(f"<li>{c}</li>" for c in CHECK)}</ul>
</div><div class="foot"><span>Кезексіз әрі тегін</span><span>© kz_jer</span><span>34</span></div></section>''')
    p.append(f'''<section class="pg r2">{page_wm()}<div class="in">
<h3>Жүктеп алыңыз ↓</h3><div class="sub">Батырманы басыңыз — Word үлгісі бірден ашылады.</div>
{resources('r2')}
<div class="acc">
<div class="site"><div class="t">ТЕГІН ДОСТУП</div><b>KZ JER</b><div class="field">Логин <span></span></div><div class="field">Пароль <span></span></div><a class="go" href="{LINKS['kzjer']}">Сайтқа кіру →</a></div>
<div class="site"><div class="t">ТЕГІН ДОСТУП</div><b>АРХИТЕКТОР</b><div class="field">Логин <span></span></div><div class="field">Пароль <span></span></div><a class="go" href="{LINKS['arch']}">Сайтқа кіру →</a></div>
</div>
<a class="wa" href="{LINKS['wa']}">Доступ алу үшін WhatsApp-қа жазыңыз →</a>
</div><div class="foot"><span>Кезексіз әрі тегін</span><span>© kz_jer</span><span>84</span></div></section>''')
    return V2_CSS, p


# ---------------------------------------------------------------- V3 БЕСТСЕЛЛЕР
V3_CSS = """
:root { --ink:#111; --yel:#FFD21F; --red:#E5332A; --bg:#FBFAF6; --g1:#7FA44A; --g2:#B9C96A; --g3:#D8B65A; --g4:#5E8B3E; }
body { font-family: "PT Serif"; color: var(--ink); }
.pg { background: var(--bg); }
.wm { color: rgba(0,0,0,.04); font-family: "Oswald"; }
.foot { font-family: "Oswald"; font-size: 7pt; letter-spacing: .16em; color: #888; }
.c3 .art { position: absolute; left: 0; right: 0; bottom: 0; height: 88mm; }
.c3 .kick { position: absolute; top: 11mm; left: 11mm; right: 11mm; font-family: "Oswald"; font-weight: 500; font-size: 12pt; letter-spacing: .04em; text-transform: uppercase; border-bottom: 2.2pt solid var(--ink); padding-bottom: 2mm; display: flex; justify-content: space-between; }
.c3 .kick em { font-style: normal; color: var(--red); }
.c3 h1 { position: absolute; top: 25mm; left: 10mm; right: 10mm; margin: 0; font-family: "Oswald"; font-weight: 700; font-size: 58pt; line-height: .9; text-transform: uppercase; letter-spacing: -.01em; }
.c3 h1 .y { display: inline-block; background: var(--yel); padding: 1.2mm 1.5mm 0; line-height: .86; transform: rotate(-2deg); }
.c3 .stick { position: absolute; right: 9mm; top: 98mm; width: 31mm; height: 31mm; background: var(--red); color: #fff; border-radius: 50%; display: flex; flex-direction: column; justify-content: center; align-items: center; transform: rotate(-12deg); font-family: "Oswald"; text-align: center; line-height: 1; box-shadow: 0 1.5mm 0 rgba(0,0,0,.15); }
.c3 .stick b { font-size: 14pt; }
.c3 .stick small { font-size: 7pt; letter-spacing: .08em; margin-top: 1mm; }
.c3 .who { position: absolute; left: 0; right: 0; bottom: 0; background: var(--ink); color: #fff; padding: 3.5mm 11mm; display: flex; justify-content: space-between; align-items: center; font-family: "Oswald"; }
.c3 .who b { font-size: 13pt; letter-spacing: .08em; }
.c3 .who small { font-size: 7pt; letter-spacing: .2em; color: var(--yel); }
.op3 .art { position: absolute; left: 0; right: 0; top: 0; height: 96mm; }
.op3 .in { top: 104mm; }
.op3 .num { position: absolute; left: 11mm; top: 80mm; background: var(--yel); font-family: "Oswald"; font-weight: 700; font-size: 40pt; line-height: 1; padding: 2mm 4mm; }
.op3 .lab { font-family: "Oswald"; font-size: 8pt; letter-spacing: .2em; color: var(--red); }
.op3 h2 { font-family: "Oswald"; font-weight: 700; font-size: 30pt; line-height: .95; text-transform: uppercase; margin: 2mm 0 4mm; }
.op3 .lead { font-size: 11.6pt; line-height: 1.5; font-style: italic; }
.b3 { font-size: 10.8pt; line-height: 1.56; }
.b3 h3 { font-family: "Oswald"; font-weight: 700; font-size: 17pt; text-transform: uppercase; line-height: 1; margin: 0 0 3mm; }
.b3 h3 span { background: var(--yel); padding: 0 1mm; }
.b3 .law { border-left: 3pt solid var(--red); background: #fff; padding: 3.5mm 4.5mm; margin: 3.5mm 0; font-family: "Golos Text"; font-size: 9.8pt; box-shadow: 0 .8mm 0 rgba(0,0,0,.06); }
.b3 .law .t { font-family: "Oswald"; font-size: 8pt; letter-spacing: .16em; color: var(--red); margin-bottom: 1mm; }
.b3 ul.ck { counter-reset: c; font-family: "Golos Text"; }
.b3 ul.ck li { border-bottom: .8pt solid #E6E2D6; font-size: 9.8pt; }
.b3 ul.ck li::before { counter-increment: c; content: counter(c); position: absolute; left: 0; top: 1.2mm; font-family: "Oswald"; font-weight: 700; font-size: 12pt; color: var(--red); }
.r3 { font-family: "Golos Text"; }
.r3 h3 { font-family: "Oswald"; font-weight: 700; font-size: 24pt; text-transform: uppercase; line-height: 1; margin: 0 0 2mm; }
.r3 h3 span { background: var(--yel); padding: 0 1.5mm; }
.r3 .sub { font-size: 9.4pt; margin-bottom: 4mm; }
.r3 .btn { border: 1.4pt solid var(--ink); background: #fff; box-shadow: 1.2mm 1.2mm 0 var(--ink); margin-bottom: 3.4mm; }
.r3 .btn .ic { background: #2B5797; color: #fff; font-family: "Oswald"; font-size: 8pt; }
.r3 .btn .t b { font-family: "Oswald"; font-weight: 500; font-size: 11pt; letter-spacing: .02em; }
.r3 .acc { background: var(--yel); padding: 4mm; margin-top: 4.5mm; display: flex; gap: 3mm; }
.r3 .site { flex: 1; }
.r3 .site b { font-family: "Oswald"; font-size: 13pt; display: block; }
.r3 .go { display: inline-block; margin-top: 2mm; background: var(--ink); color: var(--yel); font-family: "Oswald"; font-size: 9pt; padding: 1.4mm 3mm; }
.r3 .wa { display: block; margin-top: 3.4mm; background: var(--red); color: #fff; text-align: center; font-family: "Oswald"; font-size: 11pt; letter-spacing: .06em; padding: 2.8mm; }
"""


def fields_art(w, h, seed, hi, top_fade=False):
    random.seed(seed)
    cols = ["#7FA44A", "#B9C96A", "#D8B65A", "#5E8B3E", "#9DB85A", "#C9A55A", "#6F9A45", "#E2CF8A"]
    out = [f'<svg class="art" viewBox="0 0 {w} {h}" preserveAspectRatio="xMidYMid slice"><rect width="{w}" height="{h}" fill="#8BAA55"/>',
           f'<g transform="rotate(-14 {w/2} {h/2})">']
    polys = rnd_parcels(seed, w * 1.6, h * 1.8, 7, 6, 14)
    for i, j, pp in polys:
        pp2 = [(x - w * .3, y - h * .4) for x, y in pp]
        c = random.choice(cols)
        out.append(f'<polygon points="{pts(pp2)}" fill="{c}" stroke="#F3EBCF" stroke-width="2.5"/>')
        # furrows
        xs = [x for x, _ in pp2]; ys = [y for _, y in pp2]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        k = y0 + 6
        clip = f"c{i}_{j}"
        out.append(f'<clipPath id="{clip}"><polygon points="{pts(pp2)}"/></clipPath><g clip-path="url(#{clip})" stroke="#000" stroke-opacity=".07" stroke-width="1.2">')
        while k < y1:
            out.append(f'<path d="M{x0} {k:.1f} H{x1}"/>'); k += 5
        out.append('</g>')
    for i, j, pp in polys:
        if (i, j) == hi:
            pp2 = [(x - w * .3, y - h * .4) for x, y in pp]
            out.append(f'<polygon points="{pts(pp2)}" fill="#FFD21F" fill-opacity=".35" stroke="#E5332A" stroke-width="4" stroke-dasharray="10 6"/>')
            cx = sum(x for x, _ in pp2) / 4; cy = sum(y for _, y in pp2) / 4
            hx, hy = cx, cy
    out.append('</g>')
    # road
    out.append(f'<path d="M-10 {h*.75} C{w*.3} {h*.62} {w*.6} {h*.86} {w+10} {h*.7}" stroke="#D9D2BE" stroke-width="9" fill="none"/>')
    out.append('</svg>')
    return "".join(out)


def v3():
    p = []
    p.append(f'''<section class="pg c3">{fields_art(420, 250, 8, (3, 3))}{page_wm()}
<div class="kick"><span>Мемлекеттен <em>өзіңе тиесілі</em></span><span>KZ_JER</span></div>
<h1>Жеріңді<br>кезексіз<br>әрі <span class="y">тегін</span><br>ал</h1>
<div class="stick"><b>25 СОТЫҚ</b><small>ЗАҢ БОЙЫНША<br>ТЕГІН</small></div>
<div style="position:absolute;left:62mm;top:150mm;font-family:Oswald;font-weight:700;font-size:10pt;color:#fff;background:#E5332A;padding:1mm 2.4mm;transform:rotate(-14deg)">СЕНІҢ ЖЕРІҢ</div>
<div class="who"><b>ДОСЫМ ДАУЫСБЕК</b><small>ЖЕР ЭКСПЕРТІ</small></div>
</section>''')
    p.append(f'''<section class="pg op3">{fields_art(420, 270, 15, (2, 3))}{page_wm()}
<div class="num">06</div>
<div class="in"><div class="lab">II БӨЛІМ · ӘДІС</div>
<h2>ЕГКН картасынан бос жер іздеу</h2>
<div class="lead">Бұл — кітаптың ең маңызды тарауы. Мұнда мен өз клиенттеріме жер тапқан әдісті қадам-қадаммен көрсетемін.</div></div></section>''')
    p.append(f'''<section class="pg b3">{page_wm()}<div class="in">
<h3><span>Бос жерді</span> қайдан іздейміз?</h3>
<p>{TEXT_P[0]}</p>
<div class="law"><div class="t">ЖЕР КОДЕКСІ · 50-БАП</div>ЖҚШ үшін ауылдық жерде — <b>0,25 га</b>, суармалы жерде — <b>0,15 га</b> жеке меншікке тегін беріледі.</div>
<p>{TEXT_P[1]}</p>
<ul class="ck">{"".join(f"<li>{c}</li>" for c in CHECK)}</ul>
</div><div class="foot"><span>Кезексіз әрі тегін</span><span>© kz_jer</span><span>34</span></div></section>''')
    p.append(f'''<section class="pg r3">{page_wm()}<div class="in">
<h3><span>Жүктеп</span> алыңыз</h3><div class="sub">Батырманы басыңыз — Word үлгісі бірден ашылады.</div>
{resources('r3')}
<div class="acc">
<div class="site"><b>KZ JER</b><div class="field">Логин <span></span></div><div class="field">Пароль <span></span></div><a class="go" href="{LINKS['kzjer']}">КІРУ →</a></div>
<div class="site"><b>АРХИТЕКТОР</b><div class="field">Логин <span></span></div><div class="field">Пароль <span></span></div><a class="go" href="{LINKS['arch']}">КІРУ →</a></div>
</div>
<a class="wa" href="{LINKS['wa']}">ДОСТУП АЛУ — WHATSAPP →</a>
</div><div class="foot"><span>Кезексіз әрі тегін</span><span>© kz_jer</span><span>84</span></div></section>''')
    return V3_CSS, p


for name, fn in [("v1-dala", v1), ("v2-kadastr", v2), ("v3-bestseller", v3)]:
    css, pages = fn()
    html = f'<!DOCTYPE html><html lang="kk"><head><meta charset="utf-8">{FONT_LINKS}<style>{BASE}{css}</style></head><body>{"".join(pages)}</body></html>'
    (ROOT / f"{name}.html").write_text(html, encoding="utf-8")
    print("wrote", name)
