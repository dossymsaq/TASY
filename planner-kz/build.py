"""Қазақша планерлер генераторы: python3 build.py  ->  dist/*.xlsx
Екі өтім: LibreOffice формулаларды есептейді, нәтижесі файлға кэш болып жазылады."""
import datetime as dt, random, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import openpyxl, xlsxwriter
from xlsxwriter.utility import xl_rowcol_to_cell as rc, xl_col_to_name as cn, xl_cell_to_rowcol as cr

YEAR = 2027
MONTHS = ["Қаңтар", "Ақпан", "Наурыз", "Сәуір", "Мамыр", "Маусым", "Шілде", "Тамыз", "Қыркүйек", "Қазан", "Қараша", "Желтоқсан"]
THEMES = {
    "tusti": dict(c=["#B9DFDC", "#F7DDA9", "#F4C6BA", "#D8D0EC", "#CFE3BE", "#C9DDF2"], good="#5DB5A4", low="#EFA392"),
    "beige": dict(c=["#DCC9B6", "#EADCCB", "#D9CFC7", "#E8D2C2", "#E3DED3", "#D2C4B2"], good="#9DB08A", low="#D3A58F"),
}
SCRIPT = ("function belgi(){SpreadsheetApp.getActive().getSheets().forEach(h=>{const r=h.getDataRange(),v=r.getValues(),f=r.getFormulas(),a=[],t=[];"
          "v.forEach((w,i)=>w.forEach((x,j)=>{if(typeof x===`boolean`&&!f[i][j]){const c=h.getRange(i+1,j+1).getA1Notation();a.push(c);if(x)t.push(c)}}));"
          "if(a.length)h.getRangeList(a).insertCheckboxes();if(t.length)h.getRangeList(t).check()})}")


def tint(color, k=.5):
    return "#" + "".join(f"{round(int(color[i:i+2],16)*(1-k)+255*k):02X}" for i in (1, 3, 5))


class Book:
    """cache: есептелген мәндер; static: тек алдын ала көрсету суреті үшін."""
    def __init__(self, path, theme, cache=None, static=False):
        self.wb = xlsxwriter.Workbook(str(path)); self.t = THEMES[theme]; self.c = self.t["c"]
        self.cache, self.static, self._f = cache or {}, static, {}

    def f(self, **k):
        d = dict(font_name="Montserrat", font_size=10, valign="vcenter"); d.update(k)
        key = tuple(sorted(d.items()))
        if key not in self._f: self._f[key] = self.wb.add_format(d)
        return self._f[key]

    def box(self, **k): return self.f(**{**dict(border=1, border_color="#A9A9A9", align="center"), **k})
    def head(self, i, soft=False, **k): return self.box(**{**dict(bg_color=tint(self.c[i]) if soft else self.c[i], bold=True), **k})

    def sheet(self, name, tab=0, landscape=True):
        s = self.wb.add_worksheet(name); s.hide_gridlines(2); s.set_tab_color(self.c[tab]); s.set_column(0, 0, 2)
        if landscape: s.set_landscape()
        s.set_paper(9); s.fit_to_pages(1, 0); s.set_margins(.3, .3, .3, .3)
        return s

    def put(self, s, cell, v, fmt):
        r, c = cr(cell)
        if isinstance(v, str) and v.startswith("="):
            val = self.cache.get((s.name, r + 1, c + 1), "")
            if not self.static: return s.write_formula(r, c, v, fmt, "" if val is None else val)
            v = "" if val is None else val
        if isinstance(v, bool):
            return s.write_string(r, c, "☑" if v else "☐", fmt) if self.static else s.insert_checkbox(r, c, v, fmt)
        if isinstance(v, (dt.date, dt.datetime)): return s.write_datetime(r, c, v, fmt)
        if v is None or v == "": return s.write_blank(r, c, None, fmt)
        s.write(r, c, v, fmt)

    def merge(self, s, rng, v, fmt):
        s.merge_range(rng, "", fmt); self.put(s, rng.split(":")[0], v, fmt)

    def check_style(self, s, rng):
        a = rng.split(":")[0]
        s.conditional_format(rng, dict(type="formula", criteria=f"={a}=TRUE", format=self.wb.add_format(dict(font_color="#2F6F63", bold=True))))
        s.conditional_format(rng, dict(type="formula", criteria=f"={a}=FALSE", format=self.wb.add_format(dict(font_color="#A6A6A6"))))

    def chart(self, kind, title=None, legend=None):
        ch = self.wb.add_chart({"type": kind} if isinstance(kind, str) else kind)
        ch.set_title(dict(name=title, name_font=dict(name="Montserrat", size=11, bold=True)) if title else dict(none=True))
        ch.set_legend(dict(position=legend) if legend else dict(none=True))
        ch.set_chartarea(dict(border=dict(color="#A9A9A9")))
        return ch

    def guide(self, title, steps):
        s = self.sheet("Нұсқаулық", 1, False); s.set_column(1, 1, 5); s.set_column(2, 2, 105)
        self.merge(s, "B2:C2", title, self.head(0, font_size=16)); s.set_row(1, 36)
        gs = ["Файлды Google Drive-қа жүктеп, оны Google Кестелерде ашыңыз. Содан кейін «Файл → Google Кестелер ретінде сақтау» тармағын басыңыз.",
              "Құсбелгілерді бір рет қосыңыз: «Кеңейтімдер → Apps Script» бөлімін ашып, ондағы мәтінді өшіріп, төмендегі сары ұяшықтағы кодты қойыңыз. «Іске қосу» түймесін басып, рұқсат беріңіз. TRUE/FALSE жазулары құсбелгіге айналады.",
              "Excel 365 қолдансаңыз, құсбелгілер бірден жұмыс істейді: бұл қадам қажет емес."]
        row = 4
        for header, items in (("БАСТАУ", gs), ("ҚАЛАЙ ҚОЛДАНУ КЕРЕК", steps)):
            self.merge(s, f"B{row}:C{row}", header, self.head(2)); row += 1
            for n, x in enumerate(items, 1):
                self.put(s, f"B{row}", n, self.box(bold=True))
                self.put(s, f"C{row}", x, self.box(align="left", text_wrap=True, indent=1)); s.set_row(row - 1, 36); row += 1
            row += 1
        self.merge(s, f"B{row}:C{row}", "Apps Script коды (ұяшықты көшіріп алыңыз)", self.head(1)); row += 1
        self.put(s, f"C{row}", SCRIPT, self.box(align="left", text_wrap=True, bg_color="#FFF8DC", font_name="Courier New", font_size=9)); s.set_row(row - 1, 92)


