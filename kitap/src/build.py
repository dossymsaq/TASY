import subprocess, pathlib, html

ROOT = pathlib.Path(__file__).parent
G, D = "#A8834A", "#0F2A20"

CONTOURS = '''<g fill="none" stroke-width="1">
<path d="M-20 300 C60 250 150 280 220 240 C300 195 380 250 460 215 C520 190 560 200 600 185"/>
<path d="M-20 330 C70 285 150 312 225 272 C305 230 385 282 465 248 C525 224 565 232 600 220"/>
<path d="M-20 362 C75 320 155 344 230 305 C312 264 392 315 470 282 C530 258 570 266 600 255"/>
<path d="M-20 395 C80 355 160 377 236 340 C318 300 398 350 476 318 C536 294 574 302 600 292"/>
<path d="M-20 430 C85 392 166 412 242 377 C324 338 404 387 482 356 C540 333 578 340 600 330"/>
<path d="M-20 466 C90 430 172 449 248 415 C330 378 410 425 488 396 C545 374 582 380 600 372"/>
<path d="M-20 504 C95 470 178 488 254 455 C336 420 416 465 494 438 C550 418 586 423 600 416"/>
<path d="M-20 544 C100 512 184 528 260 497 C342 464 422 507 500 482 C555 464 590 468 600 462"/>
<path d="M300 420 C330 400 370 404 380 425 C390 448 350 462 322 455 C296 448 286 432 300 420Z"/>
<path d="M286 418 C322 388 382 394 396 426 C410 460 352 480 316 470 C280 460 266 436 286 418Z"/>
</g>'''

