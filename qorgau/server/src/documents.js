// Шағым мәтінін құрастыру және Word (DOCX) / PDF форматында шығару.
const path = require('node:path');
const PDFDocument = require('pdfkit');
const { Document, Packer, Paragraph, TextRun, AlignmentType } = require('docx');

const FONT = path.join(__dirname, '..', 'fonts', 'DejaVuSans.ttf');
const FONT_BOLD = path.join(__dirname, '..', 'fonts', 'DejaVuSans-Bold.ttf');

const ruDate = (iso) => (iso ? iso.split('-').reverse().join('.') : '');

function citeText(c, lang) {
  const code = { KoAP: lang === 'ru' ? 'КоАП РК' : 'ҚР ӘҚБтК', PDD: lang === 'ru' ? 'ПДД РК' : 'ҚР ЖҚЕ', OTHER: '' }[c.source] ?? '';
  if (c.article) {
    return lang === 'ru'
      ? `ст. ${c.article}${c.part ? ` ч. ${c.part}` : ''} ${code} («${c.title}»)`
      : `${code} ${c.article}-бабы${c.part ? ` ${c.part}-бөлігі` : ''} («${c.title}»)`;
  }
  return `${code ? code + ': ' : ''}«${c.title}»`;
}

function defaultRecipient(facts, lang, type = 'official') {
  if (type === 'court') return lang === 'ru' ? 'В ________________ районный (городской) суд' : '________________ аудандық (қалалық) сотына';
  if (lang === 'ru') return facts.authority ? `Вышестоящему должностному лицу (руководителю) органа: ${facts.authority}` : 'Вышестоящему должностному лицу органа, вынесшего постановление';
  return facts.authority ? `${facts.authority} — жоғары тұрған лауазымды адамға (басшысына)` : 'Қаулы шығарған органның жоғары тұрған лауазымды адамына';
}

