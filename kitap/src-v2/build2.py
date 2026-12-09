"""Full book in design variant 2 («Кадастр»)."""
import math, random, re, pathlib
from data import CH, PARTS, ROMAN, md, ROOT

# ---- links: replace with the real ones when the author sends them ----
LINKS = {
    "zhqsh": "https://docs.google.com/document/d/1Obm-1Vu2pFxh8e7AQLPgvyJGgAp326wo/export?format=docx",
    "bagban": "https://docs.google.com/document/d/1tW990_IXJPcAjTAyNmUY03RzX7Ls4rgf/export?format=docx",
    "sayazhay": "https://docs.google.com/document/d/1t5odkKAlr-oCFP_aQjC23gOdG58A3p1Y/export?format=docx",
    "shagym": "https://docs.google.com/document/d/1FmsaoGbaF_qzP6HZx6oMtOSLie2WLINw/export?format=docx",
    "kzjer": "https://kz-jer-land-scout.dosym-sakybelov.chatgpt.site",
    "arch": "https://architektorr-kz.dosym-sakybelov.chatgpt.site",
    "wa": "https://wa.me/77014425616",
    "site": "https://kzjer.netlify.app",
}
WA_TEXT = "+7 (701) 442-56-16"

LIME, BG = "#C8F031", "#0C1512"


def rnd_parcels(seed, w, h, cols, rows, jitter):
    random.seed(seed)
    xs = [[i * w / cols + (random.uniform(-jitter, jitter) if 0 < i < cols else 0) for i in range(cols + 1)] for _ in range(rows + 1)]
    ys = [[j * h / rows + (random.uniform(-jitter, jitter) if 0 < j < rows else 0) for i in range(cols + 1)] for j in range(rows + 1)]
    return [(i, j, [(xs[j][i], ys[j][i]), (xs[j][i + 1], ys[j][i + 1]), (xs[j + 1][i + 1], ys[j + 1][i + 1]), (xs[j + 1][i], ys[j + 1][i])])
            for j in range(rows) for i in range(cols)]


def pts(p):
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in p)