def plate(kind):
    vb = 'viewBox="0 0 440 200" preserveAspectRatio="xMidYMid slice"'
    if kind == "map":
        body = f'''<g fill="none" stroke="#C9BFA9" stroke-width="6"><path d="M-10 92 L450 82"/><path d="M150 -10 L144 210"/><path d="M318 -10 L326 210"/></g>
<g fill="none" stroke="{D}" stroke-opacity=".5" stroke-width=".7">
<rect x="20" y="14" width="56" height="34"/><rect x="76" y="14" width="56" height="34"/><rect x="20" y="48" width="56" height="28"/>
<rect x="166" y="12" width="48" height="34"/><rect x="214" y="12" width="48" height="34"/><rect x="262" y="12" width="44" height="34"/>
<rect x="20" y="104" width="56" height="36"/><rect x="76" y="104" width="56" height="36"/><rect x="166" y="102" width="48" height="36"/>
<rect x="262" y="102" width="44" height="36"/><rect x="166" y="138" width="48" height="32"/><rect x="340" y="12" width="56" height="38"/>
<rect x="340" y="104" width="56" height="40"/><rect x="20" y="162" width="56" height="34"/></g>
<rect x="214" y="102" width="48" height="36" fill="{G}" fill-opacity=".15" stroke="{G}" stroke-width="1.3"/>
<g stroke="{G}" stroke-width=".5"><path d="M220 138 L246 102"/><path d="M230 138 L256 102"/><path d="M240 138 L262 108"/><path d="M214 132 L236 102"/><path d="M250 138 L262 122"/></g>
<path d="M262 102 L290 74 L370 74" stroke="{G}" stroke-width=".6" fill="none"/><circle cx="262" cy="102" r="2" fill="{G}"/>'''
    elif kind == "contour":
        body = f'''<g transform="translate(-60 -250) scale(1)" stroke="{D}" stroke-opacity=".35">{CONTOURS}</g>
<g transform="translate(-200 -330)" stroke="{G}" stroke-opacity=".6">{CONTOURS}</g>
<circle cx="300" cy="96" r="2.4" fill="{G}"/><path d="M300 96 L340 60 L410 60" stroke="{G}" stroke-width=".6" fill="none"/>'''
    elif kind == "route":
        body = f'''<path d="M20 160 C90 150 110 90 170 100 C230 110 240 50 300 56 C360 62 380 30 420 24" fill="none" stroke="{D}" stroke-opacity=".5" stroke-width="1" stroke-dasharray="4 4"/>
<g fill="#EFEAE0" stroke="{G}" stroke-width="1.2"><circle cx="20" cy="160" r="6"/><circle cx="170" cy="100" r="6"/><circle cx="300" cy="56" r="6"/></g>
<g fill="{G}"><circle cx="20" cy="160" r="2"/><circle cx="170" cy="100" r="2"/><circle cx="300" cy="56" r="2"/></g>
<rect x="404" y="10" width="28" height="22" fill="{G}" fill-opacity=".18" stroke="{G}" stroke-width="1.2"/>
<g transform="translate(-120 -360)" stroke="{D}" stroke-opacity=".12">{CONTOURS}</g>'''
    elif kind == "doc":
        body = f'''<g transform="translate(150 20)"><rect x="16" y="10" width="110" height="150" fill="#fff" stroke="{D}" stroke-opacity=".35" stroke-width=".8"/>
<rect x="6" y="4" width="110" height="150" fill="#fff" stroke="{D}" stroke-opacity=".5" stroke-width=".8"/>
<g stroke="{D}" stroke-opacity=".25" stroke-width="1.2"><path d="M60 22 H104"/><path d="M60 30 H104"/><path d="M60 38 H104"/><path d="M40 56 H82"/><path d="M18 72 H104"/><path d="M18 80 H104"/><path d="M18 88 H104"/><path d="M18 96 H90"/><path d="M18 108 H104"/><path d="M18 116 H70"/></g>
<circle cx="88" cy="134" r="12" fill="none" stroke="{G}" stroke-width="1.2"/><circle cx="88" cy="134" r="8" fill="none" stroke="{G}" stroke-width=".6"/>
<path d="M22 136 C30 128 36 142 46 132" stroke="{D}" stroke-width=".9" fill="none"/></g>
<g transform="translate(-180 -340)" stroke="{G}" stroke-opacity=".25">{CONTOURS}</g>'''
    else:  # field
        body = f'''<path d="M0 120 C100 104 200 124 300 110 C360 102 400 108 440 104" fill="none" stroke="{D}" stroke-opacity=".45" stroke-width="1"/>
<g stroke="{D}" stroke-opacity=".18" stroke-width=".7"><path d="M0 140 L440 128"/><path d="M0 164 L440 150"/><path d="M0 192 L440 176"/><path d="M90 116 L60 200"/><path d="M200 118 L190 200"/><path d="M310 110 L330 200"/></g>
<path d="M200 118 L310 110 L318 132 L196 142Z" fill="{G}" fill-opacity=".15" stroke="{G}" stroke-width="1.2"/>
<g stroke="{G}" stroke-width="1.4"><path d="M200 118 V104"/><path d="M310 110 V96"/><path d="M318 132 V118"/><path d="M196 142 V128"/></g>
<circle cx="360" cy="50" r="18" fill="none" stroke="{G}" stroke-width=".8"/>'''
    return f'<svg {vb}>{body}</svg>'

PARTS = {
    1: ("I", "Бірінші бөлім", "Негізі: құқығыңды біл"),
    5: ("II", "Екінші бөлім", "Әдіс: жерді қадам-қадаммен алу"),
    11: ("III", "Үшінші бөлім", "Жер қолыңызда: келесі қадамдар"),
    14: ("IV", "Төртінші бөлім", "Тәжірибе"),
}

ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"]

