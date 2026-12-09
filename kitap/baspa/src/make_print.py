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

# printed paper cannot be clicked: explain how to get the Word files
html = html.replace("Батырманы басыңыз — Word үлгісі бірден ашылады. Толтырып, басып шығарасыз.",
                    "Word үлгілерін алу үшін осы беттегі QR арқылы WhatsApp-қа жазыңыз. Үлгілердің толық мәтіні кітаптың соңындағы қосымшаларда да берілген.")
(ROOT / "book-print.html").write_text(html, encoding="utf-8")
print("qr: sites", n_go, "whatsapp", n_wa)
