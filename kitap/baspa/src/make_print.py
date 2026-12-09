"""Build book-print.html from book2.html: print stylesheet + QR codes instead of web buttons."""
import base64, io, re
from pathlib import Path
import segno

ROOT = Path(__file__).parent
WA = "https://wa.me/77014425616"
WA_TEXT = "+7 (701) 442-56-16"


def qr(url):
    buf = io.BytesIO()
    segno.make(url, error="m").save(buf, kind="svg", border=0, dark="#000", light="#fff", scale=4, xmldecl=False)
    return "data:image/svg+xml;base64," + base64.b64encode(buf.getvalue()).decode()


html = (ROOT / "book2.html").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="book2.css">',
                    '<link rel="stylesheet" href="book2.css"><link rel="stylesheet" href="print.css">')

# site access cards: QR in place of the "Сайтқа кіру" button
def go(m):
    return f'<div class="qrbox"><img class="qr" src="{qr(m.group(1))}" alt=""><span>Сканерлеңіз</span></div>'
html, n_go = re.subn(r'<a class="go" href="([^"]+)">[^<]*</a>', go, html)

# WhatsApp buttons: QR + number
wa_block = (f'<div class="waqr"><img class="qr" src="{qr(WA)}" alt="">'
            f'<div><b>WhatsApp: {WA_TEXT}</b><small>Телефон камерасымен сканерлеп, бірден жазыңыз</small></div></div>')
html, n_wa = re.subn(r'<a class="wa" href="[^"]+">[^<]*</a>', wa_block, html)

# Word download buttons: 2x2 grid of QR cards
def btn(m):
    url, ic, title, small = m.group(1), m.group(2), m.group(3), m.group(4)
    return (f'<div class="dlqr"><img class="qr" src="{qr(url)}" alt=""><div><span class="ic">{ic}</span>'
            f'<b>{title}</b><small>{small}</small></div></div>')
html, n_btn = re.subn(r'<a class="btn" href="([^"]+)"><span class="ic">([^<]*)</span><span class="t"><b>([^<]*)</b><small>([^<]*)</small></span><span class="ar">[^<]*</span></a>', btn, html)
html = re.sub(r'((?:<div class="dlqr">.*?</div></div>){4})', r'<div class="dlgrid">\1</div>', html, count=1, flags=re.S)
# appendix download buttons point to the QR page
html = re.sub(r'(<a class="dl" href="[^"]+">↓ [^—<]*— )Word үлгісін жүктеу', r'\1Word үлгісі: 4-беттегі QR-кодпен жүктеңіз', html)
print("qr: word", n_btn)

# site link on the closing page: QR card
SITE = "https://kzjer.netlify.app"
site_block = (f'<div class="waqr"><img class="qr" src="{qr(SITE)}" alt="">'
              f'<div><b>Сайт: kzjer.netlify.app</b><small>Кітап, бағалар және кеңес туралы</small></div></div>')
html, n_site = re.subn(r'<a class="sitebtn" href="[^"]+">[^<]*</a>', site_block, html)
print("qr: site", n_site)

# printed paper cannot be clicked: explain how to get the Word files
html = html.replace("Батырманы басыңыз — Word үлгісі бірден ашылады. Толтырып, басып шығарасыз.",
                    "QR-кодты телефон камерасымен сканерлеңіз — Word үлгісі бірден жүктеледі. Толтырып, басып шығарасыз.")
(ROOT / "book-print.html").write_text(html, encoding="utf-8")
print("qr: sites", n_go, "whatsapp", n_wa)