CH = [
 dict(t="Жер — сіздің заңды құқығыңыз", m="contour",
      lead="Тегін жер — мемлекеттің рақымы емес. Бұл Конституция мен Жер кодексінде бекітілген құқық. Осы тарауда оның заңдық негізін, жер көлемін және «бір рет» ережесін түсінесіз.",
      learn=["Мемлекет неге жер береді", "Заңдық негіз және баптар", "Тегін жердің көлемі", "«Бір рет» ережесі"],
      sum=["Тегін жер — сіздің <b>заңды құқығыңыз</b>.", "Негізгі норма — <b>Жер кодексінің 50-бабы</b>.", "ЖТҚ — 10 сотық, <b>ЖҚШ — 25 сотық</b>, бағбандық пен саяжай — 12 сотық.", "Тегін жер <b>әр мақсатқа бір рет</b> беріледі. Сатып алған немесе мұраға алған жер бұл құқықты жоймайды."]),
 dict(t="Кезек жүйесі және одан тыс жол", m="map",
      lead="Көпшілік кезекке тұрып, жылдар бойы күтеді. Бірақ балама заңды жол бар: бос жерді өзіңіз тауып, нақты сол жерге өтініш беру.",
      learn=["Кезек неге баяу", "Бос жерді өзіңіз табу", "Бұл неге заңды", "Әдіс қай жерде жұмыс істейді"],
      sum=["Кезек баяу: сұраныс көп, дайын жер аз.", "Балама: кадастр картасынан <b>бос жерді өзіңіз табу</b>.", "<b>ЖҚШ мен бағбандыққа заңда кезек көзделмеген</b>.", "Әдіс <b>ауылдық жерде</b> ең жақсы нәтиже береді."]),
 dict(t="Жер түрлері: қайсысы сізге керек", m="doc",
      lead="Әр жердің нысаналы мақсаты бар, ол онда не істеуге болатынын анықтайды. Мақсатты дұрыс таңдау — өтініштің сәтті болуының алғашқы шарты.",
      learn=["ЖТҚ", "Жеке қосалқы шаруашылық", "Бағбандық және саяжай", "Шаруа қожалығы", "Салыстыру кестесі", "Қателеспеу жолдары"],
      sum=["Үй салуды көздейтіндер үшін ең тиімді таңдау — <b>ЖҚШ, үй іргесіндегі учаске</b>.", "Бағбандық пен саяжайдың ортақ нормасы — <b>12 сотық</b>.", "«Бау-бақша» емес, <b>«бағбандық»</b> деп жазыңыз.", "Шаруа қожалығы жерлері <b>жалға және конкурспен</b> беріледі."]),
 dict(t="Кімге болады, кімге болмайды", m="contour",
      lead="Тегін жер алу құқығы кімде бар, кімде жоқ, бұрын жер алған адам не істей алады. Тараудың соңында өзіңізді бес сұрақпен тексересіз.",
      learn=["Негізгі талаптар", "Кезек қай жерге керек", "Бұрын жер алғандар", "Тегін берілмейтін жерлер", "Отбасы мүшелері", "Өзін-өзі тексеру"],
      sum=["Тегін жерді <b>18 жастан асқан Қазақстан азаматы</b> ала алады.", "Бір адам әр мақсатқа бір-бірден, <b>барлығы үш телім</b> ала алады.", "ЖҚШ мен бағбандық <b>тұрғылықты жеріне қарамастан</b> беріледі.", "Аукцион тізіміндегі жерлер тегін берілмейді."]),
 dict(t="Дайындық", m="route",
      lead="Жер іздемес бұрын бір-екі күнді дайындыққа арнаңыз: құжаттар, ЭЦҚ және ең бастысы — дұрыс аймақты таңдау.",
      learn=["Құжаттар тізімі", "ЭЦҚ және eGov", "Аймақты таңдау", "«Алтын орта»", "Үш нұсқа ережесі", "Чек-лист"],
      sum=["Негізгі құжаттар: <b>жеке куәлік, өтініш, сызба</b>.", "<b>ЭЦҚ</b> үдерісті жеңілдетеді. Оны ешкімге бермеңіз.", "Ең тиімдісі — қаладан <b>20–60 шақырымдағы</b> ауыл.", "Әрқашан <b>үш ауылдан</b> тұратын тізім дайындаңыз."]),
 dict(t="ЕГКН картасынан бос жер іздеу", m="map", key=True,
      lead="Бұл — кітаптың ең маңызды тарауы. Мұнда мен клиенттеріме нақты жер тауып берген әдісімді бес қадаммен, тәжірибеде қалай істейтінімді көрсетемін.",
      learn=["Картаны ашу", "Бос жерді қайдан іздеу", "Скриншот пен кадастр нөмірлері", "АРХИТЕКТОР-да сызба", "Яндекс 3D арқылы тексеру", "Жиі қателер"],
      sum=["Жария кадастрлық карта <b>eGov арқылы</b> ашылады.", "Бос жерді <b>кадастры бар телімдердің жанынан</b>, ауыл шетінен іздеңіз.", "Скриншот алып, көрші телімдердің <b>кадастр нөмірлерін</b> жазыңыз.", "<b>АРХИТЕКТОР</b>-да сызба жасап, <b>Яндекс 3D</b> арқылы тексеріңіз."]),
 dict(t="Жерді өз көзіңізбен тексеру", m="field",
      lead="Ешбір карта жерге барып, өз көзіңізбен көргенді алмастыра алмайды. Бір күндік сапар айлап кететін әурешіліктен сақтайды.",
      learn=["Неге барып көру керек", "Тексеру чек-листі", "Тұрғындардан не сұрау", "Қауіп белгілері", "Бара алмасаңыз"],
      sum=["<b>Жерді көрмей тұрып, өтініш бермеңіз.</b>", "Чек-лист бойынша тексеріп, <b>күні көрсетілген фото</b> түсіріңіз.", "<b>Жергілікті тұрғындармен</b> сөйлесіңіз.", "Қауіп белгісін көрсеңіз, <b>басқа жер іздеңіз</b>."]),
 dict(t="Әкімге өтініш жазу", m="doc", key=True,
      lead="Өтініш — шешуші қадам. Ол нақты, толық және құқықтық болуы керек. Бұл тарауда өтініштің құрылымын, дайын үлгісін және тапсыру жолдарын көресіз.",
      learn=["Өтініш кімге жазылады", "Өтініштің құрылымы", "Дайын үлгі", "Үш мақсатты салыстыру", "Жиі қателер", "Тапсыру жолдары"],
      sum=["Әрқашан <b>50-баптың 2-тармағына</b> сілтеме жасаңыз.", "ЖҚШ — <b>ауыл әкіміне</b>, бағбандық пен саяжай — жердің орнына қарай.", "Нақты орынды, алаңды, мақсатты және <b>кадастр нөмірлерін</b> көрсетіңіз.", "Қолма-қол берсеңіз, <b>кіріс нөмірін</b> алыңыз."]),
 dict(t="Өтініш берілгеннен кейін", m="route",
      lead="Өтінішті тапсырған соң күтіп отыруға болмайды. Бұл кезеңде үдерісті түсініп, әкімдікпен дұрыс жұмыс істеп, мерзімдерді қадағалайсыз.",
      learn=["Өтініш қалай қаралады", "Қарау мерзімдері", "Әкімдікпен сөйлесу", "Үдерісті қадағалау", "Мерзімі өтсе"],
      sum=["Жол: <b>тіркеу → тексеру → комиссия → жоба → шешім</b>.", "Мерзімдер <b>ӘРПК-мен</b> реттеледі.", "<b>Ешкімге ақша бермеңіз.</b> Ақша сұраса — <b>1424</b>.", "Үдерісті жүйелі қадағалап, бәрін жазып отырыңыз."]),
 dict(t="Бас тартса не істеу керек", m="doc",
      lead="Бас тарту — соңғы нүкте емес. Себебін анықтап, заңсыз болса шағым беріп, өз қатеңіз болса түзетіп, қайта өтініш бересіз.",
      learn=["Бас тарту себептері", "Заңды және заңсыз бас тарту", "Шағым тәртібі", "Шағым үлгісі", "Прокуратура және сот", "Қайта өтініш"],
      sum=["Бас тарту <b>негізделген</b> болуы керек.", "«Кезекке тұрыңыз» деген жауап ЖҚШ мен бағбандыққа <b>заңға сай емес</b>.", "Шағым <b>ӘРПК-нің 91-бабы</b> бойынша, <b>20 жұмыс күнінде</b> қаралады.", "Шағыммен қатар <b>басқа жерге</b> де өтініш беріңіз."]),
 dict(t="Жерді рәсімдеу", m="map",
      lead="Комиссия оң қорытынды берді. Енді жерді заңды түрде өз атыңызға толық рәсімдеу керек: жоба, шешім, шекара, кадастр нөмірі және тіркеу.",
      learn=["Жерге орналастыру жобасы", "Әкімнің шешімі", "Шекараны белгілеу", "Кадастр нөмірі", "Мемлекеттік тіркеу", "Шығындар"],
      sum=["Шешім <b>комиссия қорытындысы мен жоба</b> негізінде шығады.", "Шешімдегі мәліметтерді <b>бірден тексеріңіз</b>.", "Құқықты <b>Мемлекеттік корпорация</b> арқылы тіркеңіз.", "<b>Жердің өзі тегін</b>, ал жерге орналастыру мен тіркеу ақылы болуы мүмкін."]),
 dict(t="Жерді жоғалтып алмау", m="contour",
      lead="Жер иесінің құқығымен бірге міндеті де бар. Жерді мақсатына сай пайдаланбасаңыз, одан айырылып қалуыңыз мүмкін. Бұл тарау сізді осыдан сақтайды.",
      learn=["Игеру міндеті", "Жерді алып қою жағдайлары", "Ескерту келсе", "Құрылысты бастау", "Қаржы табу жолдары", "Жерді сату"],
      sum=["Жерді <b>мақсатына сай</b> пайдаланыңыз.", "Құрылыс жері <b>3 жыл</b> бос тұрса, сот арқылы алынуы мүмкін (92-бап).", "Алдымен <b>жазбаша ескерту</b> беріледі (94-бап).", "Алған жылы <b>қоршау мен іргетасты</b> бастаңыз."]),
 dict(t="Алаяқтардан сақтаныңыз", m="field",
      lead="Тегін жер тақырыбы танымал болған сайын, оны пайдаланатын алаяқтар да көбейеді. Олардың схемаларын танып, сенімді маманды ажырата білу керек.",
      learn=["Жиі схемалар", "Алаяқтың белгілері", "Сенімді маман", "Алданып қалсаңыз"],
      sum=["<b>«Шешім үшін» ақша бермеңіз:</b> бұл пара.", "<b>ЭЦҚ мен парольді</b> ешкімге бермеңіз.", "Маман жалдасаңыз, <b>шарт жасасыңыз</b>.", "Алданып қалсаңыз: <b>102</b> және <b>1424</b>."]),
 dict(t="Нақты кейстер", m="field",
      lead="Теория тәжірибемен расталғанда ғана құнды. Бұл тарауда әдістің нақты адамдарға қалай нәтиже бергені көрсетілген.",
      learn=["Бірінші кейс", "Екінші кейс", "Үшінші кейс"], sum=None),
 dict(t="Жиі қойылатын сұрақтар", m="route",
      lead="Оқырмандар мен клиенттерден жиі келетін он сұрақ және оларға қысқа, нақты жауаптар.",
      learn=["Құқық туралы", "Кезек туралы", "Өтініш туралы", "Жерді пайдалану туралы"], sum=None),
]