# ---------------------------------------------------------------- Әдеттер
def habits(b, demo):
    b.guide("ӘДЕТТЕР ПЛАНЕРІ", [
        "«Мақсаттар» парағында жылды көрсетіңіз: барлық айдың күндері мен апта күндері өздігінен ауысады.",
        "Әр сала бойынша жылдық мақсат жазып, оған жеткізетін күнделікті, апталық және айлық әдеттерді белгілеңіз.",
        "Ай парағында 12 әдетке дейін жазыңыз (мысалдарды өзіңіздікімен ауыстырыңыз) және орындаған күніңізді белгілеп отырыңыз.",
        "Пайыздар, диаграммалар және ең тұрақты 5 әдет автоматты түрде есептеледі. Жыл бойғы нәтиже «Жыл қорытындысы» парағында.",
        "Келесі жылы файлдың көшірмесін жасап, жылды ауыстырыңыз да, белгілерді алып тастаңыз."])
    g = b.sheet("Мақсаттар", 0)
    for c, w in ((1, 20), (2, 36), (3, 32), (4, 7), (5, 32), (6, 7), (7, 32), (8, 7)): g.set_column(c, c, w)
    b.put(g, "B2", "ЖЫЛ", b.head(1)); b.put(g, "C2", YEAR, b.box(bold=True, font_size=14)); g.set_row(1, 28)
    b.merge(g, "B4:C5", "ЖЫЛДЫҚ МАҚСАТТАР", b.head(2, font_size=13)); b.merge(g, "D4:I4", "ӘДЕТТЕР", b.head(0, font_size=13))
    for c, x in (("D5:E5", "Күнделікті"), ("F5:G5", "Апталық"), ("H5:I5", "Айлық")): b.merge(g, c, x, b.head(0, True))
    ex = {"ҚАРЖЫ": [("Жыл соңына дейін 1 000 000 ₸ жинау", "Ойланбай зат сатып алмау", "Шығындарды талдау", "85 000 ₸ жинаққа салу")],
          "ДЕНСАУЛЫҚ": [("10 км жүгіруге дайындалу", "10 000 қадам жүру", "3 рет жаттығу", "Дене өлшемдерін жазу")]}
    r = 6
    for i, sp in enumerate(["ҚАРЖЫ", "РУХАНИЯТ", "МАНСАП", "ДЕНСАУЛЫҚ", "ОТБАСЫ ЖӘНЕ ҚАРЫМ-ҚАТЫНАС", "БІЛІМ ЖӘНЕ ДАМУ", "ДЕМАЛЫС"]):
        b.merge(g, f"B{r}:B{r+4}", sp, b.head(i % 6, text_wrap=True))
        for k in range(5):
            e = ex.get(sp, []); e = e[k] if k < len(e) else ("",) * 4
            for col, x in zip("CDFH", e): b.put(g, f"{col}{r+k}", x, b.box(font_size=9, text_wrap=True))
            for col in "EGI": b.put(g, f"{col}{r+k}", False, b.box())
        r += 5
    for col in "EGI": b.check_style(g, f"{col}6:{col}{r-1}")
    g.freeze_panes(5, 0)
    D0, N, H0 = 2, 12, 5            # бірінші күн бағаны, әдет саны, бірінші жол
    H1 = H0 + N - 1; first, last = cn(D0), cn(D0 + 30)
    sample = ["🧠 Күн жоспарын құру", "🌳 40 минут серуендеу", "📖 20 бет кітап оқу", "🚫 Тәтті жемеу", "🧘 15 минут созылу", "⏳ Жобамен 2 сағат жұмыс", "💧 2 литр су ішу", "😴 23:00-ге дейін ұйықтау"]
    rnd = random.Random(7)
    for m, name in enumerate(MONTHS, 1):
        s = b.sheet(name, m % 6); s.set_column(1, 1, 31); s.set_column(D0, D0 + 30, 4.3); s.set_column(33, 33, 2); s.set_column(34, 34, 14); s.set_column(35, 35, 25)
        s.set_column(37, 37, 10, None, dict(hidden=1))
        start = f"DATE(Мақсаттар!$C$2,{m},1)"; days = f"DAY(EOMONTH({start},0))"
        b.put(s, "B2", name.upper(), b.head(2, font_size=16)); b.merge(s, "B3:B4", "=Мақсаттар!$C$2", b.head(2, True, bold=False, italic=True))
        s.set_row(1, 30)
        for w in range(5):
            a = D0 + w * 7
            b.merge(s, f"{cn(a)}2:{cn(min(a+6, D0+30))}2", f"{w+1}-АПТА" if w < 4 else "ҚОС.", b.head(0 if w < 4 else 1))
        for d in range(31):
            c = cn(D0 + d)
            b.put(s, f"{c}4", d + 1 if d < 28 else f'=IF({d+1}<={days},{d+1},"")', b.head(5, True, font_size=9))
            b.put(s, f"{c}3", f'=IF({c}4="","",CHOOSE(WEEKDAY({start}+{d},2),"Дс","Сс","Ср","Бс","Жм","Сб","Жс"))', b.head(5, True, bold=False, font_size=9))
        b.merge(s, "AI2:AJ2", "АЙЛЫҚ ПРОГРЕСС", b.head(2))
        cnt = f"COUNTA($B${H0}:$B${H1})"
        b.put(s, "AI3", "Орындалды", b.head(2, True)); b.put(s, "AJ3", f"=SUM({first}31:{last}31)", b.box(bold=True))
        b.put(s, "AI4", "Қалды", b.head(2, True)); b.put(s, "AJ4", f"=SUM({first}32:{last}32)", b.box(bold=True))
        for i in range(N):
            r = H0 + i; h = sample[i] if i < len(sample) and (m == 1 or demo) else ""
            b.put(s, f"B{r}", h, b.box()); s.set_row(r - 1, 19); p = rnd.uniform(.35, .97)
            for d in range(31): b.put(s, f"{cn(D0+d)}{r}", bool(demo and h and m == 1 and rnd.random() < p), b.box())
            b.put(s, f"AI{r}", f'=IF(B{r}="","",SUMPRODUCT(({first}{r}:{last}{r}=TRUE)*ISNUMBER({first}$4:{last}$4))/{days})', b.box(num_format="0%"))
            b.put(s, f"AJ{r}", f'=IF(B{r}="","",REPT("█",ROUND(AI{r}*15,0)))', b.box(align="left", font_color=b.t["low"], font_name="Arial", font_size=9))
            b.put(s, f"AL{r}", f'=IF(B{r}="","",IF(AI{r}=0,"",AI{r}-ROW()/1000000))', b.f())
        s.conditional_format(f"AJ{H0}:AJ{H1}", dict(type="formula", criteria=f'=AND(ISNUMBER($AI{H0}),$AI{H0}>=0.7)', format=b.wb.add_format(dict(font_color=b.t["good"]))))
        grid = f"{first}{H0}:{last}{H1}"
        s.conditional_format(f"{first}3:{last}4", dict(type="formula", criteria=f"=AND(ISNUMBER({first}$4),DATE($B$3,{m},{first}$4)=TODAY())", format=b.wb.add_format(dict(bg_color=b.t["good"], font_color="#FFFFFF"))))
        s.conditional_format(grid, dict(type="formula", criteria=f'={first}$4=""', format=b.wb.add_format(dict(bg_color="#EDEDED", font_color="#EDEDED")), stop_if_true=True))
        b.check_style(s, grid)
        q = f"'{name}'"
        dn = b.chart("doughnut", legend="bottom"); dn.set_hole_size(60)
        dn.add_series(dict(name="Айлық прогресс", categories=f"={q}!$AI$3:$AI$4", values=f"={q}!$AJ$3:$AJ$4", points=[dict(fill=dict(color=b.t["good"])), dict(fill=dict(color=b.c[2]))]))
        dn.set_size(dict(width=222, height=238)); s.insert_chart("B18", dn)
        ar = b.chart("area", "Күнделікті прогресс")
        ar.add_series(dict(name="Прогресс", categories=f"={q}!${first}$4:${last}$4", values=f"={q}!${first}$33:${last}$33", fill=dict(color=tint(b.c[0], .2)), line=dict(color=b.t["good"], width=1.5)))
        ar.set_y_axis(dict(min=0, max=1, num_format="0%", major_gridlines=dict(visible=True, line=dict(color="#E6E6E6")))); ar.set_size(dict(width=1085, height=238)); s.insert_chart(f"{first}18", ar)
        b.merge(s, "AI18:AJ18", "ЕҢ ТҰРАҚТЫ ӘДЕТТЕР", b.head(1))
        for k in range(5):
            b.put(s, f"AI{19+k}", k + 1, b.box()); b.put(s, f"AJ{19+k}", f'=IFERROR(INDEX($B${H0}:$B${H1},MATCH(LARGE($AL${H0}:$AL${H1},{k+1}),$AL${H0}:$AL${H1},0)),"")', b.box(font_size=9))
        for r, t in ((31, "ОРЫНДАЛДЫ"), (32, "ОРЫНДАЛМАДЫ"), (33, "ПРОГРЕСС, %")): b.put(s, f"B{r}", t, b.head(2))
        for d in range(31):
            c = cn(D0 + d)
            b.put(s, f"{c}31", f'=IF({c}$4="","",COUNTIFS($B${H0}:$B${H1},"<>",{c}{H0}:{c}{H1},TRUE))', b.box(font_size=9))
            b.put(s, f"{c}32", f'=IF({c}$4="","",{cnt}-{c}31)', b.box(font_size=9))
            b.put(s, f"{c}33", f'=IF({c}$4="","",IF({cnt}=0,0,{c}31/{cnt}))', b.box(font_size=7, num_format="0%"))
        s.conditional_format(f"{first}33:{last}33", dict(type="formula", criteria=f"=AND(ISNUMBER({first}33),{first}33>=0.7)", format=b.wb.add_format(dict(bg_color=tint(b.t["good"], .4)))))
        b.merge(s, "B35:B36", "АПТАЛЫҚ ӘДЕТТЕР", b.head(0)); b.merge(s, "C35:G35", "АПТА", b.head(0))
        for w in range(5): b.put(s, f"{cn(2+w)}36", w + 1, b.head(0, True))
        b.merge(s, "I35:T36", "АЙЛЫҚ ӘДЕТТЕР", b.head(3)); b.merge(s, "U35:U36", "✓", b.head(3)); b.merge(s, "W35:AJ36", "ЖАЗБАЛАР", b.head(1))
        wk, mo = (["💪 Аптасына 3 рет жаттығу", "💰 Шығындарды талдау"], ["📏 Дене өлшемдерін жазу"]) if m == 1 or demo else ([], [])
        for k in range(8):
            r = 37 + k; b.put(s, f"B{r}", wk[k] if k < len(wk) else "", b.box())
            for w in range(5): b.put(s, f"{cn(2+w)}{r}", bool(demo and m == 1 and k < 2 and w < 3), b.box())
            b.merge(s, f"I{r}:T{r}", mo[k] if k < len(mo) else "", b.box()); b.put(s, f"U{r}", False, b.box()); b.merge(s, f"W{r}:AJ{r}", "", b.box(align="left"))
        b.check_style(s, "C37:G44"); b.check_style(s, "U37:U44"); s.freeze_panes(4, 2)
    y = b.sheet("Жыл қорытындысы", 2)
    for c, w in ((1, 18), (2, 16), (3, 16), (4, 16), (5, 14), (6, 26)): y.set_column(c, c, w)
    b.merge(y, "B2:G2", "ЖЫЛ ҚОРЫТЫНДЫСЫ", b.head(0, font_size=15)); y.set_row(1, 32)
    for c, x in zip("BCDEFG", ["Ай", "Әдет саны", "Орындалды", "Барлығы", "Прогресс", ""]): b.put(y, f"{c}3", x, b.head(0, True))
    for i, n in enumerate(MONTHS):
        r = 4 + i; b.put(y, f"B{r}", n, b.head(i % 6, True))
        for c, v, nf in (("C", f"=COUNTA('{n}'!$B${H0}:$B${H1})", "0"), ("D", f"='{n}'!$AJ$3", "0"), ("E", f"='{n}'!$AJ$3+'{n}'!$AJ$4", "0"), ("F", f"=IF(E{r}=0,0,D{r}/E{r})", "0%")): b.put(y, f"{c}{r}", v, b.box(num_format=nf))
        b.put(y, f"G{r}", f'=REPT("█",ROUND(F{r}*15,0))', b.box(align="left", font_color=b.t["good"], font_name="Arial", font_size=9))
    ch = b.chart("column", "Айлар бойынша прогресс")
    ch.add_series(dict(name="Прогресс", categories="='Жыл қорытындысы'!$B$4:$B$15", values="='Жыл қорытындысы'!$F$4:$F$15", fill=dict(color=b.t["good"]), gap=60))
    ch.set_y_axis(dict(min=0, max=1, num_format="0%", major_gridlines=dict(visible=True, line=dict(color="#E6E6E6")))); ch.set_size(dict(width=770, height=300)); y.insert_chart("B17", ch)
    return "Қаңтар"