def cmap(w, h, hi, seed, dense, cls="map", labels=True, roads=True, built_p=.7):
    cols, rows = dense
    polys = rnd_parcels(seed, w, h, cols, rows, w / cols * .22)
    o = [f'<svg class="{cls}" viewBox="0 0 {w} {h}" preserveAspectRatio="xMidYMid slice">']
    if roads:
        random.seed(seed * 7)
        a, b = random.uniform(.3, .55), random.uniform(.3, .6)
        o.append(f'<g stroke="#1C2B26" stroke-width="7"><path d="M0 {h*a:.0f} L{w} {h*(a-.04):.0f}"/><path d="M{w*b:.0f} 0 L{w*(b+.04):.0f} {h}"/></g>')
    random.seed(seed)
    for i, j, pp in polys:
        if (i, j) in hi:
            continue
        built = random.random() < built_p
        o.append(f'<polygon points="{pts(pp)}" fill="{"#16241F" if built else "none"}" stroke="#2C423A" stroke-width=".8"/>')
        if built and random.random() < .5:
            cx = sum(x for x, _ in pp) / 4; cy = sum(y for _, y in pp) / 4
            o.append(f'<rect x="{cx-5:.1f}" y="{cy-4:.1f}" width="10" height="8" fill="#22352E"/>')
    for i, j, pp in polys:
        if (i, j) in hi:
            cx = sum(x for x, _ in pp) / 4; cy = sum(y for _, y in pp) / 4
            o.append(f'<polygon points="{pts(pp)}" fill="{LIME}" fill-opacity=".22" stroke="{LIME}" stroke-width="2" stroke-dasharray="5 3"/>'
                     f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="16" fill="none" stroke="{LIME}" stroke-opacity=".5"/>'
                     f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="28" fill="none" stroke="{LIME}" stroke-opacity=".25"/>'
                     f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="3.4" fill="{LIME}"/>')
    if labels:
        random.seed(seed + 1)
        for i, j, pp in polys[::7]:
            cx = sum(x for x, _ in pp) / 4; cy = sum(y for _, y in pp) / 4
            o.append(f'<text x="{cx:.1f}" y="{cy+12:.1f}" font-family="Onest" font-size="5.5" fill="#3E5A50" text-anchor="middle">03-045-{random.randint(100,999)}</text>')
    o.append('</svg>')
    return "".join(o)


def link_btn(key, ic, title, sub):
    return (f'<a class="btn" href="{LINKS[key]}"><span class="ic">{ic}</span>'
            f'<span class="t"><b>{title}</b><small>{sub}</small></span><span class="ar">↓</span></a>')


DOWNLOADS = "".join([
    link_btn("zhqsh", "ЖҚШ", "Жеке қосалқы шаруашылыққа өтініш", "Word · 0,25 га"),
    link_btn("bagban", "БАҒ", "Бағбандыққа өтініш", "Word · 0,12 га"),
    link_btn("sayazhay", "САЯ", "Саяжай құрылысына өтініш", "Word · 0,12 га"),
    link_btn("shagym", "ШАҒ", "Бас тартуға шағым", "Word · ӘРПК 91-бап"),
])


def site_card(name, key):
    return (f'<div class="site"><div class="t">Тегін доступ</div><b>{name}</b>'
            f'<div class="field">Логин <span></span></div><div class="field">Пароль <span></span></div>'
            f'<a class="go" href="{LINKS[key]}">Сайтқа кіру →</a></div>')


ACCESS = (f'<div class="acc">{site_card("KZ JER", "kzjer")}{site_card("АРХИТЕКТОР", "arch")}</div>'
          f'<a class="wa" href="{LINKS["wa"]}">Доступ алу үшін WhatsApp-қа жазыңыз →</a>')

# ------------------------------------------------------------------ pages
COVER = f'''<section class="cover">{cmap(420, 600, {(4, 7)}, 11, (9, 12))}
<div class="shade"></div>
<div class="top"><span>KZ_JER</span><span>ЖЕР ЭКСПЕРТІНІҢ НҰСҚАУЛЫҒЫ</span></div>
<h1><small>Мемлекеттен өзіңе тиесілі</small>Жеріңді <span class="l">кезексіз</span> әрі <span class="l">тегін</span> ал</h1>
<div class="tag">БОС · 0,25 ГА</div>
<div class="chips"><span>ЕГКН</span><span>СЫЗБА</span><span>3D</span><span>ӨТІНІШ</span></div>
<div class="who"><div><small>АВТОР</small><b>ДОСЫМ ДАУЫСБЕК</b></div><div class="s">2026</div></div>
</section>'''

COPYRIGHT = '''<section class="front"><div class="copyright">
<div class="t">Мемлекеттен өзіңе тиесілі жеріңді кезексіз әрі тегін ал</div>
<p>Жер экспертінің нұсқаулығы. Электронды басылым, 2026.</p>
<div class="c">© Досым Дауысбек, 2026 · kz_jer</div>
<p>Барлық құқықтар қорғалған. Бұл кітапты немесе оның кез келген бөлігін автордың жазбаша рұқсатынсыз көшіруге, таратуға, сатуға және жариялауға тыйым салынады.</p>
<p>Кітаптағы ақпарат Қазақстан Республикасының Жер кодексіне, Әкімшілік рәсімдік-процестік кодексіне және мемлекеттік органдардың ресми түсіндірмелеріне негізделген. Заңнама өзгеруі мүмкін, сондықтан маңызды шешім қабылдар алдында нормалардың қолданыстағы редакциясын adilet.zan.kz сайтынан тексеріңіз. Кітап жеке заң кеңесінің орнын баспайды.</p>
</div></section>'''


def toc_html():
    rows = ['<div class="row"><span class="n"></span><span class="t">Бонус: үлгілер мен сайттар</span><span class="d"></span><a href="#res"></a></div>',
            '<div class="row"><span class="n"></span><span class="t">Алғы сөз</span><span class="d"></span><a href="#preface"></a></div>']
    for i, c in enumerate(CH):
        n = i + 1
        if n in PARTS:
            r, _, title = PARTS[n]
            rows.append(f'<div class="part">{r} · {title}</div>')
        k = " key" if c.get("key") else ""
        rows.append(f'<div class="row{k}"><span class="n">{n:02d}</span><span class="t">{c["t"]}</span><span class="d"></span><a href="#ch{n}"></a></div>')
    rows.append('<div class="part">Қосымшалар</div>')
    for aid, l, t in [("app-a", "А", "Өтініш үлгілері"), ("app-ae", "Ә", "Шағым үлгісі"), ("app-b", "Б", "Жерді он қадаммен алу"), ("app-v", "В", "Пайдалы сілтемелер мен терминдер")]:
        rows.append(f'<div class="row"><span class="n">{l}</span><span class="t">{t}</span><span class="d"></span><a href="#{aid}"></a></div>')
    return f'<section class="front toc"><h1>Мазмұны</h1>{"".join(rows)}</section>'


PREFACE = f'''<section class="preface" id="preface"><div class="lab">Автордан</div><h1>Алғы сөз</h1>{md(ROOT/"ch"/"00-preface.md")}
<div class="sign">Досым Дауысбек<span>Жер эксперті · kz_jer</span></div></section>'''

RESOURCES = f'''<section class="res front" id="res"><div class="lab">Бонус</div><h1>Жүктеп алыңыз ↓</h1>
<p class="sub">Батырманы басыңыз — Word үлгісі бірден ашылады. Толтырып, басып шығарасыз.</p>
{DOWNLOADS}
<div class="h2">Жеке құралдарға кіру</div>
{ACCESS}</section>'''


def part_html(start):
    r, lab, title = PARTS[start]
    ends = sorted(PARTS) + [len(CH) + 1]
    end = ends[ends.index(start) + 1]
    rows = "".join(f'<div><span>{k:02d}</span>{CH[k-1]["t"]}</div>' for k in range(start, end))
    random.seed(start)
    hi = {(random.randint(2, 6), random.randint(3, 8))}
    return f'''<section class="partpage">{cmap(420, 600, hi, 40 + start, (8, 11), labels=False)}<div class="shade"></div>
<div class="roman">{r}</div><div class="lab">{lab}</div><h1>{title}</h1><div class="list">{rows}</div></section>'''


def chapter_html(i, c):
    n = i + 1
    random.seed(n * 3)
    hi = {(random.randint(1, 6), random.randint(1, 3))}
    learn = "".join(f"<li>{x}</li>" for x in c["learn"])
    key = " · Басты тарау" if c.get("key") else ""
    part = ""
    for s in sorted(PARTS):
        if s <= n:
            part = PARTS[s][1]
    out = f'''<section class="chapter" id="ch{n}">
<div class="chhead">
<div class="plate">{cmap(440, 200, hi, 100 + n, (8, 4))}<div class="fade"></div></div>
<div class="num">{n:02d}</div>
<div class="lab">{part}{key}</div>
<span class="chno">{n:02d} · тарау</span>
<h1>{c["t"]}</h1><span class="chtitle">{c["t"]}</span>
<p class="lead">{c["lead"]}</p>
<div class="learn"><div class="cap">Бұл тараудан білесіз</div><ol>{learn}</ol></div>
</div>
{md(ROOT / "ch" / f"{n:02d}.md")}'''
    if c["sum"]:
        items = "".join(f'<div class="it"><span>{k+1:02d}</span><div>{s}</div></div>' for k, s in enumerate(c["sum"]))
        nxt = CH[n]["t"] if n < len(CH) else ""
        out += f'''<div class="summary"><div class="cap">{n:02d} · Есте сақтаңыз</div>{items}
<div class="next"><span>Келесі тарау →</span><b>{nxt}</b></div></div>'''
    return out + "</section>"


CLOSING = f'''<section class="closing">{cmap(420, 600, {(3, 8)}, 77, (8, 11), labels=False)}<div class="shade"></div>
<div class="box"><div class="lab">Қорытынды</div><div class="h">Сіздің жеріңіз сізді <span>күтіп тұр</span></div>
<p>Енді сіз заңды да, әдісті де білесіз. Бос жерді қалай табуды, оны қалай тексеруді, өтінішті қалай жазуды және бас тартса не істеу керектігін білесіз.</p>
<p>Ең бастысы — бүгін бастау. Кадастр картасын ашып, бірінші ауылыңызды таңдаңыз.</p>
<p>Сұрақтарыңыз болса немесе толық сүйемелдеу керек болса, маған хабарласыңыз.</p>
<a class="wa" href="{LINKS["wa"]}">WhatsApp-қа жазу →</a>
<a class="sitebtn" href="{LINKS["site"]}">Сайт: kzjer.netlify.app →</a>
<div class="name">ДОСЫМ ДАУЫСБЕК</div><div class="role">Жер эксперті · kz_jer</div></div></section>'''


def appendix():
    h = md(ROOT / "ch" / "99-appendix.md")
    dl = lambda k, t: f'<a class="dl" href="{LINKS[k]}">↓ {t} — Word үлгісін жүктеу</a>'
    for num, k, t in [("1", "zhqsh", "ЖҚШ"), ("2", "bagban", "Бағбандық"), ("3", "sayazhay", "Саяжай")]:
        h, cnt = re.subn(r"(<h3[^>]*>\s*А\.%s\.[^<]*</h3>)" % num, lambda m: m.group(1) + dl(k, t), h, count=1)
        assert cnt == 1, num
    h = h.replace('<div class="letter long">', dl("shagym", "Шағым") + '<div class="letter long">', 1)
    return h


def bonus_fix(html):
    # ch6 bonus: clickable site cards and WhatsApp
    return html.replace(f"<b>{WA_TEXT}</b>", f'<a class="inl" href="{LINKS["wa"]}"><b>{WA_TEXT}</b></a>').replace(
        '</ol>\n<div class="how">', f'</ol>{ACCESS}<div class="how">') if 'class="bonus"' in html else html


body = [COVER, COPYRIGHT, toc_html(), RESOURCES, PREFACE]
for i, c in enumerate(CH):
    if i + 1 in PARTS:
        body.append(part_html(i + 1))
    body.append(bonus_fix(chapter_html(i, c)))
body.append(appendix())
body.append(CLOSING)

F = []
for fam, ws in [("onest", ["400", "500", "600", "700", "800", "900"]), ("golos-text", ["400", "600"])]:
    for w in ws:
        for sub in ["cyrillic-ext", "cyrillic", "latin"]:
            F.append(f"{fam}/{sub}-{w}")
fonts = "".join(f'<link rel="stylesheet" href="node_modules/@fontsource/{f}.css">' for f in F)
doc = f'''<!DOCTYPE html><html lang="kk"><head><meta charset="utf-8"><title>Мемлекеттен өзіңе тиесілі жеріңді кезексіз әрі тегін ал</title>
{fonts}<link rel="stylesheet" href="book2.css">
<script>window.PagedConfig = {{ auto: true, after: () => {{ window.__pagedDone = true; }} }};</script>
<script src="node_modules/pagedjs/dist/paged.polyfill.js"></script>
</head><body>{"".join(body)}</body></html>'''
(ROOT / "book2.html").write_text(doc, encoding="utf-8")
print("ok", len(doc))