def md(path):
    return subprocess.run(["pandoc", "-f", "markdown-auto_identifiers", "-t", "html", str(path)],
                          capture_output=True, text=True, check=True).stdout

def chapter_html(i, c):
    n = i + 1
    learn = "".join(f"<li>{x}</li>" for x in c["learn"])
    key = " · Басты тарау" if c.get("key") else ""
    out = f'''<section class="chapter" id="ch{n}">
<div class="chhead">
<div class="plate">{plate(c["m"])}</div>
<div class="num">{n:02d}</div>
<div class="lab cap">{ROMAN[n]} тарау{key}</div>
<span class="chno">{ROMAN[n]} тарау</span>
<h1>{c["t"]}</h1><span class="chtitle">{c["t"]}</span>
<p class="lead">{c["lead"]}</p>
<div class="learn"><div class="cap">Бұл тараудан білесіз</div><ol>{learn}</ol></div>
</div>
{md(ROOT / "ch" / f"{n:02d}.md")}'''
    if c["sum"]:
        items = "".join(f'<div class="it"><span>{ROMAN[k+1]}</span><div>{s}</div></div>' for k, s in enumerate(c["sum"]))
        nxt = CH[n]["t"] if n < len(CH) else ""
        out += f'''<div class="summary"><div class="cap">{ROMAN[n]} тараудың қорытындысы</div><div class="h">Есте сақтаңыз</div>{items}
<div class="next"><span class="cap">Келесі тарау · {ROMAN[n+1]}</span><span class="t">{nxt}</span></div></div>'''
    return out + "</section>"