# ---------------------------------------------------------------- Тапсырмалар
PRI = ["Шұғыл", "Жоғары", "Орташа", "Төмен"]; CAT = ["Жеке", "Жұмыс", "Басқа"]


def tasks(b, demo):
    b.guide("ТАПСЫРМАЛАР ПЛАНЕРІ", [
        "«Тапсырмалар» парағына тапсырманы, мерзімін, басымдығын және санатын енгізіңіз. 500 тапсырмаға орын бар.",
        "Орындалған тапсырманың құсбелгісін қойыңыз: ол сызылып, «Шолу» парағындағы тізімнен шығады.",
        "«Шолу» парағы тапсырмаларды басымдығы бойынша өзі бөліп, мерзімі жақынынан бастап реттейді. Мұнда қолмен ештеңе жазбаңыз.",
        "«Ерекшелеу» тізімінен санатты таңдасаңыз, сол санаттағы тапсырмалар боялып көрсетіледі."])
    o = b.sheet("Шолу", 0); t = b.sheet("Тапсырмалар", 2, False)
    L0, L1 = 5, 504; R = lambda c: f"Тапсырмалар!${c}${L0}:${c}${L1}"
    for c, w in ((1, 46), (2, 14), (3, 11), (4, 15), (5, 8), (6, 15)): t.set_column(c, c, w)
    t.set_column(8, 9, 12, None, dict(hidden=1))
    b.merge(t, "B2:G2", "МЕНІҢ ТАПСЫРМАЛАРЫМ", b.head(0, font_size=15)); t.set_row(1, 34)
    for c, x in zip("BCDEFG", ["Тапсырма", "Мерзімі", "Қалған күн", "Басымдық", "✓", "Санат"]): b.put(t, f"{c}4", x, b.head(0, True))
    td = dt.date.today()
    ex = [("🚶 10 000 қадам жүру", 0, 1, 0, 0), ("📚 20 бет кітап оқу", 1, 0, 0, 0), ("📩 Клиентке хат жіберу", -2, 2, 1, 1), ("🎬 Рилс түсіру", 3, 0, 1, 0), ("💰 Айлық бюджетті есептеу", 5, 3, 2, 0), ("❤️ Анама қоңырау шалу", 0, 2, 0, 0), ("💳 Несие төлемін жасау", -1, 0, 2, 1), ("📊 Есеп дайындау", -1, 3, 1, 0), ("🗣 Баяндамаға дайындалу", 4, 1, 1, 0), ("🗓 Келесі аптаны жоспарлау", 2, 1, 1, 0)] if demo else []
    for r in range(L0, L1 + 1):
        e = ex[r - L0] if r - L0 < len(ex) else None
        b.put(t, f"B{r}", e[0] if e else "", b.box()); b.put(t, f"C{r}", td + dt.timedelta(e[1]) if e else "", b.box(num_format="dd.mm.yyyy"))
        b.put(t, f"D{r}", f'=IF(C{r}="","",C{r}-TODAY())', b.box(num_format="0")); b.put(t, f"E{r}", PRI[e[2]] if e else "", b.box())
        b.put(t, f"F{r}", bool(e and e[4]), b.box()); b.put(t, f"G{r}", CAT[e[3]] if e else "", b.box())
        b.put(t, f"I{r}", f'=IF(OR(B{r}="",E{r}="",F{r}=TRUE),"",IF(C{r}="",99999,C{r})*1000+ROW())', b.f())
        b.put(t, f"J{r}", f'=IF(I{r}="","",E{r}&"|"&(COUNTIFS($E${L0}:$E${L1},E{r},$I${L0}:$I${L1},"<"&I{r})+1))', b.f())
    t.data_validation(f"C{L0}:C{L1}", dict(validate="date", criteria=">=", value=dt.date(2020, 1, 1), error_title="Күн қате", error_message="Күнді КК.АА.ЖЖЖЖ түрінде енгізіңіз."))
    t.data_validation(f"E{L0}:E{L1}", dict(validate="list", source=PRI)); t.data_validation(f"G{L0}:G{L1}", dict(validate="list", source=CAT))
    F = b.wb.add_format
    t.conditional_format(f"D{L0}:D{L1}", dict(type="formula", criteria=f"=AND(ISNUMBER($D{L0}),$D{L0}<0,$F{L0}<>TRUE)", format=F(dict(bg_color="#F2B8AE", bold=True))))
    for i, p in enumerate(PRI): t.conditional_format(f"E{L0}:E{L1}", dict(type="formula", criteria=f'=$E{L0}="{p}"', format=F(dict(bg_color=b.c[(2, 1, 0, 4)[i]]))))
    t.conditional_format(f"B{L0}:G{L1}", dict(type="formula", criteria=f"=$F{L0}=TRUE", format=F(dict(font_strikeout=True, font_color="#9A9A9A"))))
    b.check_style(t, f"F{L0}:F{L1}"); t.freeze_panes(4, 0)
    P0 = (2, 1, 0, 4); cols = [1, 6, 11, 16]
    for c in cols:
        o.set_column(c, c, 32); o.set_column(c + 1, c + 1, 13); o.set_column(c + 2, c + 2, 8); o.set_column(c + 3, c + 3, 11); o.set_column(c + 4, c + 4, 2)
    b.merge(o, "B2:C2", "ШОЛУ", b.head(0, font_size=15)); o.set_row(1, 32)
    def kv(col, r, k, v, i, nf="0"): b.put(o, f"{cn(col)}{r}", k, b.head(i)); b.put(o, f"{cn(col+1)}{r}", v, b.box(bold=True, num_format=nf))
    for i, p in enumerate(PRI): kv(1, 4 + i, p, f'=COUNTIFS({R("B")},"<>",{R("E")},"{p}",{R("F")},FALSE)', P0[i])
    b.put(o, "B9", "Ерекшелеу (санат)", b.head(5, True)); b.put(o, "C9", "Жеке", b.box(bold=True)); o.data_validation("C9", dict(validate="list", source=CAT))
    kv(6, 2, "БАРЛЫҚ ТАПСЫРМА", f"=COUNTA({R('B')})", 0)
    for i, c in enumerate(CAT): kv(6, 4 + i, c, f'=COUNTIFS({R("B")},"<>",{R("G")},"{c}")', (5, 3, 1)[i])
    kv(11, 2, "ОРЫНДАЛДЫ", f'=COUNTIFS({R("B")},"<>",{R("F")},TRUE)', 0)
    kv(11, 4, "Прогресс", "=IF(G0=0,0,M2/G0)".replace("G0", "H2"), 3, "0%")
    kv(11, 5, "Мерзімі бүгін", f'=COUNTIFS({R("B")},"<>",{R("C")},TODAY(),{R("F")},FALSE)', 1)
    kv(11, 6, "Мерзімі өткен", f'=COUNTIFS({R("B")},"<>",{R("C")},"<"&TODAY(),{R("F")},FALSE)', 2)
    o.conditional_format("M6", dict(type="cell", criteria=">", value=0, format=F(dict(bg_color="#F2B8AE"))))
    pie = b.chart("pie", "Басымдық бойынша", "right"); pie.add_series(dict(name="Тапсырма саны", categories="=Шолу!$B$4:$B$7", values="=Шолу!$C$4:$C$7", points=[dict(fill=dict(color=b.c[i])) for i in P0]))
    pie.set_size(dict(width=450, height=240)); o.insert_chart("B11", pie)
    bar = b.chart("column", "Санат бойынша"); bar.add_series(dict(name="Тапсырма саны", categories="=Шолу!$G$4:$G$6", values="=Шолу!$H$4:$H$6", gap=60, points=[dict(fill=dict(color=b.c[i])) for i in (5, 3, 1)]))
    bar.set_y_axis(dict(min=0, num_format="0", major_gridlines=dict(visible=True, line=dict(color="#E6E6E6")))); bar.set_size(dict(width=450, height=240)); o.insert_chart("G11", bar)
    for i, p in enumerate(PRI):
        a, e = cols[i], cols[i] + 3
        b.merge(o, f"{cn(a)}24:{cn(e)}24", ("ШҰҒЫЛ", "ЖОҒАРЫ БАСЫМДЫҚ", "ОРТАША БАСЫМДЫҚ", "ТӨМЕН БАСЫМДЫҚ")[i], b.head(P0[i], font_size=12))
        for k, x in enumerate(["Тапсырма", "Мерзімі", "Күн", "Санат"]): b.put(o, f"{cn(a+k)}25", x, b.head(P0[i], True))
        for n in range(1, 31):
            r = 25 + n; mt = f'MATCH("{p}|{n}",{R("J")},0)'
            b.put(o, f"{cn(a)}{r}", f'=IFERROR(INDEX({R("B")},{mt}),"")', b.box(font_size=9))
            b.put(o, f"{cn(a+1)}{r}", f'=IFERROR(IF(INDEX({R("C")},{mt})="","",INDEX({R("C")},{mt})),"")', b.box(font_size=9, num_format="dd.mm.yyyy"))
            b.put(o, f"{cn(a+2)}{r}", f'=IFERROR(INDEX({R("D")},{mt}),"")', b.box(font_size=9, num_format="0"))
            b.put(o, f"{cn(a+3)}{r}", f'=IFERROR(INDEX({R("G")},{mt})&"","")', b.box(font_size=9))
        o.conditional_format(f"{cn(a+2)}26:{cn(a+2)}55", dict(type="formula", criteria=f"=AND(ISNUMBER({cn(a+2)}26),{cn(a+2)}26<0)", format=F(dict(bg_color="#F2B8AE", bold=True))))
        o.conditional_format(f"{cn(a)}26:{cn(e)}55", dict(type="formula", criteria=f'=AND(${cn(a)}26<>"",${cn(e)}26=$C$9)', format=F(dict(bg_color="#ECECEC"))))
    return "Шолу"


