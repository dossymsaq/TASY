// Сұрақтарды Excel-ден оқу және үлгі файл жасау.
const { readSheet } = require('read-excel-file/node');
const writeExcelFile = require('write-excel-file/node');
const write = writeExcelFile.default || writeExcelFile;
const { normNumber } = require('./grading');

const HEAD = ['Пән', 'Тақырып', 'Сынып', 'Тіл', 'Қиындық', 'Сұрақ', 'A', 'B', 'C', 'D', 'E', 'Дұрыс жауап', 'Түсіндірме'];
const SAMPLE = [
  ['Математика', 'Сандық тізбектер', 6, 'kk', 1, 'Тізбекті жалғастыр: 2, 5, 11, 23, ...', '35', '46', '47', '49', '', 'C', 'Әр сан алдыңғысын екіге көбейтіп, бірді қосқанға тең: 23 · 2 + 1 = 47.'],
  ['Математика', 'Бөлінгіштік', 6, 'kk', 2, 'Қай сандар 3-ке бөлінеді? Барлығын белгіле.', '111', '124', '207', '305', '', 'A, C', 'Цифрларының қосындысы 3-ке бөлінетін сандар: 111 және 207.'],
  ['Математика', 'Бөлшектер', 6, 'kk', 1, 'Есепте: $\\frac{3}{4} \\cdot 60$', '', '', '', '', '', '45', '$60 : 4 \\cdot 3 = 45$'],
  ['Ағылшын тілі', 'Past Simple', 6, 'kk', 1, 'Write the past form of the verb "go".', '', '', '', '', '', 'went', 'go — went — gone'],
];
const LAT = { А: 'A', В: 'B', С: 'C', Д: 'D', Е: 'E' }; // кирилл әріптері де қабылданады
const cell = (v) => (v === null || v === undefined ? '' : typeof v === 'number' ? String(Number(v.toPrecision(14))) : String(v).trim());

async function parse(buffer) {
  const rows = await readSheet(buffer);
  const head = (rows[0] || []).map((x) => cell(x).toLowerCase());
  const idx = HEAD.map((h) => head.indexOf(h.toLowerCase()));
  const missing = HEAD.filter((h, i) => idx[i] < 0 && ['Пән', 'Тақырып', 'Сұрақ', 'Дұрыс жауап'].includes(h));
  if (missing.length) return { questions: [], errors: [{ row: 1, kk: 'Баған табылмады: ' + missing.join(', '), ru: 'Не найдены столбцы: ' + missing.join(', ') }] };
  const questions = [], errors = [];
  rows.slice(1).forEach((r, i) => {
    const row = i + 2;
    const raw = idx.map((c) => (c < 0 ? null : r[c]));
    if (raw.every((v) => cell(v) === '')) return;
    const err = (kk, ru) => errors.push({ row, kk, ru });
    if (raw.some((v) => v instanceof Date)) return err('Excel мәтінді күнге айналдырған (мысалы 1/2). Ұяшық форматын «Мәтін» етіп, қайта жазыңыз', 'Excel превратил текст в дату (например 1/2). Задайте формат ячейки «Текст» и введите заново');
    const [subject, topic, grade, lang, difficulty, body, ...rest] = raw.map(cell);
    const optRaw = rest.slice(0, 5), correct = rest[5], explanation = rest[6];
    if (!subject || !topic || !body || !correct) return err('Пән, тақырып, сұрақ және дұрыс жауап толтырылуы керек', 'Заполните предмет, тему, вопрос и правильный ответ');
    const last = optRaw.findLastIndex((o) => o !== '');
    const options = optRaw.slice(0, last + 1);
    let type, answer;
    if (options.length) {
      if (options.length < 2 || options.includes('')) return err('Жауап нұсқалары A-дан бастап бос орынсыз толтырылуы керек', 'Варианты заполняйте с A подряд, без пропусков');
      const letters = [...new Set(correct.toUpperCase().split(/[\s,;]+/).filter(Boolean).map((x) => LAT[x] || x))];
      answer = letters.map((l) => (l.length === 1 ? 'ABCDE'.indexOf(l) : -1)).sort();
      if (answer.some((a) => a < 0 || a >= options.length)) return err(`Дұрыс жауап бар нұсқаның әрпі болуы керек: «${correct}»`, `Правильный ответ должен быть буквой варианта: «${correct}»`);
      type = answer.length > 1 ? 'multi' : 'single';
    } else {
      answer = correct.split('|').map((x) => x.trim()).filter(Boolean);
      type = answer.every((a) => normNumber(a) !== null) ? 'number' : 'text';
    }
    const g = grade === '' ? null : Number(grade), d = difficulty === '' ? 1 : Number(difficulty);
    if (g !== null && !(Number.isInteger(g) && g >= 1 && g <= 11)) return err('Сынып 1–11 аралығындағы сан болуы керек', 'Класс должен быть числом 1–11');
    if (![1, 2, 3].includes(d)) return err('Қиындық 1, 2 немесе 3 болуы керек', 'Сложность: 1, 2 или 3');
    const l = (lang || 'kk').toLowerCase();
    if (!['kk', 'ru', 'en'].includes(l)) return err('Тіл: kk, ru немесе en', 'Язык: kk, ru или en');
    questions.push({ row, subject, topic, grade: g, lang: l, difficulty: d, type, body, image: '', options, answer, explanation });
  });
  return { questions, errors };
}
function template() {
  const text = (value, extra) => ({ value: String(value), type: String, format: '@', wrap: true, ...extra });
  const data = [HEAD.map((h) => text(h, { fontWeight: 'bold', backgroundColor: '#DCE8FA' })), ...SAMPLE.map((r) => r.map((v) => (v === '' ? null : text(v))))];
  return write(data, { sheet: 'Сұрақтар', columns: [16, 20, 8, 6, 10, 48, 14, 14, 14, 14, 14, 14, 48].map((width) => ({ width })) }).toBuffer();
}
module.exports = { parse, template };