def part_html(start):
    r, lab, title = PARTS[start]
    ends = sorted(PARTS) + [len(CH) + 1]
    end = ends[ends.index(start) + 1]
    rows = "".join(f'<div><span>{k:02d}</span>{CH[k-1]["t"]}</div>' for k in range(start, end))
    return f'''<section class="partpage"><svg class="topo" viewBox="0 0 560 794" preserveAspectRatio="xMidYMid slice"><g transform="translate(0 260)" stroke="#C9AA72" stroke-opacity=".13">{CONTOURS}</g></svg>
<div class="frame"></div><div class="roman">{r}</div><div class="lab cap">{lab}</div><h1>{title}</h1><div class="list">{rows}</div><div class="copy">© kz_jer</div></section>'''

def toc_html():
    rows = ['<div class="row"><span class="n"></span><span class="t">Алғы сөз</span><span class="d"></span><a href="#preface"></a></div>']
    for i, c in enumerate(CH):
        n = i + 1
        if n in PARTS:
            r, _, title = PARTS[n]
            rows.append(f'<div class="part cap">{r} · {title}</div>')
        k = " key" if c.get("key") else ""
        rows.append(f'<div class="row{k}"><span class="n">{n}</span><span class="t">{c["t"]}</span><span class="d"></span><a href="#ch{n}"></a></div>')
    rows.append('<div class="part cap">Қосымшалар</div>')
    for aid, l, t in [("app-a", "А", "Өтініш үлгілері"), ("app-ae", "Ә", "Шағым үлгісі"), ("app-b", "Б", "Жерді он қадаммен алу"), ("app-v", "В", "Пайдалы сілтемелер мен терминдер")]:
        rows.append(f'<div class="row"><span class="n">{l}</span><span class="t">{t}</span><span class="d"></span><a href="#{aid}"></a></div>')
    return f'<section class="front toc"><h1>Мазмұны</h1><div class="lede cap">Төрт бөлім · он бес тарау</div>{"".join(rows)}</section>'