# ---------------------------------------------------------------- Қаржы
GR = ["Табыс", "Жазылымдар", "Тұрақты төлемдер", "Күнделікті шығындар", "Жинақ", "Қарыздар"]
SUB = [[("Жалақы", 480000), ("Қосымша табыс", 80000)], [("Музыка", 1900), ("Кино", 2990), ("Бұлттық қойма", 990)],
       [("Пәтер ақысы", 150000), ("Коммуналдық төлем", 25000), ("Интернет", 7000), ("Ұялы байланыс", 4500), ("Спортзал", 15000)],
       [("Азық-түлік", 90000), ("Кафе мен мейрамхана", 30000), ("Киім", 25000), ("Көлік", 20000), ("Сыйлықтар", 15000), ("Той-томалақ", 20000), ("Денсаулық", 10000)],
       [("Қауіпсіздік қоры", 40000), ("Саяхат", 25000), ("Депозит", 20000)], [("Несие", 35000), ("Бөліп төлеу", 12000)]]
NS = 12


def finance(b, demo):
    b.guide("ҚАРЖЫ ПЛАНЕРІ", [
        "«Бюджет» парағында жыл мен валютаны көрсетіңіз. Атауларды өзіңізге бейімдеп, қаңтар айының лимиттерін жазыңыз. Қалған айлар алдыңғы айдан көшіріледі, бірақ кез келген айды қолмен өзгертуге болады.",
        "«Транзакциялар» парағына әр табыс пен шығынды енгізіңіз: күні, санаты, атауы, сомасы. Атаулар тізімі таңдалған санатқа қарай өзгереді. 1500 жазбаға орын бар.",
        "Ай парақтары толығымен автоматты: бюджет пен фактіні салыстырады, диаграмма салады. Мұнда қолмен ештеңе жазбаңыз.",
        "Атау қызыл түске боялса, ол таңдалған санатқа сәйкес келмейді: тізімнен қайта таңдаңыз.",
        "«Бюджет» парағында атауды өзгертсеңіз, бұрынғы транзакциялардағы атауды да өзгертіңіз, әйтпесе олар есепке кірмейді."])
    g = b.sheet("Бюджет", 0); t = b.sheet("Транзакциялар", 2, False)
    g.set_column(1, 1, 28); g.set_column(2, 13, 12.5); g.set_column(14, 14, 15); g.set_column(16, 16, 20, None, dict(hidden=1))
    b.put(g, "B2", "МЕНІҢ БЮДЖЕТІМ", b.head(0, font_size=13)); g.set_row(1, 30)
    for c, x in (("D2", "Жыл"), ("G2", "Валюта")): b.put(g, c, x, b.head(1))
    b.put(g, "E2", YEAR, b.box(bold=True)); b.put(g, "H2", "₸", b.box(bold=True))
    top = [5 + i * (NS + 3) for i in range(6)]; num = "#,##0;-#,##0;-"
    for i, name in enumerate(GR):
        h = top[i]; b.put(g, f"B{h}", name.upper(), b.head(i, align="left", indent=1)); b.put(g, f"Q{h}", name, b.f())
        for m in range(12): b.put(g, f"{cn(2+m)}{h}", MONTHS[m], b.head(i, font_size=9))
        b.put(g, f"O{h}", "Жыл бойы", b.head(i, font_size=9))
        for k in range(NS):
            r = h + 1 + k; e = SUB[i][k] if k < len(SUB[i]) else None
            b.put(g, f"B{r}", e[0] if e else "", b.box(align="left", indent=1)); b.put(g, f"C{r}", e[1] if e and demo else (0 if e else ""), b.box(num_format=num, align="right"))
            for m in range(1, 12): b.put(g, f"{cn(2+m)}{r}", f"={cn(1+m)}{r}", b.box(num_format=num, align="right", font_color="#7A7A7A"))
            b.put(g, f"O{r}", f"=SUM(C{r}:N{r})", b.box(num_format=num, align="right", bold=True))
        r = h + NS + 1; b.put(g, f"B{r}", "Барлығы", b.head(i, True))
        for c in range(2, 15): b.put(g, f"{cn(c)}{r}", f"=SUM({cn(c)}{h+1}:{cn(c)}{r-1})", b.head(i, True, num_format=num, align="right"))
    g.freeze_panes(3, 2)
    T0, T1 = 5, 1504; X = lambda c: f"Транзакциялар!${c}${T0}:${c}${T1}"
    for c, w in ((1, 14), (2, 36), (3, 25), (4, 25), (5, 16)): t.set_column(c, c, w)
    t.set_column(7, 6 + NS, 12, None, dict(hidden=1))
    b.merge(t, "B2:F2", "МЕНІҢ ТРАНЗАКЦИЯЛАРЫМ", b.head(0, font_size=15)); t.set_row(1, 34)
    for c, x in zip("BCDEF", ["Күні", "Сипаттама", "Санат", "Атауы", '="Сомасы, "&Бюджет!$H$2']): b.put(t, f"{c}4", x, b.head(0, True))
    ex = [(3, "", 0, 0, 480000), (4, "Қаңтар айы үшін", 2, 0, 150000), (4, "", 2, 1, 27400), (5, "Апталық азық", 3, 0, 24300), (6, "Достармен кездесу", 3, 1, 12800), (7, "", 1, 0, 1900), (8, "", 1, 1, 2990), (10, "", 4, 0, 40000), (11, "Қысқы етік", 3, 2, 34000), (12, "", 5, 0, 35000), (14, "Дизайн тапсырысы", 0, 1, 95000), (15, "", 2, 2, 7000), (16, "", 2, 3, 4500), (18, "Апталық азық", 3, 0, 28700), (20, "Жиеннің тойы", 3, 5, 20000), (22, "", 3, 3, 9600), (25, "", 4, 1, 15000)] if demo else []
    for r in range(T0, T1 + 1):
        e = ex[r - T0] if r - T0 < len(ex) else None
        b.put(t, f"B{r}", dt.date(YEAR, 1, e[0]) if e else "", b.box(num_format="dd.mm.yyyy")); b.put(t, f"C{r}", e[1] if e else "", b.box(align="left"))
        b.put(t, f"D{r}", GR[e[2]] if e else "", b.box()); b.put(t, f"E{r}", SUB[e[2]][e[3]][0] if e else "", b.box()); b.put(t, f"F{r}", e[4] if e else "", b.box(num_format="#,##0", align="right"))
        for k in range(NS): b.put(t, f"{cn(7+k)}{r}", f'=IF($D{r}="","",INDEX(Бюджет!$B$1:$B$100,MATCH($D{r},Бюджет!$Q$1:$Q$100,0)+{k+1})&"")', b.f())
        t.data_validation(f"E{r}", dict(validate="list", source=f"=$H${r}:${cn(6+NS)}${r}", error_type="warning", error_title="Атауы табылмады", error_message="Алдымен санатты, содан кейін тізімнен атауды таңдаңыз."))
    t.data_validation(f"B{T0}:B{T1}", dict(validate="date", criteria=">=", value=dt.date(2020, 1, 1))); t.data_validation(f"D{T0}:D{T1}", dict(validate="list", source=GR))
    t.conditional_format(f"E{T0}:E{T1}", dict(type="formula", criteria=f'=AND($D{T0}<>"",$E{T0}<>"",COUNTIF($H{T0}:${cn(6+NS)}{T0},$E{T0})=0)', format=b.wb.add_format(dict(bg_color="#F2B8AE"))))
    t.conditional_format(f"D{T0}:D{T1}", dict(type="formula", criteria=f'=$D{T0}="Табыс"', format=b.wb.add_format(dict(bg_color=tint(b.c[0])))))
    t.freeze_panes(4, 0)
    for m, name in enumerate(MONTHS, 1):
        s = b.sheet(name, m % 6); q = f"'{name}'"; bc = cn(1 + m)
        for i in range(6): a = 1 + 4 * i; s.set_column(a, a, 24); s.set_column(a + 1, a + 2, 12); s.set_column(a + 3, a + 3, 2)
        b.merge(s, "B2:D2", f'="{name.upper()} "&Бюджет!$E$2', b.head(0, font_size=16)); s.set_row(1, 32)
        b.put(s, "F2", '="Валюта: "&Бюджет!$H$2', b.f(italic=True))
        for c, x in zip("BCD", ["Санат", "Бюджет", "Факт"]): b.put(s, f"{c}4", x, b.head(0))
        b.put(s, "F4", "Күйі", b.head(0))
        T = 18
        for i, n in enumerate(GR):
            r = 5 + i; a = 1 + 4 * i; A, B, C = cn(a), cn(a + 1), cn(a + 2)
            b.put(s, f"B{r}", n, b.head(i, True, align="left", indent=1)); b.put(s, f"C{r}", f"={B}{T+2+NS}", b.box(num_format=num, align="right")); b.put(s, f"D{r}", f"={C}{T+2+NS}", b.box(num_format=num, align="right"))
            good, bad, op = ("✅ Жоспар орындалды", "⚠️ Жоспардан төмен", ">=") if i in (0, 4) else ("✅ Бюджет ішінде", "⚠️ Бюджеттен асты", "<=")
            b.put(s, f"F{r}", f'=IF(AND(C{r}=0,D{r}=0),"–",IF(D{r}{op}C{r},"{good}","{bad}"))', b.box(font_size=9))
            b.merge(s, f"{A}{T}:{C}{T}", n.upper(), b.head(i))
            for c, x in zip((A, B, C), ["Атауы", "Бюджет", "Факт"]): b.put(s, f"{c}{T+1}", x, b.head(i, True))
            for k in range(NS):
                rr = T + 2 + k; br = top[i] + 1 + k
                b.put(s, f"{A}{rr}", f'=Бюджет!$B${br}&""', b.box(align="left", font_size=9)); b.put(s, f"{B}{rr}", f"=Бюджет!{bc}${br}", b.box(num_format=num, align="right", font_size=9))
                b.put(s, f"{C}{rr}", f'=IF({A}{rr}="",0,SUMIFS({X("F")},{X("D")},"{n}",{X("E")},{A}{rr},{X("B")},">="&DATE(Бюджет!$E$2,{m},1),{X("B")},"<"&DATE(Бюджет!$E$2,{m+1},1)))', b.box(num_format=num, align="right", font_size=9))
            if i not in (0, 4): s.conditional_format(f"{C}{T+2}:{C}{T+1+NS}", dict(type="formula", criteria=f"={C}{T+2}>{B}{T+2}", format=b.wb.add_format(dict(font_color="#C0392B", bold=True))))
            z = T + 2 + NS; b.put(s, f"{A}{z}", "Барлығы", b.head(i, True))
            for c in (B, C): b.put(s, f"{c}{z}", f"=SUM({c}{T+2}:{c}{z-1})", b.head(i, True, num_format=num, align="right"))
        for r, x, fn in ((11, "Барлық шығыс", "=SUM({c}6:{c}10)"), (12, "Қалғаны", "={c}5-{c}11")):
            b.put(s, f"B{r}", x, b.head(0))
            for c in "CD": b.put(s, f"{c}{r}", fn.format(c=c), b.head(0, num_format="#,##0", align="right"))
        b.put(s, "B13", "Бюджеттің игерілуі", b.head(1)); b.merge(s, "C13:D13", "=IF(C11=0,0,D11/C11)", b.head(1, num_format="0.0%"))
        ch = b.chart("bar", "Шығыс: бюджет пен факт", "bottom")
        for c, x, col in (("C", "Бюджет", b.c[2]), ("D", "Факт", b.t["good"])): ch.add_series(dict(name=x, categories=f"={q}!$B$6:$B$10", values=f"={q}!${c}$6:${c}$10", fill=dict(color=col), gap=60))
        ch.set_y_axis(dict(reverse=True)); ch.set_x_axis(dict(num_format="#,##0", label_position="high", major_gridlines=dict(visible=True, line=dict(color="#E6E6E6"))))
        pi = b.chart("pie", "Нақты шығыс құрылымы", "right"); pi.add_series(dict(name="Факт", categories=f"={q}!$B$6:$B$10", values=f"={q}!$D$6:$D$10", points=[dict(fill=dict(color=b.c[i])) for i in range(1, 6)]))
        co = b.chart("column", "Табыс пен шығыс", "bottom")
        for r, x, col in ((5, "Табыс", b.t["good"]), (11, "Шығыс", b.t["low"])): co.add_series(dict(name=x, values=f"={q}!$D${r}", fill=dict(color=col), gap=80))
        co.set_x_axis(dict(visible=False)); co.set_y_axis(dict(min=0, num_format="#,##0", major_gridlines=dict(visible=True, line=dict(color="#E6E6E6"))))
        for c, x in zip((ch, pi, co), (0, 496, 992)): c.set_size(dict(width=484, height=300)); s.insert_chart("J2", c, dict(x_offset=x))
        s.freeze_panes(2, 0)
    y = b.sheet("Жыл қорытындысы", 2); y.set_column(1, 1, 18); y.set_column(2, 9, 17)
    b.merge(y, "B2:J2", '="ЖЫЛ ҚОРЫТЫНДЫСЫ "&Бюджет!$E$2&", "&Бюджет!$H$2', b.head(0, font_size=15)); y.set_row(1, 32)
    for k, x in enumerate(["Ай"] + GR + ["Барлық шығыс", "Қалғаны"]): b.put(y, f"{cn(1+k)}3", x, b.head(k - 1 if 1 <= k <= 6 else 0, True, text_wrap=True))
    y.set_row(2, 32)
    for i, n in enumerate(MONTHS):
        r = 4 + i; b.put(y, f"B{r}", n, b.head(0, True))
        for k, src in enumerate([5, 6, 7, 8, 9, 10, 11, 12]): b.put(y, f"{cn(2+k)}{r}", f"='{n}'!$D${src}", b.box(num_format=num, align="right"))
    b.put(y, "B16", "Барлығы", b.head(0))
    for k in range(8): b.put(y, f"{cn(2+k)}16", f"=SUM({cn(2+k)}4:{cn(2+k)}15)", b.head(0, num_format=num, align="right"))
    ch = b.chart("column", "Айлар бойынша табыс пен шығыс", "bottom")
    for c, x, col in (("C", "Табыс", b.t["good"]), ("I", "Шығыс", b.t["low"])): ch.add_series(dict(name=x, categories="='Жыл қорытындысы'!$B$4:$B$15", values=f"='Жыл қорытындысы'!${c}$4:${c}$15", fill=dict(color=col)))
    ch.set_y_axis(dict(num_format="#,##0", major_gridlines=dict(visible=True, line=dict(color="#E6E6E6")))); ch.set_size(dict(width=1150, height=320)); y.insert_chart("B18", ch)
    return "Қаңтар"


