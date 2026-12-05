// Заңгерге арналған тексеру парағы (DOCX): базадағы әр норманы adilet.zan.kz-пен салыстыру үшін.
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, PageOrientation, ShadingType, AlignmentType,
} = require('docx');

const FONT = 'Times New Roman';
const run = (text, opts = {}) => new TextRun({ text: String(text ?? ''), font: FONT, size: opts.size || 20, bold: opts.bold });
const para = (text, opts = {}) => new Paragraph({ spacing: { after: opts.after ?? 80 }, alignment: opts.align, children: [run(text, opts)] });

function cell(text, { width, bold, shade } = {}) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    shading: shade ? { type: ShadingType.CLEAR, color: 'auto', fill: shade } : undefined,
    margins: { top: 60, bottom: 60, left: 80, right: 80 },
    children: String(text ?? '').split('\n').map((t) => para(t, { bold, after: 0 })),
  });
}

const SOURCE = { KoAP: 'ҚР ӘҚБтК (КоАП РК)', PDD: 'ҚР ЖҚЕ (ПДД РК)', NP_VS: 'ЖС нормативтік қаулысы', OTHER: 'Өзге НҚА' };
const COLS = [
  ['№', 500], ['Кілт / дереккөз', 1900], ['Бап (жобада)', 900], ['Атауы және біздің түйіндеме', 4700],
  ['Дұрыс бап, бөлік', 1300], ['Редакция күні', 1200], ['Дұрыс па? (иә / жоқ / түзету)', 1700], ['Ескерту', 2100],
];

async function buildChecklist(laws, { appealDays } = {}) {
  const header = new TableRow({ tableHeader: true, children: COLS.map(([t, w]) => cell(t, { width: w, bold: true, shade: 'E3F2ED' })) });
  const rows = laws.map((l, i) => new TableRow({
    cantSplit: true,
    children: [
      cell(i + 1, { width: COLS[0][1] }),
      cell(`${l.ref_key}\n${SOURCE[l.source] || l.source}\n${l.source_url}`, { width: COLS[1][1] }),
      cell(l.article ? `${l.article}${l.part ? ` (${l.part})` : ''}` : 'анықталмаған', { width: COLS[2][1] }),
      cell(`${l.title_kk}\n— ${l.summary_kk}\n\n${l.title_ru}\n— ${l.summary_ru}`, { width: COLS[3][1] }),
      cell(l.verified ? `${l.article || ''} ✓` : '', { width: COLS[4][1] }),
      cell(l.edition_date || '', { width: COLS[5][1] }),
      cell(l.verified ? 'тексерілген' : '', { width: COLS[6][1] }),
      cell('', { width: COLS[7][1] }),
    ],
  }));
  const total = COLS.reduce((s, [, w]) => s + w, 0);
  const doc = new Document({
    sections: [{
      properties: { page: { size: { orientation: PageOrientation.LANDSCAPE }, margin: { top: 850, bottom: 850, left: 850, right: 850 } } },
      children: [
        para('QORGAU AI — заңнама базасын тексеру парағы', { bold: true, size: 28, align: AlignmentType.CENTER }),
        para(`Жасалған күні: ${new Date().toISOString().slice(0, 10)}. Нормалар саны: ${laws.length}, оның ішінде тексерілгені: ${laws.filter((l) => l.verified).length}.`),
        para('Заңгерге: әр жолдағы норманы adilet.zan.kz сайтындағы қолданыстағы редакциямен салыстырыңыз. «Бап (жобада)» бағаны бос немесе қате болса — дұрыс бап пен бөлікті жазыңыз. Біздің түйіндеме норманың мағынасын дұрыс бере ме — соны да тексеріңіз. ЖИ тек «тексерілген» нормаларға сілтеме жасағанда пайдаланушыға жасыл белгі көрсетіледі.'),
        para(`Сонымен қатар тексеріңіз: шағым беру мерзімі қазір ${appealDays ?? 10} тәулік деп есептеледі (қаулы көшірмесін алған күннен; соңғы күн демалысқа түссе — келесі жұмыс күні). Бұл дұрыс па: ____________________`),
        para(''),
        new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: COLS.map(([, w]) => w), rows: [header, ...rows] }),
        para(''),
        para('Тексерген заңгер: ______________________   Күні: ____________   Қолы: ____________'),
      ],
    }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { buildChecklist };