COVER = f'''<section class="cover">
<svg class="topo" viewBox="0 0 560 492" preserveAspectRatio="xMidYMax slice">
<g transform="translate(0 -40)" stroke="#C9AA72" stroke-opacity=".22">{CONTOURS}</g>
<g fill="none" stroke="#C9AA72" stroke-width=".9" stroke-opacity=".45">
<path d="M150 320 L250 300 L268 362 L166 384Z"/><path d="M250 300 L352 282 L372 344 L268 362Z"/><path d="M352 282 L446 266 L470 326 L372 344Z"/>
<path d="M166 384 L268 362 L288 428 L184 452Z"/><path d="M372 344 L470 326 L494 392 L392 410Z"/></g>
<path d="M268 362 L372 344 L392 410 L288 428Z" fill="#C9AA72" fill-opacity=".16" stroke="#C9AA72" stroke-width="1.4"/>
<g stroke="#C9AA72" stroke-width=".6" stroke-opacity=".7"><path d="M278 372 L300 425"/><path d="M296 368 L318 421"/><path d="M314 365 L336 418"/><path d="M332 362 L354 415"/><path d="M350 359 L372 412"/><path d="M366 356 L384 400"/></g>
<circle cx="330" cy="386" r="3" fill="#C9AA72"/></svg>
<div class="frame"></div>
<div class="kick cap">Жер экспертінің нұсқаулығы</div>
<svg class="orn" viewBox="0 0 120 10"><path d="M0 5 L50 5 M70 5 L120 5" stroke="#C9AA72" stroke-width=".8"/><path d="M60 1 L64 5 L60 9 L56 5Z" fill="none" stroke="#C9AA72" stroke-width=".8"/></svg>
<h1>Мемлекеттен өзіңе тиесілі жеріңді <i>кезексіз</i> әрі <i>тегін</i> ал</h1>
<div class="sub">Бос жерді табудан бастап құқықты тіркегенге дейін: тәжірибеде сыналған әдіс, дайын өтініш үлгілері және заң нормалары</div>
<div class="bonusline cap">KZ JER · АРХИТЕКТОР — құралдарына қолжетімділікпен</div>
<div class="bottom"><div class="rule"></div><div class="author">ДОСЫМ ДАУЫСБЕК</div><div class="role cap">Жер эксперті</div></div>
<div class="copy">© kz_jer</div>
</section>'''