// Шағымның құрылымды мазмұны. Тек расталған деректер мен талдау негіздері пайдаланылады.
function buildComplaint({ caseRow, analysis, files, lang, today = new Date() }) {
  const ru = lang === 'ru';
  const f = caseRow.facts || {};
  const a = caseRow.applicant || {};
  const cites = new Map((analysis.citations || []).map((c) => [c.ref, c]));
  const grounds = (analysis.grounds || []).filter((g) => g.strength !== 'procedural');
  const expired = analysis.deadline?.expired;
  const toCourt = a.recipient_type === 'court';

  const from = [
    `${ru ? 'Заявитель' : 'Өтініш беруші'}: ${a.full_name || '________________'}`,
    `${ru ? 'ИИН' : 'ЖСН'}: ${a.iin || '________________'}`,
    `${ru ? 'Адрес' : 'Мекенжайы'}: ${a.address || '________________'}`,
    `${ru ? 'Телефон' : 'Телефоны'}: ${a.phone || '________________'}`,
  ];
  if (a.email) from.push(`${ru ? 'Эл. почта' : 'Эл. пошта'}: ${a.email}`);

  const art = f.article || '___';
  const partKk = f.article_part ? `${art}-бабының ${f.article_part}-бөлігі` : `${art}-бабы`;
  const partRu = f.article_part ? `ч. ${f.article_part} ст. ${art}` : `ст. ${art}`;
  const amount = f.fine_amount ? (ru ? ` в виде штрафа в размере ${f.fine_amount} тенге` : `, маған ${f.fine_amount} теңге мөлшерінде айыппұл салынды`) : '';

  const paragraphs = [];
  paragraphs.push(ru
    ? `Постановлением ${f.authority ? `(${f.authority}) ` : ''}№ ${f.decree_number || '____'} от ${ruDate(f.decree_date) || '____'} я привлечён(а) к административной ответственности по ${partRu} Кодекса Республики Казахстан об административных правонарушениях${amount}.`
    : `${ruDate(f.decree_date) || '____'} жылғы №${f.decree_number || '____'} қаулымен${f.authority ? ` (${f.authority})` : ''} мен Қазақстан Республикасы Әкімшілік құқық бұзушылық туралы кодексінің ${partKk} бойынша әкімшілік жауаптылыққа тартылдым${amount}.`);

  const detail = [];
  if (f.violation_date) detail.push(ru ? `дата: ${ruDate(f.violation_date)}${f.violation_time ? ' ' + f.violation_time : ''}` : `күні: ${ruDate(f.violation_date)}${f.violation_time ? ' ' + f.violation_time : ''}`);
  if (f.place) detail.push(ru ? `место: ${f.place}` : `орны: ${f.place}`);
  if (f.vehicle_plate) detail.push(ru ? `транспортное средство: ${f.vehicle_model ? f.vehicle_model + ', ' : ''}г/н ${f.vehicle_plate}` : `көлік құралы: ${f.vehicle_model ? f.vehicle_model + ', ' : ''}мемл. нөмірі ${f.vehicle_plate}`);
  if (f.measured_speed && f.allowed_speed) detail.push(ru ? `зафиксированная скорость ${f.measured_speed} км/ч при разрешённой ${f.allowed_speed} км/ч` : `тіркелген жылдамдық ${f.measured_speed} км/сағ, рұқсат етілгені ${f.allowed_speed} км/сағ`);
  if (detail.length) paragraphs.push((ru ? 'Согласно постановлению, нарушение зафиксировано: ' : 'Қаулыға сәйкес бұзушылық мәліметтері: ') + detail.join('; ') + '.');
  if (f.received_date) paragraphs.push(ru ? `Копию постановления я получил(а) ${ruDate(f.received_date)}.` : `Қаулының көшірмесін ${ruDate(f.received_date)} күні алдым.`);

  paragraphs.push(ru
    ? 'С указанным постановлением я не согласен(на) и считаю его незаконным и необоснованным по следующим основаниям:'
    : 'Аталған қаулымен келіспеймін және оны мынадай негіздер бойынша заңсыз әрі негізсіз деп есептеймін:');

  const groundsList = grounds.map((g) => {
    const refs = g.refs.map((r) => cites.get(r)).filter(Boolean).map((c) => citeText(c, lang));
    return g.text + (refs.length ? ` (${ru ? 'Основание' : 'Негіз'}: ${refs.join('; ')}.)` : '');
  });

  const statement = (caseRow.applicant?.statement || '').trim();

  const requests = [];
  if (expired) {
    requests.push(ru
      ? 'Восстановить пропущенный по уважительной причине срок обжалования постановления.'
      : 'Шағым беру мерзімі дәлелді себеппен өткізіліп алынғандықтан, оны қалпына келтіруді.');
  }
  requests.push(ru
    ? `Отменить постановление № ${f.decree_number || '____'} от ${ruDate(f.decree_date) || '____'} и прекратить производство по делу.`
    : `${ruDate(f.decree_date) || '____'} жылғы №${f.decree_number || '____'} қаулының күшін жоюды және іс бойынша іс жүргізуді тоқтатуды.`);
  if (toCourt) {
    requests.push(ru ? 'Рассмотреть жалобу с моим участием, известив меня о времени и месте судебного заседания.' : 'Шағымды менің қатысуыммен қарауды, сот отырысының уақыты мен орны туралы маған хабарлауды.');
    requests.push(ru ? 'Истребовать у органа, вынесшего постановление, материалы дела об административном правонарушении (фото-, видеоматериалы, сведения о поверке средства фиксации).' : 'Қаулы шығарған органнан әкімшілік құқық бұзушылық туралы іс материалдарын (фото-, бейнематериалдар, тіркеу құралының салыстырып тексерілгені туралы мәліметтер) талап етуді.');
  } else {
    requests.push(ru ? 'Уведомить меня о результатах рассмотрения жалобы в письменной форме.' : 'Шағымды қарау нәтижесі туралы маған жазбаша хабарлауды.');
  }

  const attachments = [ru ? 'Копия постановления (протокола)' : 'Қаулының (хаттаманың) көшірмесі'];
  for (const file of files.filter((x) => x.kind === 'evidence')) attachments.push(file.original_name);

  const d = today;
  const todayStr = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;

  return {
    to: a.recipient || defaultRecipient(f, lang, a.recipient_type),
    from,
    title: ru ? 'ЖАЛОБА' : 'ШАҒЫМ',
    subtitle: ru ? 'на постановление по делу об административном правонарушении' : 'әкімшілік құқық бұзушылық туралы іс бойынша қаулыға',
    recipientType: toCourt ? 'court' : 'official',
    paragraphs,
    groundsList,
    statementTitle: statement ? (ru ? 'Дополнительно поясняю:' : 'Қосымша түсіндіремін:') : '',
    statement,
    requestIntro: toCourt
      ? (ru ? 'На основании изложенного, руководствуясь нормами КоАП РК об обжаловании постановлений по делам об административных правонарушениях, ПРОШУ:'
        : 'Жоғарыда баяндалғанның негізінде, ҚР ӘҚБтК-нің әкімшілік құқық бұзушылық туралы істер бойынша қаулыларды шағымдану туралы нормаларын басшылыққа ала отырып, СҰРАЙМЫН:')
      : (ru ? 'На основании изложенного, руководствуясь главой 43-1 КоАП РК, ПРОШУ:'
        : 'Жоғарыда баяндалғанның негізінде, ҚР ӘҚБтК 43-1-тарауын басшылыққа ала отырып, СҰРАЙМЫН:'),
    requests,
    attachmentsTitle: ru ? 'Приложения:' : 'Қосымшалар:',
    attachments,
    dateLine: `${ru ? 'Дата' : 'Күні'}: ${todayStr}`,
    signLine: `${ru ? 'Подпись' : 'Қолы'}: ____________ / ${a.full_name || '________________'} /`,
  };
}