KINDS = dict(adetter=habits, tapsyrmalar=tasks, qarzhy=finance)


def calc(path, tmp):
    """LibreOffice арқылы есептеп, барлық мәнді қайтарады."""
    out = tmp / "calc"; subprocess.run(["soffice", f"-env:UserInstallation=file://{tmp}/lo", "--headless", "--convert-to", "xlsx", "--outdir", out, path], check=True, capture_output=True)
    wb = openpyxl.load_workbook(out / Path(path).name, data_only=True, read_only=True)
    res = {}
    for s in wb:
        for row in s.iter_rows():
            for c in row:
                v = c.value
                if v is None: continue
                if isinstance(v, dt.datetime): v = (v - dt.datetime(1899, 12, 30)).days
                res[(s.title, c.row, c.column)] = v
    return res


def make(job):
    kind, theme, demo, dest = job; dest = Path(dest); dest.mkdir(parents=True, exist_ok=True); name = f"{kind}-{theme}.xlsx"
    with tempfile.TemporaryDirectory() as d:
        d = Path(d); cache = None
        b = Book(d / name, theme); KINDS[kind](b, demo); b.wb.close(); cache = calc(d / name, d)
        b = Book(dest / name, theme, cache); active = KINDS[kind](b, demo)
        b.wb.get_worksheet_by_name("Нұсқаулық").activate(); b.wb.close()
        if demo:
            b = Book(dest / f"static-{name}", theme, cache, True); KINDS[kind](b, demo); b.wb.get_worksheet_by_name(active).activate(); b.wb.close()
    bad = {k: v for k, v in cache.items() if isinstance(v, str) and v.startswith("#")}
    assert not bad, (name, list(bad.items())[:5])
    return name, cache


if __name__ == "__main__":
    demo = "--demo" in sys.argv; dest = next((a for a in sys.argv[1:] if not a.startswith("--")), str(Path(__file__).parent / "dist"))
    with ThreadPoolExecutor(3) as ex:
        for n, _ in ex.map(make, [(k, t, demo, dest) for k in KINDS for t in THEMES]): print("OK", n)