COPYRIGHT = '''<section class="front"><div class="copyright">
<div class="t">Мемлекеттен өзіңе тиесілі жеріңді кезексіз әрі тегін ал</div>
<p>Жер экспертінің нұсқаулығы. Электронды басылым, 2026.</p>
<div class="c">© Досым Дауысбек, 2026 · kz_jer</div>
<p>Барлық құқықтар қорғалған. Бұл кітапты немесе оның кез келген бөлігін автордың жазбаша рұқсатынсыз көшіруге, таратуға, сатуға және жариялауға тыйым салынады.</p>
<p>Кітаптағы ақпарат Қазақстан Республикасының Жер кодексіне, Әкімшілік рәсімдік-процестік кодексіне және мемлекеттік органдардың ресми түсіндірмелеріне негізделген. Заңнама өзгеруі мүмкін, сондықтан маңызды шешім қабылдар алдында нормалардың қолданыстағы редакциясын adilet.zan.kz сайтынан тексеріңіз. Кітап жеке заң кеңесінің орнын баспайды.</p>
</div></section>'''

PREFACE = f'''<section class="preface" id="preface"><h1>Алғы сөз</h1><div class="cap l">Автордан</div>{md(ROOT/"ch"/"00-preface.md")}
<div class="sign">Досым Дауысбек<span class="cap">Жер эксперті · kz_jer</span></div></section>'''

CLOSING = f'''<section class="closing"><svg class="topo" viewBox="0 0 560 420" preserveAspectRatio="xMidYMax slice"><g transform="translate(0 -140)" stroke="#C9AA72" stroke-opacity=".16">{CONTOURS}</g></svg>
<div class="frame"></div>
<div class="box"><div class="cap">Қорытынды</div><div class="h">Сіздің жеріңіз сізді күтіп тұр</div>
<p>Енді сіз заңды да, әдісті де білесіз. Бос жерді қалай табуды, оны қалай тексеруді, өтінішті қалай жазуды және бас тартса не істеу керектігін білесіз.</p>
<p>Ең бастысы — бүгін бастау. Кадастр картасын ашып, бірінші ауылыңызды таңдаңыз.</p>
<p>Сұрақтарыңыз болса немесе толық сүйемелдеу керек болса, маған хабарласыңыз.</p>
<div class="name">ДОСЫМ ДАУЫСБЕК</div><div class="cap" style="margin-top:1mm">Жер эксперті · kz_jer</div></div>
<div class="copy">© kz_jer</div></section>'''

body = [COVER, COPYRIGHT, toc_html(), PREFACE]
for i, c in enumerate(CH):
    if i + 1 in PARTS:
        body.append(part_html(i + 1))
    body.append(chapter_html(i, c))
body.append(md(ROOT / "ch" / "99-appendix.md"))
body.append(CLOSING)

fonts = "".join(f'<link rel="stylesheet" href="node_modules/@fontsource/{f}.css">' for f in
                ["cormorant-garamond/300", "cormorant-garamond/500", "cormorant-garamond/600", "cormorant-garamond/600-italic",
                 "pt-serif/400", "pt-serif/400-italic", "pt-serif/700", "pt-serif/700-italic"])
doc = f'''<!DOCTYPE html><html lang="kk"><head><meta charset="utf-8"><title>Мемлекеттен өзіңе тиесілі жеріңді кезексіз әрі тегін ал</title>
{fonts}<link rel="stylesheet" href="book.css">
<script>window.PagedConfig = {{ auto: true, after: () => {{ window.__pagedDone = true; }} }};</script>
<script src="node_modules/pagedjs/dist/paged.polyfill.js"></script>
</head><body>{"".join(body)}</body></html>'''
(ROOT / "book.html").write_text(doc, encoding="utf-8")
print("ok", len(doc))