function complaintToText(c) {
  const lines = [c.to, '', ...c.from, '', c.title, c.subtitle, '', ...c.paragraphs, ''];
  c.groundsList.forEach((g, i) => lines.push(`${i + 1}. ${g}`));
  if (c.statement) lines.push('', c.statementTitle, c.statement);
  lines.push('', c.requestIntro);
  c.requests.forEach((r, i) => lines.push(`${i + 1}. ${r}`));
  lines.push('', c.attachmentsTitle);
  c.attachments.forEach((r, i) => lines.push(`${i + 1}. ${r}`));
  lines.push('', c.dateLine, c.signLine);
  return lines.join('\n');
}

async function toDocx(c) {
  const font = 'Times New Roman';
  const p = (text, opts = {}) => new Paragraph({
    alignment: opts.align || AlignmentType.JUSTIFIED,
    spacing: { after: opts.after ?? 120, line: 300 },
    indent: opts.indent ? { firstLine: 567 } : opts.left ? { left: 4536 } : undefined,
    children: [new TextRun({ text, font, size: 26, bold: opts.bold })],
  });
  const children = [
    p(c.to, { left: true, align: AlignmentType.LEFT, after: 200 }),
    ...c.from.map((t) => p(t, { left: true, align: AlignmentType.LEFT, after: 0 })),
    p('', {}),
    p(c.title, { bold: true, align: AlignmentType.CENTER, after: 0 }),
    p(c.subtitle, { align: AlignmentType.CENTER, after: 240 }),
    ...c.paragraphs.map((t) => p(t, { indent: true })),
    ...c.groundsList.map((t, i) => p(`${i + 1}. ${t}`, { indent: true })),
  ];
  if (c.statement) children.push(p(c.statementTitle, { indent: true }), ...c.statement.split('\n').map((t) => p(t, { indent: true })));
  children.push(p(c.requestIntro, { indent: true, bold: true }));
  c.requests.forEach((t, i) => children.push(p(`${i + 1}. ${t}`, { indent: true })));
  children.push(p(c.attachmentsTitle, { bold: true }));
  c.attachments.forEach((t, i) => children.push(p(`${i + 1}. ${t}`, { after: 0 })));
  children.push(p('', {}), p(c.dateLine, { align: AlignmentType.LEFT }), p(c.signLine, { align: AlignmentType.LEFT }));
  const doc = new Document({
    sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1701, right: 850 } } }, children }],
  });
  return Packer.toBuffer(doc);
}

function toPdf(c) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 57, bottom: 57, left: 85, right: 42 } });
    const chunks = [];
    doc.on('data', (b) => chunks.push(b));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.registerFont('R', FONT);
    doc.registerFont('B', FONT_BOLD);
    const width = doc.page.width - 85 - 42;
    const rightX = 85 + width * 0.48;
    const rightW = width * 0.52;
    doc.font('R').fontSize(11);
    doc.text(c.to, rightX, doc.y, { width: rightW });
    doc.moveDown(0.6);
    c.from.forEach((t) => doc.text(t, rightX, doc.y, { width: rightW }));
    doc.moveDown(1.5);
    doc.font('B').fontSize(13).text(c.title, 85, doc.y, { width, align: 'center' });
    doc.font('R').fontSize(11).text(c.subtitle, { width, align: 'center' });
    doc.moveDown(1);
    const para = (t, bold) => { doc.font(bold ? 'B' : 'R').text(t, 85, doc.y, { width, align: 'justify', indent: 28 }); doc.moveDown(0.4); };
    c.paragraphs.forEach((t) => para(t));
    c.groundsList.forEach((t, i) => para(`${i + 1}. ${t}`));
    if (c.statement) { para(c.statementTitle); c.statement.split('\n').forEach((t) => para(t)); }
    para(c.requestIntro, true);
    c.requests.forEach((t, i) => para(`${i + 1}. ${t}`));
    doc.moveDown(0.3);
    doc.font('B').text(c.attachmentsTitle, 85, doc.y, { width });
    doc.font('R');
    c.attachments.forEach((t, i) => doc.text(`${i + 1}. ${t}`, { width }));
    doc.moveDown(1.5);
    doc.text(c.dateLine, { width });
    doc.moveDown(0.5);
    doc.text(c.signLine, { width });
    doc.end();
  });
}

module.exports = { buildComplaint, complaintToText, toDocx, toPdf, defaultRecipient, citeText };
